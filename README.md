# Tessera

A Grey Harbor falling-block puzzle. No ads, no accounts, no subscriptions,
no tracking.

Tessera is the base game. The block-blast playground — designed and locked
with Chip on 2026-12-22 — will be built as an **extension of Tessera**,
growing outward from the falling game, rather than as a separate title.

**Documentation: [docs/README.md](docs/README.md)** — design authority,
decision log, and discussion records all live in `docs/`.

## The game

- **Standard** — classic 4-tile tetrominoes
- **Expert** — all 12 pentominoes
- **Master** — mixed 4- and 5-tile pieces
- Bag randomizer, hold, ghost piece (outline / solid / off), wall kicks,
  460 ms lock delay, next queue showing all 3 upcoming pieces
- Achievements and per-mode high scores, persisted in SQLite (see Storage)
- Synthesized sound effects (no audio files)
- Keyboard (arrows / WASD with DAS/ARR, Z / X / C / Space / P),
  swipe-tap-flick touch, on-screen controls
- Settings (ghost / mute / touch pad) persisted; auto-pause when the
  tab/app loses visibility
- **Responsive layout** — phone column with touch pad on mobile; at desktop widths (≥1024px) a three-column layout (hold/score panel, height-sized board, next queue + best scores + keyboard legend), no touch pad.
- **Geo Sandbox** on the menu (the playground inside Tessera — subordinate to the game): lazy-loaded Three.js scene (8×8
  volume, tiles settling with gravity) — the foundation the locked Blast
  design builds on. Playground, Blast, Tower, and the falling-levels on-ramp are integrated and playable in the sandbox.

The original single-file implementation is preserved byte-for-byte at
`legacy/tessera-original.html`.

**Geo** — the playground inside Tessera — is the GEOMETRIC sandbox/Blast/
Tower codebase (Three.js + Rapier, designed 2026-12-22) integrated into
this app on 2026-12-27: `src/geo/` (playground, Blast, Tower, falling
levels, systems, core), textures/HDRI in `public/` (CC0, credits kept),
lazy-loaded behind the menu's "Geo Sandbox (3D)" so Tessera's first paint
stays light. Tessera is the first-class game; Geo is its sandbox.
ChipCreates/geometric is retired/archived; its full history was imported
(git subtree) before integration, so nothing was lost.

## Stack

Proper Rust wrapper + React + Three.js + SQLite3 (Chip, 2026-12-27),
mirroring KingCraft conventions:

- **Frontend**: React 19 + Vite + TypeScript + Tailwind 4. No CDN or
  external runtime references; relative base (`./`) so the same `dist/`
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
`tessera_gh_settings_v1`) migrate on first run. Adapter:
`src/game/storage.ts`.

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

Packaging pass done 2026-12-27: self-contained offline build, PWA,
SQLite storage, Tauri 2 wrapper, Three.js playground foundation, known
gaps fixed, engine + Rust tests passing. Next is bringing the playground
in behind Tessera's menu per `docs/BLAST-EXTENSION.md` — open calls
(port vs. rebuild, naming, Level 6 transition verdict) are logged in
`docs/DECISIONS.md`. This repo is private; nothing here is public copy,
and it ships as a Grey Harbor chapter only when Chip says so.
