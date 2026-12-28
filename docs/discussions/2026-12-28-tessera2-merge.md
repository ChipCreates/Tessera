# 2026-12-28 — Tessera_2 (Gemini / AI Studio) merged into Tessera

Chip worked with Gemini in Google AI Studio on Tessera; AI Studio forced a
second repo, **ChipCreates/Tessera_2** (private, `main` at `ae5a3b0`). Chip
directed merging its contents into the original **ChipCreates/Tessera**
(private, `main` at `77e7610` before the merge). A Stage 1 review compared
the two trees; Chip locked the calls below on 2026-12-28; Stage 2 executed
the merge. Tessera_2 was **not** archived or deleted — that stays Chip's
call after he playtests the merged build.

## What Gemini built in Tessera_2

- Componentized app: `FallingBoard`, `GeoViewport`, `CampaignView`,
  `UnifiedControlDock`, `CameraHud`, `AwardsModal`, `ErrorBoundary`, and a
  `useViewportLayout` landscape hook.
- **Landscape falling board that fills the width** (up to 36 columns,
  14 rows at compact height / 20 otherwise) with `resizeBoard`
  re-centering settled blocks across rotation, rails for hold/next/scores.
- **Campaign mode**: falling stages 1–3, then alternating 3D Blast/Tower
  stages with briefings, goals, and unlock progression.
- Geo scenes grown up: cylinder and pyramid Blast arenas, pinch camera,
  unified control dock, camera HUD/compass.
- Lucide icons; Bricolage Grotesque / Plus Jakarta Sans / JetBrains Mono
  type (loaded from Google Fonts there — self-hosted in the merge).

## What Tessera_2 was missing / got wrong

- No `src-tauri/` (Rust wrapper), no `docs/`, no `legacy/`, no tests.
- Adaptive quality (`src/geo/core/quality.ts`) dropped; the Geo
  falling-levels on-ramp (`falling.ts`) dropped.
- Storage was sql.js-only — the Rust SQLite path was gone.
- AI Studio baggage: `@google/genai`, `express`, `dotenv`, `tsx`,
  `metadata.json`, `.env.example`, `bun.lock`, four unreferenced
  `public/assets/aistudio/*.jpg` (~2.3 MB), package name `react-example`,
  an esbuild peer conflict on `npm install`, and one ~5.35 MB chunk with
  no lazy Geo split. Absolute asset paths (`/textures/…`, `/env/…`,
  `/sql-wasm.wasm`) would have broken subpath/Tauri serving.

## Chip's locked decisions (2026-12-28)

1. **Landscape falling board fills the width** as Gemini built it (up to
   36 cols; 14 rows compact-height / 20 otherwise; `resizeBoard`
   re-centering). The original `lg:` three-column desktop layout retires;
   its panel content (hold / next / scores / keyboard legend) lives in
   Gemini's rails.
2. **Blast cube is orientation-aware**: portrait **8×8×8**, landscape
   **12×8×8** ("You do the math and logic"). Layers 6→8 is Chip's call and
   **supersedes the locked 2026-12-22 8×8×6 volume** (64-cell planes in
   portrait, 96 in landscape). Pyramid and cylinder arenas stay as built.
   Rotating mid-game re-centers the settled grid into the new width,
   rebuilds the frame, and re-runs plane-clear + game-over checks at the
   new size.
3. **Hierarchy reaffirmed**: Geo is still back of the bus — a subordinate
   3D easter egg/playground inside Tessera, **not** top-level peer
   sections. Classic and Campaign are up front; Blast / Tower /
   Playground sit behind the one Geo Sandbox door. Campaign stays, and it
   replaces the old Geo falling-levels on-ramp — `falling.ts` does not
   return (Campaign stages 1–3 are the falling on-ramp now).
4. **Fonts self-hosted** (Bricolage Grotesque / Plus Jakarta Sans /
   JetBrains Mono, SIL OFL 1.1 — license texts in `public/fonts/`),
   precached by the service worker, zero external runtime references.

## Merge shape

- **Took theirs**: landscape layout/hook + rails, `FallingBoard` + engine
  (campaign, `resizeBoard`, `computeGridDimensions`), Geo scenes incl.
  cylinder/pyramid/camera/pinch/dock, `CampaignView`, component
  structure, Lucide icons (`lucide-react` is the only new dependency).
- **Kept/restored ours**: Tauri `src-tauri/`, Rust SQLite storage path +
  sql.js fallback (plus their `tessera_gh_3d_records_v1` key), `docs/`,
  `legacy/`, README, engine tests + vitest (extended for the new engine
  functions and cube dimensions), adaptive `quality.ts` wired back into
  the Geo render pipeline, PWA/service worker/manifest/icons/textures,
  package name/scripts, lazy Geo chunk (Campaign and Geo code-split;
  Classic first paint stays light).
- **Stripped**: all AI Studio baggage listed above. `index.html`
  hand-merged (their meta, our offline shell + self-hosted fonts).
- **Duplicate-control pass** (Chip caught this class of bug before): one
  Geo entry point per form factor; the Classic menu's Campaign CTA, the
  left-rail mode buttons duplicating the menu cards, and rail
  Pause/Restart duplicating the pause/game-over overlays were removed.
- **Build marker**: footer reads "Tessera · merged build 2026-12-28" so
  the merged build is never mistaken for a stale one.

## Not verified by the merge

Real-device rotation (phone/tablet), the Tauri window, and Chip's
playtest verdicts — including whether the 8-layer cube and the
width-filling landscape board feel right in hand. Tessera stays private;
nothing here is public copy, and it ships as a Grey Harbor chapter only
when Chip says so.
