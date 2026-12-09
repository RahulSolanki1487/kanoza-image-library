// @vitest-environment happy-dom
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { KanozaImageLibrary } from '../src/index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('React wrapper', () => {
  it('passes object props to the element and forwards events', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const ready: string[] = [];
    const items = [{ id: 'a', src: 'https://example.com/a.jpg' }];
    await act(async () => {
      createRoot(host).render(createElement(KanozaImageLibrary, { items, pageSize: 5, onKanozaReady: () => ready.push('ready') }));
    });
    const el = host.querySelector('kanoza-image-library') as unknown as { items: unknown; pageSize: number };
    expect(el.items).toBe(items);
    expect(el.pageSize).toBe(5);
    ready.length = 0;
    await act(async () => {
      (el as unknown as HTMLElement).dispatchEvent(new CustomEvent('kanoza-ready'));
    });
    expect(ready.length).toBe(1);
  });
});
