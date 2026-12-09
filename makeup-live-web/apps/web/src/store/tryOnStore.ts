import type { FaceShapeResult, MakeupEngine } from '@makeup-live/engine';
import type { HairAsset } from '../data/hairAssets';
import { create } from 'zustand';
import type { SelectionMap } from '../catalog/select';
import type { Catalog, CategoryCode } from '../catalog/types';

/** Tab panel: kategori katalog atau fitur bentuk wajah. */
export type TabCode = CategoryCode | 'face-shape';

export type HairLoad =
  | { state: 'idle' }
  | { state: 'loading'; progress: number | null }
  | { state: 'ready' }
  | { state: 'error'; message: string };

interface TryOnState {
  catalog: Catalog | null;
  tab: TabCode;
  /** Filter brand per tab; null = semua brand. */
  brandFilter: Partial<Record<CategoryCode, string | null>>;
  selection: SelectionMap;
  compare: boolean;
  /** Engine yang sedang berjalan (null sebelum kamera siap). */
  engine: MakeupEngine | null;
  hairLoad: HairLoad;
  /** Hasil pindai bentuk wajah terakhir (tetap ada saat pindah tab). */
  faceShape: FaceShapeResult | null;
  /** Aset gaya rambut yang tersedia (dari manifest). */
  hairAssets: HairAsset[];
  /** Kode gaya rambut yang sedang dicoba (overlay 2D); null = tidak ada. */
  hairstyle: string | null;
  setCatalog: (catalog: Catalog) => void;
  setTab: (tab: TabCode) => void;
  setBrand: (category: CategoryCode, brand: string | null) => void;
  /** Pilih shade; memilih shade yang sudah aktif = lepas. */
  toggleShade: (category: CategoryCode, productCode: string, shadeCode: string) => void;
  clear: (category: CategoryCode) => void;
  clearAll: () => void;
  setCompare: (on: boolean) => void;
  setEngine: (engine: MakeupEngine | null) => void;
  setHairLoad: (h: HairLoad) => void;
  setFaceShape: (r: FaceShapeResult | null) => void;
  setHairAssets: (assets: HairAsset[]) => void;
  setHairstyle: (code: string | null) => void;
}

export const useTryOnStore = create<TryOnState>((set) => ({
  catalog: null,
  tab: 'lipstick',
  brandFilter: {},
  selection: {},
  compare: false,
  engine: null,
  hairLoad: { state: 'idle' },
  faceShape: null,
  hairAssets: [],
  hairstyle: null,
  setCatalog: (catalog) =>
    set({ catalog, tab: catalog.categories[0]?.code ?? 'face-shape', selection: {}, brandFilter: {} }),
  setTab: (tab) => set({ tab }),
  setBrand: (category, brand) => set((s) => ({ brandFilter: { ...s.brandFilter, [category]: brand } })),
  toggleShade: (category, product_code, shade_code) =>
    set((s) => {
      const cur = s.selection[category];
      const same = cur?.product_code === product_code && cur.shade_code === shade_code;
      return { selection: { ...s.selection, [category]: same ? undefined : { product_code, shade_code } } };
    }),
  clear: (category) => set((s) => ({ selection: { ...s.selection, [category]: undefined } })),
  clearAll: () => set({ selection: {}, hairstyle: null }),
  setCompare: (compare) => set({ compare }),
  setEngine: (engine) => set({ engine }),
  setHairLoad: (hairLoad) => set({ hairLoad }),
  setFaceShape: (faceShape) => set({ faceShape }),
  setHairAssets: (hairAssets) => set({ hairAssets }),
  setHairstyle: (hairstyle) => set({ hairstyle }),
}));
