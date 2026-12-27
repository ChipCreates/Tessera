# Tessera Blast — extension design

Direction (Chip, 2026-12-27): Tessera is the new base for the block-blast
game. Blast is an **extension of Tessera**, not a separate game.

## Shape of the extension

One game, two families on the menu:

- **Falling** — the existing game: Standard (tetrominoes), Expert
  (12 pentominoes), Master (mixed 4 + 5 tile).
- **Blast** — placement play on a square board, in the same three tiers,
  drawing from the same piece pools.

Blast rules, first cut:

- 8×8 board (test 9×9 / 10×10 for Expert and Master, where 5-tile pieces
  need room to breathe).
- A tray of 3 pieces; place all three, then a new tray is dealt.
- Drag to place, with tap-to-select / tap-to-place as the accessible path.
  Placement ghost shows valid vs. invalid before committing.
- Full rows **and** columns clear simultaneously. Consecutive clearing
  placements build a combo streak.
- Scoring mirrors the falling game: points per tile placed, line bonuses on
  the same 100 / 300 / 500 / 800 / 1200 ladder, combo multiplier on top.
- Game over when no tray piece fits anywhere on the board.
- Fair dealing is the whole point of a Grey Harbor version: pieces come
  from the same shuffled bag as the falling game. No rigged trays, no
  "revive" offers, no ads. Whether to guarantee at least one placeable
  piece per tray is an open call (see below).

## What is shared, what is new

Shared with the falling game, unchanged in spirit:

- Piece definitions, colors, and beveled-tile look
- Bag randomizer
- Synthesized SFX (move / rotate / lock / clear / game over), plus a
  placement thock and a combo riser
- Achievements (extended with Blast-specific ones) and per-mode high
  scores — Blast tiers get their own score slots
- Settings: ghost style, mute, touch controls, persisted

New for Blast:

- Square-board state and placement / fit-check logic (pure functions,
  unit-tested: fit, simultaneous row+column clears, combo accounting,
  game-over detection)
- Tray UI and drag placement with ghost preview
- Combo streak tracking

## Build order

1. **Package Tessera properly.** Extract the single file into a
   self-contained build (React + Vite + TypeScript, matching KingCraft):
   pure game engine with tests, React UI, service worker + PWA manifest,
   zero external calls so "offline-first" becomes true. Fix the known
   gaps listed in the README along the way.
2. **Blast engine.** Board, tray dealing, placement, clears, combos,
   game-over — engine and tests first, no UI.
3. **Blast UI.** Tray, drag + tap placement, ghost preview, clear
   animation reusing the falling game's flash, HUD, menu family split.
4. **Ship as a Grey Harbor chapter** when Chip says so: GitHub Pages,
   harbor chapter, announcement post with a new hero image.

## Open calls for Chip

- **Rotation in Blast?** Classic block-blast forbids it; Tessera's identity
  is rotation, and pentominoes arguably need it. Recommendation: allow
  rotating a tray piece before placement — it makes Tessera Blast its own
  game instead of a clone, and Expert/Master stay playable.
- **Board size by tier:** 8×8 across the board, or larger for
  Expert/Master?
- **Fair-tray guarantee:** pure bag honesty (a tray can be unplaceable and
  end the run), or guarantee at least one fitting piece per tray?
- **GEOMETRIC:** its 3D layered Blast mode already exists. Does Tessera
  Blast replace the block-blast ambition there, leaving GEOMETRIC to the
  physics/Tower side — or do both live?
