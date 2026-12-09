import { useEffect, useState } from 'react';
import { FACE_SHAPE_GUIDE, type StyleTip } from '../data/hairstyles';
import { useLocale, useT } from '../i18n';
import { useTryOnStore } from '../store/tryOnStore';
import { HairstyleTryOn } from './HairstyleTryOn';

const NO_RECOMMENDATION: ReadonlySet<string> = new Set();

type ScanState = { kind: 'idle' } | { kind: 'scanning'; progress: number };

function TipList({ tips }: { tips: StyleTip[] }) {
  const assets = useTryOnStore((s) => s.hairAssets);
  const hairstyle = useTryOnStore((s) => s.hairstyle);
  const setHairstyle = useTryOnStore((s) => s.setHairstyle);
  const t = useT();
  return (
    <ul className="tips">
      {tips.map((tip) => {
        // Tombol "Coba" hanya muncul bila ada aset gaya rambut dengan tag yang sama.
        const asset = tip.tag ? assets.find((a) => a.tags.includes(tip.tag!)) : undefined;
        return (
          <li key={tip.name}>
            <div className="tips__text">
              <strong>{tip.name}</strong>
              <span>{tip.why}</span>
            </div>
            {asset && (
              <button
                type="button"
                className="chip-btn"
                aria-pressed={hairstyle === asset.code}
                onClick={() => setHairstyle(hairstyle === asset.code ? null : asset.code)}
              >
                {t('scan.try')}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type HairView = 'try' | 'analyze';

/** Tab Gaya Rambut: sub-tab "Coba Gaya" (kartu gaya rambut) dan "Analisis Wajah" (pindai → rekomendasi). */
export function FaceShapePanel() {
  const result = useTryOnStore((s) => s.faceShape);
  const [view, setView] = useState<HairView>('try');
  const t = useT();
  // Tag sama di semua bahasa: cukup ambil dari panduan bahasa sumber.
  const recommended = result
    ? new Set(FACE_SHAPE_GUIDE.id[result.shape].hair.flatMap((t) => (t.tag ? [t.tag] : [])))
    : NO_RECOMMENDATION;
  const views: { code: HairView; name: string }[] = [
    { code: 'try', name: t('hair.viewTry') },
    { code: 'analyze', name: t('hair.viewAnalyze') },
  ];
  return (
    <>
      <div className="seg" role="tablist" aria-label={t('hair.views')}>
        {views.map((v) => (
          <button
            key={v.code}
            type="button"
            role="tab"
            className="seg__btn"
            aria-selected={view === v.code}
            onClick={() => setView(v.code)}
          >
            {v.name}
          </button>
        ))}
      </div>
      {view === 'try' ? <HairstyleTryOn recommended={recommended} /> : <FaceShapeScan />}
    </>
  );
}

/** Pindai bentuk wajah → rekomendasi gaya rambut (Fase 2b). */
function FaceShapeScan() {
  const engine = useTryOnStore((s) => s.engine);
  const result = useTryOnStore((s) => s.faceShape);
  const setResult = useTryOnStore((s) => s.setFaceShape);
  const [scan, setScan] = useState<ScanState>({ kind: 'idle' });
  const t = useT();
  const locale = useLocale();

  // Batalkan pemindaian bila komponen dilepas atau engine berganti.
  useEffect(() => () => engine?.cancelFaceShapeScan(), [engine]);

  const start = (): void => {
    if (!engine) return;
    setScan({ kind: 'scanning', progress: 0 });
    engine
      .scanFaceShape((progress) => setScan({ kind: 'scanning', progress }))
      .then((r) => setResult(r))
      .catch(() => {})
      .finally(() => setScan({ kind: 'idle' }));
  };

  if (scan.kind === 'idle' && !result) {
    return (
      <section className="panel__row">
        <button type="button" className="btn btn--small" disabled={!engine} onClick={start}>
          {t('scan.start')}
        </button>
        <span className="hint">{t('scan.hint')}</span>
      </section>
    );
  }

  if (scan.kind === 'scanning') {
    return (
      <section className="panel__row" role="status">
        <div className="scan">
          <div className="scan__bar" style={{ width: `${Math.round(scan.progress * 100)}%` }} />
        </div>
        <span className="hint">{t('scan.lookStraight')}</span>
        <button type="button" className="link" onClick={() => engine?.cancelFaceShapeScan()}>
          {t('scan.cancel')}
        </button>
      </section>
    );
  }

  if (!result) return null;
  const { shape, metrics } = result;
  const guide = FACE_SHAPE_GUIDE[locale][shape];
  return (
    <section className="shape-card">
      <header className="shape-card__head">
        <div>
          <span className="hint">{t('scan.yourShape')}</span>
          <h2>{guide.label}</h2>
        </div>
        <button type="button" className="link" onClick={start}>
          {t('scan.redo')}
        </button>
      </header>
      <p className="shape-card__desc">{guide.description}</p>
      <h3 className="shape-card__sub">{t('scan.suitable')}</h3>
      <TipList tips={guide.hair} />
      <p className="shape-card__avoid">
        <strong>{t('scan.avoid')}</strong> {guide.hairAvoid}
      </p>
      {/* Metrik mentah untuk kalibrasi ambang selama uji POC. */}
      <p className="shape-card__metrics">
        {t('scan.metrics', {
          length: metrics.lengthRatio.toFixed(2),
          forehead: metrics.foreheadRatio.toFixed(2),
          jaw: metrics.jawRatio.toFixed(2),
          chin: metrics.chinAngle.toFixed(0),
        })}
      </p>
    </section>
  );
}
