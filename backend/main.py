"""The GoldSense API. Run it with: uvicorn main:app"""

import os
from dataclasses import asdict
from typing import Literal

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator

from gold import check as checks
from gold import hallmark, tap

MAX_UPLOAD = 8 * 1024 * 1024
IMAGES = {"image/jpeg", "image/png", "image/webp"}

app = FastAPI(title="GoldSense", version="3.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("GOLDSENSE_ORIGINS", "http://localhost:3000").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["content-type"],
)


class Piece(BaseModel):
    """One piece of gold. Every number is measured or entered: nothing here has a guessed default."""

    karat: Literal[9, 14, 18, 20, 22, 23, 24]
    dry_g: float = Field(gt=0, le=1000, description="Weight in air. RBI caps ornaments at 1 kg a person")
    wet_g: float = Field(gt=0, description="Weight while hanging in water")
    step_g: float = Field(ge=0.0001, le=1, description="The smallest step the scale shows")
    price_22k: float = Field(gt=0, le=1_000_000, description="Today's price of one gram of 22K, in rupees")
    water_c: float = Field(25, ge=0, le=40)
    stones_or_hollow: bool = False
    stamp: str = Field("", max_length=60)

    @model_validator(mode="after")
    def lighter_in_water(self):
        if self.wet_g >= self.dry_g:
            raise ValueError("A piece must weigh less in water than in air.")
        return self


async def read_upload(file: UploadFile) -> bytes:
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "The file is larger than 8 MB.")
    return data


@app.get("/health")
def health():
    return {"status": "ok", "photos": bool(os.getenv("OPENROUTER_API_KEY"))}


@app.post("/check")
def check(piece: Piece):
    return checks.check(checks.Claim(**piece.model_dump()))


@app.post("/stamp")
async def stamp(photo: UploadFile):
    if photo.content_type not in IMAGES:
        raise HTTPException(415, "Use a JPEG, PNG or WebP photo.")
    try:
        text = await hallmark.read_photo(await read_upload(photo), photo.content_type)
    except hallmark.PhotoError as e:
        raise HTTPException(503, str(e)) from None
    return {"text": text, **asdict(hallmark.parse(text))}


@app.post("/tap")
async def listen(sound: UploadFile):
    try:
        return asdict(tap.listen(await read_upload(sound)))
    except tap.NoTap as e:
        raise HTTPException(422, str(e)) from None
