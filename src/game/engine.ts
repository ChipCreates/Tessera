// Tessera core engine: pieces, modes, pure board logic, Campaign stage
// definitions, and unified achievements across 2D Falling + 3D Blast & Tower.

export interface PieceDef {
  id: string;
  name: string;
  tiles: number;
  color: string;
  grad: string;
  shape: number[][];
}

export type ModeKey = 'standard' | 'expert' | 'master';
export type ClassicVariant = 'marathon' | 'sprint' | 'blitz';

export const SPRINT_GOAL_LINES = 40;
export const BLITZ_DURATION_MS = 120_000;

// Hierarchy (locked 2026-12-27, reaffirmed 2026-12-28): Classic and
// Campaign are the front door. Geo is the subordinate sandbox behind one
// door; Blast / Tower / playground live inside it, never as top-level peers.
export type AppSection = 'classic' | 'campaign' | 'blast' | 'tower' | 'geo';
export type GeoSection = 'blast' | 'tower' | 'sandbox';

export interface Mode {
  key: ModeKey;
  label: string;
  subtitle: string;
  pool: PieceDef[];
  tileLabel: string;
}

export interface Cell {
  grad: string;
  color: string;
}

export type Board = (Cell | null)[][];

export interface ActivePiece {
  def: PieceDef;
  shape: number[][];
  x: number;
  y: number;
  /** Orientation state: 0=spawn, 1=R, 2=180, 3=L (used for SRS kicks & T-Spins). */
  rot?: 0 | 1 | 2 | 3;
}

export interface ThreeDRecords {
  blastBestScore: number;
  blastTotalPlanes: number;
  towerBestHeight: number;
  campaignHighestStage: number;
  highestClassicLevel?: number;
  highestBlastLevel?: number;
  highestTowerLevel?: number;
  highestGeoChallenge?: number;
  sprintBestMs?: Partial<Record<ModeKey, number>>;
}

export const DEFAULT_3D_RECORDS: ThreeDRecords = {
  blastBestScore: 0,
  blastTotalPlanes: 0,
  towerBestHeight: 0,
  campaignHighestStage: 1,
  highestClassicLevel: 1,
  highestBlastLevel: 1,
  highestTowerLevel: 1,
  highestGeoChallenge: 0,
};

export type CampaignStageKind = 'falling' | 'blast' | 'tower';

export interface CampaignStage {
  stage: number;
  kind: CampaignStageKind;
  arenaShape?: 'cube' | 'cylinder' | 'pyramid';
  title: string;
  subtitle: string;
  briefing: string;
  tip: string;
  goalValue: number;
  goalUnit: string;
  fallingMode?: ModeKey;
  startLevel?: number;
}

/**
 * Coherent Tessera Campaign progression:
 * - Stages 1–3: Falling-block foundation (Tetrominoes -> faster -> Pentomino blend)
 * - Stage 4: Dimension Shift into 3D Blast (Cube: 8×8×24 portrait, 12×8×24 landscape)
 * - Stage 5: First 3D Tower (build to 4.2m and hold stability for 2s)
 * - Stage 6+: Rotating 3D arenas (Cylinder Ring -> Stepped Pyramid -> Cube) alternating with Tower 3D
 */
