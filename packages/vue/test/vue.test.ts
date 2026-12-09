import { createApp, h, nextTick } from 'vue';
import { describe, expect, it } from 'vitest';
import { KanozaImageLibrary } from '../src/index.js';

describe('Vue wrapper', () => {
  it('sets props on the element and re-emits its events', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const items = [{ id: 'a', src: 'https://example.com/a.jpg' }];
    const seen: string[] = [];
    createApp({
      render: () => h(KanozaImageLibrary, { items, pageSize: 5, onKanozaOpen: () => seen.push('open') }),
    }).mount(host);
    await nextTick();
    const el = host.querySelector('kanoza-image-library') as unknown as HTMLElement & { items: unknown; pageSize: number; hideSearch: boolean };
    expect(el.items).toBe(items);
    expect(el.pageSize).toBe(5);
    expect(el.hideSearch).toBe(false); // not forwarded when unset
    el.dispatchEvent(new CustomEvent('kanoza-open', { detail: { index: 0 } }));
    expect(seen).toEqual(['open']);
  });
});
