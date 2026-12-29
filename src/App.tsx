import { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Volume2, VolumeX, Trophy, Settings, CircleHelp, Info, Box, Cylinder, Pyramid, Lock } from 'lucide-react';
import {
  ACHIEVEMENTS_DEF,
  DEFAULT_3D_RECORDS,
  STORAGE_KEY_3D_RECORDS,
  STORAGE_KEY_ACHIEVEMENTS,
  STORAGE_KEY_SETTINGS,
  STORAGE_KEY_STATS,
  type AppSection,
  type ModeKey,
  type ThreeDRecords,
} from './game/engine';
import { SFX } from './game/sound';
import { MUSIC } from './game/music';
import {
  actionForKey,
  mergeBindings,
  setLiveBindings,
  type BindingMap,
} from './game/bindings';
import { storageGet, storageSet } from './game/storage';
import {
  BLAST_LEVELS, GEO_CHALLENGES, TOWER_LEVELS,
  materialNoteForGeoChallenge, materialNoteForLevel,
  materialPoolForGeoChallenge, materialPoolForLevel,
  newMaterialForGeoChallenge, newMaterialForLevel,
} from './game/levels';
import { FallingBoard, type GhostMode } from './components/FallingBoard';
// Campaign and Geo are code-split so Classic first paint stays light;
// Three.js/Rapier only download behind the Campaign 3D stages / Blast / Tower / Geo.
const CampaignView = lazy(() =>
  import('./components/CampaignView').then((m) => ({ default: m.CampaignView })),
);
const GeoViewport = lazy(() =>
  import('./components/GeoViewport').then((m) => ({ default: m.GeoViewport })),
);
import { AwardsModal } from './components/AwardsModal';
import { NameEntryModal } from './components/NameEntryModal';
import {
  STORAGE_KEY_LEADERBOARD,
  STORAGE_KEY_PLAYER_NAME,
  addLeaderboardEntry,
  qualifiesForLeaderboard,
  rankForScore,
  sanitizePlayerName,
  type LeaderboardCategory,
  type LeaderboardEntry,
} from './game/leaderboard';
import { SettingsModal } from './components/SettingsModal';
import { HelpModal, AboutModal } from './components/Panels';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useViewportLayout } from './hooks/useViewportLayout';
import type { BlastArenaShape } from './geo/host';

interface PersistedSettings {
  muted?: boolean;
  ghostMode?: GhostMode;
  bindings?: BindingMap;
  musicOn?: boolean;
  musicVolume?: number;
  dasMs?: number;
  arrMs?: number;
}

// Progression (Chip, 2026-12-28, superseding the Geo-door folding):
// Classic -> Campaign -> Blast -> Tower -> Geo. Geo is the last stop,
// the playground/sandbox segment.
const NAV_ITEMS: Array<{ key: AppSection; label: string }> = [
  { key: 'classic', label: 'Classic' },
  { key: 'campaign', label: 'Campaign' },
  { key: 'blast', label: 'Blast' },
  { key: 'tower', label: 'Tower' },
  { key: 'geo', label: 'Geo' },
];

/** Visible build marker so a merged build is never mistaken for a stale one. */
export const BUILD_MARKER = 'merged build 2026-12-29 · leaderboard';

const SectionLoading: React.FC<{ label: string }> = ({ label }) => (
  <div className="w-full h-full flex items-center justify-center bg-[#070b14] text-slate-300">
    <div className="text-center">
      <div className="font-display text-lg font-bold text-white mb-1">{label}</div>
      <div className="text-xs text-slate-400">Loading…</div>
    </div>
  </div>
);

const SHAPE_ICONS: Record<BlastArenaShape, React.ReactNode> = {
  cube: <Box className="w-3.5 h-3.5" />,
  cylinder: <Cylinder className="w-3.5 h-3.5" />,
  pyramid: <Pyramid className="w-3.5 h-3.5" />,
};
const SHAPE_BLURB: Record<BlastArenaShape, string> = {
  cube: 'Cube arena — fill a flat plane',
  cylinder: 'Cylinder arena — curved wedge pieces, fill a ring',
  pyramid: 'Pyramid arena — multi-faceted pieces, fill a tier',
};