export function getCampaignStage(stage: number): CampaignStage {
  const s = Math.max(1, Math.floor(stage));
  if (s === 1) {
    return {
      stage: 1,
      kind: 'falling',
      title: 'Harbor Warmup',
      subtitle: '2D Falling · Tetrominoes',
      briefing: 'Clear 4 horizontal lines using classic 4-tile tetrominoes to establish your footing.',
      tip: 'Use Space for hard drops and C to hold a piece for later.',
      goalValue: 4,
      goalUnit: 'lines',
      fallingMode: 'standard',
      startLevel: 1,
    };
  }
  if (s === 2) {
    return {
      stage: 2,
      kind: 'falling',
      title: 'Rising Tide',
      subtitle: '2D Falling · Faster Pace',
      briefing: 'Gravity accelerates. Clear 6 lines cleanly before the well fills.',
      tip: 'Aim for doubles and triples to build score multipliers.',
      goalValue: 6,
      goalUnit: 'lines',
      fallingMode: 'standard',
      startLevel: 3,
    };
  }
  if (s === 3) {
    return {
      stage: 3,
      kind: 'falling',
      title: 'Pentomino Trial',
      subtitle: '2D Falling · 4 & 5-Tile Mix',
      briefing: 'Complex 5-tile pentominoes enter the bag. Clear 6 lines to unlock the 3D volume.',
      tip: 'Leave open lanes for longer I5 and Y pentominoes.',
      goalValue: 6,
      goalUnit: 'lines',
      fallingMode: 'master',
      startLevel: 3,
    };
  }
  if (s % 2 === 0) {
    const blastIndex = Math.floor((s - 4) / 2); // 0, 1, 2...
    const shapes: Array<'cube' | 'cylinder' | 'pyramid'> = ['cube', 'cylinder', 'pyramid'];
    const arenaShape = shapes[blastIndex % shapes.length];
    const goalPlanes =
      arenaShape === 'cylinder'
        ? Math.min(5, 2 + Math.floor(blastIndex / 2))
        : Math.min(5, 1 + Math.floor(blastIndex / 1.5));

    if (arenaShape === 'cylinder') {
      return {
        stage: s,
        kind: 'blast',
        arenaShape,
        title: `Helix Cylinder ${Math.floor(blastIndex / 3) + 1}`,
        subtitle: '3D Cylinder · Concentric Rings',
        briefing: `Fit curved wedge and arc segments into 3 concentric radial rings. Complete ${goalPlanes} full 12-sector ${goalPlanes === 1 ? 'ring' : 'rings'} to blast them clear.`,
        tip: 'Left/Right rotates around the ring; Up/Down steps inward or outward across rings.',
        goalValue: goalPlanes,
        goalUnit: goalPlanes === 1 ? 'ring' : 'rings',
      };
    }
    if (arenaShape === 'pyramid') {
      return {
        stage: s,
        kind: 'blast',
        arenaShape,
        title: `Stepped Pyramid ${Math.floor(blastIndex / 3) + 1}`,
        subtitle: '3D Ziggurat · Terraced Tiers',
        briefing: `Build across 4 tapering pyramid tiers from the 8×8 base up to the 2×2 peak. Clear ${goalPlanes} complete ${goalPlanes === 1 ? 'tier' : 'tiers'} to win.`,
        tip: 'Use stepped corner pieces and tip bars upright to finish upper terraces cleanly.',
        goalValue: goalPlanes,
        goalUnit: goalPlanes === 1 ? 'tier' : 'tiers',
      };
    }
    const isIntro = s === 4;
    return {
      stage: s,
      kind: 'blast',
      arenaShape: 'cube',
      title: isIntro ? 'Dimension Shift: Blast 3D' : `Volume Blast ${blastIndex + 1}`,
      subtitle: '3D Blast · Cube Volume',
      briefing: isIntro
        ? 'Step out of the flat well into the Blast cube — 8×8×24 in portrait, 12×8×24 in landscape. Drop polyominoes with gravity and fill an entire horizontal plane (64 or 96 cells) to blast it clear.'
        : `Pack the cube volume tightly (8×8×24 portrait, 12×8×24 landscape) and clear ${goalPlanes} complete horizontal ${goalPlanes === 1 ? 'plane' : 'planes'}. Every layer above drops into place after a blast.`,
      tip: 'Press R to spin flat, T to tip upright, and drag to orbit the camera.',
      goalValue: goalPlanes,
      goalUnit: goalPlanes === 1 ? 'plane' : 'planes',
    };
  }
  const towerIndex = Math.floor((s - 5) / 2); // 0, 1, 2...
  const targetMeters = Number((4.2 + towerIndex * 1.2).toFixed(1));
  return {
    stage: s,
    kind: 'tower',
    title: towerIndex === 0 ? 'First Beacon Tower' : `Skyline Spire ${towerIndex + 1}`,
    subtitle: '3D Tower · Physics Balance',
    briefing: `Stack real-physics blocks upward past the ${targetMeters.toFixed(1)} m beacon line and hold steady for 2 seconds.`,
    tip: 'Place heavy Steel and Stone low for ballast; stack lighter Wood and Rubber up high.',
    goalValue: targetMeters,
    goalUnit: 'm',
  };
}

