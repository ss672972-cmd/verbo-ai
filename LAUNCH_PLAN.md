# Stimuler Studio — Competitor Research & 6-Day Launch Plan (Dec 7 → Dec 13, 2026)

## 1. Competitor Research Summary

| Competitor | Core Strength | Top User Complaints (Our Wedge) |
| :--- | :--- | :--- |
| **Stimuler** | 60-second speech diagnostics, filler/pace insights, estimated IELTS band, affordable India tier (<$5/mo) | Voice engine flags valid pronunciations wrong; repetitive/mechanical feedback; pushy paywalls & unresponsive support |
| **Speak** | Fast conversational drills, clean UI, diagnostic-first onboarding | Expensive; dialogue feels scripted |
| **ELSA Speak** | Phoneme-level pronunciation scoring, progress tracking, career tracks | Feels like a strict drill sergeant rather than real conversation; aggressive trial billing |
| **Praktika** | Low-anxiety face-to-face roleplay avatars | Superficial pronunciation & grammar depth; audio lag & cut-offs |

## 2. Six Gaps Blocking Public Launch Today
1. **Real Audio Evaluation:** Replace browser-only `SpeechRecognition` guessing with server-side **Gemini 2.5 Flash** audio input so Indian-accent speech is evaluated accurately.
2. **Server-Side AI + Daily Quota Guard:** Hold Gemini API keys on the backend (never ask users for keys) protected by per-user daily limits.
3. **60-Second Onboarding Diagnostic Hook:** Drop first-time users directly into a 60s voice check -> Band score + top 3 habits + personalized plan.
4. **Progress History & Streaks:** Track Band, WPM, and filler-word trends over days.
5. **Mobile-First PWA UI:** Single-column thumb-friendly phone layout + installable manifest.
6. **Single-Runtime Cloud Deploy + Supabase:** Unified Python FastAPI + `edge-tts` + Supabase Auth/Postgres.

## 3. Day-by-Day Sprint Plan (Mon Dec 7 → Sun Dec 13, 2026)
- **Day 1 (Mon Dec 7):** Unified **FastAPI + `edge-tts` + Gemini 2.5 Flash audio evaluation** backend + TTS MP3 cache.
- **Day 2 (Tue Dec 8):** **Mobile-first PWA UI** + immediate **60-Second Onboarding Diagnostic**.
- **Day 3 (Wed Dec 9):** **Progress Dashboard** (Band/WPM/filler trend charts, streaks) + **cross-session Avatar Memory** injected into prompts.
- **Day 4 (Thu Dec 10):** **Supabase Auth + Postgres + Daily Quota Guard** (rate limits + free daily cap).
- **Day 5 (Fri Dec 11):** **Staging deploy** (Render / Railway / Fly.io) + Safari iOS, Chrome Android & macOS audio/mic QA.
- **Day 6 (Sat Dec 12):** Crisp **Landing Page** + 5–10 real beta testers + bug/latency fixes.
- **Day 7 (Sun Dec 13):** **Public Launch!**
