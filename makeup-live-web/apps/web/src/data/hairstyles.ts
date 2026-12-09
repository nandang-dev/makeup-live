import type { FaceShape } from '@makeup-live/engine';

/** Satu saran gaya beserta alasannya (ditampilkan ke pengguna). */
export interface StyleTip {
  name: string;
  why: string;
  /** Kode gaya di HIJAB_STYLES bila bisa dicoba langsung di kamera. */
  overlay?: string;
}

export interface FaceShapeGuide {
  label: string;
  description: string;
  hair: StyleTip[];
  hairAvoid: string;
  /** Saran gaya hijab: banyak pengguna brand lokal berhijab, jadi rekomendasi rambut saja tidak cukup. */
  hijab: StyleTip[];
  hijabAvoid: string;
}

/** Panduan umum per bentuk wajah. Konten, bukan logika engine: bisa diganti per katalog nanti. */
export const FACE_SHAPE_GUIDE: Record<FaceShape, FaceShapeGuide> = {
  oval: {
    label: 'Oval',
    description: 'Proporsi seimbang: dahi sedikit lebih lebar dari rahang, dagu membulat lembut.',
    hair: [
      { name: 'Long layers', why: 'Menjaga proporsi alami sambil menambah gerak.' },
      { name: 'Bob sebahu', why: 'Wajah oval cocok dengan hampir semua panjang; bob memberi kesan segar.' },
      { name: 'Curtain bangs', why: 'Membingkai mata tanpa menutupi proporsi wajah.' },
      { name: 'Pixie cut', why: 'Menonjolkan tulang pipi dan mata.' },
    ],
    hairAvoid: 'Poni tebal yang menutupi seluruh dahi, karena menyembunyikan proporsi yang sudah seimbang.',
    hijab: [
      { name: 'Pashmina loose', why: 'Hampir semua gaya cocok; lilitan longgar terlihat santai.', overlay: 'pashmina' },
      { name: 'Segi empat simpel', why: 'Garis rapi mengikuti bentuk wajah yang sudah seimbang.', overlay: 'segi-empat' },
      { name: 'Turban', why: 'Menonjolkan wajah karena proporsinya sudah pas.' },
    ],
    hijabAvoid: 'Tidak ada larangan khusus; sesuaikan dengan acara.',
  },
  round: {
    label: 'Bulat',
    description: 'Panjang dan lebar wajah hampir sama, pipi penuh, rahang membulat.',
    hair: [
      { name: 'Long layers melewati dagu', why: 'Garis vertikal membuat wajah terlihat lebih panjang.' },
      { name: 'Belah samping + poni samping', why: 'Garis diagonal memecah kesan bulat.' },
      { name: 'Lob asimetris', why: 'Ujung yang tidak rata menambah sudut.' },
      { name: 'Volume di puncak kepala', why: 'Menambah tinggi sehingga wajah terlihat lebih oval.' },
    ],
    hairAvoid: 'Bob sedagu dan poni rata tebal, karena menegaskan lebar wajah.',
    hijab: [
      { name: 'Volume di atas kepala', why: 'Menambah tinggi sehingga wajah terlihat lebih panjang.' },
      { name: 'Lilitan membentuk huruf V di dagu', why: 'Garis V memanjangkan wajah.', overlay: 'segi-empat' },
      { name: 'Pashmina menjuntai ke depan', why: 'Garis vertikal di sisi wajah merampingkan pipi.', overlay: 'pashmina' },
    ],
    hijabAvoid: 'Lilitan ketat yang menekan pipi, karena membuat wajah terlihat lebih bulat.',
  },
  square: {
    label: 'Kotak',
    description: 'Dahi, tulang pipi, dan rahang hampir sama lebar; sudut rahang tegas.',
    hair: [
      { name: 'Soft waves di sekitar rahang', why: 'Lengkungan melembutkan sudut rahang.' },
      { name: 'Side-swept bangs', why: 'Garis diagonal mengurangi kesan kotak di dahi.' },
      { name: 'Layer panjang', why: 'Menarik perhatian ke bawah, melewati garis rahang.' },
      { name: 'Shag', why: 'Tekstur berlapis memecah garis lurus wajah.' },
    ],
    hairAvoid: 'Bob lurus tumpul sedagu dan belahan tengah yang licin, karena menegaskan rahang.',
    hijab: [
      { name: 'Draping lembut menutup sudut rahang', why: 'Lipatan melengkung melembutkan rahang tegas.' },
      { name: 'Pashmina berlapis', why: 'Lapisan kain mengaburkan garis lurus di sisi wajah.', overlay: 'pashmina' },
      { name: 'Bagian depan sedikit mengembang', why: 'Menyeimbangkan lebar rahang.' },
    ],
    hijabAvoid: 'Segi empat dengan lipatan tegas tepat di garis rahang.',
  },
  heart: {
    label: 'Hati',
    description: 'Dahi dan tulang pipi lebar, menyempit ke dagu yang runcing.',
    hair: [
      { name: 'Bob sedagu / lob', why: 'Volume di bagian bawah menyeimbangkan dahi yang lebar.' },
      { name: 'Curtain bangs', why: 'Mempersempit kesan dahi.' },
      { name: 'Belah samping', why: 'Memecah lebar dahi.' },
      { name: 'Ikal di ujung rambut', why: 'Menambah lebar di sekitar dagu.' },
    ],
    hairAvoid: 'Volume besar di puncak kepala dan poni sangat pendek, karena menambah lebar bagian atas.',
    hijab: [
      { name: 'Draping lebar di bawah dagu', why: 'Menambah lebar di bawah agar seimbang dengan dahi.' },
      { name: 'Pashmina menyamping', why: 'Melembutkan dagu yang runcing.', overlay: 'pashmina' },
      { name: 'Bagian atas rata (tanpa volume)', why: 'Tidak menambah lebar di dahi.' },
    ],
    hijabAvoid: 'Volume tinggi di atas kepala.',
  },
  oblong: {
    label: 'Panjang',
    description: 'Wajah jelas lebih panjang dari lebarnya; dahi, pipi, dan rahang hampir sama lebar.',
    hair: [
      { name: 'Poni (blunt atau curtain)', why: 'Memendekkan kesan panjang wajah.' },
      { name: 'Bob sedagu bervolume', why: 'Menambah lebar di sisi wajah.' },
      { name: 'Gelombang di samping', why: 'Volume horizontal menyeimbangkan panjang.' },
      { name: 'Layer sebahu', why: 'Tidak memperpanjang garis wajah seperti rambut sangat panjang.' },
    ],
    hairAvoid: 'Rambut sangat panjang lurus tanpa layer dan volume tinggi di atas kepala.',
    hijab: [
      { name: 'Volume di samping', why: 'Menambah lebar wajah.' },
      { name: 'Lilitan menyamping', why: 'Garis horizontal memendekkan kesan wajah.' },
      { name: 'Bagian depan sedikit turun ke dahi', why: 'Memendekkan panjang wajah.' },
    ],
    hijabAvoid: 'Volume tinggi di atas kepala dan juntaian lurus panjang ke bawah.',
  },
};
