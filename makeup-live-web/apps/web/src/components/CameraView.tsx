import { MakeupEngine, type EffectCategory, type EngineStats, type LoadEvent } from '@makeup-live/engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import { effectsFor } from '../catalog/select';
import { backgroundImage } from '../data/backgrounds';
import { DEFAULT_HAIR3D_COLOR } from '../data/hair3dAssets';
import { useT, type Translate } from '../i18n';
import { loadOverlayImage } from '../util/overlayImage';
import { useDebugStore } from '../store/debugStore';
import { useTryOnStore } from '../store/tryOnStore';
import { LoadingScreen, type BootStage } from './LoadingScreen';

type Status =
  | { kind: 'loading'; stage: BootStage; progress: number }
  | { kind: 'running' }
  /** Galat disimpan mentah; pesannya diterjemahkan saat render (ikut ganti bahasa). */
  | { kind: 'error'; error: unknown };

function describeError(e: unknown, t: Translate): string {
  if (e instanceof DOMException) {
    if (e.name === 'NotAllowedError') return t('camera.denied');
    if (e.name === 'NotFoundError') return t('camera.notFound');
    if (e.name === 'NotReadableError') return t('camera.busy');
  }
  if (!window.isSecureContext) return t('device.https');
  if (e instanceof Error && e.message.includes('WebGL2')) return t('device.noWebgl2');
  if (e instanceof TypeError) return t('camera.network');
  return t('camera.generic', { message: e instanceof Error ? e.message : String(e) });
}

const CATEGORIES: readonly EffectCategory[] = ['lipstick', 'blush', 'eyeshadow', 'eyebrow', 'hair'];

