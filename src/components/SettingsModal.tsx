import React, { useEffect, useState } from 'react';
import { X, Settings, RotateCcw, Music, Volume2, Ghost } from 'lucide-react';
import type { GhostMode } from './FallingBoard';
import {
  BINDING_ACTIONS,
  applyRemap,
  defaultBindings,
  findConflict,
  keyLabel,
  normalizeKey,
  type BindingMap,
  type BindingScope,
} from '../game/bindings';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  bindings: BindingMap;
  onBindingsChange: (bindings: BindingMap) => void;
  musicOn: boolean;
  onMusicOnChange: (on: boolean) => void;
  musicVolume: number;
  onMusicVolumeChange: (volume: number) => void;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  ghostMode: GhostMode;
  onGhostModeChange: (mode: GhostMode) => void;
  dasMs: number;
  onDasMsChange: (ms: number) => void;
  arrMs: number;
  onArrMsChange: (ms: number) => void;
}

const GROUPS: Array<{ scope: BindingScope; title: string }> = [
  { scope: 'falling', title: 'Falling — Classic & Campaign' },
  { scope: 'geo', title: 'Geo — Blast / Tower / Playground' },
  { scope: 'general', title: 'General' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  bindings,
  onBindingsChange,
  musicOn,
  onMusicOnChange,
  musicVolume,
  onMusicVolumeChange,
  muted,
  onMutedChange,
  ghostMode,
  onGhostModeChange,
  dasMs,
  onDasMsChange,
  arrMs,
  onArrMsChange,
}) => {
  const [capturing, setCapturing] = useState<{ actionId: string; slot: number } | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCapturing(null);
      setWarning(null);
    }
  }, [open ]);

  useEffect(() => {
    if (!capturing) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const key = normalizeKey(e.key);
      if (key === 'escape') {
        setCapturing(null);
        return;
      }
      const conflict = findConflict(bindings, capturing.actionId, key);
      if (conflict) {
        setWarning(`“${keyLabel(key)}” already triggers “${conflict.label}”. Pick another key.`);
        return;
      }
      const next = applyRemap(bindings, capturing.actionId, capturing.slot, key);
      if (!next) {
        setWarning(`“${keyLabel(key)}” is already bound to this action.`);
        return;
      }
      onBindingsChange(next);
      setWarning(null);
      setCapturing(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing, bindings, onBindingsChange]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div
        className="surface-dock rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Settings" aria-modal="true"
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Settings className="w-5 h-5 text-sky-300" /> Settings
            </h2>
            <div className="text-xs text-slate-400">
              Sound, ghost piece, and remappable keys.
            </div>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="btn-tactile w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6">
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-sky-300" /> Sound effects
            </h3>
            <div className="surface-panel rounded-xl px-3.5 py-3 flex items-center gap-4">
              <button type="button" onClick={() => onMutedChange(!muted)} aria-pressed={!muted}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${!muted ? 'bg-sky-400/20 border-sky-400/70 text-sky-200' : 'bg-slate-900/80 border-slate-700/80 text-slate-300'}`}>
                {muted ? 'All sound muted' : 'Sound on'}
              </button>
              <span className="text-xs text-slate-400">Mutes effects and music together. The Menu drawer mute toggle and the M key do the same.</span>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
              <Ghost className="w-3.5 h-3.5 text-sky-300" /> Ghost piece
            </h3>
            <div className="surface-panel rounded-xl px-3.5 py-3 flex items-center gap-2">
              {(['outline', 'solid', 'off'] as GhostMode[]).map((m) => (
                <button key={m} type="button" onClick={() => onGhostModeChange(m)} aria-pressed={ghostMode === m}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold capitalize transition-colors ${ghostMode === m ? 'bg-sky-400/20 border-sky-400/70 text-sky-200' : 'bg-slate-900/80 border-slate-700/80 text-slate-300'}`}>
                  {m}
                </button>
              ))}
              <span className="text-xs text-slate-400 ml-2">Shows where the falling piece will land.</span>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-400">Classic handling — DAS / ARR</h3>
            <div className="surface-panel rounded-xl px-3.5 py-3 space-y-2.5">
              <label className="flex items-center gap-3 text-xs text-slate-300">
                <span className="w-12 shrink-0 font-semibold">DAS</span>
                <input
                  type="range"
                  min={60}
                  max={240}
                  step={5}
                  value={dasMs}
                  onChange={(e) => onDasMsChange(Number(e.target.value))}
                  className="flex-1 accent-sky-400"
                  aria-label="Delayed Auto Shift (ms)"
                />
                <span className="font-mono-num w-14 text-right text-slate-200">{dasMs} ms</span>
              </label>
              <label className="flex items-center gap-3 text-xs text-slate-300">
                <span className="w-12 shrink-0 font-semibold">ARR</span>
                <input
                  type="range"
                  min={0}
                  max={80}
                  step={5}
                  value={arrMs}
                  onChange={(e) => onArrMsChange(Number(e.target.value))}
                  className="flex-1 accent-sky-400"
                  aria-label="Auto Repeat Rate (ms)"
                />
                <span className="font-mono-num w-14 text-right text-slate-200">{arrMs} ms</span>
              </label>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Delay before slide repeat (DAS) and repeat speed (ARR).</span>
                <button
                  type="button"
                  onClick={() => {
                    onDasMsChange(140);
                    onArrMsChange(35);
                  }}
                  className="text-sky-300 hover:text-white font-semibold"
                >
                  Reset
                </button>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-sky-300" /> Music — arcade chiptune
            </h3>
            <div className="surface-panel rounded-xl px-3.5 py-3 flex items-center gap-4">
              <button
                type="button"
                onClick={() => onMusicOnChange(!musicOn)}
                aria-pressed={musicOn}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                  musicOn
                    ? 'bg-sky-400/20 border-sky-400/70 text-sky-200'
                    : 'bg-slate-900/80 border-slate-700/80 text-slate-300'
                }`}
              >
                {musicOn ? 'Music on' : 'Music off'}
              </button>
              <label className="flex items-center gap-2 flex-1 text-xs text-slate-300">
                Volume
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(musicVolume * 100)}
                  disabled={!musicOn}
                  onChange={(e) => onMusicVolumeChange(Number(e.target.value) / 100)}
                  className="flex-1 accent-sky-400"
                  aria-label="Music volume"
                />
                <span className="font-mono-num w-9 text-right">
                  {Math.round(musicVolume * 100)}%
                </span>
              </label>
            </div>
          </section>

          <h3 className="text-xs font-semibold text-slate-400">Key bindings — click a key, then press its replacement</h3>
          {warning && (
            <div className="rounded-lg border border-amber-400/50 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              {warning}
            </div>
          )}
          {GROUPS.map((group) => (
            <section key={group.scope} className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-400">{group.title}</h3>
              <div className="surface-panel rounded-xl divide-y divide-slate-800/70">
                {BINDING_ACTIONS.filter((a) => a.scope === group.scope).map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
                    <span className="text-xs text-slate-200">{a.label}</span>
                    <span className="flex gap-1.5 shrink-0">
                      {(bindings[a.id] ?? []).map((k, slot) => {
                        const active =
                          capturing?.actionId === a.id && capturing.slot === slot;
                        return (
                          <button
                            key={`${k}-${slot}`}
                            type="button"
                            onClick={() => {
                              setWarning(null);
                              setCapturing(active ? null : { actionId: a.id, slot });
                            }}
                            className={`px-2 py-1 rounded-md border text-[11px] font-mono-num transition-colors ${
                              active
                                ? 'bg-amber-400/20 border-amber-400/70 text-amber-200 animate-pulse'
                                : 'bg-slate-900/80 border-slate-700/80 text-slate-200 hover:border-sky-400/60'
                            }`}
                            aria-label={`Remap ${a.label}, currently ${keyLabel(k)}`}
                          >
                            {active ? 'press a key…' : keyLabel(k)}
                          </button>
                        );
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}

          <button
            type="button"
            onClick={() => {
              onBindingsChange(defaultBindings());
              setWarning(null);
              setCapturing(null);
            }}
            className="btn-tactile px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset keys to defaults
          </button>
        </div>
      </div>
    </div>
  );
};
