import { defineComponent, h, onBeforeUnmount, onMounted, ref, type PropType } from 'vue';
import {
  KANOZA_EVENTS,
  type Density,
  type ImageInput,
  type ImageProvider,
  type KanozaEvent,
  type GalleryLayout,
  type KanozaEventName,
  type Labels,
  type ThemeMode,
  type ViewerLayout,
} from '@kanoza/image-library';
import '@kanoza/image-library/define';

/** Declares an optional prop with a type; `undefined` means "leave the element's default". */
const prop = <T>() => ({ type: null as unknown as PropType<T | undefined>, default: undefined });

/** Vue `emits` declaration with typed payloads: `@kanoza-open="(e) => e.detail.item"`. */
const emits = Object.fromEntries(KANOZA_EVENTS.map((name) => [name, () => true])) as unknown as {
  [N in KanozaEventName]: (event: KanozaEvent<N>) => true;
};

/**
 * `<KanozaImageLibrary>` for Vue 3. Props are set as element properties (objects and functions
 * work); every `kanoza-*` event is re-emitted, so `@kanoza-open="…"` works.
 */
export const KanozaImageLibrary = defineComponent({
  name: 'KanozaImageLibrary',
  props: {
    items: prop<readonly ImageInput[]>(),
    provider: prop<ImageProvider>(),
    source: prop<string>(),
    endpoint: prop<string>(),
    sasToken: prop<string>(),
    publicBaseUrl: prop<string>(),
    imageTypes: prop<string>(),
    thumbTemplate: prop<string>(),
    withCredentials: prop<boolean>(),
    requestHeaders: prop<(url: string) => Record<string, string> | Promise<Record<string, string>>>(),
    urlResolver: prop<(key: string) => string | Promise<string>>(),
    listUrlResolver: prop<(url: string) => string | Promise<string>>(),
    labels: prop<Partial<Labels>>(),
    folder: prop<string>(),
    pageSize: prop<number>(),
    columns: prop<string>(),
    fit: prop<'cover' | 'contain'>(),
    theme: prop<ThemeMode>(),
    density: prop<Density>(),
    hideFolders: prop<boolean>(),
    hideSearch: prop<boolean>(),
    showCount: prop<boolean>(),
    showMetadata: prop<boolean>(),
    hideMetadata: prop<boolean>(),
    metadataFields: prop<string | readonly string[]>(),
    metadataTemplate: prop<(item: unknown) => unknown>(),
    slideshowInterval: prop<number>(),
    slideshowLoop: prop<boolean>(),
    slideshowAutostart: prop<boolean>(),
    zoomMin: prop<number>(),
    zoomMax: prop<number>(),
    zoomStep: prop<number>(),
    hideViewerTools: prop<string>(),
    viewerLayout: prop<ViewerLayout>(),
    layout: prop<GalleryLayout>(),
    keepTransform: prop<boolean>(),
    keymap: prop<Record<string, string | readonly string[]>>(),
  },
  emits,
  setup(props, { emit, expose }) {
    const el = ref<HTMLElement | null>(null);
    const listeners = new Map<KanozaEventName, EventListener>();

    onMounted(() => {
      for (const name of KANOZA_EVENTS) {
        const listener: EventListener = (event) =>
          (emit as (n: KanozaEventName, e: KanozaEvent) => void)(name, event as KanozaEvent);
        listeners.set(name, listener);
        el.value?.addEventListener(name, listener);
      }
    });
    onBeforeUnmount(() => {
      for (const [name, listener] of listeners) el.value?.removeEventListener(name, listener);
      listeners.clear();
    });

    expose({ element: el });
    // Only forward props the caller actually set, so element defaults are not overwritten with undefined.
    return () => {
      const set = Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined));
      return h('kanoza-image-library', { ref: el, ...set });
    };
  },
});

export type { KanozaEvent, KanozaEventDetails, ImageInput, ImageItem, ImageProvider } from '@kanoza/image-library';
