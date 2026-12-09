import { findShade } from '../catalog/select';
import type { Hair3DManifest } from '../data/hair3dAssets';
import { useT } from '../i18n';
import { useTryOnStore } from '../store/tryOnStore';

/** Rambut 3D: ikut menoleh/menunduk, tertutup kepala dengan benar. */
function Hairstyle3D({ manifest }: { manifest: Hair3DManifest }) {
  const style = useTryOnStore((s) => s.hair3dStyle);
  const load = useTryOnStore((s) => s.hair3dLoad);
  const setStyle = useTryOnStore((s) => s.setHair3DStyle);
  const catalog = useTryOnStore((s) => s.catalog);
  const dye = useTryOnStore((s) => s.selection.hair);
  const setTab = useTryOnStore((s) => s.setTab);
  const dyeShade = catalog && dye ? findShade(catalog, dye) : null;
  const t = useT();
  const hasDyeTab = !!catalog?.categories.some((c) => c.code === 'hair');
  const { source } = manifest;
  // Panjang dulu: paling terasa bedanya saat dicoba.
  const order = { long: 0, medium: 1, short: 2 } as const;
  const sorted = [...manifest.styles].sort((a, b) => order[a.length] - order[b.length]);

  return (
    <section className="hair-try hair-try--3d">
      <div className="style-grid" role="radiogroup" aria-label={t('hair.views')}>
        <button
          type="button"
          role="radio"
          className="style-card"
          aria-checked={!style}
          onClick={() => setStyle(null)}
        >
          <span className="style-card__img style-card__img--none" aria-hidden="true" />
          <span className="style-card__name">{t('hair3d.original')}</span>
        </button>
        {sorted.map((a) => (
          <button
            key={a.code}
            type="button"
            role="radio"
            className="style-card"
            aria-checked={style === a.code}
            onClick={() => setStyle(a.code)}
          >
            {a.thumb ? (
              <img className="style-card__img" src={a.thumb} alt="" loading="lazy" />
            ) : (
              <span className="style-card__img" aria-hidden="true" />
            )}
            <span className="style-card__name">{a.name}</span>
            <span className="style-card__meta">{t(`length.${a.length}`)}</span>
            {style === a.code && load === 'loading' && <span className="style-card__spinner" aria-label={t('hair3d.loading')} />}
          </button>
        ))}
      </div>
      {style && hasDyeTab && (
        <p className="hint">
          {t('hair3d.color', { name: dyeShade ? dyeShade.shade.name : t('hair3d.naturalBlack') })}{' '}
          <button type="button" className="link-btn" onClick={() => setTab('hair')}>
            {dyeShade ? t('hair3d.changeInDye') : t('hair3d.pickInDye')}
          </button>
        </p>
      )}
      {load === 'error' && <span className="hint">{t('hair3d.error')}</span>}
      {source.author && (
        <p className="hint">
          {t('hair3d.credit')}{' '}
          {source.url ? (
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title || t('hair3d.source')}
            </a>
          ) : (
            source.title
          )}{' '}
          {t('hair3d.creditBy', {
            author: source.author.replace(/\s*\(.*\)$/, ''),
            license: source.license.replace(/\s*\(.*\)$/, ''),
          })}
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
  const t = useT();

  if (hair3d) return <Hairstyle3D manifest={hair3d} />;

  if (!assets.length) {
    return (
      <section className="hair-try">
        <strong>{t('hair2d.title')}</strong>
        <span className="hint">{t('hair2d.noAssets')}</span>
      </section>
    );
  }

  // Gaya yang cocok dengan bentuk wajah ditaruh di depan.
  const sorted = [...assets].sort(
    (a, b) => Number(b.tags.some((tag) => recommended.has(tag))) - Number(a.tags.some((tag) => recommended.has(tag))),
  );
  return (
    <section className="hair-try">
      <strong>{t('hair2d.title')}</strong>
      <div className="chips" aria-label={t('hair.views')}>
        <button type="button" className="chip-btn" aria-pressed={!hairstyle} onClick={() => setHairstyle(null)}>
          {t('hair3d.original')}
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
            {a.tags.some((tag) => recommended.has(tag)) && <span className="chip-btn__badge"> {t('hair2d.match')}</span>}
          </button>
        ))}
      </div>
      {active && (
        <p className="hint">
          {t('hair2d.preview', { source: active.source || t('hair2d.noSource') })}
        </p>
      )}
    </section>
  );
}
