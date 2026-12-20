"""Unified FastAPI server for Verbo AI (Web PWA + Capacitor Mobile API + RevenueCat + Supabase)."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone
import hmac
import html
import json
import os
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from pydantic import BaseModel, Field
import uvicorn

from backend.gemini_service import (
    GeminiAudioCoachService,
    GeminiConfigError,
    NoSpeechError,
    count_real_words,
    get_api_key,
    normalize_audio_mime,
)
from backend.quota_service import QuotaExceededError, QuotaGuardService
from backend.schemas import TtsRequest
from backend.supabase_service import SupabaseAuthError, SupabaseSyncService
from backend.tts_service import ALLOWED_VOICES, TtsCacheService

ROOT_DIR = Path(__file__).resolve().parent
load_dotenv(ROOT_DIR / ".env")
DATA_DIR = Path(os.getenv("VERBO_DATA_DIR") or os.getenv("STIMULER_DATA_DIR") or ROOT_DIR)
DATA_DIR.mkdir(parents=True, exist_ok=True)

PUBLIC_FILES = {
    "index.html": "text/html; charset=utf-8",
    "styles.css": "text/css; charset=utf-8",
    "config.js": "application/javascript; charset=utf-8",
    "home.js": "application/javascript; charset=utf-8",
    "onboarding.js": "application/javascript; charset=utf-8",
    "app.js": "application/javascript; charset=utf-8",
    "engine.js": "application/javascript; charset=utf-8",
    "avatars.js": "application/javascript; charset=utf-8",
    "plan.js": "application/javascript; charset=utf-8",
    "wordbank.js": "application/javascript; charset=utf-8",
    "call.js": "application/javascript; charset=utf-8",
    "writing.js": "application/javascript; charset=utf-8",
    "reading.js": "application/javascript; charset=utf-8",
    "exam.js": "application/javascript; charset=utf-8",
    "phone.html": "text/html; charset=utf-8",
    "privacy.html": "text/html; charset=utf-8",
    "terms.html": "text/html; charset=utf-8",
    "manifest.webmanifest": "application/manifest+json; charset=utf-8",
    "sw.js": "application/javascript; charset=utf-8",
    "icon.svg": "image/svg+xml",
    "icon-192.png": "image/png",
    "icon-512.png": "image/png",
}

DEFAULT_CORS_ORIGINS = [
    "capacitor://localhost",
    "ionic://localhost",
    "https://localhost",
    "http://localhost",
    "http://localhost:3456",
    "http://127.0.0.1:3456",
]

SUBSCRIPTION_PLANS = [
    {
        "id": "verbo_pro_monthly",
        "name": "Verbo AI Pro Monthly",
        "priceDisplay": "₹199 / mo ($6.99)",
        "period": "monthly",
        "trialDays": 7,
        "dailyAiLimit": 200,
    },
    {
        "id": "verbo_pro_annual",
        "name": "Verbo AI Pro Annual",
        "priceDisplay": "₹1,499 / yr ($49.99)",
        "period": "annual",
        "badge": "Save 37%",
        "trialDays": 7,
        "dailyAiLimit": 200,
    },
]

STARTER_GREETINGS_WARMUP = (
    (
        "Hey there, I'm Sarah, your speaking coach. Let's sharpen your clarity today. In 45 seconds, tell me about a complex project or decision you handled recently—lead with the outcome first, and keep your fillers at zero.",
        "en-US-AvaNeural",
        1.0,
    ),
    (
        "Hi there, I'm Alex, and I'll be running your mock interview today. To kick things off, tell me about yourself and one achievement you're proud of in 60 seconds.",
        "en-US-AndrewNeural",
        1.0,
    ),
    (
        "Hello, lovely to catch up. We have a tight deadline coming up next week—walk me through your plan so far and highlight any blockers early.",
        "en-GB-SoniaNeural",
        1.0,
    ),
    (
        "Good to see you! Today let's warm up with an IELTS-style question: Tell me about a skill you learned recently and why it became useful in your daily life.",
        "en-IN-NeerjaNeural",
        0.95,
    ),
    (
        "Hey! Good to catch up today. How has your week been going—anything fun planned for the weekend, or have you been super busy?",
        "en-IN-PrabhatNeural",
        1.0,
    ),
)


async def _prewarm_starter_greetings() -> None:
    """Warm starter partner greetings in the background so first Speak taps play instantly."""
    for text, voice, rate in STARTER_GREETINGS_WARMUP:
        try:
            await tts_service.synthesize(text=text, voice=voice, rate=rate)
        except Exception:
            pass
        await asyncio.sleep(0.4)


def _gemini_tts_enabled() -> bool:
    return (os.getenv("GEMINI_TTS_ENABLED") or "").strip().lower() in {"1", "true", "yes", "on"}


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    warm_task = None
    if not os.getenv("PYTEST_CURRENT_TEST"):
        warm_task = asyncio.create_task(_prewarm_starter_greetings())
    try:
        yield
    finally:
        if warm_task and not warm_task.done():
            warm_task.cancel()


app = FastAPI(title="Verbo AI API", version="3.2.0-store", lifespan=_lifespan)

_raw_origins = (os.getenv("ALLOWED_ORIGINS") or "").strip()
_cors_origins = [o.strip() for o in _raw_origins.split(",") if o.strip()] if _raw_origins else DEFAULT_CORS_ORIGINS

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS", "HEAD"],
    allow_headers=["Authorization", "Content-Type", "X-Client-Id"],
)

tts_service = TtsCacheService(
    cache_dir=DATA_DIR / ".tts_cache",
    gemini_api_key=get_api_key() if _gemini_tts_enabled() else None,
)
gemini_service = GeminiAudioCoachService()
quota_service = QuotaGuardService(db_path=DATA_DIR / ".stimuler_quota.db")
supabase_service = SupabaseSyncService()


class CloudSyncPayload(BaseModel):
    sessions: List[Dict[str, Any]] = Field(default_factory=list)
    sharedMemory: List[str] = Field(default_factory=list)
    avatarMemories: Dict[str, List[str]] = Field(default_factory=dict)


class EmailOtpRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    redirectTo: Optional[str] = Field(default=None, max_length=300)


class EmailOtpVerifyRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    token: str = Field(..., min_length=4, max_length=12)


def _rewarded_ads_enabled() -> bool:
    return (os.getenv("REWARDED_ADS_ENABLED") or "").strip().lower() in {"1", "true", "yes", "on"}


def _support_email() -> str:
    return (os.getenv("SUPPORT_EMAIL") or "ss672972@gmail.com").strip() or "ss672972@gmail.com"


def _security_headers() -> dict[str, str]:
    return {
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
    }


def _parse_json_field(raw: Optional[str], default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid JSON field: {exc.msg}") from exc


def _extract_client_ip(request: Request) -> str:
    xff = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    if xff:
        return xff
    if request.client and request.client.host:
        return request.client.host
    return "127.0.0.1"


def _extract_bearer_token(request: Request) -> str:
    auth = (request.headers.get("authorization") or "").strip()
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return ""


async def _resolve_subject(
    request: Request,
) -> Tuple[str, str, bool, Optional[Dict[str, Any]], str]:
    ip = _extract_client_ip(request)
    token = _extract_bearer_token(request)
    if token and supabase_service.is_configured():
        try:
            user = await supabase_service.verify_user(token)
            return f"user:{user['id']}", ip, True, user, token
        except SupabaseAuthError:
            pass
    return f"anon:{ip}", ip, False, None, ""


async def _run_guarded_ai(
    request: Request,
    work_fn: Callable[[], Awaitable[Dict[str, Any]]],
) -> JSONResponse:
    if not gemini_service.is_configured():
        return JSONResponse(
            status_code=503,
            content={"error": "GEMINI_API_KEY_MISSING", "detail": "GEMINI_API_KEY is not configured on the server."},
            headers=_security_headers(),
        )

    subject_key, ip_key, is_auth, _user, _token = await _resolve_subject(request)
    try:
        quota_status = await quota_service.consume(subject_key, ip_key, is_auth)
    except QuotaExceededError as exc:
        return JSONResponse(
            status_code=429,
            content={"error": exc.code, "detail": str(exc), "quota": exc.status},
            headers=_security_headers(),
        )

    try:
        result = await work_fn()
    except GeminiConfigError as exc:
        await quota_service.refund(subject_key)
        return JSONResponse(
            status_code=503,
            content={"error": "GEMINI_API_KEY_MISSING", "detail": str(exc)},
            headers=_security_headers(),
        )
    except NoSpeechError as exc:
        await quota_service.refund(subject_key)
        return JSONResponse(
            status_code=400,
            content={"error": exc.code, "message": exc.message},
            headers=_security_headers(),
        )
    except ValueError as exc:
        await quota_service.refund(subject_key)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        await quota_service.refund(subject_key)
        raise HTTPException(status_code=502, detail=f"Gemini evaluation failed: {exc}") from exc

    result["quota"] = quota_status
    return JSONResponse(content=result, headers=_security_headers())


@app.get("/api/health")
@app.head("/api/health")
async def health(request: Request) -> JSONResponse:
    subject_key, _ip, is_auth, user, _token = await _resolve_subject(request)
    quota_status = await quota_service.get_status(subject_key, is_auth)
    return JSONResponse(
        content={
            "ok": True,
            "backend": "fastapi",
            "tts": "gemini-tts" if tts_service.has_gemini_tts() else "edge-tts",
            "voices": list(ALLOWED_VOICES),
            "aiConfigured": gemini_service.is_configured(),
            "model": gemini_service.current_model(),
            "supabase": supabase_service.public_config(),
            "user": user,
            "quota": quota_status,
            "billing": {
                "provider": "revenuecat",
                "appleKeyConfigured": bool((os.getenv("REVENUECAT_APPLE_API_KEY") or "").strip()),
                "googleKeyConfigured": bool((os.getenv("REVENUECAT_GOOGLE_API_KEY") or "").strip()),
                "rewardAdsEnabled": _rewarded_ads_enabled(),
            },
        },
        headers=_security_headers(),
    )


@app.get("/api/quota")
async def get_quota(request: Request) -> JSONResponse:
    subject_key, _ip, is_auth, user, _token = await _resolve_subject(request)
    quota_status = await quota_service.get_status(subject_key, is_auth)
    return JSONResponse(
        content={"quota": quota_status, "user": user},
        headers=_security_headers(),
    )


@app.post("/api/quota/reward-ad")
async def claim_reward_ad(request: Request) -> JSONResponse:
    if not _rewarded_ads_enabled():
        return JSONResponse(
            status_code=503,
            content={
                "error": "REWARDED_ADS_NOT_CONFIGURED",
                "detail": "Rewarded video ads are not enabled on this server yet.",
            },
            headers=_security_headers(),
        )
    subject_key, _ip, is_auth, _user, _token = await _resolve_subject(request)
    try:
        quota_status = await quota_service.grant_ad_reward(subject_key, is_auth, bonus=2)
    except QuotaExceededError as exc:
        return JSONResponse(
            status_code=429,
            content={"error": exc.code, "detail": str(exc), "quota": exc.status},
            headers=_security_headers(),
        )
    return JSONResponse(
        content={"ok": True, "bonusTurns": 2, "quota": quota_status},
        headers=_security_headers(),
    )


@app.get("/api/subscription")
async def get_subscription(request: Request) -> JSONResponse:
    subject_key, _ip, is_auth, user, _token = await _resolve_subject(request)
    sub = await quota_service.get_subscription(subject_key)
    quota_status = await quota_service.get_status(subject_key, is_auth)
    return JSONResponse(
        content={
            "subscription": sub,
            "quota": quota_status,
            "user": user,
            "plans": SUBSCRIPTION_PLANS,
            "revenuecat": {
                "appleApiKey": (os.getenv("REVENUECAT_APPLE_API_KEY") or "").strip() or None,
                "googleApiKey": (os.getenv("REVENUECAT_GOOGLE_API_KEY") or "").strip() or None,
            },
        },
        headers=_security_headers(),
    )


@app.post("/api/webhooks/revenuecat")
async def revenuecat_webhook(request: Request) -> JSONResponse:
    secret = (os.getenv("REVENUECAT_WEBHOOK_SECRET") or "").strip()
    if secret:
        auth_header = (request.headers.get("authorization") or "").strip()
        expected_bearer = f"Bearer {secret}"
        if not (
            hmac.compare_digest(auth_header, secret)
            or hmac.compare_digest(auth_header, expected_bearer)
        ):
            raise HTTPException(status_code=401, detail="Invalid RevenueCat webhook authorization.")

    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid webhook JSON payload.") from exc

    event = payload.get("event") if isinstance(payload, dict) else None
    if not isinstance(event, dict):
        raise HTTPException(status_code=400, detail="Missing RevenueCat event object.")

    app_user_id = str(event.get("app_user_id") or "").strip()
    event_type = str(event.get("type") or "").upper()
    product_id = event.get("product_id")
    store = event.get("store")
    event_id = str(event.get("id") or f"rc-{int(datetime.now(timezone.utc).timestamp() * 1000)}")

    if not app_user_id:
        raise HTTPException(status_code=400, detail="Missing event.app_user_id.")

    subject_key = app_user_id if app_user_id.startswith(("user:", "anon:")) else f"user:{app_user_id}"

    expires_at: Optional[str] = None
    exp_ms = event.get("expiration_at_ms")
    if isinstance(exp_ms, (int, float)) and exp_ms > 0:
        expires_at = datetime.fromtimestamp(exp_ms / 1000.0, tz=timezone.utc).isoformat()

    activate_events = {
        "INITIAL_PURCHASE",
        "RENEWAL",
        "UNCANCELLATION",
        "NON_RENEWING_PURCHASE",
        "PRODUCT_CHANGE",
    }
    deactivate_events = {"EXPIRATION", "REFUND", "REVOKE"}

    updated = None
    if event_type in activate_events:
        updated = await quota_service.set_subscription(
            subject_key, "pro", product_id=product_id, expires_at=expires_at
        )
    elif event_type in deactivate_events:
        updated = await quota_service.set_subscription(
            subject_key, "free", product_id=product_id, expires_at=expires_at
        )

    await supabase_service.record_subscription_event(
        event_id=event_id,
        user_id=app_user_id,
        event_type=event_type,
        product_id=product_id,
        store=store,
        payload=event,
    )

    return JSONResponse(
        content={
            "ok": True,
            "eventType": event_type,
            "subject": subject_key,
            "subscription": updated,
        },
        headers=_security_headers(),
    )


@app.post("/api/auth/email/otp")
async def send_email_otp(payload: EmailOtpRequest) -> JSONResponse:
    if not supabase_service.is_configured():
        return JSONResponse(
            status_code=503,
            content={"error": "SUPABASE_NOT_CONFIGURED", "detail": "Email Sign-In is unavailable in preview mode."},
            headers=_security_headers(),
        )
    clean_redirect = (payload.redirectTo or "").strip()
    allowed_redirect_prefixes = (
        "http://127.0.0.1:",
        "http://localhost:",
        "com.verboai.app://",
        *[origin.rstrip("/") for origin in _cors_origins],
    )
    if clean_redirect and not clean_redirect.startswith(allowed_redirect_prefixes):
        clean_redirect = ""
    try:
        if clean_redirect:
            data = await supabase_service.send_email_otp(payload.email, redirect_to=clean_redirect)
        else:
            data = await supabase_service.send_email_otp(payload.email)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return JSONResponse(content=data, headers=_security_headers())


@app.post("/api/auth/email/verify")
async def verify_email_otp(payload: EmailOtpVerifyRequest) -> JSONResponse:
    if not supabase_service.is_configured():
        return JSONResponse(
            status_code=503,
            content={"error": "SUPABASE_NOT_CONFIGURED", "detail": "Email Sign-In is unavailable in preview mode."},
            headers=_security_headers(),
        )
    try:
        data = await supabase_service.verify_email_otp(payload.email, payload.token)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    return JSONResponse(content=data, headers=_security_headers())


@app.get("/api/sync/state")
async def pull_cloud_state(request: Request) -> JSONResponse:
    if not supabase_service.is_configured():
        return JSONResponse(content={"cloudEnabled": False}, headers=_security_headers())
    token = _extract_bearer_token(request)
    try:
        user = await supabase_service.verify_user(token)
        data = await supabase_service.fetch_cloud_state(user, token)
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Cloud sync pull failed: {exc}") from exc
    return JSONResponse(content=data, headers=_security_headers())


@app.post("/api/sync/state")
async def push_cloud_state(request: Request, payload: CloudSyncPayload) -> JSONResponse:
    if not supabase_service.is_configured():
        return JSONResponse(content={"cloudEnabled": False}, headers=_security_headers())
    token = _extract_bearer_token(request)
    try:
        user = await supabase_service.verify_user(token)
        data = await supabase_service.push_cloud_state(
            user,
            token,
            sessions=payload.sessions,
            shared_memory=payload.sharedMemory,
            avatar_memories=payload.avatarMemories,
        )
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Cloud sync push failed: {exc}") from exc
    return JSONResponse(content=data, headers=_security_headers())


@app.delete("/api/account")
async def delete_account(request: Request) -> JSONResponse:
    if not supabase_service.is_configured():
        raise HTTPException(status_code=400, detail="Cloud account deletion requires Supabase configuration.")
    token = _extract_bearer_token(request)
    try:
        user = await supabase_service.verify_user(token)
        result = await supabase_service.delete_user_account(user, token)
        await quota_service.clear_subject(f"user:{user['id']}")
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Account deletion failed: {exc}") from exc
    return JSONResponse(content=result, headers=_security_headers())


@app.post("/api/tts")
async def synthesize_tts(payload: TtsRequest) -> Response:
    clean_text = payload.text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail='Missing required non-empty "text" field.')

    try:
        mp3_bytes, cache_status = await tts_service.synthesize(
            text=clean_text,
            voice=payload.voice,
            rate=payload.rate,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Neural TTS generation failed: {exc}") from exc

    headers = {
        **_security_headers(),
        "X-TTS-Cache": cache_status,
    }
    media_type = "audio/wav" if mp3_bytes[:4] == b"RIFF" else "audio/mpeg"
    return Response(content=mp3_bytes, media_type=media_type, headers=headers)


@app.post("/api/evaluate")
async def evaluate_speech(
    request: Request,
    topic: str = Form("60-second impromptu speaking response"),
    transcript: str = Form(""),
    duration_sec: Optional[float] = Form(None),
    memory_json: str = Form("[]"),
    learner_profile_json: str = Form("{}"),
    audio: Optional[UploadFile] = File(None),
) -> JSONResponse:
    memory_notes = _parse_json_field(memory_json, [])
    learner_profile = _parse_json_field(learner_profile_json, {})
    if not isinstance(memory_notes, list) or not isinstance(learner_profile, dict):
        raise HTTPException(status_code=400, detail="memory_json must be an array and learner_profile_json must be an object.")

    audio_bytes: Optional[bytes] = None
    audio_mime: Optional[str] = None
    if audio is not None:
        audio_bytes = await audio.read()
        if audio_bytes:
            try:
                audio_mime = normalize_audio_mime(audio.content_type, audio.filename)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not audio_bytes and not transcript.strip():
        return JSONResponse(
            status_code=400,
            content={"error": "no_speech", "message": "No speech detected."},
            headers=_security_headers(),
        )

    if not audio_bytes and transcript.strip():
        wc = count_real_words(transcript)
        if wc == 0:
            return JSONResponse(
                status_code=400,
                content={"error": "no_speech", "message": "No speech detected."},
                headers=_security_headers(),
            )
        if wc < 5:
            return JSONResponse(
                status_code=400,
                content={
                    "error": "too_short",
                    "message": "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
                },
                headers=_security_headers(),
            )

    return await _run_guarded_ai(
        request,
        lambda: gemini_service.evaluate_speech(
            topic=topic,
            transcript_hint=transcript.strip(),
            duration_sec=duration_sec,
            memory_notes=[str(m) for m in memory_notes],
            learner_profile=learner_profile,
            audio_bytes=audio_bytes if audio_bytes else None,
            audio_mime=audio_mime,
        ),
    )


@app.post("/api/roleplay")
async def roleplay_turn(
    request: Request,
    avatar_json: str = Form("{}"),
    history_json: str = Form("[]"),
    memory_json: str = Form("[]"),
    learner_profile_json: str = Form("{}"),
    user_text: str = Form(""),
    duration_sec: Optional[float] = Form(None),
    audio: Optional[UploadFile] = File(None),
) -> JSONResponse:
    avatar = _parse_json_field(avatar_json, {})
    history = _parse_json_field(history_json, [])
    memory_notes = _parse_json_field(memory_json, [])
    learner_profile = _parse_json_field(learner_profile_json, {})

    if not isinstance(avatar, dict) or not isinstance(history, list) or not isinstance(memory_notes, list) or not isinstance(learner_profile, dict):
        raise HTTPException(status_code=400, detail="avatar_json/learner_profile_json must be objects; history_json/memory_json must be arrays.")

    audio_bytes: Optional[bytes] = None
    audio_mime: Optional[str] = None
    if audio is not None:
        audio_bytes = await audio.read()
        if audio_bytes:
            try:
                audio_mime = normalize_audio_mime(audio.content_type, audio.filename)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not audio_bytes and not user_text.strip():
        raise HTTPException(status_code=400, detail="Provide either user_text or an audio recording.")

    return await _run_guarded_ai(
        request,
        lambda: gemini_service.evaluate_roleplay_turn(
            avatar=avatar,
            history=history,
            memory_notes=[str(m) for m in memory_notes],
            learner_profile=learner_profile,
            user_text=user_text.strip(),
            duration_sec=duration_sec,
            audio_bytes=audio_bytes if audio_bytes else None,
            audio_mime=audio_mime,
        ),
    )


@app.post("/api/ielts-writing")
async def evaluate_ielts_writing(request: Request) -> JSONResponse:
    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON body.") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Request body must be a JSON object.")

    task_type = str(payload.get("task_type") or "task2").strip().lower()
    if task_type not in {"task1", "task2"}:
        raise HTTPException(status_code=400, detail="task_type must be 'task1' or 'task2'.")

    prompt = str(payload.get("prompt") or "").strip()
    essay = str(payload.get("essay") or "").strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="Missing writing prompt.")
    if not essay:
        raise HTTPException(status_code=400, detail="Write your essay before submitting.")
    if len(essay) > 12000:
        raise HTTPException(status_code=400, detail="Essay is too long (12,000 character limit).")
    if count_real_words(essay) < 25:
        raise HTTPException(status_code=400, detail="Write at least a few full sentences (25+ words) so the examiner can score it.")

    raw_time = payload.get("time_spent_sec")
    try:
        time_spent_sec = float(raw_time) if raw_time is not None else None
    except (TypeError, ValueError):
        time_spent_sec = None

    learner_profile = payload.get("learner_profile")
    if not isinstance(learner_profile, dict):
        learner_profile = {}

    return await _run_guarded_ai(
        request,
        lambda: gemini_service.evaluate_ielts_writing(
            task_type=task_type,
            prompt=prompt,
            essay=essay,
            time_spent_sec=time_spent_sec,
            learner_profile=learner_profile,
        ),
    )


@app.post("/api/ielts-reading")
async def generate_ielts_reading(request: Request) -> JSONResponse:
    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON body.") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Request body must be a JSON object.")

    difficulty = str(payload.get("difficulty") or "medium").strip().lower()
    if difficulty not in {"easy", "medium", "hard"}:
        raise HTTPException(status_code=400, detail="difficulty must be 'easy', 'medium' or 'hard'.")

    topic = str(payload.get("topic") or "").strip()
    if len(topic) > 120:
        raise HTTPException(status_code=400, detail="Topic is too long (120 character limit).")

    learner_profile = payload.get("learner_profile")
    if not isinstance(learner_profile, dict):
        learner_profile = {}

    return await _run_guarded_ai(
        request,
        lambda: gemini_service.generate_reading_passage(
            difficulty=difficulty,
            topic=topic,
            learner_profile=learner_profile,
        ),
    )


@app.post("/api/speaking-exam/model-answer")
async def generate_speaking_model_answer(request: Request) -> JSONResponse:
    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON body.") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Request body must be a JSON object.")

    try:
        part = int(payload.get("part") or 2)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail="part must be 1, 2 or 3.") from exc
    if part not in {1, 2, 3}:
        raise HTTPException(status_code=400, detail="part must be 1, 2 or 3.")

    question = str(payload.get("question") or "").strip()
    cue = str(payload.get("cue") or "").strip()
    if not question:
        raise HTTPException(status_code=400, detail="Missing speaking question.")
    if len(question) > 600 or len(cue) > 600:
        raise HTTPException(status_code=400, detail="Question or cue is too long (600 character limit).")

    learner_profile = payload.get("learner_profile")
    if not isinstance(learner_profile, dict):
        learner_profile = {}

    return await _run_guarded_ai(
        request,
        lambda: gemini_service.generate_speaking_model_answer(
            part=part,
            question=question,
            cue=cue,
            learner_profile=learner_profile,
        ),
    )


@app.post("/api/drill")
async def evaluate_drill(
    request: Request,
    intended_text: str = Form(...),
    heard_hint: str = Form(""),
    audio: UploadFile = File(...),
) -> JSONResponse:
    clean_intended = intended_text.strip()
    if not clean_intended:
        raise HTTPException(status_code=400, detail="Missing target phrase (intended_text).")

    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded drill audio is empty.")

    try:
        audio_mime = normalize_audio_mime(audio.content_type, audio.filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return await _run_guarded_ai(
        request,
        lambda: gemini_service.evaluate_drill(
            intended_text=clean_intended,
            audio_bytes=audio_bytes,
            audio_mime=audio_mime,
            heard_hint=heard_hint.strip(),
        ),
    )


def _legal_page(title: str, body_html: str) -> HTMLResponse:
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{title} — Verbo AI</title>
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px 16px; line-height: 1.6; }}
    main {{ max-width: 720px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; }}
    h1 {{ margin-top: 0; font-size: 24px; }}
    h2 {{ font-size: 17px; margin-top: 22px; }}
    a {{ color: #0d9488; }}
  </style>
</head>
<body>
  <main>
    <p><a href="/">← Back to Verbo AI</a></p>
    <h1>{title}</h1>
    {body_html}
  </main>
</body>
</html>"""
    return HTMLResponse(content=html, headers=_security_headers())


