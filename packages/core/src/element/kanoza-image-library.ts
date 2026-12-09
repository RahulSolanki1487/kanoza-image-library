import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';
import { GalleryController, type GalleryState } from '../core/gallery-controller.js';
import { countText, pageWindow } from '../core/paging.js';
import { createSource } from '../providers/registry.js';
import { StaticImageProvider } from '../providers/static-provider.js';
import { ThumbTemplateProvider } from '../providers/thumb-template.js';
import { ImageLibraryError } from '../errors.js';
import type { ImageInput, ImageItem, ImageProvider, ResolvedUrl } from '../types.js';
import { mergeKeymap, type KeymapOverrides } from '../viewer/keymap.js';
import { DEFAULT_METADATA_FIELDS } from '../viewer/metadata.js';
import { ViewerController, type ViewerSettings } from '../viewer/viewer-controller.js';
import type { KanozaImageViewer } from '../viewer/kanoza-image-viewer.js';
import { defaultLabels, type Labels } from './labels.js';

export type Density = 'sm' | 'md' | 'lg';
export type ThemeMode = 'light' | 'dark' | 'auto';
/** `carousel`: one big image, a scrolling thumbnail strip under it, and the details panel on the right. */
export type ViewerLayout = 'default' | 'carousel';
/** `grid` is the thumbnail grid (images open in the viewer); `carousel` shows the carousel on the page itself. */
export type GalleryLayout = 'grid' | 'carousel';

const DENSITIES: ReadonlyArray<readonly [Density, keyof Labels]> = [
  ['sm', 'small'],
  ['md', 'medium'],
  ['lg', 'large'],
];
/** Changing any of these rebuilds the source and reloads the grid. */
const SOURCE_PROPS = [
  'items',
  'provider',
  'source',
  'endpoint',
  'sasToken',
  'publicBaseUrl',
  'imageTypes',
  'thumbTemplate',
  'withCredentials',
  'requestHeaders',
  'urlResolver',
  'listUrlResolver',
  'pageSize',
  'folder',
] as const;
const SEARCH_DEBOUNCE_MS = 250;
const EAGER_IMAGES = 6;

/**
 * `<kanoza-image-library>`: a paged image grid. Light DOM, so the host's Bootstrap CSS applies;
 * styled through `--kz-*` tokens (see scss/). Phase 1 renders the grid; the viewer comes next.
 */
export class KanozaImageLibrary extends LitElement {
  static override properties = {
    items: { attribute: false },
    provider: { attribute: false },
    source: { type: String },
    endpoint: { type: String },
    sasToken: { type: String, attribute: 'sas-token' },
    publicBaseUrl: { type: String, attribute: 'public-base-url' },
    imageTypes: { type: String, attribute: 'image-types' },
    thumbTemplate: { type: String, attribute: 'thumb-template' },
    withCredentials: { type: Boolean, attribute: 'with-credentials' },
    requestHeaders: { attribute: false },
    urlResolver: { attribute: false },
    listUrlResolver: { attribute: false },
    labels: { attribute: false },
    folder: { type: String },
    pageSize: { type: Number, attribute: 'page-size' },
    columns: { type: String },
    fit: { type: String },
    theme: { type: String },
    density: { type: String },
    hideFolders: { type: Boolean, attribute: 'hide-folders' },
    hideSearch: { type: Boolean, attribute: 'hide-search' },
    showCount: {
      attribute: 'show-count',
      converter: { fromAttribute: (value: string | null) => value !== 'false' },
    },
    showMetadata: { type: Boolean, attribute: 'show-metadata' },
    hideMetadata: { type: Boolean, attribute: 'hide-metadata' },
    metadataFields: { attribute: 'metadata-fields' },
    metadataTemplate: { attribute: false },
    slideshowInterval: { type: Number, attribute: 'slideshow-interval' },
    slideshowLoop: {
      attribute: 'slideshow-loop',
      converter: { fromAttribute: (value: string | null) => value !== 'false' },
    },
    slideshowAutostart: { type: Boolean, attribute: 'slideshow-autostart' },
    zoomMin: { type: Number, attribute: 'zoom-min' },
    zoomMax: { type: Number, attribute: 'zoom-max' },
    zoomStep: { type: Number, attribute: 'zoom-step' },
    hideViewerTools: { attribute: 'hide-viewer-tools' },
    viewerLayout: { type: String, attribute: 'viewer-layout' },
    layout: { type: String },
    keepTransform: { type: Boolean, attribute: 'keep-transform' },
    keymap: { attribute: false },
    state: { state: true },
    viewer: { state: true },
    focusIndex: { state: true },
    broken: { state: true },
  };

