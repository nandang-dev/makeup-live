import type { OverlayAnchors } from '@makeup-live/engine';

/** Gaya overlay yang bisa dicoba langsung di kamera. Aset grayscale: abu 50% = warna terpilih. */
export interface OverlayStyle {
  code: string;
  name: string;
  src: string;
  anchors: OverlayAnchors;
  /** true = aset masih placeholder buatan sendiri, bukan ilustrasi final. */
  placeholder: boolean;
}

/** Jangkar standar aset kanvas 1000×1300 (lihat plan/overlay-aset.md). */
const STD_ANCHORS: OverlayAnchors = { forehead: [500, 330], chin: [500, 800], right: [300, 560], left: [700, 560] };

export const HIJAB_STYLES: readonly OverlayStyle[] = [
  { code: 'pashmina', name: 'Pashmina', src: '/overlays/hijab-pashmina.svg', anchors: STD_ANCHORS, placeholder: true },
  { code: 'segi-empat', name: 'Segi Empat', src: '/overlays/hijab-segi-empat.svg', anchors: STD_ANCHORS, placeholder: true },
];

export const HIJAB_COLORS: readonly { name: string; hex: string }[] = [
  { name: 'Krem', hex: '#D6C4AA' },
  { name: 'Hitam', hex: '#2A2A2E' },
  { name: 'Navy', hex: '#28304A' },
  { name: 'Dusty Pink', hex: '#C48A93' },
  { name: 'Sage', hex: '#9AA88E' },
  { name: 'Mocca', hex: '#8A6A55' },
  { name: 'Maroon', hex: '#6E2A35' },
  { name: 'Putih', hex: '#ECE8E2' },
];
