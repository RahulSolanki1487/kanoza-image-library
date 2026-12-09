import { describe, expect, it } from 'vitest';
import { defaultKeymap, mergeKeymap, resolveAction, shortcutRows, type KeyLike } from '../src/viewer/keymap.js';

const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...extra });

describe('keymap', () => {
  it('resolves the documented shortcuts', () => {
    const expected: Record<string, string> = {
      Escape: 'close', ' ': 'togglePlay', P: 'togglePlay', ArrowLeft: 'left', ArrowRight: 'right',
      '+': 'zoomIn', '=': 'zoomIn', '-': 'zoomOut', '0': 'fit', '1': 'actual', '[': 'rotateLeft',
      ']': 'rotateRight', I: 'info', '?': 'help', Home: 'first', End: 'last', F: 'fullscreen', D: 'download',
    };
    for (const [k, action] of Object.entries(expected)) expect(resolveAction(key(k), defaultKeymap)).toBe(action);
  });

  it('never takes browser shortcuts', () => {
    expect(resolveAction(key('d', { ctrlKey: true }), defaultKeymap)).toBeUndefined();
    expect(resolveAction(key('r', { metaKey: true }), defaultKeymap)).toBeUndefined();
    expect(resolveAction(key('ArrowLeft', { altKey: true }), defaultKeymap)).toBeUndefined();
  });

  it('ignores unbound keys', () => expect(resolveAction(key('x'), defaultKeymap)).toBeUndefined());

  it('merges overrides and removes bindings with null', () => {
    const map = mergeKeymap({ n: 'right', B: 'left', p: null });
    expect(map.n).toBe('right');
    expect(map.b).toBe('left');
    expect(map.p).toBeUndefined();
    expect(map[' ']).toBe('togglePlay'); // untouched default
  });

  it('does not mutate the defaults', () => {
    mergeKeymap({ z: 'close' });
    expect(defaultKeymap.z).toBeUndefined();
  });

  it('builds one help row per action with all its keys', () => {
    const rows = shortcutRows(defaultKeymap);
    const play = rows.find((r) => r.action === 'togglePlay');
    expect(play?.keys).toEqual(['Space', 'P']);
    expect(rows.find((r) => r.action === 'zoomIn')?.keys).toEqual(['+', '=']);
    expect(new Set(rows.map((r) => r.action)).size).toBe(rows.length);
  });
});