export const COLS = 10;
/**
 * Base well height (Chip, 2026-12-28): the starting board presents as a
 * regular Tetris-style game in 9:16 portrait proportions. At 10 cols,
 * 9:16 => 10 * 16/9 ≈ 17.8 rows, so 18 rows with square cells
 * (10:18 ≈ 9:16.2). Height stays 18 as the well widens per level;
 * compact-height landscape still caps at 14 rows to fit rotated phones.
 */
export const ROWS = 18;

export const STORAGE_KEY_STATS = 'tessera_gh_stats_v1';
export const STORAGE_KEY_ACHIEVEMENTS = 'tessera_gh_achievements_v1';
export const STORAGE_KEY_SETTINGS = 'tessera_gh_settings_v1';
export const STORAGE_KEY_3D_RECORDS = 'tessera_gh_3d_records_v1';

// 4-tile Tetrominoes
export const TETROMINOES: PieceDef[] = [
  { id: 'T4_I', name: 'I', tiles: 4, color: '#38bdf8', grad: 'linear-gradient(135deg,#7dd3fc 0%,#0284c7 100%)', shape: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  { id: 'T4_O', name: 'O', tiles: 4, color: '#facc15', grad: 'linear-gradient(135deg,#fef08a 0%,#ca8a04 100%)', shape: [[1,1],[1,1]] },
  { id: 'T4_T', name: 'T', tiles: 4, color: '#a855f7', grad: 'linear-gradient(135deg,#d8b4fe 0%,#7e22ce 100%)', shape: [[0,1,0],[1,1,1],[0,0,0]] },
  { id: 'T4_S', name: 'S', tiles: 4, color: '#34d399', grad: 'linear-gradient(135deg,#6ee7b7 0%,#059669 100%)', shape: [[0,1,1],[1,1,0],[0,0,0]] },
  { id: 'T4_Z', name: 'Z', tiles: 4, color: '#fb7185', grad: 'linear-gradient(135deg,#fda4af 0%,#e11d48 100%)', shape: [[1,1,0],[0,1,1],[0,0,0]] },
  { id: 'T4_J', name: 'J', tiles: 4, color: '#60a5fa', grad: 'linear-gradient(135deg,#93c5fd 0%,#2563eb 100%)', shape: [[1,0,0],[1,1,1],[0,0,0]] },
  { id: 'T4_L', name: 'L', tiles: 4, color: '#fb923c', grad: 'linear-gradient(135deg,#fdba74 0%,#ea580c 100%)', shape: [[0,0,1],[1,1,1],[0,0,0]] },
];

// All 12 standard 5-tile Pentominoes (F, I, L, N, P, T, U, V, W, X, Y, Z)
export const PENTOMINOES: PieceDef[] = [
  { id: 'P5_F', name: 'F', tiles: 5, color: '#f472b6', grad: 'linear-gradient(135deg,#f9a8d4 0%,#db2777 100%)', shape: [[0,1,1],[1,1,0],[0,1,0]] },
  { id: 'P5_I', name: 'I5', tiles: 5, color: '#22d3ee', grad: 'linear-gradient(135deg,#67e8f9 0%,#0891b2 100%)', shape: [[0,0,0,0,0],[0,0,0,0,0],[1,1,1,1,1],[0,0,0,0,0],[0,0,0,0,0]] },
  { id: 'P5_L', name: 'L5', tiles: 5, color: '#fb923c', grad: 'linear-gradient(135deg,#fed7aa 0%,#c2410c 100%)', shape: [[1,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  { id: 'P5_N', name: 'N', tiles: 5, color: '#4ade80', grad: 'linear-gradient(135deg,#86efac 0%,#15803d 100%)', shape: [[0,1,1,1],[1,1,0,0],[0,0,0,0],[0,0,0,0]] },
  { id: 'P5_P', name: 'P', tiles: 5, color: '#facc15', grad: 'linear-gradient(135deg,#fef08a 0%,#a16207 100%)', shape: [[1,1,0],[1,1,0],[1,0,0]] },
  { id: 'P5_T', name: 'T5', tiles: 5, color: '#c084fc', grad: 'linear-gradient(135deg,#e9d5ff 0%,#6b21a8 100%)', shape: [[1,1,1],[0,1,0],[0,1,0]] },
  { id: 'P5_U', name: 'U', tiles: 5, color: '#818cf8', grad: 'linear-gradient(135deg,#a5b4fc 0%,#4338ca 100%)', shape: [[1,0,1],[1,1,1],[0,0,0]] },
  { id: 'P5_V', name: 'V', tiles: 5, color: '#38bdf8', grad: 'linear-gradient(135deg,#7dd3fc 0%,#0369a1 100%)', shape: [[1,0,0],[1,0,0],[1,1,1]] },
  { id: 'P5_W', name: 'W', tiles: 5, color: '#2dd4bf', grad: 'linear-gradient(135deg,#99f6e4 0%,#0f766e 100%)', shape: [[1,0,0],[1,1,0],[0,1,1]] },
  { id: 'P5_X', name: 'X', tiles: 5, color: '#fb7185', grad: 'linear-gradient(135deg,#fecdd3 0%,#be123c 100%)', shape: [[0,1,0],[1,1,1],[0,1,0]] },
  { id: 'P5_Y', name: 'Y', tiles: 5, color: '#a3e635', grad: 'linear-gradient(135deg,#d9f99d 0%,#4d7c0f 100%)', shape: [[0,1,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  { id: 'P5_Z', name: 'Z5', tiles: 5, color: '#f87171', grad: 'linear-gradient(135deg,#fca5a5 0%,#b91c1c 100%)', shape: [[1,1,0],[0,1,0],[0,1,1]] },
];

export const MODES: Record<ModeKey, Mode> = {
  standard: { key: 'standard', label: 'Standard', subtitle: '4-Tile Tetrominoes', pool: TETROMINOES, tileLabel: '4-tile' },
  expert:   { key: 'expert',   label: 'Expert',   subtitle: '12 Pentominoes',     pool: PENTOMINOES, tileLabel: '5-tile' },
  master:   { key: 'master',   label: 'Master',   subtitle: 'Mixed 4 & 5-Tile',   pool: [...TETROMINOES, ...PENTOMINOES], tileLabel: '4+5' },
};

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  category: 'Classic' | '3D & Campaign';
}

export const ACHIEVEMENTS_DEF: AchievementDef[] = [
  { id: 'first_clear',       title: 'First Clear',       desc: 'Clear your first horizontal line.',                category: 'Classic' },
  { id: 'double_clear',      title: 'Double',            desc: 'Clear 2 lines at once.',                           category: 'Classic' },
  { id: 'triple_clear',      title: 'Triple',            desc: 'Clear 3 lines at once.',                           category: 'Classic' },
  { id: 'tessera_clear',     title: 'Tessera!',          desc: 'Clear 4 or more lines at once.',                   category: 'Classic' },
  { id: 'level_5',           title: 'Level 5',           desc: 'Reach Level 5 in Classic play.',                   category: 'Classic' },
  { id: 'pentomino_pioneer', title: 'Pentomino Pioneer', desc: 'Clear a line in Expert or Master mode.',           category: 'Classic' },
  { id: 'score_2500',        title: 'High Roller',       desc: 'Reach a Classic score of 2,500.',                  category: 'Classic' },
  { id: 'score_10000',       title: 'Grandmaster',       desc: 'Reach a Classic score of 10,000.',                 category: 'Classic' },
  { id: 'plane_breaker',     title: 'Plane Breaker',     desc: 'Blast a full plane in Blast 3D (64 cells portrait, 96 landscape).',          category: '3D & Campaign' },
  { id: 'skyline_builder',   title: 'Skyline Builder',   desc: 'Stabilize a 4.0 m+ tower in Tower 3D.',            category: '3D & Campaign' },
  { id: 'dimension_shift',   title: 'Dimension Shift',   desc: 'Advance from 2D Falling into 3D Blast in Campaign.', category: '3D & Campaign' },
  { id: 'harbor_architect',  title: 'Harbor Architect',  desc: 'Reach Stage 6 in the Tessera Campaign.',           category: '3D & Campaign' },
];

export const emptyBoard = (cols = COLS, rows = ROWS): Board =>
  Array.from({ length: rows }, () => Array(cols).fill(null));

export const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const rotateMatrix = (matrix: number[][], dir = 1): number[][] => {
  const n = matrix.length;
  const res = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (dir === 1) res[c][n - 1 - r] = matrix[r][c];
      else res[n - 1 - c][r] = matrix[r][c];
    }
  }
  return res;
};

export const getBounds = (shape: number[][]) => {
  let minR = 99, maxR = -1, minC = 99, maxC = -1;
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c]) {
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
    }
  }
  return { minR, maxR, minC, maxC };
};

export const spawnPiece = (def: PieceDef, cols = COLS): ActivePiece => {
  const shape = def.shape.map((row) => [...row]);
  const { minR } = getBounds(shape);
  const x = Math.floor((cols - shape[0].length) / 2);
  const y = -minR;
  return { def, shape, x, y, rot: 0 };
};

// Official SRS kick tables converted to board coords (y increases downward).
const SRS_KICKS_JLSTZ: Record<string, Array<[number, number]>> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

const SRS_KICKS_I: Record<string, Array<[number, number]>> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

const PENTOMINO_KICKS: Array<[number, number]> = [
  [0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1], [0, 1],
];

export function getWallKicks(
  pieceId: string,
  fromRot: 0 | 1 | 2 | 3,
  toRot: 0 | 1 | 2 | 3,
): Array<[number, number]> {
  const key = `${fromRot}>${toRot}`;
  if (pieceId === 'T4_I') return SRS_KICKS_I[key] ?? [[0, 0]];
  if (pieceId.startsWith('T4_')) return SRS_KICKS_JLSTZ[key] ?? [[0, 0]];
  return PENTOMINO_KICKS;
}

export type TSpinKind = 'none' | 'mini' | 'full';

/** 3-corner T-Spin detection around the 3×3 T center (walls/floor count as filled). */
export function detectTSpin(
  board: Board,
  piece: ActivePiece,
  lastMoveWasRotate: boolean,
): TSpinKind {
  if (!lastMoveWasRotate || piece.def.id !== 'T4_T') return 'none';
  const rows = board.length;
  const cols = board[0]?.length ?? COLS;
  const cx = piece.x + 1;
  const cy = piece.y + 1;
  const filled = (x: number, y: number) =>
    x < 0 || x >= cols || y >= rows || (y >= 0 && board[y][x] !== null);
  const tl = filled(cx - 1, cy - 1);
  const tr = filled(cx + 1, cy - 1);
  const br = filled(cx + 1, cy + 1);
  const bl = filled(cx - 1, cy + 1);
  const count = (tl ? 1 : 0) + (tr ? 1 : 0) + (br ? 1 : 0) + (bl ? 1 : 0);
  if (count < 3) return 'none';
  const rot = piece.rot ?? 0;
  const frontFilled =
    rot === 0 ? tl && tr :
    rot === 1 ? tr && br :
    rot === 2 ? br && bl :
    bl && tl;
  return frontFilled ? 'full' : 'mini';
}

export interface ActionScoreResult {
  gained: number;
  label: string | null;
  isDifficult: boolean;
  nextCombo: number;
  nextB2b: boolean;
  perfectClear: boolean;
}

const TSPIN_FULL_TABLE = [400, 800, 1200, 1600];
const TSPIN_MINI_TABLE = [100, 200, 400, 800];

/** True when every cell on the board is empty (Perfect Clear / All Clear). */
export function isBoardEmpty(board: Board): boolean {
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[r].length; c++) {
      if (board[r][c] !== null) return false;
    }
  }
  return true;
}

