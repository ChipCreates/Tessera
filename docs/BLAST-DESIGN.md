# BLAST — design decisions (Chip, 2026-12-22)

Talked through before building, one decision at a time.

- **Board:** layered 3D volume, **8x8 footprint, 6 layers** (384 cells).
  Not flat Block Blast, not falling Tetris. More than four layers at
  Chip's direction.
- **Placement:** pieces **settle with gravity** — dropped into the
  volume, they fall and rest on what is below (Rapier physics).
- **Clear rule:** **only full planes clear.** A complete 8x8 horizontal
  plane (64 cells) blasts out; everything above drops. Chosen over
  rows/columns and over float-and-lines. Known trade: slow burn —
  plane progress HUD is essential, piece weights lean big.
- **Pieces:** **tray of 3, classic polyominoes** (1-5 cells: bars,
  squares, L, T, corners), weighted toward larger classics.
- **Rotation:** **full 3D** — spin flat and tip pieces onto their
  side / stand them upright. Most spatial option; placement UI must
  stay readable on a phone.

Identity: "Build the plane, blast the plane." Familiar puzzle DNA,
physics payoff no flat clone can match. Fair piece generation is the
anti-Block-Blast promise (research 2026-12-22: ad complaints and
unfair pieces are the genre's top grievances).

Open tuning: piece weights, score/combo values, game-over check
(volume full to layer 6 / no tray piece fits), camera defaults.

## Levels (Chip, 2026-12-22)
Tower is another level type inside Blast, not a separate mode.
Levels are infinite, difficulty escalates per level, alternating:
Blast level, Tower level, repeat harder.
- Blast goal: clear N planes (N grows each Blast cycle).
- Tower goal: reach target height (grows each Tower cycle).

## Onboarding ramp (Chip, 2026-12-22)
Solid colors for now (readability first; real materials return later).
Levels 1-5: standard 2D grid — flat 8x8, tray of 3, rows/columns
clear, goal lines = level. Level 6+: 3D Blast/Tower alternating as
designed. The 3D tower is challenging; ease players in.
