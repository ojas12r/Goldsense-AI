# Landing dive: plan

**Spec:** ../specs/2026-12-26-landing-dive-design.md

- [x] `scripts/simulate.py` writes `frontend/public/pieces.json`: per piece, uint16 density x 1000, then one byte kind x 4 + verdict. Test: counts equal `results.json`.
- [x] `src/world/timeline.ts`: `track(t, keys)`, `chapterTime(tops, heights, scroll, view)`. Test: ends clamp, middle eases, reverse gives the same value.
- [x] `src/world/kada.ts`: carved bangle, gold lit by two places, peel.
- [x] `src/world/water.ts`, `deep.ts`: mirror surface, ceiling, shafts, snow, bubbles.
- [x] `src/world/grains.ts`: 35,000 grains and their piles. Test: every grain lands in the column of its own density.
- [x] `src/world/World.ts`: camera path, post, labels, reading, pausing, disposal.
- [x] `src/pages/Landing.tsx`, `styles.css`: words, loader, fallback, phone layout. Restyle `Check.tsx` to match.
- [x] Look at stills of every chapter on desktop and phone. Then no WebGL, no JavaScript, reduced motion, keyboard.
