import { describe, expect, it } from 'vitest';
import { DEFAULT_METADATA_FIELDS, aspectRatio, buildMetadata, formatBytes, formatDate } from '../src/viewer/metadata.js';
import type { ImageItem } from '../src/types.js';

const item: ImageItem = {
  id: 'trips/2026/beach-sunset.jpg',
  src: 'https://cdn.example.com/trips/2026/beach-sunset.jpg?x=1',
  title: 'beach-sunset',
  contentType: 'image/jpeg',
  sizeBytes: 5_033_164,
  modifiedAt: '2026-08-12T18:42:00Z',
  width: 6000,
  height: 4000,
  metadata: { camera: 'Fujifilm X-T5', storageClass: 'STANDARD', accessTier: 'Hot' },
};

const rows = (groups: ReturnType<typeof buildMetadata>) => Object.fromEntries(groups.flatMap((g) => g.rows.map((r) => [r.key, r.value])));

describe('buildMetadata', () => {
  it('shows the default fields, grouped', () => {
    const groups = buildMetadata(item, { fields: DEFAULT_METADATA_FIELDS, locale: 'en-GB' });
    expect(groups.map((g) => g.title)).toEqual(['General', 'Image']);
    expect(rows(groups)).toMatchObject({
      name: 'beach-sunset',
      path: 'trips/2026/beach-sunset.jpg',
      format: 'JPEG',
      size: '4.8 MB',
      dimensions: '6000 × 4000 px',
    });
    expect(rows(groups).modified).toContain('2026');
  });

  it('only shows requested fields', () => {
    expect(rows(buildMetadata(item, { fields: ['name'] }))).toEqual({ name: 'beach-sunset' });
  });

  it('uses the measured size when the source gave none', () => {
    const bare: ImageItem = { id: 'a', src: 'https://x.com/a.png' };
    const groups = buildMetadata(bare, { fields: ['dimensions', 'megapixels', 'aspect'], measured: { w: 1600, h: 900 } });
    expect(rows(groups)).toEqual({ dimensions: '1600 × 900 px', megapixels: '1.4 MP', aspect: '16:9' });
  });

  it('leaves out fields with no value instead of showing a dash', () => {
    const bare: ImageItem = { id: 'a', src: 'data:image/png;base64,AA' };
    expect(buildMetadata(bare, { fields: ['size', 'modified', 'dimensions', 'camera'] })).toEqual([]);
  });

  it('falls back to the file extension for the format', () => {
    expect(rows(buildMetadata({ id: 'a', src: 'https://x.com/a.WEBP?v=2' }, { fields: ['format'] })).format).toBe('WEBP');
  });

  it('lists provider extras under Details when asked for custom', () => {
    const groups = buildMetadata(item, { fields: ['custom'] });
    expect(groups).toEqual([
      { id: 'details', title: 'Details', rows: [
        { key: 'storageClass', label: 'Storage class', value: 'STANDARD' },
        { key: 'accessTier', label: 'Access tier', value: 'Hot' },
      ] },
    ]);
  });

  it('adds capture details from EXIF, preferring what the source supplied', () => {
    const groups = buildMetadata(item, {
      fields: ['taken', 'camera', 'exif'],
      exif: { camera: 'Other', lens: 'XF 35mm', exposure: '1/250 s · f/8', taken: '2026-08-12T20:31:05' },
    });
    const capture = groups.find((g) => g.id === 'capture');
    expect(capture?.rows.map((r) => `${r.key}=${r.value}`)).toEqual([
      expect.stringContaining('taken='),
      'camera=Fujifilm X-T5',
      'lens=XF 35mm',
      'exposure=1/250 s · f/8',
    ]);
  });

  it('does not show lens or exposure unless exif is requested', () => {
    expect(buildMetadata(item, { fields: ['camera'], exif: { lens: 'XF' } }).flatMap((g) => g.rows.map((r) => r.key))).toEqual(['camera']);
  });
});

describe('formatting', () => {
  it('formats bytes', () => {
    expect(formatBytes(0, 'en')).toBe('0 B');
    expect(formatBytes(1023, 'en')).toBe('1,023 B');
    expect(formatBytes(1536, 'en')).toBe('1.5 KB');
    expect(formatBytes(150 * 1024 * 1024, 'en')).toBe('150 MB');
  });
  it('rejects bad dates', () => expect(formatDate('not a date', 'en')).toBeUndefined());
  it('names common aspect ratios and falls back to a decimal', () => {
    expect(aspectRatio(6000, 4000)).toBe('3:2');
    expect(aspectRatio(4000, 6000)).toBe('2:3');
    expect(aspectRatio(1000, 1000)).toBe('1:1');
    expect(aspectRatio(1000, 777)).toBe('1.29:1');
  });
});
