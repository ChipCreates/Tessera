# Tessera documentation

All relevant documentation and design discussions for Tessera and the
block-blast playground extension live in this folder (Chip's direction,
2026-12-27). This repo is private; nothing here is public copy.

## Where the design authority lives

The **locked 2026-12-22 design docs in `design/` win** over every summary,
discussion record, and extension plan in this folder. If a summary and a
design doc disagree, the design doc is right and the summary needs fixing.
Decisions Chip locked in discussion are recorded in `DECISIONS.md` with
their status; superseded decisions are marked superseded, never silently
rewritten.

## Index

### Design authority (`design/`, carried over from the GEOMETRIC project)

- [`design/GEOMETRIC-Product-Vision-Definition-Architecture.md`](design/GEOMETRIC-Product-Vision-Definition-Architecture.md)
  — Chip's vision/architecture document, shared 2026-12-22 (fleshed out
  with another agent): "Build. Balance. Break. Play." Playground sandbox,
  Challenges (Blast, Tower, Balance, Demolition, Bridge), Workshop;
  geometry/materials/physics systems; phased development strategy.
- [`design/BLAST-DESIGN.md`](design/BLAST-DESIGN.md) — Blast decisions
  locked with Chip 2026-12-22: layered volume (8×8×6 as locked then;
  dimensions superseded 2026-12-28 by the orientation-aware cube —
  see DECISIONS.md), gravity settle, only full planes clear, tray of 3
  classic polyominoes, full 3D rotation; Tower as alternating level
  type; onboarding ramp.
- [`design/TOWER-DESIGN.md`](design/TOWER-DESIGN.md) — Tower decisions
  locked 2026-12-22: build upward, height is the score, materials/mass
  strategy.

### Extension plan

- [`BLAST-EXTENSION.md`](BLAST-EXTENSION.md) — how the locked playground
  design extends from Tessera as the new base (Chip, 2026-12-27): Tessera
  falling game as front door/on-ramp, playground and Blast/Tower beyond
  it, build order and current status.
- [`IMPLEMENTATION-PLAN.md`](IMPLEMENTATION-PLAN.md) — four-wave
  implementation plan locked 2026-12-28 following the architectural and
  playability review (3D playability, Classic SRS/depth, Geo structural
  challenges + material audio, architectural hardening).

### Decision log

- [`DECISIONS.md`](DECISIONS.md) — every significant decision with date,
  status (locked / superseded / open), and source. Naming locked
  2026-12-27 (Tessera first-class, Geo the subordinate sandbox);
  GEOMETRIC integrated as Geo (`src/geo/`) and that repo
  retired/archived the same day. Open: Chip's verdict on the smoothed
  Level 6 transition, tuning, ship-as-chapter.

### Discussion records (`discussions/`)

Faithful summaries of the design sessions, with dates. Summaries, not
authority — see above.

- [`discussions/2026-12-22-playground-design.md`](discussions/2026-12-22-playground-design.md)
  — the main-chat session that designed the whole block-blast playground:
  vision doc, Godot spike and the switch to Three.js + Rapier + Tauri 2,
  playground polish and quality principle, Blast/Tower locked one decision
  at a time, builds, playtest bugs and fixes, on-ramp pivots.
- [`discussions/2026-12-27-tessera-base.md`](discussions/2026-12-27-tessera-base.md)
  — Tessera found, Chip's direction that it becomes the new base with
  block-blast as its extension, repo/folder creation, the correction that
  the playground was already designed, stack direction
  (Tauri 2 + React + Three.js + SQLite3), packaging pass.
- [`discussions/2026-12-28-tessera2-merge.md`](discussions/2026-12-28-tessera2-merge.md)
  — Chip's Gemini/AI Studio build (Tessera_2) merged into Tessera:
  what Gemini built, what was missing/baggage, Chip's locked calls
  (width-filling landscape board, orientation-aware 8×8×8 / 12×8×8
  Blast cube superseding 8×8×6, hierarchy reaffirmed, self-hosted
  fonts), merge shape, and what remains unverified.

### Provenance notes

- The `design/` docs were copied verbatim from the original GEOMETRIC
  project's `docs/` directory on 2026-12-27. The GEOMETRIC
  project's own README and `src/gameplay/README.md` are summarized in the
  2026-12-22 discussion record (modes define rules/scoring on the shared
  foundation; they do not get their own physics or rendering).
- Phase 0 research briefs (Godot/Jolt web-export analysis, cold-load
  numbers) are summarized in the 2026-12-22 discussion record; originals
  were working notes, not design authority.
- The original single-file Tessera implementation is preserved at
  `../legacy/tessera-original.html`, byte-identical to
  `Tessera - Grey Harbor.html` as found.
