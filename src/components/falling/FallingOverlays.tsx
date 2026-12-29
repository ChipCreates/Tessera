import React from 'react';
import { MODES, type ClassicVariant, type ModeKey } from '../../game/engine';
import { CLASSIC_LEVELS } from '../../game/levels';
import { formatRaceTime } from '../../game/stars';
import { SFX } from '../../game/sound';

interface CampaignMeta {
  stage: number;
  title: string;
}

interface FallingOverlaysProps {
  phase: 'menu' | 'playing' | 'paused' | 'gameover' | 'stage_clear';
  campaign?: CampaignMeta;
  variant?: ClassicVariant;
  onVariantChange?: (v: ClassicVariant) => void;
  elapsedMs?: number;
  sprintBestMs?: number;
  activeModeKey: ModeKey;
  highScores: Record<ModeKey, number>;
  score: number;
  lines: number;
  level: number;
  gridCols: number;
  startLevel: number;
  highestStartLevel: number;
  isLandscape: boolean;
  isCompactHeight: boolean;
  onStartGame: (mode: ModeKey) => void;
  onResume: () => void;
  onReturnToMenu: () => void;
  onStartLevelChange?: (level: number) => void;
}

export const FallingOverlays: React.FC<FallingOverlaysProps> = ({
  phase,
  campaign,
  variant = 'marathon',
  onVariantChange,
  elapsedMs = 0,
  sprintBestMs,
  activeModeKey,
  highScores,
  score,
  lines,
  level,
  gridCols,
  startLevel,
  highestStartLevel,
  isLandscape,
  isCompactHeight,
  onStartGame,
  onResume,
  onReturnToMenu,
  onStartLevelChange,
}) => (
  <>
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
          <p className="text-xs sm:text-sm text-slate-400 mb-3 max-w-[360px] leading-relaxed">
            {variant === 'sprint'
              ? 'Clear 40 lines as fast as possible. Beat your best split time.'
              : variant === 'blitz'
                ? 'Score as many points as you can in 2 minutes flat.'
                : 'Classic 4-tile tetrominoes and 12 pentominoes. The well starts 10 cols wide and widens +2 every level.'}
          </p>
        )}

        {onVariantChange && (
          <div className="mb-3 flex rounded-xl bg-slate-900/90 border border-slate-800 p-1 gap-1 w-full max-w-[340px]">
            {([
              { key: 'marathon', label: 'Marathon' },
              { key: 'sprint', label: 'Sprint 40L' },
              { key: 'blitz', label: 'Blitz 2m' },
            ] as Array<{ key: ClassicVariant; label: string }>).map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => {
                  SFX.uiClick();
                  onVariantChange(v.key);
                }}
                className={`flex-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  variant === v.key
                    ? 'bg-amber-400 text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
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
              onClick={() => onStartGame(m.key)}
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
              <div className={`font-mono-num ${isLandscape ? 'text-center' : 'text-right'}`}>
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
            Start level — {CLASSIC_LEVELS[startLevel - 1]?.name} · {gridCols} cols
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {CLASSIC_LEVELS.map((l) => {
              const locked = l.level > highestStartLevel;
              return (
                <button
                  key={l.level}
                  type="button"
                  disabled={locked}
                  title={locked ? `Reach level ${l.level} in play to unlock` : `${l.name} — ${l.note}`}
                  onClick={() => {
                    SFX.uiClick();
                    onStartLevelChange?.(l.level);
                  }}
                  className={`w-8 h-8 rounded-lg text-xs font-semibold border transition-colors ${
                    startLevel === l.level
                      ? 'bg-amber-400 text-slate-900 border-amber-300'
                      : locked
                        ? 'text-slate-600 border-slate-800 cursor-not-allowed'
                        : 'text-slate-200 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  {locked ? '🔒' : l.level}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    )}

    {phase === 'paused' && (
      <div className="absolute inset-0 bg-[#090d16]/90 flex flex-col items-center justify-center p-5 text-center z-20">
        <h2 className="font-display text-2xl font-bold text-white mb-1">Paused</h2>
        <p className="text-xs text-slate-400 mb-5">
          {campaign ? `Stage ${campaign.stage} · ${campaign.title}` : `${MODES[activeModeKey].label} Mode`}
        </p>
        <div className="flex flex-col gap-2.5 w-44">
          <button
            type="button"
            onClick={onResume}
            className="btn-primary rounded-xl py-2.5 text-xs font-bold whitespace-nowrap"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={() => onStartGame(activeModeKey)}
            className="btn-tactile rounded-xl py-2.5 text-xs font-semibold text-white whitespace-nowrap"
          >
            Restart
          </button>
          {!campaign && (
            <button
              type="button"
              onClick={onReturnToMenu}
              className="btn-tactile rounded-xl py-2.5 text-xs font-semibold text-slate-300 whitespace-nowrap"
            >
              Change Mode
            </button>
          )}
        </div>
      </div>
    )}

    {phase === 'stage_clear' && !campaign && (
      <div className="absolute inset-0 bg-[#090d16]/92 flex flex-col items-center justify-center p-5 text-center z-20">
        <div className="text-xs font-semibold text-emerald-400 mb-1">
          {variant === 'sprint' ? '40-Line Sprint Complete' : '2-Minute Blitz Complete'}
        </div>
        <h2 className="font-display text-2xl font-bold text-white mb-4">
          {variant === 'sprint' ? formatRaceTime(elapsedMs) : score.toLocaleString()}
        </h2>
        <div className="w-full max-w-[240px] surface-panel rounded-xl p-3.5 mb-5 space-y-2 text-xs">
          {variant === 'sprint' ? (
            <>
              <div className="flex justify-between">
                <span className="text-slate-400">Time</span>
                <span className="font-mono-num font-bold text-emerald-300">
                  {formatRaceTime(elapsedMs)}
                </span>
              </div>
              {sprintBestMs !== undefined && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Best Split</span>
                  <span className="font-mono-num font-bold text-amber-300">
                    {formatRaceTime(sprintBestMs)}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="flex justify-between">
              <span className="text-slate-400">Final Score</span>
              <span className="font-mono-num font-bold text-amber-300">
                {score.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-400">Lines</span>
            <span className="font-mono-num font-bold text-sky-300">{lines}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Mode</span>
            <span className="font-semibold text-slate-200">{MODES[activeModeKey].label}</span>
          </div>
        </div>
        <div className="flex flex-col gap-2.5 w-44">
          <button
            type="button"
            onClick={() => onStartGame(activeModeKey)}
            className="btn-primary rounded-xl py-2.5 text-xs font-bold whitespace-nowrap"
          >
            Run Again
          </button>
          <button
            type="button"
            onClick={onReturnToMenu}
            className="btn-tactile rounded-xl py-2.5 text-xs font-semibold text-slate-300 whitespace-nowrap"
          >
            Mode Select
          </button>
        </div>
      </div>
    )}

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
            onClick={() => onStartGame(activeModeKey)}
            className="btn-primary rounded-xl py-2.5 text-xs font-bold whitespace-nowrap"
          >
            Play Again
          </button>
          {!campaign && (
            <button
              type="button"
              onClick={onReturnToMenu}
              className="btn-tactile rounded-xl py-2.5 text-xs font-semibold text-slate-300 whitespace-nowrap"
            >
              Mode Select
            </button>
          )}
        </div>
      </div>
    )}
  </>
);
