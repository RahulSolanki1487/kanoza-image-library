import { describe, expect, it } from 'vitest';
import {
  INITIAL_VIEW,
  actualSizeZoom,
  clampView,
  cssTransform,
  displayPercent,
  fitScale,
  isZoomed,
  panBy,
  rotateBy,
  scaleOf,
  stepZoom,
  zoomTo,
  type ViewState,
} from '../src/viewer/transform.js';

const stage = { w: 800, h: 600 };
const image = { w: 4000, h: 3000 }; // fit scale 0.2
const limits = { min: 1, max: 8 };

describe('fitScale', () => {
  it('fits a large image to the stage', () => expect(fitScale(stage, image, 0)).toBeCloseTo(0.2));
  it('never enlarges a small image', () => expect(fitScale(stage, { w: 100, h: 50 }, 0)).toBe(1));
  it('swaps width and height when rotated a quarter turn', () => {
    expect(fitScale({ w: 800, h: 600 }, { w: 4000, h: 1000 }, 0)).toBeCloseTo(0.2);
    expect(fitScale({ w: 800, h: 600 }, { w: 4000, h: 1000 }, 90)).toBeCloseTo(0.15); // 600/4000
  });
  it('is 1 for degenerate sizes', () => {
    expect(fitScale({ w: 0, h: 0 }, image, 0)).toBe(1);
    expect(fitScale(stage, { w: 0, h: 10 }, 0)).toBe(1);
  });
});

describe('zoom', () => {
  it('does not move the image when it fits the stage', () => {
    const view = zoomTo(INITIAL_VIEW, 1, limits, stage, image);
    expect(view).toEqual(INITIAL_VIEW);
  });

  it('steps additively and clamps to the limits', () => {
    let view = stepZoom(INITIAL_VIEW, 1, 0.25, limits, stage, image);
    expect(view.zoom).toBe(1.25);
    view = stepZoom(view, 1, 0.25, limits, stage, image);
    expect(view.zoom).toBe(1.5);
    expect(stepZoom(INITIAL_VIEW, -1, 0.25, limits, stage, image).zoom).toBe(1);
    expect(zoomTo(INITIAL_VIEW, 99, limits, stage, image).zoom).toBe(8);
  });

  it('keeps the point under the cursor still', () => {
    const focal = { x: 200, y: 100 };
    const view = zoomTo(INITIAL_VIEW, 4, limits, stage, image, focal);
    // Image point under `focal` before: focal / scale0; after: (focal - t) / scale1. They must match.
    const before = { x: focal.x / scaleOf(INITIAL_VIEW, stage, image), y: focal.y / scaleOf(INITIAL_VIEW, stage, image) };
    const after = { x: (focal.x - view.x) / scaleOf(view, stage, image), y: (focal.y - view.y) / scaleOf(view, stage, image) };
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('zooming back to fit recentres the image', () => {
    const zoomed = zoomTo(INITIAL_VIEW, 4, limits, stage, image, { x: 300, y: 200 });
    expect(zoomed.x).not.toBe(0);
    expect(zoomTo(zoomed, 1, limits, stage, image, { x: 300, y: 200 })).toEqual(INITIAL_VIEW);
  });

  it('reports the real percentage of image pixels', () => {
    expect(displayPercent(INITIAL_VIEW, stage, image)).toBe(20);
    expect(displayPercent({ ...INITIAL_VIEW, zoom: 5 }, stage, image)).toBe(100);
  });

  it('computes the zoom for actual size, within limits', () => {
    expect(actualSizeZoom(stage, image, 0, limits)).toBeCloseTo(5);
    expect(actualSizeZoom(stage, image, 0, { min: 1, max: 3 })).toBe(3);
    expect(actualSizeZoom(stage, { w: 100, h: 50 }, 0, limits)).toBe(1);
  });

  it('knows when it is zoomed', () => {
    expect(isZoomed(INITIAL_VIEW)).toBe(false);
    expect(isZoomed({ ...INITIAL_VIEW, zoom: 1.25 })).toBe(true);
  });
});

describe('pan', () => {
  const zoomed: ViewState = { ...INITIAL_VIEW, zoom: 2 }; // image 1600x1200 on 800x600: may move 400 / 300
  it('moves the image', () => expect(panBy(zoomed, 100, -50, stage, image)).toMatchObject({ x: 100, y: -50 }));
  it('cannot leave the stage', () => {
    expect(panBy(zoomed, 9999, 9999, stage, image)).toMatchObject({ x: 400, y: 300 });
    expect(panBy(zoomed, -9999, -9999, stage, image)).toMatchObject({ x: -400, y: -300 });
  });
  it('is ignored while the image fits', () => expect(panBy(INITIAL_VIEW, 50, 50, stage, image)).toEqual(INITIAL_VIEW));
  it('clampView pulls a stray offset back', () => {
    expect(clampView({ ...zoomed, x: 5000, y: -5000 }, stage, image)).toMatchObject({ x: 400, y: -300 });
  });
});

describe('rotate', () => {
  it('turns in quarter steps and wraps', () => {
    let view = rotateBy(INITIAL_VIEW, 90, stage, image);
    expect(view.rotation).toBe(90);
    view = rotateBy(view, 90, stage, image);
    view = rotateBy(view, 90, stage, image);
    view = rotateBy(view, 90, stage, image);
    expect(view.rotation).toBe(0);
    expect(rotateBy(INITIAL_VIEW, -90, stage, image).rotation).toBe(270);
  });

  it('re-clamps pan for the new orientation', () => {
    const wide = { w: 2000, h: 500 };
    const zoomed = zoomTo(INITIAL_VIEW, 4, limits, stage, wide);
    const moved = panBy(zoomed, 99999, 0, stage, wide);
    const rotated = rotateBy(moved, 90, stage, wide);
    const clamped = clampView(rotated, stage, wide);
    expect(rotated).toEqual(clamped);
  });
});

describe('cssTransform', () => {
  it('combines translate, rotate and scale', () => {
    expect(cssTransform({ zoom: 5, x: 10, y: -20, rotation: 90 }, stage, image)).toBe(
      'translate(10px, -20px) rotate(90deg) scale(0.75)',
    );
  });
});
