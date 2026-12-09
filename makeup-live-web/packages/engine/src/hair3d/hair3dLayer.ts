// Rambut 3D real-time: model rambut (koordinat wajah kanonik MediaPipe, cm) ditempel ke kepala lewat
// matriks pose dari Face Landmarker, dirender three.js di kanvas transparan di atas video.
// Kepala & badan tak terlihat (hanya menulis depth) menutupi rambut yang seharusnya ada di belakangnya.
// Modul ini dimuat dinamis supaya three.js tidak ikut bundle utama bila rambut 3D tidak dipakai.
import {
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface Hair3DStyle {
  /** GLB rambut (sudah di koordinat kanonik, cm). */
  modelUrl: string;
  /** GLB kepala penghalang (koordinat kanonik, cm). */
  occluderUrl: string;
  /** Warna rambut sRGB `#RRGGBB`. */
  color: string;
  /** Koreksi posisi per gaya (cm, ruang kanonik). */
  offset?: [number, number, number];
  /** Koreksi skala per gaya (1 = apa adanya). */
  scale?: number;
}

/** Kamera yang diasumsikan MediaPipe saat menghitung matriks pose (lingkungan geometri wajah bawaan). */
const MP_FOV_Y = 63;
const MP_NEAR = 1;
const MP_FAR = 10000;

/**
 * Badan kasar di bawah dagu (ruang kanonik, cm): rambut panjang yang jatuh di punggung tertutup,
 * rambut yang jatuh ke depan bahu (z > −2) tetap terlihat.
 */
const BODY_MIN: [number, number, number] = [-35, -90, -45];
const BODY_MAX: [number, number, number] = [35, -7, -2];

export class Hair3DLayer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(MP_FOV_Y, 1, MP_NEAR, MP_FAR);
  private readonly head = new Group();
  private readonly hairSlot = new Group();
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly cache = new Map<string, Promise<Object3D>>();
  private readonly hairMat = new MeshPhysicalMaterial({
    roughness: 0.5,
    metalness: 0,
    sheen: 0.7,
    sheenRoughness: 0.35,
    side: DoubleSide,
  });
  private readonly hiddenMat = new MeshBasicMaterial({ colorWrite: false });
  private readonly debugMat = new MeshBasicMaterial({ color: 0x33ff99, wireframe: true });
  private readonly occluders: Mesh[] = [];
  private readonly hemi = new HemisphereLight(0xffffff, 0x3a3a3a, 1.1);
  private readonly key = new DirectionalLight(0xffffff, 1.6);
  private occluderUrl: string | null = null;
  private hair: Object3D | null = null;
  private token = 0;
  private width = 0;
  private height = 0;
  private drawn = false;
  private debug = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);

    this.head.matrixAutoUpdate = false;
    this.head.add(this.hairSlot);
    this.scene.add(this.head);
    // Cahaya menempel ke kamera (ruang dunia = ruang kamera): dari atas-depan, seperti lampu ruangan.
    this.key.position.set(0, 80, 40);
    this.scene.add(this.hemi, this.key);

    const body = new Mesh(
      new BoxGeometry(BODY_MAX[0] - BODY_MIN[0], BODY_MAX[1] - BODY_MIN[1], BODY_MAX[2] - BODY_MIN[2]),
      this.hiddenMat,
    );
    body.position.set((BODY_MIN[0] + BODY_MAX[0]) / 2, (BODY_MIN[1] + BODY_MAX[1]) / 2, (BODY_MIN[2] + BODY_MAX[2]) / 2);
    this.addOccluder(body);
  }

  /** Pasang gaya (null = lepas). Resolve setelah model termuat; gaya yang keburu diganti diabaikan. */
  async setStyle(style: Hair3DStyle | null): Promise<void> {
    const token = ++this.token;
    if (!style) {
      this.setHair(null);
      return;
    }
    this.hairMat.color.set(style.color);
    this.hairMat.sheenColor.copy(new Color(style.color).lerp(new Color(0xffffff), 0.35));

    const [hair, occluder] = await Promise.all([
      this.load(style.modelUrl),
      this.occluderUrl === style.occluderUrl ? Promise.resolve(null) : this.load(style.occluderUrl),
    ]);
    if (token !== this.token) return;

    if (occluder) {
      this.occluderUrl = style.occluderUrl;
      occluder.traverse((o) => {
        if (o instanceof Mesh) this.addOccluder(o);
      });
      this.head.add(occluder);
    }
    hair.traverse((o) => {
      if (o instanceof Mesh) o.material = this.hairMat;
    });
    const [x, y, z] = style.offset ?? [0, 0, 0];
    hair.position.set(x, y, z);
    hair.scale.setScalar(style.scale ?? 1);
    this.setHair(hair);
  }

  /** Tampilkan penghalang sebagai kerangka hijau (cek kecocokan dengan kepala). */
  setDebug(on: boolean): void {
    if (on === this.debug) return;
    this.debug = on;
    for (const m of this.occluders) {
      m.material = on ? this.debugMat : this.hiddenMat;
      m.renderOrder = on ? 1 : -1;
    }
  }

  /**
   * Render satu frame. `pose` = matriks kanonik→kamera (null = sembunyikan).
   * `shade` meredupkan cahaya di ruangan gelap supaya rambut tidak "menyala" di atas video.
   */
  render(pose: Float32Array | null, width: number, height: number, shade: number): void {
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
    if (!pose || !this.hair) {
      if (this.drawn) {
        this.renderer.clear();
        this.drawn = false;
      }
      return;
    }
    this.head.matrix.fromArray(pose);
    this.head.matrixWorldNeedsUpdate = true;
    this.hemi.intensity = 1.1 * shade;
    this.key.intensity = 1.6 * shade;
    this.renderer.render(this.scene, this.camera);
    this.drawn = true;
  }

  /** Apakah frame terakhir berisi rambut (untuk snapshot). */
  get visible(): boolean {
    return this.drawn;
  }

  get element(): HTMLCanvasElement {
    return this.canvas;
  }

  dispose(): void {
    this.token++;
    this.scene.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
    const mats: Material[] = [this.hairMat, this.hiddenMat, this.debugMat];
    mats.forEach((m) => m.dispose());
    this.renderer.dispose();
  }

  private addOccluder(mesh: Mesh): void {
    mesh.material = this.debug ? this.debugMat : this.hiddenMat;
    // Ditulis ke depth lebih dulu daripada rambut.
    mesh.renderOrder = this.debug ? 1 : -1;
    this.occluders.push(mesh);
    if (!mesh.parent) this.head.add(mesh);
  }

  private setHair(hair: Object3D | null): void {
    if (this.hair) this.hairSlot.remove(this.hair);
    this.hair = hair;
    if (hair) this.hairSlot.add(hair);
  }

  private load(url: string): Promise<Object3D> {
    let p = this.cache.get(url);
    if (!p) {
      p = this.loader.loadAsync(url).then((gltf) => gltf.scene);
      p.catch(() => this.cache.delete(url));
      this.cache.set(url, p);
    }
    return p;
  }
}
