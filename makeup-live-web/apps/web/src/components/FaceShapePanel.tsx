import { useEffect, useState } from 'react';
import { FACE_SHAPE_GUIDE, type StyleTip } from '../data/hairstyles';
import { useTryOnStore } from '../store/tryOnStore';
import { HairstyleTryOn } from './HairstyleTryOn';

const NO_RECOMMENDATION: ReadonlySet<string> = new Set();

type ScanState = { kind: 'idle' } | { kind: 'scanning'; progress: number };

function TipList({ tips }: { tips: StyleTip[] }) {
  const assets = useTryOnStore((s) => s.hairAssets);
  const hairstyle = useTryOnStore((s) => s.hairstyle);
  const setHairstyle = useTryOnStore((s) => s.setHairstyle);
  return (
    <ul className="tips">
      {tips.map((t) => {
        // Tombol "Coba" hanya muncul bila ada aset gaya rambut dengan tag yang sama.
        const asset = t.tag ? assets.find((a) => a.tags.includes(t.tag!)) : undefined;
        return (
          <li key={t.name}>
            <div className="tips__text">
              <strong>{t.name}</strong>
              <span>{t.why}</span>
            </div>
            {asset && (
              <button
                type="button"
                className="chip-btn"
                aria-pressed={hairstyle === asset.code}
                onClick={() => setHairstyle(hairstyle === asset.code ? null : asset.code)}
              >
                Coba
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
  const recommended = result
    ? new Set(FACE_SHAPE_GUIDE[result.shape].hair.flatMap((t) => (t.tag ? [t.tag] : [])))
    : NO_RECOMMENDATION;
  const views: { code: HairView; name: string }[] = [
    { code: 'try', name: 'Coba Gaya' },
    { code: 'analyze', name: 'Analisis Wajah' },
  ];
  return (
    <>
      <div className="seg" role="tablist" aria-label="Gaya rambut">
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
          Analisis bentuk wajah
        </button>
        <span className="hint">Rekomendasi gaya rambut</span>
      </section>
    );
  }

  if (scan.kind === 'scanning') {
    return (
      <section className="panel__row" role="status">
        <div className="scan">
          <div className="scan__bar" style={{ width: `${Math.round(scan.progress * 100)}%` }} />
        </div>
        <span className="hint">Lihat lurus ke kamera, jangan menoleh…</span>
        <button type="button" className="link" onClick={() => engine?.cancelFaceShapeScan()}>
          Batal
        </button>
      </section>
    );
  }

  if (!result) return null;
  const { shape, metrics } = result;
  const guide = FACE_SHAPE_GUIDE[shape];
  return (
    <section className="shape-card">
      <header className="shape-card__head">
        <div>
          <span className="hint">Bentuk wajah Anda</span>
          <h2>{guide.label}</h2>
        </div>
        <button type="button" className="link" onClick={start}>
          Ulangi
        </button>
      </header>
      <p className="shape-card__desc">{guide.description}</p>
      <h3 className="shape-card__sub">Gaya rambut yang cocok</h3>
      <TipList tips={guide.hair} />
      <p className="shape-card__avoid">
        <strong>Hindari:</strong> {guide.hairAvoid}
      </p>
      {/* Metrik mentah untuk kalibrasi ambang selama uji POC. */}
      <p className="shape-card__metrics">
        P/L {metrics.lengthRatio.toFixed(2)} · dahi {metrics.foreheadRatio.toFixed(2)} · rahang{' '}
        {metrics.jawRatio.toFixed(2)} · dagu {metrics.chinAngle.toFixed(0)}°
      </p>
    </section>
  );
}