  declare items: readonly ImageInput[] | undefined;
  declare provider: ImageProvider | undefined;
  /** Built-in source by name (`s3`, `azure`, `http`), configured with the attributes below. */
  declare source: string | undefined;
  declare endpoint: string | undefined;
  declare sasToken: string | undefined;
  declare publicBaseUrl: string | undefined;
  declare imageTypes: string | undefined;
  declare thumbTemplate: string | undefined;
  declare withCredentials: boolean;
  declare requestHeaders: ((url: string) => Record<string, string> | Promise<Record<string, string>>) | undefined;
  declare urlResolver: ((key: string) => string | ResolvedUrl | Promise<string | ResolvedUrl>) | undefined;
  declare listUrlResolver: ((url: string) => string | Promise<string>) | undefined;
  declare labels: Partial<Labels> | undefined;
  declare folder: string;
  declare pageSize: number;
  declare columns: string;
  declare fit: 'cover' | 'contain';
  declare theme: ThemeMode | undefined;
  declare density: Density;
  declare hideFolders: boolean;
  declare hideSearch: boolean;
  declare showCount: boolean;
  declare showMetadata: boolean;
  declare hideMetadata: boolean;
  declare metadataFields: string | readonly string[];
  declare metadataTemplate: ((item: ImageItem) => unknown) | undefined;
  declare slideshowInterval: number;
  declare slideshowLoop: boolean;
  declare slideshowAutostart: boolean;
  declare zoomMin: number;
  declare zoomMax: number;
  declare zoomStep: number;
  declare hideViewerTools: string;
  declare viewerLayout: ViewerLayout;
  declare layout: GalleryLayout;
  declare keepTransform: boolean;
  declare keymap: KeymapOverrides | undefined;
  declare viewer: ViewerController | undefined;
  declare state: GalleryState | undefined;
  declare focusIndex: number;
  declare broken: ReadonlySet<string>;

  private controller: GalleryController | undefined;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private colorScheme: MediaQueryList | undefined;
  private readonly onSchemeChange = (): void => this.applyTheme();
  private ready = false;
  /** Set by navigation (page, folder, search, source) so the on-page carousel restarts on the first image. */
  private reselect = false;
  private carouselOpening = false;
  private shownPage = 1;
  private startToken = 0;
  private readonly retried = new Set<string>();

  constructor() {
    super();
    this.folder = '';
    this.withCredentials = false;
    this.pageSize = 24;
    this.columns = 'auto';
    this.fit = 'cover';
    this.density = 'md';
    this.hideFolders = false;
    this.hideSearch = false;
    this.showCount = true;
    this.showMetadata = false;
    this.hideMetadata = false;
    this.viewerLayout = 'default';
    this.layout = 'grid';
    this.metadataFields = DEFAULT_METADATA_FIELDS;
    this.slideshowInterval = 4000;
    this.slideshowLoop = true;
    this.slideshowAutostart = false;
    this.zoomMin = 1;
    this.zoomMax = 8;
    this.zoomStep = 0.25;
    this.hideViewerTools = '';
    this.keepTransform = false;
    this.focusIndex = 0;
    this.broken = new Set();
  }

