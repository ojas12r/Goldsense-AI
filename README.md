# GoldSense

Weigh a piece of gold in air, then in water. GoldSense turns the two weights into a purity range and the largest loan that RBI rules allow, or says it can't tell.

![A carved gold bangle hangs over black water in fog, in front of the name GoldSense](docs/screenshot.jpg)

**Live: [goldsense-ai-one.vercel.app](https://goldsense-ai-one.vercel.app)**. This is the website and the browser demo. Reading stamps from photos and tap recordings needs the Python server, which you run yourself.

Scrolling the front page is the test itself. You follow a bangle into the water while the scale reading drops, then see four bangles open up: solid gold, brass, air and tungsten. At the bottom, 35,000 grains sort themselves by density, one for each simulated piece. The demo checks your own numbers in the browser, with no server.

**Stack:** Python, FastAPI, React, TypeScript, Three.js, Docker.

## Run it

```bash
python start.py
```

Opens at http://localhost:3000. Needs Python 3.12+ and Node.js 22+. `docker compose up --build` works too.

To read stamps from photos, copy `.env.example` to `.env` and add an OpenRouter key. The photo is sent to OpenRouter. Without a key, type the stamp.

## How a piece is judged

| Evidence | What it does |
|---|---|
| Two weights | Give the density, and from it a range of gold content |
| The scale's smallest step | Sets how wide the range is. Too wide means no answer |
| BIS stamp | Must agree with the claim. A photo model only copies the characters |
| Tap recording | Pitch and length are noted. They never change the answer |

A piece fits its claim when the range includes the claimed purity and leaves out the next karat down. Only then is there a loan figure, valued at the low end of the range and capped at 85%, 80% or 75% by [RBI's 2025 directions](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12859).

```
backend/gold/density.py -> check.py <- hallmark.py
                              |
                           loan.py -> main.py -> frontend
```

## Does it work?

In simulation, partly. 5,000 pieces of each kind were presented as 22K, on a scale that shows 0.01 g.

| Piece | Gets an offer | Can't tell | Refused |
|---|---|---|---|
| Solid 22K | 93% | 7% | 0% |
| Solid 20K | 0% | 7% | 93% |
| Solid 18K | 0% | 0% | 100% |
| Hollow 22K | 0% | 0% | 100% |
| Gold-plated silver or brass | 0% | 0% | 100% |
| Tungsten core | **93%** | 7% | 0% |

It has not been tried on real gold. In [GIA's comparison of four purity tests](https://www.gia.edu/gems-gemology/winter-1992-gold-content-mercer), weighing in water was the least suitable. A lender still needs an assayer or an XRF machine.

`python scripts/simulate.py` makes these numbers again.

## Tests

```bash
cd backend && pip install -r requirements-dev.txt && python -m pytest
cd frontend && npm ci && npm test
```

The browser has its own copy of the checker. A test compares it with 400 answers from the Python version. Another checks that the grains on the front page are the simulated pieces, each at its own density.

## The front page

It is one Three.js scene in `frontend/src/world`. Scroll position sets the time and time sets everything else, so scrolling back shows the same picture. The bangle's carving is computed, not modelled. With reduced motion, or without WebGL or JavaScript, the page shows the same words over still pictures.

## Limits

- Tungsten cores pass, and hollow pieces of real gold are refused.
- The simulation assumes a handling error of half a scale step. Air bubbles and thread can cause more.
- The loan figure leaves out interest. For a loan repaid in one go, RBI's cap covers the interest too.
- GoldSense can't check that a HUID code is real. The BIS Care app can.

For research, not a loan offer. History is in [CHANGELOG.md](CHANGELOG.md).
