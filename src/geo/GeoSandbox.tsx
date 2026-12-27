// Geo Sandbox — the GEOMETRIC playground integrated into Tessera as Geo
// (Chip, 2026-12-27: Tessera is the first-class game; Geo is the sandbox
// inside it, part of the app, lazy-loaded behind the menu).
//
// Modes: Playground (physics sandbox), Blast (8x8x6 plane-clear),
// Tower (height is the score), and Levels — the original sequence:
// falling levels 1-5 on-ramp, then Blast/Tower alternating from level 6.
// Tessera's own falling game remains the falling experience; the Geo
// falling levels are the on-ramp into Blast/Tower as designed 2026-12-22.

import { useEffect, useRef, useState } from "react";
import type { GeoHost, GeoMode, GeoScene } from "./host";
import { Playground } from "./scenes/playground";
import { Blast } from "./gameplay/blast";
import { Tower } from "./gameplay/tower";
import { Falling } from "./gameplay/falling";
import "./geo.css";

const PLAYGROUND_BUTTONS: Array<[string, string]> = [
  ["box", "+ Box"], ["cylinder", "+ Cylinder"], ["sphere", "+ Sphere"],
  ["plank", "+ Plank"], ["wedge", "+ Wedge"], ["lpiece", "+ L-Piece"],
  ["beam", "+ Beam"], ["mixed", "+10 Mixed"], ["energy", "+ Energy"],
  ["neon", "✦ Neon"], ["clear", "Clear"],
];

function barButtons(mode: GeoMode, level: number): Array<[string, string]> {
  if (mode === "playground") return PLAYGROUND_BUTTONS;
  if (mode === "blast" || (mode === "levels" && level >= 6 && level % 2 === 0)) {
    return [["rotate", "⟳ Rotate (R)"], ["tip", "⤵ Tip (T)"],
      ["next", "Next Level ▶"], ["newgame", "Restart"], ["playground", "Playground"]];
  }
  if (mode === "tower" || (mode === "levels" && level >= 7)) {
    return [["next", "Next Level ▶"], ["restart", "Restart"], ["playground", "Playground"]];
  }
  return [["next", "Next Level ▶"], ["newgame", "Restart"], ["playground", "Playground"]];
}

export default function GeoSandbox({ onClose }: { onClose: () => void }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<GeoMode>("playground");
  const [level, setLevel] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    const hud = hudRef.current;
    const bar = barRef.current;
    if (!container || !hud || !bar) return;
    let cancelled = false;
    let scene: GeoScene | null = null;
    setError(null);
    hud.innerHTML = "Geo<br>loading…";

    const host: GeoHost = {
      container, hud, bar,
      navigate: (m, l) => {
        if (m === "levels") { setLevel(l ?? 1); setMode("levels"); }
        else setMode(m);
      },
      restart: () => setNonce((n) => n + 1),
    };

    (async () => {
      try {
        if (mode === "playground") scene = await Playground.create(host);
        else if (mode === "blast") scene = await Blast.create(host, Math.max(6, level));
        else if (mode === "tower") scene = await Tower.create(host, Math.max(7, level));
        else if (level <= 5) scene = await Falling.create(host, level);
        else if (level >= 7 && level % 2 === 1) scene = await Tower.create(host, level);
        else scene = await Blast.create(host, level);
        if (cancelled) { scene.dispose(); return; }
        scene.run();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => { cancelled = true; scene?.dispose(); };
  }, [mode, level, nonce]);

  const tab = (m: GeoMode, label: string, l?: number) => (
    <button
      key={m}
      onClick={() => { if (l) setLevel(l); setMode(m); }}
      className={`px-3 py-1.5 rounded-lg text-sm font-bold border ${
        mode === m
          ? "bg-amber-400 text-slate-950 border-amber-300"
          : "bg-slate-800/80 text-slate-200 border-slate-600 hover:bg-slate-700"}`}
    >{label}</button>
  );

  return (
    <div className="geo-sandbox fixed inset-0 z-40 bg-[#0d1724]">
      <div ref={mountRef} className="absolute inset-0" />
      <div ref={hudRef} className="geo-hud" />
      <div className="absolute top-3 right-3 z-10 flex flex-wrap justify-end gap-2 max-w-[70vw]">
        {tab("playground", "Playground")}
        {tab("blast", "Blast", 6)}
        {tab("tower", "Tower", 7)}
        {tab("levels", "Levels", 1)}
        <button
          onClick={onClose}
          className="px-3 py-1.5 rounded-lg text-sm font-bold border bg-slate-800/80 text-slate-200 border-slate-600 hover:bg-slate-700"
        >✕ Tessera</button>
      </div>
      {error && (
        <div className="absolute inset-0 z-20 flex items-center justify-center text-slate-200 text-sm p-6 text-center">
          Geo failed to start: {error}
        </div>
      )}
      <div ref={barRef} className="geo-bar">
        {barButtons(mode, level).map(([kind, label]) => (
          <button key={kind} data-kind={kind}>{label}</button>
        ))}
      </div>
    </div>
  );
}
