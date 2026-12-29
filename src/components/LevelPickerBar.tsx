import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Lock, Check } from 'lucide-react';

export interface LevelPickerItem {
  id: number;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  locked?: boolean;
  completed?: boolean;
  stars?: number;
}

interface LevelPickerBarProps {
  segmentLabel: string;
  items: LevelPickerItem[];
  currentId: number;
  summary: string;
  onSelect: (id: number) => void;
  freeLabel?: string;
  endlessActive?: boolean;
  onEndlessSelect?: () => void;
  rightAction?: React.ReactNode;
}

/**
 * Compact, zero-scrollbar submenu picker for Blast, Tower, Geo, and Campaign.
 * Replaces sprawling horizontal button strips with prev/next steppers and a
 * structured popover grid showing every level's shape, lock state, and stars.
 */
export const LevelPickerBar: React.FC<LevelPickerBarProps> = ({
  segmentLabel,
  items,
  currentId,
  summary,
  onSelect,
  freeLabel,
  endlessActive = false,
  onEndlessSelect,
  rightAction,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const unlockedIds = items.filter((it) => !it.locked).map((it) => it.id);
  const curIdx = unlockedIds.indexOf(currentId);
  const canPrev = !endlessActive && curIdx > 0;
  const canNext = !endlessActive && curIdx >= 0 && curIdx < unlockedIds.length - 1;
  const currentItem = items.find((it) => it.id === currentId);

  const displayTitle = endlessActive
    ? 'Endless Arcade'
    : freeLabel && currentId === 0
      ? 'Challenges'
      : currentItem?.label ?? `${segmentLabel} ${currentId}`;

  return (
    <div
      ref={wrapRef}
      className="relative shrink-0 h-10 border-b border-slate-800/80 bg-[#0b101c] px-2 sm:px-4 flex items-center justify-between gap-2 z-20"
    >
      <div className="flex items-center gap-1.5 min-w-0 shrink-0">
        <span className="hidden sm:inline text-[10px] font-semibold tracking-wider uppercase text-slate-500 mr-0.5">
          {segmentLabel}
        </span>

        {freeLabel && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onSelect(0);
            }}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors ${
              !endlessActive && currentId === 0
                ? 'bg-amber-400 text-slate-900 border-amber-300'
                : 'text-slate-300 border-slate-700 hover:bg-slate-800'
            }`}
          >
            {freeLabel}
          </button>
        )}

        {onEndlessSelect && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onEndlessSelect();
            }}
            className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors ${
              endlessActive
                ? 'bg-sky-400 text-slate-900 border-sky-300'
                : 'text-sky-300 border-sky-500/40 hover:bg-slate-800'
            }`}
          >
            ∞ Endless
          </button>
        )}

        {/* Prev / Dropdown / Next Stepper */}
        <div className="flex items-center rounded-lg border border-slate-700/80 bg-slate-900/70 overflow-hidden">
          <button
            type="button"
            disabled={!canPrev}
            onClick={() => canPrev && onSelect(unlockedIds[curIdx - 1])}
            className="h-7 w-7 flex items-center justify-center text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            aria-label={`Previous ${segmentLabel}`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="h-7 px-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 transition-colors border-x border-slate-700/70 max-w-[200px] sm:max-w-[260px]"
          >
            {!endlessActive && currentItem?.icon && (
              <span className="text-sky-300 shrink-0">{currentItem.icon}</span>
            )}
            <span className="truncate">{displayTitle}</span>
            {!endlessActive && (currentItem?.stars ?? 0) > 0 && (
              <span className="text-[9px] text-amber-400 tracking-tighter shrink-0">
                {'★'.repeat(currentItem!.stars!)}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            disabled={!canNext}
            onClick={() => canNext && onSelect(unlockedIds[curIdx + 1])}
            className="h-7 w-7 flex items-center justify-center text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            aria-label={`Next ${segmentLabel}`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Concise single-line objective summary that truncates cleanly */}
      <div className="flex-1 min-w-0 flex items-center justify-end gap-2">
        <span className="hidden md:inline text-[11px] text-slate-400 truncate text-right">
          {summary}
        </span>
        {rightAction}
      </div>

      {/* Popover Level Grid */}
      {open && (
        <div
          role="menu"
          aria-label={`${segmentLabel} selector`}
          className="absolute top-[calc(100%+4px)] left-2 sm:left-4 z-50 w-[min(540px,calc(100vw-16px))] max-h-[65vh] overflow-y-auto rounded-xl border border-slate-700/90 bg-[#0d1424]/98 p-2.5 shadow-2xl shadow-black/75"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {items.map((item) => {
              const selected = !endlessActive && item.id === currentId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={item.locked}
                  onClick={() => {
                    setOpen(false);
                    onSelect(item.id);
                  }}
                  className={`rounded-lg border px-2 py-2 text-left flex flex-col gap-0.5 transition-colors ${
                    selected
                      ? 'bg-amber-400/20 border-amber-400/70 text-white'
                      : item.locked
                        ? 'bg-slate-900/40 border-slate-800/80 text-slate-600 cursor-not-allowed'
                        : 'bg-slate-900/70 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                    <span className="flex items-center gap-1 min-w-0">
                      {item.completed ? (
                        <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : (
                        item.icon && <span className="shrink-0 opacity-85">{item.icon}</span>
                      )}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.locked ? (
                      <Lock className="w-3 h-3 shrink-0" />
                    ) : (item.stars ?? 0) > 0 ? (
                      <span className="text-[9px] text-amber-400 tracking-tighter shrink-0">
                        {'★'.repeat(item.stars!)}
                      </span>
                    ) : null}
                  </div>
                  {item.sublabel && (
                    <div className="text-[10px] text-slate-400 truncate leading-tight">
                      {item.sublabel}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
