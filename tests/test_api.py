"""Tests for Verbo AI FastAPI backend, TTS cache, and Gemini audio endpoints."""

from __future__ import annotations

import json
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest

import main
from backend.gemini_service import normalize_audio_mime, resolve_model_name
from backend.quota_service import QuotaGuardService
from backend.supabase_service import SupabaseAuthError
from backend.tts_service import TtsCacheService

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def isolated_quota_db(tmp_path, monkeypatch):
    """Give each test an isolated SQLite quota store so tests never pollute local state."""
    monkeypatch.setattr(main, "quota_service", QuotaGuardService(db_path=tmp_path / "quota.db"))
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_ANON_KEY", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)


def test_health_and_static_security(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    res = client.get("/api/health")
    assert res.status_code == 200
    assert client.head("/api/health").status_code == 200
    data = res.json()
    assert data["ok"] is True
    assert data["backend"] == "fastapi"
    assert data["aiConfigured"] is False
    assert data["model"] == "gemini-3.5-flash-lite"
    assert "en-US-AvaNeural" in data["voices"]

    index_res = client.get("/")
    assert index_res.status_code == 200
    assert "Verbo AI" in index_res.text
    assert 'rel="manifest"' in index_res.text

    manifest_res = client.get("/manifest.webmanifest")
    assert manifest_res.status_code == 200
    assert manifest_res.json()["short_name"] == "Verbo AI"

    sw_res = client.get("/sw.js")
    assert sw_res.status_code == 200
    assert "verbo-ai-shell" in sw_res.text

    cfg_res = client.get("/config.js")
    assert cfg_res.status_code == 200
    assert "VERBO_CONFIG" in cfg_res.text

    home_res = client.get("/home.js")
    assert home_res.status_code == 200
    assert "VerboHome" in home_res.text

    onb_res = client.get("/onboarding.js")
    assert onb_res.status_code == 200
    assert "VerboOnboarding" in onb_res.text

    assert client.get("/icon.svg").status_code == 200
    assert client.get("/icon-192.png").status_code == 200
    assert client.get("/icon-512.png").status_code == 200

    for script_path, marker in (
        ("/plan.js", "VerboPlan"),
        ("/wordbank.js", "Wordbank"),
        ("/call.js", "Call"),
        ("/writing.js", "Writing"),
    ):
        script_res = client.get(script_path)
        assert script_res.status_code == 200, script_path
        assert "javascript" in script_res.headers["content-type"], script_path
        assert script_res.text.strip(), script_path

    for page_path, marker in (("/privacy", "Privacy Policy"), ("/terms", "Terms of Use"), ("/phone", "Phone Preview")):
        page_res = client.get(page_path)
        assert page_res.status_code == 200, page_path
        assert marker in page_res.text, page_path

    # Private files must not be served
    assert client.get("/main.py").status_code == 404
    assert client.get("/.env").status_code == 404


def test_model_and_mime_normalization(monkeypatch):
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    assert resolve_model_name("gemini-2.5-flash") == "gemini-3.5-flash-lite"
    assert resolve_model_name("gemini-2.0-flash") == "gemini-3.5-flash-lite"
    assert resolve_model_name("gemini-4-hydrogen") == "gemini-4-hydrogen"
    assert normalize_audio_mime("audio/webm;codecs=opus", "clip.webm") == "audio/webm"
    assert normalize_audio_mime("audio/mp4", "safari.mp4") == "audio/m4a"
    assert normalize_audio_mime("", "note.ogg") == "audio/ogg"


def test_tts_cache_hit_and_miss(tmp_path):
    calls = 0

    class FakeCommunicate:
        def __init__(self, text: str, voice: str, rate: str) -> None:
            self.text = text
            self.voice = voice
            self.rate = rate

        async def stream(self):
            nonlocal calls
            calls += 1
            yield {"type": "audio", "data": b"ID3fake-mp3-bytes"}

    test_tts = TtsCacheService(cache_dir=tmp_path)

    with patch.object(main, "tts_service", test_tts), patch("backend.tts_service.edge_tts.Communicate", FakeCommunicate):
        first = client.post("/api/tts", json={"text": "Hello Sachin", "voice": "en-US-AvaNeural", "rate": 1.0})
        assert first.status_code == 200
        assert first.headers["x-tts-cache"] == "MISS"
        assert first.content == b"ID3fake-mp3-bytes"

        second = client.post("/api/tts", json={"text": "Hello Sachin", "voice": "en-US-AvaNeural", "rate": 1.0})
        assert second.status_code == 200
        assert second.headers["x-tts-cache"] == "HIT"
        assert second.content == b"ID3fake-mp3-bytes"
        assert calls == 1

        # Also test disk cache survival on a fresh in-memory cache instance
        restarted_tts = TtsCacheService(cache_dir=tmp_path)
        with patch.object(main, "tts_service", restarted_tts):
            third = client.post("/api/tts", json={"text": "Hello Sachin", "voice": "en-US-AvaNeural", "rate": 1.0})
            assert third.status_code == 200
            assert third.headers["x-tts-cache"] == "HIT"
            assert calls == 1


def test_tts_validation():
    bad_voice = client.post("/api/tts", json={"text": "Test", "voice": "bad-voice"})
    assert bad_voice.status_code == 400

    empty_text = client.post("/api/tts", json={"text": "   "})
    assert empty_text.status_code == 400


def test_evaluate_requires_key_when_missing(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_GEMINI_API_KEY", raising=False)
    res = client.post(
        "/api/evaluate",
        data={"topic": "Introduce yourself", "transcript": "Hello I am Sachin from Jaipur."},
    )
    assert res.status_code == 503
    assert res.json()["error"] == "GEMINI_API_KEY_MISSING"


def test_evaluate_audio_with_mock_gemini(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    captured = {}

    class FakeInteractions:
        def create(self, **kwargs):
            captured.update(kwargs)
            payload = {
                "transcript": "Good afternoon, I evaluate multimodal AI responses for accuracy.",
                "band": "7.5",
                "wpm": 132,
                "filler_count": 0,
                "pillars": {"fluency": 82, "pronunciation": 80, "grammar": 84, "vocabulary": 81},
                "scores": {"grammar": 84, "naturalness": 81, "clarity": 82, "overall": 82},
                "verdict": "Steady 132 WPM pace with clear consonant endings and zero fillers.",
                "corrections": [
                    {
                        "category": "Natural Phrasing",
                        "original": "for accuracy",
                        "suggestion": "for factual accuracy",
                        "issue": "Adding 'factual' makes the criterion concrete in an interview.",
                    }
                ],
                "natural_rewrite": "Good afternoon, I evaluate multimodal AI responses for factual accuracy.",
                "top_habits": ["Zero fillers", "Clear pacing"],
            }
            return SimpleNamespace(output_text=json.dumps(payload))

    fake_client = SimpleNamespace(interactions=FakeInteractions())

    with patch("backend.gemini_service.genai.Client", return_value=fake_client), patch.object(
        main.gemini_service, "_maybe_transcribe", return_value=""
    ):
        res = client.post(
            "/api/evaluate",
            data={
                "topic": "AI QA",
                "duration_sec": "10.0",
                "memory_json": json.dumps(["Watch missing articles", "Target 130 WPM"]),
            },
            files={"audio": ("impromptu.webm", b"fake-webm-bytes", "audio/webm;codecs=opus")},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["usedAudio"] is True
    assert body["model"] == "gemini-3.5-flash-lite"
    assert body["analysis"]["band"] == "7.5"
    assert body["analysis"]["pillars"]["pronunciation"] == 80
    assert captured["model"] == "gemini-3.5-flash-lite"
    assert "Watch missing articles" in captured["input"][0]["text"]
    assert captured["input"][1]["type"] == "audio"
    assert captured["input"][1]["mime_type"] == "audio/webm"


def test_roleplay_and_drill_with_mock_gemini(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    def fake_create(**kwargs):
        if "Target phrase" in str(kwargs["input"]):
            return SimpleNamespace(
                output_text=json.dumps(
                    {
                        "heard_transcript": "We verified the workflow value.",
                        "accuracy": 92,
                        "pronunciation_notes": "Clear V/W contrast on verified and workflow.",
                        "unclear_words": [],
                        "tips": [{"focus": "V vs W", "detail": "Maintain crisp lip rounding on workflow."}],
                    }
                )
            )
        return SimpleNamespace(
            output_text=json.dumps(
                {
                    "reply": "Strong summary. Walk me through one edge case you caught.",
                    "transcript": "I verify edge cases before approving outputs.",
                    "band": "7.5",
                    "wpm": 128,
                    "filler_count": 0,
                    "pillars": {"fluency": 83, "pronunciation": 81, "grammar": 85, "vocabulary": 80},
                    "scores": {"grammar": 85, "naturalness": 80, "clarity": 83, "overall": 83},
                    "verdict": "Concise and direct response.",
                    "corrections": [],
                    "natural_rewrite": "I verify edge cases before approving outputs.",
                    "top_habits": ["Direct opener"],
                    "memory_updates": ["Works on AI output verification"],
                }
            )
        )

    fake_client = SimpleNamespace(interactions=SimpleNamespace(create=fake_create))

    with patch("backend.gemini_service.genai.Client", return_value=fake_client):
        roleplay_res = client.post(
            "/api/roleplay",
            data={
                "avatar_json": json.dumps({"name": "Sarah", "role": "Coach", "sliders": {"formality": 60}}),
                "history_json": json.dumps([]),
                "memory_json": json.dumps([]),
                "duration_sec": "4.5",
            },
            files={"audio": ("turn.mp4", b"fake-mp4-audio", "audio/mp4")},
        )
        assert roleplay_res.status_code == 200
        rp = roleplay_res.json()
        assert rp["usedAudio"] is True
        assert "edge case" in rp["reply"]
        assert rp["analysis"]["memoryUpdates"] == ["Works on AI output verification"]

        drill_res = client.post(
            "/api/drill",
            data={"intended_text": "We verified the workflow value."},
            files={"audio": ("drill.webm", b"fake-webm-audio", "audio/webm")},
        )
        assert drill_res.status_code == 200
        dr = drill_res.json()
        assert dr["accuracy"] == 92
        assert dr["heardTranscript"] == "We verified the workflow value."


def test_transient_503_falls_back_to_secondary_model(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    seen_models = []

    class FlakyInteractions:
        def create(self, **kwargs):
            seen_models.append(kwargs["model"])
            if kwargs["model"] == "gemini-3.5-flash-lite":
                raise RuntimeError("Error code: 503 - service_unavailable high demand")
            return SimpleNamespace(
                output_text=json.dumps(
                    {
                        "transcript": "I test outputs carefully every single day.",
                        "band": "7.5",
                        "wpm": 120,
                        "filler_count": 0,
                        "pillars": {"fluency": 80, "pronunciation": 80, "grammar": 82, "vocabulary": 80},
                        "scores": {"grammar": 82, "naturalness": 80, "clarity": 80, "overall": 81},
                        "verdict": "Clear and concise.",
                        "corrections": [],
                        "natural_rewrite": "I test outputs carefully every single day.",
                        "top_habits": ["Concise delivery"],
                    }
                )
            )

    fake_client = SimpleNamespace(interactions=FlakyInteractions())
    with patch("backend.gemini_service.genai.Client", return_value=fake_client):
        res = client.post(
            "/api/evaluate",
            data={"topic": "QA", "transcript": "I test outputs carefully every single day.", "duration_sec": "4.0"},
        )
    assert res.status_code == 200
    assert seen_models == ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
    assert res.json()["model"] == "gemini-3.1-flash-lite"


def test_daily_quota_guard_and_refund_on_upstream_error(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("DAILY_FREE_QUOTA", "2")
    monkeypatch.setenv("BURST_LIMIT_PER_MIN", "20")

    ok_payload = json.dumps(
        {
            "transcript": "Hello this is my speaking test.",
            "band": "7.5",
            "wpm": 120,
            "filler_count": 0,
            "pillars": {"fluency": 80, "pronunciation": 80, "grammar": 82, "vocabulary": 80},
            "scores": {"grammar": 82, "naturalness": 80, "clarity": 80, "overall": 81},
            "verdict": "Clear and concise.",
            "corrections": [],
            "natural_rewrite": "Hello this is my speaking test.",
            "top_habits": ["Concise delivery"],
        }
    )

    class FailOnceThenOk:
        def __init__(self) -> None:
            self.calls = 0

        def create(self, **kwargs):
            self.calls += 1
            if self.calls == 1:
                raise RuntimeError("Upstream 502 error")
            return SimpleNamespace(output_text=ok_payload)

    fake_client = SimpleNamespace(interactions=FailOnceThenOk())
    with patch("backend.gemini_service.genai.Client", return_value=fake_client):
        # Call 1 fails upstream -> 502, quota must be refunded back to 2/2 remaining
        fail_res = client.post("/api/evaluate", data={"topic": "QA", "transcript": "Hello this is my speaking test."})
        assert fail_res.status_code == 502
        assert client.get("/api/quota").json()["quota"]["remaining"] == 2

        # Call 2 & 3 succeed -> remaining drops 1 then 0
        r1 = client.post("/api/evaluate", data={"topic": "QA", "transcript": "Hello this is my speaking test."})
        assert r1.status_code == 200
        assert r1.json()["quota"]["remaining"] == 1

        r2 = client.post("/api/evaluate", data={"topic": "QA", "transcript": "Hello this is my speaking test."})
        assert r2.status_code == 200
        assert r2.json()["quota"]["remaining"] == 0

        # Call 4 blocked by Daily Quota Guard -> 429
        r3 = client.post("/api/evaluate", data={"topic": "QA", "transcript": "Hello this is my speaking test."})
        assert r3.status_code == 429
        assert r3.json()["error"] == "DAILY_QUOTA_EXCEEDED"


def test_burst_rate_limit(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("DAILY_FREE_QUOTA", "10")
    monkeypatch.setenv("BURST_LIMIT_PER_MIN", "2")

    ok_payload = json.dumps(
        {
            "transcript": "Ready to practice my spoken English today.",
            "band": "7.0",
            "wpm": 120,
            "filler_count": 0,
            "pillars": {"fluency": 78, "pronunciation": 78, "grammar": 78, "vocabulary": 78},
            "scores": {"grammar": 78, "naturalness": 78, "clarity": 78, "overall": 78},
            "verdict": "Clear short turn.",
            "corrections": [],
            "natural_rewrite": "Ready to practice my spoken English today.",
            "top_habits": [],
        }
    )
    fake_client = SimpleNamespace(interactions=SimpleNamespace(create=lambda **_: SimpleNamespace(output_text=ok_payload)))
    with patch("backend.gemini_service.genai.Client", return_value=fake_client):
        assert client.post("/api/evaluate", data={"topic": "QA", "transcript": "Ready to practice my spoken English today."}).status_code == 200
        assert client.post("/api/evaluate", data={"topic": "QA", "transcript": "Ready to practice my spoken English today."}).status_code == 200
        r3 = client.post("/api/evaluate", data={"topic": "QA", "transcript": "Ready to practice my spoken English today."})
        assert r3.status_code == 429
        assert r3.json()["error"] == "RATE_LIMIT_EXCEEDED"


def test_supabase_auth_quota_and_sync(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "anon-key")
    monkeypatch.setenv("DAILY_AUTH_QUOTA", "20")

    async def fake_verify(token: str):
        if token != "valid-jwt":
            raise SupabaseAuthError("Invalid token")
        return {"id": "user-123", "email": "sachin@example.com", "full_name": "Sachin"}

    async def fake_fetch(user, token):
        return {
            "cloudEnabled": True,
            "user": user,
            "sessions": [{"id": "s1", "ts": "2026-12-08T10:00:00Z", "dateKey": "2026-12-08", "mode": "impromptu", "label": "Intro", "band": 7.5, "overall": 82}],
            "sharedMemory": ["Watch articles"],
            "avatarMemories": {"sarah-coach": ["Focus on C1 phrasing"]},
        }

    async def fake_push(user, token, **kwargs):
        return {"cloudEnabled": True, "syncedSessions": len(kwargs["sessions"])}

    monkeypatch.setattr(main.supabase_service, "verify_user", fake_verify)
    monkeypatch.setattr(main.supabase_service, "fetch_cloud_state", fake_fetch)
    monkeypatch.setattr(main.supabase_service, "push_cloud_state", fake_push)

    # Health shows authenticated user + 20/day limit
    h = client.get("/api/health", headers={"Authorization": "Bearer valid-jwt"})
    assert h.status_code == 200
    assert h.json()["user"]["email"] == "sachin@example.com"
    assert h.json()["quota"]["limit"] == 20

    # Invalid token rejected on sync
    assert client.get("/api/sync/state", headers={"Authorization": "Bearer bad"}).status_code == 401

    # Valid sync pull & push
    pull = client.get("/api/sync/state", headers={"Authorization": "Bearer valid-jwt"})
    assert pull.status_code == 200
    assert pull.json()["sharedMemory"] == ["Watch articles"]

    push = client.post(
        "/api/sync/state",
        headers={"Authorization": "Bearer valid-jwt"},
        json={"sessions": [{"id": "s1", "ts": "2026-12-08T10:00:00Z", "dateKey": "2026-12-08", "mode": "impromptu", "label": "Intro"}], "sharedMemory": ["Watch articles"], "avatarMemories": {}},
    )
    assert push.status_code == 200
    assert push.json()["syncedSessions"] == 1


def test_store_compliance_cors_and_revenuecat_webhook(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "anon-key")
    monkeypatch.setenv("REVENUECAT_WEBHOOK_SECRET", "rc-secret-123")
    monkeypatch.setenv("DAILY_PRO_QUOTA", "200")

    async def fake_verify(token: str):
        if token != "valid-jwt":
            raise SupabaseAuthError("Invalid token")
        return {"id": "user-pro-1", "email": "pro@example.com", "full_name": "Pro User"}

    async def fake_delete(user, token):
        return {"deleted": True, "authUserDeleted": True}

    monkeypatch.setattr(main.supabase_service, "verify_user", fake_verify)
    monkeypatch.setattr(main.supabase_service, "delete_user_account", fake_delete)

    # Legal pages required for App Store / Play Store
    priv = client.get("/privacy")
    assert priv.status_code == 200
    assert "Privacy Policy" in priv.text
    assert "ss672972@gmail.com" in priv.text

    terms = client.get("/terms")
    assert terms.status_code == 200
    assert "Terms of Use" in terms.text
    assert "ss672972@gmail.com" in terms.text

    # CORS preflight from Capacitor iOS origin
    cors_res = client.options(
        "/api/evaluate",
        headers={
            "Origin": "capacitor://localhost",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert cors_res.status_code == 200
    assert cors_res.headers.get("access-control-allow-origin") == "capacitor://localhost"

    # Webhook rejects missing/bad secret
    bad_wh = client.post(
        "/api/webhooks/revenuecat",
        json={"event": {"type": "INITIAL_PURCHASE", "app_user_id": "user-pro-1"}},
    )
    assert bad_wh.status_code == 401

    # Valid INITIAL_PURCHASE upgrades user to Pro (200/day quota)
    ok_wh = client.post(
        "/api/webhooks/revenuecat",
        headers={"Authorization": "Bearer rc-secret-123"},
        json={
            "event": {
                "id": "evt-1",
                "type": "INITIAL_PURCHASE",
                "app_user_id": "user-pro-1",
                "product_id": "verbo_pro_annual",
                "store": "APP_STORE",
            }
        },
    )
    assert ok_wh.status_code == 200
    assert ok_wh.json()["subscription"]["tier"] == "pro"

    sub_res = client.get("/api/subscription", headers={"Authorization": "Bearer valid-jwt"})
    assert sub_res.status_code == 200
    assert sub_res.json()["subscription"]["tier"] == "pro"
    assert sub_res.json()["quota"]["limit"] == 200

    # Expiration downgrades back to free
    exp_wh = client.post(
        "/api/webhooks/revenuecat",
        headers={"Authorization": "Bearer rc-secret-123"},
        json={"event": {"id": "evt-2", "type": "EXPIRATION", "app_user_id": "user-pro-1"}},
    )
    assert exp_wh.status_code == 200
    assert exp_wh.json()["subscription"]["tier"] == "free"

    # In-app Account Deletion (Apple Guideline 5.1.1(v))
    del_res = client.delete("/api/account", headers={"Authorization": "Bearer valid-jwt"})
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True


def test_email_otp_auth_flow(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_ANON_KEY", raising=False)

    unconf = client.post("/api/auth/email/otp", json={"email": "learner@example.com"})
    assert unconf.status_code == 503
    assert unconf.json()["error"] == "SUPABASE_NOT_CONFIGURED"

    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "anon-key")

    async def fake_send_otp(email: str, *, redirect_to: str | None = None):
        return {"sent": True, "email": email, "redirectTo": redirect_to}

    async def fake_verify_otp(email: str, token: str):
        if token != "123456":
            raise SupabaseAuthError("Invalid OTP code.")
        return {
            "accessToken": "otp-jwt-123",
            "user": {"id": "user-otp-1", "email": email, "full_name": "Asha"},
        }

    monkeypatch.setattr(main.supabase_service, "send_email_otp", fake_send_otp)
    monkeypatch.setattr(main.supabase_service, "verify_email_otp", fake_verify_otp)

    sent_res = client.post("/api/auth/email/otp", json={"email": "asha@example.com"})
    assert sent_res.status_code == 200
    assert sent_res.json()["sent"] is True

    redir_res = client.post(
        "/api/auth/email/otp",
        json={"email": "asha@example.com", "redirectTo": "http://127.0.0.1:3456/phone"},
    )
    assert redir_res.status_code == 200
    assert redir_res.json()["redirectTo"] == "http://127.0.0.1:3456/phone"

    blocked_redir = client.post(
        "/api/auth/email/otp",
        json={"email": "asha@example.com", "redirectTo": "https://untrusted.example/steal"},
    )
    assert blocked_redir.status_code == 200
    assert blocked_redir.json()["redirectTo"] is None

    bad_verify = client.post(
        "/api/auth/email/verify",
        json={"email": "asha@example.com", "token": "000000"},
    )
    assert bad_verify.status_code == 401

    ok_verify = client.post(
        "/api/auth/email/verify",
        json={"email": "asha@example.com", "token": "123456"},
    )
    assert ok_verify.status_code == 200
    assert ok_verify.json()["accessToken"] == "otp-jwt-123"
    assert ok_verify.json()["user"]["email"] == "asha@example.com"


def test_learner_profile_forwarded_to_gemini(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_ANON_KEY", raising=False)

    captured = {}

    async def fake_evaluate_speech(**kwargs):
        captured["evaluate"] = kwargs.get("learner_profile")
        return {
            "source": "gemini",
            "model": "gemini-3.5-flash-lite",
            "transcript": kwargs.get("transcript") or "Hello world",
            "insights": {
                "overallBand": 7.0,
                "fluency": 7.0,
                "vocabulary": 7.0,
                "grammar": 7.0,
                "pronunciation": 7.0,
                "wpm": 120,
                "fillers": 0,
                "level": "B2",
                "summary": "Clear speech.",
                "coachTip": "Good pacing.",
                "mistakes": [],
                "upgrades": [],
                "rewrites": ["Fluent rewrite."],
                "habits": [],
                "grammarFocus": [],
                "vocabIdeas": [],
                "vocabUpgradeCount": 1,
                "weakestPillar": "pronunciation",
            },
        }

    async def fake_evaluate_roleplay_turn(**kwargs):
        captured["roleplay"] = kwargs.get("learner_profile")
        return {
            "source": "gemini",
            "model": "gemini-3.5-flash-lite",
            "transcript": kwargs.get("user_text") or "Hello Sarah",
            "reply": "Hi Asha! Nice opener.",
            "feedback": "Clear start.",
            "coachTip": "Keep going.",
            "insights": {
                "overallBand": 7.0,
                "fluency": 7.0,
                "vocabulary": 7.0,
                "grammar": 7.0,
                "pronunciation": 7.0,
                "wpm": 120,
                "fillers": 0,
                "level": "B2",
                "mistakes": [],
                "upgrades": [],
                "rewrites": [],
            },
            "newMemory": None,
        }

    monkeypatch.setattr(main.gemini_service, "evaluate_speech", fake_evaluate_speech)
    monkeypatch.setattr(main.gemini_service, "evaluate_roleplay_turn", fake_evaluate_roleplay_turn)

    profile_json = '{"name":"Asha","goal":"IELTS / Fluency","level":"Beginner (A1-A2)"}'
    ev_res = client.post(
        "/api/evaluate",
        data={
            "topic": "Introduce yourself",
            "transcript": "Hi I am Asha preparing for IELTS.",
            "learner_profile_json": profile_json,
        },
    )
    assert ev_res.status_code == 200
    assert captured["evaluate"]["name"] == "Asha"
    assert captured["evaluate"]["goal"] == "IELTS / Fluency"

    rp_res = client.post(
        "/api/roleplay",
        data={
            "avatar_json": '{"id":"sarah-coach","name":"Sarah"}',
            "user_text": "Hi Sarah, ready to practice.",
            "learner_profile_json": profile_json,
        },
    )
    assert rp_res.status_code == 200
    assert captured["roleplay"]["name"] == "Asha"
    assert captured["roleplay"]["level"] == "Beginner (A1-A2)"


def test_reward_ad_restores_turns(monkeypatch):
    monkeypatch.setenv("DAILY_FREE_QUOTA", "2")
    monkeypatch.setenv("GEMINI_API_KEY", "dummy-key")
    monkeypatch.delenv("REWARDED_ADS_ENABLED", raising=False)

    async def fake_eval(**kwargs):
        return {
            "source": "gemini",
            "model": "gemini-3.5-flash-lite",
            "transcript": "Test speech",
            "insights": {"overallBand": 6.5, "weakestPillar": "fluency"},
        }

    monkeypatch.setattr(main.gemini_service, "evaluate_speech", fake_eval)

    # Disabled by default so unverified ad endpoint cannot be abused in production
    assert client.get("/api/health").json()["billing"]["rewardAdsEnabled"] is False
    disabled_ad = client.post("/api/quota/reward-ad")
    assert disabled_ad.status_code == 503
    assert disabled_ad.json()["error"] == "REWARDED_ADS_NOT_CONFIGURED"

    # Consume all 2 free turns
    assert client.post("/api/evaluate", data={"topic": "T1", "transcript": "Hello I am practicing English fluency."}).status_code == 200
    assert client.post("/api/evaluate", data={"topic": "T2", "transcript": "World travel is a great topic."}).status_code == 200
    blocked = client.post("/api/evaluate", data={"topic": "T3", "transcript": "Again I want to speak clearly."})
    assert blocked.status_code == 429

    # When explicitly enabled, rewarded ad grants +2 turns back (capped at MAX_DAILY_AD_REWARDS=1)
    monkeypatch.setenv("REWARDED_ADS_ENABLED", "true")
    monkeypatch.setenv("MAX_DAILY_AD_REWARDS", "1")
    assert client.get("/api/health").json()["billing"]["rewardAdsEnabled"] is True

    ad_res = client.post("/api/quota/reward-ad")
    assert ad_res.status_code == 200
    assert ad_res.json()["bonusTurns"] == 2
    assert ad_res.json()["quota"]["remaining"] == 2

    # Repeat ad claim on the same day is blocked
    second_ad = client.post("/api/quota/reward-ad")
    assert second_ad.status_code == 429
    assert second_ad.json()["error"] == "AD_REWARD_LIMIT_EXCEEDED"

    # Next evaluation succeeds again
    resumed = client.post("/api/evaluate", data={"topic": "T3", "transcript": "Resumed speaking practice with five words."})
    assert resumed.status_code == 200


def test_gemini_tts_primary_and_edge_fallback(tmp_path):
    gem_tts = TtsCacheService(cache_dir=tmp_path, gemini_api_key="test-gemini-key")
    gem_calls = 0
    edge_voices_seen = []

    def fake_gemini_sync(text: str, voice_id: str, rate):
        nonlocal gem_calls
        gem_calls += 1
        return b"RIFFfake-wav-audio"

    class FakeEdgeCommunicate:
        def __init__(self, text: str, voice: str, rate: str) -> None:
            edge_voices_seen.append(voice)

        async def stream(self):
            yield {"type": "audio", "data": b"ID3edge-fallback-mp3"}

    with patch.object(main, "tts_service", gem_tts), patch.object(
        gem_tts, "_synthesize_gemini_sync", fake_gemini_sync
    ):
        first = client.post("/api/tts", json={"text": "Hi Sarah", "voice": "en-US-AvaNeural", "rate": 1.0})
        assert first.status_code == 200
        assert first.headers["content-type"].startswith("audio/wav")
        assert first.headers["x-tts-cache"] == "MISS"
        assert gem_calls == 1

        second = client.post("/api/tts", json={"text": "Hi Sarah", "voice": "en-US-AvaNeural", "rate": 1.0})
        assert second.status_code == 200
        assert second.headers["x-tts-cache"] == "HIT"
        assert gem_calls == 1

    def failing_gemini_sync(text: str, voice_id: str, rate):
        raise RuntimeError("rate limited")

    with patch.object(main, "tts_service", gem_tts), patch.object(
        gem_tts, "_synthesize_gemini_sync", failing_gemini_sync
    ), patch("backend.tts_service.edge_tts.Communicate", FakeEdgeCommunicate):
        fb = client.post("/api/tts", json={"text": "Fallback line", "voice": "en-US-AvaNeural", "rate": 1.0})
        assert fb.status_code == 200
        assert fb.headers["content-type"].startswith("audio/mpeg")
        assert fb.content == b"ID3edge-fallback-mp3"
        assert edge_voices_seen == ["en-US-AvaMultilingualNeural"]


def test_evaluate_rejects_silence_and_short_speech(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    empty_res = client.post("/api/evaluate", data={"topic": "QA", "transcript": "   "})
    assert empty_res.status_code == 400
    assert empty_res.json()["error"] == "no_speech"

    short_res = client.post("/api/evaluate", data={"topic": "QA", "transcript": "Hello world"})
    assert short_res.status_code == 400
    assert short_res.json()["error"] == "too_short"

    # Also guard when audio bytes are sent but transcription returns silence / < 5 words
    async def silent_transcribe(audio_bytes, audio_mime):
        return "[silence]"

    with patch.object(main.gemini_service, "_maybe_transcribe", silent_transcribe):
        silent_audio = client.post(
            "/api/evaluate",
            data={"topic": "QA"},
            files={"audio": ("silent.webm", b"fake-webm-bytes", "audio/webm")},
        )
        assert silent_audio.status_code == 400
        assert silent_audio.json()["error"] == "no_speech"


def test_ielts_writing_endpoint_and_validation(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    captured = {}

    long_enough_essay = (
        "Many people believe that learning a second language helps professionals grow faster in their careers. "
        "In my view, speaking another language opens doors to better jobs, deeper relationships, and clearer "
        "thinking, although it demands consistent daily practice and patience from every learner."
    )

    bad_task = client.post("/api/ielts-writing", json={"task_type": "task3", "prompt": "P", "essay": long_enough_essay})
    assert bad_task.status_code == 400

    missing_prompt = client.post("/api/ielts-writing", json={"task_type": "task2", "prompt": "  ", "essay": long_enough_essay})
    assert missing_prompt.status_code == 400

    short_essay = client.post("/api/ielts-writing", json={"task_type": "task2", "prompt": "P", "essay": "Too short essay."})
    assert short_essay.status_code == 400

    too_long = client.post("/api/ielts-writing", json={"task_type": "task2", "prompt": "P", "essay": "word " * 3000})
    assert too_long.status_code == 400

    async def fake_evaluate_ielts_writing(**kwargs):
        captured.update(kwargs)
        return {
            "model": "gemini-3.5-flash-lite",
            "analysis": {
                "band": "7.0",
                "overallBand": 7.0,
                "wordCount": 41,
                "criteria": {
                    "taskResponse": {"band": "7.0", "score": 70},
                    "coherence": {"band": "7.0", "score": 70},
                    "lexical": {"band": "7.0", "score": 70},
                    "grammar": {"band": "7.0", "score": 70},
                },
                "scores": {"overall": 70},
                "pillars": None,
                "summary": "Solid position with clear support.",
                "strengths": ["Clear thesis"],
                "improvements": ["Vary sentence structure"],
                "corrections": [],
                "upgradedEssay": "An improved version of the essay.",
            },
        }

    monkeypatch.setattr(main.gemini_service, "evaluate_ielts_writing", fake_evaluate_ielts_writing)
    ok = client.post(
        "/api/ielts-writing",
        json={
            "task_type": "task1",
            "prompt": "Describe the chart.",
            "essay": long_enough_essay,
            "time_spent_sec": 1200,
            "learner_profile": {"name": "Asha", "goal": "IELTS"},
        },
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["analysis"]["band"] == "7.0"
    assert body["analysis"]["criteria"]["taskResponse"]["score"] == 70
    assert body["analysis"]["upgradedEssay"] == "An improved version of the essay."
    assert captured["task_type"] == "task1"
    assert captured["prompt"] == "Describe the chart."
    assert captured["time_spent_sec"] == 1200.0
    assert captured["learner_profile"] == {"name": "Asha", "goal": "IELTS"}


def test_readme_documents_real_app():
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    readme = (root / "README.md").read_text(encoding="utf-8")
    assert "Verbo AI" in readme
    assert "Stimuler Studio" not in readme
    assert "uvicorn main:app" in readme
    assert "FastAPI" in readme


def test_readme_quickstart_path_exists():
    import re
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    readme = (root / "README.md").read_text(encoding="utf-8")
    absolute = re.findall(r"(?<![\w:])/(?:Users|home|root|vercel)/[^\s`)\"']+", readme)
    missing = [p for p in absolute if not Path(p).exists()]
    assert missing == [], f"README points at nonexistent local paths: {missing}"
    for rel in ["main.py", "requirements.txt", ".env.example", "scripts/prepare_mobile_www.py", "index.html"]:
        assert (root / rel).is_file(), f"README references missing file: {rel}"


def test_prepare_mobile_www_runs_and_outputs_scripts(tmp_path, monkeypatch):
    import importlib.util
    import re
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    spec = importlib.util.spec_from_file_location("prepare_mobile_www", root / "scripts" / "prepare_mobile_www.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setattr(module, "WWW_DIR", tmp_path / "www")
    module.main()

    html = (root / "index.html").read_text(encoding="utf-8")
    referenced = re.findall(r'<script src="/([^"]+\.js)"', html)
    assert referenced
    built = {p.name for p in (tmp_path / "www").iterdir()}
    missing = [name for name in referenced if name not in built and name != "config.js"]
    assert missing == [], f"www/ bundle missing scripts referenced by index.html: {missing}"
    config = (tmp_path / "www" / "config.js").read_text(encoding="utf-8")
    assert "window.VERBO_CONFIG" in config


def test_google_gemini_api_key_fallback(monkeypatch):
    from backend import gemini_service

    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("GOOGLE_GEMINI_API_KEY", "test-google-key")
    assert gemini_service.get_api_key() == "test-google-key"
    assert gemini_service.GeminiAudioCoachService().is_configured() is True
    built = {}
    class FakeModels:
        pass
    class FakeClient:
        def __init__(self, **kwargs):
            built.update(kwargs)
    monkeypatch.setattr(gemini_service.genai, "Client", FakeClient)
    gemini_service._build_client()
    assert built["api_key"] == "test-google-key"

    monkeypatch.delenv("GOOGLE_GEMINI_API_KEY", raising=False)
    assert gemini_service.get_api_key() == ""
    assert gemini_service.GeminiAudioCoachService().is_configured() is False
    essay = " ".join(["word"] * 40)
    res = client.post("/api/ielts-writing", json={"task_type": "task2", "prompt": "Some prompt", "essay": essay})
    assert res.status_code == 503
    assert res.json()["error"] == "GEMINI_API_KEY_MISSING"


def test_ielts_reading_route_validation_and_success(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_GEMINI_API_KEY", raising=False)
    missing = client.post("/api/ielts-reading", json={"difficulty": "medium"})
    assert missing.status_code == 503
    assert missing.json()["error"] == "GEMINI_API_KEY_MISSING"

    bad_diff = client.post("/api/ielts-reading", json={"difficulty": "impossible"})
    assert bad_diff.status_code == 400
    long_topic = client.post("/api/ielts-reading", json={"topic": "x" * 200})
    assert long_topic.status_code == 400

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    captured = {}

    async def fake_generate_reading_passage(**kwargs):
        captured.update(kwargs)
        return {
            "model": "gemini-3.5-flash-lite",
            "passage": {
                "title": "Urban Trees",
                "text": "Paragraph one. " * 40,
                "difficulty": kwargs["difficulty"],
                "wordCount": 80,
                "questions": [
                    {
                        "id": 1,
                        "type": "mcq",
                        "prompt": "What is the main idea?",
                        "options": ["A", "B", "C", "D"],
                        "answer": "B",
                        "explanation": "Paragraph one states B.",
                    }
                ],
            },
        }

    monkeypatch.setattr(main.gemini_service, "generate_reading_passage", fake_generate_reading_passage)
    ok = client.post(
        "/api/ielts-reading",
        json={"difficulty": "hard", "topic": "city parks", "learner_profile": {"goal": "IELTS"}},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["passage"]["title"] == "Urban Trees"
    assert body["passage"]["questions"][0]["answer"] == "B"
    assert captured == {"difficulty": "hard", "topic": "city parks", "learner_profile": {"goal": "IELTS"}}


def test_speaking_model_answer_route_validation_and_success(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_GEMINI_API_KEY", raising=False)
    missing = client.post("/api/speaking-exam/model-answer", json={"part": 2, "question": "Describe a skill."})
    assert missing.status_code == 503
    assert missing.json()["error"] == "GEMINI_API_KEY_MISSING"

    bad_part = client.post("/api/speaking-exam/model-answer", json={"part": 4, "question": "Q"})
    assert bad_part.status_code == 400
    bad_part_type = client.post("/api/speaking-exam/model-answer", json={"part": "two", "question": "Q"})
    assert bad_part_type.status_code == 400
    empty_question = client.post("/api/speaking-exam/model-answer", json={"part": 1, "question": "  "})
    assert empty_question.status_code == 400
    long_question = client.post("/api/speaking-exam/model-answer", json={"part": 1, "question": "q" * 700})
    assert long_question.status_code == 400

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    captured = {}

    async def fake_generate_speaking_model_answer(**kwargs):
        captured.update(kwargs)
        return {
            "model": "gemini-3.5-flash-lite",
            "answer": {
                "part": kwargs["part"],
                "question": kwargs["question"],
                "band9Answer": "A natural spoken answer.",
                "vocabulary": [{"phrase": "hands-on", "meaning": "practical", "example": "Hands-on practice helps."}],
                "deliveryTips": ["Slow down on the opening sentence."],
            },
        }

    monkeypatch.setattr(main.gemini_service, "generate_speaking_model_answer", fake_generate_speaking_model_answer)
    ok = client.post(
        "/api/speaking-exam/model-answer",
        json={"part": 2, "question": "Describe a skill you learned.", "cue": "what, when, how", "learner_profile": {"goal": "IELTS"}},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["answer"]["band9Answer"] == "A natural spoken answer."
    assert captured == {
        "part": 2,
        "question": "Describe a skill you learned.",
        "cue": "what, when, how",
        "learner_profile": {"goal": "IELTS"},
    }


def test_generate_reading_passage_filters_invalid_questions(monkeypatch):
    import asyncio
    from backend import gemini_service
    from backend.schemas import ReadingPassageResult

    service = gemini_service.GeminiAudioCoachService()
    passage = " ".join(["The city planted trees along every street."] * 40)

    async def fake_run(**kwargs):
        return (
            ReadingPassageResult(
                title="Urban Trees",
                passage=passage,
                questions=[
                    {"type": "mcq", "prompt": "Q1", "options": ["A", "B", "C", "D"], "answer": "b", "explanation": "because B"},
                    {"type": "mcq", "prompt": "Q2 bad answer", "options": ["A", "B"], "answer": "Z", "explanation": "x"},
                    {"type": "tfng", "prompt": "Q3", "options": ["Yes", "No"], "answer": "not given", "explanation": "not stated"},
                    {"type": "short", "prompt": "Q4", "options": [], "answer": "trees", "explanation": "paragraph one"},
                    {"type": "essay", "prompt": "Q5", "options": [], "answer": "x", "explanation": "x"},
                ],
            ),
            "fake-model",
        )

    monkeypatch.setattr(service, "_run_interaction_with_fallback", fake_run)
    result = asyncio.run(service.generate_reading_passage(difficulty="easy"))
    questions = result["passage"]["questions"]
    assert [q["id"] for q in questions] == [1, 2, 3]
    assert [q["type"] for q in questions] == ["mcq", "tfng", "short"]
    assert questions[0]["answer"] == "B"
    assert questions[1]["options"] == ["True", "False", "Not Given"]
    assert questions[1]["answer"] == "Not Given"
