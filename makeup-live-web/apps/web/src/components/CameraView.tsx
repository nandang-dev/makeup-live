import { MakeupEngine, type EffectCategory, type EngineStats, type LoadEvent } from '@makeup-live/engine';
import { useEffect, useRef, useState } from 'react';
import { useSpikeStore, type LayerState } from '../store/spikeStore';
import { LoadingScreen, type BootStage } from './LoadingScreen';

type Status =
  | { kind: 'loading'; stage: BootStage; progress: number }
  | { kind: 'running' }
  | { kind: 'error'; message: string };

function describeError(e: unknown): string {
  if (e instanceof DOMException) {
    if (e.name === 'NotAllowedError') return 'Izin kamera ditolak. Izinkan kamera di pengaturan browser, lalu muat ulang.';
    if (e.name === 'NotFoundError') return 'Kamera tidak ditemukan di perangkat ini.';
    if (e.name === 'NotReadableError') return 'Kamera sedang dipakai aplikasi lain.';
  }
  if (!window.isSecureContext) return 'Kamera hanya bisa dipakai lewat HTTPS.';
  if (e instanceof TypeError) return 'Gagal mengunduh mesin AI. Periksa koneksi internet, lalu coba lagi.';
  return e instanceof Error ? e.message : String(e);
}

export function CameraView({ onStats }: { onStats: (s: EngineStats) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<MakeupEngine | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading', stage: 'download', progress: 0 });
  const [attempt, setAttempt] = useState(0);
  const { lipstick, blush, eyeshadow, hair, showLandmarks, hairEvery, setHairLoad, setEngine } = useSpikeStore();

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
        engine = await MakeupEngine.create(canvasRef.current!, { onLoad });
        if (cancelled) return engine.dispose();
        engine.onStats(onStats);
        engineRef.current = engine;
        await engine.start();
        if (!cancelled) setEngine(engine);
      } catch (e) {
        if (!cancelled) setStatus({ kind: 'error', message: describeError(e) });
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
    const apply = (category: EffectCategory, l: LayerState): void =>
      engine.setEffect(category, l.on ? { hex: l.hex, opacity: l.opacity, finish: l.finish } : null);
    apply('lipstick', lipstick);
    apply('blush', blush);
    apply('eyeshadow', eyeshadow);
    apply('hair', hair);
    engine.setShowLandmarks(showLandmarks);
    engine.setHairEvery(hairEvery);
  }, [status, lipstick, blush, eyeshadow, hair, showLandmarks, hairEvery]);

  return (
    <div className="camera">
      <canvas ref={canvasRef} className={`camera__canvas${status.kind === 'running' ? ' camera__canvas--live' : ''}`} />
      {status.kind === 'loading' && <LoadingScreen stage={status.stage} progress={status.progress} />}
      {status.kind === 'error' && (
        <div className="camera__overlay camera__overlay--error">
          <p>{status.message}</p>
          <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
            Coba lagi
          </button>
        </div>
      )}
    </div>
  );
}
