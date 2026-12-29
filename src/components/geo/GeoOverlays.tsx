import React from 'react';
import type { BlastSnapshot, GeoMode, TowerSnapshot } from '../../geo/host';

interface GeoOverlaysProps {
  mode: GeoMode;
  stageLabel?: string;
  blastSnap: BlastSnapshot | null;
  towerSnap: TowerSnapshot | null;
  onNextStage?: () => void;
  nextStageLabel: string;
  onRestart: () => void;
  onKeepBuilding?: () => void;
}

export const GeoOverlays: React.FC<GeoOverlaysProps> = ({
  mode,
  stageLabel,
  blastSnap,
  towerSnap,
  onNextStage,
  nextStageLabel,
  onRestart,
  onKeepBuilding,
}) => (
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
              {blastSnap.won ? `${blastSnap.unitLabel.slice(0, -1)} Cleared` : 'Arena Full'}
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
              onClick={onRestart}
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
          <div className="flex flex-col gap-2">
            {towerSnap.won && onKeepBuilding && (
              <button
                type="button"
                onClick={onKeepBuilding}
                className="w-full rounded-xl py-2.5 px-4 text-xs font-bold border border-amber-400/60 bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 whitespace-nowrap transition-colors"
              >
                Keep Building (Record Run)
              </button>
            )}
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
                onClick={onRestart}
                className={`${towerSnap.over ? 'btn-primary' : 'btn-tactile text-white'} flex-1 rounded-xl py-2.5 px-4 text-xs font-bold whitespace-nowrap`}
              >
                {towerSnap.over ? 'Retry Tower' : 'Build Again'}
              </button>
            </div>
          </div>
        </div>
      </div>
    )}
  </>
);
