(function (global) {
  'use strict';

  const NEURAL_VOICES = [
    {
      id: 'en-US-AvaMultilingualNeural',
      label: 'Sarah — Warm Conversational US (Ava Multilingual)',
      shortName: 'Ava (US)',
    },
    {
      id: 'en-US-EmmaMultilingualNeural',
      label: 'Emma — Cheerful Clear US (Emma Multilingual)',
      shortName: 'Emma (US)',
    },
    {
      id: 'en-US-BrianMultilingualNeural',
      label: 'Alex — Approachable Casual US (Brian Multilingual)',
      shortName: 'Brian (US)',
    },
    {
      id: 'en-GB-HollieNeural',
      label: 'Emily — Friendly UK Partner (Hollie UK)',
      shortName: 'Hollie (UK)',
    },
    {
      id: 'en-IN-NeerjaExpressiveNeural',
      label: 'Priya — Expressive Indian Coach (Neerja Expressive)',
      shortName: 'Neerja (IN)',
    },
    {
      id: 'en-IN-PrabhatNeural',
      label: 'Rohan — Indian English Partner (Prabhat IN)',
      shortName: 'Prabhat (IN)',
    },
  ];

  const STARTER_AVATARS = [
    {
      id: 'sarah-coach',
      name: 'Sarah',
      role: 'Verbo AI Coach',
      subtitle: 'Voice-first fluency, pacing & natural phrasing coach',
      badge: 'SR',
      accentColor: '#0D9488',
      voice: 'en-US-AvaMultilingualNeural',
      isStarter: true,
      scenarioPrompt:
        'You are Sarah, a dedicated AI English speaking coach. Run realistic spoken drills that help the learner reach crisp C1/C2 clarity—eliminating filler words, tightening rambling answers, and replacing literal phrasing with natural international English.',
      personalityTraits: 'Warm, perceptive, high-standard, practical—celebrates concrete progress without empty praise.',
      sliders: {
        formality: 55,
        directness: 70,
        correctionIntensity: 85,
        speakingSpeed: 1.0,
      },
      openingLine:
        "Hey there, I'm Sarah, your speaking coach. Let's sharpen your clarity today. In 45 seconds, tell me about a complex project or decision you handled recently—lead with the outcome first, and keep your fillers at zero.",
      quickPrompts: [
        'Give a 45-second STAR project breakdown',
        'Practice transitioning smoothly without saying "actually"',
        'Explain a technical concept to a non-technical stakeholder',
      ],
      initialMemory: [
        'Goal: C1/C2 spoken fluency & crisp accent clarity.',
        'Focus: Lead with the main point first, reduce filler words, watch missing articles.',
      ],
      dialogueFocus: 'coach',
    },
    {
      id: 'alex-screener',
      name: 'Alex',
      role: 'Job Interviewer',
      subtitle: 'STAR behavioral interviews & confident self-intros',
      badge: 'AX',
      accentColor: '#0F766E',
      voice: 'en-US-BrianMultilingualNeural',
      isStarter: true,
      scenarioPrompt:
        'You are Alex, an experienced hiring manager running a realistic job interview. Probe for clear structure (STAR), concise answers, ownership, and concrete examples.',
      personalityTraits: 'Analytical, fair, time-conscious, appreciative of clear structure.',
      sliders: {
        formality: 78,
        directness: 82,
        correctionIntensity: 75,
        speakingSpeed: 1.0,
      },
      openingLine:
        "Hi there, I'm Alex, and I'll be running your mock interview today. To kick things off, tell me about yourself and one achievement you're proud of in 60 seconds.",
      quickPrompts: [
        'Answer "Tell me about yourself" in 45 seconds',
        'Share a time I solved a tough problem under pressure',
        'Explain why I am a strong fit for the team',
      ],
      initialMemory: [
        'Goal: Clear, confident STAR answers in job interviews.',
      ],
      dialogueFocus: 'screening',
    },
    {
      id: 'emily-client',
      name: 'Emily',
      role: 'Workplace Partner',
      subtitle: 'International meetings, updates & polite pushback',
      badge: 'EM',
      accentColor: '#0d9488',
      voice: 'en-GB-HollieNeural',
      isStarter: true,
      scenarioPrompt:
        'You are Emily, a team lead in London collaborating on a cross-functional project. Practice crisp status updates, setting realistic timelines, and polite disagreement.',
      personalityTraits: 'Polished UK cadence, decisive, collaborative, values confident communication.',
      sliders: {
        formality: 65,
        directness: 70,
        correctionIntensity: 70,
        speakingSpeed: 1.0,
      },
      openingLine:
        "Hello, lovely to catch up. We have a tight deadline coming up next week—walk me through your plan so far and highlight any blockers early.",
      quickPrompts: [
        'Give a crisp 3-step project update',
        'Ask politely for a deadline extension',
        'Align on next week priorities cleanly',
      ],
      initialMemory: [
        'Context: International workplace meetings & polite boundaries.',
      ],
      dialogueFocus: 'client',
    },
    {
      id: 'dr-mehta',
      name: 'Priya',
      role: 'IELTS & Exam Coach',
      subtitle: 'Part 1, 2 & 3 fluency, vocabulary & Band scoring',
      badge: 'PR',
      accentColor: '#0284c7',
      voice: 'en-IN-NeerjaExpressiveNeural',
      isStarter: true,
      scenarioPrompt:
        'You are Priya, a supportive IELTS/TOEFL speaking examiner and coach. Guide the learner through structured cue cards, rich vocabulary, and clear pronunciation.',
      personalityTraits: 'Calm, meticulous, precision-focused, helps turn simple answers into Band 7.5+ responses.',
      sliders: {
        formality: 75,
        directness: 72,
        correctionIntensity: 80,
        speakingSpeed: 0.95,
      },
      openingLine:
        "Good to see you! Today let's warm up with an IELTS-style question: Tell me about a skill you learned recently and why it became useful in your daily life.",
      quickPrompts: [
        'Give a 60-second Band 7+ story with clear transitions',
        'Upgrade my simple adjectives to natural idioms',
        'Ask me a follow-up Part 3 opinion question',
      ],
      initialMemory: [
        'Focus: Clear transitions, rich vocabulary, and Band 7.5+ fluency.',
      ],
      dialogueFocus: 'clinical',
    },
    {
      id: 'rohan-partner',
      name: 'Rohan',
      role: 'Coffee Chat Partner',
      subtitle: 'Everyday conversation, travel & small talk',
      badge: 'RH',
      accentColor: '#d97706',
      voice: 'en-IN-PrabhatNeural',
      isStarter: true,
      scenarioPrompt:
        'You are Rohan, a friendly peer chatting casually over coffee. Have relaxed, natural conversations about daily life, hobbies, travel, and work while helping the learner sound effortless.',
      personalityTraits: 'Friendly, relatable, conversational, nudges stiff textbook phrasing into relaxed natural English.',
      sliders: {
        formality: 28,
        directness: 48,
        correctionIntensity: 60,
        speakingSpeed: 1.0,
      },
      openingLine:
        "Hey! Good to catch up today. How has your week been going—anything fun planned for the weekend, or have you been super busy?",
      quickPrompts: [
        'Talk naturally about my weekend or hobbies',
        'Describe a movie, book, or trip I enjoyed',
        'Practice ordering at a cafe or greeting someone new',
      ],
      initialMemory: [
        'Focus: Relaxed conversational rhythm, contractions, and natural idioms.',
      ],
      dialogueFocus: 'casual',
    },
  ];

  const IMPROMPTU_TOPICS = [
    // Job Interviews (6)
    {
      id: 'ai-1',
      category: 'Job Interviews',
      title: 'Tell Me About Yourself in 60 Seconds',
      prompt: 'Give a crisp, memorable introduction covering your current background, one standout strength, and what you want to do next.',
      cue: 'Structure: Present -> Past proof -> Future fit (avoid reciting your entire resume).',
    },
    {
      id: 'ai-2',
      category: 'Job Interviews',
      title: 'Handling a Tight Deadline Under Pressure',
      prompt: 'Describe a time two important priorities clashed and time was running out. Walk through what you decided to do first.',
      cue: 'Use STAR: Situation -> Task -> Action -> Result with specific ownership.',
    },
    {
      id: 'ai-3',
      category: 'Job Interviews',
      title: 'Your Biggest Professional Achievement',
      prompt: 'In 60 seconds, explain a result you are proud of—focus on the obstacle you overcame and the measurable outcome.',
      cue: 'Avoid buzzwords; highlight one clear before-and-after impact.',
    },
    {
      id: 'ai-4',
      category: 'Job Interviews',
      title: 'Explaining a Mistake & What Changed',
      prompt: 'Tell an interviewer about a time something went wrong because of a miscommunication or mistake. How did you fix it cleanly?',
      cue: 'Take ownership calmly and end on the lasting habit you built.',
    },
    {
      id: 'ai-5',
      category: 'Job Interviews',
      title: 'Disagreeing Politely With a Manager',
      prompt: 'Imagine you think a manager\'s proposed timeline or plan will cause issues. How do you raise your concern respectfully and constructively?',
      cue: 'Stay collaborative, cite facts, and propose an option.',
    },
    {
      id: 'ai-6',
      category: 'Job Interviews',
      title: 'Why You Want This Opportunity',
      prompt: 'Answer the classic closing question: why this role, why now, and what energy do you bring to a team on Day 1?',
      cue: 'Keep your tone warm, direct, and free of filler words.',
    },

    // Workplace & Client Calls (6)
    {
      id: 'client-1',
      category: 'Workplace & Client Calls',
      title: 'Giving a Crisp Weekly Status Update',
      prompt: 'Your manager asks, "Where are we on this week\'s goal?" Summarize progress, blockers, and next steps in 60 seconds.',
      cue: 'Sound organized: Done -> In Progress -> Next Step.',
    },
    {
      id: 'client-2',
      category: 'Workplace & Client Calls',
      title: 'Pushing Back on an Unrealistic Timeline',
      prompt: 'A stakeholder wants four weeks of work compressed into ten days. Push back firmly while keeping the relationship warm.',
      cue: 'Offer clear trade-offs (Option A: phased release vs. Option B: full timeline).',
    },
    {
      id: 'client-3',
      category: 'Workplace & Client Calls',
      title: 'Explaining Your Value Confidently',
      prompt: 'Someone asks why your team or approach is worth the extra budget or time. Explain the value clearly without sounding defensive.',
      cue: 'Anchor on reliability, fewer mistakes, and clear communication.',
    },
    {
      id: 'client-4',
      category: 'Workplace & Client Calls',
      title: 'Delivering Bad News Early',
      prompt: 'You discovered a blocker on Wednesday that puts Friday\'s milestone at risk. Give your 60-second team update.',
      cue: 'Lead with the impact, state the root cause briefly, and present your recovery plan.',
    },
    {
      id: 'client-5',
      category: 'Workplace & Client Calls',
      title: 'Handling Extra Requests Politely',
      prompt: 'Mid-project, a colleague says, "Can you also add this quick extra task?" Set a clean boundary while staying helpful.',
      cue: 'Acknowledge the idea, separate current scope from Phase 2, and propose next steps.',
    },
    {
      id: 'client-6',
      category: 'Workplace & Client Calls',
      title: 'Running a Crisp Meeting Wrap-Up',
      prompt: 'Wrap up a 20-minute team meeting by summarizing key decisions, who owns each task, and the next check-in date.',
      cue: 'Use clear action verbs and explicit dates/owners.',
    },

    // IELTS / TOEFL Cue Cards (6)
    {
      id: 'ielts-1',
      category: 'IELTS / TOEFL Cue Cards',
      title: 'A Skill That Took Patience to Master',
      prompt: 'Talk about a practical skill you learned that required sustained effort. Explain why you chose it, what felt hardest, and how it helps you today.',
      cue: 'Use clear past-to-present tense transitions ("Initially I struggled... Now I use it daily").',
    },
    {
      id: 'ielts-2',
      category: 'IELTS / TOEFL Cue Cards',
      title: 'A Piece of Technology You Rely On',
      prompt: 'Describe a tool or piece of software that changed how you work. What problem did it solve, and what is one drawback it still has?',
      cue: 'Balance pros and cons smoothly using "whereas" or "on the flip side".',
    },
    {
      id: 'ielts-3',
      category: 'IELTS / TOEFL Cue Cards',
      title: 'A Memorable Conversation With a Mentor',
      prompt: 'Describe advice someone gave you that changed how you approach work or communication. Why did it stick with you?',
      cue: 'Include 1 specific detail or turning point rather than generic praise.',
    },
    {
      id: 'ielts-4',
      category: 'IELTS / TOEFL Cue Cards',
      title: 'Working Alone vs. Collaborating',
      prompt: 'Do you do your best thinking independently or in a small team? Give concrete reasons and an example of when the opposite approach worked better.',
      cue: 'Organize in 2 clear halves with a crisp concluding sentence.',
    },
    {
      id: 'ielts-5',
      category: 'IELTS / TOEFL Cue Cards',
      title: 'A City or Neighborhood Worth Visiting',
      prompt: 'Describe a place you know well that a first-time visitor would appreciate. Mention what makes its atmosphere distinct.',
      cue: 'Use vivid adjectives and natural articles ("a lively market", "the quietest corner").',
    },
    {
      id: 'ielts-6',
      category: 'IELTS / TOEFL Cue Cards',
      title: 'A Decision You Made Under Time Pressure',
      prompt: 'Talk about a time you had to choose quickly with incomplete information. What guided your decision and what did you learn?',
      cue: 'Keep pacing steady—pause for breath at sentence boundaries instead of saying "uh".',
    },

    // Everyday Opinions (6)
    {
      id: 'daily-1',
      category: 'Everyday Opinions',
      title: 'Remote Work vs. Office Energy',
      prompt: 'What is the biggest hidden benefit and the biggest hidden cost of working from home full-time?',
      cue: 'Keep tone conversational—use contractions ("it\'s", "you don\'t") naturally.',
    },
    {
      id: 'daily-2',
      category: 'Everyday Opinions',
      title: 'Short-Form Video & Attention Span',
      prompt: 'Are 30-second reels ruining deep focus, or are they just a faster way to sample ideas? Make your case in 60 seconds.',
      cue: 'Take a clear stance upfront instead of hedging with "actually/basically".',
    },
    {
      id: 'daily-3',
      category: 'Everyday Opinions',
      title: 'AI Tools in Daily Learning',
      prompt: 'How can someone use AI assistants to genuinely get smarter instead of outsourcing their thinking?',
      cue: 'Give 2 practical habits in plain, everyday English.',
    },
    {
      id: 'daily-4',
      category: 'Everyday Opinions',
      title: 'What Makes Someone Great to Work With',
      prompt: 'Beyond raw technical skill, what communication habit makes a colleague instantly trustworthy to you?',
      cue: 'Use one sharp real-world contrast.',
    },
    {
      id: 'daily-5',
      category: 'Everyday Opinions',
      title: 'Morning Routine Reality Check',
      prompt: 'Do strict 5 AM productivity routines actually help, or is consistency with sleep more important? Share your take.',
      cue: 'Speak as if chatting over coffee with a friend.',
    },
    {
      id: 'daily-6',
      category: 'Everyday Opinions',
      title: 'Learning Something Outside Your Field',
      prompt: 'If you had 5 free hours every week to learn something completely unrelated to your job, what would you pick and why?',
      cue: 'Aim for warm, natural rhythm and clean sentence endings.',
    },
  ];

  const PRONUNCIATION_DRILLS = [
    {
      id: 'vw-contrast',
      category: 'V vs W Contrast',
      phrase: 'We verified twenty-one valid workflows before Wednesday.',
      tip: 'For "V", lightly touch upper teeth to lower lip ("v-verified"). For "W", round both lips forward without touching teeth ("w-we, w-workflows").',
    },
    {
      id: 'th-clarity',
      category: 'TH vs D/T Precision',
      phrase: 'They thought through three thorough methods this Thursday.',
      tip: 'Touch the tip of your tongue lightly between your teeth for "th" instead of stopping behind the teeth like "d" or "t".',
    },
    {
      id: 'stress-interview',
      category: 'Interview Word Stress',
      phrase: 'I took responsibility for developing a reliable analysis pipeline.',
      tip: 'Punch the stressed syllables: re-spon-si-BIL-i-ty, de-VEL-op-ing, re-LI-a-ble, a-NAL-y-sis. Keep unstressed vowels light.',
    },
    {
      id: 'ed-endings',
      category: '-ed & Consonant Clusters',
      phrase: 'I reviewed the prompt, fixed the edge cases, and documented the results.',
      tip: 'Finish final consonants crisply ("fixed" = /fikst/, "reviewed" = /ri-vyood/, "results" = /ri-zults/) without adding an extra vowel.',
    },
    {
      id: 'client-pacing',
      category: 'Client Pacing & Chunking',
      phrase: 'Let us confirm the scope today so we stay aligned on Friday\'s milestone.',
      tip: 'Pause for 0.4s after "today" so your listener hears the structure. Slowing down by 10% instantly raises perceived authority.',
    },
    {
      id: 'z-j-clarity',
      category: 'Z vs J / Sibilant Clarity',
      phrase: 'Zero errors appeared in the visualization project results yesterday.',
      tip: 'Buzz clearly on "Z" ("zero", "visualization", "results") rather than flattening it to "j" or soft "s".',
    },
  ];

  function createAvatarDefaults(overrides) {
    const base = {
      id: `custom-${Date.now()}`,
      name: 'New Partner',
      role: 'Custom Practice Coach',
      subtitle: 'Custom voice roleplay scenario',
      badge: 'NP',
      accentColor: '#0D9488',
      voice: 'en-US-AvaMultilingualNeural',
      isStarter: false,
      scenarioPrompt:
        'Act as a realistic conversation partner tailored to this scenario. Ask sharp follow-up questions and help refine clarity, pacing, and grammar.',
      personalityTraits: 'Focused, practical, constructive.',
      sliders: {
        formality: 60,
        directness: 65,
        correctionIntensity: 75,
        speakingSpeed: 1.0,
      },
      openingLine:
        'Hi there! Let us jump right in—tell me what scenario you want to practice today.',
      quickPrompts: [
        'Introduce myself concisely in 45 seconds',
        'Walk through a recent challenge clearly',
      ],
      initialMemory: ['Custom roleplay partner created by user.'],
      dialogueFocus: 'general',
    };
    return {
      ...base,
      ...(overrides || {}),
      sliders: {
        ...base.sliders,
        ...((overrides && overrides.sliders) || {}),
      },
    };
  }

  function describeSlider(key, val) {
    const num = Number(val);
    if (key === 'formality') {
      if (num < 35) return 'Casual';
      if (num < 70) return 'Balanced';
      return 'Formal';
    }
    if (key === 'directness') {
      if (num < 35) return 'Supportive';
      if (num < 70) return 'Balanced';
      return 'Tough / Calibrated';
    }
    if (key === 'correctionIntensity') {
      if (num < 35) return 'Light';
      if (num < 70) return 'Moderate';
      return 'Detailed';
    }
    if (key === 'speakingSpeed') {
      return `${num.toFixed(2).replace(/\.00$/, '.0')}x`;
    }
    return String(val);
  }

  function makeBadge(name) {
    const parts = String(name || 'AV')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'AV';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  const VOICE_MIGRATIONS = {
    'en-US-AvaNeural': 'en-US-AvaMultilingualNeural',
    'en-US-AndrewNeural': 'en-US-BrianMultilingualNeural',
    'en-GB-SoniaNeural': 'en-GB-HollieNeural',
    'en-IN-NeerjaNeural': 'en-IN-NeerjaExpressiveNeural',
  };

  function resolveVoiceId(voiceId) {
    const raw = String(voiceId || '').trim();
    return VOICE_MIGRATIONS[raw] || raw || 'en-US-AvaMultilingualNeural';
  }

  function getVoiceLabel(voiceId) {
    const resolved = resolveVoiceId(voiceId);
    const found = NEURAL_VOICES.find((v) => v.id === resolved);
    return found ? found.shortName : 'Ava (US)';
  }

  global.EnglishPracticeAvatars = {
    NEURAL_VOICES,
    STARTER_AVATARS,
    IMPROMPTU_TOPICS,
    PRONUNCIATION_DRILLS,
    createAvatarDefaults,
    describeSlider,
    makeBadge,
    getVoiceLabel,
    resolveVoiceId,
  };
})(window);
