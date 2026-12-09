# @kanoza/image-library-vue

Vue 3 wrapper for [`@kanoza/image-library`](../core). Props are set as element properties (objects and functions work) and every event is re-emitted with a typed payload.

```bash
npm i @kanoza/image-library-vue bootstrap
```

```vue
<script setup lang="ts">
import 'bootstrap/dist/css/bootstrap.min.css';
import '@kanoza/image-library/image-library.css';
import { KanozaImageLibrary } from '@kanoza/image-library-vue';
</script>

<template>
  <KanozaImageLibrary source="http" endpoint="/api/images" :page-size="24" @kanoza-select="(e) => console.log(e.detail.item)" />
</template>
```

Events: `kanoza-ready`, `kanoza-select`, `kanoza-open`, `kanoza-page-change`, `kanoza-folder-change`, `kanoza-error`. To call methods, use a template `ref` and its `.element`. Props and methods: [API reference](../../docs/API.md). Sample app: [apps/demo-vue](../../apps/demo-vue).
