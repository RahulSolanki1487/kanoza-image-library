export type ViewerAction =
  | 'close'
  | 'togglePlay'
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'first'
  | 'last'
  | 'zoomIn'
  | 'zoomOut'
  | 'fit'
  | 'actual'
  | 'rotateLeft'
  | 'rotateRight'
  | 'fullscreen'
  | 'download'
  | 'info'
  | 'help';

/** Lower-cased `KeyboardEvent.key` -> action. Data, not branches, so apps can remap it. */
export type Keymap = Record<string, ViewerAction>;
export type KeymapOverrides = Record<string, ViewerAction | null>;

export const defaultKeymap: Keymap = {
  escape: 'close',
  ' ': 'togglePlay',
  p: 'togglePlay',
  arrowleft: 'left',
  arrowright: 'right',
  arrowup: 'up',
  arrowdown: 'down',
  home: 'first',
  end: 'last',
  '+': 'zoomIn',
  '=': 'zoomIn',
  '-': 'zoomOut',
  '0': 'fit',
  '1': 'actual',
  '[': 'rotateLeft',
  l: 'rotateLeft',
  ']': 'rotateRight',
  r: 'rotateRight',
  f: 'fullscreen',
  d: 'download',
  i: 'info',
  '?': 'help',
};

/** Applies app overrides; a `null` value removes a default binding. */
export function mergeKeymap(overrides?: KeymapOverrides): Keymap {
  const merged: Keymap = { ...defaultKeymap };
  for (const [key, action] of Object.entries(overrides ?? {})) {
    if (action === null) delete merged[key.toLowerCase()];
    else merged[key.toLowerCase()] = action;
  }
  return merged;
}

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** Browser and OS shortcuts (Ctrl/Cmd/Alt combinations) are never taken. */
export function resolveAction(event: KeyLike, keymap: Keymap): ViewerAction | undefined {
  if (event.ctrlKey || event.metaKey || event.altKey) return undefined;
  return keymap[event.key.toLowerCase()];
}

export const actionLabels: Record<ViewerAction, string> = {
  close: 'Close',
  togglePlay: 'Play / pause slideshow',
  left: 'Previous image (pan when zoomed)',
  right: 'Next image (pan when zoomed)',
  up: 'Pan up (when zoomed)',
  down: 'Pan down (when zoomed)',
  first: 'First image',
  last: 'Last image',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit to screen and reset',
  actual: 'Actual size (100%)',
  rotateLeft: 'Rotate left',
  rotateRight: 'Rotate right',
  fullscreen: 'Fullscreen',
  download: 'Download',
  info: 'Show or hide details',
  help: 'Show shortcuts',
};

const KEY_NAMES: Record<string, string> = {
  ' ': 'Space',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
  escape: 'Esc',
  home: 'Home',
  end: 'End',
};

export interface ShortcutRow {
  action: ViewerAction;
  label: string;
  keys: string[];
}

/** One row per action with every key bound to it, for the "?" help overlay. */
export function shortcutRows(keymap: Keymap): ShortcutRow[] {
  const byAction = new Map<ViewerAction, string[]>();
  for (const [key, action] of Object.entries(keymap)) {
    const name = KEY_NAMES[key] ?? key.toUpperCase();
    byAction.set(action, [...(byAction.get(action) ?? []), name]);
  }
  return [...byAction].map(([action, keys]) => ({ action, label: actionLabels[action], keys }));
}
