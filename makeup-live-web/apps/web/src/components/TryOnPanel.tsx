import type { Finish } from '@makeup-live/engine';
import { brandsInCategory, findShade, formatPrice, productsFor } from '../catalog/select';
import type { Catalog, CategoryCode } from '../catalog/types';
import { useTryOnStore, type TabCode } from '../store/tryOnStore';
import { FaceShapePanel } from './FaceShapePanel';

const FINISH_LABEL: Record<Finish, string> = { matte: 'Matte', satin: 'Satin', glossy: 'Glossy', shimmer: 'Shimmer' };

function Tabs({ catalog }: { catalog: Catalog }) {
  const { tab, setTab, selection } = useTryOnStore();
  const tabs: { code: TabCode; name: string; dot: string | null }[] = [
    ...catalog.categories.map((c) => {
      const sel = selection[c.code];
      return { code: c.code as TabCode, name: c.name, dot: sel ? (findShade(catalog, sel)?.shade.hex ?? null) : null };
    }),
    { code: 'face-shape', name: '✦ Bentuk Wajah', dot: null },
  ];
  return (
    <div className="cat-tabs" role="tablist" aria-label="Kategori">
      {tabs.map((t) => (
        <button
          key={t.code}
          type="button"
          role="tab"
          aria-selected={tab === t.code}
          className="cat-tab"
          onClick={(e) => {
            setTab(t.code);
            e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
          }}
        >
          {t.dot && <span className="cat-tab__dot" style={{ background: t.dot }} aria-hidden="true" />}
          {t.name}
        </button>
      ))}
    </div>
  );
}

function BrandChips({ catalog, category }: { catalog: Catalog; category: CategoryCode }) {
  const active = useTryOnStore((s) => s.brandFilter[category] ?? null);
  const setBrand = useTryOnStore((s) => s.setBrand);
  const brands = brandsInCategory(catalog, category);
  if (brands.length < 2) return null;
  return (
    <div className="chips" aria-label="Brand">
      <button type="button" className="chip-btn" aria-pressed={active === null} onClick={() => setBrand(category, null)}>
        Semua
      </button>
      {brands.map((b) => (
        <button
          key={b.code}
          type="button"
          className="chip-btn"
          aria-pressed={active === b.code}
          onClick={() => setBrand(category, b.code)}
        >
          {b.name}
        </button>
      ))}
    </div>
  );
}

function ShadeStrip({ catalog, category }: { catalog: Catalog; category: CategoryCode }) {
  const brand = useTryOnStore((s) => s.brandFilter[category] ?? null);
  const sel = useTryOnStore((s) => s.selection[category]);
  const { toggleShade, clear } = useTryOnStore();
  const products = productsFor(catalog, category, brand);
  const brandName = (code: string): string => catalog.brands.find((b) => b.code === code)?.name ?? code;

  if (!products.length) return <p className="hint">Belum ada produk untuk kategori ini.</p>;
  return (
    <div className="shades">
      <button
        type="button"
        className="swatch swatch--none"
        aria-label="Tanpa efek"
        aria-pressed={!sel}
        onClick={() => clear(category)}
      />
      {products.map((p) => (
        <div key={p.code} className="shade-group">
          <span className="shade-group__name">
            {brandName(p.brand_code)} · {p.name}
          </span>
          <div className="shade-group__items">
            {p.shades.map((s) => {
              const on = sel?.product_code === p.code && sel.shade_code === s.code;
              return (
                <button
                  key={s.code}
                  type="button"
                  className={`swatch swatch--${s.finish}`}
                  style={{ background: s.hex }}
                  aria-label={`${p.name} ${s.name}`}
                  aria-pressed={on}
                  title={s.name}
                  onClick={() => toggleShade(category, p.code, s.code)}
                />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function HairLoadNote() {
  const hairLoad = useTryOnStore((s) => s.hairLoad);
  if (hairLoad.state === 'loading') {
    return (
      <span className="chip" role="status">
        <span className="spinner" aria-hidden="true" />
        {hairLoad.progress === null ? 'Menyiapkan model rambut…' : `Memuat model rambut ${Math.round(hairLoad.progress * 100)}%`}
      </span>
    );
  }
  if (hairLoad.state === 'error') return <span className="chip chip--error">Model rambut gagal dimuat. Pilih warna lagi untuk mencoba ulang.</span>;
  return null;
}

function ShadeInfo({ catalog, category }: { catalog: Catalog; category: CategoryCode }) {
  const sel = useTryOnStore((s) => s.selection[category]);
  const found = sel ? findShade(catalog, sel) : null;
  if (!found) return <p className="shade-info shade-info--empty">Pilih warna untuk mencobanya langsung di wajah Anda.</p>;
  const { product, shade } = found;
  const brand = catalog.brands.find((b) => b.code === product.brand_code);
  const price = formatPrice(product.price);
  return (
    <div className="shade-info">
      <span className={`swatch swatch--${shade.finish} swatch--static`} style={{ background: shade.hex }} aria-hidden="true" />
      <div className="shade-info__text">
        <strong>{shade.name}</strong>
        <span>
          {brand?.name} · {product.name} · {FINISH_LABEL[shade.finish]}
        </span>
        {price && <span className="shade-info__price">{price}</span>}
      </div>
      {product.buy_url && (
        <a className="btn btn--small" href={product.buy_url} target="_blank" rel="noopener noreferrer">
          Beli
        </a>
      )}
    </div>
  );
}

/** Panel bawah (HP) / samping (desktop): kategori → brand → shade → info produk. */
export function TryOnPanel() {
  const catalog = useTryOnStore((s) => s.catalog);
  const tab = useTryOnStore((s) => s.tab);
  if (!catalog) return null;
  return (
    <div className="panel">
      <Tabs catalog={catalog} />
      {tab === 'face-shape' ? (
        <FaceShapePanel />
      ) : (
        <>
          <BrandChips catalog={catalog} category={tab} />
          <ShadeStrip catalog={catalog} category={tab} />
          {tab === 'hair' && <HairLoadNote />}
          <ShadeInfo catalog={catalog} category={tab} />
        </>
      )}
      <p className="disclaimer">
        Demo / Showcase · Merek dan produk milik pemiliknya masing-masing; aplikasi ini tidak berafiliasi. Warna dan
        harga adalah perkiraan, cek di toko resmi. Video diproses di perangkat Anda dan tidak dikirim ke server.
      </p>
    </div>
  );
}
