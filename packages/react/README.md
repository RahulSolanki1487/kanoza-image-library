# @kanoza/image-library-react

React wrapper for [`@kanoza/image-library`](../core). Props are set as element properties (objects and functions work) and every event is an `onKanoza…` prop.

```bash
npm i @kanoza/image-library-react bootstrap
```

```tsx
import 'bootstrap/dist/css/bootstrap.min.css';
import '@kanoza/image-library/image-library.css';
import { KanozaImageLibrary } from '@kanoza/image-library-react';

<KanozaImageLibrary source="http" endpoint="/api/images" pageSize={24} onKanozaSelect={(e) => console.log(e.detail.item)} />
```

Events: `onKanozaReady`, `onKanozaSelect`, `onKanozaOpen`, `onKanozaPageChange`, `onKanozaFolderChange`, `onKanozaError`, typed with `KanozaEvent<'kanoza-select'>` and so on. Props and methods: [API reference](../../docs/API.md). Sample app: [apps/demo-react](../../apps/demo-react).
