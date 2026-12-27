# GEOMETRIC

Build. Balance. Break. Play.

A 3D geometric physics playground. Three experiences on one foundation:
Playground (unrestricted sandbox), Challenges (Blast, Tower, Balance,
Demolition, Bridge), and Workshop (custom structures).

Stack: Three.js + Rapier (physics), TypeScript + Vite, Tauri 2 shell for
desktop. The same build runs as a free browser chapter at Grey Harbor —
no ads, no accounts, no subscriptions, no tracking.

Engine choice measured 2026-12-22 (Phase 0): Godot 4.8/Jolt web export was
~9.7 MB gzipped and sagged after a few dozen bodies; Three.js + Rapier is
~1.8 MB gzipped and held 200+ bodies at 90 FPS on Leviathan.

## Run

    npm install
    npm run dev        # web, http://localhost:1420
    npm run tauri dev  # desktop app
    npm run build      # production web build into dist/

Vision and architecture: docs/GEOMETRIC-Product-Vision-Definition-Architecture.md
