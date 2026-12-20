(function (global) {
  'use strict';

  const BANK_KEY = 'ss_wordbank_v1';
  const BOX_INTERVALS_DAYS = [0, 1, 3, 7, 16];
  const DAILY_REVIEW_LIMIT = 5;
  const MAX_CARDS = 300;
  const SpeechRecognitionCtor = global.SpeechRecognition || global.webkitSpeechRecognition || null;

  let reviewQueue = [];
  let reviewIndex = 0;
  let reviewRevealed = false;
  let activeRecognition = null;
  let sayTimer = null;

  function nowIso() {
    return new Date().toISOString();
  }

  function normalizePhrase(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function loadBank() {
    try {
      const raw = localStorage.getItem(BANK_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && Array.isArray(parsed.cards)) return parsed;
    } catch {
      // ignore corrupt storage
    }
    return { cards: [] };
  }

  function saveBank(bank) {
    try {
      bank.cards = bank.cards.slice(0, MAX_CARDS);
      localStorage.setItem(BANK_KEY, JSON.stringify(bank));
    } catch {
      // ignore storage quota errors
    }
  }

  function makeId(phrase) {
    return `${Date.now().toString(36)}-${Math.abs(hashCode(normalizePhrase(phrase))).toString(36)}`;
  }

  function hashCode(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return hash;
  }

  function addCard({ phrase, original = '', note = '', category = 'Phrase', source = 'practice' }, bankOverride) {
    const cleanPhrase = String(phrase || '').trim();
    if (!cleanPhrase) return null;
    const words = cleanPhrase.split(/\s+/).filter(Boolean);
    if (words.length < 2) return null;
    const bank = bankOverride || loadBank();
    const key = normalizePhrase(cleanPhrase);
    const existing = bank.cards.find((c) => normalizePhrase(c.phrase) === key);
    if (existing) {
      existing.lastSeen = nowIso();
      if (original && !existing.original) existing.original = String(original).trim();
      if (note && !existing.note) existing.note = String(note).trim();
      if (source && !existing.source) existing.source = source;
      if (!bankOverride) saveBank(bank);
      return existing;
    }
    const card = {
      id: makeId(cleanPhrase),
      phrase: cleanPhrase,
      original: String(original || '').trim(),
      note: String(note || '').trim(),
      category: String(category || 'Phrase').trim(),
      source: String(source || 'practice').trim(),
      box: 0,
      reviews: 0,
      lapses: 0,
      createdAt: nowIso(),
      dueAt: nowIso(),
      lastSeen: nowIso(),
    };
    bank.cards.unshift(card);
    if (!bankOverride) saveBank(bank);
    return card;
  }

  function addFromAnalysis(analysis, sourceLabel, originalText) {
    if (!analysis || typeof analysis !== 'object') return [];
    const bank = loadBank();
    const added = [];
    const corrections = Array.isArray(analysis.corrections) ? analysis.corrections : [];
    for (const c of corrections) {
      const phrase = String(c?.suggestion || '').trim();
      if (!phrase) continue;
      const card = addCard(
        {
          phrase,
          original: c?.original || '',
          note: c?.issue || '',
          category: c?.category || 'Correction',
          source: sourceLabel || 'practice',
        },
        bank
      );
      if (card) added.push(card);
    }
    const rewrite = String(analysis.naturalRewrite || '').trim();
    if (rewrite && normalizePhrase(rewrite) !== normalizePhrase(originalText || '') && rewrite.split(/\s+/).length >= 4) {
      const card = addCard(
        {
          phrase: rewrite,
          original: originalText || '',
          note: 'Natural upgrade of your answer',
          category: 'Upgrade',
          source: sourceLabel || 'practice',
        },
        bank
      );
      if (card) added.push(card);
    }
    saveBank(bank);
    return added;
  }

  function dueCards(limit) {
    const bank = loadBank();
    const now = Date.now();
    const due = bank.cards
      .filter((c) => new Date(c.dueAt).getTime() <= now)
      .sort((a, b) => (a.box - b.box) || (new Date(a.dueAt) - new Date(b.dueAt)));
    return limit ? due.slice(0, limit) : due;
  }

  function gradeCard(id, knewIt) {
    const bank = loadBank();
    const card = bank.cards.find((c) => c.id === id);
    if (!card) return;
    card.reviews = (card.reviews || 0) + 1;
    if (knewIt) {
      card.box = Math.min(BOX_INTERVALS_DAYS.length - 1, (card.box || 0) + 1);
    } else {
      card.box = 0;
      card.lapses = (card.lapses || 0) + 1;
    }
    const days = BOX_INTERVALS_DAYS[card.box];
    const next = new Date();
    if (knewIt) {
      if (days <= 0) next.setHours(next.getHours() + 4);
      else next.setDate(next.getDate() + days);
    } else {
      next.setHours(next.getHours() + 1);
    }
    card.dueAt = next.toISOString();
    saveBank(bank);
  }

  function removeCard(id) {
    const bank = loadBank();
    bank.cards = bank.cards.filter((c) => c.id !== id);
    saveBank(bank);
    render();
  }

  function formatDue(dueAt) {
    const diff = new Date(dueAt).getTime() - Date.now();
    if (diff <= 0) return 'Due now';
    const hours = Math.ceil(diff / 3600000);
    if (hours < 24) return `Due in ${hours}h`;
    return `Due in ${Math.ceil(hours / 24)}d`;
  }

  function bridge() {
    return global.VerboBridge || null;
  }

  function speakPhrase(phrase, statusEl) {
    const b = bridge();
    if (!b || typeof b.speak !== 'function') return;
    if (statusEl) statusEl.textContent = 'Playing…';
    b.speak(phrase).then(() => {
      if (statusEl) statusEl.textContent = '';
    }).catch(() => {
      if (statusEl) statusEl.textContent = 'Audio unavailable on this device.';
    });
  }

  function readPhraseAloud(phrase, onDone) {
    const b = bridge();
    if (!b) {
      onDone({ heard: '', accuracy: 0, error: 'unavailable' });
      return;
    }
    if (!SpeechRecognitionCtor) {
      onDone({ heard: '', accuracy: 0, error: 'unsupported' });
      return;
    }
    let heard = '';
    let finished = false;
    const finish = (error) => {
      if (finished) return;
      finished = true;
      clearTimeout(sayTimer);
      try {
        if (activeRecognition) activeRecognition.abort();
      } catch {
        // ignore
      }
      activeRecognition = null;
      const clean = heard.trim();
      if (!clean) {
        onDone({ heard: '', accuracy: 0, error: error || 'no-speech' });
        return;
      }
      const engine = global.EnglishPracticeEngine;
      const result = engine?.analyzePronunciation
        ? engine.analyzePronunciation(phrase, clean, 0.9)
        : { accuracy: 0, missedWords: [] };
      onDone({ heard: clean, accuracy: result.accuracy, missedWords: result.missedWords || [] });
    };
    try {
      const rec = new SpeechRecognitionCtor();
      activeRecognition = rec;
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) combined += ` ${event.results[i][0].transcript}`;
        heard = combined;
        if (Array.from(event.results).some((r) => r.isFinal)) {
          setTimeout(() => finish(null), 350);
        }
      };
      rec.onerror = (event) => {
        const code = event?.error || 'error';
        finish(code === 'aborted' ? 'aborted' : code);
      };
      rec.onend = () => finish(null);
      rec.start();
      sayTimer = setTimeout(() => {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }, 7000);
    } catch {
      finish('error');
    }
  }

  function explainMicError(code) {
    if (code === 'unsupported') return 'Live speech check needs Chrome or Edge. Use "Hear it" and reveal instead.';
    if (code === 'not-allowed' || code === 'service-not-allowed') return 'Microphone permission is blocked. Allow it or use "Hear it" and reveal.';
    if (code === 'no-speech') return 'No speech heard. Tap "Say it" and read the phrase right away.';
    return 'Speech check unavailable right now — use "Hear it" and reveal.';
  }

  function renderReviewPanel() {
    const panel = document.getElementById('wordbankReview');
    if (!panel) return;
    if (!reviewQueue.length) {
      panel.classList.add('hidden');
      panel.innerHTML = '';
      return;
    }
    const card = reviewQueue[reviewIndex];
    if (!card) {
      // Finished queue
      const reviewedCount = reviewQueue.length;
      panel.classList.remove('hidden');
      panel.innerHTML = '';
      const done = document.createElement('div');
      done.className = 'wb-review-done';
      const title = document.createElement('strong');
      title.textContent = `Review complete — ${reviewedCount} phrase${reviewedCount === 1 ? '' : 's'} practiced`;
      const note = document.createElement('p');
      note.textContent = 'Come back tomorrow for your next set of due phrases.';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn btn-primary btn-sm';
      closeBtn.textContent = 'Back to Word Bank';
      closeBtn.addEventListener('click', () => {
        reviewQueue = [];
        reviewIndex = 0;
        renderReviewPanel();
        render();
      });
      done.appendChild(title);
      done.appendChild(note);
      done.appendChild(closeBtn);
      panel.appendChild(done);
      return;
    }

    panel.classList.remove('hidden');
    panel.innerHTML = '';

    const top = document.createElement('div');
    top.className = 'wb-review-top';
    const counter = document.createElement('span');
    counter.className = 'wb-review-counter';
    counter.textContent = `Phrase ${reviewIndex + 1} of ${reviewQueue.length}`;
    const quit = document.createElement('button');
    quit.type = 'button';
    quit.className = 'wb-text-btn';
    quit.textContent = 'End review';
    quit.addEventListener('click', () => {
      reviewQueue = [];
      reviewIndex = 0;
      renderReviewPanel();
      render();
    });
    top.appendChild(counter);
    top.appendChild(quit);
    panel.appendChild(top);

    if (card.original) {
      const youSaid = document.createElement('p');
      youSaid.className = 'wb-you-said';
      const lbl = document.createElement('span');
      lbl.textContent = 'You said: ';
      const em = document.createElement('em');
      em.textContent = card.original;
      youSaid.appendChild(lbl);
      youSaid.appendChild(em);
      panel.appendChild(youSaid);
    }

    const phraseBox = document.createElement('div');
    phraseBox.className = 'wb-phrase-box';
    if (reviewRevealed) {
      const phrase = document.createElement('p');
      phrase.className = 'wb-phrase';
      phrase.textContent = card.phrase;
      phraseBox.appendChild(phrase);
      if (card.note) {
        const note = document.createElement('p');
        note.className = 'wb-note';
        note.textContent = card.note;
        phraseBox.appendChild(note);
      }
    } else {
      const prompt = document.createElement('p');
      prompt.className = 'wb-recall-prompt';
      prompt.textContent = 'Say it better, out loud — then reveal the upgraded phrase.';
      phraseBox.appendChild(prompt);
    }
    panel.appendChild(phraseBox);

    const status = document.createElement('p');
    status.className = 'wb-status';
    status.setAttribute('role', 'status');
    panel.appendChild(status);

    const controls = document.createElement('div');
    controls.className = 'wb-controls';

    const hearBtn = document.createElement('button');
    hearBtn.type = 'button';
    hearBtn.className = 'btn btn-secondary btn-sm';
    hearBtn.textContent = 'Hear it';
    hearBtn.addEventListener('click', () => {
      if (!reviewRevealed) return;
      speakPhrase(card.phrase, status);
    });
    hearBtn.disabled = !reviewRevealed;
    controls.appendChild(hearBtn);

    if (!reviewRevealed) {
      const sayBtn = document.createElement('button');
      sayBtn.type = 'button';
      sayBtn.className = 'btn btn-primary btn-sm';
      sayBtn.textContent = 'Say it';
      sayBtn.addEventListener('click', () => {
        status.textContent = 'Listening… tap "Say it" and speak clearly.';
        sayBtn.disabled = true;
        readPhraseAloud(card.phrase, (res) => {
          sayBtn.disabled = false;
          if (res.error) {
            status.textContent = explainMicError(res.error);
            return;
          }
          const matchLine = `I heard "${res.heard}" — ${res.accuracy}% match${res.missedWords?.length ? ` (check: ${res.missedWords.slice(0, 4).join(', ')})` : ''}.`;
          status.textContent = matchLine;
          reviewRevealed = true;
          renderReviewPanelKeepingStatus(matchLine);
        });
      });
      controls.appendChild(sayBtn);

      const revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'btn btn-secondary btn-sm';
      revealBtn.textContent = 'Reveal phrase';
      revealBtn.addEventListener('click', () => {
        reviewRevealed = true;
        renderReviewPanel();
      });
      controls.appendChild(revealBtn);
    } else {
      const againBtn = document.createElement('button');
      againBtn.type = 'button';
      againBtn.className = 'btn btn-secondary btn-sm';
      againBtn.textContent = 'Again';
      againBtn.addEventListener('click', () => {
        gradeCard(card.id, false);
        advanceReview();
      });
      controls.appendChild(againBtn);

      const gotBtn = document.createElement('button');
      gotBtn.type = 'button';
      gotBtn.className = 'btn btn-primary btn-sm';
      gotBtn.textContent = 'Got it';
      gotBtn.addEventListener('click', () => {
        gradeCard(card.id, true);
        advanceReview();
      });
      controls.appendChild(gotBtn);
    }
    panel.appendChild(controls);
  }

  function renderReviewPanelKeepingStatus(message) {
    renderReviewPanel();
    const status = document.querySelector('#wordbankReview .wb-status');
    if (status) status.textContent = message;
  }

  function advanceReview() {
    reviewIndex += 1;
    reviewRevealed = false;
    if (reviewIndex >= reviewQueue.length) {
      const b = bridge();
      if (b && typeof b.notifyTaskMode === 'function') b.notifyTaskMode('wordbank');
    }
    renderReviewPanel();
    render();
  }

  function startReview() {
    reviewQueue = dueCards(DAILY_REVIEW_LIMIT);
    if (!reviewQueue.length) {
      reviewQueue = loadBank().cards.slice(0, DAILY_REVIEW_LIMIT);
    }
    reviewIndex = 0;
    reviewRevealed = false;
    renderReviewPanel();
    const panel = document.getElementById('wordbankReview');
    panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function render() {
    const host = document.getElementById('wordbankBody');
    if (!host) return;
    const bank = loadBank();
    const due = dueCards(DAILY_REVIEW_LIMIT);
    const dueCountEl = document.getElementById('wordbankDueCount');
    const totalCountEl = document.getElementById('wordbankTotalCount');
    if (dueCountEl) dueCountEl.textContent = String(due.length);
    if (totalCountEl) totalCountEl.textContent = String(bank.cards.length);

    host.innerHTML = '';
    if (!bank.cards.length) {
      const empty = document.createElement('div');
      empty.className = 'wb-empty';
      const h = document.createElement('strong');
      h.textContent = 'Your word bank is empty';
      const p = document.createElement('p');
      p.textContent = 'Finish a speaking check or a call with Sarah — every correction and natural rewrite lands here automatically for review.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm';
      btn.textContent = 'Run a 60s speaking check';
      btn.addEventListener('click', () => {
        const b = bridge();
        if (b && typeof b.switchView === 'function') b.switchView('impromptu');
      });
      empty.appendChild(h);
      empty.appendChild(p);
      empty.appendChild(btn);
      host.appendChild(empty);
      return;
    }

    const sorted = [...bank.cards].sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
    for (const card of sorted) {
      const row = document.createElement('div');
      row.className = `wb-card${new Date(card.dueAt).getTime() <= Date.now() ? ' is-due' : ''}`;

      const main = document.createElement('div');
      main.className = 'wb-card-main';
      if (card.original) {
        const orig = document.createElement('span');
        orig.className = 'wb-card-original';
        orig.textContent = card.original;
        main.appendChild(orig);
      }
      const phrase = document.createElement('strong');
      phrase.className = 'wb-card-phrase';
      phrase.textContent = card.phrase;
      main.appendChild(phrase);
      if (card.note) {
        const note = document.createElement('span');
        note.className = 'wb-card-note';
        note.textContent = card.note;
        main.appendChild(note);
      }

      const side = document.createElement('div');
      side.className = 'wb-card-side';
      const dueTag = document.createElement('span');
      dueTag.className = 'wb-card-due';
      dueTag.textContent = formatDue(card.dueAt);
      const hearBtn = document.createElement('button');
      hearBtn.type = 'button';
      hearBtn.className = 'wb-icon-btn';
      hearBtn.setAttribute('aria-label', `Hear phrase: ${card.phrase}`);
      hearBtn.title = 'Hear it';
      hearBtn.textContent = '▶';
      hearBtn.addEventListener('click', () => speakPhrase(card.phrase));
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'wb-icon-btn wb-remove-btn';
      removeBtn.setAttribute('aria-label', `Remove phrase: ${card.phrase}`);
      removeBtn.title = 'Remove';
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => removeCard(card.id));
      side.appendChild(dueTag);
      side.appendChild(hearBtn);
      side.appendChild(removeBtn);

      row.appendChild(main);
      row.appendChild(side);
      host.appendChild(row);
    }
  }

  global.VerboWordBank = {
    addFromAnalysis,
    addCard,
    dueCards,
    gradeCard,
    startReview,
    render,
    getCounts() {
      const bank = loadBank();
      return { total: bank.cards.length, due: dueCards(DAILY_REVIEW_LIMIT).length };
    },
    reset() {
      try {
        localStorage.removeItem(BANK_KEY);
      } catch {
        // ignore
      }
    },
  };
})(window);
