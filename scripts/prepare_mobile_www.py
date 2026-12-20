"""Build clean static www/ bundle for Capacitor Android & iOS projects."""

from __future__ import annotations

import json
import os
import shutil
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
WWW_DIR = ROOT_DIR / "www"

STATIC_FILES = [
    "index.html",
    "styles.css",
    "avatars.js",
    "engine.js",
    "home.js",
    "onboarding.js",
    "plan.js",
    "wordbank.js",
    "call.js",
    "writing.js",
    "reading.js",
    "exam.js",
    "app.js",
    "phone.html",
    "privacy.html",
    "terms.html",
    "manifest.webmanifest",
    "icon.svg",
    "icon-192.png",
    "icon-512.png",
]


def main() -> None:
    if WWW_DIR.exists():
        shutil.rmtree(WWW_DIR)
    WWW_DIR.mkdir(parents=True, exist_ok=True)

    for rel in STATIC_FILES:
        src = ROOT_DIR / rel
        if src.is_file():
            shutil.copy2(src, WWW_DIR / rel)

    api_base = (os.getenv("VERBO_API_BASE_URL") or os.getenv("STIMULER_API_BASE_URL") or "").strip().rstrip("/")
    rc_apple = (os.getenv("REVENUECAT_APPLE_API_KEY") or "").strip()
    rc_google = (os.getenv("REVENUECAT_GOOGLE_API_KEY") or "").strip()

    cfg = {
        "API_BASE_URL": api_base,
        "REVENUECAT_APPLE_KEY": rc_apple,
        "REVENUECAT_GOOGLE_KEY": rc_google,
    }
    (WWW_DIR / "config.js").write_text(
        f"window.VERBO_CONFIG = window.STIMULER_CONFIG = {json.dumps(cfg, indent=2)};\n",
        encoding="utf-8",
    )
    print(f"Prepared {WWW_DIR} (API_BASE_URL={api_base or 'relative / local'})")


if __name__ == "__main__":
    main()