/**
 * Adaptive lines required per level as the well widens:
 * 10 cols -> 10 lines (100 cells), 14 cols -> 8 lines, 20 cols -> 6 lines,
 * 24+ cols -> 5/4 lines floor so late widened levels keep crisp momentum.
 */
export function linesForLevel(cols: number): number {
  const safeCols = Math.max(COLS, Math.floor(cols) || COLS);
  return Math.max(4, Math.min(10, Math.round(100 / safeCols)));
}

/** Unified guideline scoring: base clear / T-Spin + B2B 1.5× + Combo + Perfect Clear + width multiplier. */
export function scoreForAction(opts: {
  linesCleared: number;
  level: number;
  tspin: TSpinKind;
  combo: number;
  b2b: boolean;
  boardCols: number;
  perfectClear?: boolean;
}): ActionScoreResult {
  const { linesCleared, level, tspin, combo, b2b, boardCols, perfectClear = false } = opts;
  const widthMult = Math.max(1, boardCols / COLS);
  const isDifficult = linesCleared >= 4 || (tspin !== 'none' && linesCleared > 0);
  let base = 0;
  let label: string | null = null;

  if (tspin === 'full') {
    base = (TSPIN_FULL_TABLE[Math.min(linesCleared, 3)] ?? 1600) * level;
    label = linesCleared === 0 ? 'T-SPIN' : linesCleared === 1 ? 'T-SPIN SINGLE' : linesCleared === 2 ? 'T-SPIN DOUBLE' : 'T-SPIN TRIPLE';
  } else if (tspin === 'mini') {
    base = (TSPIN_MINI_TABLE[Math.min(linesCleared, 3)] ?? 800) * level;
    label = linesCleared === 0 ? 'T-SPIN MINI' : 'T-SPIN MINI SINGLE';
  } else if (linesCleared > 0) {
    base = scoreForLines(linesCleared, level);
    if (linesCleared >= 4) label = linesCleared === 4 ? 'TESSERA!' : 'MEGA CLEAR!';
  }

  let nextB2b = b2b;
  if (linesCleared > 0) {
    if (isDifficult) {
      if (b2b) base = Math.round(base * 1.5);
      nextB2b = true;
    } else {
      nextB2b = false;
    }
  }

  const pcBonus = linesCleared > 0 && perfectClear ? 1800 * level : 0;
  if (pcBonus > 0) {
    label = label ? `PERFECT ${label}` : 'PERFECT CLEAR!';
  }

  const nextCombo = linesCleared > 0 ? combo + 1 : -1;
  const comboBonus = linesCleared > 0 && nextCombo >= 1 ? 50 * nextCombo * level : 0;
  const gained = Math.round((base + comboBonus + pcBonus) * widthMult);
  return { gained, label, isDifficult, nextCombo, nextB2b, perfectClear: pcBonus > 0 };
}

