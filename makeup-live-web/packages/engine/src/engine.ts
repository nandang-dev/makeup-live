// MakeupEngine: kamera → pelacakan → render. Satu-satunya pintu masuk yang dipakai aplikasi.
import { hexToLinear, hexToRgb, type Rgb } from './color';
import { Renderer, type FaceFx, type OverlayLayer } from './gl/renderer';
import { FaceShapeAnalyzer, type FaceShapeResult } from './faceShape';
import { LightSampler } from './lightSampler';
import { overlayCorners, overlayTransform, type OverlayAnchors, type OverlayParams } from './overlay';
import type { Hair3DLayer, Hair3DStyle } from './hair3d/hair3dLayer';
import { FaceTracker, FACE_POINT_COUNT } from './tracking/faceTracker';
import { HairSegmenter, type HairMask } from './tracking/hairSegmenter';
import { OneEuroArray } from './tracking/oneEuro';
import { PoseSmoother } from './tracking/poseSmoother';
import { loadVision, type VisionAssets } from './tracking/vision';
import type { EffectCategory, EffectParams, EngineStats, LoadEvent } from './types';

export interface EngineOptions {
  /** Folder wasm + model MediaPipe. Default `/vendor/mediapipe/`. */
  assetBase?: string;
  /** Resolusi kamera yang diminta (lebar ideal). Default 1280. */
  idealWidth?: number;
  /** Progres pemuatan untuk layar loading (termasuk model rambut yang dimuat belakangan). */
  onLoad?: (e: LoadEvent) => void;
  /** Kanvas transparan di atas kanvas utama (ukuran & CSS sama) untuk rambut 3D. Tanpa ini rambut 3D nonaktif. */
  hair3dCanvas?: HTMLCanvasElement;
}

/** Ganti latar belakang: buram, atau gambar (di-"cover" ke ukuran kamera). */
export type BackgroundParams =
  | { kind: 'blur' }
  | { kind: 'image'; image: HTMLCanvasElement | HTMLImageElement | ImageBitmap };

interface FaceShapeScan {
  analyzer: FaceShapeAnalyzer;
  onProgress: (progress: number) => void;
  resolve: (r: FaceShapeResult) => void;
  reject: (e: Error) => void;
}

interface ActiveEffect {
  params: EffectParams;
  color: Rgb;
}

function faceFx(fx: ActiveEffect | undefined): FaceFx | null {
  return fx
    ? { color: fx.color, opacity: fx.params.opacity, finish: fx.params.finish, area: fx.params.area ?? 1 }
    : null;
}

/** Sampling cahaya tiap N frame (CPU, murah tapi tidak perlu tiap frame). */
const LIGHT_EVERY = 6;

export class MakeupEngine {
  private readonly video: HTMLVideoElement;
  private readonly renderer: Renderer;
  private readonly light = new LightSampler();
  private readonly smoother = new OneEuroArray(FACE_POINT_COUNT * 2);
  private stream: MediaStream | null = null;
  private hair: HairSegmenter | null = null;
  private hairLoading: Promise<void> | null = null;
  private lastHairMask: HairMask | null = null;
  private effects = new Map<EffectCategory, ActiveEffect>();
  private running = false;
  private frameHandle = 0;
  private lastTs = 0;
  private frameNo = 0;
  private showLandmarks = false;
  private hairEvery = 1;
  private statsCb: ((s: EngineStats) => void) | null = null;
  private statWindowStart = 0;
  private statFrames = 0;
  private statFaceMs = 0;
  private statHairMs = 0;
  private statHairFrames = 0;
  private faceFound = false;
  private readyPending = false;
  private scan: FaceShapeScan | null = null;
  private compare = false;
  private overlay: { anchors: OverlayAnchors; tint: Rgb | null; width: number; height: number } | null = null;
  private overlayImage: OverlayParams['image'] | null = null;
  private readonly poseSmoother = new PoseSmoother();
  private hair3d: Hair3DLayer | null = null;
  private hair3dLoading: Promise<Hair3DLayer> | null = null;
  private hair3dActive = false;
  private person: HairSegmenter | null = null;
  private personLoading: Promise<HairSegmenter> | null = null;
  private background: BackgroundParams['kind'] | null = null;
  /** Mask orang frame sebelumnya, untuk meredam kedip di tepi. */
  private personPrev: Uint8Array | null = null;

  private constructor(
    canvas: HTMLCanvasElement,
    private readonly assets: VisionAssets,
    private readonly face: FaceTracker,
    private readonly opts: Required<Omit<EngineOptions, 'onLoad' | 'hair3dCanvas'>>,
    private readonly hair3dCanvas: HTMLCanvasElement | null,
    private readonly onLoad: (e: LoadEvent) => void,
  ) {
    this.renderer = new Renderer(canvas);
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.setAttribute('playsinline', '');
  }

