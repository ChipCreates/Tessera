import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storageBackend, storageGet, storageSet } from './storage';

describe('storage cache', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns fallback when key is missing', () => {
    expect(storageGet('missing_key_for_test', { count: 0 })).toEqual({ count: 0 });
  });

  it('round-trips JSON-serializable values through the cache', () => {
    const key = 'test_round_trip_v1';
    storageSet(key, { muted: true, volume: 0.4 });
    expect(storageGet(key, { muted: false, volume: 1 })).toEqual({ muted: true, volume: 0.4 });
  });

  it('reports localstorage as default backend before initStorage()', () => {
    expect(storageBackend()).toBe('localstorage');
  });

  it('overwrites existing key cleanly and ignores duplicate writes', () => {
    const key = 'test_overwrite_v1';
    storageSet(key, 10);
    storageSet(key, 10);
    storageSet(key, 25);
    expect(storageGet(key, 0)).toBe(25);
  });
});
