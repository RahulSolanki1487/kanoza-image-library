import type { ImageItem } from '../types.js';
import type { Size } from './transform.js';

export interface MetaRow {
  key: string;
  label: string;
  value: string;
}
export interface MetaGroup {
  id: 'general' | 'image' | 'capture' | 'details';
  title: string;
  rows: MetaRow[];
}

export const DEFAULT_METADATA_FIELDS = ['name', 'format', 'size', 'dimensions', 'modified', 'path'] as const;

export interface MetadataOptions {
  fields: readonly string[];
  /** Pixel size read from the loaded image when the source did not supply one. */
  measured?: Size | undefined;
  /** Values read from the file's EXIF block (see exif.ts). */
  exif?: Readonly<Record<string, string>> | undefined;
  locale?: string | undefined;
}

const GROUP_TITLES: Record<MetaGroup['id'], string> = {
  general: 'General',
  image: 'Image',
  capture: 'Capture',
  details: 'Details',
};
// metadata keys with their own field; the rest is listed under "custom"
const CONSUMED = new Set(['camera', 'lens', 'exposure', 'taken']);
const COMMON_RATIOS: ReadonlyArray<readonly [string, number]> = [
  ['1:1', 1],
  ['5:4', 5 / 4],
  ['4:3', 4 / 3],
  ['3:2', 3 / 2],
  ['16:10', 16 / 10],
  ['16:9', 16 / 9],
  ['2:1', 2],
  ['21:9', 21 / 9],
];

export function formatBytes(bytes: number, locale?: string): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

export function formatDate(iso: string, locale?: string): string | undefined {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function aspectRatio(w: number, h: number): string {
  const ratio = w / h;
  for (const [name, value] of COMMON_RATIOS) {
    if (Math.abs(ratio - value) / value < 0.01) return name;
    const inverse = 1 / value;
    if (Math.abs(ratio - inverse) / inverse < 0.01 && name !== '1:1') return name.split(':').reverse().join(':');
  }
  return `${ratio.toFixed(2)}:1`;
}

function formatName(item: ImageItem): string | undefined {
  const type = item.contentType?.split('/')[1]?.split(/[;+]/, 1)[0];
  if (type) return type.toUpperCase();
  const match = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(item.src);
  return match?.[1]?.toUpperCase();
}

function humanize(key: string): string {
  const spaced = key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Groups and rows for the details panel. Fields without a value are left out, not shown as "—". */
export function buildMetadata(item: ImageItem, options: MetadataOptions): MetaGroup[] {
  const wanted = new Set(options.fields);
  const { locale } = options;
  const size = item.width && item.height ? { w: item.width, h: item.height } : options.measured;
  const extra = item.metadata ?? {};
  const exif = options.exif ?? {};
  const rows: Record<MetaGroup['id'], MetaRow[]> = { general: [], image: [], capture: [], details: [] };
  const add = (group: MetaGroup['id'], field: string, label: string, value: string | undefined): void => {
    if (wanted.has(field) && value) rows[group].push({ key: field, label, value });
  };

  add('general', 'name', 'Name', item.title ?? item.id);
  add('general', 'path', 'Path', item.id);
  add('general', 'format', 'Format', formatName(item));
  add('general', 'size', 'Size', item.sizeBytes === undefined ? undefined : formatBytes(item.sizeBytes, locale));
  add('general', 'modified', 'Modified', item.modifiedAt ? formatDate(item.modifiedAt, locale) : undefined);

  add('image', 'dimensions', 'Dimensions', size ? `${size.w} × ${size.h} px` : undefined);
  add('image', 'megapixels', 'Megapixels', size ? `${((size.w * size.h) / 1e6).toFixed(1)} MP` : undefined);
  add('image', 'aspect', 'Aspect ratio', size ? aspectRatio(size.w, size.h) : undefined);

  add('capture', 'taken', 'Date taken', item.takenAt ? formatDate(item.takenAt, locale) : (extra.taken ?? exif.taken));
  add('capture', 'camera', 'Camera', extra.camera ?? exif.camera);
  if (wanted.has('exif')) {
    for (const [key, label] of [['lens', 'Lens'], ['exposure', 'Exposure']] as const) {
      const value = extra[key] ?? exif[key];
      if (value) rows.capture.push({ key, label, value });
    }
  }

  if (wanted.has('custom')) {
    for (const [key, value] of Object.entries(extra)) {
      if (!CONSUMED.has(key) && value) rows.details.push({ key, label: humanize(key), value });
    }
  }

  return (Object.keys(rows) as Array<MetaGroup['id']>)
    .filter((id) => rows[id].length > 0)
    .map((id) => ({ id, title: GROUP_TITLES[id], rows: rows[id] }));
}
