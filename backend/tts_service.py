"""Async Neural TTS service: Edge Multilingual/Expressive primary + optional Gemini 3.8 TTS with caching."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import logging
import time
from collections import OrderedDict
from pathlib import Path
from typing import Optional, Tuple

import edge_tts
import httpx

logger = logging.getLogger("verbo.tts")

ALLOWED_VOICES = (
    "en-US-AvaNeural",
    "en-US-AndrewNeural",
    "en-GB-SoniaNeural",
    "en-IN-NeerjaNeural",
    "en-IN-PrabhatNeural",
    "en-US-AvaMultilingualNeural",
    "en-US-EmmaMultilingualNeural",
    "en-US-BrianMultilingualNeural",
    "en-US-AndrewMultilingualNeural",
    "en-GB-HollieNeural",
    "en-IN-NeerjaExpressiveNeural",
)
ALLOWED_VOICE_SET = set(ALLOWED_VOICES)
DEFAULT_VOICE = "en-US-AvaNeural"
GEMINI_TTS_MODEL = "gemini-3.8-flash-tts"
GEMINI_TTS_TIMEOUT_SEC = 8.0
GEMINI_COOLDOWN_SEC = 3600.0
MAX_TTS_TEXT_CHARS = 2000
MAX_MEMORY_CACHE_ITEMS = 64
MAX_DISK_CACHE_FILES = 300

# Upgrade Edge voices to fast, natural Multilingual / Expressive neural models
EDGE_VOICE_UPGRADES = {
    "en-US-AvaNeural": "en-US-AvaMultilingualNeural",
    "en-US-AndrewNeural": "en-US-BrianMultilingualNeural",
    "en-GB-SoniaNeural": "en-GB-HollieNeural",
    "en-IN-NeerjaNeural": "en-IN-NeerjaExpressiveNeural",
}

GEMINI_VOICE_PROFILES = {
    "en-US-AvaNeural": ("Aoede", "warm, natural American English speaking coach"),
    "en-US-AvaMultilingualNeural": ("Aoede", "warm, natural American English speaking coach"),
    "en-US-EmmaMultilingualNeural": ("Aoede", "cheerful, natural American English speaker"),
    "en-US-AndrewNeural": ("Charon", "confident, natural American English hiring manager"),
    "en-US-BrianMultilingualNeural": ("Orus", "approachable, sincere American English speaker"),
    "en-US-AndrewMultilingualNeural": ("Charon", "confident, natural American English hiring manager"),
    "en-GB-SoniaNeural": ("Leda", "polished, friendly British English colleague"),
    "en-GB-HollieNeural": ("Leda", "polished, friendly British English colleague"),
    "en-IN-NeerjaNeural": ("Kore", "calm, articulate Indian English speaking coach"),
    "en-IN-NeerjaExpressiveNeural": ("Kore", "calm, articulate Indian English speaking coach"),
    "en-IN-PrabhatNeural": ("Puck", "relaxed, friendly Indian English speaker"),
}


def format_edge_rate(raw_rate: float | None) -> str:
    """Clamp speaking rate to [0.75, 1.25] and format for edge-tts (+0%, -15%, etc.)."""
    try:
        num = float(raw_rate) if raw_rate is not None else 1.0
    except (TypeError, ValueError):
        num = 1.0
    clamped = min(1.25, max(0.75, num))
    pct = round((clamped - 1.0) * 100)
    return f"+{pct}%" if pct >= 0 else f"{pct}%"


def _pace_style_prefix(raw_rate: float | None) -> str:
    try:
        num = float(raw_rate) if raw_rate is not None else 1.0
    except (TypeError, ValueError):
        num = 1.0
    if num <= 0.9:
        return "Speak clearly at a slightly slower, deliberate pace. "
    if num >= 1.1:
        return "Speak at a brisk, energetic pace. "
    return ""


class TtsCacheService:
    """Synthesizes natural speech with fast memory/disk caching and zero rate-limit hangs."""

    def __init__(self, cache_dir: Path, gemini_api_key: Optional[str] = None) -> None:
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self._mem_cache: OrderedDict[str, bytes] = OrderedDict()
        self._gemini_api_key = (gemini_api_key or "").strip()
        self._gemini_blocked_until = 0.0

    def has_gemini_tts(self) -> bool:
        return bool(self._gemini_api_key) and time.monotonic() >= self._gemini_blocked_until

    @staticmethod
    def _cache_key(text: str, voice: str, rate_flag: str, engine: str) -> str:
        resolved_voice = EDGE_VOICE_UPGRADES.get(voice, voice) if engine == "edge" else voice
        payload = (
            f"{engine}|{voice}|{rate_flag}|{text}"
            if engine != "edge"
            else f"{resolved_voice}|{rate_flag}|{text}"
        )
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()

    def _put_memory(self, key: str, data: bytes) -> None:
        if key in self._mem_cache:
            self._mem_cache.move_to_end(key)
        self._mem_cache[key] = data
        while len(self._mem_cache) > MAX_MEMORY_CACHE_ITEMS:
            self._mem_cache.popitem(last=False)

    def _prune_disk_cache(self) -> None:
        files = sorted(
            [p for p in self.cache_dir.iterdir() if p.suffix in {".mp3", ".wav"}],
            key=lambda p: p.stat().st_mtime,
        )
        excess = len(files) - MAX_DISK_CACHE_FILES
        for old_file in files[: max(0, excess)]:
            old_file.unlink(missing_ok=True)

    def _read_cached(self, key: str) -> Optional[bytes]:
        if key in self._mem_cache:
            self._mem_cache.move_to_end(key)
            return self._mem_cache[key]
        for ext in (".wav", ".mp3"):
            disk_path = self.cache_dir / f"{key}{ext}"
            if disk_path.exists():
                data = disk_path.read_bytes()
                if data:
                    self._put_memory(key, data)
                    return data
        return None

    def _write_cached(self, key: str, audio_bytes: bytes) -> None:
        ext = ".wav" if audio_bytes[:4] == b"RIFF" else ".mp3"
        disk_path = self.cache_dir / f"{key}{ext}"
        disk_path.write_bytes(audio_bytes)
        self._prune_disk_cache()
        self._put_memory(key, audio_bytes)

    def _synthesize_gemini_sync(self, text: str, voice_id: str, rate: float | None) -> bytes:
        gemini_voice, base_style = GEMINI_VOICE_PROFILES.get(
            voice_id,
            ("Aoede", "warm, natural conversational English speaker"),
        )
        style = f"{_pace_style_prefix(rate)}{base_style}"
        res = httpx.post(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
            headers={
                "x-goog-api-key": self._gemini_api_key,
                "Content-Type": "application/json",
            },
            json={
                "model": GEMINI_TTS_MODEL,
                "input": [
                    {
                        "type": "user_input",
                        "content": [
                            {
                                "type": "text",
                                "text": text,
                                "annotations": [{"type": "speech_metadata", "style": style}],
                            }
                        ],
                    }
                ],
                "response_format": {"type": "audio"},
                "generation_config": {"speech_config": [{"voice": gemini_voice}]},
            },
            timeout=GEMINI_TTS_TIMEOUT_SEC,
        )
        if res.status_code == 429:
            self._gemini_blocked_until = time.monotonic() + GEMINI_COOLDOWN_SEC
            raise RuntimeError("Gemini TTS rate limited (cooldown activated)")
        res.raise_for_status()
        payload = res.json()
        audio_b64 = ""
        for step in payload.get("steps") or []:
            if step.get("type") == "model_output":
                for item in step.get("content") or []:
                    if item.get("type") == "audio" and item.get("data"):
                        audio_b64 = item["data"]
        if not audio_b64:
            raise RuntimeError("Gemini TTS returned empty audio")
        return base64.b64decode(audio_b64)

    async def _synthesize_edge(self, text: str, voice_id: str, rate_flag: str) -> bytes:
        edge_voice = EDGE_VOICE_UPGRADES.get(voice_id, voice_id)
        communicate = edge_tts.Communicate(text=text, voice=edge_voice, rate=rate_flag)
        chunks: list[bytes] = []
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio" and chunk.get("data"):
                chunks.append(chunk["data"])
        audio_bytes = b"".join(chunks)
        if not audio_bytes:
            raise RuntimeError("edge-tts produced an empty audio stream")
        return audio_bytes

    async def synthesize(self, text: str, voice: str | None, rate: float | None) -> Tuple[bytes, str]:
        """Return (audio_bytes, cache_status) where cache_status is 'HIT' or 'MISS'."""
        clean_text = text.strip()[:MAX_TTS_TEXT_CHARS]
        chosen_voice = (voice or "").strip() or DEFAULT_VOICE
        if chosen_voice not in ALLOWED_VOICE_SET:
            raise ValueError(
                f'Unsupported voice "{chosen_voice}". Allowed: {", ".join(ALLOWED_VOICES)}'
            )

        rate_flag = format_edge_rate(rate)

        if self.has_gemini_tts():
            gemini_key = self._cache_key(clean_text, chosen_voice, rate_flag, "gemini-v2")
            cached = self._read_cached(gemini_key)
            if cached is not None:
                return cached, "HIT"
            try:
                audio_bytes = await asyncio.wait_for(
                    asyncio.to_thread(self._synthesize_gemini_sync, clean_text, chosen_voice, rate),
                    timeout=GEMINI_TTS_TIMEOUT_SEC + 1.0,
                )
                self._write_cached(gemini_key, audio_bytes)
                return audio_bytes, "MISS"
            except Exception as exc:
                logger.warning("Gemini TTS fallback to Edge Multilingual (%s): %s", chosen_voice, exc)

        edge_key = self._cache_key(clean_text, chosen_voice, rate_flag, "edge")
        cached_edge = self._read_cached(edge_key)
        if cached_edge is not None:
            return cached_edge, "HIT"

        audio_bytes = await self._synthesize_edge(clean_text, chosen_voice, rate_flag)
        self._write_cached(edge_key, audio_bytes)
        return audio_bytes, "MISS"
