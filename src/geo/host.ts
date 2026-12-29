// Unified host contract between Tessera's React HUD/dock and the 3D scenes
// (Blast 3D, Tower 3D, and Geo Sandbox).

export type GeoMode = 'playground' | 'blast' | 'tower';

export type BlastArenaShape = 'cube' | 'cylinder' | 'pyramid';

export type InteractionMode = 'piece' | 'orbit';

export type MaterialName =
  | 'solid'
  | 'wood'
  | 'stone'
  | 'steel'
  | 'brass'
  | 'rubber'
  | 'glass'
  | 'crystal'
  | 'ceramic'
  | 'energy';

export type BlockKind = 'box' | 'cylinder' | 'sphere' | 'plank' | 'wedge' | 'lpiece' | 'beam' | 'riverrock';

export interface BlastTrayItem {
  name: string;
  label: string;
  cellCount: number;
  material: MaterialName;
  accentHex: string;
  used: boolean;
  /** Top-down XZ cells (deduplicated) for compact dock preview icons */
  footprint2d: Array<[number, number]>;
  isTall: boolean;
  /** Optional polar (ring, sector) cells for curved Cylinder Ring preview icons */
  polarCells?: Array<[number, number]>;
}

export interface BlastSnapshot {
  arenaShape: BlastArenaShape;
  /** Arena footprint/layers label, e.g. '12×8×24' (cube), for the HUD. */
  dimensionsLabel?: string;
  score: number;
  planes: number;
  goalPlanes: number;
  bestPlaneCells: number;
  /** Cells needed to complete a single plane/ring/tier */
  planeCapacity: number;
  /** Human label for clearing unit: 'Planes', 'Rings', or 'Tiers' */
  unitLabel: string;
  /** Live layer / ring / tier counts for HUD bars */
  layerCounts: number[];
  /** Capacity per bar (so pyramid tiers show accurate percentages per tier) */
  layerCapacities?: number[];
  /** Optional short label per bar (e.g. L1..L6, R1..R3, T1..T4) */
  layerLabels?: string[];
  tray: BlastTrayItem[];
  selected: number;
  won: boolean;
  over: boolean;
  xray?: boolean;
  buriedHoles?: number;
  nearCompleteLayer?: string;
  keystones?: number;
  keystoneActive?: boolean;
  holdItem?: BlastTrayItem | null;
  canHold?: boolean;
  lastBonus?: string | null;
}

export interface TowerTrayItem {
  shape: BlockKind;
  shapeLabel: string;
  material: MaterialName;
  densityHint: string;
}

export interface TowerSnapshot {
  height: number;
  target: number;
  best: number;
  holdProgress: number; // 0..1 stability lock meter
  tray: TowerTrayItem[];
  selected: number;
  won: boolean;
  fallen: number;
  maxFallen: number;
  over: boolean;
  sway?: number; // 0..1 live stability readout
  rerollsLeft?: number;
  endless?: boolean;
}

export interface PlaygroundSnapshot {
  bodies: number;
  totalMass: number;
  neon: boolean;
  settledHeight: number;
  distinctMaterials: number;
  maxColumnMaterials: number;
  bridgeDetected: boolean;
}

export interface GeoScene {
  run(): void;
  dispose(): void;
  resetCamera(): void;
}

export interface BlastCubeDimensions {
  /** Footprint width (x cells). */
  width: number;
  /** Footprint depth (z cells). */
  depth: number;
  /** Stacked layers (y cells). */
  layers: number;
  /** Cells in one full horizontal plane: width * depth. */
  planeCells: number;
}

/**
 * Blast cube dimensions by orientation (Chip, 2026-12-28 — supersedes the
 * locked 2026-12-22 8×8×6 volume; layers 6→8 was his call, then the
 * arenas were "awfull short" so height tripled 8→24, "Towering"):
 * portrait 8×8×24 (64-cell planes), landscape 12×8×24 (96-cell planes).
 * Pyramid (8×8 base, 4 tiers × 3 layers) and cylinder (12 high) tripled too.
 */
export function blastCubeDimensions(isLandscape: boolean): BlastCubeDimensions {
  const width = isLandscape ? 12 : 8;
  const depth = 8;
  const layers = 24;
  return { width, depth, layers, planeCells: width * depth };
}
