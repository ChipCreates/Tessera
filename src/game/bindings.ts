// Remappable key bindings — one map for Falling, Geo, and General actions.
// Defaults are exactly the keys the merged build shipped with, plus M (mute)
// and Esc (pause/close) added 2026-12-28. Falling and Geo are separate
// scopes (they never run at once, so they may share keys); General overlaps
// both, so its keys conflict with either scope.

export type BindingScope = 'falling' | 'geo' | 'general';

export interface BindingAction {
  id: string;
  scope: BindingScope;
  label: string;
  defaults: string[];
}

export const BINDING_ACTIONS: BindingAction[] = [
  // Falling (Classic + Campaign falling stages)
  { id: 'falling.left', scope: 'falling', label: 'Move left', defaults: ['arrowleft', 'a'] },
  { id: 'falling.right', scope: 'falling', label: 'Move right', defaults: ['arrowright', 'd'] },
  { id: 'falling.down', scope: 'falling', label: 'Soft drop', defaults: ['arrowdown', 's'] },
  { id: 'falling.rotateCw', scope: 'falling', label: 'Rotate clockwise', defaults: ['arrowup', 'w', 'x'] },
  { id: 'falling.rotateCcw', scope: 'falling', label: 'Rotate counter-clockwise', defaults: ['z'] },
  { id: 'falling.hardDrop', scope: 'falling', label: 'Hard drop', defaults: ['space'] },
  { id: 'falling.hold', scope: 'falling', label: 'Hold piece', defaults: ['c', 'shift'] },
  { id: 'falling.pause', scope: 'falling', label: 'Pause', defaults: ['p'] },
  // Geo (Blast / Tower / Cylinder / Playground)
  { id: 'geo.left', scope: 'geo', label: 'Nudge left', defaults: ['arrowleft', 'a'] },
  { id: 'geo.right', scope: 'geo', label: 'Nudge right', defaults: ['arrowright', 'd'] },
  { id: 'geo.forward', scope: 'geo', label: 'Nudge forward', defaults: ['arrowup', 'w'] },
  { id: 'geo.back', scope: 'geo', label: 'Nudge back', defaults: ['arrowdown', 's'] },
  { id: 'geo.rotateYaw', scope: 'geo', label: 'Rotate piece (yaw)', defaults: ['r'] },
  { id: 'geo.tip', scope: 'geo', label: 'Tip piece', defaults: ['t', 'f'] },
  { id: 'geo.orbitLeft', scope: 'geo', label: 'Orbit camera left', defaults: ['q'] },
  { id: 'geo.orbitRight', scope: 'geo', label: 'Orbit camera right', defaults: ['e'] },
  { id: 'geo.place', scope: 'geo', label: 'Place / drop piece', defaults: ['space', 'enter'] },
  { id: 'geo.tray1', scope: 'geo', label: 'Select tray piece 1', defaults: ['1'] },
  { id: 'geo.tray2', scope: 'geo', label: 'Select tray piece 2', defaults: ['2'] },
  { id: 'geo.tray3', scope: 'geo', label: 'Select tray piece 3', defaults: ['3'] },
  { id: 'geo.cycleTray', scope: 'geo', label: 'Cycle tray piece', defaults: ['tab'] },
  // General (everywhere)
  { id: 'general.mute', scope: 'general', label: 'Mute / unmute', defaults: ['m'] },
  { id: 'general.escape', scope: 'general', label: 'Pause / close', defaults: ['escape'] },
  { id: 'general.dock', scope: 'general', label: 'Toggle Geo control dock', defaults: ['h'] },
];

export type BindingMap = Record<string, string[]>;

export function defaultBindings(): BindingMap {
  const map: BindingMap = {};
  for (const a of BINDING_ACTIONS) map[a.id] = [...a.defaults];
  return map;
}

/** Normalize a KeyboardEvent.key (or stored value) to the stored form. */
export function normalizeKey(key: string): string {
  if (key === ' ' || key === 'Spacebar') return 'space';
  return key.toLowerCase();
}

const KEY_LABELS: Record<string, string> = {
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  arrowdown: '↓',
  space: 'Space',
  shift: 'Shift',
  escape: 'Esc',
  enter: 'Enter',
  tab: 'Tab',
  control: 'Ctrl',
  alt: 'Alt',
  meta: 'Meta',
  backspace: '⌫',
};

export function keyLabel(key: string): string {
  return KEY_LABELS[key] ?? (key.length === 1 ? key.toUpperCase() : key);
}

/** Merge a persisted (possibly partial/stale) map over the defaults. */
export function mergeBindings(saved: unknown): BindingMap {
  const map = defaultBindings();
  if (!saved || typeof saved !== 'object') return map;
  for (const a of BINDING_ACTIONS) {
    const v = (saved as Record<string, unknown>)[a.id];
    if (Array.isArray(v)) {
      const keys = v
        .filter((k): k is string => typeof k === 'string' && k.length > 0)
        .map(normalizeKey);
      if (keys.length > 0) map[a.id] = [...new Set(keys)];
    }
  }
  return map;
}

function scopesOverlap(a: BindingScope, b: BindingScope): boolean {
  return a === b || a === 'general' || b === 'general';
}

/**
 * If assigning `key` to `actionId` would collide with another action that
 * can be live at the same time, return that action; otherwise null.
 */
export function findConflict(
  bindings: BindingMap,
  actionId: string,
  key: string,
): BindingAction | null {
  const self = BINDING_ACTIONS.find((a) => a.id === actionId);
  if (!self) return null;
  const k = normalizeKey(key);
  for (const other of BINDING_ACTIONS) {
    if (other.id === actionId) continue;
    if (!scopesOverlap(self.scope, other.scope)) continue;
    if ((bindings[other.id] ?? []).includes(k)) return other;
  }
  return null;
}

/** Replace one key slot of an action. Returns the new map, or null on conflict. */
export function applyRemap(
  bindings: BindingMap,
  actionId: string,
  slot: number,
  key: string,
): BindingMap | null {
  const k = normalizeKey(key);
  if (findConflict(bindings, actionId, k)) return null;
  const current = bindings[actionId] ?? [];
  if (current.includes(k) && current[slot] !== k) return null; // already on this action
  const next = [...current];
  if (slot >= 0 && slot < next.length) next[slot] = k;
  else next.push(k);
  return { ...bindings, [actionId]: [...new Set(next)] };
}

/** Which action (in scope, or general) does this key trigger? */
export function actionForKey(
  bindings: BindingMap,
  scope: BindingScope,
  key: string,
): string | null {
  const k = normalizeKey(key);
  for (const a of BINDING_ACTIONS) {
    if (a.scope !== scope && a.scope !== 'general') continue;
    if ((bindings[a.id] ?? []).includes(k)) return a.id;
  }
  return null;
}

export function keysFor(bindings: BindingMap, actionId: string): string[] {
  return bindings[actionId] ?? [];
}

// Live singleton the imperative Geo scenes read at keypress time; App keeps
// it in sync with React state / persisted settings.
let liveBindings: BindingMap = defaultBindings();
export function setLiveBindings(bindings: BindingMap): void {
  liveBindings = bindings;
}
export function getLiveBindings(): BindingMap {
  return liveBindings;
}
