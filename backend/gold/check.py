"""Put the evidence together: does this piece match what the customer says it is?"""

from dataclasses import asdict, dataclass

from .density import KARATS, TUNGSTEN, measure
from .hallmark import parse
from .loan import gold_value, largest_loan

MATCH, UNSURE, MISMATCH = "match", "unsure", "mismatch"


@dataclass(frozen=True)
class Claim:
    karat: int
    dry_g: float
    wet_g: float
    step_g: float
    price_22k: float
    water_c: float = 25.0
    stones_or_hollow: bool = False
    stamp: str = ""


def judge(c: Claim) -> tuple[str, str]:
    """The verdict and the reason for it. Only a match can lead to an offer."""
    claimed = KARATS[c.karat]
    if c.stones_or_hollow:
        return UNSURE, "Stones and trapped air change the weight in water. This piece needs an assayer."
    r = measure(c.dry_g, c.wet_g, c.step_g, c.water_c)
    if r is None:
        return UNSURE, "The two weights are too close for this scale. Weigh again on a finer one."

    if r.gold_high < claimed:
        return MISMATCH, f"Too light for its size to be solid {c.karat}K."
    stamped = parse(c.stamp).karat if c.stamp.strip() else None
    if stamped and stamped != c.karat:
        return MISMATCH, f"The stamp says {stamped}K and the customer says {c.karat}K."
    if c.stamp.strip() and stamped is None:
        return UNSURE, "The stamp is not one that BIS uses. Check it with a magnifier."
    if r.gold_low > claimed:
        return UNSURE, f"Denser than {c.karat}K should be. Weigh it again."
    if r.density_high >= TUNGSTEN and c.karat >= 23:
        return UNSURE, "Tungsten weighs almost the same as pure gold. This piece needs an assayer."
    lower = max((k for k in KARATS if k < c.karat), default=None)
    if lower and r.gold_low <= KARATS[lower]:
        return UNSURE, f"It could be {c.karat}K or {lower}K. Use a finer scale."
    if r.gold_low == 0:
        return UNSURE, "This scale is too coarse for a piece this small."
    return MATCH, f"The weight fits solid {c.karat}K."


def check(c: Claim) -> dict:
    verdict, reason = judge(c)
    r = measure(c.dry_g, c.wet_g, c.step_g, c.water_c)
    offer = None
    if verdict == MATCH:
        # Value the piece at the low end of the range, and never above the claim.
        gold = min(r.gold_low, KARATS[c.karat])
        value = gold_value(c.dry_g, gold, c.price_22k)
        offer = {"gold": gold, "value": int(value), "loan": largest_loan(value)}
    return {
        "verdict": verdict,
        "reason": reason,
        "reading": asdict(r) if r else None,
        "stamp": asdict(parse(c.stamp)),
        "offer": offer,
    }
