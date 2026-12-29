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
  getWallKicks,
  detectTSpin,
  scoreForAction,
  pullFromBag,
  fullRows,
  clearRows,
  resizeBoard,
  computeGridDimensions,
  effectiveColsForLevel,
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

/** How long the walls take to slide outward on a level-up widening. */
const WIDEN_MS = 800;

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
  dasMs?: number;
  arrMs?: number;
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
  dasMs = 140,
  arrMs = 35,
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
  // Measured center-stage px size, for explicit board width/height so the
  // widening can CSS-transition the outer box (walls slide out).
  const [stageSize, setStageSize] = useState<{ w: number; h: number } | null>(null);
  // True while the level-up widening animation runs: gravity + input pause.
  const [widening, setWidening] = useState(false);
  // True while the board box should transition its width (level-up widening
  // or start-level chip preview); off for rotation/resize so those snap.
  const [animatingWidth, setAnimatingWidth] = useState(false);
  const [levelBanner, setLevelBanner] = useState<{
    level: number;
    cols: number;
    widened: boolean;
    key: number;
  } | null>(null);

  const bagRef = useRef<PieceDef[]>([]);
  const gridSizeRef = useRef(gridSize);
  gridSizeRef.current = gridSize;
  // Viewport-fill dimensions: the cap the level width grows toward.
  const fillRef = useRef<{ cols: number; rows: number }>({ cols: COLS, rows: ROWS });
  // Level whose width the board should show: the selected start level in
  // the menu (chip preview), the live level in play.
  const levelForWidthRef = useRef(level);
  levelForWidthRef.current = phase === 'menu' && !campaign ? startLevel : level;
  const gameStartLevelRef = useRef(campaign?.startLevel ?? startLevel);
  const widenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockResetsRef = useRef(0);
  const lastMoveWasRotateRef = useRef(false);
  const comboRef = useRef(-1);
  const b2bRef = useRef(false);
  const calloutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [callout, setCallout] = useState<{ title: string; sub?: string; key: number } | null>(null);
  const showCallout = useCallback((title: string, sub?: string) => {
    setCallout({ title, sub, key: Date.now() });
    if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
    calloutTimerRef.current = setTimeout(() => setCallout(null), 1400);
  }, []);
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
    widening,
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
    widening,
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

      // Start at this level's width (start-level chips included), capped
      // at the viewport fill for the current orientation.
      gameStartLevelRef.current = initialLevel;
      if (widenTimerRef.current) clearTimeout(widenTimerRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      setWidening(false);
      setAnimatingWidth(false);
      setLevelBanner(null);
      setCallout(null);
      comboRef.current = -1;
      b2bRef.current = false;
      lastMoveWasRotateRef.current = false;
      const rows = fillRef.current.rows;
      const cols = effectiveColsForLevel(initialLevel, fillRef.current.cols);
      gridSizeRef.current = { cols, rows };
      setGridSize({ cols, rows });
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

  // Resize the live board to new grid dimensions, re-centering the stack
  // and shifting the falling piece with it (no piece loss on widening).
  const applyGridSize = useCallback((cols: number, rows: number) => {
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
  }, []);

  // Dynamically measure the center stage. The fill dimensions are the cap;
  // the board's actual width is the current level's width capped at fill
  // (Chip, 2026-12-28: start at 10 cols, widen +2 per level). Rotation /
  // resize recompute fill and re-center via applyGridSize, snapping (no
  // width transition) so the board tracks the viewport.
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
      setStageSize({ w, h });

      const fill = computeGridDimensions(w, h, isLandscape, isCompactHeight);
      fillRef.current = fill;
      const cols = effectiveColsForLevel(levelForWidthRef.current, fill.cols);
      applyGridSize(cols, fill.rows);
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
  }, [isLandscape, isCompactHeight, applyGridSize]);

  // Menu start-level chips preview that level's width: picking a chip
  // animates the (covered) board wider/narrower behind the menu, and the
  // game then starts at exactly that width.
  useEffect(() => {
    if (campaign || phase !== 'menu') return;
    const cols = effectiveColsForLevel(startLevel, fillRef.current.cols);
    if (cols === gridSizeRef.current.cols) return;
    setAnimatingWidth(true);
    applyGridSize(cols, fillRef.current.rows);
    const timer = setTimeout(() => setAnimatingWidth(false), WIDEN_MS + 60);
    return () => clearTimeout(timer);
  }, [campaign, phase, startLevel, applyGridSize]);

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
      const tspin = detectTSpin(curBoard, pieceToLock, lastMoveWasRotateRef.current);
      lastMoveWasRotateRef.current = false;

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
        const wasB2b = b2bRef.current;
        const res = scoreForAction({
          linesCleared: count,
          level: curLevel,
          tspin,
          combo: comboRef.current,
          b2b: wasB2b,
          boardCols,
        });
        comboRef.current = res.nextCombo;
        b2bRef.current = res.nextB2b;
        const newScore = curScore + res.gained;
        const newLines = curLines + count;
        const newLevel = curCampaign
          ? curCampaign.startLevel + Math.floor(newLines / 5)
          : gameStartLevelRef.current + Math.floor(newLines / 10);

        if (res.label || res.nextCombo >= 1) {
          const title = res.label ?? `COMBO ×${res.nextCombo + 1}`;
          const parts: string[] = [];
          if (wasB2b && res.isDifficult) parts.push('BACK-TO-BACK');
          if (res.label && res.nextCombo >= 1) parts.push(`COMBO ×${res.nextCombo + 1}`);
          showCallout(title, parts.length > 0 ? parts.join(' · ') : undefined);
        }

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
          if (newLevel > curLevel) {
            // Level up: widen the well by the curve (+2 cols, capped at
            // the viewport fill). The stack re-centers via resizeBoard,
            // the next piece spawns on the widened board, and falling +
            // input pause while the walls slide out. At the cap (or in
            // portrait, fill=10) there is no widening to animate, so play
            // continues under the banner without the pause.
            const targetCols = effectiveColsForLevel(newLevel, fillRef.current.cols);
            const curCols = filtered[0]?.length ?? COLS;
            const widened = targetCols > curCols;
            const boardAfter = widened
              ? resizeBoard(filtered, targetCols, filtered.length).board
              : filtered;
            if (widened) {
              gridSizeRef.current = { cols: targetCols, rows: filtered.length };
              setGridSize({ cols: targetCols, rows: filtered.length });
              setAnimatingWidth(true);
              setWidening(true);
            }
            SFX.levelUp();
            setLevelBanner({ level: newLevel, cols: targetCols, widened, key: Date.now() });
            if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
            bannerTimerRef.current = setTimeout(() => setLevelBanner(null), 1500);
            spawnNext(boardAfter);
            if (widened) {
              const reduced =
                typeof window !== 'undefined' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
              if (widenTimerRef.current) clearTimeout(widenTimerRef.current);
              widenTimerRef.current = setTimeout(
                () => {
                  setWidening(false);
                  setAnimatingWidth(false);
                },
                reduced ? 60 : WIDEN_MS,
              );
            }
            return;
          }
          spawnNext(filtered);
        }, 250);
      } else {
        comboRef.current = -1;
        if (tspin !== 'none') {
          const res = scoreForAction({
            linesCleared: 0,
            level: curLevel,
            tspin,
            combo: -1,
            b2b: b2bRef.current,
            boardCols,
          });
          setScore(curScore + res.gained);
          if (res.label) showCallout(res.label);
        }
        SFX.lock();
        spawnNext(nextBoard);
      }
    },
    [drawPiece, onUnlockAchievement, showCallout],
  );

  const movePiece = useCallback(
    (dx: number, dy: number, isSoftDrop = false) => {
      const { phase: p, board: b, active: act, clearingRows: cr, widening: wd } = stateRef.current;
      if (p !== 'playing' || !act || cr.length > 0 || wd) return false;
      if (!collides(b, act.shape, act.x + dx, act.y + dy)) {
        lastMoveWasRotateRef.current = false;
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
      const { phase: p, board: b, active: act, clearingRows: cr, widening: wd } = stateRef.current;
      if (p !== 'playing' || !act || cr.length > 0 || wd) return;
      const rotated = rotateMatrix(act.shape, dir);
      const fromRot = (act.rot ?? 0) as 0 | 1 | 2 | 3;
      const toRot = (((fromRot + (dir >= 0 ? 1 : 3)) % 4) as 0 | 1 | 2 | 3);
      const kicks = getWallKicks(act.def.id, fromRot, toRot);
      for (const [kx, ky] of kicks) {
        if (!collides(b, rotated, act.x + kx, act.y + ky)) {
          lastMoveWasRotateRef.current = true;
          const nextP = { ...act, shape: rotated, x: act.x + kx, y: act.y + ky, rot: toRot };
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
    const { phase: p, board: b, active: act, clearingRows: cr, widening: wd } = stateRef.current;
    if (p !== 'playing' || !act || cr.length > 0 || wd) return;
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
      widening: wd,
    } = stateRef.current;
    if (p !== 'playing' || !act || !ch || cr.length > 0 || wd) return;
    clearTimeout(lockTimerRef.current ?? undefined);
    lockTimerRef.current = null;
    lockResetsRef.current = 0;
    lastMoveWasRotateRef.current = false;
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

  // Gravity loop — depend on hasActive (boolean), not the active piece
  // object, so horizontal moves, soft drops, and rotations never reset the
  // gravity interval back to zero.
  const hasActive = active !== null;
  useEffect(() => {
    if (phase !== 'playing' || !hasActive || clearingRows.length > 0 || widening) return;
    const interval = getDropInterval(level);
    const timer = setInterval(() => {
      const { board: b, active: act, phase: p, clearingRows: cr, widening: wd } = stateRef.current;
      if (p !== 'playing' || !act || cr.length > 0 || wd) return;
      if (!collides(b, act.shape, act.x, act.y + 1)) {
        lastMoveWasRotateRef.current = false;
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
  }, [phase, level, hasActive, clearingRows.length, widening, lockPiece]);

  useEffect(
    () => () => {
      clearTimeout(lockTimerRef.current ?? undefined);
      if (widenTimerRef.current) clearTimeout(widenTimerRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
    },
    [],
  );

  // Keyboard controls with user-tunable DAS/ARR auto-repeat
  useEffect(() => {
    const DAS_MS = Math.max(60, Math.min(240, dasMs));
    const ARR_MS = Math.max(12, Math.min(80, arrMs));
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
  }, [movePiece, rotatePiece, hardDrop, holdPiece, bindings, dasMs, arrMs]);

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
    const isLocking =
      phase === 'playing' &&
      active !== null &&
      clearingRows.length === 0 &&
      collides(board, active.shape, active.x, active.y + 1);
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
              className={`block-cell block-filled ${isLocking ? 'block-locking' : ''}`}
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
  }, [board, active, ghostMode, clearingRows, phase]);

  const ghostLabel =
    ghostMode === 'outline' ? 'Outline' : ghostMode === 'solid' ? 'Solid' : 'Off';

  const activeCols = board[0]?.length ?? gridSize.cols;
  const activeRows = board.length || gridSize.rows;
  // Explicit px box (square cells) so a widening can transition the outer
  // width while the inner grid, already at the new column count and
  // centered, is revealed by the sliding walls — no cell squash, and the
  // re-centered stack stays put. Falls back to container units pre-measure.
  const boardW = stageSize
    ? Math.min(stageSize.w, (stageSize.h * activeCols) / activeRows)
    : null;
  const boardH = stageSize
    ? Math.min(stageSize.h, (stageSize.w * activeRows) / activeCols)
    : null;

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
            data-board-cols={activeCols}
            data-board-rows={activeRows}
            data-widening={widening || undefined}
            className={`relative rounded-xl overflow-hidden border border-slate-700/70 shadow-2xl shadow-black/60 ${
              boardPop ? 'board-pop' : ''
            } ${widening ? 'board-widening' : ''}`}
            style={{
              width: boardW ?? `min(100cqw, calc(100cqh * ${activeCols} / ${activeRows}))`,
              height: boardH ?? `min(100cqh, calc(100cqw * ${activeRows} / ${activeCols}))`,
              maxWidth: '100%',
              maxHeight: '100%',
              backgroundColor: 'var(--bg-board)',
              transition: animatingWidth
                ? `width ${WIDEN_MS}ms cubic-bezier(0.16, 1, 0.3, 1), height ${WIDEN_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`
                : 'none',
            }}
          >
            <div
              className="board-grid-bg"
              style={{
                position: 'absolute',
                top: 0,
                left: '50%',
                height: '100%',
                aspectRatio: `${activeCols} / ${activeRows}`,
                transform: 'translateX(-50%)',
                display: 'grid',
                gridTemplateColumns: `repeat(${activeCols}, 1fr)`,
                gridTemplateRows: `repeat(${activeRows}, 1fr)`,
                gap: '1px',
                padding: '4px',
                backgroundSize: `${100 / activeCols}% ${100 / activeRows}%`,
              }}
            >
              {displayCells}
            </div>

            {/* Level-up banner (the well widens) */}
            {levelBanner && (
              <div
                key={levelBanner.key}
                data-level-banner={levelBanner.level}
                className="level-banner absolute top-3 left-1/2 z-30 rounded-xl border border-sky-400/60 bg-[#0b1626]/92 px-4 py-2 text-center shadow-2xl shadow-black/60"
              >
                <div className="font-display text-lg font-extrabold leading-tight text-white">
                  Level {levelBanner.level}
                </div>
                <div className="text-[11px] font-medium leading-tight text-sky-300">
                  {levelBanner.widened
                    ? `The well widens — ${levelBanner.cols} cols`
                    : `${levelBanner.cols} cols`}
                </div>
              </div>
            )}

            {/* Transient T-Spin / Back-to-Back / Combo callout */}
            {callout && (
              <div
                key={callout.key}
                className="callout-badge absolute top-14 left-1/2 z-30 rounded-xl border border-amber-400/60 bg-[#1a1308]/92 px-3.5 py-1.5 text-center shadow-xl shadow-black/60 whitespace-nowrap"
              >
                <div className="font-display text-sm font-extrabold leading-tight text-amber-300">
                  {callout.title}
                </div>
                {callout.sub && (
                  <div className="text-[10px] font-semibold leading-tight text-sky-300">
                    {callout.sub}
                  </div>
                )}
              </div>
            )}
          </div>

            {/* Clean Start Overlay (stage-level panel: the board behind it
                is only as wide as the selected start level) */}
            {phase === 'menu' && !campaign && (
              <div
                className={`absolute left-1/2 top-1/2 z-20 flex max-h-[98%] w-[min(560px,98%)] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center overflow-y-auto rounded-2xl border border-slate-700/60 bg-[#090d16]/94 text-center shadow-2xl shadow-black/60 ${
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
                    Classic 4-tile tetrominoes and 12 pentominoes. The well starts 10 cols wide and widens +2 every level. Choose a tier to begin.
                  </p>
                )}

                <div
                  className={`w-full mb-3 ${
                    isLandscape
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
                        isLandscape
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
                          isLandscape ? 'text-center' : 'text-right'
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
                    Start level — {CLASSIC_LEVELS[startLevel - 1]?.name} · {gridSize.cols} cols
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
            <div className="grid grid-cols-3 gap-1.5 text-xs border-t border-slate-800/80 pt-1.5">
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
              <div>
                <div className="text-[9px] text-slate-400 uppercase">Cols</div>
                <div className="font-mono-num text-sm font-semibold text-amber-300">
                  {activeCols}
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
