import React, { useEffect, useRef, useState } from 'react';
import { Plus, Sparkles, Gem, Layers } from 'lucide-react';
import type { BlockKind } from '../../geo/host';
import { SANDBOX_SHAPES } from './TrayIcons';

interface ShapePickerProps {
  onSpawnShape: (kind: BlockKind) => void;
  onSpawnMixed: () => void;
  onSpawnEnergy: () => void;
  onSpawnCrystal: () => void;
  onSpawnBrass: () => void;
  compact?: boolean;
  /** Direction the popover opens ('down' for desktop rail, 'up' for portrait bottom bar). */
  placement?: 'down' | 'up';
}

/**
 * Compact popover shape & special-material chooser for Geo Sandbox.
 * Matches LevelPickerBar's crisp dark-card grid style and keeps the left rail clean.
 */
export const ShapePicker: React.FC<ShapePickerProps> = ({
  onSpawnShape,
  onSpawnMixed,
  onSpawnEnergy,
  onSpawnCrystal,
  onSpawnBrass,
  compact = false,
  placement = 'down',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top?: number; bottom?: number }>({ left: 8, top: 120 });
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const updateCoords = () => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return;
    const popW = Math.min(280, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - popW - 12));
    if (placement === 'up') {
      setCoords({ left, bottom: window.innerHeight - r.top + 6 });
    } else {
      setCoords({ left, top: r.bottom + 6 });
    }
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (wrapRef.current && !wrapRef.current.contains(target)) {
        const menu = document.getElementById('tessera-shape-picker-menu');
        if (menu && menu.contains(target)) return;
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updateCoords);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updateCoords);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, placement]);

  return (
    <div ref={wrapRef} className="relative w-full">
      <div className="flex items-stretch gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Add Shape"
          className={`flex-1 btn-primary rounded-xl flex flex-col items-center justify-center gap-0.5 font-bold whitespace-nowrap transition-colors ${
            compact ? 'h-16 px-2' : 'h-20 px-2'
          }`}
        >
          <Plus className={compact ? 'w-6 h-6 stroke-[2.5]' : 'w-8 h-8 stroke-[2.5]'} />
          <span className="text-[11px] leading-tight tracking-tight">Add Shape</span>
        </button>

        <button
          type="button"
          onClick={onSpawnMixed}
          className={`btn-tactile rounded-xl font-semibold text-sky-300 flex flex-col items-center justify-center gap-0.5 whitespace-nowrap shrink-0 ${
            compact ? 'h-16 px-2.5 text-[10px]' : 'h-20 px-3 text-[11px]'
          }`}
          title="Spawn 8 mixed shapes"
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span>+8 Mix</span>
        </button>
      </div>

      {open && (
        <div
          id="tessera-shape-picker-menu"
          role="menu"
          aria-label="Spawn shapes and materials"
          style={{ left: coords.left, top: coords.top, bottom: coords.bottom }}
          className="fixed z-50 w-[min(280px,calc(100vw-24px))] rounded-xl border border-slate-700/90 bg-[#0d1424]/98 p-2.5 shadow-2xl shadow-black/80 space-y-2.5"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[10px] font-semibold tracking-wider uppercase text-slate-400 flex items-center gap-1">
                <Layers className="w-3 h-3" /> Shapes
              </span>
              <span className="text-[10px] text-slate-500">Tap to drop</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SANDBOX_SHAPES.map(({ kind, label }) => (
                <button
                  key={kind}
                  type="button"
                  role="menuitem"
                  onClick={() => onSpawnShape(kind)}
                  className="btn-tactile rounded-lg h-8 px-2.5 text-[11px] font-semibold text-slate-100 hover:text-white flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3 h-3 text-amber-300 shrink-0" />
                  <span>{kind === 'riverrock' ? 'River Rock' : label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800 pt-2 space-y-1.5">
            <div className="px-0.5 text-[10px] font-semibold tracking-wider uppercase text-slate-400">
              Special Materials
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={onSpawnEnergy}
                className="btn-tactile rounded-lg h-8 px-1.5 text-[10px] font-semibold text-cyan-300 flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>Energy</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={onSpawnCrystal}
                className="btn-tactile rounded-lg h-8 px-1.5 text-[10px] font-semibold text-purple-300 flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Gem className="w-3 h-3 shrink-0" />
                <span>Crystal</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={onSpawnBrass}
                className="btn-tactile rounded-lg h-8 px-1.5 text-[10px] font-semibold text-amber-300 flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3 h-3 shrink-0" />
                <span>Brass</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
