// Renderer WebGL2. Semua koordinat kerja = ruang piksel video (origin kiri-atas).
// Pass per frame:
//   1. unggah frame video → tekstur
//   2. mask wajah (setengah resolusi), satu tekstur tiga kanal:
//        R = bibir (kontur luar − rongga mulut), G = eyeshadow (gradasi kelopak), B = celah mata, A = alis
//   3. haluskan tepi mask (blur Gaussian terpisah H lalu V, keempat kanal sekaligus)
//   4. komposit ke canvas, urutan tetap: rambut → blush → eyeshadow → alis → bibir.
//      Recolor mempertahankan rasio luminans asli supaya tidak terlihat seperti stiker.
//      Blush dihitung analitik (elips Gaussian) di shader, tanpa pass mask.
//   4a. (rambut 3D) "botak": piksel rambut diisi warna sekitarnya. Pass kecil menulis warna video
//       non-rambut × bobot ke tekstur setengah resolusi, mipmap GPU merata-ratakannya bertingkat
//       (push-pull), lalu komposit mengambil level terhalus yang sudah cukup terisi.
//   4b. (ganti latar) mask orang memisahkan latar; latar diganti gambar, atau diburamkan memakai
//       push-pull yang sama (video × bukan-orang) sehingga warna orang tidak "bocor" jadi halo.
//   5. overlay 2D (gaya rambut): quad bertekstur ditempel lewat affine, di atas semua efek
//   6. (debug) titik landmark
import type { Rgb } from '../color';
import type { HairMask } from '../tracking/hairSegmenter';
import type { Finish } from '../types';
import { fanTriangles, LIP_INNER, LIP_OUTER } from '../masks/lips';
import {
  BROW_VERTS,
  browMesh,
  cheekEllipses,
  EYE_RING_L,
  EYE_RING_R,
  EYESHADOW_VERTS,
  eyeshadowMesh,
  faceWidth,
} from '../masks/face';
import { compileProgram, createTarget, createTexture, deleteTarget, type RenderTarget } from './util';

const FULLSCREEN_VS = `#version 300 es
uniform float uFlipY;
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  if (uFlipY > 0.5) vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

// Sumber isian push-pull: warna video × bobot di luar mask (alpha = bobot), dirata-rata oleh mipmap.
// Mask = rambut ("botak") atau orang (latar buram).
const FILL_SRC_FS = `#version 300 es
precision mediump float;
uniform sampler2D uVideo;
uniform sampler2D uMask;
in vec2 vUv;
out vec4 o;
void main() {
  // Ambang rendah: tepi mask yang samar pun tidak boleh ikut jadi warna isian.
  float w = 1.0 - smoothstep(0.06, 0.25, texture(uMask, vUv).r);
  o = vec4(texture(uVideo, vUv).rgb * w, w);
}`;

const POLY_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in float aVal;
uniform vec2 uSize;
uniform float uYSign;
uniform float uPointSize;
out float vVal;
void main() {
  vec2 c = aPos / uSize * 2.0 - 1.0;
  gl_Position = vec4(c.x, c.y * uYSign, 0.0, 1.0);
  gl_PointSize = uPointSize;
  vVal = aVal;
}`;

const FILL_FS = `#version 300 es
precision mediump float;
uniform vec4 uColor;
in float vVal;
out vec4 o;
void main() { o = uColor * vVal; }`;

