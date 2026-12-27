# 2026-12-27 — Tessera becomes the base

Summary of the session where Tessera was found and Chip directed that the
block-blast game be built as its extension. The locked 2026-12-22 design
(`../design/`, `2026-12-22-playground-design.md`) is not redesigned here.

## Tessera found

Chip: "I found my original implementation of tetris, that I called
Tessera" — at `/mnt/Deep_Forge/Projects/tetris/Tessera - Grey Harbor.html`
on Leviathan.

That folder holds two files:

- `tetris.html` (2026-08-05, 23,223 bytes, 599 lines) — the older
  original, the same game GEOMETRIC's falling levels were modeled on
  2026-12-22.
- `Tessera - Grey Harbor.html` (modified 2026-12-25, 46,878 bytes, 1,054
  lines) — a near-total rewrite/expansion; only ~14 unique lines in
  common with the original.

Tessera as found, single-file React game:

- **Standard** tetrominoes, **Expert** all 12 pentominoes, **Master**
  mixed 4- and 5-tile pieces — the pentomino twist is its identity.
- Bag randomizer, hold, ghost piece (outline/solid/off), wall kicks,
  460 ms lock delay with resets, next queue (holds 3, UI showed 1).
- Scoring 100/300/500/800/1200 × level (5-line clear possible in
  pentomino modes), drop interval 920 ms scaling ×0.84/level.
- 8 achievements + per-mode high scores in localStorage; synthesized SFX,
  no audio files; keyboard (arrows/Z/X/C/Space/P), swipe/tap/flick touch,
  on-screen pad; beveled gradient tiles.

Ship gaps found on inspection (static only, not run-verified that day):
menu claims "Offline-first" but Tailwind/React/Babel load from CDNs with
in-browser JSX compile — breaks Grey Harbor's offline/no-external-calls
laws; no service worker/manifest; next queue shows 1 of 3; no DAS/ARR or
WASD; settings not persisted; no auto-pause on tab hide;
`user-scalable=no` in the viewport.

## Chip's direction

- "I want to use it as the new base for the block blast game. It should
  be an extension of this game."
- "new repo and folder for Tessera"

Done that day: private repo **ChipCreates/Tessera** (the GitHub App could
not create it — 403 — so it was created via Chip's authenticated `gh` on
Leviathan; kept private, Chip did not say public), folder
`/mnt/Deep_Forge/Projects/Tessera`, seed commit `4a3e549` with the
original byte-identical as `index.html` (sha256 `498fc6d6…`, now preserved
at `legacy/tessera-original.html`), README, and an extension doc.

## The correction

Lotus's first extension doc reinvented a flat 2D Block Blast mode (8×8
rows/columns, combo streaks) and re-asked locked questions (rotation,
board size, fair-tray guarantee). Chip corrected it: **"We did all of this
before. We designed the whole block blast playground"** — main chat,
2026-12-22. That flat-2D design is **superseded**; see `../DECISIONS.md`.

Fixed same day (commit `0793e9f`): extension doc rewritten to carry the
locked design over unchanged — 3D physics playground sandbox, Blast
8×8×6 gravity-settle plane-clear tray-of-3 full-3D-rotation, Tower as
alternating level type, Balance/Demolition/Bridge later, Workshop after —
with Tessera as the falling-game base/front door (the on-ramp role
identified 2026-12-22), reusing the existing GEOMETRIC Three.js + Rapier
playground/Blast/Tower code where it fits. Original design docs copied
into `../design/`.

Open implementation question left from that fix: port/merge the GEOMETRIC
code into this repo vs. keep it as reference and rebuild on Tessera's
stack.

## Naming question — parked

Chip, asked whether the playground extension keeps the GEOMETRIC name
inside Tessera or GEOMETRIC retires and everything is Tessera:
"I don't know, now." Recorded as an **open decision** in
`../DECISIONS.md`. Until Chip decides: rename nothing, neutral wording
only (Tessera app, playground module).

## Stack direction and packaging pass

Chip: **"proper Rust wrapper-tauri2, ract, threejs, sqllite3"** — Tauri 2
Rust wrapper, React, Three.js, SQLite3. Then: "Start the Tessera
packaging pass", and "put all relevant documentation and discussions
surrounding this game into a docs folder".

Packaging pass scope (build order step 1 in `../BLAST-EXTENSION.md`):

1. Vite + React + TypeScript + Tailwind app; no CDN/external runtime refs.
2. Known-gap fixes: next queue shows all 3, WASD + DAS/ARR, settings
   persisted, auto-pause on visibility change, viewport zoom allowed.
3. SQLite3 storage: Rust rusqlite in the Tauri wrapper owning the schema
   (kv table: stats/achievements/settings), sql.js + IndexedDB blob on
   web/PWA with the same schema, localStorage fallback + legacy migration.
   Mirrors KingCraft conventions.
4. Tauri 2 wrapper, identifier `net.greyharbor.tessera`, generated icons,
   minimal capabilities; Rust DB unit tests.
5. Three.js dependency + lazy-loaded playground module proving the stack
   (foundation preview; no Blast gameplay this pass).
6. PWA manifest + icons + service worker precaching the shell incl.
   sql.js WASM; relative base for subpath hosting.
7. Engine unit tests; typecheck/build/preview verification.
8. Docs tree compiled (this folder) and README updated in the same pass —
   Chip's standing rule: documentation reflects changes when they land.

Results are recorded in the repo history and `../BLAST-EXTENSION.md`
build-order status.
