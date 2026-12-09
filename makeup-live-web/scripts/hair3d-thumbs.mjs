// Thumbnail tiap gaya rambut 3D untuk kartu pilihan gaya: kepala polos + rambut, dilihat sedikit
// menyerong. Dirender di CPU (rasterizer segitiga + z-buffer, Lambert), tanpa GPU/browser, lalu
// ditulis sebagai PNG dan dicatat di manifest (`thumb`).
//
// Pemakaian: node scripts/hair3d-thumbs.mjs [folder-model]   (jalankan setelah hair3d-extract)
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

const dir = process.argv[2] ?? 'apps/web/public/models/hair3d';
/** Ukuran akhir; dirender 2× lalu diperkecil (antialias). */
const SIZE = 192;
const SS = 2;
const YAW = (-22 * Math.PI) / 180;
const PITCH = (8 * Math.PI) / 180;
// Linear (bukan sRGB): kulit ±#e0b8a0, rambut ±#3c2a20.
const SKIN = [0.75, 0.48, 0.35];
const HAIR = [0.05, 0.026, 0.016];
const LIGHT = norm([-0.4, 0.7, 0.6]);

await MeshoptDecoder.ready;
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Segitiga (ruang kanonik) dari semua mesh di GLB, transform node sudah diterapkan. */
async function triangles(file) {
  const doc = await io.read(file);
  const out = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    const xf = (p) => [
      m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
    ];
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      const pts = [];
      for (let i = 0; i < pos.getCount(); i++) pts.push(xf(pos.getElement(i, [0, 0, 0])));
      const n = idx ? idx.getCount() : pts.length;
      for (let k = 0; k + 2 < n; k += 3) {
        const a = idx ? idx.getScalar(k) : k;
        const b = idx ? idx.getScalar(k + 1) : k + 1;
        const c = idx ? idx.getScalar(k + 2) : k + 2;
        out.push([pts[a], pts[b], pts[c]]);
      }
    }
  }
  return out;
}

/** Putar ke arah pandang (yaw lalu pitch); z besar = dekat kamera. */
function view(p) {
  const cy = Math.cos(YAW);
  const sy = Math.sin(YAW);
  const x = cy * p[0] + sy * p[2];
  const z1 = -sy * p[0] + cy * p[2];
  const cp = Math.cos(PITCH);
  const sp = Math.sin(PITCH);
  return [x, cp * p[1] - sp * z1, sp * p[1] + cp * z1];
}

function render(layers) {
  const W = SIZE * SS;
  const all = layers.flatMap((l) => l.tris.flat().map(view));
  const minX = Math.min(...all.map((p) => p[0]));
  const maxX = Math.max(...all.map((p) => p[0]));
  const minY = Math.min(...all.map((p) => p[1]));
  const maxY = Math.max(...all.map((p) => p[1]));
  const span = Math.max(maxX - minX, maxY - minY) * 1.08;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const toPx = (p) => [((p[0] - cx) / span + 0.5) * W, (0.5 - (p[1] - cy) / span) * W, p[2]];

  const depth = new Float32Array(W * W).fill(-Infinity);
  const rgba = new Float32Array(W * W * 4);
  for (const { tris, color } of layers) {
    for (const t of tris) {
      const v = t.map(view);
      const e1 = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]];
      const e2 = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
      let n = norm([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
      if (n[2] < 0) n = [-n[0], -n[1], -n[2]]; // hair card dua sisi: hadapkan ke kamera
      const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const shade = 0.35 + 0.75 * diff;
      const [a, b, c] = v.map(toPx);
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const y1 = Math.min(W - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-9) continue;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const w0 = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
          const w1 = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * a[2] + w1 * b[2] + w2 * c[2];
          const i = y * W + x;
          if (z <= depth[i]) continue;
          depth[i] = z;
          rgba[i * 4] = Math.min(1, color[0] * shade);
          rgba[i * 4 + 1] = Math.min(1, color[1] * shade);
          rgba[i * 4 + 2] = Math.min(1, color[2] * shade);
          rgba[i * 4 + 3] = 1;
        }
      }
    }
  }

  // Perkecil SS× (rata-rata kotak, premultiplied) → RGBA8.
  const out = Buffer.alloc(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let r = 0, g = 0, bl = 0, al = 0;
      for (let j = 0; j < SS; j++) {
        for (let k = 0; k < SS; k++) {
          const i = ((y * SS + j) * W + x * SS + k) * 4;
          r += rgba[i] * rgba[i + 3];
          g += rgba[i + 1] * rgba[i + 3];
          bl += rgba[i + 2] * rgba[i + 3];
          al += rgba[i + 3];
        }
      }
      const o = (y * SIZE + x) * 4;
      const srgb = (v) => Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2));
      out[o] = al ? srgb(r / al) : 0;
      out[o + 1] = al ? srgb(g / al) : 0;
      out[o + 2] = al ? srgb(bl / al) : 0;
      out[o + 3] = Math.round((255 * al) / (SS * SS));
    }
  }
  return out;
}

function png(width, height, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const manifestPath = join(dir, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const head = await triangles(join(dir, manifest.occluder.split('/').pop()));
mkdirSync(join(dir, 'thumbs'), { recursive: true });
for (const style of manifest.styles) {
  const hair = await triangles(join(dir, style.src.split('/').pop()));
  const file = `${style.code}.png`;
  const bin = png(SIZE, SIZE, render([
    { tris: head, color: SKIN },
    { tris: hair, color: HAIR },
  ]));
  writeFileSync(join(dir, 'thumbs', file), bin);
  style.thumb = `/models/hair3d/thumbs/${file}`;
  console.log(`thumbs/${file}: ${(bin.length / 1024).toFixed(0)} KB`);
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
