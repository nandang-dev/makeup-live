import { findShade } from '../catalog/select';
import type { Catalog } from '../catalog/types';
import { useLocale, useT } from '../i18n';
import { categoryName } from '../i18n/catalog';
import { useTryOnStore, type TabCode } from '../store/tryOnStore';
import { FaceShapePanel } from './FaceShapePanel';
import { ProductBrowser, ProductSearch } from './ProductBrowser';

function Tabs({ catalog }: { catalog: Catalog }) {
  const { tab, setTab, selection } = useTryOnStore();
  const t = useT();
  const locale = useLocale();
  const tabs: { code: TabCode; name: string; dot: string | null }[] = [
    ...catalog.categories.map((c) => {
      const sel = selection[c.code];
      return { code: c.code as TabCode, name: categoryName(c, locale, t), dot: sel ? (findShade(catalog, sel)?.shade.hex ?? null) : null };
    }),
    { code: 'face-shape', name: t('tabs.hairstyle'), dot: null },
  ];
  return (
    <div className="cat-tabs" role="tablist" aria-label={t('tabs.label')}>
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
  const t = useT();
  if (hairLoad.state === 'loading') {
    return (
      <span className="chip" role="status">
        <span className="spinner" aria-hidden="true" />
        {hairLoad.progress === null
          ? t('hairLoad.preparing')
          : t('hairLoad.loading', { pct: Math.round(hairLoad.progress * 100) })}
      </span>
    );
  }
  if (hairLoad.state === 'error') return <span className="chip chip--error">{t('hairLoad.error')}</span>;
  return null;
}

/** Panel bawah (HP) / samping (desktop): kategori → cari & kartu produk → detail produk + pilihan warna. */
export function TryOnPanel() {
  const catalog = useTryOnStore((s) => s.catalog);
  const tab = useTryOnStore((s) => s.tab);
  const productOpen = useTryOnStore((s) => s.productOpen);
  const t = useT();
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
      <p className="disclaimer">{t('panel.disclaimer')}</p>
    </div>
  );
}
