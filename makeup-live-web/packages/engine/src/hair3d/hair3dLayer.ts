// Rambut 3D real-time: model rambut (koordinat wajah kanonik MediaPipe, cm) ditempel ke kepala lewat
// matriks pose dari Face Landmarker, dirender three.js di kanvas transparan di atas video.
// Kepala & badan tak terlihat (hanya menulis depth) menutupi rambut yang seharusnya ada di belakangnya.
// Modul ini dimuat dinamis supaya three.js tidak ikut bundle utama bila rambut 3D tidak dipakai.
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  Vector2,
  type Material,
  type Object3D,
} from 'three';
import { FACE_OVAL, JAW_ANGLE_L, JAW_ANGLE_R } from '../masks/face';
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

/**
 * Oklusi 2,5D dari siluet pengguna sendiri (landmark tiap frame), karena kepala penghalang generik
 * tidak pernah pas dengan wajah tiap orang. Fragmen rambut di dalam siluet wajah yang posisinya
 * (ruang kanonik) di belakang bidang ini disembunyikan; poni di depan dahi (z > 5) tetap tampil.
 * Tepi wajah kanonik ada di z −2,4 (sisi) s.d. +4,5 (dahi/dagu).
 */
const Z_CUT_FACE = 0.5;
/** Di area leher (bawah rahang): rambut di belakang leher hilang, yang jatuh ke depan bahu tetap. */
const Z_CUT_NECK = -0.5;
/** Panjang area leher ke bawah, relatif terhadap tinggi wajah (dahi→dagu). */
const NECK_LENGTH = 1.3;
/** Mask oklusi dibuat di resolusi lebih kecil; cukup untuk tepi siluet. */
const OCC_SCALE = 0.5;

