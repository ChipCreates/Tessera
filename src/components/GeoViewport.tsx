import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  RotateCcw,
  RotateCw,
  FlipVertical2,
  Sparkles,
  Sun,
  Trash2,
  Compass,
  Orbit,
  LayoutGrid,
  Move,
  Box,
  Cylinder,
  Pyramid,
  Eye,
  EyeOff,
} from 'lucide-react';
import { CompassRose, EnvironmentSpinBar } from './CameraHud';
import { UnifiedControlDock } from './UnifiedControlDock';
import { KeyLegend } from './KeyLegend';
import { actionForKey, defaultBindings, keyLabel, type BindingMap } from '../game/bindings';
import { useViewportLayout } from '../hooks/useViewportLayout';
import { geoChallengeMet, type GeoChallenge } from '../game/levels';
import type {
  BlastArenaShape,
  BlastSnapshot,
  BlockKind,
  GeoMode,
  InteractionMode,
  MaterialName,
  PlaygroundSnapshot,
  TowerSnapshot,
} from '../geo/host';
import { BlastScene } from '../geo/gameplay/blast';
import { CylinderBlastScene } from '../geo/gameplay/cylinderBlast';
import { TowerScene } from '../geo/gameplay/tower';
import { PlaygroundScene } from '../geo/scenes/playground';
import { MATERIAL_META } from '../geo/systems/textures';

interface GeoViewportProps {
  mode: GeoMode;
  arenaShape?: BlastArenaShape;
  onArenaShapeChange?: (shape: BlastArenaShape) => void;
  stageLabel?: string;
  goalPlanes?: number;
  targetMeters?: number;
  baseSize?: number;
  onBlastProgress?: (planesCleared: number, score: number) => void;
  onBlastWin?: (score: number, planes: number) => void;
  onTowerBest?: (height: number) => void;
  onTowerWin?: (height: number) => void;
  onNextStage?: () => void;
  nextStageLabel?: string;
  bindings?: BindingMap;
  geoChallenge?: GeoChallenge | null;
  materialPool?: MaterialName[];
  featuredMaterial?: MaterialName | null;
  materialNote?: string;
  onGeoChallengeComplete?: (id: number) => void;
}

const SANDBOX_SHAPES: Array<{ kind: BlockKind; label: string }> = [
  { kind: 'box', label: 'Box' },
  { kind: 'cylinder', label: 'Pillar' },
  { kind: 'sphere', label: 'Sphere' },
  { kind: 'plank', label: 'Plank' },
  { kind: 'wedge', label: 'Wedge' },
  { kind: 'lpiece', label: 'L-Piece' },
  { kind: 'beam', label: 'Beam' },
];

const ARENA_OPTIONS: Array<{ key: BlastArenaShape; label: string; blurb: string; icon: React.ReactNode }> = [
  { key: 'cube', label: 'Cube', blurb: 'Flat planes — fill a whole layer', icon: <Box className="w-3.5 h-3.5" /> },
  { key: 'cylinder', label: 'Cylinder', blurb: 'Curved wedge pieces — fill a full ring', icon: <Cylinder className="w-3.5 h-3.5" /> },
  { key: 'pyramid', label: 'Pyramid', blurb: 'Multi-faceted pieces — fill a stepped tier', icon: <Pyramid className="w-3.5 h-3.5" /> },
];

const MiniFootprint: React.FC<{
  footprint: Array<[number, number]>;
  accentHex: string;
  isTall: boolean;
  size?: 'sm' | 'md';
}> = ({ footprint, accentHex, isTall, size = 'sm' }) => {
  const maxX = Math.max(0, ...footprint.map(([x]) => x));
  const maxZ = Math.max(0, ...footprint.map(([, z]) => z));
  const cols = maxX + 1;
  const rows = maxZ + 1;
  const filled = new Set(footprint.map(([x, z]) => `${x},${z}`));
  const cellSize =
    size === 'md'
      ? Math.max(cols, rows) >= 4
        ? 7
        : Math.max(cols, rows) === 3
          ? 9
          : 11
      : Math.max(cols, rows) >= 4
        ? 5
        : Math.max(cols, rows) === 3
          ? 6
          : 8;

  return (
    <div
      className="shrink-0 grid gap-[1px] items-center justify-center"
      style={{
        gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
        gridTemplateRows: `repeat(${rows}, ${cellSize}px)`,
      }}
      aria-hidden="true"
    >
      {Array.from({ length: rows * cols }, (_, i) => {
        const x = i % cols;
        const z = Math.floor(i / cols);
        const on = filled.has(`${x},${z}`);
        return (
          <span
            key={i}
            className={on ? 'rounded-[1.5px] border border-white/25' : ''}
            style={
              on
                ? {
                    width: cellSize,
                    height: cellSize,
                    backgroundColor: accentHex,
                    boxShadow: isTall ? 'inset 0 1.5px 0 rgba(255,255,255,0.55)' : undefined,
                  }
                : { width: cellSize, height: cellSize }
            }
          />
        );
      })}
    </div>
  );
};

