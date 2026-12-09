import type { FaceShapeResult, MakeupEngine } from '@makeup-live/engine';
import type { BackgroundCode } from '../data/backgrounds';
import type { HairAsset } from '../data/hairAssets';
import type { Hair3DManifest } from '../data/hair3dAssets';
import { create } from 'zustand';
import { DEFAULT_ADJUST, type Adjust, type AdjustMap, type SelectionMap } from '../catalog/select';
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
  /** Produk yang sedang dibuka di halaman detail (tab aktif); null = daftar produk. */
  productOpen: string | null;
  /** Kata kunci pencarian produk di tab aktif (reset saat ganti tab). */
  productQuery: string;
  selection: SelectionMap;
  /** Intensitas & area per kategori (tetap saat ganti shade/produk). */
  adjust: AdjustMap;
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
  /** Gaya rambut 3D (dari manifest); null = belum ada aset. */
  hair3d: Hair3DManifest | null;
  /** Kode gaya rambut 3D yang sedang dicoba; null = rambut asli. */
  hair3dStyle: string | null;
  hair3dLoad: 'idle' | 'loading' | 'ready' | 'error';
  /** Latar belakang kamera (tidak ikut "Hapus semua", karena bukan efek makeup). */
  background: BackgroundCode;
  backgroundLoad: 'idle' | 'loading' | 'ready' | 'error';
  setCatalog: (catalog: Catalog) => void;
  setTab: (tab: TabCode) => void;
  setProductOpen: (code: string | null) => void;
  setProductQuery: (query: string) => void;
  /** Pilih shade; memilih shade yang sudah aktif = lepas. */
  toggleShade: (category: CategoryCode, productCode: string, shadeCode: string) => void;
  clear: (category: CategoryCode) => void;
  setAdjust: (category: CategoryCode, patch: Partial<Adjust>) => void;
  resetAdjust: (category: CategoryCode) => void;
  clearAll: () => void;
  setCompare: (on: boolean) => void;
  setEngine: (engine: MakeupEngine | null) => void;
  setHairLoad: (h: HairLoad) => void;
  setFaceShape: (r: FaceShapeResult | null) => void;
  setHairAssets: (assets: HairAsset[]) => void;
  setHairstyle: (code: string | null) => void;
  setHair3D: (manifest: Hair3DManifest | null) => void;
  setHair3DStyle: (code: string | null) => void;
  setHair3DLoad: (state: TryOnState['hair3dLoad']) => void;
  setBackground: (code: BackgroundCode) => void;
  setBackgroundLoad: (state: TryOnState['backgroundLoad']) => void;
}

export const useTryOnStore = create<TryOnState>((set) => ({
  catalog: null,
  tab: 'lipstick',
  productOpen: null,
  productQuery: '',
  selection: {},
  adjust: {},
  compare: false,
  engine: null,
  hairLoad: { state: 'idle' },
  faceShape: null,
  hairAssets: [],
  hairstyle: null,
  hair3d: null,
  hair3dStyle: null,
  hair3dLoad: 'idle',
  background: 'none',
  backgroundLoad: 'idle',
  setCatalog: (catalog) =>
    set({ catalog, tab: catalog.categories[0]?.code ?? 'face-shape', selection: {}, adjust: {}, productOpen: null, productQuery: '' }),
  setTab: (tab) => set({ tab, productOpen: null, productQuery: '' }),
  setProductOpen: (productOpen) => set({ productOpen }),
  setProductQuery: (productQuery) => set({ productQuery }),
  toggleShade: (category, product_code, shade_code) =>
    set((s) => {
      const cur = s.selection[category];
      const same = cur?.product_code === product_code && cur.shade_code === shade_code;
      return { selection: { ...s.selection, [category]: same ? undefined : { product_code, shade_code } } };
    }),
  clear: (category) => set((s) => ({ selection: { ...s.selection, [category]: undefined } })),
  setAdjust: (category, patch) =>
    set((s) => ({ adjust: { ...s.adjust, [category]: { ...DEFAULT_ADJUST, ...s.adjust[category], ...patch } } })),
  resetAdjust: (category) => set((s) => ({ adjust: { ...s.adjust, [category]: undefined } })),
  clearAll: () => set({ selection: {}, hairstyle: null, hair3dStyle: null }),
  setCompare: (compare) => set({ compare }),
  setEngine: (engine) => set({ engine }),
  setHairLoad: (hairLoad) => set({ hairLoad }),
  setFaceShape: (faceShape) => set({ faceShape }),
  setHairAssets: (hairAssets) => set({ hairAssets }),
  setHairstyle: (hairstyle) => set({ hairstyle }),
  setHair3D: (hair3d) => set({ hair3d }),
  setHair3DStyle: (hair3dStyle) => set({ hair3dStyle }),
  setHair3DLoad: (hair3dLoad) => set({ hair3dLoad }),
  setBackground: (background) => set({ background }),
  setBackgroundLoad: (backgroundLoad) => set({ backgroundLoad }),
}));
