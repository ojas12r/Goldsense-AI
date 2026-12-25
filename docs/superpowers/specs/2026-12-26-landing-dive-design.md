# The dive: design for the GoldSense landing page

**Why.** The first page explained the project well and looked like any product page. Ojas asked for the level of igloo.inc and dragonfly.com: one full-screen world, one object worth looking at, few words.

**Idea.** Weighing gold in water is the whole project, so scrolling is the dive. The page is one continuous 3D place, from fog above black water to the bottom.

| Chapter | What you see | What it says |
|---|---|---|
| 0 Surface | A carved bangle on a thread, the name standing in fog, both mirrored in black water | What GoldSense does |
| 1 Dive | The bangle sinks, the camera follows it through the surface | 20.00 g becomes 18.88 g |
| 2 Sum | The bangle in shafts of light, with labels tied to it | Size, density, gold content |
| 3 Four bangles | Each one peels open as you reach it: solid, brass, air, tungsten | The verdict for each |
| 4 Grains | 35,000 grains, one for each simulated piece, sort themselves by density | What gets through |
| 5 Floor | Type only | What was fixed, how to run it, the demo |

**Look.** Pale fog above, near-black green below. Gold is the only colour, and only gold is gold. One typeface.

**Approaches considered.** (a) Pre-rendered video scrubbed by scroll: sharpest, but no renderer here and heavy to load. (b) Real-time Three.js world: picked, because the peel, the reading and the grains are driven by real data. (c) ASCII or halftone treatment: strong, but it is Dragonfly's signature.

**Must hold.** Every number comes from `results.json` or `pieces.json`. The text is real HTML. Without WebGL or JavaScript the words and a still picture remain. Reduced motion gets still frames. Nothing renders in a hidden tab. Scrolling back always shows the same picture.

**Not doing.** Copying either site's objects, wording, layout or effects. Fake code labels, decorative numbers, sound.
