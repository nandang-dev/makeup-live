// Alat internal ?tool=hair: foto (mis. dari dataset Kaggle) → PNG rambut transparan + entri manifest.
// Semua diproses di browser memakai engine yang sama dengan try-on; foto tidak diunggah ke mana pun.
import { HairAssetExtractor, type OverlayAnchors } from '@makeup-live/engine';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { FACE_SHAPE_GUIDE } from '../data/hairstyles';
import { loadHairAssets, type HairAsset } from '../data/hairAssets';

interface Item {
  id: number;
  file: string;
  status: 'ok' | 'rejected';
  reason?: string;
  warnings: string[];
  url?: string;
  blob?: Blob;
  width?: number;
  height?: number;
  anchors?: OverlayAnchors;
  code: string;
  name: string;
  tags: string[];
}

type Boot = { kind: 'loading' } | { kind: 'ready'; extractor: HairAssetExtractor } | { kind: 'error'; message: string };

const CODE_RE = /^[a-z0-9][a-z0-9-]*$/;

/** Tag gaya yang dikenal panduan bentuk wajah → nama tampilan. */
const KNOWN_TAGS: [string, string][] = [
  ...new Map(Object.values(FACE_SHAPE_GUIDE.id).flatMap((g) => g.hair.flatMap((t) => (t.tag ? [[t.tag, t.name] as const] : [])))),
];

function slug(file: string): string {
  return file
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'gaya';
}

