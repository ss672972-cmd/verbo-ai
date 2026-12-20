"""Server-side Gemini Interactions API service for fast multimodal audio evaluation."""

from __future__ import annotations

import asyncio
import base64
import os
import re
from typing import Any, Dict, List, Optional

from google import genai

from backend.schemas import (
    DrillEvalResult,
    ReadingPassageResult,
    RoleplayEvalResult,
    SpeakingModelAnswerResult,
    SpeechEvalResult,
    WritingEvalResult,
)

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
TRANSCRIBE_MODEL = "gemini-3.5-transcribe"
FALLBACK_GEMINI_MODELS = ("gemini-3.1-flash-lite", "gemini-4-hydrogen")
MAX_AUDIO_BYTES = 18 * 1024 * 1024  # Stay safely under 20 MB inline limit
INTERACTION_TIMEOUT_SEC = 28.0

SUPPORTED_AUDIO_MIME_TYPES = {
    "audio/wav",
    "audio/mp3",
    "audio/aiff",
    "audio/aac",
    "audio/ogg",
    "audio/flac",
    "audio/mpeg",
    "audio/m4a",
    "audio/l16",
    "audio/opus",
    "audio/alaw",
    "audio/mulaw",
    "audio/webm",
}

MIME_ALIASES = {
    "audio/mp4": "audio/m4a",
    "audio/x-m4a": "audio/m4a",
    "audio/x-wav": "audio/wav",
    "audio/wave": "audio/wav",
    "audio/vorbis": "audio/ogg",
    "video/webm": "audio/webm",
}

FILLER_RE = re.compile(
    r"\b(?:um+|uh+|er+|ah+|like|you know|actually|basically|literally|kind of|sort of|i mean)\b",
    re.IGNORECASE,
)


class GeminiConfigError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing on the server."""


class NoSpeechError(ValueError):
    """Raised when audio/transcript contains silence or fewer than 5 real words."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


_SILENCE_MARKER_RE = re.compile(r"\[[^\]]*\]|\([^\)]*\)", re.IGNORECASE)


def count_real_words(text: str) -> int:
    """Count spoken words after removing bracketed silence/noise markers."""
    cleaned = _SILENCE_MARKER_RE.sub(" ", str(text or ""))
    return len(re.findall(r"[A-Za-z0-9']+", cleaned))


