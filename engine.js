(function (global) {
  'use strict';

  const INDIAN_ENGLISH_PATTERNS = [
    {
      regex: /\bmyself\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/g,
      category: 'Natural Phrasing',
      issue: '"Myself [Name]" is non-standard in international introductions.',
      suggestion: (_m, name) => `I'm ${name} / My name is ${name}`,
      replaceWith: (_m, name) => `I'm ${name}`,
    },
    {
      regex: /\bI\s+(?:am|was)\s+having\s+(?:(\d+\+?\s+years?|\w+\s+experience|a\s+doubt|doubts|a\s+question|questions|a\s+meeting|an\s+issue|a\s+problem))\b/gi,
      category: 'Tense & Idiom',
      issue: 'Use simple "I have" instead of continuous "I am having" for experience, questions, or possessions.',
      suggestion: (_m, obj) => `I have ${obj}`,
      replaceWith: (_m, obj) => `I have ${obj}`,
    },
    {
      regex: /\b(?:have|has|had|got)\s+(a\s+)?doubts?\b/gi,
      category: 'Natural Phrasing',
      issue: '"Have a doubt" sounds literal in global English; say "have a question" or "need clarification".',
      suggestion: () => 'have a question / need clarification',
      replaceWith: (_m, art) => `have ${art ? 'a ' : ''}question`,
    },
    {
      regex: /\bdiscuss(?:ed|ing)?\s+about\b/gi,
      category: 'Preposition',
      issue: '"Discuss" is transitive—drop "about" after it.',
      suggestion: (m) => m.replace(/\s+about/i, ''),
      replaceWith: (m) => m.replace(/\s+about/i, ''),
    },
    {
      regex: /\b(?:revert|return|reply)\s+back\b/gi,
      category: 'Redundancy / Phrasing',
      issue: '"Revert/return/reply back" is redundant; use "get back to you" or "reply".',
      suggestion: () => 'get back to you / reply / follow up',
      replaceWith: (m) => (/revert/i.test(m) ? 'get back to you' : m.replace(/\s+back/i, '')),
    },
    {
      regex: /\bdo\s+the\s+needful\b/gi,
      category: 'Natural Phrasing',
      issue: '"Do the needful" sounds dated internationally; name the exact next action.',
      suggestion: () => 'take care of that / handle the next step',
      replaceWith: () => 'handle the next step',
    },
    {
      regex: /\bpass(?:ed)?\s+out\s+(?:from|of|in)\b/gi,
      category: 'Word Choice',
      issue: 'In US/UK English, "pass out" means fainting. Use "graduated from" for education.',
      suggestion: () => 'graduated from',
      replaceWith: () => 'graduated from',
    },
    {
      regex: /\bprepone(?:d|ing)?\b/gi,
      category: 'Word Choice',
      issue: '"Prepone" is rarely understood outside India; use "move up" or "bring forward".',
      suggestion: () => 'move up / reschedule earlier',
      replaceWith: () => 'move up',
    },
    {
      regex: /\bcope\s+up\s+with\b/gi,
      category: 'Preposition',
      issue: 'Use "cope with" (no "up") or "keep up with".',
      suggestion: () => 'cope with / keep up with',
      replaceWith: () => 'cope with',
    },
    {
      regex: /\border(?:ed|ing)?\s+for\s+(?:a|an|the|some)?\b/gi,
      category: 'Preposition',
      issue: 'As a verb, "order" takes a direct object without "for".',
      suggestion: (m) => m.replace(/\s+for\b/i, ''),
      replaceWith: (m) => m.replace(/\s+for\b/i, ''),
    },
    {
      regex: /\bmore\s+better\b/gi,
      category: 'Grammar',
      issue: 'Double comparative ("more better"); use "much better" or "better".',
      suggestion: () => 'much better',
      replaceWith: () => 'much better',
    },
    {
      regex: /\bdidn't\s+(knew|went|came|got|had|did|took|made|saw)\b/gi,
      category: 'Tense Slip',
      issue: 'After "didn\'t", always use the base verb form (e.g., "didn\'t know", "didn\'t go").',
      suggestion: (_m, verb) => {
        const baseMap = {
          knew: 'know',
          went: 'go',
          came: 'come',
          got: 'get',
          had: 'have',
          did: 'do',
          took: 'take',
          made: 'make',
          saw: 'see',
        };
        return `didn't ${baseMap[verb.toLowerCase()] || verb}`;
      },
      replaceWith: (_m, verb) => {
        const baseMap = {
          knew: 'know',
          went: 'go',
          came: 'come',
          got: 'get',
          had: 'have',
          did: 'do',
          took: 'take',
          made: 'make',
          saw: 'see',
        };
        return `didn't ${baseMap[verb.toLowerCase()] || verb}`;
      },
    },
    {
      regex: /\b(explained|suggested|recommended)\s+(me|us|him|her|them)\b/gi,
      category: 'Preposition',
      issue: '"Explain/suggest/recommend" require "to" before the person ("explained to me").',
      suggestion: (_m, v, person) => `${v} to ${person}`,
      replaceWith: (_m, v, person) => `${v} to ${person}`,
    },
    {
      regex: /\btold\s+to\s+(me|us|him|her|them)\b/gi,
      category: 'Preposition',
      issue: '"Tell" does not take "to" before the person ("told me", not "told to me").',
      suggestion: (_m, person) => `told ${person}`,
      replaceWith: (_m, person) => `told ${person}`,
    },
    {
      regex: /\btoday\s+morning\b/gi,
      category: 'Natural Phrasing',
      issue: 'Use "this morning" rather than "today morning".',
      suggestion: () => 'this morning',
      replaceWith: () => 'this morning',
    },
    {
      regex: /\byesterday\s+night\b/gi,
      category: 'Natural Phrasing',
      issue: 'Use "last night" rather than "yesterday night".',
      suggestion: () => 'last night',
      replaceWith: () => 'last night',
    },
    {
      regex: /\bout\s+of\s+station\b/gi,
      category: 'Natural Phrasing',
      issue: '"Out of station" is uncommon internationally; use "out of town" or "away".',
      suggestion: () => 'out of town',
      replaceWith: () => 'out of town',
    },
    {
      regex: /\b(I\s+am|I'm)\s+(\w+ing)\b[^.?!]{0,40}\bsince\s+(\d{4}|\w+\s+years?|\w+\s+months?|last\s+\w+)\b/gi,
      category: 'Tense Slip',
      issue: 'For an ongoing action started in the past, use "I have been ... since/for" instead of "I am ...".',
      suggestion: (_m, _be, verb, time) => `I've been ${verb} since/for ${time}`,
      replaceWith: null,
    },
  ];

  const FILLER_REGEX = /\b(actually|basically|literally|honestly|uh+|um+|erm+|you know|kind of|sort of|so yeah|to be honest)\b/gi;

  const WORDY_PATTERNS = [
    {
      regex: /\bin order to\b/gi,
      issue: '"In order to" can usually be tightened to "to".',
      suggestion: 'to',
    },
    {
      regex: /\bdue to the fact that\b/gi,
      issue: 'Wordy connector—replace "due to the fact that" with "because".',
      suggestion: 'because',
    },
    {
      regex: /\bat this point in time\b/gi,
      issue: 'Wordy phrase—replace with "currently" or "right now".',
      suggestion: 'currently',
    },
    {
      regex: /\bwith regards? to\b/gi,
      issue: 'Tighter phrasing: "regarding" or "about".',
      suggestion: 'regarding',
    },
  ];

  function countWords(text) {
    return String(text || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
  }

  function clamp(num, min, max) {
    return Math.max(min, Math.min(max, num));
  }

  function detectArticleIssues(text) {
    const findings = [];
    let m;

    const badA = /\ba\s+(hour|honest|honor|opportunity|example|issue|update|approach|edge|outcome|analyst|engineer|email)\b/gi;
    while ((m = badA.exec(text)) !== null) {
      findings.push({
        category: 'Article (a/an)',
        original: m[0],
        suggestion: `an ${m[1]}`,
        issue: `Use "an" before vowel sounds ("an ${m[1]}").`,
      });
    }

    const badAn = /\ban\s+(user|unit|university|unique|useful|project|team|client|model|rubric|report|workflow|good|great)\b/gi;
    while ((m = badAn.exec(text)) !== null) {
      findings.push({
        category: 'Article (a/an)',
        original: m[0],
        suggestion: `a ${m[1]}`,
        issue: `Use "a" before consonant or "yoo" sounds ("a ${m[1]}").`,
      });
    }

    const missingArt = /\b(is|was|as|have|has|need|want|built|created|found|face|faced)\s+(good|great|strong|clear|new|small|large|major|key|quick|complex|clinical|technical|high-level|realistic)\s+(opportunity|experience|project|issue|problem|approach|solution|update|report|timeline|question|role|example|team|model|rubric|workflow)\b/gi;
    while ((m = missingArt.exec(text)) !== null) {
      if (m[3].toLowerCase() === 'experience' && /\b(have|has)\b/i.test(m[1])) {
        continue;
      }
      const art = /^[aeiou]/i.test(m[2]) ? 'an' : 'a';
      findings.push({
        category: 'Missing Article',
        original: m[0],
        suggestion: `${m[1]} ${art} ${m[2]} ${m[3]}`,
        issue: `Singular countable noun "${m[3]}" needs "${art}" here.`,
      });
    }

    const missingThe = /\b(at\s+end\s+of|in\s+same\s+way|on\s+other\s+hand|in\s+middle\s+of|for\s+first\s+time|at\s+moment)\b/gi;
    while ((m = missingThe.exec(text)) !== null) {
      const fixed = m[0]
        .replace(/^at\s+end/i, 'at the end')
        .replace(/^in\s+same/i, 'in the same')
        .replace(/^on\s+other/i, 'on the other')
        .replace(/^in\s+middle/i, 'in the middle')
        .replace(/^for\s+first/i, 'for the first')
        .replace(/^at\s+moment/i, 'at the moment');
      findings.push({
        category: 'Missing Article',
        original: m[0],
        suggestion: fixed,
        issue: `Include "the" in the fixed expression "${fixed}".`,
      });
    }

    return findings;
  }

  function detectAgreementAndGrammar(text) {
    const findings = [];
    let m;

    const heDont = /\b(he|she|it)\s+(don't|have|are)\b/gi;
    while ((m = heDont.exec(text)) !== null) {
      const fixMap = { "don't": "doesn't", have: 'has', are: 'is' };
      const fixed = `${m[1]} ${fixMap[m[2].toLowerCase()] || m[2]}`;
      findings.push({
        category: 'Subject-Verb Agreement',
        original: m[0],
        suggestion: fixed,
        issue: `Singular subject "${m[1]}" pairs with "${fixed}".`,
      });
    }

    const thereIsPlural = /\b(there\s+is|there's)\s+(many|several|multiple|two|three|four|five|six|a\s+lot\s+of|few)\b/gi;
    while ((m = thereIsPlural.exec(text)) !== null) {
      findings.push({
        category: 'Subject-Verb Agreement',
        original: m[0],
        suggestion: `there are ${m[2]}`,
        issue: `Use "there are" before plural quantifiers like "${m[2]}".`,
      });
    }

    const everyonePlural = /\b(everyone|everybody|someone|somebody|nobody)\s+(are|were|have)\b/gi;
    while ((m = everyonePlural.exec(text)) !== null) {
      const fix = { are: 'is', were: 'was', have: 'has' }[m[2].toLowerCase()];
      findings.push({
        category: 'Subject-Verb Agreement',
        original: m[0],
        suggestion: `${m[1]} ${fix}`,
        issue: `"${m[1]}" is grammatically singular, so use "${fix}".`,
      });
    }

    return findings;
  }

  function buildPolishedRewrite(rawText, corrections) {
    let rewritten = String(rawText || '').trim();
    if (!rewritten) return '';

    for (const item of INDIAN_ENGLISH_PATTERNS) {
      if (typeof item.replaceWith === 'function') {
        rewritten = rewritten.replace(item.regex, item.replaceWith);
      }
    }

    for (const c of corrections) {
      if (c.original && c.suggestion && c.category !== 'Filler Words' && !c.suggestion.includes('/')) {
        const escaped = c.original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        rewritten = rewritten.replace(new RegExp(escaped, 'g'), c.suggestion);
      }
    }

    rewritten = rewritten
      .replace(/\b(uh+|um+|erm+)\b,?\s*/gi, '')
      .replace(/\b(basically|actually),?\s+/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,.?!])/g, '$1')
      .trim();

    if (rewritten) {
      rewritten = rewritten.charAt(0).toUpperCase() + rewritten.slice(1);
      if (!/[.?!]$/.test(rewritten)) {
        rewritten += '.';
      }
    }
    return rewritten;
  }

  function scoreToBand(overall) {
    // Map 0-100 overall score onto 4.5-9.0 speaking band in 0.5 increments
    const raw = 4.5 + ((clamp(overall, 35, 98) - 35) / (98 - 35)) * 4.5;
    const rounded = Math.round(raw * 2) / 2;
    return clamp(rounded, 4.5, 9.0).toFixed(1);
  }

  function analyzeUserTurn(rawText, avatar, meta) {
    const text = String(rawText || '').trim();
    const tokens = text.toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
    const wordCount = tokens.length;
    const uniqueWords = new Set(tokens).size;
    const lexicalDiversity = wordCount > 0 ? Math.round((uniqueWords / wordCount) * 100) : 0;
    const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
    const corrections = [];

    for (const pat of INDIAN_ENGLISH_PATTERNS) {
      pat.regex.lastIndex = 0;
      let match;
      while ((match = pat.regex.exec(text)) !== null) {
        corrections.push({
          category: pat.category,
          original: match[0],
          suggestion: pat.suggestion(...match),
          issue: pat.issue,
        });
      }
    }

    corrections.push(...detectArticleIssues(text));
    corrections.push(...detectAgreementAndGrammar(text));

    for (const wp of WORDY_PATTERNS) {
      wp.regex.lastIndex = 0;
      let m;
      while ((m = wp.regex.exec(text)) !== null) {
        corrections.push({
          category: 'Conciseness',
          original: m[0],
          suggestion: wp.suggestion,
          issue: wp.issue,
        });
      }
    }

    const fillerMatches = text.match(FILLER_REGEX) || [];
    const fillerCounts = {};
    for (const f of fillerMatches) {
      const key = f.toLowerCase();
      fillerCounts[key] = (fillerCounts[key] || 0) + 1;
    }
    if (fillerMatches.length > 0) {
      const summary = Object.entries(fillerCounts)
        .map(([k, v]) => `"${k}" (${v}x)`)
        .join(', ');
      corrections.push({
        category: 'Filler Words',
        original: summary,
        suggestion: 'Pause silently for 0.5s instead of filling the gap',
        issue: `Detected ${fillerMatches.length} filler/hedge ${fillerMatches.length === 1 ? 'word' : 'words'}: ${summary}.`,
      });
    }

    const longSentences = sentences.filter((s) => countWords(s) > 32);
    if (longSentences.length > 0) {
      corrections.push({
        category: 'Pacing & Structure',
        original: `${countWords(longSentences[0])}-word sentence`,
        suggestion: 'Split into 2 crisp sentences (14–22 words each)',
        issue: 'Long run-on sentence makes listeners work harder during live calls.',
      });
    }

    const focus = (avatar && avatar.dialogueFocus) || 'general';
    const isImpromptu = Boolean(meta && meta.isImpromptu);
    const minWords = isImpromptu ? 28 : focus === 'casual' ? 6 : 12;
    if (wordCount < minWords) {
      corrections.push({
        category: 'Depth / Signal',
        original: `${wordCount} words`,
        suggestion: isImpromptu ? 'Aim for 65–130 words across 60 seconds' : 'Aim for 25–55 words with 1 concrete detail',
        issue: isImpromptu
          ? 'Short impromptu sample—sustain your thought with 1 example and a crisp takeaway.'
          : 'Too brief for a high-signal answer—include a concrete decision or outcome.',
      });
    }

    const intensity = Number((avatar && avatar.sliders && avatar.sliders.correctionIntensity) ?? 75);
    const strictness = Number((avatar && avatar.sliders && avatar.sliders.directness) ?? 70);
    const maxItems = intensity < 35 ? 2 : intensity < 70 ? 5 : 9;
    const trimmedCorrections = corrections.slice(0, maxItems);

    const wpm = meta && meta.durationSec > 1.5 ? Math.round((wordCount / meta.durationSec) * 60) : null;

    // 4 Stimuler Pillars
    const grammarIssues = corrections.filter((c) =>
      ['Grammar', 'Tense Slip', 'Article (a/an)', 'Missing Article', 'Subject-Verb Agreement', 'Preposition'].includes(c.category)
    ).length;
    const phrasingIssues = corrections.filter((c) =>
      ['Natural Phrasing', 'Word Choice', 'Redundancy / Phrasing', 'Tense & Idiom', 'Conciseness'].includes(c.category)
    ).length;

    let pacingPenalty = 0;
    if (wpm !== null) {
      if (wpm < 90 || wpm > 180) pacingPenalty = 12;
      else if (wpm < 110 || wpm > 165) pacingPenalty = 6;
    }

    const fluencyScore = clamp(
      92 - fillerMatches.length * 6 - longSentences.length * 6 - pacingPenalty - (wordCount < minWords ? 14 : 0),
      42,
      98
    );

    const micConf = typeof meta?.confidence === 'number' && meta.confidence > 0
      ? Math.round(meta.confidence * 100)
      : null;
    const pronBase = micConf !== null ? clamp(Math.round(micConf * 0.96), 55, 97) : 84;
    const pronunciationScore = clamp(pronBase - Math.min(10, fillerMatches.length * 2), 45, 98);

    const grammarScore = clamp(94 - grammarIssues * 9, 40, 98);
    const vocabBonus = lexicalDiversity >= 62 && wordCount >= 25 ? 4 : 0;
    const vocabularyScore = clamp(
      89 + vocabBonus - phrasingIssues * 8 - (wordCount < 12 ? 8 : 0),
      42,
      98
    );

    const overall = Math.round(
      (fluencyScore + pronunciationScore + grammarScore + vocabularyScore) / 4
    );
    const band = scoreToBand(overall);

    let verdict = '';
    if (corrections.length === 0 && wordCount >= minWords) {
      verdict =
        strictness >= 70
          ? `Band ${band} (${wordCount} words, 0 flagged slips). Clean structure and zero fillers—maintain this precision under tougher follow-ups.`
          : `Strong, natural response (${wordCount} words, Band ${band}). Clean grammar and steady pacing with no filler words.`;
    } else if (overall >= 80) {
      verdict = `Estimated Band ${band}: Solid core delivery (${wordCount} words), with ${corrections.length} targeted tweak${corrections.length === 1 ? '' : 's'} to push into C1/C2 territory.`;
    } else if (overall >= 66) {
      verdict = `Estimated Band ${band}: Clear intent, but ${corrections.length} habit${corrections.length === 1 ? '' : 's'} (fillers, articles, or phrasing) softened your delivery. Shadow the Neural Rewrite aloud.`;
    } else {
      verdict = `Estimated Band ${band}: Needs tightening before a live call—${corrections.length} issues reduced clarity. Listen to the Neural Rewrite and try one more take.`;
    }

    const naturalRewrite = buildPolishedRewrite(text, corrections);

    return {
      wordCount,
      sentenceCount: sentences.length,
      fillerCount: fillerMatches.length,
      fillerBreakdown: fillerCounts,
      lexicalDiversity,
      wpm,
      band,
      pillars: {
        fluency: fluencyScore,
        pronunciation: pronunciationScore,
        grammar: grammarScore,
        vocabulary: vocabularyScore,
      },
      scores: {
        grammar: grammarScore,
        naturalness: vocabularyScore,
        clarity: fluencyScore,
        overall,
      },
      verdict,
      corrections: trimmedCorrections,
      totalIssuesFound: corrections.length,
      naturalRewrite: naturalRewrite && naturalRewrite !== text ? naturalRewrite : '',
    };
  }

  function extractMemoryNotes(text, analysis, existingMemory) {
    const updates = [];
    const existingSet = new Set((existingMemory || []).map((m) => m.toLowerCase()));

    const roleMatch = text.match(/\b(?:i am|i'm|work as|working as)\s+(?:a|an)?\s*([a-zA-Z0-9\s/-]{3,36}?)(?=\.|,|\bwith\b|\band\b|\bin\b|$)/i);
    if (roleMatch && roleMatch[1]) {
      const role = roleMatch[1].trim();
      if (role.length > 3 && !/^(here|good|fine|doing|trying|happy|sure)$/i.test(role)) {
        updates.push(`Role/Identity mentioned: ${role}`);
      }
    }

    const expMatch = text.match(/\b(\d+\+?\s+years?(?:\s+of)?\s+experience(?:\s+in\s+[a-zA-Z0-9\s/-]{2,30})?)/i);
    if (expMatch && expMatch[1]) {
      updates.push(`Experience noted: ${expMatch[1].trim()}`);
    }

    const domainMatches = text.match(/\b(interview|leadership|IELTS|TOEFL|project|deadline|team|presentation|travel|management|design|engineering|sales|marketing|startup|strategy)\b/gi);
    if (domainMatches && domainMatches.length > 0) {
      const uniq = Array.from(new Set(domainMatches.map((d) => d.trim())));
      updates.push(`Topics/Keywords: ${uniq.slice(0, 5).join(', ')}`);
    }

    if (analysis && analysis.corrections && analysis.corrections.length > 0) {
      updates.push(`Watch pattern: ${analysis.corrections[0].category}`);
    }

    const merged = [...(existingMemory || [])];
    for (const note of updates) {
      if (!existingSet.has(note.toLowerCase())) {
        merged.push(note);
        existingSet.add(note.toLowerCase());
      }
    }
    return merged.slice(0, 14);
  }

  function generateLocalReply(userText, avatar, history, analysis) {
    const focus = avatar.dialogueFocus || 'general';
    const formality = Number(avatar.sliders?.formality ?? 60);
    const directness = Number(avatar.sliders?.directness ?? 65);
    const turnIndex = (history || []).filter((m) => m.role === 'user').length;
    const tough = directness >= 70;
    const casualTone = formality < 40;

    const mentionsAI = /\b(interview|role|experience|team|project|achievement|skill|data|growth)\b/i.test(userText);
    const mentionsPriceOrTime = /\b(week|month|day|deadline|timeline|rate|price|budget|hour|deliverable|scope|milestone)\b/i.test(userText);
    const mentionsClinical = /\b(patient|clinical|doctor|nurse|ward|triage|chart|diagnosis|handoff|protocol|medication|lab|escalat)\b/i.test(userText);
    const asksQuestion = /\?/.test(userText);
    const fillers = analysis?.fillerCount || 0;

    if (focus === 'coach') {
      if (fillers > 0) {
        return `Good start—you got your point across, though I caught ${fillers} filler word${fillers === 1 ? '' : 's'}. Try saying that same idea again in two tighter sentences: lead with the result in sentence one, then pause cleanly before your example.`;
      }
      if (turnIndex <= 1) {
        return "Nice structure and clean pacing. Let's raise the bar: imagine an impatient stakeholder interrupts and asks, 'So what changed because of your work?' Give me a punchy 2-sentence answer right now.";
      }
      if (turnIndex === 2) {
        return "Much sharper. Now let's test spontaneous phrasing under pressure: how would you politely push back if someone asked you to deliver double the work in half the time—without sounding hesitant?";
      }
      return "That sounded calm and credible. For a quick final drill, summarize your main strength in one memorable sentence with zero hedges.";
    }

    if (focus === 'screening') {
      if (turnIndex <= 1) {
        if (mentionsAI) {
          return tough
            ? "Got it—you've worked on relevant AI tasks, though I need proof over summary. Pick one specific rubric or model failure you caught recently: what looked plausible on the surface, why was it wrong, and what rule fixed it?"
            : "Thanks, that clarifies your AI background. Walk me through one tricky edge case where an AI response looked solid at first glance—how did you catch the flaw and document it?";
        }
        return tough
          ? "Pause there—that stayed too high-level. Candidates pass our screen when they quantify scope and decisions. Give me one concrete project in 3 sentences: the problem, your decision, and the measurable result."
          : "Appreciate the intro. Tell me about a complex task you broke down recently and the exact criteria you used to verify quality.";
      }
      if (turnIndex === 2) {
        return tough
          ? "Clearer. Now let's test calibration: two guidelines conflict on a borderline sample and the batch closes in two hours. What do you escalate, what do you decide yourself, and how do you justify it?"
          : "Good example. If two rubric rules seemed to conflict on a borderline task, how would you resolve it and document your reasoning?";
      }
      return tough
        ? "Final probe: if a QA reviewer said your rationale was verbose, how would you compress that explanation into under 35 words? Give me the tightened version now."
        : "Makes sense. To wrap up, give me a crisp 30-second pitch on why a team should trust you with high-stakes review tasks.";
    }

    if (focus === 'client') {
      if (mentionsPriceOrTime) {
        return tough
          ? "I follow your plan, though leadership wants this live in two weeks instead of four. If we compress the timeline, what gets cut from scope—and how would you phrase that boundary clearly?"
          : "That timeline makes sense. If I asked you to pull the first deliverable forward by five days, how would you adjust scope without hurting quality?";
      }
      if (asksQuestion) {
        return "Good question—our bottleneck is handoffs between operations and reporting taking three days too long, and budget is capped for this pilot. Propose a fixed Week-1 milestone and tell me what you need from my team on Day 1.";
      }
      if (turnIndex <= 1) {
        return tough
          ? "Helpful overview. One risk I watch for with freelancers is quiet drift. How will you run weekly updates, and what happens on Day 3 if my team hasn't sent the data you need?"
          : "That sounds sensible. What would our first week together look like day by day, and how do you handle new requests that pop up mid-sprint?";
      }
      return "I like that clarity. Assume we kick off Monday—give me your confident 3-sentence close covering the deliverable, check-in cadence, and the exact next step for me.";
    }

    if (focus === 'clinical') {
      if (mentionsClinical) {
        return tough
          ? "Good context. Now tighten the Recommendation: name the exact action owner, the time window in minutes or hours, and the escalation trigger if step one fails."
          : "Clear summary. To make that handoff airtight, specify who owns the next step, by what time, and what red flag triggers immediate escalation.";
      }
      if (turnIndex <= 1) {
        return "Understood. Restructure that update strictly in SBAR order—one crisp sentence each for Situation, Background, Assessment, and Recommendation.";
      }
      return tough
        ? "Better structure. If a colleague asks why this isn't low priority, what single objective metric or risk factor backs up your assessment?"
        : "Much easier to follow. How would you phrase the 2-sentence note you'd log for the oncoming team?";
    }

    if (casualTone) {
      if (turnIndex <= 1) {
        return "Nice! Sounds like a packed week. How do you usually switch off after deep work—do you actually unplug, or do you end up reading more tech stuff at night?";
      }
      if (asksQuestion) {
        return "Honestly, I've been trying to keep evenings screen-free lately, though it's tougher than it sounds! What's something outside work you're looking forward to this week?";
      }
      return "Haha, totally relatable. If you had a completely free Sunday with zero deadlines, how would you spend it?";
    }

    return tough
      ? "Got it. Now deliver that same point in half the words with your main takeaway upfront."
      : "Thanks for sharing that. Can you add one concrete example to back up your main point?";
  }

  async function generateGeminiTurn({ apiKey, model, avatar, userText, history, memoryNotes }) {
    const cleanKey = String(apiKey || '').trim();
    if (!cleanKey) {
      throw new Error('Missing Gemini API key.');
    }
    const modelName = String(model || 'gemini-2.5-flash').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(cleanKey)}`;

    const recentTurns = (history || [])
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'Learner' : avatar.name}: ${m.text}`)
      .join('\n');

    const systemPrompt = [
      `You are roleplaying as "${avatar.name} — ${avatar.role}".`,
      `Scenario: ${avatar.scenarioPrompt}`,
      `Personality: ${avatar.personalityTraits}`,
      `Sliders: Formality=${avatar.sliders.formality}, Directness=${avatar.sliders.directness}, CorrectionIntensity=${avatar.sliders.correctionIntensity}, SpeakingSpeed=${avatar.sliders.speakingSpeed}x.`,
      `User: English learner aiming for C1/C2 clarity, natural international phrasing, and zero fillers.`,
      `Persistent Memory Notes:\n${(memoryNotes || []).map((n) => `- ${n}`).join('\n') || '- None yet'}`,
      `Recent conversation:\n${recentTurns || '(Opening turn)'}`,
      `Return ONLY valid JSON:
{
  "reply": "2-4 sharp in-character sentences moving the dialogue forward",
  "band": "4.5 to 9.0 in 0.5 steps",
  "pillars": { "fluency": 0-100, "pronunciation": 0-100, "grammar": 0-100, "vocabulary": 0-100 },
  "scores": { "grammar": 0-100, "naturalness": 0-100, "clarity": 0-100, "overall": 0-100 },
  "verdict": "1-2 sentence calibrated assessment with NO empty praise",
  "corrections": [
    { "category": "string", "original": "string", "suggestion": "string", "issue": "string" }
  ],
  "naturalRewrite": "polished version of the learner's message",
  "memoryUpdates": ["short optional memory bullets"]
}`,
    ].join('\n\n');

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userText }] }],
        generationConfig: {
          temperature: 0.65,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const errJson = await response.json();
        detail = errJson.error?.message || detail;
      } catch {
        // ignore
      }
      throw new Error(`Gemini API error: ${detail}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);

    const overall = clamp(Number(parsed.scores?.overall) || 78, 0, 100);
    const grammar = clamp(Number(parsed.pillars?.grammar ?? parsed.scores?.grammar) || 78, 0, 100);
    const vocabulary = clamp(Number(parsed.pillars?.vocabulary ?? parsed.scores?.naturalness) || 78, 0, 100);
    const fluency = clamp(Number(parsed.pillars?.fluency ?? parsed.scores?.clarity) || 78, 0, 100);
    const pronunciation = clamp(Number(parsed.pillars?.pronunciation) || 80, 0, 100);

    return {
      reply: String(parsed.reply || '').trim() || generateLocalReply(userText, avatar, history, null),
      analysis: {
        wordCount: countWords(userText),
        sentenceCount: userText.split(/[.!?]+/).filter((s) => s.trim()).length,
        fillerCount: (userText.match(FILLER_REGEX) || []).length,
        band: String(parsed.band || scoreToBand(overall)),
        pillars: { fluency, pronunciation, grammar, vocabulary },
        scores: {
          grammar,
          naturalness: vocabulary,
          clarity: fluency,
          overall,
        },
        verdict: String(parsed.verdict || 'Calibrated Gemini review complete.'),
        corrections: Array.isArray(parsed.corrections) ? parsed.corrections : [],
        totalIssuesFound: Array.isArray(parsed.corrections) ? parsed.corrections.length : 0,
        naturalRewrite: String(parsed.naturalRewrite || ''),
        memoryUpdates: Array.isArray(parsed.memoryUpdates) ? parsed.memoryUpdates : [],
      },
    };
  }

  function normalizeTokens(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[-–—]/g, ' ')
      .replace(/[^a-z0-9'\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  }

  function computeLcsAlignment(expectedTokens, heardTokens) {
    const m = expectedTokens.length;
    const n = heardTokens.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (expectedTokens[i] === heardTokens[j]) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }
    const result = [];
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (expectedTokens[i] === heardTokens[j]) {
        result.push({ word: expectedTokens[i], status: 'match', heard: heardTokens[j] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        result.push({ word: expectedTokens[i], status: 'missed', heard: null });
        i++;
      } else {
        j++;
      }
    }
    while (i < m) {
      result.push({ word: expectedTokens[i], status: 'missed', heard: null });
      i++;
    }
    return result;
  }

  function analyzePronunciation(intendedText, heardText, confidence) {
    const expectedTokens = normalizeTokens(intendedText);
    const heardTokens = normalizeTokens(heardText);
    const alignment = expectedTokens.length > 0
      ? computeLcsAlignment(expectedTokens, heardTokens)
      : heardTokens.map((w) => ({ word: w, status: 'match', heard: w }));

    const matchedCount = alignment.filter((item) => item.status === 'match').length;
    const accuracy = expectedTokens.length > 0
      ? Math.round((matchedCount / expectedTokens.length) * 100)
      : (heardTokens.length > 0 ? 100 : 0);

    const confPct = typeof confidence === 'number' && confidence > 0 ? Math.round(confidence * 100) : null;
    const targetSource = intendedText || heardText || '';

    const tips = [];
    if (/\b\w*[vw]\w*\b/i.test(targetSource)) {
      tips.push({
        focus: 'V vs W Distinction',
        detail: 'Lightly touch upper teeth to lower lip for "V" (verified, value); round both lips without teeth contact for "W" (we, workflow).',
      });
    }
    if (/\b\w*th\w*\b/i.test(targetSource)) {
      tips.push({
        focus: 'TH Clarity (not D/T)',
        detail: 'Let the tongue tip touch briefly between the teeth on "the, they, through, method" so it does not turn into a hard "d" or "t".',
      });
    }
    if (/\b\w{4,}(?:ed|ts|ks|ps|st)\b/i.test(targetSource)) {
      tips.push({
        focus: 'Clean Final Consonants',
        detail: 'Articulate "-ed" and cluster endings cleanly without dropping the final sound or adding an extra vowel.',
      });
    }
    if (/\b(develop|development|analysis|responsibility|communicate|available|opportunity|prioritize|escalate|verification|visualization)\b/i.test(targetSource)) {
      tips.push({
        focus: 'Word Stress Contrast',
        detail: 'Give stressed syllables clear volume and length while keeping unstressed vowels light (de-VEL-op-ment, a-NAL-y-sis).',
      });
    }
    if (tips.length === 0) {
      tips.push({
        focus: 'Pacing & Chunking',
        detail: 'Group words into 4–6 word thought chunks and pause briefly at commas to sound deliberate and confident.',
      });
    }

    const missedWords = alignment.filter((a) => a.status === 'missed').map((a) => a.word);

    return {
      accuracy,
      confidencePct: confPct,
      alignment,
      missedWords,
      tips: tips.slice(0, 3),
    };
  }

  global.EnglishPracticeEngine = {
    analyzeUserTurn,
    extractMemoryNotes,
    generateLocalReply,
    generateGeminiTurn,
    analyzePronunciation,
    countWords,
    scoreToBand,
  };
})(window);
