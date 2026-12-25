import io

import numpy as np
import pytest
import soundfile as sf

from gold import tap
from gold.check import MATCH, MISMATCH, UNSURE, Claim, check
from gold.density import (
    GOLD,
    HEAVIEST_FILLER,
    KARATS,
    LIGHTEST_FILLER,
    TUNGSTEN,
    alloy_density,
    gold_share,
    measure,
    water_density,
)
from gold.hallmark import Stamp, parse
from gold.loan import gold_value, largest_loan


def piece(density, dry=20.0, karat=22, step=0.01, **more):
    """A claim whose weight in water is what a real piece of this density would show."""
    wet = round((dry - dry / density * water_density(25)) / step) * step
    return Claim(karat=karat, dry_g=dry, wet_g=wet, step_g=step, price_22k=11_665, **more)


# --- density ---


def test_water_density_matches_published_values():
    assert water_density(4) == pytest.approx(0.99997, abs=1e-5)
    assert water_density(25) == pytest.approx(0.99705, abs=1e-5)


def test_pure_metals_come_back_as_all_or_nothing():
    assert gold_share(GOLD, HEAVIEST_FILLER) == pytest.approx(1)
    assert gold_share(HEAVIEST_FILLER, HEAVIEST_FILLER) == pytest.approx(0)


@pytest.mark.parametrize("karat", [14, 18, 20, 22])
@pytest.mark.parametrize("filler", [HEAVIEST_FILLER, 9.5, 8.96, LIGHTEST_FILLER])
def test_the_range_always_holds_the_true_gold_content(karat, filler):
    density = alloy_density(KARATS[karat], filler)
    r = measure(30, 30 - 30 / density * water_density(25), 0.01)
    assert r.gold_low <= KARATS[karat] <= r.gold_high


def test_known_jewellery_densities():
    # Handbook ranges: 22K 17.7 to 17.8, 18K 15.2 to 15.9, 14K 12.9 to 14.6
    for karat, (low, high) in {22: (17.7, 17.8), 18: (15.2, 15.9), 14: (12.9, 14.3)}.items():
        assert alloy_density(KARATS[karat], LIGHTEST_FILLER) <= low
        assert alloy_density(KARATS[karat], HEAVIEST_FILLER) >= high


def test_a_coarser_scale_gives_a_wider_range():
    fine, coarse = measure(20, 18.87, 0.01), measure(20, 18.9, 0.1)
    assert coarse.gold_high - coarse.gold_low > fine.gold_high - fine.gold_low


# --- verdicts ---


def test_a_real_22k_bangle_matches_and_gets_an_offer():
    result = check(piece(17.75))
    assert result["verdict"] == MATCH
    assert 0 < result["offer"]["loan"] < result["offer"]["value"]


@pytest.mark.parametrize("density", [8.5, 8.96, 10.49, 11.34, 15.5])
def test_brass_copper_silver_lead_and_18k_do_not_pass_as_22k(density):
    result = check(piece(density))
    assert result["verdict"] == MISMATCH
    assert result["offer"] is None


def test_a_hollow_piece_gets_no_offer():
    assert check(piece(17.75 * 0.6))["offer"] is None
    assert check(piece(17.75, stones_or_hollow=True))["verdict"] == UNSURE


def test_small_pieces_and_coarse_scales_get_no_answer():
    assert check(piece(17.75, dry=3))["verdict"] == UNSURE
    assert check(piece(17.75, dry=20, step=0.1))["verdict"] == UNSURE
    assert check(piece(17.75, dry=0.1))["reading"] is None


def test_pure_gold_is_never_told_apart_from_tungsten():
    assert check(piece(19.25, dry=50, karat=24))["verdict"] == UNSURE
    assert check(piece(19.27, dry=50, karat=24))["verdict"] == UNSURE


def test_known_limit_a_tungsten_core_can_copy_22k():
    """This is a fake and it passes. The site says so. If this ever fails, update the site."""
    brass, core = 8.5, 0.93
    fake = 1 / (core / TUNGSTEN + (1 - core) / brass)
    assert check(piece(fake))["verdict"] == MATCH


@pytest.mark.parametrize(
    "stamp, verdict",
    [("22K916 AB12C3", MATCH), ("916", MATCH), ("", MATCH), ("18K750", MISMATCH), ("22K750", UNSURE)],
)
def test_the_stamp_must_agree_with_the_claim(stamp, verdict):
    assert check(piece(17.75, stamp=stamp))["verdict"] == verdict


def test_the_offer_uses_the_low_end_and_never_more_than_the_claim():
    for density in np.arange(16.9, 18.3, 0.02):
        result = check(piece(density, dry=40))
        if result["offer"]:
            assert result["offer"]["gold"] <= min(result["reading"]["gold_low"], KARATS[22]) + 1e-12


# --- stamps ---


@pytest.mark.parametrize(
    "text, stamp",
    [
        ("22K916 AB12C3", Stamp(22, "AB12C3")),
        ("bis 18k 750 zz9z9z", Stamp(18, "ZZ9Z9Z")),
        ("24KS995", Stamp(24, None)),
        ("585", Stamp(14, None)),
        ("hello", Stamp(None, None)),
    ],
)
def test_reading_stamps(text, stamp):
    assert parse(text) == stamp


# --- loans ---


def test_loan_caps_follow_rbi_tiers():
    assert largest_loan(200_000) == 170_000  # 85%
    assert largest_loan(500_000) == 400_000  # 80%
    assert largest_loan(1_000_000) == 750_000  # 75%
    assert largest_loan(300_000) == 250_000  # held at the ceiling of the first tier


def test_no_loan_breaks_its_own_cap():
    for value in range(1_000, 2_000_000, 997):
        loan = largest_loan(value)
        cap = 0.85 if loan <= 250_000 else 0.80 if loan <= 500_000 else 0.75
        assert loan <= cap * value + 1


def test_value_of_22k_is_weight_times_price():
    assert gold_value(10, KARATS[22], 11_665) == pytest.approx(116_650)


# --- taps ---


def wav(sound, rate=44_100):
    out = io.BytesIO()
    sf.write(out, np.asarray(sound, dtype="float32"), rate, format="WAV")
    return out.getvalue()


T = np.arange(44_100) / 44_100


@pytest.mark.parametrize("pitch", [900, 3_000, 7_500])
def test_a_tap_gives_its_pitch_and_length(pitch):
    ring = np.concatenate([np.zeros(8_000), 0.6 * np.exp(-T / 0.1) * np.sin(2 * np.pi * pitch * T)])
    heard = tap.listen(wav(ring))
    assert heard.pitch_hz == pytest.approx(pitch, abs=15)
    assert heard.ring_ms == pytest.approx(230, abs=15)  # ln(10) times 0.1 s


@pytest.mark.parametrize(
    "sound",
    [np.zeros(44_100), np.random.default_rng(0).normal(0, 0.2, 44_100), 0.3 * np.sin(2 * np.pi * 100 * T)],
    ids=["silence", "noise", "hum"],
)
def test_no_tap_is_reported_as_no_tap(sound):
    with pytest.raises(tap.NoTap):
        tap.listen(wav(sound))
