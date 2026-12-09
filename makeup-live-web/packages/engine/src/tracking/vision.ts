// Pemuatan MediaPipe Tasks Vision dari aset yang disajikan sendiri (apps/web/public/vendor/mediapipe/).
// Gambar kamera tidak pernah keluar dari perangkat: semua inferensi jalan di WASM/WebGL browser.
import type { FilesetResolver } from '@mediapipe/tasks-vision';
import { combineProgress, fetchBytes } from '../net';
import type { Delegate } from '../types';

/** Tipe fileset WASM (tidak diekspor langsung oleh paket MediaPipe). */
export type WasmFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

/** Ukuran berkas versi terkunci (lihat scripts/vendor-mediapipe.mjs); hanya cadangan perkiraan progres. */
export const ASSET_SIZE = {
  wasm: 14_603_354,
  faceModel: 3_758_596,
  hairModel: 781_618,
  personModel: 249_537,
} as const;

/** Nama berkas sama dengan pilihan FilesetResolver.forVisionTasks (varian non-module). */
const WASM_LOADER = 'vision_wasm_internal.js';
const WASM_BINARY = 'vision_wasm_internal.wasm';

export interface VisionAssets {
  fileset: WasmFileset;
  /** URL absolut folder aset, diakhiri `/`. */
  base: string;
  faceModel: Uint8Array;
  /** Lepas blob URL wasm. Panggil saat engine dibuang. */
  release(): void;
}

/** Unduh wasm + model wajah secara paralel dengan progres gabungan 0..1. */
export async function loadVision(assetBase: string, onProgress?: (fraction: number) => void): Promise<VisionAssets> {
  const base = new URL(assetBase.endsWith('/') ? assetBase : `${assetBase}/`, location.href).href;
  const [pWasm, pFace] = combineProgress([ASSET_SIZE.wasm, ASSET_SIZE.faceModel], (f) => onProgress?.(f));
  const [wasm, faceModel] = await Promise.all([
    fetchBytes(`${base}${WASM_BINARY}`, ASSET_SIZE.wasm, pWasm),
    fetchBytes(`${base}face_landmarker.task`, ASSET_SIZE.faceModel, pFace),
  ]);
  const wasmUrl = URL.createObjectURL(new Blob([wasm as BlobPart], { type: 'application/wasm' }));
  return {
    fileset: { wasmLoaderPath: `${base}${WASM_LOADER}`, wasmBinaryPath: wasmUrl },
    base,
    faceModel,
    release: () => URL.revokeObjectURL(wasmUrl),
  };
}

/** Coba GPU dulu, mundur ke CPU bila WebGL MediaPipe gagal (mis. HP lama / Safari tertentu). */
export async function withDelegate<T>(make: (delegate: Delegate) => Promise<T>): Promise<{ task: T; delegate: Delegate }> {
  try {
    return { task: await make('GPU'), delegate: 'GPU' };
  } catch (gpuError) {
    console.warn('[makeup-live] delegate GPU gagal, pakai CPU', gpuError);
    return { task: await make('CPU'), delegate: 'CPU' };
  }
}
