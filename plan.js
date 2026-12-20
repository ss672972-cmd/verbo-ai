(function (global) {
  'use strict';

  const PLAN_KEY = 'ss_plan_v1';
  const PILLAR_LABELS = {
    fluency: 'Fluency',
    grammar: 'Grammar',
    vocabulary: 'Vocabulary',
    pronunciation: 'Pronunciation',
  };

  const LESSONS = [
    {
      id: 'flu-1',
      pillar: 'fluency',
      title: 'Link your ideas instead of starting over',
      minutes: 7,
      teach: [
        'Use signposts like "First…", "What is more…", "That is why…" so your answer flows in one line.',
        'Swap "um" for a silent half-second pause — silence sounds more confident than fillers.',
        'Finish the thought before adding a new one; one clear idea beats three half-ideas.',
      ],
      tip: 'Aim for 90–120 words per minute — fast enough to flow, slow enough to be clear.',
      speaking: {
        mode: 'impromptu',
        topicId: 'ai-1',
        instruction: 'Speak for 60 seconds using at least three linking phrases. Pause silently instead of saying "um".',
      },
    },
    {
      id: 'gram-1',
      pillar: 'grammar',
      title: 'Past tense that never slips',
      minutes: 8,
      teach: [
        'Regular verbs add -ed ("worked", "planned"); irregulars change form ("went", "took", "made").',
        'After "did" or "didn\'t", use the base verb: "Did you go?", not "Did you went?".',
        'Anchor your story in time ("Last year…", "When I was in college…") so the tense stays consistent.',
      ],
      tip: 'Record, then re-listen for verbs that should end in -ed or change form.',
      speaking: {
        mode: 'impromptu',
        topicId: 'ai-3',
        instruction: 'Tell a 60-second achievement story. Every past action should use the correct past tense.',
      },
    },
    {
      id: 'vocab-1',
      pillar: 'vocabulary',
      title: 'Replace "very good" with precise words',
      minutes: 6,
      teach: [
        'Strong adjectives carry the meaning: "reliable", "convincing", "demanding", "rewarding".',
        'Name the exact thing: "shorten the deadline" is clearer than "make the time less".',
        'Learn phrases, not single words: "take ownership of", "follow up on", "run into a problem".',
      ],
      tip: 'After each answer, pick three plain words and upgrade them.',
      speaking: {
        mode: 'impromptu',
        topicId: 'client-2',
        instruction: 'Push back on an unrealistic timeline in 60 seconds. Use three precise workplace phrases.',
      },
    },
    {
      id: 'pron-1',
      pillar: 'pronunciation',
      title: 'Clear consonants at the end of words',
      minutes: 8,
      teach: [
        'Indian English often softens final /t/, /d/ and /k/ — land them lightly: "worked", "need", "talk".',
        'Link a final consonant to the next vowel: "worked_on", "need_a".',
        'Slow down 10% on the last word of a sentence so the listener hears the ending.',
      ],
      tip: 'Practice the target words in Accent Lab right after this lesson.',
      speaking: {
        mode: 'accent',
        instruction: 'Complete one Accent Lab drill set and focus on landing the final consonant of each word.',
      },
    },
    {
      id: 'flu-2',
      pillar: 'fluency',
      title: 'The P-R-E answer shape',
      minutes: 7,
      teach: [
        'Point: answer the question in one sentence.',
        'Reason: say why in one or two sentences.',
        'Example: close with one short real example — this is what makes answers sound fluent.',
      ],
      tip: 'If you lose your place, return to the Point sentence instead of restarting.',
      speaking: {
        mode: 'impromptu',
        topicId: 'ielts-4',
        instruction: 'Use Point → Reason → Example to answer in 60 seconds. Say your Point in the first sentence.',
      },
    },
    {
      id: 'gram-2',
      pillar: 'grammar',
      title: 'Articles: a, an, the',
      minutes: 8,
      teach: [
        'Use "a/an" the first time you mention a countable singular thing: "I joined a startup."',
        'Use "the" when your listener knows which one: "the startup I joined last year".',
        'No article for general ideas: "I enjoy teamwork", "Technology changes work".',
      ],
      tip: 'Listen for missing "a/the" before job titles and objects.',
      speaking: {
        mode: 'impromptu',
        topicId: 'ielts-2',
        instruction: 'Describe a piece of technology in 60 seconds. Check every countable noun for a/an/the.',
      },
    },
    {
      id: 'vocab-2',
      pillar: 'vocabulary',
      title: 'Sound diplomatic, not blunt',
      minutes: 7,
      teach: [
        'Soften requests: "Would it be possible to…?" instead of "I want…".',
        'Acknowledge before disagreeing: "I see your point, however…".',
        'Use tentative verbs: "I was wondering if…", "It might be worth…".',
      ],
      tip: 'Diplomatic phrasing matters most in workplace and client calls.',
      speaking: {
        mode: 'impromptu',
        topicId: 'ai-5',
        instruction: 'Disagree politely with a manager in 60 seconds. Use two softening phrases.',
      },
    },
    {
      id: 'pron-2',
      pillar: 'pronunciation',
      title: 'V vs W and stress on key words',
      minutes: 8,
      teach: [
        'For /v/, the top teeth touch the bottom lip; for /w/, round both lips with no teeth contact.',
        'Stress the word that carries the meaning: "I sent the report YESTERDAY."',
        'Unstressed words get shorter, not unclear — keep the sentence rhythm musical.',
      ],
      tip: 'Exaggerate the distinction ten times slowly, then say it at normal speed.',
      speaking: {
        mode: 'wordbank',
        instruction: 'Open Word Bank and say each due phrase aloud. "Hear it" first, then tap "Say it" and compare.',
      },
    },
    {
      id: 'flu-3',
      pillar: 'fluency',
      title: 'Think ahead, not word by word',
      minutes: 7,
      teach: [
        'While you speak one sentence, plan only the first three words of the next one.',
        'Use a holding phrase to buy time: "That is an interesting question…" instead of freezing.',
        'End answers with a short wrap-up sentence instead of trailing off.',
      ],
      tip: 'Fluent speakers pause at idea boundaries, not inside phrases.',
      speaking: {
        mode: 'call',
        instruction: 'Start a hands-free call with Sarah and keep the conversation going for at least two minutes.',
      },
    },
    {
      id: 'gram-3',
      pillar: 'grammar',
      title: 'Complex sentences without breaking them',
      minutes: 8,
      teach: [
        'Join two ideas with "because", "although", "which" or "so that" — one connector per sentence.',
        'Keep the main verb close to its subject; move long phrases to the end.',
        'Use "although" with two contrasting clauses: "Although the task was hard, we finished on time."',
      ],
      tip: 'Mix short and long sentences — variety is half of grammatical range.',
      speaking: {
        mode: 'impromptu',
        topicId: 'client-1',
        instruction: 'Give a 60-second status update using at least two complex sentences with connectors.',
      },
    },
    {
      id: 'vocab-3',
      pillar: 'vocabulary',
      title: 'Paraphrase instead of repeating the prompt',
      minutes: 7,
      teach: [
        'Restate the question with synonyms: "remote work" → "working from home", "children" → "young learners".',
        'Use "one reason is…", "another factor is…" to avoid repeating the same sentence starter.',
        'Keep a small synonym bank for your most common topics.',
      ],
      tip: 'If you repeat a word three times, plan a synonym before the third.',
      speaking: {
        mode: 'impromptu',
        topicId: 'ielts-1',
        instruction: 'Describe a skill you learned in 60 seconds without repeating the prompt words more than once.',
      },
    },
    {
      id: 'pron-3',
      pillar: 'pronunciation',
      title: 'Word stress in longer words',
      minutes: 7,
      teach: [
        'Stress one beat in each multi-syllable word: com-MU-ni-cate, im-POR-tant, de-CI-sion.',
        'Make the stressed syllable longer and louder — not the whole word.',
        'Practice stress pairs: PHO-to-graph vs pho-TO-gra-phy.',
      ],
      tip: 'Clear stress helps listeners more than a perfect accent.',
      speaking: {
        mode: 'accent',
        instruction: 'Complete one Accent Lab drill set and exaggerate the stressed syllable in every word.',
      },
    },
  ];

  function localDateKey(date) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(PLAN_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object' && parsed.days && typeof parsed.days === 'object') {
        return parsed;
      }
    } catch {
      // ignore corrupt storage
    }
    return { days: {} };
  }

  function saveStore(store) {
    try {
      localStorage.setItem(PLAN_KEY, JSON.stringify(store));
    } catch {
      // ignore storage quota errors
    }
  }

  function getLesson(id) {
    return LESSONS.find((l) => l.id === id) || null;
  }

  function averagePillars(sessions) {
    const recent = (sessions || []).filter((s) => s && s.pillars && typeof s.pillars === 'object').slice(0, 5);
    const keys = ['fluency', 'pronunciation', 'grammar', 'vocabulary'];
    const totals = {};
    for (const key of keys) {
      const values = recent.map((s) => Number(s.pillars[key])).filter((v) => Number.isFinite(v) && v > 0);
      totals[key] = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
    }
    return totals;
  }

  function weakestPillar(pillars) {
    let weakest = null;
    let lowest = Infinity;
    for (const key of Object.keys(PILLAR_LABELS)) {
      const val = pillars[key];
      if (typeof val === 'number' && val < lowest) {
        lowest = val;
        weakest = key;
      }
    }
    return weakest;
  }

  function resolveFocusPillar(sessions, onboarding) {
    const pillars = averagePillars(sessions);
    const scored = weakestPillar(pillars);
    if (scored) return { pillar: scored, pillars };
    const fallback = String(onboarding?.weakPillar || onboarding?.problem || onboarding?.focus || '').toLowerCase();
    if (fallback && PILLAR_LABELS[fallback]) return { pillar: fallback, pillars };
    return { pillar: 'fluency', pillars };
  }

  function pickLessonFor(pillar, pastEntries) {
    const pool = LESSONS.filter((l) => l.pillar === pillar);
    const usedIds = new Set(pastEntries.map((e) => e.lessonId));
    const fresh = pool.find((l) => !usedIds.has(l.id));
    if (fresh) return fresh;
    const count = pastEntries.length;
    return pool[count % pool.length];
  }

  function ensureToday(bridge) {
    const store = loadStore();
    const todayKey = localDateKey(new Date());
    const pastKeys = Object.keys(store.days).filter((k) => k !== todayKey).sort();
    if (store.days[todayKey]) {
      const existing = store.days[todayKey];
      if (getLesson(existing.lessonId)) {
        return { store, todayKey, entry: existing, pastKeys };
      }
    }
    const state = typeof bridge.getState === 'function' ? bridge.getState() : {};
    const { pillar, pillars } = resolveFocusPillar(state.sessions, state.onboarding);
    const pastEntries = pastKeys.map((k) => ({ ...store.days[k], date: k })).filter((e) => getLesson(e.lessonId));
    const lesson = pickLessonFor(pillar, pastEntries);
    const entry = {
      lessonId: lesson.id,
      pillar: lesson.pillar,
      dayNumber: pastKeys.length + 1,
      read: false,
      taskDone: false,
      createdAt: new Date().toISOString(),
      pillarSnapshot: pillars,
    };
    store.days[todayKey] = entry;
    saveStore(store);
    return { store, todayKey, entry, pastKeys };
  }

  function previousDayEntry(store, todayKey) {
    const keys = Object.keys(store.days).filter((k) => k < todayKey).sort();
    for (let i = keys.length - 1; i >= 0; i--) {
      const entry = store.days[keys[i]];
      const lesson = getLesson(entry.lessonId);
      if (lesson) return { date: keys[i], entry, lesson };
    }
    return null;
  }

  function render() {
    const bridge = global.VerboBridge;
    const host = document.getElementById('homeTodayPlan');
    if (!host || !bridge) return;
    const { store, todayKey, entry, pastKeys } = ensureToday(bridge);
    const lesson = getLesson(entry.lessonId);
    if (!lesson) return;
    const prev = previousDayEntry(store, todayKey);
    const state = typeof bridge.getState === 'function' ? bridge.getState() : {};
    const pillarNow = averagePillars(state.sessions)[lesson.pillar];

    host.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'plan-head';
    const titleWrap = document.createElement('div');
    const kicker = document.createElement('span');
    kicker.className = 'plan-kicker';
    kicker.textContent = `Today's Plan · Day ${entry.dayNumber}`;
    const h2 = document.createElement('h2');
    h2.className = 'plan-title';
    h2.textContent = lesson.title;
    titleWrap.appendChild(kicker);
    titleWrap.appendChild(h2);
    const meta = document.createElement('div');
    meta.className = 'plan-meta';
    const pillarChip = document.createElement('span');
    pillarChip.className = `plan-chip plan-chip-${lesson.pillar}`;
    pillarChip.textContent = `${PILLAR_LABELS[lesson.pillar]}${typeof pillarNow === 'number' ? ` · ${pillarNow}%` : ''}`;
    const minChip = document.createElement('span');
    minChip.className = 'plan-chip plan-chip-muted';
    minChip.textContent = `${lesson.minutes} min`;
    meta.appendChild(pillarChip);
    meta.appendChild(minChip);
    head.appendChild(titleWrap);
    head.appendChild(meta);
    host.appendChild(head);

    const dayCount = pastKeys.length + 1;
    const contextLine = document.createElement('p');
    contextLine.className = 'plan-context';
    contextLine.textContent = prev
      ? `Yesterday: ${prev.lesson.title}. Today adds: ${lesson.title}.`
      : `Day 1 of your adaptive plan — picked for your lowest pillar${typeof pillarNow === 'number' ? ` (${PILLAR_LABELS[lesson.pillar]} ${pillarNow}%)` : ''}.`;
    host.appendChild(contextLine);

    const teachList = document.createElement('ul');
    teachList.className = 'plan-teach-list';
    for (const line of lesson.teach) {
      const li = document.createElement('li');
      li.textContent = line;
      teachList.appendChild(li);
    }
    host.appendChild(teachList);

    const tip = document.createElement('p');
    tip.className = 'plan-tip';
    tip.textContent = `Coach tip: ${lesson.tip}`;
    host.appendChild(tip);

    const taskBox = document.createElement('div');
    taskBox.className = `plan-task${entry.taskDone ? ' is-done' : ''}`;
    const taskLabel = document.createElement('span');
    taskLabel.className = 'plan-task-label';
    taskLabel.textContent = entry.taskDone ? 'Speaking task · Completed today' : 'Speaking task';
    const taskText = document.createElement('p');
    taskText.className = 'plan-task-text';
    taskText.textContent = lesson.speaking.instruction;
    taskBox.appendChild(taskLabel);
    taskBox.appendChild(taskText);

    const actions = document.createElement('div');
    actions.className = 'plan-actions';
    if (entry.taskDone) {
      const done = document.createElement('span');
      done.className = 'plan-done-badge';
      done.textContent = 'Done for today — come back tomorrow for Day ' + (dayCount + 1);
      actions.appendChild(done);
    } else {
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'btn btn-primary btn-sm plan-start-btn';
      startBtn.textContent = 'Start speaking task';
      startBtn.addEventListener('click', () => startTask(lesson));
      actions.appendChild(startBtn);
    }
    const footer = document.createElement('span');
    footer.className = 'plan-footer-note';
    footer.textContent = `Day ${entry.dayNumber} · adapts to your lowest pillar`;
    actions.appendChild(footer);
    taskBox.appendChild(actions);
    host.appendChild(taskBox);
  }

  function startTask(lesson) {
    const bridge = global.VerboBridge;
    if (!bridge) return;
    const mode = lesson.speaking.mode;
    if (mode === 'impromptu' && typeof bridge.launchTopicById === 'function') {
      bridge.launchTopicById(lesson.speaking.topicId);
    } else if (mode === 'call' && typeof bridge.startCall === 'function') {
      bridge.startCall({ theme: lesson.title });
    } else if (mode === 'accent' && typeof bridge.switchView === 'function') {
      bridge.switchView('accent');
    } else if (mode === 'writing' && typeof bridge.switchView === 'function') {
      bridge.switchView('writing');
    } else if (mode === 'wordbank' && typeof bridge.openWordbank === 'function') {
      bridge.openWordbank();
    }
  }

  function markTaskDone(mode, label) {
    const bridge = global.VerboBridge;
    if (!bridge) return;
    const { store, todayKey, entry } = ensureToday(bridge);
    if (entry.taskDone) return;
    const lesson = getLesson(entry.lessonId);
    if (!lesson) return;
    if (lesson.speaking.mode !== mode) return;
    if (mode === 'impromptu') {
      const topics = typeof bridge.getTopics === 'function' ? bridge.getTopics() : [];
      const target = topics.find((t) => t.id === lesson.speaking.topicId);
      if (target && label && target.title !== label) return;
    }
    entry.taskDone = true;
    entry.completedAt = new Date().toISOString();
    store.days[todayKey] = entry;
    saveStore(store);
    render();
  }

  function notifySession({ mode, label }) {
    markTaskDone(mode, label);
  }

  function notifyTaskMode(mode) {
    markTaskDone(mode, null);
  }

  function getPlanSnapshot() {
    const bridge = global.VerboBridge;
    if (!bridge) return null;
    const { store, todayKey, entry, pastKeys } = ensureToday(bridge);
    return {
      todayKey,
      entry,
      completedDays: pastKeys.length + (entry.taskDone ? 1 : 0),
      lesson: getLesson(entry.lessonId),
      store,
    };
  }

  global.VerboPlan = {
    render,
    notifySession,
    notifyTaskMode,
    getPlanSnapshot,
    LESSONS,
    reset() {
      try {
        localStorage.removeItem(PLAN_KEY);
      } catch {
        // ignore
      }
    },
  };
})(window);
