// Deterministic offline "Harbor Daily" challenge generator & logbook.
// Zero network calls, zero accounts, zero tracking (Grey Harbor law).

import type { BlastArenaShape } from '../geo/host';
import type { ModeKey } from './engine';

export const STORAGE_KEY_DAILY = 'tessera_gh_daily_v1';

export interface DailyEntry {
  classic?: { score: number; detail: string };
  blast?: { score: number; detail: string };
  tower?: { height: number; detail: string };
}

export type DailyLog = Record<string, DailyEntry>; // keyed by YYYY-MM-DD

export interface DailyChallenges {
  dateKey: string;
  seed: number;
  classic: {
    mode: ModeKey;
    startLevel: number;
    label: string;
  };
  blast: {
    shape: BlastArenaShape;
    goalPlanes: number;
    label: string;
  };
  tower: {
    targetMeters: number;
    baseSize: number;
    label: string;
  };
}

/** Local YYYY-MM-DD key so dailies reset at the player's own midnight. */
export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function hashDateSeed(dateKey: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyChallenges(dateKey = todayKey()): DailyChallenges {
  const seed = hashDateSeed(dateKey);
  const rng = mulberry32(seed);

  const modes: ModeKey[] = ['standard', 'expert', 'master'];
  const classicMode = modes[Math.floor(rng() * modes.length)];
  const classicStart = 1 + Math.floor(rng() * 4);
  const modeLabel =
    classicMode === 'expert' ? 'Expert' : classicMode === 'master' ? 'Master' : 'Standard';

  const shapes: BlastArenaShape[] = ['cube', 'cylinder', 'pyramid'];
  const blastShape = shapes[Math.floor(rng() * shapes.length)];
  const goalPlanes = 1 + Math.floor(rng() * 3);
  const unit = blastShape === 'cylinder' ? 'ring' : blastShape === 'pyramid' ? 'tier' : 'plane';

  const targetMeters = Number((4.2 + Math.floor(rng() * 5) * 1.2).toFixed(1));
  const baseSize = Number((5.8 + Math.floor(rng() * 5) * 0.6).toFixed(1));

  return {
    dateKey,
    seed,
    classic: {
      mode: classicMode,
      startLevel: classicStart,
      label: `${modeLabel} · Start L${classicStart}`,
    },
    blast: {
      shape: blastShape,
      goalPlanes,
      label: `${blastShape[0].toUpperCase()}${blastShape.slice(1)} · ${goalPlanes} ${unit}${goalPlanes === 1 ? '' : 's'}`,
    },
    tower: {
      targetMeters,
      baseSize,
      label: `${targetMeters.toFixed(1)} m on ${baseSize.toFixed(1)} m plinth`,
    },
  };
}

export function isDailyComplete(entry?: DailyEntry): boolean {
  return !!(entry?.classic && entry?.blast && entry?.tower);
}

export function dailyDoneCount(entry?: DailyEntry): number {
  if (!entry) return 0;
  return (entry.classic ? 1 : 0) + (entry.blast ? 1 : 0) + (entry.tower ? 1 : 0);
}

export function computeDailyStreak(log: DailyLog, today = todayKey()): number {
  const stepDay = (key: string, delta: number): string => {
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, d + delta);
    return todayKey(dt);
  };
  let cursor = dailyDoneCount(log[today]) > 0 ? today : stepDay(today, -1);
  let streak = 0;
  while (dailyDoneCount(log[cursor]) > 0) {
    streak += 1;
    cursor = stepDay(cursor, -1);
    if (streak > 3650) break;
  }
  return streak;
}

export function buildDailyShareCard(dateKey: string, entry?: DailyEntry): string {
  const c = entry?.classic ? `🟦 Classic: ${entry.classic.score.toLocaleString()} pts` : '⬜ Classic: —';
  const b = entry?.blast ? `🟨 Blast: ${entry.blast.score.toLocaleString()} pts` : '⬜ Blast: —';
  const t = entry?.tower ? `🟩 Tower: ${entry.tower.height.toFixed(1)} m` : '⬜ Tower: —';
  const done = dailyDoneCount(entry);
  return [`Tessera Harbor Daily · ${dateKey} (${done}/3)`, c, b, t].join('\n');
}
