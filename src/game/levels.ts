// Per-segment level structure (Chip, 2026-12-28): several levels within
// each segment, changing it up throughout — not five new games.
import type { BlastArenaShape } from '../geo/host';
import { widthForLevel } from './engine';

export interface ClassicLevel { level: number; name: string; note: string }
const CLASSIC_NAMES = ['Warmup','Steady','Quickening','Crosscurrent','Squall','Gale','Breakers','Maelstrom','Tempest','Typhoon'];
export const CLASSIC_LEVELS: ClassicLevel[] = CLASSIC_NAMES.map((name, i) => ({
  level: i + 1, name,
  note: i === 0 ? `Classic pace · ${widthForLevel(1)} cols` : `Level ${i + 1} speed · ${widthForLevel(i + 1)} cols`,
}));

export interface BlastLevel { level: number; name: string; shape: BlastArenaShape; goalPlanes: number }
const BLAST_SHAPES: BlastArenaShape[] = ['cube','cylinder','pyramid'];
const BLAST_NAMES = ['First Volume','Helix','Ziggurat','Deep Cube','Twin Rings','High Terraces','Pressure Cube','Spiral','Peak','Overpressure','Vortex','Summit'];
export const BLAST_LEVELS: BlastLevel[] = BLAST_NAMES.map((name, i) => ({
  level: i + 1, name, shape: BLAST_SHAPES[i % 3],
  goalPlanes: Math.min(5, 1 + Math.floor(i / 3)),
}));

export interface TowerLevel { level: number; name: string; targetMeters: number; baseSize: number }
const TOWER_NAMES = ['First Beacon','Harbor Light','Signal Mast','Watchtower','Skyline','Spire','Lighthouse','Pinnacle','Cloud Pier','Zenith','Stratos','Apex'];
export const TOWER_LEVELS: TowerLevel[] = TOWER_NAMES.map((name, i) => ({
  level: i + 1, name,
  targetMeters: Number((4.2 + i * 1.2).toFixed(1)),
  baseSize: Math.max(5.2, 8.8 - i * 0.5),
}));

export interface GeoChallenge { id: number; title: string; objective: string; goalBodies?: number; goalMass?: number }
export const GEO_CHALLENGES: GeoChallenge[] = [
  { id: 1, title: 'First Stack', objective: 'Spawn 12 bodies in the sandbox', goalBodies: 12 },
  { id: 2, title: 'Ballast', objective: 'Reach 30 kg total mass (stone & steel help)', goalMass: 30 },
  { id: 3, title: 'Crowded Deck', objective: 'Spawn 20 bodies', goalBodies: 20 },
  { id: 4, title: 'Heavy Harbor', objective: 'Reach 60 kg total mass', goalMass: 60 },
  { id: 5, title: 'Block Party', objective: 'Spawn 28 bodies', goalBodies: 28 },
  { id: 6, title: 'Iron Tide', objective: 'Reach 110 kg total mass', goalMass: 110 },
  { id: 7, title: 'Avalanche', objective: 'Spawn 40 bodies', goalBodies: 40 },
  { id: 8, title: 'Leviathan', objective: 'Reach 180 kg total mass', goalMass: 180 },
];

export const clampLevel = (n: number, max: number) => Math.max(1, Math.min(max, Math.floor(n) || 1));
export const isUnlocked = (level: number, highest: number) => level <= Math.max(1, highest);
export function geoChallengeMet(c: GeoChallenge, bodies: number, totalMass: number): boolean {
  if (c.goalBodies !== undefined) return bodies >= c.goalBodies;
  if (c.goalMass !== undefined) return totalMass >= c.goalMass;
  return false;
}
