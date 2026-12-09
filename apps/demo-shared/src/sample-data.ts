import type { ImageInput } from '@kanoza/image-library';

const palettes: ReadonlyArray<readonly [string, string, string]> = [
  ['#0ea5e9', '#6366f1', '#1e3a8a'],
  ['#f59e0b', '#ef4444', '#7c2d12'],
  ['#10b981', '#06b6d4', '#064e3b'],
  ['#a855f7', '#ec4899', '#581c87'],
  ['#f97316', '#facc15', '#9a3412'],
  ['#14b8a6', '#3b82f6', '#134e4a'],
];
const names = ['beach-sunset', 'harbour', 'market', 'old-town', 'cliffs', 'lake-morning', 'train', 'cafe', 'forest-path', 'night-sky', 'bridge', 'rooftops'];

/** A local SVG data URI, so the demo needs no network. */
function scene(index: number): string {
  const [from, to, hill] = palettes[index % palettes.length]!;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">` +
    `<defs><linearGradient id="g" gradientTransform="rotate(${(index * 23) % 360} .5 .5)"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` +
    `<rect width="800" height="800" fill="url(#g)"/><circle cx="${200 + (index % 4) * 120}" cy="230" r="70" fill="#fff" fill-opacity=".7"/>` +
    `<path d="M0 560 Q200 ${450 + (index % 3) * 30} 400 560 T800 540 V800 H0Z" fill="${hill}"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const demoImages: ImageInput[] = Array.from({ length: 53 }, (_, i) => ({
  id: `demo-${i + 1}`,
  src: scene(i),
  title: `${names[i % names.length]}${i >= names.length ? `-${Math.floor(i / names.length) + 1}` : ''}`,
}));
