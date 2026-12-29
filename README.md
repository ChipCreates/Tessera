# Tessera

A Grey Harbor falling-block puzzle. No ads, no accounts, no subscriptions,
no tracking.

Tessera is the base game. The block-blast playground — designed and locked
with Chip on 2026-12-22 — is built as an **extension of Tessera**,
growing outward from the falling game, rather than as a separate title.
On 2026-12-28 Chip's Gemini/AI Studio build (Tessera_2) was merged into
this repo: landscape board, Campaign, and grown-up Geo scenes, with the
original packaging (Tauri, SQLite, PWA, tests) restored around them.
See `docs/discussions/2026-12-28-tessera2-merge.md`.

**Documentation: [docs/README.md](docs/README.md)** — design authority,
decision log, and discussion records all live in `docs/`.

## The game

- **Standard** — classic 4-tile tetrominoes
- **Expert** — all 12 pentominoes
- **Master** — mixed 4- and 5-tile pieces
- Bag randomizer, hold, ghost piece (outline / solid / off), wall kicks,
  460 ms lock delay, next queue showing all 3 upcoming pieces
- Achievements and per-mode high scores, persisted in SQLite (see Storage)
- Synthesized sound effects and original arcade chiptune music (no audio files; music on/off + volume in Settings, M mutes all)
- **Icon + splash** — Chip-supplied TESSERA icon (launcher/PWA/Tauri/Android/iOS) and orientation-aware boot splash (vertical portrait, horizontal landscape; tap to skip).
- **Header logo** — Chip-supplied Gemini logo lockup (transparent TESSERA title + blocks + tagline, trimmed/optimized WebP, SW-precached) replaces the header icon+title; responsive heights (desktop/landscape/portrait), also shown in About. Source in `assets/brand/logo-source.png`.
- **Panels** — header gear opens Settings (sound/mute, ghost piece,
  music on/off + volume, remappable key bindings with conflict
  detection, all persisted), ? opens Help (every segment, the widening
  well, touch, and your current bindings), info icon opens About
  (Grey Harbor laws, Geo note, credits, build marker). Esc closes.
- On-screen key legend in landscape rails
- Keyboard (arrows / WASD with DAS/ARR, Z / X / C / Space / P),
  swipe-tap-flick touch, on-screen controls
- Settings (ghost / mute / touch pad) persisted; auto-pause when the
  tab/app loses visibility
- **Campaign** — falling stages 1–3, then alternating 3D Blast/Tower
  stages with briefings and goals; the 2D→3D on-ramp.
- **Levels in every segment** — Classic 10 start levels, Blast 12
  (cube/cylinder/pyramid rotation, rising plane goals), Tower 12
  (rising targets, shrinking platforms), Geo Free Play + 8 sandbox
  challenges; unlocks persist.
- **Towering arenas** (Chip, 2026-12-28 — "awfull short… triple it") —
  arena height tripled: cube 8×8×24 portrait / 12×8×24 landscape,
  cylinder 12 layers high, pyramid 4 tiers × 3 layers (12 total);
  cameras/fog/zoom reframed for the tall volumes, plane goals unchanged.
- **Material progression** (Chip, 2026-12-28) — solid pieces first:
  Blast/Tower Levels 1–3 deal uniform solid-color pieces, then one
  material from the early GEOMETRIC library joins per level (Wood L4,
  Stone L5, Rubber L6, Steel L7, Glass L8, Ceramic L9, Energy L10;
  full library L11–12), each with real density/friction/restitution
  and PBR or shader finishes, named in the level detail/HUD and
  guaranteed in the first tray. Campaign 3D and Geo challenges ramp
  the same way; Geo Free Play has every material.
- **Arenas upfront** — Blast Levels 1–3 are open from the start (Cube,
  Cylinder with curved wedge pieces, Pyramid with multi-faceted pieces);
  the level bar labels every level with its shape icon/name and the
  in-scene Arena shape buttons switch arenas any time. Tower shows a
  clear objective HUD (current/target height, 2s hold countdown,
  stability hint, controls) plus a first-entry how-to overlay.
- **Responsive layout** — portrait phone column with touch pad; in
  landscape the board sits between rails holding
  mode/hold/next/scores/keyboard legend (14 rows at compact height / 18
  otherwise, re-centering on rotation).
- **Gradual widening** (Chip, 2026-12-28) — the well starts as a regular
  Tetris-style board in 9:16 presentation (10 cols × 18 rows, square
  cells) even in landscape and widens +2 cols
  per completed level (L1=10, L2=12, L3=14, …, L10=28, saturating at 36),
  capped at the viewport-fill width (phone landscape ~25 cols, desktop
  ~24 at 18 rows; portrait stays 10). On level-up the walls visibly slide out over
  ~800 ms with a level banner while falling pauses; the stack re-centers
  with no piece loss. Start-level chips start at that level's width, and
  Campaign falling stages widen on the same curve (stages 2–3 start at
  level 3 = 14 cols in landscape).
