# Gameplay modes

Blast (cube / cylinder / pyramid arenas), Tower, and — later — Balance,
Demolition, Bridge live here. Modes define rules, win/lose conditions,
and scoring on top of the shared foundation in `src/geo/systems/` and
`src/geo/core/` (camera, pinch, scene setup, adaptive quality) — they do
not get their own physics or rendering.

Blast cube dimensions are orientation-aware (Chip, 2026-12-28):
portrait 8×8×24, landscape 12×8×24 — see `blastCubeDimensions()` in
`../host.ts`. Campaign (in `src/components/CampaignView.tsx`) is the
falling→3D on-ramp; the old Geo falling-levels mode does not return.
