import React from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FlipVertical2,
  RotateCw,
} from 'lucide-react';

export type UnifiedControlVariant = 'falling' | 'blast' | 'tower';

interface UnifiedControlDockProps {
  variant: UnifiedControlVariant;
  /** Left / Right / Down / Up actions. For 3D modes these are camera-relative. */
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onMoveDown: () => void;
  onMoveUp?: () => void;
  /** Optional continuous velocity hook for Tower circular ring press-and-hold */
  onAimHold?: (screenRight: number, screenUp: number) => void;
  /** Rotate / Spin yaw action */
  onRotate: () => void;
  /** Tip pitch action (3D modes) */
  onTip?: () => void;
  /** Primary amber action (Drop / Place) */
  onPrimary: () => void;
  /** Optional compact footer hint + hide control (used in 2D Falling) */
  hint?: string;
  onHide?: () => void;
  hideLabel?: string;
}

/**
 * Tessera's consistent 3-zone bottom control system matching Mockup 1:
 *   Left:   Move controls (3-button row for 2D, compact cross D-pad for Blast 3D, circular ring for Tower 3D)
 *   Middle: Cyan square orientation buttons with labels underneath (Rotate for 2D, Spin + Tip for 3D)
 *   Right:  Tall amber primary commit button (DROP / PLACE / DROP LOCK)
 */