  /** Muat model wajah (±3,7 MB, ter-cache browser). Model rambut dimuat belakangan, saat efek rambut dipakai. */
  static async create(canvas: HTMLCanvasElement, options: EngineOptions = {}): Promise<MakeupEngine> {
    const opts = {
      assetBase: options.assetBase ?? '/vendor/mediapipe/',
      idealWidth: options.idealWidth ?? 1280,
    };
    const onLoad = options.onLoad ?? (() => {});
    onLoad({ stage: 'download', progress: 0 });
    const assets = await loadVision(opts.assetBase, (progress) => onLoad({ stage: 'download', progress }));
    try {
      onLoad({ stage: 'init' });
      const face = await FaceTracker.create(assets);
      return new MakeupEngine(canvas, assets, face, opts, options.hair3dCanvas ?? null, onLoad);
    } catch (e) {
      assets.release();
      throw e;
    }
  }

  /** Minta izin & nyalakan kamera depan, lalu mulai loop render. */
  async start(): Promise<void> {
    if (this.running) return;
    this.onLoad({ stage: 'camera' });
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: this.opts.idealWidth },
        height: { ideal: Math.round((this.opts.idealWidth * 9) / 16) },
      },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.renderer.resize(this.video.videoWidth, this.video.videoHeight);
    this.running = true;
    this.readyPending = true;
    this.statWindowStart = performance.now();
    this.schedule();
  }

  stop(): void {
    this.cancelFaceShapeScan();
    this.running = false;
    cancelAnimationFrame(this.frameHandle);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  dispose(): void {
    this.stop();
    this.face.close();
    this.hair?.close();
    this.person?.close();
    this.hair3d?.dispose();
    this.hair3d = null;
    this.renderer.dispose();
    this.assets.release();
  }

  /** Pasang (params) atau lepas (null) efek satu kategori. */
  setEffect(category: EffectCategory, params: EffectParams | null): void {
    if (!params) {
      this.effects.delete(category);
      return;
    }
    this.effects.set(category, { params, color: hexToLinear(params.hex) });
    if (category === 'hair') void this.ensureHair();
  }

  /**
   * Pasang overlay 2D (gaya rambut) yang mengikuti wajah; null = lepas.
   * Gambar hanya diunggah ulang ke GPU bila objeknya berganti (ganti warna saja murah).
   */
  setOverlay(params: OverlayParams | null): void {
    if (!params) {
      this.overlay = null;
      this.overlayImage = null;
      this.renderer.setOverlayImage(null);
      return;
    }
    if (params.image !== this.overlayImage) {
      this.renderer.setOverlayImage(params.image);
      this.overlayImage = params.image;
    }
    this.overlay = {
      anchors: params.anchors,
      tint: params.tint ? hexToRgb(params.tint) : null,
      width: params.image.width,
      height: params.image.height,
    };
  }

  /**
   * Pasang gaya rambut 3D (null = lepas). Resolve setelah model termuat; reject bila gagal dimuat
   * atau engine dibuat tanpa `hair3dCanvas`. three.js baru diunduh saat pertama kali dipakai.
   */
  async setHair3D(style: Hair3DStyle | null): Promise<void> {
    this.hair3dActive = !!style;
    if (!style) {
      await this.hair3d?.setStyle(null);
      return;
    }
    // Rambut asli dihapus ("botak") memakai segmentasi rambut; modelnya dimuat paralel.
    void this.ensureHair();
    const layer = await this.ensureHair3D();
    // Bisa saja sudah dilepas selagi three.js diunduh.
    await layer.setStyle(this.hair3dActive ? style : null);
  }

  /**
   * Ganti latar belakang (null = latar asli). Resolve setelah model segmentasi orang (±0,25 MB)
   * termuat; reject bila gagal dimuat.
   */
  async setBackground(params: BackgroundParams | null): Promise<void> {
    this.background = params?.kind ?? null;
    if (!params) this.personPrev = null;
    this.renderer.setBackgroundImage(params?.kind === 'image' ? params.image : null);
    if (!params) return;
    // Mask rambut menjaga rambut panjang/mengembang saat area di luar kepala & badan dibuang.
    void this.ensureHair();
    await this.ensurePerson();
  }

  /** Mode bandingkan: tampilkan wajah asli tanpa efek (efek tetap tersimpan). */
  setCompare(on: boolean): void {
    this.compare = on;
  }

  setShowLandmarks(on: boolean): void {
    this.showLandmarks = on;
  }

  /** Segmentasi rambut tiap N frame (1 = tiap frame). Untuk uji fps di HP lemah. */
  setHairEvery(n: number): void {
    this.hairEvery = Math.max(1, Math.floor(n));
  }

  onStats(cb: ((s: EngineStats) => void) | null): void {
    this.statsCb = cb;
  }

  /**
   * Ukur bentuk wajah dari beberapa detik frame yang menghadap depan (frame menoleh diabaikan).
   * Pemindaian sebelumnya yang belum selesai dibatalkan.
   */
  scanFaceShape(onProgress: (progress: number) => void = () => {}, frames = 45): Promise<FaceShapeResult> {
    this.cancelFaceShapeScan();
    return new Promise((resolve, reject) => {
      this.scan = { analyzer: new FaceShapeAnalyzer(frames), onProgress, resolve, reject };
      onProgress(0);
    });
  }

  cancelFaceShapeScan(): void {
    const scan = this.scan;
    this.scan = null;
    scan?.reject(new Error('Pemindaian bentuk wajah dibatalkan'));
  }

  async snapshot(): Promise<Blob> {
    const layer = this.hair3d;
    if (!layer?.visible) return this.renderer.snapshot();
    // Gabungkan kanvas utama + rambut 3D (keduanya preserveDrawingBuffer).
    const base = this.renderer.canvas;
    const out = document.createElement('canvas');
    out.width = base.width;
    out.height = base.height;
    const ctx = out.getContext('2d');
    if (!ctx) return this.renderer.snapshot();
    ctx.drawImage(base, 0, 0);
    ctx.drawImage(layer.element, 0, 0, out.width, out.height);
    return new Promise((resolve, reject) =>
      out.toBlob((b) => (b ? resolve(b) : reject(new Error('Snapshot gagal'))), 'image/png'),
    );
  }

  private ensureHair3D(): Promise<Hair3DLayer> {
    const canvas = this.hair3dCanvas;
    if (!canvas) return Promise.reject(new Error('Rambut 3D butuh hair3dCanvas di EngineOptions'));
    if (!this.hair3dLoading) {
      this.hair3dLoading = import('./hair3d/hair3dLayer').then(
        ({ Hair3DLayer }) => (this.hair3d = new Hair3DLayer(canvas)),
        (e: unknown) => {
          this.hair3dLoading = null;
          throw e;
        },
      );
    }
    return this.hair3dLoading;
  }

  private ensurePerson(): Promise<HairSegmenter> {
    if (!this.personLoading) {
      this.personLoading = HairSegmenter.createPerson(this.assets).then(
        (p) => (this.person = p),
        (e: unknown) => {
          this.personLoading = null;
          throw e;
        },
      );
    }
    return this.personLoading;
  }

  private ensureHair(): Promise<void> {
    if (!this.hairLoading) {
      this.onLoad({ stage: 'hair-download', progress: 0 });
      this.hairLoading = HairSegmenter.create(this.assets, (progress) => {
        this.onLoad(progress < 1 ? { stage: 'hair-download', progress } : { stage: 'hair-init' });
      }).then(
        (h) => {
          this.hair = h;
          this.onLoad({ stage: 'hair-ready' });
        },
        (e: unknown) => {
          console.error('[makeup-live] model rambut gagal dimuat', e);
          this.hairLoading = null;
          this.onLoad({ stage: 'hair-error', message: e instanceof Error ? e.message : String(e) });
        },
      );
    }
    return this.hairLoading;
  }

  private schedule(): void {
    // requestVideoFrameCallback memproses tepat sekali per frame kamera; cadangan requestAnimationFrame.
    const v = this.video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => this.tick());
    else this.frameHandle = requestAnimationFrame(() => this.tick());
  }

  private tick(): void {
    if (!this.running) return;
    try {
      this.process();
    } catch (e) {
      console.error('[makeup-live] frame gagal diproses', e);
    }
    this.schedule();
  }

  private process(): void {
    const video = this.video;
    if (video.readyState < 2 || !video.videoWidth) return;
    this.renderer.resize(video.videoWidth, video.videoHeight);

    const now = performance.now();
    const ts = Math.max(now, this.lastTs + 1); // MediaPipe VIDEO wajib timestamp naik
    this.lastTs = ts;
    this.frameNo++;

    const t0 = performance.now();
    const sample = this.face.detect(video, ts);
    this.statFaceMs += performance.now() - t0;
    this.faceFound = sample.found;
    if (sample.found) this.smoother.filter(sample.points, ts / 1000);
    else this.smoother.reset();
    const pose = sample.found && sample.pose && this.hair3dActive ? this.poseSmoother.smooth(sample.pose, ts / 1000) : null;
    if (!pose) this.poseSmoother.reset();
    const points = sample.found ? sample.points : null;
    if (points && this.scan) this.feedScan(this.scan, points);

    const hairFx = this.effects.get('hair');
    let newHairMask: HairMask | null = null;
    if ((hairFx || this.hair3dActive || this.background) && this.hair && this.frameNo % this.hairEvery === 0) {
      const h0 = performance.now();
      newHairMask = this.hair.segment(video, ts);
      this.statHairMs += performance.now() - h0;
      this.statHairFrames++;
      if (newHairMask) this.lastHairMask = newHairMask;
    }

    let newPersonMask: HairMask | null = null;
    if (this.background && this.person && this.frameNo % this.hairEvery === 0) {
      newPersonMask = this.person.segment(video, ts);
      if (newPersonMask) this.smoothPerson(newPersonMask.data);
    }

    const lipFx = this.effects.get('lipstick');
    const blushFx = this.effects.get('blush');
    const shadowFx = this.effects.get('eyeshadow');
    const browFx = this.effects.get('eyebrow');
    const anyFace = !!(lipFx || blushFx || shadowFx || browFx || this.overlay || this.hair3dActive); // overlay butuh cahaya kulit
    if (this.frameNo % LIGHT_EVERY === 0) {
      this.light.update(video, anyFace ? points : null, !!lipFx, hairFx ? this.lastHairMask : null);
    }

    const show = !this.compare;
    // Botak hanya saat rambut 3D benar-benar tampil (wajah terlacak & tidak sedang bandingkan).
    const bald = show && !!pose && !!this.hair3d?.hasStyle;
    this.renderer.render(video, {
      points,
      lips: show ? faceFx(lipFx) : null,
      blush: show ? faceFx(blushFx) : null,
      eyeshadow: show ? faceFx(shadowFx) : null,
      brow: show ? faceFx(browFx) : null,
      lipRef: this.light.lipLum,
      skinRef: this.light.skinLum,
      time: now / 1000,
      hair: hairFx
        ? // Saat bandingkan, mask tetap diunggah (opacity 0) supaya tidak tertinggal saat dilepas.
          { mask: newHairMask, color: hairFx.color, opacity: show ? hairFx.params.opacity : 0, refLum: this.light.hairLum }
        : null,
      hairMask: newHairMask,
      bald,
      personMask: newPersonMask,
      background: show ? this.background : null,
      overlay: show && points ? this.overlayLayer(points) : null,
      debugPoints: this.showLandmarks && points ? points : null,
    });
    if (this.hair3d) {
      this.hair3d.setDebug(this.showLandmarks);
      this.hair3d.render(show ? pose : null, points, video.videoWidth, video.videoHeight, this.roomShade());
    }

    this.statFrames++;
    if (this.readyPending) {
      this.readyPending = false;
      this.onLoad({ stage: 'ready' });
    }
    this.emitStats(now);
  }

  private overlayLayer(points: Float32Array): OverlayLayer | null {
    const ov = this.overlay;
    if (!ov) return null;
    const m = overlayTransform(ov.anchors, points);
    if (!m) return null;
    return { corners: overlayCorners(m, ov.width, ov.height), tint: ov.tint, shade: this.roomShade() };
  }

  /** Rata-rata bergerak dengan frame sebelumnya: tepi tidak berkedip, tetap cukup cepat mengikuti gerak. */
  private smoothPerson(d: Uint8Array): void {
    const prev = this.personPrev;
    if (prev && prev.length === d.length) {
      for (let i = 0; i < d.length; i++) d[i] = (d[i]! * 3 + prev[i]! * 2) / 5;
      prev.set(d);
    } else {
      this.personPrev = d.slice();
    }
  }

  /** Ruangan gelap → overlay/rambut ikut lebih gelap supaya tidak "menyala" di atas video. */
  private roomShade(): number {
    return Math.min(1.15, Math.max(0.6, Math.sqrt(this.light.skinLum / 0.2)));
  }

  private feedScan(scan: FaceShapeScan, points: Float32Array): void {
    if (!scan.analyzer.push(points)) return;
    scan.onProgress(scan.analyzer.progress);
    const result = scan.analyzer.result();
    if (!result) return;
    this.scan = null;
    scan.resolve(result);
  }

  private emitStats(now: number): void {
    const elapsed = now - this.statWindowStart;
    if (elapsed < 1000) return;
    this.statsCb?.({
      fps: (this.statFrames * 1000) / elapsed,
      faceMs: this.statFrames ? this.statFaceMs / this.statFrames : 0,
      hairMs: this.statHairFrames ? this.statHairMs / this.statHairFrames : 0,
      faceDelegate: this.face.delegate,
      hairDelegate: this.hair?.delegate ?? null,
      faceFound: this.faceFound,
      width: this.video.videoWidth,
      height: this.video.videoHeight,
    });
    this.statWindowStart = now;
    this.statFrames = 0;
    this.statFaceMs = 0;
    this.statHairMs = 0;
    this.statHairFrames = 0;
  }
}
