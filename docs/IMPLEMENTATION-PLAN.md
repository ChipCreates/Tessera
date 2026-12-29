# Tessera — Four-Wave Implementation Plan

**Baseline:** `main` @ `fa1dec6` (`Tessera · merged build 2026-12-28 · p0-fixes`, 43/43 tests passing)  
**Design Decisions Locked:** 2026-12-28 (Orbit-first 3D default kept; full-plane Blast clears preserved; true Pyramid gravity collapse; 5-fallen-block Tower limit; all four upgrade waves approved)

---

## Non-Negotiable Constraints (Every Wave)
- **Grey Harbor laws:** zero external runtime refs, zero ads/accounts/tracking, fully offline.
- **Locked visuals & controls:** Solid stepped plinths only in Blast (no wireframes, pyramid terrace ledges, or mid-air gauges/bollards); **Orbit-first** default on desktop and touch.
- **Audio gate:** Any new/changed SFX or music renders an offline preview clip for Chip's approval **before** integration.
- **Verification & release discipline per wave:** `npm test` + `npm run build` (`tsc --noEmit && vite build`) green, bump `BUILD_MARKER` in `src/App.tsx`, update `docs/DECISIONS.md` + `README.md`, verify live preview at `1440×900`, `844×390`, and `390×844` with zero console errors, commit logically, push, confirm tree clean.

---

## Wave 1 — 3D Blast & Tower Playability Pass
**Target build marker:** `merged build 2026-12-29 · 3d-playability`

### 1A. Blast 3D — Missing-Cell Highlights, X-Ray Peek & Pyramid Collapse
- **Files:** `src/geo/gameplay/blast.ts`, `src/geo/gameplay/cylinderBlast.ts`, `src/components/GeoViewport.tsx`, `src/geo/host.ts`
- **≥75% Missing-Cell Highlights:**
  - Whenever any layer (Cube), tier (Pyramid), or ring (Cylinder) reaches `>= 75%` capacity (`count / cap >= 0.75`), render subtle pulsing floor/layer-level emissive markers on the remaining empty cells of the most-complete layer so players immediately spot the last few gaps.
  - Strictly surface-hugging / inside the empty voxel cell — **no** floating mid-air bollards or gauges.
- **Layer X-Ray Peek:**
  - Add a toggle button (`X-Ray` / optional keybind) in the Blast dock/HUD that temporarily lowers opacity (`~0.28`, `depthWrite: false`) on settled blocks above the lowest incomplete layer, exposing buried cavities without altering placement rules.
  - Show a subtle HUD badge when a buried overhang exists.
- **Pyramid True Gravity Collapse:**
  - Remove the `if (this.arenaShape === 'cube')` guard in `BlastScene.clearFullPlanes()` (`src/geo/gameplay/blast.ts`).
  - When a Pyramid layer clears, drop every surviving block above it down by 1 layer (clamped to valid cells of the wider lower tier, updating `mesh.userData.targetY = y + 0.5`) so upper blocks never float in mid-air.
- **Tests:** Add unit tests for Pyramid collapse + ≥75% missing-cell detection.

### 1B. Tower 3D — Surface-Projected Drop Reticle & 5-Fallen-Block Limit
- **Files:** `src/geo/gameplay/tower.ts`, `src/geo/gameplay/towerMath.ts`, `src/geo/host.ts`, `src/components/GeoViewport.tsx`
- **Surface-Projected Drop Reticle:**
  - Raycast straight downward (`(0, -1, 0)`) from `(hover.x, ghostY, hover.z)` against settled tower meshes + plinth top (`y = 0`).
  - Terminate the vertical plumb line right at `hitY` (instead of piercing through the tower to `0.02`) and render a crisp glowing target ring flat on `hitY + 0.02` so players see the exact contact point on top of the stack.
- **5-Fallen-Block Collapse Limit & Cleanup:**
  - Track `fallenCount` (max `5`) in `TowerScene` and expose `fallen: number`, `maxFallen: number`, `over: boolean` on `TowerSnapshot`.
  - When any block drops below `y < -1.2` (off the plinth) or outside the plinth catch margin, increment `fallenCount`, play a drop/fail cue, and despawn/remove its rigid body & mesh after hitting the catch floor so fallen bodies never accumulate indefinitely.
  - At `fallenCount >= 5` (before `won`), mark `over = true`, trigger `SFX.gameover()`, and show a clean Tower Collapsed overlay with one-click Retry.
  - Display remaining stability pips (e.g. `5/5` intact) in the Tower HUD; tighten portrait `390px` Tower status card so `"Peak 4.2 m"` never clips the trailing `"m"`.
- **Tests:** Unit tests for fallen-block detection & collapse threshold.

---

## Wave 2 — Classic 2D Guideline Depth Pass
**Target build marker:** `merged build 2026-12-29 · classic-srs`

- **Files:** `src/game/engine.ts`, `src/game/engine.test.ts`, `src/components/FallingBoard.tsx`, `src/components/SettingsModal.tsx`, `src/App.tsx`, `src/components/Panels.tsx`
- **True SRS Wall Kicks:**
  - Track piece orientation state (`0 | 1 | 2 | 3`) on `ActivePiece`.
  - Implement official SRS JLSTZ and I-piece kick offset tables for 4-tile tetrominoes; keep an expanded symmetric kick table for 5-tile pentominoes so Expert/Master modes feel equally responsive.
