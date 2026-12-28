# Tessera — Geo sandbox / Blast extension

Naming (locked 2026-12-27): the app and game are **Tessera**, first-class. The playground inside it is **Geo** — just a sandbox, back of the bus. GEOMETRIC is the retired design-doc name.

Direction (Chip, 2026-12-27): Tessera is the new base for the block-blast
game, and the block-blast game is an **extension of Tessera**.

The design is not new. The whole block-blast playground was designed with
Chip on 2026-12-22 (as GEOMETRIC); those locked decisions carry over
unchanged and are preserved in this repo under `docs/design/`:

- `docs/design/BLAST-DESIGN.md` — Blast rules, levels, onboarding ramp
- `docs/design/TOWER-DESIGN.md` — Tower rules
- `docs/design/GEOMETRIC-Product-Vision-Definition-Architecture.md` — the
  full playground vision: "Build. Balance. Break. Play."

What changes is the base. Tessera — the falling-block game with Standard /
Expert / Master tiers — becomes the front door and foundation the
playground extends from, instead of the falling levels bolted onto the
3D playground afterwards.

## Locked design (2026-12-22, carried over)

**Playground** — unrestricted 3D physics sandbox: place, move, rotate,
stack, throw, and destroy geometric objects in different materials, no
mandatory objectives. The foundation every challenge mode builds on.

**Blast** — "Build the plane, blast the plane."

- Layered 3D volume: originally **8×8 footprint, 6 layers** (384 cells);
  **superseded 2026-12-28** by Chip's orientation-aware cube — portrait
  **8×8×8**, landscape **12×8×8** (see Status below). Not flat
  Block Blast, not falling Tetris.
- Pieces **settle with gravity**, dropped in and resting on what is below
  (Rapier physics).
- **Only full planes clear**: a complete plane (64 cells portrait,
  96 landscape) blasts out and everything above drops. Plane-progress
  HUD is essential; piece weights lean big.
- **Tray of 3** classic polyominoes (1–5 cells), weighted toward larger
  classics. Fair piece generation is the anti-Block-Blast promise.
- **Full 3D rotation**: spin flat, tip onto a side, stand upright.

**Tower** — a level type inside Blast, not a separate mode. Build upward;
**height is the score**, shown as a glowing marker line and meters.
Materials and mass matter (steel low for ballast, wood high).

**Levels** — infinite, alternating Blast and Tower, difficulty escalating:
Blast clears N planes, Tower reaches a target height, repeat harder.

**Later challenge modes** on the same foundation: Balance, Demolition,
Bridge. **Workshop** (custom structures/challenges) after that.

**Quality bar** — real material textures, real-world lighting and physics;
faked on phone/low-spec so quality modes are indistinguishable to the
player. Solid colors first for readability; real materials return later.

## Where Tessera fits

The onboarding problem was already identified on 2026-12-22: the 3D tower
is challenging as an opener, so the game eases in through falling-block
levels modeled on Chip's Tetris, then shifts to 3D Blast/Tower. Tessera is
that falling game, finished and named — Standard, Expert (pentominoes),
and Master tiers, with hold, ghost, achievements, and high scores already
in. As the base, it provides:

- The entry experience and menu the playground modes hang off
- Piece definitions, colors, beveled-tile look, bag randomizer
- Synthesized SFX, achievements, per-mode high scores, settings
- The Grey Harbor packaging: offline-first, no ads/accounts/tracking

The extension grows outward from there: Tessera falling play first, then
the playground and Blast/Tower levels beyond it.

## Existing implementation to draw on

The GEOMETRIC project (`/mnt/Deep_Forge/Projects/geometric`, private repo
ChipCreates/geometric) already contains a working Three.js + Rapier
playground, Blast v1, Tower, and falling levels 1–5, playtested with Chip
on 2026-12-22. The extension should reuse that work where it fits rather
than rebuilding the playground from scratch. Open implementation question:
port/merge that code into this repo, or keep it as reference and rebuild
on Tessera's stack.

## Build order

1. ~~**Package Tessera properly.**~~ **Done 2026-12-27.** Stack per Chip:
   Tauri 2 Rust wrapper + React + Three.js + SQLite3. Vite/React/TS/
   Tailwind self-contained build (no CDN, no in-browser JSX), PWA
   manifest + service worker precaching the shell incl. sql.js WASM,
   SQLite storage (rusqlite native / sql.js+IndexedDB web, same kv
   schema, legacy localStorage migration), known gaps fixed (next-3 UI,
   WASD + DAS/ARR, persisted settings, auto-pause, zoom allowed),
   lazy-loaded Three.js playground foundation preview on the menu,
   engine + Rust DB tests passing. Full documentation compiled into
   `docs/` the same pass. Blast gameplay itself not yet implemented.
2. **Bring the playground in** behind Tessera's menu, reusing the
   GEOMETRIC Three.js + Rapier work: sandbox first, then Blast/Tower
   levels with the locked rules above. **Done 2026-12-27**: code and
   documents imported with full history (ChipCreates/geometric@abe591a,
   that repo retired/archived) and integrated as Geo — `src/geo/`
   playground/Blast/Tower/falling levels mounted in React with clean
   disposal, Rapier added, textures/HDRI in `public/` and precached,
   lazy chunk behind "Geo Sandbox (3D)". Naming locked: Tessera
   first-class, Geo the subordinate sandbox — but a real part of the
   app, not reference code (Chip, 2026-12-27).
3. **Level flow**: falling on-ramp into 3D Blast/Tower alternation.
   **Done 2026-12-28** as Campaign (falling stages 1–3, then alternating
   Blast/Tower) via the Tessera_2 merge; the old Geo falling-levels
   on-ramp does not return. Chip's playtest verdict is still open.
4. **Ship as a Grey Harbor chapter** when Chip says so.

## Status (2026-12-28)

Tessera_2 (Chip's Gemini/AI Studio build) merged into this repo — see
`discussions/2026-12-28-tessera2-merge.md` for what came over, what was
restored, and Chip's locked calls: width-filling landscape board,
orientation-aware Blast cube (8×8×8 portrait / 12×8×8 landscape,
superseding 8×8×6), hierarchy reaffirmed (Classic/Campaign front, Geo
behind one door), self-hosted fonts. Cylinder and pyramid Blast arenas
came over with the merge. Tessera_2 itself was left in place; archiving
it is Chip's call after playtesting the merged build.
