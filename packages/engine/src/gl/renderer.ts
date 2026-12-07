// Renderer WebGL2. Semua koordinat kerja = ruang piksel video (origin kiri-atas).
// Pass per frame:
//   1. unggah frame video → tekstur
//   2. mask bibir: kipas kontur luar (1) lalu rongga mulut (0) → target setengah resolusi
//   3. haluskan tepi mask bibir (blur Gaussian terpisah H lalu V)
//   4. komposit ke canvas: rambut → bibir, recolor dengan mempertahankan rasio luminans asli
//   5. (debug) titik landmark
import type { Rgb } from '../color';
import type { HairMask } from '../tracking/hairSegmenter';
import { fanTriangles, LIP_INNER, LIP_OUTER, ringBounds } from '../masks/lips';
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

const POLY_VS = `#version 300 es
in vec2 aPos;
uniform vec2 uSize;
uniform float uYSign;
uniform float uPointSize;
void main() {
  vec2 c = aPos / uSize * 2.0 - 1.0;
  gl_Position = vec4(c.x, c.y * uYSign, 0.0, 1.0);
  gl_PointSize = uPointSize;
}`;

const FILL_FS = `#version 300 es
precision mediump float;
uniform vec4 uColor;
out vec4 o;
void main() { o = uColor; }`;

const BLUR_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;
out vec4 o;
void main() {
  float w[5] = float[](0.2270270, 0.1945946, 0.1216216, 0.0540540, 0.0162162);
  float v = texture(uTex, vUv).r * w[0];
  for (int i = 1; i < 5; i++) {
    v += texture(uTex, vUv + uStep * float(i)).r * w[i];
    v += texture(uTex, vUv - uStep * float(i)).r * w[i];
  }
  o = vec4(v, 0.0, 0.0, 1.0);
}`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uVideo;
uniform sampler2D uLipMask;
uniform sampler2D uHairMask;
uniform float uLipOn;
uniform vec3 uLipColor;
uniform float uLipOpacity;
uniform float uLipRef;
uniform float uHairOn;
uniform vec3 uHairColor;
uniform float uHairOpacity;
uniform float uHairRef;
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

void main() {
  vec3 c = toLinear(texture(uVideo, vUv).rgb);
  if (uHairOn > 0.5) {
    float m = smoothstep(0.35, 0.85, texture(uHairMask, vUv).r);
    c = mix(c, recolor(c, uHairColor, uHairRef, 0.9, 4.0), m * uHairOpacity);
  }
  if (uLipOn > 0.5) {
    float m = texture(uLipMask, vUv).r;
    c = mix(c, recolor(c, uLipColor, uLipRef, 0.75, 2.5), m * uLipOpacity);
  }
  o = vec4(toSrgb(clamp(c, 0.0, 1.0)), 1.0);
}`;

export interface LipLayer {
  points: Float32Array;
  color: Rgb;
  opacity: number;
  refLum: number;
}

export interface HairLayer {
  /** Mask baru untuk diunggah; null = pakai mask terakhir. */
  mask: HairMask | null;
  color: Rgb;
  opacity: number;
  refLum: number;
}