- **Combo, Back-to-Back (B2B) & T-Spin Bonuses:**
  - Detect 3-corner T-Spins (mini & full) when the last action before lock was a rotation of `T4_T`.
  - Track consecutive line-clear `combo` (`+50 * combo * level`) and `b2b` streak (1.5× on consecutive Tesseras or T-Spins).
  - Show a crisp transient callout badge on the board (`T-SPIN DOUBLE`, `BACK-TO-BACK`, `COMBO ×4`) without cluttering the well.
- **Lock-Delay Visual Pulse:**
  - Pass grounded/lock-progress state to the active piece cells so the piece subtly pulses/dims during its 460 ms lock window.
- **User-Tunable DAS & ARR in Settings:**
  - Persist `dasMs` (default `140`, range `60–240`) and `arrMs` (default `35`, range `0–80`) in `STORAGE_KEY_SETTINGS`.
  - Add compact sliders + reset in `SettingsModal.tsx`; wire live values into `FallingBoard.tsx` keyboard auto-repeat.
- **Tests:** Unit tests for SRS kick tables (I-piece wall/floor kicks, T-Spin corner detection, combo & B2B scoring).

---

## Wave 3 — Geo Structural Challenges & Material Audio Polish
**Target build marker:** `merged build 2026-12-29 · geo-audio`

### 3A. Geo Structural Physics Challenges
- **Files:** `src/game/levels.ts`, `src/geo/scenes/playground.ts`, `src/geo/host.ts`, `src/components/GeoViewport.tsx`
- Replace the 8 spawn-count / raw-mass Geo challenges with **real physics/structural objectives** evaluated on settled bodies:
  1. **First Stack** — Stack settled blocks to `≥ 2.5 m` height.
  2. **Heavy Base** — Reach `≥ 35 kg` settled mass with at least 2 different materials.
  3. **Bridge Span** — Rest a Plank horizontally at `y ≥ 1.0 m` supported by two other blocks (no floor contact).
  4. **Minimalist Spire** — Reach `≥ 4.0 m` settled height using `≤ 6` blocks.
  5. **Material Trio** — Stack `≥ 3` distinct materials in a single vertical column (`≥ 2.5 m`).
  6. **Counterweight** — Reach `≥ 5.0 m` settled height with `≥ 60 kg` total mass.
  7. **Precision Tower** — Reach `≥ 6.0 m` settled height using `≤ 10` blocks.
  8. **Harbor Monument** — Reach `≥ 7.5 m` settled height using at least 5 distinct materials.
- Extend `PlaygroundSnapshot` with `settledHeight`, `distinctMaterials`, and `bridgeDetected` so challenge evaluation stays pure and unit-testable in `levels.ts`.

### 3B. 3D Music BPM Scaling & Material-Specific Impact SFX *(Clip Approval Gate)*
- **Files:** `src/game/music.ts`, `src/game/sound.ts`, `src/geo/gameplay/blast.ts`, `src/geo/gameplay/cylinderBlast.ts`, `src/geo/gameplay/tower.ts`
- **Music BPM:** Reset `MUSIC.setLevel(1)` on menus/Geo Sandbox; lift BPM gently with Blast level / progress and Tower height proximity to target.
- **Material Impact SFX (GATE):**
  1. Render an offline WAV preview showcasing all 8 synthesized material impact timbres (`solid`, `wood`, `stone`, `rubber`, `steel`, `glass`, `ceramic`, `energy`) for Chip to listen to and approve.
  2. Only after approval, integrate `SFX.materialImpact(material)` into Blast placement, Tower drops, and Geo spawns.

---

## Wave 4 — Architectural Hardening & Testability
**Target build marker:** `merged build 2026-12-29 · hardening`

- **Per-Pipeline WebGL Material Cache (`src/geo/systems/textures.ts`, `src/geo/core/sceneSetup.ts`, `src/geo/core/quality.ts`):**
  - Scope material/texture caches to each `RenderPipeline` lifecycle (disposing cleanly on `pipeline.dispose()` before `forceContextLoss()`), dispose cloned `energy` materials on clear/dispose, and store original `transmission`/`emissiveIntensity` in `Quality` so stepping `low → high → ultra` restores materials cleanly.
- **`InstancedMesh` for Blast Settled Voxels (`src/geo/gameplay/blast.ts`):**
  - Batch settled cube/pyramid voxels into per-material `THREE.InstancedMesh` pools (≤8 draw calls even at full 24-layer height) and share a single ghost material per `updateGhost()` call.
- **Pure 3D Rule Engines + Full Unit Tests:**
  - Extract pure grid/polar rule engines (`blastEngine.ts`, `cylinderEngine.ts`) from `blast.ts` and `cylinderBlast.ts` — add comprehensive `vitest` suites for `dropHeight`, `canFitAnywhere`, `orientations`, `clearFullPlanes`, Pyramid collapse, polar wrapping, and `setOrientation` (12↔8).
- **Monolith Decomposition:**
  - Split `src/components/GeoViewport.tsx` (1,652 LOC) into focused HUD/Dock/Overlay subcomponents (`BlastHud.tsx`, `TowerHud.tsx`, `GeoSandboxHud.tsx`) and replace the 65 ms yaw polling `setInterval` with a scene callback.
  - Split `src/components/FallingBoard.tsx` (1,490 LOC) into a custom game-loop hook (`useFallingGame.ts`) and presentational rails/board components.
