export interface Size {
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}
export type Rotation = 0 | 90 | 180 | 270;

/** What the viewer shows: zoom is a multiple of "fit" (1 = fits the stage); x/y move the image from the stage centre. */
export interface ViewState {
  zoom: number;
  x: number;
  y: number;
  rotation: Rotation;
}

export interface ZoomLimits {
  min: number;
  max: number;
}

export const INITIAL_VIEW: ViewState = { zoom: 1, x: 0, y: 0, rotation: 0 };

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/** The image's size as it appears on screen at scale 1, after rotation. */
export function orientedSize(image: Size, rotation: Rotation): Size {
  return rotation === 90 || rotation === 270 ? { w: image.h, h: image.w } : image;
}

/** Scale at which the image fits the stage. Never enlarges a small image beyond its pixels. */
export function fitScale(stage: Size, image: Size, rotation: Rotation): number {
  const o = orientedSize(image, rotation);
  if (o.w <= 0 || o.h <= 0 || stage.w <= 0 || stage.h <= 0) return 1;
  return Math.min(1, stage.w / o.w, stage.h / o.h);
}

/** Real scale applied to the image's pixels. */
export function scaleOf(view: ViewState, stage: Size, image: Size): number {
  return fitScale(stage, image, view.rotation) * view.zoom;
}

/** Keeps the image from being dragged off the stage: it can only move while it is larger than the stage. */
export function clampView(view: ViewState, stage: Size, image: Size): ViewState {
  const o = orientedSize(image, view.rotation);
  const scale = scaleOf(view, stage, image);
  const maxX = Math.max(0, (o.w * scale - stage.w) / 2);
  const maxY = Math.max(0, (o.h * scale - stage.h) / 2);
  return { ...view, x: clamp(view.x, -maxX, maxX) || 0, y: clamp(view.y, -maxY, maxY) || 0 };
}

/** Zoom to an absolute level, keeping the point under `focal` (relative to the stage centre) still. */
export function zoomTo(
  view: ViewState,
  zoom: number,
  limits: ZoomLimits,
  stage: Size,
  image: Size,
  focal: Point = { x: 0, y: 0 },
): ViewState {
  const next = clamp(zoom, limits.min, limits.max);
  const ratio = next / view.zoom;
  return clampView(
    { ...view, zoom: next, x: focal.x - (focal.x - view.x) * ratio, y: focal.y - (focal.y - view.y) * ratio },
    stage,
    image,
  );
}

/** One zoom step in (1) or out (-1). Steps are additive, e.g. 1 → 1.25 → 1.5. */
export function stepZoom(
  view: ViewState,
  direction: 1 | -1,
  step: number,
  limits: ZoomLimits,
  stage: Size,
  image: Size,
  focal?: Point,
): ViewState {
  const target = Math.round((view.zoom + direction * step) * 1000) / 1000;
  return zoomTo(view, target, limits, stage, image, focal);
}

export function panBy(view: ViewState, dx: number, dy: number, stage: Size, image: Size): ViewState {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy }, stage, image);
}

/** Rotate in 90° steps. The image re-fits for its new orientation; pan is re-clamped. */
export function rotateBy(view: ViewState, degrees: number, stage: Size, image: Size): ViewState {
  const steps = Math.round(degrees / 90);
  const rotation = ((((view.rotation / 90 + steps) % 4) + 4) % 4) * 90;
  return clampView({ ...view, rotation: rotation as Rotation }, stage, image);
}

/** Zoom level that shows one image pixel per screen pixel (100%). */
export function actualSizeZoom(stage: Size, image: Size, rotation: Rotation, limits: ZoomLimits): number {
  return clamp(1 / fitScale(stage, image, rotation), limits.min, limits.max);
}

export function displayPercent(view: ViewState, stage: Size, image: Size): number {
  return Math.round(scaleOf(view, stage, image) * 100);
}

export function isZoomed(view: ViewState): boolean {
  return view.zoom > 1.001;
}

export function cssTransform(view: ViewState, stage: Size, image: Size): string {
  const scale = scaleOf(view, stage, image);
  return `translate(${view.x}px, ${view.y}px) rotate(${view.rotation}deg) scale(${scale})`;
}
