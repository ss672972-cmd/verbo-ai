---
name: mobile-ui-ux
description: >-
  Consumer mobile UI/UX and copy standards for Verbo AI across Android, iOS, and
  mobile web (390x844). Use when designing or polishing interfaces, onboarding flows,
  empty states, copywriting, or visual hierarchy so the app feels clean, trustworthy,
  and store-ready like top language apps with zero leaked technical or AI backend jargon.
---

# Mobile UI/UX Standards (Verbo AI Consumer Polish)

Apply these standards to every UI change in Verbo AI so users experience a sleek, focused consumer app rather than a developer tool.

## 1. Zero Internal Plumbing in User-Facing Copy

Never show internal infrastructure, vendor names, AI model IDs, or developer concepts anywhere visible in HTML cards, buttons, modals, alerts, or API error strings shown to end users:
- **Forbidden in consumer UI:** `Gemini`, `flash-lite`, `LLM`, `Supabase`, `Postgres`, `RevenueCat`, `Capacitor`, `heuristic`, `Edge TTS`, `Neural TTS`, `SpeechRecognition`, `MediaRecorder`, `localStorage`, `.env`, `fallback`, `Export .md`, `Server API`.
- **Use consumer language instead:**
  - Speech evaluation -> `Verbo AI Speech Analysis` / `Evaluating your speech clarity...`
  - Voice playback -> `Hear Native Model` / `Coach Voice`
  - Storage / memory -> `Saved on device` / `Smart Memory`
  - Cloud login / sync -> `Cloud Backup` / `Sign in with Google or Apple`
  - Billing / Pro -> `Google Play` / `Apple App Store`
  - Transcript / report export -> `Download Summary`

## 2. Clean Hierarchy & Zero Visual Clutter

- Keep the top bar minimal: Logo mark, Streak pill, Credits/Pro badge, Account pill, and Settings icon. Never surface internal engine status pills (`Gemini AI` / `Free ($0)`) or backend diagnostic boxes in consumer Settings.
- Keep category filters and quick-prompt bars horizontally scrollable in one sleek row (`flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none`) on mobile viewports (`<= 780px`) so the primary conversation or speaking stage owns the screen.
- Hide technical speech-engine warnings whenever microphone capture works natively; only inform users when mic permission is denied or unsupported.

## 3. Touch Targets, Onboarding & Safe Spacing

- Maintain minimum `44px` tap targets on primary actions, mic controls, and navigation tabs.
- Mobile (`<= 780px`) first-run onboarding (`#authWelcomeModal`) renders full-screen (`100dvh`) with top progress dots and bottom-anchored primary CTAs.
- Once a user dismisses or finishes Welcome, tapping the topbar Account pill jumps straight to Sign In (`login`), never back to Step 1 Welcome.
- Ensure every scrollable panel has clearance above fixed bottom navigation bars and fits cleanly within `390px` width with zero horizontal overflow.

## 4. Anti-AI-Slop Visual Craft (No Generic Template UI)

Adapted from open-source anti-slop guidelines (`anthropics/skills`, `LeoStehlik/no-slop-ui`, `samber/cc-skills`):
- **Replace Emojis With Crisp SVG Icons:** Never use OS emojis (`⚡`, `💬`, `🎙`, `📈`, `💼`, `🎓`, `🌱`, `🔥`) for navigation tabs, feature cards, goal selectors, or buttons. Use clean, consistent `1.5px–2px` stroke inline SVGs (Lucide-style) aligned optically with text.
- **No Glows or Neon Gradients:** Keep buttons, rings, and badges flat or subtly elevated (`0 1px 3px rgba(15, 23, 42, 0.08)` max). Ban purple/cyan hero gradients and glowing primary-button shadows.
- **Rigid Spacing & Radius Discipline:** Stick to a strict `4 / 8 / 12 / 16 / 24 / 32px` spacing grid; keep card radii `12–16px` and button radii `10–12px` (avoid turning every rectangular action card or status label into a `999px` pill).
- **Avoid Box-in-Box Card Stacking:** Prefer clean hairline dividers (`1px solid var(--border)`) or subtle surface shifts over nesting rounded bordered cards three levels deep.
- **One Strong Color Moment Per Screen:** Keep 90% of the canvas calm warm ivory / crisp ink, reserving Cobalt (`#1d4ed8`) strictly for the single primary action and active tab state.
