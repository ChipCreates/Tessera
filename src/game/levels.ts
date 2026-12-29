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

export interface GeoChallenge {
  id: number;
  title: string;
  objective: string;
  goalHeight?: number;
  goalMass?: number;
  maxBodies?: number;
  minMaterials?: number;
  minColumnMaterials?: number;
  requireBridge?: boolean;
}
export const GEO_CHALLENGES: GeoChallenge[] = [
  { id: 1, title: 'First Stack', objective: 'Stack settled blocks to at least 2.5 m height', goalHeight: 2.5 },
  { id: 2, title: 'Heavy Base', objective: 'Reach 35 kg mass with at least 2 different materials', goalMass: 35, minMaterials: 2 },
  { id: 3, title: 'Bridge Span', objective: 'Rest a Plank at y ≥ 1.0 m across two supporting blocks', requireBridge: true },
  { id: 4, title: 'Minimalist Spire', objective: 'Reach 4.0 m settled height using 6 blocks or fewer', goalHeight: 4.0, maxBodies: 6 },
  { id: 5, title: 'Material Trio', objective: 'Stack 3+ distinct materials in one column (≥ 2.5 m)', goalHeight: 2.5, minColumnMaterials: 3 },
  { id: 6, title: 'Counterweight', objective: 'Reach 5.0 m settled height with at least 60 kg mass', goalHeight: 5.0, goalMass: 60 },
  { id: 7, title: 'Precision Tower', objective: 'Reach 6.0 m settled height using 10 blocks or fewer', goalHeight: 6.0, maxBodies: 10 },
  { id: 8, title: 'Harbor Monument', objective: 'Reach 7.5 m settled height using at least 5 materials', goalHeight: 7.5, minMaterials: 5 },
];

export interface GeoChallengeMetrics {
  bodies: number;
  totalMass: number;
  settledHeight?: number;
  distinctMaterials?: number;
  maxColumnMaterials?: number;
  bridgeDetected?: boolean;
}

export const clampLevel = (n: number, max: number) => Math.max(1, Math.min(max, Math.floor(n) || 1));
export const isUnlocked = (level: number, highest: number) => level <= Math.max(1, highest);
export function geoChallengeMet(
  c: GeoChallenge,
  metrics: GeoChallengeMetrics,
): boolean {
  const height = metrics.settledHeight ?? 0;
  const materials = metrics.distinctMaterials ?? 0;
  const colMats = metrics.maxColumnMaterials ?? 0;
  if (c.goalHeight !== undefined && height < c.goalHeight) return false;
  if (c.goalMass !== undefined && metrics.totalMass < c.goalMass) return false;
  if (c.maxBodies !== undefined && metrics.bodies > c.maxBodies) return false;
  if (c.minMaterials !== undefined && materials < c.minMaterials) return false;
  if (c.minColumnMaterials !== undefined && colMats < c.minColumnMaterials) return false;
  if (c.requireBridge && !metrics.bridgeDetected) return false;
  return true;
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
  steel: 'Steel', brass: 'Brass', glass: 'Glass', crystal: 'Crystal',
  ceramic: 'Ceramic', energy: 'Energy',
};
export const MATERIAL_TRAIT: Record<MaterialName, string> = {
  solid: 'uniform starter pieces, one physics for all',
  wood: 'moderate friction, solid stacking',
  stone: 'heavy and rigid',
  rubber: 'high friction, strong rebound',
  steel: 'dense ballast, relatively slick',
  brass: 'warm antique ballast, resonant',
  glass: 'slick and clear',
  crystal: 'faceted jewel glass in assorted colors',
  ceramic: 'hard, glazed, slippery',
  energy: 'feather-light and glowing',
};
const SOLID_ONLY_POOL: MaterialName[] = ['solid'];
const FULL_SANDBOX_POOL: MaterialName[] = ['solid', ...MATERIAL_ORDER, 'brass', 'crystal'];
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
