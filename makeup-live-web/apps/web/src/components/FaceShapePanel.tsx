import { useEffect, useState } from 'react';
import { FACE_SHAPE_GUIDE, type StyleTip } from '../data/hairstyles';
import { useTryOnStore } from '../store/tryOnStore';

type ScanState = { kind: 'idle' } | { kind: 'scanning'; progress: number };

type Tab = 'hair' | 'hijab';

function TipList({ tips }: { tips: StyleTip[] }) {
  return (
    <ul className="tips">
      {tips.map((t) => (
        <li key={t.name}>
          <strong>{t.name}</strong>
          <span>{t.why}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pindai bentuk wajah → rekomendasi gaya rambut & hijab (Fase 2b). */
export function FaceShapePanel() {
  const engine = useTryOnStore((s) => s.engine);
  const result = useTryOnStore((s) => s.faceShape);
  const setResult = useTryOnStore((s) => s.setFaceShape);
  const [scan, setScan] = useState<ScanState>({ kind: 'idle' });
  const [tab, setTab] = useState<Tab>('hair');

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
        <span className="hint">Rekomendasi gaya rambut &amp; hijab</span>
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
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'hair'} onClick={() => setTab('hair')}>
          Gaya rambut
        </button>
        <button type="button" role="tab" aria-selected={tab === 'hijab'} onClick={() => setTab('hijab')}>
          Gaya hijab
        </button>
      </div>
      <TipList tips={tab === 'hair' ? guide.hair : guide.hijab} />
      <p className="shape-card__avoid">
        <strong>Hindari:</strong> {tab === 'hair' ? guide.hairAvoid : guide.hijabAvoid}
      </p>
      {/* Metrik mentah untuk kalibrasi ambang selama uji POC. */}
      <p className="shape-card__metrics">
        P/L {metrics.lengthRatio.toFixed(2)} · dahi {metrics.foreheadRatio.toFixed(2)} · rahang{' '}
        {metrics.jawRatio.toFixed(2)} · dagu {metrics.chinAngle.toFixed(0)}°
      </p>
    </section>
  );
}
