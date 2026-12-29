// Local SQLite-backed high scores / leaderboard (no external servers, Grey Harbor law).

export const STORAGE_KEY_LEADERBOARD = 'tessera_gh_leaderboard_v1';
export const STORAGE_KEY_PLAYER_NAME = 'tessera_gh_player_name_v1';
export const MAX_LEADERBOARD_ENTRIES = 10;

export type LeaderboardCategory =
  | 'classic-standard'
  | 'classic-expert'
  | 'classic-master'
  | 'blast'
  | 'tower';

export interface LeaderboardEntry {
  id: string;
  category: LeaderboardCategory;
  name: string;
  /** Points for Classic/Blast; height in meters for Tower. */
  score: number;
  detail: string;
  date: string;
}

export const LEADERBOARD_CATEGORIES: Array<{
  key: LeaderboardCategory;
  label: string;
  shortLabel: string;
  unit: 'pts' | 'm';
}> = [
  { key: 'classic-standard', label: 'Classic · Standard', shortLabel: 'Standard', unit: 'pts' },
  { key: 'classic-expert', label: 'Classic · Expert', shortLabel: 'Expert', unit: 'pts' },
  { key: 'classic-master', label: 'Classic · Master', shortLabel: 'Master', unit: 'pts' },
  { key: 'blast', label: 'Blast 3D', shortLabel: 'Blast', unit: 'pts' },
  { key: 'tower', label: 'Tower 3D', shortLabel: 'Tower', unit: 'm' },
];

export function sanitizePlayerName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 16);
  return cleaned || 'Player';
}

export function entriesForCategory(
  entries: LeaderboardEntry[],
  category: LeaderboardCategory,
): LeaderboardEntry[] {
  return entries
    .filter((e) => e.category === category)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_LEADERBOARD_ENTRIES);
}

export function rankForScore(
  entries: LeaderboardEntry[],
  category: LeaderboardCategory,
  score: number,
): number {
  const list = entriesForCategory(entries, category);
  let rank = 1;
  for (const e of list) {
    if (score > e.score) break;
    rank++;
  }
  return rank;
}

export function qualifiesForLeaderboard(
  entries: LeaderboardEntry[],
  category: LeaderboardCategory,
  score: number,
): boolean {
  if (!Number.isFinite(score) || score <= 0) return false;
  const list = entriesForCategory(entries, category);
  if (list.length < MAX_LEADERBOARD_ENTRIES) return true;
  return score > list[list.length - 1].score;
}

export function addLeaderboardEntry(
  entries: LeaderboardEntry[],
  newEntry: Omit<LeaderboardEntry, 'id' | 'date'> & { id?: string; date?: string },
): LeaderboardEntry[] {
  const entry: LeaderboardEntry = {
    id: newEntry.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category: newEntry.category,
    name: sanitizePlayerName(newEntry.name),
    score: newEntry.score,
    detail: newEntry.detail,
    date: newEntry.date ?? new Date().toISOString().slice(0, 10),
  };

  const others = entries.filter((e) => e.category !== entry.category);
  const updatedCat = entriesForCategory([...entries, entry], entry.category);
  return [...others, ...updatedCat];
}

export function formatLeaderboardScore(
  score: number,
  category: LeaderboardCategory,
): string {
  if (category === 'tower') return `${score.toFixed(1)} m`;
  return Math.round(score).toLocaleString();
}