export const collides = (board: Board, shape: number[][], offsetX: number, offsetY: number): boolean => {
  const rows = board.length;
  const cols = board[0]?.length ?? COLS;
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = offsetX + c;
      const ny = offsetY + r;
      if (nx < 0 || nx >= cols || ny >= rows) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
};

export const getGhostY = (board: Board, piece: ActivePiece | null): number => {
  if (!piece) return 0;
  let y = piece.y;
  while (!collides(board, piece.shape, piece.x, y + 1)) {
    y++;
  }
  return y;
};

export const getDropInterval = (level: number): number => {
  return Math.max(75, Math.round(920 * Math.pow(0.84, level - 1)));
};

export const SCORE_TABLE = [0, 100, 300, 500, 800, 1200];

export const scoreForLines = (count: number, level: number): number =>
  (SCORE_TABLE[count] || 1200) * level;

export const pullFromBag = (
  bag: PieceDef[],
  pool: PieceDef[],
): { def: PieceDef; bag: PieceDef[] } => {
  let next = bag;
  if (next.length < 4) next = [...next, ...shuffle(pool)];
  const [def, ...rest] = next;
  return { def, bag: rest };
};

export const fullRows = (board: Board): number[] => {
  const rows: number[] = [];
  for (let r = 0; r < board.length; r++) {
    if (board[r].every((cell) => cell !== null)) rows.push(r);
  }
  return rows;
};