export interface FrameInput {
  lips: LipLayer | null;
  hair: HairLayer | null;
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
  private readonly polyU: Uniforms;
  private readonly blurU: Uniforms;
  private readonly compU: Uniforms;
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly emptyVao: WebGLVertexArrayObject;
  private readonly videoTex: WebGLTexture;
  private readonly hairTex: WebGLTexture;
  private lipA: RenderTarget | null = null;
  private lipB: RenderTarget | null = null;
  private hasHairMask = false;
  private triBuf: Float32Array = new Float32Array(LIP_OUTER.length * 6);
  private width = 0;
  private height = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 tidak didukung browser ini');
    this.gl = gl;
    this.polyProg = compileProgram(gl, POLY_VS, FILL_FS);
    this.blurProg = compileProgram(gl, FULLSCREEN_VS, BLUR_FS);
    this.compProg = compileProgram(gl, FULLSCREEN_VS, COMPOSITE_FS);
    this.polyU = uniforms(gl, this.polyProg, ['uSize', 'uYSign', 'uPointSize', 'uColor']);
    this.blurU = uniforms(gl, this.blurProg, ['uFlipY', 'uTex', 'uStep']);
    this.compU = uniforms(gl, this.compProg, [
      'uFlipY', 'uVideo', 'uLipMask', 'uHairMask',
      'uLipOn', 'uLipColor', 'uLipOpacity', 'uLipRef',
      'uHairOn', 'uHairColor', 'uHairOpacity', 'uHairRef',
    ]);

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const emptyVao = gl.createVertexArray();
    if (!vao || !vbo || !emptyVao) throw new Error('Buffer WebGL gagal dibuat');
    this.vao = vao;
    this.vbo = vbo;
    this.emptyVao = emptyVao;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const loc = gl.getAttribLocation(this.polyProg, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.videoTex = createTexture(gl);
    this.hairTex = createTexture(gl);
  }

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    const gl = this.gl;
    this.width = this.canvas.width = width;
    this.height = this.canvas.height = height;
    if (this.lipA) deleteTarget(gl, this.lipA);
    if (this.lipB) deleteTarget(gl, this.lipB);
    const mw = Math.max(1, Math.round(width / 2));
    const mh = Math.max(1, Math.round(height / 2));
    this.lipA = createTarget(gl, mw, mh);
    this.lipB = createTarget(gl, mw, mh);
  }

  render(video: HTMLVideoElement, input: FrameInput): void {
    const gl = this.gl;
    if (!this.lipA || !this.lipB) return;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

    if (input.hair?.mask) this.uploadHairMask(input.hair.mask);
    if (input.lips) this.drawLipMask(input.lips.points);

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
    gl.bindTexture(gl.TEXTURE_2D, this.lipA.tex);
    gl.uniform1i(u.uLipMask!, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.hairTex);
    gl.uniform1i(u.uHairMask!, 2);

    const lips = input.lips;
    gl.uniform1f(u.uLipOn!, lips ? 1 : 0);
    if (lips) {
      gl.uniform3f(u.uLipColor!, ...lips.color);
      gl.uniform1f(u.uLipOpacity!, lips.opacity);
      gl.uniform1f(u.uLipRef!, lips.refLum);
    }
    const hair = input.hair;
    gl.uniform1f(u.uHairOn!, hair && this.hasHairMask ? 1 : 0);
    if (hair) {
      gl.uniform3f(u.uHairColor!, ...hair.color);
      gl.uniform1f(u.uHairOpacity!, hair.opacity);
      gl.uniform1f(u.uHairRef!, hair.refLum);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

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
    if (this.lipA) deleteTarget(gl, this.lipA);
    if (this.lipB) deleteTarget(gl, this.lipB);
    gl.deleteTexture(this.videoTex);
    gl.deleteTexture(this.hairTex);
    gl.deleteBuffer(this.vbo);
    gl.deleteVertexArray(this.vao);
    gl.deleteVertexArray(this.emptyVao);
    gl.deleteProgram(this.polyProg);
    gl.deleteProgram(this.blurProg);
    gl.deleteProgram(this.compProg);
  }

  private uploadHairMask(mask: HairMask): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.hairTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, mask.width, mask.height, 0, gl.RED, gl.UNSIGNED_BYTE, mask.data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    this.hasHairMask = true;
  }

  private drawLipMask(points: Float32Array): void {
    const gl = this.gl;
    const a = this.lipA!;
    const b = this.lipB!;

    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
    gl.viewport(0, 0, a.width, a.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.polyProg);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.polyU.uSize!, this.width, this.height);
    gl.uniform1f(this.polyU.uYSign!, 1); // target offscreen: baris tekstur = baris video dari atas
    gl.uniform1f(this.polyU.uPointSize!, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);

    this.triBuf = fanTriangles(points, LIP_OUTER, this.triBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.triBuf, gl.DYNAMIC_DRAW);
    gl.uniform4f(this.polyU.uColor!, 1, 1, 1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, LIP_OUTER.length * 3);

    this.triBuf = fanTriangles(points, LIP_INNER, this.triBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.triBuf, gl.DYNAMIC_DRAW);
    gl.uniform4f(this.polyU.uColor!, 0, 0, 0, 1);
    gl.drawArrays(gl.TRIANGLES, 0, LIP_INNER.length * 3);

    // Lebar blur mengikuti ukuran bibir di layar supaya tepi tetap lembut dari jauh maupun dekat.
    const bounds = ringBounds(points, LIP_OUTER);
    const lipWidthMask = ((bounds.maxX - bounds.minX) * a.width) / this.width;
    const stepPx = Math.max(0.75, lipWidthMask * 0.008);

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
