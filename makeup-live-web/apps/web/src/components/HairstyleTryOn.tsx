import { HAIR3D_COLORS, HAIR_LENGTH_LABEL, type Hair3DManifest } from '../data/hair3dAssets';
import { useTryOnStore } from '../store/tryOnStore';

/** Rambut 3D: ikut menoleh/menunduk, tertutup kepala dengan benar. */
function Hairstyle3D({ manifest }: { manifest: Hair3DManifest }) {
  const style = useTryOnStore((s) => s.hair3dStyle);
  const color = useTryOnStore((s) => s.hair3dColor);
  const load = useTryOnStore((s) => s.hair3dLoad);
  const setStyle = useTryOnStore((s) => s.setHair3DStyle);
  const setColor = useTryOnStore((s) => s.setHair3DColor);
  const { source } = manifest;
  // Panjang dulu: paling terasa bedanya saat dicoba.
  const order = { long: 0, medium: 1, short: 2 } as const;
  const sorted = [...manifest.styles].sort((a, b) => order[a.length] - order[b.length]);

  return (
    <section className="hair-try">
      <strong>Coba gaya rambut 3D</strong>
      <div className="chips" aria-label="Gaya rambut">
        <button type="button" className="chip-btn" aria-pressed={!style} onClick={() => setStyle(null)}>
          Rambut asli
        </button>
        {sorted.map((a) => (
          <button
            key={a.code}
            type="button"
            className="chip-btn"
            aria-pressed={style === a.code}
            onClick={() => setStyle(a.code)}
          >
            {a.name} · {HAIR_LENGTH_LABEL[a.length]}
          </button>
        ))}
      </div>
      {style && (
        <div className="swatches" role="group" aria-label="Warna rambut">
          {HAIR3D_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              className="swatch"
              title={c.name}
              aria-label={c.name}
              aria-pressed={color === c.hex}
              style={{ background: c.hex }}
              onClick={() => setColor(c.hex)}
            />
          ))}
        </div>
      )}
      {load === 'loading' && <span className="hint">Memuat model rambut…</span>}
      {load === 'error' && <span className="hint">Model rambut gagal dimuat. Coba lagi.</span>}
      {source.author && (
        <p className="hint">
          Model rambut:{' '}
          {source.url ? (
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title || 'sumber'}
            </a>
          ) : (
            source.title
          )}{' '}
          oleh {source.author.replace(/\s*\(.*\)$/, '')} ({source.license.replace(/\s*\(.*\)$/, '')}).
        </p>
      )}
    </section>
  );
}

/** Coba gaya rambut langsung di kamera. `recommended` = tag gaya yang cocok untuk bentuk wajah terdeteksi. */
export function HairstyleTryOn({ recommended }: { recommended: ReadonlySet<string> }) {
  const assets = useTryOnStore((s) => s.hairAssets);
  const hairstyle = useTryOnStore((s) => s.hairstyle);
  const setHairstyle = useTryOnStore((s) => s.setHairstyle);
  const active = assets.find((a) => a.code === hairstyle);
  const hair3d = useTryOnStore((s) => s.hair3d);

  if (hair3d) return <Hairstyle3D manifest={hair3d} />;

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