  // Light DOM: render into the element itself so Bootstrap's global CSS applies.
  protected override createRenderRoot(): HTMLElement {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.classList.add('kz-root');
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.controller?.dispose();
    clearTimeout(this.searchTimer);
    this.colorScheme?.removeEventListener('change', this.onSchemeChange);
  }

  // --- Public API ---------------------------------------------------------------------------
  goToPage(page: number): Promise<void> {
    this.reselect = true;
    return this.controller?.goToPage(page) ?? Promise.resolve();
  }

  openFolder(path: string): Promise<void> {
    this.dispatchEvent(new CustomEvent('kanoza-folder-change', { detail: { folder: path } }));
    this.reselect = true;
    return this.controller?.openFolder(path) ?? Promise.resolve();
  }

  refresh(): Promise<void> {
    return this.controller?.load() ?? Promise.resolve();
  }

  /** Open the viewer on an image of the current page, by index or id. The viewer loads on first use. */
  async open(target: number | string): Promise<boolean> {
    const items = this.state?.items ?? [];
    const index = typeof target === 'number' ? target : items.findIndex((item) => item.id === target);
    const gallery = this.controller;
    if (!gallery || index < 0 || index >= items.length) return false;
    await import('../viewer/kanoza-image-viewer.js');
    const settings: ViewerSettings = {
      zoomMin: this.zoomMin,
      zoomMax: this.zoomMax,
      zoomStep: this.zoomStep,
      keepTransform: this.keepTransform,
    };
    const viewer = new ViewerController(gallery, settings, this.showMetadata && !this.hideMetadata);
    viewer.subscribe((state) => {
      if (state.index !== this.focusIndex) this.focusIndex = state.index;
    });
    viewer.open(index);
    this.viewer = viewer;
    this.dispatchEvent(new CustomEvent('kanoza-open', { detail: { item: items[index], index } }));
    return true;
  }

  close(): void {
    if (this.layout !== 'carousel') this.viewer?.close(); // the on-page carousel has nothing to close
  }

  next(): Promise<boolean> {
    return this.viewer?.step(1) ?? Promise.resolve(false);
  }

  previous(): Promise<boolean> {
    return this.viewer?.step(-1) ?? Promise.resolve(false);
  }

  zoomIn(): void {
    this.viewer?.zoomIn();
  }

  zoomOut(): void {
    this.viewer?.zoomOut();
  }

  /** Zoom as a multiple of "fit" (1 = fits the screen). */
  setZoom(zoom: number): void {
    this.viewer?.setZoom(zoom);
  }

  resetZoom(): void {
    this.viewer?.fit();
  }

  rotateLeft(): void {
    this.viewer?.rotate(-90);
  }

  rotateRight(): void {
    this.viewer?.rotate(90);
  }

  rotate(degrees: number): void {
    this.viewer?.rotate(degrees);
  }

  private get viewerElement(): KanozaImageViewer | null {
    return this.querySelector('kanoza-image-viewer');
  }

  play(): void {
    this.viewerElement?.play();
  }

  pause(): void {
    this.viewerElement?.pause();
  }

  togglePlay(): void {
    this.viewerElement?.togglePlay();
  }

  // --- Lifecycle ----------------------------------------------------------------------------
  protected override willUpdate(changed: PropertyValues<this>): void {
    const sourceChanged = SOURCE_PROPS.some((name) => changed.has(name));
    if (changed.has('layout') && this.viewer) {
      this.viewer.close();
      this.viewer = undefined; // grid and carousel place the viewer differently: start a fresh one
      this.reselect = true;
    }
    if (this.viewer && sourceChanged) this.viewer.close();
    if (sourceChanged) this.reselect = true;
    if (sourceChanged) this.start();
  }