@app.get("/privacy")
async def privacy_policy() -> HTMLResponse:
    email_safe = html.escape(_support_email())
    return _legal_page(
        "Privacy Policy",
        f"""
        <p><strong>Effective Date:</strong> December 9, 2026</p>
        <p>Verbo AI is operated by Sachin Sharma (Jaipur, India). This Privacy Policy explains how we handle your voice recordings, practice history, and account data.</p>
        <h2>1. Voice &amp; Speech Processing</h2>
        <p>When you record speech in 60s Check, Speak Roleplay, or Accent Lab, audio is sent over encrypted HTTPS to our backend solely to transcribe and evaluate your speaking clarity, pacing, and grammar. Audio clips are processed ephemerally and are not retained on our server after evaluation.</p>
        <h2>2. Account &amp; Progress Data</h2>
        <p>If you use the app without signing in, your practice history and partner memory stay saved privately on your device. If you sign in with Google, Apple, or Email, your practice scores and memory notes sync securely to your cloud profile.</p>
        <h2>3. Subscriptions &amp; Billing</h2>
        <p>Mobile subscriptions are processed securely by Google Play Billing or the Apple App Store. We never receive or store your credit card details.</p>
        <h2>4. Account &amp; Data Deletion</h2>
        <p>You can reset local data or permanently delete your cloud account and synced history anytime inside <strong>Settings → Delete Account</strong>, or by emailing <a href="mailto:{email_safe}">{email_safe}</a>.</p>
        """,
    )


