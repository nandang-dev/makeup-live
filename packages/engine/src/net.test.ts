import { afterEach, describe, expect, it, vi } from 'vitest';
import { combineProgress, fetchBytes } from './net';

function streamResponse(chunks: number[], headers: Record<string, string> = {}): Response {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const n of chunks) c.enqueue(new Uint8Array(n).fill(7));
      c.close();
    },
  });
  return new Response(body, { headers });
}

afterEach(() => vi.unstubAllGlobals());

describe('fetchBytes', () => {
  it('menggabungkan chunk dan melaporkan progres sampai 1', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => streamResponse([50, 50], { 'content-length': '100' })));
    const seen: number[] = [];
    const out = await fetchBytes('/x', 999, (f) => seen.push(f));
    expect(out.length).toBe(100);
    expect(seen).toEqual([0.5, 0.99, 1]);
  });

  it('memakai sizeHint bila respons terkompresi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => streamResponse([100], { 'content-length': '10', 'content-encoding': 'gzip' })));
    const seen: number[] = [];
    await fetchBytes('/x', 400, (f) => seen.push(f));
    expect(seen[0]).toBeCloseTo(0.25, 6);
  });

  it('melempar error untuk HTTP gagal', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 404 })));
    await expect(fetchBytes('/x', 1)).rejects.toThrow('HTTP 404');
  });
});

describe('combineProgress', () => {
  it('menimbang progres menurut ukuran', () => {
    const seen: number[] = [];
    const [a, b] = combineProgress([300, 100], (f) => seen.push(f));
    a!(1);
    expect(seen.at(-1)).toBeCloseTo(0.75, 6);
    b!(1);
    expect(seen.at(-1)).toBe(1);
  });
});
