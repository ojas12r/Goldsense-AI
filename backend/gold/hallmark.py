"""Read the purity stamp on a piece of Indian gold jewellery.

Since July 2021 a BIS hallmark has three marks: the BIS logo, the purity (22K916) and a six-character
code called HUID. The stamp is checked against the claim. Whether the code is real can only be
checked in the BIS Care app, so GoldSense never says that it is.
"""

import base64
import json
import os
import re
from dataclasses import dataclass

import httpx

from .density import KARATS

PURITY = {f"{round(share * 1000)}": karat for karat, share in KARATS.items()}
URL = "https://openrouter.ai/api/v1/chat/completions"
PROMPT = (
    "This photo shows a stamp on a piece of jewellery. Copy the characters you can read, exactly as "
    'stamped. Reply with JSON only: {"text": "<characters>"}. If you cannot read any, reply '
    '{"text": ""}. Do not guess missing characters and do not judge the metal.'
)


class PhotoError(Exception):
    """The photo could not be read. The message is safe to show."""


@dataclass(frozen=True)
class Stamp:
    karat: int | None
    huid: str | None


def parse(text: str) -> Stamp:
    """Find the purity and the HUID in what was typed or read from a photo."""
    text = text.upper()
    karat = None
    mark = re.search(r"\b(\d{1,2})\s*KS?\s*(\d{3})\b", text)
    if mark:
        karat = PURITY.get(mark[2])
        if karat != int(mark[1]):
            karat = None  # 22K750 is not a purity that exists
        text = text.replace(mark[0], " ")
    else:
        old = re.search(r"\b(" + "|".join(PURITY) + r")\b", text)  # marks from before 2021: 916
        if old:
            karat = PURITY[old[1]]
            text = text.replace(old[0], " ")
    huid = next((w for w in re.findall(r"\b[A-Z0-9]{6}\b", text) if re.search(r"\d", w)), None)
    return Stamp(karat, huid)


async def read_photo(image: bytes, mime: str) -> str:
    """Ask a vision model to copy the stamp. It is not told the claim, so it cannot repeat it."""
    key = os.getenv("OPENROUTER_API_KEY")
    if not key:
        raise PhotoError("Reading photos needs an OpenRouter key. Type the stamp instead.")
    data = base64.b64encode(image).decode()
    body = {
        "model": os.getenv("VISION_MODEL", "qwen/qwen3-vl-30b-a3b-instruct"),
        "temperature": 0,
        "max_tokens": 100,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{data}"}},
                    {"type": "text", "text": PROMPT},
                ],
            }
        ],
    }
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            answer = await client.post(URL, json=body, headers={"Authorization": f"Bearer {key}"})
            answer.raise_for_status()
            content = answer.json()["choices"][0]["message"]["content"]
        text = json.loads(content[content.index("{") : content.rindex("}") + 1])["text"]
    except (httpx.HTTPError, KeyError, IndexError, TypeError, AttributeError, ValueError):
        raise PhotoError("The photo service did not answer. Type the stamp instead.") from None
    if not isinstance(text, str) or not text.strip():
        raise PhotoError("No stamp could be read. Take a closer photo or type the stamp.")
    return text.strip()[:60]
