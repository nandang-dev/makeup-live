import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { FACE_SHAPE_GUIDE } from './hairstyles';
import { parseHairManifest } from './hairAssets';

const anchors = { forehead: [200, 100], chin: [200, 300], right: [120, 200], left: [280, 200] };
const entry = { code: 'bob-1', name: 'Bob', tags: ['bob'], src: '/overlays/hair/bob-1.png', anchors, source: 'Kaggle: X (CC0)' };

describe('parseHairManifest', () => {
  it('membaca entri valid', () => {
    expect(parseHairManifest({ styles: [entry] })).toEqual([entry]);
  });

  it('melewati entri rusak tanpa menggagalkan sisanya', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bad = [
      { ...entry, src: 'https://contoh.com/a.png' },
      { ...entry, src: '/overlays/hair/../x.png' },
      { ...entry, anchors: { ...anchors, chin: [1] } },
      { ...entry, code: 3 },
      null,
    ];
    expect(parseHairManifest({ styles: [...bad, entry] })).toEqual([entry]);
    expect(warn).toHaveBeenCalledTimes(bad.length);
    warn.mockRestore();
  });

  it('mengisi default tags & source', () => {
    const { tags: _t, source: _s, ...rest } = entry;
    expect(parseHairManifest({ styles: [rest] })[0]).toMatchObject({ tags: [], source: '' });
  });

  it('bentuk tidak dikenal → kosong', () => {
    expect(parseHairManifest(null)).toEqual([]);
    expect(parseHairManifest({ styles: 'x' })).toEqual([]);
  });
});

// Manifest yang ikut di-deploy harus valid penuh, berkasnya ada, dan sumber/lisensi tercatat.
const MANIFEST = new URL('../../public/overlays/hair/manifest.json', import.meta.url);
it.runIf(existsSync(MANIFEST))('public/overlays/hair/manifest.json valid penuh', () => {
  const raw = JSON.parse(readFileSync(MANIFEST, 'utf8')) as { styles: unknown[] };
  const assets = parseHairManifest(raw);
  const knownTags = new Set(Object.values(FACE_SHAPE_GUIDE.id).flatMap((g) => g.hair.flatMap((t) => (t.tag ? [t.tag] : []))));
  expect(assets.length).toBe(raw.styles.length);
  expect(new Set(assets.map((a) => a.code)).size).toBe(assets.length);
  for (const a of assets) {
    expect(existsSync(new URL(`../../public${a.src}`, import.meta.url)), `${a.code}: berkas ada`).toBe(true);
    expect(a.source.trim(), `${a.code}: sumber/lisensi wajib`).not.toBe('');
    for (const t of a.tags) expect(knownTags, `${a.code}: tag dikenal`).toContain(t);
  }
});