const BLUR_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;
out vec4 o;
void main() {
  float w[5] = float[](0.2270270, 0.1945946, 0.1216216, 0.0540540, 0.0162162);
  vec4 v = texture(uTex, vUv) * w[0];
  for (int i = 1; i < 5; i++) {
    v += texture(uTex, vUv + uStep * float(i)) * w[i];
    v += texture(uTex, vUv - uStep * float(i)) * w[i];
  }
  o = v;
}`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uVideo;
uniform sampler2D uFaceMask;
uniform sampler2D uHairMask;
uniform vec2 uSize;
uniform float uTime;
uniform float uSkinRef;

uniform float uHairOn;
uniform vec3 uHairColor;
uniform float uHairOpacity;
uniform float uHairRef;
uniform float uBaldOn;
uniform vec4 uKeep;      // elips wajah alis-dagu yang tidak dihapus: cx, cy, rx, ry (piksel video)
uniform vec2 uKeepDir;   // sumbu x elips (arah kiri-kanan wajah)
uniform sampler2D uFill;
uniform float uFillLevels;

uniform int uBgMode;     // 0 = latar asli, 1 = buram, 2 = gambar
uniform sampler2D uPerson;
uniform vec2 uPersonTexel; // 1 / ukuran mask orang
uniform float uGateOn;     // 1 = orang hanya dihitung di sekitar wajah & badan (butuh landmark)
uniform float uGateHair;   // 1 = mask rambut ikut menentukan area kepala
uniform vec2 uBodyO;       // dagu (piksel video)
uniform vec2 uBodyDown;    // arah dahi -> dagu (unit)
uniform vec2 uBodyScale;   // lebar wajah, tinggi dahi-dagu (piksel)
uniform vec2 uHeadR;       // jari-jari elips kepala (satuan lebar / tinggi wajah)
uniform sampler2D uBgFill;
uniform float uBgFillLevels;
uniform float uBgBlur;   // level mipmap isian latar (makin besar makin buram)
uniform sampler2D uBgTex;
uniform vec2 uBgScale;   // skala uv agar gambar latar "cover" tanpa gepeng

uniform float uBlushOn;
uniform vec3 uBlushColor;
uniform float uBlushOpacity;
uniform vec4 uCheek0;     // cx, cy, rx, ry (piksel video)
uniform vec4 uCheek1;
uniform vec4 uCheekDir;   // dir0.xy, dir1.xy

uniform float uShadowOn;
uniform vec3 uShadowColor;
uniform float uShadowOpacity;
uniform int uShadowFinish;

uniform float uBrowOn;
uniform vec3 uBrowColor;
uniform float uBrowOpacity;

uniform float uLipOn;
uniform vec3 uLipColor;
uniform float uLipOpacity;
uniform float uLipRef;
uniform int uLipFinish;
out vec4 o;

vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// Ganti warna dengan mempertahankan pola terang-gelap: rata-rata area = warna target,
// tiap piksel diskalakan oleh rasio luminansnya terhadap rata-rata area (keep = seberapa kuat tekstur dipertahankan).
vec3 recolor(vec3 src, vec3 target, float refLum, float keep, float maxShade) {
  float shade = clamp(lum(src) / max(refLum, 0.004), 0.0, maxShade);
  return target * mix(1.0, shade, keep);
}

// Tint seperti pigmen transparan: ubah warna, pertahankan terang kulit (sedikit lebih gelap).
vec3 tint(vec3 src, vec3 target) {
  return lum(src) * target / max(lum(target), 0.01) * 0.92;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// Titik-titik kilau kecil yang berganti pelan; density = peluang sel menyala.
float sparkle(vec2 px, float density) {
  vec2 cell = floor(px / 2.5);
  float on = step(1.0 - density, hash(cell + floor(uTime * 6.0)));
  return on * (0.5 + 0.5 * hash(cell * 1.7));
}

// Rata-rata isian push-pull di level lod; mundur ke level lebih kasar bila belum cukup terisi.
vec4 pushPull(sampler2D t, vec2 uv, float lod, float levels) {
  vec4 f = textureLod(t, uv, lod);
  for (float l = lod + 1.0; l <= 12.0; l += 1.0) {
    if (f.a > 0.5 || l > levels) break;
    vec4 g = textureLod(t, uv, l);
    f = mix(g, f, smoothstep(0.1, 0.5, f.a));
  }
  return f;
}

// Mask orang beresolusi rendah (256 px): rata-rata 3x3 berbobot tenda supaya tepinya tidak bergerigi.
float personAt(vec2 uv) {
  vec2 t = uPersonTexel * 1.5;
  float s = texture(uPerson, uv).r * 4.0;
  s += (texture(uPerson, uv + vec2(t.x, 0.0)).r + texture(uPerson, uv - vec2(t.x, 0.0)).r
      + texture(uPerson, uv + vec2(0.0, t.y)).r + texture(uPerson, uv - vec2(0.0, t.y)).r) * 2.0;
  s += texture(uPerson, uv + t).r + texture(uPerson, uv - t).r
     + texture(uPerson, uv + vec2(t.x, -t.y)).r + texture(uPerson, uv + vec2(-t.x, t.y)).r;
  return s / 16.0;
}

// Area tubuh yang wajar dari posisi wajah: elips kepala + badan yang melebar ke bawah dari dagu.
// Benda yang ikut terdeteksi "orang" di luar area ini (sandaran kursi di samping kepala, dll.) dibuang.
float bodyGate(vec2 px) {
  vec2 v = px - uBodyO;
  vec2 rt = vec2(-uBodyDown.y, uBodyDown.x);
  float u = abs(dot(v, rt)) / uBodyScale.x;
  float w = dot(v, uBodyDown) / uBodyScale.y; // 0 = dagu, -1 = dahi, positif = ke arah badan
  float head = 1.0 - smoothstep(0.9, 1.1, length(vec2(u / uHeadR.x, (w + 0.55) / uHeadR.y)));
  float hw = min(0.45 + 1.5 * max(w, 0.0), 2.4); // leher -> bahu
  float torso = (1.0 - smoothstep(hw, hw + 0.2, u)) * smoothstep(-0.25, 0.05, w);
  return max(head, torso);
}

float cheek(vec4 e, vec2 d, vec2 px) {
  vec2 v = px - e.xy;
  float a = dot(v, d) / e.z;
  float b = dot(v, vec2(-d.y, d.x)) / e.w;
  return exp(-2.2 * (a * a + b * b));
}

// 0 matte, 1 satin, 2 glossy, 3 shimmer
vec3 lipFinish(vec3 base, float shade, int finish, vec2 px) {
  if (finish == 1) return base + vec3(smoothstep(1.15, 1.9, shade) * 0.08);
  if (finish == 2) { float h = smoothstep(1.05, 1.7, shade); return base + vec3(h * h * 0.35); }
  if (finish == 3) return base + vec3(smoothstep(1.1, 1.8, shade) * 0.12 + sparkle(px, 0.06) * 0.3);
  return base;
}

void main() {
  vec3 c = toLinear(texture(uVideo, vUv).rgb);
  vec2 px = vUv * uSize;
  vec3 fm = texture(uFaceMask, vUv).rgb;
  float eyeOpen = smoothstep(0.25, 0.75, fm.b);

  float baldCut = 0.0; // rambut yang dihapus: bagi latar baru dianggap bukan orang
  if (uBaldOn > 0.5) {
    // Mask sedikit diburamkan (5 sampel) supaya batas isian tidak tajam seperti tempelan.
    vec2 hs = 4.0 / uSize;
    float hm = (2.0 * texture(uHairMask, vUv).r
      + texture(uHairMask, vUv + vec2(hs.x, 0.0)).r + texture(uHairMask, vUv - vec2(hs.x, 0.0)).r
      + texture(uHairMask, vUv + vec2(0.0, hs.y)).r + texture(uHairMask, vUv - vec2(0.0, hs.y)).r) / 6.0;
    // Ambang sedikit lebih rendah: tepi rambut yang samar ikut terhapus (tidak tersisa "bulu" coklat).
    float r = smoothstep(0.06, 0.4, hm);
    // Alis, kumis, jenggot kadang ikut ditandai rambut: lindungi wajah bagian alis-dagu.
    vec2 kv = px - uKeep.xy;
    float ka = dot(kv, uKeepDir) / uKeep.z;
    float kb = dot(kv, vec2(-uKeepDir.y, uKeepDir.x)) / uKeep.w;
    r *= smoothstep(0.85, 1.05, sqrt(ka * ka + kb * kb));
    baldCut = r;
    if (r > 0.002) {
      // Level terhalus yang sudah cukup berisi piksel non-rambut, dicampur halus dengan level berikutnya.
      vec4 f = pushPull(uFill, vUv, 1.0, uFillLevels);
      vec3 fill = toLinear(f.rgb / max(f.a, 0.001));
      // Isian rata-rata terlihat seperti noda di atas latar bertekstur. Salin tekstur latar asli:
      // telusuri keluar dari pusat wajah sampai lepas dari rambut, lalu ambil piksel cermin di seberang tepi.
      vec2 dir = normalize(px - uKeep.xy);
      float stepPx = max(uSize.x, uSize.y) * 0.01;
      float t = 0.0;
      float found = 0.0;
      for (int i = 0; i < 24; i++) {
        t += stepPx;
        vec2 q = (px + dir * t) / uSize;
        if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) break;
        if (texture(uHairMask, q).r < 0.08) { found = 1.0; break; }
      }
      // Perhalus letak tepi (pencarian biner): tanpa ini posisi cermin melompat per langkah dan berkedip.
      if (found > 0.5) {
        float lo = t - stepPx;
        float hi = t;
        for (int i = 0; i < 5; i++) {
          float mid = 0.5 * (lo + hi);
          if (texture(uHairMask, (px + dir * mid) / uSize).r < 0.08) hi = mid; else lo = mid;
        }
        t = hi;
      }
      vec2 m = (px + dir * (2.0 * t + stepPx)) / uSize;
      // Sampel cermin harus di dalam gambar dan bukan rambut; tepi gambar/rambut lain = pakai isian rata-rata.
      float inside = step(0.0, m.x) * step(0.0, m.y) * step(m.x, 1.0) * step(m.y, 1.0);
      float cloneOk = found * inside * (1.0 - smoothstep(0.08, 0.3, texture(uHairMask, clamp(m, 0.0, 1.0)).r));
      vec3 clone = toLinear(texture(uVideo, clamp(m, 0.0, 1.0)).rgb);
      // Warna dasar dari isian rata-rata (menyambung mulus), detail tekstur dari salinan cermin.
      vec4 cloneAvg = textureLod(uFill, m, 3.0);
      vec3 cloneMatched = clone - toLinear(cloneAvg.rgb / max(cloneAvg.a, 0.001)) + fill;
      vec3 inpaint = mix(fill, max(cloneMatched, 0.0), cloneOk * 0.7);
      // Grain setara noise kamera supaya area isian tidak terlihat lebih "licin" dari sekitarnya.
      // Pola tetap (bukan berubah tiap frame), supaya tidak menambah kedip.
      inpaint += (hash(floor(px)) - 0.5) * 0.02;
      c = mix(c, inpaint, r);
    }
  }
  if (uHairOn > 0.5) {
    float m = smoothstep(0.35, 0.85, texture(uHairMask, vUv).r);
    c = mix(c, recolor(c, uHairColor, uHairRef, 0.9, 4.0), m * uHairOpacity);
  }
  if (uBlushOn > 0.5) {
    float m = max(cheek(uCheek0, uCheekDir.xy, px), cheek(uCheek1, uCheekDir.zw, px));
    m *= (1.0 - fm.r) * (1.0 - eyeOpen);
    c = mix(c, tint(c, uBlushColor), m * uBlushOpacity * 0.6);
  }
  if (uShadowOn > 0.5) {
    float m = fm.g * (1.0 - eyeOpen);
    vec3 t = recolor(c, uShadowColor, uSkinRef, 0.9, 2.5);
    if (uShadowFinish == 3) t += vec3(sparkle(px, 0.08) * 0.35 + 0.03);
    else if (uShadowFinish != 0) t += vec3(0.02);
    c = mix(c, t, m * uShadowOpacity);
  }
  if (uBrowOn > 0.5) {
    // Pigmen pensil hanya menggelapkan: rambut alis yang lebih gelap dari pensil tetap terlihat (tekstur alami).
    float m = texture(uFaceMask, vUv).a * (1.0 - eyeOpen);
    float shade = clamp(lum(c) / max(uSkinRef, 0.004), 0.0, 1.2);
    vec3 t = min(c, uBrowColor * mix(0.7, 1.05, shade));
    // Guratan halus memanjang ke samping supaya tidak terlihat seperti blok warna rata.
    float strokes = 0.8 + 0.2 * hash(floor(px / vec2(4.0, 1.5)));
    c = mix(c, t, m * uBrowOpacity * strokes);
  }
  if (uLipOn > 0.5) {
    float m = fm.r;
    float shade = lum(c) / max(uLipRef, 0.004);
    float keep = uLipFinish == 0 ? 0.75 : 0.85;
    vec3 t = lipFinish(recolor(c, uLipColor, uLipRef, keep, 2.5), shade, uLipFinish, px);
    c = mix(c, t, m * uLipOpacity);
  }
  if (uBgMode > 0) {
    // Rentang transisi lebar = tepi lembut (feather), bukan potongan tajam.
    float a = smoothstep(0.15, 0.85, personAt(vUv)) * (1.0 - baldCut);
    if (uGateOn > 0.5) {
      // Rambut panjang/mengembang di luar elips kepala tetap dipertahankan lewat mask rambut.
      float hairKeep = uGateHair > 0.5 ? smoothstep(0.25, 0.6, texture(uHairMask, vUv).r) : 0.0;
      a *= max(bodyGate(px), hairKeep);
    }
    if (a < 0.999) {
      vec3 bg;
      if (uBgMode == 1) {
        // 5 sampel di sekitar titik supaya blok mipmap tidak terlihat.
        vec2 d = exp2(uBgBlur) * 0.6 / uSize;
        vec4 f = pushPull(uBgFill, vUv, uBgBlur, uBgFillLevels) * 2.0
          + pushPull(uBgFill, vUv + vec2(d.x, d.y), uBgBlur, uBgFillLevels)
          + pushPull(uBgFill, vUv + vec2(-d.x, d.y), uBgBlur, uBgFillLevels)
          + pushPull(uBgFill, vUv + vec2(d.x, -d.y), uBgBlur, uBgFillLevels)
          + pushPull(uBgFill, vUv - d, uBgBlur, uBgFillLevels);
        bg = toLinear(f.rgb / max(f.a, 0.001));
      } else {
        bg = toLinear(texture(uBgTex, (vUv - 0.5) * uBgScale + 0.5).rgb);
      }
      c = mix(bg, c, a);
    }
  }
  o = vec4(toSrgb(clamp(c, 0.0, 1.0)), 1.0);
}`;

