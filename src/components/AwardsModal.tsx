import React, { useState } from 'react';
import { X, Trophy, Check, Trash2, Calendar, Copy, Play } from 'lucide-react';
import { ACHIEVEMENTS_DEF, MODES, type ModeKey, type ThreeDRecords } from '../game/engine';
import {
  LEADERBOARD_CATEGORIES,
  entriesForCategory,
  formatLeaderboardScore,
  sanitizePlayerName,
  type LeaderboardCategory,
  type LeaderboardEntry,
} from '../game/leaderboard';
import {
  buildDailyShareCard,
  computeDailyStreak,
  dailyDoneCount,
  getDailyChallenges,
  todayKey,
  type DailyLog,
} from '../game/daily';
import { totalStars, type StarMap } from '../game/stars';

interface AwardsModalProps {
  open: boolean;
  onClose: () => void;
  highScores: Record<ModeKey, number>;
  threeDRecords: ThreeDRecords;
  unlocked: Record<string, boolean>;
  starMap?: StarMap;
  dailyLog?: DailyLog;
  onLaunchDaily?: (kind: 'classic' | 'blast' | 'tower') => void;
  leaderboard: LeaderboardEntry[];
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  onClearCategory: (category: LeaderboardCategory) => void;
  initialTab?: 'awards' | 'leaderboard' | 'daily';
}

