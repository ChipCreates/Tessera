import { Playground } from "./scenes/playground";
import { Blast } from "./gameplay/blast";
import { Tower } from "./gameplay/tower";
import { Falling } from "./gameplay/falling";

// GEOMETRIC — Build. Balance. Break. Play.
// Modes: ?mode=blast for BLAST, default is the playground.
const mode = new URLSearchParams(location.search).get("mode");
if (mode === "blast") {
  // Endless levels, alternating Blast / Tower, harder each cycle.
  const level = Math.max(1, Number(new URLSearchParams(location.search).get("level")) || 1);
  if (level <= 5) {
    // On-ramp: falling pieces you steer down, Tetris-like.
    document.getElementById("bar")!.innerHTML = `
      <button data-kind="next">Next Level ▶</button>
      <button data-kind="newgame">Restart</button>
      <button data-kind="playground">Playground</button>`;
    const falling = await Falling.create(level);
    falling.run();
  } else if (level >= 7 && level % 2 === 1) { // L6 Blast intro, L7 Tower, alternate
    document.getElementById("bar")!.innerHTML = `
      <button data-kind="next">Next Level ▶</button>
      <button data-kind="restart">Restart</button>
      <button data-kind="playground">Playground</button>`;
    const tower = await Tower.create(level);
    tower.run();
  } else {
    document.getElementById("bar")!.innerHTML = `
      <button data-kind="rotate">⟳ Rotate (R)</button>
      <button data-kind="tip">⤵ Tip (T)</button>
      <button data-kind="next">Next Level ▶</button>
      <button data-kind="newgame">Restart</button>
      <button data-kind="playground">Playground</button>`;
    const blast = await Blast.create(level);
    blast.run();
  }
} else {
  const bar = document.getElementById("bar")!;
  const btn = document.createElement("button");
  btn.textContent = "▶ BLAST";
  btn.addEventListener("click", () => (location.search = "?mode=blast"));
  bar.prepend(btn);
  const playground = await Playground.create();
  playground.run();
}