const OVERLAY_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
uniform vec2 uSize;
out vec2 vUv;
void main() {
  vec2 c = aPos / uSize * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0); // canvas: atas layar = clip y +1
  vUv = aUv;
}`;

// Aset grayscale diwarnai: abu 50% = warna tint persis, lebih terang/gelap = lipatan kain.
const OVERLAY_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uTintOn;
uniform vec3 uTint;
uniform float uShade;
out vec4 o;
void main() {
  vec4 t = texture(uTex, vUv);
  vec3 rgb = uTintOn > 0.5 ? uTint * (t.r / 0.5) : t.rgb;
  o = vec4(clamp(rgb * uShade, 0.0, 1.0), t.a);
}`;

/**
 * Elips wajah yang dilindungi saat "botak": dari sedikit di atas alis (landmark 9) sampai dagu (152),
 * selebar ±90% wajah (234–454) supaya cambang di tepi tetap terhapus.
 */
function keepEllipse(p: Float32Array): { cx: number; cy: number; rx: number; ry: number; dx: number; dy: number } {
  const x = (i: number) => p[i * 2]!;
  const y = (i: number) => p[i * 2 + 1]!;
  const ex = x(454) - x(234);
  const ey = y(454) - y(234);
  const fw = Math.hypot(ex, ey) || 1;
  const h = Math.hypot(x(152) - x(9), y(152) - y(9));
  return {
    cx: (x(9) + x(152)) / 2,
    cy: (y(9) + y(152)) / 2,
    rx: fw * 0.45,
    ry: h * 0.55,
    dx: ex / fw,
    dy: ey / fw,
  };
}

