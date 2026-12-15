"""Pydantic schemas for Stimuler Studio API requests and structured Gemini outputs."""

from __future__ import annotations

from typing import List, Optional
from pydantic import BaseModel, Field


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    voice: Optional[str] = "en-US-AvaNeural"
    rate: Optional[float] = 1.0


class PillarsSchema(BaseModel):
    fluency: int = Field(..., ge=0, le=100, description="Speech flow, pacing, and hesitation control (0-100).")
    pronunciation: int = Field(..., ge=0, le=100, description="Articulation clarity, consonant endings, and word stress (0-100).")
    grammar: int = Field(..., ge=0, le=100, description="Tense, article, preposition, and sentence structure accuracy (0-100).")
    vocabulary: int = Field(..., ge=0, le=100, description="Natural phrasing, lexical precision, and variety (0-100).")


class ScoresSchema(BaseModel):
    grammar: int = Field(..., ge=0, le=100)
    naturalness: int = Field(..., ge=0, le=100)
    clarity: int = Field(..., ge=0, le=100)
    overall: int = Field(..., ge=0, le=100)


class CorrectionItem(BaseModel):
    category: str = Field(..., description="Short category such as 'Grammar', 'Filler & Flow', 'Pronunciation', or 'Natural Phrasing'.")
    original: str = Field(..., description="Exact spoken or written phrase from the user.")
    suggestion: str = Field(..., description="Natural, crisp replacement.")
    issue: str = Field(..., description="Specific, evidence-based explanation of why to change it.")


class SpeechEvalResult(BaseModel):
    transcript: str = Field(..., description="Accurate verbatim-plus-punctuation transcript of what the speaker actually said.")
    band: str = Field(..., description="Estimated speaking band from 4.5 to 9.0 in 0.5 increments (e.g. '7.0').")
    wpm: Optional[int] = Field(None, description="Estimated speaking words per minute based on speech duration.")
    filler_count: int = Field(0, ge=0, description="Observed count of spoken fillers like um, uh, like, basically, actually, you know.")
    pillars: PillarsSchema
    scores: ScoresSchema
    verdict: str = Field(..., description="1-2 sentence calibrated assessment anchored to observable turn evidence, with zero empty praise.")
    corrections: List[CorrectionItem] = Field(default_factory=list)
    natural_rewrite: str = Field(..., description="Polished C1/C2 version preserving the speaker's exact meaning.")
    top_habits: List[str] = Field(default_factory=list, description="Up to 3 concrete speaking habits observed in this turn.")


class RoleplayEvalResult(SpeechEvalResult):
    reply: str = Field(..., description="2-4 sharp in-character sentences moving the roleplay dialogue forward.")
    memory_updates: List[str] = Field(default_factory=list, description="Short optional facts or recurring habits worth remembering.")


class PronunciationTip(BaseModel):
    focus: str = Field(..., description="Short focus area such as 'V vs W Distinction' or 'Final Consonants'.")
    detail: str = Field(..., description="Concrete articulatory guidance based on the audio.")


class DrillEvalResult(BaseModel):
    heard_transcript: str = Field(..., description="Exact words and sounds heard in the user's audio.")
    accuracy: int = Field(..., ge=0, le=100, description="Overall pronunciation match percentage against the target phrase.")
    pronunciation_notes: str = Field(..., description="1-2 sentence calibrated observation of accent clarity, pacing, and phoneme accuracy.")
    unclear_words: List[str] = Field(default_factory=list, description="Words from the target phrase that sounded dropped, slurred, or mispronounced.")
    tips: List[PronunciationTip] = Field(default_factory=list)
