import type { FaceShape } from '@makeup-live/engine';

/** Satu saran gaya beserta alasannya (ditampilkan ke pengguna). */
export interface StyleTip {
  name: string;
  why: string;
  /** Tag gaya (mis. `bob`) untuk dicocokkan dengan aset di manifest gaya rambut; bisa dicoba bila ada asetnya. */
  tag?: string;
}

export interface FaceShapeGuide {
  label: string;
  description: string;
  hair: StyleTip[];
  hairAvoid: string;
}

/** Panduan umum per bentuk wajah. Konten, bukan logika engine: bisa diganti per katalog nanti. */
export const FACE_SHAPE_GUIDE: Record<FaceShape, FaceShapeGuide> = {
  oval: {
    label: 'Oval',
    description: 'Proporsi seimbang: dahi sedikit lebih lebar dari rahang, dagu membulat lembut.',
    hair: [
      { name: 'Long layers', why: 'Menjaga proporsi alami sambil menambah gerak.', tag: 'long-layers' },
      { name: 'Bob sebahu', why: 'Wajah oval cocok dengan hampir semua panjang; bob memberi kesan segar.', tag: 'bob' },
      { name: 'Curtain bangs', why: 'Membingkai mata tanpa menutupi proporsi wajah.', tag: 'curtain-bangs' },
      { name: 'Pixie cut', why: 'Menonjolkan tulang pipi dan mata.', tag: 'pixie' },
    ],
    hairAvoid: 'Poni tebal yang menutupi seluruh dahi, karena menyembunyikan proporsi yang sudah seimbang.',
  },
  round: {
    label: 'Bulat',
    description: 'Panjang dan lebar wajah hampir sama, pipi penuh, rahang membulat.',
    hair: [
      { name: 'Long layers melewati dagu', why: 'Garis vertikal membuat wajah terlihat lebih panjang.', tag: 'long-layers' },
      { name: 'Belah samping + poni samping', why: 'Garis diagonal memecah kesan bulat.', tag: 'side-bangs' },
      { name: 'Lob asimetris', why: 'Ujung yang tidak rata menambah sudut.', tag: 'lob' },
      { name: 'Volume di puncak kepala', why: 'Menambah tinggi sehingga wajah terlihat lebih oval.' },
    ],
    hairAvoid: 'Bob sedagu dan poni rata tebal, karena menegaskan lebar wajah.',
  },
  square: {
    label: 'Kotak',
    description: 'Dahi, tulang pipi, dan rahang hampir sama lebar; sudut rahang tegas.',
    hair: [
      { name: 'Soft waves di sekitar rahang', why: 'Lengkungan melembutkan sudut rahang.', tag: 'waves' },
      { name: 'Side-swept bangs', why: 'Garis diagonal mengurangi kesan kotak di dahi.', tag: 'side-bangs' },
      { name: 'Layer panjang', why: 'Menarik perhatian ke bawah, melewati garis rahang.', tag: 'long-layers' },
      { name: 'Shag', why: 'Tekstur berlapis memecah garis lurus wajah.', tag: 'shag' },
    ],
    hairAvoid: 'Bob lurus tumpul sedagu dan belahan tengah yang licin, karena menegaskan rahang.',
  },
  heart: {
    label: 'Hati',
    description: 'Dahi dan tulang pipi lebar, menyempit ke dagu yang runcing.',
    hair: [
      { name: 'Bob sedagu / lob', why: 'Volume di bagian bawah menyeimbangkan dahi yang lebar.', tag: 'bob' },
      { name: 'Curtain bangs', why: 'Mempersempit kesan dahi.', tag: 'curtain-bangs' },
      { name: 'Belah samping', why: 'Memecah lebar dahi.' },
      { name: 'Ikal di ujung rambut', why: 'Menambah lebar di sekitar dagu.', tag: 'waves' },
    ],
    hairAvoid: 'Volume besar di puncak kepala dan poni sangat pendek, karena menambah lebar bagian atas.',
  },
  oblong: {
    label: 'Panjang',
    description: 'Wajah jelas lebih panjang dari lebarnya; dahi, pipi, dan rahang hampir sama lebar.',
    hair: [
      { name: 'Poni (blunt atau curtain)', why: 'Memendekkan kesan panjang wajah.', tag: 'bangs' },
      { name: 'Bob sedagu bervolume', why: 'Menambah lebar di sisi wajah.', tag: 'bob' },
      { name: 'Gelombang di samping', why: 'Volume horizontal menyeimbangkan panjang.', tag: 'waves' },
      { name: 'Layer sebahu', why: 'Tidak memperpanjang garis wajah seperti rambut sangat panjang.', tag: 'lob' },
    ],
    hairAvoid: 'Rambut sangat panjang lurus tanpa layer dan volume tinggi di atas kepala.',
  },
};
