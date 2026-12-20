(function (global) {
  'use strict';

  // Single config constant so the brand name can be changed in one place
  const APP_CONFIG = {
    APP_NAME: (global.VERBO_CONFIG && global.VERBO_CONFIG.APP_NAME) || 'Verbo AI',
    STORAGE_DATA_KEY: 'verbo_onboarding_data',
    STORAGE_DONE_KEY: 'onboardingCompleted',
  };

  const PRIMARY_GOALS = [
    {
      id: 'Crack Job Interviews',
      title: 'Crack Job Interviews',
      subtitle: 'Speak clearly and impress recruiters',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
    },
    {
      id: 'IELTS / TOEFL / Exam Prep',
      title: 'IELTS / TOEFL / Exam Prep',
      subtitle: 'Boost your speaking band score',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    },
    {
      id: 'Career & Workplace Growth',
      title: 'Career & Workplace Growth',
      subtitle: 'Lead meetings and presentations',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>',
    },
    {
      id: 'Everyday Fluency & Confidence',
      title: 'Everyday Fluency & Confidence',
      subtitle: 'Stop hesitating in daily conversations',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
    },
  ];

  const SPEAKING_LEVELS = [
    {
      id: 'Beginner (A1–A2)',
      title: 'Beginner (A1–A2)',
      subtitle: 'I know basic words but struggle to form full sentences',
      targetLevel: 'Intermediate (B1)',
      bars: 1,
    },
    {
      id: 'Intermediate (B1)',
      title: 'Intermediate (B1)',
      subtitle: 'I can hold basic conversations but pause often',
      targetLevel: 'Upper-Intermediate (B2)',
      bars: 2,
    },
    {
      id: 'Upper-Intermediate (B2)',
      title: 'Upper-Intermediate (B2)',
      subtitle: 'I speak well but want better vocabulary & flow',
      targetLevel: 'Advanced (C1)',
      bars: 3,
    },
    {
      id: 'Advanced (C1)',
      title: 'Advanced (C1)',
      subtitle: 'I want to sound natural, sharp, and persuasive',
      targetLevel: 'Mastery (C2)',
      bars: 4,
    },
  ];

  const SPEAKING_CHALLENGES = [
    {
      id: 'Running out of words / Vocabulary',
      title: 'Running out of words / Vocabulary',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
    },
    {
      id: 'Hesitation & filler words ("um", "uh")',
      title: 'Hesitation & filler words ("um", "uh")',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="10" x2="10" y1="15" y2="9"/><line x1="14" x2="14" y1="15" y2="9"/></svg>',
    },
    {
      id: 'Pronunciation & accent clarity',
      title: 'Pronunciation & accent clarity',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/></svg>',
    },
    {
      id: 'Grammar mistakes while speaking',
      title: 'Grammar mistakes while speaking',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    },
    {
      id: 'Lack of a speaking partner',
      title: 'Lack of a speaking partner',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    },
    {
      id: 'Nervousness & low confidence',
      title: 'Nervousness & low confidence',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>',
    },
  ];

  const DAILY_COMMITMENTS = [
    {
      id: '5 min/day',
      title: '5 min/day',
      subtitle: 'Casual · Build a light daily habit',
      microCopy: 'At 5 mins/day, you lock in a steady daily habit with zero pressure.',
    },
    {
      id: '10 min/day',
      title: '10 min/day',
      subtitle: 'Regular · Steady weekly clarity gains',
      badge: 'Recommended',
      microCopy: 'At 10 mins/day, most learners cut filler words in half within 14 days.',
    },
    {
      id: '15 min/day',
      title: '15 min/day',
      subtitle: 'Serious · Fast pacing & fluency progress',
      microCopy: 'At 15 mins/day, most users see a noticeable fluency jump in 21 days.',
    },
    {
      id: '20 min/day',
      title: '20 min/day',
      subtitle: 'Intense · Rapid interview & band prep',
      microCopy: 'At 20 mins/day, you build crisp interview & Band 7.5+ readiness in 2 weeks.',
    },
  ];

  const CHECK_PROMPT = 'What is one thing you enjoy doing in your free time and why?';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function signalBarsSvg(activeCount) {
    const heights = [6, 10, 14, 18];
    const rects = heights
      .map((h, i) => {
        const y = 20 - h;
        const x = 3 + i * 5;
        const active = i < activeCount;
        return `<rect x="${x}" y="${y}" width="3.5" height="${h}" rx="1.2" fill="${
          active ? 'currentColor' : '#D1D5DB'
        }"/>`;
      })
      .join('');
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${rects}</svg>`;
  }

  // =========================================================================
  // Reusable Modular Components
  // =========================================================================
  function ProgressHeader({ step, totalSteps, canGoBack, onBack }) {
    const header = document.createElement('header');
    header.className = 'sf-header';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'sf-back-btn';
    backBtn.setAttribute('aria-label', 'Go back');
    if (!canGoBack) {
      backBtn.classList.add('is-invisible');
      backBtn.disabled = true;
    }
    backBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>';
    backBtn.addEventListener('click', () => {
      if (canGoBack && typeof onBack === 'function') onBack();
    });

    const track = document.createElement('div');
    track.className = 'sf-progress-track';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', 'Onboarding progress');
    track.setAttribute('aria-valuemin', '1');
    track.setAttribute('aria-valuemax', String(totalSteps));
    track.setAttribute('aria-valuenow', String(step));

    const pct = Math.max(6, Math.min(100, Math.round(((step - 1) / (totalSteps - 1)) * 100)));
    const fill = document.createElement('div');
    fill.className = 'sf-progress-fill';
    fill.style.width = `${pct}%`;
    track.appendChild(fill);

    const stepTag = document.createElement('span');
    stepTag.className = 'sf-step-tag';
    stepTag.textContent = `${step}/${totalSteps}`;

    header.appendChild(backBtn);
    header.appendChild(track);
    header.appendChild(stepTag);
    return header;
  }

  function OptionCard({ iconSvg, title, subtitle, badge, selected, multi, index, onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sf-option-card${selected ? ' is-selected' : ''}${multi ? ' is-multi' : ''}`;
    btn.style.setProperty('--i', String(index || 0));
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');

    const checkIcon =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

    btn.innerHTML = `
      ${iconSvg ? `<span class="sf-option-icon" aria-hidden="true">${iconSvg}</span>` : ''}
      <span class="sf-option-copy">
        <span class="sf-option-title-row">
          <strong class="sf-option-title">${escapeHtml(title)}</strong>
          ${badge ? `<span class="sf-rec-badge">${escapeHtml(badge)}</span>` : ''}
        </span>
        ${subtitle ? `<span class="sf-option-sub">${escapeHtml(subtitle)}</span>` : ''}
      </span>
      <span class="sf-option-check" aria-hidden="true">${selected ? checkIcon : ''}</span>
    `;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function FluencyChart({ appName }) {
    const wrap = document.createElement('div');
    wrap.className = 'sf-chart-card';
    wrap.innerHTML = `
      <div class="sf-chart-legend">
        <span class="sf-legend-item sf-legend-ai"><span class="sf-legend-dot"></span>With ${escapeHtml(appName)}</span>
        <span class="sf-legend-item sf-legend-self"><span class="sf-legend-dot"></span>Self-Study Alone</span>
      </div>
      <svg class="sf-growth-svg" viewBox="0 0 340 190" aria-label="30-Day Fluency Growth Chart">
        <defs>
          <linearGradient id="sfAiAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0D9488" stop-opacity="0.24" />
            <stop offset="100%" stop-color="#0D9488" stop-opacity="0.01" />
          </linearGradient>
          <filter id="sfIndigoGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <line x1="28" y1="36" x2="318" y2="36" stroke="#E5E7EB" stroke-dasharray="4 4" />
        <line x1="28" y1="88" x2="318" y2="88" stroke="#E5E7EB" stroke-dasharray="4 4" />
        <line x1="28" y1="142" x2="318" y2="142" stroke="#E5E7EB" />

        <!-- Self-Study curve -->
        <path class="sf-curve-self" d="M 36 136 C 110 132, 200 124, 306 112" fill="none" stroke="#9CA3AF" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="6 5" />

        <!-- With App AI area & glowing upward curve -->
        <path class="sf-curve-area" d="M 36 136 C 110 126, 175 74, 306 30 L 306 142 L 36 142 Z" fill="url(#sfAiAreaGrad)" />
        <path class="sf-curve-ai" d="M 36 136 C 110 126, 175 74, 306 30" fill="none" stroke="#0D9488" stroke-width="4" stroke-linecap="round" filter="url(#sfIndigoGlow)" />

        <!-- Milestone markers -->
        <circle class="sf-m-dot sf-m-1" cx="36" cy="136" r="5" fill="#FFFFFF" stroke="#0D9488" stroke-width="3" />
        <circle class="sf-m-dot sf-m-2" cx="172" cy="83" r="5.5" fill="#FFFFFF" stroke="#0D9488" stroke-width="3" />
        <circle class="sf-m-dot sf-m-3" cx="306" cy="30" r="6.5" fill="#10B981" stroke="#FFFFFF" stroke-width="2.5" />

        <g class="sf-m-label sf-m-2">
          <rect x="122" y="50" width="100" height="22" rx="11" fill="#CCFBF1" />
          <text x="172" y="65" text-anchor="middle" fill="#0F766E" font-size="10.5" font-weight="700">Faster Flow</text>
        </g>

        <g class="sf-m-label sf-m-3">
          <rect x="220" y="4" width="98" height="22" rx="11" fill="#ECFDF5" />
          <text x="269" y="19" text-anchor="middle" fill="#059669" font-size="10.5" font-weight="700">Confident C1+</text>
        </g>

        <text x="36" y="164" text-anchor="middle" fill="#6B7280" font-size="11" font-weight="600">Day 1</text>
        <text x="172" y="164" text-anchor="middle" fill="#6B7280" font-size="11" font-weight="600">Day 15</text>
        <text x="306" y="164" text-anchor="middle" fill="#111827" font-size="11" font-weight="700">Day 30</text>
      </svg>
      <p class="sf-chart-caption">Daily spoken feedback eliminates hesitation 3x faster than passive study.</p>
    `;
    return wrap;
  }

  function ScoreRing({ label, value, color = '#0D9488', delayMs = 0 }) {
    const card = document.createElement('div');
    card.className = 'sf-score-ring-card';
    const pct = Math.max(0, Math.min(100, Number(value) || 0));
    const r = 28;
    const c = 2 * Math.PI * r;
    const targetOffset = c * (1 - pct / 100);

    card.innerHTML = `
      <div class="sf-ring-wrap">
        <svg class="sf-ring-svg" viewBox="0 0 72 72" aria-hidden="true">
          <circle class="sf-ring-track" cx="36" cy="36" r="${r}" />
          <circle class="sf-ring-fill" cx="36" cy="36" r="${r}" stroke="${color}"
            stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${c.toFixed(2)}" />
        </svg>
        <strong class="sf-ring-val">${pct}%</strong>
      </div>
      <span class="sf-ring-label">${escapeHtml(label)}</span>
    `;

    const fillEl = card.querySelector('.sf-ring-fill');
    setTimeout(() => {
      if (fillEl) fillEl.style.strokeDashoffset = targetOffset.toFixed(2);
    }, 60 + delayMs);

    return card;
  }

  function VoiceRecorder({ durationSec = 15, onComplete, onSkip, onError }) {
    const container = document.createElement('div');
    container.className = 'sf-recorder-box';

    const BAR_COUNT = 22;
    let isRecording = false;
    let secondsLeft = durationSec;
    let startTs = 0;
    let pointerDownTs = 0;
    let holdTriggered = false;
    let holdDetectTimer = null;
    let countdownTimer = null;
    let rafId = null;
    let mediaStream = null;
    let mediaRecorder = null;
    let audioCtx = null;
    let analyser = null;
    let recognition = null;
    let spokenTranscript = '';
    let maxAudioLevel = 0;
    let activeSpeechFrames = 0;
    let chunks = [];

    const barsHtml = Array.from({ length: BAR_COUNT }, () => '<span class="sf-wave-bar"></span>').join('');
    container.innerHTML = `
      <div class="sf-rec-timer-pill">
        <span class="sf-rec-dot"></span>
        <span id="sfRecTimerText">0:${String(durationSec).padStart(2, '0')}</span>
      </div>
      <div class="sf-waveform-row" id="sfWaveformRow" aria-hidden="true">${barsHtml}</div>
      <button type="button" id="sfMicActionBtn" class="sf-mic-btn" aria-label="Hold or tap to record">
        <span class="sf-mic-pulse"></span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
          <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
          <line x1="12" y1="19" x2="12" y2="22"/>
        </svg>
      </button>
      <p class="sf-mic-hint" id="sfMicHintText">Hold or tap to start speaking</p>
      <button type="button" id="sfSkipCheckBtn" class="sf-text-link">Skip for now</button>
    `;

    const timerText = container.querySelector('#sfRecTimerText');
    const waveBars = Array.from(container.querySelectorAll('.sf-wave-bar'));
    const micBtn = container.querySelector('#sfMicActionBtn');
    const hintText = container.querySelector('#sfMicHintText');
    const skipBtn = container.querySelector('#sfSkipCheckBtn');

    function cleanupMedia() {
      if (holdDetectTimer) clearTimeout(holdDetectTimer);
      if (countdownTimer) clearInterval(countdownTimer);
      if (rafId) cancelAnimationFrame(rafId);
      holdDetectTimer = null;
      countdownTimer = null;
      rafId = null;

      if (recognition) {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
        recognition = null;
      }
      if (mediaStream) {
        try {
          mediaStream.getTracks().forEach((t) => t.stop());
        } catch {
          // ignore
        }
        mediaStream = null;
      }
      if (audioCtx) {
        try {
          audioCtx.close();
        } catch {
          // ignore
        }
        audioCtx = null;
      }
      analyser = null;
    }

    function animateWaveform() {
      if (!isRecording) return;
      let freqData = null;
      if (analyser) {
        freqData = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i++) {
          sum += freqData[i];
        }
        const avgAmp = freqData.length ? sum / freqData.length : 0;
        if (avgAmp > maxAudioLevel) maxAudioLevel = avgAmp;
        if (avgAmp > 7) activeSpeechFrames += 1;
      }

      waveBars.forEach((bar, idx) => {
        let level = 0.16;
        if (freqData) {
          const bin = Math.min(freqData.length - 1, Math.floor((idx / BAR_COUNT) * (freqData.length * 0.65)));
          level = Math.max(0.16, Math.min(1, freqData[bin] / 180));
        }
        bar.style.transform = `scaleY(${level.toFixed(2)})`;
      });

      rafId = requestAnimationFrame(animateWaveform);
    }

    function finishRecording() {
      if (!isRecording) return;
      isRecording = false;
      container.classList.remove('is-recording');
      micBtn.disabled = true;
      const elapsedSec = Math.max(2, Math.round((Date.now() - startTs) / 1000));
      if (recognition) {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
      }

      const dispatchResult = (blob) => {
        const finalTranscript = spokenTranscript.trim();
        const peak = maxAudioLevel;
        const frames = activeSpeechFrames;
        cleanupMedia();
        onComplete({
          audioBlob: blob,
          durationSec: elapsedSec,
          transcript: finalTranscript,
          maxAudioLevel: peak,
          activeSpeechFrames: frames,
        });
      };

      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        const mime = mediaRecorder.mimeType || 'audio/webm';
        mediaRecorder.onstop = () => {
          const blob = chunks.length ? new Blob(chunks, { type: mime }) : null;
          setTimeout(() => dispatchResult(blob), 180);
        };
        try {
          mediaRecorder.stop();
        } catch {
          dispatchResult(null);
        }
      } else {
        dispatchResult(null);
      }
    }

    async function beginRecording() {
      if (isRecording) return;
      isRecording = true;
      secondsLeft = durationSec;
      startTs = Date.now();
      chunks = [];
      spokenTranscript = '';
      maxAudioLevel = 0;
      activeSpeechFrames = 0;
      container.classList.add('is-recording');
      skipBtn.classList.add('hidden');
      timerText.textContent = `0:${String(secondsLeft).padStart(2, '0')}`;
      hintText.textContent = 'Listening... tap again when done';

      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Microphone unavailable');
        }
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          const src = audioCtx.createMediaStreamSource(streamOrFallback(mediaStream));
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
        }
        if (global.MediaRecorder) {
          mediaRecorder = new MediaRecorder(mediaStream);
          mediaRecorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunks.push(ev.data);
          };
          mediaRecorder.start(250);
        }
        const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
        if (SpeechRec) {
          recognition = new SpeechRec();
          recognition.lang = 'en-IN';
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.onresult = (event) => {
            let text = '';
            for (let i = 0; i < event.results.length; i++) {
              const part = event.results[i][0]?.transcript || '';
              if (part) text += (text ? ' ' : '') + part.trim();
            }
            spokenTranscript = text.trim();
          };
          try {
            recognition.start();
          } catch {
            // ignore
          }
        }
      } catch {
        isRecording = false;
        container.classList.remove('is-recording');
        skipBtn.classList.remove('hidden');
        cleanupMedia();
        if (typeof onError === 'function') {
          onError({
            code: 'no_speech',
            message: 'No speech detected. Check your microphone and try speaking again.',
          });
        }
        return;
      }

      if (!isRecording) {
        cleanupMedia();
        return;
      }

      animateWaveform();
      countdownTimer = setInterval(() => {
        secondsLeft -= 1;
        timerText.textContent = `0:${String(Math.max(0, secondsLeft)).padStart(2, '0')}`;
        if (secondsLeft <= 0) {
          finishRecording();
        }
      }, 1000);
    }

    function streamOrFallback(stream) {
      return stream;
    }

    // Support both Press-and-Hold (>400ms) and Tap-to-Start / Tap-to-Stop
    micBtn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (isRecording) {
        finishRecording();
        return;
      }
      pointerDownTs = Date.now();
      holdTriggered = false;
      holdDetectTimer = setTimeout(() => {
        holdTriggered = true;
      }, 420);
      beginRecording();
    });

    micBtn.addEventListener('pointerup', () => {
      if (holdDetectTimer) {
        clearTimeout(holdDetectTimer);
        holdDetectTimer = null;
      }
      if (isRecording && holdTriggered && Date.now() - pointerDownTs >= 900) {
        finishRecording();
      }
    });

    micBtn.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        if (isRecording) finishRecording();
        else beginRecording();
      }
    });

    skipBtn.addEventListener('click', () => {
      isRecording = false;
      cleanupMedia();
      if (typeof onSkip === 'function') onSkip();
    });

    container._cleanup = cleanupMedia;
    return container;
  }

  function PlanLoader({ appName, goal, level, dailyCommitment, onComplete }) {
    const wrap = document.createElement('div');
    wrap.className = 'sf-loader-screen';
    const r = 56;
    const c = 2 * Math.PI * r;

    const steps = [
      'Analyzing your speaking baseline...',
      `Matching exercises to your ${goal || 'speaking goal'}...`,
      `Calibrating ${appName} feedback to ${level || 'your level'}...`,
      `Creating your ${dailyCommitment || '10 min/day'} daily routine...`,
    ];

    wrap.innerHTML = `
      <div class="sf-loader-ring-wrap">
        <svg class="sf-loader-svg" viewBox="0 0 136 136" aria-hidden="true">
          <circle class="sf-loader-track" cx="68" cy="68" r="${r}" />
          <circle id="sfLoaderArc" class="sf-loader-arc" cx="68" cy="68" r="${r}"
            stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${c.toFixed(2)}" />
        </svg>
        <strong id="sfLoaderPct" class="sf-loader-pct">0%</strong>
      </div>
      <h2 class="sf-loader-title">Building your personal plan</h2>
      <ul class="sf-checklist">
        ${steps
          .map(
            (text, idx) => `
          <li class="sf-check-item" data-idx="${idx}">
            <span class="sf-check-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </span>
            <span>${escapeHtml(text)}</span>
          </li>`
          )
          .join('')}
      </ul>
    `;

    const arcEl = wrap.querySelector('#sfLoaderArc');
    const pctEl = wrap.querySelector('#sfLoaderPct');
    const items = Array.from(wrap.querySelectorAll('.sf-check-item'));
    const DURATION_MS = 3500;
    const startTime = performance.now();
    let rafId = null;
    let doneTimeout = null;
    let cancelled = false;

    function tick(now) {
      if (cancelled) return;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / DURATION_MS);
      const pct = Math.round(progress * 100);

      if (pctEl) pctEl.textContent = `${pct}%`;
      if (arcEl) arcEl.style.strokeDashoffset = (c * (1 - progress)).toFixed(2);

      const thresholds = [0.15, 0.42, 0.68, 0.92];
      items.forEach((li, i) => {
        if (progress >= thresholds[i]) {
          li.classList.add('is-done');
        } else if (i === 0 || progress >= thresholds[i - 1]) {
          li.classList.add('is-active');
        }
      });

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        doneTimeout = setTimeout(() => {
          if (!cancelled && typeof onComplete === 'function') onComplete();
        }, 180);
      }
    }

    rafId = requestAnimationFrame(tick);
    wrap._cleanup = () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (doneTimeout) clearTimeout(doneTimeout);
    };
    return wrap;
  }

  // =========================================================================
  // Stateful Onboarding Controller
  // =========================================================================
  function createOnboardingController(options = {}) {
    const TOTAL_STEPS = 10;
    const state = {
      step: 1,
      direction: 'forward',
      goal: null,
      level: null,
      challenges: [],
      dailyCommitment: null,
      baselineScore: null,
      voiceError: null,
      isAnalyzing: false,
    };

    let overlayEl = null;
    let shellEl = null;
    let activeCleanup = null;

    function isCompleted() {
      try {
        return localStorage.getItem(APP_CONFIG.STORAGE_DONE_KEY) === 'true';
      } catch {
        return false;
      }
    }

    function clearPersisted() {
      try {
        localStorage.removeItem(APP_CONFIG.STORAGE_DATA_KEY);
        localStorage.removeItem(APP_CONFIG.STORAGE_DONE_KEY);
      } catch {
        // ignore
      }
    }

    function countRealWords(text) {
      return String(text || '')
        .trim()
        .split(/\s+/)
        .filter((w) => /[A-Za-z0-9']/.test(w)).length;
    }

    async function analyzeVoiceCheck({ audioBlob, durationSec, transcript, maxAudioLevel, activeSpeechFrames }) {
      state.voiceError = null;
      const cleanTranscript = String(transcript || '').trim();
      const hasAudio = Boolean(audioBlob && audioBlob.size > 0);
      const micWasSilent = typeof maxAudioLevel === 'number' && maxAudioLevel < 6 && activeSpeechFrames < 4;

      if ((!hasAudio || micWasSilent) && !cleanTranscript) {
        state.voiceError = {
          code: 'no_speech',
          message: 'No speech detected. Check your microphone and try speaking again.',
        };
        render();
        return;
      }

      if (cleanTranscript && countRealWords(cleanTranscript) < 5) {
        state.voiceError = {
          code: 'too_short',
          message: "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
        };
        render();
        return;
      }

      state.isAnalyzing = true;
      render();

      const minDelay = new Promise((resolve) => setTimeout(resolve, 1000));
      let apiResp = null;

      if (typeof options.evaluateAudio === 'function') {
        try {
          const timeoutPromise = new Promise((resolve) =>
            setTimeout(() => resolve({ ok: false, errorCode: 'timeout', message: 'Unable to analyze right now. Please tap to retry.' }), 22000)
          );
          apiResp = await Promise.race([
            options.evaluateAudio({ topic: CHECK_PROMPT, audioBlob, durationSec, transcript: cleanTranscript }),
            timeoutPromise,
          ]);
        } catch {
          apiResp = { ok: false, errorCode: 'server_error', message: 'Unable to analyze right now. Please tap to retry.' };
        }
      } else {
        apiResp = { ok: false, errorCode: 'server_error', message: 'Unable to analyze right now. Please tap to retry.' };
      }

      await minDelay;
      state.isAnalyzing = false;

      if (apiResp && apiResp.ok && apiResp.analysis && apiResp.analysis.pillars) {
        const a = apiResp.analysis;
        const resolvedTranscript = String(a.transcript || cleanTranscript || '').trim();
        if (countRealWords(resolvedTranscript) < 5) {
          state.voiceError = {
            code: 'too_short',
            message: "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
          };
          render();
          return;
        }
        state.baselineScore = {
          band: String(a.band),
          overall: Number(a.scores?.overall ?? a.overall ?? 0),
          levelTag: state.level || 'Measured',
          wpm: Number(a.wpm || 0),
          pillars: {
            fluency: Number(a.pillars.fluency || 0),
            pronunciation: Number(a.pillars.pronunciation || 0),
            vocabulary: Number(a.pillars.vocabulary || 0),
            grammar: Number(a.pillars.grammar || 0),
          },
          insight: String(a.verdict || ''),
          transcript: resolvedTranscript,
          source: 'ai',
          skipped: false,
        };
        goToStep(8, 'forward');
        return;
      }

      if (apiResp && apiResp.errorCode === 'no_speech') {
        state.voiceError = {
          code: 'no_speech',
          message: 'No speech detected. Check your microphone and try speaking again.',
        };
      } else if (apiResp && apiResp.errorCode === 'too_short') {
        state.voiceError = {
          code: 'too_short',
          message: "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
        };
      } else {
        state.voiceError = {
          code: 'server_error',
          message: (apiResp && apiResp.message) || 'Unable to analyze right now. Please tap to retry.',
        };
      }
      render();
    }

    function goToStep(nextStep, dir = 'forward') {
      if (activeCleanup) {
        activeCleanup();
        activeCleanup = null;
      }
      state.direction = dir;
      state.step = Math.max(1, Math.min(TOTAL_STEPS, nextStep));
      render();
    }

    function handleBack() {
      if (state.isAnalyzing) return;
      if (state.step === 10) {
        const target = state.baselineScore && !state.baselineScore.skipped ? 8 : 7;
        goToStep(target, 'backward');
        return;
      }
      if (state.step > 1) {
        goToStep(state.step - 1, 'backward');
      }
    }

    function finishOnboarding() {
      const levelObj = SPEAKING_LEVELS.find((l) => l.id === state.level) || SPEAKING_LEVELS[1];
      const payload = {
        appName: APP_CONFIG.APP_NAME,
        goal: state.goal || PRIMARY_GOALS[0].id,
        level: levelObj.id,
        targetLevel: levelObj.targetLevel,
        challenges: state.challenges.length ? [...state.challenges] : [SPEAKING_CHALLENGES[0].id],
        dailyCommitment: state.dailyCommitment || '10 min/day',
        baselineScore: state.baselineScore,
        completedAt: new Date().toISOString(),
      };

      try {
        localStorage.setItem(APP_CONFIG.STORAGE_DATA_KEY, JSON.stringify(payload));
        localStorage.setItem(APP_CONFIG.STORAGE_DONE_KEY, 'true');
      } catch {
        // ignore
      }

      close();
      if (typeof options.onComplete === 'function') {
        options.onComplete(payload);
      }
    }

    function createContinueFooter(label, enabled, onClick) {
      const footer = document.createElement('div');
      footer.className = 'sf-footer';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sf-cta-btn';
      btn.textContent = label;
      btn.disabled = !enabled;
      btn.addEventListener('click', onClick);
      footer.appendChild(btn);
      return footer;
    }

    function renderStepBody() {
      const body = document.createElement('div');
      body.className = `sf-screen-body sf-slide-${state.direction}`;

      // Screen 1: Welcome / Hook
      if (state.step === 1) {
        body.classList.add('sf-welcome-screen');
        body.innerHTML = `
          <div class="sf-welcome-top">
            <div class="sf-brand-pill">
              <span class="sf-brand-mark">${escapeHtml(APP_CONFIG.APP_NAME.charAt(0))}</span>
              <span>${escapeHtml(APP_CONFIG.APP_NAME)}</span>
            </div>
            <div class="sf-orb-stage" aria-hidden="true">
              <div class="sf-orb-ring sf-orb-ring-outer"></div>
              <div class="sf-orb-ring sf-orb-ring-inner"></div>
              <div class="sf-voice-orb">
                <div class="sf-orb-bars">
                  <span></span><span></span><span></span><span></span><span></span>
                </div>
              </div>
            </div>
            <div class="sf-social-proof">4.8★ Rating • 100K+ Speakers Improving Daily</div>
            <h1 class="sf-hero-title">Speak English with Confidence. Your 24/7 AI Speaking Coach.</h1>
            <p class="sf-hero-sub">Get real-time band scoring, cut filler words, and practice realistic conversations anytime.</p>
          </div>
        `;
        const footer = document.createElement('div');
        footer.className = 'sf-footer sf-footer-stack';

        const startBtn = document.createElement('button');
        startBtn.type = 'button';
        startBtn.id = 'sfGetStartedBtn';
        startBtn.className = 'sf-cta-btn';
        startBtn.textContent = 'Get Started';
        startBtn.addEventListener('click', () => goToStep(2, 'forward'));

        const loginBtn = document.createElement('button');
        loginBtn.type = 'button';
        loginBtn.id = 'sfAlreadyAccountBtn';
        loginBtn.className = 'sf-text-link';
        loginBtn.textContent = 'I already have an account';
        loginBtn.addEventListener('click', () => {
          if (typeof options.onAlreadyHaveAccount === 'function') {
            options.onAlreadyHaveAccount();
          }
        });

        footer.appendChild(startBtn);
        footer.appendChild(loginBtn);
        body.appendChild(footer);
        return body;
      }

      // Screen 2: Primary Goal
      if (state.step === 2) {
        body.innerHTML = `
          <div class="sf-step-head">
            <h2>Why do you want to improve your spoken English?</h2>
            <p>We’ll tailor your roleplay topics and daily drills around this goal.</p>
          </div>
          <div class="sf-options-list" id="sfGoalOptions"></div>
        `;
        const list = body.querySelector('#sfGoalOptions');
        PRIMARY_GOALS.forEach((g, idx) => {
          list.appendChild(
            OptionCard({
              iconSvg: g.icon,
              title: g.title,
              subtitle: g.subtitle,
              selected: state.goal === g.id,
              index: idx,
              onClick: () => {
                state.goal = g.id;
                render();
              },
            })
          );
        });
        body.appendChild(createContinueFooter('Continue', Boolean(state.goal), () => goToStep(3, 'forward')));
        return body;
      }

      // Screen 3: Current Speaking Level
      if (state.step === 3) {
        body.innerHTML = `
          <div class="sf-step-head">
            <h2>How would you rate your current spoken English?</h2>
            <p>Helps calibrate your speech clarity score and coaching depth.</p>
          </div>
          <div class="sf-options-list" id="sfLevelOptions"></div>
        `;
        const list = body.querySelector('#sfLevelOptions');
        SPEAKING_LEVELS.forEach((lvl, idx) => {
          list.appendChild(
            OptionCard({
              iconSvg: signalBarsSvg(lvl.bars),
              title: lvl.title,
              subtitle: lvl.subtitle,
              selected: state.level === lvl.id,
              index: idx,
              onClick: () => {
                state.level = lvl.id;
                render();
              },
            })
          );
        });
        body.appendChild(createContinueFooter('Continue', Boolean(state.level), () => goToStep(4, 'forward')));
        return body;
      }

      // Screen 4: Biggest Speaking Challenges (Multi-select 1–3)
      if (state.step === 4) {
        const count = state.challenges.length;
        body.innerHTML = `
          <div class="sf-step-head">
            <div class="sf-title-count-row">
              <h2>What holds you back the most when speaking?</h2>
              <span class="sf-count-pill">${count}/3 selected</span>
            </div>
            <p>Select 1 to 3 challenges you want to fix first.</p>
          </div>
          <div class="sf-options-list sf-options-compact" id="sfChallengeOptions"></div>
        `;
        const list = body.querySelector('#sfChallengeOptions');
        SPEAKING_CHALLENGES.forEach((ch, idx) => {
          const isSel = state.challenges.includes(ch.id);
          list.appendChild(
            OptionCard({
              iconSvg: ch.icon,
              title: ch.title,
              selected: isSel,
              multi: true,
              index: idx,
              onClick: () => {
                if (isSel) {
                  state.challenges = state.challenges.filter((c) => c !== ch.id);
                } else if (state.challenges.length < 3) {
                  state.challenges = [...state.challenges, ch.id];
                } else {
                  state.challenges = [...state.challenges.slice(1), ch.id];
                }
                render();
              },
            })
          );
        });
        body.appendChild(
          createContinueFooter('Continue', state.challenges.length >= 1 && state.challenges.length <= 3, () =>
            goToStep(5, 'forward')
          )
        );
        return body;
      }

      // Screen 5: Daily Practice Commitment
      if (state.step === 5) {
        const selectedObj = DAILY_COMMITMENTS.find((d) => d.id === state.dailyCommitment);
        body.innerHTML = `
          <div class="sf-step-head">
            <h2>How much time can you practice daily?</h2>
            <p>Short daily speaking beats cramming once a week.</p>
          </div>
          <div class="sf-options-list" id="sfDailyOptions"></div>
          <div class="sf-micro-banner${selectedObj ? ' is-active' : ''}" id="sfDailyMicroCopy">
            ${escapeHtml(selectedObj ? selectedObj.microCopy : 'Pick a daily commitment to see your 3-week outlook.')}
          </div>
        `;
        const list = body.querySelector('#sfDailyOptions');
        DAILY_COMMITMENTS.forEach((item, idx) => {
          list.appendChild(
            OptionCard({
              title: item.title,
              subtitle: item.subtitle,
              badge: item.badge,
              selected: state.dailyCommitment === item.id,
              index: idx,
              onClick: () => {
                state.dailyCommitment = item.id;
                render();
              },
            })
          );
        });
        body.appendChild(
          createContinueFooter('Continue', Boolean(state.dailyCommitment), () => goToStep(6, 'forward'))
        );
        return body;
      }

      // Screen 6: 30-Day Fluency Growth Interstitial
      if (state.step === 6) {
        body.innerHTML = `
          <div class="sf-step-head">
            <h2>Your English fluency, 30 days from now</h2>
            <p>See how consistent ${escapeHtml(state.dailyCommitment || '10 min/day')} practice compounds.</p>
          </div>
        `;
        body.appendChild(FluencyChart({ appName: APP_CONFIG.APP_NAME }));
        body.appendChild(createContinueFooter('Continue', true, () => goToStep(7, 'forward')));
        return body;
      }

      // Screen 7: Interactive 15-Second Voice Check ("Aha!" Moment)
      if (state.step === 7) {
        if (state.isAnalyzing) {
          body.classList.add('sf-analyzing-screen');
          body.innerHTML = `
            <div class="sf-analyzing-card">
              <div class="sf-spinner" aria-hidden="true"></div>
              <h2>Analyzing your speech...</h2>
              <p>Checking pacing, clarity, vocabulary, and grammar accuracy.</p>
            </div>
          `;
          return body;
        }

        if (state.voiceError) {
          body.innerHTML = `
            <div class="sf-step-head">
              <h2>Let's check your speaking baseline</h2>
              <p>Tap or hold the mic and answer naturally—there are no wrong answers.</p>
            </div>
            <div class="sf-prompt-card">
              <span class="sf-prompt-kicker">Speak for 10–15 seconds about:</span>
              <p class="sf-prompt-text">${escapeHtml(CHECK_PROMPT)}</p>
            </div>
            <div class="sf-voice-error-box" role="alert">
              <p>${escapeHtml(state.voiceError.message)}</p>
              <div class="sf-voice-error-actions">
                <button type="button" id="sfRetryVoiceBtn" class="sf-cta-btn">Try Again</button>
                <button type="button" id="sfSkipErrorBtn" class="sf-text-link">Skip for now</button>
              </div>
            </div>
          `;
          body.querySelector('#sfRetryVoiceBtn')?.addEventListener('click', () => {
            state.voiceError = null;
            render();
          });
          body.querySelector('#sfSkipErrorBtn')?.addEventListener('click', () => {
            state.voiceError = null;
            state.baselineScore = { skipped: true, source: 'skipped' };
            goToStep(9, 'forward');
          });
          return body;
        }

        body.innerHTML = `
          <div class="sf-step-head">
            <h2>Let's check your speaking baseline</h2>
            <p>Tap or hold the mic and answer naturally—there are no wrong answers.</p>
          </div>
          <div class="sf-prompt-card">
            <span class="sf-prompt-kicker">Speak for 10–15 seconds about:</span>
            <p class="sf-prompt-text">${escapeHtml(CHECK_PROMPT)}</p>
          </div>
        `;

        const recorder = VoiceRecorder({
          durationSec: 15,
          onComplete: (res) => analyzeVoiceCheck(res),
          onError: (err) => {
            state.voiceError = err;
            render();
          },
          onSkip: () => {
            state.voiceError = null;
            state.baselineScore = { skipped: true, source: 'skipped' };
            goToStep(9, 'forward');
          },
        });
        activeCleanup = recorder._cleanup;
        body.appendChild(recorder);
        return body;
      }

      // Screen 8: Instant AI Speech Feedback (Real Data Only)
      if (state.step === 8) {
        const score = state.baselineScore;
        if (!score || score.source !== 'ai') {
          state.step = 7;
          return renderStepBody();
        }
        body.innerHTML = `
          <div class="sf-step-head">
            <h2>Your Speaking Baseline Report</h2>
            <p>Measured from your voice check—your starting benchmark.</p>
          </div>
          <div class="sf-overall-badge-card">
            <span class="sf-band-badge">Band ${escapeHtml(score.band)}</span>
            <strong class="sf-overall-line">${escapeHtml(String(score.overall))}/100 • ${escapeHtml(String(score.wpm || '--'))} WPM</strong>
          </div>
          <div class="sf-rings-grid" id="sfScoreRingsGrid"></div>
          ${
            score.transcript
              ? `<div class="sf-insight-card">
                   <div class="sf-insight-head"><strong>What You Said</strong></div>
                   <p>${escapeHtml(score.transcript)}</p>
                 </div>`
              : ''
          }
          <div class="sf-insight-card">
            <div class="sf-insight-head">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              <strong>Quick AI Insight</strong>
            </div>
            <p>${escapeHtml(score.insight)}</p>
          </div>
        `;
        const grid = body.querySelector('#sfScoreRingsGrid');
        grid.appendChild(ScoreRing({ label: 'Fluency', value: score.pillars.fluency, color: '#0D9488', delayMs: 0 }));
        grid.appendChild(ScoreRing({ label: 'Pronunciation', value: score.pillars.pronunciation, color: '#10B981', delayMs: 90 }));
        grid.appendChild(ScoreRing({ label: 'Vocabulary', value: score.pillars.vocabulary, color: '#FF6B4A', delayMs: 180 }));
        grid.appendChild(ScoreRing({ label: 'Grammar', value: score.pillars.grammar, color: '#10B981', delayMs: 270 }));

        body.appendChild(createContinueFooter('Build My Personal Plan', true, () => goToStep(9, 'forward')));
        return body;
      }

      // Screen 9: Personalized Plan Generation (3.5s Loader)
      if (state.step === 9) {
        const loader = PlanLoader({
          appName: APP_CONFIG.APP_NAME,
          goal: state.goal,
          level: state.level,
          dailyCommitment: state.dailyCommitment,
          onComplete: () => goToStep(10, 'forward'),
        });
        activeCleanup = loader._cleanup;
        body.appendChild(loader);
        return body;
      }

      // Screen 10: Custom Plan Reveal & Handoff
      const levelObj = SPEAKING_LEVELS.find((l) => l.id === state.level) || SPEAKING_LEVELS[1];
      const challengesHtml = (state.challenges.length ? state.challenges : [SPEAKING_CHALLENGES[0].id])
        .map((c) => `<span class="sf-focus-chip">${escapeHtml(c)}</span>`)
        .join('');

      body.innerHTML = `
        <div class="sf-reveal-hero">
          <div class="sf-reveal-check" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h2>Your Personal ${escapeHtml(APP_CONFIG.APP_NAME)} Plan is Ready!</h2>
          <p>Everything is calibrated to your voice, level, and schedule.</p>
        </div>

        <div class="sf-plan-summary-card">
          <div class="sf-summary-row">
            <span class="sf-summary-label">Primary Goal</span>
            <strong class="sf-summary-val">${escapeHtml(state.goal || PRIMARY_GOALS[0].id)}</strong>
          </div>
          <div class="sf-summary-row">
            <span class="sf-summary-label">Level Path</span>
            <strong class="sf-summary-val">${escapeHtml(levelObj.id)} → <span class="sf-target-accent">${escapeHtml(levelObj.targetLevel)}</span></strong>
          </div>
          <div class="sf-summary-row">
            <span class="sf-summary-label">Daily Commitment</span>
            <strong class="sf-summary-val">${escapeHtml(state.dailyCommitment || '10 min/day')}</strong>
          </div>
          <div class="sf-summary-row sf-summary-row-col">
            <span class="sf-summary-label">Focus Areas</span>
            <div class="sf-focus-chips">${challengesHtml}</div>
          </div>
        </div>
      `;

      body.appendChild(createContinueFooter('Start Practicing Now', true, finishOnboarding));
      return body;
    }

    function render() {
      if (!shellEl) return;
      if (activeCleanup) {
        activeCleanup();
        activeCleanup = null;
      }
      shellEl.innerHTML = '';

      if (state.step > 1) {
        shellEl.appendChild(
          ProgressHeader({
            step: state.step,
            totalSteps: TOTAL_STEPS,
            canGoBack: !state.isAnalyzing && state.step !== 9,
            onBack: handleBack,
          })
        );
      }

      shellEl.appendChild(renderStepBody());
    }

    function ensureOverlay() {
      if (overlayEl) return;
      overlayEl = document.getElementById('onboardingFlowOverlay');
      if (!overlayEl) {
        overlayEl = document.createElement('div');
        overlayEl.id = 'onboardingFlowOverlay';
        overlayEl.className = 'sf-overlay hidden';
        overlayEl.setAttribute('role', 'dialog');
        overlayEl.setAttribute('aria-modal', 'true');
        overlayEl.setAttribute('aria-label', `${APP_CONFIG.APP_NAME} Onboarding`);
        document.body.appendChild(overlayEl);
      }
      overlayEl.innerHTML = '<div class="sf-shell" id="sfOnboardingShell"></div>';
      shellEl = overlayEl.querySelector('#sfOnboardingShell');
    }

    function open(startStep = 1) {
      ensureOverlay();
      state.step = startStep;
      state.isAnalyzing = false;
      state.direction = 'forward';
      overlayEl.classList.remove('hidden');
      document.body.classList.add('sf-onboarding-open');
      render();
    }

    function close() {
      if (activeCleanup) {
        activeCleanup();
        activeCleanup = null;
      }
      if (overlayEl) {
        overlayEl.classList.add('hidden');
      }
      document.body.classList.remove('sf-onboarding-open');
    }

    return {
      APP_CONFIG,
      open,
      close,
      isCompleted,
      clearPersisted,
      components: {
        ProgressHeader,
        OptionCard,
        FluencyChart,
        VoiceRecorder,
        ScoreRing,
        PlanLoader,
      },
    };
  }

  global.VerboOnboarding = {
    APP_CONFIG,
    createOnboardingController,
  };
})(window);
