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


class WritingCriteria(BaseModel):
    task_response: float = Field(..., ge=0, le=9, description="IELTS Task Achievement / Task Response band in 0.5 steps.")
    coherence: float = Field(..., ge=0, le=9, description="IELTS Coherence and Cohesion band in 0.5 steps.")
    lexical: float = Field(..., ge=0, le=9, description="IELTS Lexical Resource band in 0.5 steps.")
    grammar: float = Field(..., ge=0, le=9, description="IELTS Grammatical Range and Accuracy band in 0.5 steps.")


class WritingEvalResult(BaseModel):
    criteria: WritingCriteria
    overall_band: float = Field(..., ge=0, le=9, description="Overall IELTS writing band in 0.5 steps (average of the four criteria).")
    summary: str = Field(..., description="2-3 sentence calibrated examiner summary anchored to the essay's evidence.")
    strengths: List[str] = Field(default_factory=list, description="Up to 3 concrete strengths observed in the essay.")
    improvements: List[str] = Field(default_factory=list, description="Up to 4 prioritized, actionable improvements.")
    corrections: List[CorrectionItem] = Field(default_factory=list, description="Up to 5 exact sentence corrections.")
    upgraded_essay: str = Field(..., description="A band 8+ rewrite of the same essay preserving the writer's position and examples.")


class DrillEvalResult(BaseModel):
    heard_transcript: str = Field(..., description="Exact words and sounds heard in the user's audio.")
    accuracy: int = Field(..., ge=0, le=100, description="Overall pronunciation match percentage against the target phrase.")
    pronunciation_notes: str = Field(..., description="1-2 sentence calibrated observation of accent clarity, pacing, and phoneme accuracy.")
    unclear_words: List[str] = Field(default_factory=list, description="Words from the target phrase that sounded dropped, slurred, or mispronounced.")
    tips: List[PronunciationTip] = Field(default_factory=list)


class ReadingQuestionItem(BaseModel):
    type: str = Field(..., description="Question format: 'mcq', 'tfng' (True/False/Not Given) or 'short'.")
    prompt: str = Field(..., description="The question text exactly as an exam candidate would read it.")
    options: List[str] = Field(default_factory=list, description="Answer options for mcq/tfng questions; empty for short answers.")
    answer: str = Field(..., description="The correct answer. For mcq it must match one option exactly; for tfng use 'True', 'False' or 'Not Given'.")
    explanation: str = Field(..., description="1-2 sentence evidence-based reason citing the passage.")


class ReadingPassageResult(BaseModel):
    title: str = Field(..., description="Short title for the passage.")
    passage: str = Field(..., description="The reading passage, 280-420 words, with 3-5 short paragraphs separated by blank lines.")
    questions: List[ReadingQuestionItem] = Field(..., description="6 comprehension questions in passage order.")


class PhraseUpgrade(BaseModel):
    phrase: str = Field(..., description="A natural Band 8+ phrase from the model answer.")
    meaning: str = Field(..., description="Short plain-English meaning or usage note.")
    example: str = Field(..., description="One fresh example sentence using the phrase.")


class SpeakingModelAnswerResult(BaseModel):
    answer: str = Field(..., description="A natural Band 8+ spoken answer in first person, 120-200 words for Part 2 or 50-90 words for Parts 1 and 3.")
    vocabulary: List[PhraseUpgrade] = Field(default_factory=list, description="Up to 4 high-value phrases used in the answer.")
    delivery_tips: List[str] = Field(default_factory=list, description="Up to 3 concrete delivery tips for this answer (pacing, stress, structure).")
