// Siapkan MediaPipe di apps/web/public/vendor/mediapipe/: wasm dari paket npm + model (diunduh, SHA-256 dikunci).
// Disajikan sendiri (bukan CDN pihak ketiga) agar versi pasti dan tidak bergantung pada layanan luar saat demo.
// Pola sama dengan bagdja-videokit-app/scripts/vendor-mediapipe.mjs.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(join(process.cwd(), 'packages/engine/package.json'));
const pkgDir = dirname(require.resolve('@mediapipe/tasks-vision'));
const out = 'apps/web/public/vendor/mediapipe';
mkdirSync(out, { recursive: true });
for (const f of readdirSync(join(pkgDir, 'wasm'))) copyFileSync(join(pkgDir, 'wasm', f), join(out, f));

const sha = (b) => createHash('sha256').update(b).digest('hex');
async function fetchPinned(url, dest, hash) {
  if (existsSync(dest) && sha(readFileSync(dest)) === hash) return false;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal mengunduh ${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha(buf) !== hash) throw new Error(`Checksum ${dest} tidak cocok, berkas ditolak`);
  writeFileSync(dest, buf);
  return true;
}

await fetchPinned(
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  join(out, 'face_landmarker.task'),
  '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
);
await fetchPinned(
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/1/hair_segmenter.tflite',
  join(out, 'hair_segmenter.tflite'),
  '2628cf3ce5f695f604cbea2841e00befcaa3624bf80caf3664bef2656d59bf84',
);
await fetchPinned(
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite',
  join(out, 'selfie_segmenter.tflite'),
  '191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b',
);

const version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version;
console.log(`mediapipe tasks-vision ${version} + face_landmarker.task + hair_segmenter.tflite + selfie_segmenter.tflite → ${out}`);