/** Pseudo-acak deterministik (tekstur sama tiap kali dibuat). */
function rng(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tekstur helaian buatan untuk hair card tanpa tekstur bawaan. Helaian berjalan sepanjang V (sumbu
 * panjang card pada koleksi ini), jadi garisnya tegak di ruang tekstur. RGB = terang-gelap helaian
 * (dikalikan warna material), A = celah antar-helaian (alphaTest) supaya tepi card tidak seperti pita.
 */
function strandTexture(): CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const rand = rng(7);
  // Kolom dikelompokkan jadi helaian selebar 1–4 piksel, masing-masing punya terang & celah sendiri.
  const colLum = new Float32Array(w);
  const colAlpha = new Float32Array(w);
  const colPhase = new Float32Array(w);
  for (let x = 0; x < w; ) {
    const width = 1 + Math.floor(rand() * 4);
    const lum = 0.45 + 0.55 * rand() ** 0.7;
    const gap = rand() < 0.16;
    const phase = rand() * Math.PI * 2;
    for (let k = 0; k < width && x < w; k++, x++) {
      colLum[x] = lum * (k === 0 || k === width - 1 ? 0.85 : 1);
      colAlpha[x] = gap ? 0.15 + 0.3 * rand() : 1;
      colPhase[x] = phase;
    }
  }
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      // Variasi pelan sepanjang helaian supaya tidak terlihat seperti garis lurus sempurna.
      const wave = 0.9 + 0.1 * Math.sin(v * Math.PI * 4 + colPhase[x]!);
      const l = Math.min(1, colLum[x]! * wave);
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(l * 255);
      img.data[i + 3] = Math.round(colAlpha[x]! * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export class Hair3DLayer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(MP_FOV_Y, 1, MP_NEAR, MP_FAR);
  private readonly head = new Group();
  private readonly hairSlot = new Group();
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly cache = new Map<string, Promise<Object3D>>();
  private readonly strands = strandTexture();
  private readonly hairMat = new MeshPhysicalMaterial({
    map: this.strands,
    alphaTest: 0.5,
    // Dengan MSAA, tepi celah helaian jadi halus (bukan bergerigi seperti alphaTest biasa).
    alphaToCoverage: true,
    roughness: 0.42,
    metalness: 0,
    // Kilau memanjang sepanjang helaian (V), seperti pantulan rambut asli.
    anisotropy: 0.85,
    anisotropyRotation: Math.PI / 2,
    sheen: 0.25,
    sheenRoughness: 0.4,
    side: DoubleSide,
  });
  // Dua sisi: arah segitiga kepala dasar tidak dijamin, dan yang harus tercatat di depth adalah
  // permukaan TERDEKAT ke kamera.
  private readonly hiddenMat = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
  private readonly debugMat = new MeshBasicMaterial({ color: 0x33ff99, wireframe: true, side: DoubleSide });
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
  private readonly occCanvas = document.createElement('canvas');
  private readonly occCtx = this.occCanvas.getContext('2d')!;
  private readonly occTex = new CanvasTexture(this.occCanvas);
  private readonly occUniforms = {
    uOccMask: { value: this.occTex },
    uViewport: { value: new Vector2(1, 1) },
    uWorldToCanon: { value: new Matrix4() },
    uZCutFace: { value: Z_CUT_FACE },
    uZCutNeck: { value: Z_CUT_NECK },
  };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
    this.strands.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.occTex.minFilter = LinearFilter;
    this.occTex.generateMipmaps = false;
    this.hairMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.occUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uWorldToCanon;\nvarying vec3 vCanon;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvCanon = (uWorldToCanon * modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uOccMask;\nuniform vec2 uViewport;\nuniform float uZCutFace;\nuniform float uZCutNeck;\nvarying vec3 vCanon;',
        )
        .replace(
          '#include <clipping_planes_fragment>',
          [
            '#include <clipping_planes_fragment>',
            'vec2 occ = texture2D(uOccMask, gl_FragCoord.xy / uViewport).rg;',
            'if ((occ.r > 0.5 && vCanon.z < uZCutFace) || (occ.g > 0.5 && vCanon.z < uZCutNeck)) discard;',
          ].join('\n'),
        );
    };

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
      if (!(o instanceof Mesh)) return;
      o.material = this.hairMat;
      const g = o.geometry;
      // Kilau anisotropik butuh tangent (arah U); dihitung sekali per model (geometri di-cache).
      if (!g.getAttribute('tangent') && g.index && g.getAttribute('uv') && g.getAttribute('normal')) g.computeTangents();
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
  render(pose: Float32Array | null, points: Float32Array | null, width: number, height: number, shade: number): void {
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.occCanvas.width = Math.max(1, Math.round(width * OCC_SCALE));
      this.occCanvas.height = Math.max(1, Math.round(height * OCC_SCALE));
      this.occUniforms.uViewport.value.set(width, height);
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
    this.occUniforms.uWorldToCanon.value.copy(this.head.matrix).invert();
    this.drawOcclusion(points);
    this.hemi.intensity = 1.1 * shade;
    this.key.intensity = 1.6 * shade;
    this.renderer.render(this.scene, this.camera);
    this.drawn = true;
  }

  /** Ada gaya yang terpasang (model sudah termuat). */
  get hasStyle(): boolean {
    return this.hair !== null;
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
    this.strands.dispose();
    this.occTex.dispose();
    this.renderer.dispose();
  }

  /** R = siluet wajah, G = area leher di bawah rahang (piksel video × OCC_SCALE, origin kiri-atas). */
  private drawOcclusion(points: Float32Array | null): void {
    const ctx = this.occCtx;
    const { width: w, height: h } = this.occCanvas;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    if (points) {
      const k = OCC_SCALE;
      const px = (i: number) => points[i * 2]! * k;
      const py = (i: number) => points[i * 2 + 1]! * k;
      ctx.globalCompositeOperation = 'lighter';

      ctx.fillStyle = '#ff0000';
      ctx.beginPath();
      FACE_OVAL.forEach((i, n) => (n ? ctx.lineTo(px(i), py(i)) : ctx.moveTo(px(i), py(i))));
      ctx.closePath();
      ctx.fill();

      // Leher: dari sudut rahang ke bawah searah sumbu wajah (dahi → dagu), sedikit menyempit.
      const dx = px(152) - px(10);
      const dy = py(152) - py(10);
      const ax = px(JAW_ANGLE_R);
      const ay = py(JAW_ANGLE_R);
      const bx = px(JAW_ANGLE_L);
      const by = py(JAW_ANGLE_L);
      const inset = (t: number, a: number, b: number) => a + (b - a) * t;
      ctx.fillStyle = '#00ff00';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.lineTo(inset(0.9, ax, bx) + dx * NECK_LENGTH, inset(0.9, ay, by) + dy * NECK_LENGTH);
      ctx.lineTo(inset(0.1, ax, bx) + dx * NECK_LENGTH, inset(0.1, ay, by) + dy * NECK_LENGTH);
      ctx.closePath();
      ctx.fill();
    }
    this.occTex.needsUpdate = true;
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
