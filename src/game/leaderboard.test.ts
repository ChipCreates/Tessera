import { describe, expect, it } from 'vitest';
import {
  MAX_LEADERBOARD_ENTRIES,
  STORAGE_KEY_LEADERBOARD,
  STORAGE_KEY_PLAYER_NAME,
  addLeaderboardEntry,
  entriesForCategory,
  formatLeaderboardScore,
  qualifiesForLeaderboard,
  rankForScore,
  sanitizePlayerName,
  type LeaderboardEntry,
} from './leaderboard';
import { KNOWN_STORAGE_KEYS } from './storage';

describe('leaderboard', () => {
  it('sanitizes player names cleanly', () => {
    expect(sanitizePlayerName('   Chip   Creates   ')).toBe('Chip Creates');
    expect(sanitizePlayerName('')).toBe('Player');
    expect(sanitizePlayerName('A'.repeat(30))).toHaveLength(16);
  });

  it('rejects non-positive scores and qualifies scores in top 10', () => {
    expect(qualifiesForLeaderboard([], 'classic-standard', 0)).toBe(false);
    expect(qualifiesForLeaderboard([], 'classic-standard', -50)).toBe(false);
    expect(qualifiesForLeaderboard([], 'classic-standard', 100)).toBe(true);
  });

  it('sorts descending, caps at 10 per category, and tracks rank', () => {
    let list: LeaderboardEntry[] = [];
    for (let i = 1; i <= 12; i++) {
      list = addLeaderboardEntry(list, {
        category: 'classic-standard',
        name: `P${i}`,
        score: i * 100,
        detail: `L${i}`,
      });
    }
    const cat = entriesForCategory(list, 'classic-standard');
    expect(cat).toHaveLength(MAX_LEADERBOARD_ENTRIES);
    expect(cat[0].score).toBe(1200);
    expect(cat[9].score).toBe(300);
    expect(qualifiesForLeaderboard(list, 'classic-standard', 250)).toBe(false);
    expect(qualifiesForLeaderboard(list, 'classic-standard', 350)).toBe(true);
    expect(rankForScore(list, 'classic-standard', 1500)).toBe(1);
    expect(rankForScore(list, 'classic-standard', 1150)).toBe(2);
  });

  it('formats Tower heights in meters and other scores as integers', () => {
    expect(formatLeaderboardScore(6.42, 'tower')).toBe('6.4 m');
    expect(formatLeaderboardScore(12500, 'blast')).toBe('12,500');
  });

  it('registers leaderboard and player name keys for localStorage fallback hydration', () => {
    expect(KNOWN_STORAGE_KEYS).toContain(STORAGE_KEY_LEADERBOARD);
    expect(KNOWN_STORAGE_KEYS).toContain(STORAGE_KEY_PLAYER_NAME);
  });
});
