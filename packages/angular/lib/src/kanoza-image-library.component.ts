import {
  CUSTOM_ELEMENTS_SCHEMA,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  type Density,
  type ImageInput,
  type ImageProvider,
  type GalleryLayout,
  type KanozaEvent,
  type Labels,
  type ThemeMode,
  type ViewerLayout,
} from '@kanoza/image-library';
import '@kanoza/image-library/define';

/** Inputs mirrored onto the element as properties. */
const INPUT_NAMES = [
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
  'labels',
  'folder',
  'pageSize',
  'columns',
  'fit',
  'theme',
  'density',
  'hideFolders',
  'hideSearch',
  'showCount',
  'showMetadata',
  'hideMetadata',
  'metadataFields',
  'slideshowInterval',
  'slideshowLoop',
  'slideshowAutostart',
  'zoomMin',
  'zoomMax',
  'zoomStep',
  'hideViewerTools',
  'viewerLayout',
  'layout',
  'keepTransform',
  'keymap',
] as const;

/**
 * `<kz-image-library>` for Angular (standalone). Inputs are written to the element as properties, so
 * objects and functions work; each `kanoza-*` event is an output (`(kanozaOpen)="…"`).
 */
@Component({
  selector: 'kz-image-library',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `<kanoza-image-library #el
    (kanoza-ready)="kanozaReady.emit($any($event))"
    (kanoza-page-change)="kanozaPageChange.emit($any($event))"
    (kanoza-folder-change)="kanozaFolderChange.emit($any($event))"
    (kanoza-open)="kanozaOpen.emit($any($event))"
    (kanoza-select)="kanozaSelect.emit($any($event))"
    (kanoza-error)="kanozaError.emit($any($event))"
  ></kanoza-image-library>`,
  styles: [':host { display: block; }'],
})
export class KanozaImageLibraryComponent {
  readonly items = input<readonly ImageInput[]>();
  readonly provider = input<ImageProvider>();
  readonly source = input<string>();
  readonly endpoint = input<string>();
  readonly sasToken = input<string>();
  readonly publicBaseUrl = input<string>();
  readonly imageTypes = input<string>();
  readonly thumbTemplate = input<string>();
  readonly withCredentials = input<boolean>();
  readonly requestHeaders = input<(url: string) => Record<string, string> | Promise<Record<string, string>>>();
  readonly urlResolver = input<(key: string) => string | Promise<string>>();
  readonly listUrlResolver = input<(url: string) => string | Promise<string>>();
  readonly labels = input<Partial<Labels>>();
  readonly folder = input<string>();
  readonly pageSize = input<number>();
  readonly columns = input<string>();
  readonly fit = input<'cover' | 'contain'>();
  readonly theme = input<ThemeMode>();
  readonly density = input<Density>();
  readonly hideFolders = input<boolean>();
  readonly hideSearch = input<boolean>();
  readonly showCount = input<boolean>();
  readonly showMetadata = input<boolean>();
  readonly hideMetadata = input<boolean>();
  readonly metadataFields = input<string | readonly string[]>();
  readonly slideshowInterval = input<number>();
  readonly slideshowLoop = input<boolean>();
  readonly slideshowAutostart = input<boolean>();
  readonly zoomMin = input<number>();
  readonly zoomMax = input<number>();
  readonly zoomStep = input<number>();
  readonly hideViewerTools = input<string>();
  readonly viewerLayout = input<ViewerLayout>();
  readonly layout = input<GalleryLayout>();
  readonly keepTransform = input<boolean>();
  readonly keymap = input<Record<string, string | readonly string[]>>();

  readonly kanozaReady = output<KanozaEvent<'kanoza-ready'>>();
  readonly kanozaPageChange = output<KanozaEvent<'kanoza-page-change'>>();
  readonly kanozaFolderChange = output<KanozaEvent<'kanoza-folder-change'>>();
  readonly kanozaOpen = output<KanozaEvent<'kanoza-open'>>();
  readonly kanozaSelect = output<KanozaEvent<'kanoza-select'>>();
  readonly kanozaError = output<KanozaEvent<'kanoza-error'>>();

  private readonly element = viewChild.required<ElementRef<HTMLElement>>('el');

  constructor() {
    // Write every input the caller set; unset inputs leave the element's defaults alone.
    effect(() => {
      const target = this.element().nativeElement as unknown as Record<string, unknown>;
      for (const name of INPUT_NAMES) {
        const next = this[name]();
        if (next !== undefined) target[name] = next;
      }
    });
  }
}
