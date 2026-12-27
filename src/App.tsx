import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from "react";
import {
  COLS, ROWS, MODES, ACHIEVEMENTS_DEF,
  STORAGE_KEY_STATS, STORAGE_KEY_ACHIEVEMENTS, STORAGE_KEY_SETTINGS,
  emptyBoard, shuffle, rotateMatrix, getBounds, spawnPiece, collides,
  getGhostY, getDropInterval, scoreForLines, pullFromBag,
  fullRows, clearRows,
  type PieceDef, type ModeKey, type Board, type ActivePiece,
} from "./game/engine";
import { SFX, type SfxName } from "./game/sound";
import { storageGet, storageSet } from "./game/storage";

// Geo sandbox (integrated GEOMETRIC playground/Blast/Tower) — lazy
// chunk so Tessera first paint stays light.
const Playground = lazy(() => import("./geo/GeoSandbox"));

type Phase = "menu" | "playing" | "paused" | "gameover";
type GhostMode = "outline" | "solid" | "off";

interface Settings { ghostMode: GhostMode; muted: boolean; showTouchPad: boolean; }

// -------------------------------------------------------------------------
// MINI PIECE PREVIEW COMPONENT
// -------------------------------------------------------------------------
function MiniPiece({ def, cellSize = 11 }: { def?: PieceDef | null; cellSize?: number }) {
  if (!def) {
    return <div className="flex items-center justify-center w-full h-full text-[10px] text-slate-600">—</div>;
  }
  const { minR, maxR, minC, maxC } = getBounds(def.shape);
  const h = maxR - minR + 1;
  const w = maxC - minC + 1;
  const rows: React.ReactNode[] = [];
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const filled = !!def.shape[r][c];
      rows.push(
        <div
          key={`${r}-${c}`}
          className={filled ? "block-cell block-filled" : ""}
          style={{
            width: cellSize,
            height: cellSize,
            background: filled ? def.grad : "transparent",
          }}
        />
      );
    }
  }
  return (
    <div
      className="grid gap-[1.5px] items-center justify-center"
      style={{ gridTemplateColumns: `repeat(${w}, ${cellSize}px)`, gridTemplateRows: `repeat(${h}, ${cellSize}px)` }}
    >
      {rows}
    </div>
  );
}

