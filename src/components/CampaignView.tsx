import React, { useState, useCallback, useEffect, Suspense, lazy } from 'react';
import { ArrowRight, Check, Layers, Box, Building2 } from 'lucide-react';
import { getCampaignStage, type ModeKey } from '../game/engine';
import { materialNoteForCampaignStage, materialPoolForCampaignStage, newMaterialForLevel } from '../game/levels';
import { FallingBoard, type GhostMode } from './FallingBoard';
import { actionForKey, defaultBindings, type BindingMap } from '../game/bindings';
// Geo (Three.js + Rapier) is code-split: Campaign falling stages and the
// Classic first paint never download it. It loads when a 3D stage opens.
const GeoViewport = lazy(() =>
  import('./GeoViewport').then((m) => ({ default: m.GeoViewport })),
);

const GeoLoading: React.FC = () => (
  <div className="w-full h-full flex items-center justify-center bg-[#070b14] text-slate-300">
    <div className="text-center">
      <div className="font-display text-lg font-bold text-white mb-1">Opening Geo…</div>
      <div className="text-xs text-slate-400">Loading the 3D sandbox chunk.</div>
    </div>
  </div>
);

interface CampaignViewProps {
  highestUnlocked: number;
  onUnlockStage: (stage: number) => void;
  highScores: Record<ModeKey, number>;
  onRecordHighScore: (mode: ModeKey, score: number) => void;
  onUnlockAchievement: (id: string) => void;
  onBlastProgress: (planesCleared: number, score: number) => void;
  onTowerBest: (height: number) => void;
  ghostMode: GhostMode;
  onCycleGhostMode: () => void;
  bindings?: BindingMap;
  dasMs?: number;
  arrMs?: number;
  showTouchPad?: boolean;
  onShowTouchPadChange?: (show: boolean) => void;
}