- **Progression menu** — Classic · Campaign · **Blast** · **Tower** ·
  **Geo**, in that order (Chip, 2026-12-28). Blast (orientation-aware
  cube: 8×8×24 portrait, 12×8×24 landscape; plus cylinder and pyramid
  arenas) and Tower open their 3D scenes directly; Geo, last, is the
  free playground/sandbox. Lazy-loaded Three.js + Rapier.

The original single-file implementation is preserved byte-for-byte at
`legacy/tessera-original.html`.

**Geo** — the playground inside Tessera — is the GEOMETRIC sandbox/Blast/
Tower codebase (Three.js + Rapier, designed 2026-12-22) integrated into
this app on 2026-12-27 and grown by the Tessera_2 merge on 2026-12-28:
`src/geo/` (playground, Blast incl. cylinder/pyramid, Tower, systems,
core incl. adaptive quality), textures/HDRI in `public/` (CC0, credits
kept), lazy-loaded behind the Blast/Tower/Geo menu items so Tessera's first
paint stays light. Tessera is the first-class game; Geo is its sandbox.
ChipCreates/geometric is retired/archived; its full history was imported
(git subtree) before integration, so nothing was lost. The footer build
marker ("merged build 2026-12-29 · 3d-playability") identifies the build.
Blast arenas are solid base plinths only (Tetris-meets-Jenga:
odd-shaped pieces stacking freely into a tower on stone/wood, faint
floor guides at the base only — no wireframe cage, no pyramid
terrace floors, no floating markers/gauges/bollards).

## Stack

Proper Rust wrapper + React + Three.js + SQLite3 (Chip, 2026-12-27),
mirroring KingCraft conventions:

- **Frontend**: React 19 + Vite + TypeScript + Tailwind 4 + Lucide icons.
  No CDN or external runtime references — fonts (Bricolage Grotesque /
  Plus Jakarta Sans / JetBrains Mono, SIL OFL 1.1) are self-hosted in
  `public/fonts/` and precached; relative base (`./`) so the same `dist/`
  works at a domain root, a subpath, and in the Tauri webview.
- **Native**: Tauri 2 (`src-tauri/`, identifier `net.greyharbor.tessera`),
  minimal capabilities (core + Tessera's own storage commands).
- **3D**: Three.js, code-split into a lazy chunk — never in first paint.
- **PWA**: manifest + icons + hand-rolled service worker precaching the
  app shell including the sql.js WASM. Offline-first is now true.

## Storage

SQLite everywhere, one kv schema (`kv(key, value)`, JSON values,
`PRAGMA user_version = 1`), Rust owns the schema
(`src-tauri/src/db.rs`):

1. **Tauri**: rusqlite (bundled) at `tessera.sqlite3` in the app data dir,
   via `storage_get_all` / `storage_set` / `storage_delete` commands.
2. **Web/PWA**: sql.js (SQLite WASM, self-hosted `sql-wasm.wasm`) with the
   database file persisted as a blob in IndexedDB.
3. **Fallback**: localStorage if sql.js cannot load.

Legacy localStorage keys from the single-file original
(`tessera_gh_stats_v1`, `tessera_gh_achievements_v1`,
`tessera_gh_settings_v1`, plus `tessera_gh_3d_records_v1` from the
Tessera_2 merge) migrate on first run. Adapter: `src/game/storage.ts`.

## Run / build / test

    npm install
    npm run dev        # web dev, http://localhost:5173
    npm test           # engine unit tests (vitest)
    npm run build      # tsc + production build into dist/
    npm run preview    # serve dist/ locally
    npm run tauri dev  # desktop app (Rust wrapper)
    npm run tauri build

Rust DB tests: `cd src-tauri && cargo test`.

## Current state

Packaging pass done 2026-12-27; Geo integrated the same day; Tessera_2
(Gemini/AI Studio) merged 2026-12-28 — landscape width-filling board,
Campaign, cylinder/pyramid Blast, orientation-aware 8×8×24 / 12×8×24 cube,
self-hosted fonts, hierarchy reaffirmed (Classic/Campaign front, Geo
behind its door). Engine tests passing; real-device rotation, the Tauri
window, and Chip's playtest verdict are still open, as is archiving
Tessera_2. Open calls are logged in `docs/DECISIONS.md`. This repo is
private; nothing here is public copy, and it ships as a Grey Harbor
chapter only when Chip says so.