/** Kerangka badan dari landmark: dagu (152), arah dahi (10) -> dagu, lebar (234-454) & tinggi wajah. */
function bodyFrame(p: Float32Array): { ox: number; oy: number; dx: number; dy: number; fw: number; fh: number } {
  const x = (i: number) => p[i * 2]!;
  const y = (i: number) => p[i * 2 + 1]!;
  const vx = x(152) - x(10);
  const vy = y(152) - y(10);
  const fh = Math.hypot(vx, vy) || 1;
  return {
    ox: x(152),
    oy: y(152),
    dx: vx / fh,
    dy: vy / fh,
    fw: Math.hypot(x(454) - x(234), y(454) - y(234)) || 1,
    fh,
  };
}

const FINISH_CODE: Record<Finish, number> = { matte: 0, satin: 1, glossy: 2, shimmer: 3 };

/** Satu efek wajah yang aktif (warna sudah linear). */
export interface FaceFx {
  color: Rgb;
  opacity: number;
  finish: Finish;
  /** Luas area (1 = bawaan); lihat `EffectParams.area`. */
  area: number;
}

export interface HairLayer {
  /** Mask baru untuk diunggah; null = pakai mask terakhir. */
  mask: HairMask | null;
  color: Rgb;
  opacity: number;
  refLum: number;
}

/** Overlay siap gambar: posisi 4 sudut (piksel video) + warna. */
export interface OverlayLayer {
  /** kiri-atas, kanan-atas, kiri-bawah, kanan-bawah */
  corners: [[number, number], [number, number], [number, number], [number, number]];
  /** Warna sRGB 0..1; null = warna asli gambar. */
  tint: Rgb | null;
  /** Pengali terang sesuai cahaya ruangan. */
  shade: number;
}

