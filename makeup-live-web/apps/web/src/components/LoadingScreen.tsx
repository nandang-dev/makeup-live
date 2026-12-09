import { useT, type MessageKey } from '../i18n';

/** Tahap layar loading awal (urutan tampil). */
export type BootStage = 'download' | 'init' | 'camera';

const STEPS: { stage: BootStage; label: MessageKey; hint: MessageKey }[] = [
  { stage: 'download', label: 'loading.download', hint: 'loading.downloadHint' },
  { stage: 'init', label: 'loading.init', hint: 'loading.initHint' },
  { stage: 'camera', label: 'loading.camera', hint: 'loading.cameraHint' },
];

export function LoadingScreen({ stage, progress }: { stage: BootStage; progress: number }) {
  const t = useT();
  const current = STEPS.findIndex((s) => s.stage === stage);
  // Bilah utama: unduhan = 0–80%, siapkan mesin = 80–90%, kamera = 90–100%.
  const overall = stage === 'download' ? progress * 0.8 : stage === 'init' ? 0.85 : 0.95;
  const percent = Math.round(overall * 100);

  return (
    <div className="loading" role="status" aria-live="polite">
      <div className="loading__mark" aria-hidden="true">
        <span className="loading__drop" />
      </div>
      <h2 className="loading__title">Makeup Live</h2>

      <div
        className="loading__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={t('loading.progress')}
      >
        <div className="loading__fill" style={{ width: `${percent}%` }} />
      </div>
      <div className="loading__percent">{percent}%</div>

      <ol className="loading__steps">
        {STEPS.map((s, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : 'pending';
          return (
            <li key={s.stage} className={`loading__step loading__step--${state}`}>
              <span className="loading__icon" aria-hidden="true">
                {state === 'done' ? '✓' : state === 'active' ? <span className="spinner" /> : '•'}
              </span>
              <span>
                <span className="loading__label">
                  {t(s.label)}
                  {s.stage === 'download' && state === 'active' && ` · ${Math.round(progress * 100)}%`}
                </span>
                {state === 'active' && <span className="loading__hint">{t(s.hint)}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
