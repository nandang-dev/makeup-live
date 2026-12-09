import { useTryOnStore } from '../store/tryOnStore';

/** Coba gaya rambut langsung di kamera. `recommended` = tag gaya yang cocok untuk bentuk wajah terdeteksi. */
export function HairstyleTryOn({ recommended }: { recommended: ReadonlySet<string> }) {
  const assets = useTryOnStore((s) => s.hairAssets);
  const hairstyle = useTryOnStore((s) => s.hairstyle);
  const setHairstyle = useTryOnStore((s) => s.setHairstyle);
  const active = assets.find((a) => a.code === hairstyle);

  if (!assets.length) {
    return (
      <section className="hair-try">
        <strong>Coba gaya rambut</strong>
        <span className="hint">Belum ada aset gaya rambut. Tambahkan lewat alat ?tool=hair.</span>
      </section>
    );
  }

  // Gaya yang cocok dengan bentuk wajah ditaruh di depan.
  const sorted = [...assets].sort(
    (a, b) => Number(b.tags.some((t) => recommended.has(t))) - Number(a.tags.some((t) => recommended.has(t))),
  );
  return (
    <section className="hair-try">
      <strong>Coba gaya rambut</strong>
      <div className="chips" aria-label="Gaya rambut">
        <button type="button" className="chip-btn" aria-pressed={!hairstyle} onClick={() => setHairstyle(null)}>
          Rambut asli
        </button>
        {sorted.map((a) => (
          <button
            key={a.code}
            type="button"
            className="chip-btn"
            aria-pressed={hairstyle === a.code}
            onClick={() => setHairstyle(a.code)}
          >
            {a.name}
            {a.tags.some((t) => recommended.has(t)) && <span className="chip-btn__badge"> ★ Cocok</span>}
          </button>
        ))}
      </div>
      {active && (
        <p className="hint">
          Pratinjau 2D: rambut asli yang lebih panjang dari gaya ini tetap terlihat. Sumber foto: {active.source || 'tidak dicantumkan'}
        </p>
      )}
    </section>
  );
}
