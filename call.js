(function (global) {
  'use strict';

  const SpeechRecognitionCtor = global.SpeechRecognition || global.webkitSpeechRecognition || null;
  const SILENCE_MS = 1600;
  const MAX_CALL_MS = 20 * 60 * 1000;

  let active = false;
  let phase = 'idle';
  let muted = false;
  let recognition = null;
  let silenceTimer = null;
  let restartTimer = null;
  let elapsedTimer = null;
  let startedAt = 0;
  let theme = '';
  let turns = [];
  let history = [];
  let userWords = 0;
  let userTurns = 0;
  let speechMs = 0;
  let turnSpeechStart = 0;
  let interimText = '';
  let lastAnalysis = null;
  let reportSaved = false;
  let speakToken = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function bridge() {
    return global.VerboBridge || null;
  }

  function learnerName() {
    const state = bridge()?.getState?.();
    const name = String(state?.learnerProfile?.name || '').trim();
    return name || '';
  }

  function setStatus(text) {
    const el = $('callStatusText');
    if (el) el.textContent = text;
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateTimer() {
    if (!startedAt) return;
    const el = $('callTimer');
    if (el) el.textContent = formatClock(Date.now() - startedAt);
  }

  function scrollTranscript() {
    const box = $('callTranscript');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function appendBubble(role, text, opts = {}) {
    const box = $('callTranscript');
    if (!box) return null;
    const row = document.createElement('div');
    row.className = `call-bubble call-bubble-${role}${opts.pending ? ' is-pending' : ''}`;
    if (role === 'sarah') {
      const who = document.createElement('span');
      who.className = 'call-bubble-who';
      who.textContent = 'Sarah';
      row.appendChild(who);
    }
    const body = document.createElement('p');
    body.textContent = text;
    row.appendChild(body);
    box.appendChild(row);
    scrollTranscript();
    return row;
  }

  function setInterim(text) {
    interimText = text;
    const el = $('callInterim');
    if (!el) return;
    if (!text) {
      el.classList.add('hidden');
      el.textContent = '';
    } else {
      el.classList.remove('hidden');
      el.textContent = text;
    }
  }

  function clearTimers() {
    if (silenceTimer) clearTimeout(silenceTimer);
    if (restartTimer) clearTimeout(restartTimer);
    silenceTimer = null;
    restartTimer = null;
  }

  function stopRecognition() {
    clearTimers();
    if (recognition) {
      try {
        recognition.onend = null;
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.abort();
      } catch {
        // ignore
      }
      recognition = null;
    }
  }

  function resetSessionState() {
    active = false;
    phase = 'idle';
    muted = false;
    clearTimers();
    stopRecognition();
    if (elapsedTimer) clearInterval(elapsedTimer);
    elapsedTimer = null;
    startedAt = 0;
    turns = [];
    history = [];
    userWords = 0;
    userTurns = 0;
    speechMs = 0;
    turnSpeechStart = 0;
    interimText = '';
    lastAnalysis = null;
    reportSaved = false;
    speakToken += 1;
  }

  function showScreen(screen) {
    const intro = $('callIntro');
    const live = $('callLive');
    const report = $('callReport');
    intro?.classList.toggle('hidden', screen !== 'intro');
    live?.classList.toggle('hidden', screen !== 'live');
    report?.classList.toggle('hidden', screen !== 'report');
  }

  function openCall({ theme: callTheme } = {}) {
    const overlay = $('callOverlay');
    if (!overlay) return;
    resetSessionState();
    theme = String(callTheme || '').trim();
    overlay.classList.remove('hidden');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('call-open');
    showScreen('intro');
    const themeLine = $('callIntroTheme');
    if (themeLine) themeLine.textContent = theme ? `Today's focus: ${theme}` : '';
    const micNote = $('callMicNote');
    if (micNote) {
      micNote.textContent = SpeechRecognitionCtor
        ? 'Hands-free: just speak, pause when you finish your thought, and Sarah replies.'
        : 'Voice input is not supported in this browser — type your replies below and Sarah still speaks out loud.';
    }
  }

  function closeCall() {
    resetSessionState();
    const overlay = $('callOverlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('call-open');
    bridge()?.stopAudio?.();
  }

  function beginCall() {
    resetSessionState();
    active = true;
    phase = 'greeting';
    startedAt = Date.now();
    showScreen('live');
    const box = $('callTranscript');
    if (box) box.innerHTML = '';
    setInterim('');
    setStatus('Connecting to Sarah…');
    elapsedTimer = setInterval(() => {
      updateTimer();
      if (active && Date.now() - startedAt > MAX_CALL_MS) endCall();
    }, 1000);
    updateTimer();

    const name = learnerName();
    const hello = name ? `Hi ${name}!` : 'Hi there!';
    const greeting = theme
      ? `${hello} It's Sarah. Today we'll practise: ${theme}. Start whenever you are ready — I'll wait until you pause.`
      : `${hello} It's Sarah. I'm all ears. Tell me how your day is going, or jump into anything you'd like to practise. I'll wait until you pause.`;
    turns.push({ role: 'sarah', text: greeting, at: Date.now() });
    appendBubble('sarah', greeting);
    history.push({ role: 'assistant', content: greeting });
    speakAsSarah(greeting).then(() => {
      if (!active) return;
      phase = 'listening';
      setStatus(SpeechRecognitionCtor ? 'Listening — speak when ready' : 'Type your reply below');
      startListening();
    });
  }

  function speakAsSarah(text) {
    const b = bridge();
    const token = ++speakToken;
    if (!b || typeof b.speak !== 'function') return Promise.resolve();
    const words = String(text || '').split(/\s+/).length;
    const maxWait = Math.min(45000, 3500 + words * 520);
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        resolve();
      };
      const guard = setTimeout(done, maxWait);
      b.speak(text, { avatarId: 'sarah-coach' }).then(() => {
        if (token === speakToken) done();
      }).catch(done);
    });
  }

  function startListening() {
    if (!active || muted || phase !== 'listening' || !SpeechRecognitionCtor) return;
    stopRecognition();
    try {
      const rec = new SpeechRecognitionCtor();
      recognition = rec;
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;
      let finalText = '';
      let sawSpeech = false;

      rec.onresult = (event) => {
        if (!active || phase !== 'listening') return;
        let interim = '';
        let finalPart = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0]?.transcript || '';
          if (res.isFinal) finalPart += ` ${txt}`;
          else interim += ` ${txt}`;
        }
        const combined = `${finalText}${finalPart}${interim}`.trim();
        if (combined && combined !== interimText) {
          if (!sawSpeech) {
            sawSpeech = true;
            turnSpeechStart = Date.now();
            setStatus('Listening — I heard you');
          }
          setInterim(combined);
          scheduleSilence(combined);
        }
      };

      rec.onerror = (event) => {
        const code = event?.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setStatus('Microphone blocked — type your reply below');
          muted = true;
          updateMuteButton();
        } else if (code === 'no-speech' || code === 'aborted') {
          // benign; onend will restart
        } else if (code !== 'network') {
          setStatus('Mic hiccup — still listening');
        }
      };

      rec.onend = () => {
        recognition = null;
        if (!active || phase !== 'listening' || muted) return;
        if (interimText) scheduleSilence(interimText);
        restartTimer = setTimeout(() => {
          if (active && phase === 'listening' && !muted && !recognition) startListening();
        }, 300);
      };

      rec.start();
    } catch {
      restartTimer = setTimeout(() => {
        if (active && phase === 'listening' && !muted && !recognition) startListening();
      }, 700);
    }
  }

  function scheduleSilence(text) {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      const pending = String(text || interimText || '').trim();
      if (pending) finalizeTurn(pending);
    }, SILENCE_MS);
  }

  function finalizeTurn(text) {
    if (!active || phase !== 'listening') return;
    const clean = String(text || '').trim();
    if (!clean) return;
    if (turnSpeechStart > 0) {
      speechMs += Math.max(800, Date.now() - turnSpeechStart);
      turnSpeechStart = 0;
    }
    stopRecognition();
    setInterim('');
    processTurn(clean);
  }

  async function processTurn(text) {
    if (!active) return;
    phase = 'thinking';
    muted = false;
    updateMuteButton();
    const clean = String(text || '').trim();
    if (!clean) return;
    userTurns += 1;
    userWords += clean.split(/\s+/).filter(Boolean).length;
    turns.push({ role: 'user', text: clean, at: Date.now() });
    appendBubble('user', clean);
    history.push({ role: 'user', content: clean });
    setStatus('Sarah is thinking…');

    const b = bridge();
    let reply = '';
    let analysis = null;
    try {
      if (b && typeof b.callRoleplayTurn === 'function') {
        const res = await b.callRoleplayTurn({
          text: clean,
          history: history.slice(0, -1).slice(-10),
          avatarId: 'sarah-coach',
        });
        reply = String(res?.reply || '').trim();
        analysis = res?.analysis || null;
      }
    } catch {
      reply = '';
    }
    if (!reply && b && typeof b.localReply === 'function') {
      reply = b.localReply(clean, history.slice(0, -1), analysis);
      if (!analysis && typeof b.analyzeText === 'function') analysis = b.analyzeText(clean);
    }
    if (!reply) reply = 'That makes sense. Tell me a little more about that.';
    if (analysis && typeof b?.enrichTurnCounts === 'function') b.enrichTurnCounts(analysis);

    history.push({ role: 'assistant', content: reply });
    turns.push({ role: 'sarah', text: reply, at: Date.now() });
    appendBubble('sarah', reply);

    if (!active) return;
    phase = 'speaking';
    setStatus('Sarah is speaking…');
    speakAsSarah(reply).then(() => {
      if (!active) return;
      phase = 'listening';
      setStatus(SpeechRecognitionCtor && !muted ? 'Listening — speak when ready' : 'Type your reply below');
      startListening();
    });
  }

  function updateMuteButton() {
    const btn = $('callMuteBtn');
    if (!btn) return;
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.classList.toggle('is-muted', muted);
    const label = btn.querySelector('.call-ctrl-label');
    if (label) label.textContent = muted ? 'Mic off' : 'Mic on';
    if (muted) {
      stopRecognition();
      setInterim('');
      if (active && phase === 'listening') setStatus('Mic off — tap Mic on to speak');
    } else if (active && phase === 'listening') {
      setStatus('Listening — speak when ready');
      startListening();
    }
  }

  function toggleMute() {
    if (!active) return;
    if (phase === 'speaking' || phase === 'thinking') {
      muted = !muted;
      updateMuteButton();
      return;
    }
    muted = !muted;
    updateMuteButton();
  }

  function submitTypedReply(event) {
    event?.preventDefault?.();
    const input = $('callTextInput');
    const text = String(input?.value || '').trim();
    if (!text) return;
    if (!active) return;
    if (phase === 'thinking') return;
    if (input) input.value = '';
    if (phase === 'speaking' || phase === 'greeting') {
      bridge()?.stopAudio?.();
      speakToken += 1;
    }
    stopRecognition();
    setInterim('');
    processTurn(text);
  }

  function renderPillarBars(container, pillars) {
    if (!container) return;
    container.innerHTML = '';
    const rows = [
      ['fluency', 'Fluency'],
      ['pronunciation', 'Pronunciation'],
      ['grammar', 'Grammar'],
      ['vocabulary', 'Vocabulary'],
    ];
    for (const [key, label] of rows) {
      if (typeof pillars?.[key] !== 'number') continue;
      const val = Math.max(0, Math.min(100, Math.round(pillars[key])));
      const row = document.createElement('div');
      row.className = 'home-skill-row';
      const meta = document.createElement('div');
      meta.className = 'home-skill-meta';
      const name = document.createElement('span');
      name.textContent = label;
      const num = document.createElement('strong');
      num.textContent = `${val}%`;
      meta.appendChild(name);
      meta.appendChild(num);
      const track = document.createElement('div');
      track.className = 'home-skill-track';
      const fill = document.createElement('div');
      fill.className = `home-skill-fill${key === 'pronunciation' || key === 'vocabulary' ? ' is-emerald' : ''}`;
      fill.style.width = `${val}%`;
      track.appendChild(fill);
      row.appendChild(meta);
      row.appendChild(track);
      container.appendChild(row);
    }
  }

  async function endCall() {
    if (!active && phase === 'ending') return;
    active = false;
    phase = 'ending';
    stopRecognition();
    setInterim('');
    bridge()?.stopAudio?.();
    const durationMs = startedAt ? Date.now() - startedAt : 0;
    if (elapsedTimer) clearInterval(elapsedTimer);
    elapsedTimer = null;
    showScreen('report');

    const userTurnList = turns.filter((t) => t.role === 'user');
    const statsEl = $('callReportStats');
    if (statsEl) {
      statsEl.textContent = `Loading your call report…`;
    }
    const transcriptFull = userTurnList.map((t) => t.text).join(' ');
    if (!userTurnList.length || !transcriptFull.trim()) {
      const reportBody = $('callReportBody');
      if (statsEl) statsEl.textContent = `${formatClock(durationMs)} call · no spoken turns captured`;
      if (reportBody) {
        reportBody.innerHTML =
          '<p class="call-report-empty">No replies were captured on this call. Try again in a quiet spot, or type your replies instead.</p>';
      }
      return;
    }

    const speechSec = Math.max(10, Math.round((speechMs || userWords * 400) / 1000));
    const b = bridge();
    let analysis = null;
    try {
      if (b && typeof b.evaluateTranscript === 'function') {
        analysis = await b.evaluateTranscript({
          topic: theme ? `Hands-free call with Sarah: ${theme}` : 'Hands-free call with Sarah',
          transcript: transcriptFull,
          durationSec: speechSec,
        });
      }
    } catch {
      analysis = null;
    }
    if (!analysis && b && typeof b.analyzeText === 'function') {
      analysis = b.analyzeText(transcriptFull, { durationSec: speechSec, isImpromptu: true });
      if (analysis) {
        analysis.topHabits = [
          `You spoke ${userWords} words across ${userTurns} turn${userTurns === 1 ? '' : 's'} — keep the conversation flowing without stopping.`,
          ...(Array.isArray(analysis.topHabits) ? analysis.topHabits.slice(0, 2) : []),
        ];
      }
    }
    lastAnalysis = analysis || null;
    if (analysis && b && typeof b.recordSession === 'function' && !reportSaved) {
      reportSaved = true;
      b.recordSession({
        mode: 'call',
        label: theme ? `Call: ${theme}` : 'Call with Sarah',
        analysis,
      });
    }
    renderReport(analysis, { durationMs, userWords, userTurns, speechSec });
  }

  function renderReport(analysis, stats) {
    const statsEl = $('callReportStats');
    const body = $('callReportBody');
    if (statsEl) {
      statsEl.textContent = `${formatClock(stats.durationMs)} call · ${stats.userTurns} turn${stats.userTurns === 1 ? '' : 's'} · ${stats.userWords} words · ${Math.round(stats.speechSec / 60 * 10) / 10} min talking`;
    }
    if (!body) return;
    body.innerHTML = '';
    if (!analysis) {
      body.innerHTML = '<p class="call-report-empty">Report unavailable right now. Your practice still counts.</p>';
      return;
    }

    const scoreRow = document.createElement('div');
    scoreRow.className = 'call-report-score';
    const band = document.createElement('strong');
    band.className = 'call-report-band';
    band.textContent = `Band ${analysis.band || '--'}`;
    const sub = document.createElement('span');
    sub.className = 'call-report-sub';
    sub.textContent = analysis.scores?.overall ? `${analysis.scores.overall}/100 overall` : 'Estimated speaking level';
    scoreRow.appendChild(band);
    scoreRow.appendChild(sub);
    body.appendChild(scoreRow);

    const pillarsHost = document.createElement('div');
    pillarsHost.className = 'call-report-pillars';
    body.appendChild(pillarsHost);
    renderPillarBars(pillarsHost, analysis.pillars);

    const habits = Array.isArray(analysis.topHabits) ? analysis.topHabits : [];
    if (habits.length) {
      const hBlock = document.createElement('div');
      hBlock.className = 'call-report-block';
      const hTitle = document.createElement('h3');
      hTitle.textContent = 'Top observed habits';
      const ul = document.createElement('ul');
      ul.className = 'call-report-list';
      for (const h of habits.slice(0, 3)) {
        const li = document.createElement('li');
        li.textContent = h;
        ul.appendChild(li);
      }
      hBlock.appendChild(hTitle);
      hBlock.appendChild(ul);
      body.appendChild(hBlock);
    }

    const corrections = Array.isArray(analysis.corrections) ? analysis.corrections : [];
    if (corrections.length) {
      const cBlock = document.createElement('div');
      cBlock.className = 'call-report-block';
      const cTitle = document.createElement('h3');
      cTitle.textContent = 'Say it better';
      const ul = document.createElement('ul');
      ul.className = 'call-report-corrections';
      for (const c of corrections.slice(0, 4)) {
        const li = document.createElement('li');
        const orig = document.createElement('span');
        orig.className = 'call-corr-orig';
        orig.textContent = c.original || '';
        const sug = document.createElement('strong');
        sug.textContent = c.suggestion || '';
        const why = document.createElement('em');
        why.textContent = c.issue || '';
        li.appendChild(orig);
        li.appendChild(sug);
        li.appendChild(why);
        ul.appendChild(li);
      }
      cBlock.appendChild(cTitle);
      cBlock.appendChild(ul);
      body.appendChild(cBlock);
    }

    if (analysis.naturalRewrite) {
      const rBlock = document.createElement('div');
      rBlock.className = 'call-report-block call-report-rewrite';
      const rTitle = document.createElement('h3');
      rTitle.textContent = 'Your strongest version';
      const p = document.createElement('p');
      p.textContent = analysis.naturalRewrite;
      const hint = document.createElement('span');
      hint.className = 'call-report-hint';
      hint.textContent = 'Saved to Word Bank for review.';
      rBlock.appendChild(rTitle);
      rBlock.appendChild(p);
      rBlock.appendChild(hint);
      body.appendChild(rBlock);
    }
  }

  function retryCall() {
    openCall({ theme });
  }

  function bindOnce() {
    $('callStartBtn')?.addEventListener('click', beginCall);
    $('callEndBtn')?.addEventListener('click', endCall);
    $('callReportEndBtn')?.addEventListener('click', endCall);
    $('callMuteBtn')?.addEventListener('click', toggleMute);
    $('callTextForm')?.addEventListener('submit', submitTypedReply);
    $('callCloseBtn')?.addEventListener('click', closeCall);
    $('callDoneBtn')?.addEventListener('click', closeCall);
    $('callReportRetryBtn')?.addEventListener('click', retryCall);
    $('callWordbankBtn')?.addEventListener('click', () => {
      const b = bridge();
      closeCall();
      if (b && typeof b.openWordbank === 'function') b.openWordbank();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        const overlay = $('callOverlay');
        if (overlay && !overlay.classList.contains('hidden')) closeCall();
      }
    });
  }

  function startCall(options) {
    openCall(options || {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindOnce);
  } else {
    bindOnce();
  }

  global.VerboCall = {
    startCall,
    openCall,
    closeCall,
  };
})(window);
