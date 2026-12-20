# Verbo AI — English Speaking & Listening Coach

Verbo AI is an AI English speaking coach: out-loud speaking practice with an AI tutor, roleplay partners, a pronunciation/accent lab, spoken word-bank review, an IELTS Writing evaluator, a daily adaptive plan, and hands-free "Call Sarah". It ships as a PWA and as Capacitor wrappers for Android and iOS.

The backend is a Python **FastAPI** service (`main.py`) with a plain HTML/JS frontend (`index.html`, `app.js`, `engine.js`, `home.js`, `onboarding.js`, `plan.js`, `wordbank.js`, `call.js`, `writing.js`, `avatars.js`). Gemini provides coaching and feedback, `edge-tts` provides neural voices, with optional Supabase auth/sync, RevenueCat subscriptions and a local SQLite quota guard.

## Quick Start

From the project root:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env   # add GEMINI_API_KEY for AI feedback
.venv/bin/uvicorn main:app --host 127.0.0.1 --port 3456
```

Open `http://127.0.0.1:3456`. Without `GEMINI_API_KEY` the app still serves the UI and uses local heuristic scoring for speaking practice.

Environment variables are documented in `.env.example` (Gemini key/model, port/host, daily quota limits, CORS origins, Supabase, RevenueCat, support email).

### Tests

```bash
GEMINI_API_KEY=test-key .venv/bin/python -m pytest -q
```

### Mobile bundle (Capacitor)

```bash
python3 scripts/prepare_mobile_www.py
npx cap sync
```

This copies the web assets into `www/` and writes `www/config.js` from `VERBO_API_BASE_URL` (or `STIMULER_API_BASE_URL`), `REVENUECAT_APPLE_API_KEY` and `REVENUECAT_GOOGLE_API_KEY`.

## API (FastAPI)

- `GET /api/health` — service health
- `GET /api/quota`, `POST /api/quota/reward-ad` — daily AI quota and rewarded-ad turns
- `GET /api/subscription`, `POST /api/webhooks/revenuecat` — subscription status and RevenueCat webhook
- `POST /api/auth/email/otp`, `POST /api/auth/email/verify` — email OTP sign-in (Supabase when configured)
- `GET /api/sync/state`, `POST /api/sync/state`, `DELETE /api/account` — optional Supabase cloud sync
- `POST /api/evaluate` — evaluate recorded speech and return band/pillar feedback
- `POST /api/roleplay` — multi-turn roleplay partner reply
- `POST /api/drill` — accent/clarity drill feedback
- `POST /api/ielts-writing` — IELTS Writing Task 1/2 evaluation
- `POST /api/tts` — neural speech via Gemini TTS with Edge TTS fallback and caching
- `GET /privacy`, `GET /terms`, `GET /phone` — legal and contact pages

## Files

- `main.py` — FastAPI app, routes, static serving, quota/auth/sync wiring
- `backend/schemas.py` — Pydantic request/response contracts
- `backend/gemini_service.py` — Gemini coaching, evaluation, roleplay and TTS calls
- `backend/tts_service.py` — voice allowlist and TTS cache
- `backend/quota_service.py` — SQLite-backed daily quota and burst limit
- `backend/supabase_service.py` — optional Supabase auth and state sync
- `index.html`, `styles.css` — app shell and styling
- `app.js`, `engine.js`, `home.js`, `onboarding.js`, `plan.js`, `wordbank.js`, `call.js`, `writing.js`, `avatars.js` — frontend modules
- `scripts/prepare_mobile_www.py` — builds `www/` for Capacitor (`android/`, `ios/`)
- `Dockerfile`, `fly.toml`, `render.yaml`, `Procfile` — deployment configs