export interface FrameInput {
  /** Landmark wajah (piksel video); null = wajah tidak terdeteksi → semua efek wajah disembunyikan. */
  points: Float32Array | null;
  lips: FaceFx | null;
  blush: FaceFx | null;
  eyeshadow: FaceFx | null;
  /** Pensil alis (finish diabaikan, selalu matte). */
  brow?: FaceFx | null;
  hair: HairLayer | null;
  /** Mask rambut baru untuk diunggah (selain lewat `hair`); null = pakai mask terakhir. */
  hairMask?: HairMask | null;
  /** Hapus rambut asli (isi dengan warna sekitar) — untuk rambut 3D. Butuh `points`. */
  bald?: boolean;
  /** Mask orang baru untuk diunggah; null = pakai mask terakhir. */
  personMask?: HairMask | null;
  /** Ganti latar: buram, atau gambar dari `setBackgroundImage`. Butuh mask orang. */
  background?: 'blur' | 'image' | null;
  overlay: OverlayLayer | null;
  /** Luminans rata-rata bibir dan kulit pipi (linear), acuan recolor. */
  lipRef: number;
  skinRef: number;
  /** Detik, untuk animasi kilau shimmer. */
  time: number;
  debugPoints: Float32Array | null;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;

function uniforms(gl: WebGL2RenderingContext, p: WebGLProgram, names: string[]): Uniforms {
  return Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
}

export class Renderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly polyProg: WebGLProgram;
  private readonly blurProg: WebGLProgram;
  private readonly compProg: WebGLProgram;
  private readonly overlayProg: WebGLProgram;
  private readonly overlayU: Uniforms;
  private readonly overlayVao: WebGLVertexArrayObject;
  private readonly overlayVbo: WebGLBuffer;
  private readonly overlayTex: WebGLTexture;
  private hasOverlayImage = false;
  private readonly overlayBuf = new Float32Array(16);
  private readonly polyU: Uniforms;
  private readonly blurU: Uniforms;
  private readonly compU: Uniforms;
  private readonly fillProg: WebGLProgram;
  private readonly fillU: Uniforms;
  private fill: RenderTarget | null = null;
  private fillLevels = 0;
  private bgFill: RenderTarget | null = null;
  private readonly personTex: WebGLTexture;
  private hasPersonMask = false;
  private personSize = { width: 1, height: 1 };
  private readonly bgTex: WebGLTexture;
  private bgImage: { width: number; height: number } | null = null;
  /** Poligon warna rata: hanya posisi (intensitas = atribut konstan 1). */
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  /** Mesh bergradasi (eyeshadow): posisi + intensitas per verteks. */
  private readonly gradVao: WebGLVertexArrayObject;
  private readonly gradPosVbo: WebGLBuffer;
  private readonly gradValVbo: WebGLBuffer;
  private readonly emptyVao: WebGLVertexArrayObject;
  private readonly videoTex: WebGLTexture;
  private readonly hairTex: WebGLTexture;
  private maskA: RenderTarget | null = null;
  private maskB: RenderTarget | null = null;
  private hasHairMask = false;
  private triBuf: Float32Array = new Float32Array(Math.max(LIP_OUTER.length, EYE_RING_R.length) * 6);
  private shadowBuf: { pos: Float32Array; val: Float32Array } = {
    pos: new Float32Array(EYESHADOW_VERTS * 2),
    val: new Float32Array(EYESHADOW_VERTS),
  };
  private browBuf: { pos: Float32Array; val: Float32Array } = {
    pos: new Float32Array(BROW_VERTS * 2),
    val: new Float32Array(BROW_VERTS),
  };
  private width = 0;
  private height = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 tidak didukung browser ini');
    this.gl = gl;
    this.polyProg = compileProgram(gl, POLY_VS, FILL_FS);
    this.blurProg = compileProgram(gl, FULLSCREEN_VS, BLUR_FS);
    this.compProg = compileProgram(gl, FULLSCREEN_VS, COMPOSITE_FS);
    this.fillProg = compileProgram(gl, FULLSCREEN_VS, FILL_SRC_FS);
    this.fillU = uniforms(gl, this.fillProg, ['uFlipY', 'uVideo', 'uMask']);
    this.overlayProg = compileProgram(gl, OVERLAY_VS, OVERLAY_FS);
    this.overlayU = uniforms(gl, this.overlayProg, ['uSize', 'uTex', 'uTintOn', 'uTint', 'uShade']);
    this.polyU = uniforms(gl, this.polyProg, ['uSize', 'uYSign', 'uPointSize', 'uColor']);
    this.blurU = uniforms(gl, this.blurProg, ['uFlipY', 'uTex', 'uStep']);
    this.compU = uniforms(gl, this.compProg, [
      'uFlipY', 'uVideo', 'uFaceMask', 'uHairMask', 'uSize', 'uTime', 'uSkinRef',
      'uHairOn', 'uHairColor', 'uHairOpacity', 'uHairRef', 'uBaldOn', 'uKeep', 'uKeepDir', 'uFill', 'uFillLevels',
      'uBgMode', 'uPerson', 'uPersonTexel', 'uGateOn', 'uGateHair', 'uBodyO', 'uBodyDown', 'uBodyScale', 'uHeadR', 'uBgFill', 'uBgFillLevels', 'uBgBlur', 'uBgTex', 'uBgScale',
      'uBlushOn', 'uBlushColor', 'uBlushOpacity', 'uCheek0', 'uCheek1', 'uCheekDir',
      'uShadowOn', 'uShadowColor', 'uShadowOpacity', 'uShadowFinish',
      'uBrowOn', 'uBrowColor', 'uBrowOpacity',
      'uLipOn', 'uLipColor', 'uLipOpacity', 'uLipRef', 'uLipFinish',
    ]);

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const gradVao = gl.createVertexArray();
    const gradPosVbo = gl.createBuffer();
    const gradValVbo = gl.createBuffer();
    const emptyVao = gl.createVertexArray();
    const overlayVao = gl.createVertexArray();
    const overlayVbo = gl.createBuffer();
    if (!vao || !vbo || !gradVao || !gradPosVbo || !gradValVbo || !emptyVao || !overlayVao || !overlayVbo) {
      throw new Error('Buffer WebGL gagal dibuat');
    }
    this.overlayVao = overlayVao;
    this.overlayVbo = overlayVbo;
    this.vao = vao;
    this.vbo = vbo;
    this.gradVao = gradVao;
    this.gradPosVbo = gradPosVbo;
    this.gradValVbo = gradValVbo;
    this.emptyVao = emptyVao;

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(gradVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gradPosVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gradValVbo);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(overlayVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, overlayVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    gl.bindVertexArray(null);
    // Atribut intensitas saat array-nya nonaktif (vao biasa) = 1.
    gl.vertexAttrib1f(1, 1);

    this.videoTex = createTexture(gl);
    this.hairTex = createTexture(gl);
    this.overlayTex = createTexture(gl);
    this.personTex = createTexture(gl);
    this.bgTex = createTexture(gl);
  }