const LevelBar: React.FC<{
  label: string; count: number; current: number; highest: number;
  detail: string; onSelect: (n: number) => void; freeLabel?: string;
  itemMeta?: (n: number) => { icon?: React.ReactNode; label?: string; title?: string };
}> = ({ label, count, current, highest, detail, onSelect, freeLabel, itemMeta }) => (
  <div className="shrink-0 border-b border-slate-800/80 bg-[#0b101c] px-2 sm:px-6 py-1.5 flex items-center gap-1.5 overflow-x-auto">
    <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-500 whitespace-nowrap">{label}</span>
    {freeLabel && (
      <button type="button" onClick={() => onSelect(0)}
        className={`px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap border ${current === 0 ? 'bg-amber-400 text-slate-900 border-amber-300' : 'text-slate-300 border-slate-700 hover:bg-slate-800'}`}>
        {freeLabel}
      </button>
    )}
    {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
      const locked = n > highest;
      const meta = itemMeta?.(n);
      return (
        <button key={n} type="button" disabled={locked} onClick={() => onSelect(n)}
          title={locked ? `${meta?.title ?? `Level ${n}`} — finish level ${n - 1} to unlock` : (meta?.title ?? `Level ${n}`)}
          aria-label={meta?.title ?? `Level ${n}`}
          className={`${meta?.label ? 'px-2 gap-1' : 'w-7'} h-7 shrink-0 rounded-lg text-[11px] font-semibold border flex items-center justify-center ${current === n ? 'bg-amber-400 text-slate-900 border-amber-300' : locked ? 'text-slate-500 border-slate-800 cursor-not-allowed' : 'text-slate-200 border-slate-700 hover:bg-slate-800'}`}>
          {meta?.icon}
          <span>{n}{meta?.label ? ` ${meta.label}` : ''}</span>
          {locked && <Lock className="w-3 h-3" />}
        </button>
      );
    })}
    <span className="ml-1 text-[11px] text-slate-400 whitespace-nowrap">{detail}</span>
  </div>
);


/** Boot splash (Chip-supplied art): orientation-aware, fades out, tap/key skips.
 *  Rendered over the already-mounted app so it never blocks first paint. */