// -------------------------------------------------------------------------
// MAIN APP
// -------------------------------------------------------------------------
export default function TesseraApp() {
  const [modeKey, setModeKey] = useState<ModeKey>("standard");
  const [phase, setPhase] = useState<Phase>("menu");
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [active, setActive] = useState<ActivePiece | null>(null);
  const [nextQueue, setNextQueue] = useState<PieceDef[]>([]);
  const [holdDef, setHoldDef] = useState<PieceDef | null>(null);
  const [canHold, setCanHold] = useState(true);
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [clearingRows, setClearingRows] = useState<number[]>([]);
  const [boardPop, setBoardPop] = useState(false);

  // Settings & persistence
  const [settings, setSettings] = useState<Settings>(() => storageGet(STORAGE_KEY_SETTINGS, { ghostMode: "outline" as GhostMode, muted: false, showTouchPad: true }));
  const { ghostMode, muted, showTouchPad } = settings;
  const setGhostMode = (v: GhostMode | ((g: GhostMode) => GhostMode)) => setSettings((s) => ({ ...s, ghostMode: typeof v === "function" ? (v as (g: GhostMode) => GhostMode)(s.ghostMode) : v }));
  const setMuted = (v: boolean | ((m: boolean) => boolean)) => setSettings((s) => ({ ...s, muted: typeof v === "function" ? (v as (m: boolean) => boolean)(s.muted) : v }));
  const setShowTouchPad = (v: boolean | ((t: boolean) => boolean)) => setSettings((s) => ({ ...s, showTouchPad: typeof v === "function" ? (v as (t: boolean) => boolean)(s.showTouchPad) : v }));
  const [showAchievements, setShowAchievements] = useState(false);
  const [showPlayground, setShowPlayground] = useState(false);
  const [toast, setToast] = useState<{ title: string; desc: string; key: number } | null>(null);

  const [highScores, setHighScores] = useState<Record<ModeKey, number>>(() => storageGet(STORAGE_KEY_STATS, { standard: 0, expert: 0, master: 0 }));
  const [unlocked, setUnlocked] = useState<Record<string, number>>(() => storageGet(STORAGE_KEY_ACHIEVEMENTS, {}));

  // Refs for stable loop/event access
  const stateRef = useRef<any>({});
  stateRef.current = { phase, board, active, nextQueue, holdDef, canHold, score, lines, level, modeKey, muted, clearingRows };

  const bagRef = useRef<PieceDef[]>([]);
  const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockResetsRef = useRef(0);
  const touchRef = useRef<any>(null);
  const boardContainerRef = useRef<HTMLDivElement | null>(null);

  const playSfx = useCallback((fn: SfxName, ...args: any[]) => {
    if (!stateRef.current.muted) (SFX[fn] as (...a: any[]) => void)(...args);
  }, []);

  // Bag randomizer
  const drawPiece = useCallback((mode: ModeKey): PieceDef => {
    const drawn = pullFromBag(bagRef.current, MODES[mode].pool);
    bagRef.current = drawn.bag;
    return drawn.def;
  }, []);

  const unlockAchievement = useCallback((id: string) => {
    setUnlocked((prev) => {
      if (prev[id]) return prev;
      const next = { ...prev, [id]: Date.now() };
      storageSet(STORAGE_KEY_ACHIEVEMENTS, next);
      const def = ACHIEVEMENTS_DEF.find((a) => a.id === id);
      if (def) setToast({ title: def.title, desc: def.desc, key: Date.now() });
      return next;
    });
  }, []);

  // Start / Restart game
  const startGame = useCallback((selectedMode: ModeKey = modeKey) => {
    clearTimeout(lockTimerRef.current ?? undefined);
    lockTimerRef.current = null;
    lockResetsRef.current = 0;
    setModeKey(selectedMode);
    bagRef.current = shuffle(MODES[selectedMode].pool);
    const firstDef = drawPiece(selectedMode);
    const q = [drawPiece(selectedMode), drawPiece(selectedMode), drawPiece(selectedMode)];
    setBoard(emptyBoard());
    setActive(spawnPiece(firstDef));
    setNextQueue(q);
    setHoldDef(null);
    setCanHold(true);
    setScore(0);
    setLines(0);
    setLevel(1);
    setClearingRows([]);
    setPhase("playing");
    setShowAchievements(false);
  }, [modeKey, drawPiece]);

  // Update high score on change/gameover
  useEffect(() => {
    if (score > (highScores[modeKey] || 0)) {
      setHighScores((prev) => {
        const next = { ...prev, [modeKey]: score };
        storageSet(STORAGE_KEY_STATS, next);
        return next;
      });
    }
    if (score >= 2500) unlockAchievement("score_2500");
    if (score >= 10000) unlockAchievement("score_10000");
  }, [score, modeKey, highScores, unlockAchievement]);

  // Persist settings (ghost / mute / touch pad) through the storage adapter
  useEffect(() => {
    storageSet(STORAGE_KEY_SETTINGS, settings);
  }, [settings]);

  // Auto-pause when the tab/app loses visibility
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && stateRef.current.phase === "playing") setPhase("paused");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Clear lock delay helper
  const resetLockTimerIfGrounded = useCallback((testBoard: Board, testPiece: ActivePiece) => {
    if (collides(testBoard, testPiece.shape, testPiece.x, testPiece.y + 1)) {
      if (lockResetsRef.current < 8) {
        clearTimeout(lockTimerRef.current ?? undefined);
        lockTimerRef.current = null;
        lockResetsRef.current += 1;
      }
    }
  }, []);

  // Lock piece onto board and check line clears
  const lockPiece = useCallback((pieceToLock: ActivePiece | null) => {
    const { board: curBoard, modeKey: curMode, lines: curLines, level: curLevel, score: curScore, nextQueue: curQueue } = stateRef.current;
    if (!pieceToLock) return;
    clearTimeout(lockTimerRef.current ?? undefined);
    lockTimerRef.current = null;
    lockResetsRef.current = 0;

    const nextBoard: Board = curBoard.map((r: Board[number]) => [...r]);
    let toppedOut = false;

    for (let r = 0; r < pieceToLock.shape.length; r++) {
      for (let c = 0; c < pieceToLock.shape[r].length; c++) {
        if (!pieceToLock.shape[r][c]) continue;
        const by = pieceToLock.y + r;
        const bx = pieceToLock.x + c;
        if (by < 0) {
          toppedOut = true;
        } else if (by < ROWS && bx >= 0 && bx < COLS) {
          nextBoard[by][bx] = { grad: pieceToLock.def.grad, color: pieceToLock.def.color };
        }
      }
    }

    if (toppedOut) {
      setBoard(nextBoard);
      setActive(null);
      setPhase("gameover");
      playSfx("gameover");
      return;
    }

    const clearedRows = fullRows(nextBoard);

    const spawnNext = (boardAfter: Board) => {
      const [nextDef, ...rest] = curQueue;
      const replenished = [...rest, drawPiece(curMode)];
      const spawned = spawnPiece(nextDef);
      if (collides(boardAfter, spawned.shape, spawned.x, spawned.y)) {
        setBoard(boardAfter);
        setActive(spawned);
        setPhase("gameover");
        playSfx("gameover");
        return;
      }
      setBoard(boardAfter);
      setActive(spawned);
      setNextQueue(replenished);
      setCanHold(true);
    };

    if (clearedRows.length > 0) {
      playSfx("clear", clearedRows.length);
      setBoard(nextBoard);
      setActive(null);
      setClearingRows(clearedRows);
      setBoardPop(true);
      setTimeout(() => setBoardPop(false), 160);

      const count = clearedRows.length;
      const gained = scoreForLines(count, curLevel);
      const newLines = curLines + count;
      const newLevel = Math.floor(newLines / 10) + 1;

      setScore(curScore + gained);
      setLines(newLines);
      setLevel(newLevel);

      // Achievements
      unlockAchievement("first_clear");
      if (count >= 2) unlockAchievement("double_clear");
      if (count >= 3) unlockAchievement("triple_clear");
      if (count >= 4) unlockAchievement("tessera_clear");
      if (newLevel >= 5) unlockAchievement("level_5");
      if (curMode === "expert" || curMode === "master") unlockAchievement("pentomino_pioneer");

      setTimeout(() => {
        const filtered = clearRows(nextBoard, clearedRows);
        setClearingRows([]);
        spawnNext(filtered);
      }, 250);
    } else {
      playSfx("lock");
      spawnNext(nextBoard);
    }
  }, [playSfx, drawPiece, unlockAchievement]);

  // Move piece horizontally or down
  const movePiece = useCallback((dx: number, dy: number, isSoftDrop = false) => {
    const { phase: p, board: b, active: act, clearingRows: cr } = stateRef.current;
    if (p !== "playing" || !act || cr.length > 0) return false;
    if (!collides(b, act.shape, act.x + dx, act.y + dy)) {
      const moved = { ...act, x: act.x + dx, y: act.y + dy };
      setActive(moved);
      if (dx !== 0) {
        playSfx("move");
        resetLockTimerIfGrounded(b, moved);
      }
      if (isSoftDrop) setScore((s) => s + 1);
      return true;
    }
    return false;
  }, [playSfx, resetLockTimerIfGrounded]);

  // Rotate with wall kicks
  const rotatePiece = useCallback((dir = 1) => {
    const { phase: p, board: b, active: act, clearingRows: cr } = stateRef.current;
    if (p !== "playing" || !act || cr.length > 0) return;
    const rotated = rotateMatrix(act.shape, dir);
    const kicks = [
      [0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1]
    ];
    for (const [kx, ky] of kicks) {
      if (!collides(b, rotated, act.x + kx, act.y + ky)) {
        const nextP = { ...act, shape: rotated, x: act.x + kx, y: act.y + ky };
        setActive(nextP);
        playSfx("rotate");
        resetLockTimerIfGrounded(b, nextP);
        return;
      }
    }
  }, [playSfx, resetLockTimerIfGrounded]);

  // Hard drop
  const hardDrop = useCallback(() => {
    const { phase: p, board: b, active: act, clearingRows: cr } = stateRef.current;
    if (p !== "playing" || !act || cr.length > 0) return;
    const gy = getGhostY(b, act);
    const dist = gy - act.y;
    if (dist > 0) setScore((s) => s + dist * 2);
    playSfx("drop");
    lockPiece({ ...act, y: gy });
  }, [lockPiece, playSfx]);

  // Hold piece
  const holdPiece = useCallback(() => {
    const { phase: p, active: act, canHold: ch, holdDef: hd, nextQueue: q, modeKey: mk, clearingRows: cr } = stateRef.current;
    if (p !== "playing" || !act || !ch || cr.length > 0) return;
    clearTimeout(lockTimerRef.current ?? undefined);
    lockTimerRef.current = null;
    lockResetsRef.current = 0;
    playSfx("hold");
    if (!hd) {
      const [nextDef, ...rest] = q;
      setHoldDef(act.def);
      setActive(spawnPiece(nextDef));
      setNextQueue([...rest, drawPiece(mk)]);
    } else {
      setHoldDef(act.def);
      setActive(spawnPiece(hd));
    }
    setCanHold(false);
  }, [playSfx, drawPiece]);

  // Gravity loop
  useEffect(() => {
    if (phase !== "playing" || !active || clearingRows.length > 0) return;
    const interval = getDropInterval(level);
    const timer = setInterval(() => {
      const { board: b, active: act, phase: p, clearingRows: cr } = stateRef.current;
      if (p !== "playing" || !act || cr.length > 0) return;
      if (!collides(b, act.shape, act.x, act.y + 1)) {
        setActive((prev) => (prev ? { ...prev, y: prev.y + 1 } : null));
        if (lockTimerRef.current) {
          clearTimeout(lockTimerRef.current ?? undefined);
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

  // Cleanup lock timer on unmount
  useEffect(() => () => clearTimeout(lockTimerRef.current ?? undefined), []);

  // Keyboard controls — arrows + WASD, with DAS/ARR auto-repeat handled
  // here (140 ms delay, 35 ms repeat) instead of relying on OS key repeat.
  useEffect(() => {
    const DAS_MS = 140;
    const ARR_MS = 35;
    const timers = new Map<string, { delay: ReturnType<typeof setTimeout> | null; repeat: ReturnType<typeof setInterval> | null }>();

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
      const entry: { delay: ReturnType<typeof setTimeout> | null; repeat: ReturnType<typeof setInterval> | null } = { delay: null, repeat: null };
      entry.delay = setTimeout(() => { entry.repeat = setInterval(fn, ARR_MS); }, DAS_MS);
      timers.set(action, entry);
    };
    const stopAll = () => { for (const a of [...timers.keys()]) stopRepeat(a); };

    const moveAction = (key: string): { action: string; fn: () => void } | null => {
      switch (key) {
        case "ArrowLeft": case "a": case "A": return { action: "left", fn: () => movePiece(-1, 0) };
        case "ArrowRight": case "d": case "D": return { action: "right", fn: () => movePiece(1, 0) };
        case "ArrowDown": case "s": case "S": return { action: "down", fn: () => movePiece(0, 1, true) };
        default: return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const { phase: p } = stateRef.current;
      if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " "].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === "p" || e.key === "P") {
        if (e.repeat) return;
        if (p === "playing") setPhase("paused");
        else if (p === "paused") setPhase("playing");
        return;
      }
      if (p !== "playing") return;

      const move = moveAction(e.key);
      if (move) {
        if (move.action === "left") stopRepeat("right");
        if (move.action === "right") stopRepeat("left");
        startRepeat(move.action, move.fn);
      } else if (e.repeat) {
        return;
      } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === "x" || e.key === "X") rotatePiece(1);
      else if (e.key === "z" || e.key === "Z") rotatePiece(-1);
      else if (e.key === " ") hardDrop();
      else if (e.key === "c" || e.key === "C" || e.key === "Shift") holdPiece();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const move = moveAction(e.key);
      if (move) stopRepeat(move.action);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", stopAll);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", stopAll);
      stopAll();
    };
  }, [movePiece, rotatePiece, hardDrop, holdPiece]);

  // Touch & swipe gestures on the game board
  const onTouchStart = (e: React.TouchEvent) => {
    if (phase !== "playing" || !e.touches.length) return;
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
    if (phase !== "playing" || !touchRef.current || !e.touches.length) return;
    e.preventDefault();
    const t = e.touches[0];
    const dx = t.clientX - touchRef.current.lastX;
    const dy = t.clientY - touchRef.current.lastY;
    const step = 24;

    if (Math.abs(dx) >= step) {
      movePiece(dx > 0 ? 1 : -1, 0);
      touchRef.current.lastX = t.clientX;
      touchRef.current.moved = true;
    }
    if (dy >= step) {
      movePiece(0, 1, true);
      touchRef.current.lastY = t.clientY;
      touchRef.current.moved = true;
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (phase !== "playing" || !touchRef.current) return;
    const elapsed = Date.now() - touchRef.current.startTime;
    const endTouch = e.changedTouches[0];
    const totalDx = endTouch ? endTouch.clientX - touchRef.current.startX : 0;
    const totalDy = endTouch ? endTouch.clientY - touchRef.current.startY : 0;

    if (!touchRef.current.moved && Math.abs(totalDx) < 12 && Math.abs(totalDy) < 12) {
      rotatePiece(1);
    } else if (totalDy > 65 && elapsed < 220 && Math.abs(totalDy) > Math.abs(totalDx)) {
      hardDrop();
    }
    touchRef.current = null;
  };

  // Build render matrix with ghost & active piece
  const displayCells = useMemo(() => {
    const ghostY = active && ghostMode !== "off" ? getGhostY(board, active) : null;
    const cells: React.ReactNode[] = [];

    const activeMap = new Set<string>();
    const ghostMap = new Set<string>();

    if (active) {
      for (let r = 0; r < active.shape.length; r++) {
        for (let c = 0; c < active.shape[r].length; c++) {
          if (!active.shape[r][c]) continue;
          const ay = active.y + r;
          const ax = active.x + c;
          if (ay >= 0 && ay < ROWS && ax >= 0 && ax < COLS) {
            activeMap.add(`${ay},${ax}`);
          }
          if (ghostY !== null && ghostY !== active.y) {
            const gy = ghostY + r;
            if (gy >= 0 && gy < ROWS && ax >= 0 && ax < COLS) {
              ghostMap.add(`${gy},${ax}`);
            }
          }
        }
      }
    }

    for (let r = 0; r < ROWS; r++) {
      const isClearing = clearingRows.includes(r);
      for (let c = 0; c < COLS; c++) {
        const key = `${r},${c}`;
        const placed = board[r][c];
        if (activeMap.has(key)) {
          cells.push(
            <div
              key={key}
              className="block-cell block-filled"
              style={{ background: active!.def.grad }}
            />
          );
        } else if (placed) {
          cells.push(
            <div
              key={key}
              className={`block-cell block-filled ${isClearing ? "clearing-row" : ""}`}
              style={{ background: placed.grad }}
            />
          );
        } else if (ghostMap.has(key)) {
          cells.push(
            <div
              key={key}
              className={`block-cell ${ghostMode === "solid" ? "block-ghost-solid" : "block-ghost-outline"}`}
              style={ghostMode === "solid" ? { background: active!.def.grad } : {}}
            />
          );
        } else {
          cells.push(<div key={key} className="block-cell" />);
        }
      }
    }
    return cells;
  }, [board, active, ghostMode, clearingRows]);

  const unlockedCount = Object.keys(unlocked).length;

  return (
    <div className="relative flex flex-col items-center justify-between w-full h-full max-w-md lg:max-w-6xl mx-auto px-2 py-2 sm:py-3 lg:px-6 lg:py-4">
      {/* Achievement Toast */}
      {toast && (
        <div
          key={toast.key}
          className="toast-anim fixed top-3 left-1/2 z-50 glass-panel rounded-xl px-4 py-2 flex items-center gap-3 border border-amber-400/40 pointer-events-none"
        >
          <span className="text-amber-400 text-lg">★</span>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">Achievement Unlocked</div>
            <div className="text-xs font-bold text-white">{toast.title}</div>
          </div>
        </div>
      )}

      {/* Header Bar */}
      <header className="w-full flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 lg:w-10 lg:h-10 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-900/40">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white">
              <rect x="3" y="3" width="7" height="7" rx="1.2" />
              <rect x="14" y="3" width="7" height="7" rx="1.2" opacity="0.7" />
              <rect x="3" y="14" width="7" height="7" rx="1.2" opacity="0.7" />
              <rect x="14" y="14" width="7" height="7" rx="1.2" />
            </svg>
          </div>
          <div>
            <div className="text-sm lg:text-xl font-extrabold tracking-tight text-white leading-none">TESSERA</div>
            <div className="text-[10px] lg:text-xs tracking-widest uppercase text-slate-400 leading-tight">Grey Harbor</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setGhostMode((g) => (g === "outline" ? "solid" : g === "solid" ? "off" : "outline"))}
            title="Toggle Ghost Piece"
            className="btn-tactile px-2 py-1.5 rounded-lg text-[10px] font-semibold text-slate-200 uppercase tracking-wide"
          >
            Ghost: {ghostMode}
          </button>
          <button
            onClick={() => setShowAchievements(true)}
            title="Achievements"
            className="btn-tactile px-2 py-1.5 rounded-lg text-[10px] font-semibold text-amber-300"
          >
            ★ {unlockedCount}/{ACHIEVEMENTS_DEF.length}
          </button>
          <button
            onClick={() => setMuted((m) => !m)}
            title={muted ? "Unmute" : "Mute"}
            className="btn-tactile w-8 h-7 rounded-lg flex items-center justify-center text-xs text-slate-200"
          >
            {muted ? "🔇" : "🔊"}
          </button>
          {phase === "playing" || phase === "paused" ? (
            <button
              onClick={() => setPhase((p) => (p === "playing" ? "paused" : "playing"))}
              className="btn-tactile w-8 h-7 rounded-lg flex items-center justify-center text-xs text-slate-200"
              title="Pause (P)"
            >
              {phase === "paused" ? "▶" : "⏸"}
            </button>
          ) : null}
        </div>
      </header>

      {/* Game area: phone column; three columns on desktop */}
      <div className="w-full flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[250px_minmax(0,1fr)_250px] lg:gap-5 lg:items-stretch">
      {/* Left panel (desktop) */}
      <aside className="hidden lg:flex flex-col gap-3 min-h-0">
        <button onClick={holdPiece} title="Hold Piece (C / Shift)" className="glass-panel rounded-xl px-4 py-3 flex flex-col items-center gap-2 active:scale-95 transition">
          <span className="text-[10px] uppercase tracking-widest text-slate-400">Hold</span>
          <div className="flex items-center justify-center h-16"><MiniPiece def={holdDef} cellSize={16} /></div>
          <span className="text-[10px] text-slate-500">C / Shift</span>
        </button>
        <div className="glass-panel rounded-xl px-4 py-3 space-y-2.5">
          <div className="flex justify-between items-baseline"><span className="text-[10px] uppercase tracking-widest text-slate-400">Score</span><span className="text-2xl font-black text-white tabular-nums">{score.toLocaleString()}</span></div>
          <div className="flex justify-between"><span className="text-[10px] uppercase tracking-widest text-slate-400">Best</span><span className="text-sm font-bold text-amber-300 tabular-nums">{(highScores[modeKey] || 0).toLocaleString()}</span></div>
          <div className="flex justify-between"><span className="text-[10px] uppercase tracking-widest text-slate-400">Level</span><span className="text-sm font-bold text-sky-300 tabular-nums">{level}</span></div>
          <div className="flex justify-between"><span className="text-[10px] uppercase tracking-widest text-slate-400">Lines</span><span className="text-sm font-bold text-emerald-300 tabular-nums">{lines}</span></div>
          <div className="flex justify-between"><span className="text-[10px] uppercase tracking-widest text-slate-400">Mode</span><span className="text-sm font-bold text-white">{MODES[modeKey].label}</span></div>
        </div>
        <button onClick={() => setShowPlayground(true)} className="btn-tactile rounded-xl px-3 py-2.5 text-xs font-bold text-sky-300">Geo Sandbox (3D)</button>
      </aside>

      {/* Top Preview & HUD Panel (mobile) */}
      <section className="w-full glass-panel rounded-xl px-2.5 py-2 mb-1.5 flex lg:hidden items-center justify-between gap-2">
        {/* Hold Slot */}
        <button
          onClick={holdPiece}
          className="flex flex-col items-center justify-center w-14 h-12 rounded-lg bg-slate-900/70 border border-slate-700/50 active:scale-95 transition"
          title="Hold Piece (C / Shift)"
        >
          <span className="text-[9px] uppercase tracking-wider text-slate-400 mb-0.5">Hold</span>
          <div className="flex items-center justify-center flex-1">
            <MiniPiece def={holdDef} cellSize={8} />
          </div>
        </button>

        {/* Score / Level / Lines */}
        <div className="flex-1 grid grid-cols-3 gap-1 text-center">
          <div className="bg-slate-900/55 rounded-lg py-1 px-1 border border-slate-800/70">
            <div className="text-[9px] uppercase tracking-wider text-slate-400">Score</div>
            <div className="text-xs sm:text-sm font-bold text-white tabular-nums">{score.toLocaleString()}</div>
          </div>
          <div className="bg-slate-900/55 rounded-lg py-1 px-1 border border-slate-800/70">
            <div className="text-[9px] uppercase tracking-wider text-slate-400">Lvl</div>
            <div className="text-xs sm:text-sm font-bold text-sky-300 tabular-nums">{level}</div>
          </div>
          <div className="bg-slate-900/55 rounded-lg py-1 px-1 border border-slate-800/70">
            <div className="text-[9px] uppercase tracking-wider text-slate-400">Lines</div>
            <div className="text-xs sm:text-sm font-bold text-emerald-300 tabular-nums">{lines}</div>
          </div>
        </div>

        {/* Next Queue Preview — all three upcoming pieces */}
        <div className="flex flex-col items-center justify-center px-1.5 h-12 rounded-lg bg-slate-900/70 border border-slate-700/50">
          <span className="text-[9px] uppercase tracking-wider text-slate-400 mb-0.5">Next</span>
          <div className="flex items-center justify-center gap-1.5 flex-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className={i === 0 ? "" : "opacity-55 scale-90"}>
                <MiniPiece def={nextQueue[i]} cellSize={7} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Game Board Container */}
      <main
        ref={boardContainerRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        className="relative flex-1 w-full flex items-center justify-center min-h-0"
      >
        <div
          className={`relative h-full max-h-full aspect-[1/2] rounded-xl overflow-hidden border border-slate-700/70 shadow-2xl shadow-black/70 board-grid-bg ${boardPop ? "board-pop" : ""}`}
          style={{
            backgroundColor: "var(--bg-board)",
            display: "grid",
            gridTemplateColumns: `repeat(${COLS}, 1fr)`,
            gridTemplateRows: `repeat(${ROWS}, 1fr)`,
            gap: "1px",
            padding: "3px",
          }}
        >
          {displayCells}

          {/* Mode badge in corner */}
          <div className="absolute top-1.5 right-1.5 pointer-events-none px-1.5 py-0.5 rounded bg-slate-900/80 border border-slate-700/50 text-[9px] uppercase tracking-wider text-slate-400">
            {MODES[modeKey].label}
          </div>

          {/* Start / Menu Overlay */}
          {phase === "menu" && (
            <div className="absolute inset-0 bg-slate-950/88 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center z-20">
              <div className="text-[10px] uppercase tracking-[0.25em] text-sky-400 mb-1 font-semibold">Grey Harbor</div>
              <h1 className="text-3xl lg:text-5xl font-black tracking-tight text-white mb-1">TESSERA</h1>
              <p className="text-[11px] lg:text-sm text-slate-400 mb-4 max-w-[200px] lg:max-w-[300px]">
                Offline-first falling-block puzzle. Classic tetrominoes &amp; 12 pentominoes.
              </p>

              <div className="w-full space-y-2 mb-4">
                {Object.values(MODES).map((m) => (
                  <button
                    key={m.key}
                    onClick={() => startGame(m.key)}
                    className="w-full btn-tactile rounded-xl px-3 py-2.5 flex items-center justify-between text-left"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{m.label}</div>
                      <div className="text-[10px] text-slate-400">{m.subtitle}</div>
                    </div>
                    <div className="text-right">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-slate-800 text-sky-300 text-[10px] font-bold">{m.badge}</span>
                      <div className="text-[9px] text-slate-400 mt-0.5">Best: {(highScores[m.key] || 0).toLocaleString()}</div>
                    </div>
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowPlayground(true)}
                className="btn-tactile rounded-xl px-3 py-2 text-[11px] font-bold text-sky-300 lg:hidden"
              >
                Geo Sandbox (3D)
              </button>
            </div>
          )}

          {/* Paused Overlay */}
          {phase === "paused" && (
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center z-20">
              <h2 className="text-xl lg:text-3xl font-black text-white mb-3">PAUSED</h2>
              <div className="flex flex-col gap-2 w-40">
                <button onClick={() => setPhase("playing")} className="btn-tactile rounded-xl py-2 text-xs font-bold text-sky-300">Resume</button>
                <button onClick={() => startGame(modeKey)} className="btn-tactile rounded-xl py-2 text-xs font-bold text-white">Restart</button>
                <button onClick={() => setPhase("menu")} className="btn-tactile rounded-xl py-2 text-xs font-bold text-slate-300">Change Mode</button>
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {phase === "gameover" && (
            <div className="absolute inset-0 bg-slate-950/88 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center z-20">
              <h2 className="text-xl lg:text-3xl font-black text-rose-400 mb-1">GAME OVER</h2>
              <div className="text-[11px] uppercase tracking-wider text-slate-400 mb-3">{MODES[modeKey].label} Mode</div>
              <div className="w-full max-w-[180px] lg:max-w-[240px] glass-panel rounded-xl p-3 mb-4 space-y-1.5 text-xs lg:text-sm">
                <div className="flex justify-between"><span className="text-slate-400">Score</span><span className="font-bold text-white">{score.toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Best</span><span className="font-bold text-amber-300">{(highScores[modeKey] || 0).toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Lines</span><span className="font-bold text-emerald-300">{lines}</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Level</span><span className="font-bold text-sky-300">{level}</span></div>
              </div>
              <div className="flex flex-col gap-2 w-40">
                <button onClick={() => startGame(modeKey)} className="btn-tactile rounded-xl py-2 text-xs font-bold text-sky-300">Play Again</button>
                <button onClick={() => setPhase("menu")} className="btn-tactile rounded-xl py-2 text-xs font-bold text-slate-300">Main Menu</button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Right panel (desktop) */}
      <aside className="hidden lg:flex flex-col gap-3 min-h-0">
        <div className="glass-panel rounded-xl px-4 py-3 flex flex-col items-center gap-2">
          <span className="text-[10px] uppercase tracking-widest text-slate-400">Next</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className={`flex items-center justify-center h-14 ${i === 0 ? "" : "opacity-55"}`}>
              <MiniPiece def={nextQueue[i]} cellSize={i === 0 ? 15 : 12} />
            </div>
          ))}
        </div>
        <div className="glass-panel rounded-xl px-4 py-3 space-y-1.5">
          <div className="text-[10px] uppercase tracking-widest text-slate-400 mb-1">Best Scores</div>
          {Object.values(MODES).map((m) => (
            <div key={m.key} className="flex justify-between text-xs"><span className={m.key === modeKey ? "text-white font-bold" : "text-slate-400"}>{m.label}</span><span className="font-bold text-amber-300 tabular-nums">{(highScores[m.key] || 0).toLocaleString()}</span></div>
          ))}
          <button onClick={() => setShowAchievements(true)} className="w-full text-left text-xs text-amber-300 pt-1 hover:text-amber-200">★ Achievements {unlockedCount}/{ACHIEVEMENTS_DEF.length}</button>
        </div>
        <div className="glass-panel rounded-xl px-4 py-3 space-y-1 text-[11px] text-slate-400">
          <div className="text-[10px] uppercase tracking-widest text-slate-400 mb-1">Controls</div>
          <div className="flex justify-between"><span>Move</span><span className="text-slate-200">← → / A D</span></div>
          <div className="flex justify-between"><span>Soft drop</span><span className="text-slate-200">↓ / S</span></div>
          <div className="flex justify-between"><span>Rotate</span><span className="text-slate-200">↑ / W / X · Z</span></div>
          <div className="flex justify-between"><span>Hard drop</span><span className="text-slate-200">Space</span></div>
          <div className="flex justify-between"><span>Hold</span><span className="text-slate-200">C / Shift</span></div>
          <div className="flex justify-between"><span>Pause</span><span className="text-slate-200">P</span></div>
        </div>
      </aside>
      </div>

      {/* Compact On-Screen Controls */}
      <footer className="w-full mt-1.5 lg:mt-3">
        {showTouchPad ? (
          <div className="flex lg:hidden items-center justify-between gap-1.5">
            <div className="flex gap-1.5">
              <button onClick={() => movePiece(-1, 0)} className="btn-tactile w-12 h-10 rounded-xl text-base font-bold text-slate-200">←</button>
              <button onClick={() => movePiece(0, 1, true)} className="btn-tactile w-12 h-10 rounded-xl text-base font-bold text-slate-200">↓</button>
              <button onClick={() => movePiece(1, 0)} className="btn-tactile w-12 h-10 rounded-xl text-base font-bold text-slate-200">→</button>
            </div>
            <div className="flex gap-1.5">
              <button onClick={() => rotatePiece(1)} className="btn-tactile w-12 h-10 rounded-xl text-base font-bold text-sky-300" title="Rotate">↻</button>
              <button onClick={hardDrop} className="btn-tactile px-3 h-10 rounded-xl text-[11px] font-bold uppercase tracking-wider text-amber-300" title="Hard Drop">Drop</button>
            </div>
          </div>
        ) : null}
        <div className="flex items-center justify-between mt-1 px-1 text-[9px] text-slate-500">
          <span className="lg:hidden">Arrows/WASD/Space/Z/X/C • Swipe &amp; Tap</span><span className="hidden lg:inline text-[11px]">Arrows / WASD move · Space hard drop · Z/X rotate · C hold · P pause</span>
          <button onClick={() => setShowTouchPad((v) => !v)} className="underline hover:text-slate-300 lg:hidden">
            {showTouchPad ? "Hide Keys" : "Show Keys"}
          </button>
        </div>
      </footer>

      {/* Geo sandbox — part of Tessera, lazy-loaded behind the menu */}
      {showPlayground && (
        <Suspense fallback={<div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/90 text-slate-300 text-sm">Loading Geo…</div>}>
          <Playground onClose={() => setShowPlayground(false)} />
        </Suspense>
      )}

      {/* Achievements Modal */}
      {showAchievements && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-40 flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-sm lg:max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700/50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-white">Achievements</h3>
                <div className="text-[10px] text-slate-400">{unlockedCount} of {ACHIEVEMENTS_DEF.length} unlocked</div>
              </div>
              <button onClick={() => setShowAchievements(false)} className="btn-tactile w-7 h-7 rounded-lg text-xs text-slate-200">✕</button>
            </div>
            <div className="p-3 overflow-y-auto space-y-2 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-2">
              {ACHIEVEMENTS_DEF.map((ach) => {
                const isDone = !!unlocked[ach.id];
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl px-3 py-2 border flex items-center gap-3 ${
                      isDone
                        ? "bg-amber-500/10 border-amber-400/30 text-white"
                        : "bg-slate-900/50 border-slate-800/70 text-slate-500"
                    }`}
                  >
                    <div className={`text-base ${isDone ? "text-amber-400" : "text-slate-600"}`}>
                      {isDone ? "★" : "☆"}
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight">{ach.title}</div>
                      <div className="text-[10px] opacity-80">{ach.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

