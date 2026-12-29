import React, { useState, useEffect } from 'react';
import { Trophy, X } from 'lucide-react';
import {
  LEADERBOARD_CATEGORIES,
  formatLeaderboardScore,
  sanitizePlayerName,
  type LeaderboardCategory,
} from '../game/leaderboard';

interface NameEntryModalProps {
  open: boolean;
  category: LeaderboardCategory;
  score: number;
  detail: string;
  rank: number;
  defaultName: string;
  onSave: (name: string) => void;
  onSkip: () => void;
}

export const NameEntryModal: React.FC<NameEntryModalProps> = ({
  open,
  category,
  score,
  detail,
  rank,
  defaultName,
  onSave,
  onSkip,
}) => {
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    if (open) setName(defaultName);
  }, [open, defaultName]);

  if (!open) return null;

  const meta = LEADERBOARD_CATEGORIES.find((c) => c.key === category);
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(sanitizePlayerName(name));
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
      onClick={onSkip}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Enter high score name"
        className="surface-dock rounded-2xl w-full max-w-sm p-6 space-y-4 text-center"
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2 text-amber-400">
            <Trophy className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              {rank === 1 ? 'New #1 High Score!' : `Top 10 · Rank #${rank}`}
            </span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="btn-tactile w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white"
            aria-label="Skip saving score"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="surface-panel rounded-xl px-4 py-3 space-y-0.5">
          <div className="text-[11px] font-medium text-slate-400">
            {meta?.label ?? category}
          </div>
          <div className="font-mono-num text-3xl font-extrabold text-white">
            {formatLeaderboardScore(score, category)}
          </div>
          <div className="text-[11px] text-sky-300">{detail}</div>
        </div>

        <label className="block text-left space-y-1.5">
          <span className="text-xs font-semibold text-slate-300">Enter your name</span>
          <input
            type="text"
            autoFocus
            maxLength={16}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Player"
            className="w-full rounded-xl bg-slate-900/90 border border-slate-700 focus:border-amber-400 focus:outline-none px-3.5 py-2.5 text-sm font-semibold text-white"
          />
        </label>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onSkip}
            className="btn-tactile flex-1 rounded-xl py-2.5 text-xs font-semibold text-slate-300"
          >
            Skip
          </button>
          <button
            type="submit"
            className="btn-primary flex-1 rounded-xl py-2.5 text-xs font-bold"
          >
            Save Score
          </button>
        </div>
      </form>
    </div>
  );
};
