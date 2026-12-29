// Per-segment level structure (Chip, 2026-12-28): several levels within
// each segment, changing it up throughout — not five new games.
import type { BlastArenaShape, MaterialName } from '../geo/host';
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

// Material progression (Chip, 2026-12-28: "solid pieces at first, then
// get into the different materials we called out in the early
// versions"). The early GEOMETRIC material library
// (docs/design/GEOMETRIC-Product-Vision-Definition-Architecture.md §4.1)
// is Wood, Steel, Rubber, Glass, Stone, Ceramic, Composite, Energy.
// Composite is a configurable profile, not a distinct piece material,
// so the piece progression is the other seven, introduced one at a
// time after solid-color starter pieces (BLAST-DESIGN onboarding ramp:
// "Solid colors for now (readability first; real materials return
// later)").
export const MATERIAL_ORDER: MaterialName[] = ['wood', 'stone', 'rubber', 'steel', 'glass', 'ceramic', 'energy'];
export const MATERIAL_LABEL: Record<MaterialName, string> = {
  solid: 'Solid', wood: 'Wood', stone: 'Stone', rubber: 'Rubber',
  steel: 'Steel', glass: 'Glass', ceramic: 'Ceramic', energy: 'Energy',
};
export const MATERIAL_TRAIT: Record<MaterialName, string> = {
  solid: 'uniform starter pieces, one physics for all',
  wood: 'moderate friction, solid stacking',
  stone: 'heavy and rigid',
  rubber: 'high friction, strong rebound',
  steel: 'dense ballast, relatively slick',
  glass: 'slick and clear',
  ceramic: 'hard, glazed, slippery',
  energy: 'feather-light and glowing',
};
const SOLID_ONLY_POOL: MaterialName[] = ['solid'];
const FULL_SANDBOX_POOL: MaterialName[] = ['solid', ...MATERIAL_ORDER];
const LEVEL_POOL_CACHE = new Map<number, MaterialName[]>();
const GEO_POOL_CACHE = new Map<number, MaterialName[]>();

/** Blast/Tower levels 1-3 are solid pieces; each level from 4 adds one
 *  material (Wood L4 … Energy L10); 11-12 run the full library.
 *  Returns a stable cached array reference so React effects don't remount scenes. */
export function materialPoolForLevel(level: number): MaterialName[] {
  if (level <= 3) return SOLID_ONLY_POOL;
  const count = Math.min(MATERIAL_ORDER.length, level - 3);
  let cached = LEVEL_POOL_CACHE.get(count);
  if (!cached) {
    cached = MATERIAL_ORDER.slice(0, count);
    LEVEL_POOL_CACHE.set(count, cached);
  }
  return cached;
}
export function newMaterialForLevel(level: number): MaterialName | null {
  return level >= 4 && level <= 10 ? MATERIAL_ORDER[level - 4] : null;
}
export function materialNoteForLevel(level: number): string {
  if (level <= 3) return 'Solid pieces';
  const fresh = newMaterialForLevel(level);
  if (fresh) return `New material: ${MATERIAL_LABEL[fresh]} — ${MATERIAL_TRAIT[fresh]}`;
  return 'All materials';
}
/** Geo challenges ramp faster (mass goals need real density early);
 *  Free Play (null) is the full sandbox library. */
export function materialPoolForGeoChallenge(id: number | null): MaterialName[] {
  if (id === null) return FULL_SANDBOX_POOL;
  if (id <= 1) return SOLID_ONLY_POOL;
  const count = Math.min(MATERIAL_ORDER.length, id);
  let cached = GEO_POOL_CACHE.get(count);
  if (!cached) {
    cached = MATERIAL_ORDER.slice(0, count);
    GEO_POOL_CACHE.set(count, cached);
  }
  return cached;
}
export function newMaterialForGeoChallenge(id: number | null): MaterialName | null {
  if (id === null || id < 2 || id > 7) return null;
  return MATERIAL_ORDER[id - 1];
}
export function materialNoteForGeoChallenge(id: number | null): string {
  if (id === null) return 'All materials';
  if (id <= 1) return 'Solid pieces';
  const fresh = newMaterialForGeoChallenge(id);
  if (fresh) return `New material: ${MATERIAL_LABEL[fresh]} — ${MATERIAL_TRAIT[fresh]}`;
  return 'All materials';
}
/** Campaign 3D starts at stage 4; stages 4-6 solid, then one material
 *  per stage on the same curve as Blast/Tower levels. */
export function materialPoolForCampaignStage(stage: number): MaterialName[] {
  return materialPoolForLevel(Math.max(1, stage - 3));
}
export function materialNoteForCampaignStage(stage: number): string {
  return materialNoteForLevel(Math.max(1, stage - 3));
}
