import { findShade } from '../catalog/select';
import type { Catalog } from '../catalog/types';
import { useTryOnStore, type TabCode } from '../store/tryOnStore';
import { FaceShapePanel } from './FaceShapePanel';
import { ProductBrowser, ProductSearch } from './ProductBrowser';

function Tabs({ catalog }: { catalog: Catalog }) {
  const { tab, setTab, selection } = useTryOnStore();
  const tabs: { code: TabCode; name: string; dot: string | null }[] = [
    ...catalog.categories.map((c) => {
      const sel = selection[c.code];
      return { code: c.code as TabCode, name: c.name, dot: sel ? (findShade(catalog, sel)?.shade.hex ?? null) : null };
    }),
    { code: 'face-shape', name: 'Gaya Rambut', dot: null },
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

/** Panel bawah (HP) / samping (desktop): kategori → cari & kartu produk → detail produk + pilihan warna. */
export function TryOnPanel() {
  const catalog = useTryOnStore((s) => s.catalog);
  const tab = useTryOnStore((s) => s.tab);
  const productOpen = useTryOnStore((s) => s.productOpen);
  if (!catalog) return null;
  return (
    <div className="panel">
      {/* Tab + kotak cari menempel di atas panel; hanya daftar produk yang digulir. */}
      <div className="panel__head">
        <Tabs catalog={catalog} />
        {tab !== 'face-shape' && !productOpen && <ProductSearch catalog={catalog} category={tab} />}
      </div>
      {tab === 'face-shape' ? (
        <FaceShapePanel />
      ) : (
        <>
          <ProductBrowser key={tab} catalog={catalog} category={tab} />
          {tab === 'hair' && <HairLoadNote />}
        </>
      )}
      <p className="disclaimer">
        Demo / Showcase · Merek dan produk milik pemiliknya masing-masing; aplikasi ini tidak berafiliasi. Warna dan
        harga adalah perkiraan, cek di toko resmi. Video diproses di perangkat Anda dan tidak dikirim ke server.
      </p>
    </div>
  );
}