  /** Unggah gambar latar (sekali per gambar); null = lepas. */
  setBackgroundImage(image: (TexImageSource & { width: number; height: number }) | null): void {
    if (!image) {
      this.bgImage = null;
      return;
    }
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.bgImage = { width: image.width, height: image.height };
  }

  /** Unggah gambar overlay (sekali per gambar, bukan tiap frame); null = lepas. */
  setOverlayImage(image: TexImageSource | null): void {
    const gl = this.gl;
    if (!image) {
      this.hasOverlayImage = false;
      return;
    }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.overlayTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    // Mipmap: overlay biasanya diperkecil jauh dari ukuran aslinya; tanpa ini tepinya bergerigi.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.hasOverlayImage = true;
  }

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    const gl = this.gl;
    this.width = this.canvas.width = width;
    this.height = this.canvas.height = height;
    if (this.maskA) deleteTarget(gl, this.maskA);
    if (this.maskB) deleteTarget(gl, this.maskB);
    const mw = Math.max(1, Math.round(width / 2));
    const mh = Math.max(1, Math.round(height / 2));
    this.maskA = createTarget(gl, mw, mh);
    this.maskB = createTarget(gl, mw, mh);
    if (this.fill) deleteTarget(gl, this.fill);
    this.fill = createTarget(gl, mw, mh);
    gl.bindTexture(gl.TEXTURE_2D, this.fill.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.fillLevels = Math.floor(Math.log2(Math.max(mw, mh)));
    if (this.bgFill) deleteTarget(gl, this.bgFill);
    this.bgFill = createTarget(gl, mw, mh);
    gl.bindTexture(gl.TEXTURE_2D, this.bgFill.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.clearMask(); // tanpa wajah, mask harus kosong (bukan sisa frame lama)
  }

  render(video: HTMLVideoElement, input: FrameInput): void {
    const gl = this.gl;
    if (!this.maskA || !this.maskB) return;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

    const newMask = input.hairMask ?? input.hair?.mask;
    if (newMask) this.uploadHairMask(newMask);
    const bald = !!input.bald && !!input.points && this.hasHairMask && !!this.fill;
    if (bald) this.drawFill(this.fill!, this.hairTex, gl.TEXTURE4);
    if (input.personMask) this.uploadMask(this.personTex, input.personMask);
    if (input.personMask) {
      this.hasPersonMask = true;
      this.personSize = { width: input.personMask.width, height: input.personMask.height };
    }
    let bg = this.hasPersonMask ? (input.background ?? null) : null;
    if (bg === 'image' && !this.bgImage) bg = null;
    if (bg === 'blur') this.drawFill(this.bgFill!, this.personTex, gl.TEXTURE7);

    const pts = input.points;
    const lips = pts ? input.lips : null;
    const blush = pts ? input.blush : null;
    const shadow = pts ? input.eyeshadow : null;
    const brow = pts ? (input.brow ?? null) : null;
    if (pts && (lips || blush || shadow || brow)) this.drawFaceMask(pts, lips, shadow, brow);

    // Komposit ke canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.compProg);
    gl.bindVertexArray(this.emptyVao);
    const u = this.compU;
    gl.uniform1f(u.uFlipY!, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.uniform1i(u.uVideo!, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.maskA.tex);
    gl.uniform1i(u.uFaceMask!, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.hairTex);
    gl.uniform1i(u.uHairMask!, 2);
    gl.uniform2f(u.uSize!, this.width, this.height);
    gl.uniform1f(u.uTime!, input.time);
    gl.uniform1f(u.uSkinRef!, input.skinRef);

    const hair = input.hair;
    gl.uniform1f(u.uBaldOn!, bald ? 1 : 0);
    if (bald) {
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, this.fill!.tex);
      gl.uniform1i(u.uFill!, 4);
      gl.uniform1f(u.uFillLevels!, this.fillLevels);
      const k = keepEllipse(input.points!);
      gl.uniform4f(u.uKeep!, k.cx, k.cy, k.rx, k.ry);
      gl.uniform2f(u.uKeepDir!, k.dx, k.dy);
    }
    gl.uniform1i(u.uBgMode!, bg === 'blur' ? 1 : bg === 'image' ? 2 : 0);
    if (bg) {
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, this.personTex);
      gl.uniform1i(u.uPerson!, 5);
      gl.uniform2f(u.uPersonTexel!, 1 / this.personSize.width, 1 / this.personSize.height);
      const body = input.points ? bodyFrame(input.points) : null;
      gl.uniform1f(u.uGateOn!, body ? 1 : 0);
      if (body) {
        gl.uniform2f(u.uBodyO!, body.ox, body.oy);
        gl.uniform2f(u.uBodyDown!, body.dx, body.dy);
        gl.uniform2f(u.uBodyScale!, body.fw, body.fh);
        // Tanpa mask rambut, elips kepala diperlebar supaya rambut tidak terpotong.
        gl.uniform1f(u.uGateHair!, this.hasHairMask ? 1 : 0);
        if (this.hasHairMask) gl.uniform2f(u.uHeadR!, 0.65, 0.8);
        else gl.uniform2f(u.uHeadR!, 0.9, 0.95);
      }
    }
    if (bg === 'blur') {
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, this.bgFill!.tex);
      gl.uniform1i(u.uBgFill!, 7);
      gl.uniform1f(u.uBgFillLevels!, this.fillLevels);
      // ±1,5% lebar layar: cukup buram seperti bokeh tanpa jadi blok warna.
      gl.uniform1f(u.uBgBlur!, Math.max(1, Math.log2(this.width / 2 / 64)));
    } else if (bg === 'image') {
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
      gl.uniform1i(u.uBgTex!, 6);
      const canvasAspect = this.width / this.height;
      const imageAspect = this.bgImage!.width / this.bgImage!.height;
      if (imageAspect > canvasAspect) gl.uniform2f(u.uBgScale!, canvasAspect / imageAspect, 1);
      else gl.uniform2f(u.uBgScale!, 1, imageAspect / canvasAspect);
    }
    // Rambut yang sudah dihapus tidak perlu diwarnai.
    gl.uniform1f(u.uHairOn!, hair && this.hasHairMask && !bald ? 1 : 0);
    if (hair) {
      gl.uniform3f(u.uHairColor!, ...hair.color);
      gl.uniform1f(u.uHairOpacity!, hair.opacity);
      gl.uniform1f(u.uHairRef!, hair.refLum);
    }

