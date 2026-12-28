import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  COLS,
  ROWS,
  MODES,
  emptyBoard,
  rotateMatrix,
  getBounds,
  spawnPiece,
  collides,
  getGhostY,
  getDropInterval,
  scoreForLines,
  pullFromBag,
  fullRows,
  clearRows,
  resizeBoard,
  computeGridDimensions,
  type ActivePiece,
  type Board,
  type ModeKey,
  type PieceDef,
} from '../game/engine';
import { SFX } from '../game/sound';
import { CLASSIC_LEVELS } from '../game/levels';
import { MUSIC } from '../game/music';
import { UnifiedControlDock } from './UnifiedControlDock';
import { KeyLegend } from './KeyLegend';
import {
  actionForKey,
  defaultBindings,
  normalizeKey,
  type BindingMap,
} from '../game/bindings';
import { useViewportLayout } from '../hooks/useViewportLayout';

export type GhostMode = 'outline' | 'solid' | 'off';

interface MiniPieceProps {
  def: PieceDef | null | undefined;
  cellSize?: number;
}

const MiniPiece: React.FC<MiniPieceProps> = ({ def, cellSize = 12 }) => {
  if (!def) return <div style={{ width: cellSize * 4, height: cellSize * 2.5 }} />;
  const { minR, maxR, minC, maxC } = getBounds(def.shape);
  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
        gridTemplateRows: `repeat(${rows}, ${cellSize}px)`,
        gap: '1.5px',
      }}
    >
      {Array.from({ length: rows }).map((_, r) =>
        Array.from({ length: cols }).map((_, c) => {
          const filled = def.shape[minR + r][minC + c];
          return (
            <div
              key={`${r}-${c}`}
              className={filled ? 'block-cell block-filled' : ''}
              style={{
                width: cellSize,
                height: cellSize,
                background: filled ? def.grad : 'transparent',
              }}
            />
          );
        }),
      )}
    </div>
  );
};

export interface CampaignFallingConfig {
  stage: number;
  title: string;
  subtitle: string;
  goalLines: number;
  modeKey: ModeKey;
  startLevel: number;
  onStageComplete: (score: number, lines: number) => void;
}

interface FallingBoardProps {
  modeKey: ModeKey;
  onModeChange?: (mode: ModeKey) => void;
  highScores: Record<ModeKey, number>;
  onRecordHighScore: (mode: ModeKey, score: number) => void;
  onUnlockAchievement: (id: string) => void;
  ghostMode: GhostMode;
  onCycleGhostMode: () => void;
  bindings?: BindingMap;
  campaign?: CampaignFallingConfig;
  startLevel?: number;
  highestStartLevel?: number;
  onStartLevelChange?: (level: number) => void;
  onLevelReached?: (level: number) => void;
}

