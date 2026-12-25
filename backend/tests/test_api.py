import pytest
from fastapi.testclient import TestClient

from gold import hallmark
from main import app

client = TestClient(app)
GOOD = {"karat": 22, "dry_g": 20, "wet_g": 18.87, "step_g": 0.01, "price_22k": 11665}


def test_a_good_piece():
    r = client.post("/check", json=GOOD)
    assert r.status_code == 200 and r.json()["verdict"] == "match"


@pytest.mark.parametrize("missing", GOOD)
def test_nothing_is_guessed(missing):
    """The first version offered a loan with no photo, no sound and no weight."""
    r = client.post("/check", json={k: v for k, v in GOOD.items() if k != missing})
    assert r.status_code == 422


@pytest.mark.parametrize(
    "bad", [{"dry_g": -50}, {"dry_g": 5000}, {"wet_g": 25}, {"karat": 21}, {"step_g": 0}, {"price_22k": 0}]
)
def test_impossible_numbers_are_refused(bad):
    assert client.post("/check", json={**GOOD, **bad}).status_code == 422


def test_a_photo_needs_a_key(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    r = client.post("/stamp", files={"photo": ("a.png", b"x", "image/png")})
    assert r.status_code == 503 and "Type the stamp" in r.json()["detail"]


def test_a_file_that_is_not_a_photo_is_refused():
    assert client.post("/stamp", files={"photo": ("a.txt", b"x", "text/plain")}).status_code == 415


@pytest.mark.parametrize("reply", ['{"text": null}', '{"text": ""}', "sorry", "[]", '{"other": 1}'])
def test_odd_answers_from_the_photo_service_do_not_crash(monkeypatch, reply):
    import httpx

    monkeypatch.setenv("OPENROUTER_API_KEY", "test")
    body = {"choices": [{"message": {"content": reply}}]}
    real = httpx.AsyncClient
    transport = httpx.MockTransport(lambda request: httpx.Response(200, json=body))
    monkeypatch.setattr(hallmark.httpx, "AsyncClient", lambda **k: real(transport=transport))
    assert client.post("/stamp", files={"photo": ("a.png", b"x", "image/png")}).status_code == 503


def test_a_stamp_is_copied_from_a_photo_without_sharing_the_claim(monkeypatch):
    import httpx

    seen = []

    def answer(request):
        seen.append(request.content.decode())
        return httpx.Response(200, json={"choices": [{"message": {"content": '{"text": "22K916 AB12C3"}'}}]})

    monkeypatch.setenv("OPENROUTER_API_KEY", "test")
    real = httpx.AsyncClient
    monkeypatch.setattr(
        hallmark.httpx, "AsyncClient", lambda **k: real(transport=httpx.MockTransport(answer))
    )
    r = client.post("/stamp", files={"photo": ("a.png", b"x", "image/png")})
    assert r.json() == {"text": "22K916 AB12C3", "karat": 22, "huid": "AB12C3"}
    assert "22K" not in seen[0]


def test_silence_is_an_answer_not_a_crash():
    import io

    import numpy as np
    import soundfile as sf

    out = io.BytesIO()
    sf.write(out, np.zeros(44_100), 44_100, format="WAV")
    r = client.post("/tap", files={"sound": ("a.wav", out.getvalue(), "audio/wav")})
    assert r.status_code == 422 and "No clear tap" in r.json()["detail"]


def test_large_files_are_refused():
    big = b"0" * (8 * 1024 * 1024 + 1)
    assert client.post("/tap", files={"sound": ("a.wav", big, "audio/wav")}).status_code == 413
