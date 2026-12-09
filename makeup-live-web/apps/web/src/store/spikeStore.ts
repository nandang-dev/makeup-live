import type { Finish, MakeupEngine } from '@makeup-live/engine';
import { create } from 'zustand';

/** Palet uji (belum katalog). Rambut sengaja warna gelap–medium (lihat overview §6). */
export const LIP_SWATCHES = ['#9B1B30', '#C2185B', '#B5654A', '#7A2E3B', '#E0607E'] as const;
export const BLUSH_SWATCHES = ['#E8737F', '#F09A8A', '#D9667A', '#C9705E', '#F4A6B8'] as const;
export const SHADOW_SWATCHES = ['#8A5A44', '#5B3A5E', '#C79A6B', '#3E4A61', '#B76E79'] as const;
export const HAIR_SWATCHES = ['#5A1A2B', '#4A2C1D', '#6B5A4E', '#1F2A4D', '#8A3B12'] as const;

export type LayerKey = 'lipstick' | 'blush' | 'eyeshadow' | 'hair';

export interface LayerState {
  on: boolean;
  hex: string;
  opacity: number;
  finish: Finish;
}

export type HairLoad =
  | { state: 'idle' }
  | { state: 'loading'; progress: number | null }
  | { state: 'ready' }
  | { state: 'error'; message: string };

interface SpikeState {
  lipstick: LayerState;
  blush: LayerState;
  eyeshadow: LayerState;
  hair: LayerState;
  showLandmarks: boolean;
  hairEvery: number;
  hairLoad: HairLoad;
  /** Engine yang sedang berjalan (null sebelum kamera siap); dipakai fitur seperti pindai bentuk wajah. */
  engine: MakeupEngine | null;
  setEngine: (engine: MakeupEngine | null) => void;
  setHairLoad: (h: HairLoad) => void;
  setLayer: (key: LayerKey, patch: Partial<LayerState>) => void;
  setShowLandmarks: (on: boolean) => void;
  setHairEvery: (n: number) => void;
}

export const useSpikeStore = create<SpikeState>((set) => ({
  lipstick: { on: true, hex: LIP_SWATCHES[0], opacity: 0.85, finish: 'matte' },
  blush: { on: false, hex: BLUSH_SWATCHES[0], opacity: 0.6, finish: 'matte' },
  eyeshadow: { on: false, hex: SHADOW_SWATCHES[0], opacity: 0.6, finish: 'matte' },
  hair: { on: false, hex: HAIR_SWATCHES[0], opacity: 0.8, finish: 'matte' },
  showLandmarks: false,
  hairEvery: 1,
  hairLoad: { state: 'idle' },
  engine: null,
  setEngine: (engine) => set({ engine }),
  setHairLoad: (hairLoad) => set({ hairLoad }),
  setLayer: (key, patch) => set((s) => ({ [key]: { ...s[key], ...patch } }) as Pick<SpikeState, typeof key>),
  setShowLandmarks: (showLandmarks) => set({ showLandmarks }),
  setHairEvery: (hairEvery) => set({ hairEvery }),
}));
