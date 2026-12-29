<p align="center">
  <img src="public/brand/splash-horizontal.webp" alt="Tessera — Falling-Block Puzzle, 3D Blast, Tower & Geo Sandbox" width="100%" />
</p>

<p align="center">
  <a href="https://chipcreates.github.io/Tessera/"><img src="https://img.shields.io/badge/Play_Online-GitHub_Pages-f59e0b?style=flat-square" alt="Play Online on GitHub Pages" /></a>
  <a href="https://github.com/ChipCreates/Tessera/releases"><img src="https://img.shields.io/github/v/release/ChipCreates/Tessera?style=flat-square&color=38bdf8" alt="Latest release" /></a>
  <a href="https://github.com/ChipCreates/Tessera/actions"><img src="https://img.shields.io/github/actions/workflow/status/ChipCreates/Tessera/ci.yml?branch=main&style=flat-square&label=CI" alt="CI status" /></a>
  <a href="https://github.com/ChipCreates/Tessera/stargazers"><img src="https://img.shields.io/github/stars/ChipCreates/Tessera?style=flat-square&color=f59e0b" alt="GitHub stars" /></a>
  <a href="https://github.com/ChipCreates/Tessera/issues"><img src="https://img.shields.io/github/issues/ChipCreates/Tessera?style=flat-square&color=94a3b8" alt="GitHub issues" /></a>
  <img src="https://img.shields.io/badge/Tauri_2-Rust-dea584?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2 + Rust" />
  <img src="https://img.shields.io/badge/Offline--First-No_Ads_%7C_No_Tracking-10b981?style=flat-square" alt="Offline-First — No Ads, No Tracking" />
</p>

<h1 align="center">Tessera</h1>

<p align="center">
  <strong>From crisp 2D falling blocks to towering 3D physics — one cohesive puzzle game.</strong><br />
  No ads. No accounts. No subscriptions. No tracking. Runs 100% offline.<br />
  Part of <a href="https://greyharbor.net/games/Tessera/"><strong>Grey Harbor</strong></a>.
</p>

---

## Welcome to Grey Harbor

**Tessera** starts with the pure, tactile satisfaction of a classic falling-block puzzle and refuses to stop there. Clear lines in a widening well, prove yourself across pentominoes and speed runs, then step straight into the third dimension: filling **Cube**, **Cylinder**, and **Pyramid** volumes in **Blast**, balancing heavy steel and bouncy rubber skyward in **Tower**, and experimenting freely inside the **Geo** physics sandbox.

Built as a calm, respectful **Grey Harbor** title, Tessera puts the game first — instant startup, crisp self-hosted typography, original synthesized chiptune music, local SQLite persistence, and zero network dependencies at runtime.

---

## Features

### Five Connected Modes
1. **Classic** — Pure falling-block mastery with **Standard** (4-tile tetrominoes), **Expert** (all 12 pentominoes), and **Master** (mixed 4- & 5-tile sets). Play **Marathon**, **40-Line Sprint**, or **2-Minute Blitz**.
2. **Campaign** — A guided 2D-to-3D progression. Master falling-block stages 1–3, then alternate between **3D Blast** and **3D Tower** challenges with stage briefings and clear goals.
3. **Blast (3D)** — Place 3D polyomino pieces across three distinct arenas, all playable from the start:
   - **Cube** (`8×8×24` portrait / `12×8×24` landscape) — fill a flat horizontal plane to blast it.
   - **Cylinder** (`12` layers high) — fit curved wedge pieces to complete a full 12-sector ring.
   - **Pyramid** (`4` tiers × `3` layers) — stack multi-faceted pieces to clear stepped tiers.
4. **Tower (3D)** — Tetris meets Jenga powered by real rigid-body physics (Rapier 3D). Stack blocks past the glowing target beacon line and hold steady for 2 seconds to win — losing more than 5 blocks off the plinth ends the run.
5. **Geo (3D Sandbox)** — Free-play physics playground plus 8 structured sandbox challenges. Spawn shapes, test bridges and columns, switch between Harbor Light and Neon Night, and experiment with every material.

### Crafted Feel & Progression
- **Gradual Widening Well** — Classic begins at a familiar `10×18` grid (even on desktop) and widens by `+2` columns per level up to the viewport fill width, smoothly sliding the walls outward while re-centering your stack with zero piece loss.
- **Material Progression** — Levels 1–3 start with clean solid-color pieces so you can learn the shapes. From Level 4 onward, new physically simulated materials join one at a time — **Wood**, **Stone**, **Rubber**, **Steel**, **Brass**, **Glass**, **Crystal**, **Ceramic**, and **Energy** — each with distinct density, friction, restitution, PBR/shader finish, and synthesized impact timbre.
- **Modern Mechanics** — 7-bag randomizer, Hold slot, 3-piece Next queue, SRS wall kicks, T-Spin detection, Back-to-Back & Combo multipliers, adjustable DAS/ARR repeat tuning, 460 ms lock delay, and Outline / Solid / Off ghost piece modes.
- **Daily Challenges, Stars & Leaderboards** — Harbor Daily rotates Classic, Blast, and Tower challenges each day. Earn up to 3 stars per level, unlock achievements, and track local high scores per mode.
- **Synthesized Audio** — Original D-minor arcade chiptune soundtrack and tactile sound effects generated entirely via the Web Audio API (tempo gently lifts as levels climb).
- **Responsive Everywhere** — Dedicated portrait phone layout with swipe/tap gestures and an optional on-screen control dock; three-column landscape layout with rails for mode, hold, next, scores, camera compass, and live key legend.
- **Offline-First & Private** — Self-hosted fonts (Bricolage Grotesque, Plus Jakarta Sans, JetBrains Mono — SIL OFL 1.1), service-worker precaching for PWA offline play, and local SQLite persistence everywhere.