    gl.uniform1f(u.uBlushOn!, blush ? 1 : 0);
    if (blush && pts) {
      const [r, l] = cheekEllipses(pts, blush.area);
      gl.uniform3f(u.uBlushColor!, ...blush.color);
      gl.uniform1f(u.uBlushOpacity!, blush.opacity);
      gl.uniform4f(u.uCheek0!, r.cx, r.cy, r.rx, r.ry);
      gl.uniform4f(u.uCheek1!, l.cx, l.cy, l.rx, l.ry);
      gl.uniform4f(u.uCheekDir!, r.dir[0], r.dir[1], l.dir[0], l.dir[1]);
    }

    gl.uniform1f(u.uShadowOn!, shadow ? 1 : 0);
    if (shadow) {
      gl.uniform3f(u.uShadowColor!, ...shadow.color);
      gl.uniform1f(u.uShadowOpacity!, shadow.opacity);
      gl.uniform1i(u.uShadowFinish!, FINISH_CODE[shadow.finish]);
    }

    gl.uniform1f(u.uBrowOn!, brow ? 1 : 0);
    if (brow) {
      gl.uniform3f(u.uBrowColor!, ...brow.color);
      gl.uniform1f(u.uBrowOpacity!, brow.opacity);
    }

    gl.uniform1f(u.uLipOn!, lips ? 1 : 0);
    if (lips) {
      gl.uniform3f(u.uLipColor!, ...lips.color);
      gl.uniform1f(u.uLipOpacity!, lips.opacity);
      gl.uniform1f(u.uLipRef!, input.lipRef);
      gl.uniform1i(u.uLipFinish!, FINISH_CODE[lips.finish]);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (input.overlay && this.hasOverlayImage) this.drawOverlay(input.overlay);
    if (input.debugPoints) this.drawPoints(input.debugPoints);
  }

  /** PNG dari frame terakhir (tanpa efek mirror; app yang memutuskan orientasi). */
  async snapshot(): Promise<Blob> {
    return new Promise((resolve, reject) =>
      this.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Snapshot gagal'))), 'image/png'),
    );
  }

  dispose(): void {
    const gl = this.gl;
    if (this.maskA) deleteTarget(gl, this.maskA);
    if (this.maskB) deleteTarget(gl, this.maskB);
    if (this.fill) deleteTarget(gl, this.fill);
    if (this.bgFill) deleteTarget(gl, this.bgFill);
    gl.deleteTexture(this.personTex);
    gl.deleteTexture(this.bgTex);
    gl.deleteProgram(this.fillProg);
    gl.deleteTexture(this.videoTex);
    gl.deleteTexture(this.hairTex);
    gl.deleteTexture(this.overlayTex);
    gl.deleteBuffer(this.overlayVbo);
    gl.deleteVertexArray(this.overlayVao);
    gl.deleteProgram(this.overlayProg);
    gl.deleteBuffer(this.vbo);
    gl.deleteBuffer(this.gradPosVbo);
    gl.deleteBuffer(this.gradValVbo);
    gl.deleteVertexArray(this.vao);
    gl.deleteVertexArray(this.gradVao);
    gl.deleteVertexArray(this.emptyVao);
    gl.deleteProgram(this.polyProg);
    gl.deleteProgram(this.blurProg);
    gl.deleteProgram(this.compProg);
  }

