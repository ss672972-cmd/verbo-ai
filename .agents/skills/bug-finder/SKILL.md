---
name: bug-finder
description: >-
  Systematic bug-hunting workflow and static consistency scanner for Verbo AI
  (FastAPI backend, vanilla JS frontend, and Capacitor mobile wrapper). Use when
  the user asks to find bugs, audit the app, diagnose broken buttons or missing
  DOM elements, or check for runtime/mobile sync regressions before testing or shipping.
---

# Bug Finder

Run this diagnostic workflow before declaring any feature finished or when hunting for silent runtime bugs, broken UI bindings, API mismatches, or mobile bundle drift.

## Quick Automated Scan

Run the bundled consistency scanner from the project root:

```zsh
/Users/raaz/english-practice-app/.venv/bin/python .agents/skills/bug-finder/scripts/scan_bugs.py
```

Look closely at any reported sections:
- **Missing DOM IDs:** Every `$('id')` or `document.getElementById('id')` in [app.js](../../../../app.js) must map to an `id="..."` element in [index.html](../../../../index.html), or clicking/reading it will silently no-op or throw `null` TypeErrors.
- **Unbound Click Handlers (`null` crash risk):** Calls to `$('id').addEventListener(...)` without optional chaining (`?.`) fail fatally at startup if that ID is missing.
- **Frontend ↔ Backend Route Mismatch:** Every `apiUrl('/api/...')` endpoint called by the frontend must exist as a FastAPI route in [main.py](../../../../main.py).
- **Mobile `www/` Drift:** Differences between root web files and `www/` mean Android/iOS builds are out of date (`scripts/prepare_mobile_www.py && npx cap copy` required).
- **Syntax & Compilation Errors:** All JS files (`node --check`) and Python backend modules (`py_compile`) must pass without errors.

## Manual Bug-Hunt Checklist

After fixing any scanner findings, inspect recent changes for:
1. **Null / Empty-State Crashes:** Empty `localStorage`, first-run onboarding (`welcomed === false`), missing Supabase `.env` keys, or empty audio blobs.
2. **Stale Client Storage Migrations:** When starter data, avatar prompts, or pricing IDs change, confirm `initState()` safely migrates cached `localStorage` keys instead of serving stale data.
3. **API Quota & Error Refunds:** Confirm failed upstream AI/STT calls refund the user's daily turn and show clear UI status instead of silent hangs or infinite spinners.
4. **Mobile Viewport Traps:** Ensure modals scroll cleanly, textareas never clip placeholder lines, and no element forces horizontal scroll (`scrollWidth > innerWidth` at `390x844`).
5. **Security & Store Compliance:** Confirm no private keys appear in client JS (`config.js`, `app.js`), `.env` is never served statically, and `/privacy`, `/terms`, and in-app **Delete Account** remain accessible.

## Verification Rule

Fix identified bugs with minimal, clean edits, then re-run [scan_bugs.py](./scripts/scan_bugs.py) and `pytest` until exit code is `0` with zero errors.
