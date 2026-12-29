import { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Volume2, VolumeX, Trophy, Settings, CircleHelp, Info, Box, Cylinder, Pyramid, Lock, Menu, X, Calendar } from 'lucide-react';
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
import {
  STORAGE_KEY_STARS,
  computeBlastStars,
  computeTowerStars,
  getStars,
  recordStars,
  type StarMap,
} from './game/stars';
import {
  STORAGE_KEY_DAILY,
  dailyDoneCount,
  getDailyChallenges,
  todayKey,
  type DailyLog,
} from './game/daily';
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
  showTouchPad?: boolean;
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
export const BUILD_MARKER = 'merged build 2026-12-29 · phase4-daily';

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
  endlessActive?: boolean; onEndlessSelect?: () => void;
  starsFor?: (n: number) => number;
  itemMeta?: (n: number) => { icon?: React.ReactNode; label?: string; title?: string };
}> = ({ label, count, current, highest, detail, onSelect, freeLabel, endlessActive, onEndlessSelect, starsFor, itemMeta }) => (
  <div className="shrink-0 border-b border-slate-800/80 bg-[#0b101c] px-2 sm:px-6 py-1.5 flex items-center gap-1.5 overflow-x-auto">
    <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-500 whitespace-nowrap">{label}</span>
    {freeLabel && (
      <button type="button" onClick={() => onSelect(0)}
        className={`px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap border ${current === 0 ? 'bg-amber-400 text-slate-900 border-amber-300' : 'text-slate-300 border-slate-700 hover:bg-slate-800'}`}>
        {freeLabel}
      </button>
    )}
    {onEndlessSelect && (
      <button type="button" onClick={onEndlessSelect}
        className={`px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border ${endlessActive ? 'bg-sky-400 text-slate-900 border-sky-300' : 'text-sky-300 border-sky-500/40 hover:bg-slate-800'}`}>
        ∞ Endless
      </button>
    )}
    {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
      const locked = n > highest;
      const meta = itemMeta?.(n);
      const stars = !locked ? (starsFor?.(n) ?? 0) : 0;
      const selected = !endlessActive && current === n;
      return (
        <button key={n} type="button" disabled={locked} onClick={() => onSelect(n)}
          title={locked ? `${meta?.title ?? `Level ${n}`} — finish level ${n - 1} to unlock` : `${meta?.title ?? `Level ${n}`}${stars > 0 ? ` · ${stars}/3★` : ''}`}
          aria-label={meta?.title ?? `Level ${n}`}
          className={`${meta?.label || stars > 0 ? 'px-2 gap-1' : 'w-7'} h-7 shrink-0 rounded-lg text-[11px] font-semibold border flex items-center justify-center ${selected ? 'bg-amber-400 text-slate-900 border-amber-300' : locked ? 'text-slate-500 border-slate-800 cursor-not-allowed' : 'text-slate-200 border-slate-700 hover:bg-slate-800'}`}>
          {meta?.icon}
          <span>{n}{meta?.label ? ` ${meta.label}` : ''}</span>
          {stars > 0 && (
            <span className={`text-[9px] tracking-tighter ${selected ? 'text-amber-900' : 'text-amber-400'}`}>
              {'★'.repeat(stars)}
            </span>
          )}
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
  const [blastEndless, setBlastEndless] = useState(false);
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

  const [starMap, setStarMap] = useState<StarMap>(() =>
    storageGet<StarMap>(STORAGE_KEY_STARS, {}),
  );

  const awardStars = useCallback(
    (segment: 'blast' | 'tower' | 'campaign' | 'geo', lvl: number, earned: number) => {
      if (earned <= 0) return;
      setStarMap((prev) => {
        const next = recordStars(prev, segment, lvl, earned);
        if (next === prev) return prev;
        storageSet(STORAGE_KEY_STARS, next);
        return next;
      });
    },
    [],
  );

  const recordSprintBest = useCallback((mode: ModeKey, elapsedMs: number) => {
    setThreeDRecords((prev) => {
      const curBest = prev.sprintBestMs?.[mode];
      if (curBest !== undefined && elapsedMs >= curBest) return prev;
      const next: ThreeDRecords = {
        ...prev,
        sprintBestMs: { ...(prev.sprintBestMs ?? {}), [mode]: Math.round(elapsedMs) },
      };
      storageSet(STORAGE_KEY_3D_RECORDS, next);
      return next;
    });
  }, []);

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
  const [awardsTab, setAwardsTab] = useState<'awards' | 'leaderboard' | 'daily'>('leaderboard');

  const [dailyLog, setDailyLog] = useState<DailyLog>(() =>
    storageGet<DailyLog>(STORAGE_KEY_DAILY, {}),
  );

  const recordDailyProgress = useCallback(
    (kind: 'classic' | 'blast' | 'tower', value: number, detail: string) => {
      if (!Number.isFinite(value) || value <= 0) return;
      const key = todayKey();
      setDailyLog((prev) => {
        const cur = prev[key] ?? {};
        let nextEntry = cur;
        if (kind === 'classic' && value > (cur.classic?.score ?? 0)) {
          nextEntry = { ...cur, classic: { score: Math.round(value), detail } };
        } else if (kind === 'blast' && value > (cur.blast?.score ?? 0)) {
          nextEntry = { ...cur, blast: { score: Math.round(value), detail } };
        } else if (kind === 'tower' && value > (cur.tower?.height ?? 0)) {
          nextEntry = { ...cur, tower: { height: Number(value.toFixed(1)), detail } };
        }
        if (nextEntry === cur) return prev;
        const next = { ...prev, [key]: nextEntry };
        storageSet(STORAGE_KEY_DAILY, next);
        return next;
      });
    },
    [],
  );

  const launchDaily = useCallback((kind: 'classic' | 'blast' | 'tower') => {
    const daily = getDailyChallenges(todayKey());
    if (kind === 'classic') {
      setClassicMode(daily.classic.mode);
      setClassicLevel(daily.classic.startLevel);
      setSection('classic');
    } else if (kind === 'blast') {
      setBlastEndless(false);
      setBlastArena(daily.blast.shape);
      const match = BLAST_LEVELS.find((l) => l.shape === daily.blast.shape);
      if (match) setBlastLevel(match.level);
      setSection('blast');
    } else {
      setTowerLevel(1);
      setSection('tower');
    }
    SFX.uiClick();
  }, []);

  const [toast, setToast] = useState<{ title: string; key: number } | null>(null);
  const [showAwards, setShowAwards] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);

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

  const [showTouchPad, setShowTouchPad] = useState<boolean>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return saved.showTouchPad !== false;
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
    storageSet(STORAGE_KEY_SETTINGS, {
      muted,
      ghostMode,
      bindings,
      musicOn,
      musicVolume,
      dasMs,
      arrMs,
      showTouchPad,
    });
  }, [muted, ghostMode, bindings, musicOn, musicVolume, dasMs, arrMs, showTouchPad]);

  // Sync music BPM gently with active section/level; reset to base tempo in menus/Campaign/Geo sandbox.
  useEffect(() => {
    if (section === 'blast') MUSIC.setLevel(Math.min(10, blastLevel));
    else if (section === 'tower') MUSIC.setLevel(Math.min(10, towerLevel));
    else if (section === 'geo' || section === 'campaign') MUSIC.setLevel(1);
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
        setShowDrawer(false);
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

      {/* Minimal Arcade Top Navigation Bar */}
      <header
        className={`shrink-0 px-2.5 sm:px-4 lg:px-6 border-b border-slate-800/90 bg-[#0a0f1a] flex items-center justify-between gap-2 sm:gap-4 lg:gap-8 z-30 ${
          isCompactHeight ? 'h-11' : 'h-14 sm:h-16 lg:h-[4.5rem]'
        }`}
      >
        {/* Zone 1: Gemini logo lockup */}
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
            sizes="(max-width: 639px) 96px, 200px"
            alt="Tessera — 3D Block Blast & Tower Game"
            className={`${isCompactHeight ? 'h-8' : 'h-8 sm:h-11 lg:h-14'} w-auto max-w-[78px] min-[420px]:max-w-[100px] sm:max-w-[140px] lg:max-w-[200px] object-contain`}
            draggable={false}
          />
        </button>

        {/* Zone 2: Centered Single-Line Progression Navigation */}
        <nav
          aria-label="Game Modes"
          className="flex-1 flex items-center justify-center gap-2.5 min-[420px]:gap-4 sm:gap-6 lg:gap-8 overflow-x-auto h-full min-w-0"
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
                className={`relative h-full flex items-center text-[11px] min-[420px]:text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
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

        {/* Zone 3: Single Slide-Out Menu Drawer Button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              SFX.uiClick();
              setShowDrawer(true);
            }}
            className="btn-tactile h-8 w-8 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-slate-200 hover:text-white shrink-0"
            title="Menu — Scores, Settings, Help & About"
            aria-label="Open menu"
            aria-expanded={showDrawer}
          >
            <Menu className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>
        </div>
      </header>

      {/* Slide-out Arcade Utility Drawer */}
      {showDrawer && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex justify-end"
          onClick={() => setShowDrawer(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Tessera Menu"
            onClick={(e) => e.stopPropagation()}
            className="w-64 max-w-[82vw] h-full bg-[#0b101c] border-l border-slate-800 shadow-2xl flex flex-col"
          >
            <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <span className="font-display text-sm font-bold text-white tracking-wide">Menu</span>
              <button
                type="button"
                autoFocus
                onClick={() => setShowDrawer(false)}
                className="btn-tactile w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 flex-1 overflow-y-auto space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  SFX.uiClick();
                  setShowDrawer(false);
                  setAwardsTab('daily');
                  setShowAwards(true);
                }}
                className="w-full btn-tactile rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-white"
              >
                <span className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-sky-300" />
                  <span>Harbor Daily</span>
                </span>
                <span className="font-mono-num text-[11px] text-amber-300">
                  {dailyDoneCount(dailyLog[todayKey()])}/3
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  SFX.uiClick();
                  setShowDrawer(false);
                  setAwardsTab('leaderboard');
                  setShowAwards(true);
                }}
                className="w-full btn-tactile rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-white"
              >
                <span className="flex items-center gap-2.5">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <span>Scores</span>
                </span>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {unlockedCount}/{ACHIEVEMENTS_DEF.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMuted((m) => !m);
                }}
                className="w-full btn-tactile rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-200"
              >
                <span className="flex items-center gap-2.5">
                  {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-sky-300" />}
                  <span>{muted ? 'Unmute Audio' : 'Mute Audio'}</span>
                </span>
                <span className="font-mono-num text-[10px] text-slate-500">M</span>
              </button>

              <div className="my-2 border-t border-slate-800/80" />

              <button
                type="button"
                onClick={() => {
                  SFX.uiClick();
                  setShowDrawer(false);
                  setShowSettings(true);
                }}
                className="w-full btn-tactile rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-200"
              >
                <Settings className="w-4 h-4 text-sky-300" />
                <span>Settings</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  SFX.uiClick();
                  setShowDrawer(false);
                  setShowHelp(true);
                }}
                className="w-full btn-tactile rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-200"
              >
                <CircleHelp className="w-4 h-4 text-sky-300" />
                <span>Help</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  SFX.uiClick();
                  setShowDrawer(false);
                  setShowAbout(true);
                }}
                className="w-full btn-tactile rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-200"
              >
                <Info className="w-4 h-4 text-sky-300" />
                <span>About</span>
              </button>
            </div>

            <div className="px-4 py-3 border-t border-slate-800/80 text-[10px] font-mono-num text-slate-500">
              {BUILD_MARKER}
            </div>
          </aside>
        </div>
      )}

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
            onGameOver={({ mode, score, lines, level }) => {
              recordDailyProgress('classic', score, `L${level} · ${lines} lines`);
              submitLeaderboardCandidate(
                mode === 'expert' ? 'classic-expert' : mode === 'master' ? 'classic-master' : 'classic-standard',
                score,
                `L${level} · ${lines} lines`,
              );
            }}
            sprintBestMs={threeDRecords.sprintBestMs}
            onSprintComplete={recordSprintBest}
            dasMs={dasMs}
            arrMs={arrMs}
            showTouchPad={showTouchPad}
            onShowTouchPadChange={setShowTouchPad}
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
            dasMs={dasMs}
            arrMs={arrMs}
            showTouchPad={showTouchPad}
            onShowTouchPadChange={setShowTouchPad}
          />
          </Suspense>
        )}

        {(section === 'blast' || section === 'tower' || section === 'geo') && (
          <div className="flex flex-col w-full h-full min-h-0">
            {section === 'blast' && (
              <LevelBar label="Blast" count={BLAST_LEVELS.length} current={blastLevel}
                highest={Math.max(3, threeDRecords.highestBlastLevel ?? 1)}
                endlessActive={blastEndless}
                onEndlessSelect={() => { SFX.uiClick(); setBlastEndless(true); }}
                starsFor={(n) => getStars(starMap, 'blast', n)}
                detail={blastEndless
                  ? `Endless Arcade · ${SHAPE_BLURB[blastArena]} · All materials · Chase the high score!`
                  : `Level ${blastLevel} · ${BLAST_LEVELS[blastLevel - 1].name} · ${SHAPE_BLURB[BLAST_LEVELS[blastLevel - 1].shape]} · clear ${BLAST_LEVELS[blastLevel - 1].goalPlanes} ${BLAST_LEVELS[blastLevel - 1].shape === 'cylinder' ? 'ring' : BLAST_LEVELS[blastLevel - 1].shape === 'pyramid' ? 'tier' : 'plane'}${BLAST_LEVELS[blastLevel - 1].goalPlanes === 1 ? '' : 's'} · ${materialNoteForLevel(blastLevel)} · Levels 1–3 open: Cube, Cylinder, Pyramid`}
                itemMeta={(n) => { const l = BLAST_LEVELS[n - 1]; return { icon: SHAPE_ICONS[l.shape], label: l.shape === 'cylinder' ? 'Cylinder' : l.shape === 'pyramid' ? 'Pyramid' : 'Cube', title: `Level ${n} · ${l.name} · ${SHAPE_BLURB[l.shape]}` }; }}
                onSelect={(n) => { SFX.uiClick(); setBlastEndless(false); setBlastLevel(n); setBlastArena(BLAST_LEVELS[n - 1].shape); }} />
            )}
            {section === 'tower' && (
              <LevelBar label="Tower" count={TOWER_LEVELS.length} current={towerLevel}
                highest={threeDRecords.highestTowerLevel ?? 1}
                starsFor={(n) => getStars(starMap, 'tower', n)}
                detail={`Level ${towerLevel} · ${TOWER_LEVELS[towerLevel - 1].name} · reach ${TOWER_LEVELS[towerLevel - 1].targetMeters.toFixed(1)} m · ${materialNoteForLevel(towerLevel)}`}
                onSelect={(n) => { SFX.uiClick(); setTowerLevel(n); }} />
            )}
            {section === 'geo' && (
              <LevelBar label="Geo" count={GEO_CHALLENGES.length} current={geoChallengeId}
                highest={(threeDRecords.highestGeoChallenge ?? 0) + 1} freeLabel="Free Play"
                starsFor={(n) => getStars(starMap, 'geo', n)}
                detail={geoChallengeId === 0 ? 'Sandbox — build, balance, break, play · All materials' : `${GEO_CHALLENGES[geoChallengeId - 1].title}: ${GEO_CHALLENGES[geoChallengeId - 1].objective} · ${materialNoteForGeoChallenge(geoChallengeId)}`}
                onSelect={(n) => { SFX.uiClick(); setGeoChallengeId(n); }} />
            )}
            <div className="relative flex-1 min-h-0">
            <Suspense fallback={<SectionLoading label={section === 'geo' ? 'Geo' : section === 'blast' ? 'Blast' : 'Tower'} />}>
        {section === 'blast' && (
          <GeoViewport
            key={`standalone-blast-${blastEndless ? 'endless' : blastLevel}-${blastArena}`}
            mode="blast"
            arenaShape={blastArena}
            onArenaShapeChange={(shape) => {
              setBlastArena(shape);
              if (!blastEndless) {
                const first = BLAST_LEVELS.find((l) => l.shape === shape);
                if (first && BLAST_LEVELS[blastLevel - 1].shape !== shape) setBlastLevel(first.level);
              }
            }}
            stageLabel={blastEndless ? `Blast Endless · ${blastArena}` : `Blast Level ${blastLevel} · ${BLAST_LEVELS[blastLevel - 1].name}`}
            goalPlanes={blastEndless ? 999 : BLAST_LEVELS[blastLevel - 1].goalPlanes}
            materialPool={blastEndless ? materialPoolForLevel(11) : materialPoolForLevel(blastLevel)}
            featuredMaterial={blastEndless ? null : newMaterialForLevel(blastLevel)}
            materialNote={blastEndless ? 'All materials · Endless Arcade' : materialNoteForLevel(blastLevel)}
            onBlastProgress={recordBlastProgress}
            onBlastWin={(score, planes) => {
              recordBlastProgress(planes, score);
              if (!blastEndless) {
                awardStars(
                  'blast',
                  blastLevel,
                  computeBlastStars({
                    won: true,
                    buriedHoles: 0,
                    score,
                    goalPlanes: planes,
                    planeCapacity: blastArena === 'cylinder' ? 12 : 64,
                  }),
                );
                unlockSegmentLevel('highestBlastLevel', Math.min(BLAST_LEVELS.length, blastLevel + 1));
              }
            }}
            onNextStage={() => {
              const n = Math.min(BLAST_LEVELS.length, blastLevel + 1);
              setBlastEndless(false);
              setBlastLevel(n); setBlastArena(BLAST_LEVELS[n - 1].shape);
            }}
            nextStageLabel={`Level ${Math.min(BLAST_LEVELS.length, blastLevel + 1)}`}
            onScoreSubmit={({ category, score, detail }) => {
              recordDailyProgress(category === 'tower' ? 'tower' : 'blast', score, detail);
              submitLeaderboardCandidate(category, score, detail);
            }}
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
            pbHeight={threeDRecords.towerBestHeight}
            materialPool={materialPoolForLevel(towerLevel)}
            featuredMaterial={newMaterialForLevel(towerLevel)}
            materialNote={materialNoteForLevel(towerLevel)}
            onTowerBest={recordTowerBest}
            onTowerWin={(h) => {
              recordTowerBest(h);
              awardStars(
                'tower',
                towerLevel,
                computeTowerStars({
                  won: true,
                  fallen: 0,
                  bestHeight: h,
                  targetHeight: TOWER_LEVELS[towerLevel - 1].targetMeters,
                }),
              );
              unlockSegmentLevel('highestTowerLevel', Math.min(TOWER_LEVELS.length, towerLevel + 1));
            }}
            onNextStage={() => setTowerLevel((l) => Math.min(TOWER_LEVELS.length, l + 1))}
            nextStageLabel={`Level ${Math.min(TOWER_LEVELS.length, towerLevel + 1)}`}
            onScoreSubmit={({ category, score, detail }) => {
              recordDailyProgress('tower', score, detail);
              submitLeaderboardCandidate(category, score, detail);
            }}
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
              awardStars('geo', id, 3);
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
        starMap={starMap}
        dailyLog={dailyLog}
        onLaunchDaily={launchDaily}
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
