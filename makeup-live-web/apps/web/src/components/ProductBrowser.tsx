import type { Finish } from '@makeup-live/engine';
import { useMemo } from 'react';
import { findShade, formatPrice, productsFor, searchProducts } from '../catalog/select';
import type { Catalog, CategoryCode, Product, Shade } from '../catalog/types';
import { useTryOnStore } from '../store/tryOnStore';

const FINISH_LABEL: Record<Finish, string> = { matte: 'Matte', satin: 'Satin', glossy: 'Glossy', shimmer: 'Shimmer' };

/** Titik warna yang ditampilkan di kartu sebelum diringkas jadi "+N". */
const CARD_DOTS = 5;

function brandName(catalog: Catalog, code: string): string {
  return catalog.brands.find((b) => b.code === code)?.name ?? code;
}

/** Deskripsi dari katalog, atau ringkasan otomatis dari data produk (tanpa klaim yang tidak ada di data). */
function describe(catalog: Catalog, product: Product): string {
  if (product.description) return product.description;
  const category = catalog.categories.find((c) => c.code === product.category_code)?.name ?? '';
  const finishes = [...new Set(product.shades.map((s) => FINISH_LABEL[s.finish]))].join(' / ');
  return `${category} ${finishes.toLowerCase()} dari ${brandName(catalog, product.brand_code)} dengan ${product.shades.length} pilihan warna. Coba warnanya langsung di kamera, lalu cek warna aslinya di toko resmi.`;
}

/** Ilustrasi kemasan per kategori, diwarnai shade; dipakai bila katalog tidak punya foto produk. */
function ProductArt({ category, shades }: { category: CategoryCode; shades: Shade[] }) {
  const c = (i: number): string => shades[i % shades.length]?.hex ?? '#999999';
  return (
    <svg viewBox="0 0 100 100" className="product-art" aria-hidden="true">
      <defs>
        <radialGradient id={`bg-${category}-${c(0).slice(1)}`} cx="50%" cy="40%" r="70%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="1" stopColor={c(0)} stopOpacity="0.22" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#bg-${category}-${c(0).slice(1)})`} />
      {category === 'lipstick' && (
        <g>
          <path d="M42 22 L58 30 L58 48 L42 48 Z" fill={c(0)} />
          <rect x="40" y="46" width="20" height="12" rx="1.5" fill="#d9b46a" />
          <rect x="38" y="57" width="24" height="25" rx="2" fill="#2a1c22" />
          <rect x="38" y="57" width="4" height="25" fill="#ffffff" opacity="0.12" />
        </g>
      )}
      {category === 'blush' && (
        <g>
          <circle cx="50" cy="52" r="28" fill="#2a1c22" />
          <circle cx="50" cy="52" r="22" fill={c(0)} />
          <ellipse cx="43" cy="45" rx="8" ry="4" fill="#ffffff" opacity="0.18" />
        </g>
      )}
      {category === 'eyeshadow' && (
        <g>
          <rect x="20" y="28" width="60" height="44" rx="5" fill="#2a1c22" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={25 + (i % 2) * 26} y={33 + Math.floor(i / 2) * 18} width="24" height="16" rx="3" fill={c(i)} />
          ))}
        </g>
      )}
      {category === 'eyebrow' && (
        <g transform="rotate(-35 50 50)">
          <rect x="22" y="45" width="46" height="10" rx="1.5" fill="#2a1c22" />
          <rect x="22" y="45" width="46" height="3" fill="#ffffff" opacity="0.12" />
          <rect x="68" y="45" width="6" height="10" fill="#d9b46a" />
          <path d="M74 45 L86 50 L74 55 Z" fill="#e8d2b8" />
          <path d="M82 48.3 L86 50 L82 51.7 Z" fill={c(0)} />
          <path d="M18 45 h4 v10 h-4 a2 2 0 0 1 -2 -2 v-6 a2 2 0 0 1 2 -2 z" fill={c(0)} />
        </g>
      )}
      {category === 'hair' && (
        <g>
          <rect x="44" y="18" width="12" height="10" rx="2" fill="#2a1c22" />
          <path d="M38 30 h24 l4 8 v40 a4 4 0 0 1 -4 4 h-24 a4 4 0 0 1 -4 -4 v-40 z" fill="#f1ebe6" />
          <rect x="34" y="46" width="32" height="22" fill={c(0)} />
        </g>
      )}
    </svg>
  );
}

function ProductImage({ product, shades }: { product: Product; shades?: Shade[] }) {
  if (product.image_url) return <img className="product-img" src={product.image_url} alt="" loading="lazy" />;
  return <ProductArt category={product.category_code} shades={shades ?? product.shades} />;
}

function ProductCard({ catalog, product, activeShade }: { catalog: Catalog; product: Product; activeShade: Shade | null }) {
  const open = useTryOnStore((s) => s.setProductOpen);
  const price = formatPrice(product.price);
  const rest = product.shades.length - CARD_DOTS;
  return (
    <button
      type="button"
      className="product-card"
      aria-current={activeShade ? 'true' : undefined}
      onClick={() => open(product.code)}
    >
      <span className="product-card__img">
        <ProductImage product={product} shades={activeShade ? [activeShade, ...product.shades] : undefined} />
        {activeShade && <span className="product-card__badge">Dicoba</span>}
      </span>
      <span className="product-card__brand">{brandName(catalog, product.brand_code)}</span>
      <span className="product-card__name">{product.name}</span>
      {price && <span className="product-card__price">{price}</span>}
      <span className="product-card__colors" aria-label={`${product.shades.length} warna`}>
        {product.shades.slice(0, CARD_DOTS).map((s) => (
          <i key={s.code} style={{ background: s.hex }} />
        ))}
        {rest > 0 && <small>+{rest}</small>}
      </span>
    </button>
  );
}

