/** Timer functions, injected so the slideshow can be tested with fake timers. */
export interface Timers {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const browserTimers: Timers = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export const MIN_INTERVAL_MS = 1000;

export interface SlideshowStatus {
  playing: boolean;
  /** Playing but waiting, because something holds the countdown (hover, hidden tab, image loading). */
  held: boolean;
}

/**
 * Advances on a timer. The countdown only runs while nothing "holds" it, so it pauses for a hidden
 * tab, an image that is still loading, or focus on the controls, and resumes when released.
 */
export class Slideshow {
  private playing = false;
  private readonly holds = new Set<string>();
  private handle: unknown;
  private interval: number;

  constructor(
    private readonly timers: Timers,
    /** Go to the next image. Resolve false when there is none, which stops the slideshow. */
    private readonly advance: () => boolean | Promise<boolean>,
    private readonly onChange: (status: SlideshowStatus) => void,
    interval = 4000,
  ) {
    this.interval = Math.max(MIN_INTERVAL_MS, interval);
  }

  get status(): SlideshowStatus {
    return { playing: this.playing, held: this.holds.size > 0 };
  }

  start(): void {
    if (this.playing) return;
    this.playing = true;
    this.emit();
    this.schedule();
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.clear();
    this.emit();
  }

  toggle(): void {
    if (this.playing) this.stop();
    else this.start();
  }

  hold(reason: string): void {
    if (this.holds.has(reason)) return;
    this.holds.add(reason);
    this.clear();
    this.emit();
  }

  release(reason: string): void {
    if (!this.holds.delete(reason)) return;
    this.emit();
    this.schedule();
  }

  /** Start the countdown again, e.g. after the user moved to another image themselves. */
  restart(): void {
    this.schedule();
  }

  setInterval(ms: number): void {
    this.interval = Math.max(MIN_INTERVAL_MS, ms);
    this.schedule();
  }

  dispose(): void {
    this.playing = false;
    this.holds.clear();
    this.clear();
  }

  private schedule(): void {
    this.clear();
    if (!this.playing || this.holds.size > 0) return;
    this.handle = this.timers.setTimeout(() => void this.fire(), this.interval);
  }

  private async fire(): Promise<void> {
    this.handle = undefined;
    let moved = false;
    try {
      moved = await this.advance();
    } catch {
      moved = false;
    }
    if (!moved) this.stop();
  }

  private clear(): void {
    if (this.handle !== undefined) this.timers.clearTimeout(this.handle);
    this.handle = undefined;
  }

  private emit(): void {
    this.onChange(this.status);
  }
}
