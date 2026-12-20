(function (global) {
  'use strict';

  const STORAGE_KEY = 'ss_reading_state_v1';
  const $ = (id) => document.getElementById(id);

  const DIFFICULTIES = [
    { id: 'easy', label: 'Easy' },
    { id: 'medium', label: 'Medium' },
    { id: 'hard', label: 'Hard' },
  ];

  const BAND_STEPS = [
    [0.9, '8.5'],
    [0.8, '8.0'],
    [0.7, '7.0'],
    [0.6, '6.5'],
    [0.5, '6.0'],
    [0.4, '5.5'],
    [0.3, '5.0'],
    [0, '4.5'],
  ];

  const ui = {
    difficulty: 'medium',
    topic: '',
    passage: null,
    answers: {},
    submitted: false,
    loading: false,
    error: '',
    listening: false,
  };

  function bridge() {
    return global.VerboBridge || null;
  }

  function normalize(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/[^a-z0-9'\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function acceptedAnswers(answer) {
    const raw = String(answer || '');
    const parts = raw.split(/\s*\/\s*|\s*;\s*/).map(normalize).filter(Boolean);
    return [...new Set([normalize(raw), ...parts].filter(Boolean))];
  }

  function isCorrect(question, given) {
    if (given == null || String(given).trim() === '') return false;
    const candidates = acceptedAnswers(question.answer);
    return candidates.includes(normalize(given));
  }

  function bandFromRatio(ratio) {
    for (const [threshold, band] of BAND_STEPS) {
      if (ratio >= threshold) return band;
    }
    return '4.5';
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          difficulty: ui.difficulty,
          topic: ui.topic,
          passage: ui.passage,
          answers: ui.answers,
          submitted: ui.submitted,
        })
      );
    } catch {
      // ignore storage failures
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && typeof saved === 'object') {
        ui.difficulty = DIFFICULTIES.some((d) => d.id === saved.difficulty) ? saved.difficulty : 'medium';
        ui.topic = typeof saved.topic === 'string' ? saved.topic : '';
        ui.passage = saved.passage && Array.isArray(saved.passage.questions) ? saved.passage : null;
        ui.answers = saved.answers && typeof saved.answers === 'object' ? saved.answers : {};
        ui.submitted = Boolean(saved.submitted);
      }
    } catch {
      // ignore corrupt storage
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function renderDifficultyTabs() {
    const wrap = $('readingDifficultyTabs');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const diff of DIFFICULTIES) {
      const btn = el('button', `writing-prompt-item${ui.difficulty === diff.id ? ' is-active' : ''}`, diff.label);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(ui.difficulty === diff.id));
      btn.addEventListener('click', () => {
        ui.difficulty = diff.id;
        ui.error = '';
        saveState();
        render();
      });
      wrap.appendChild(btn);
    }
  }

  function renderPassage() {
    const panel = $('readingPassagePanel');
    if (!panel) return;
    panel.innerHTML = '';
    if (!ui.passage) {
      panel.appendChild(
        el(
          'p',
          'reading-empty',
          'Choose a difficulty, optionally add a topic, then generate a fresh IELTS-style passage with 6 questions. You will get your answers checked with evidence from the text.'
        )
      );
      return;
    }

    const head = el('div', 'reading-passage-head');
    const titleWrap = el('div');
    titleWrap.appendChild(el('h3', 'reading-passage-title', ui.passage.title || 'Reading Passage'));
    const meta = el(
      'p',
      'reading-passage-meta',
      `${ui.passage.difficulty || ui.difficulty} · ${ui.passage.wordCount || 0} words · 6 questions`
    );
    titleWrap.appendChild(meta);
    head.appendChild(titleWrap);

    const listenBtn = el('button', 'btn btn-ghost btn-sm', ui.listening ? 'Stop audio' : 'Listen');
    listenBtn.type = 'button';
    listenBtn.addEventListener('click', toggleListen);
    head.appendChild(listenBtn);
    panel.appendChild(head);

    const textWrap = el('div', 'reading-passage-text');
    for (const para of String(ui.passage.text || '').split(/\n{1,}/)) {
      const trimmed = para.trim();
      if (trimmed) textWrap.appendChild(el('p', '', trimmed));
    }
    panel.appendChild(textWrap);
  }

  function toggleListen() {
    const b = bridge();
    if (!b || !ui.passage) return;
    if (ui.listening) {
      if (typeof b.stopAudio === 'function') b.stopAudio();
      ui.listening = false;
      renderPassage();
      return;
    }
    ui.listening = true;
    renderPassage();
    Promise.resolve(b.speak(ui.passage.text)).finally(() => {
      ui.listening = false;
      renderPassage();
    });
  }

  function renderQuestions() {
    const panel = $('readingQuestionsPanel');
    if (!panel) return;
    panel.innerHTML = '';
    if (!ui.passage) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');

    const questions = ui.passage.questions || [];
    const correctById = {};
    let score = 0;
    for (const q of questions) {
      const ok = isCorrect(q, ui.answers[q.id]);
      correctById[q.id] = ok;
      if (ok) score += 1;
    }

    if (ui.submitted) {
      const ratio = questions.length ? score / questions.length : 0;
      const band = bandFromRatio(ratio);
      const summary = el('div', 'reading-result');
      summary.appendChild(el('span', 'reading-band', `Band ${band}`));
      summary.appendChild(el('span', 'reading-score', `${score} / ${questions.length} correct · estimated Reading band`));
      panel.appendChild(summary);
    }

    questions.forEach((q, idx) => {
      const fieldset = el('fieldset', 'reading-question');
      const legend = el('legend', 'reading-question-prompt');
      legend.appendChild(el('span', 'reading-q-num', `Q${idx + 1}`));
      legend.appendChild(document.createTextNode(q.prompt));
      fieldset.appendChild(legend);

      const name = `reading-q-${q.id}`;
      const given = ui.answers[q.id] || '';

      if (q.type === 'mcq' || q.type === 'tfng') {
        const opts = el('div', 'reading-options');
        for (const option of q.options || []) {
          const label = el('label', 'reading-option');
          const input = document.createElement('input');
          input.type = 'radio';
          input.name = name;
          input.value = option;
          input.checked = normalize(given) === normalize(option);
          input.disabled = ui.submitted;
          input.addEventListener('change', () => {
            ui.answers[q.id] = option;
            saveState();
            renderQuestions();
          });
          label.appendChild(input);
          label.appendChild(el('span', '', option));
          if (ui.submitted) {
            const isRightOption = normalize(option) === normalize(q.answer);
            label.classList.toggle('is-correct', isRightOption);
            if (input.checked && !isRightOption) label.classList.add('is-wrong');
          }
          opts.appendChild(label);
        }
        fieldset.appendChild(opts);
      } else {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'text-input reading-short-input';
        input.placeholder = 'Type 1–3 words from the passage';
        input.value = given;
        input.disabled = ui.submitted;
        input.setAttribute('aria-label', `Answer for question ${idx + 1}`);
        input.addEventListener('input', () => {
          ui.answers[q.id] = input.value;
          saveState();
        });
        fieldset.appendChild(input);
        if (ui.submitted) {
          fieldset.classList.toggle('is-correct', correctById[q.id]);
          fieldset.classList.toggle('is-wrong', !correctById[q.id]);
        }
      }

      if (ui.submitted) {
        const feedback = el(
          'p',
          `reading-feedback ${correctById[q.id] ? 'is-correct' : 'is-wrong'}`,
          `${correctById[q.id] ? 'Correct' : `Answer: ${q.answer}`} — ${q.explanation}`
        );
        fieldset.appendChild(feedback);
      }
      panel.appendChild(fieldset);
    });

    const actions = el('div', 'reading-actions');
    if (!ui.submitted) {
      const submit = el('button', 'btn btn-primary', 'Check answers');
      submit.type = 'button';
      submit.disabled = !questions.length;
      submit.addEventListener('click', submitAnswers);
      actions.appendChild(submit);
    } else {
      const again = el('button', 'btn btn-primary', 'New passage');
      again.type = 'button';
      again.addEventListener('click', generatePassage);
      actions.appendChild(again);
    }
    panel.appendChild(actions);
  }

  function submitAnswers() {
    ui.submitted = true;
    saveState();
    renderQuestions();

    const questions = ui.passage?.questions || [];
    const score = questions.filter((q) => isCorrect(q, ui.answers[q.id])).length;
    const band = bandFromRatio(questions.length ? score / questions.length : 0);
    const b = bridge();
    if (b && typeof b.recordSession === 'function') {
      b.recordSession({
        mode: 'reading',
        label: `IELTS Reading · ${ui.passage?.title || 'Passage'}`,
        analysis: {
          band,
          overallBand: Number(band),
          verdict: `${score}/${questions.length} correct on an IELTS-style reading passage.`,
          scores: { overall: Math.round((score / Math.max(1, questions.length)) * 100) },
        },
        originalText: ui.passage?.title || '',
      });
    }
  }

  async function generatePassage() {
    if (ui.loading) return;
    const b = bridge();
    if (!b || typeof b.postJson !== 'function') {
      ui.error = 'Backend is not ready yet. Try again in a moment.';
      renderStatus();
      return;
    }
    ui.loading = true;
    ui.error = '';
    ui.submitted = false;
    ui.answers = {};
    if (ui.listening && typeof b.stopAudio === 'function') b.stopAudio();
    ui.listening = false;
    render();

    try {
      const res = await b.postJson('/api/ielts-reading', {
        difficulty: ui.difficulty,
        topic: ui.topic,
        learner_profile: typeof b.getState === 'function' ? (b.getState().learnerProfile || {}) : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.passage) {
        ui.error = data.detail || data.error || 'Could not generate a passage. Please check the server and try again.';
        ui.passage = null;
      } else {
        ui.passage = data.passage;
      }
    } catch {
      ui.error = 'Network error. Check your connection and try again.';
      ui.passage = null;
    }
    ui.loading = false;
    saveState();
    render();
  }

  function renderStatus() {
    const status = $('readingError');
    if (!status) return;
    if (!ui.error) {
      status.textContent = '';
      status.classList.add('hidden');
      return;
    }
    status.textContent = ui.error;
    status.classList.remove('hidden');
  }

  function render() {
    renderDifficultyTabs();
    const topicInput = $('readingTopicInput');
    if (topicInput && topicInput.value !== ui.topic) topicInput.value = ui.topic;
    const genBtn = $('readingGenerateBtn');
    if (genBtn) {
      genBtn.disabled = ui.loading;
      genBtn.textContent = ui.loading ? 'Creating passage…' : 'New passage';
    }
    renderStatus();
    renderPassage();
    renderQuestions();
  }

  function bind() {
    if (bind.done) return;
    bind.done = true;
    $('readingGenerateBtn')?.addEventListener('click', generatePassage);
    $('readingTopicInput')?.addEventListener('input', (e) => {
      ui.topic = e.target.value.slice(0, 120);
    });
    $('readingBackBtn')?.addEventListener('click', () => {
      const b = bridge();
      if (b && typeof b.switchView === 'function') b.switchView('home');
    });
  }

  function init() {
    bind();
    loadState();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.VerboReading = {
    render,
    generatePassage,
    bandFromRatio,
    isCorrect,
  };
})(window);
