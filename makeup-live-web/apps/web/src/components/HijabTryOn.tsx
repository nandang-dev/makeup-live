import { HIJAB_COLORS, HIJAB_STYLES } from '../data/overlays';
import { useTryOnStore } from '../store/tryOnStore';

const DEFAULT_COLOR = HIJAB_COLORS[0]!.hex;

/** Coba hijab langsung di kamera: pilih gaya lalu warna. `recommended` = kode gaya yang cocok untuk bentuk wajah. */
export function HijabTryOn({ recommended }: { recommended: ReadonlySet<string> }) {
  const hijab = useTryOnStore((s) => s.hijab);
  const setHijab = useTryOnStore((s) => s.setHijab);
  const color = hijab?.color ?? DEFAULT_COLOR;

  return (
    <section className="hijab">
      <div className="hijab__head">
        <strong>Coba hijab</strong>
        {HIJAB_STYLES.some((s) => s.placeholder) && <span className="hint">ilustrasi sementara</span>}
      </div>
      <div className="chips" aria-label="Gaya hijab">
        <button type="button" className="chip-btn" aria-pressed={!hijab} onClick={() => setHijab(null)}>
          Tanpa hijab
        </button>
        {HIJAB_STYLES.map((s) => (
          <button
            key={s.code}
            type="button"
            className="chip-btn"
            aria-pressed={hijab?.style === s.code}
            onClick={() => setHijab({ style: s.code, color })}
          >
            {s.name}
            {recommended.has(s.code) && <span className="chip-btn__badge"> ★ Cocok</span>}
          </button>
        ))}
      </div>
      {hijab && (
        <div className="swatches" aria-label="Warna hijab">
          {HIJAB_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              className="swatch"
              style={{ background: c.hex }}
              aria-label={c.name}
              title={c.name}
              aria-pressed={c.hex === hijab.color}
              onClick={() => setHijab({ style: hijab.style, color: c.hex })}
            />
          ))}
        </div>
      )}
    </section>
  );
}
