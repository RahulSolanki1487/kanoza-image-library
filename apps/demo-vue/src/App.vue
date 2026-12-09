<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import { KanozaImageLibrary, type KanozaEvent } from '@kanoza/image-library-vue';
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
const source = ref<SourceId>(initial.source);
const backend = ref(initial.backend);
const customUrl = ref(initial.customUrl);
const theme = ref<ThemeId>(initial.theme);
const metadata = ref(initial.metadata);
const layout = ref<LayoutId>(initial.layout);
const layouts = Object.keys(LAYOUT_LABELS) as LayoutId[];
const selected = ref('Nothing selected yet');
const error = ref('');

const props = computed(() => sourceProps({ source: source.value, backend: backend.value, customUrl: customUrl.value }));
const sources = Object.keys(SOURCE_LABELS) as SourceId[];
const themes = Object.keys(THEME_LABELS) as ThemeId[];
const backends = BACKENDS.filter((b) => b.id !== 'sample');

watchEffect(() => applyTheme(theme.value));

function onReady(event: KanozaEvent<'kanoza-ready'>) {
  // ?open=N opens image N straight away (handy for screenshots and docs).
  const el = event.currentTarget as unknown as { open(index: number): void };
  if (initial.open > 0) el.open(initial.open - 1);
}
</script>

<template>
  <main class="container py-4">
    <div class="d-flex flex-wrap align-items-center gap-3 mb-3">
      <h1 class="h4 m-0 me-auto">Kanoza Image Library · Vue</h1>
      <select v-model="theme" class="form-select form-select-sm w-auto" aria-label="Theme">
        <option v-for="key in themes" :key="key" :value="key">{{ THEME_LABELS[key] }}</option>
      </select>
      <select v-model="source" class="form-select form-select-sm w-auto" aria-label="Image source" @change="error = ''">
        <option v-for="key in sources" :key="key" :value="key">{{ SOURCE_LABELS[key] }}</option>
      </select>
      <template v-if="source === 'http'">
        <select v-model="backend" class="form-select form-select-sm w-auto" aria-label="Backend" @change="error = ''">
          <option v-for="b in backends" :key="b.id" :value="b.id">{{ b.label }}</option>
        </select>
        <input v-if="backend === 'custom'" v-model="customUrl" class="form-control form-control-sm w-auto"
          aria-label="Custom backend URL" placeholder="https://host/api/images" />
      </template>
      <select v-model="layout" class="form-select form-select-sm w-auto" aria-label="Layout">
        <option v-for="key in layouts" :key="key" :value="key">{{ LAYOUT_LABELS[key] }}</option>
      </select>
      <div class="form-check form-switch m-0">
        <input id="metadata" v-model="metadata" class="form-check-input" type="checkbox" />
        <label class="form-check-label" for="metadata">Details panel open</label>
      </div>
    </div>
    <p class="text-body-secondary small">
      Last selected: <strong data-testid="selected">{{ selected }}</strong> (click an image to open the viewer; press ? inside it for shortcuts)
    </p>
    <div v-if="error" class="alert alert-warning py-2 small" role="alert">
      {{ error }}<template v-if="source !== 'array'"> Is the backend (or npm run mock-cloud) running?</template>
    </div>
    <KanozaImageLibrary
      v-if="props.ready"
      :key="`${source}|${props.endpoint ?? ''}`"
      :items="props.useSampleData ? demoImages : undefined"
      :source="props.source"
      :endpoint="props.endpoint"
      :sas-token="props.sasToken"
      :page-size="12"
      :show-metadata="metadata"
      :layout="layoutProps(layout).layout"
      :viewer-layout="layoutProps(layout).viewerLayout"
      :slideshow-interval="3000"
      @kanoza-ready="onReady"
      @kanoza-select="(e) => (selected = e.detail.item.title ?? e.detail.item.id)"
      @kanoza-error="(e) => (error = e.detail.message)"
    />
  </main>
</template>
