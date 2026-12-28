import React from 'react';
import { X, Trophy, Check } from 'lucide-react';
import { ACHIEVEMENTS_DEF, MODES, type ModeKey, type ThreeDRecords } from '../game/engine';

interface AwardsModalProps {
  open: boolean;
  onClose: () => void;
  highScores: Record<ModeKey, number>;
  threeDRecords: ThreeDRecords;
  unlocked: Record<string, boolean>;
}

export const AwardsModal: React.FC<AwardsModalProps> = ({
  open,
  onClose,
  highScores,
  threeDRecords,
  unlocked,
}) => {
  if (!open) return null;

  const unlockedCount = ACHIEVEMENTS_DEF.filter((a) => unlocked[a.id]).length;
  const classicAch = ACHIEVEMENTS_DEF.filter((a) => a.category === 'Classic');
  const spatialAch = ACHIEVEMENTS_DEF.filter((a) => a.category === '3D & Campaign');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="surface-dock rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Records &amp; Awards</h2>
            <div className="text-xs text-slate-400">
              {unlockedCount} of {ACHIEVEMENTS_DEF.length} achievements unlocked
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6">
          {/* Unified Personal Bests */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-400">Personal Bests</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {Object.values(MODES).map((m) => (
                <div key={m.key} className="surface-panel rounded-xl px-3.5 py-2.5">
                  <div className="text-xs text-slate-400">Classic · {m.label}</div>
                  <div className="font-mono-num text-lg font-bold text-white mt-0.5">
                    {(highScores[m.key] || 0).toLocaleString()}
                  </div>
                </div>
              ))}
              <div className="surface-panel rounded-xl px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Blast 3D Best</div>
                <div className="font-mono-num text-lg font-bold text-sky-300 mt-0.5">
                  {threeDRecords.blastBestScore.toLocaleString()}
                </div>
              </div>
              <div className="surface-panel rounded-xl px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Tallest Tower</div>
                <div className="font-mono-num text-lg font-bold text-emerald-300 mt-0.5">
                  {threeDRecords.towerBestHeight.toFixed(1)} m
                </div>
              </div>
              <div className="surface-panel rounded-xl px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Campaign Reached</div>
                <div className="font-mono-num text-lg font-bold text-amber-300 mt-0.5">
                  Stage {threeDRecords.campaignHighestStage}
                </div>
              </div>
            </div>
          </section>

          {/* 3D & Campaign Achievements */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-400">3D &amp; Campaign</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {spatialAch.map((ach) => {
                const done = !!unlocked[ach.id];
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl px-3.5 py-2.5 border flex items-start gap-3 ${
                      done
                        ? 'bg-amber-500/10 border-amber-400/35 text-white'
                        : 'bg-slate-900/50 border-slate-800/80 text-slate-500'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                        done ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-800 text-slate-600'
                      }`}
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : <Trophy className="w-3 h-3" />}
                    </div>
                    <div>
                      <div className="text-xs font-semibold leading-tight">{ach.title}</div>
                      <div className="text-[11px] opacity-80 mt-0.5">{ach.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Classic Achievements */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-400">Classic Falling</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {classicAch.map((ach) => {
                const done = !!unlocked[ach.id];
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl px-3.5 py-2.5 border flex items-start gap-3 ${
                      done
                        ? 'bg-sky-500/10 border-sky-400/35 text-white'
                        : 'bg-slate-900/50 border-slate-800/80 text-slate-500'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                        done ? 'bg-sky-400/20 text-sky-300' : 'bg-slate-800 text-slate-600'
                      }`}
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : <Trophy className="w-3 h-3" />}
                    </div>
                    <div>
                      <div className="text-xs font-semibold leading-tight">{ach.title}</div>
                      <div className="text-[11px] opacity-80 mt-0.5">{ach.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
