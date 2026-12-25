"""Estimate how much gold is in a piece from its weight in air and in water.

A piece in water weighs less by the weight of the water it pushes aside. That gives its volume,
and weight divided by volume gives its density. Gold is much denser than the metals mixed with it,
so density says how much gold there can be. The mix is unknown, so the answer is a range.
"""

from dataclasses import dataclass
from math import sqrt

GOLD = 19.32  # g/cm3
TUNGSTEN = 19.25
# The rest of a gold alloy is silver, copper and a little zinc. These are the two ends of that mix.
HEAVIEST_FILLER = 10.49  # all silver
LIGHTEST_FILLER = 8.40  # copper with zinc

# The purities that BIS hallmarks in India
KARATS = {9: 0.375, 14: 0.585, 18: 0.750, 20: 0.833, 22: 0.916, 23: 0.958, 24: 0.995}


@dataclass(frozen=True)
class Reading:
    volume: float
    density: float
    density_low: float
    density_high: float
    gold_low: float
    gold_high: float


def water_density(celsius: float) -> float:
    """Density of pure water in g/cm3, from Tanaka's formula. Good from 0 to 40 degrees."""
    t = celsius
    return 0.999975 * (1 - (t - 3.983035) ** 2 * (t + 301.797) / (522528.9 * (t + 69.34881)))


def alloy_density(gold: float, filler: float) -> float:
    """Density of a mix, given the share of gold by weight."""
    return 1 / (gold / GOLD + (1 - gold) / filler)


def gold_share(density: float, filler: float) -> float:
    """The reverse: the share of gold that gives this density, kept between 0 and 1."""
    share = (1 / density - 1 / filler) / (1 / GOLD - 1 / filler)
    return min(1.0, max(0.0, share))


def measure(dry_g: float, wet_g: float, step_g: float, water_c: float = 25.0) -> Reading | None:
    """Turn two weights into a density and a range of gold content.

    step_g is the smallest step the scale shows. Each weight can be off by one step, and the two
    errors add up as independent errors do. Returns None when the error is as large as the volume.
    """
    water = water_density(water_c)
    volume = (dry_g - wet_g) / water
    error = sqrt(2) * step_g / water
    if volume <= error:
        return None
    low, high = dry_g / (volume + error), dry_g / (volume - error)
    return Reading(
        volume=volume,
        density=dry_g / volume,
        density_low=low,
        density_high=high,
        gold_low=gold_share(low, HEAVIEST_FILLER),
        gold_high=gold_share(high, LIGHTEST_FILLER),
    )
