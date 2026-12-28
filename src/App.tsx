import { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Volume2, VolumeX, Trophy, Keyboard } from 'lucide-react';
import {
  ACHIEVEMENTS_DEF,
  DEFAULT_3D_RECORDS,
  STORAGE_KEY_3D_RECORDS,
  STORAGE_KEY_ACHIEVEMENTS,
  STORAGE_KEY_SETTINGS,
  STORAGE_KEY_STATS,
  type AppSection,
  type GeoSection,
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
import { FallingBoard, type GhostMode } from './components/FallingBoard';
// Campaign and Geo are code-split so Classic first paint stays light;
// Three.js/Rapier only download behind the Campaign 3D stages / Geo door.
const CampaignView = lazy(() =>
  import('./components/CampaignView').then((m) => ({ default: m.CampaignView })),
);
const GeoViewport = lazy(() =>
  import('./components/GeoViewport').then((m) => ({ default: m.GeoViewport })),
);
import { AwardsModal } from './components/AwardsModal';
import { SettingsModal } from './components/SettingsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useViewportLayout } from './hooks/useViewportLayout';
import type { BlastArenaShape } from './geo/host';

interface PersistedSettings {
  muted?: boolean;
  ghostMode?: GhostMode;
  bindings?: BindingMap;
  musicOn?: boolean;
  musicVolume?: number;
}

// Hierarchy (locked 2026-12-27, reaffirmed 2026-12-28): Classic and
// Campaign up front; Geo is the subordinate sandbox behind ONE door —
// Blast / Tower / playground are sections inside it, not top-level peers.
const NAV_ITEMS: Array<{ key: AppSection; label: string }> = [
  { key: 'classic', label: 'Classic' },
  { key: 'campaign', label: 'Campaign' },
  { key: 'geo', label: 'Geo Sandbox' },
];

const GEO_ITEMS: Array<{ key: GeoSection; label: string }> = [
  { key: 'blast', label: 'Blast' },
  { key: 'tower', label: 'Tower' },
  { key: 'sandbox', label: 'Playground' },
];

/** Visible build marker so a merged build is never mistaken for a stale one. */
export const BUILD_MARKER = 'merged build 2026-12-28 · chiptune';

const SectionLoading: React.FC<{ label: string }> = ({ label }) => (
  <div className="w-full h-full flex items-center justify-center bg-[#070b14] text-slate-300">
    <div className="text-center">
      <div className="font-display text-lg font-bold text-white mb-1">{label}</div>
      <div className="text-xs text-slate-400">Loading…</div>
    </div>
  </div>
);

export default function App() {
  const [section, setSection] = useState<AppSection>('classic');
  const [geoSection, setGeoSection] = useState<GeoSection>('blast');
  const [classicMode, setClassicMode] = useState<ModeKey>('standard');
  const [blastLevel, setBlastLevel] = useState(1);
  const [blastArena, setBlastArena] = useState<BlastArenaShape>('cube');
  const [towerLevel, setTowerLevel] = useState(1);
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

  const [threeDRecords, setThreeDRecords] = useState<ThreeDRecords>(() =>
    storageGet<ThreeDRecords>(STORAGE_KEY_3D_RECORDS, DEFAULT_3D_RECORDS),
  );

  const [unlocked, setUnlocked] = useState<Record<string, boolean>>(() =>
    storageGet<Record<string, boolean>>(STORAGE_KEY_ACHIEVEMENTS, {}),
  );

  const [toast, setToast] = useState<{ title: string; key: number } | null>(null);
  const [showAwards, setShowAwards] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const [musicOn, setMusicOn] = useState<boolean>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return saved.musicOn !== false; // music on by default
  });
  const [musicVolume, setMusicVolume] = useState<number>(() => {
    const saved = storageGet<PersistedSettings>(STORAGE_KEY_SETTINGS, {});
    return typeof saved.musicVolume === 'number' ? saved.musicVolume : 0.7;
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
    storageSet(STORAGE_KEY_SETTINGS, { muted, ghostMode, bindings, musicOn, musicVolume });
  }, [muted, ghostMode, bindings, musicOn, musicVolume]);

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

  const cycleGhostMode = useCallback(() => {
    setGhostMode((prev) => (prev === 'outline' ? 'solid' : prev === 'solid' ? 'off' : 'outline'));
  }, []);

  const unlockedCount = ACHIEVEMENTS_DEF.filter((a) => unlocked[a.id]).length;

  return (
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
        className={`shrink-0 px-3 sm:px-6 border-b border-slate-800/90 bg-[#0a0f1a] flex items-center justify-between gap-2.5 sm:gap-8 z-30 ${
          isCompactHeight ? 'h-10' : 'h-12 sm:h-14'
        }`}
      >
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            SFX.uiClick();
            setSection('classic');
          }}
          className="flex items-center gap-2 whitespace-nowrap shrink-0 text-left group"
          aria-label="Tessera Home"
        >
          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1.2" />
              <rect x="14" y="3" width="7" height="7" rx="1.2" opacity="0.7" />
              <rect x="3" y="14" width="7" height="7" rx="1.2" opacity="0.7" />
              <rect x="14" y="14" width="7" height="7" rx="1.2" />
            </svg>
          </span>
          <span className="hidden sm:inline font-display text-lg font-extrabold tracking-tight text-white">
            Tessera
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Text Mode Navigation */}
        <nav
          aria-label="Game Modes"
          className="flex items-center gap-3.5 sm:gap-7 overflow-x-auto h-full min-w-0"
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
                className={`relative h-full flex items-center text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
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
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="btn-tactile w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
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
            className="btn-tactile w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
            title="Settings — key bindings"
            aria-label="Settings — key bindings"
          >
            <Keyboard className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              SFX.uiClick();
              setShowAwards(true);
            }}
            className="btn-tactile h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold text-slate-100 flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">Awards</span>
            <span className="font-mono-num text-slate-400">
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

        {section === 'geo' && (
          <div className="flex flex-col w-full h-full min-h-0">
            {/* Geo door: Blast / Tower / Playground live inside the sandbox. */}
            <div className="shrink-0 border-b border-slate-800/80 bg-[#0b101c] px-3 sm:px-6 py-1.5 flex items-center gap-2 overflow-x-auto">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-500 whitespace-nowrap">
                Geo Sandbox
              </span>
              {GEO_ITEMS.map((item) => {
                const active = geoSection === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      SFX.uiClick();
                      setGeoSection(item.key);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border ${
                      active
                        ? 'bg-sky-500/18 text-sky-200 border-sky-400/50'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              <span className="ml-auto hidden md:inline text-[11px] text-slate-500 whitespace-nowrap">
                The playground inside Tessera — back of the bus, on purpose.
              </span>
            </div>
            <div className="relative flex-1 min-h-0">
            <Suspense fallback={<SectionLoading label="Geo Sandbox" />}>
        {geoSection === 'blast' && (
          <GeoViewport
            key={`standalone-blast-${blastArena}-${blastLevel}`}
            mode="blast"
            arenaShape={blastArena}
            onArenaShapeChange={setBlastArena}
            stageLabel={
              blastArena === 'cylinder'
                ? `Cylinder 3D · Ring ${blastLevel}`
                : blastArena === 'pyramid'
                  ? `Pyramid 3D · Tier ${blastLevel}`
                  : `Blast 3D · Challenge ${blastLevel}`
            }
            goalPlanes={
              blastArena === 'cylinder'
                ? Math.min(5, blastLevel + 1)
                : Math.min(5, blastLevel)
            }
            onBlastProgress={recordBlastProgress}
            onBlastWin={(score, planes) => recordBlastProgress(planes, score)}
            onNextStage={() => setBlastLevel((l) => l + 1)}
            nextStageLabel={`Challenge ${blastLevel + 1}`}
            bindings={bindings}
          />
        )}

        {geoSection === 'tower' && (
          <GeoViewport
            key={`standalone-tower-${towerLevel}`}
            mode="tower"
            stageLabel={`Tower 3D · Height ${towerLevel}`}
            targetMeters={Number((4.2 + (towerLevel - 1) * 1.2).toFixed(1))}
            baseSize={Math.max(5.2, 8.8 - (towerLevel - 1) * 0.5)}
            onTowerBest={recordTowerBest}
            onTowerWin={(h) => recordTowerBest(h)}
            onNextStage={() => setTowerLevel((l) => l + 1)}
            nextStageLabel={`Height ${(4.2 + towerLevel * 1.2).toFixed(1)} m`}
            bindings={bindings}
          />
        )}

        {geoSection === 'sandbox' && <GeoViewport mode="playground" bindings={bindings} />}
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
          Classic · Campaign · Geo Sandbox — no ads, no accounts, no tracking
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
      />

      <AwardsModal
        open={showAwards}
        onClose={() => setShowAwards(false)}
        highScores={highScores}
        threeDRecords={threeDRecords}
        unlocked={unlocked}
      />
    </div>
  );
}
