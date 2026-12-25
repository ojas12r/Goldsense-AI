"""Run GoldSense on this computer: python start.py

Works on Windows, macOS and Linux. Needs Python 3.12+ and Node.js 22+.
"""

import os
import shutil
import subprocess
import sys
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENV = ROOT / ".venv"
PYTHON = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def settings():
    """Read .env, if there is one. It can hold an OpenRouter key for reading stamps from photos."""
    file = ROOT / ".env"
    lines = file.read_text(encoding="utf-8").splitlines() if file.exists() else []
    pairs = (line.split("=", 1) for line in lines if "=" in line and not line.lstrip().startswith("#"))
    return {name.strip(): value.strip() for name, value in pairs if value.strip()}


def main():
    if sys.version_info < (3, 12):
        sys.exit("Install Python 3.12 or newer from https://python.org, then run this again.")
    npm = shutil.which("npm")
    if not npm:
        sys.exit("Install Node.js 22 or newer from https://nodejs.org, then run this again.")
    if not PYTHON.exists():
        venv.create(ENV, with_pip=True)
    subprocess.check_call([PYTHON, "-m", "pip", "install", "-q", "-r", ROOT / "backend/requirements.txt"])
    if not (ROOT / "frontend/node_modules").exists():
        subprocess.check_call([npm, "ci"], cwd=ROOT / "frontend")

    env = {**os.environ, **settings()}
    api = subprocess.Popen(
        [PYTHON, "-m", "uvicorn", "main:app", "--port", "8000"], cwd=ROOT / "backend", env=env
    )
    try:
        print("GoldSense is starting at http://localhost:3000 (Ctrl+C stops it)")
        site = {**os.environ, "VITE_API_URL": "http://localhost:8000"}
        subprocess.call([npm, "run", "dev"], cwd=ROOT / "frontend", env=site)
    except KeyboardInterrupt:
        pass
    finally:
        api.terminate()


if __name__ == "__main__":
    main()
