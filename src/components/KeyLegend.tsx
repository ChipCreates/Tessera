import React from 'react';
import {
  BINDING_ACTIONS,
  keyLabel,
  keysFor,
  type BindingMap,
  type BindingScope,
} from '../game/bindings';

interface KeyLegendProps {
  bindings: BindingMap;
  scope: BindingScope;
  compact?: boolean;
}

/** Concise rail labels so narrow side panels never truncate awkwardly or overflow. */
const SHORT_LABELS: Record<string, string> = {
  'falling.left': 'Move left',
  'falling.right': 'Move right',
  'falling.down': 'Soft drop',
  'falling.rotateCw': 'Rotate CW',
  'falling.rotateCcw': 'Rotate CCW',
  'falling.hardDrop': 'Hard drop',
  'falling.hold': 'Hold',
  'falling.pause': 'Pause',
  'geo.left': 'Nudge left',
  'geo.right': 'Nudge right',
  'geo.forward': 'Nudge fwd',
  'geo.back': 'Nudge back',
  'geo.rotateYaw': 'Rotate yaw',
  'geo.tip': 'Tip piece',
  'geo.orbitLeft': 'Orbit left',
  'geo.orbitRight': 'Orbit right',
  'geo.place': 'Place / drop',
  'geo.tray1': 'Tray 1',
  'geo.tray2': 'Tray 2',
  'geo.tray3': 'Tray 3',
  'geo.cycleTray': 'Cycle tray',
  'general.mute': 'Mute',
  'general.escape': 'Pause / close',
  'general.dock': 'Toggle dock',
};

/** On-screen keyboard legend reflecting the live (possibly remapped) keys. */
export const KeyLegend: React.FC<KeyLegendProps> = ({ bindings, scope, compact }) => {
  const actions = BINDING_ACTIONS.filter(
    (a) => a.scope === scope || a.scope === 'general',
  );
  return (
    <div
      className={`surface-panel rounded-xl overflow-hidden ${compact ? 'p-1.5' : 'p-2'}`}
      aria-label="Keyboard controls"
    >
      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-1.5">
        Keys
      </div>
      <ul className="space-y-1">
        {actions.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="text-[10px] text-slate-300 leading-tight truncate min-w-0">
              {SHORT_LABELS[a.id] ?? a.label}
            </span>
            <span className="flex items-center gap-0.5 shrink-0">
              {keysFor(bindings, a.id).map((k) => {
                const isArrow = k.startsWith('arrow');
                return (
                  <kbd
                    key={k}
                    className={`inline-flex items-center justify-center min-w-[18px] h-[16px] px-1 rounded bg-slate-900/90 border border-slate-700/80 text-slate-100 leading-none whitespace-nowrap ${
                      isArrow ? 'font-sans text-[11px] font-bold' : 'font-mono-num text-[9px]'
                    }`}
                  >
                    {keyLabel(k)}
                  </kbd>
                );
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
