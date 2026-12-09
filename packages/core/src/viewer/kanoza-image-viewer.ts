import { LitElement, html, nothing, svg, type PropertyValues, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { keyed } from 'lit/directives/keyed.js';
import { isBrowserUnsupported } from '../core/format.js';
import { defaultLabels, type Labels } from '../element/labels.js';
import type { ExifInfo } from './exif.js';
import { defaultKeymap, resolveAction, shortcutRows, type Keymap, type ViewerAction } from './keymap.js';
import { DEFAULT_METADATA_FIELDS, buildMetadata } from './metadata.js';
import { MIN_INTERVAL_MS, Slideshow, browserTimers, type SlideshowStatus, type Timers } from './slideshow.js';
import { isZoomed, cssTransform, type Point } from './transform.js';
import type { ViewerController, ViewerState } from './viewer-controller.js';
import type { ImageItem } from '../types.js';

interface Tool {
  id: string;
  group: 'zoom' | 'fit' | 'rotate' | 'play' | 'info' | 'download' | 'always';
  action: ViewerAction;
  label: (t: Labels) => string;
  icon: string;
  key: string;
}

const ICONS = {
  zoomOut: 'M21 21l-4.35-4.35M8 11h6M19 11a8 8 0 11-16 0 8 8 0 0116 0z',
  zoomIn: 'M21 21l-4.35-4.35M11 8v6M8 11h6M19 11a8 8 0 11-16 0 8 8 0 0116 0z',
  fit: 'M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3',
  rotateLeft: 'M1 4v6h6M3.51 15a9 9 0 102.13-9.36L1 10',
  rotateRight: 'M23 4v6h-6M20.49 15a9 9 0 11-2.12-9.36L23 10',
  play: 'M5 3l14 9-14 9V3z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01',
  download: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3',
  close: 'M18 6L6 18M6 6l12 12',
  prev: 'M15 18l-6-6 6-6',
  next: 'M9 18l6-6-6-6',
  copy: 'M9 9h11v11H9zM5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1',
};

const icon = (path: string, size = 20): TemplateResult => html`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg`<path d=${path} />`}</svg>`;

const SWIPE_DISTANCE = 60;
const WHEEL_SENSITIVITY = 0.0025;

/** Space kept between a fitted image and each edge of the stage. */
const STAGE_MARGIN_PX = 2;

/**
 * The lightbox. Loaded on demand by `<kanoza-image-library>` and driven by a ViewerController;
 * this element only draws, measures and forwards input. Renders into a native modal <dialog>, which
 * gives the focus trap, inert background and focus restore.
 */
export class KanozaImageViewer extends LitElement {
  static override properties = {
    controller: { attribute: false },
    labels: { attribute: false },
    keymap: { attribute: false },
    timers: { attribute: false },
    interval: { type: Number },
    loop: { type: Boolean },
    autostart: { type: Boolean },
    hiddenTools: { attribute: false },
    metadataFields: { attribute: false },
    metadataTemplate: { attribute: false },
    hideMetadata: { type: Boolean },
    layout: { type: String },
    inline: { type: Boolean },
    stripEdge: { state: true },
    snapshot: { state: true },
    slideshow: { state: true },
    exif: { state: true },
    notice: { state: true },
  };

  declare controller: ViewerController | undefined;
  declare labels: Partial<Labels> | undefined;
  declare keymap: Keymap;
  declare timers: Timers;
  declare interval: number;
  declare loop: boolean;
  declare autostart: boolean;
  declare hiddenTools: ReadonlySet<string>;
  declare metadataFields: readonly string[];
  declare metadataTemplate: ((item: ImageItem) => unknown) | undefined;
  declare hideMetadata: boolean;
  declare layout: 'default' | 'carousel';
  /** Render on the page instead of as a full-screen modal; the close control and Esc are off. */
  declare inline: boolean;
  declare stripEdge: { start: boolean; end: boolean };
  declare snapshot: ViewerState | undefined;
  declare slideshow: SlideshowStatus;
  declare exif: { id: string; info: ExifInfo } | undefined;
  declare notice: string;

  private show: Slideshow | undefined;
  private unsubscribe: (() => void) | undefined;
  private resizer: ResizeObserver | undefined;
  private readonly pointers = new Map<number, Point>();
  private pinch: { distance: number; zoom: number } | undefined;
  private swipeStart: Point | undefined;
  private preloaded = new Map<string, HTMLImageElement>();
  private exifRequest = 0;
  private stripIndex = -1;
  private observedStage: HTMLElement | undefined;
  private readonly onVisibility = (): void => {
    if (document.hidden) this.show?.hold('hidden');
    else this.show?.release('hidden');
  };

  constructor() {
    super();
    this.keymap = defaultKeymap;
    this.timers = browserTimers;
    this.interval = 4000;
    this.loop = true;
    this.autostart = false;
    this.hiddenTools = new Set();
    this.metadataFields = DEFAULT_METADATA_FIELDS;
    this.hideMetadata = false;
    this.layout = 'default';
    this.inline = false;
    this.stripEdge = { start: true, end: true };
    this.slideshow = { playing: false, held: false };
    this.notice = '';
  }

  // Light DOM, like the gallery: the host's Bootstrap and the --kz tokens apply.
  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  private get text(): Labels {
    return { ...defaultLabels, ...this.labels };
  }

  private get dialog(): HTMLDialogElement | null {
    return this.querySelector('dialog');
  }

  // --- Lifecycle ----------------------------------------------------------------------------
  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.bind();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.unsubscribe?.();
    this.show?.dispose();
    this.resizer?.disconnect();
    this.preloaded.clear();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('controller')) this.bind();
    if (changed.has('interval')) this.show?.setInterval(Math.max(MIN_INTERVAL_MS, this.interval));
  }

  protected override firstUpdated(): void {
    this.attach();
    if (this.autostart) this.show?.start();
  }

  /**
   * Open the dialog and watch the stage. Also runs after a page change: the viewer renders nothing while the
   * next page loads, which removes the dialog, so the new one has to be opened again and measured.
   */
  private attach(): void {
    const dialog = this.dialog;
    if (dialog && !dialog.open && this.snapshot?.open !== false) {
      if (this.inline && typeof dialog.show === 'function') dialog.show();
      else if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    const stage = this.querySelector<HTMLElement>('.kz-viewer__stage');
    if (stage && stage !== this.observedStage) {
      this.observedStage = stage;
      this.resizer?.disconnect();
      this.measure(stage);
      if (typeof ResizeObserver === 'function') {
        this.resizer = new ResizeObserver(() => this.measure(stage));
        this.resizer.observe(stage);
      }
    }
  }

  protected override updated(): void {
    this.attach();
    const state = this.snapshot;
    const item = this.controller?.item;
    if (state?.open && item) {
      this.preload(state.index);
      void this.loadExif(item);
      this.syncStrip(state.index);
    }
  }

  private bind(): void {
    this.unsubscribe?.();
    this.show?.dispose();
    const controller = this.controller;
    if (!controller) return;
    this.snapshot = controller.state;
    this.show = new Slideshow(
      this.timers,
      () => controller.step(1, this.loop),
      (status) => this.onSlideshow(status),
      this.interval,
    );
    let previous = controller.state;
    this.unsubscribe = controller.subscribe((state) => {
      this.onState(previous, state);
      previous = state;
      this.snapshot = state;
    });
  }

  private onState(previous: ViewerState, next: ViewerState): void {
    if (previous.open && !next.open) {
      this.show?.stop();
      const dialog = this.dialog;
      if (dialog?.open) dialog.close();
      this.emit('kanoza-close', {});
    }
    if (next.load === 'loading') this.show?.hold('loading');
    else if (next.load === 'loaded' || next.load === 'error') this.show?.release('loading');
    if (isZoomed(next.view)) this.show?.hold('zoomed');
    else this.show?.release('zoomed');
    if (next.view.zoom !== previous.view.zoom) {
      this.emit('kanoza-zoom', { zoom: next.view.zoom, percent: this.controller?.percent ?? 100 });
    }
    if (next.view.rotation !== previous.view.rotation) this.emit('kanoza-rotate', { rotation: next.view.rotation });
    if (next.index !== previous.index && previous.open && this.show?.status.playing) {
      this.emit('kanoza-slideshow-tick', { index: next.index });
    }
  }

  private onSlideshow(status: SlideshowStatus): void {
    const was = this.slideshow;
    this.slideshow = status;
    const t = this.text;
    if (status.playing && !was.playing) {
      this.notice = t.slideshowPlaying;
      this.emit('kanoza-slideshow-start', {});
    } else if (!status.playing && was.playing) {
      this.notice = t.slideshowPaused;
      this.emit('kanoza-slideshow-stop', {});
    }
  }

  private emit(name: string, detail: object): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true }));
  }

  private measure(stage: HTMLElement): void {
    const rect = stage.getBoundingClientRect();
    const gap = STAGE_MARGIN_PX * 2; // "fit" leaves a margin so the image never touches the stage edges
    this.controller?.setStage({ w: Math.max(0, rect.width - gap), h: Math.max(0, rect.height - gap) });
  }

  // --- Public (forwarded by <kanoza-image-library>) -----------------------------------------
  play(): void {
    this.show?.start();
  }

  pause(): void {
    this.show?.stop();
  }

  togglePlay(): void {
    this.show?.toggle();
  }

  // --- Input --------------------------------------------------------------------------------
  /** One entry for buttons and keys alike. */
  private perform(action: ViewerAction, large = false): void {
    const controller = this.controller;
    if (!controller) return;
    if (action === 'info' && this.hideMetadata) return;
    switch (action) {
      case 'close':
        if (this.inline && !controller.state.help) return;
        if (controller.state.help) controller.toggleHelp();
        else controller.close();
        return;
      case 'togglePlay':
        this.show?.toggle();
        return;
      case 'fullscreen':
        void this.toggleFullscreen();
        break;
      case 'download':
        this.download();
        break;
      default:
        controller.run(action, large);
    }
    this.show?.restart(); // the user is driving: give them a full interval before the next auto-advance
  }

  private onKeydown(event: KeyboardEvent): void {
    const action = resolveAction(event, this.keymap);
    if (!action) return;
    const target = event.target as HTMLElement;
    // Space on a focused button presses that button, as usual.
    if (event.key === ' ' && target.closest('button')) return;
    event.preventDefault();
    event.stopPropagation();
    this.perform(action, event.shiftKey);
  }

  private onCancel(event: Event): void {
    event.preventDefault(); // Esc and the Android back button: close through the controller
    this.perform('close');
  }

  private focalPoint(clientX: number, clientY: number, stage: HTMLElement): Point {
    const rect = stage.getBoundingClientRect();
    return { x: clientX - (rect.left + rect.width / 2), y: clientY - (rect.top + rect.height / 2) };
  }

  private onWheel(event: WheelEvent): void {
    const controller = this.controller;
    if (!controller) return;
    event.preventDefault();
    const focal = this.focalPoint(event.clientX, event.clientY, event.currentTarget as HTMLElement);
    controller.setZoom(controller.state.view.zoom - event.deltaY * WHEEL_SENSITIVITY, focal);
    this.show?.restart();
  }

  private onDoubleClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).closest('button')) return;
    this.controller?.toggleZoom(this.focalPoint(event.clientX, event.clientY, event.currentTarget as HTMLElement));
    this.show?.restart();
  }

  private onPointerDown(event: PointerEvent): void {
    const controller = this.controller;
    if (!controller || (event.target as HTMLElement).closest('button')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()] as [Point, Point];
      this.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: controller.state.view.zoom };
      this.swipeStart = undefined;
    } else {
      this.swipeStart = isZoomed(controller.state.view) ? undefined : { x: event.clientX, y: event.clientY };
    }
  }

  private onPointerMove(event: PointerEvent): void {
    const controller = this.controller;
    const previous = this.pointers.get(event.pointerId);
    if (!controller || !previous) return;
    const point = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, point);
    if (this.pointers.size === 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()] as [Point, Point];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const focal = this.focalPoint((a.x + b.x) / 2, (a.y + b.y) / 2, event.currentTarget as HTMLElement);
      controller.setZoom((this.pinch.zoom * distance) / this.pinch.distance, focal);
    } else if (isZoomed(controller.state.view)) {
      controller.pan(point.x - previous.x, point.y - previous.y);
    }
  }

  private onPointerEnd(event: PointerEvent): void {
    const controller = this.controller;
    if (!this.pointers.delete(event.pointerId)) return;
    if (this.pointers.size < 2) this.pinch = undefined;
    const start = this.swipeStart;
    this.swipeStart = undefined;
    if (!controller || !start || event.type === 'pointercancel') return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 2) {
      void controller.step(dx < 0 ? 1 : -1);
      this.show?.restart();
    }
  }

  // --- Carousel strip -----------------------------------------------------------------------
  private get strip(): HTMLElement | null {
    return this.querySelector<HTMLElement>('.kz-strip__track');
  }

  /** Keep the current thumbnail in view when the image changes, and refresh the edge fades and buttons. */
  private syncStrip(index: number): void {
    const track = this.strip;
    if (!track || this.layout !== 'carousel') return;
    if (index !== this.stripIndex) {
      this.stripIndex = index;
      const thumb = track.children[index] as HTMLElement | undefined;
      thumb?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
    this.onStripScroll();
  }

  private onStripScroll = (): void => {
    const track = this.strip;
    if (!track) return;
    const start = track.scrollLeft <= 1;
    const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
    if (start !== this.stripEdge.start || end !== this.stripEdge.end) this.stripEdge = { start, end };
  };

  private scrollStrip(direction: 1 | -1): void {
    const track = this.strip;
    track?.scrollBy?.({ left: direction * track.clientWidth * 0.8, behavior: 'smooth' });
  }

  /** Vertical wheel movement over the strip scrolls it sideways. */
  private onStripWheel(event: WheelEvent): void {
    const track = event.currentTarget as HTMLElement;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    track.scrollLeft += event.deltaY;
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await this.dialog?.requestFullscreen?.();
    } catch {
      // fullscreen can be refused (iframes, iOS); nothing to do
    }
  }

  private download(): void {
    const item = this.controller?.item;
    if (!item) return;
    const link = document.createElement('a');
    link.href = item.src;
    link.download = item.title ?? '';
    link.rel = 'noopener';
    document.body.append(link);
    link.click();
    link.remove();
  }

  private async copy(label: string, value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.notice = `${this.text.copied}: ${label}`;
    } catch {
      this.notice = '';
    }
  }

  // --- Side effects of the shown image ------------------------------------------------------
  /** Keep the neighbours warm; drop everything else so phones do not run out of memory. */
  private preload(index: number): void {
    const items = this.controller?.items ?? [];
    const wanted = new Map<string, HTMLImageElement>();
    for (const neighbour of [items[index + 1], items[index - 1]]) {
      if (!neighbour) continue;
      const existing = this.preloaded.get(neighbour.src);
      if (existing) wanted.set(neighbour.src, existing);
      else {
        const image = new Image();
        image.src = neighbour.src;
        wanted.set(neighbour.src, image);
      }
    }
    this.preloaded = wanted;
  }

  private async loadExif(item: ImageItem): Promise<void> {
    const wantsExif = this.metadataFields.includes('exif') && !this.hideMetadata && this.snapshot?.panel;
    if (!wantsExif || this.exif?.id === item.id) return;
    const request = ++this.exifRequest;
    const { fetchExif } = await import('./exif.js');
    const info = await fetchExif(item.src);
    if (request === this.exifRequest && info) this.exif = { id: item.id, info };
  }

  // --- Rendering ----------------------------------------------------------------------------
  protected override render(): TemplateResult | typeof nothing {
    const controller = this.controller;
    const state = this.snapshot;
    const item = controller?.item;
    if (!controller || !state || !item) return nothing;
    const t = this.text;
    const title = item.title ?? item.id;
    return html`
      <dialog
        class="kz-viewer"
        data-layout=${this.layout}
        data-inline=${ifDefined(this.inline ? '' : undefined)}
        aria-label=${t.viewer(title)}
        @keydown=${this.onKeydown}
        @cancel=${this.onCancel}
      >
        ${this.renderBar(controller, state, title, t)}
        ${this.renderProgress(state)}
        <div class="kz-viewer__body">
          ${this.layout === 'carousel'
            ? html`<div class="kz-viewer__main">
                ${this.renderStage(controller, state, item, title, t)} ${this.renderStrip(controller, state, t)}
              </div>`
            : this.renderStage(controller, state, item, title, t)}
          ${state.panel && !this.hideMetadata ? this.renderPanel(controller, item, t) : nothing}
        </div>
        ${this.renderHints(t)} ${state.help ? this.renderHelp(controller, t) : nothing}
        <div class="kz-visually-hidden" role="status" aria-live="polite" aria-atomic="true">
          ${this.notice || state.announce}
        </div>
      </dialog>
    `;
  }

  private tools(): Tool[] {
    const make = (id: string, group: Tool['group'], action: ViewerAction, label: (t: Labels) => string, icon: string, key: string): Tool => ({
      id, group, action, label, icon, key,
    });
    return [
      make('zoomOut', 'zoom', 'zoomOut', (t) => t.zoomOut, ICONS.zoomOut, '-'),
      make('zoomIn', 'zoom', 'zoomIn', (t) => t.zoomIn, ICONS.zoomIn, '+'),
      make('fit', 'fit', 'fit', (t) => t.fit, ICONS.fit, '0'),
      make('rotateLeft', 'rotate', 'rotateLeft', (t) => t.rotateLeft, ICONS.rotateLeft, '['),
      make('rotateRight', 'rotate', 'rotateRight', (t) => t.rotateRight, ICONS.rotateRight, ']'),
      make('play', 'play', 'togglePlay', (t) => (this.slideshow.playing ? t.pause : t.play), this.slideshow.playing ? ICONS.pause : ICONS.play, 'Space'),
      make('info', 'info', 'info', (t) => (this.snapshot?.panel ? t.hideDetails : t.showDetails), ICONS.info, 'I'),
      make('download', 'download', 'download', (t) => t.download, ICONS.download, 'D'),
      make('close', 'always', 'close', (t) => t.close, ICONS.close, 'Esc'),
    ];
  }

  private renderBar(controller: ViewerController, state: ViewerState, title: string, t: Labels): TemplateResult {
    const hidden = this.hiddenTools;
    const visible = this.tools().filter((tool) => !hidden.has(tool.group) && !(tool.id === 'info' && this.hideMetadata) && !(this.inline && tool.id === 'close'));
    return html`<div
      class="kz-viewer__bar"
      role="toolbar"
      aria-label=${t.viewerTools}
      @focusin=${() => this.show?.hold('controls')}
      @focusout=${() => this.show?.release('controls')}
      @pointerenter=${() => this.show?.hold('controls')}
      @pointerleave=${() => this.show?.release('controls')}
    >
      <div class="kz-viewer__heading">
        <span class="kz-viewer__title">${title}</span>
        <span class="kz-viewer__position">${controller.position}</span>
      </div>
      <div class="kz-viewer__tools">
        ${visible.map((tool) => {
          const pressed = tool.id === 'play' ? this.slideshow.playing : tool.id === 'info' ? state.panel : undefined;
          const button = html`<button
            type="button"
            data-tool=${tool.id}
            class="kz-viewer__tool${tool.id === 'rotateLeft' || tool.id === 'play' || tool.id === 'close' ? ' kz-viewer__tool--gap' : ''}"
            aria-label=${tool.label(t)}
            aria-pressed=${ifDefined(pressed === undefined ? undefined : String(pressed))}
            title="${tool.label(t)} (${tool.key})"
            @click=${() => this.perform(tool.action)}
          >${icon(tool.icon)}</button>`;
          return tool.id === 'zoomIn' && !hidden.has('zoom')
            ? html`<span class="kz-viewer__zoom" aria-hidden="true">${controller.percent}%</span>${button}`
            : button;
        })}
      </div>
    </div>`;
  }

  private renderProgress(state: ViewerState): TemplateResult {
    const running = this.slideshow.playing;
    return html`<div class="kz-viewer__progress" aria-hidden="true">
      ${running
        ? keyed(
            `${state.index}`,
            html`<div
              class="kz-viewer__progress-fill"
              style="animation-duration:${this.interval}ms"
              data-held=${this.slideshow.held ? 'true' : 'false'}
            ></div>`,
          )
        : nothing}
    </div>`;
  }

  private renderStage(controller: ViewerController, state: ViewerState, item: ImageItem, title: string, t: Labels): TemplateResult {
    const size = controller.naturalSize;
    const style =
      size === undefined
        ? 'opacity:0'
        : `width:${size.w}px;height:${size.h}px;transform:${cssTransform(state.view, state.stage, size)}`;
    return html`<div
      class="kz-viewer__stage${isZoomed(state.view) ? ' kz-viewer__stage--zoomed' : ''}"
      @wheel=${this.onWheel}
      @dblclick=${this.onDoubleClick}
      @pointerdown=${this.onPointerDown}
      @pointermove=${this.onPointerMove}
      @pointerup=${this.onPointerEnd}
      @pointercancel=${this.onPointerEnd}
    >
      ${state.load === 'error'
        ? html`<div class="kz-state kz-viewer__error" role="alert">
            <strong>${t.previewUnavailable}</strong>
            ${isBrowserUnsupported(item) ? html`<span>${t.previewUnsupported}</span>` : nothing}
            <button type="button" class="kz-viewer__link" @click=${() => this.perform('download')}>${t.download}</button>
          </div>`
        : html`<img
            class="kz-viewer__img"
            src=${item.src}
            alt=${item.alt ?? title}
            draggable="false"
            style=${style}
            @load=${(e: Event) => {
              const img = e.currentTarget as HTMLImageElement;
              controller.imageLoaded({ w: img.naturalWidth, h: img.naturalHeight });
            }}
            @error=${() => controller.imageFailed()}
          />`}
      ${state.load === 'loading' ? html`<span class="spinner-border kz-viewer__spinner" role="presentation"></span>` : nothing}
      <button type="button" class="kz-viewer__nav kz-viewer__nav--prev" aria-label=${t.previousImage} @click=${() => this.perform('left')}>
        ${icon(ICONS.prev, 24)}
      </button>
      <button type="button" class="kz-viewer__nav kz-viewer__nav--next" aria-label=${t.nextImage} @click=${() => this.perform('right')}>
        ${icon(ICONS.next, 24)}
      </button>
      ${this.slideshow.playing
        ? html`<div class="kz-badge"><span class="kz-badge__dot"></span>${this.slideshow.held ? t.slideshowPaused : t.slideshowPlaying}</div>`
        : nothing}
    </div>`;
  }

  private renderStrip(controller: ViewerController, state: ViewerState, t: Labels): TemplateResult {
    const stepButton = (direction: 1 | -1, label: string, disabled: boolean): TemplateResult => html`<button
      type="button"
      class="kz-strip__step"
      aria-label=${label}
      ?disabled=${disabled}
      @click=${() => this.scrollStrip(direction)}
    >${icon(direction === 1 ? ICONS.next : ICONS.prev)}</button>`;
    return html`<div class="kz-strip" data-start=${this.stripEdge.start} data-end=${this.stripEdge.end}>
      ${stepButton(-1, t.stripPrevious, this.stripEdge.start)}
      <ul class="kz-strip__track" aria-label=${t.imageStrip} @scroll=${this.onStripScroll} @wheel=${this.onStripWheel}>
        ${controller.items.map(
          (thumb, i) => html`<li class="kz-strip__item">
            <button
              type="button"
              class="kz-strip__thumb"
              aria-label=${thumb.title ?? thumb.id}
              aria-current=${ifDefined(i === state.index ? 'true' : undefined)}
              tabindex=${i === state.index ? 0 : -1}
              @click=${() => {
                controller.goTo(i);
                this.show?.restart();
              }}
            >
              <img src=${thumb.thumb ?? thumb.src} alt="" loading="lazy" draggable="false" />
            </button>
          </li>`,
        )}
      </ul>
      ${stepButton(1, t.stripNext, this.stripEdge.end)}
    </div>`;
  }

  private renderPanel(controller: ViewerController, item: ImageItem, t: Labels): TemplateResult {
    const custom = this.metadataTemplate?.(item);
    const exif = this.exif?.id === item.id ? (this.exif.info as Readonly<Record<string, string>>) : undefined;
    const groups = custom
      ? []
      : buildMetadata(item, { fields: this.metadataFields, measured: controller.state.measured, exif });
    return html`<aside class="kz-panel" aria-label=${t.imageDetails}>
      <h2 class="kz-panel__title">${t.imageDetails}</h2>
      ${custom ?? nothing}
      ${groups.map(
        (group) => html`<section>
          <h3 class="kz-panel__heading">${group.title}</h3>
          <dl class="kz-panel__list">
            ${group.rows.map(
              (row) => html`<div class="kz-panel__row">
                <dt class="kz-panel__label">${row.label}</dt>
                <dd class="kz-panel__value">
                  <span class="kz-panel__text" title=${row.value}>${row.value}</span>
                  <button type="button" class="kz-panel__copy" aria-label=${t.copy(row.label)} @click=${() => void this.copy(row.label, row.value)}>
                    ${icon(ICONS.copy, 14)}
                  </button>
                </dd>
              </div>`,
            )}
          </dl>
        </section>`,
      )}
    </aside>`;
  }

  private renderHints(t: Labels): TemplateResult {
    const hint = (keys: string, label: string): TemplateResult => html`<span><kbd class="kz-kbd">${keys}</kbd> ${label}</span>`;
    return html`<div class="kz-viewer__hints">
      ${hint('Space', t.hintPlay)} ${hint('← →', t.hintNavigate)} ${hint('+ −', t.hintZoom)} ${hint('[ ]', t.hintRotate)}
      ${hint('I', t.hintDetails)} ${hint('?', t.hintShortcuts)}
    </div>`;
  }

  private renderHelp(controller: ViewerController, t: Labels): TemplateResult {
    return html`<div class="kz-viewer__help" role="region" aria-label=${t.shortcutsTitle}>
      <div class="kz-viewer__help-card">
        <h2 class="kz-panel__title">${t.shortcutsTitle}</h2>
        <dl class="kz-viewer__help-list">
          ${shortcutRows(this.keymap).map(
            (row) => html`<div class="kz-panel__row"><dt class="kz-panel__label">${row.label}</dt>
              <dd class="kz-panel__value">${row.keys.map((key) => html`<kbd class="kz-kbd">${key}</kbd> `)}</dd></div>`,
          )}
        </dl>
        <button type="button" class="kz-viewer__link" @click=${() => controller.toggleHelp()}>${t.close}</button>
      </div>
    </div>`;
  }
}

if (typeof customElements !== 'undefined' && !customElements.get('kanoza-image-viewer')) {
  customElements.define('kanoza-image-viewer', KanozaImageViewer);
}

declare global {
  interface HTMLElementTagNameMap {
    'kanoza-image-viewer': KanozaImageViewer;
  }
}