  /** On-page carousel: keep the viewer open on the first image of whatever the gallery just loaded. */
  private ensureCarousel(): void {
    const state = this.state;
    if (this.layout !== 'carousel' || state?.status !== 'ready' || state.items.length === 0) return;
    if ((this.viewer && !this.reselect) || this.carouselOpening) return;
    this.reselect = false;
    this.viewer?.close();
    this.viewer = undefined;
    this.carouselOpening = true;
    void this.open(0).finally(() => (this.carouselOpening = false));
  }

  protected override updated(changed: PropertyValues<this>): void {
    this.ensureCarousel();
    if (changed.has('theme')) this.applyTheme();
    if (changed.has('density')) this.setAttribute('data-density', this.density);
    if (changed.has('fit')) this.setAttribute('data-fit', this.fit);
  }

  private start(): void {
    this.controller?.dispose();
    this.controller = undefined;
    const token = ++this.startToken;
    if (this.provider) return this.begin(this.provider);
    if (this.source) {
      createSource(this.source, {
        endpoint: this.endpoint,
        sasToken: this.sasToken,
        publicBaseUrl: this.publicBaseUrl,
        imageTypes: this.imageTypes,
        withCredentials: this.withCredentials,
        requestHeaders: this.requestHeaders,
        urlResolver: this.urlResolver,
        listUrlResolver: this.listUrlResolver,
      }).then(
        (provider) => token === this.startToken && this.begin(provider),
        (error: unknown) => token === this.startToken && this.fail(error),
      );
      return;
    }
    if (this.items) this.begin(new StaticImageProvider(this.items));
  }

  private begin(source: ImageProvider): void {
    const provider = this.thumbTemplate
      ? new ThumbTemplateProvider(source, this.thumbTemplate, this.publicBaseUrl ?? this.endpoint)
      : source;
    this.ready = false;
    this.shownPage = 1;
    this.broken = new Set();
    this.retried.clear();
    this.focusIndex = 0;
    this.controller = new GalleryController(
      provider,
      { pageSize: Math.max(1, this.pageSize), folder: this.folder },
      (state) => this.onState(state),
    );
    void this.controller.load();
  }

  private fail(error: unknown): void {
    this.onState({
      status: 'error',
      folder: this.folder,
      page: 1,
      pageSize: this.pageSize,
      query: '',
      folders: [],
      items: [],
      hasMore: false,
      error: error instanceof ImageLibraryError ? error : new ImageLibraryError('LIST_FAILED', 'Could not set up the image source.', { cause: error }),
    });
  }

  private onState(next: GalleryState): void {
    this.state = next;
    if (next.status === 'ready') {
      if (!this.ready) {
        this.ready = true;
        this.dispatchEvent(new CustomEvent('kanoza-ready'));
      }
      if (this.shownPage !== next.page) {
        this.shownPage = next.page;
        this.focusIndex = 0;
        this.dispatchEvent(new CustomEvent('kanoza-page-change', { detail: { page: next.page } }));
      }
    } else if (next.status === 'error' && next.error) {
      this.dispatchEvent(new CustomEvent('kanoza-error', { detail: { code: next.error.code, message: next.error.message } }));
    }
  }

  private applyTheme(): void {
    this.colorScheme?.removeEventListener('change', this.onSchemeChange);
    if (this.theme === 'light' || this.theme === 'dark') {
      this.setAttribute('data-bs-theme', this.theme);
    } else if (this.theme === 'auto' && typeof matchMedia === 'function') {
      this.colorScheme = matchMedia('(prefers-color-scheme: dark)');
      this.colorScheme.addEventListener('change', this.onSchemeChange);
      this.setAttribute('data-bs-theme', this.colorScheme.matches ? 'dark' : 'light');
    } else {
      this.removeAttribute('data-bs-theme'); // inherit the host's mode
    }
  }

  private get text(): Labels {
    return { ...defaultLabels, ...this.labels };
  }