export const clearRows = (board: Board, rows: number[]): Board => {
  const totalRows = board.length;
  const totalCols = board[0]?.length ?? COLS;
  const filtered = board.filter((_, idx) => !rows.includes(idx));
  while (filtered.length < totalRows) filtered.unshift(Array(totalCols).fill(null));
  return filtered;
};

/**
 * Resize an existing board cleanly across orientation/viewport changes:
 * horizontally centers existing columns and anchors rows at the bottom so
 * stacked blocks stay grounded on the floor.
 */
export const resizeBoard = (
  board: Board,
  newCols: number,
  newRows: number,
): { board: Board; dx: number; dy: number } => {
  const oldRows = board.length;
  const oldCols = board[0]?.length ?? COLS;
  if (oldRows === newRows && oldCols === newCols) {
    return { board, dx: 0, dy: 0 };
  }
  const dx = Math.floor((newCols - oldCols) / 2);
  const dy = newRows - oldRows;
  const next = emptyBoard(newCols, newRows);

  for (let r = 0; r < oldRows; r++) {
    const nr = r + dy;
    if (nr < 0 || nr >= newRows) continue;
    for (let c = 0; c < oldCols; c++) {
      const nc = c + dx;
      if (nc < 0 || nc >= newCols) continue;
      next[nr][nc] = board[r][c];
    }
  }
  return { board: next, dx, dy };
};