/** Curved SVG ring-segment preview for Cylinder 3D wedge/arc pieces */
const MiniPolarArc: React.FC<{
  polarCells: Array<[number, number]>;
  accentHex: string;
  size?: 'sm' | 'md';
}> = ({ polarCells, accentHex, size = 'sm' }) => {
  const maxS = Math.max(0, ...polarCells.map(([, s]) => s));
  const stepDeg = 22;
  const totalDeg = (maxS + 1) * stepDeg;
  const startDeg = -90 - totalDeg / 2;
  const box = size === 'md' ? 36 : 26;

  const arcPath = (rIn: number, rOut: number, a0Deg: number, a1Deg: number) => {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const a0 = toRad(a0Deg);
    const a1 = toRad(a1Deg);
    const cx = 24;
    const cy = 34;
    const p1 = [cx + rOut * Math.cos(a0), cy + rOut * Math.sin(a0)];
    const p2 = [cx + rOut * Math.cos(a1), cy + rOut * Math.sin(a1)];
    const p3 = [cx + rIn * Math.cos(a1), cy + rIn * Math.sin(a1)];
    const p4 = [cx + rIn * Math.cos(a0), cy + rIn * Math.sin(a0)];
    return `M ${p1[0]} ${p1[1]} A ${rOut} ${rOut} 0 0 1 ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]} A ${rIn} ${rIn} 0 0 0 ${p4[0]} ${p4[1]} Z`;
  };

  return (
    <svg width={box} height={box} viewBox="0 0 48 48" className="shrink-0" aria-hidden="true">
      {polarCells.map(([dr, ds], i) => {
        const rIn = 12 + dr * 7;
        const rOut = rIn + 5.8;
        const a0 = startDeg + ds * stepDeg + 1.5;
        const a1 = a0 + stepDeg - 3;
        return (
          <path
            key={i}
            d={arcPath(rIn, rOut, a0, a1)}
            fill={accentHex}
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );
};

export const GeoViewport: React.FC<GeoViewportProps> = ({
  mode,
  arenaShape = 'cube',
  onArenaShapeChange,
  stageLabel,
  goalPlanes = 1,
  targetMeters = 4.2,
  baseSize = 8.5,
  onBlastProgress,
  onBlastWin,
  onTowerBest,
  onTowerWin,
  onNextStage,
  nextStageLabel = 'Next Level',
  bindings = defaultBindings(),
  geoChallenge = null,
  onGeoChallengeComplete,
  materialPool,
  featuredMaterial = null,
  materialNote,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BlastScene | CylinderBlastScene | TowerScene | PlaygroundScene | null>(null);

  const { isLandscape, isCompactHeight } = useViewportLayout();
  const [nonce, setNonce] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('orbit');
  const [topView, setTopView] = useState(false);
  const [yawDegrees, setYawDegrees] = useState(32);
  const [showTowerIntro, setShowTowerIntro] = useState<boolean>(() => {
    try { return localStorage.getItem('tessera_tower_intro_seen') !== '1'; } catch { return true; }
  });
  const dismissTowerIntro = useCallback(() => {
    setShowTowerIntro(false);
    try { localStorage.setItem('tessera_tower_intro_seen', '1'); } catch { /* private mode */ }
  }, []);

  const [blastSnap, setBlastSnap] = useState<BlastSnapshot | null>(null);
  const [towerSnap, setTowerSnap] = useState<TowerSnapshot | null>(null);
  const [sandboxSnap, setSandboxSnap] = useState<PlaygroundSnapshot | null>(null);
  const challengeDoneRef = React.useRef<number | null>(null);
  useEffect(() => {
    if (mode !== 'playground' || !geoChallenge || !sandboxSnap) return;
    if (challengeDoneRef.current === geoChallenge.id) return;
    if (
      geoChallengeMet(geoChallenge, {
        bodies: sandboxSnap.bodies,
        totalMass: sandboxSnap.totalMass,
        settledHeight: sandboxSnap.settledHeight,
        distinctMaterials: sandboxSnap.distinctMaterials,
        maxColumnMaterials: sandboxSnap.maxColumnMaterials,
        bridgeDetected: sandboxSnap.bridgeDetected,
      })
    ) {
      challengeDoneRef.current = geoChallenge.id;
      onGeoChallengeComplete?.(geoChallenge.id);
    }
  }, [mode, geoChallenge, sandboxSnap, onGeoChallengeComplete]);

  const cbRef = useRef({
    onBlastProgress,
    onBlastWin,
    onTowerBest,
    onTowerWin,
  });
  cbRef.current = { onBlastProgress, onBlastWin, onTowerBest, onTowerWin };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (actionForKey(bindings, 'general', e.key) === 'general.dock') setDockOpen((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bindings]);

  useEffect(() => {
    if (loading || error) return;
    const id = window.setInterval(() => {
      const deg = sceneRef.current?.getCameraYawDegrees();
      if (deg !== undefined) {
        setYawDegrees((prev) => (prev === deg ? prev : deg));
      }
    }, 65);
    return () => window.clearInterval(id);
  }, [loading, error]);

  const materialPoolKey = materialPool ? materialPool.join(',') : '';
  const materialPoolRef = useRef(materialPool);
  materialPoolRef.current = materialPool;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const activePool = materialPoolRef.current;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setTopView(false);
    setBlastSnap(null);
    setTowerSnap(null);
    setSandboxSnap(null);

    (async () => {
      try {
        let created: BlastScene | CylinderBlastScene | TowerScene | PlaygroundScene;
        if (mode === 'blast') {
          const cbs = {
            onSnapshot: (s: BlastSnapshot) => {
              if (!cancelled) setBlastSnap(s);
            },
            onPlaneBlast: (planesCleared: number, score: number) => {
              cbRef.current.onBlastProgress?.(planesCleared, score);
            },
            onWin: (score: number, planes: number) => {
              cbRef.current.onBlastWin?.(score, planes);
            },
          };
          created =
            arenaShape === 'cylinder'
              ? await CylinderBlastScene.create(container, goalPlanes, cbs, activePool, featuredMaterial)
              : await BlastScene.create(container, goalPlanes, cbs, arenaShape, isLandscape, activePool, featuredMaterial);
        } else if (mode === 'tower') {
          created = await TowerScene.create(container, targetMeters, baseSize, {
            onSnapshot: (s) => {
              if (!cancelled) setTowerSnap(s);
            },
            onBestHeight: (h) => {
              cbRef.current.onTowerBest?.(h);
            },
            onWin: (h) => {
              cbRef.current.onTowerWin?.(h);
            },
          }, activePool, featuredMaterial);
        } else {
          created = await PlaygroundScene.create(container, {
            onSnapshot: (s) => {
              if (!cancelled) setSandboxSnap(s);
            },
          }, activePool);
        }

        if (cancelled) {
          created.dispose();
          return;
        }
        sceneRef.current = created;
        setYawDegrees(created.getCameraYawDegrees());
        setLoading(false);
        created.run();
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, arenaShape, goalPlanes, targetMeters, baseSize, nonce, materialPoolKey, featuredMaterial]);

  // Blast cube is orientation-aware (8×8×24 portrait / 12×8×24 landscape):
  // rotating resizes the live arena in place instead of remounting it.
  useEffect(() => {
    if (sceneRef.current instanceof BlastScene) {
      sceneRef.current.setOrientation(isLandscape);
    }
  }, [isLandscape, loading]);

  const handleRestart = useCallback(() => {
    setTopView(false);
    setNonce((n) => n + 1);
  }, []);

  const handleResetCam = useCallback(() => {
    setTopView(false);
    sceneRef.current?.resetCamera();
  }, []);

  const handleToggleTopView = useCallback(() => {
    if (
      sceneRef.current instanceof BlastScene ||
      sceneRef.current instanceof CylinderBlastScene ||
      sceneRef.current instanceof TowerScene
    ) {
      setTopView(sceneRef.current.toggleTopView());
    }
  }, []);

  const handleViewPreset = useCallback((preset: 'top' | 'side' | 'iso') => {
    setTopView(preset === 'top');
    if (
      sceneRef.current instanceof BlastScene ||
      sceneRef.current instanceof CylinderBlastScene ||
      sceneRef.current instanceof TowerScene
    ) {
      sceneRef.current.setViewPreset(preset);
    }
  }, []);

  const handleToggleOrbit = useCallback(() => {
    setInteractionMode((prev) => {
      const next: InteractionMode = prev === 'orbit' ? 'piece' : 'orbit';
      if (
        sceneRef.current instanceof BlastScene ||
        sceneRef.current instanceof CylinderBlastScene ||
        sceneRef.current instanceof TowerScene
      ) {
        sceneRef.current.setInteractionMode(next);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (
      !loading &&
      (sceneRef.current instanceof BlastScene ||
        sceneRef.current instanceof CylinderBlastScene ||
        sceneRef.current instanceof TowerScene)
    ) {
      sceneRef.current.setInteractionMode(interactionMode);
    }
  }, [loading, interactionMode]);

  const handleSnapCardinal = useCallback((rad: number) => {
    setTopView(false);
    sceneRef.current?.snapCameraYaw(rad);
  }, []);

  const handleDragOrbit = useCallback((dx: number) => {
    setTopView(false);
    sceneRef.current?.orbitCamera(dx, 0);
  }, []);

  const handleStepYaw = useCallback((deltaRad: number) => {
    setTopView(false);
    sceneRef.current?.stepCameraYaw(deltaRad);
  }, []);

  const handleTowerAimHold = useCallback((rx: number, ry: number) => {
    if (sceneRef.current instanceof TowerScene) {
      sceneRef.current.setAimVelocity(rx, ry);
    }
  }, []);

  const blastScene =
    mode === 'blast' ? (sceneRef.current as BlastScene | CylinderBlastScene | null) : null;
  const towerScene = mode === 'tower' ? (sceneRef.current as TowerScene | null) : null;
  const sandboxScene = mode === 'playground' ? (sceneRef.current as PlaygroundScene | null) : null;

  const isGameEnded =
    (mode === 'blast' && !!blastSnap && (blastSnap.won || blastSnap.over)) ||
    (mode === 'tower' && !!towerSnap && (towerSnap.won || towerSnap.over));

  const handleToggleXray = useCallback(() => {
    if (
      sceneRef.current instanceof BlastScene ||
      sceneRef.current instanceof CylinderBlastScene
    ) {
      sceneRef.current.toggleXray();
    }
  }, []);

  const renderArenaSelector = (compact = false) => {
    if (mode !== 'blast' || !onArenaShapeChange) return null;
    const activeOpt = ARENA_OPTIONS.find((o) => o.key === arenaShape);
    return (
      <div className="space-y-1">
      <div className="grid grid-cols-3 gap-1">
        {ARENA_OPTIONS.map((opt) => {
          const active = arenaShape === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => onArenaShapeChange(opt.key)}
              className={`rounded-lg border flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                compact ? 'h-7 px-1 text-[10px]' : 'h-8 px-2 text-[11px]'
              } font-semibold ${
                active
                  ? 'bg-sky-500/22 border-sky-400 text-sky-100'
                  : 'bg-slate-900/65 border-slate-700/70 text-slate-300 hover:text-white'
              }`}
              title={`Switch to ${opt.label} arena`}
            >
              {opt.icon}
              <span>{compact && opt.key !== 'cube' ? opt.label.slice(0, 3) : opt.label}</span>
            </button>
          );
        })}
      </div>
      {activeOpt && (
        <div className="text-[10px] leading-tight text-sky-200/90 text-center">{activeOpt.blurb}</div>
      )}
      </div>
    );
  };

  const renderBlastTrayIcon = (item: BlastSnapshot['tray'][number], iconSize: 'sm' | 'md') =>
    item.polarCells ? (
      <MiniPolarArc polarCells={item.polarCells} accentHex={item.accentHex} size={iconSize} />
    ) : (
      <MiniFootprint
        footprint={item.footprint2d}
        accentHex={item.accentHex}
        isTall={item.isTall}
        size={iconSize}
      />
    );

  // Shared Win / Game Over overlays
  const overlays = (
    <>
      {mode === 'blast' && blastSnap && (blastSnap.won || blastSnap.over) && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#070b14]/82 p-4">
          <div className="surface-dock rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <div>
              <div className="text-xs font-medium text-sky-400 mb-1">
                {stageLabel ?? 'Blast 3D'}
              </div>
              <h2
                className={`font-display text-2xl font-bold ${
                  blastSnap.won ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {blastSnap.won
                  ? `${blastSnap.unitLabel.slice(0, -1)} Cleared`
                  : 'Arena Full'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {blastSnap.won
                  ? `Cleared ${blastSnap.planes} ${blastSnap.unitLabel.toLowerCase()} in the ${blastSnap.arenaShape} arena.`
                  : 'No remaining tray pieces fit inside the arena.'}
              </p>
            </div>
            <div className="surface-panel rounded-xl p-3 flex justify-around font-mono-num text-xs">
              <div>
                <div className="text-slate-400">Score</div>
                <div className="text-base font-bold text-white">
                  {blastSnap.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400">{blastSnap.unitLabel}</div>
                <div className="text-base font-bold text-sky-300">
                  {blastSnap.planes}/{blastSnap.goalPlanes}
                </div>
              </div>
            </div>
            <div className="flex gap-2.5 justify-center">
              {blastSnap.won && onNextStage && (
                <button
                  type="button"
                  onClick={onNextStage}
                  className="btn-primary flex-1 rounded-xl py-2.5 px-4 text-xs font-bold whitespace-nowrap"
                >
                  {nextStageLabel}
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                className="btn-tactile flex-1 rounded-xl py-2.5 px-4 text-xs font-semibold text-white whitespace-nowrap"
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'tower' && towerSnap && (towerSnap.won || towerSnap.over) && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#070b14]/82 p-4">
          <div className="surface-dock rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <div>
              <div className="text-xs font-medium text-amber-400 mb-1">
                {stageLabel ?? 'Tower 3D'}
              </div>
              <h2
                className={`font-display text-2xl font-bold ${
                  towerSnap.won ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {towerSnap.won ? 'Beacon Reached' : 'Tower Collapsed'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {towerSnap.won
                  ? `Your structure held steady above ${towerSnap.target.toFixed(1)} m for 2 seconds.`
                  : `${towerSnap.fallen}/${towerSnap.maxFallen} blocks fell off the plinth.`}
              </p>
            </div>
            <div className="surface-panel rounded-xl p-3 flex justify-around font-mono-num text-xs">
              <div>
                <div className="text-slate-400">Final Height</div>
                <div className="text-base font-bold text-white">
                  {towerSnap.height.toFixed(1)} m
                </div>
              </div>
              <div>
                <div className="text-slate-400">Peak</div>
                <div className="text-base font-bold text-amber-300">
                  {towerSnap.best.toFixed(1)} m
                </div>
              </div>
              <div>
                <div className="text-slate-400">Fallen</div>
                <div className={`text-base font-bold ${towerSnap.over ? 'text-rose-400' : 'text-slate-200'}`}>
                  {towerSnap.fallen}/{towerSnap.maxFallen}
                </div>
              </div>
            </div>
            <div className="flex gap-2.5 justify-center">
              {towerSnap.won && onNextStage && (
                <button
                  type="button"
                  onClick={onNextStage}
                  className="btn-primary flex-1 rounded-xl py-2.5 px-4 text-xs font-bold whitespace-nowrap"
                >
                  {nextStageLabel}
                </button>
              )}
              <button
                type="button"
                onClick={handleRestart}
                className={`${towerSnap.over ? 'btn-primary' : 'btn-tactile text-white'} flex-1 rounded-xl py-2.5 px-4 text-xs font-bold whitespace-nowrap`}
              >
                {towerSnap.over ? 'Retry Tower' : 'Build Again'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  const canvasNode = (
    <div className="relative flex-1 min-w-0 min-h-0 w-full h-full overflow-hidden">
      <div ref={mountRef} className="geo-canvas-host absolute inset-0" />

      {loading && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#070b14] text-slate-300">
          <div className="font-display text-lg font-bold text-white mb-1">
            {mode === 'blast'
              ? arenaShape === 'cylinder'
                ? 'Initializing Cylinder 3D'
                : arenaShape === 'pyramid'
                  ? 'Initializing Pyramid 3D'
                  : 'Initializing Blast 3D'
              : mode === 'tower'
                ? 'Initializing Tower 3D'
                : 'Initializing Geo Sandbox'}
          </div>
          <div className="text-xs text-slate-400">Loading physics &amp; studio materials…</div>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#070b14]/95 p-6 text-center">
          <div className="font-display text-lg font-bold text-rose-400 mb-2">
            3D Viewport Unavailable
          </div>
          <p className="text-xs text-slate-400 max-w-md mb-4">{error}</p>
          <button
            type="button"
            onClick={handleRestart}
            className="btn-primary rounded-lg px-4 py-2 text-xs font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {mode === 'tower' && !loading && !error && towerSnap && !towerSnap.won && !towerSnap.over && (
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-12 portrait:top-[8.5rem] z-10 w-[min(520px,94%)]">
          <div className="surface-dock rounded-xl px-3 py-2 text-center space-y-0.5">
            <div className="text-xs font-semibold text-white">
              🎯 Build to {towerSnap.target.toFixed(1)} m — now {towerSnap.height.toFixed(1)} m
              <span className="text-slate-400 font-normal"> · hold steady 2s at the line to win</span>
            </div>
            <div className={`text-[11px] font-medium ${towerSnap.holdProgress > 0 ? 'text-amber-300' : 'text-sky-200'}`}>
              {towerSnap.holdProgress > 0
                ? `Holding steady… ${(towerSnap.holdProgress * 2).toFixed(1)} / 2.0s — don't let it topple!`
                : towerSnap.height >= towerSnap.target * 0.85 && towerSnap.height > 0
                  ? 'Nearly there — place gently, keep it steady'
                  : towerSnap.height > 0
                    ? 'Building… heavy pieces low, light pieces high'
                    : 'Pick a tray piece and drop it on the platform'}
            </div>
            <div className="text-[10px] text-slate-400">
              Tray refills forever ({towerSnap.tray.length} ready) · Arrows/WASD aim · {keyLabel((bindings['geo.rotateYaw'] ?? ['r'])[0])} rotate · {keyLabel((bindings['geo.tip'] ?? ['t'])[0])} tip · {keyLabel((bindings['geo.place'] ?? ['space'])[0])} drop
            </div>
          </div>
        </div>
      )}

      {mode === 'tower' && showTowerIntro && !loading && !error && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070b14]/70 p-4">
          <div className="surface-dock rounded-2xl p-5 max-w-sm w-full space-y-3" role="dialog" aria-modal="true" aria-label="How Tower works">
            <h2 className="font-display text-xl font-bold text-white">🏗️ How Tower works</h2>
            <ol className="text-sm text-slate-300 space-y-1.5 list-decimal pl-5 leading-relaxed">
              <li><strong className="text-white">Goal:</strong> stack pieces past the glowing {targetMeters.toFixed(1)} m beacon line.</li>
              <li><strong className="text-white">Hold it:</strong> keep the tower steady above the line for 2 seconds to win.</li>
              <li><strong className="text-white">Pick &amp; aim:</strong> choose from the tray of 3 (it refills forever), aim with arrows/WASD or the dock, rotate/tip, then drop.</li>
              <li><strong className="text-white">Materials matter:</strong> solid pieces first; as materials arrive (Wood, Stone, Rubber, Steel…), heavy pieces low for ballast, light pieces up high.</li>
              <li><strong className="text-white">Stability limit:</strong> you can lose up to 5 blocks off the plinth before the tower collapses.</li>
            </ol>
            <p className="text-xs text-slate-400">Aim with the glowing reticle on the tower top; your peak height is remembered.</p>
            <button type="button" autoFocus onClick={dismissTowerIntro} className="btn-primary w-full rounded-xl py-2.5 px-4 text-sm font-bold">Start building</button>
          </div>
        </div>
      )}

      {overlays}
    </div>
  );

  // =========================================================================
  // UNIFIED RESPONSIVE SHELL — Keeps the 3D canvas permanently mounted across
  // portrait/landscape rotations (CSS order places rails around center stage).
  // =========================================================================
  return (
    <div
      className={
        isLandscape
            ? `w-full h-full bg-[#070b14] grid items-stretch overflow-hidden ${
              isCompactHeight
                ? 'grid-cols-[124px_1fr_132px] gap-1.5 p-1.5'
                : 'grid-cols-[148px_1fr_160px] lg:grid-cols-[182px_1fr_192px] gap-2 p-2'
            }`
          : 'relative w-full h-full overflow-hidden bg-[#070b14]'
      }
    >
      {/* PERMANENT 3D CANVAS STAGE — Always child #0 so rotating never unmounts WebGL */}
      <div
        key="canvas-stage"
        className={
          isLandscape
            ? 'order-2 relative rounded-xl overflow-hidden border border-slate-800/80 bg-[#070b14] min-w-0 min-h-0'
            : 'relative w-full h-full overflow-hidden min-w-0 min-h-0'
        }
      >
        {canvasNode}

        {/* Landscape-only slim top status pill over the viewport */}
        {isLandscape && !loading && !error && (
          <div className="pointer-events-none absolute top-2 left-2 right-2 z-10 flex items-center justify-between gap-2">
            <div className="surface-dock rounded-lg px-2.5 py-1 flex items-center gap-2.5 text-[11px] min-w-0">
              <span className="font-display font-bold text-white truncate">
                {stageLabel ??
                  (mode === 'blast'
                    ? arenaShape === 'cylinder'
                      ? 'Cylinder 3D'
                      : arenaShape === 'pyramid'
                        ? 'Pyramid 3D'
                        : 'Blast 3D'
                    : mode === 'tower'
                      ? 'Tower 3D'
                      : 'Geo Sandbox')}
              </span>
              {materialNote && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-amber-200 whitespace-nowrap">{materialNote}</span>
                </>
              )}
              {mode === 'blast' && blastSnap && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="font-mono-num text-sky-300 font-semibold whitespace-nowrap">
                    {blastSnap.unitLabel} {blastSnap.planes}/{blastSnap.goalPlanes}
                  </span>
                  {blastSnap.dimensionsLabel && (
                    <span className="font-mono-num text-slate-400 whitespace-nowrap">
                      {blastSnap.dimensionsLabel}
                    </span>
                  )}
                  {blastSnap.nearCompleteLayer && (
                    <span className="font-mono-num text-amber-300 font-semibold whitespace-nowrap">
                      Almost: {blastSnap.nearCompleteLayer}
                    </span>
                  )}
                  <span className="font-mono-num text-amber-300 font-bold whitespace-nowrap">
                    {blastSnap.score.toLocaleString()}
                  </span>
                </>
              )}
              {mode === 'tower' && towerSnap && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="font-mono-num text-emerald-300 font-semibold whitespace-nowrap">
                    {towerSnap.height.toFixed(1)}/{towerSnap.target.toFixed(1)}m
                  </span>
                  <span className="text-slate-600">·</span>
                  <span
                    className={`font-mono-num font-semibold whitespace-nowrap ${
                      towerSnap.fallen >= towerSnap.maxFallen - 1 ? 'text-rose-400' : 'text-slate-300'
                    }`}
                  >
                    Left {Math.max(0, towerSnap.maxFallen - towerSnap.fallen)}/{towerSnap.maxFallen}
                  </span>
                </>
              )}
              {mode === 'playground' && sandboxSnap && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="font-mono-num text-slate-300 whitespace-nowrap">
                    {sandboxSnap.settledHeight.toFixed(1)}m · {sandboxSnap.distinctMaterials} mat · {sandboxSnap.bodies} bodies · {sandboxSnap.totalMass.toFixed(0)} kg
                  </span>
                </>
              )}
            </div>

            {mode !== 'playground' && (
              <button
                type="button"
                onClick={handleRestart}
                className="pointer-events-auto surface-dock rounded-lg h-8 w-8 flex items-center justify-center text-slate-300 hover:text-white shrink-0"
                title="Restart Stage"
                aria-label="Restart Stage"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Material note is shown cleanly inside the landscape status pill and below the portrait card */}

        {/* Landscape-only compact Compass Rose anchored cleanly in bottom-left */}
        {isLandscape && !loading && !error && (
          <div className="pointer-events-none absolute bottom-2 left-2 z-10">
            <CompassRose yawDegrees={yawDegrees} onSnapCardinal={handleSnapCardinal} />
          </div>
        )}
      </div>

      {/* LANDSCAPE LEFT RAIL — Arena Shape + Piece Tray + Layer/Ring/Tier Meters */}
      {isLandscape && (
        <aside
          key="rail-left"
          className="order-1 surface-panel rounded-xl flex flex-col gap-2 min-h-0 overflow-y-auto p-2 lg:p-3"
        >
          {mode === 'blast' && (
            <>
              {onArenaShapeChange && (
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-400">
                    Arena shape — tap to switch
                  </div>
                  {renderArenaSelector(isCompactHeight)}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-400">
                  Piece Tray
                </div>
                <div className="flex flex-col gap-1.5">
                  {blastSnap?.tray.map((item, idx) => {
                    const isSelected = idx === blastSnap.selected && !item.used;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={item.used}
                        onClick={() => blastScene?.selectTray(idx)}
                        className={`w-full rounded-xl border px-2 py-1.5 flex items-center gap-2 transition-colors ${
                          isCompactHeight ? 'min-h-[38px]' : 'min-h-[50px]'
                        } ${
                          item.used
                            ? 'opacity-30 bg-slate-900/40 border-slate-800 cursor-default'
                            : isSelected
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900/70 border-slate-700/70 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        <div className="w-8 flex items-center justify-center shrink-0">
                          {renderBlastTrayIcon(item, isCompactHeight ? 'sm' : 'md')}
                        </div>
                        <div className="text-left min-w-0">
                          <div className="text-[11px] font-semibold leading-tight truncate">
                            {item.label}
                          </div>
                          {!isCompactHeight && (
                            <div className="text-[10px] text-slate-400 leading-tight">
                              {MATERIAL_META[item.material].label}
                            </div>
                          )}
                        </div>
                        <span className="ml-auto text-[10px] font-mono-num text-slate-500">
                          {idx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {blastSnap && (
                <div className="mt-auto space-y-1.5 pt-2 border-t border-slate-800/80">
                  <div className="flex flex-wrap justify-between gap-x-1 text-[10px]">
                    <span className="text-slate-400">
                      Best {blastSnap.unitLabel.slice(0, -1)}
                    </span>
                    <span className="font-mono-num text-sky-300 font-semibold">
                      {blastSnap.bestPlaneCells}/{blastSnap.planeCapacity}
                    </span>
                    {blastSnap.dimensionsLabel && (
                      <span className="font-mono-num text-slate-400">
                        {blastSnap.dimensionsLabel}
                      </span>
                    )}
                  </div>
                  <div
                    className="grid gap-1"
                    style={{
                      gridTemplateColumns: `repeat(${blastSnap.layerCounts.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {blastSnap.layerCounts.map((count, idx) => {
                      const cap = blastSnap.layerCapacities?.[idx] ?? 64;
                      const pct = Math.min(100, (count / Math.max(1, cap)) * 100);
                      const rawLabel = blastSnap.layerLabels?.[idx] ?? `L${idx + 1}`;
                      // 24 towering layers: label every 4th so the rail stays readable
                      const label =
                        blastSnap.layerCounts.length > 12 && idx % 4 !== 3 ? '' : rawLabel;
                      return (
                        <div key={idx} className="text-center">
                          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden mb-0.5">
                            <div
                              className={`h-full ${pct >= 80 ? 'bg-amber-400' : 'bg-sky-400/85'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="font-mono-num text-[9px] text-slate-400">{label}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {mode === 'tower' && (
            <>
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-400">
                  Block Tray
                </div>
                <div className="flex flex-col gap-1.5">
                  {towerSnap?.tray.map((item, idx) => {
                    const isSelected = idx === towerSnap.selected;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => towerScene?.selectTray(idx)}
                        className={`w-full rounded-xl border px-2 py-2 flex items-center gap-2 transition-colors ${
                          isSelected
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : 'bg-slate-900/70 border-slate-700/70 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-sm shrink-0 border border-white/30"
                          style={{ backgroundColor: MATERIAL_META[item.material].swatch }}
                        />
                        <div className="text-left min-w-0">
                          <div className="text-[11px] font-semibold leading-tight truncate">
                            {item.shapeLabel}
                          </div>
                          {!isCompactHeight && (
                            <div className="text-[10px] text-slate-400 leading-tight truncate">
                              {MATERIAL_META[item.material].label}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {towerSnap && (
                <div className="mt-auto space-y-1.5 pt-2 border-t border-slate-800/80">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-400">
                      {towerSnap.holdProgress > 0 ? 'Holding…' : 'Height'}
                    </span>
                    <span className="font-mono-num text-emerald-300 font-semibold">
                      {towerSnap.height.toFixed(1)}/{towerSnap.target.toFixed(1)}m
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-100 ${
                        towerSnap.holdProgress > 0 ? 'bg-amber-400' : 'bg-sky-400'
                      }`}
                      style={{
                        width: `${
                          towerSnap.holdProgress > 0
                            ? Math.min(100, towerSnap.holdProgress * 100)
                            : Math.min(100, (towerSnap.height / towerSnap.target) * 100)
                        }%`,
                      }}
                    />
                  </div>
                  <div className="text-[10px] font-mono-num text-slate-400 flex justify-between">
                    <span>Peak</span>
                    <span className="text-amber-300">{towerSnap.best.toFixed(1)} m</span>
                  </div>
                  <div className="text-[10px] font-mono-num text-slate-400 flex justify-between items-center">
                    <span>Blocks Left</span>
                    <span className="flex items-center gap-0.5">
                      {Array.from({ length: towerSnap.maxFallen }, (_, i) => {
                        const intact = i < towerSnap.maxFallen - towerSnap.fallen;
                        return (
                          <span
                            key={i}
                            className={`w-2 h-2 rounded-full ${
                              intact ? 'bg-emerald-400' : 'bg-slate-700'
                            }`}
                          />
                        );
                      })}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}

          {mode === 'playground' && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-400">
                Spawn Shapes
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SANDBOX_SHAPES.map(({ kind, label }) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => sandboxScene?.spawnShape(kind)}
                    className={`btn-tactile rounded-lg h-8 px-1 font-medium text-slate-200 whitespace-nowrap ${
                      isCompactHeight ? 'text-[10px]' : 'text-[11px]'
                    }`}
                  >
                    + {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => sandboxScene?.spawnMixed()}
                  className="btn-tactile rounded-lg h-8 px-1.5 text-[11px] font-semibold text-sky-300 whitespace-nowrap"
                >
                  +8 Mix
                </button>
                <button
                  type="button"
                  onClick={() => sandboxScene?.spawnEnergy()}
                  className="col-span-2 btn-tactile rounded-lg h-8 px-1.5 text-[11px] font-semibold text-cyan-300 whitespace-nowrap"
                >
                  + Energy Block
                </button>
              </div>
            </div>
          )}
          {!isCompactHeight && <KeyLegend bindings={bindings} scope="geo" compact />}
        </aside>
      )}

      {/* LANDSCAPE RIGHT RAIL — Camera Controls, Move/Orient & Primary Amber Anchor */}
      {isLandscape && (
        <aside
          key="rail-right"
          className="order-3 surface-panel rounded-xl flex flex-col gap-2 min-h-0 overflow-y-auto p-2 lg:p-3"
        >
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-400">
              Camera &amp; View
            </div>
            {!isCompactHeight && (
            <div className="flex justify-center">
              <EnvironmentSpinBar
                yawDegrees={yawDegrees}
                onDragOrbit={handleDragOrbit}
                onStepYaw={handleStepYaw}
              />
            </div>
            )}

            {!isCompactHeight && (
            <div className="grid grid-cols-4 gap-1">
              {[
                { label: 'N', rad: Math.PI },
                { label: 'E', rad: Math.PI / 2 },
                { label: 'S', rad: 0 },
                { label: 'W', rad: -Math.PI / 2 },
              ].map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => handleSnapCardinal(c.rad)}
                  className="btn-tactile rounded-md h-6 text-[10px] font-mono-num font-bold text-slate-200"
                >
                  {c.label}
                </button>
              ))}
            </div>
            )}

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => handleViewPreset('top')}
                className={`rounded-lg h-7 text-[10px] font-semibold border transition-colors ${
                  topView
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'btn-tactile text-slate-200'
                }`}
              >
                Top
              </button>
              <button
                type="button"
                onClick={() => handleViewPreset('side')}
                className="btn-tactile rounded-lg h-7 text-[10px] font-semibold text-slate-200"
              >
                Side
              </button>
              <button
                type="button"
                onClick={() => handleViewPreset('iso')}
                className="btn-tactile rounded-lg h-7 text-[10px] font-semibold text-slate-200"
              >
                Iso
              </button>
            </div>

            {mode !== 'playground' && (
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={handleToggleOrbit}
                  className={`rounded-lg h-7 text-[10px] font-semibold border flex items-center justify-center gap-1 transition-colors ${
                    interactionMode === 'orbit'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'btn-tactile text-slate-200'
                  }`}
                >
                  {interactionMode === 'orbit' ? (
                    <Orbit className="w-3 h-3" />
                  ) : (
                    <Move className="w-3 h-3" />
                  )}
                  <span>{interactionMode === 'orbit' ? 'Orbit' : mode === 'tower' ? 'Aim' : 'Drag'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetCam}
                  className="btn-tactile rounded-lg h-7 text-[10px] font-semibold text-slate-200 flex items-center justify-center gap-1"
                >
                  <Compass className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            )}
            {mode === 'blast' && blastSnap && (
              <button
                type="button"
                onClick={handleToggleXray}
                className={`w-full rounded-lg h-7 text-[10px] font-semibold border flex items-center justify-center gap-1.5 transition-colors ${
                  blastSnap.xray
                    ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                    : 'btn-tactile text-slate-200'
                }`}
                title="Fade upper blocks to inspect buried holes underneath"
              >
                {blastSnap.xray ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>X-Ray{blastSnap.xray ? ' On' : ''}</span>
                {(blastSnap.buriedHoles ?? 0) > 0 && (
                  <span className="font-mono-num text-amber-300">({blastSnap.buriedHoles})</span>
                )}
              </button>
            )}
          </div>

          {mode !== 'playground' ? (
            <div className="mt-auto space-y-1.5 pt-2 border-t border-slate-800/80">
              {/* Compact Move Nudge Cross (handy for touch devices in landscape!) */}
              <div className="grid grid-cols-3 gap-1 place-items-center">
                <div />
                <button
                  type="button"
                  onClick={() =>
                    mode === 'blast'
                      ? blastScene?.nudgeCameraRelative(0, 1)
                      : towerScene?.nudgeCameraRelative(0, 1)
                  }
                  className={`btn-tactile rounded-lg w-full flex items-center justify-center text-slate-100 ${
                    isCompactHeight ? 'h-7' : 'h-8'
                  }`}
                  aria-label="Move Forward"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <div />
                <button
                  type="button"
                  onClick={() =>
                    mode === 'blast'
                      ? blastScene?.nudgeCameraRelative(-1, 0)
                      : towerScene?.nudgeCameraRelative(-1, 0)
                  }
                  className={`btn-tactile rounded-lg w-full flex items-center justify-center text-slate-100 ${
                    isCompactHeight ? 'h-7' : 'h-8'
                  }`}
                  aria-label="Move Left"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    mode === 'blast'
                      ? blastScene?.nudgeCameraRelative(0, -1)
                      : towerScene?.nudgeCameraRelative(0, -1)
                  }
                  className={`btn-tactile rounded-lg w-full flex items-center justify-center text-slate-100 ${
                    isCompactHeight ? 'h-7' : 'h-8'
                  }`}
                  aria-label="Move Back"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    mode === 'blast'
                      ? blastScene?.nudgeCameraRelative(1, 0)
                      : towerScene?.nudgeCameraRelative(1, 0)
                  }
                  className={`btn-tactile rounded-lg w-full flex items-center justify-center text-slate-100 ${
                    isCompactHeight ? 'h-7' : 'h-8'
                  }`}
                  aria-label="Move Right"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    mode === 'blast' ? blastScene?.rotateYaw(1) : towerScene?.rotateYaw(1)
                  }
                  className={`rounded-xl border-2 border-sky-400/75 bg-sky-500/18 hover:bg-sky-500/28 active:scale-95 text-sky-200 flex items-center justify-center gap-1 font-semibold text-[11px] touch-none ${
                    isCompactHeight ? 'h-8' : 'h-9'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Spin</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    mode === 'blast' ? blastScene?.tipPitch(1) : towerScene?.tipPitch(1)
                  }
                  className={`rounded-xl border-2 border-sky-400/75 bg-sky-500/18 hover:bg-sky-500/28 active:scale-95 text-sky-200 flex items-center justify-center gap-1 font-semibold text-[11px] touch-none ${
                    isCompactHeight ? 'h-8' : 'h-9'
                  }`}
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                  <span>Tip</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  mode === 'blast' ? blastScene?.placeCurrent() : towerScene?.dropPiece()
                }
                className={`btn-primary w-full rounded-xl font-display font-extrabold tracking-wide uppercase touch-none ${
                  isCompactHeight ? 'h-10 text-sm' : 'h-11 text-sm'
                }`}
              >
                {mode === 'blast' ? 'Place' : 'Drop / Lock'}
              </button>
            </div>
          ) : (
            <div className="mt-auto space-y-1.5 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => sandboxScene?.toggleNeon()}
                className={`w-full rounded-lg h-9 px-2 text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                  sandboxSnap?.neon
                    ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                    : 'btn-tactile text-slate-200'
                }`}
              >
                {sandboxSnap?.neon ? <Sun className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{sandboxSnap?.neon ? 'Harbor Light' : 'Neon Night'}</span>
              </button>
              <button
                type="button"
                onClick={() => sandboxScene?.clearBlocks()}
                className="w-full btn-tactile rounded-lg h-9 text-xs font-medium text-rose-300 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Arena</span>
              </button>
            </div>
          )}
        </aside>
      )}

      {/* PORTRAIT Unified Top HUD + Compass + Top Spin Pill */}
      {!isLandscape && !loading && !error && (
        <div
          key="portrait-top"
          className="absolute top-2 left-2 right-2 z-10 pointer-events-none flex flex-col gap-2"
        >
          <div className="space-y-1.5">
            {mode === 'blast' && blastSnap && (
              <div className="surface-dock rounded-xl px-3 py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0 whitespace-nowrap">
                    <span className="font-display font-bold text-white truncate">
                      {stageLabel ? `${stageLabel} · ` : ''}
                      {blastSnap.unitLabel} {blastSnap.planes}/{blastSnap.goalPlanes}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono-num text-sky-300 font-semibold">
                      {blastSnap.bestPlaneCells}/{blastSnap.planeCapacity}
                    </span>
                    {blastSnap.dimensionsLabel && (
                      <span className="font-mono-num text-slate-400">
                        {blastSnap.dimensionsLabel}
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num font-bold text-amber-300 shrink-0">
                    {blastSnap.score.toLocaleString()}
                  </span>
                </div>
                <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-150"
                    style={{
                      width: `${Math.min(
                        100,
                        (blastSnap.bestPlaneCells / Math.max(1, blastSnap.planeCapacity)) * 100,
                      )}%`,
                    }}
                  />
                </div>
                {onArenaShapeChange && (
                  <div className="pointer-events-auto pt-0.5 space-y-1">
                    <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-400">Arena shape — tap to switch</div>
                    {renderArenaSelector(false)}
                  </div>
                )}
              </div>
            )}

            {mode === 'tower' && towerSnap && (
              <div className="surface-dock rounded-xl px-2.5 py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
                  <span className="font-mono-num font-bold text-white whitespace-nowrap truncate">
                    {stageLabel ? `${stageLabel.replace('Tower Level ', 'L')} · ` : ''}
                    {towerSnap.height.toFixed(1)}
                    <span className="text-slate-400 font-normal">/{towerSnap.target.toFixed(1)}m</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                    <span className="flex items-center gap-0.5" title={`${Math.max(0, towerSnap.maxFallen - towerSnap.fallen)} of ${towerSnap.maxFallen} blocks remaining`}>
                      {Array.from({ length: towerSnap.maxFallen }, (_, i) => {
                        const intact = i < towerSnap.maxFallen - towerSnap.fallen;
                        return (
                          <span
                            key={i}
                            className={`w-1.5 h-1.5 rounded-full ${
                              intact ? 'bg-emerald-400' : 'bg-slate-700'
                            }`}
                          />
                        );
                      })}
                    </span>
                    <span className="font-mono-num font-semibold text-amber-300 whitespace-nowrap">
                      {towerSnap.holdProgress > 0
                        ? `Hold ${(towerSnap.holdProgress * 2).toFixed(1)}s`
                        : `Peak ${towerSnap.best.toFixed(1)}m`}
                    </span>
                  </div>
                </div>
                <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      towerSnap.holdProgress > 0 ? 'bg-amber-400' : 'bg-sky-400'
                    }`}
                    style={{
                      width: `${
                        towerSnap.holdProgress > 0
                          ? Math.min(100, towerSnap.holdProgress * 100)
                          : Math.min(100, (towerSnap.height / towerSnap.target) * 100)
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            {mode === 'playground' && sandboxSnap && (
              <div className="surface-dock rounded-xl px-3 py-2 flex items-center justify-between gap-3">
                <div className="text-[11px] font-medium text-sky-400">Geo Sandbox</div>
                <div className="flex items-center gap-2.5 text-[11px] font-mono-num shrink-0">
                  <div>
                    <span className="font-semibold text-emerald-300">{sandboxSnap.settledHeight.toFixed(1)}m</span>
                  </div>
                  <div>
                    <span className="text-slate-400 mr-0.5">Bodies</span>
                    <span className="font-semibold text-white">{sandboxSnap.bodies}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-amber-300">
                      {sandboxSnap.totalMass.toFixed(0)} kg
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <CompassRose yawDegrees={yawDegrees} onSnapCardinal={handleSnapCardinal} />
              <EnvironmentSpinBar
                yawDegrees={yawDegrees}
                onDragOrbit={handleDragOrbit}
                onStepYaw={handleStepYaw}
              />
            </div>

            {mode !== 'playground' && (
              <button
                type="button"
                onClick={handleRestart}
                className="pointer-events-auto surface-dock rounded-xl h-9 w-9 flex items-center justify-center text-slate-300 hover:text-white active:scale-95 transition-all shrink-0"
                title={mode === 'blast' ? 'Restart Blast' : 'Restart Tower'}
                aria-label="Restart Stage"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Portrait Bottom Stack: Tray/View Strip + Unified 3-Zone Dock */}
      {!isLandscape && !loading && !error && !isGameEnded && (
        <div
          key="portrait-bottom"
          className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10 w-[min(640px,96vw)] flex flex-col items-center gap-1"
        >
          {!dockOpen ? (
            <button
              type="button"
              onClick={() => setDockOpen(true)}
              className="pointer-events-auto surface-dock rounded-xl h-9 px-3.5 text-xs font-semibold text-slate-200 hover:text-white flex items-center gap-1.5 whitespace-nowrap"
            >
              <ChevronUp className="w-4 h-4" />
              <span>Show Controls</span>
            </button>
          ) : (
            <>
              {mode === 'blast' && blastSnap && (
                <>
                  <div className="pointer-events-auto w-full flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      {blastSnap.tray.map((item, idx) => {
                        const isSelected = idx === blastSnap.selected && !item.used;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={item.used}
                            onClick={() => blastScene?.selectTray(idx)}
                            className={`flex-1 min-w-0 rounded-lg px-1.5 border transition-colors flex items-center justify-center gap-1 h-[34px] ${
                              item.used
                                ? 'opacity-30 bg-slate-900/40 border-slate-800 cursor-default'
                                : isSelected
                                  ? 'bg-sky-500/22 border-sky-400 text-white'
                                  : 'surface-dock text-slate-200 hover:border-slate-500'
                            }`}
                            title={`${item.label} (${MATERIAL_META[item.material].label})`}
                          >
                            {renderBlastTrayIcon(item, 'sm')}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleToggleTopView}
                        className={`h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                          topView
                            ? 'bg-sky-500/22 border-sky-400 text-sky-200'
                            : 'surface-dock text-slate-200 hover:text-white'
                        }`}
                        title="Toggle Top-Down View"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Top</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleXray}
                        className={`h-[34px] px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                          blastSnap.xray
                            ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                            : 'surface-dock text-slate-200 hover:text-white'
                        }`}
                        title="Fade upper blocks to inspect buried holes"
                        aria-label="Toggle X-Ray Peek"
                      >
                        {blastSnap.xray ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleOrbit}
                        className={`h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                          interactionMode === 'orbit'
                            ? 'bg-sky-500/22 border-sky-400 text-sky-200'
                            : 'surface-dock text-slate-200 hover:text-white'
                        }`}
                        title={
                          interactionMode === 'orbit'
                            ? 'Canvas touch: Orbit camera only (tap to switch to piece drag)'
                            : 'Canvas touch: Move piece only (tap to switch to camera orbit)'
                        }
                      >
                        {interactionMode === 'orbit' ? (
                          <Orbit className="w-3.5 h-3.5" />
                        ) : (
                          <Move className="w-3.5 h-3.5" />
                        )}
                        <span>{interactionMode === 'orbit' ? 'Orbit' : 'Drag'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleResetCam}
                        className="h-[34px] w-[34px] rounded-lg surface-dock text-slate-200 hover:text-white flex items-center justify-center shrink-0"
                        title="Reset Camera"
                        aria-label="Reset Camera"
                      >
                        <Compass className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDockOpen(false)}
                        className="h-[34px] w-[34px] rounded-lg surface-dock text-slate-300 hover:text-white flex items-center justify-center shrink-0"
                        title="Hide Controls"
                        aria-label="Hide Controls"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="pointer-events-auto w-full">
                    <UnifiedControlDock
                      variant="blast"
                      onMoveUp={() => blastScene?.nudgeCameraRelative(0, 1)}
                      onMoveDown={() => blastScene?.nudgeCameraRelative(0, -1)}
                      onMoveLeft={() => blastScene?.nudgeCameraRelative(-1, 0)}
                      onMoveRight={() => blastScene?.nudgeCameraRelative(1, 0)}
                      onRotate={() => blastScene?.rotateYaw(1)}
                      onTip={() => blastScene?.tipPitch(1)}
                      onPrimary={() => blastScene?.placeCurrent()}
                    />
                  </div>
                </>
              )}

              {mode === 'tower' && towerSnap && (
                <>
                  <div className="pointer-events-auto w-full flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 min-w-0 flex-1">
                      {towerSnap.tray.map((item, idx) => {
                        const isSelected = idx === towerSnap.selected;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => towerScene?.selectTray(idx)}
                            className={`flex-1 min-w-0 rounded-lg px-1.5 border transition-colors flex items-center justify-center gap-1.5 h-[34px] ${
                              isSelected
                                ? 'bg-amber-500/22 border-amber-400 text-white'
                                : 'surface-dock text-slate-200 hover:border-slate-500'
                            }`}
                            title={`${MATERIAL_META[item.material].label} ${item.shapeLabel} — ${item.densityHint}`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                              style={{ backgroundColor: MATERIAL_META[item.material].swatch }}
                            />
                            <span className="text-[11px] font-semibold truncate">
                              {item.shapeLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleToggleTopView}
                        className={`h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                          topView
                            ? 'bg-amber-500/22 border-amber-400 text-amber-200'
                            : 'surface-dock text-slate-200 hover:text-white'
                        }`}
                        title="Toggle Top-Down View"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Top</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleOrbit}
                        className={`h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                          interactionMode === 'orbit'
                            ? 'bg-amber-500/22 border-amber-400 text-amber-200'
                            : 'surface-dock text-slate-200 hover:text-white'
                        }`}
                        title={
                          interactionMode === 'orbit'
                            ? 'Canvas touch: Orbit camera only (tap to switch to block aim)'
                            : 'Canvas touch: Aim block only (tap to switch to camera orbit)'
                        }
                      >
                        {interactionMode === 'orbit' ? (
                          <Orbit className="w-3.5 h-3.5" />
                        ) : (
                          <Move className="w-3.5 h-3.5" />
                        )}
                        <span>{interactionMode === 'orbit' ? 'Orbit' : 'Aim'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleResetCam}
                        className="h-[34px] w-[34px] rounded-lg surface-dock text-slate-200 hover:text-white flex items-center justify-center shrink-0"
                        title="Reset Camera"
                        aria-label="Reset Camera"
                      >
                        <Compass className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDockOpen(false)}
                        className="h-[34px] w-[34px] rounded-lg surface-dock text-slate-300 hover:text-white flex items-center justify-center shrink-0"
                        title="Hide Controls"
                        aria-label="Hide Controls"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="pointer-events-auto w-full">
                    <UnifiedControlDock
                      variant="tower"
                      onMoveUp={() => towerScene?.nudgeCameraRelative(0, 1)}
                      onMoveDown={() => towerScene?.nudgeCameraRelative(0, -1)}
                      onMoveLeft={() => towerScene?.nudgeCameraRelative(-1, 0)}
                      onMoveRight={() => towerScene?.nudgeCameraRelative(1, 0)}
                      onAimHold={handleTowerAimHold}
                      onRotate={() => towerScene?.rotateYaw(1)}
                      onTip={() => towerScene?.tipPitch(1)}
                      onPrimary={() => towerScene?.dropPiece()}
                    />
                  </div>
                </>
              )}

              {mode === 'playground' && sandboxSnap && (
                <div className="pointer-events-auto surface-dock rounded-2xl px-2.5 py-2 w-full flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {SANDBOX_SHAPES.map(({ kind, label }) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => sandboxScene?.spawnShape(kind)}
                        className="btn-tactile rounded-xl h-10 px-3 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
                      >
                        + {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => sandboxScene?.spawnMixed()}
                      className="btn-tactile rounded-xl h-10 px-3 text-xs font-semibold text-sky-300 whitespace-nowrap shrink-0"
                    >
                      +8 Mixed
                    </button>
                    <button
                      type="button"
                      onClick={() => sandboxScene?.spawnEnergy()}
                      className="btn-tactile rounded-xl h-10 px-3 text-xs font-semibold text-cyan-300 whitespace-nowrap shrink-0"
                    >
                      + Energy
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => sandboxScene?.toggleNeon()}
                      className={`rounded-xl h-10 px-3 text-xs font-semibold border flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        sandboxSnap.neon
                          ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                          : 'btn-tactile text-slate-200'
                      }`}
                    >
                      {sandboxSnap.neon ? (
                        <>
                          <Sun className="w-4 h-4" />
                          <span>Harbor Light</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Neon Night</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleResetCam}
                        className="btn-tactile rounded-xl h-10 w-10 flex items-center justify-center text-slate-200 hover:text-white"
                        title="Reset Camera"
                        aria-label="Reset Camera"
                      >
                        <Compass className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => sandboxScene?.clearBlocks()}
                        className="btn-tactile rounded-xl h-10 px-3 text-xs font-medium text-rose-300 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Clear</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