def resolve_model_name(raw_model: Optional[str]) -> str:
    """Return configured Gemini model, upgrading deprecated 1.5/2.0/2.5 strings."""
    candidate = (raw_model or os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip()
    if not candidate or re.match(r"^gemini-(1\.5|2\.0|2\.5)\b", candidate):
        return DEFAULT_GEMINI_MODEL
    return candidate


def normalize_audio_mime(raw_mime: Optional[str], filename: Optional[str] = None) -> str:
    """Normalize browser MediaRecorder MIME types into Gemini-accepted audio MIME types."""
    base = (raw_mime or "").split(";")[0].strip().lower()
    base = MIME_ALIASES.get(base, base)
    if base in SUPPORTED_AUDIO_MIME_TYPES:
        return base

    ext = os.path.splitext((filename or "").lower())[1]
    ext_map = {
        ".webm": "audio/webm",
        ".ogg": "audio/ogg",
        ".oga": "audio/ogg",
        ".wav": "audio/wav",
        ".mp3": "audio/mp3",
        ".m4a": "audio/m4a",
        ".mp4": "audio/m4a",
        ".aac": "audio/aac",
        ".flac": "audio/flac",
        ".opus": "audio/opus",
    }
    if ext in ext_map:
        return ext_map[ext]

    raise ValueError(f"Unsupported audio format: {raw_mime or filename or 'unknown'}")


def _compute_text_metrics(transcript: str, duration_sec: Optional[float], model_fillers: int) -> Dict[str, Any]:
    words = [w for w in re.split(r"\s+", transcript.strip()) if w]
    word_count = len(words)
    sentences = [s for s in re.split(r"[.!?]+", transcript) if s.strip()]
    unique_words = {re.sub(r"[^a-z0-9']", "", w.lower()) for w in words}
    unique_words.discard("")
    lexical_diversity = round((len(unique_words) / word_count) * 100) if word_count > 0 else 0
    regex_fillers = len(FILLER_RE.findall(transcript))
    filler_count = max(model_fillers, regex_fillers)

    wpm = None
    if duration_sec and duration_sec >= 2.0 and word_count > 0:
        wpm = round((word_count / duration_sec) * 60)

    return {
        "wordCount": word_count,
        "sentenceCount": len(sentences),
        "lexicalDiversity": lexical_diversity,
        "fillerCount": filler_count,
        "wpm": wpm,
    }


def get_api_key() -> str:
    return (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_GEMINI_API_KEY") or "").strip()


def _build_client(api_version: Optional[str] = None) -> genai.Client:
    api_key = get_api_key()
    if not api_key:
        raise GeminiConfigError("GEMINI_API_KEY is not configured on the server.")
    if api_version:
        return genai.Client(api_key=api_key, http_options={"api_version": api_version})
    return genai.Client(api_key=api_key)


def _eval_to_frontend_analysis(parsed: SpeechEvalResult, duration_sec: Optional[float]) -> Dict[str, Any]:
    metrics = _compute_text_metrics(parsed.transcript, duration_sec, parsed.filler_count)
    wpm = parsed.wpm if parsed.wpm and parsed.wpm > 0 else metrics["wpm"]
    return {
        "transcript": parsed.transcript.strip(),
        "wordCount": metrics["wordCount"],
        "sentenceCount": metrics["sentenceCount"],
        "fillerCount": metrics["fillerCount"],
        "lexicalDiversity": metrics["lexicalDiversity"],
        "wpm": wpm,
        "band": parsed.band,
        "pillars": parsed.pillars.model_dump(),
        "scores": parsed.scores.model_dump(),
        "verdict": parsed.verdict.strip(),
        "corrections": [c.model_dump() for c in parsed.corrections],
        "totalIssuesFound": len(parsed.corrections),
        "naturalRewrite": parsed.natural_rewrite.strip(),
        "topHabits": [h.strip() for h in parsed.top_habits if h.strip()][:3],
        "engine": "gemini-audio" if duration_sec is not None else "gemini",
    }


class GeminiAudioCoachService:
    """Evaluates real spoken audio and roleplay turns via fast Gemini models."""

    def is_configured(self) -> bool:
        return bool(get_api_key())

    def current_model(self) -> str:
        return resolve_model_name(None)

    def _transcribe_audio_sync(self, audio_bytes: bytes, audio_mime: str) -> str:
        """Use gemini-3.5-transcribe (v1beta) for fast ~2s verbatim speech transcription."""
        client = _build_client(api_version="v1beta")
        b64_audio = base64.b64encode(audio_bytes).decode("ascii")
        interaction = client.interactions.create(
            model=TRANSCRIBE_MODEL,
            input=[{"type": "audio", "data": b64_audio, "mime_type": audio_mime}],
            store=False,
        )
        return (interaction.output_text or "").strip()

    async def _maybe_transcribe(self, audio_bytes: Optional[bytes], audio_mime: Optional[str]) -> str:
        if not audio_bytes or not audio_mime:
            return ""
        if len(audio_bytes) > MAX_AUDIO_BYTES:
            raise ValueError("Audio clip exceeds 18 MB inline limit.")
        try:
            return await asyncio.wait_for(
                asyncio.to_thread(self._transcribe_audio_sync, audio_bytes, audio_mime),
                timeout=12.0,
            )
        except Exception:
            return ""

    def _run_single_interaction_sync(
        self,
        *,
        candidate: str,
        system_instruction: str,
        prompt_text: str,
        audio_bytes: Optional[bytes],
        audio_mime: Optional[str],
        schema_cls: Any,
    ) -> Any:
        client = _build_client()
        if audio_bytes:
            if len(audio_bytes) > MAX_AUDIO_BYTES:
                raise ValueError("Audio clip exceeds 18 MB inline limit.")
            b64_audio = base64.b64encode(audio_bytes).decode("ascii")
            input_payload: Any = [
                {"type": "text", "text": prompt_text},
                {"type": "audio", "data": b64_audio, "mime_type": audio_mime},
            ]
        else:
            input_payload = prompt_text

        gen_cfg: Dict[str, Any] = {"max_output_tokens": 1100, "thinking_level": "low"}

        interaction = client.interactions.create(
            model=candidate,
            system_instruction=system_instruction,
            input=input_payload,
            generation_config=gen_cfg,
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": schema_cls.model_json_schema(),
            },
            store=False,
        )
        raw_text = (interaction.output_text or "").strip()
        if not raw_text:
            raise RuntimeError("Gemini returned an empty evaluation response.")
        return schema_cls.model_validate_json(raw_text)

    async def _run_interaction_with_fallback(
        self,
        *,
        system_instruction: str,
        prompt_text: str,
        audio_bytes: Optional[bytes],
        audio_mime: Optional[str],
        schema_cls: Any,
        model: Optional[str] = None,
    ) -> tuple[Any, str]:
        chosen_model = resolve_model_name(model)
        candidates = [chosen_model] + [m for m in FALLBACK_GEMINI_MODELS if m != chosen_model]
        last_exc: Optional[Exception] = None

        for candidate in candidates:
            try:
                parsed = await asyncio.wait_for(
                    asyncio.to_thread(
                        self._run_single_interaction_sync,
                        candidate=candidate,
                        system_instruction=system_instruction,
                        prompt_text=prompt_text,
                        audio_bytes=audio_bytes,
                        audio_mime=audio_mime,
                        schema_cls=schema_cls,
                    ),
                    timeout=INTERACTION_TIMEOUT_SEC,
                )
                return parsed, candidate
            except ValueError:
                raise
            except GeminiConfigError:
                raise
            except asyncio.TimeoutError as exc:
                last_exc = TimeoutError(f"{candidate} timed out after {INTERACTION_TIMEOUT_SEC:.0f}s")
                continue
            except Exception as exc:
                msg = str(exc).lower()
                is_transient = (
                    "503" in msg
                    or "service_unavailable" in msg
                    or "high demand" in msg
                    or "429" in msg
                    or "timed out" in msg
                )
                last_exc = exc
                if not is_transient:
                    raise

        assert last_exc is not None
        raise last_exc

    async def evaluate_speech(
        self,
        *,
        topic: str,
        transcript_hint: str = "",
        duration_sec: Optional[float] = None,
        memory_notes: Optional[List[str]] = None,
        learner_profile: Optional[Dict[str, Any]] = None,
        audio_bytes: Optional[bytes] = None,
        audio_mime: Optional[str] = None,
    ) -> Dict[str, Any]:
        profile = learner_profile or {}
        learner_name = str(profile.get("name") or "").strip() or "the learner"
        learner_goal = str(profile.get("goal") or "").strip() or "fluent, clear English"
        learner_level = str(profile.get("level") or "").strip() or "Intermediate"
        native_lang = str(profile.get("nativeLang") or "").strip()
        native_hint_rule = (
            f" Include a brief 1-sentence explanation in {native_lang} inside coachTip for the main grammar fix."
            if native_lang
            else ""
        )

        system_instruction = (
            f"You are a calibrated, direct IELTS/CEFR English speaking coach evaluating {learner_name} "
            f"(Self-assessed level: {learner_level}; Goal: {learner_goal}). Aim for natural international clarity, "
            "zero fillers, and crisp articulation. Never penalize valid regional accents (including Indian English) "
            "when phonemes are clear, and never inflate scores with empty praise. Anchor every correction and score to "
            "observable evidence from the turn."
            f"{native_hint_rule}"
        )

        # Fast path for audio: transcribe with gemini-3.5-transcribe (~2s), then evaluate with flash-lite (~8s)
        fast_transcript = await self._maybe_transcribe(audio_bytes, audio_mime)
        if fast_transcript and count_real_words(fast_transcript) == 0:
            raise NoSpeechError("no_speech", "No speech detected.")
        if fast_transcript and count_real_words(fast_transcript) < 5:
            raise NoSpeechError(
                "too_short",
                "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
            )

        pass_raw_audio = bool(audio_bytes and not fast_transcript)
        effective_text = fast_transcript or transcript_hint
        if not pass_raw_audio:
            wc = count_real_words(effective_text)
            if wc == 0:
                raise NoSpeechError("no_speech", "No speech detected.")
            if wc < 5:
                raise NoSpeechError(
                    "too_short",
                    "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
                )

        mem_block = "\n".join(f"- {n}" for n in (memory_notes or [])[:10])
        prompt_parts = [
            f"Prompt / Topic: {topic or '60-second impromptu speaking response'}",
            f"Recorded duration (seconds): {round(duration_sec, 1) if duration_sec else 'unknown'}",
        ]
        if mem_block:
            prompt_parts.append(
                f"Cross-session learner memory (compare delivery against known habits when relevant):\n{mem_block}"
            )
        if pass_raw_audio:
            prompt_parts.append(
                "Listen directly to the attached audio recording, transcribe accurately (including fillers), "
                "estimate WPM from duration, score the 4 pillars, assign an honest band (4.5-9.0), and list fixes. "
                "If the audio contains only silence, background noise, or no intelligible English words, set transcript to an empty string."
            )
            if effective_text:
                prompt_parts.append(f"Browser dictation hint: {effective_text}")
        else:
            source_note = "Verbatim audio transcript" if fast_transcript else "User text response"
            prompt_parts.append(f"{source_note} to evaluate:\n{effective_text}")

        parsed, used_model = await self._run_interaction_with_fallback(
            system_instruction=system_instruction,
            prompt_text="\n\n".join(prompt_parts),
            audio_bytes=audio_bytes if pass_raw_audio else None,
            audio_mime=audio_mime if pass_raw_audio else None,
            schema_cls=SpeechEvalResult,
        )
        if fast_transcript and not parsed.transcript.strip():
            parsed.transcript = fast_transcript
        final_text = (parsed.transcript or fast_transcript or transcript_hint).strip()
        final_wc = count_real_words(final_text)
        if final_wc == 0:
            raise NoSpeechError("no_speech", "No speech detected.")
        if final_wc < 5:
            raise NoSpeechError(
                "too_short",
                "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
            )
        return {
            "model": used_model,
            "usedAudio": bool(audio_bytes),
            "analysis": _eval_to_frontend_analysis(parsed, duration_sec),
        }

    async def evaluate_roleplay_turn(
        self,
        *,
        avatar: Dict[str, Any],
        history: List[Dict[str, Any]],
        memory_notes: List[str],
        learner_profile: Optional[Dict[str, Any]] = None,
        user_text: str = "",
        duration_sec: Optional[float] = None,
        audio_bytes: Optional[bytes] = None,
        audio_mime: Optional[str] = None,
    ) -> Dict[str, Any]:
        profile = learner_profile or {}
        learner_name = str(profile.get("name") or "").strip() or "Learner"
        learner_goal = str(profile.get("goal") or "").strip() or "Fluency & Confidence"
        learner_level = str(profile.get("level") or "").strip() or "Intermediate"
        native_lang = str(profile.get("nativeLang") or "").strip()
        native_hint_rule = (
            f" Add a brief 1-sentence {native_lang} explanation inside coachTip."
            if native_lang
            else ""
        )

        sliders = avatar.get("sliders") or {}
        recent_turns = "\n".join(
            f"{learner_name if m.get('role') == 'user' else avatar.get('name', 'Partner')}: {m.get('text', '')}"
            for m in history[-8:]
        )
        mem_block = "\n".join(f"- {n}" for n in memory_notes) or "- None yet"

        system_instruction = (
            f"You are roleplaying as \"{avatar.get('name', 'Sarah')} — {avatar.get('role', 'Coach')}\".\n"
            f"Scenario: {avatar.get('scenarioPrompt', '')}\n"
            f"Personality: {avatar.get('personalityTraits', '')}\n"
            f"Sliders: Formality={sliders.get('formality', 60)}, Directness={sliders.get('directness', 75)}, "
            f"CorrectionIntensity={sliders.get('correctionIntensity', 70)}, "
            f"SpeakingSpeed={sliders.get('speakingSpeed', 1.0)}x.\n"
            f"Speaker context: {learner_name} (Level: {learner_level}; Goal: {learner_goal}). "
            "Aim for natural clarity, zero fillers, and crisp articulation.\n"
            f"{native_hint_rule}"
            "Return BOTH an authentic in-character reply (2-4 sharp sentences moving the dialogue forward) AND a "
            "calibrated coaching evaluation anchored strictly to what the user said in this turn (no empty praise)."
        )

        fast_transcript = await self._maybe_transcribe(audio_bytes, audio_mime)
        pass_raw_audio = bool(audio_bytes and not fast_transcript)
        effective_text = fast_transcript or user_text

        prompt_parts = [
            f"Persistent Partner Memory:\n{mem_block}",
            f"Recent Conversation:\n{recent_turns or '(Opening turn)'}",
            f"Turn duration (seconds): {round(duration_sec, 1) if duration_sec else 'unknown'}",
        ]
        if pass_raw_audio:
            prompt_parts.append(
                "Listen directly to the user's spoken audio turn, transcribe it accurately in `transcript`, "
                "evaluate their pacing/pronunciation/grammar/vocabulary, and reply in character."
            )
            if effective_text:
                prompt_parts.append(f"Browser dictation hint: {effective_text}")
        else:
            source_note = "User's spoken audio transcript" if fast_transcript else "User's turn text"
            prompt_parts.append(f"{source_note}:\n{effective_text}")

        parsed, used_model = await self._run_interaction_with_fallback(
            system_instruction=system_instruction,
            prompt_text="\n\n".join(prompt_parts),
            audio_bytes=audio_bytes if pass_raw_audio else None,
            audio_mime=audio_mime if pass_raw_audio else None,
            schema_cls=RoleplayEvalResult,
        )
        if fast_transcript and not parsed.transcript.strip():
            parsed.transcript = fast_transcript

        analysis = _eval_to_frontend_analysis(parsed, duration_sec)
        analysis["memoryUpdates"] = [m.strip() for m in parsed.memory_updates if m.strip()]
        return {
            "model": used_model,
            "usedAudio": bool(audio_bytes),
            "reply": parsed.reply.strip(),
            "analysis": analysis,
        }

    async def evaluate_ielts_writing(
        self,
        *,
        task_type: str,
        prompt: str,
        essay: str,
        time_spent_sec: Optional[float] = None,
        learner_profile: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        profile = learner_profile or {}
        learner_name = str(profile.get("name") or "").strip() or "the learner"
        learner_goal = str(profile.get("goal") or "").strip() or "IELTS"
        word_count = count_real_words(essay)
        if word_count < 25:
            raise NoSpeechError(
                "too_short",
                "Write at least a few full sentences (25+ words) so the examiner can score it.",
            )
        normalized_task = "task1" if task_type == "task1" else "task2"
        task_label = "Academic Writing Task 1" if normalized_task == "task1" else "Writing Task 2"
        min_words = 150 if normalized_task == "task1" else 250
        minutes = round(time_spent_sec / 60) if time_spent_sec else None

        system_instruction = (
            f"You are a certified IELTS writing examiner scoring {learner_name}'s {task_label} response "
            f"(Goal: {learner_goal}). Apply the official four IELTS band descriptors honestly in 0.5-band steps: "
            "Task Achievement/Response, Coherence & Cohesion, Lexical Resource, and Grammatical Range & Accuracy. "
            "Never inflate bands with empty praise; penalize under-length responses, memorized templates and "
            "off-topic writing. Cite exact sentences from the essay in every correction. "
            "The upgraded_essay must keep the writer's own position and examples, fix every listed error, and read "
            "like a natural band 8+ answer (clear paragraphs, varied complex sentences, precise topic vocabulary)."
        )
        prompt_text = (
            f"Task type: {task_label} (minimum {min_words} words)\n"
            f"Prompt:\n{prompt}\n\n"
            f"Word count: {word_count}\n"
            f"Time spent (minutes): {minutes if minutes else 'not recorded'}\n\n"
            f"Essay:\n{essay}"
        )
        parsed, used_model = await self._run_interaction_with_fallback(
            system_instruction=system_instruction,
            prompt_text=prompt_text,
            audio_bytes=None,
            audio_mime=None,
            schema_cls=WritingEvalResult,
        )
        criteria = parsed.criteria

        def clamp_band(value: float) -> float:
            return round(min(9.0, max(0.0, float(value))) * 2) / 2

        def band_text(value: float) -> str:
            return f"{clamp_band(value):.1f}"

        task_band = clamp_band(criteria.task_response)
        coherence_band = clamp_band(criteria.coherence)
        lexical_band = clamp_band(criteria.lexical)
        grammar_band = clamp_band(criteria.grammar)
        overall_band = clamp_band(parsed.overall_band)
        return {
            "model": used_model,
            "analysis": {
                "band": band_text(overall_band),
                "overallBand": overall_band,
                "wordCount": word_count,
                "criteria": {
                    "taskResponse": {"band": band_text(task_band), "score": round(task_band * 10)},
                    "coherence": {"band": band_text(coherence_band), "score": round(coherence_band * 10)},
                    "lexical": {"band": band_text(lexical_band), "score": round(lexical_band * 10)},
                    "grammar": {"band": band_text(grammar_band), "score": round(grammar_band * 10)},
                },
                "scores": {"overall": round(overall_band * 10)},
                "pillars": None,
                "summary": parsed.summary.strip(),
                "strengths": [s.strip() for s in parsed.strengths if s.strip()][:3],
                "improvements": [s.strip() for s in parsed.improvements if s.strip()][:4],
                "corrections": [c.model_dump() for c in parsed.corrections[:5]],
                "upgradedEssay": parsed.upgraded_essay.strip(),
            },
        }

    async def generate_reading_passage(
        self,
        *,
        difficulty: str = "medium",
        topic: str = "",
        learner_profile: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        profile = learner_profile or {}
        learner_goal = str(profile.get("goal") or "").strip() or "IELTS"
        normalized_difficulty = difficulty if difficulty in {"easy", "medium", "hard"} else "medium"
        topic_line = f"Topic focus requested by the learner: {topic}" if topic else "Choose any exam-appropriate academic or general topic."

        system_instruction = (
            f"You are a certified IELTS reading item writer creating an original practice passage for a learner "
            f"(Goal: {learner_goal}). Difficulty: {normalized_difficulty}. Write an original passage (never copy "
            "published exam texts or copyrighted articles) of 280-420 words in 3-5 short paragraphs. Then write exactly "
            "6 questions in passage order: mix 'mcq' (4 options), 'tfng' (options must be exactly ['True', 'False', 'Not Given']) "
            "and at most two 'short' answer questions whose answers are 1-3 words taken from the passage. Every answer must be "
            "unambiguously supported by a specific sentence in the passage, and every explanation must cite that evidence. "
            "For mcq questions the answer field must match one of the options exactly."
        )
        prompt_text = f"Difficulty: {normalized_difficulty}\n{topic_line}\nCreate the passage and questions now."
        parsed, used_model = await self._run_interaction_with_fallback(
            system_instruction=system_instruction,
            prompt_text=prompt_text,
            audio_bytes=None,
            audio_mime=None,
            schema_cls=ReadingPassageResult,
        )

        passage_text = parsed.passage.strip()
        if count_real_words(passage_text) < 150:
            raise RuntimeError("Gemini returned a reading passage that was too short.")

        questions = []
        for item in parsed.questions[:8]:
            qtype = item.type.strip().lower()
            options = [o.strip() for o in item.options if o.strip()]
            answer = item.answer.strip()
            if qtype == "tfng":
                qtype = "tfng"
                options = ["True", "False", "Not Given"]
                match = next((o for o in options if o.lower() == answer.lower()), None)
                if match is None:
                    continue
                answer = match
            elif qtype == "mcq":
                match = next((o for o in options if o.lower() == answer.lower()), None)
                if len(options) < 2 or match is None:
                    continue
                answer = match
            elif qtype == "short":
                options = []
                if not answer:
                    continue
            else:
                continue
            questions.append(
                {
                    "id": len(questions) + 1,
                    "type": qtype,
                    "prompt": item.prompt.strip(),
                    "options": options,
                    "answer": answer,
                    "explanation": item.explanation.strip(),
                }
            )
        if len(questions) < 3:
            raise RuntimeError("Gemini returned too few valid reading questions.")

        return {
            "model": used_model,
            "passage": {
                "title": parsed.title.strip(),
                "text": passage_text,
                "difficulty": normalized_difficulty,
                "wordCount": count_real_words(passage_text),
                "questions": questions,
            },
        }

    async def generate_speaking_model_answer(
        self,
        *,
        part: int,
        question: str,
        cue: str = "",
        learner_profile: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        profile = learner_profile or {}
        learner_goal = str(profile.get("goal") or "").strip() or "IELTS"
        normalized_part = part if part in {1, 2, 3} else 2
        part_label = {1: "Part 1 (short personal questions)", 2: "Part 2 (2-minute cue card)", 3: "Part 3 (abstract discussion)"}[normalized_part]
        word_range = "120-200 words" if normalized_part == 2 else "50-90 words"

        system_instruction = (
            f"You are a certified IELTS speaking examiner and coach writing a model answer for a learner "
            f"(Goal: {learner_goal}). Produce a natural, first-person Band 8+ spoken answer for the given {part_label} "
            f"question in {word_range}. It must sound spoken rather than written: clear signposting, one or two natural "
            "idioms, varied sentence length, and specific concrete detail instead of generic filler. Then list up to 4 "
            "high-value phrases actually used in the answer with plain meanings and fresh examples, and up to 3 concrete "
            "delivery tips for this answer."
        )
        prompt_text = f"Exam part: {part_label}\nQuestion: {question}"
        if cue.strip():
            prompt_text += f"\nCue points: {cue.strip()}"
        parsed, used_model = await self._run_interaction_with_fallback(
            system_instruction=system_instruction,
            prompt_text=prompt_text,
            audio_bytes=None,
            audio_mime=None,
            schema_cls=SpeakingModelAnswerResult,
        )
        answer = parsed.answer.strip()
        if count_real_words(answer) < 30:
            raise RuntimeError("Gemini returned a model answer that was too short.")
        return {
            "model": used_model,
            "answer": {
                "part": normalized_part,
                "question": question.strip(),
                "band9Answer": answer,
                "vocabulary": [
                    {"phrase": v.phrase.strip(), "meaning": v.meaning.strip(), "example": v.example.strip()}
                    for v in parsed.vocabulary[:4]
                    if v.phrase.strip()
                ],
                "deliveryTips": [t.strip() for t in parsed.delivery_tips[:3] if t.strip()],
            },
        }

    async def evaluate_drill(
        self,
        *,
        intended_text: str,
        audio_bytes: bytes,
        audio_mime: str,
        heard_hint: str = "",
    ) -> Dict[str, Any]:
        system_instruction = (
            "You are an English pronunciation & articulation coach evaluating a native Hindi speaker reading a target "
            "phrase aloud. Focus on phoneme clarity (V vs W, TH vs D/T, final consonant clusters, word stress, and "
            "pacing). Never fail valid clear Indian English pronunciation, and be specific about dropped or slurred words."
        )
        fast_transcript = await self._maybe_transcribe(audio_bytes, audio_mime)
        pass_raw_audio = not fast_transcript

        if pass_raw_audio:
            prompt = (
                f"Target phrase:\n\"{intended_text}\"\n\n"
                "Listen to the attached audio recording, transcribe what was spoken in `heard_transcript`, "
                "score pronunciation clarity (`accuracy` 0-100), list `unclear_words`, and give 1-3 concrete tips "
                "including physical mouth/tongue/lip placement (e.g., tongue between teeth for /θ/, top teeth on bottom lip for /v/)."
            )
            if heard_hint:
                prompt += f"\n\nBrowser dictation hint: {heard_hint}"
        else:
            prompt = (
                f"Target phrase:\n\"{intended_text}\"\n\n"
                f"Verbatim audio transcript heard:\n\"{fast_transcript}\"\n\n"
                "Compare the transcript against the target phrase, score clarity (`accuracy` 0-100), list any "
                "`unclear_words` that were dropped or substituted, and provide 1-3 concrete articulation tips "
                "with physical mouth/tongue/lip placement (e.g., /v/ vs /w/, /θ/ vs /t/, final consonant release)."
            )

        parsed, used_model = await self._run_interaction_with_fallback(
            system_instruction=system_instruction,
            prompt_text=prompt,
            audio_bytes=audio_bytes if pass_raw_audio else None,
            audio_mime=audio_mime if pass_raw_audio else None,
            schema_cls=DrillEvalResult,
        )
        if fast_transcript and not parsed.heard_transcript.strip():
            parsed.heard_transcript = fast_transcript
        return {
            "model": used_model,
            "usedAudio": True,
            "heardTranscript": parsed.heard_transcript.strip(),
            "accuracy": parsed.accuracy,
            "pronunciationNotes": parsed.pronunciation_notes.strip(),
            "unclearWords": [w.strip() for w in parsed.unclear_words if w.strip()],
            "tips": [t.model_dump() for t in parsed.tips[:3]],
        }
