import React from 'react';
import { X } from 'lucide-react';
import { keyLabel, type BindingMap } from '../../game/bindings';
import type { TowerSnapshot } from '../../geo/host';

interface TowerObjectiveBannerProps {
  towerSnap: TowerSnapshot;
  bindings: BindingMap;
  onDismiss: () => void;
}

export const TowerObjectiveBanner: React.FC<TowerObjectiveBannerProps> = ({
  towerSnap,
  bindings,
  onDismiss,
}) => (
  <div className="pointer-events-auto absolute left-1/2 -translate-x-1/2 top-12 portrait:top-[8.5rem] z-10 w-[min(520px,94%)]">
    <div className="relative surface-dock rounded-xl pl-3 pr-8 py-2 text-center space-y-0.5">
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss objective banner"
        title="Dismiss banner"
        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <div className="text-xs font-semibold text-white">
        🎯 Build to {towerSnap.target.toFixed(1)} m — now {towerSnap.height.toFixed(1)} m
        <span className="text-slate-400 font-normal"> · hold steady 2s at the line to win</span>
      </div>
      <div className={`text-[11px] font-medium ${towerSnap.holdProgress > 0 ? 'text-amber-300' : 'text-sky-200'}`}>
        {towerSnap.holdProgress > 0
          ? `Holding steady… ${(towerSnap.holdProgress * 2).toFixed(1)} / 2.0s — don't let it topple!`
          : towerSnap.height >= towerSnap.target * 0.85 && towerSnap.height > 0
            ? 'Nearly there — place gently, keep it steady'
            : towerSnap.height > 0
              ? 'Building… heavy pieces low, light pieces high'
              : 'Pick a tray piece and drop it on the platform'}
      </div>
      <div className="text-[10px] text-slate-400">
        Tray refills forever ({towerSnap.tray.length} ready) · Arrows/WASD aim ·{' '}
        {keyLabel((bindings['geo.rotateYaw'] ?? ['r'])[0])} rotate ·{' '}
        {keyLabel((bindings['geo.tip'] ?? ['t'])[0])} tip ·{' '}
        {keyLabel((bindings['geo.place'] ?? ['space'])[0])} drop
      </div>
    </div>
  </div>
);

interface TowerIntroModalProps {
  targetMeters: number;
  onDismiss: () => void;
}

export const TowerIntroModal: React.FC<TowerIntroModalProps> = ({
  targetMeters,
  onDismiss,
}) => (
  <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070b14]/70 p-4">
    <div
      className="surface-dock rounded-2xl p-5 max-w-sm w-full space-y-3"
      role="dialog"
      aria-modal="true"
      aria-label="How Tower works"
    >
      <h2 className="font-display text-xl font-bold text-white">🏗️ How Tower works</h2>
      <ol className="text-sm text-slate-300 space-y-1.5 list-decimal pl-5 leading-relaxed">
        <li>
          <strong className="text-white">Goal:</strong> stack pieces past the glowing{' '}
          {targetMeters.toFixed(1)} m beacon line.
        </li>
        <li>
          <strong className="text-white">Hold it:</strong> keep the tower steady above the line for
          2 seconds to win.
        </li>
        <li>
          <strong className="text-white">Pick &amp; aim:</strong> choose from the tray of 3 (it
          refills forever), aim with arrows/WASD or the dock, rotate/tip, then drop.
        </li>
        <li>
          <strong className="text-white">Materials matter:</strong> solid pieces first; as
          materials arrive (Wood, Stone, Rubber, Steel…), heavy pieces low for ballast, light pieces
          up high.
        </li>
        <li>
          <strong className="text-white">Stability limit:</strong> you can lose up to 5 blocks off
          the plinth before the tower collapses.
        </li>
      </ol>
      <p className="text-xs text-slate-400">
        Aim with the glowing reticle on the tower top; your peak height is remembered.
      </p>
      <button
        type="button"
        autoFocus
        onClick={onDismiss}
        className="btn-primary w-full rounded-xl py-2.5 px-4 text-sm font-bold"
      >
        Start building
      </button>
    </div>
  </div>
);
