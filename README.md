# Tessera

A Grey Harbor falling-block puzzle. No ads, no accounts, no subscriptions,
no tracking.

Tessera is the base game. The block-blast game will be built as an
**extension of Tessera** — a Blast mode family inside this game, sharing its
pieces, look, sound, scoring, and achievements — rather than as a separate
title. See [docs/BLAST-EXTENSION.md](docs/BLAST-EXTENSION.md).

## Current state

`index.html` is Chip's original single-file implementation
(`Tessera - Grey Harbor.html`, recovered 2026-12-27 from
`/mnt/Deep_Forge/Projects/tetris/` on Leviathan), seeded here byte-for-byte
as the starting point:

- **Standard** — classic 4-tile tetrominoes
- **Expert** — all 12 pentominoes
- **Master** — mixed 4- and 5-tile pieces
- Bag randomizer, hold, ghost piece (outline / solid / off), wall kicks,
  460 ms lock delay, next queue
- Achievements and per-mode high scores in `localStorage`
- Synthesized sound effects (no audio files)
- Keyboard (arrows / Z / X / C / Space / P), swipe-tap-flick touch,
  on-screen controls

## Known gaps before this ships as a Grey Harbor chapter

- Tailwind, React, and Babel load from CDNs and JSX compiles in the browser,
  so the menu's "offline-first" claim is not yet true. Packaging pass:
  self-contained build, service worker, PWA manifest, no external calls.
- Next queue holds 3 pieces; the UI shows 1.
- No DAS/ARR handling or WASD; keyboard relies on OS key repeat.
- Ghost / mute / touch-pad settings are not persisted.
- No auto-pause when the tab loses visibility.
