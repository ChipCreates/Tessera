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

/** On-screen keyboard legend reflecting the live (possibly remapped) keys. */
export const KeyLegend: React.FC<KeyLegendProps> = ({ bindings, scope, compact }) => {
  const actions = BINDING_ACTIONS.filter(
    (a) => a.scope === scope || a.scope === 'general',
  );
  return (
    <div
      className={`surface-panel rounded-xl ${compact ? 'p-1.5' : 'p-2.5'}`}
      aria-label="Keyboard controls"
    >
      <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-1.5">
        Keys
      </div>
      <ul className="space-y-1">
        {actions.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] text-slate-400 leading-tight truncate">{a.label}</span>
            <span className="flex gap-0.5 shrink-0">
              {keysFor(bindings, a.id).map((k) => (
                <kbd
                  key={k}
                  className="px-1 py-px rounded bg-slate-900/80 border border-slate-700/80 text-[9px] font-mono-num text-slate-200 leading-tight"
                >
                  {keyLabel(k)}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
