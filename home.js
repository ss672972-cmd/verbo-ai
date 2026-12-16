(function (global) {
  'use strict';

  const ONBOARDING_DATA_KEY = 'verbo_onboarding_data';

  function readOnboardingData() {
    try {
      const raw = localStorage.getItem(ONBOARDING_DATA_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function mapGoalToTopicCategory(goal) {
    const g = String(goal || '').toLowerCase();
    if (g.includes('ielts') || g.includes('toefl') || g.includes('exam')) {
      return 'IELTS / TOEFL Cue Cards';
    }
    if (g.includes('work') || g.includes('career') || g.includes('client')) {
      return 'Workplace & Client Calls';
    }
    if (g.includes('everyday') || g.includes('daily') || g.includes('fluency') || g.includes('confidence')) {
      return 'Everyday Opinions';
    }
    return 'Job Interviews';
  }

  function formatShortLevel(level) {
    const s = String(level || '').trim();
    if (!s) return 'B1 Intermediate';
    if (/beginner/i.test(s)) return 'A1–A2 Beginner';
    if (/upper-intermediate|\bb2\b/i.test(s)) return 'B2 Upper-Int';
    if (/intermediate|\bb1\b/i.test(s)) return 'B1 Intermediate';
    if (/advanced|\bc1\b|\bc2\b/i.test(s)) return 'C1 Advanced';
    return s.length > 18 ? `${s.slice(0, 17)}…` : s;
  }

  function getGreetingText(learnerName) {
    const hour = new Date().getHours();
    const base = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const cleanName = String(learnerName || '').trim();
    if (cleanName && cleanName !== 'You' && cleanName !== 'Verbo Learner') {
      return `${base}, ${cleanName.split(/\s+/)[0]}`;
    }
    return `${base} · Ready to speak?`;
  }

  function localDateKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getMonSunWeekDots(sessions) {
    const activeDays = new Set();
    for (const s of sessions || []) {
      const k = s.dateKey || (s.ts ? localDateKey(new Date(s.ts)) : '');
      if (k) activeDays.add(k);
    }
    const today = new Date();
    const todayKey = localDateKey(today);
    const dayOfWeek = (today.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const monday = new Date(today);
    monday.setDate(today.getDate() - dayOfWeek);

    const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    return labels.map((lbl, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const key = localDateKey(d);
      return {
        label: lbl,
        key,
        isToday: key === todayKey,
        isDone: activeDays.has(key),
      };
    });
  }

  function computeTodayMinutes(sessions) {
    const todayKey = localDateKey(new Date());
    let mins = 0;
    for (const s of sessions || []) {
      const key = s.dateKey || (s.ts ? localDateKey(new Date(s.ts)) : '');
      if (key === todayKey) mins += 1;
    }
    return mins;
  }

  function resolveSnapshotScore(sessions, onboardingData, fallbackLevel) {
    const scored = [...(sessions || [])]
      .reverse()
      .find((s) => s && s.pillars && (s.band !== null || Number(s.overall) > 0));

    if (scored) {
      const bandNum = scored.band !== null && scored.band !== undefined ? Number(scored.band) : null;
      return {
        band: bandNum !== null && Number.isFinite(bandNum) ? bandNum.toFixed(1) : '--',
        overall: Number.isFinite(Number(scored.overall)) ? Math.round(Number(scored.overall)) : null,
        levelTag: formatShortLevel(fallbackLevel),
        pillars: {
          fluency: Number(scored.pillars.fluency || 0),
          pronunciation: Number(scored.pillars.pronunciation || 0),
          grammar: Number(scored.pillars.grammar || 0),
          vocabulary: Number(scored.pillars.vocabulary || 0),
        },
        sourceLabel: scored.label || 'Latest Speech Report',
      };
    }

    const base = onboardingData?.baselineScore;
    if (base && !base.skipped && base.pillars) {
      return {
        band: String(base.band || '6.5'),
        overall: Number.isFinite(Number(base.overall)) ? Math.round(Number(base.overall)) : 74,
        levelTag: String(base.levelTag || formatShortLevel(fallbackLevel)),
        pillars: {
          fluency: Number(base.pillars.fluency || 0),
          pronunciation: Number(base.pillars.pronunciation || 0),
          grammar: Number(base.pillars.grammar || 0),
          vocabulary: Number(base.pillars.vocabulary || 0),
        },
        sourceLabel: 'Baseline Speech Check',
      };
    }

    return null;
  }

  function buildOrderedTopics(allTopics, preferredCategory) {
    const list = Array.isArray(allTopics) ? allTopics : [];
    const primary = list.filter((t) => t.category === preferredCategory);
    const rest = list.filter((t) => t.category !== preferredCategory);
    return primary.length > 0 ? [...primary, ...rest] : [...list];
  }

  function renderHomeDashboard(ctx) {
    const {
      learnerProfile,
      sessions,
      allTopics,
      heroOffset,
      onLaunchTopic,
      onOpenSpeakingTab,
      onOpenAccentTab,
      onOpenTopicsBank,
      onOpenProgressTab,
    } = ctx;

    const onboardingData = readOnboardingData();
    const goal = String(learnerProfile?.goal || onboardingData?.goal || 'Crack Job Interviews').trim();
    const level = String(learnerProfile?.level || onboardingData?.level || 'Intermediate (B1)').trim();
    const dailyCommitment = String(onboardingData?.dailyCommitment || '10 min/day').trim();
    const targetMins = Math.max(5, parseInt(dailyCommitment, 10) || 10);
    const preferredCat = mapGoalToTopicCategory(goal);
    const ordered = buildOrderedTopics(allTopics, preferredCat);
    const heroTopic = ordered[Math.abs(heroOffset || 0) % ordered.length] || ordered[0];

    // 1. Update Sticky Topbar Context
    const greetingEl = document.getElementById('topbarGreeting');
    if (greetingEl) {
      greetingEl.textContent = getGreetingText(learnerProfile?.name);
    }
    const levelEl = document.getElementById('topbarLevelPill');
    if (levelEl) {
      levelEl.textContent = formatShortLevel(level);
    }

    // 2. Hero Action Card
    if (heroTopic) {
      const catEl = document.getElementById('homeHeroCategory');
      const titleEl = document.getElementById('homeHeroTitle');
      const cueEl = document.getElementById('homeHeroCue');
      if (catEl) catEl.textContent = heroTopic.category;
      if (titleEl) titleEl.textContent = heroTopic.title;
      if (cueEl) cueEl.textContent = heroTopic.cue || heroTopic.prompt;
    }

    // 3. Daily Habit & Momentum Bar
    const todayMins = computeTodayMinutes(sessions);
    const goalTextEl = document.getElementById('homeGoalProgressText');
    if (goalTextEl) {
      goalTextEl.textContent = `${todayMins} / ${targetMins} mins today`;
    }
    const goalBadgeEl = document.getElementById('homeGoalDoneBadge');
    if (goalBadgeEl) {
      goalBadgeEl.classList.toggle('hidden', todayMins < targetMins);
    }
    const segWrap = document.getElementById('homeGoalSegments');
    if (segWrap) {
      const totalSegs = 5;
      const ratio = Math.min(1, todayMins / targetMins);
      const filledSegs = todayMins > 0 ? Math.max(1, Math.round(ratio * totalSegs)) : 0;
      segWrap.innerHTML = '';
      for (let i = 0; i < totalSegs; i++) {
        const seg = document.createElement('span');
        seg.className = `home-seg${i < filledSegs ? ' is-filled' : ''}${todayMins >= targetMins ? ' is-complete' : ''}`;
        segWrap.appendChild(seg);
      }
    }

    const weekDotsEl = document.getElementById('homeWeekDots');
    if (weekDotsEl) {
      const dots = getMonSunWeekDots(sessions);
      weekDotsEl.innerHTML = '';
      for (const d of dots) {
        const col = document.createElement('div');
        col.className = `home-day-dot${d.isToday ? ' is-today' : ''}${d.isDone ? ' is-done' : ''}`;
        col.title = `${d.key}${d.isDone ? ' · Practiced' : ''}`;
        const lbl = document.createElement('span');
        lbl.textContent = d.label;
        const circle = document.createElement('i');
        col.appendChild(lbl);
        col.appendChild(circle);
        weekDotsEl.appendChild(col);
      }
    }

    // 4. Fluency Snapshot (4-Pillar Breakdown)
    const snapshot = resolveSnapshotScore(sessions, onboardingData, level);
    const emptyEl = document.getElementById('homeSnapshotEmpty');
    const bodyEl = document.getElementById('homeSnapshotBody');
    if (emptyEl && bodyEl) {
      if (!snapshot) {
        emptyEl.classList.remove('hidden');
        bodyEl.classList.add('hidden');
      } else {
        emptyEl.classList.add('hidden');
        bodyEl.classList.remove('hidden');

        const bandEl = document.getElementById('homeSnapBand');
        const ratingEl = document.getElementById('homeSnapRating');
        const sourceEl = document.getElementById('homeSnapSource');
        if (bandEl) bandEl.textContent = snapshot.band !== '--' ? `Band ${snapshot.band}` : `${snapshot.overall}%`;
        if (ratingEl) {
          ratingEl.textContent = snapshot.overall !== null
            ? `${snapshot.levelTag} · ${snapshot.overall}/100`
            : snapshot.levelTag;
        }
        if (sourceEl) sourceEl.textContent = snapshot.sourceLabel;

        const pillarRows = [
          ['fluency', 'homeSnapFluencyVal', 'homeSnapFluencyBar'],
          ['pronunciation', 'homeSnapPronVal', 'homeSnapPronBar'],
          ['grammar', 'homeSnapGrammarVal', 'homeSnapGrammarBar'],
          ['vocabulary', 'homeSnapVocabVal', 'homeSnapVocabBar'],
        ];
        for (const [key, valId, barId] of pillarRows) {
          const val = Math.max(0, Math.min(100, snapshot.pillars[key] || 0));
          const valEl = document.getElementById(valId);
          const barEl = document.getElementById(barId);
          if (valEl) valEl.textContent = `${val}%`;
          if (barEl) barEl.style.width = `${val}%`;
        }
      }
    }

    // 5. Smart Topic Queue ("Up Next for [Goal]")
    const queueHeading = document.getElementById('homeQueueHeading');
    if (queueHeading) {
      queueHeading.textContent = `Up Next for ${goal}`;
    }
    const queueList = document.getElementById('homeTopicQueueList');
    if (queueList) {
      const candidates = ordered.filter((t) => !heroTopic || t.id !== heroTopic.id).slice(0, 3);
      queueList.innerHTML = '';
      for (const topic of candidates) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'home-queue-row';

        const copy = document.createElement('div');
        copy.className = 'home-queue-copy';
        const tTitle = document.createElement('strong');
        tTitle.textContent = topic.title;
        const tTag = document.createElement('span');
        tTag.className = 'home-queue-tag';
        tTag.textContent = topic.category;
        copy.appendChild(tTitle);
        copy.appendChild(tTag);

        const iconWrap = document.createElement('span');
        iconWrap.className = 'home-queue-play';
        iconWrap.setAttribute('aria-hidden', 'true');
        iconWrap.innerHTML =
          '<svg class="ui-icon" viewBox="0 0 24 24"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';

        row.appendChild(copy);
        row.appendChild(iconWrap);
        row.addEventListener('click', () => {
          if (typeof onLaunchTopic === 'function') onLaunchTopic(topic);
        });
        queueList.appendChild(row);
      }
    }

    return {
      heroTopic,
      preferredCat,
      orderedCount: ordered.length,
    };
  }

  global.VerboHome = {
    renderHomeDashboard,
    mapGoalToTopicCategory,
    formatShortLevel,
    readOnboardingData,
  };
})(window);
