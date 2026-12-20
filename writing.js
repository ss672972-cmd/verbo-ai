(function (global) {
  'use strict';

  const DRAFT_KEY = 'ss_writing_draft_v1';
  const TARGET_WORDS = { task1: 150, task2: 250 };
  const TARGET_MINUTES = { task1: 20, task2: 40 };

  const PROMPTS = [
    {
      id: 't1-bar',
      taskType: 'task1',
      title: 'Bar chart · Remote work by age group',
      prompt:
        'The bar chart below shows the percentage of employees in four age groups who worked mainly from home in 2019 and 2024 in a European country. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
      cue: 'Write at least 150 words in about 20 minutes. Include a clear overview, then group the data logically (e.g., by age group or by year).',
      modelAnswer:
        'The bar chart compares the proportion of workers in four age groups who worked mainly from home in 2019 and 2024 in one European country.\n\nOverall, remote work became more common in every age group over the five-year period, and younger employees were consistently the most likely to work from home. The gap between the youngest and oldest groups narrowed noticeably.\n\nIn 2019, around 34% of workers aged 25–34 worked mainly from home, the highest figure among the four groups. This rose to roughly 52% in 2024. A similar upward trend was seen among 35–44-year-olds, whose share increased from 28% to 44%. By contrast, only about 12% of employees aged 45–54 worked remotely in 2019, although this more than doubled to 26% five years later. The oldest group, aged 55 and over, recorded the lowest proportions in both years, rising from 8% to 17%.\n\nIn short, although remote work expanded across the workforce, the age gap remained clear: in 2024, workers aged 25–34 were still about three times as likely to work from home as those aged 55 and over.',
    },
    {
      id: 't1-line',
      taskType: 'task1',
      title: 'Line graph · Electricity from renewables',
      prompt:
        'The line graph below shows the share of electricity generated from renewable sources in three countries between 2010 and 2022. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
      cue: 'Write at least 150 words in about 20 minutes. Highlight the overall direction and the crossover points between countries.',
      modelAnswer:
        'The line graph illustrates how the share of electricity produced from renewable sources changed in three countries from 2010 to 2022.\n\nOverall, all three countries generated a considerably larger proportion of their electricity from renewables by 2022 than in 2010. Country A recorded the fastest growth and overtook Country B midway through the period.\n\nIn 2010, Country B led with around 22% of its electricity coming from renewables, followed by Country A at 12% and Country C at just 9%. Country B grew steadily to about 30% by 2016, after which its progress slowed and it reached roughly 36% in 2022. In contrast, Country A rose sharply throughout the period: it matched Country B in around 2017 and climbed to approximately 48% by the end of the period. Country C remained the lowest performer for most of the timeframe, although its share more than tripled from 9% to 29%, narrowing the gap with the other two nations.\n\nBy 2022, therefore, Country A had established a clear lead, while the difference between Country B and Country C had shrunk to around seven percentage points.',
    },
    {
      id: 't1-process',
      taskType: 'task1',
      title: 'Process · How recycled paper is made',
      prompt:
        'The diagram below shows the process of making recycled paper from used paper. Summarise the information by selecting and reporting the main features.',
      cue: 'Write at least 150 words in about 20 minutes. Use the passive voice and sequencing words; state how many main stages there are and mention the final product.',
      modelAnswer:
        'The diagram shows how used paper is turned into new recycled paper through a series of stages.\n\nOverall, the process consists of six main stages, beginning with the collection of waste paper and ending with the production of finished paper rolls. It is largely mechanical, although one stage also involves chemicals.\n\nFirst of all, used paper is collected from homes and offices and transported to a recycling plant. There, it is sorted by hand to remove unwanted materials such as plastic and metal before being shredded into small pieces. The shredded paper is then mixed with water and chemicals in a large tank, which turns it into pulp and breaks down the fibres. After that, the pulp is passed through a sequence of filters to remove ink, glue and other impurities, and it is sprayed onto a moving belt to form sheets. Next, the wet sheets are pressed between rollers to squeeze out water and then dried in a heated chamber. Finally, the dry sheets are wound onto large rolls and cut to size, ready to be sold and used again.',
    },
    {
      id: 't1-table',
      taskType: 'task1',
      title: 'Table · Student satisfaction by faculty',
      prompt:
        'The table below shows the percentage of students in five university faculties who rated four aspects of their course as "good" or "excellent" in 2024. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
      cue: 'Write at least 150 words in about 20 minutes. Pick out the highest and lowest values and the most striking pattern across faculties.',
      modelAnswer:
        'The table compares student satisfaction ratings across five university faculties in four areas — teaching quality, library resources, career support and campus facilities — in 2024.\n\nOverall, teaching quality received the strongest ratings in every faculty, while career support was consistently the weakest area. Business students were the most satisfied overall, whereas Arts students gave the lowest ratings in three of the four categories.\n\nAcross all faculties, at least 78% of students rated teaching quality as good or excellent, with Business recording the highest figure at 92% and Law following closely at 88%. Library resources were also rated positively, particularly by Science students (84%), although Arts students were less impressed, at 69%. Career support was the weakest category everywhere: only 54% of Arts students and 58% of Science students rated it positively, compared with 71% in Business. Campus facilities showed a similar pattern, with satisfaction ranging from 63% in Arts to 80% in Engineering. Law and Science occupied the middle ground in most categories, with scores between 70% and 82%.',
    },
    {
      id: 't2-opinion',
      taskType: 'task2',
      title: 'Opinion · Technology and loneliness',
      prompt:
        'Some people believe that modern technology has made people feel more isolated and lonely, while others think it has brought people closer together. Discuss both views and give your own opinion.',
      cue: 'Write at least 250 words in about 40 minutes. State both sides fairly, then give a clear, sustained position of your own with reasons and examples.',
      modelAnswer:
        'Whether digital technology connects or isolates us is one of the most debated questions of modern life. While online tools have undeniably made communication easier, I believe they have also replaced some of the face-to-face contact that people genuinely need, and that this has contributed to rising loneliness.\n\nOn the one hand, technology allows people to stay in touch across great distances. Migrant workers can video-call their families every day, and people with niche interests can find supportive communities online that they might never encounter locally. For those who are housebound, elderly or living in remote areas, digital platforms can be a genuine lifeline rather than a cause of isolation.\n\nOn the other hand, convenience can quietly erode real connection. When a text message replaces a conversation or a shared meal, relationships often become shallower. Moreover, social media encourages constant comparison: young people in particular may spend hours scrolling through curated images of other people\'s lives, which can intensify feelings of inadequacy and exclusion. A growing body of research links heavy social-media use among adolescents with poorer mental health, and it is not difficult to see why spending an evening online alone may feel lonelier than meeting a friend in person.\n\nIn my view, the impact of technology depends largely on how deliberately we use it. A video call with a parent who lives abroad is a real improvement, whereas another hour of aimless scrolling is not. I therefore strongly believe that technology has made loneliness worse in general, not because devices are harmful in themselves, but because they make it easy to avoid the effort that genuine relationships require.\n\nIn conclusion, although technology offers valuable ways to stay connected, I believe its overall effect on loneliness has been negative. Individuals and schools should treat face-to-face relationships as the priority and use digital tools to support them, rather than as a substitute for them.',
    },
    {
      id: 't2-discuss',
      taskType: 'task2',
      title: 'Discussion · Working from home',
      prompt:
        'Some people think that working from home increases productivity and improves work–life balance. Others argue that it weakens teamwork and slows career growth. Discuss both views and give your opinion.',
      cue: 'Write at least 250 words in about 40 minutes. Give a balanced discussion, then a clear opinion with specific examples.',
      modelAnswer:
        'Remote work has become a permanent feature of many workplaces since the pandemic, yet opinions about its value remain sharply divided. This essay will examine both the benefits and the drawbacks of working from home before explaining why I believe a hybrid arrangement is usually the most sensible compromise.\n\nThere are clear advantages to working remotely. Employees save time and money on commuting, which can free up an hour or more each day for family, rest or exercise. Many workers also report fewer office interruptions, allowing them to concentrate on demanding tasks. For parents and people with disabilities, flexible home working can make employment possible in the first place, and companies benefit from a wider pool of talent when location is no longer a barrier.\n\nNevertheless, the disadvantages are serious. Teamwork often suffers when colleagues never meet face to face, because informal conversations and quick questions are harder to recreate on video calls. New employees, in particular, may struggle to learn from experienced colleagues or to build the professional relationships that lead to promotion. In addition, the boundary between work and home can blur, with some remote workers checking emails late into the evening and experiencing burnout as a result.\n\nIn my opinion, the drawbacks outweigh the benefits when remote work is total, but disappear largely when it is balanced. A hybrid model that combines focused days at home with collaborative days in the office preserves flexibility without sacrificing mentoring and team spirit. Companies that adopt this approach, such as several large technology firms, report both high retention and strong project outcomes.\n\nIn conclusion, although home working supports productivity and personal flexibility, it can harm teamwork and career development if used exclusively. A carefully managed hybrid system offers the best of both worlds.',
    },
    {
      id: 't2-advantage',
      taskType: 'task2',
      title: 'Advantage/disadvantage · Studying abroad',
      prompt:
        'More and more students are choosing to study at universities in a foreign country. Do the advantages of studying abroad outweigh the disadvantages?',
      cue: 'Write at least 250 words in about 40 minutes. Give your verdict in the introduction and support it throughout with reasons and examples.',
      modelAnswer:
        'An increasing number of young people are enrolling in universities outside their home country. Although studying abroad is expensive and emotionally demanding, I believe its advantages clearly outweigh the drawbacks, because the academic and personal growth it offers is difficult to obtain in any other way.\n\nThe most obvious benefit is academic depth. Foreign universities often provide access to specialised courses, modern laboratories and internationally recognised professors that local institutions may not offer. In addition, living in another country forces students to become independent: they must manage money, solve practical problems and adapt to unfamiliar systems, skills that employers increasingly value. Exposure to a different culture also broadens students\' perspectives, making them more open-minded and better prepared for an interconnected job market.\n\nHowever, there are genuine disadvantages. Tuition fees and living costs in countries such as the United Kingdom or Australia are very high, and many graduates begin their careers with substantial debt. Homesickness, language barriers and cultural misunderstandings can cause stress and may lead some students to underperform academically. There is also a risk that graduates struggle to adjust when they return home, where employers may not recognise a foreign qualification as readily as a local one.\n\nEven so, these difficulties are largely temporary and can be managed with good preparation and financial planning. By contrast, the confidence, global network and advanced knowledge gained abroad can benefit a graduate for a lifetime. For most students who can afford it, the investment pays off.\n\nIn conclusion, while the financial and emotional costs of studying abroad should not be underestimated, I firmly believe that the long-term advantages are far greater than the disadvantages.',
    },
    {
      id: 't2-problem',
      taskType: 'task2',
      title: 'Problem/solution · Traffic in large cities',
      prompt:
        'Traffic congestion is becoming a serious problem in many large cities. What are the main causes of this problem, and what measures could governments take to solve it?',
      cue: 'Write at least 250 words in about 40 minutes. Identify two clear causes and match them with concrete, realistic solutions.',
      modelAnswer:
        'In many major cities, roads that were designed for far fewer vehicles are now blocked for hours every day. This essay will identify the two main causes of congestion — rapid urbanisation and over-reliance on private cars — and suggest practical measures that governments can take to address them.\n\nOne central cause is rapid population and economic growth. As cities expand, millions of people travel from suburbs to business districts at the same time, concentrating demand on a small number of arteries during peak hours. The second cause is the dominance of private cars. When public transport is unreliable, crowded or expensive, commuters understandably choose to drive, and the result is that each additional vehicle slows down everyone else on the road.\n\nGovernments can tackle these problems in several ways. First, they should invest in fast, affordable and well-connected public transport, such as metro lines and dedicated bus lanes, so that driving becomes the less attractive option. Second, cities can discourage unnecessary car use through congestion charges, parking levies and low-emission zones, with the revenue reinvested in buses and cycle paths. Third, flexible working policies and staggered office opening hours can spread the rush hour over a longer period, reducing peak pressure. Finally, planning rules should ensure that new housing is built near transport hubs so that residents do not need a car for daily journeys.\n\nIn conclusion, urban traffic congestion stems mainly from rapid growth and dependence on private vehicles, but it is not inevitable. By combining reliable public transport with carefully designed pricing and planning policies, governments can make city travel faster, cleaner and fairer for everyone.',
    },
    {
      id: 't2-double',
      taskType: 'task2',
      title: 'Double question · Online learning',
      prompt:
        'Online courses have become increasingly popular in recent years. Why are more people choosing to learn online, and do you think this trend is a positive or negative development?',
      cue: 'Write at least 250 words in about 40 minutes. Answer both questions directly — reasons first, then your evaluation of the trend.',
      modelAnswer:
        'Online learning has grown rapidly over the past decade, with millions of adults now completing courses delivered entirely through the internet. There are several reasons for this shift, and in my view it is a largely positive development.\n\nThe main driver is flexibility. Online courses allow learners to study at their own pace and at times that suit work or family commitments, which is especially valuable for working adults and parents. Cost is another important factor: without the need to travel or pay for campus facilities, online providers can offer courses at a fraction of the price of traditional institutions. In addition, the range of subjects is virtually unlimited, so students in small towns can access specialist training that is simply unavailable locally.\n\nAs for whether this trend is beneficial, I believe the advantages are considerable. Online courses widen access to education for people who could never attend a university full-time, and they make lifelong learning practical. Many platforms also use short videos, quizzes and discussion forums that can be more engaging than a traditional lecture. Nevertheless, some caution is warranted: students who lack self-discipline may drop out, and skills that require hands-on practice, such as surgery or laboratory research, cannot be fully taught through a screen. There is also a quality-control problem, since unregulated providers may offer weak content for high fees.\n\nOverall, however, these weaknesses can be addressed through accreditation and blended programmes rather than by rejecting online learning altogether. Because it makes education cheaper, more flexible and more widely available, I consider the rise of online courses on balance a positive development.',
    },
  ];

  let state = {
    taskType: 'task2',
    promptId: 't2-opinion',
    essay: '',
    startedAt: null,
    elapsedSec: 0,
    timerHandle: null,
    busy: false,
    lastResult: null,
    savedForDraft: false,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function bridge() {
    return global.VerboBridge || null;
  }

  function countWords(text) {
    return String(text || '').trim().split(/\s+/).filter((w) => /[a-zA-Z0-9']/.test(w)).length;
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        if (parsed.taskType === 'task1' || parsed.taskType === 'task2') state.taskType = parsed.taskType;
        const found = PROMPTS.find((p) => p.id === parsed.promptId && p.taskType === state.taskType);
        state.promptId = found ? found.id : PROMPTS.find((p) => p.taskType === state.taskType).id;
        state.essay = typeof parsed.essay === 'string' ? parsed.essay : '';
        state.elapsedSec = Number(parsed.elapsedSec) || 0;
      }
    } catch {
      // ignore corrupt draft
    }
    if (!PROMPTS.some((p) => p.id === state.promptId && p.taskType === state.taskType)) {
      state.promptId = PROMPTS.find((p) => p.taskType === state.taskType).id;
    }
  }

  function saveDraft() {
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          taskType: state.taskType,
          promptId: state.promptId,
          essay: state.essay,
          elapsedSec: state.elapsedSec,
        })
      );
    } catch {
      // ignore quota
    }
  }

  function activePrompt() {
    return PROMPTS.find((p) => p.id === state.promptId) || PROMPTS[0];
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function startTimer() {
    if (state.timerHandle) return;
    state.startedAt = Date.now() - state.elapsedSec * 1000;
    state.timerHandle = setInterval(() => {
      state.elapsedSec = Math.floor((Date.now() - state.startedAt) / 1000);
      updateTimerDisplay();
    }, 1000);
    updateTimerDisplay();
  }

  function stopTimer() {
    if (state.timerHandle) clearInterval(state.timerHandle);
    state.timerHandle = null;
  }

  function toggleTimer() {
    if (state.timerHandle) stopTimer();
    else startTimer();
    saveDraft();
    updateTimerDisplay();
  }

  function updateTimerDisplay() {
    const el = $('writingTimer');
    const btn = $('writingTimerToggle');
    if (!el) return;
    const target = TARGET_MINUTES[state.taskType] * 60;
    const remaining = target - state.elapsedSec;
    if (remaining >= 0) {
      el.textContent = `${formatClock(remaining)} left`;
      el.classList.remove('is-overtime');
    } else {
      el.textContent = `+${formatClock(-remaining)} over`;
      el.classList.add('is-overtime');
    }
    if (btn) btn.textContent = state.timerHandle ? 'Pause timer' : state.elapsedSec ? 'Resume timer' : 'Start timer';
  }

  function updateWordCount() {
    const el = $('writingWordCount');
    if (!el) return;
    const target = TARGET_WORDS[state.taskType];
    const words = countWords(state.essay);
    el.textContent = `${words} / ${target} words`;
    el.classList.toggle('is-met', words >= target);
  }

  function renderTaskTabs() {
    const buttons = document.querySelectorAll('#writingTaskTabs [data-task]');
    for (const btn of buttons) {
      const selected = btn.getAttribute('data-task') === state.taskType;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
    }
  }

  function renderPromptList() {
    const host = $('writingPromptList');
    if (!host) return;
    host.innerHTML = '';
    const list = PROMPTS.filter((p) => p.taskType === state.taskType);
    for (const p of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `writing-prompt-item${p.id === state.promptId ? ' is-active' : ''}`;
      btn.textContent = p.title;
      btn.addEventListener('click', () => {
        if (state.busy) return;
        state.promptId = p.id;
        state.lastResult = null;
        renderPromptList();
        renderPromptCard();
        renderResult();
        saveDraft();
        if (state.essay.trim()) {
          const box = $('writingPromptCue');
          if (box) box.textContent = `${p.cue} · Draft kept — clear it if you switch to this prompt.`;
        }
      });
      host.appendChild(btn);
    }
  }

  function renderPromptCard() {
    const p = activePrompt();
    const title = $('writingPromptTitle');
    const text = $('writingPromptText');
    const cue = $('writingPromptCue');
    const model = $('writingModelAnswer');
    const modelWrap = $('writingModelDetails');
    if (title) title.textContent = p.title;
    if (text) text.textContent = p.prompt;
    if (cue) cue.textContent = p.cue;
    if (model) model.textContent = p.modelAnswer;
    if (modelWrap) modelWrap.open = false;
  }

  function criteriaRow(label, value, maxBand) {
    const card = document.createElement('div');
    card.className = 'writing-criterion';
    const top = document.createElement('div');
    top.className = 'writing-criterion-top';
    const name = document.createElement('span');
    name.textContent = label;
    const band = document.createElement('strong');
    band.textContent = `Band ${value.band}`;
    top.appendChild(name);
    top.appendChild(band);
    const track = document.createElement('div');
    track.className = 'writing-criterion-track';
    const fill = document.createElement('div');
    fill.className = 'writing-criterion-fill';
    fill.style.width = `${Math.max(0, Math.min(100, (Number(maxBand) / 9) * 100))}%`;
    track.appendChild(fill);
    card.appendChild(top);
    card.appendChild(track);
    return card;
  }

  function renderResult() {
    const host = $('writingResult');
    if (!host) return;
    host.innerHTML = '';
    const a = state.lastResult;
    if (!a) {
      host.classList.add('hidden');
      return;
    }
    host.classList.remove('hidden');

    const head = document.createElement('div');
    head.className = 'writing-result-head';
    const bandWrap = document.createElement('div');
    const band = document.createElement('strong');
    band.className = 'writing-result-band';
    band.textContent = `Band ${a.band}`;
    const sub = document.createElement('span');
    sub.className = 'writing-result-sub';
    sub.textContent = a.offline
      ? 'Offline estimate · connect the AI examiner for a full review'
      : `IELTS writing estimate · ${a.wordCount || countWords(state.essay)} words`;
    bandWrap.appendChild(band);
    bandWrap.appendChild(sub);
    head.appendChild(bandWrap);

    const sourceTag = document.createElement('span');
    sourceTag.className = `writing-source-tag${a.offline ? ' is-offline' : ''}`;
    sourceTag.textContent = a.offline ? 'Estimated locally' : 'AI examiner';
    head.appendChild(sourceTag);
    host.appendChild(head);

    const summary = document.createElement('p');
    summary.className = 'writing-result-summary';
    summary.textContent = a.summary || '';
    host.appendChild(summary);

    const grid = document.createElement('div');
    grid.className = 'writing-criteria-grid';
    const c = a.criteria || {};
    const rows = [
      [state.taskType === 'task1' ? 'Task Achievement' : 'Task Response', c.taskResponse],
      ['Coherence & Cohesion', c.coherence],
      ['Lexical Resource', c.lexical],
      ['Grammatical Range & Accuracy', c.grammar],
    ];
    for (const [label, item] of rows) {
      if (!item) continue;
      grid.appendChild(criteriaRow(label, item, Number(item.band)));
    }
    host.appendChild(grid);

    if (Array.isArray(a.strengths) && a.strengths.length) {
      const block = document.createElement('div');
      block.className = 'writing-result-block';
      const h = document.createElement('h3');
      h.textContent = 'What worked';
      const ul = document.createElement('ul');
      for (const s of a.strengths) {
        const li = document.createElement('li');
        li.textContent = s;
        ul.appendChild(li);
      }
      block.appendChild(h);
      block.appendChild(ul);
      host.appendChild(block);
    }

    if (Array.isArray(a.improvements) && a.improvements.length) {
      const block = document.createElement('div');
      block.className = 'writing-result-block';
      const h = document.createElement('h3');
      h.textContent = 'What to improve next';
      const ul = document.createElement('ul');
      for (const s of a.improvements) {
        const li = document.createElement('li');
        li.textContent = s;
        ul.appendChild(li);
      }
      block.appendChild(h);
      block.appendChild(ul);
      host.appendChild(block);
    }

    if (Array.isArray(a.corrections) && a.corrections.length) {
      const block = document.createElement('div');
      block.className = 'writing-result-block';
      const h = document.createElement('h3');
      h.textContent = 'Sentence fixes';
      const ul = document.createElement('ul');
      ul.className = 'call-report-corrections';
      for (const fix of a.corrections.slice(0, 5)) {
        const li = document.createElement('li');
        const orig = document.createElement('span');
        orig.className = 'call-corr-orig';
        orig.textContent = fix.original || '';
        const sug = document.createElement('strong');
        sug.textContent = fix.suggestion || '';
        const why = document.createElement('em');
        why.textContent = fix.issue || '';
        li.appendChild(orig);
        li.appendChild(sug);
        li.appendChild(why);
        ul.appendChild(li);
      }
      block.appendChild(h);
      block.appendChild(ul);
      host.appendChild(block);
    }

    if (a.upgradedEssay) {
      const block = document.createElement('div');
      block.className = 'writing-result-block writing-upgraded';
      const headRow = document.createElement('div');
      headRow.className = 'writing-upgraded-head';
      const h = document.createElement('h3');
      h.textContent = a.offline ? 'Cleaned-up version' : 'Upgraded essay · Band 8+';
      headRow.appendChild(h);
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-secondary btn-sm';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(a.upgradedEssay).then(() => {
          copyBtn.textContent = 'Copied';
          setTimeout(() => {
            copyBtn.textContent = 'Copy';
          }, 1600);
        }).catch(() => {
          copyBtn.textContent = 'Copy failed';
        });
      });
      headRow.appendChild(copyBtn);
      block.appendChild(headRow);
      const pre = document.createElement('p');
      pre.className = 'writing-upgraded-text';
      pre.textContent = a.upgradedEssay;
      block.appendChild(pre);
      host.appendChild(block);
    }

    const note = document.createElement('p');
    note.className = 'writing-disclaimer';
    note.textContent = 'IELTS bands here are practice estimates, not official scores. Saved to your progress for tracking.';
    host.appendChild(note);
  }

  function localEstimate(essay, taskType) {
    const engine = global.EnglishPracticeEngine;
    const words = countWords(essay);
    const minWords = TARGET_WORDS[taskType];
    const sentences = essay.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length > 1);
    const sentenceCount = Math.max(1, sentences.length);
    const avgLen = words / sentenceCount;
    const tokens = essay.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
    const unique = new Set(tokens).size;
    const diversity = tokens.length ? unique / tokens.length : 0;
    const longWords = tokens.filter((t) => t.length >= 7).length;
    const longRatio = tokens.length ? longWords / tokens.length : 0;
    const paragraphs = essay.split(/\n\s*\n|\n/).map((p) => p.trim()).filter((p) => p.split(/\s+/).length >= 12);
    const lower = essay.toLowerCase();
    const linkers = (lower.match(/\b(firstly|first of all|secondly|however|moreover|furthermore|in addition|therefore|consequently|on the other hand|by contrast|in conclusion|overall|for example|for instance|as a result|nevertheless|although|whereas|while)\b/g) || []).length;
    const complexMarkers = (lower.match(/\b(although|though|because|since|while|whereas|which|who|that|if|unless|despite|in order to|so that|when)\b/g) || []).length;
    const hasOverview = /\b(overall|in general|in summary|the most (notable|striking)|it is clear that)\b/.test(lower);
    const hasConclusion = /\b(in conclusion|to conclude|to sum up|in summary|overall,? i)\b/.test(lower);

    function roundBand(v) {
      return Math.min(9, Math.max(3, Math.round(v * 2) / 2));
    }

    let task = 5.5;
    if (words < minWords * 0.5) task -= 1.5;
    else if (words < minWords * 0.8) task -= 0.75;
    else if (words >= minWords) task += 0.5;
    if (words >= minWords * 1.3) task += 0.25;
    if (taskType === 'task1' && hasOverview) task += 0.5;
    if (taskType === 'task2' && hasConclusion) task += 0.5;
    if (paragraphs.length < 2) task -= 0.5;

    let coherence = 5.5;
    if (linkers >= 3) coherence += 0.5;
    if (linkers >= 6) coherence += 0.5;
    if (paragraphs.length >= 3) coherence += 0.5;
    if (paragraphs.length === 1) coherence -= 1;
    if (avgLen > 32) coherence -= 0.5;

    let lexical = 5.5;
    if (diversity >= 0.5) lexical += 0.5;
    if (diversity >= 0.6) lexical += 0.5;
    if (longRatio >= 0.16) lexical += 0.5;
    if (longRatio >= 0.24) lexical += 0.5;
    if (diversity < 0.38) lexical -= 0.75;

    let grammar = 5.5;
    if (complexMarkers >= 2) grammar += 0.5;
    if (complexMarkers >= 5) grammar += 0.5;
    if (avgLen >= 11 && avgLen <= 26) grammar += 0.5;
    if (avgLen > 34 || avgLen < 7) grammar -= 0.5;
    const localAnalysis = engine?.analyzeUserTurn ? engine.analyzeUserTurn(essay, null, { isImpromptu: false }) : null;
    const fixes = Array.isArray(localAnalysis?.corrections) ? localAnalysis.corrections.slice(0, 5) : [];
    grammar -= Math.min(1, fixes.length * 0.25);

    const tB = roundBand(task);
    const cB = roundBand(coherence);
    const lB = roundBand(lexical);
    const gB = roundBand(grammar);
    const overall = roundBand((tB + cB + lB + gB) / 4);

    const strengths = [];
    const improvements = [];
    if (words >= minWords) strengths.push(`You met the word target (${words} words).`);
    else improvements.push(`Write at least ${minWords} words — you are ${Math.max(0, minWords - words)} short, which caps Task ${taskType === 'task1' ? 'Achievement' : 'Response'}.`);
    if (linkers >= 3) strengths.push(`Cohesive devices connect your ideas (${linkers} linking phrases found).`);
    else improvements.push('Add linking phrases such as "However", "In addition" and "As a result" between ideas.');
    if (paragraphs.length >= 3) strengths.push(`Clear paragraphing (${paragraphs.length} paragraphs).`);
    else improvements.push('Split the response into 3–4 clear paragraphs: introduction, body, conclusion/overview.');
    if (taskType === 'task1' && !hasOverview) improvements.push('Add an overview sentence starting with "Overall," that states the main pattern without numbers.');
    if (taskType === 'task2' && !hasConclusion) improvements.push('Finish with a conclusion that restates your position in fresh words.');
    if (diversity >= 0.5) strengths.push('Good vocabulary range with limited repetition.');
    else improvements.push('Replace repeated words with precise synonyms.');
    if (complexMarkers >= 2 && avgLen >= 11 && avgLen <= 26) strengths.push('Your sentences show a healthy mix of length and complex connectors.');
    else improvements.push('Combine some short sentences with "although", "because" or "which" to show grammatical range.');
    if (fixes.length) improvements.push(`Fix ${fixes.length} grammar/wording issue${fixes.length === 1 ? '' : 's'} listed below.`);

    let cleaned = essay;
    for (const fix of fixes) {
      if (fix.original && fix.suggestion && cleaned.includes(fix.original)) {
        cleaned = cleaned.split(fix.original).join(fix.suggestion);
      }
    }

    return {
      offline: true,
      band: overall.toFixed(1),
      overallBand: overall,
      wordCount: words,
      criteria: {
        taskResponse: { band: tB.toFixed(1), score: Math.round(tB * 10) },
        coherence: { band: cB.toFixed(1), score: Math.round(cB * 10) },
        lexical: { band: lB.toFixed(1), score: Math.round(lB * 10) },
        grammar: { band: gB.toFixed(1), score: Math.round(gB * 10) },
      },
      scores: { overall: Math.round(overall * 10) },
      pillars: null,
      summary:
        'Offline estimate based on word count, paragraphing, linking words, vocabulary variety, sentence complexity and detected grammar issues. Connect the AI examiner for a criterion-by-criterion review and a Band 8+ rewrite.',
      strengths: strengths.slice(0, 3),
      improvements: improvements.slice(0, 4),
      corrections: fixes.map((f) => ({ original: f.original, suggestion: f.suggestion, issue: f.issue, category: f.category })),
      upgradedEssay: fixes.length ? cleaned : '',
    };
  }

  async function submitEssay() {
    if (state.busy) return;
    const essay = String($('writingEssayInput')?.value || '').trim();
    state.essay = essay;
    const errorEl = $('writingError');
    if (errorEl) {
      errorEl.classList.add('hidden');
      errorEl.textContent = '';
    }
    const words = countWords(essay);
    if (words < 25) {
      if (errorEl) {
        errorEl.textContent = 'Write at least a few full sentences (25+ words) before checking your essay.';
        errorEl.classList.remove('hidden');
      }
      $('writingEssayInput')?.focus();
      return;
    }
    state.busy = true;
    const btn = $('writingSubmitBtn');
    const originalLabel = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Checking your essay…';
    }
    stopTimer();
    saveDraft();

    const p = activePrompt();
    let analysis = null;
    try {
      const b = bridge();
      if (b && typeof b.postJson === 'function') {
        const payload = {
          task_type: p.taskType,
          prompt: `${p.title}\n${p.prompt}`,
          essay,
          time_spent_sec: state.elapsedSec || null,
          learner_profile: b.getState?.()?.learnerProfile || {},
        };
        const res = await b.postJson('/api/ielts-writing', payload);
        if (res && res.ok) {
          const data = await res.json();
          analysis = data.analysis || null;
        }
      }
    } catch {
      analysis = null;
    }
    if (!analysis) analysis = localEstimate(essay, p.taskType);
    state.lastResult = analysis;
    state.busy = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = originalLabel || 'Check my essay';
    }
    renderResult();
    $('writingResult')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    const b = bridge();
    if (b && typeof b.recordSession === 'function' && !state.savedForDraft) {
      state.savedForDraft = true;
      b.recordSession({
        mode: 'writing',
        label: `IELTS Writing ${p.taskType === 'task1' ? 'Task 1' : 'Task 2'}: ${p.title.split(' · ')[0]}`,
        analysis,
      });
    }
  }

  function resetEditor() {
    state.essay = '';
    state.elapsedSec = 0;
    state.startedAt = null;
    state.lastResult = null;
    state.savedForDraft = false;
    stopTimer();
    const input = $('writingEssayInput');
    if (input) input.value = '';
    updateWordCount();
    updateTimerDisplay();
    renderResult();
    saveDraft();
  }

  function render() {
    renderTaskTabs();
    renderPromptList();
    renderPromptCard();
    const input = $('writingEssayInput');
    if (input && input.value !== state.essay) input.value = state.essay;
    updateWordCount();
    updateTimerDisplay();
    renderResult();
  }

  function bind() {
    const tabs = document.querySelectorAll('#writingTaskTabs [data-task]');
    for (const tab of tabs) {
      tab.addEventListener('click', () => {
        if (state.busy) return;
        const nextType = tab.getAttribute('data-task');
        if (nextType === state.taskType) return;
        state.taskType = nextType;
        state.promptId = PROMPTS.find((p) => p.taskType === nextType).id;
        state.lastResult = null;
        state.elapsedSec = 0;
        state.startedAt = null;
        state.savedForDraft = false;
        stopTimer();
        saveDraft();
        render();
      });
    }
    const input = $('writingEssayInput');
    input?.addEventListener('input', () => {
      state.essay = input.value;
      state.savedForDraft = false;
      if (!state.timerHandle && state.elapsedSec === 0 && state.essay.trim()) startTimer();
      updateWordCount();
      saveDraft();
    });
    $('writingTimerToggle')?.addEventListener('click', toggleTimer);
    $('writingSubmitBtn')?.addEventListener('click', submitEssay);
    $('writingResetBtn')?.addEventListener('click', () => {
      if (state.essay.trim() && !global.confirm('Clear this essay and start fresh?')) return;
      resetEditor();
    });
    $('writingNewPromptBtn')?.addEventListener('click', () => {
      const list = PROMPTS.filter((p) => p.taskType === state.taskType);
      const idx = list.findIndex((p) => p.id === state.promptId);
      state.promptId = list[(idx + 1) % list.length].id;
      state.lastResult = null;
      state.savedForDraft = false;
      renderPromptList();
      renderPromptCard();
      renderResult();
      saveDraft();
    });
  }

  function init() {
    loadDraft();
    bind();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.VerboWriting = {
    render,
    PROMPTS,
    localEstimate,
    reset() {
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      state.lastResult = null;
      state.savedForDraft = false;
    },
  };
})(window);
