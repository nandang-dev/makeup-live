import { create } from 'zustand';

/** Alat uji (aktif dengan `?debug=1`): titik landmark, frekuensi segmentasi rambut, statistik fps. */
interface DebugState {
  enabled: boolean;
  showLandmarks: boolean;
  hairEvery: number;
  setShowLandmarks: (on: boolean) => void;
  setHairEvery: (n: number) => void;
}

export const useDebugStore = create<DebugState>((set) => ({
  enabled: new URLSearchParams(window.location.search).get('debug') === '1',
  showLandmarks: false,
  hairEvery: 1,
  setShowLandmarks: (showLandmarks) => set({ showLandmarks }),
  setHairEvery: (hairEvery) => set({ hairEvery }),
}));
