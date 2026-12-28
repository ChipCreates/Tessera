import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

interface CompassRoseProps {
  yawDegrees: number;
  onSnapCardinal: (rad: number) => void;
}

/**
 * Interactive N/E/S/W compass cube matching Mockup 2.
 * Rotates with camera yaw; tap any cardinal label to smoothly snap to that view.
 */
export const CompassRose: React.FC<CompassRoseProps> = ({ yawDegrees, onSnapCardinal }) => {
  const stop = (e: React.PointerEvent) => e.stopPropagation();

  const isClose = (targetDeg: number) => {
    const diff = Math.abs((((yawDegrees - targetDeg) % 360) + 540) % 360 - 180);
    return diff < 28;
  };

  const labelClass = (deg: number) =>
    `absolute text-[9px] font-mono-num font-bold leading-none transition-colors w-4 h-4 flex items-center justify-center rounded-full ${
      isClose(deg)
        ? 'text-sky-300 bg-sky-500/20'
        : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
    }`;

  return (
    <div
      onPointerDown={stop}
      className="pointer-events-auto relative w-[52px] h-[52px] rounded-full surface-dock flex items-center justify-center select-none shrink-0"
      aria-label="Camera Compass"
    >
      <button
        type="button"
        onClick={() => onSnapCardinal(Math.PI)}
        className={`${labelClass(180)} top-0.5 left-1/2 -translate-x-1/2`}
        title="Snap North view"
      >
        N
      </button>
      <button
        type="button"
        onClick={() => onSnapCardinal(0)}
        className={`${labelClass(0)} bottom-0.5 left-1/2 -translate-x-1/2`}
        title="Snap South view"
      >
        S
      </button>
      <button
        type="button"
        onClick={() => onSnapCardinal(Math.PI / 2)}
        className={`${labelClass(90)} right-0.5 top-1/2 -translate-y-1/2`}
        title="Snap East view"
      >
        E
      </button>
      <button
        type="button"
        onClick={() => onSnapCardinal(-Math.PI / 2)}
        className={`${labelClass(270)} left-0.5 top-1/2 -translate-y-1/2`}
        title="Snap West view"
      >
        W
      </button>

      <div
        className="w-5 h-5 pointer-events-none flex items-center justify-center"
        style={{ transform: `rotate(${-yawDegrees}deg)` }}
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5 stroke-sky-300/85 fill-none" strokeWidth="1.6">
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" />
          <polyline points="4,7.5 12,12 20,7.5" />
          <line x1="12" y1="12" x2="12" y2="21" />
          <circle cx="12" cy="3" r="1.4" className="fill-amber-400 stroke-none" />
        </svg>
      </div>
    </div>
  );
};

interface EnvironmentSpinBarProps {
  yawDegrees: number;
  onDragOrbit: (dx: number) => void;
  onStepYaw: (deltaRad: number) => void;
}

/**
 * Compact top-row camera spin pill matching Mockup 2 (Phone 3 — HUD Camera Modes).
 * Lives beside the Compass Rose at the top so it never steals height from the bottom dock.
 */
export const EnvironmentSpinBar: React.FC<EnvironmentSpinBarProps> = ({
  yawDegrees,
  onDragOrbit,
  onStepYaw,
}) => {
  const pointerIdRef = useRef<number | null>(null);
  const lastXRef = useRef(0);

  const normalizedPos = (((yawDegrees % 360) + 360) % 360) / 360;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto surface-dock rounded-xl px-1 py-0.5 flex items-center gap-1 w-full max-w-[192px] select-none"
    >
      <button
        type="button"
        onClick={() => onStepYaw(-Math.PI / 4)}
        className="w-7 h-7 rounded-lg bg-slate-900/80 hover:bg-slate-800 active:scale-95 text-slate-200 flex items-center justify-center shrink-0 touch-none transition-all"
        title="Rotate camera -45°"
        aria-label="Rotate Arena Left 45 Degrees"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div
        role="slider"
        aria-label="Drag to spin camera"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={yawDegrees}
        onPointerDown={(e) => {
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Safe fallback
          }
          pointerIdRef.current = e.pointerId;
          lastXRef.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          const dx = e.clientX - lastXRef.current;
          lastXRef.current = e.clientX;
          if (dx !== 0) onDragOrbit(dx * 1.35);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          pointerIdRef.current = null;
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          pointerIdRef.current = null;
        }}
        className="relative flex-1 min-w-[56px] h-7 rounded-lg bg-slate-900/75 border border-slate-700/60 overflow-hidden cursor-ew-resize touch-none flex items-center justify-center"
      >
        <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-sky-500/20 via-sky-400/60 to-sky-500/20 pointer-events-none" />
        <span
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-sky-300 border-2 border-[#070b14] shadow-[0_0_8px_rgba(56,189,248,0.85)] pointer-events-none transition-[left] duration-75"
          style={{ left: `${10 + normalizedPos * 80}%` }}
        />
        <span className="relative z-10 flex items-center gap-1 text-[10px] font-semibold text-slate-200/95 pointer-events-none px-1.5 rounded bg-[#070b14]/65">
          <RotateCcw className="w-2.5 h-2.5 text-sky-300" />
          <span className="font-mono-num text-sky-300">{yawDegrees}°</span>
        </span>
      </div>

      <button
        type="button"
        onClick={() => onStepYaw(Math.PI / 4)}
        className="w-7 h-7 rounded-lg bg-slate-900/80 hover:bg-slate-800 active:scale-95 text-slate-200 flex items-center justify-center shrink-0 touch-none transition-all"
        title="Rotate camera +45°"
        aria-label="Rotate Arena Right 45 Degrees"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};