function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function HairTool() {
  const [boot, setBoot] = useState<Boot>({ kind: 'loading' });
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(0);
  const [source, setSource] = useState('');
  const [existing, setExisting] = useState<HairAsset[]>([]);

  useEffect(() => {
    let extractor: HairAssetExtractor | null = null;
    let cancelled = false;
    HairAssetExtractor.create().then(
      (e) => {
        if (cancelled) return e.close();
        extractor = e;
        setBoot({ kind: 'ready', extractor: e });
      },
      (e: unknown) => !cancelled && setBoot({ kind: 'error', message: e instanceof Error ? e.message : String(e) }),
    );
    loadHairAssets().then((a) => !cancelled && setExisting(a), () => {});
    return () => {
      cancelled = true;
      extractor?.close();
    };
  }, []);

  // Lepas object URL pratinjau saat halaman ditutup.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => () => itemsRef.current.forEach((i) => i.url && URL.revokeObjectURL(i.url)), []);

  const onFiles = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    if (boot.kind !== 'ready') return;
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    setBusy((b) => b + files.length);
    for (const file of files) {
      const base: Omit<Item, 'status' | 'warnings'> = { id: Date.now() + Math.random(), file: file.name, code: slug(file.name), name: '', tags: [] };
      let item: Item;
      try {
        const bmp = await createImageBitmap(file);
        const r = boot.extractor.extract(bmp);
        bmp.close();
        if (!r.ok) {
          item = { ...base, status: 'rejected', reason: r.reason, warnings: [] };
        } else {
          const blob = await new Promise<Blob | null>((res) => r.canvas.toBlob(res, 'image/png'));
          if (!blob) throw new Error('PNG gagal dibuat');
          item = {
            ...base,
            status: 'ok',
            warnings: r.warnings,
            blob,
            url: URL.createObjectURL(blob),
            width: r.canvas.width,
            height: r.canvas.height,
            anchors: r.anchors,
          };
        }
      } catch (err) {
        item = { ...base, status: 'rejected', reason: err instanceof Error ? err.message : String(err), warnings: [] };
      }
      setItems((list) => [...list, item]);
      setBusy((b) => b - 1);
    }
  };

  const update = (id: number, patch: Partial<Item>): void =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const remove = (id: number): void =>
    setItems((list) => {
      const it = list.find((i) => i.id === id);
      if (it?.url) URL.revokeObjectURL(it.url);
      return list.filter((i) => i.id !== id);
    });

  const accepted = items.filter((i) => i.status === 'ok');
  const problems = useMemo(() => {
    const out: string[] = [];
    if (!source.trim()) out.push('Isi sumber & lisensi dataset.');
    const seen = new Set<string>();
    for (const i of accepted) {
      if (!CODE_RE.test(i.code)) out.push(`Kode "${i.code}" hanya boleh huruf kecil, angka, dan "-".`);
      if (seen.has(i.code)) out.push(`Kode "${i.code}" dipakai lebih dari sekali.`);
      seen.add(i.code);
      if (!i.name.trim()) out.push(`${i.code}: nama belum diisi.`);
    }
    return out;
  }, [accepted, source]);

  const downloadAll = (): void => {
    const fresh: HairAsset[] = accepted.map((i) => ({
      code: i.code,
      name: i.name.trim(),
      tags: i.tags,
      src: `/overlays/hair/${i.code}.png`,
      anchors: i.anchors!,
      source: source.trim(),
    }));
    // Gaya lama dipertahankan kecuali kodenya ditimpa gaya baru.
    const codes = new Set(fresh.map((a) => a.code));
    const styles = [...existing.filter((a) => !codes.has(a.code)), ...fresh];
    download('manifest.json', new Blob([`${JSON.stringify({ styles }, null, 2)}\n`], { type: 'application/json' }));
    accepted.forEach((i) => download(`${i.code}.png`, i.blob!));
  };

  return (
    <main className="tool">
      <h1>Alat aset gaya rambut</h1>
      <p className="hint">
        Pilih foto wajah lurus ke kamera dengan rambut terlihat jelas. Hasil diunduh lalu ditaruh di{' '}
        <code>apps/web/public/overlays/hair/</code>. Foto diproses di browser ini saja.
      </p>
      {boot.kind === 'loading' && <p>Memuat model…</p>}
      {boot.kind === 'error' && <p role="alert">Model gagal dimuat: {boot.message}</p>}

      <label className="tool__field">
        Sumber & lisensi (wajib, ikut ke manifest)
        <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Kaggle: <pemilik>/<dataset> — lisensi CC0" />
      </label>
      <label className="tool__field">
        Foto
        <input type="file" accept="image/*" multiple disabled={boot.kind !== 'ready'} onChange={(e) => void onFiles(e)} />
      </label>
      {busy > 0 && <p role="status">Memproses {busy} foto…</p>}
      {existing.length > 0 && <p className="hint">Manifest sekarang: {existing.length} gaya ({existing.map((a) => a.code).join(', ')}).</p>}

      <div className="tool__grid">
        {items.map((i) => (
          <article key={i.id} className={`tool__card${i.status === 'rejected' ? ' tool__card--rejected' : ''}`}>
            <header>
              <span title={i.file}>{i.file}</span>
              <button type="button" className="link" onClick={() => remove(i.id)}>
                Hapus
              </button>
            </header>
            {i.status === 'rejected' ? (
              <p>Ditolak: {i.reason}</p>
            ) : (
              <>
                <div className="tool__preview">
                  <img src={i.url} alt={`Rambut ${i.file}`} />
                  {i.anchors &&
                    Object.entries(i.anchors).map(([k, [x, y]]) => (
                      <span key={k} className="tool__dot" title={k} style={{ left: `${(x / i.width!) * 100}%`, top: `${(y / i.height!) * 100}%` }} />
                    ))}
                </div>
                {i.warnings.map((w) => (
                  <p key={w} className="hint">
                    ⚠ {w}
                  </p>
                ))}
                <label className="tool__field">
                  Kode
                  <input value={i.code} onChange={(e) => update(i.id, { code: e.target.value })} />
                </label>
                <label className="tool__field">
                  Nama
                  <input value={i.name} onChange={(e) => update(i.id, { name: e.target.value })} placeholder="mis. Bob sebahu" />
                </label>
                <div className="chips">
                  {KNOWN_TAGS.map(([tag, label]) => (
                    <button
                      key={tag}
                      type="button"
                      className="chip-btn"
                      title={label}
                      aria-pressed={i.tags.includes(tag)}
                      onClick={() => update(i.id, { tags: i.tags.includes(tag) ? i.tags.filter((t) => t !== tag) : [...i.tags, tag] })}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </>
            )}
          </article>
        ))}
      </div>

      {accepted.length > 0 && (
        <footer className="tool__footer">
          {problems.map((p) => (
            <p key={p} className="hint">
              {p}
            </p>
          ))}
          <button type="button" className="btn" disabled={problems.length > 0} onClick={downloadAll}>
            Unduh {accepted.length} PNG + manifest.json
          </button>
        </footer>
      )}
    </main>
  );
}
