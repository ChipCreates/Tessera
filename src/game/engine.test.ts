import { describe, expect, it } from 'vitest';
import {
  COLS, ROWS, TETROMINOES, PENTOMINOES, MODES,
  emptyBoard, rotateMatrix, getBounds, spawnPiece, collides, getGhostY,
  getDropInterval, scoreForLines, pullFromBag, fullRows, clearRows,
  type Board,
} from './engine';

const byName = (name: string) => TETROMINOES.find((p) => p.name === name)!;

describe('piece pools', () => {
  it('has 7 tetrominoes and 12 pentominoes', () => {
    expect(TETROMINOES).toHaveLength(7);
    expect(PENTOMINOES).toHaveLength(12);
    expect(MODES.master.pool).toHaveLength(19);
  });
  it('every piece has the right tile count', () => {
    for (const p of [...TETROMINOES, ...PENTOMINOES]) {
      const tiles = p.shape.flat().filter(Boolean).length;
      expect(tiles).toBe(p.tiles);
    }
  });
});

describe('rotateMatrix', () => {
  it('rotates clockwise and counter-clockwise back', () => {
    const t = byName('T').shape;
    const cw = rotateMatrix(t, 1);
    expect(cw).not.toEqual(t);
    expect(rotateMatrix(cw, -1)).toEqual(t);
    let m = t;
    for (let i = 0; i < 4; i++) m = rotateMatrix(m, 1);
    expect(m).toEqual(t);
  });
});

describe('collides / spawn / ghost', () => {
  it('spawns centered at the top without colliding on an empty board', () => {
    const board = emptyBoard();
    for (const def of MODES.master.pool) {
      const piece = spawnPiece(def);
      expect(collides(board, piece.shape, piece.x, piece.y)).toBe(false);
    }
  });
  it('collides with walls and floor', () => {
    const board = emptyBoard();
    const o = byName('O');
    expect(collides(board, o.shape, -1, 0)).toBe(true);
    expect(collides(board, o.shape, COLS - 1, 0)).toBe(true);
    expect(collides(board, o.shape, 0, ROWS - 1)).toBe(true);
    expect(collides(board, o.shape, 0, ROWS - 2)).toBe(false);
  });
  it('collides with settled cells but allows cells above the board', () => {
    const board = emptyBoard();
    board[ROWS - 1][0] = { grad: 'g', color: '#fff' };
    const o = byName('O');
    expect(collides(board, o.shape, 0, ROWS - 2)).toBe(true);
    expect(collides(board, o.shape, 0, -2)).toBe(false);
  });
  it('ghost Y rests on the floor / stack', () => {
    const board = emptyBoard();
    const o = spawnPiece(byName('O'));
    expect(getGhostY(board, o)).toBe(ROWS - 2);
    board[ROWS - 1][o.x] = { grad: 'g', color: '#fff' };
    expect(getGhostY(board, o)).toBe(ROWS - 3);
    expect(getGhostY(board, null)).toBe(0);
  });
  it('getBounds trims empty rows/cols', () => {
    expect(getBounds(byName('I').shape)).toEqual({ minR: 1, maxR: 1, minC: 0, maxC: 3 });
  });
});

describe('bag randomizer', () => {
  it('deals every piece once per bag cycle', () => {
    let bag = [...TETROMINOES];
    const dealt: string[] = [];
    for (let i = 0; i < 7; i++) {
      const drawn = pullFromBag(bag, TETROMINOES);
      dealt.push(drawn.def.id);
      bag = drawn.bag;
    }
    expect(new Set(dealt).size).toBe(7);
  });
  it('refills when the bag runs low', () => {
    const drawn = pullFromBag([TETROMINOES[0]], TETROMINOES);
    expect(drawn.def).toBe(TETROMINOES[0]);
    expect(drawn.bag.length).toBe(7); // 1 + 7 refill - 1 drawn
  });
});

describe('scoring and speed', () => {
  it('uses the 100/300/500/800/1200 ladder times level', () => {
    expect(scoreForLines(1, 1)).toBe(100);
    expect(scoreForLines(2, 1)).toBe(300);
    expect(scoreForLines(3, 2)).toBe(1000);
    expect(scoreForLines(4, 1)).toBe(800);
    expect(scoreForLines(5, 3)).toBe(3600);
  });
  it('drop interval shrinks with level and floors at 75ms', () => {
    expect(getDropInterval(1)).toBe(920);
    expect(getDropInterval(2)).toBeLessThan(getDropInterval(1));
    expect(getDropInterval(50)).toBe(75);
  });
});