  /** Tulis sumber isian push-pull (video di luar `mask`) lalu buat mipmap-nya (rata-rata bertingkat). */
  private drawFill(t: RenderTarget, mask: WebGLTexture, unit: number): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.viewport(0, 0, t.width, t.height);
    gl.useProgram(this.fillProg);
    gl.bindVertexArray(this.emptyVao);
    // Tanpa flip: texel isian (s, t) = video (s, t), sama dengan koordinat sampel di komposit.
    gl.uniform1f(this.fillU.uFlipY!, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.uniform1i(this.fillU.uVideo!, 0);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, mask);
    gl.uniform1i(this.fillU.uMask!, 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  private uploadHairMask(mask: HairMask): void {
    this.uploadMask(this.hairTex, mask);
    this.hasHairMask = true;
  }

  private uploadMask(tex: WebGLTexture, mask: HairMask): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, mask.width, mask.height, 0, gl.RED, gl.UNSIGNED_BYTE, mask.data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  private clearMask(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskA!.fbo);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private fillRing(points: Float32Array, ring: readonly number[], value: number, scale = 1): void {
    const gl = this.gl;
    this.triBuf = fanTriangles(points, ring, this.triBuf, scale);
    gl.bufferData(gl.ARRAY_BUFFER, this.triBuf.subarray(0, ring.length * 6), gl.DYNAMIC_DRAW);
    gl.uniform4f(this.polyU.uColor!, value, value, value, 1);
    gl.drawArrays(gl.TRIANGLES, 0, ring.length * 3);
  }

  private drawFaceMask(points: Float32Array, lips: FaceFx | null, shadow: FaceFx | null, brow: FaceFx | null): void {
    const gl = this.gl;
    const a = this.maskA!;
    const b = this.maskB!;

    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
    gl.viewport(0, 0, a.width, a.height);
    gl.clearColor(0, 0, 0, 0); // alpha = kanal alis
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.polyProg);
    gl.uniform2f(this.polyU.uSize!, this.width, this.height);
    gl.uniform1f(this.polyU.uYSign!, 1); // target offscreen: baris tekstur = baris video dari atas
    gl.uniform1f(this.polyU.uPointSize!, 1);

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    if (lips) {
      gl.colorMask(true, false, false, false);
      // Garis bibir: area 0,5..1,5 → kontur luar ±8% (overline/underline tipis, rongga mulut tetap).
      this.fillRing(points, LIP_OUTER, 1, 1 + (lips.area - 1) * 0.16);
      this.fillRing(points, LIP_INNER, 0);
    }
    // Celah mata selalu digambar: dipakai blush dan eyeshadow agar bola mata tidak ikut berwarna.
    gl.colorMask(false, false, true, false);
    this.fillRing(points, EYE_RING_R, 1);
    this.fillRing(points, EYE_RING_L, 1);

    if (shadow) {
      gl.colorMask(false, true, false, false);
      this.shadowBuf = eyeshadowMesh(points, this.shadowBuf, shadow.area);
      gl.bindVertexArray(this.gradVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.gradPosVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.shadowBuf.pos, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.gradValVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.shadowBuf.val, gl.DYNAMIC_DRAW);
      gl.uniform4f(this.polyU.uColor!, 1, 1, 1, 1);
      gl.drawArrays(gl.TRIANGLES, 0, EYESHADOW_VERTS);
    }
    if (brow) {
      gl.colorMask(false, false, false, true);
      this.browBuf = browMesh(points, this.browBuf, brow.area);
      gl.bindVertexArray(this.gradVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.gradPosVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.browBuf.pos, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.gradValVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.browBuf.val, gl.DYNAMIC_DRAW);
      gl.uniform4f(this.polyU.uColor!, 1, 1, 1, 1);
      gl.drawArrays(gl.TRIANGLES, 0, BROW_VERTS);
    }
    gl.colorMask(true, true, true, true);

    // Lebar blur mengikuti ukuran wajah di layar supaya tepi tetap lembut dari jauh maupun dekat.
    const fwMask = (faceWidth(points) * a.width) / this.width;
    const stepPx = Math.max(0.75, fwMask * 0.0032);

    gl.useProgram(this.blurProg);
    gl.bindVertexArray(this.emptyVao);
    gl.uniform1f(this.blurU.uFlipY!, 0);
    gl.uniform1i(this.blurU.uTex!, 0);
    gl.activeTexture(gl.TEXTURE0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo);
    gl.bindTexture(gl.TEXTURE_2D, a.tex);
    gl.uniform2f(this.blurU.uStep!, stepPx / a.width, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
    gl.bindTexture(gl.TEXTURE_2D, b.tex);
    gl.uniform2f(this.blurU.uStep!, 0, stepPx / a.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private drawOverlay(layer: OverlayLayer): void {
    const gl = this.gl;
    const uv = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const;
    const buf = this.overlayBuf;
    for (let i = 0; i < 4; i++) {
      buf[i * 4] = layer.corners[i]![0];
      buf[i * 4 + 1] = layer.corners[i]![1];
      buf[i * 4 + 2] = uv[i]![0];
      buf[i * 4 + 3] = uv[i]![1];
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.overlayProg);
    gl.bindVertexArray(this.overlayVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayVbo);
    gl.bufferData(gl.ARRAY_BUFFER, buf, gl.DYNAMIC_DRAW);
    const u = this.overlayU;
    gl.uniform2f(u.uSize!, this.width, this.height);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.overlayTex);
    gl.uniform1i(u.uTex!, 3);
    gl.uniform1f(u.uTintOn!, layer.tint ? 1 : 0);
    if (layer.tint) gl.uniform3f(u.uTint!, ...layer.tint);
    gl.uniform1f(u.uShade!, layer.shade);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }

  private drawPoints(points: Float32Array): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.polyProg);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.polyU.uSize!, this.width, this.height);
    gl.uniform1f(this.polyU.uYSign!, -1); // canvas: atas layar = clip y +1
    gl.uniform1f(this.polyU.uPointSize!, Math.max(2, this.width / 400));
    gl.uniform4f(this.polyU.uColor!, 0.2, 1, 0.6, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, points.length / 2);
  }
}
