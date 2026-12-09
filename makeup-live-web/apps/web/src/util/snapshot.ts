// Snapshot: frame engine → dicerminkan (sama seperti yang dilihat pengguna) → watermark → bagikan / unduh.

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

/** Gambar PNG dengan cermin horizontal dan watermark kecil di pojok kanan bawah. */
export async function composeSnapshot(frame: Blob, watermark: string): Promise<Blob> {
  const img = await createImageBitmap(frame);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak tersedia');
  ctx.save();
  ctx.translate(img.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
  img.close();

  const size = Math.max(14, Math.round(img.width * 0.022));
  const pad = Math.round(size * 0.9);
  ctx.font = `600 ${size}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = size * 0.4;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fillText(watermark, img.width - pad, img.height - pad);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Snapshot gagal'))), 'image/png'),
  );
}

/** Share sheet bila browser mendukung berbagi file (HP), selain itu unduh. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<ShareOutcome> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Share gagal karena alasan lain: jatuh ke unduh.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
