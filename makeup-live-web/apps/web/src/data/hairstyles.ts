import type { FaceShape } from '@makeup-live/engine';
import type { Locale } from '../i18n';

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

type Guide = Record<FaceShape, FaceShapeGuide>;

/** Panduan umum per bentuk wajah. Konten, bukan logika engine: bisa diganti per katalog nanti. */
const GUIDE_ID: Guide = {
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

const GUIDE_EN: Guide = {
  oval: {
    label: 'Oval',
    description: 'Balanced proportions: forehead slightly wider than the jaw, softly rounded chin.',
    hair: [
      { name: 'Long layers', why: 'Keeps your natural proportions while adding movement.', tag: 'long-layers' },
      { name: 'Shoulder-length bob', why: 'Oval faces suit almost any length; a bob looks fresh.', tag: 'bob' },
      { name: 'Curtain bangs', why: 'Frames the eyes without hiding your proportions.', tag: 'curtain-bangs' },
      { name: 'Pixie cut', why: 'Highlights the cheekbones and eyes.', tag: 'pixie' },
    ],
    hairAvoid: 'Heavy bangs that cover the whole forehead, since they hide already balanced proportions.',
  },
  round: {
    label: 'Round',
    description: 'Face length and width are nearly equal, with full cheeks and a rounded jaw.',
    hair: [
      { name: 'Long layers past the chin', why: 'Vertical lines make the face look longer.', tag: 'long-layers' },
      { name: 'Side part + side bangs', why: 'Diagonal lines break up the roundness.', tag: 'side-bangs' },
      { name: 'Asymmetric lob', why: 'Uneven ends add angles.', tag: 'lob' },
      { name: 'Volume at the crown', why: 'Adds height so the face looks more oval.' },
    ],
    hairAvoid: 'Chin-length bobs and thick blunt bangs, which emphasize width.',
  },
  square: {
    label: 'Square',
    description: 'Forehead, cheekbones, and jaw are almost equally wide, with a strong jaw angle.',
    hair: [
      { name: 'Soft waves around the jaw', why: 'Curves soften the jaw angles.', tag: 'waves' },
      { name: 'Side-swept bangs', why: 'Diagonal lines soften a square forehead.', tag: 'side-bangs' },
      { name: 'Long layers', why: 'Draws the eye down past the jawline.', tag: 'long-layers' },
      { name: 'Shag', why: 'Layered texture breaks up straight lines.', tag: 'shag' },
    ],
    hairAvoid: 'Blunt chin-length bobs and sleek center parts, which emphasize the jaw.',
  },
  heart: {
    label: 'Heart',
    description: 'Wide forehead and cheekbones narrowing to a pointed chin.',
    hair: [
      { name: 'Chin-length bob / lob', why: 'Volume at the bottom balances a wide forehead.', tag: 'bob' },
      { name: 'Curtain bangs', why: 'Makes the forehead look narrower.', tag: 'curtain-bangs' },
      { name: 'Side part', why: 'Breaks up the width of the forehead.' },
      { name: 'Curled ends', why: 'Adds width around the chin.', tag: 'waves' },
    ],
    hairAvoid: 'Lots of volume at the crown and very short bangs, which widen the top.',
  },
  oblong: {
    label: 'Oblong',
    description: 'The face is clearly longer than it is wide; forehead, cheeks, and jaw are similar in width.',
    hair: [
      { name: 'Bangs (blunt or curtain)', why: 'Shortens the look of a long face.', tag: 'bangs' },
      { name: 'Voluminous chin-length bob', why: 'Adds width at the sides of the face.', tag: 'bob' },
      { name: 'Side waves', why: 'Horizontal volume balances length.', tag: 'waves' },
      { name: 'Shoulder-length layers', why: 'Does not lengthen the face the way very long hair does.', tag: 'lob' },
    ],
    hairAvoid: 'Very long straight hair without layers, and height on top of the head.',
  },
};

const GUIDE_AR: Guide = {
  oval: {
    label: 'بيضاوي',
    description: 'تناسق متوازن: الجبهة أعرض قليلًا من الفك، والذقن مستديرة بنعومة.',
    hair: [
      { name: 'طبقات طويلة', why: 'تحافظ على التناسق الطبيعي وتضيف حركة.', tag: 'long-layers' },
      { name: 'بوب حتى الكتفين', why: 'الوجه البيضاوي يناسب كل الأطوال تقريبًا، والبوب يمنح مظهرًا منعشًا.', tag: 'bob' },
      { name: 'غرة ستارية', why: 'تؤطّر العينين دون إخفاء تناسق الوجه.', tag: 'curtain-bangs' },
      { name: 'قصة بيكسي', why: 'تُبرز عظام الوجنتين والعينين.', tag: 'pixie' },
    ],
    hairAvoid: 'الغرة الكثيفة التي تغطي الجبهة كلها، لأنها تُخفي تناسقًا متوازنًا أصلًا.',
  },
  round: {
    label: 'دائري',
    description: 'طول الوجه وعرضه متقاربان، مع وجنتين ممتلئتين وفك مستدير.',
    hair: [
      { name: 'طبقات طويلة تتجاوز الذقن', why: 'الخطوط العمودية تجعل الوجه يبدو أطول.', tag: 'long-layers' },
      { name: 'فرق جانبي مع غرة جانبية', why: 'الخطوط المائلة تكسر الاستدارة.', tag: 'side-bangs' },
      { name: 'لوب غير متماثل', why: 'الأطراف غير المتساوية تضيف زوايا.', tag: 'lob' },
      { name: 'حجم أعلى الرأس', why: 'يضيف ارتفاعًا فيبدو الوجه أقرب إلى البيضاوي.' },
    ],
    hairAvoid: 'البوب بطول الذقن والغرة المستقيمة الكثيفة، لأنهما يُبرزان عرض الوجه.',
  },
  square: {
    label: 'مربّع',
    description: 'الجبهة وعظام الوجنتين والفك متقاربة العرض، مع زاوية فك واضحة.',
    hair: [
      { name: 'تموجات ناعمة حول الفك', why: 'الانحناءات تُنعّم زوايا الفك.', tag: 'waves' },
      { name: 'غرة مائلة إلى الجانب', why: 'الخطوط المائلة تخفّف المظهر المربّع للجبهة.', tag: 'side-bangs' },
      { name: 'طبقات طويلة', why: 'تجذب النظر إلى الأسفل بعد خط الفك.', tag: 'long-layers' },
      { name: 'قصة شاغ', why: 'الملمس المتدرّج يكسر الخطوط المستقيمة.', tag: 'shag' },
    ],
    hairAvoid: 'البوب المستقيم بطول الذقن والفرق الأوسط الأملس، لأنهما يُبرزان الفك.',
  },
  heart: {
    label: 'قلب',
    description: 'جبهة وعظام وجنتين عريضة تضيق نحو ذقن مدبّبة.',
    hair: [
      { name: 'بوب أو لوب بطول الذقن', why: 'الحجم في الأسفل يوازن الجبهة العريضة.', tag: 'bob' },
      { name: 'غرة ستارية', why: 'تجعل الجبهة تبدو أضيق.', tag: 'curtain-bangs' },
      { name: 'فرق جانبي', why: 'يكسر عرض الجبهة.' },
      { name: 'أطراف مموّجة', why: 'تضيف عرضًا حول الذقن.', tag: 'waves' },
    ],
    hairAvoid: 'الحجم الكبير أعلى الرأس والغرة القصيرة جدًا، لأنهما يزيدان عرض الجزء العلوي.',
  },
  oblong: {
    label: 'مستطيل',
    description: 'الوجه أطول بوضوح من عرضه، والجبهة والوجنتان والفك متقاربة العرض.',
    hair: [
      { name: 'غرة (مستقيمة أو ستارية)', why: 'تُقصّر مظهر الوجه الطويل.', tag: 'bangs' },
      { name: 'بوب كثيف بطول الذقن', why: 'يضيف عرضًا على جانبي الوجه.', tag: 'bob' },
      { name: 'تموجات جانبية', why: 'الحجم الأفقي يوازن الطول.', tag: 'waves' },
      { name: 'طبقات حتى الكتفين', why: 'لا تُطيل الوجه كما يفعل الشعر الطويل جدًا.', tag: 'lob' },
    ],
    hairAvoid: 'الشعر الطويل جدًا والمستقيم بلا طبقات، والحجم المرتفع أعلى الرأس.',
  },
};

export const FACE_SHAPE_GUIDE: Record<Locale, Guide> = { id: GUIDE_ID, en: GUIDE_EN, ar: GUIDE_AR };
