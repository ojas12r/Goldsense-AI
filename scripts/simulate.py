"""Weigh thousands of simulated pieces with the real checker and record what gets through.

    python scripts/simulate.py

Everything here is simulated from the densities of metals. No real gold was weighed. It writes the
numbers that the site shows, and the cases that keep the browser version equal to this one.
"""

import base64
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from gold.check import Claim, check  # noqa: E402
from gold.density import KARATS, TUNGSTEN, alloy_density, water_density  # noqa: E402

OUT = ROOT / "frontend/src/data"
PRICE = {"per_gram_22k": 11_665, "date": "2026-12-25", "source": "goodreturns.in"}
BRASS, SILVER = 8.5, 10.49
PER_KIND = 5_000
rng = np.random.default_rng(22)


def weigh(density, dry, step):
    """What the scale shows in water: handling error of half a step, then rounding."""
    wet = dry - dry / density * water_density(25) + rng.normal(0, step / 2)
    return round(round(wet / step) * step, 6)


def alloy(karat):
    return alloy_density(KARATS[karat], rng.uniform(8.7, SILVER))


def tungsten_core():
    """A brass shell around tungsten, with the core sized to copy 22K."""
    target = rng.uniform(17.6, 17.9)
    core = (1 / BRASS - 1 / target) / (1 / BRASS - 1 / TUNGSTEN)
    return 1 / (core / TUNGSTEN + (1 - core) / BRASS)


KINDS = {
    "Solid 22K": lambda: alloy(22),
    "Solid 20K": lambda: alloy(20),
    "Solid 18K": lambda: alloy(18),
    "Hollow 22K": lambda: alloy(22) * (1 - rng.uniform(0.1, 0.5)),
    "Gold-plated silver": lambda: SILVER,
    "Gold-plated brass": lambda: BRASS,
    "Tungsten core": tungsten_core,
}


def ask(density, dry, step, karat=22, **more):
    wet = weigh(density, dry, step)
    if not 0 < wet < dry:
        return None
    return Claim(karat, dry, wet, step, PRICE["per_gram_22k"], **more)


def outcomes():
    """Every piece is presented as 22K, on a scale that shows 0.01 g.

    Also returns one record per piece for the grains on the front page: density x 1000 as two bytes,
    then the kind and the verdict in one.
    """
    table, pieces = [], []
    for kind, (name, density) in enumerate(KINDS.items()):
        count = {"match": 0, "unsure": 0, "mismatch": 0}
        for _ in range(PER_KIND):
            dry = round(float(np.clip(rng.lognormal(np.log(14), 0.6), 2, 80)), 2)
            claim = ask(density(), dry, 0.01)
            result = check(claim) if claim else {"verdict": "unsure", "reading": None}
            count[result["verdict"]] += 1
            seen = result["reading"]["density"] if result["reading"] else 0
            pieces.append((min(65_535, round(seen * 1000)), kind * 4 + list(count).index(result["verdict"])))
        table.append({"kind": name, **{k: v / PER_KIND for k, v in count.items()}})
    dtype = np.dtype([("density", "<u2"), ("what", "u1")])
    return table, np.array(pieces, dtype=dtype).tobytes()


def by_weight():
    """How often a real 22K piece gets an answer, by its weight and the step of the scale."""
    grams = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 70, 80, 100]
    lines = []
    for step in (0.001, 0.01, 0.1):
        share = []
        for g in grams:
            # Weights around g, because whole grams happen to round well on some scales.
            weights = np.round(g * rng.uniform(0.93, 1.07, 2_000) / step) * step
            claims = [ask(alloy(22), round(float(w), 3), step) for w in weights]
            share.append(sum(bool(c) and check(c)["verdict"] == "match" for c in claims) / len(claims))
        lines.append({"step": step, "share": share})
    return {"grams": grams, "lines": lines}


def lent():
    """The offer against the largest loan that the true gold content would allow."""
    ratio = []
    while len(ratio) < 2_000:
        claim = ask(alloy(22), 20.0, 0.01)
        offer = check(claim)["offer"]
        if offer:
            ratio.append(offer["gold"] / KARATS[22])
    return {"mean": float(np.mean(ratio)), "low": float(np.min(ratio)), "high": float(np.max(ratio))}


def examples():
    """The four pieces on the front page. All weigh 20 g and look the same."""
    real = alloy_density(KARATS[22], 9.6)
    core = (1 / BRASS - 1 / real) / (1 / BRASS - 1 / TUNGSTEN)
    pieces = {
        "real": real,
        "brass": BRASS,
        "hollow": real * 0.55,
        "tungsten": 1 / (core / TUNGSTEN + (1 - core) / BRASS),
    }
    found = {}
    for name, density in pieces.items():
        wet = round(20 - 20 / density * water_density(25), 2)
        claim = Claim(22, 20.0, wet, 0.01, PRICE["per_gram_22k"])
        found[name] = {"dry_g": 20.0, "wet_g": wet, **check(claim)}
    return found


def cases():
    rows = []
    stamps = ["", "", "", "22K916 AB12C3", "916", "18K750", "22K750", "hello", "24KS995"]
    while len(rows) < 400:
        karat = int(rng.choice(list(KARATS)))
        density = rng.choice([alloy(karat), rng.uniform(7, 20)])
        dry = round(float(rng.uniform(0.5, 90)), 2)
        claim = ask(density, dry, float(rng.choice([0.001, 0.01, 0.1])), karat)
        if claim:
            claim = Claim(**{**claim.__dict__, "water_c": float(rng.integers(10, 35))})
            claim = Claim(**{**claim.__dict__, "stamp": str(rng.choice(stamps))})
            claim = Claim(**{**claim.__dict__, "stones_or_hollow": bool(rng.random() < 0.05)})
            rows.append({"claim": claim.__dict__, "result": check(claim)})
    return rows


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    table, pieces = outcomes()
    packed = {"bytes": base64.b64encode(pieces).decode()}
    (ROOT / "frontend/public/pieces.json").write_text(json.dumps(packed) + "\n")
    found = {
        "price": PRICE,
        "per_kind": PER_KIND,
        "outcomes": table,
        "by_weight": by_weight(),
        "lent": lent(),
        "examples": examples(),
    }
    (OUT / "results.json").write_text(json.dumps(found, indent=1) + "\n")
    tests = ROOT / "frontend/tests"
    tests.mkdir(parents=True, exist_ok=True)
    (tests / "cases.json").write_text(json.dumps(cases()) + "\n")
    print(json.dumps({k: found[k] for k in ("outcomes", "lent", "examples")}, indent=1))
    for line in found["by_weight"]["lines"]:
        print(line["step"], dict(zip(found["by_weight"]["grams"], line["share"])))