@app.get("/terms")
async def terms_of_service() -> HTMLResponse:
    email_safe = html.escape(_support_email())
    return _legal_page(
        "Terms of Use",
        f"""
        <p><strong>Effective Date:</strong> December 9, 2026</p>
        <h2>1. Service Description</h2>
        <p>Verbo AI provides automated English speaking, listening, and pronunciation coaching tools for educational practice.</p>
        <h2>2. Subscriptions &amp; Auto-Renewal</h2>
        <p>Verbo AI Pro subscriptions (Monthly or Annual) renew automatically unless canceled at least 24 hours before the end of the current billing period through your Google Play or Apple App Store account settings.</p>
        <h2>3. Acceptable Use</h2>
        <p>You agree not to abuse, scrape, or automate requests against our AI coaching endpoints. Daily fair-use limits apply to protect service reliability.</p>
        <h2>4. Contact</h2>
        <p>For billing or support questions, contact <a href="mailto:{email_safe}">{email_safe}</a>.</p>
        """,
    )


@app.get("/phone")
async def phone_preview(request: Request) -> HTMLResponse:
    fresh_flag = "1" if request.query_params.get("fresh") == "1" else "0"
    iframe_src = "/?fresh=1" if fresh_flag == "1" else "/"
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verbo AI — Phone Preview</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      min-height: 100vh;
      background: #0f172a;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 12px;
      gap: 10px;
    }}
    .preview-bar {{
      width: min(390px, 100%);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 13px;
      color: #cbd5e1;
    }}
    .preview-actions {{
      display: flex;
      align-items: center;
      gap: 6px;
    }}
    .preview-bar a,
    .preview-bar button {{
      color: #93c5fd;
      text-decoration: none;
      font-weight: 600;
      font-size: 12px;
      padding: 4px 10px;
      border: 1px solid #334155;
      border-radius: 999px;
      background: #1e293b;
      cursor: pointer;
    }}
    .phone-frame {{
      width: 390px;
      height: min(844px, calc(100vh - 64px));
      border-radius: 34px;
      border: 8px solid #1e293b;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      overflow: hidden;
      background: #f6f5f1;
    }}
    iframe {{
      width: 100%;
      height: 100%;
      border: none;
      display: block;
    }}
  </style>
