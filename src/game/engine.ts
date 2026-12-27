// Tessera game engine: pieces, modes, and pure board logic.
// Extracted from Chip's original single-file implementation (2026-12-27
// packaging pass) so the Blast playground extension can share it.

export interface PieceDef {
  id: string;
  name: string;
  tiles: number;
  color: string;
  grad: string;
  shape: number[][];
}

export type ModeKey = "standard" | "expert" | "master";

export interface Mode {
  key: ModeKey;
  label: string;
  subtitle: string;
  pool: PieceDef[];
  badge: string;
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
}

export const COLS = 10;
export const ROWS = 20;
export const STORAGE_KEY_STATS = "tessera_gh_stats_v1";
export const STORAGE_KEY_ACHIEVEMENTS = "tessera_gh_achievements_v1";

// 4-tile Tetrominoes
export const TETROMINOES: PieceDef[] = [
  { id: "T4_I", name: "I", tiles: 4, color: "#38bdf8", grad: "linear-gradient(135deg,#7dd3fc 0%,#0284c7 100%)", shape: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  { id: "T4_O", name: "O", tiles: 4, color: "#facc15", grad: "linear-gradient(135deg,#fef08a 0%,#ca8a04 100%)", shape: [[1,1],[1,1]] },
  { id: "T4_T", name: "T", tiles: 4, color: "#a855f7", grad: "linear-gradient(135deg,#d8b4fe 0%,#7e22ce 100%)", shape: [[0,1,0],[1,1,1],[0,0,0]] },
  { id: "T4_S", name: "S", tiles: 4, color: "#34d399", grad: "linear-gradient(135deg,#6ee7b7 0%,#059669 100%)", shape: [[0,1,1],[1,1,0],[0,0,0]] },
  { id: "T4_Z", name: "Z", tiles: 4, color: "#fb7185", grad: "linear-gradient(135deg,#fda4af 0%,#e11d48 100%)", shape: [[1,1,0],[0,1,1],[0,0,0]] },
  { id: "T4_J", name: "J", tiles: 4, color: "#60a5fa", grad: "linear-gradient(135deg,#93c5fd 0%,#2563eb 100%)", shape: [[1,0,0],[1,1,1],[0,0,0]] },
  { id: "T4_L", name: "L", tiles: 4, color: "#fb923c", grad: "linear-gradient(135deg,#fdba74 0%,#ea580c 100%)", shape: [[0,0,1],[1,1,1],[0,0,0]] },
];

// All 12 standard 5-tile Pentominoes (F, I, L, N, P, T, U, V, W, X, Y, Z)
export const PENTOMINOES: PieceDef[] = [
  { id: "P5_F", name: "F", tiles: 5, color: "#f472b6", grad: "linear-gradient(135deg,#f9a8d4 0%,#db2777 100%)", shape: [[0,1,1],[1,1,0],[0,1,0]] },
  { id: "P5_I", name: "I5", tiles: 5, color: "#22d3ee", grad: "linear-gradient(135deg,#67e8f9 0%,#0891b2 100%)", shape: [[0,0,0,0,0],[0,0,0,0,0],[1,1,1,1,1],[0,0,0,0,0],[0,0,0,0,0]] },
  { id: "P5_L", name: "L5", tiles: 5, color: "#fb923c", grad: "linear-gradient(135deg,#fed7aa 0%,#c2410c 100%)", shape: [[1,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  { id: "P5_N", name: "N", tiles: 5, color: "#4ade80", grad: "linear-gradient(135deg,#86efac 0%,#15803d 100%)", shape: [[0,1,1,1],[1,1,0,0],[0,0,0,0],[0,0,0,0]] },
  { id: "P5_P", name: "P", tiles: 5, color: "#facc15", grad: "linear-gradient(135deg,#fef08a 0%,#a16207 100%)", shape: [[1,1,0],[1,1,0],[1,0,0]] },
  { id: "P5_T", name: "T5", tiles: 5, color: "#c084fc", grad: "linear-gradient(135deg,#e9d5ff 0%,#6b21a8 100%)", shape: [[1,1,1],[0,1,0],[0,1,0]] },
  { id: "P5_U", name: "U", tiles: 5, color: "#818cf8", grad: "linear-gradient(135deg,#a5b4fc 0%,#4338ca 100%)", shape: [[1,0,1],[1,1,1],[0,0,0]] },
  { id: "P5_V", name: "V", tiles: 5, color: "#38bdf8", grad: "linear-gradient(135deg,#7dd3fc 0%,#0369a1 100%)", shape: [[1,0,0],[1,0,0],[1,1,1]] },
  { id: "P5_W", name: "W", tiles: 5, color: "#2dd4bf", grad: "linear-gradient(135deg,#99f6e4 0%,#0f766e 100%)", shape: [[1,0,0],[1,1,0],[0,1,1]] },
  { id: "P5_X", name: "X", tiles: 5, color: "#fb7185", grad: "linear-gradient(135deg,#fecdd3 0%,#be123c 100%)", shape: [[0,1,0],[1,1,1],[0,1,0]] },
  { id: "P5_Y", name: "Y", tiles: 5, color: "#a3e635", grad: "linear-gradient(135deg,#d9f99d 0%,#4d7c0f 100%)", shape: [[0,1,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  { id: "P5_Z", name: "Z5", tiles: 5, color: "#f87171", grad: "linear-gradient(135deg,#fca5a5 0%,#b91c1c 100%)", shape: [[1,1,0],[0,1,0],[0,1,1]] },
];

export const MODES: Record<ModeKey, Mode> = {
  standard: { key: "standard", label: "Standard", subtitle: "4-Tile Tetrominoes", pool: TETROMINOES, badge: "4" },
  expert:   { key: "expert",   label: "Expert",   subtitle: "12 Pentominoes",     pool: PENTOMINOES, badge: "5" },
  master:   { key: "master",   label: "Master",   subtitle: "Mixed 4 & 5-Tile",   pool: [...TETROMINOES, ...PENTOMINOES], badge: "4+5" },
};

export const ACHIEVEMENTS_DEF = [
  { id: "first_clear",     title: "First Clear",       desc: "Clear your first line." },
  { id: "double_clear",    title: "Double",            desc: "Clear 2 lines at once." },
  { id: "triple_clear",    title: "Triple",            desc: "Clear 3 lines at once." },
  { id: "tessera_clear",   title: "Tessera!",          desc: "Clear 4 or more lines at once." },
  { id: "level_5",         title: "Level 5",           desc: "Reach Level 5." },
  { id: "pentomino_pioneer", title: "Pentomino Pioneer", desc: "Clear a line in Expert or Master mode." },
  { id: "score_2500",      title: "High Roller",       desc: "Reach a score of 2,500." },
  { id: "score_10000",     title: "Grandmaster",       desc: "Reach a score of 10,000." },
];
export const STORAGE_KEY_SETTINGS = "tessera_gh_settings_v1";

export const emptyBoard = (): Board => Array.from({ length: ROWS }, () => Array(COLS).fill(null));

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
        minR = Math.min(minR, r); maxR = Math.max(maxR, r);
        minC = Math.min(minC, c); maxC = Math.max(maxC, c);
      }
    }
  }
  return { minR, maxR, minC, maxC };
};

export const spawnPiece = (def: PieceDef): ActivePiece => {
  const shape = def.shape.map((row) => [...row]);
  const { minR } = getBounds(shape);
  const x = Math.floor((COLS - shape[0].length) / 2);
  const y = -minR;
  return { def, shape, x, y };
};

export const collides = (board: Board, shape: number[][], offsetX: number, offsetY: number): boolean => {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = offsetX + c;
      const ny = offsetY + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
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

/** Draw the next piece from the bag, refilling from the pool when low. */
export const pullFromBag = (
  bag: PieceDef[],
  pool: PieceDef[],
): { def: PieceDef; bag: PieceDef[] } => {
  let next = bag;
  if (next.length < 4) next = [...next, ...shuffle(pool)];
  const [def, ...rest] = next;
  return { def, bag: rest };
};

/** Rows that are completely filled. */
export const fullRows = (board: Board): number[] => {
  const rows: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    if (board[r].every((cell) => cell !== null)) rows.push(r);
  }
  return rows;
};

/** Remove the given rows and pad the top with empty rows. */
export const clearRows = (board: Board, rows: number[]): Board => {
  const filtered = board.filter((_, idx) => !rows.includes(idx));
  while (filtered.length < ROWS) filtered.unshift(Array(COLS).fill(null));
  return filtered;
};
