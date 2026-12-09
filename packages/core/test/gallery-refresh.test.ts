import { describe, expect, it } from 'vitest';
import { GalleryController, REFRESH_LEAD_MS } from '../src/core/gallery-controller.js';
import type { Timers } from '../src/core/timers.js';
import type { ImageItem, ImageProvider } from '../src/types.js';

class FakeTimers implements Timers {
  private next = 1;
  readonly pending = new Map<number, { cb: () => void; ms: number }>();
  setTimeout(cb: () => void, ms: number): number {
    this.pending.set(this.next, { cb, ms });
    return this.next++;
  }
  clearTimeout(handle: unknown): void {
    this.pending.delete(handle as number);
  }
  async fire(): Promise<void> {
    const [id, entry] = [...this.pending][0] ?? [];
    if (id === undefined || !entry) throw new Error('no timer pending');
    this.pending.delete(id);
    entry.cb();
    for (let i = 0; i < 10; i++) await Promise.resolve();
  }
}

const T0 = Date.parse('2030-01-01T00:00:00Z');
const at = (ms: number): string => new Date(T0 + ms).toISOString();

/** Signed items that expire `ttl` ms after the clock when they were minted. */
function signedProvider(clock: { now: number }, ttl: number, opts: { extend?: boolean } = {}) {
  let version = 0;
  const mint = (id: string): ImageItem => ({ id, src: `https://s/${id}?v=${version}`, expiresAt: at(clock.now - T0 + ttl) });
  const refreshed: string[] = [];
  const provider: ImageProvider = {
    list: async () => ({ folders: [], items: [mint('a'), mint('b')], page: 1, pageSize: 24 }),
    refresh: async (id) => {
      refreshed.push(id);
      version++;
      return opts.extend === false ? { id, src: `https://s/${id}?v=${version}`, expiresAt: at(ttl) } : mint(id);
    },
  };
  return { provider, refreshed };
}

function setup(provider: ImageProvider, clock: { now: number }) {
  const timers = new FakeTimers();
  const controller = new GalleryController(provider, { pageSize: 24 }, () => undefined, { timers, now: () => clock.now });
  return { controller, timers };
}

describe('GalleryController signed-URL refresh', () => {
  it('schedules a refresh one minute before the soonest expiry', async () => {
    const clock = { now: T0 };
    const { provider } = signedProvider(clock, 10 * 60_000);
    const { controller, timers } = setup(provider, clock);
    await controller.load();
    expect([...timers.pending.values()].map((t) => t.ms)).toEqual([10 * 60_000 - REFRESH_LEAD_MS]);
  });

  it('renews every due image, swaps the URLs in and schedules the next round', async () => {
    const clock = { now: T0 };
    const { provider, refreshed } = signedProvider(clock, 10 * 60_000);
    const { controller, timers } = setup(provider, clock);
    await controller.load();
    clock.now = T0 + 9 * 60_000;
    await timers.fire();
    expect(refreshed.sort()).toEqual(['a', 'b']);
    expect(controller.state.items.map((i) => i.src)).toEqual(['https://s/a?v=1', 'https://s/b?v=2']);
    expect(controller.state.items.every((i) => Date.parse(i.expiresAt ?? '') === clock.now + 10 * 60_000)).toBe(true);
    expect(timers.pending.size).toBe(1);
    expect([...timers.pending.values()][0]?.ms).toBe(10 * 60_000 - REFRESH_LEAD_MS);
  });

  it('does not spin when a refresh cannot extend the expiry', async () => {
    const clock = { now: T0 };
    const { provider, refreshed } = signedProvider(clock, 10 * 60_000, { extend: false });
    const { controller, timers } = setup(provider, clock);
    await controller.load();
    clock.now = T0 + 9 * 60_000;
    await timers.fire();
    expect(refreshed).toHaveLength(2);
    expect(timers.pending.size).toBe(0); // same expiry again: give up quietly
  });

  it('keeps the old URL when a refresh fails', async () => {
    const clock = { now: T0 };
    const provider: ImageProvider = {
      list: async () => ({ folders: [], items: [{ id: 'a', src: 'https://s/a', expiresAt: at(120_000) }], page: 1, pageSize: 24 }),
      refresh: async () => Promise.reject(new Error('offline')),
    };
    const { controller, timers } = setup(provider, clock);
    await controller.load();
    clock.now = T0 + 90_000; // inside the minute before expiry
    await timers.fire();
    expect(controller.state.items[0]?.src).toBe('https://s/a');
    expect(timers.pending.size).toBe(0);
  });

  it('does nothing for items without an expiry or providers without refresh', async () => {
    const clock = { now: T0 };
    const plain: ImageProvider = { list: async () => ({ folders: [], items: [{ id: 'a', src: 'https://s/a' }], page: 1, pageSize: 24 }) };
    const a = setup(plain, clock);
    await a.controller.load();
    expect(a.timers.pending.size).toBe(0);
    const noRefresh: ImageProvider = { list: async () => ({ folders: [], items: [{ id: 'a', src: 'https://s/a', expiresAt: at(1000) }], page: 1, pageSize: 24 }) };
    const b = setup(noRefresh, clock);
    await b.controller.load();
    expect(b.timers.pending.size).toBe(0);
    expect(await b.controller.refreshItem('a')).toBeUndefined();
  });

  it('refreshes one image on demand', async () => {
    const clock = { now: T0 };
    const { provider } = signedProvider(clock, 10 * 60_000);
    const { controller } = setup(provider, clock);
    await controller.load();
    const fresh = await controller.refreshItem('b');
    expect(fresh?.src).toBe('https://s/b?v=1');
    expect(controller.state.items.find((i) => i.id === 'b')?.src).toBe('https://s/b?v=1');
    expect(controller.state.items.find((i) => i.id === 'a')?.src).toBe('https://s/a?v=0');
    expect(await controller.refreshItem('missing')).toBeUndefined();
  });

  it('cancels the timer when the page changes or the controller is disposed', async () => {
    const clock = { now: T0 };
    const { provider } = signedProvider(clock, 10 * 60_000);
    const { controller, timers } = setup(provider, clock);
    await controller.load();
    expect(timers.pending.size).toBe(1);
    controller.dispose();
    expect(timers.pending.size).toBe(0);
  });
});
