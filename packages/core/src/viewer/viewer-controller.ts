import type { GalleryState } from '../core/gallery-controller.js';
import { positionText } from '../core/paging.js';
import type { ImageItem } from '../types.js';
import type { ViewerAction } from './keymap.js';
import {
  INITIAL_VIEW,
  actualSizeZoom,
  clampView,
  displayPercent,
  isZoomed,
  panBy,
  rotateBy,
  stepZoom,
  zoomTo,
  type Point,
  type Size,
  type ViewState,
} from './transform.js';

/** What the viewer needs from the gallery: the current page, and a way to change it. */
export interface ViewerPort {
  readonly state: GalleryState;
  readonly pages: number | undefined;
  goToPage(page: number): Promise<void>;
}

export interface ViewerSettings {
  zoomMin: number;
  zoomMax: number;
  zoomStep: number;
  /** Keep zoom and rotation when moving to another image. */
  keepTransform: boolean;
}

export const defaultViewerSettings: ViewerSettings = { zoomMin: 1, zoomMax: 8, zoomStep: 0.25, keepTransform: false };

export type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

export interface ViewerState {
  open: boolean;
  /** Index within the gallery's current page. */
  index: number;
  view: ViewState;
  panel: boolean;
  help: boolean;
  load: LoadState;
  stage: Size;
  /** Pixel size read from the loaded image. */
  measured: Size | undefined;
  /** Text for the screen-reader live region. */
  announce: string;
}

const PAN_STEP = 60;
const PAN_STEP_LARGE = 240;
const EMPTY_STAGE: Size = { w: 0, h: 0 };

type Listener = (state: ViewerState) => void;

/** Everything the viewer decides: which image, zoom/pan/rotate, paging across pages, panel state. */
export class ViewerController {
  private current: ViewerState;
  private readonly listeners = new Set<Listener>();

  constructor(
    private readonly port: ViewerPort,
    private readonly settings: ViewerSettings = defaultViewerSettings,
    panelOpen = false,
  ) {
    this.current = {
      open: false,
      index: 0,
      view: INITIAL_VIEW,
      panel: panelOpen,
      help: false,
      load: 'idle',
      stage: EMPTY_STAGE,
      measured: undefined,
      announce: '',
    };
  }

  get state(): ViewerState {
    return this.current;
  }

  get item(): ImageItem | undefined {
    return this.port.state.items[this.current.index];
  }

  /** Images on the gallery's current page. */
  get items(): readonly ImageItem[] {
    return this.port.state.items;
  }

  get zoomLimits(): { min: number; max: number } {
    return { min: this.settings.zoomMin, max: this.settings.zoomMax };
  }

  get percent(): number {
    return this.naturalSize ? displayPercent(this.current.view, this.current.stage, this.naturalSize) : 100;
  }

  /** "Image 3 of 137", or "Image 3 of 24+" while the total is unknown. */
  get position(): string {
    const s = this.port.state;
    return positionText({
      index: this.current.index,
      page: s.page,
      pageSize: s.pageSize,
      shown: s.items.length,
      totalCount: s.totalCount,
      hasMore: s.hasMore,
    });
  }

