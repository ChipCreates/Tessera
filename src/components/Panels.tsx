import React from 'react';
import { X, CircleHelp, Info } from 'lucide-react';
import { BINDING_ACTIONS, keyLabel, type BindingMap, type BindingScope } from '../game/bindings';

const Shell: React.FC<{open:boolean;onClose:()=>void;title:string;icon:React.ReactNode;children:React.ReactNode}> = ({open,onClose,title,icon,children})=>{
  if(!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4" onClick={onClose}>
      <div className="surface-dock rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden" onClick={e=>e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">{icon}{title}</h2>
          <button type="button" autoFocus onClick={onClose} className="btn-tactile w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white" aria-label={`Close ${title}`}><X className="w-4 h-4"/></button>
        </div>
        <div className="p-5 overflow-y-auto space-y-5 text-sm text-slate-300 leading-relaxed">{children}</div>
      </div>
    </div>
  );
};

const Seg: React.FC<{name:string;children:React.ReactNode}> = ({name,children})=>(
  <section><h3 className="font-display text-base font-bold text-white mb-1">{name}</h3><p>{children}</p></section>
);

const GROUPS: Array<{scope:BindingScope;title:string}> = [
  {scope:'falling',title:'Falling — Classic & Campaign'},
  {scope:'geo',title:'Geo — Blast / Tower / Playground'},
  {scope:'general',title:'General'},
];

export const HelpModal: React.FC<{open:boolean;onClose:()=>void;bindings:BindingMap}> = ({open,onClose,bindings})=>(
  <Shell open={open} onClose={onClose} title="How to play" icon={<CircleHelp className="w-5 h-5 text-sky-300"/>}>
    <p className="text-slate-400">Five stops, one progression: <strong className="text-slate-200">Classic → Campaign → Blast → Tower → Geo</strong>. Finish levels to unlock the next ones.</p>
    <Seg name="Classic">The falling game. Stack the pieces, complete rows to clear them, and don't let the pile reach the top. Standard deals tetrominoes, Expert the twelve pentominoes, Master mixes both. Hold a piece for later; the ghost shows where it will land.</Seg>
    <Seg name="The widening well">You start on a regular Tetris-style board — 10 wide, 9:16 presentation. Every level you complete, the walls slide out and the well gets two columns wider. Rows take longer to fill, but there's room to breathe. Portrait stays classic width; rotate to landscape to see it grow.</Seg>
    <Seg name="Campaign">A guided run: falling stages first, then the harbor opens into 3D Blast and Tower stages with briefings and goals. The on-ramp from flat to full depth.</Seg>
    <Seg name="Blast">Build the plane, blast the plane. Three arenas, all open from the start — Level 1 Cube (fill a flat plane), Level 2 Cylinder (curved wedge pieces, fill a full ring), Level 3 Pyramid (multi-faceted pieces, fill a stepped tier). The level bar labels every level with its shape, and the Arena shape buttons in the scene switch arenas any time. Drop pieces in, fill a whole layer/ring/tier to clear it, and everything above drops. Pick from the tray of three, rotate and tip in full 3D, clear the goal before the arena fills.</Seg>
    <Seg name="Tower">Build upward past the glowing beacon line (Level 1: 4.2 m), then hold the tower steady above it for 2 seconds to win — the HUD shows current height, target, and the hold countdown. Pick from a tray of three that refills forever, aim, rotate/tip, and drop. Materials matter: heavy steel and stone low for ballast, light wood and rubber high. If it topples, keep building — your peak height is remembered. Higher levels ask for more height on a smaller platform.</Seg>
    <Seg name="Materials">Solid pieces first. Blast and Tower Levels 1–3 deal uniform solid-color pieces so shapes and stacking read clean; from Level 4 a new material joins the tray each level — Wood, Stone, Rubber, Steel, Glass, Ceramic, then Energy by Level 10 — each with its own density, friction, and bounce, so steel low and wood high is strategy, not flavor. The level bar and HUD name the new material when it arrives, and it's guaranteed in your first tray. Campaign 3D stages follow the same ramp; Geo challenges unlock materials as they go, and Geo Free Play has the full library.</Seg>
    <Seg name="Geo">The playground at the back of the bus: free-play 3D physics sandbox — spawn shapes, build, balance, break. Eight challenges (body counts and mass goals) if you want a target; Free Play if you don't.</Seg>
    <section>
      <h3 className="font-display text-base font-bold text-white mb-2">Touch</h3>
      <p>Swipe to move, tap to rotate, flick down to drop in the falling game, or use the on-screen pad. In 3D, drag to orbit, pinch to zoom, and use the control dock to nudge, rotate, tip, and place.</p>
    </section>
    <section>
      <h3 className="font-display text-base font-bold text-white mb-2">Keys</h3>
      <p className="text-slate-400 mb-3">Your current bindings — change them any time in Settings (gear icon).</p>
      {GROUPS.map(g=>(
        <div key={g.scope} className="mb-3">
          <h4 className="text-xs font-semibold text-slate-400 mb-1.5">{g.title}</h4>
          <div className="surface-panel rounded-xl divide-y divide-slate-800/70">
            {BINDING_ACTIONS.filter(a=>a.scope===g.scope).map(a=>(
              <div key={a.id} className="flex items-center justify-between gap-3 px-3.5 py-1.5">
                <span className="text-xs text-slate-200">{a.label}</span>
                <span className="flex gap-1.5 shrink-0">{(bindings[a.id]??[]).map(k=>(
                  <span key={k} className="px-2 py-0.5 rounded-md border border-slate-700/80 bg-slate-900/80 text-[11px] font-mono-num text-slate-200">{keyLabel(k)}</span>
                ))}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  </Shell>
);

export const AboutModal: React.FC<{open:boolean;onClose:()=>void;buildMarker:string}> = ({open,onClose,buildMarker})=>(
  <Shell open={open} onClose={onClose} title="About Tessera" icon={<Info className="w-5 h-5 text-sky-300"/>}>
    <img src="./brand/logo.webp" srcSet="./brand/logo-512.webp 512w, ./brand/logo.webp 1024w" sizes="(max-width: 640px) 90vw, 448px" alt="Tessera — 3D Block Blast & Tower Game" className="w-full max-w-md mx-auto" />
    <p><strong className="text-white">Tessera</strong> is a Grey Harbor falling-block puzzle that grows outward — from a classic 10-wide well, through a campaign, into 3D Blast and Tower, ending at Geo, the physics playground at the back of the bus.</p>
    <section>
      <h3 className="font-display text-base font-bold text-white mb-1">The harbor laws</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>No ads. The toll booths are closed.</li>
        <li>No accounts, no subscriptions, nothing to buy.</li>
        <li>No analytics or personal data. Your business is your business.</li>
        <li>Works offline. Your scores and settings stay on your device.</li>
      </ul>
    </section>
    <section>
      <h3 className="font-display text-base font-bold text-white mb-1">Geo</h3>
      <p>Geo is the 3D sandbox inside Tessera — build, balance, break, play. It rides at the back of the bus on purpose: the falling game is the front door, the playground is the easter egg you graduate to.</p>
    </section>
    <section>
      <h3 className="font-display text-base font-bold text-white mb-1">Credits</h3>
      <ul className="list-disc pl-5 space-y-1">
        <li>Music and sound effects are synthesized in-game — an original arcade chiptune, no audio files.</li>
        <li>Fonts: Bricolage Grotesque, Plus Jakarta Sans, JetBrains Mono — SIL Open Font License, self-hosted.</li>
        <li>3D textures: Poly Haven, CC0 (wood, stone, steel, rubber).</li>
        <li>Icon, splash, and header logo art supplied by Chip (logo via Gemini).</li>
        <li>Built with React, Three.js, and Rapier physics.</li>
      </ul>
    </section>
    <p className="font-mono-num text-xs text-slate-500">Tessera · {buildMarker}</p>
  </Shell>
);
