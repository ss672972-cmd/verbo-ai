---
description: Project context, architecture, competitor wedge, and Dec 13 launch rules for Stimuler Studio (english-practice-app)
---

# Stimuler Studio (`english-practice-app`) — Project Rules & Context

## Product Goal & Deadline
- **Owner:** Sachin Sharma (Jaipur, India; native Hindi, EF SET 72/100 C2 overall: Reading C2, Writing C2, Speaking B2, Listening B1).
- **Target:** Push a mobile-first, public live v1 by **Sunday, December 13, 2026** at **$0 upfront cost**.
- **Positioning (Competitor Wedge):** Combine **Stimuler's 60-second diagnostic** + **Speak/Praktika's real-world roleplay avatars** + **ELSA-style measurable progress** without Stimuler's buggy ASR, mechanical feedback, or surprise subscription traps.

## Current Prototype (`v2`, local-only)
- Path: `/Users/raaz/english-practice-app` (visible workspace copy; original scratch copy at `/Users/raaz/.gemini/antigravity/scratch/english-practice-app`)
- Stack today: Zero-dependency Node `server.js` + `python3 -m edge_tts` (`/api/tts` with 5 whitelisted neural voices: `en-US-AvaNeural`, `en-US-AndrewNeural`, `en-GB-SoniaNeural`, `en-IN-NeerjaNeural`, `en-IN-PrabhatNeural`) + vanilla HTML/CSS/JS (`index.html`, `styles.css`, `avatars.js`, `engine.js`, `app.js`) + `localStorage` persistence.
- Core modes already built: **60-Second Magic** (countdown + `MediaRecorder` self-playback + Band/4-pillar heuristic analysis), **Roleplay Partners** (`Sarah` first + custom avatars + Listening Mode hiding text until reply/reveal), and **Accent & Clarity Lab**.

## Target Live Architecture (`v3` for Dec 13 Ship)
1. **Unified Backend:** Refactor into one **Python FastAPI + `edge-tts`** server (single container deployable on Render / Railway / Fly.io free tier) with server-side TTS caching for prompts.
2. **Real Audio Understanding (Fixes Stimuler's ASR Bug):** Send `MediaRecorder` audio directly to **Gemini 2.5 Flash** (multimodal audio input) on the backend so the AI hears real pacing, pauses, fillers, and pronunciation—never ask end users to paste their own API key.
3. **Auth, Persistence & Budget Guard:** **Supabase** (free tier: Google OAuth + Postgres) for cross-device avatar memory, Band/WPM/filler history charts, daily streaks, and **per-user daily free quota** (e.g., 3–5 free 60s sessions/day) to protect free-tier API limits.
4. **Mobile-First PWA:** Single-column thumb-friendly mobile layout (bottom mic dock, immediate 60-second onboarding diagnostic hook) alongside responsive desktop layout.

## Engineering & Coaching Standards
- Calibrated, direct feedback anchored to observable turn data—no empty praise.
- Keep zero external paid SaaS dependencies; protect `$0` budget via caching and daily quotas.
- See `LAUNCH_PLAN.md` for the full competitor matrix and Day 1–7 schedule.