  /** Natural pixel size: what the source said, else what the browser measured. */
  get naturalSize(): Size | undefined {
    const item = this.item;
    if (item?.width && item.height) return { w: item.width, h: item.height };
    return this.current.measured;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // --- Opening and navigation ---------------------------------------------------------------
  open(index: number): boolean {
    const count = this.port.state.items.length;
    if (index < 0 || index >= count) return false;
    this.set({ open: true, help: false });
    this.moveTo(index, true);
    return true;
  }

  close(): void {
    if (!this.current.open) return;
    this.set({ open: false, help: false, load: 'idle' });
  }

  /** Move one image. Crosses page boundaries; `wrap` goes around from the last image to the first. */
  async step(direction: 1 | -1, wrap = false): Promise<boolean> {
    const s = this.port.state;
    const target = this.current.index + direction;
    if (target >= 0 && target < s.items.length) {
      this.moveTo(target);
      return true;
    }
    if (direction === 1) {
      if (s.hasMore) return this.changePage(s.page + 1, 'first');
      if (wrap && (s.page > 1 || s.items.length > 1)) {
        return s.page > 1 ? this.changePage(1, 'first') : this.moveTo(0);
      }
      return false;
    }
    if (s.page > 1) return this.changePage(s.page - 1, 'last');
    const pages = this.port.pages;
    if (wrap && pages !== undefined && pages > 1) return this.changePage(pages, 'last');
    if (wrap && s.items.length > 1) return this.moveTo(s.items.length - 1);
    return false;
  }

  /** Show another image of the current page (the carousel strip uses this). */
  goTo(index: number): boolean {
    return index === this.current.index ? false : this.moveTo(index);
  }

  async first(): Promise<boolean> {
    return this.port.state.page > 1 ? this.changePage(1, 'first') : this.moveTo(0);
  }

  async last(): Promise<boolean> {
    const pages = this.port.pages;
    if (pages !== undefined && this.port.state.page < pages) return this.changePage(pages, 'last');
    return this.moveTo(this.port.state.items.length - 1);
  }

  private async changePage(page: number, landOn: 'first' | 'last'): Promise<boolean> {
    await this.port.goToPage(page);
    const s = this.port.state;
    if (s.status !== 'ready' || s.page !== page || s.items.length === 0) return false;
    return this.moveTo(landOn === 'first' ? 0 : s.items.length - 1);
  }

  private moveTo(index: number, fresh = false): boolean {
    const item = this.port.state.items[index];
    if (!item) return false;
    const keep = this.settings.keepTransform && !fresh;
    this.set({
      index,
      load: 'loading',
      measured: undefined,
      view: keep ? this.current.view : INITIAL_VIEW,
      announce: `${this.positionFor(index)}: ${item.title ?? item.id}`,
    });
    return true;
  }

  private positionFor(index: number): string {
    const s = this.port.state;
    return positionText({
      index,
      page: s.page,
      pageSize: s.pageSize,
      shown: s.items.length,
      totalCount: s.totalCount,
      hasMore: s.hasMore,
    });
  }

  // --- Zoom, pan, rotate --------------------------------------------------------------------
  setStage(stage: Size): void {
    if (stage.w === this.current.stage.w && stage.h === this.current.stage.h) return;
    this.set({ stage });
    this.reclamp();
  }

  /** Called when the image has loaded; its pixel size feeds zoom maths and the details panel. */
  imageLoaded(size: Size): void {
    this.set({ load: 'loaded', measured: size });
  }

  imageFailed(): void {
    this.set({ load: 'error', announce: 'This image could not be shown' });
  }

  zoomIn(focal?: Point): void {
    this.stepZoom(1, focal);
  }

  zoomOut(focal?: Point): void {
    this.stepZoom(-1, focal);
  }

  /** Set an absolute zoom (1 = fit). */
  setZoom(zoom: number, focal?: Point): void {
    const size = this.naturalSize;
    if (!size) return;
    this.setView(zoomTo(this.current.view, zoom, this.zoomLimits, this.current.stage, size, focal));
  }

  /** Fit to screen and reset rotation. */
  fit(): void {
    this.setView(INITIAL_VIEW);
  }

  actualSize(): void {
    const size = this.naturalSize;
    if (!size) return;
    const { stage, view } = this.current;
    this.setZoom(actualSizeZoom(stage, size, view.rotation, this.zoomLimits));
  }

  /** Double-click or double-tap: fit when zoomed, otherwise 2x at the pointer. */
  toggleZoom(focal?: Point): void {
    if (isZoomed(this.current.view)) this.setView({ ...this.current.view, zoom: 1, x: 0, y: 0 });
    else this.setZoom(2, focal);
  }

  pan(dx: number, dy: number): void {
    const size = this.naturalSize;
    if (!size) return;
    this.set({ view: panBy(this.current.view, dx, dy, this.current.stage, size) });
  }

  rotate(degrees: number): void {
    const size = this.naturalSize;
    if (!size) return;
    this.set({ view: rotateBy(this.current.view, degrees, this.current.stage, size) });
    this.set({ announce: `Rotated ${this.current.view.rotation} degrees` });
  }

  togglePanel(): void {
    this.set({ panel: !this.current.panel });
  }

  toggleHelp(): void {
    this.set({ help: !this.current.help });
  }

  /**
   * Runs a keyboard action. Returns false for actions the element handles itself (play, fullscreen,
   * download, close) or that do nothing here.
   */
  run(action: ViewerAction, large = false): boolean {
    const zoomed = isZoomed(this.current.view);
    const distance = large ? PAN_STEP_LARGE : PAN_STEP;
    switch (action) {
      case 'left':
      case 'right': {
        const sign = action === 'left' ? 1 : -1;
        if (zoomed) this.pan(sign * distance, 0);
        else void this.step(action === 'left' ? -1 : 1);
        return true;
      }
      case 'up':
      case 'down':
        if (!zoomed) return false;
        this.pan(0, (action === 'up' ? 1 : -1) * distance);
        return true;
      case 'first':
        void this.first();
        return true;
      case 'last':
        void this.last();
        return true;
      case 'zoomIn':
        this.zoomIn();
        return true;
      case 'zoomOut':
        this.zoomOut();
        return true;
      case 'fit':
        this.fit();
        return true;
      case 'actual':
        this.actualSize();
        return true;
      case 'rotateLeft':
        this.rotate(-90);
        return true;
      case 'rotateRight':
        this.rotate(90);
        return true;
      case 'info':
        this.togglePanel();
        return true;
      case 'help':
        this.toggleHelp();
        return true;
      default:
        return false;
    }
  }

  // --- Internals ----------------------------------------------------------------------------
  private stepZoom(direction: 1 | -1, focal?: Point): void {
    const size = this.naturalSize;
    if (!size) return;
    this.setView(stepZoom(this.current.view, direction, this.settings.zoomStep, this.zoomLimits, this.current.stage, size, focal));
  }

  private setView(view: ViewState): void {
    const before = this.current.view;
    this.set({ view });
    if (view.zoom !== before.zoom) this.set({ announce: `Zoom ${this.percent}%` });
  }

  private reclamp(): void {
    const size = this.naturalSize;
    if (size) this.set({ view: clampView(this.current.view, this.current.stage, size) });
  }

  private set(patch: Partial<ViewerState>): void {
    this.current = { ...this.current, ...patch };
    for (const listener of this.listeners) listener(this.current);
  }
}
