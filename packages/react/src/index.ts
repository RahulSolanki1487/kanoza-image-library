import { createComponent, type EventName } from '@lit/react';
import * as React from 'react';
import { KanozaImageLibrary as KanozaElement, type KanozaEvent } from '@kanoza/image-library';
import '@kanoza/image-library/define';

/**
 * `<KanozaImageLibrary />` for React. Properties map to the element's properties (so objects and
 * functions work), and every `kanoza-*` event is available as an `onKanoza…` prop.
 */
export const KanozaImageLibrary = createComponent({
  tagName: 'kanoza-image-library',
  elementClass: KanozaElement,
  react: React,
  events: {
    onKanozaReady: 'kanoza-ready' as EventName<KanozaEvent<'kanoza-ready'>>,
    onKanozaPageChange: 'kanoza-page-change' as EventName<KanozaEvent<'kanoza-page-change'>>,
    onKanozaFolderChange: 'kanoza-folder-change' as EventName<KanozaEvent<'kanoza-folder-change'>>,
    onKanozaOpen: 'kanoza-open' as EventName<KanozaEvent<'kanoza-open'>>,
    onKanozaSelect: 'kanoza-select' as EventName<KanozaEvent<'kanoza-select'>>,
    onKanozaError: 'kanoza-error' as EventName<KanozaEvent<'kanoza-error'>>,
  },
});

export type { KanozaEvent, KanozaEventDetails, ImageInput, ImageItem, ImageProvider } from '@kanoza/image-library';
