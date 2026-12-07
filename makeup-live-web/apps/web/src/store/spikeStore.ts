import { create } from 'zustand';

/** Palet uji Fase 0 (belum katalog). Rambut sengaja warna gelap–medium (lihat overview §6). */
export const LIP_SWATCHES = ['#9B1B30', '#C2185B', '#B5654A', '#7A2E3B', '#E0607E'] as const;
export const HAIR_SWATCHES = ['#5A1A2B', '#4A2C1D', '#6B5A4E', '#1F2A4D', '#8A3B12'] as const;

interface LayerState {
  on: boolean;
  hex: string;
  opacity: number;
}

export type HairLoad =
  | { state: 'idle' }
  | { state: 'loading'; progress: number | null }
  | { state: 'ready' }
  | { state: 'error'; message: string };

interface SpikeState {
  lipstick: LayerState;
  hair: LayerState;
  showLandmarks: boolean;
  hairEvery: number;
  hairLoad: HairLoad;
  setHairLoad: (h: HairLoad) => void;
  setLayer: (key: 'lipstick' | 'hair', patch: Partial<LayerState>) => void;
  setShowLandmarks: (on: boolean) => void;
  setHairEvery: (n: number) => void;
}

export const useSpikeStore = create<SpikeState>((set) => ({
  lipstick: { on: true, hex: LIP_SWATCHES[0], opacity: 0.85 },
  hair: { on: false, hex: HAIR_SWATCHES[0], opacity: 0.8 },
  showLandmarks: false,
  hairEvery: 1,
  hairLoad: { state: 'idle' },
  setHairLoad: (hairLoad) => set({ hairLoad }),
  setLayer: (key, patch) => set((s) => ({ [key]: { ...s[key], ...patch } }) as Pick<SpikeState, typeof key>),
  setShowLandmarks: (showLandmarks) => set({ showLandmarks }),
  setHairEvery: (hairEvery) => set({ hairEvery }),
}));
