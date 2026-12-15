---
name: app-testing
description: >-
  End-to-end automated and live browser QA testing runbook for Verbo AI across
  FastAPI API tests, Capacitor mobile sync checks, Desktop (1280x800), and Mobile
  (390x844) views. Use when the user asks to open the app, test features, run QA,
  verify UI layouts, or validate store readiness before deployment.
---

# App Testing (Verbo AI End-to-End QA)

Follow this sequence to verify backend contracts, static safety, and live UI flows in a real browser.

## 1. Automated Backend & Static Suite

Run the bug scanner and full unit/integration test suite first:

```zsh
/Users/raaz/english-practice-app/.venv/bin/python .agents/skills/bug-finder/scripts/scan_bugs.py
/Users/raaz/english-practice-app/.venv/bin/python -m pytest -v /Users/raaz/english-practice-app/tests/test_api.py
```

If web files changed, also sync Capacitor assets:

```zsh
/Users/raaz/english-practice-app/.venv/bin/python /Users/raaz/english-practice-app/scripts/prepare_mobile_www.py && npx cap copy
```

## 2. Live Server & Browser QA

1. Start the FastAPI server (`http://127.0.0.1:3456`) as a background daemon (`BypassSandbox: true`, `IsDaemon: true`):
   ```zsh
   /Users/raaz/english-practice-app/.venv/bin/python /Users/raaz/english-practice-app/main.py
   ```
2. Invoke the `browser` subagent (`Model: "flash"`) against `http://127.0.0.1:3456` to verify both **Desktop (`1280x800`)** and **Mobile (`390x844`)** viewports:
   - **Welcome, Personalize & Auth Modal:** Step 1 (`#authStepWelcome`) -> Step 2 (name, goal, level -> Beginner activates starter hint chips) -> Step 3 (Google, Apple, Email OTP status notice, Guest continuation) -> reload persistence.
   - **60s Check:** Topic category filter, Next Topic, typed/free-mode evaluation, Band & 4-pillar Insights card update, Streak pill update.
   - **Speak / Roleplay:** Beginner hint chips (`💡 In my opinion, ...`), Custom Scenario Generator (`#customScenarioInput` + `#startScenarioBtn`), Reset Chat, Listening Mode toggle, Coach Feedback & Memory tabs.
   - **Accent & Clarity Lab:** Drill selector, Mouth/Sound How-To feedback on missed words, TTS playback button.
   - **Progress & Monetization:** Progress metrics render cleanly, Pro Paywall (`#quotaPillBtn`), `#watchAdRewardBtn` stays hidden when `REWARDED_ADS_ENABLED` is disabled (or calls `POST /api/quota/reward-ad` when enabled), Settings (`#nativeLangSelect`, `#reopenWelcomeBtn`), and `/privacy` + `/terms` routes.
   - **Mobile Layout (`390x844`):** Verify bottom navigation dock visibility, zero horizontal overflow, clean modal margins, and readable composer height.
3. Require zero uncaught JS console errors and zero unexpected HTTP `>= 400` responses (clearly distinguishing local `503 SUPABASE_NOT_CONFIGURED` only when Supabase keys are omitted from `.env`).

## 3. Clean Up & Report

- Verify `BROWSER_HOST_FACTS` before citing any visited origins or screenshots.
- Stop the background `main.py` server daemon cleanly via `manage_task` (`kill`) when QA finishes unless the user asked to keep it running.
- Report exact pass/fail results per flow, any fixed bugs, and host-verified screenshot paths.
