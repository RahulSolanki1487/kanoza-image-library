/**
 * Minimal EXIF reader for JPEG. Loaded on demand, only when the details panel asks for `exif`.
 * Reads camera, lens, date taken and exposure; ignores everything else (and GPS, on purpose).
 */
export interface ExifInfo {
  camera?: string;
  lens?: string;
  taken?: string;
  exposure?: string;
}

const TAG_MAKE = 0x010f;
const TAG_MODEL = 0x0110;
const TAG_EXIF_IFD = 0x8769;
const TAG_EXPOSURE_TIME = 0x829a;
const TAG_F_NUMBER = 0x829d;
const TAG_ISO = 0x8827;
const TAG_DATE_ORIGINAL = 0x9003;
const TAG_FOCAL_LENGTH = 0x920a;
const TAG_LENS_MODEL = 0xa434;

const TYPE_SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

interface Entry {
  type: number;
  count: number;
  /** Absolute offset of the value bytes within the buffer. */
  at: number;
}

function readIfd(view: DataView, tiff: number, offset: number, little: boolean): Map<number, Entry> {
  const entries = new Map<number, Entry>();
  const start = tiff + offset;
  if (start + 2 > view.byteLength) return entries;
  const count = view.getUint16(start, little);
  for (let i = 0; i < count; i++) {
    const at = start + 2 + i * 12;
    if (at + 12 > view.byteLength) break;
    const type = view.getUint16(at + 2, little);
    const n = view.getUint32(at + 4, little);
    const size = (TYPE_SIZES[type] ?? 0) * n;
    const valueAt = size <= 4 ? at + 8 : tiff + view.getUint32(at + 8, little);
    entries.set(view.getUint16(at, little), { type, count: n, at: valueAt });
  }
  return entries;
}

function text(view: DataView, entry: Entry | undefined): string | undefined {
  if (!entry || entry.type !== 2 || entry.at + entry.count > view.byteLength) return undefined;
  let out = '';
  for (let i = 0; i < entry.count; i++) {
    const code = view.getUint8(entry.at + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim() || undefined;
}

function rational(view: DataView, entry: Entry | undefined, little: boolean): number | undefined {
  if (!entry || entry.type !== 5 || entry.at + 8 > view.byteLength) return undefined;
  const denominator = view.getUint32(entry.at + 4, little);
  return denominator === 0 ? undefined : view.getUint32(entry.at, little) / denominator;
}

function short(view: DataView, entry: Entry | undefined, little: boolean): number | undefined {
  return entry && entry.type === 3 && entry.at + 2 <= view.byteLength ? view.getUint16(entry.at, little) : undefined;
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

/** "2026:08:12 20:31:05" -> "2026-08-12T20:31:05" (local time, as EXIF stores it). */
function exifDate(raw: string): string | undefined {
  const match = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(raw);
  return match ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}` : undefined;
}

export function readExif(buffer: ArrayBuffer): ExifInfo | undefined {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return undefined; // not a JPEG
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) return undefined;
    const marker = view.getUint8(offset + 1);
    const length = view.getUint16(offset + 2);
    if (marker === 0xe1 && view.getUint32(offset + 4) === 0x45786966) {
      return parseTiff(view, offset + 10);
    }
    if (marker === 0xda) return undefined; // start of image data: no EXIF before it
    offset += 2 + length;
  }
  return undefined;
}

function parseTiff(view: DataView, tiff: number): ExifInfo | undefined {
  if (tiff + 8 > view.byteLength) return undefined;
  const order = view.getUint16(tiff);
  if (order !== 0x4949 && order !== 0x4d4d) return undefined;
  const little = order === 0x4949;
  const root = readIfd(view, tiff, view.getUint32(tiff + 4, little), little);
  const pointer = root.get(TAG_EXIF_IFD);
  const exif = pointer ? readIfd(view, tiff, view.getUint32(pointer.at, little), little) : new Map<number, Entry>();

  const make = text(view, root.get(TAG_MAKE));
  const model = text(view, root.get(TAG_MODEL));
  const info: ExifInfo = {};
  const camera = model && make && !model.toLowerCase().startsWith(make.toLowerCase()) ? `${make} ${model}` : (model ?? make);
  if (camera) info.camera = camera;
  const lens = text(view, exif.get(TAG_LENS_MODEL));
  if (lens) info.lens = lens;
  const taken = text(view, exif.get(TAG_DATE_ORIGINAL));
  const iso = taken ? exifDate(taken) : undefined;
  if (iso) info.taken = iso;

  const time = rational(view, exif.get(TAG_EXPOSURE_TIME), little);
  const aperture = rational(view, exif.get(TAG_F_NUMBER), little);
  const isoSpeed = short(view, exif.get(TAG_ISO), little);
  const focal = rational(view, exif.get(TAG_FOCAL_LENGTH), little);
  const parts = [
    time === undefined ? undefined : time >= 1 ? `${trimNumber(time)} s` : `1/${Math.round(1 / time)} s`,
    aperture === undefined ? undefined : `f/${trimNumber(aperture)}`,
    isoSpeed === undefined ? undefined : `ISO ${isoSpeed}`,
    focal === undefined ? undefined : `${trimNumber(focal)} mm`,
  ].filter((part): part is string => part !== undefined);
  if (parts.length > 0) info.exposure = parts.join(' · ');
  return Object.keys(info).length > 0 ? info : undefined;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Fetches the start of a JPEG (EXIF lives in the first bytes) and reads it. Never throws. */
export async function fetchExif(url: string, fetcher: FetchLike = fetch, signal?: AbortSignal): Promise<ExifInfo | undefined> {
  try {
    const response = await fetcher(url, { headers: { Range: 'bytes=0-131071' }, ...(signal ? { signal } : {}) });
    if (!response.ok) return undefined;
    return readExif(await response.arrayBuffer());
  } catch {
    return undefined;
  }
}