/** Kanvas kamera + engine. Efek mengikuti pilihan katalog di store. */
export function CameraView({ onStats }: { onStats: (s: EngineStats) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hair3dCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<MakeupEngine | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading', stage: 'download', progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const { catalog, selection, compare, hairAssets, hairstyle, setHairLoad, setEngine, setHairstyle } = useTryOnStore();
  const { hair3d, hair3dStyle, setHair3DStyle, setHair3DLoad } = useTryOnStore();
  const { background, setBackground, setBackgroundLoad } = useTryOnStore();
  const { showLandmarks, hairEvery } = useDebugStore();
  const t = useT();
  const adjust = useTryOnStore((s) => s.adjust);
  const effects = useMemo(
    () => (catalog ? effectsFor(catalog, selection, adjust) : null),
    [catalog, selection, adjust],
  );

  useEffect(() => {
    let cancelled = false;
    let engine: MakeupEngine | null = null;

    const onLoad = (e: LoadEvent): void => {
      if (cancelled) return;
      switch (e.stage) {
        case 'download':
          setStatus({ kind: 'loading', stage: 'download', progress: e.progress });
          break;
        case 'init':
        case 'camera':
          setStatus({ kind: 'loading', stage: e.stage, progress: 1 });
          break;
        case 'ready':
          setStatus({ kind: 'running' });
          break;
        case 'hair-download':
          setHairLoad({ state: 'loading', progress: e.progress });
          break;
        case 'hair-init':
          setHairLoad({ state: 'loading', progress: null });
          break;
        case 'hair-ready':
          setHairLoad({ state: 'ready' });
          break;
        case 'hair-error':
          setHairLoad({ state: 'error', message: e.message });
          break;
      }
    };

    setStatus({ kind: 'loading', stage: 'download', progress: 0 });
    (async () => {
      try {
        engine = await MakeupEngine.create(canvasRef.current!, { onLoad, hair3dCanvas: hair3dCanvasRef.current! });
        if (cancelled) return engine.dispose();
        engine.onStats(onStats);
        engineRef.current = engine;
        await engine.start();
        if (!cancelled) setEngine(engine);
      } catch (e) {
        if (!cancelled) setStatus({ kind: 'error', error: e });
      }
    })();
    return () => {
      cancelled = true;
      engineRef.current = null;
      setEngine(null);
      engine?.dispose();
      setHairLoad({ state: 'idle' });
    };
  }, [onStats, setHairLoad, setEngine, attempt]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    for (const cat of CATEGORIES) engine.setEffect(cat, effects?.[cat] ?? null);
    engine.setCompare(compare);
    engine.setShowLandmarks(showLandmarks);
    engine.setHairEvery(hairEvery);
  }, [status, effects, compare, showLandmarks, hairEvery]);

  // Gaya rambut: muat aset (sekali per gaya, di-cache) lalu pasang sebagai overlay berwarna asli.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const asset = hairstyle ? hairAssets.find((a) => a.code === hairstyle) : undefined;
    if (!asset) {
      engine.setOverlay(null);
      return;
    }
    let stale = false;
    loadOverlayImage(asset.src).then(
      (image) => {
        if (!stale) engine.setOverlay({ image, anchors: asset.anchors, tint: null });
      },
      (e: unknown) => {
        console.error('[makeup-live] aset gaya rambut gagal dimuat', e);
        if (!stale) setHairstyle(null);
      },
    );
    return () => {
      stale = true;
    };
  }, [status, hairAssets, hairstyle, setHairstyle]);

  // Warna rambut 3D mengikuti shade Cat Rambut yang dipilih (rambut asli toh dihapus saat gaya 3D aktif).
  const hair3dColor = effects?.hair?.hex ?? DEFAULT_HAIR3D_COLOR;

  // Gaya rambut 3D: three.js + model diunduh saat gaya pertama dipilih.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const asset = hair3d && hair3dStyle ? hair3d.styles.find((s) => s.code === hair3dStyle) : undefined;
    if (!hair3d || !asset) {
      void engine.setHair3D(null);
      setHair3DLoad('idle');
      return;
    }
    let stale = false;
    setHair3DLoad('loading');
    engine
      .setHair3D({
        modelUrl: asset.src,
        occluderUrl: hair3d.occluder,
        color: hair3dColor,
        offset: asset.offset,
        scale: asset.scale,
      })
      .then(
        () => !stale && setHair3DLoad('ready'),
        (e: unknown) => {
          console.error('[makeup-live] rambut 3D gagal dimuat', e);
          if (stale) return;
          setHair3DLoad('error');
          setHair3DStyle(null);
        },
      );
    return () => {
      stale = true;
    };
  }, [status, hair3d, hair3dStyle, hair3dColor, setHair3DStyle, setHair3DLoad]);

  // Latar belakang: model segmentasi orang diunduh saat latar pertama dipilih.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (background === 'none') {
      void engine.setBackground(null);
      setBackgroundLoad('idle');
      return;
    }
    const image = backgroundImage(background);
    let stale = false;
    setBackgroundLoad('loading');
    engine.setBackground(image ? { kind: 'image', image } : { kind: 'blur' }).then(
      () => !stale && setBackgroundLoad('ready'),
      (e: unknown) => {
        console.error('[makeup-live] model latar belakang gagal dimuat', e);
        if (stale) return;
        setBackgroundLoad('error');
        setBackground('none');
      },
    );
    return () => {
      stale = true;
    };
  }, [status, background, setBackground, setBackgroundLoad]);

  const live = status.kind === 'running' ? ' camera__canvas--live' : '';
  return (
    <div className="camera">
      <canvas ref={canvasRef} className={`camera__canvas${live}`} />
      <canvas ref={hair3dCanvasRef} className={`camera__canvas camera__canvas--layer${live}`} aria-hidden="true" />
      {status.kind === 'loading' && <LoadingScreen stage={status.stage} progress={status.progress} />}
      {status.kind === 'error' && (
        <div className="camera__overlay camera__overlay--error">
          <p>{describeError(status.error, t)}</p>
          <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
            {t('camera.retry')}
          </button>
        </div>
      )}
    </div>
  );
}
