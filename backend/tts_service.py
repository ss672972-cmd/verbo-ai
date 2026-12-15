"""Async Edge Neural TTS service with disk + in-memory LRU caching."""

from __future__ import annotations

import hashlib
from collections import OrderedDict
from pathlib import Path
from typing import Tuple

import edge_tts

ALLOWED_VOICES = (
    "en-US-AvaNeural",
    "en-US-AndrewNeural",
    "en-GB-SoniaNeural",
    "en-IN-NeerjaNeural",
    "en-IN-PrabhatNeural",
)
ALLOWED_VOICE_SET = set(ALLOWED_VOICES)
DEFAULT_VOICE = "en-US-AvaNeural"
MAX_TTS_TEXT_CHARS = 2000
MAX_MEMORY_CACHE_ITEMS = 64
MAX_DISK_CACHE_FILES = 300


def format_edge_rate(raw_rate: float | None) -> str:
    """Clamp speaking rate to [0.75, 1.25] and format for edge-tts (+0%, -15%, etc.)."""
    try:
        num = float(raw_rate) if raw_rate is not None else 1.0
    except (TypeError, ValueError):
        num = 1.0
    clamped = min(1.25, max(0.75, num))
    pct = round((clamped - 1.0) * 100)
    return f"+{pct}%" if pct >= 0 else f"{pct}%"


class TtsCacheService:
    """Synthesizes MP3 audio via edge-tts with fast memory + disk caching."""

    def __init__(self, cache_dir: Path) -> None:
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self._mem_cache: OrderedDict[str, bytes] = OrderedDict()

    @staticmethod
    def _cache_key(text: str, voice: str, rate_flag: str) -> str:
        digest = hashlib.sha256(f"{voice}|{rate_flag}|{text}".encode("utf-8")).hexdigest()
        return digest

    def _put_memory(self, key: str, data: bytes) -> None:
        if key in self._mem_cache:
            self._mem_cache.move_to_end(key)
        self._mem_cache[key] = data
        while len(self._mem_cache) > MAX_MEMORY_CACHE_ITEMS:
            self._mem_cache.popitem(last=False)

    def _prune_disk_cache(self) -> None:
        files = sorted(
            self.cache_dir.glob("*.mp3"),
            key=lambda p: p.stat().st_mtime,
        )
        excess = len(files) - MAX_DISK_CACHE_FILES
        for old_file in files[: max(0, excess)]:
            old_file.unlink(missing_ok=True)

    async def synthesize(self, text: str, voice: str | None, rate: float | None) -> Tuple[bytes, str]:
        """Return (mp3_bytes, cache_status) where cache_status is 'HIT' or 'MISS'."""
        clean_text = text.strip()[:MAX_TTS_TEXT_CHARS]
        chosen_voice = (voice or "").strip() or DEFAULT_VOICE
        if chosen_voice not in ALLOWED_VOICE_SET:
            raise ValueError(
                f'Unsupported voice "{chosen_voice}". Allowed: {", ".join(ALLOWED_VOICES)}'
            )

        rate_flag = format_edge_rate(rate)
        key = self._cache_key(clean_text, chosen_voice, rate_flag)

        if key in self._mem_cache:
            self._mem_cache.move_to_end(key)
            return self._mem_cache[key], "HIT"

        disk_path = self.cache_dir / f"{key}.mp3"
        if disk_path.exists():
            data = disk_path.read_bytes()
            if data:
                self._put_memory(key, data)
                return data, "HIT"

        communicate = edge_tts.Communicate(text=clean_text, voice=chosen_voice, rate=rate_flag)
        chunks: list[bytes] = []
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio" and chunk.get("data"):
                chunks.append(chunk["data"])

        audio_bytes = b"".join(chunks)
        if not audio_bytes:
            raise RuntimeError("edge-tts produced an empty audio stream")

        disk_path.write_bytes(audio_bytes)
        self._prune_disk_cache()
        self._put_memory(key, audio_bytes)
        return audio_bytes, "MISS"
