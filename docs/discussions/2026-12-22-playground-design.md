# 2026-12-22 — The block-blast playground design session

Summary of the main-chat session where Chip and Lotus designed the whole
block-blast playground (then called GEOMETRIC). Faithful summary with
dates; the locked design docs in `../design/` are the authority where
they exist.

## The vision Chip brought

Chip shared a vision/architecture document he had fleshed out with another
agent: **GEOMETRIC** — a 3D geometric physics playground,
"Build. Balance. Break. Play." Three experiences on one foundation:

- **Playground** — unrestricted physics sandbox: place, move, rotate,
  stack, throw, destroy geometric objects in different materials, no
  mandatory objectives.
- **Challenges** — Blast, Tower, Balance, Demolition, Bridge on the
  shared geometry/physics/material systems.
- **Workshop** — custom structures and challenges, later.

It merged Chip's wrap-up list — Tetris-style, physics Blockout-style, and
Block Blast-style games — into one title. Research context that day:
block puzzle is one of the biggest ad-complaint pools in casual games,
and **fair piece generation** is what Block Blast players beg for; a fair,
ad-free version is the Grey Harbor promise.

Chip's direction: the game lives in `G:\Projects` in a folder with the
name from his document. Phase 0 (technical feasibility) first.

## Engine: Godot spike, then Three.js + Rapier + Tauri 2

