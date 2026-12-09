import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Slideshow, type SlideshowStatus, type Timers } from '../src/viewer/slideshow.js';

/** Hand-driven timers: nothing fires until the test says so. */
class FakeTimers implements Timers {
  private next = 1;
  readonly pending = new Map<number, { cb: () => void; ms: number }>();
  setTimeout(cb: () => void, ms: number): number {
    const id = this.next++;
    this.pending.set(id, { cb, ms });
    return id;
  }
  clearTimeout(handle: unknown): void {
    this.pending.delete(handle as number);
  }
  async fireNext(): Promise<void> {
    const [id, entry] = [...this.pending][0] ?? [];
    if (id === undefined || !entry) throw new Error('no timer pending');
    this.pending.delete(id);
    entry.cb();
    await Promise.resolve();
    await Promise.resolve();
  }
}

let timers: FakeTimers;
let advance: ReturnType<typeof vi.fn<() => boolean | Promise<boolean>>>;
let statuses: SlideshowStatus[];
let show: Slideshow;

beforeEach(() => {
  timers = new FakeTimers();
  advance = vi.fn(() => true);
  statuses = [];
  show = new Slideshow(timers, advance, (s) => statuses.push(s), 4000);
});
afterEach(() => show.dispose());

describe('Slideshow', () => {
  it('starts a countdown of the interval and advances when it fires', async () => {
    show.start();
    expect([...timers.pending.values()][0]?.ms).toBe(4000);
    await timers.fireNext();
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('waits for restart() after an advance (the next image has to load first)', async () => {
    show.start();
    await timers.fireNext();
    expect(timers.pending.size).toBe(0);
    show.restart();
    expect(timers.pending.size).toBe(1);
  });

  it('stops when there is nothing to advance to', async () => {
    advance.mockReturnValue(false);
    show.start();
    await timers.fireNext();
    expect(show.status.playing).toBe(false);
  });

  it('stops when advancing throws', async () => {
    advance.mockRejectedValue(new Error('page failed'));
    show.start();
    await timers.fireNext();
    expect(show.status.playing).toBe(false);
  });

  it('pauses the countdown while held and resumes when every hold is released', () => {
    show.start();
    show.hold('hidden');
    show.hold('controls');
    expect(timers.pending.size).toBe(0);
    expect(show.status).toEqual({ playing: true, held: true });
    show.release('hidden');
    expect(timers.pending.size).toBe(0); // still held by controls
    show.release('controls');
    expect(timers.pending.size).toBe(1);
    expect(show.status.held).toBe(false);
  });

  it('does not count down when held before it starts', () => {
    show.hold('loading');
    show.start();
    expect(timers.pending.size).toBe(0);
    show.release('loading');
    expect(timers.pending.size).toBe(1);
  });

  it('stop() cancels the countdown, toggle() flips', () => {
    show.start();
    show.stop();
    expect(timers.pending.size).toBe(0);
    show.toggle();
    expect(show.status.playing).toBe(true);
    show.toggle();
    expect(show.status.playing).toBe(false);
  });

  it('restart() replaces the pending countdown instead of stacking', () => {
    show.start();
    show.restart();
    show.restart();
    expect(timers.pending.size).toBe(1);
  });

  it('never goes below one second', () => {
    show.setInterval(10);
    show.start();
    expect([...timers.pending.values()][0]?.ms).toBe(1000);
  });

  it('reports status changes', () => {
    show.start();
    show.hold('x');
    show.release('x');
    show.stop();
    expect(statuses.map((s) => `${s.playing}/${s.held}`)).toEqual(['true/false', 'true/true', 'true/false', 'false/false']);
  });

  it('ignores repeated starts and unknown releases', () => {
    show.start();
    show.start();
    show.release('nothing');
    expect(timers.pending.size).toBe(1);
  });
});