const SplashScreen: React.FC = () => {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>('show');
  useEffect(() => {
    const fade = window.setTimeout(() => setPhase('fade'), 1600);
    const gone = window.setTimeout(() => setPhase('gone'), 2150);
    const skip = () => setPhase((p) => (p === 'show' ? 'fade' : p));
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    return () => {
      window.clearTimeout(fade); window.clearTimeout(gone);
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
    };
  }, []);
  useEffect(() => {
    if (phase !== 'fade') return;
    const t = window.setTimeout(() => setPhase('gone'), 550);
    return () => window.clearTimeout(t);
  }, [phase]);
  if (phase === 'gone') return null;
  return (
    <div aria-hidden="true" data-testid="splash"
      className={`fixed inset-0 z-[100] bg-[#0a0e17] transition-opacity duration-500 ${phase === 'fade' ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
      <img src="./brand/splash-vertical.webp" alt="" className="h-full w-full object-contain landscape:hidden" />
      <img src="./brand/splash-horizontal.webp" alt="" className="hidden h-full w-full object-cover landscape:block" />
    </div>
  );
};

export default function App() {
  const [section, setSection] = useState<AppSection>('classic');
  const [classicMode, setClassicMode] = useState<ModeKey>('standard');
  const [blastLevel, setBlastLevel] = useState(1);
  const [blastArena, setBlastArena] = useState<BlastArenaShape>('cube');
  const [towerLevel, setTowerLevel] = useState(1);
  const [classicLevel, setClassicLevel] = useState(1);
  const [geoChallengeId, setGeoChallengeId] = useState(0);
  const { isCompactHeight } = useViewportLayout();

  const [muted, setMuted] = useState<boolean>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return !!saved.muted;
  });

  const [ghostMode, setGhostMode] = useState<GhostMode>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return saved.ghostMode === 'solid' || saved.ghostMode === 'off' ? saved.ghostMode : 'outline';
  });

  const [highScores, setHighScores] = useState<Record<ModeKey, number>>(() =>
    storageGet<Record<ModeKey, number>>(STORAGE_KEY_STATS, {
      standard: 0,
      expert: 0,
      master: 0,
    }),
  );

  const [threeDRecords, setThreeDRecords] = useState<ThreeDRecords>(() => ({
    ...DEFAULT_3D_RECORDS,
    ...storageGet<Partial<ThreeDRecords>>(STORAGE_KEY_3D_RECORDS, {}),
  }));

  const [unlocked, setUnlocked] = useState<Record<string, boolean>>(() =>
    storageGet<Record<string, boolean>>(STORAGE_KEY_ACHIEVEMENTS, {}),
  );

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    storageGet<LeaderboardEntry[]>(STORAGE_KEY_LEADERBOARD, []),
  );
  const [playerName, setPlayerName] = useState<string>(() =>
    storageGet<string>(STORAGE_KEY_PLAYER_NAME, 'Player'),
  );
  const [pendingScore, setPendingScore] = useState<{
    category: LeaderboardCategory;
    score: number;
    detail: string;
  } | null>(null);
  const [awardsTab, setAwardsTab] = useState<'awards' | 'leaderboard'>('leaderboard');

  const [toast, setToast] = useState<{ title: string; key: number } | null>(null);
  const [showAwards, setShowAwards] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showAbout, setShowAbout] = useState(false);

  const [musicOn, setMusicOn] = useState<boolean>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return saved.musicOn !== false; // music on by default
  });
  const [musicVolume, setMusicVolume] = useState<number>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return typeof saved.musicVolume === 'number' ? saved.musicVolume : 0.7;
  });

  const [dasMs, setDasMs] = useState<number>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return typeof saved.dasMs === 'number' ? saved.dasMs : 140;
  });

  const [arrMs, setArrMs] = useState<number>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return typeof saved.arrMs === 'number' ? saved.arrMs : 35;
  });

  const [bindings, setBindings] = useState<BindingMap>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return mergeBindings(saved.bindings);
  });

  // Sync settings to engines, the live binding map, and storage
  useEffect(() => {
    SFX.setMuted(muted);
    MUSIC.configure({ enabled: musicOn, volume: musicVolume, muted });
    setLiveBindings(bindings);
    storageSet(STORAGE_KEY_SETTINGS, { muted, ghostMode, bindings, musicOn, musicVolume, dasMs, arrMs });
  }, [muted, ghostMode, bindings, musicOn, musicVolume, dasMs, arrMs]);

  // Sync music BPM gently with active section/level; reset to base tempo in menus/Geo sandbox.
  useEffect(() => {
    if (section === 'blast') MUSIC.setLevel(Math.min(10, blastLevel));
    else if (section === 'tower') MUSIC.setLevel(Math.min(10, towerLevel));
    else if (section === 'geo') MUSIC.setLevel(1);
  }, [section, blastLevel, towerLevel]);

  // Music starts on first user gesture (autoplay policy), then loops.
  useEffect(() => {
    const unlock = () => MUSIC.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);


  // General keys: mute toggle, Esc closes modals (pause handled in-game).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const action = actionForKey(bindings, 'general', e.key);
      if (action === 'general.mute' && !e.repeat) setMuted((m) => !m);
      else if (action === 'general.escape') {
        setShowSettings(false);
        setShowAwards(false);
        setShowHelp(false);
        setShowAbout(false);
        setPendingScore(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bindings]);

  const unlockAchievement = useCallback((id: string) => {
    setUnlocked((prev) => {
      if (prev[id]) return prev;
      const next = { ...prev, [id]: true };
      storageSet(STORAGE_KEY_ACHIEVEMENTS, next);
      const def = ACHIEVEMENTS_DEF.find((a) => a.id === id);
      if (def) setToast({ title: def.title, key: Date.now() });
      return next;
    });
  }, []);

  const recordHighScore = useCallback((mode: ModeKey, score: number) => {
    setHighScores((prev) => {
      if (score <= (prev[mode] || 0)) return prev;
      const next = { ...prev, [mode]: score };
      storageSet(STORAGE_KEY_STATS, next);
      return next;
    });
  }, []);

  const recordBlastProgress = useCallback(
    (planesCleared: number, score: number) => {
      if (planesCleared > 0) unlockAchievement('plane_breaker');
      setThreeDRecords((prev) => {
        const next: ThreeDRecords = {
          ...prev,
          blastBestScore: Math.max(prev.blastBestScore, score),
          blastTotalPlanes: prev.blastTotalPlanes + planesCleared,
        };
        storageSet(STORAGE_KEY_3D_RECORDS, next);
        return next;
      });
    },
    [unlockAchievement],
  );

  const recordTowerBest = useCallback(
    (height: number) => {
      if (height >= 4.0) unlockAchievement('skyline_builder');
      setThreeDRecords((prev) => {
        if (height <= prev.towerBestHeight) return prev;
        const next: ThreeDRecords = { ...prev, towerBestHeight: Number(height.toFixed(1)) };
        storageSet(STORAGE_KEY_3D_RECORDS, next);
        return next;
      });
    },
    [unlockAchievement],
  );

  const recordCampaignStage = useCallback((stage: number) => {
    setThreeDRecords((prev) => {
      if (stage <= prev.campaignHighestStage) return prev;
      const next: ThreeDRecords = { ...prev, campaignHighestStage: stage };
      storageSet(STORAGE_KEY_3D_RECORDS, next);
      return next;
    });
  }, []);

  const unlockSegmentLevel = useCallback(
    (field: 'highestClassicLevel' | 'highestBlastLevel' | 'highestTowerLevel' | 'highestGeoChallenge', value: number) => {
      setThreeDRecords((prev) => {
        if (value <= (prev[field] ?? 0)) return prev;
        const next = { ...prev, [field]: value };
        storageSet(STORAGE_KEY_3D_RECORDS, next);
        return next;
      });
    },
    [],
  );

  const cycleGhostMode = useCallback(() => {
    setGhostMode((prev) => (prev === 'outline' ? 'solid' : prev === 'solid' ? 'off' : 'outline'));
  }, []);

  const updatePlayerName = useCallback((raw: string) => {
    setPlayerName(raw);
    storageSet(STORAGE_KEY_PLAYER_NAME, sanitizePlayerName(raw));
  }, []);

  const submitLeaderboardCandidate = useCallback(
    (category: LeaderboardCategory, score: number, detail: string) => {
      if (qualifiesForLeaderboard(leaderboard, category, score)) {
        setPendingScore({ category, score, detail });
      }
    },
    [leaderboard],
  );

  const handleSaveScore = useCallback(
    (name: string) => {
      if (!pendingScore) return;
      const clean = sanitizePlayerName(name);
      setPlayerName(clean);
      storageSet(STORAGE_KEY_PLAYER_NAME, clean);
      setLeaderboard((prev) => {
        const next = addLeaderboardEntry(prev, {
          category: pendingScore.category,
          name: clean,
          score: pendingScore.score,
          detail: pendingScore.detail,
        });
        storageSet(STORAGE_KEY_LEADERBOARD, next);
        return next;
      });
      setPendingScore(null);
      setAwardsTab('leaderboard');
      setShowAwards(true);
      SFX.stageClear();
    },
    [pendingScore],
  );

  const handleClearLeaderboardCategory = useCallback((category: LeaderboardCategory) => {
    setLeaderboard((prev) => {
      const next = prev.filter((e) => e.category !== category);
      storageSet(STORAGE_KEY_LEADERBOARD, next);
      return next;
    });
  }, []);

  const unlockedCount = ACHIEVEMENTS_DEF.filter((a) => unlocked[a.id]).length;

  return (
    <>
      <SplashScreen />
    <div className="relative flex flex-col w-full h-full overflow-hidden">
      {/* Unified Achievement Toast */}
      {toast && (
        <div
          key={toast.key}
          className="toast-anim fixed top-16 left-1/2 z-50 surface-dock rounded-xl px-4 py-2.5 flex items-center gap-3 border-amber-400/45 pointer-events-none"
        >
          <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <div className="text-[11px] font-semibold text-amber-300 leading-none">
              Achievement Unlocked
            </div>
            <div className="text-xs font-bold text-white mt-0.5">{toast.title}</div>
          </div>
        </div>
      )}

      {/* Strict 3-Zone Top Navigation Bar */}
      <header
        className={`shrink-0 px-1.5 min-[420px]:px-2 sm:px-3 lg:px-6 border-b border-slate-800/90 bg-[#0a0f1a] flex items-center justify-between gap-1 min-[420px]:gap-2 sm:gap-3 lg:gap-8 z-30 ${
          isCompactHeight ? 'h-11' : 'h-14 sm:h-20'
        }`}
      >
        {/* Zone 1: Gemini logo lockup (Chip-supplied, transparent) */}
        <button
          type="button"
          onClick={() => {
            SFX.uiClick();
            setSection('classic');
          }}
          className="flex items-center whitespace-nowrap shrink-0 text-left group py-0.5"
          aria-label="Tessera Home"
        >
          <img
            src="./brand/logo.webp"
            srcSet="./brand/logo-512.webp 512w, ./brand/logo.webp 1024w"
            sizes="(max-width: 639px) 96px, 220px"
            alt="Tessera — 3D Block Blast & Tower Game"
            className={`${isCompactHeight ? 'h-9 sm:h-9' : 'h-6 min-[420px]:h-8 sm:h-[4.5rem]'} w-auto max-w-[64px] min-[420px]:max-w-[92px] sm:max-w-[110px] lg:max-w-[230px] object-contain`}
            draggable={false}
          />
        </button>

        {/* Zone 2: Clean Single-Line Text Mode Navigation */}
        <nav
          aria-label="Game Modes"
          className="flex items-center gap-1 min-[420px]:gap-2.5 sm:gap-4 lg:gap-7 overflow-x-auto h-full min-w-0"
        >
          {NAV_ITEMS.map((item) => {
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  SFX.uiClick();
                  setSection(item.key);
                }}
                className={`relative h-full flex items-center text-[9px] min-[420px]:text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-400 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Utilities */}
        <div className="flex items-center gap-0.5 min-[420px]:gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="btn-tactile w-6 h-6 min-[420px]:w-7 min-[420px]:h-7 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              SFX.uiClick();
              setShowSettings(true);
            }}
            className="btn-tactile w-6 h-6 min-[420px]:w-7 min-[420px]:h-7 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
            title="Settings"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => { SFX.uiClick(); setShowHelp(true); }}
            className="btn-tactile w-6 h-6 min-[420px]:w-7 min-[420px]:h-7 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
            title="Help — how to play"
            aria-label="Help — how to play"
          >
            <CircleHelp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => { SFX.uiClick(); setShowAbout(true); }}
            className="btn-tactile w-6 h-6 min-[420px]:w-7 min-[420px]:h-7 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
            title="About Tessera"
            aria-label="About Tessera"
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              SFX.uiClick();
              setShowAwards(true);
            }}
            className="btn-tactile h-6 min-[420px]:h-7 sm:h-9 px-1 min-[420px]:px-1.5 sm:px-3.5 rounded-lg text-xs font-semibold text-slate-100 flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Awards</span>
            <span className="hidden min-[420px]:inline font-mono-num text-slate-400">
              {unlockedCount}/{ACHIEVEMENTS_DEF.length}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <div className="flex-1 min-h-0 relative">
        <ErrorBoundary resetKey={section}>
        {section === 'classic' && (
          <FallingBoard
            modeKey={classicMode}
            onModeChange={setClassicMode}
            highScores={highScores}
            onRecordHighScore={recordHighScore}
            onUnlockAchievement={unlockAchievement}
            ghostMode={ghostMode}
            onCycleGhostMode={cycleGhostMode}
            bindings={bindings}
            startLevel={classicLevel}
            highestStartLevel={threeDRecords.highestClassicLevel ?? 1}
            onStartLevelChange={setClassicLevel}
            onLevelReached={(l) => unlockSegmentLevel('highestClassicLevel', l)}
            onGameOver={({ mode, score, lines, level }) =>
              submitLeaderboardCandidate(
                mode === 'expert' ? 'classic-expert' : mode === 'master' ? 'classic-master' : 'classic-standard',
                score,
                `L${level} · ${lines} lines`,
              )
            }
            dasMs={dasMs}
            arrMs={arrMs}
          />
        )}

        {section === 'campaign' && (
          <Suspense fallback={<SectionLoading label="Campaign" />}>
          <CampaignView
            highestUnlocked={threeDRecords.campaignHighestStage}
            onUnlockStage={recordCampaignStage}
            highScores={highScores}
            onRecordHighScore={recordHighScore}
            onUnlockAchievement={unlockAchievement}
            onBlastProgress={recordBlastProgress}
            onTowerBest={recordTowerBest}
            ghostMode={ghostMode}
            onCycleGhostMode={cycleGhostMode}
            bindings={bindings}
          />
          </Suspense>
        )}

        {(section === 'blast' || section === 'tower' || section === 'geo') && (
          <div className="flex flex-col w-full h-full min-h-0">
            {section === 'blast' && (
              <LevelBar label="Blast" count={BLAST_LEVELS.length} current={blastLevel}
                highest={Math.max(3, threeDRecords.highestBlastLevel ?? 1)}
                detail={`Level ${blastLevel} · ${BLAST_LEVELS[blastLevel - 1].name} · ${SHAPE_BLURB[BLAST_LEVELS[blastLevel - 1].shape]} · clear ${BLAST_LEVELS[blastLevel - 1].goalPlanes} ${BLAST_LEVELS[blastLevel - 1].shape === 'cylinder' ? 'ring' : BLAST_LEVELS[blastLevel - 1].shape === 'pyramid' ? 'tier' : 'plane'}${BLAST_LEVELS[blastLevel - 1].goalPlanes === 1 ? '' : 's'} · ${materialNoteForLevel(blastLevel)} · Levels 1–3 open: Cube, Cylinder, Pyramid`}
                itemMeta={(n) => { const l = BLAST_LEVELS[n - 1]; return { icon: SHAPE_ICONS[l.shape], label: l.shape === 'cylinder' ? 'Cylinder' : l.shape === 'pyramid' ? 'Pyramid' : 'Cube', title: `Level ${n} · ${l.name} · ${SHAPE_BLURB[l.shape]}` }; }}
                onSelect={(n) => { SFX.uiClick(); setBlastLevel(n); setBlastArena(BLAST_LEVELS[n - 1].shape); }} />
            )}
            {section === 'tower' && (
              <LevelBar label="Tower" count={TOWER_LEVELS.length} current={towerLevel}
                highest={threeDRecords.highestTowerLevel ?? 1}
                detail={`Level ${towerLevel} · ${TOWER_LEVELS[towerLevel - 1].name} · reach ${TOWER_LEVELS[towerLevel - 1].targetMeters.toFixed(1)} m · ${materialNoteForLevel(towerLevel)}`}
                onSelect={(n) => { SFX.uiClick(); setTowerLevel(n); }} />
            )}
            {section === 'geo' && (
              <LevelBar label="Geo" count={GEO_CHALLENGES.length} current={geoChallengeId}
                highest={(threeDRecords.highestGeoChallenge ?? 0) + 1} freeLabel="Free Play"
                detail={geoChallengeId === 0 ? 'Sandbox — build, balance, break, play · All materials' : `${GEO_CHALLENGES[geoChallengeId - 1].title}: ${GEO_CHALLENGES[geoChallengeId - 1].objective} · ${materialNoteForGeoChallenge(geoChallengeId)}`}
                onSelect={(n) => { SFX.uiClick(); setGeoChallengeId(n); }} />
            )}
            <div className="relative flex-1 min-h-0">
            <Suspense fallback={<SectionLoading label={section === 'geo' ? 'Geo' : section === 'blast' ? 'Blast' : 'Tower'} />}>
        {section === 'blast' && (
          <GeoViewport
            key={`standalone-blast-${blastArena}-${blastLevel}`}
            mode="blast"
            arenaShape={blastArena}
            onArenaShapeChange={(shape) => { setBlastArena(shape); const first = BLAST_LEVELS.find((l) => l.shape === shape); if (first && BLAST_LEVELS[blastLevel - 1].shape !== shape) setBlastLevel(first.level); }}
            stageLabel={`Blast Level ${blastLevel} · ${BLAST_LEVELS[blastLevel - 1].name}`}
            goalPlanes={BLAST_LEVELS[blastLevel - 1].goalPlanes}
            materialPool={materialPoolForLevel(blastLevel)}
            featuredMaterial={newMaterialForLevel(blastLevel)}
            materialNote={materialNoteForLevel(blastLevel)}
            onBlastProgress={recordBlastProgress}
            onBlastWin={(score, planes) => {
              recordBlastProgress(planes, score);
              unlockSegmentLevel('highestBlastLevel', Math.min(BLAST_LEVELS.length, blastLevel + 1));
            }}
            onNextStage={() => {
              const n = Math.min(BLAST_LEVELS.length, blastLevel + 1);
              setBlastLevel(n); setBlastArena(BLAST_LEVELS[n - 1].shape);
            }}
            nextStageLabel={`Level ${Math.min(BLAST_LEVELS.length, blastLevel + 1)}`}
            onScoreSubmit={({ category, score, detail }) =>
              submitLeaderboardCandidate(category, score, detail)
            }
            bindings={bindings}
          />
        )}
        {section === 'tower' && (
          <GeoViewport
            key={`standalone-tower-${towerLevel}`}
            mode="tower"
            stageLabel={`Tower Level ${towerLevel} · ${TOWER_LEVELS[towerLevel - 1].name}`}
            targetMeters={TOWER_LEVELS[towerLevel - 1].targetMeters}
            baseSize={TOWER_LEVELS[towerLevel - 1].baseSize}
            materialPool={materialPoolForLevel(towerLevel)}
            featuredMaterial={newMaterialForLevel(towerLevel)}
            materialNote={materialNoteForLevel(towerLevel)}
            onTowerBest={recordTowerBest}
            onTowerWin={(h) => {
              recordTowerBest(h);
              unlockSegmentLevel('highestTowerLevel', Math.min(TOWER_LEVELS.length, towerLevel + 1));
            }}
            onNextStage={() => setTowerLevel((l) => Math.min(TOWER_LEVELS.length, l + 1))}
            nextStageLabel={`Level ${Math.min(TOWER_LEVELS.length, towerLevel + 1)}`}
            onScoreSubmit={({ category, score, detail }) =>
              submitLeaderboardCandidate(category, score, detail)
            }
            bindings={bindings}
          />
        )}
        {section === 'geo' && (
          <GeoViewport key={`geo-${geoChallengeId}`} mode="playground" bindings={bindings}
            geoChallenge={geoChallengeId === 0 ? null : GEO_CHALLENGES[geoChallengeId - 1]}
            materialPool={materialPoolForGeoChallenge(geoChallengeId === 0 ? null : geoChallengeId)}
            featuredMaterial={newMaterialForGeoChallenge(geoChallengeId === 0 ? null : geoChallengeId)}
            materialNote={materialNoteForGeoChallenge(geoChallengeId === 0 ? null : geoChallengeId)}
            onGeoChallengeComplete={(id) => {
              unlockSegmentLevel('highestGeoChallenge', id);
              setToast({ title: `Geo challenge complete: ${GEO_CHALLENGES[id - 1].title}`, key: Date.now() });
              SFX.stageClear();
            }} />
        )}
            </Suspense>
            </div>
          </div>
        )}
        </ErrorBoundary>
      </div>

      {/* Build marker footer — merged build vs. stale build, at a glance */}
      <footer
        className={`shrink-0 border-t border-slate-800/80 bg-[#0a0f1a] px-3 sm:px-6 flex items-center justify-between gap-3 text-slate-500 ${
          isCompactHeight ? 'h-4 text-[9px]' : 'h-5 text-[10px]'
        }`}
      >
        <span className="font-mono-num whitespace-nowrap">Tessera · {BUILD_MARKER}</span>
        <span className="hidden sm:inline whitespace-nowrap truncate">
          Classic · Campaign · Blast · Tower · Geo — no ads, no accounts, no tracking
        </span>
      </footer>

      {/* Unified Records & Achievements Modal */}
      <SettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        bindings={bindings}
        onBindingsChange={setBindings}
        musicOn={musicOn}
        onMusicOnChange={setMusicOn}
        musicVolume={musicVolume}
        onMusicVolumeChange={setMusicVolume}
        muted={muted}
        onMutedChange={setMuted}
        ghostMode={ghostMode}
        onGhostModeChange={setGhostMode}
        dasMs={dasMs}
        onDasMsChange={setDasMs}
        arrMs={arrMs}
        onArrMsChange={setArrMs}
      />

      <HelpModal open={showHelp} onClose={() => setShowHelp(false)} bindings={bindings} />
      <AboutModal open={showAbout} onClose={() => setShowAbout(false)} buildMarker={BUILD_MARKER} />

      <NameEntryModal
        open={pendingScore !== null}
        category={pendingScore?.category ?? 'classic-standard'}
        score={pendingScore?.score ?? 0}
        detail={pendingScore?.detail ?? ''}
        rank={
          pendingScore
            ? rankForScore(leaderboard, pendingScore.category, pendingScore.score)
            : 1
        }
        defaultName={playerName}
        onSave={handleSaveScore}
        onSkip={() => setPendingScore(null)}
      />

      <AwardsModal
        open={showAwards}
        onClose={() => setShowAwards(false)}
        highScores={highScores}
        threeDRecords={threeDRecords}
        unlocked={unlocked}
        leaderboard={leaderboard}
        playerName={playerName}
        onPlayerNameChange={updatePlayerName}
        onClearCategory={handleClearLeaderboardCategory}
        initialTab={awardsTab}
      />
    </div>
    </>
  );
}
