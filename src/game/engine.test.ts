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
