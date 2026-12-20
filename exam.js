(function (global) {
  'use strict';

  const CACHE_KEY = 'ss_exam_model_answers_v1';
  const $ = (id) => document.getElementById(id);

  // Exam-style practice questions grouped by IELTS speaking part.
  const QUESTION_BANK = [
    {
      id: 'p1-routine',
      part: 1,
      title: 'Free time',
      question: 'What do you usually do in your free time?',
      cue: '',
      seconds: 45,
    },
    {
      id: 'p1-hometown',
      part: 1,
      title: 'Hometown',
      question: 'Tell me about your hometown. What is it like?',
      cue: '',
      seconds: 45,
    },
    {
      id: 'p1-study-time',
      part: 1,
      title: 'Study habits',
      question: 'Do you prefer studying in the morning or at night? Why?',
      cue: '',
      seconds: 45,
    },
    {
      id: 'p1-food',
      part: 1,
      title: 'Local food',
      question: 'What kind of food is popular in your country?',
      cue: '',
      seconds: 45,
    },
    {
      id: 'p1-phone',
      part: 1,
      title: 'Phones & learning',
      question: 'Do you use your phone to learn English? How?',
      cue: '',
      seconds: 45,
    },
    {
      id: 'p1-friends',
      part: 1,
      title: 'Making friends',
      question: 'Is it easy to make new friends where you live?',
      cue: '',
      seconds: 45,
    },
    {
      id: 'p2-skill',
      part: 2,
      title: 'A difficult skill',
      question: 'Describe a skill you learned that was difficult at first.',
      cue: 'You should say: what the skill was, how you learned it, why it was difficult, and how you feel about it now.',
      seconds: 120,
    },
    {
      id: 'p2-place',
      part: 2,
      title: 'A place to relax',
      question: 'Describe a place in your city you like to visit to relax.',
      cue: 'You should say: where it is, how often you go there, what you do there, and why it helps you relax.',
      seconds: 120,
    },
    {
      id: 'p2-person',
      part: 2,
      title: 'Someone who encouraged you',
      question: 'Describe a person who encouraged you to do something new.',
      cue: 'You should say: who the person is, what they encouraged you to do, how they helped, and how it changed you.',
      seconds: 120,
    },
    {
      id: 'p2-journey',
      part: 2,
      title: 'A memorable journey',
      question: 'Describe a memorable journey you took.',
      cue: 'You should say: where you went, who you went with, what happened during the trip, and why it was memorable.',
      seconds: 120,
    },
    {
      id: 'p2-story',
      part: 2,
      title: 'A story that changed your thinking',
      question: 'Describe a book or film that changed the way you think.',
      cue: 'You should say: what it was, when you read or watched it, what it was about, and how your thinking changed.',
      seconds: 120,
    },
    {
      id: 'p2-help',
      part: 2,
      title: 'A time you helped someone',
      question: 'Describe a time you helped someone solve a problem.',
      cue: 'You should say: who you helped, what the problem was, what you did, and how you felt afterwards.',
      seconds: 120,
    },
    {
      id: 'p3-skills',
      part: 3,
      title: 'Learning as an adult',
      question: 'Why do some people find it hard to learn new skills as adults?',
      cue: '',
      seconds: 90,
    },
    {
      id: 'p3-tech',
      part: 3,
      title: 'Technology & leisure',
      question: 'How has technology changed the way people spend their free time?',
      cue: '',
      seconds: 90,
    },
    {
      id: 'p3-parks',
      part: 3,
      title: 'Public spending',
      question: 'Should governments spend more money on public parks or on public transport?',
      cue: '',
      seconds: 90,
    },
    {
      id: 'p3-leaders',
      part: 3,
      title: 'Leadership',
      question: 'What makes a good leader in the workplace?',
      cue: '',
      seconds: 90,
    },
    {
      id: 'p3-books',
      part: 3,
      title: 'Books in the future',
      question: 'Do you think traditional books will disappear in the future?',
      cue: '',
      seconds: 90,
    },
    {
      id: 'p3-waste',
      part: 3,
      title: 'Reducing waste',
      question: 'How can individuals reduce the amount of waste they produce?',
      cue: '',
      seconds: 90,
    },
  ];

  const PART_LABELS = {
    1: 'Part 1 · Personal',
    2: 'Part 2 · Cue card',
    3: 'Part 3 · Discussion',
  };

  const ui = {
    part: 1,
    selectedId: QUESTION_BANK[0].id,
    cache: {},
    loadingId: '',
    error: '',
    speakingId: '',
  };

  function bridge() {
    return global.VerboBridge || null;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === 'object') ui.cache = parsed;
    } catch {
      ui.cache = {};
    }
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(ui.cache));
    } catch {
      // ignore storage failures
    }
  }

  function selectedQuestion() {
    return QUESTION_BANK.find((q) => q.id === ui.selectedId) || QUESTION_BANK[0];
  }

  function renderTabs() {
    const wrap = $('examPartTabs');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const part of [1, 2, 3]) {
      const btn = el('button', `writing-prompt-item${ui.part === part ? ' is-active' : ''}`, PART_LABELS[part]);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(ui.part === part));
      btn.addEventListener('click', () => {
        ui.part = part;
        const first = QUESTION_BANK.find((q) => q.part === part);
        if (first) ui.selectedId = first.id;
        ui.error = '';
        render();
      });
      wrap.appendChild(btn);
    }
  }

  function renderList() {
    const wrap = $('examQuestionList');
    if (!wrap) return;
    wrap.innerHTML = '';
    const items = QUESTION_BANK.filter((q) => q.part === ui.part);
    for (const q of items) {
      const btn = el('button', `writing-prompt-item${q.id === ui.selectedId ? ' is-active' : ''}`, q.title);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        ui.selectedId = q.id;
        ui.error = '';
        render();
      });
      wrap.appendChild(btn);
    }
  }

  function renderQuestion() {
    const panel = $('examQuestionPanel');
    if (!panel) return;
    panel.innerHTML = '';
    const q = selectedQuestion();
    if (!q) return;

    const head = el('div', 'writing-prompt-head');
    head.appendChild(el('h3', '', `${PART_LABELS[q.part]} · ${q.title}`));
    const practise = el('button', 'btn btn-primary btn-sm', 'Practise answering');
    practise.type = 'button';
    practise.addEventListener('click', () => launchPractice(q));
    head.appendChild(practise);
    panel.appendChild(head);

    panel.appendChild(el('p', 'exam-question-text', q.question));
    if (q.cue) panel.appendChild(el('p', 'writing-prompt-cue', q.cue));

    const actions = el('div', 'exam-actions');
    const cached = ui.cache[q.id];
    const modelBtn = el(
      'button',
      'btn btn-ghost',
      ui.loadingId === q.id ? 'Writing model answer…' : cached ? 'Regenerate model answer' : 'Band 8 model answer'
    );
    modelBtn.type = 'button';
    modelBtn.disabled = ui.loadingId === q.id;
    modelBtn.addEventListener('click', () => fetchModelAnswer(q));
    actions.appendChild(modelBtn);

    if (cached) {
      const listen = el('button', 'btn btn-ghost', ui.speakingId === q.id ? 'Stop audio' : 'Listen');
      listen.type = 'button';
      listen.addEventListener('click', () => toggleListen(q));
      actions.appendChild(listen);
    }
    panel.appendChild(actions);

    if (ui.error) {
      panel.appendChild(el('div', 'impromptu-error-box', ui.error));
    }

    if (cached) {
      const answerBox = el('div', 'exam-model-answer');
      answerBox.appendChild(el('span', 'exam-model-label', `Model answer · ${cached.model || 'Gemini'}`));
      for (const para of String(cached.answer || '').split(/\n{1,}/)) {
        const trimmed = para.trim();
        if (trimmed) answerBox.appendChild(el('p', '', trimmed));
      }
      panel.appendChild(answerBox);

      if (cached.vocabulary && cached.vocabulary.length) {
        const vocab = el('div', 'exam-vocab');
        vocab.appendChild(el('h4', '', 'Phrases to steal'));
        const list = el('ul', 'exam-vocab-list');
        for (const item of cached.vocabulary) {
          const li = el('li');
          li.appendChild(el('strong', '', item.phrase));
          li.appendChild(el('span', '', ` — ${item.meaning}`));
          if (item.example) li.appendChild(el('em', '', ` e.g. ${item.example}`));
          list.appendChild(li);
        }
        vocab.appendChild(list);
        panel.appendChild(vocab);
      }

      if (cached.deliveryTips && cached.deliveryTips.length) {
        const tips = el('div', 'exam-tips');
        tips.appendChild(el('h4', '', 'Delivery tips'));
        const list = el('ul', 'exam-vocab-list');
        for (const tip of cached.deliveryTips) list.appendChild(el('li', '', tip));
        tips.appendChild(list);
        panel.appendChild(tips);
      }
    }
  }

  function launchPractice(q) {
    const b = bridge();
    if (!b || typeof b.launchCustomTopic !== 'function') {
      ui.error = 'Speaking practice is not ready yet. Try again in a moment.';
      render();
      return;
    }
    b.launchCustomTopic({
      title: q.question,
      prompt: q.cue || q.question,
      cue: q.cue || '',
      category: 'IELTS Exam',
      durationSec: q.seconds,
    });
  }

  function toggleListen(q) {
    const b = bridge();
    const cached = ui.cache[q.id];
    if (!b || !cached) return;
    if (ui.speakingId === q.id) {
      if (typeof b.stopAudio === 'function') b.stopAudio();
      ui.speakingId = '';
      render();
      return;
    }
    ui.speakingId = q.id;
    render();
    Promise.resolve(b.speak(cached.answer)).finally(() => {
      if (ui.speakingId === q.id) {
        ui.speakingId = '';
        render();
      }
    });
  }

  async function fetchModelAnswer(q) {
    if (ui.loadingId) return;
    const b = bridge();
    if (!b || typeof b.postJson !== 'function') {
      ui.error = 'Backend is not ready yet. Try again in a moment.';
      render();
      return;
    }
    ui.loadingId = q.id;
    ui.error = '';
    render();
    try {
      const res = await b.postJson('/api/speaking-exam/model-answer', {
        part: q.part,
        question: q.question,
        cue: q.cue || '',
        learner_profile: typeof b.getState === 'function' ? (b.getState().learnerProfile || {}) : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.answer) {
        ui.error = data.detail || data.error || 'Could not write a model answer. Please check the server and try again.';
      } else {
        ui.cache[q.id] = { ...data.answer, model: data.model || '' };
        saveCache();
      }
    } catch {
      ui.error = 'Network error. Check your connection and try again.';
    }
    ui.loadingId = '';
    render();
  }

  function render() {
    renderTabs();
    renderList();
    renderQuestion();
  }

  function bind() {
    if (bind.done) return;
    bind.done = true;
    $('examBackBtn')?.addEventListener('click', () => {
      const b = bridge();
      if (b && typeof b.switchView === 'function') b.switchView('home');
    });
  }

  function init() {
    bind();
    loadCache();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.VerboExam = {
    render,
    QUESTION_BANK,
  };
})(window);