export const AwardsModal: React.FC<AwardsModalProps> = ({
  open,
  onClose,
  highScores,
  threeDRecords,
  unlocked,
  starMap = {},
  dailyLog = {},
  onLaunchDaily,
  leaderboard,
  playerName,
  onPlayerNameChange,
  onClearCategory,
  initialTab = 'awards',
}) => {
  const [tab, setTab] = useState<'awards' | 'leaderboard' | 'daily'>(initialTab);
  const [cat, setCat] = useState<LeaderboardCategory>('classic-standard');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copied, setCopied] = useState(false);

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setConfirmClear(false);
      setCopied(false);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const unlockedCount = ACHIEVEMENTS_DEF.filter((a) => unlocked[a.id]).length;
  const classicAch = ACHIEVEMENTS_DEF.filter((a) => a.category === 'Classic');
  const spatialAch = ACHIEVEMENTS_DEF.filter((a) => a.category === '3D & Campaign');
  const catEntries = entriesForCategory(leaderboard, cat);
  const catMeta = LEADERBOARD_CATEGORIES.find((c) => c.key === cat)!;
  const today = todayKey();
  const daily = getDailyChallenges(today);
  const todayEntry = dailyLog[today];
  const streak = computeDailyStreak(dailyLog, today);
  const starsTotal = totalStars(starMap);

  const handleCopyDaily = () => {
    const text = buildDailyShareCard(today, todayEntry);
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      },
      () => {},
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="surface-dock rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Records, Leaderboard and Awards"
      >
        {/* Header with Tabs */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <h2 className="font-display text-lg font-bold text-white whitespace-nowrap">
            {tab === 'leaderboard' ? 'High Scores' : tab === 'daily' ? 'Harbor Daily' : 'Records & Awards'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white shrink-0 sm:order-3"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-full sm:w-auto sm:order-2 sm:ml-auto sm:mr-2 flex rounded-lg bg-slate-900/90 border border-slate-800 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`flex-1 sm:flex-none px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'leaderboard'
                  ? 'bg-amber-400 text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => setTab('daily')}
              className={`flex-1 sm:flex-none px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'daily'
                  ? 'bg-amber-400 text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Daily ({dailyDoneCount(todayEntry)}/3)
            </button>
            <button
              type="button"
              onClick={() => setTab('awards')}
              className={`flex-1 sm:flex-none px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'awards'
                  ? 'bg-amber-400 text-slate-900'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Awards ({unlockedCount}/{ACHIEVEMENTS_DEF.length})
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {tab === 'daily' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-300">
                  <Calendar className="w-4 h-4 text-sky-300" />
                  <span className="font-mono-num font-bold text-white">{today}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-amber-300 font-semibold">
                    {streak > 0 ? `${streak}-day streak` : 'Seeded offline'}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-emerald-300 font-mono-num font-semibold">
                    {starsTotal}★ total
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyDaily}
                  className="btn-tactile px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-200 flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copied ? 'Copied!' : 'Copy Card'}</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {([
                  {
                    kind: 'classic' as const,
                    title: 'Daily Classic',
                    sub: daily.classic.label,
                    done: todayEntry?.classic
                      ? `${todayEntry.classic.score.toLocaleString()} pts`
                      : null,
                  },
                  {
                    kind: 'blast' as const,
                    title: 'Daily Blast 3D',
                    sub: daily.blast.label,
                    done: todayEntry?.blast
                      ? `${todayEntry.blast.score.toLocaleString()} pts`
                      : null,
                  },
                  {
                    kind: 'tower' as const,
                    title: 'Daily Tower 3D',
                    sub: daily.tower.label,
                    done: todayEntry?.tower
                      ? `${todayEntry.tower.height.toFixed(1)} m`
                      : null,
                  },
                ]).map((row) => (
                  <div
                    key={row.kind}
                    className={`surface-panel rounded-xl px-4 py-3 flex items-center justify-between gap-3 border ${
                      row.done ? 'border-emerald-500/40' : 'border-slate-800/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-2">
                        {row.done && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        <span>{row.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {row.sub}
                        {row.done ? ` · Today: ${row.done}` : ''}
                      </div>
                    </div>
                    {onLaunchDaily && (
                      <button
                        type="button"
                        onClick={() => {
                          onLaunchDaily(row.kind);
                          onClose();
                        }}
                        className="btn-primary rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1 shrink-0"
                      >
                        <Play className="w-3 h-3" />
                        <span>Play</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Same local date seed on every device — no accounts, no servers, no internet required.
              </p>
            </div>
          ) : tab === 'leaderboard' ? (
            <>
              {/* Category Selector Pills */}
              <div className="flex flex-wrap gap-1.5">
                {LEADERBOARD_CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => {
                      setCat(c.key);
                      setConfirmClear(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      cat === c.key
                        ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                        : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {/* Ranked Table */}
              <div className="surface-panel rounded-xl overflow-hidden">
                {catEntries.length === 0 ? (
                  <div className="py-10 px-4 text-center text-xs text-slate-400 space-y-1">
                    <Trophy className="w-6 h-6 text-slate-600 mx-auto mb-2" />
                    <div className="font-semibold text-slate-300">No scores yet for {catMeta.label}</div>
                    <div>Finish a run to put your name on the board — saved locally in SQLite.</div>
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                        <th className="py-2 pl-3.5 pr-2 text-left w-10">#</th>
                        <th className="py-2 px-2 text-left">Player</th>
                        <th className="py-2 px-2 text-left hidden sm:table-cell">Details</th>
                        <th className="py-2 px-2 text-right">Score</th>
                        <th className="py-2 pl-2 pr-3.5 text-right hidden sm:table-cell">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {catEntries.map((entry, idx) => (
                        <tr key={entry.id} className="hover:bg-slate-800/30">
                          <td className="py-2.5 pl-3.5 pr-2 font-mono-num font-bold">
                            <span
                              className={
                                idx === 0
                                  ? 'text-amber-300'
                                  : idx === 1
                                    ? 'text-slate-200'
                                    : idx === 2
                                      ? 'text-orange-300'
                                      : 'text-slate-500'
                              }
                            >
                              {idx + 1}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-white truncate max-w-[140px]">
                            {entry.name}
                          </td>
                          <td className="py-2.5 px-2 text-slate-400 hidden sm:table-cell">
                            {entry.detail}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono-num font-bold text-amber-300 whitespace-nowrap">
                            {formatLeaderboardScore(entry.score, entry.category)}
                          </td>
                          <td className="py-2.5 pl-2 pr-3.5 text-right font-mono-num text-[11px] text-slate-500 hidden sm:table-cell whitespace-nowrap">
                            {entry.date}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Default Player Name + Clear Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-400">
                  <span>Default name</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={playerName}
                    onChange={(e) => onPlayerNameChange(e.target.value)}
                    onBlur={() => onPlayerNameChange(sanitizePlayerName(playerName))}
                    placeholder="Player"
                    className="w-36 rounded-lg bg-slate-900/90 border border-slate-700 focus:border-amber-400 focus:outline-none px-2.5 py-1.5 text-xs font-semibold text-white"
                  />
                </label>

                {catEntries.length > 0 && (
                  confirmClear ? (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-rose-300">Clear {catMeta.shortLabel}?</span>
                      <button
                        type="button"
                        onClick={() => {
                          onClearCategory(cat);
                          setConfirmClear(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/60 text-rose-200 font-semibold"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="btn-tactile px-2.5 py-1 rounded-lg text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="btn-tactile px-2.5 py-1.5 rounded-lg text-xs text-rose-300 flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear board</span>
                    </button>
                  )
                )}
              </div>
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
