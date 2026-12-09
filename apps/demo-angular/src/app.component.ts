import { ChangeDetectionStrategy, Component, computed, effect, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KanozaImageLibraryComponent, type KanozaEvent } from '@kanoza/image-library-angular';
import {
  BACKENDS,
  LAYOUT_LABELS,
  SOURCE_LABELS,
  THEME_LABELS,
  applyTheme,
  demoImages,
  readOptions,
  sourceProps,
  layoutProps,
  type LayoutId,
  type SourceId,
  type ThemeId,
} from '@kanoza/demo-shared';

const initial = readOptions(window.location.search);

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, KanozaImageLibraryComponent],
  template: `
    <main class="container py-4">
      <div class="d-flex flex-wrap align-items-center gap-3 mb-3">
        <h1 class="h4 m-0 me-auto">Kanoza Image Library · Angular</h1>
        <select class="form-select form-select-sm w-auto" aria-label="Theme" [ngModel]="theme()" (ngModelChange)="theme.set($event)">
          @for (key of themes; track key) { <option [value]="key">{{ themeLabels[key] }}</option> }
        </select>
        <select class="form-select form-select-sm w-auto" aria-label="Image source" [ngModel]="source()" (ngModelChange)="source.set($event); error.set('')">
          @for (key of sources; track key) { <option [value]="key">{{ sourceLabels[key] }}</option> }
        </select>
        @if (source() === 'http') {
          <select class="form-select form-select-sm w-auto" aria-label="Backend" [ngModel]="backend()" (ngModelChange)="backend.set($event); error.set('')">
            @for (b of backends; track b.id) { <option [value]="b.id">{{ b.label }}</option> }
          </select>
          @if (backend() === 'custom') {
            <input class="form-control form-control-sm w-auto" aria-label="Custom backend URL" placeholder="https://host/api/images"
              [ngModel]="customUrl()" (ngModelChange)="customUrl.set($event)" />
          }
        }
        <select class="form-select form-select-sm w-auto" aria-label="Layout" [ngModel]="layout()" (ngModelChange)="layout.set($event)">
          @for (key of layouts; track key) { <option [value]="key">{{ layoutLabels[key] }}</option> }
        </select>
        <div class="form-check form-switch m-0">
          <input class="form-check-input" type="checkbox" id="metadata" [ngModel]="metadata()" (ngModelChange)="metadata.set($event)" />
          <label class="form-check-label" for="metadata">Details panel open</label>
        </div>
      </div>
      <p class="text-body-secondary small">
        Last selected: <strong data-testid="selected">{{ selected() }}</strong> (click an image to open the viewer; press ? inside it for shortcuts)
      </p>
      @if (error()) {
        <div class="alert alert-warning py-2 small" role="alert">{{ error() }}@if (source() !== 'array') { Is the backend (or npm run mock-cloud) running? }</div>
      }
      @if (props().ready) {
        @for (key of [key()]; track key) {
          <kz-image-library
            [items]="props().useSampleData ? images : undefined"
            [source]="props().source"
            [endpoint]="props().endpoint"
            [sasToken]="props().sasToken"
            [pageSize]="12"
            [showMetadata]="metadata()"
            [layout]="layoutOf().layout"
            [viewerLayout]="layoutOf().viewerLayout"
            [slideshowInterval]="3000"
            (kanozaReady)="onReady($event)"
            (kanozaSelect)="selected.set($event.detail.item.title ?? $event.detail.item.id)"
            (kanozaError)="error.set($event.detail.message)"
          />
        }
      }
    </main>
  `,
})
export class AppComponent {
  readonly images = demoImages;
  readonly sources = Object.keys(SOURCE_LABELS) as SourceId[];
  readonly sourceLabels = SOURCE_LABELS;
  readonly layouts = Object.keys(LAYOUT_LABELS) as LayoutId[];
  readonly layoutLabels = LAYOUT_LABELS;
  readonly themes = Object.keys(THEME_LABELS) as ThemeId[];
  readonly themeLabels = THEME_LABELS;
  readonly backends = BACKENDS.filter((b) => b.id !== 'sample');

  readonly source = signal<SourceId>(initial.source);
  readonly backend = signal(initial.backend);
  readonly customUrl = signal(initial.customUrl);
  readonly theme = signal<ThemeId>(initial.theme);
  readonly metadata = signal(initial.metadata);
  readonly layout = signal<LayoutId>(initial.layout);
  readonly layoutOf = computed(() => layoutProps(this.layout()));
  readonly selected = signal('Nothing selected yet');
  readonly error = signal('');

  readonly props = computed(() => sourceProps({ source: this.source(), backend: this.backend(), customUrl: this.customUrl() }));
  /** Changing source or endpoint recreates the element, as in the other demos. */
  readonly key = computed(() => `${this.source()}|${this.props().endpoint ?? ''}`);

  constructor() {
    effect(() => applyTheme(this.theme()));
  }

  onReady(event: KanozaEvent<'kanoza-ready'>): void {
    // ?open=N opens image N straight away (handy for screenshots and docs).
    const el = event.target as unknown as { open(index: number): void };
    if (initial.open > 0) el.open(initial.open - 1);
  }
}
