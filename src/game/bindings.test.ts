import { describe, expect, it } from 'vitest';
import {
  actionForKey,
  applyRemap,
  defaultBindings,
  findConflict,
  keyLabel,
  mergeBindings,
  normalizeKey,
} from './bindings';

describe('key bindings', () => {
  it('defaults match the shipped keys plus M/Esc', () => {
    const b = defaultBindings();
    expect(b['falling.left']).toEqual(['arrowleft', 'a']);
    expect(b['falling.rotateCw']).toEqual(['arrowup', 'w', 'x']);
    expect(b['falling.hardDrop']).toEqual(['space']);
    expect(b['falling.hold']).toEqual(['c', 'shift']);
    expect(b['geo.place']).toEqual(['space', 'enter']);
    expect(b['geo.tip']).toEqual(['t', 'f']);
    expect(b['general.mute']).toEqual(['m']);
    expect(b['general.escape']).toEqual(['escape']);
    expect(b['general.dock']).toEqual(['h']);
  });

  it('normalizes event keys', () => {
    expect(normalizeKey(' ')).toBe('space');
    expect(normalizeKey('A')).toBe('a');
    expect(normalizeKey('ArrowLeft')).toBe('arrowleft');
    expect(normalizeKey('Shift')).toBe('shift');
    expect(keyLabel('arrowleft')).toBe('←');
    expect(keyLabel('space')).toBe('Space');
    expect(keyLabel('q')).toBe('Q');
  });

  it('falling and geo may share keys, general may not', () => {
    const b = defaultBindings();
    // 'a' is falling.left and geo.left — separate scopes, no conflict when
    // re-assigning within geo.
    expect(findConflict(b, 'geo.left', 'a')?.id).toBeUndefined();
    // 'm' is general.mute — conflicts with a falling remap.
    expect(findConflict(b, 'falling.hold', 'm')?.id).toBe('general.mute');
    // Same-scope conflict.
    expect(findConflict(b, 'falling.hold', 'z')?.id).toBe('falling.rotateCcw');
  });

  it('applyRemap replaces a slot and blocks conflicts', () => {
    const b = defaultBindings();
    const next = applyRemap(b, 'falling.hold', 0, 'v');
    expect(next?.['falling.hold']).toEqual(['v', 'shift']);
    expect(applyRemap(b, 'falling.hold', 0, 'z')).toBeNull();
    expect(applyRemap(b, 'falling.hold', 0, 'shift')).toBeNull(); // dup on same action
    // Original map untouched.
    expect(b['falling.hold']).toEqual(['c', 'shift']);
  });

  it('mergeBindings overlays saved values and ignores junk', () => {
    const merged = mergeBindings({
      'falling.hold': ['V'],
      'geo.place': [],
      'bogus.action': ['q'],
      'falling.left': 'nope',
    });
    expect(merged['falling.hold']).toEqual(['v']);
    expect(merged['geo.place']).toEqual(['space', 'enter']);
    expect(merged['falling.left']).toEqual(['arrowleft', 'a']);
    expect(mergeBindings(null)['general.mute']).toEqual(['m']);
  });

  it('actionForKey resolves scope plus general', () => {
    const b = defaultBindings();
    expect(actionForKey(b, 'falling', ' ')).toBe('falling.hardDrop');
    expect(actionForKey(b, 'geo', ' ')).toBe('geo.place');
    expect(actionForKey(b, 'geo', 'M')).toBe('general.mute');
    expect(actionForKey(b, 'falling', 'r')).toBeNull();
  });
});