---

## How to Play

### Classic
- Guide falling pieces to complete full horizontal rows.
- Clear multiple rows at once, chain combos, or execute T-Spins for higher scores.
- Every level widens the well on landscape/desktop screens, changing how you stack and clear lines.
- Use **Hold** (`C` / `Shift`) to save a piece for later and **Hard Drop** (`Space`) to lock immediately.

### Blast (3D)
- Choose one of the three pieces from your tray (`1`, `2`, `3` or click/tap).
- Move it over the arena (`WASD` / Arrow keys or drag in **Drag** mode), rotate yaw (`R`), and tip it vertically (`T` / `F`).
- Orbit the camera freely (`Q` / `E`, drag in **Orbit** mode, or use the compass rose / spin bar) to inspect gaps from every angle.
- Drop the piece (`Space` / `Enter`) to fill complete planes, rings, or tiers. Toggle **X-Ray** in the viewport to spot buried holes beneath the surface.

### Tower (3D)
- Pick a block from the infinitely refilling tray of 3.
- Aim the glowing reticle above the plinth or tower top, orient your piece, and drop it gently.
- **Strategy**: Place heavy materials (**Stone**, **Steel**, **Brass**) low for ballast and light materials (**Wood**, **Energy**) higher up. Watch the **Sway** meter and keep the tower steady above the beacon line for **2.0 seconds**.

### Geo (Sandbox)
- Pick shapes from the spawn bar to drop into the arena, drag blocks to lift and toss them, or toggle **Neon Night** lighting.
- Complete the 8 optional sandbox challenges (bridges, multi-material columns, height targets) or clear the arena anytime to start fresh.

---

## Controls & Key Bindings

All keyboard bindings can be remapped inside **Menu → Settings** with live conflict detection.

### Classic (Falling Blocks)
| Action | Default Keys |
| :--- | :--- |
| Move Left | `←` / `A` |
| Move Right | `→` / `D` |
| Soft Drop | `↓` / `S` |
| Rotate Clockwise | `↑` / `W` / `X` |
| Rotate Counter-Clockwise | `Z` |
| Hard Drop | `Space` |
| Hold Piece | `C` / `Shift` |
| Pause | `P` |

### 3D Modes (Blast, Tower & Geo)
| Action | Default Keys |
| :--- | :--- |
| Nudge Left / Right | `←` `A` / `→` `D` |
| Nudge Forward / Back | `↑` `W` / `↓` `S` |
| Rotate Piece (Yaw) | `R` |
| Tip Piece (Pitch) | `T` / `F` |
| Place / Drop Piece | `Space` / `Enter` |
| Orbit Camera Left / Right | `Q` / `E` |
| Select Tray Piece 1 / 2 / 3 | `1` / `2` / `3` |
| Cycle Tray Piece | `Tab` |

### General
| Action | Default Keys |
| :--- | :--- |
| Mute / Unmute All Audio | `M` |
| Pause / Close Menu or Modal | `Esc` |
| Toggle Geo Control Dock | `H` |

### Touch & Pointer
- **Classic (Portrait)**: Swipe horizontally to move, swipe down for soft drop, flick down fast to hard drop, tap to rotate — or use the on-screen 3-zone dock.
- **3D Modes**: Drag on the canvas to orbit (or move/aim when toggled to **Drag**/**Aim**), pinch with two fingers to zoom & pan, scroll wheel to zoom, and tap cardinal labels on the **Compass Rose** (`N`/`E`/`S`/`W`) to snap camera angles.

---

## Tech Stack & Storage

- **Frontend**: React 19, Vite 8, TypeScript, Tailwind CSS 4, Lucide icons
- **3D & Physics**: Three.js + Rapier 3D (`@dimforge/rapier3d-compat`), code-split and lazy-loaded so Classic first paint stays lightweight
- **Desktop Wrapper**: Tauri 2 (`src-tauri/`, identifier `net.greyharbor.tessera`) with strict CSP and minimal command capabilities
- **Persistence** — One unified `kv(key, value)` SQLite schema (`PRAGMA user_version = 1`):
  1. **Desktop (Tauri)**: Bundled `rusqlite` stored at `tessera.sqlite3` in the app data directory (WAL mode, async `spawn_blocking` IPC commands).
  2. **Web / PWA**: Self-hosted `sql.js` (WASM) persisted as a blob in IndexedDB.
  3. **Fallback**: `localStorage` when SQLite WASM cannot initialize.

---

## Documentation & Credits

- Installation & local development: [INSTALL.md](INSTALL.md).
- Contributors & acknowledgments: [CONTRIBUTORS.md](CONTRIBUTORS.md).
- Design notes, architecture decisions, and history live in [docs/README.md](docs/README.md).
- Audio credits: [public/sfx/CREDITS.md](public/sfx/CREDITS.md).
- Texture credits (CC0): [public/textures/CREDITS.md](public/textures/CREDITS.md).
- Fonts (SIL OFL 1.1) are self-hosted in `public/fonts/`.
- The original single-file HTML prototype is preserved at `legacy/tessera-original.html`.