- Phase 0 research settled the vision doc's Jolt-in-WASM question: Jolt
  is built into Godot (default since 4.6), so no custom engine build or
  GDExtension; single-threaded web export needs no COOP/COEP headers
  (GitHub Pages can't send them); GDScript, not C#, for web.
- Godot 4.8 stable installed on Leviathan (`G:\Tools\Godot-4.8`); spike
  scaffolded (Compatibility renderer, Jolt set explicitly — a
  hand-written project file silently falls back to GodotPhysics
  otherwise), headless-verified, web export ~32.4 MB raw / ~9.7 MB
  gzipped.
- Chip playtested: fine at first, **got slow after mashing +10 a few
  times**. He raised Tauri 2 + Three.js as the other option.
- Identical spike built in Three.js 0.188 + Rapier 0.21: ~1.8 MB gzipped
  vs Godot's ~9.7 MB. Chip tested it — "a little more performant" — then
  reported **200+ bodies at 90 FPS** and chose Three.js + Rapier with a
  Tauri 2 shell: *"make it so number one."*
- Real project scaffolded Tauri 2 + Vite + TypeScript, spike promoted
  into `src/scenes/playground.ts`, `src/systems/{blocks,arena}.ts`,
  `src/core/cameraRig.ts`; build verified clean (~1.79 MB gzipped),
  identifier `net.greyharbor.geometric`, zero native permissions. Godot
  fossils cleared to the Recycle Bin at Chip's direction. Godot itself
  stays installed — Chip has a Godot version of WordSprout.
- Working lesson from that day: files open in Chip's editor lock writes,
  so fixes silently don't land until he closes them — check the write
  landed before telling him to refresh. Same for stale dev builds.

## Playground polish and the quality principle

Chip directed playground polish with files modified directly on Leviathan.
Landed and approved ("perfect. I'm happy with the playground"):

- Mass by volume × material density (wood/rubber/stone/glass/steel, later
  energy), drag/gravity spread so big dense bodies out-fall small light
  ones — Chip's ask: bigger body, more mass, faster fall.
- Seven shapes: box, cylinder, sphere, plank, beam, wedge, L-piece.
- Real image textures, not procedural (Chip's preference): Poly Haven CC0
  PBR diffuse/normal/roughness + bump maps; glass kept procedural for
  transparency. Coastal HDRI sky, ACES tone mapping, soft shadows, bloom.
  Neon toggle with solid-neon energy blocks (Chip's reference look).

Then Chip set the quality bar, in his words: amp up the lighting — real
reflection, refraction, specularity; real material textures, real-world
lighting, real physics. On a phone or low-spec machine, **fake it**:
"everything or nothing." To the player, quality modes must be
**indistinguishable** from one another. Implemented as adaptive tiers
(Ultra/High/Low, no settings menu): physical materials, glass transmission
at IOR 1.5, clearcoat; low tier fakes refraction as tinted transparency
and boosts emissive to stand in for bloom.

## Blast design — talked through, locked

Chip chose to talk the Blast design through first, one decision at a
time, and locked it (saved to `../design/BLAST-DESIGN.md`):

- **Layered 3D volume — clear planes.** 8×8 footprint, 6 layers (384
  cells), more than four layers at Chip's direction. Not flat Block
  Blast, not falling Tetris.
- Pieces **settle with gravity** (Rapier), resting on what is below.
- **Only full planes clear**: a complete 8×8 plane (64 cells) blasts out,
  everything above drops. Chosen over rows/columns. Known trade: slow
  burn — plane-progress HUD is essential, piece weights lean big.
  Identity: **"Build the plane, blast the plane."**
- **Tray of 3** classic polyominoes (1–5 cells), weighted toward larger
  classics.
- **Full 3D rotation**: spin flat, tip onto a side, stand upright.

## Tower — locked the same evening

"lets also opt for a tower. height too." Build upward; **height is the
score**, glowing marker line + meters on the HUD. Not Jenga removal (may
come later as a variant). Materials become strategy: steel low for
ballast, wood and energy high where weight kills you. Tower is a level
type inside Blast, not a separate mode. Order: Blast first, then Tower.
Saved to `../design/TOWER-DESIGN.md`.

Levels: infinite, alternating Blast (clear N planes) and Tower (reach
target height), difficulty escalating per cycle.

## Builds and playtest

- **Blast v1** built to the locked design (`src/gameplay/blast.ts`,
  playground BLAST button / `?mode=blast`): tray pick, ghost preview,
  R rotate / T tip, gravity settle, plane blast-out as physics bodies
  with collapse, score + best-plane-progress HUD, game-over check across
  all 24 orientations. Tower built as alternating level type (height
  held stable 2 s; targets/base shrink per cycle).
- Playtest bugs Chip found, and fixes:
  - **False "volume is full" after exactly 3 pieces** — game-over check
    ran before the next tray was dealt, so an all-used tray read as
    nothing fits. Guard: only check when an unused piece exists; dealing
    a new tray clears the flag.
  - **No view rotation, too few key bindings** — left-drag orbit (clean
    click still places), Q/E camera, WASD/arrows aim, Space/Enter
    place/drop, R rotate, T tip, Tab cycle tray, 1/2/3 pick piece, wheel
    zoom, listed in the HUD.
  - **Bloom/ghost blowout** in Chip's screenshot — bloom 0.75 → 0.45,
    ghost emissive cut, ambient raised.
  - **Freeze on first 64/64 plane** (score 840) — infinite loop in
    collapse code shifting empty layers; replaced with single-pass layer
    compaction that cannot loop.

## On-ramp pivots

Chip, late that evening: use solid colors for now; the 3D tower is
challenging — start easier, a standard 2D Tetris-like game of falling
pieces steered down through about level 5, then go 3D. (This superseded
the ramp note in BLAST-DESIGN.md: flat 8×8 tray-of-3 levels 1–5.)

- Chip pointed at his existing Tetris (`G:\Projects\tetris\tetris.html`):
  "look at my tetris game more closely. in this mode, it should follow
  that design and operation."
- Levels 1–5 rebuilt modeled on it: 10×20 well, 7-bag, ghost, wall
  kicks, classic 40/100/300/1200 scoring, his palette, beveled flat tile
  faces, start gate, line goals rising with drop speed, cleared lines
  blasting out as physics cubes, auto-advance after level complete.
  Chip's view requirements: truly flat, head-on square camera, no
  trapezoid lean, no 3D-looking pieces, **bloom eliminated** in these
  levels. Keyboard + mouse (he has no touch on Leviathan) plus touch
  gestures.
- Chip played through to the 3D shift: "not as smooth and gameplay is
  broken." Smoothing built: **Level 6 = 3D Blast intro** (one plane),
  **Level 7 = first Tower** (4.2 m target, bigger 8.5 m base), then
  Blast/Tower alternate with gentler escalation. Chip stopped for the
  night before testing — **his verdict on the smoothed Level 6 transition
  is still the open gate.**

## Repo

That night, at Chip's request, private repo **ChipCreates/geometric**
created and the full project pushed and verified on main (31 source
files, 25 binary assets). Private stays private: never named in public
copy until Chip makes it public.

## Provenance

Summarized 2026-12-27 from the design docs in `../design/`, the GEOMETRIC
project README ("modes define rules, win/lose conditions, and scoring on
top of the shared foundation — they do not get their own physics or
rendering"), Phase 0 briefs, and session records. Where this summary and
`../design/` disagree, `../design/` wins.