export const CampaignView: React.FC<CampaignViewProps> = ({
  highestUnlocked,
  onUnlockStage,
  highScores,
  onRecordHighScore,
  onUnlockAchievement,
  onBlastProgress,
  onTowerBest,
  ghostMode,
  onCycleGhostMode,
  bindings = defaultBindings(),
  dasMs = 140,
  arrMs = 35,
  showTouchPad,
  onShowTouchPadChange,
}) => {
  const [currentStageNum, setCurrentStageNum] = useState<number>(Math.max(1, highestUnlocked));
  const [showBriefing, setShowBriefing] = useState<boolean>(true);
  const [justCompleted, setJustCompleted] = useState<{
    stage: number;
    summary: string;
  } | null>(null);

  const stage = getCampaignStage(currentStageNum);

  // Briefing keyboard nav: place/confirm key starts the stage.
  useEffect(() => {
    if (!showBriefing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const action = actionForKey(bindings, 'geo', e.key);
      if (action === 'geo.place') {
        e.preventDefault();
        setShowBriefing(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showBriefing, bindings]);

  const advanceToStage = useCallback(
    (nextStage: number, earned = true) => {
      setJustCompleted(null);
      setCurrentStageNum(nextStage);
      onUnlockStage(nextStage);
      if (earned) {
        if (nextStage >= 4) onUnlockAchievement('dimension_shift');
        if (nextStage >= 6) onUnlockAchievement('harbor_architect');
      }
      setShowBriefing(true);
    },
    [onUnlockStage, onUnlockAchievement],
  );

  const handleFallingComplete = useCallback(
    (score: number, lines: number) => {
      const next = currentStageNum + 1;
      onUnlockStage(next);
      if (next >= 4) onUnlockAchievement('dimension_shift');
      setJustCompleted({
        stage: currentStageNum,
        summary: `Cleared ${lines} lines · ${score.toLocaleString()} pts`,
      });
    },
    [currentStageNum, onUnlockStage, onUnlockAchievement],
  );

  const handleBlastWin = useCallback(
    (score: number, planes: number) => {
      onBlastProgress(planes, score);
      const next = currentStageNum + 1;
      onUnlockStage(next);
      if (next >= 6) onUnlockAchievement('harbor_architect');
    },
    [currentStageNum, onBlastProgress, onUnlockStage, onUnlockAchievement],
  );

  const handleTowerWin = useCallback(
    (height: number) => {
      onTowerBest(height);
      const next = currentStageNum + 1;
      onUnlockStage(next);
      if (next >= 6) onUnlockAchievement('harbor_architect');
    },
    [currentStageNum, onTowerBest, onUnlockStage, onUnlockAchievement],
  );

  const stageIcon = (kind: 'falling' | 'blast' | 'tower') => {
    if (kind === 'falling') return <Layers className="w-3.5 h-3.5" />;
    if (kind === 'blast') return <Box className="w-3.5 h-3.5" />;
    return <Building2 className="w-3.5 h-3.5" />;
  };

  return (
    <div className="flex flex-col w-full h-full min-h-0">
      {/* Slim Campaign Progression Strip */}
      <div className="shrink-0 border-b border-slate-800/80 bg-[#0b101c] px-3 sm:px-6 py-2">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            {Array.from(
              { length: Math.max(6, highestUnlocked, currentStageNum) },
              (_, i) => i + 1,
            ).map((num) => {
              const info = getCampaignStage(num);
              const isCurrent = num === currentStageNum;
              const isUnlocked = num <= Math.max(highestUnlocked, currentStageNum);
              const isCleared = num < highestUnlocked;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => {
                    setJustCompleted(null);
                    setCurrentStageNum(num);
                    setShowBriefing(true);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    isCurrent
                      ? 'bg-amber-400/18 text-amber-300 border border-amber-400/50'
                      : isUnlocked
                        ? 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent'
                        : 'text-slate-600 cursor-not-allowed border border-transparent'
                  }`}
                >
                  {isCleared ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    stageIcon(info.kind)
                  )}
                  <span className="font-mono-num">{num}.</span>
                  <span>
                    {info.kind === 'falling'
                      ? num === 3
                        ? 'Pentomino'
                        : 'Falling'
                      : info.kind === 'blast'
                        ? 'Blast 3D'
                        : 'Tower 3D'}
                  </span>
                </button>
              );
            })}
          </div>

          {currentStageNum < 4 && (
            <button
              type="button"
              onClick={() => advanceToStage(4, false)}
              className="text-xs text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <span>Skip to 3D Blast</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Active Stage Workspace */}
      <div className="relative flex-1 min-h-0">
        {showBriefing ? (
          <div className="w-full h-full flex items-center justify-center p-4 sm:p-8">
            <div className="surface-panel rounded-2xl p-6 sm:p-8 max-w-lg w-full space-y-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="text-amber-400 font-semibold">
                  Stage {stage.stage} · {stage.subtitle}
                </span>
                <span className="font-mono-num">
                  Goal: {stage.goalValue} {stage.goalUnit}
                </span>
              </div>

              <div className="space-y-2">
                <h1
                  className="font-display text-2xl sm:text-3xl font-extrabold text-white"
                  style={{ textWrap: 'balance' }}
                >
                  {stage.title}
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed">{stage.briefing}</p>
              </div>

              <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-4 py-3 text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-200 font-semibold">Tip: </span>
                {stage.tip}
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowBriefing(false)}
                  className="btn-primary flex-1 rounded-xl py-3 px-5 text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <span>Start Stage {stage.stage}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : stage.kind === 'falling' ? (
          <div className="relative w-full h-full">
            <FallingBoard
              modeKey={stage.fallingMode ?? 'standard'}
              highScores={highScores}
              onRecordHighScore={onRecordHighScore}
              onUnlockAchievement={onUnlockAchievement}
              ghostMode={ghostMode}
              onCycleGhostMode={onCycleGhostMode}
              bindings={bindings}
              dasMs={dasMs}
              arrMs={arrMs}
              showTouchPad={showTouchPad}
              onShowTouchPadChange={onShowTouchPadChange}
              campaign={{
                stage: stage.stage,
                title: stage.title,
                subtitle: stage.subtitle,
                goalLines: stage.goalValue,
                modeKey: stage.fallingMode ?? 'standard',
                startLevel: stage.startLevel ?? 1,
                onStageComplete: handleFallingComplete,
              }}
            />

            {/* Smooth Stage Complete Interstitial */}
            {justCompleted && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090d16]/88 p-4">
                <div className="surface-dock rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
                  <div className="text-xs font-semibold text-emerald-400">
                    Stage {justCompleted.stage} Complete
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    {currentStageNum === 3
                      ? 'Ready for 3D Blast'
                      : `Up Next: Stage ${currentStageNum + 1}`}
                  </h2>
                  <p className="text-xs text-slate-400">{justCompleted.summary}</p>
                  <button
                    type="button"
                    onClick={() => advanceToStage(currentStageNum + 1)}
                    className="btn-primary w-full rounded-xl py-2.5 px-4 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <span>
                      {currentStageNum === 3
                        ? 'Enter 3D Blast Volume'
                        : `Continue to Stage ${currentStageNum + 1}`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : stage.kind === 'blast' ? (
          <Suspense fallback={<GeoLoading />}>
          <GeoViewport
            key={`campaign-blast-${stage.stage}-${stage.arenaShape ?? 'cube'}`}
            mode="blast"
            arenaShape={stage.arenaShape ?? 'cube'}
            stageLabel={`Campaign · Stage ${stage.stage}`}
            goalPlanes={stage.goalValue}
            materialPool={materialPoolForCampaignStage(stage.stage)}
            featuredMaterial={newMaterialForLevel(Math.max(1, stage.stage - 3))}
            materialNote={materialNoteForCampaignStage(stage.stage)}
            onBlastProgress={onBlastProgress}
            onBlastWin={handleBlastWin}
            onNextStage={() => advanceToStage(stage.stage + 1)}
            nextStageLabel={`Stage ${stage.stage + 1}: Tower 3D`}
            bindings={bindings}
          />
          </Suspense>
        ) : (
          <Suspense fallback={<GeoLoading />}>
          <GeoViewport
            key={`campaign-tower-${stage.stage}`}
            mode="tower"
            stageLabel={`Campaign · Stage ${stage.stage}`}
            targetMeters={stage.goalValue}
            materialPool={materialPoolForCampaignStage(stage.stage)}
            featuredMaterial={newMaterialForLevel(Math.max(1, stage.stage - 3))}
            materialNote={materialNoteForCampaignStage(stage.stage)}
            baseSize={Math.max(5.2, 8.8 - Math.floor((stage.stage - 5) / 2) * 0.6)}
            onTowerBest={onTowerBest}
            onTowerWin={handleTowerWin}
            onNextStage={() => advanceToStage(stage.stage + 1)}
            nextStageLabel={`Stage ${stage.stage + 1}: Blast 3D`}
            bindings={bindings}
          />
          </Suspense>
        )}
      </div>
    </div>
  );
};