export const UnifiedControlDock: React.FC<UnifiedControlDockProps> = ({
  variant,
  onMoveLeft,
  onMoveRight,
  onMoveDown,
  onMoveUp,
  onAimHold,
  onRotate,
  onTip,
  onPrimary,
  hint,
  onHide,
  hideLabel = 'Hide Pad',
}) => {
  const stop = (e: React.PointerEvent) => e.stopPropagation();

  const holdBind = (rx: number, ry: number, tapFn?: () => void) => {
    if (!onAimHold) {
      return {
        onClick: tapFn,
      };
    }
    return {
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Safe fallback
        }
        tapFn?.();
        onAimHold(rx, ry);
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        onAimHold(0, 0);
      },
      onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        onAimHold(0, 0);
      },
    };
  };

  const padBtnBase =
    'rounded-lg border border-slate-600/70 bg-slate-900/90 hover:bg-slate-800/95 active:bg-slate-700 active:scale-95 text-slate-100 flex items-center justify-center touch-none select-none transition-all';

  return (
    <div
      onPointerDown={stop}
      className="surface-dock rounded-2xl px-2.5 py-2 sm:px-4 sm:py-2.5 w-full select-none"
    >
      <div className="flex items-center justify-between gap-2.5 sm:gap-4">
        {/* ZONE 1 — MOVE */}
        {variant === 'falling' && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onMoveLeft}
              className={`${padBtnBase} w-12 h-11 sm:w-14 sm:h-12`}
              aria-label="Move Left"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              className={`${padBtnBase} w-12 h-11 sm:w-14 sm:h-12`}
              aria-label="Soft Drop"
              title="Soft Drop"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onMoveRight}
              className={`${padBtnBase} w-12 h-11 sm:w-14 sm:h-12`}
              aria-label="Move Right"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {variant === 'blast' && (
          <div
            className="grid grid-cols-3 grid-rows-3 gap-0.5 w-[114px] h-[108px] sm:w-[122px] sm:h-[114px] shrink-0 place-items-center"
            aria-label="Move piece D-pad"
          >
            <div />
            <button
              type="button"
              onClick={onMoveUp}
              className={`${padBtnBase} w-9 h-9 sm:w-10 sm:h-9`}
              aria-label="Move Forward"
              title="Move Forward"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div />

            <button
              type="button"
              onClick={onMoveLeft}
              className={`${padBtnBase} w-9 h-9 sm:w-10 sm:h-9`}
              aria-label="Move Left"
              title="Move Left"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-3 h-3 rounded-full bg-slate-800/70 border border-slate-700/60" aria-hidden="true" />
            <button
              type="button"
              onClick={onMoveRight}
              className={`${padBtnBase} w-9 h-9 sm:w-10 sm:h-9`}
              aria-label="Move Right"
              title="Move Right"
            >
              <ArrowRight className="w-4 h-4" />
            </button>

            <div />
            <button
              type="button"
              onClick={onMoveDown}
              className={`${padBtnBase} w-9 h-9 sm:w-10 sm:h-9`}
              aria-label="Move Back"
              title="Move Back"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <div />
          </div>
        )}

        {variant === 'tower' && (
          <div
            className="relative w-[108px] h-[108px] sm:w-[114px] sm:h-[114px] rounded-full border-2 border-slate-600/65 bg-slate-900/85 shrink-0 touch-none"
            aria-label="Aim block ring"
          >
            <button
              type="button"
              {...holdBind(0, 1, onMoveUp)}
              className="absolute top-0.5 left-1/2 -translate-x-1/2 w-10 h-8 rounded-full hover:bg-slate-700/60 active:bg-sky-500/25 text-slate-200 flex items-center justify-center touch-none transition-colors"
              aria-label="Aim Forward"
            >
              <ChevronUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              {...holdBind(0, -1, onMoveDown)}
              className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-10 h-8 rounded-full hover:bg-slate-700/60 active:bg-sky-500/25 text-slate-200 flex items-center justify-center touch-none transition-colors"
              aria-label="Aim Back"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              {...holdBind(-1, 0, onMoveLeft)}
              className="absolute left-0.5 top-1/2 -translate-y-1/2 w-8 h-10 rounded-full hover:bg-slate-700/60 active:bg-sky-500/25 text-slate-200 flex items-center justify-center touch-none transition-colors"
              aria-label="Aim Left"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              {...holdBind(1, 0, onMoveRight)}
              className="absolute right-0.5 top-1/2 -translate-y-1/2 w-8 h-10 rounded-full hover:bg-slate-700/60 active:bg-sky-500/25 text-slate-200 flex items-center justify-center touch-none transition-colors"
              aria-label="Aim Right"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onPrimary}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full border border-slate-500/75 bg-slate-800/95 hover:bg-amber-500/25 active:scale-95 text-sky-200 flex items-center justify-center touch-none transition-all"
              title="Drop Block"
              aria-label="Drop Block"
            >
              <ArrowDownToLine className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ZONE 2 — ORIENT (Square cyan buttons with labels underneath, per Mockup 1) */}
        <div className="flex items-center justify-center gap-2 sm:gap-2.5 shrink-0">
          {variant === 'falling' ? (
            <button
              type="button"
              onClick={onRotate}
              className="w-12 h-11 sm:w-14 sm:h-12 rounded-xl border-2 border-sky-400/70 bg-sky-500/18 hover:bg-sky-500/28 active:scale-95 text-sky-200 flex items-center justify-center touch-none transition-all"
              aria-label="Rotate Piece"
              title="Rotate Piece"
            >
              <RotateCw className="w-5 h-5" />
            </button>
          ) : (
            <>
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={onRotate}
                  className="w-12 h-12 sm:w-13 sm:h-13 rounded-xl border-2 border-sky-400/75 bg-sky-500/18 hover:bg-sky-500/28 active:scale-95 text-sky-200 flex items-center justify-center touch-none transition-all"
                  title="Spin flat (R)"
                  aria-label="Spin Piece"
                >
                  <RotateCw className="w-5 h-5" />
                </button>
                <span className="text-[10px] font-medium text-slate-300 leading-none">Spin</span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={onTip}
                  className="w-12 h-12 sm:w-13 sm:h-13 rounded-xl border-2 border-sky-400/75 bg-sky-500/18 hover:bg-sky-500/28 active:scale-95 text-sky-200 flex items-center justify-center touch-none transition-all"
                  title="Tip upright (T)"
                  aria-label="Tip Piece"
                >
                  <FlipVertical2 className="w-5 h-5" />
                </button>
                <span className="text-[10px] font-medium text-slate-300 leading-none">Tip</span>
              </div>
            </>
          )}
        </div>

        {/* ZONE 3 — PRIMARY AMBER ACTION (Consistent muscle memory anchor) */}
        <button
          type="button"
          onClick={onPrimary}
          className={`btn-primary flex-1 sm:flex-none rounded-xl font-display font-extrabold tracking-wide uppercase flex flex-col items-center justify-center leading-tight touch-none active:scale-[0.97] transition-transform min-w-[72px] sm:min-w-[104px] ${
            variant === 'falling'
              ? 'h-11 sm:h-12 text-sm'
              : 'h-[100px] sm:h-[106px] text-sm sm:text-base'
          }`}
          title={variant === 'blast' ? 'Place piece (Space)' : 'Drop block (Space)'}
        >
          {variant === 'tower' ? (
            <>
              <span>Drop /</span>
              <span>Lock</span>
            </>
          ) : (
            <span>{variant === 'blast' ? 'Place' : 'Drop'}</span>
          )}
        </button>
      </div>

      {/* Optional compact footer strip (used only in 2D Falling) */}
      {(hint || onHide) && (
        <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-slate-800/70 text-[10px] text-slate-400 leading-none">
          <span className="truncate">{hint ?? ''}</span>
          {onHide && (
            <button
              type="button"
              onClick={onHide}
              className="text-slate-300 hover:text-white font-medium whitespace-nowrap shrink-0 ml-2 py-0.5"
            >
              {hideLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
