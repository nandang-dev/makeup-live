import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { BACKGROUND_OPTIONS, type BackgroundCode } from '../data/backgrounds';
import { useT } from '../i18n';
import { useTryOnStore } from '../store/tryOnStore';
import { composeSnapshot, shareOrDownload } from '../util/snapshot';
import { BackgroundIcon, BlurIcon, CameraIcon, CompareIcon, NoneIcon, ResetIcon } from './icons';

/** Tombol ikon mengambang di atas kamera: bandingkan (tahan), reset, latar belakang, foto. */
export function CameraActions() {
  const { engine, catalog, selection, hairstyle, hair3dStyle, setCompare, clearAll } = useTryOnStore();
  const { background, backgroundLoad, setBackground } = useTryOnStore();
  const compare = useTryOnStore((s) => s.compare);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [bgOpen, setBgOpen] = useState(false);
  const bgRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const hasEffect = Object.values(selection).some(Boolean) || hairstyle !== null || hair3dStyle !== null;

  const flash = (msg: string): void => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  useEffect(() => {
    if (backgroundLoad === 'error') flash(t('actions.backgroundFailed'));
    // Sengaja hanya bergantung pada status (bukan `t`): ganti bahasa tidak boleh memunculkan toast lagi.
  }, [backgroundLoad]);

  // Tutup pilihan latar saat mengetuk di luar.
  useEffect(() => {
    if (!bgOpen) return;
    const close = (e: globalThis.PointerEvent): void => {
      if (!bgRef.current?.contains(e.target as Node)) setBgOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [bgOpen]);

  const snap = async (): Promise<void> => {
    if (!engine || busy) return;
    setBusy(true);
    try {
      const appName = catalog?.theme.app_name ?? 'Makeup Live';
      const blob = await composeSnapshot(await engine.snapshot(), `${appName} · Demo`);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const outcome = await shareOrDownload(blob, `makeup-live-${stamp}.png`, appName);
      if (outcome === 'downloaded') flash(t('actions.photoSaved'));
    } catch {
      flash(t('actions.photoFailed'));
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

  const bgLabel = t(`bg.${background}`);
  const pick = (code: BackgroundCode): void => setBackground(code);

  return (
    <>
      <div className="cam-actions">
        {hasEffect && (
          <button
            type="button"
            className="cam-btn"
            aria-pressed={compare}
            aria-label={t('actions.compare')}
            title={t('actions.compare')}
            {...hold}
          >
            <CompareIcon />
          </button>
        )}
        {hasEffect && (
          <button
            type="button"
            className="cam-btn"
            aria-label={t('actions.clearAll')}
            title={t('actions.clearAll')}
            onClick={clearAll}
          >
            <ResetIcon />
          </button>
        )}
        <div className="bg-menu" ref={bgRef}>
          {bgOpen && (
            <div className="bg-picker" role="radiogroup" aria-label={t('actions.background')}>
              {BACKGROUND_OPTIONS.map((o) => (
                <button
                  key={o.code}
                  type="button"
                  role="radio"
                  aria-checked={background === o.code}
                  aria-label={t(`bg.${o.code}`)}
                  title={t(`bg.${o.code}`)}
                  className="bg-picker__opt"
                  style={o.swatch ? { background: o.swatch } : undefined}
                  onClick={() => pick(o.code)}
                >
                  {o.code === 'none' && <NoneIcon />}
                  {o.code === 'blur' && <BlurIcon />}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className={`cam-btn${background !== 'none' ? ' cam-btn--on' : ''}`}
            aria-expanded={bgOpen}
            aria-label={t('actions.backgroundCurrent', { name: bgLabel })}
            title={t('actions.background')}
            disabled={!engine}
            onClick={() => setBgOpen((v) => !v)}
          >
            {backgroundLoad === 'loading' ? <span className="cam-btn__spin" aria-hidden="true" /> : <BackgroundIcon />}
          </button>
        </div>
        <button
          type="button"
          className="cam-btn cam-btn--primary"
          aria-label={busy ? t('actions.photoSaving') : t('actions.photo')}
          title={t('actions.photo')}
          disabled={!engine || busy}
          onClick={() => void snap()}
        >
          {busy ? <span className="cam-btn__spin" aria-hidden="true" /> : <CameraIcon />}
        </button>
      </div>
      {compare && <div className="compare-badge">{t('actions.compareBadge')}</div>}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
