import { describe, expect, it, vi } from 'vitest';
import { fetchExif, readExif } from '../src/viewer/exif.js';

type Tag = { tag: number; type: number; count: number; value: number | string | [number, number] };

/** Builds a big-endian JPEG with an EXIF block: IFD0 (make, model, exif pointer) and an Exif IFD. */
function jpegWithExif(ifd0: Tag[], exifIfd: Tag[]): ArrayBuffer {
  const data: number[] = [];
  const u16 = (v: number) => data.push((v >> 8) & 255, v & 255);
  const u32 = (v: number) => data.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  const tiffStart = 0;
  // Layout: header(8) + IFD0 + Exif IFD + value area. Compute offsets first.
  const ifdSize = (n: number) => 2 + n * 12 + 4;
  const ifd0At = 8;
  const exifAt = ifd0At + ifdSize(ifd0.length + 1);
  const valueAt = exifAt + ifdSize(exifIfd.length);
  const area: number[] = [];
  const place = (bytes: number[]): number => {
    const at = valueAt + area.length;
    area.push(...bytes);
    return at;
  };
  const encode = (tag: Tag): { bytes: number[]; inline?: number[] } => {
    const out: number[] = [];
    if (typeof tag.value === 'string') {
      const bytes = [...tag.value].map((c) => c.charCodeAt(0)).concat(0);
      return { bytes, inline: bytes };
    }
    if (Array.isArray(tag.value)) {
      const [n, d] = tag.value;
      out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, (d >>> 24) & 255, (d >>> 16) & 255, (d >>> 8) & 255, d & 255);
      return { bytes: out };
    }
    return { bytes: tag.type === 3 ? [(tag.value >> 8) & 255, tag.value & 255, 0, 0] : [0, 0, (tag.value >> 8) & 255, tag.value & 255], inline: tag.type === 3 ? [(tag.value >> 8) & 255, tag.value & 255, 0, 0] : [0, 0, (tag.value >> 8) & 255, tag.value & 255] };
  };
  const writeIfd = (tags: Tag[]): void => {
    u16(tags.length);
    for (const tag of [...tags].sort((a, b) => a.tag - b.tag)) {
      u16(tag.tag);
      u16(tag.type);
      u32(tag.count);
      const { bytes } = encode(tag);
      if (bytes.length <= 4) data.push(...bytes, ...Array(4 - bytes.length).fill(0));
      else u32(place(bytes));
    }
    u32(0);
  };
  // header
  data.push(0x4d, 0x4d);
  u16(42);
  u32(ifd0At);
  writeIfd([...ifd0, { tag: 0x8769, type: 4, count: 1, value: 0 }].map((t) => (t.tag === 0x8769 ? { ...t, value: exifAt } : t)) as Tag[]);
  writeIfd(exifIfd);
  data.push(...area);
  void tiffStart;
  const tiff = Uint8Array.from(data);
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = app1.length + 2;
  const file = [0xff, 0xd8, 0xff, 0xe1, (len >> 8) & 255, len & 255, ...app1, 0xff, 0xd9];
  return Uint8Array.from(file).buffer;
}

// u32 values written through encode() above for type 4 use the low 16 bits: fine for these small offsets.

const camera: Tag[] = [
  { tag: 0x010f, type: 2, count: 10, value: 'FUJIFILM' },
  { tag: 0x0110, type: 2, count: 10, value: 'X-T5' },
];
const exposure: Tag[] = [
  { tag: 0x829a, type: 5, count: 1, value: [1, 250] },
  { tag: 0x829d, type: 5, count: 1, value: [8, 1] },
  { tag: 0x8827, type: 3, count: 1, value: 160 },
  { tag: 0x9003, type: 2, count: 20, value: '2026:08:12 20:31:05' },
  { tag: 0x920a, type: 5, count: 1, value: [35, 1] },
  { tag: 0xa434, type: 2, count: 12, value: 'XF35mmF1.4 R' },
];

describe('readExif', () => {
  it('reads camera, lens, date and exposure', () => {
    const info = readExif(jpegWithExif(camera, exposure));
    expect(info).toEqual({
      camera: 'FUJIFILM X-T5',
      lens: 'XF35mmF1.4 R',
      taken: '2026-08-12T20:31:05',
      exposure: '1/250 s · f/8 · ISO 160 · 35 mm',
    });
  });

  it('does not repeat the make when the model already starts with it', () => {
    const info = readExif(jpegWithExif([
      { tag: 0x010f, type: 2, count: 6, value: 'Canon' },
      { tag: 0x0110, type: 2, count: 14, value: 'Canon EOS R5' },
    ], []));
    expect(info?.camera).toBe('Canon EOS R5');
  });

  it('shows long exposures in seconds', () => {
    expect(readExif(jpegWithExif([], [{ tag: 0x829a, type: 5, count: 1, value: [2, 1] }]))?.exposure).toBe('2 s');
  });

  it('returns undefined for non-JPEG or EXIF-less data', () => {
    expect(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeUndefined();
    expect(readExif(new ArrayBuffer(0))).toBeUndefined();
    expect(readExif(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer)).toBeUndefined();
  });

  it('survives truncated and corrupt data without throwing', () => {
    const good = new Uint8Array(jpegWithExif(camera, exposure));
    for (const cut of [10, 24, 40, 60, 90]) {
      expect(() => readExif(good.slice(0, cut).buffer)).not.toThrow();
    }
    const junk = new Uint8Array(good);
    junk.fill(0xff, 20, 60);
    expect(() => readExif(junk.buffer)).not.toThrow();
  });
});

describe('fetchExif', () => {
  it('requests only the start of the file and parses it', async () => {
    const buffer = jpegWithExif(camera, exposure);
    const fetcher = vi.fn(async () => new Response(buffer));
    const info = await fetchExif('https://x.com/a.jpg', fetcher);
    expect(info?.camera).toBe('FUJIFILM X-T5');
    expect(fetcher).toHaveBeenCalledWith('https://x.com/a.jpg', { headers: { Range: 'bytes=0-131071' } });
  });

  it('returns undefined on network errors and bad statuses', async () => {
    expect(await fetchExif('https://x.com/a.jpg', async () => Promise.reject(new Error('cors')))).toBeUndefined();
    expect(await fetchExif('https://x.com/a.jpg', async () => new Response('', { status: 404 }))).toBeUndefined();
  });
});