/** Kotak cari produk; dirender di kepala panel yang menempel (sticky) bersama tab. */
export function ProductSearch({ catalog, category }: { catalog: Catalog; category: CategoryCode }) {
  const query = useTryOnStore((s) => s.productQuery);
  const setQuery = useTryOnStore((s) => s.setProductQuery);
  const categoryName = catalog.categories.find((c) => c.code === category)?.name ?? '';
  return (
    <label className="search">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4.5 4.5" />
      </svg>
      <input
        type="search"
        value={query}
        placeholder={`Cari ${categoryName.toLowerCase()}, brand, atau warna`}
        aria-label={`Cari ${categoryName}`}
        onChange={(e) => setQuery(e.target.value)}
      />
    </label>
  );
}

function ProductGrid({ catalog, category }: { catalog: Catalog; category: CategoryCode }) {
  const query = useTryOnStore((s) => s.productQuery);
  const sel = useTryOnStore((s) => s.selection[category]);
  const { clear, setProductOpen } = useTryOnStore();
  const all = useMemo(() => productsFor(catalog, category, null), [catalog, category]);
  const products = useMemo(() => searchProducts(catalog, all, query), [catalog, all, query]);
  const active = sel ? findShade(catalog, sel) : null;

  return (
    <>
      {active && (
        <div className="trying">
          <span className={`swatch swatch--${active.shade.finish} swatch--mini`} style={{ background: active.shade.hex }} aria-hidden="true" />
          <button type="button" className="trying__text" onClick={() => setProductOpen(active.product.code)}>
            <strong>{active.shade.name}</strong> · {active.product.name}
          </button>
          <button type="button" className="link" onClick={() => clear(category)}>
            Lepas
          </button>
        </div>
      )}
      {!all.length && <p className="hint">Belum ada produk untuk kategori ini.</p>}
      {all.length > 0 && !products.length && <p className="hint">Tidak ada produk yang cocok dengan “{query}”.</p>}
      <div className="product-grid">
        {products.map((p) => (
          <ProductCard
            key={p.code}
            catalog={catalog}
            product={p}
            activeShade={active?.product.code === p.code ? active.shade : null}
          />
        ))}
      </div>
    </>
  );
}

function ProductDetail({ catalog, product }: { catalog: Catalog; product: Product }) {
  const category = product.category_code;
  const sel = useTryOnStore((s) => s.selection[category]);
  const { toggleShade, clear, setProductOpen } = useTryOnStore();
  const current = sel?.product_code === product.code ? product.shades.find((s) => s.code === sel.shade_code) ?? null : null;
  const price = formatPrice(product.price);
  const categoryName = catalog.categories.find((c) => c.code === category)?.name ?? '';

  return (
    <div className="product-detail">
      <button type="button" className="back-btn" onClick={() => setProductOpen(null)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Semua {categoryName}
      </button>
      <div className="product-detail__head">
        <span className="product-detail__img">
          <ProductImage product={product} shades={current ? [current, ...product.shades] : undefined} />
        </span>
        <div className="product-detail__info">
          <span className="product-card__brand">{brandName(catalog, product.brand_code)}</span>
          <h2>{product.name}</h2>
          {price && <span className="product-detail__price">{price}</span>}
          {product.buy_url && (
            <a className="btn btn--small" href={product.buy_url} target="_blank" rel="noopener noreferrer">
              Beli
            </a>
          )}
        </div>
      </div>
      <p className="product-detail__desc">{describe(catalog, product)}</p>
      <div className="product-detail__shades">
        <div className="product-detail__shade-head">
          <span>Pilih warna</span>
          <span className="hint">
            {current ? `${current.name} · ${FINISH_LABEL[current.finish]}` : `${product.shades.length} warna`}
          </span>
        </div>
        <div className="shade-grid">
          <button
            type="button"
            className="swatch swatch--none"
            aria-label="Tanpa efek"
            aria-pressed={!current}
            onClick={() => current && clear(category)}
          />
          {product.shades.map((s) => (
            <button
              key={s.code}
              type="button"
              className={`swatch swatch--${s.finish}`}
              style={{ background: s.hex }}
              aria-label={`${product.name} ${s.name}`}
              aria-pressed={current?.code === s.code}
              title={s.name}
              onClick={() => toggleShade(category, product.code, s.code)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Daftar produk (cari + kartu) → detail produk (deskripsi + pilihan warna) untuk satu kategori. */
export function ProductBrowser({ catalog, category }: { catalog: Catalog; category: CategoryCode }) {
  const openCode = useTryOnStore((s) => s.productOpen);
  const product = openCode ? catalog.products.find((p) => p.code === openCode && p.category_code === category) : undefined;
  return product ? <ProductDetail catalog={catalog} product={product} /> : (
    <ProductGrid catalog={catalog} category={category} />
  );
}
