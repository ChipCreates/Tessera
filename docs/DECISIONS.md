# Decision log

Every significant decision for Tessera and the block-blast playground
extension. **Locked** = Chip decided; build to it. **Superseded** = was
decided, later replaced — kept for the record. **Open** = Chip's call
still pending; do not bake in an answer.

Design authority: the locked 2026-12-22 docs in `design/` win over this
log's summaries.

| Date | Decision | Status | Source |
| --- | --- | --- | --- |
| 2026-12-22 | Product shape: 3D physics playground sandbox + Challenges (Blast, Tower, Balance, Demolition, Bridge) + Workshop, one shared foundation. "Build. Balance. Break. Play." | Locked | `design/GEOMETRIC-Product-Vision-Definition-Architecture.md` |
| 2026-12-22 | Godot 4.8 + Jolt as engine (Phase 0 spike first) | Superseded — spike sagged under body count; see next row | `discussions/2026-12-22-playground-design.md` |
| 2026-12-22 | Engine: Three.js + Rapier physics + Tauri 2 shell, Vite + TypeScript. Same build runs desktop and as a Grey Harbor web chapter. ("make it so number one") | Locked | `discussions/2026-12-22-playground-design.md` |
| 2026-12-22 | Quality principle: real material textures, real-world lighting (reflection/refraction/specularity) and physics; on phone/low-spec fake the effects so quality modes are indistinguishable to the player. "Everything or nothing." | Locked | `discussions/2026-12-22-playground-design.md` |
| 2026-12-22 | Blast rules: layered 8×8×6 volume, pieces settle with gravity, only full 64-cell planes clear, tray of 3 classic polyominoes weighted big, full 3D rotation (spin + tip). "Build the plane, blast the plane." Fair piece generation is the anti-Block-Blast promise. | Locked | `design/BLAST-DESIGN.md` |
| 2026-12-22 | Tower: build upward, height is the score (glowing marker + meters); materials/mass are strategy (steel low, wood high). Tower is a level type inside Blast, not a separate mode. | Locked | `design/TOWER-DESIGN.md`, `design/BLAST-DESIGN.md` |
| 2026-12-22 | Levels infinite, alternating Blast (clear N planes) / Tower (reach target height), difficulty escalating. Build order Blast first, then Tower. | Locked | `design/BLAST-DESIGN.md` |
| 2026-12-22 | Onboarding ramp v1: Levels 1–5 flat 8×8 tray-of-3 rows/columns, Level 6+ 3D Blast/Tower | Superseded same day by falling-piece on-ramp (next row) | `design/BLAST-DESIGN.md` (ramp note) |
| 2026-12-22 | On-ramp v2: Levels 1–5 falling-piece game modeled closely on Chip's `tetris.html` (10×20, 7-bag, ghost, wall kicks, 40/100/300/1200, his palette, beveled flat tiles, head-on camera, no bloom, solid colors); Level 6 = 3D Blast intro (1 plane), Level 7 = first Tower (4.2 m), then alternating with gentle escalation. The 3D tower is too challenging as an opener. | Locked | `discussions/2026-12-22-playground-design.md` |
| 2026-12-22 | Chip's verdict on the smoothed Level 6 transition (2D→3D shift was "not smooth, gameplay broken"; smoothing built, untested when he stopped for the night) | **Open** | `discussions/2026-12-22-playground-design.md` |
| 2026-12-22 | Private repo ChipCreates/geometric for the playground project; private projects stay private, never public copy | Locked | `discussions/2026-12-22-playground-design.md` |
| 2026-12-27 | Tessera is the new base for the block-blast game; block-blast is an extension of Tessera, not a separate title. Tessera takes the falling-game on-ramp/front-door role. | Locked | `discussions/2026-12-27-tessera-base.md`, `BLAST-EXTENSION.md` |
| 2026-12-27 | Flat 2D Block Blast mode design (8×8 rows/columns, combo streaks) drafted by Lotus | Superseded — Chip corrected: the playground was already designed 2026-12-22; the locked design carries over unchanged | `discussions/2026-12-27-tessera-base.md` |
| 2026-12-27 | Stack: proper Rust wrapper Tauri 2 + React + Three.js + SQLite3 (rusqlite native; sql.js + IndexedDB on web/PWA, same kv schema) | Locked | `discussions/2026-12-27-tessera-base.md` |
| 2026-12-27 | Packaging pass before playground build-out: self-contained offline build, PWA, storage, known-gap fixes, Three.js playground foundation preview (no Blast gameplay yet) | Locked (done 2026-12-27) | `BLAST-EXTENSION.md` |
| 2026-12-27 | Naming: does the playground extension keep the GEOMETRIC name inside Tessera, retire it (everything is Tessera), or take a new name — Chip floated **Geo** (2026-12-27, "not to be confused with the car maker")? Chip parked it ("I don't know, now"). Until decided: rename nothing, neutral wording only (Tessera app, playground module). | **Open** | `discussions/2026-12-27-tessera-base.md` |
| — | Port/merge the existing GEOMETRIC Three.js + Rapier playground/Blast/Tower code into this repo vs. keep as reference and rebuild on Tessera's stack | **Open** | `BLAST-EXTENSION.md` |
| — | Blast tuning: piece weights, score/combo values, game-over check details (volume full to layer 6 / no tray piece fits), camera defaults | **Open** (tuning, from locked design doc) | `design/BLAST-DESIGN.md` |
| — | Tower tuning: base platform size, piece set, game-over rule, stability grace period before height locks in | **Open** (tuning) | `design/TOWER-DESIGN.md` |
| — | Balance, Demolition, Bridge modes; Workshop (custom structures/challenges, sharing) | Locked direction, later phases | `design/GEOMETRIC-Product-Vision-Definition-Architecture.md` |
| — | Ship as a Grey Harbor chapter (public repo/Pages/announcement) | **Open** — only when Chip says so; repo stays private until then | `BLAST-EXTENSION.md` |