describe('row clears', () => {
  const filledRow = (): Board[number] =>
    Array.from({ length: COLS }, () => ({ grad: 'g', color: '#fff' }));
  it('finds full rows only', () => {
    const board = emptyBoard();
    board[ROWS - 1] = filledRow();
    board[ROWS - 2][0] = { grad: 'g', color: '#fff' };
    expect(fullRows(board)).toEqual([ROWS - 1]);
  });
  it('clearRows removes rows and pads the top, preserving order', () => {
    const board = emptyBoard();
    board[ROWS - 1] = filledRow();
    board[ROWS - 2][3] = { grad: 'keep', color: '#abc' };
    const cleared = clearRows(board, [ROWS - 1]);
    expect(cleared).toHaveLength(ROWS);
    expect(cleared[ROWS - 1][3]?.grad).toBe('keep');
    expect(cleared[0].every((c) => c === null)).toBe(true);
    expect(fullRows(cleared)).toEqual([]);
  });
});

import {
  resizeBoard,
  computeGridDimensions,
  getCampaignStage,
  STORAGE_KEY_3D_RECORDS,
  DEFAULT_3D_RECORDS,
} from './engine';
import { blastCubeDimensions } from '../geo/host';

describe('landscape board fill (2026-12-28 merge)', () => {
  it('portrait keeps the classic 10x20 well', () => {
    expect(computeGridDimensions(390, 700, false, false)).toEqual({ cols: 10, rows: 20 });
    expect(computeGridDimensions(0, 0, true, false)).toEqual({ cols: 10, rows: 20 });
  });
  it('landscape fills width: 14 rows compact-height, 20 otherwise, max 36 cols', () => {
    const phone = computeGridDimensions(560, 330, true, true);
    expect(phone.rows).toBe(14);
    expect(phone.cols).toBeGreaterThan(10);
    expect(phone.cols).toBeLessThanOrEqual(36);
    const desktop = computeGridDimensions(1050, 820, true, false);
    expect(desktop.rows).toBe(20);
    expect(desktop.cols).toBeGreaterThan(10);
    expect(desktop.cols).toBeLessThanOrEqual(36);
    // Absurdly wide stage clamps at 36, never unbounded.
    expect(computeGridDimensions(10000, 400, true, true).cols).toBe(36);
    // Narrow landscape never shrinks below the classic 10.
    expect(computeGridDimensions(200, 400, true, false).cols).toBe(10);
  });
  it('resizeBoard re-centers columns and anchors rows at the floor', () => {
    const board = emptyBoard(10, 20);
    board[19][0] = { grad: 'g', color: '#fff' };
    board[19][9] = { grad: 'g', color: '#fff' };
    const grown = resizeBoard(board, 20, 14);
    expect(grown.dx).toBe(5);
    expect(grown.dy).toBe(-6);
    expect(grown.board).toHaveLength(14);
    expect(grown.board[13][5]?.grad).toBe('g');
    expect(grown.board[13][14]?.grad).toBe('g');
    const back = resizeBoard(grown.board, 10, 20);
    expect(back.board[19][0]?.grad).toBe('g');
    expect(back.board[19][9]?.grad).toBe('g');
    // Same size is a no-op.
    expect(resizeBoard(board, 10, 20).dx).toBe(0);
  });
});

describe('campaign stages (2026-12-28 merge)', () => {
  it('stages 1-3 are falling, 4 is Blast cube, 5 is Tower', () => {
    expect(getCampaignStage(1).kind).toBe('falling');
    expect(getCampaignStage(3).kind).toBe('falling');
    const s4 = getCampaignStage(4);
    expect(s4.kind).toBe('blast');
    expect(s4.arenaShape).toBe('cube');
    expect(getCampaignStage(5).kind).toBe('tower');
    expect(getCampaignStage(5).goalValue).toBe(4.2);
  });
  it('later Blast stages rotate cube/cylinder/pyramid; Tower targets rise', () => {
    expect(getCampaignStage(6).arenaShape).toBe('cylinder');
    expect(getCampaignStage(8).arenaShape).toBe('pyramid');
    expect(getCampaignStage(10).arenaShape).toBe('cube');
    expect(getCampaignStage(7).goalValue).toBeGreaterThan(getCampaignStage(5).goalValue);
    // Stage numbers clamp at 1.
    expect(getCampaignStage(0).stage).toBe(1);
  });
  it('3D records key/defaults are the Tessera_2 ones', () => {
    expect(STORAGE_KEY_3D_RECORDS).toBe('tessera_gh_3d_records_v1');
    expect(DEFAULT_3D_RECORDS.campaignHighestStage).toBe(1);
  });
});

describe('Blast cube dimensions by orientation (Chip, 2026-12-28)', () => {
  it('portrait is 8x8x8 with 64-cell planes', () => {
    expect(blastCubeDimensions(false)).toEqual({
      width: 8,
      depth: 8,
      layers: 8,
      planeCells: 64,
    });
  });
  it('landscape is 12x8x8 with 96-cell planes', () => {
    expect(blastCubeDimensions(true)).toEqual({
      width: 12,
      depth: 8,
      layers: 8,
      planeCells: 96,
    });
  });
});