</head>
<body>
  <div class="preview-bar">
    <span>📱 Verbo AI (390px)</span>
    <div class="preview-actions">
      <button id="freshResetBtn" type="button" title="Reset storage to preview Day-0 first download">↻ Fresh Install</button>
      <a href="/">Desktop View</a>
    </div>
  </div>
  <div class="phone-frame">
    <iframe id="phoneFrame" title="Verbo AI Mobile View" allow="microphone"></iframe>
  </div>
  <script>
    (function () {{
      const hashStr = String(window.location.hash || '').replace(/^#/, '');
      const hashParams = new URLSearchParams(hashStr);
      const searchParams = new URLSearchParams(window.location.search || '');
      const errDesc = hashParams.get('error_description') || searchParams.get('error_description');
      if (errDesc) {{
        const barSpan = document.querySelector('.preview-bar span');
        if (barSpan) barSpan.textContent = 'Sign-in notice: ' + errDesc;
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }} else if (hashParams.get('access_token')) {{
        const tok = hashParams.get('access_token');
        try {{ localStorage.setItem('ss_supabase_token_v1', tok); }} catch {{}}
        history.replaceState(null, '', window.location.pathname);
      }}
      const frame = document.getElementById('phoneFrame');
      frame.src = hashParams.get('access_token') ? '/' : '{iframe_src}';
      document.getElementById('freshResetBtn').addEventListener('click', () => {{
        frame.src = '/?fresh=1';
      }});
    }})();
  </script>
</body>
</html>"""
    return HTMLResponse(content=html, headers=_security_headers())


@app.get("/")
@app.head("/")
async def serve_index(request: Request) -> Response:
    file_path = ROOT_DIR / "index.html"
    return FileResponse(file_path, media_type="text/html; charset=utf-8", headers=_security_headers())


@app.get("/{filename}")
@app.head("/{filename}")
async def serve_public_file(filename: str) -> Response:
    media_type = PUBLIC_FILES.get(filename)
    if not media_type:
        raise HTTPException(status_code=404, detail="Not Found")
    file_path = ROOT_DIR / filename
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="Not Found")
    return FileResponse(file_path, media_type=media_type, headers=_security_headers())


if __name__ == "__main__":
    default_host = "0.0.0.0" if os.getenv("PORT") else "127.0.0.1"
    host = os.getenv("HOST", default_host)
    port = int(os.getenv("PORT", "3456"))
    print(f"Verbo AI API running at http://{host}:{port}")
    uvicorn.run(app, host=host, port=port, proxy_headers=True, forwarded_allow_ips="*")
