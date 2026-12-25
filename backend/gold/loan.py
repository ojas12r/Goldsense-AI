"""The largest loan RBI allows on a piece of gold.

Caps since 1 April 2026, from the Lending Against Gold and Silver Collateral Directions, 2025:
85% of the value up to 2.5 lakh, 80% up to 5 lakh, 75% above that.
https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12859
"""

from .density import KARATS

TIERS = ((0.85, 250_000), (0.80, 500_000), (0.75, float("inf")))


def gold_value(weight_g: float, gold: float, price_22k: float) -> float:
    """Value of the gold alone, from the price of one gram of 22K."""
    return weight_g * gold * price_22k / KARATS[22]


def largest_loan(value: float) -> int:
    """The best of the three tiers, rounded down to a whole rupee.

    Each tier has its own ceiling, so a little more gold can leave the loan where it was.
    """
    return int(max(min(share * value, ceiling) for share, ceiling in TIERS) + 1e-6)
