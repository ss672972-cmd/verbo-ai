# Stimuler Studio — Speaking & Listening Coach

A zero-cost, zero-npm-dependency local speaking & listening coach built for realistic English fluency, neural voice roleplay, and Indian-accent clarity drills.

## Quick Start

Requires Node.js (tested on Node v24.19.0) and Python `edge-tts` (`python3 -m edge_tts`), with **zero `npm install`** needed:

```bash
cd /Users/raaz/.gemini/antigravity/scratch/english-practice-app
node server.js
```

Then open:

- `http://localhost:3456` (or `http://127.0.0.1:3456`)

Optional environment variables:

```bash
PORT=4000 node server.js
```

## Features

1. **Real Neural Edge TTS Backend (`POST /api/tts`)**
   - Uses `python3 -m edge_tts` on the local Node server to generate crisp MP3 audio (`audio/mpeg`) with zero API key, cached in memory in the browser for instant replay.
   - Whitelisted neural voices:
     - `en-US-AvaNeural` (Sarah — Warm US Coach)
     - `en-US-AndrewNeural` (Alex — Crisp US Screener)
     - `en-GB-SoniaNeural` (Emily — UK Client)
     - `en-IN-NeerjaNeural` (Dr. Mehta — Indian English Clinical Lead)
     - `en-IN-PrabhatNeural` (Rohan — Indian English Partner)
   - Supports `0.75x`–`1.25x` rate control and `0.85x` slow replay.

2. **Mode 1: 60-Second Magic (Impromptu Speaking)**
   - 24 curated prompts across **AI Interviews**, **Client Discovery**, **IELTS / TOEFL Cue Cards**, and **Everyday Opinions**, with category filter & shuffle.
   - Circular 60-second countdown timer + simultaneous `MediaRecorder` audio capture + `SpeechRecognition` (`en-IN`) live transcript (plus typed fallback).
   - Instant **Stimuler Speech Insights Card**:
     - Estimated Speaking Band (`4.5`–`9.0`) & Overall Score (`/100`)
     - 4 Pillar Sub-scores: **Fluency & Pacing**, **Pronunciation & Clarity**, **Grammar Accuracy**, **Vocabulary & Naturalness**
     - Filler word count, WPM, **Play My Recording** audio bar, and **🔊 Hear Native Rewrite** via Neural TTS.

3. **Mode 2: Roleplay Partners (Voice-First Dialogue)**
   - Preloaded partners: **Sarah — Stimuler AI Coach**, **Alex — AI Platform Screener**, **Emily — UK Freelance Client**, **Dr. Mehta — Clinical Team Lead**, and **Rohan — Indian English Partner**, plus full Create/Edit/Delete custom partners.
   - **Listening Practice Mode** toggle hides partner text bubbles until you tap **Reveal Text** or reply, with `0.85x Slow` replay.
   - Persistent `localStorage` conversation transcripts and editable **Partner Memory Notes** + `.md` session export.

4. **Mode 3: Accent & Clarity Lab**
   - Compare your own `MediaRecorder` voice playback side-by-side against `edge-tts` native models (`1.0x` / `0.85x Slow`).
   - Word-by-word clarity alignment and targeted Indian-English tips (`V/W`, `TH/D`, `-ed` endings, word stress, pacing).

5. **Optional Gemini API Mode**
   - Works out-of-the-box at `$0` using the built-in heuristic coach & dialogue engine, or optionally accepts a Google AI Studio Gemini API key in **Settings** (stored only in browser `localStorage`) while still speaking replies via `edge-tts`.

## Files

- `server.js` — Zero-dependency Node.js static server + `GET /api/health` + `POST /api/tts` (`edge-tts` MP3 synthesis)
- `index.html` — 3-mode Stimuler Studio UI + Partner/Settings modals
- `styles.css` — Dark/Light theme styling with zero external CDN dependencies
- `avatars.js` — 5 neural voices, 5 starter partners, 24 impromptu topics, and 6 accent drills
- `engine.js` — 4-pillar Stimuler scoring & Band estimator, Indian-English phrasing/grammar coach, local dialogue engine, Gemini API client, and pronunciation alignment
- `app.js` — Neural TTS blob cache & `Audio()` playback, 60-second timer + `MediaRecorder`, Listening Mode, `localStorage` persistence, and Markdown export
