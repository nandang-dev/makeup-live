import { useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { useTryOnStore } from '../store/tryOnStore';
import { composeSnapshot, shareOrDownload } from '../util/snapshot';

/** Tombol mengambang di atas kamera: bandingkan (tahan), reset, snapshot. */
export function CameraActions() {
  const { engine, catalog, selection, hairstyle, setCompare, clearAll } = useTryOnStore();
  const compare = useTryOnStore((s) => s.compare);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const hasEffect = Object.values(selection).some(Boolean) || hairstyle !== null;

  const flash = (msg: string): void => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const snap = async (): Promise<void> => {
    if (!engine || busy) return;
    setBusy(true);
    try {
      const appName = catalog?.theme.app_name ?? 'Makeup Live';
      const blob = await composeSnapshot(await engine.snapshot(), `${appName} · Demo`);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const outcome = await shareOrDownload(blob, `makeup-live-${stamp}.png`, appName);
      if (outcome === 'downloaded') flash('Foto tersimpan');
    } catch {
      flash('Foto gagal diambil');
    } finally {
      setBusy(false);
    }
  };

  const hold = {
    onPointerDown: (e: PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      setCompare(true);
    },
    onPointerUp: () => setCompare(false),
    onPointerCancel: () => setCompare(false),
    onLostPointerCapture: () => setCompare(false),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') setCompare(true);
    },
    onKeyUp: () => setCompare(false),
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  };

  return (
    <>
      <div className="cam-actions">
        {hasEffect && (
          <button type="button" className="cam-btn" aria-pressed={compare} {...hold}>
            {compare ? 'Sebelum' : 'Tahan: bandingkan'}
          </button>
        )}
        {hasEffect && (
          <button type="button" className="cam-btn" onClick={clearAll}>
            Hapus semua
          </button>
        )}
        <button type="button" className="cam-btn cam-btn--primary" disabled={!engine || busy} onClick={() => void snap()}>
          {busy ? 'Menyimpan…' : 'Ambil foto'}
        </button>
      </div>
      {compare && <div className="compare-badge">Tanpa makeup</div>}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