/**
 * Gradual widening (Chip, 2026-12-28): Classic starts at the standard
 * portrait width (10 cols) even in landscape — wide rows took too long to
 * fill when the board filled the viewport from level 1. Each completed
 * level adds 2 columns (L1=10, L2=12, L3=14, …), capped at the
 * viewport-fill width for the current stage/orientation (landscape up to
 * 36; portrait fill is 10, so portrait stays 10). Campaign falling stages
 * use the same curve keyed to their level (stages 2–3 start at level 3,
 * i.e. 14 cols in landscape).
 */
export const COLS_PER_LEVEL = 2;
export const MAX_COLS = 36;

/** Uncapped-by-viewport board width for a level, saturating at MAX_COLS. */
export const widthForLevel = (level: number): number => {
  const lvl = Math.max(1, Math.floor(level) || 1);
  return Math.min(MAX_COLS, COLS + COLS_PER_LEVEL * (lvl - 1));
};

/** Actual board width: the level's width, capped at the fill width. */
export const effectiveColsForLevel = (level: number, fillCols: number): number =>
  Math.min(widthForLevel(level), Math.max(COLS, Math.floor(fillCols) || COLS));

/**
 * Compute the viewport-FILL grid dimensions for the available center stage:
 * the widest the board may grow at high levels. Portrait fill is the
 * classic 10×18 (9:16 presentation); landscape fill expands columns to
 * fill the space (max 36) at the same 18-row height.
 * The board's actual width is effectiveColsForLevel(level, fill.cols).
 */
export const computeGridDimensions = (
  containerW: number,
  containerH: number,
  isLandscape: boolean,
  isCompactHeight: boolean,
): { cols: number; rows: number } => {
  if (!isLandscape || containerW <= 0 || containerH <= 0) {
    return { cols: COLS, rows: ROWS };
  }
  const rows = isCompactHeight ? 14 : ROWS;
  const aspect = Math.max(containerW - 8, 1) / Math.max(containerH - 8, 1);
  const cols = Math.max(COLS, Math.min(MAX_COLS, Math.round(aspect * rows)));
  return { cols, rows };
};