export const FallingBoard: React.FC<FallingBoardProps> = ({
  modeKey,
  onModeChange,
  highScores,
  onRecordHighScore,
  onUnlockAchievement,
  ghostMode,
  onCycleGhostMode,
  bindings = defaultBindings(),
  campaign,
  startLevel = 1,
  highestStartLevel = 1,
  onStartLevelChange,
  onLevelReached,
}) => {
  const activeModeKey: ModeKey = campaign ? campaign.modeKey : modeKey;

  const [phase, setPhase] = useState<'menu' | 'playing' | 'paused' | 'gameover' | 'stage_clear'>(
    campaign ? 'playing' : 'menu',
  );
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [active, setActive] = useState<ActivePiece | null>(null);
  const [nextQueue, setNextQueue] = useState<PieceDef[]>([]);
  const [holdDef, setHoldDef] = useState<PieceDef | null>(null);
  const [canHold, setCanHold] = useState(true);
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(campaign?.startLevel ?? startLevel);
  useEffect(() => { MUSIC.setLevel(level); if (!campaign) onLevelReached?.(level); }, [level]); // eslint-disable-line react-hooks/exhaustive-deps
  const [clearingRows, setClearingRows] = useState<number[]>([]);
  const [boardPop, setBoardPop] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(true);
  const { isLandscape, isCompactHeight } = useViewportLayout();
  const stageRef = useRef<HTMLElement | null>(null);
  const [gridSize, setGridSize] = useState<{ cols: number; rows: number }>({
    cols: COLS,
    rows: ROWS,
  });

  const bagRef = useRef<PieceDef[]>([]);
  const gridSizeRef = useRef(gridSize);
  gridSizeRef.current = gridSize;
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockResetsRef = useRef(0);
  const touchRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startTime: number;
    moved: boolean;
  } | null>(null);

  const stateRef = useRef({
    phase,
    board,
    active,
    nextQueue,
    holdDef,
    canHold,
    score,
    lines,
    level,
    modeKey: activeModeKey,
    clearingRows,
    campaign,
  });

  stateRef.current = {
    phase,
    board,
    active,
    nextQueue,
    holdDef,
    canHold,
    score,
    lines,
    level,
    modeKey: activeModeKey,
    clearingRows,
    campaign,
  };

  const drawPiece = useCallback((mk: ModeKey) => {
    const { def, bag } = pullFromBag(bagRef.current, MODES[mk].pool);
    bagRef.current = bag;
    return def;
  }, []);

  const startGame = useCallback(
    (selectedMode: ModeKey = activeModeKey, initialLevel = campaign?.startLevel ?? startLevel) => {
      clearTimeout(lockTimerRef.current ?? undefined);
      lockTimerRef.current = null;
      lockResetsRef.current = 0;

      if (!campaign && onModeChange) {
        onModeChange(selectedMode);
      }
      bagRef.current = [];
      const first = drawPiece(selectedMode);
      const q = [drawPiece(selectedMode), drawPiece(selectedMode), drawPiece(selectedMode)];

      const { cols, rows } = gridSizeRef.current;
      setBoard(emptyBoard(cols, rows));
      setActive(spawnPiece(first, cols));
      setNextQueue(q);
      setHoldDef(null);
      setCanHold(true);
      setScore(0);
      setLines(0);
      setLevel(initialLevel);
      setClearingRows([]);
      setPhase('playing');
      SFX.uiClick();
    },
    [activeModeKey, campaign, drawPiece, onModeChange, startLevel],
  );

  // Dynamically measure center stage and resize the board grid so landscape
  // fills the entire available space with crisp square cells (no portrait column).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    let rafId = 0;
    let lastW = -1;
    let lastH = -1;

    const applyMeasure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w <= 0 || h <= 0) return;
      if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2) return;
      lastW = w;
      lastH = h;

      const { cols, rows } = computeGridDimensions(w, h, isLandscape, isCompactHeight);
      const prev = gridSizeRef.current;
      if (prev.cols === cols && prev.rows === rows) return;

      gridSizeRef.current = { cols, rows };
      setGridSize({ cols, rows });

      const { board: curBoard, active: curActive } = stateRef.current;
      const { board: nextBoard, dx, dy } = resizeBoard(curBoard, cols, rows);
      setBoard(nextBoard);
      if (curActive) {
        const pieceW = curActive.shape[0]?.length ?? 1;
        let nx = Math.max(0, Math.min(cols - pieceW, curActive.x + dx));
        let ny = curActive.y + dy;
        if (ny >= rows) ny = rows - 1;
        while (ny > -curActive.shape.length && collides(nextBoard, curActive.shape, nx, ny)) {
          ny -= 1;
        }
        if (collides(nextBoard, curActive.shape, nx, ny)) {
          const resp = spawnPiece(curActive.def, cols);
          setActive(collides(nextBoard, resp.shape, resp.x, resp.y) ? null : resp);
        } else {
          setActive({ ...curActive, x: nx, y: ny });
        }
      }
    };

    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        applyMeasure();
      });
    };

    applyMeasure();
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isLandscape, isCompactHeight]);

  // Auto-start when entering a campaign falling stage
  useEffect(() => {
    if (campaign) {
      startGame(campaign.modeKey, campaign.startLevel);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaign?.stage]);

  // Auto-pause on tab hide
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && stateRef.current.phase === 'playing') {
        setPhase('paused');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Track high score & score achievements
  useEffect(() => {
    if (score <= 0) return;
    if (!campaign) {
      onRecordHighScore(activeModeKey, score);
    }
    if (score >= 2500) onUnlockAchievement('score_2500');
    if (score >= 10000) onUnlockAchievement('score_10000');
  }, [score, activeModeKey, campaign, onRecordHighScore, onUnlockAchievement]);

  const resetLockTimerIfGrounded = useCallback((b: Board, piece: ActivePiece) => {
    if (collides(b, piece.shape, piece.x, piece.y + 1)) {
      if (lockTimerRef.current && lockResetsRef.current < 10) {
        clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
        lockResetsRef.current += 1;
      }
    }
  }, []);

  const lockPiece = useCallback(
    (pieceToLock: ActivePiece | null) => {
      const {
        board: curBoard,
        nextQueue: curQueue,
        modeKey: curMode,
        level: curLevel,
        lines: curLines,
        score: curScore,
        campaign: curCampaign,
      } = stateRef.current;

      if (!pieceToLock) return;
      clearTimeout(lockTimerRef.current ?? undefined);
      lockTimerRef.current = null;
      lockResetsRef.current = 0;

      const nextBoard = curBoard.map((row) => [...row]);
      let toppedOut = false;

      const boardRows = nextBoard.length;
      const boardCols = nextBoard[0]?.length ?? COLS;
      for (let r = 0; r < pieceToLock.shape.length; r++) {
        for (let c = 0; c < pieceToLock.shape[r].length; c++) {
          if (!pieceToLock.shape[r][c]) continue;
          const ny = pieceToLock.y + r;
          const nx = pieceToLock.x + c;
          if (ny < 0) {
            toppedOut = true;
          } else if (ny < boardRows && nx >= 0 && nx < boardCols) {
            nextBoard[ny][nx] = {
              grad: pieceToLock.def.grad,
              color: pieceToLock.def.color,
            };
          }
        }
      }

      if (toppedOut) {
        setBoard(nextBoard);
        setActive(null);
        setPhase('gameover');
        SFX.gameover();
        return;
      }

      const clearedRows = fullRows(nextBoard);

      const spawnNext = (boardAfter: Board) => {
        const curCols = boardAfter[0]?.length ?? gridSizeRef.current.cols;
        const [nextDef, ...rest] = curQueue;
        const replenished = [...rest, drawPiece(curMode)];
        const spawned = spawnPiece(nextDef, curCols);
        if (collides(boardAfter, spawned.shape, spawned.x, spawned.y)) {
          setBoard(boardAfter);
          setActive(null);
          setPhase('gameover');
          SFX.gameover();
          return;
        }
        setBoard(boardAfter);
        setActive(spawned);
        setNextQueue(replenished);
        setCanHold(true);
      };

      if (clearedRows.length > 0) {
        SFX.clear(clearedRows.length);
        setBoard(nextBoard);
        setActive(null);
        setClearingRows(clearedRows);
        setBoardPop(true);
        setTimeout(() => setBoardPop(false), 160);

        const count = clearedRows.length;
        const gained = Math.round(scoreForLines(count, curLevel) * Math.max(1, boardCols / COLS));
        const newScore = curScore + gained;
        const newLines = curLines + count;
        const newLevel = curCampaign
          ? curCampaign.startLevel + Math.floor(newLines / 5)
          : Math.floor(newLines / 10) + 1;

        setScore(newScore);
        setLines(newLines);
        setLevel(newLevel);

        onUnlockAchievement('first_clear');
        if (count >= 2) onUnlockAchievement('double_clear');
        if (count >= 3) onUnlockAchievement('triple_clear');
        if (count >= 4) onUnlockAchievement('tessera_clear');
        if (newLevel >= 5 && !curCampaign) onUnlockAchievement('level_5');
        if (curMode === 'expert' || curMode === 'master') {
          onUnlockAchievement('pentomino_pioneer');
        }

        setTimeout(() => {
          const filtered = clearRows(nextBoard, clearedRows);
          setClearingRows([]);
          if (curCampaign && newLines >= curCampaign.goalLines) {
            setBoard(filtered);
            setActive(null);
            setPhase('stage_clear');
            SFX.stageClear();
            curCampaign.onStageComplete(newScore, newLines);
            return;
          }
          spawnNext(filtered);
        }, 250);
      } else {
        SFX.lock();
        spawnNext(nextBoard);
      }
    },
    [drawPiece, onUnlockAchievement],
  );

  const movePiece = useCallback(
    (dx: number, dy: number, isSoftDrop = false) => {
      const { phase: p, board: b, active: act, clearingRows: cr } = stateRef.current;
      if (p !== 'playing' || !act || cr.length > 0) return false;
      if (!collides(b, act.shape, act.x + dx, act.y + dy)) {
        const moved = { ...act, x: act.x + dx, y: act.y + dy };
        setActive(moved);
        if (dx !== 0) {
          SFX.move();
          resetLockTimerIfGrounded(b, moved);
        }
        if (isSoftDrop) setScore((s) => s + 1);
        return true;
      }
      return false;
    },
    [resetLockTimerIfGrounded],
  );

  const rotatePiece = useCallback(
    (dir = 1) => {
      const { phase: p, board: b, active: act, clearingRows: cr } = stateRef.current;
      if (p !== 'playing' || !act || cr.length > 0) return;
      const rotated = rotateMatrix(act.shape, dir);
      const kicks = [
        [0, 0],
        [-1, 0],
        [1, 0],
        [-2, 0],
        [2, 0],
        [0, -1],
        [-1, -1],
        [1, -1],
      ];
      for (const [kx, ky] of kicks) {
        if (!collides(b, rotated, act.x + kx, act.y + ky)) {
          const nextP = { ...act, shape: rotated, x: act.x + kx, y: act.y + ky };
          setActive(nextP);
          SFX.rotate();
          resetLockTimerIfGrounded(b, nextP);
          return;
        }
      }
    },
    [resetLockTimerIfGrounded],
  );

  const hardDrop = useCallback(() => {
    const { phase: p, board: b, active: act, clearingRows: cr } = stateRef.current;
    if (p !== 'playing' || !act || cr.length > 0) return;
    const gy = getGhostY(b, act);
    const dist = gy - act.y;
    if (dist > 0) setScore((s) => s + dist * 2);
    SFX.drop();
    lockPiece({ ...act, y: gy });
  }, [lockPiece]);

  const holdPiece = useCallback(() => {
    const {
      phase: p,
      active: act,
      canHold: ch,
      holdDef: hd,
      nextQueue: q,
      modeKey: mk,
      clearingRows: cr,
    } = stateRef.current;
    if (p !== 'playing' || !act || !ch || cr.length > 0) return;
    clearTimeout(lockTimerRef.current ?? undefined);
    lockTimerRef.current = null;
    lockResetsRef.current = 0;
    SFX.hold();
    const curCols = stateRef.current.board[0]?.length ?? gridSizeRef.current.cols;
    if (!hd) {
      const [nextDef, ...rest] = q;
      setHoldDef(act.def);
      setActive(spawnPiece(nextDef, curCols));
      setNextQueue([...rest, drawPiece(mk)]);
    } else {
      setHoldDef(act.def);
      setActive(spawnPiece(hd, curCols));
    }
    setCanHold(false);
  }, [drawPiece]);

  // Gravity loop
  useEffect(() => {
    if (phase !== 'playing' || !active || clearingRows.length > 0) return;
    const interval = getDropInterval(level);
    const timer = setInterval(() => {
      const { board: b, active: act, phase: p, clearingRows: cr } = stateRef.current;
      if (p !== 'playing' || !act || cr.length > 0) return;
      if (!collides(b, act.shape, act.x, act.y + 1)) {
        setActive((prev) => (prev ? { ...prev, y: prev.y + 1 } : null));
        if (lockTimerRef.current) {
          clearTimeout(lockTimerRef.current);
          lockTimerRef.current = null;
        }
      } else if (!lockTimerRef.current) {
        lockTimerRef.current = setTimeout(() => {
          lockTimerRef.current = null;
          lockPiece(stateRef.current.active);
        }, 460);
      }
    }, interval);
    return () => clearInterval(timer);
  }, [phase, level, active, clearingRows.length, lockPiece]);

  useEffect(() => () => clearTimeout(lockTimerRef.current ?? undefined), []);

  // Keyboard controls with DAS/ARR auto-repeat
  useEffect(() => {
    const DAS_MS = 140;
    const ARR_MS = 35;
    const timers = new Map<
      string,
      { delay: ReturnType<typeof setTimeout> | null; repeat: ReturnType<typeof setInterval> | null }
    >();

    const stopRepeat = (action: string) => {
      const t = timers.get(action);
      if (t) {
        if (t.delay) clearTimeout(t.delay);
        if (t.repeat) clearInterval(t.repeat);
        timers.delete(action);
      }
    };

    const startRepeat = (action: string, fn: () => void) => {
      if (timers.has(action)) return;
      fn();
      const entry: {
        delay: ReturnType<typeof setTimeout> | null;
        repeat: ReturnType<typeof setInterval> | null;
      } = { delay: null, repeat: null };
      entry.delay = setTimeout(() => {
        entry.repeat = setInterval(fn, ARR_MS);
      }, DAS_MS);
      timers.set(action, entry);
    };

    const stopAll = () => {
      for (const a of [...timers.keys()]) stopRepeat(a);
    };

    const moveAction = (key: string): { action: string; fn: () => void } | null => {
      switch (actionForKey(bindings, 'falling', key)) {
        case 'falling.left':
          return { action: 'left', fn: () => movePiece(-1, 0) };
        case 'falling.right':
          return { action: 'right', fn: () => movePiece(1, 0) };
        case 'falling.down':
          return { action: 'down', fn: () => movePiece(0, 1, true) };
        default:
          return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const { phase: p } = stateRef.current;
      if (['arrowleft', 'arrowright', 'arrowdown', 'arrowup', 'space'].includes(normalizeKey(e.key))) {
        e.preventDefault();
      }
      const action = actionForKey(bindings, 'falling', e.key);
      if (action === 'falling.pause' || action === 'general.escape') {
        if (e.repeat) return;
        if (p === 'playing') setPhase('paused');
        else if (p === 'paused') setPhase('playing');
        return;
      }
      if (p !== 'playing') return;
      const move = moveAction(e.key);
      if (move) {
        if (move.action === 'left') stopRepeat('right');
        if (move.action === 'right') stopRepeat('left');
        startRepeat(move.action, move.fn);
      } else if (e.repeat) {
        return;
      } else if (action === 'falling.rotateCw') {
        rotatePiece(1);
      } else if (action === 'falling.rotateCcw') {
        rotatePiece(-1);
      } else if (action === 'falling.hardDrop') {
        hardDrop();
      } else if (action === 'falling.hold') {
        holdPiece();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const move = moveAction(e.key);
      if (move) stopRepeat(move.action);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', stopAll);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', stopAll);
      stopAll();
    };
  }, [movePiece, rotatePiece, hardDrop, holdPiece, bindings]);

  // Touch & swipe gestures
  const onTouchStart = (e: React.TouchEvent) => {
    if (phase !== 'playing' || !e.touches.length) return;
    const t = e.touches[0];
    touchRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      lastX: t.clientX,
      lastY: t.clientY,
      startTime: Date.now(),
      moved: false,
    };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (phase !== 'playing' || !touchRef.current || !e.touches.length) return;
    const t = e.touches[0];
    const dx = t.clientX - touchRef.current.lastX;
    const dy = t.clientY - touchRef.current.lastY;
    if (Math.abs(dx) >= 26) {
      movePiece(dx > 0 ? 1 : -1, 0);
      touchRef.current.lastX = t.clientX;
      touchRef.current.moved = true;
    }
    if (dy >= 28) {
      movePiece(0, 1, true);
      touchRef.current.lastY = t.clientY;
      touchRef.current.moved = true;
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (phase !== 'playing' || !touchRef.current) return;
    const dt = Date.now() - touchRef.current.startTime;
    const changed = e.changedTouches[0];
    const totalDy = changed ? changed.clientY - touchRef.current.startY : 0;
    const totalDx = changed ? changed.clientX - touchRef.current.startX : 0;
    if (dt < 220 && totalDy > 70 && Math.abs(totalDx) < 40) {
      hardDrop();
    } else if (!touchRef.current.moved && dt < 240) {
      rotatePiece(1);
    }
    touchRef.current = null;
  };

  const displayCells = useMemo(() => {
    const totalRows = board.length;
    const totalCols = board[0]?.length ?? COLS;
    const ghostY = active && ghostMode !== 'off' ? getGhostY(board, active) : null;
    const activeMap = new Set<string>();
    const ghostMap = new Set<string>();

    if (active) {
      for (let r = 0; r < active.shape.length; r++) {
        for (let c = 0; c < active.shape[r].length; c++) {
          if (!active.shape[r][c]) continue;
          const ay = active.y + r;
          const ax = active.x + c;
          if (ay >= 0 && ay < totalRows && ax >= 0 && ax < totalCols) {
            activeMap.add(`${ay},${ax}`);
          }
          if (ghostY !== null) {
            const gy = ghostY + r;
            if (gy >= 0 && gy < totalRows && ax >= 0 && ax < totalCols) {
              ghostMap.add(`${gy},${ax}`);
            }
          }
        }
      }
    }

    const cells: React.ReactNode[] = [];
    for (let r = 0; r < totalRows; r++) {
      const isClearing = clearingRows.includes(r);
      for (let c = 0; c < totalCols; c++) {
        const key = `${r},${c}`;
        const placed = board[r]?.[c] ?? null;
        if (activeMap.has(key)) {
          cells.push(
            <div
              key={key}
              className="block-cell block-filled"
              style={{ background: active!.def.grad }}
            />,
          );
        } else if (placed) {
          cells.push(
            <div
              key={key}
              className={`block-cell block-filled ${isClearing ? 'clearing-row' : ''}`}
              style={{ background: placed.grad }}
            />,
          );
        } else if (ghostMap.has(key)) {
          cells.push(
            <div
              key={key}
              className={`block-cell ${
                ghostMode === 'solid' ? 'block-ghost-solid' : 'block-ghost-outline'
              }`}
              style={ghostMode === 'solid' ? { background: active!.def.grad } : undefined}
            />,
          );
        } else {
          cells.push(<div key={key} className="block-cell" />);
        }
      }
    }
    return cells;
  }, [board, active, ghostMode, clearingRows]);

  const ghostLabel =
    ghostMode === 'outline' ? 'Outline' : ghostMode === 'solid' ? 'Solid' : 'Off';

  const activeCols = board[0]?.length ?? gridSize.cols;
  const activeRows = board.length || gridSize.rows;

  return (
    <div
      className={`flex flex-col w-full h-full min-h-0 ${
        isLandscape
          ? isCompactHeight
            ? 'px-1.5 py-1'
            : 'px-2 py-2'
          : 'px-3 py-2.5'
      }`}
    >
      {/* Mobile Portrait Unified HUD strip */}
      {!isLandscape && (
        <div className="flex flex-col gap-1.5 mb-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={holdPiece}
              className="surface-panel rounded-lg px-2.5 py-1.5 flex items-center gap-2 min-h-[38px]"
              title="Hold Piece (C)"
            >
              <span className="text-[11px] font-medium text-slate-400">Hold</span>
              <div className="flex items-center justify-center min-w-[28px] min-h-[20px]">
                <MiniPiece def={holdDef} cellSize={6} />
              </div>
            </button>

            <div className="flex items-center gap-3 text-xs">
              <div>
                <span className="text-slate-400 mr-1">{campaign ? 'Goal' : 'Lines'}</span>
                <span className="font-mono-num font-semibold text-emerald-300">
                  {campaign ? `${Math.min(lines, campaign.goalLines)}/${campaign.goalLines}` : lines}
                </span>
              </div>
              <div>
                <span className="font-mono-num font-bold text-amber-300">
                  {score.toLocaleString()}
                </span>
              </div>
              {phase === 'playing' && (
                <button
                  type="button"
                  onClick={() => setPhase('paused')}
                  className="btn-tactile rounded-lg px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-slate-200 whitespace-nowrap"
                >
                  Pause
                </button>
              )}
            </div>

            <div className="surface-panel rounded-lg px-2.5 py-1.5 flex items-center gap-2 min-h-[38px]">
              <span className="text-[11px] font-medium text-slate-400">Next</span>
              <MiniPiece def={nextQueue[0]} cellSize={6} />
            </div>
          </div>

          {campaign && (
            <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-200"
                style={{ width: `${Math.min(100, (lines / campaign.goalLines) * 100)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Main 3-column layout (desktop, tablet landscape, phone landscape) */}
      <div
        className={`flex-1 min-h-0 grid items-stretch ${
          isLandscape
            ? isCompactHeight
              ? 'grid-cols-[118px_1fr_126px] gap-1.5'
              : 'grid-cols-[142px_1fr_150px] lg:grid-cols-[164px_1fr_172px] gap-2 lg:gap-2.5'
            : 'grid-cols-1 gap-0'
        }`}
      >
        {/* Left Rail (Landscape only — not in DOM in portrait) */}
        {isLandscape && (
        <aside className="flex flex-col gap-2 min-h-0 overflow-y-auto">
          {campaign ? (
            <div
              className={`surface-panel rounded-xl ${
                isCompactHeight ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2'
              }`}
            >
              <div className="text-[10px] text-amber-400 font-semibold leading-tight truncate">
                Stage {campaign.stage}
              </div>
              {!isCompactHeight && (
                <h2 className="font-display text-sm font-bold text-white leading-tight truncate">
                  {campaign.title}
                </h2>
              )}
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-slate-400">Goal</span>
                  <span className="font-mono-num font-semibold text-emerald-300">
                    {Math.min(lines, campaign.goalLines)}/{campaign.goalLines}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-200"
                    style={{
                      width: `${Math.min(100, (lines / campaign.goalLines) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`surface-panel rounded-xl ${
                isCompactHeight ? 'p-1.5 space-y-1' : 'p-2.5 space-y-1.5'
              }`}
            >
              <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                {phase === 'menu' ? 'Best Scores' : 'Mode'}
              </div>
              {phase === 'menu' ? (
                <div className="space-y-1">
                  {Object.values(MODES).map((m) => (
                    <div
                      key={m.key}
                      className="flex items-center justify-between gap-1 rounded-lg border border-slate-800/80 bg-slate-900/40 px-2 py-1.5"
                    >
                      <span className="text-[11px] font-medium text-slate-300 truncate">
                        {isCompactHeight ? m.tileLabel : m.label}
                      </span>
                      <span className="font-mono-num text-[10px] text-amber-300 shrink-0">
                        {(highScores[m.key] || 0).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
              <div className={`grid gap-1 ${isCompactHeight ? 'grid-cols-3' : 'grid-cols-1'}`}>
                {Object.values(MODES).map((m) => {
                  const selected = m.key === activeModeKey;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => startGame(m.key)}
                      className={`rounded-lg transition-colors border flex items-center ${
                        isCompactHeight
                          ? 'justify-center py-1 px-0.5 text-[10px] font-semibold'
                          : 'w-full text-left px-2 py-1.5 justify-between gap-1'
                      } ${
                        selected
                          ? 'bg-sky-500/15 border-sky-400/50 text-white'
                          : 'bg-slate-900/40 border-slate-800/80 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {isCompactHeight ? (
                        <span>{m.tileLabel}</span>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold leading-tight truncate">
                              {m.label}
                            </div>
                            <div className="text-[9px] text-slate-400 leading-tight">
                              {m.tileLabel}
                            </div>
                          </div>
                          <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                            {(highScores[m.key] || 0).toLocaleString()}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              )}
            </div>
          )}

          {/* Hold Slot */}
          <div className={`surface-panel rounded-xl ${isCompactHeight ? 'p-1.5 space-y-1' : 'p-2.5 space-y-2'}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                Hold
              </span>
              <button
                type="button"
                onClick={onCycleGhostMode}
                className="text-[10px] text-sky-300/90 hover:text-white transition-colors whitespace-nowrap truncate"
              >
                {ghostLabel}
              </button>
            </div>
            <button
              type="button"
              onClick={holdPiece}
              disabled={!canHold || phase !== 'playing'}
              className={`w-full rounded-lg bg-slate-900/70 border border-slate-800/80 flex items-center justify-center disabled:opacity-45 hover:border-slate-700 transition-colors ${
                isCompactHeight ? 'h-10' : 'h-14 lg:h-16'
              }`}
            >
              <MiniPiece def={holdDef} cellSize={isCompactHeight ? 9 : 13} />
            </button>

            {phase === 'playing' && (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setPhase('paused')}
                className="btn-tactile flex-1 rounded-lg py-1.5 text-[11px] font-semibold text-slate-100 whitespace-nowrap"
              >
                Pause
              </button>
              <button
                type="button"
                onClick={() => startGame(activeModeKey)}
                className="btn-tactile flex-1 rounded-lg py-1.5 text-[11px] font-semibold text-slate-300 whitespace-nowrap"
              >
                Restart
              </button>
            </div>
            )}
          </div>

          {!isCompactHeight && <KeyLegend bindings={bindings} scope="falling" />}

          {/* Left-Thumb Touch Move Pad for Phones in Landscape */}
          {isCompactHeight && (
            <div className="surface-panel rounded-xl p-2 mt-auto">
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => movePiece(-1, 0)}
                  className="btn-tactile h-10 rounded-lg text-sm font-bold text-slate-100"
                  aria-label="Move Left"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => movePiece(0, 1, true)}
                  className="btn-tactile h-10 rounded-lg text-sm font-bold text-slate-100"
                  aria-label="Soft Drop"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => movePiece(1, 0)}
                  className="btn-tactile h-10 rounded-lg text-sm font-bold text-slate-100"
                  aria-label="Move Right"
                >
                  →
                </button>
              </div>
            </div>
          )}
        </aside>

        )}

        {/* Center Board */}
        <main
          ref={stageRef}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          className="relative flex items-center justify-center min-w-0 min-h-0 overflow-hidden"
          style={{ containerType: 'size' }}
        >
          <div
            className={`relative rounded-xl overflow-hidden border border-slate-700/70 shadow-2xl shadow-black/60 board-grid-bg ${
              boardPop ? 'board-pop' : ''
            }`}
            style={{
              width: `min(100cqw, calc(100cqh * ${activeCols} / ${activeRows}))`,
              height: `min(100cqh, calc(100cqw * ${activeRows} / ${activeCols}))`,
              maxWidth: '100%',
              maxHeight: '100%',
              backgroundColor: 'var(--bg-board)',
              display: 'grid',
              gridTemplateColumns: `repeat(${activeCols}, 1fr)`,
              gridTemplateRows: `repeat(${activeRows}, 1fr)`,
              gap: '1px',
              padding: '4px',
            }}
          >
            {displayCells}

            {/* Clean Start Overlay */}
            {phase === 'menu' && !campaign && (
              <div
                className={`absolute inset-0 bg-[#090d16]/94 flex flex-col items-center justify-center text-center z-20 overflow-y-auto ${
                  isCompactHeight ? 'p-3' : 'p-5'
                }`}
              >
                <div className="text-[11px] text-sky-400 font-medium mb-0.5">Grey Harbor Classic</div>
                <h1
                  className={`font-display font-extrabold tracking-tight text-white ${
                    isCompactHeight ? 'text-2xl mb-1' : 'text-3xl sm:text-4xl mb-2'
                  }`}
                >
                  Tessera
                </h1>
                {!isCompactHeight && (
                  <p className="text-xs sm:text-sm text-slate-400 mb-5 max-w-[340px] leading-relaxed">
                    Classic 4-tile tetrominoes and 12 pentominoes. Choose a tier to begin.
                  </p>
                )}

                <div
                  className={`w-full mb-3 ${
                    isLandscape && activeCols >= 16
                      ? 'max-w-[560px] grid grid-cols-3 gap-2'
                      : 'max-w-[300px] space-y-2'
                  }`}
                >
                  {Object.values(MODES).map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => startGame(m.key)}
                      className={`w-full btn-tactile rounded-xl flex ${
                        isLandscape && activeCols >= 16
                          ? 'flex-col items-center justify-center text-center px-2.5 py-2.5 gap-1'
                          : 'items-center justify-between text-left px-3.5 py-2.5'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold text-white">{m.label}</div>
                        {!isCompactHeight && (
                          <div className="text-[11px] text-slate-400">{m.subtitle}</div>
                        )}
                      </div>
                      <div
                        className={`font-mono-num ${
                          isLandscape && activeCols >= 16 ? 'text-center' : 'text-right'
                        }`}
                      >
                        <div className="text-xs font-semibold text-sky-300">{m.tileLabel}</div>
                        <div className="text-[11px] text-slate-400">
                          {(highScores[m.key] || 0).toLocaleString()}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
                <div className="w-full max-w-[560px]">
                  <div className="text-[11px] font-semibold tracking-wider uppercase text-slate-500 mb-1.5">
                    Start level — {CLASSIC_LEVELS[startLevel - 1]?.name}
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {CLASSIC_LEVELS.map((l) => {
                      const locked = l.level > highestStartLevel;
                      return (
                        <button key={l.level} type="button" disabled={locked}
                          title={locked ? `Reach level ${l.level} in play to unlock` : `${l.name} — ${l.note}`}
                          onClick={() => { SFX.uiClick(); onStartLevelChange?.(l.level); }}
                          className={`w-8 h-8 rounded-lg text-xs font-semibold border transition-colors ${startLevel === l.level ? 'bg-amber-400 text-slate-900 border-amber-300' : locked ? 'text-slate-600 border-slate-800 cursor-not-allowed' : 'text-slate-200 border-slate-700 hover:bg-slate-800'}`}>
                          {locked ? '🔒' : l.level}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Pause Overlay */}
            {phase === 'paused' && (
              <div className="absolute inset-0 bg-[#090d16]/90 flex flex-col items-center justify-center p-5 text-center z-20">
                <h2 className="font-display text-2xl font-bold text-white mb-1">Paused</h2>
                <p className="text-xs text-slate-400 mb-5">
                  {campaign ? `Stage ${campaign.stage} · ${campaign.title}` : `${MODES[activeModeKey].label} Mode`}
                </p>
                <div className="flex flex-col gap-2.5 w-44">
                  <button
                    type="button"
                    onClick={() => setPhase('playing')}
                    className="btn-primary rounded-xl py-2.5 text-xs font-bold whitespace-nowrap"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => startGame(activeModeKey)}
                    className="btn-tactile rounded-xl py-2.5 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Restart
                  </button>
                  {!campaign && (
                    <button
                      type="button"
                      onClick={() => setPhase('menu')}
                      className="btn-tactile rounded-xl py-2.5 text-xs font-semibold text-slate-300 whitespace-nowrap"
                    >
                      Change Mode
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Game Over Overlay */}
            {phase === 'gameover' && (
              <div className="absolute inset-0 bg-[#090d16]/92 flex flex-col items-center justify-center p-5 text-center z-20">
                <h2 className="font-display text-2xl font-bold text-rose-400 mb-1">Well Full</h2>
                <div className="text-xs text-slate-400 mb-4">
                  {campaign ? `Stage ${campaign.stage} · ${campaign.title}` : `${MODES[activeModeKey].label} Mode`}
                </div>
                <div className="w-full max-w-[220px] surface-panel rounded-xl p-3.5 mb-5 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Score</span>
                    <span className="font-mono-num font-bold text-white">
                      {score.toLocaleString()}
                    </span>
                  </div>
                  {!campaign && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Best</span>
                      <span className="font-mono-num font-bold text-amber-300">
                        {(highScores[activeModeKey] || 0).toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-400">Lines</span>
                    <span className="font-mono-num font-bold text-emerald-300">{lines}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Level</span>
                    <span className="font-mono-num font-bold text-sky-300">{level}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5 w-44">
                  <button
                    type="button"
                    onClick={() => startGame(activeModeKey)}
                    className="btn-primary rounded-xl py-2.5 text-xs font-bold whitespace-nowrap"
                  >
                    Play Again
                  </button>
                  {!campaign && (
                    <button
                      type="button"
                      onClick={() => setPhase('menu')}
                      className="btn-tactile rounded-xl py-2.5 text-xs font-semibold text-slate-300 whitespace-nowrap"
                    >
                      Mode Select
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Right Rail (Landscape only: Metrics + Next Queue + Action Anchor) */}
        {isLandscape && (
        <aside className="flex flex-col gap-2 min-h-0 overflow-y-auto">
          {/* Live Metrics */}
          <div className={`surface-panel rounded-xl ${isCompactHeight ? 'p-2 space-y-1' : 'p-2.5 space-y-2'}`}>
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">Score</span>
              <span className={`font-mono-num font-bold text-white truncate ${isCompactHeight ? 'text-sm' : 'text-lg'}`}>
                {score.toLocaleString()}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs border-t border-slate-800/80 pt-1.5">
              <div>
                <div className="text-[9px] text-slate-400 uppercase">Lvl</div>
                <div className="font-mono-num text-sm font-semibold text-sky-300">
                  {level}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-400 uppercase">Lines</div>
                <div className="font-mono-num text-sm font-semibold text-emerald-300">
                  {lines}
                </div>
              </div>
            </div>
          </div>

          {/* Next Queue */}
          <div className={`surface-panel rounded-xl flex flex-col items-center ${isCompactHeight ? 'p-1.5 gap-1' : 'p-2.5 gap-1.5'}`}>
            <div className="w-full flex items-center justify-between">
              <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                Next
              </span>
              {!isCompactHeight && <span className="text-[9px] text-slate-500">3</span>}
            </div>
            {(isCompactHeight ? [0, 1] : [0, 1, 2]).map((i) => (
              <div
                key={i}
                className={`w-full flex items-center justify-center rounded-lg bg-slate-900/50 border border-slate-800/60 ${
                  isCompactHeight ? 'h-9' : 'h-11 lg:h-12'
                } ${i === 0 ? '' : 'opacity-65'}`}
              >
                <MiniPiece def={nextQueue[i]} cellSize={isCompactHeight ? 8 : i === 0 ? 11 : 9} />
              </div>
            ))}
          </div>

          {/* Right-Thumb Rotate + Amber DROP Anchor (always visible in landscape!) */}
          <div className="flex flex-col gap-1.5 mt-auto">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => rotatePiece(1)}
                className={`flex-1 rounded-xl border-2 border-sky-400/75 bg-sky-500/18 hover:bg-sky-500/28 active:scale-95 text-sky-200 font-semibold text-xs touch-none ${
                  isCompactHeight ? 'h-10' : 'h-11'
                }`}
              >
                Rotate
              </button>
              <button
                type="button"
                onClick={hardDrop}
                className={`btn-primary flex-1 rounded-xl font-display font-extrabold tracking-wide uppercase text-xs lg:text-sm touch-none ${
                  isCompactHeight ? 'h-10' : 'h-11'
                }`}
              >
                Drop
              </button>
            </div>

          </div>
        </aside>
        )}
      </div>

      {/* Unified Adaptive Bottom Control Dock (Mobile Portrait only) */}
      {!isLandscape && (
        <footer className="mt-2 shrink-0">
          {showTouchPad ? (
            <UnifiedControlDock
              variant="falling"
              onMoveLeft={() => movePiece(-1, 0)}
              onMoveDown={() => movePiece(0, 1, true)}
              onMoveRight={() => movePiece(1, 0)}
              onRotate={() => rotatePiece(1)}
              onPrimary={hardDrop}
              hint="Swipe to move · Tap to rotate"
              onHide={() => setShowTouchPad(false)}
              hideLabel="Hide Pad"
            />
          ) : (
            <div className="flex items-center justify-between text-xs text-slate-400 px-1 py-1">
              <span>Swipe to move · Tap to rotate</span>
              <button
                type="button"
                onClick={() => setShowTouchPad(true)}
                className="btn-tactile rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-200"
              >
                Show Pad
              </button>
            </div>
          )}
        </footer>
      )}
    </div>
  );
};