  // --- Handlers -----------------------------------------------------------------------------
  private onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.reselect = true;
      void this.controller?.setQuery(value);
    }, SEARCH_DEBOUNCE_MS);
  }

  private select(item: ImageItem, index: number): void {
    this.focusIndex = index;
    const proceed = this.dispatchEvent(new CustomEvent('kanoza-select', { detail: { item, index }, cancelable: true }));
    if (proceed) void this.open(index); // call preventDefault() on kanoza-select to handle clicks yourself
  }

  private onViewerClosed(): void {
    this.viewer = undefined;
    void this.updateComplete.then(() => this.querySelector<HTMLElement>(`.kz-cell[data-index="${this.focusIndex}"]`)?.focus());
  }

  private onGridKeydown(event: KeyboardEvent): void {
    const count = this.state?.items.length ?? 0;
    if (count === 0) return;
    const grid = event.currentTarget as HTMLElement;
    const perRow = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length);
    const moves: Record<string, number> = {
      ArrowLeft: this.focusIndex - 1,
      ArrowRight: this.focusIndex + 1,
      ArrowUp: this.focusIndex - perRow,
      ArrowDown: this.focusIndex + perRow,
      Home: 0,
      End: count - 1,
    };
    const target = moves[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.focusIndex = Math.min(Math.max(target, 0), count - 1);
    void this.updateComplete.then(() =>
      this.querySelector<HTMLElement>(`.kz-cell[data-index="${this.focusIndex}"]`)?.focus(),
    );
  }

  /** A failed image gets one chance with fresh URLs (signed sources) before it is shown as broken. */
  private async onImageError(item: ImageItem): Promise<void> {
    if (!this.retried.has(item.id)) {
      this.retried.add(item.id);
      const fresh = await this.controller?.refreshItem(item.id);
      if (fresh && (fresh.src !== item.src || fresh.thumb !== item.thumb)) return; // the grid re-renders with the new URL
    }
    this.broken = new Set(this.broken).add(item.id);
    if (item.expiresAt && Date.parse(item.expiresAt) <= Date.now()) {
      this.dispatchEvent(
        new CustomEvent('kanoza-error', { detail: { code: 'EXPIRED', message: 'An image link has expired. Get a fresh one.' } }),
      );
    }
  }

  // --- Rendering ----------------------------------------------------------------------------
  protected override render(): TemplateResult | typeof nothing {
    const state = this.state;
    if (!state) return nothing;
    const t = this.text;
    return html`
      ${this.renderToolbar(state, t)} ${this.renderMeta(state, t)}
      ${state.status === 'error' ? this.renderError(state, t) : nothing}
      ${this.hideFolders ? nothing : this.renderFolders(state)} ${this.renderBody(state, t)}
      ${this.renderPager(state, t)} ${this.layout === 'carousel' ? nothing : this.renderViewer()}
    `;
  }

  private renderViewer(): TemplateResult | typeof nothing {
    if (!this.viewer) return nothing;
    const fields = typeof this.metadataFields === 'string' ? this.metadataFields.split(',').map((f) => f.trim()).filter(Boolean) : this.metadataFields;
    return html`<kanoza-image-viewer
      .controller=${this.viewer}
      .labels=${this.labels}
      .keymap=${mergeKeymap(this.keymap)}
      .interval=${this.slideshowInterval}
      .loop=${this.slideshowLoop}
      .autostart=${this.slideshowAutostart}
      .hiddenTools=${new Set(this.hideViewerTools.split(',').map((tool) => tool.trim()).filter(Boolean))}
      .metadataFields=${fields}
      .metadataTemplate=${this.metadataTemplate}
      .hideMetadata=${this.hideMetadata}
      .layout=${this.layout === 'carousel' || this.viewerLayout === 'carousel' ? 'carousel' : 'default'}
      .inline=${this.layout === 'carousel'}
      @kanoza-close=${this.onViewerClosed}
    ></kanoza-image-viewer>`;
  }

  /** Phone control: one button steps through the density presets (small, medium, large, small…). */
  private readonly cycleDensity = (): void => {
    const order = DENSITIES.map(([value]) => value);
    this.density = order[(order.indexOf(this.density) + 1) % order.length] ?? 'md';
  };

  private renderToolbar(state: GalleryState, t: Labels): TemplateResult {
    const parts = state.folder.split('/').filter(Boolean);
    return html`
      <div class="kz-toolbar">
        <nav aria-label=${t.breadcrumb}>
          <ol class="breadcrumb kz-breadcrumb">
            <li class="breadcrumb-item">
              ${parts.length === 0
                ? html`<span aria-current="page">${t.rootFolder}</span>`
                : html`<button type="button" @click=${() => void this.openFolder('')}>${t.rootFolder}</button>`}
            </li>
            ${parts.map((name, i) => {
              const path = parts.slice(0, i + 1).join('/');
              const last = i === parts.length - 1;
              return html`<li class="breadcrumb-item${last ? ' active' : ''}">
                ${last
                  ? html`<span aria-current="page">${name}</span>`
                  : html`<button type="button" @click=${() => void this.openFolder(path)}>${name}</button>`}
              </li>`;
            })}
          </ol>
        </nav>
        <div class="kz-tools">
          ${this.hideSearch
            ? nothing
            : html`<input
                type="search"
                class="form-control kz-search"
                aria-label=${t.search}
                placeholder=${t.search}
                .value=${state.query}
                @input=${this.onSearch}
              />`}
          <button type="button" class="btn kz-tool kz-density-cycle" aria-label=${t.changeDensity} @click=${this.cycleDensity}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" />
            </svg>
          </button>
          <div class="kz-density" role="group" aria-label=${t.density}>
            ${DENSITIES.map(
              ([value, label]) => html`<button
                type="button"
                class="btn kz-tool"
                aria-pressed=${this.density === value ? 'true' : 'false'}
                @click=${() => (this.density = value)}
              >
                ${t[label] as string}
              </button>`,
            )}
          </div>
        </div>
      </div>
    `;
  }

  private renderMeta(state: GalleryState, t: Labels): TemplateResult | typeof nothing {
    if (!this.showCount || state.status === 'idle') return nothing;
    const text = countText({
      page: state.page,
      pageSize: state.pageSize,
      shown: state.items.length,
      totalCount: state.totalCount,
      hasMore: state.hasMore,
    });
    const folders = this.hideFolders || state.folders.length === 0 ? '' : t.folders(state.folders.length);
    return html`<div class="kz-meta">
      <span class="kz-count" aria-live="polite">${text}</span><span>${folders}</span>
    </div>`;
  }

  private renderError(state: GalleryState, t: Labels): TemplateResult {
    return html`<div class="kz-state kz-state--error" role="alert">
      <strong>${t.errorTitle}</strong>
      <span>${state.error?.message ?? ''}</span>
      <span>Code: ${state.error?.code ?? ''}</span>
      <div><button type="button" class="btn btn-primary" @click=${() => void this.refresh()}>${t.retry}</button></div>
    </div>`;
  }

  private renderFolders(state: GalleryState): TemplateResult | typeof nothing {
    if (state.folders.length === 0) return nothing;
    return html`<div class="kz-folders">
      ${repeat(
        state.folders,
        (folder) => folder.id,
        (folder) => html`<button type="button" class="kz-folder" @click=${() => void this.openFolder(folder.id)}>
          <svg class="kz-folder__icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
          </svg>
          <span>${folder.name}</span>
          ${folder.count === undefined ? nothing : html`<span class="kz-folder__count">${folder.count}</span>`}
        </button>`,
      )}
    </div>`;
  }

  private renderBody(state: GalleryState, t: Labels): TemplateResult | typeof nothing {
    if (state.status === 'loading' && state.items.length === 0) {
      return html`<div role="status" class="kz-state">
          <span class="spinner-border" aria-hidden="true"></span><span>${t.loading}</span>
        </div>
        <div class="kz-grid" aria-hidden="true">
          ${Array.from({ length: Math.min(state.pageSize, 12) }, () => html`<div class="kz-skeleton"></div>`)}
        </div>`;
    }
    if (state.status === 'ready' && state.items.length === 0) {
      return html`<div class="kz-state"><strong>${t.empty}</strong><span>${t.emptyHint}</span></div>`;
    }
    if (state.items.length === 0) return nothing;
    if (this.layout === 'carousel') return this.renderViewer();
    const numeric = Number(this.columns);
    const fixed = Number.isInteger(numeric) && numeric > 0;
    return html`<ul
      class="kz-grid"
      aria-label=${t.images}
      data-columns=${ifDefined(fixed ? this.columns : undefined)}
      style=${ifDefined(fixed ? `--kz-columns:${numeric}` : undefined)}
      @keydown=${this.onGridKeydown}
    >
      ${repeat(
        state.items,
        (item) => item.id,
        (item, index) => html`<li>
          <button
            type="button"
            class="kz-cell${this.broken.has(item.id) ? ' kz-cell--broken' : ''}"
            data-index=${index}
            tabindex=${index === this.focusIndex ? 0 : -1}
            aria-label=${t.open(item.title ?? item.id)}
            style=${ifDefined(item.placeholder ? `background:${item.placeholder}` : undefined)}
            @click=${() => this.select(item, index)}
          >
            <img
              class="kz-cell__img"
              src=${item.thumb ?? item.src}
              srcset=${ifDefined(item.srcset)}
              alt=${item.alt ?? item.title ?? ''}
              width=${ifDefined(item.width)}
              height=${ifDefined(item.height)}
              loading=${index < EAGER_IMAGES ? 'eager' : 'lazy'}
              fetchpriority=${index < EAGER_IMAGES ? 'high' : 'auto'}
              decoding="async"
              @error=${() => void this.onImageError(item)}
            />
          </button>
        </li>`,
      )}
    </ul>`;
  }

  private renderPager(state: GalleryState, t: Labels): TemplateResult | typeof nothing {
    if (state.status === 'idle' || state.items.length === 0) return nothing;
    const pages = this.controller?.pages;
    if (pages !== undefined && pages <= 1) return nothing;
    if (pages === undefined && state.page === 1 && !state.hasMore) return nothing;
    const item = (disabled: boolean, label: string, onClick: () => void, extra = ''): TemplateResult => html`
      <li class="page-item${disabled ? ' disabled' : ''}${extra}">
        <button type="button" class="page-link" ?disabled=${disabled} @click=${onClick}>${label}</button>
      </li>`;
    const numbered =
      pages === undefined
        ? nothing
        : pageWindow(state.page, pages).map((token) =>
            token === '…'
              ? html`<li class="page-item kz-pager__num disabled" aria-hidden="true"><span class="page-link">…</span></li>`
              : html`<li class="page-item kz-pager__num${token === state.page ? ' active' : ''}">
                  <button
                    type="button"
                    class="page-link"
                    aria-label=${t.page(token)}
                    aria-current=${ifDefined(token === state.page ? 'page' : undefined)}
                    @click=${() => void this.goToPage(token)}
                  >
                    ${token}
                  </button>
                </li>`,
          );
    return html`<nav aria-label=${t.pagination}>
      <ul class="pagination kz-pager">
        ${item(state.page <= 1, t.previous, () => void this.goToPage(state.page - 1))} ${numbered}
        <li class="kz-pager__status" aria-hidden="true">${t.pageStatus(state.page, pages)}</li>
        ${item(!state.hasMore, t.next, () => void this.goToPage(state.page + 1))}
      </ul>
    </nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'kanoza-image-library': KanozaImageLibrary;
  }
}
