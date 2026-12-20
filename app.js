(function () {
  'use strict';

  const {
    NEURAL_VOICES,
    STARTER_AVATARS,
    IMPROMPTU_TOPICS,
    PRONUNCIATION_DRILLS,
    createAvatarDefaults,
    describeSlider,
    makeBadge,
    getVoiceLabel,
    resolveVoiceId: rawResolveVoiceId,
  } = window.EnglishPracticeAvatars;
  const resolveVoiceId = rawResolveVoiceId || ((v) => v || 'en-US-AvaMultilingualNeural');

  const {
    analyzeUserTurn,
    extractMemoryNotes,
    generateLocalReply,
    generateGeminiTurn,
    analyzePronunciation,
  } = window.EnglishPracticeEngine;

  const STORAGE_KEYS = {
    avatars: 'ss_avatars_v2',
    activeAvatarId: 'ss_active_avatar_v2',
    conversations: 'ss_conversations_v2',
    memories: 'ss_memories_v2',
    settings: 'ss_settings_v2',
    onboarding: 'ss_onboarding_v1',
    sessions: 'ss_sessions_v1',
    sharedMemory: 'ss_shared_memory_v1',
    learnerProfile: 'ss_learner_profile_v1',
    authToken: 'ss_supabase_token_v1',
  };

  const DEFAULT_LEARNER_PROFILE = {
    welcomed: false,
    name: '',
    email: '',
    goal: 'Crack Job Interviews',
    level: 'Intermediate (B1)',
    nativeLang: '',
  };

  const DEFAULT_ONBOARDING = {
    status: 'pending',
    baselineBand: null,
    weakPillar: null,
    topHabits: [],
    completedAt: null,
  };

  const DEFAULT_SETTINGS = {
    theme: 'light',
    activeView: 'home',
    practiceMode: 'auto',
    autoSpeak: true,
    playbackSpeed: 1.0,
    autoMemory: true,
    listeningMode: false,
    rewriteVoice: 'en-US-AvaMultilingualNeural',
  };

  let state = {
    avatars: [],
    activeAvatarId: 'sarah-coach',
    conversations: {},
    memories: {},
    settings: { ...DEFAULT_SETTINGS },
    onboarding: { ...DEFAULT_ONBOARDING },
    learnerProfile: { ...DEFAULT_LEARNER_PROFILE },
    authStep: 'welcome',
    sessions: [],
    sharedMemory: [],
    mobileRoleplayPane: 'chat',
    serverAiConfigured: false,
    serverAiModel: 'gemini-3.5-flash-lite',
    supabase: { enabled: false, url: null, anonKey: null },
    authToken: '',
    authUser: null,
    quota: null,
    billing: null,
    selectedPlanId: 'verbo_pro_annual',
    rcInitialized: false,
    topicCategory: 'All',
    filteredTopics: [...IMPROMPTU_TOPICS],
    topicIndex: 0,
    homeHeroOffset: 0,
    homeHeroTopic: null,
    lastInsights: null,
    lastVoiceMeta: null,
    pendingChatAudioBlob: null,
    pendingChatDurationSec: null,
    lastSpokenText: '',
    isSending: false,
  };

  // Audio playback & caching for Neural TTS
  const ttsBlobCache = new Map();
  const SILENT_WAV_URI =
    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
  let sharedTtsAudio = null;
  let currentAudioEl = null;
  let ttsRequestSeq = 0;
  let activeTtsAbort = null;
  let activeSpeechUtterance = null;
  let ttsAudioUnlocked = false;
  let isPartnerSpeaking = false;
  let hasEnteredSpeakSession = false;
  let lastAutoSpokenGreetingKey = '';

  // Speech recognition & MediaRecorder handles
  const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const hasMicCapture = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  let chatRecognition = null;
  let chatListening = false;
  let chatSpeechStart = 0;
  let chatMediaRecorder = null;
  let chatChunks = [];
  let chatStream = null;
  let chatTranscriptBuffer = '';
  let chatBestConfidence = null;

  // 60-Second Magic recorder/timer state
  let impromptuActive = false;
  let impromptuTimerId = null;
  let impromptuSecondsLeft = 60;
  let impromptuStartTs = 0;
  let impromptuMediaRecorder = null;
  let impromptuChunks = [];
  let impromptuStream = null;
  let impromptuRecognition = null;
  let impromptuFinalText = '';
  let impromptuConfidences = [];
  let impromptuAudioUrl = null;
  let impromptuAudioBlob = null;

  // Accent Lab recorder state
  let labActive = false;
  let labMediaRecorder = null;
  let labChunks = [];
  let labStream = null;
  let labRecognition = null;
  let labFinalText = '';
  let labConfidence = null;
  let labAudioUrl = null;
  let labAudioBlob = null;

  const $ = (id) => document.getElementById(id);

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.error('localStorage save failed:', err);
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(iso) {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function makeAssistantMessage(text) {
    return {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'assistant',
      text,
      revealed: !state.settings.listeningMode,
      timestamp: new Date().toISOString(),
    };
  }

  function initState() {
    const savedAvatars = loadJson(STORAGE_KEYS.avatars, null);
    state.avatars = Array.isArray(savedAvatars) && savedAvatars.length > 0
      ? savedAvatars
      : STARTER_AVATARS.map((a) => ({ ...a, sliders: { ...a.sliders } }));

    const loadedSettings = loadJson(STORAGE_KEYS.settings, {}) || {};
    state.settings = {
      ...DEFAULT_SETTINGS,
      ...loadedSettings,
    };
    if (state.settings.practiceMode === 'gemini') {
      state.settings.practiceMode = 'auto';
    }
    if (!loadedSettings.themeMigratedV3) {
      state.settings.theme = 'light';
      state.settings.themeMigratedV3 = true;
    }
    if (!loadedSettings.homeMigratedV4) {
      state.settings.activeView = 'home';
      state.settings.homeMigratedV4 = true;
    }
    delete state.settings.geminiApiKey;
    delete state.settings.geminiModel;

    for (const av of state.avatars) {
      if (av.accentColor === '#7c3aed' || av.accentColor === '#1d4ed8' || av.accentColor === '#4f46e5' || av.accentColor === '#2563eb') {
        av.accentColor = '#0d9488';
      }
      if (av.voice) {
        av.voice = resolveVoiceId(av.voice);
      }
    }
    state.settings.rewriteVoice = resolveVoiceId(state.settings.rewriteVoice);

    const loadedOnboarding = loadJson(STORAGE_KEYS.onboarding, {}) || {};
    state.onboarding = {
      ...DEFAULT_ONBOARDING,
      ...loadedOnboarding,
    };

    const savedActive = loadJson(STORAGE_KEYS.activeAvatarId, null);
    state.activeAvatarId = state.avatars.some((a) => a.id === savedActive)
      ? savedActive
      : state.avatars[0].id;

    state.conversations = loadJson(STORAGE_KEYS.conversations, {}) || {};
    state.memories = loadJson(STORAGE_KEYS.memories, {}) || {};
    const savedSessions = loadJson(STORAGE_KEYS.sessions, []);
    state.sessions = Array.isArray(savedSessions) ? savedSessions : [];
    const savedShared = loadJson(STORAGE_KEYS.sharedMemory, []);
    state.sharedMemory = Array.isArray(savedShared) ? savedShared : [];
    const savedProfile = loadJson(STORAGE_KEYS.learnerProfile, {}) || {};
    state.learnerProfile = { ...DEFAULT_LEARNER_PROFILE, ...savedProfile };
    state.sharedMemory = (state.sharedMemory || []).filter((m) => !/\bSachin\b/i.test(String(m)));

    const starterById = new Map((STARTER_AVATARS || []).map((d) => [d.id, d]));
    state.avatars = state.avatars.map((av) => {
      const def = starterById.get(av.id);
      if (!def) return av;
      const hasLegacyStarter =
        /\bSachin\b/i.test(av.openingLine || '') ||
        /\bSachin\b/i.test(av.systemPrompt || '') ||
        av.role === 'Stimuler AI Coach' ||
        av.role === 'AI Platform Screener' ||
        av.role === 'UK Freelance Client' ||
        av.role === 'Clinical Team Lead' ||
        av.role === 'Indian English Partner';
      if (!hasLegacyStarter) return av;
      return {
        ...av,
        name: def.name,
        role: def.role,
        subtitle: def.subtitle,
        badge: def.badge,
        openingLine: def.openingLine,
        quickPrompts: def.quickPrompts,
        personality: def.personality,
        systemPrompt: def.systemPrompt,
      };
    });

    for (const av of state.avatars) {
      if (!Array.isArray(state.conversations[av.id]) || state.conversations[av.id].length === 0) {
        state.conversations[av.id] = [makeAssistantMessage(av.openingLine)];
      } else if (
        state.conversations[av.id][0]?.role === 'assistant' &&
        /\bSachin\b/i.test(state.conversations[av.id][0].text || '')
      ) {
        state.conversations[av.id][0].text = av.openingLine;
      }
      if (!Array.isArray(state.memories[av.id])) {
        state.memories[av.id] = Array.isArray(av.initialMemory) ? [...av.initialMemory] : [];
      } else {
        state.memories[av.id] = state.memories[av.id].filter((m) => !/\bSachin\b/i.test(String(m)));
      }
    }

    persistAll();
  }

  function persistAll() {
    saveJson(STORAGE_KEYS.avatars, state.avatars);
    saveJson(STORAGE_KEYS.activeAvatarId, state.activeAvatarId);
    saveJson(STORAGE_KEYS.conversations, state.conversations);
    saveJson(STORAGE_KEYS.memories, state.memories);
    saveJson(STORAGE_KEYS.settings, state.settings);
    saveJson(STORAGE_KEYS.onboarding, state.onboarding);
    saveJson(STORAGE_KEYS.sessions, state.sessions);
    saveJson(STORAGE_KEYS.sharedMemory, state.sharedMemory);
    saveJson(STORAGE_KEYS.learnerProfile, state.learnerProfile);
  }

  function getActiveAvatar() {
    return state.avatars.find((a) => a.id === state.activeAvatarId) || state.avatars[0];
  }

  function applyTheme() {
    const theme = state.settings.theme || 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    if ($('profileRowThemeVal')) {
      $('profileRowThemeVal').textContent = theme === 'dark' ? 'Dark theme' : 'Light theme';
    }
    if ($('profileThemeToggle')) {
      $('profileThemeToggle').checked = theme === 'dark';
    }
  }

  function toggleTheme() {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    persistAll();
    applyTheme();
  }

  function launchImpromptuTopic(topic) {
    if (topic) {
      const cat = topic.category || 'All';
      state.topicCategory = cat;
      state.filteredTopics = cat === 'All'
        ? [...IMPROMPTU_TOPICS]
        : IMPROMPTU_TOPICS.filter((t) => t.category === cat);
      const foundIdx = state.filteredTopics.findIndex((t) => t.id === topic.id);
      state.topicIndex = foundIdx >= 0 ? foundIdx : 0;
      renderTopicFilters();
      renderActiveTopic();
    }
    switchView('impromptu');
  }

  function renderHome() {
    if (!window.VerboHome?.renderHomeDashboard) return;
    const res = window.VerboHome.renderHomeDashboard({
      learnerProfile: state.learnerProfile,
      sessions: state.sessions,
      allTopics: IMPROMPTU_TOPICS,
      heroOffset: state.homeHeroOffset,
      onLaunchTopic: launchImpromptuTopic,
      onOpenSpeakingTab: () => switchView('roleplay'),
      onOpenAccentTab: () => switchView('accent'),
      onOpenTopicsBank: () => switchView('impromptu'),
      onOpenProgressTab: () => switchView('progress'),
    });
    if (res && res.heroTopic) {
      state.homeHeroTopic = res.heroTopic;
    }
    if (window.VerboPlan?.render) {
      try {
        window.VerboPlan.render();
      } catch (err) {
        console.warn('Plan render failed:', err);
      }
    }
    const dueEl = $('homeWordbankDue');
    if (dueEl && window.VerboWordBank?.getCounts) {
      const counts = window.VerboWordBank.getCounts();
      dueEl.textContent = counts.due ? `${counts.due} due · ${counts.total} saved` : `${counts.total} saved`;
    }
  }

  function getPartnerGreetingText(av) {
    if (!av) return '';
    const list = state.conversations[av.id] || [];
    if (list.length === 1 && list[0]?.role === 'assistant' && list[0].text) {
      return list[0].text;
    }
    return av.openingLine || list.find((m) => m.role === 'assistant')?.text || '';
  }

  function speakPartnerOpeningGreeting(av, options = {}) {
    const partner = av || getActiveAvatar();
    if (!partner || !state.settings.autoSpeak) return false;
    const text = getPartnerGreetingText(partner);
    if (!text) return false;
    const key = `${partner.id}|${partner.voice}|${text}`;
    if (!options.force && key === lastAutoSpokenGreetingKey) {
      return false;
    }
    lastAutoSpokenGreetingKey = key;
    playNeuralTTS(
      text,
      partner.voice || state.settings.rewriteVoice,
      partner.sliders?.speakingSpeed || 1.0,
      { showPartnerSpeaking: true }
    );
    return true;
  }

  function switchView(viewName, options = {}) {
    const prevView = state.settings.activeView;
    if (prevView === 'roleplay' && viewName !== 'roleplay') {
      stopAllAudio();
    }
    state.settings.activeView = viewName;
    persistAll();

    $('viewHome')?.classList.toggle('hidden', viewName !== 'home');
    $('viewImpromptu').classList.toggle('hidden', viewName !== 'impromptu');
    $('viewRoleplay').classList.toggle('hidden', viewName !== 'roleplay');
    $('viewAccentLab').classList.toggle('hidden', viewName !== 'accent');
    $('viewProgress').classList.toggle('hidden', viewName !== 'progress');
    $('viewProfile')?.classList.toggle('hidden', viewName !== 'profile');
    $('viewWordbank')?.classList.toggle('hidden', viewName !== 'wordbank');
    $('viewWriting')?.classList.toggle('hidden', viewName !== 'writing');
    $('viewReading')?.classList.toggle('hidden', viewName !== 'reading');
    $('viewExam')?.classList.toggle('hidden', viewName !== 'exam');

    $('navHomeBtn')?.classList.toggle('active', viewName === 'home' || viewName === 'impromptu' || viewName === 'wordbank' || viewName === 'writing' || viewName === 'reading' || viewName === 'exam');
    $('navRoleplayBtn').classList.toggle('active', viewName === 'roleplay');
    $('navAccentBtn').classList.toggle('active', viewName === 'accent');
    $('navProgressBtn').classList.toggle('active', viewName === 'progress');
    $('navProfileBtn')?.classList.toggle('active', viewName === 'profile');

    if (viewName === 'home') {
      renderHome();
    } else if (viewName === 'wordbank') {
      window.VerboWordBank?.render();
    } else if (viewName === 'writing') {
      window.VerboWriting?.render();
    } else if (viewName === 'reading') {
      window.VerboReading?.render();
    } else if (viewName === 'exam') {
      window.VerboExam?.render();
    } else if (viewName === 'roleplay') {
      if (!options.silent && prevView !== 'roleplay') {
        if (options.ensureChatPane !== false) {
          switchRoleplayPane('chat');
        }
        const av = getActiveAvatar();
        const conv = state.conversations[av.id] || [];
        const hasUserReplies = conv.some((m) => m.role === 'user');
        const isFirstSpeakEntry = !hasEnteredSpeakSession;
        hasEnteredSpeakSession = true;
        if (options.forceGreeting || !hasUserReplies || isFirstSpeakEntry) {
          speakPartnerOpeningGreeting(av, { force: true });
        }
      }
    } else if (viewName === 'progress') {
      renderProgressView();
    } else if (viewName === 'profile') {
      renderProfileView();
    }
  }

  // Neural Edge TTS Player
  function getOrCreateSharedAudio() {
    if (!sharedTtsAudio) {
      sharedTtsAudio = new Audio();
      sharedTtsAudio.preload = 'auto';
      sharedTtsAudio.setAttribute('playsinline', '');
      sharedTtsAudio.setAttribute('webkit-playsinline', '');
    }
    return sharedTtsAudio;
  }

  function setPartnerSpeaking(active) {
    isPartnerSpeaking = Boolean(active);
    const onlineWrap = $('activeAvatarOnlineWrap');
    const badge = $('partnerSpeakingBadge');
    if (onlineWrap) {
      onlineWrap.classList.toggle('is-speaking', isPartnerSpeaking);
    }
    if (badge) {
      badge.classList.toggle('hidden', !isPartnerSpeaking);
    }
  }

  function unlockTtsAudio() {
    if (ttsAudioUnlocked) return;
    try {
      const audio = getOrCreateSharedAudio();
      if (!audio.paused && audio.src && !audio.src.startsWith('data:audio/wav')) {
        ttsAudioUnlocked = true;
        return;
      }
      audio.onended = null;
      audio.onerror = null;
      audio.src = SILENT_WAV_URI;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            ttsAudioUnlocked = true;
            if (audio.src === SILENT_WAV_URI) {
              audio.pause();
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  function stopAllAudio() {
    ttsRequestSeq += 1;
    if (activeTtsAbort) {
      try {
        activeTtsAbort.abort();
      } catch {
        // ignore
      }
      activeTtsAbort = null;
    }
    if (currentAudioEl) {
      currentAudioEl.onended = null;
      currentAudioEl.onerror = null;
      currentAudioEl.pause();
      try {
        currentAudioEl.currentTime = 0;
      } catch {
        // ignore
      }
      currentAudioEl = null;
    }
    if (sharedTtsAudio && !sharedTtsAudio.paused) {
      sharedTtsAudio.onended = null;
      sharedTtsAudio.onerror = null;
      sharedTtsAudio.pause();
    }
    activeSpeechUtterance = null;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPartnerSpeaking(false);
    const dot = $('ttsDot');
    if (dot && dot.classList.contains('busy')) {
      setTtsStatus(state.serverAiConfigured ? 'Voice Ready' : 'Offline Voice', state.serverAiConfigured ? 'ok' : 'warn');
    }
  }

  function setTtsStatus(label, mode) {
    const dot = $('ttsDot');
    const txt = $('ttsStatusText');
    dot.classList.remove('busy', 'warn');
    if (mode === 'busy') dot.classList.add('busy');
    if (mode === 'warn') dot.classList.add('warn');
    txt.textContent = label;
  }

  function isServerAiActive() {
    return state.settings.practiceMode !== 'free' && state.serverAiConfigured;
  }

  function pickSupportedAudioMimeType() {
    if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/aac',
      'audio/ogg;codecs=opus',
      'audio/ogg',
    ];
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch {
        // ignore
      }
    }
    return '';
  }

  function createSafeMediaRecorder(stream) {
    const mime = pickSupportedAudioMimeType();
    if (mime) {
      try {
        return new MediaRecorder(stream, { mimeType: mime });
      } catch {
        // fall through to default options
      }
    }
    return new MediaRecorder(stream);
  }

  function startRecorderSafe(recorder) {
    try {
      recorder.start(250);
    } catch {
      recorder.start();
    }
  }

  const micAudioConstraints = {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  };

  function audioExtensionForMime(mimeType) {
    const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
    if (clean.includes('mp4') || clean.includes('m4a')) return 'm4a';
    if (clean.includes('ogg')) return 'ogg';
    if (clean.includes('wav')) return 'wav';
    if (clean.includes('mp3') || clean.includes('mpeg')) return 'mp3';
    return 'webm';
  }

  function stopMediaStream(stream) {
    if (!stream) return;
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
  }

  let impromptuWaveformStop = null;
  let chatWaveformStop = null;

  function startWaveformMeter(stream, containerEl) {
    if (!containerEl) return () => {};
    const bars = Array.from(containerEl.querySelectorAll('span'));
    containerEl.classList.remove('hidden');

    let rafId = null;
    let audioCtx = null;
    let analyser = null;
    let dataArr = null;

    if (stream && (window.AudioContext || window.webkitAudioContext)) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
        const src = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        dataArr = new Uint8Array(analyser.frequencyBinCount);
      } catch {
        analyser = null;
      }
    }

    const maxH = containerEl.classList.contains('voice-waveform-sm') ? 16 : 24;
    const minH = containerEl.classList.contains('voice-waveform-sm') ? 4 : 5;
    let peakLevel = 0;
    let activeFrames = 0;
    containerEl._audioStats = { peakLevel: 0, activeFrames: 0 };

    function frame() {
      if (analyser && dataArr) {
        analyser.getByteFrequencyData(dataArr);
        let sum = 0;
        for (let i = 0; i < dataArr.length; i++) sum += dataArr[i];
        const avgAmp = dataArr.length ? sum / dataArr.length : 0;
        if (avgAmp > peakLevel) peakLevel = avgAmp;
        if (avgAmp > 7) activeFrames += 1;
        containerEl._audioStats = { peakLevel, activeFrames };
      }
      bars.forEach((bar, i) => {
        const bin = dataArr ? dataArr[(i * 2 + 1) % dataArr.length] : 0;
        const level = bin > 6 ? bin / 255 : 0.14;
        const h = Math.round(minH + level * (maxH - minH));
        bar.style.height = `${h}px`;
      });
      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      bars.forEach((bar) => {
        bar.style.height = `${minH}px`;
      });
      containerEl.classList.add('hidden');
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }

  function extractOAuthTokenFromHash() {
    const hash = String(window.location.hash || '');
    if (!hash.includes('access_token=')) return;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const token = params.get('access_token');
    if (token) {
      try {
        localStorage.setItem(STORAGE_KEYS.authToken, token);
      } catch {
        // ignore
      }
      state.authToken = token;
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }

  function loadStoredAuthToken() {
    extractOAuthTokenFromHash();
    if (!state.authToken) {
      try {
        state.authToken = localStorage.getItem(STORAGE_KEYS.authToken) || '';
      } catch {
        state.authToken = '';
      }
    }
  }

  function getApiBaseUrl() {
    const cfg = window.VERBO_CONFIG || window.STIMULER_CONFIG;
    const raw = cfg && cfg.API_BASE_URL;
    return String(raw || '').trim().replace(/\/+$/, '');
  }

  function apiUrl(path) {
    const base = getApiBaseUrl();
    if (!base) return path;
    return `${base}${path.startsWith('/') ? path : `/${path}`}`;
  }

  function isCapacitorNative() {
    return Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  }

  function triggerHaptic(style) {
    try {
      const haptics = window.Capacitor?.Plugins?.Haptics;
      if (haptics && typeof haptics.impact === 'function') {
        haptics.impact({ style: style || 'LIGHT' }).catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  function authHeaders() {
    return state.authToken ? { Authorization: `Bearer ${state.authToken}` } : {};
  }

  function renderQuotaPill() {
    const el = $('topbarQuotaText');
    const tierBadge = $('settingsTierBadge');
    const isPro = state.quota?.tier === 'pro';
    if (tierBadge) {
      tierBadge.textContent = isPro ? 'Verbo AI Pro' : 'Free Tier';
    }
    if (el) {
      if (!state.quota) {
        el.textContent = '--/--';
      } else {
        el.textContent = isPro ? 'PRO' : `${state.quota.remaining}/${state.quota.limit}`;
      }
    }
    if (state.settings.activeView === 'profile') {
      renderProfileView();
    }
  }

  function renderCloudSyncPanel() {
    const statusEl = $('cloudSyncStatusText');
    const signInBtn = $('googleSignInBtn');
    const appleBtn = $('appleSignInBtn');
    const syncBtn = $('syncNowBtn');
    const signOutBtn = $('signOutBtn');
    const deleteBtn = $('deleteAccountBtn');
    if (!statusEl) return;

    if (!state.supabase?.enabled) {
      statusEl.textContent =
        'Your practice history is saved on this device. Cloud backup and cross-device sync activate in the live mobile release.';
      signInBtn.classList.add('hidden');
      if (appleBtn) appleBtn.classList.add('hidden');
      syncBtn.classList.add('hidden');
      signOutBtn.classList.add('hidden');
      if (deleteBtn) deleteBtn.classList.add('hidden');
      return;
    }

    if (state.authUser) {
      statusEl.textContent = `Signed in as ${state.authUser.email || state.authUser.full_name} — Cloud backup active.`;
      signInBtn.classList.add('hidden');
      if (appleBtn) appleBtn.classList.add('hidden');
      syncBtn.classList.remove('hidden');
      signOutBtn.classList.remove('hidden');
      if (deleteBtn) deleteBtn.classList.remove('hidden');
    } else {
      statusEl.textContent = 'Sign in with Google or Apple to back up your streak and unlock 20 free turns/day.';
      signInBtn.classList.remove('hidden');
      if (appleBtn) appleBtn.classList.remove('hidden');
      syncBtn.classList.add('hidden');
      signOutBtn.classList.add('hidden');
      if (deleteBtn) deleteBtn.classList.add('hidden');
    }
  }

  function openPaywallModal(noticeText) {
    const modal = $('paywallModal');
    if (!modal) return;
    const msg = $('paywallStatusMsg');
    if (msg) {
      msg.textContent = noticeText || (
        state.quota?.tier === 'pro'
          ? 'Your Verbo AI Pro subscription is active.'
          : 'Cancel anytime in Google Play or Apple App Store.'
      );
    }
    selectPaywallPlan(state.selectedPlanId || 'verbo_pro_annual');
    const adBtn = $('watchAdRewardBtn');
    const adsEnabled = Boolean(state.billing?.rewardAdsEnabled);
    if (adBtn) adBtn.classList.toggle('hidden', !adsEnabled || state.quota?.tier === 'pro');
    modal.classList.remove('hidden');
  }

  function closePaywallModal() {
    const modal = $('paywallModal');
    if (modal) modal.classList.add('hidden');
  }

  function selectPaywallPlan(planId) {
    state.selectedPlanId = planId;
    const annual = $('planAnnualBtn');
    const monthly = $('planMonthlyBtn');
    if (annual) annual.classList.toggle('active', planId === 'verbo_pro_annual');
    if (monthly) monthly.classList.toggle('active', planId === 'verbo_pro_monthly');
  }

  function displayLearnerName() {
    const profileName = String(state.learnerProfile?.name || '').trim();
    if (profileName) return profileName;
    const authName = String(state.authUser?.full_name || '').trim();
    if (authName) return authName;
    return 'You';
  }

  function setAuthStatus(message, isError = false) {
    const el = $('authModalStatus');
    if (!el) return;
    if (!message) {
      el.textContent = '';
      el.classList.add('hidden');
      el.classList.remove('is-error');
      return;
    }
    el.textContent = message;
    el.classList.remove('hidden');
    el.classList.toggle('is-error', Boolean(isError));
  }

  function setSetupStatus(message, isError = false) {
    const el = $('setupModalStatus');
    if (!el) return;
    if (!message) {
      el.textContent = '';
      el.classList.add('hidden');
      el.classList.remove('is-error');
      return;
    }
    el.textContent = message;
    el.classList.remove('hidden');
    el.classList.toggle('is-error', Boolean(isError));
  }

  function syncSetupFormFromState() {
    const profile = state.learnerProfile || DEFAULT_LEARNER_PROFILE;
    const nameInput = $('learnerNameInput');
    if (nameInput && !nameInput.value.trim() && profile.name) {
      nameInput.value = profile.name;
    }
    const emailInput = $('learnerEmailInput');
    if (emailInput && !emailInput.value.trim() && profile.email) {
      emailInput.value = profile.email;
    }
    setSetupStatus('');
    document.querySelectorAll('#goalChoicesGrid .choice-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.goal === profile.goal);
    });
    document.querySelectorAll('#levelChoicesGrid .choice-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.level === profile.level);
    });
  }

  function computeScoreSummary(sessions) {
    const list = sessions || [];
    const streak = computeStreakStats(list);
    const bandSessions = list.filter((s) => s.band !== null);
    const latestBand = bandSessions.length ? bandSessions[bandSessions.length - 1].band : null;
    const firstBand = bandSessions.length ? bandSessions[0].band : null;
    const wpmSessions = list.filter((s) => s.wpm);
    const avgWpm = wpmSessions.length
      ? Math.round(wpmSessions.reduce((acc, s) => acc + s.wpm, 0) / wpmSessions.length)
      : null;
    const speechSessions = list.filter((s) => s.mode !== 'accent' && s.mode !== 'writing' && s.mode !== 'reading');
    const avgFillers = speechSessions.length
      ? (speechSessions.reduce((acc, s) => acc + (s.fillerCount || 0), 0) / speechSessions.length).toFixed(1)
      : null;
    const withPillars = list.filter((s) => s.pillars);
    const pillarAvgs = {};
    for (const k of ['fluency', 'pronunciation', 'grammar', 'vocabulary']) {
      pillarAvgs[k] = withPillars.length
        ? Math.round(withPillars.reduce((acc, s) => acc + (Number(s.pillars[k]) || 0), 0) / withPillars.length)
        : null;
    }
    return { list, streak, bandSessions, latestBand, firstBand, avgWpm, speechSessions, avgFillers, pillarAvgs };
  }

  function renderWeekStrip(container, last7) {
    if (!container) return;
    container.innerHTML = '';
    for (const day of last7 || []) {
      const pill = document.createElement('div');
      pill.className = `day-pill${day.count > 0 ? ' active' : ''}`;
      const lbl = document.createElement('span');
      lbl.textContent = day.label;
      const cnt = document.createElement('strong');
      cnt.textContent = day.count > 0 ? `${day.count}✓` : '—';
      pill.appendChild(lbl);
      pill.appendChild(cnt);
      container.appendChild(pill);
    }
  }

  function applyPillarBars(mappings, pillarAvgs) {
    for (const [k, valId, barId] of mappings) {
      const avg = pillarAvgs[k];
      if ($(valId)) $(valId).textContent = avg !== null ? `${avg}%` : '--';
      if ($(barId)) $(barId).style.width = avg !== null ? `${avg}%` : '0%';
    }
  }

  let authModalMode = 'signin';

  function readOnboardingDataSafe() {
    try {
      const raw = localStorage.getItem('verbo_onboarding_data');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function writeOnboardingDataSafe(nextObj) {
    try {
      localStorage.setItem('verbo_onboarding_data', JSON.stringify(nextObj || {}));
    } catch {
      // ignore
    }
  }

  function inferTargetLevel(levelStr) {
    const s = String(levelStr || '');
    if (/beginner/i.test(s)) return 'Intermediate (B1)';
    if (/upper-intermediate|\bb2\b/i.test(s)) return 'Advanced (C1)';
    if (/advanced|\bc1\b|\bc2\b/i.test(s)) return 'C2 Mastery';
    return 'Upper-Intermediate (B2)';
  }

  function updateOnboardingPreferences(patch) {
    const current = readOnboardingDataSafe();
    const nextLevel = patch.level !== undefined ? patch.level : (current.level || state.learnerProfile?.level || DEFAULT_LEARNER_PROFILE.level);
    const nextGoal = patch.goal !== undefined ? patch.goal : (current.goal || state.learnerProfile?.goal || DEFAULT_LEARNER_PROFILE.goal);
    const nextDaily = patch.dailyCommitment !== undefined ? patch.dailyCommitment : (current.dailyCommitment || '10 min/day');
    const updated = {
      ...current,
      goal: nextGoal,
      level: nextLevel,
      targetLevel: inferTargetLevel(nextLevel),
      dailyCommitment: nextDaily,
    };
    writeOnboardingDataSafe(updated);
    state.learnerProfile = {
      ...DEFAULT_LEARNER_PROFILE,
      ...(state.learnerProfile || {}),
      goal: nextGoal,
      level: nextLevel,
      welcomed: true,
    };
    persistAll();
    renderHome();
    renderProfileView();
    const savedTag = $('profilePlanSavedTag');
    if (savedTag) {
      savedTag.classList.remove('hidden');
      clearTimeout(savedTag._hideTimer);
      savedTag._hideTimer = setTimeout(() => savedTag.classList.add('hidden'), 1600);
    }
    if (state.authUser) {
      pushCloudState();
    }
  }

  function shortLevelCode(levelStr) {
    const s = String(levelStr || '');
    if (/beginner/i.test(s)) return 'A1–A2';
    if (/upper-intermediate|\bb2\b/i.test(s)) return 'B2';
    if (/advanced|\bc1\b|\bc2\b/i.test(s)) return 'C1';
    return 'B1';
  }

  function renderProfileView() {
    if (!$('viewProfile')) return;
    const rawName = String(state.learnerProfile?.name || state.authUser?.full_name || '').trim();
    const email = String(state.authUser?.email || state.learnerProfile?.email || '').trim();
    const isSignedIn = Boolean(state.authUser);

    const displayName = rawName && rawName !== 'You' && rawName !== 'Verbo Learner'
      ? rawName
      : isSignedIn
        ? (email ? email.split('@')[0] : 'Verbo Speaker')
        : 'Guest Speaker';
    const initial = isSignedIn
      ? displayName.charAt(0).toUpperCase()
      : (rawName && rawName !== 'You' ? rawName.charAt(0).toUpperCase() : 'G');

    if ($('profileViewAvatar')) $('profileViewAvatar').textContent = initial;
    $('profileAvatarRing')?.classList.toggle('is-synced', isSignedIn);
    if ($('profileViewName')) $('profileViewName').textContent = displayName;
    $('profileSyncedBadge')?.classList.toggle('hidden', !isSignedIn);
    $('profileInlineNameEditBtn')?.classList.toggle('hidden', !isSignedIn);
    if (!isSignedIn) $('profileInlineNameForm')?.classList.add('hidden');

    if ($('profileViewEmail')) {
      $('profileViewEmail').textContent = isSignedIn
        ? (email || 'Signed in')
        : 'Sign in to sync your streaks, scores, and partner memory across devices';
    }
    $('profileGuestCtaWrap')?.classList.toggle('hidden', isSignedIn);

    const summary = computeScoreSummary(state.sessions);
    const onboardingData = readOnboardingDataSafe();
    const activeGoal = String(onboardingData?.goal || state.learnerProfile?.goal || DEFAULT_LEARNER_PROFILE.goal);
    const activeLevel = String(onboardingData?.level || state.learnerProfile?.level || DEFAULT_LEARNER_PROFILE.level);
    const activeDaily = String(onboardingData?.dailyCommitment || '10 min/day');

    if ($('profileStatStreak')) {
      $('profileStatStreak').textContent = `${summary.streak.currentStreak} day${summary.streak.currentStreak === 1 ? '' : 's'}`;
    }
    if ($('profileStatSessions')) {
      $('profileStatSessions').textContent = `${summary.list.length} check${summary.list.length === 1 ? '' : 's'}`;
    }
    const bandVal = summary.latestBand !== null
      ? Number(summary.latestBand).toFixed(1)
      : onboardingData?.baselineScore?.band && !onboardingData.baselineScore.skipped
        ? String(onboardingData.baselineScore.band)
        : '--';
    if ($('profileStatBandLevel')) {
      $('profileStatBandLevel').textContent = `${shortLevelCode(activeLevel)} • ${bandVal}`;
    }

    if ($('profileGoalSelect')) $('profileGoalSelect').value = activeGoal;
    if ($('profileLevelSelect')) $('profileLevelSelect').value = activeLevel;
    document.querySelectorAll('#profileDailyPills .profile-choice-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.daily === activeDaily);
    });

    if ($('profileThemeToggle')) {
      $('profileThemeToggle').checked = state.settings.theme === 'dark';
    }
    if ($('profileRowThemeVal')) {
      $('profileRowThemeVal').textContent = state.settings.theme === 'dark' ? 'Dark theme' : 'Light theme';
    }
    if ($('profileAutoSpeakToggle')) {
      $('profileAutoSpeakToggle').checked = Boolean(state.settings.autoSpeak);
    }
    const curSpeed = Number(state.settings.playbackSpeed) === 0.85 ? '0.85' : '1';
    document.querySelectorAll('#profileSpeedPills .profile-speed-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.speed === curSpeed);
    });

    $('profileSignOutBtn')?.classList.toggle('hidden', !isSignedIn);
    $('profileDeleteAccountBtn')?.classList.toggle('hidden', !isSignedIn);
  }

  function isOnboardingOverlayOpen() {
    const ov = $('onboardingFlowOverlay');
    return Boolean(ov && !ov.classList.contains('hidden'));
  }

  function setAuthMode(mode) {
    authModalMode = mode === 'signup' ? 'signup' : 'signin';
    document.querySelectorAll('#authModeTabs .auth-mode-tab').forEach((btn) => {
      const isAct = btn.dataset.authMode === authModalMode;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    if ($('authLoginHeading')) {
      $('authLoginHeading').textContent =
        authModalMode === 'signup' ? 'Save your speaking progress' : 'Welcome back to Verbo AI';
    }
    if ($('authSubmitLabel')) {
      $('authSubmitLabel').textContent =
        authModalMode === 'signup' ? 'Create Free Account' : 'Sign In';
    }
    if ($('loginPasswordInput')) {
      $('loginPasswordInput').setAttribute(
        'autocomplete',
        authModalMode === 'signup' ? 'new-password' : 'current-password'
      );
    }
    setAuthStatus('');
  }

  function setAuthStep(step) {
    const target = ['welcome', 'setup', 'login'].includes(step) ? step : 'welcome';
    state.authStep = target;
    $('authStepWelcome')?.classList.toggle('hidden', target !== 'welcome');
    $('authStepSetup')?.classList.toggle('hidden', target !== 'setup');
    $('authStepLogin')?.classList.toggle('hidden', target !== 'login');

    $('authHeaderBrand')?.classList.toggle('hidden', target !== 'login');
    $('authStepDots')?.classList.toggle('hidden', target === 'login');

    const closeBtn = $('closeAuthModalBtn');
    if (closeBtn) {
      const canDismiss = Boolean(
        target === 'login' || state.learnerProfile?.welcomed || state.authUser || isOnboardingOverlayOpen()
      );
      closeBtn.classList.toggle('hidden', !canDismiss);
    }

    const stepNum = target === 'welcome' ? 1 : target === 'setup' ? 2 : 3;
    $('dotStep1')?.classList.toggle('active', stepNum === 1);
    $('dotStep2')?.classList.toggle('active', stepNum === 2);
    $('dotStep3')?.classList.toggle('active', stepNum === 3);

    if (target === 'setup') {
      syncSetupFormFromState();
      const continueBtn = $('setupContinueBtn');
      if (continueBtn) {
        continueBtn.textContent = state.authUser || state.learnerProfile?.welcomed ? 'Save Changes' : 'Continue';
      }
    } else if (target === 'login') {
      setAuthMode(authModalMode);
      const loginEmail = $('loginEmailInput');
      if (loginEmail && !loginEmail.value.trim() && state.learnerProfile?.email) {
        loginEmail.value = state.learnerProfile.email;
      }
    }
  }

  function openAuthModal(step = 'welcome', mode = 'signin') {
    const modal = $('authWelcomeModal');
    if (!modal) return;
    setAuthStatus('');
    setSetupStatus('');
    $('otpVerifyRow')?.classList.add('hidden');
    $('otpFallbackBox')?.classList.add('hidden');
    if (step === 'login') authModalMode = mode === 'signup' ? 'signup' : 'signin';
    setAuthStep(step);
    modal.classList.remove('hidden');
  }

  function closeAuthModal() {
    const modal = $('authWelcomeModal');
    if (modal) modal.classList.add('hidden');
  }

  function validateSetupFields() {
    const nameVal = $('learnerNameInput')?.value?.trim() || '';
    const emailVal = $('learnerEmailInput')?.value?.trim() || '';
    if (!nameVal) {
      setSetupStatus('Please enter your first name.', true);
      $('learnerNameInput')?.focus();
      return null;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal)) {
      setSetupStatus('Please enter a valid email address.', true);
      $('learnerEmailInput')?.focus();
      return null;
    }
    setSetupStatus('');
    return { name: nameVal, email: emailVal };
  }

  function saveSetupFields() {
    const nameVal = $('learnerNameInput')?.value?.trim() || '';
    const emailVal = $('learnerEmailInput')?.value?.trim() || '';
    state.learnerProfile = {
      ...DEFAULT_LEARNER_PROFILE,
      ...(state.learnerProfile || {}),
      name: nameVal,
      email: emailVal,
    };
    persistAll();
    renderTranscript();
    renderHome();
    if (state.settings.activeView === 'profile') {
      renderProfileView();
    }
  }

  let onboardingCtrl = null;

  function markOnboardingDoneFromAuth() {
    try {
      localStorage.setItem('onboardingCompleted', 'true');
    } catch {
      // ignore
    }
    if (onboardingCtrl) onboardingCtrl.close();
  }

  function initOnboardingController() {
    if (onboardingCtrl || !window.VerboOnboarding?.createOnboardingController) return;
    onboardingCtrl = window.VerboOnboarding.createOnboardingController({
      onAlreadyHaveAccount: () => openAuthModal('login'),
      evaluateAudio: async ({ topic, audioBlob, durationSec, transcript }) => {
        if (!isServerAiActive()) {
          return {
            ok: false,
            errorCode: 'server_error',
            message: 'Unable to analyze right now. Please tap to retry.',
          };
        }
        const hasAudio = Boolean(audioBlob && audioBlob.size > 0);
        const cleanTranscript = String(transcript || '').trim();
        if (!hasAudio && !cleanTranscript) {
          return {
            ok: false,
            errorCode: 'no_speech',
            message: 'No speech detected.',
          };
        }
        try {
          const form = new FormData();
          form.append('topic', topic || '15-second speaking baseline');
          if (cleanTranscript) form.append('transcript', cleanTranscript);
          if (durationSec) form.append('duration_sec', String(durationSec));
          form.append('learner_profile_json', JSON.stringify(state.learnerProfile || {}));
          if (hasAudio) {
            const ext = audioExtensionForMime(audioBlob.type);
            form.append('audio', audioBlob, `baseline.${ext}`);
          }
          const res = await fetch(apiUrl('/api/evaluate'), {
            method: 'POST',
            headers: authHeaders(),
            body: form,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (res.status >= 400 && res.status < 500 && typeof data.error === 'string' && data.error) {
              return {
                ok: false,
                errorCode: data.error,
                message: data.message || 'Unable to process this recording. Please try again.',
              };
            }
            return {
              ok: false,
              errorCode: 'server_error',
              message: 'Unable to analyze right now. Please tap to retry.',
            };
          }
          if (data.quota) {
            state.quota = data.quota;
            renderQuotaPill();
          }
          return { ok: true, analysis: data.analysis || null };
        } catch {
          return {
            ok: false,
            errorCode: 'server_error',
            message: 'Unable to analyze right now. Please tap to retry.',
          };
        }
      },
      onComplete: (payload) => {
        state.learnerProfile = {
          ...DEFAULT_LEARNER_PROFILE,
          ...(state.learnerProfile || {}),
          welcomed: true,
          goal: payload.goal || DEFAULT_LEARNER_PROFILE.goal,
          level: payload.level || DEFAULT_LEARNER_PROFILE.level,
        };
        state.onboarding = {
          status: 'completed',
          baselineBand: payload.baselineScore?.band || null,
          weakPillar: null,
          topHabits: Array.isArray(payload.challenges) ? payload.challenges.slice(0, 3) : [],
          completedAt: payload.completedAt || new Date().toISOString(),
        };

        const goalNote = `Goal: ${state.learnerProfile.goal} (${state.learnerProfile.level} → ${payload.targetLevel || 'next level'}, ${payload.dailyCommitment || '10 min/day'}).`;
        const focusNote =
          Array.isArray(payload.challenges) && payload.challenges.length > 0
            ? `Focus areas: ${payload.challenges.join('; ')}.`
            : '';
        const merged = [goalNote, focusNote, ...(state.sharedMemory || [])].filter(Boolean);
        const seen = new Set();
        state.sharedMemory = merged.filter((item) => {
          const k = item.toLowerCase();
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        }).slice(0, 10);

        if (payload.baselineScore?.source === 'ai') {
          recordPracticeSession({
            mode: 'impromptu',
            label: 'Onboarding Baseline Check',
            analysis: {
              band: payload.baselineScore.band,
              overall: payload.baselineScore.overall,
              wpm: payload.baselineScore.wpm,
              pillars: payload.baselineScore.pillars,
              verdict: payload.baselineScore.insight,
              fillerCount: 0,
              wordCount: (payload.baselineScore.transcript || '').split(/\s+/).filter(Boolean).length,
            },
          });
        }

        persistAll();
        renderOnboardingBanner();
        renderQuickPrompts();
        renderProfileView();
        renderProgressView();
        renderHome();
        switchView('home');
      },
    });
  }

  function completeGuestOnboarding() {
    if (isOnboardingOverlayOpen()) {
      closeAuthModal();
      if (onboardingCtrl) onboardingCtrl.open(2);
      return;
    }
    if (onboardingCtrl?.isCompleted() || state.learnerProfile?.welcomed || state.authStep === 'login') {
      state.learnerProfile = {
        ...DEFAULT_LEARNER_PROFILE,
        ...(state.learnerProfile || {}),
        welcomed: true,
      };
      markOnboardingDoneFromAuth();
      persistAll();
      closeAuthModal();
      renderProfileView();
      return;
    }
    if (state.authStep === 'setup') {
      const valid = validateSetupFields();
      if (!valid) return;
      saveSetupFields();
    }
    const existingName = String(state.learnerProfile?.name || '').trim();
    const existingEmail = String(state.learnerProfile?.email || '').trim();
    if (!existingName || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(existingEmail)) {
      setAuthStep('setup');
      setSetupStatus('First name and email address are required to continue.', true);
      return;
    }
    const firstTime = !state.learnerProfile?.welcomed;
    state.learnerProfile = {
      ...DEFAULT_LEARNER_PROFILE,
      ...(state.learnerProfile || {}),
      welcomed: true,
    };
    markOnboardingDoneFromAuth();
    persistAll();
    closeAuthModal();
    if (firstTime && state.onboarding?.status !== 'completed') {
      switchView('impromptu');
    }
  }

  async function submitEmailPasswordAuth(e) {
    e.preventDefault();
    const email = $('loginEmailInput')?.value?.trim() || '';
    const password = $('loginPasswordInput')?.value || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setAuthStatus('Please enter a valid email address.', true);
      $('loginEmailInput')?.focus();
      return;
    }
    if (password.length < 6) {
      setAuthStatus('Password must be at least 6 characters.', true);
      $('loginPasswordInput')?.focus();
      return;
    }
    if (!state.supabase?.enabled || !state.supabase?.url || !state.supabase?.anonKey) {
      setAuthStatus(
        'Cloud sign-in is unavailable in preview mode. Tap "Continue as Guest" to practice now.',
        false
      );
      return;
    }

    const submitBtn = $('authPrimarySubmitBtn');
    const spinner = $('authSubmitSpinner');
    if (submitBtn) submitBtn.disabled = true;
    spinner?.classList.remove('hidden');
    setAuthStatus(authModalMode === 'signup' ? 'Creating your account...' : 'Signing in...');

    try {
      const endpoint =
        authModalMode === 'signup'
          ? `${state.supabase.url}/auth/v1/signup`
          : `${state.supabase.url}/auth/v1/token?grant_type=password`;
      const payload =
        authModalMode === 'signup'
          ? {
              email,
              password,
              data: { full_name: state.learnerProfile?.name || '' },
            }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: state.supabase.anonKey,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error_description || data?.msg || data?.message || `HTTP ${res.status}`;
        throw new Error(msg);
      }

      if (data.access_token) {
        state.authToken = data.access_token;
        try {
          localStorage.setItem(STORAGE_KEYS.authToken, data.access_token);
        } catch {
          // ignore
        }
        const onboardingData = readOnboardingDataSafe();
        state.authUser = {
          id: data.user?.id || '',
          email: data.user?.email || email,
          full_name: data.user?.user_metadata?.full_name || state.learnerProfile?.name || '',
          provider: 'email',
        };
        state.learnerProfile = {
          ...DEFAULT_LEARNER_PROFILE,
          ...(state.learnerProfile || {}),
          welcomed: true,
          email: state.authUser.email,
          name: state.learnerProfile?.name || state.authUser.full_name || '',
          goal: onboardingData.goal || state.learnerProfile?.goal || DEFAULT_LEARNER_PROFILE.goal,
          level: onboardingData.level || state.learnerProfile?.level || DEFAULT_LEARNER_PROFILE.level,
        };
        markOnboardingDoneFromAuth();
        persistAll();
        closeAuthModal();
        await checkServerHealth();
        await pushCloudState();
        renderHome();
        renderProfileView();
      } else {
        setAuthStatus('Account created! Check your inbox to confirm your email, then sign in.');
        setAuthMode('signin');
      }
    } catch (err) {
      setAuthStatus(err.message || 'Authentication failed. Please try again.', true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      spinner?.classList.add('hidden');
    }
  }

  function resolveAuthRedirectUrl() {
    if (isCapacitorNative()) return 'com.verboai.app://auth-callback';
    if (window.self !== window.top) {
      try {
        return window.top.location.origin + window.top.location.pathname;
      } catch {
        // fallback to current origin
      }
    }
    return window.location.origin + window.location.pathname;
  }

  async function startOAuthLogin(provider) {
    const prov = provider === 'apple' ? 'apple' : 'google';
    const provLabel = prov === 'apple' ? 'Apple' : 'Google';
    if (!state.supabase?.enabled || !state.supabase?.url || !state.supabase?.anonKey) {
      setAuthStatus(
        'Google & Apple Sign-In activate once cloud login keys are connected. Tap "Continue as Guest" to practice now.',
        false
      );
      return;
    }

    try {
      const cfgRes = await fetch(`${state.supabase.url}/auth/v1/settings`, {
        headers: { apikey: state.supabase.anonKey },
      });
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        if (cfg?.external && cfg.external[prov] === false) {
          const msg = `${provLabel} Sign-In needs its ${provLabel} OAuth credentials enabled in your Auth dashboard. Use Email Sign-In above or Continue as Guest for now.`;
          setAuthStatus(msg, false);
          if ($('cloudSyncStatusText') && !$('settingsModal')?.classList.contains('hidden')) {
            $('cloudSyncStatusText').textContent = msg;
          }
          return;
        }
      }
    } catch {
      // allow redirect attempt if preflight check fails
    }

    const redirectTo = resolveAuthRedirectUrl();
    const promptParam = prov === 'google' ? '&prompt=select_account' : '';
    const authUrl = `${state.supabase.url}/auth/v1/authorize?provider=${encodeURIComponent(prov)}&redirect_to=${encodeURIComponent(redirectTo)}${promptParam}`;
    if (window.self !== window.top && window.top) {
      try {
        window.top.location.href = authUrl;
        return;
      } catch {
        // fall through
      }
    }
    window.location.href = authUrl;
  }

  async function sendEmailOtp() {
    const email = $('loginEmailInput')?.value?.trim() || '';
    if (!email || !email.includes('@')) {
      setAuthStatus('Enter a valid email address first.', true);
      return;
    }
    const btn = $('sendOtpBtn');
    if (btn) btn.disabled = true;
    setAuthStatus('Sending sign-in email...');
    try {
      const res = await fetch(apiUrl('/api/auth/email/otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, redirectTo: resolveAuthRedirectUrl() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data?.error === 'SUPABASE_NOT_CONFIGURED') {
          setAuthStatus(
            'Email sign-in is unavailable in preview mode. Tap "Continue as Guest" to start practicing now.',
            false
          );
          return;
        }
        throw new Error(data?.detail || `HTTP ${res.status}`);
      }
      $('otpVerifyRow')?.classList.remove('hidden');
      setAuthStatus('Email sent! Click "Sign in" in your inbox — or enter the code below if shown.');
    } catch (err) {
      setAuthStatus(`Could not send email: ${err.message}`, true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function verifyEmailOtp() {
    const email = $('loginEmailInput')?.value?.trim() || '';
    const token = $('loginOtpInput')?.value?.trim() || '';
    if (!email || !token || token.length < 4) {
      setAuthStatus('Enter both your email and verification code.', true);
      return;
    }
    const btn = $('verifyOtpBtn');
    if (btn) btn.disabled = true;
    setAuthStatus('Verifying code...');
    try {
      const res = await fetch(apiUrl('/api/auth/email/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.detail || `HTTP ${res.status}`);
      }
      if (data.accessToken) {
        state.authToken = data.accessToken;
        try {
          localStorage.setItem(STORAGE_KEYS.authToken, data.accessToken);
        } catch {
          // ignore
        }
      }
      if (data.user) {
        state.authUser = data.user;
      }
      state.learnerProfile = {
        ...DEFAULT_LEARNER_PROFILE,
        ...(state.learnerProfile || {}),
        welcomed: true,
      };
      markOnboardingDoneFromAuth();
      persistAll();
      closeAuthModal();
      await checkServerHealth();
    } catch (err) {
      setAuthStatus(`Verification failed: ${err.message}`, true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function initNativePlugins() {
    if (!isCapacitorNative()) return;
    try {
      const statusBar = window.Capacitor?.Plugins?.StatusBar;
      if (statusBar?.setStyle) statusBar.setStyle({ style: 'LIGHT' }).catch(() => {});
      const splash = window.Capacitor?.Plugins?.SplashScreen;
      if (splash?.hide) splash.hide().catch(() => {});

      const Purchases = window.Capacitor?.Plugins?.Purchases;
      if (Purchases && !state.rcInitialized) {
        const platform = window.Capacitor.getPlatform?.();
        const cfg = window.VERBO_CONFIG || window.STIMULER_CONFIG || {};
        const apiKey = platform === 'ios' ? cfg.REVENUECAT_APPLE_KEY : cfg.REVENUECAT_GOOGLE_KEY;
        if (apiKey) {
          await Purchases.configure({
            apiKey,
            appUserID: state.authUser?.id || undefined,
          });
          state.rcInitialized = true;
        }
      }
    } catch (err) {
      console.warn('Native plugin init notice:', err);
    }
  }

  async function purchaseProPlan() {
    const msg = $('paywallStatusMsg');
    const Purchases = window.Capacitor?.Plugins?.Purchases;
    if (isCapacitorNative() && Purchases && state.rcInitialized) {
      try {
        if (msg) msg.textContent = 'Opening store checkout...';
        const offerings = await Purchases.getOfferings();
        const pkgList = offerings?.current?.availablePackages || [];
        const target =
          pkgList.find((p) => p?.product?.identifier === state.selectedPlanId) ||
          pkgList[0];
        if (!target) {
          if (msg) msg.textContent = 'Subscription plans are currently unavailable in this preview.';
          return;
        }
        await Purchases.purchasePackage({ aPackage: target });
        if (msg) msg.textContent = 'Purchase verified! Refreshing Pro quota...';
        await checkServerHealth();
        closePaywallModal();
      } catch (err) {
        if (msg) msg.textContent = err?.userCancelled ? 'Checkout canceled.' : `Purchase error: ${err?.message || err}`;
      }
      return;
    }

    if (msg) {
      msg.textContent =
        'Subscriptions are billed securely through Google Play or the Apple App Store inside the mobile app.';
    }
  }

  async function claimAdReward() {
    const msg = $('paywallStatusMsg');
    const btn = $('watchAdRewardBtn');
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(apiUrl('/api/quota/reward-ad'), {
        method: 'POST',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.quota) {
        state.quota = data.quota;
        renderQuotaPill();
      }
      if (msg) {
        msg.textContent = `Added +${data.bonusTurns || 2} free AI turns! (${state.quota?.remaining ?? '--'}/${state.quota?.limit ?? '--'} remaining)`;
      }
    } catch (err) {
      if (msg) msg.textContent = `Could not claim ad reward: ${err.message}`;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function restoreProPurchases() {
    const msg = $('paywallStatusMsg');
    const Purchases = window.Capacitor?.Plugins?.Purchases;
    if (isCapacitorNative() && Purchases && state.rcInitialized) {
      try {
        if (msg) msg.textContent = 'Restoring store purchases...';
        await Purchases.restorePurchases();
        await checkServerHealth();
        if (msg) msg.textContent = state.quota?.tier === 'pro' ? 'Pro subscription restored!' : 'No active Pro subscription found.';
      } catch (err) {
        if (msg) msg.textContent = `Restore failed: ${err?.message || err}`;
      }
      return;
    }
    if (msg) {
      msg.textContent = 'Restore Purchases connects to Apple App Store / Google Play inside the mobile app.';
    }
  }

  async function deleteCloudAccount() {
    if (!state.authToken || !state.authUser) return;
    const confirmed = window.confirm(
      'Permanently delete your Verbo AI account, cloud practice history, and AI memory? This cannot be undone.'
    );
    if (!confirmed) return;

    try {
      const res = await fetch(apiUrl('/api/account'), {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      for (const k of Object.values(STORAGE_KEYS)) {
        localStorage.removeItem(k);
      }
      onboardingCtrl?.clearPersisted();
      state.authToken = '';
      state.authUser = null;
      initState();
      closeSettingsModal();
      renderRoleplayAll();
      renderProgressView();
      renderHome();
      checkServerHealth();
      switchView('home');
      if (onboardingCtrl) onboardingCtrl.open(1);
      else openAuthModal('welcome');
    } catch (err) {
      window.alert(`Could not delete account: ${err.message}`);
    }
  }

  async function pullAndMergeCloudState() {
    if (!state.supabase?.enabled || !state.authToken || !state.authUser) return;
    try {
      const res = await fetch(apiUrl('/api/sync/state'), { headers: authHeaders() });
      if (!res.ok) return;
      const cloud = await res.json();
      if (!cloud.cloudEnabled) return;

      const byId = new Map();
      for (const s of cloud.sessions || []) {
        if (s?.id) byId.set(s.id, s);
      }
      for (const s of state.sessions || []) {
        if (s?.id && !byId.has(s.id)) byId.set(s.id, s);
      }
      state.sessions = [...byId.values()]
        .sort((a, b) => String(a.ts).localeCompare(String(b.ts)))
        .slice(-200);

      if (Array.isArray(cloud.sharedMemory) && cloud.sharedMemory.length > 0) {
        const merged = new Set([...(state.sharedMemory || []), ...cloud.sharedMemory]);
        state.sharedMemory = [...merged].slice(0, 12);
      }

      if (cloud.avatarMemories && typeof cloud.avatarMemories === 'object') {
        for (const [avId, notes] of Object.entries(cloud.avatarMemories)) {
          if (Array.isArray(notes) && notes.length > 0) {
            const existing = state.memories[avId] || [];
            state.memories[avId] = [...new Set([...existing, ...notes])].slice(0, 14);
          }
        }
      }

      persistAll();
      renderStreakPill();
      renderMemoryPanel();
      renderHome();
      if (state.settings.activeView === 'progress') renderProgressView();
      if (state.settings.activeView === 'profile') renderProfileView();
      await pushCloudState();
    } catch (err) {
      console.warn('Cloud pull skipped:', err);
    }
  }

  async function pushCloudState() {
    if (!state.supabase?.enabled || !state.authToken || !state.authUser) return;
    try {
      await fetch(apiUrl('/api/sync/state'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          sessions: state.sessions || [],
          sharedMemory: state.sharedMemory || [],
          avatarMemories: state.memories || {},
        }),
      });
    } catch (err) {
      console.warn('Cloud push failed:', err);
    }
  }

  async function checkServerHealth() {
    try {
      const res = await fetch(apiUrl('/api/health'), { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        state.serverAiConfigured = Boolean(data.aiConfigured);
        state.serverAiModel = data.model || 'gemini-3.5-flash-lite';
        state.supabase = data.supabase || { enabled: false };
        state.authUser = data.user || null;
        state.billing = data.billing || null;
        if (!state.authUser && state.authToken && state.supabase?.enabled) {
          state.authToken = '';
          try {
            localStorage.removeItem(STORAGE_KEYS.authToken);
          } catch {
            // ignore
          }
        }
        state.quota = data.quota || null;
        setTtsStatus('Voice Ready', 'ok');
        renderModeBadge();
        renderQuotaPill();
        renderCloudSyncPanel();
        if (state.authUser) {
          markOnboardingDoneFromAuth();
          state.learnerProfile = {
            ...DEFAULT_LEARNER_PROFILE,
            ...(state.learnerProfile || {}),
            welcomed: true,
            name: String(state.learnerProfile?.name || state.authUser.full_name || '').trim(),
            email: String(state.learnerProfile?.email || state.authUser.email || '').trim(),
          };
          persistAll();
          renderHome();
          if (state.settings.activeView === 'profile') {
            renderProfileView();
          }
          pullAndMergeCloudState();
        }
        return;
      }
    } catch {
      // fall through
    }
    state.serverAiConfigured = false;
    setTtsStatus('Offline Voice', 'warn');
    renderModeBadge();
    renderQuotaPill();
    renderCloudSyncPanel();
  }

  async function playNeuralTTS(text, voice, rate, options = {}) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return;

    const chosenVoice = resolveVoiceId(voice || state.settings.rewriteVoice || 'en-US-AvaMultilingualNeural');
    const chosenRate = Number(rate) || 1.0;
    const cacheKey = `${chosenVoice}|${chosenRate.toFixed(2)}|${cleanText}`;
    const showSpeaking = options.showPartnerSpeaking !== false && state.settings.activeView === 'roleplay';

    stopAllAudio();
    const reqId = ttsRequestSeq;

    try {
      let blobUrl = ttsBlobCache.get(cacheKey);
      if (!blobUrl) {
        if (!ttsAudioUnlocked) {
          unlockTtsAudio();
        }
        setTtsStatus('Generating Voice...', 'busy');
        if (showSpeaking) setPartnerSpeaking(true);
        const controller = new AbortController();
        activeTtsAbort = controller;
        const res = await fetch(apiUrl('/api/tts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText,
            voice: chosenVoice,
            rate: chosenRate,
          }),
          signal: controller.signal,
        });
        if (activeTtsAbort === controller) activeTtsAbort = null;
        if (reqId !== ttsRequestSeq) return;
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const blob = await res.blob();
        if (reqId !== ttsRequestSeq) return;
        if (!blob || blob.size === 0) {
          throw new Error('Empty audio response');
        }
        blobUrl = URL.createObjectURL(blob);
        if (ttsBlobCache.size > 40) {
          const oldestKey = ttsBlobCache.keys().next().value;
          const oldestUrl = ttsBlobCache.get(oldestKey);
          if (oldestUrl) URL.revokeObjectURL(oldestUrl);
          ttsBlobCache.delete(oldestKey);
        }
        ttsBlobCache.set(cacheKey, blobUrl);
      }

      if (reqId !== ttsRequestSeq) return;

      setTtsStatus(`Playing ${getVoiceLabel(chosenVoice)}`, 'busy');
      if (showSpeaking) setPartnerSpeaking(true);
      const audio = getOrCreateSharedAudio();
      audio.onended = null;
      audio.onerror = null;
      if (!audio.paused) audio.pause();
      audio.src = blobUrl;
      try {
        audio.currentTime = 0;
      } catch {
        // ignore
      }
      currentAudioEl = audio;
      audio.onended = () => {
        if (currentAudioEl === audio) currentAudioEl = null;
        if (reqId === ttsRequestSeq) {
          setPartnerSpeaking(false);
          setTtsStatus('Voice Ready', 'ok');
        }
      };
      audio.onerror = () => {
        if (currentAudioEl === audio) currentAudioEl = null;
        if (reqId === ttsRequestSeq) {
          setPartnerSpeaking(false);
          setTtsStatus('Audio Playback Error', 'warn');
        }
      };
      try {
        await audio.play();
        ttsAudioUnlocked = true;
      } catch (playErr) {
        if (reqId !== ttsRequestSeq) return;
        setPartnerSpeaking(false);
        if (playErr && playErr.name === 'NotAllowedError') {
          setTtsStatus('Tap Replay to play audio', 'warn');
          return;
        }
        throw playErr;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (reqId !== ttsRequestSeq) return;
      if (state.settings.practiceMode === 'free' && 'speechSynthesis' in window) {
        setTtsStatus('Device Voice', 'warn');
        const utter = new SpeechSynthesisUtterance(cleanText);
        utter.rate = chosenRate;
        utter.lang = chosenVoice.startsWith('en-GB')
          ? 'en-GB'
          : chosenVoice.startsWith('en-IN')
            ? 'en-IN'
            : 'en-US';
        activeSpeechUtterance = utter;
        if (showSpeaking) setPartnerSpeaking(true);
        utter.onstart = () => {
          if (reqId === ttsRequestSeq && showSpeaking) setPartnerSpeaking(true);
        };
        utter.onend = () => {
          if (activeSpeechUtterance === utter) activeSpeechUtterance = null;
          if (reqId === ttsRequestSeq) {
            setPartnerSpeaking(false);
            setTtsStatus('Voice Ready', 'ok');
          }
        };
        utter.onerror = () => {
          if (activeSpeechUtterance === utter) activeSpeechUtterance = null;
          if (reqId === ttsRequestSeq) {
            setPartnerSpeaking(false);
            setTtsStatus('Device Voice', 'warn');
          }
        };
        window.speechSynthesis.speak(utter);
      } else {
        setPartnerSpeaking(false);
        setTtsStatus('Voice unavailable — tap Replay', 'warn');
      }
      console.warn('Neural TTS error:', err.message);
    }
  }

  // =========================================================================
  // VIEW 1: 60-Second Magic
  // =========================================================================
  function renderTopicFilters() {
    const categories = ['All', 'Job Interviews', 'Workplace & Client Calls', 'IELTS / TOEFL Cue Cards', 'Everyday Opinions'];
    const wrap = $('topicCategoryFilters');
    wrap.innerHTML = '';

    for (const cat of categories) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill${state.topicCategory === cat ? ' active' : ''}`;
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        state.topicCategory = cat;
        state.filteredTopics = cat === 'All'
          ? [...IMPROMPTU_TOPICS]
          : IMPROMPTU_TOPICS.filter((t) => t.category === cat);
        state.topicIndex = 0;
        renderTopicFilters();
        renderActiveTopic();
      });
      wrap.appendChild(btn);
    }
  }

  function renderActiveTopic() {
    const list = state.filteredTopics;
    const topic = list[state.topicIndex % list.length] || IMPROMPTU_TOPICS[0];
    $('topicCategoryBadge').textContent = topic.category;
    $('topicCounterLabel').textContent = `${(state.topicIndex % list.length) + 1} / ${list.length}`;
    $('topicTitle').textContent = topic.title;
    $('topicPrompt').textContent = topic.prompt;
    $('topicCue').textContent = `Target Focus: ${topic.cue}`;
  }

  function updateTimerRing(secondsLeft) {
    const total = 60;
    const circumference = 377;
    const offset = circumference * (1 - secondsLeft / total);
    $('timerSecondsText').textContent = String(secondsLeft);
    $('timerProgressCircle').style.strokeDashoffset = String(offset);
    $('timerProgressCircle').style.stroke = secondsLeft <= 10 ? 'var(--danger)' : 'var(--primary)';
  }

  function resetImpromptuTimer() {
    if (impromptuActive) stopImpromptuRecording(false);
    impromptuSecondsLeft = 60;
    updateTimerRing(60);
    $('impromptuRecStatus').textContent = 'Captures your real voice audio + live transcript simultaneously.';
  }

  async function startImpromptuRecording() {
    if (impromptuActive) {
      stopImpromptuRecording(true);
      return;
    }

    impromptuActive = true;
    impromptuSecondsLeft = 60;
    impromptuStartTs = Date.now();
    impromptuFinalText = '';
    impromptuConfidences = [];
    impromptuChunks = [];
    impromptuAudioBlob = null;
    $('impromptuTranscriptInput').value = '';
    updateTimerRing(60);

    const labelSpan = $('impromptuRecordBtn')?.querySelector('span');
    if (labelSpan) labelSpan.textContent = 'Stop & Analyze';
    $('impromptuRecordBtn').classList.add('btn-recording');
    $('impromptuRecStatus').textContent = 'Recording voice + transcribing... speak naturally for up to 60 seconds.';

    // Start MediaRecorder for real voice playback + server audio evaluation
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
      try {
        impromptuStream = await navigator.mediaDevices.getUserMedia(micAudioConstraints);
        if (!impromptuActive) {
          stopMediaStream(impromptuStream);
          impromptuStream = null;
          return;
        }
        impromptuMediaRecorder = createSafeMediaRecorder(impromptuStream);
        impromptuMediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) impromptuChunks.push(e.data);
        };
        impromptuMediaRecorder.onstop = () => {
          if (impromptuChunks.length > 0) {
            const mime = impromptuMediaRecorder.mimeType || pickSupportedAudioMimeType() || 'audio/webm';
            const blob = new Blob(impromptuChunks, { type: mime });
            impromptuAudioBlob = blob;
            if (impromptuAudioUrl) URL.revokeObjectURL(impromptuAudioUrl);
            impromptuAudioUrl = URL.createObjectURL(blob);
            $('impromptuSelfAudio').src = impromptuAudioUrl;
            $('impromptuSelfAudioWrap').classList.remove('hidden');
          }
          stopMediaStream(impromptuStream);
          impromptuStream = null;
        };
        startRecorderSafe(impromptuMediaRecorder);
        if (impromptuWaveformStop) impromptuWaveformStop();
        impromptuWaveformStop = startWaveformMeter(impromptuStream, $('impromptuWaveform'));
      } catch {
        if (impromptuWaveformStop) impromptuWaveformStop();
        impromptuWaveformStop = startWaveformMeter(null, $('impromptuWaveform'));
        $('impromptuRecStatus').textContent = 'Voice recording active—speak clearly.';
      }
    } else {
      if (impromptuWaveformStop) impromptuWaveformStop();
      impromptuWaveformStop = startWaveformMeter(null, $('impromptuWaveform'));
    }

    // Start SpeechRecognition
    if (SpeechRecognitionCtor) {
      impromptuRecognition = new SpeechRecognitionCtor();
      impromptuRecognition.lang = 'en-IN';
      impromptuRecognition.continuous = true;
      impromptuRecognition.interimResults = true;
      impromptuRecognition.onresult = (event) => {
        let interim = '';
        let rebuiltFinal = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0]?.transcript || '';
          if (res.isFinal) {
            rebuiltFinal += (rebuiltFinal ? ' ' : '') + txt.trim();
            if (typeof res[0]?.confidence === 'number' && res[0].confidence > 0) {
              impromptuConfidences.push(res[0].confidence);
            }
          } else {
            interim += txt;
          }
        }
        impromptuFinalText = rebuiltFinal;
        $('impromptuTranscriptInput').value = [rebuiltFinal, interim.trim()].filter(Boolean).join(' ');
      };
      impromptuRecognition.onerror = (event) => {
        if (event && event.error && event.error !== 'no-speech' && event.error !== 'aborted') {
          $('impromptuRecStatus').textContent = 'Voice recording active — speak clearly into your microphone.';
        }
      };
      try {
        impromptuRecognition.start();
      } catch {
        // ignore
      }
    }

    impromptuTimerId = setInterval(() => {
      impromptuSecondsLeft -= 1;
      updateTimerRing(Math.max(0, impromptuSecondsLeft));
      if (impromptuSecondsLeft <= 0) {
        stopImpromptuRecording(true);
      }
    }, 1000);
  }

  async function stopImpromptuRecording(shouldAnalyze) {
    if (!impromptuActive) return;
    impromptuActive = false;

    if (impromptuWaveformStop) {
      impromptuWaveformStop();
      impromptuWaveformStop = null;
    }

    if (impromptuTimerId) {
      clearInterval(impromptuTimerId);
      impromptuTimerId = null;
    }

    if (impromptuRecognition) {
      try {
        impromptuRecognition.stop();
      } catch {
        // ignore
      }
      impromptuRecognition = null;
    }

    const recorderStopped = new Promise((resolve) => {
      if (impromptuMediaRecorder && impromptuMediaRecorder.state !== 'inactive') {
        const prevOnStop = impromptuMediaRecorder.onstop;
        impromptuMediaRecorder.onstop = (ev) => {
          if (typeof prevOnStop === 'function') prevOnStop(ev);
          resolve();
        };
        try {
          impromptuMediaRecorder.stop();
        } catch {
          resolve();
        }
      } else {
        resolve();
      }
    });

    const recSpan = $('impromptuRecordBtn')?.querySelector('span');
    if (recSpan) recSpan.textContent = 'Tap to Speak (60s)';
    $('impromptuRecordBtn').classList.remove('btn-recording');

    const elapsedSec = Math.max(2, (Date.now() - impromptuStartTs) / 1000);
    if (!shouldAnalyze) return;

    await Promise.race([recorderStopped, new Promise((r) => setTimeout(r, 700))]);
    await new Promise((r) => setTimeout(r, 250));

    const text = ($('impromptuTranscriptInput').value || impromptuFinalText || '').trim();
    const avgConf = impromptuConfidences.length > 0
      ? impromptuConfidences.reduce((a, b) => a + b, 0) / impromptuConfidences.length
      : null;
    const audioStats = $('impromptuWaveform')?._audioStats || null;

    await evaluateImpromptuResponse({
      text,
      audioBlob: impromptuAudioBlob,
      durationSec: elapsedSec,
      confidence: avgConf,
      audioStats,
    });
  }

  function countRealWordsClient(text) {
    return String(text || '')
      .trim()
      .split(/\s+/)
      .filter((w) => /[A-Za-z0-9']/.test(w)).length;
  }

  function showImpromptuError(message, onRetry) {
    $('impromptuErrorMsg').textContent = message;
    $('impromptuErrorBox')?.classList.remove('hidden');
    $('impromptuRecStatus').textContent = message;
    const retryBtn = $('impromptuRetryBtn');
    if (retryBtn) {
      retryBtn.onclick = () => {
        $('impromptuErrorBox')?.classList.add('hidden');
        if (typeof onRetry === 'function') onRetry();
      };
    }
  }

  async function evaluateImpromptuResponse({ text, audioBlob, durationSec, confidence, audioStats }) {
    $('impromptuErrorBox')?.classList.add('hidden');
    const cleanText = String(text || '').trim();
    const hasAudio = Boolean(audioBlob && audioBlob.size > 0);
    const micWasSilent = Boolean(audioStats && audioStats.peakLevel < 6 && audioStats.activeFrames < 4);

    if ((!cleanText && !hasAudio) || (micWasSilent && !cleanText)) {
      showImpromptuError(
        'No speech detected. Check your microphone and try speaking again.',
        () => startImpromptuRecording()
      );
      return;
    }

    if (cleanText && countRealWordsClient(cleanText) < 5) {
      showImpromptuError(
        "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
        () => startImpromptuRecording()
      );
      return;
    }

    if (!isServerAiActive()) {
      showImpromptuError(
        'Unable to analyze right now. Please tap to retry.',
        () => evaluateImpromptuResponse({ text: cleanText, audioBlob, durationSec, confidence, audioStats })
      );
      return;
    }

    const list = state.filteredTopics;
    const activeTopic = list[state.topicIndex % list.length] || IMPROMPTU_TOPICS[0];
    const startedAt = Date.now();
    const baseLabel = hasAudio ? 'Analyzing your voice & pacing' : 'Evaluating your response';
    $('impromptuRecStatus').textContent = `${baseLabel}... (0s)`;
    $('insightsEmptyState')?.classList.add('hidden');
    $('insightsContent')?.classList.add('hidden');
    $('insightsLoadingShimmer')?.classList.remove('hidden');
    const evalTick = setInterval(() => {
      const sec = Math.floor((Date.now() - startedAt) / 1000);
      $('impromptuRecStatus').textContent = `${baseLabel}... (${sec}s)`;
    }, 1000);
    try {
      const form = new FormData();
      form.append('topic', `${activeTopic.title}: ${activeTopic.prompt}`);
      if (cleanText) form.append('transcript', cleanText);
      if (durationSec) form.append('duration_sec', String(durationSec));
      form.append('memory_json', JSON.stringify(state.sharedMemory || []));
      form.append('learner_profile_json', JSON.stringify(state.learnerProfile || {}));
      if (hasAudio) {
        const ext = audioExtensionForMime(audioBlob.type);
        form.append('audio', audioBlob, `impromptu.${ext}`);
      }
      const res = await fetch(apiUrl('/api/evaluate'), {
        method: 'POST',
        headers: authHeaders(),
        body: form,
      });
      if (res.ok) {
        const data = await res.json();
        if (data.quota) {
          state.quota = data.quota;
          renderQuotaPill();
        }
        const analysis = data.analysis || {};
        const resolvedText = (analysis.transcript || cleanText).trim();
        if (countRealWordsClient(resolvedText) < 5) {
          showImpromptuError(
            "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
            () => startImpromptuRecording()
          );
          return;
        }
        if (resolvedText) {
          $('impromptuTranscriptInput').value = resolvedText;
          const box = $('impromptuTranscriptBox');
          if (box) box.classList.remove('hidden');
          state.lastSpokenText = resolvedText;
        }
        state.lastInsights = analysis;
        renderInsightsCard(analysis, resolvedText);
        recordPracticeSession({
          mode: 'impromptu',
          label: activeTopic.title,
          analysis,
        });
        const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);
        $('impromptuRecStatus').textContent = `Speech Report ready (${totalSec}s).`;
        return;
      }

      const errData = await res.json().catch(() => ({}));
      if (errData.error === 'no_speech') {
        showImpromptuError(
          'No speech detected. Check your microphone and try speaking again.',
          () => startImpromptuRecording()
        );
        return;
      }
      if (errData.error === 'too_short') {
        showImpromptuError(
          "We didn't catch enough speech to score. Please speak at least 1–2 full sentences.",
          () => startImpromptuRecording()
        );
        return;
      }
      if (errData.error === 'DAILY_QUOTA_EXCEEDED' || errData.quota) {
        if (errData.quota) {
          state.quota = errData.quota;
          renderQuotaPill();
        }
        showImpromptuError(
          errData.detail || 'Daily AI quota reached.',
          () => evaluateImpromptuResponse({ text: cleanText, audioBlob, durationSec, confidence, audioStats })
        );
        if (errData.error === 'DAILY_QUOTA_EXCEEDED' && state.quota?.tier !== 'pro') {
          openPaywallModal(errData.detail);
        }
        return;
      }

      showImpromptuError(
        'Unable to analyze right now. Please tap to retry.',
        () => evaluateImpromptuResponse({ text: cleanText, audioBlob, durationSec, confidence, audioStats })
      );
    } catch {
      showImpromptuError(
        'Unable to analyze right now. Please tap to retry.',
        () => evaluateImpromptuResponse({ text: cleanText, audioBlob, durationSec, confidence, audioStats })
      );
    } finally {
      clearInterval(evalTick);
      $('insightsLoadingShimmer')?.classList.add('hidden');
      if (!state.lastInsights) {
        $('insightsEmptyState')?.classList.remove('hidden');
      }
    }
  }

  function evaluateImpromptuText(text, durationSec, confidence) {
    const clean = String(text || '').trim();
    if (!clean) return;
    state.lastSpokenText = clean;

    const list = state.filteredTopics;
    const activeTopic = list[state.topicIndex % list.length] || IMPROMPTU_TOPICS[0];
    const sarah = state.avatars.find((a) => a.id === 'sarah-coach') || getActiveAvatar();
    const analysis = analyzeUserTurn(clean, sarah, {
      durationSec: durationSec || null,
      confidence,
      isImpromptu: true,
    });
    state.lastInsights = analysis;
    renderInsightsCard(analysis, clean);
    recordPracticeSession({
      mode: 'impromptu',
      label: activeTopic.title,
      analysis,
    });
  }

  function deriveObservedHabits(analysis) {
    if (Array.isArray(analysis.topHabits) && analysis.topHabits.length > 0) {
      return analysis.topHabits.slice(0, 3);
    }
    const habits = [];
    if (analysis.fillerCount > 0) {
      habits.push(`${analysis.fillerCount} spoken filler(s) detected—pause silently for 0.5s instead of filling gaps.`);
    } else {
      habits.push('Zero filler words detected in this turn.');
    }
    if (analysis.wpm) {
      if (analysis.wpm < 110) {
        habits.push(`Pacing at ${analysis.wpm} WPM is slightly slow—aim for 125–145 WPM.`);
      } else if (analysis.wpm > 165) {
        habits.push(`Pacing at ${analysis.wpm} WPM is fast—pause at clause boundaries for clarity.`);
      } else {
        habits.push(`Balanced speaking pace (${analysis.wpm} WPM).`);
      }
    }
    if (Array.isArray(analysis.corrections) && analysis.corrections.length > 0) {
      habits.push(`Primary fix area: ${analysis.corrections[0].category} (${analysis.corrections[0].issue})`);
    } else if (typeof analysis.lexicalDiversity === 'number') {
      habits.push(`Lexical variety scored ${analysis.lexicalDiversity}% across ${analysis.wordCount} words.`);
    }
    return habits.slice(0, 3);
  }

  function renderOnboardingBanner() {
    const banner = $('onboardingBanner');
    if (!banner) return;
    banner.classList.toggle('hidden', state.onboarding.status !== 'pending');
  }

  function startDiagnosticFlow() {
    state.onboarding = { ...DEFAULT_ONBOARDING, status: 'pending' };
    persistAll();
    renderOnboardingBanner();
    $('diagnosticPlanCard').classList.add('hidden');
    switchView('impromptu');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderDiagnosticPlan(analysis, originalText, habits) {
    const planCard = $('diagnosticPlanCard');
    if (!planCard || !analysis?.pillars) return;

    const pillarLabels = {
      fluency: 'Fluency & Pacing',
      pronunciation: 'Pronunciation & Clarity',
      grammar: 'Grammar Accuracy',
      vocabulary: 'Vocabulary & Naturalness',
    };
    const entries = Object.entries(analysis.pillars);
    entries.sort((a, b) => a[1] - b[1]);
    const [weakKey, weakScore] = entries[0] || ['fluency', 75];
    const weakLabel = pillarLabels[weakKey] || weakKey;

    if (state.onboarding.status === 'pending') {
      state.onboarding = {
        status: 'completed',
        baselineBand: analysis.band,
        weakPillar: weakKey,
        topHabits: habits,
        completedAt: new Date().toISOString(),
      };
      persistAll();
      renderOnboardingBanner();
    }

    $('diagSummaryText').textContent =
      `Starting Band ${analysis.band} (${analysis.scores?.overall ?? '--'}/100) · Priority focus: ${weakLabel} (${weakScore}/100).`;

    const primaryBtn = $('diagPrimaryActionBtn');
    const secondaryBtn = $('diagSecondaryActionBtn');

    if (weakKey === 'pronunciation') {
      primaryBtn.textContent = 'Drill Clarity in Accent Lab';
      primaryBtn.onclick = () => {
        if (originalText) $('drillIntendedInput').value = originalText;
        switchView('accent');
      };
      secondaryBtn.textContent = 'Practice with Sarah';
      secondaryBtn.onclick = () => {
        selectAvatar('sarah-coach', { silent: true });
        switchView('roleplay', { forceGreeting: true });
      };
    } else {
      const targetAvatarId = weakKey === 'vocabulary' ? 'alex-screener' : 'sarah-coach';
      const targetAv = state.avatars.find((a) => a.id === targetAvatarId) || state.avatars[0];
      primaryBtn.textContent = `Start ${targetAv.name} Roleplay`;
      primaryBtn.onclick = () => {
        const memNote = `Baseline Band ${analysis.band}; focus on ${weakLabel} (${weakScore}/100).`;
        const mem = state.memories[targetAv.id] || [];
        if (!mem.some((m) => m.includes('Baseline Band'))) {
          state.memories[targetAv.id] = [memNote, ...mem].slice(0, 14);
          persistAll();
        }
        selectAvatar(targetAv.id, { silent: true });
        switchView('roleplay', { forceGreeting: true });
      };
      secondaryBtn.textContent = 'Open Accent Lab';
      secondaryBtn.onclick = () => {
        if (originalText) $('drillIntendedInput').value = originalText;
        switchView('accent');
      };
    }

    planCard.classList.remove('hidden');
  }

  function renderInsightsCard(analysis, originalText) {
    $('insightsLoadingShimmer')?.classList.add('hidden');
    $('insightsEmptyState').classList.add('hidden');
    $('insightsContent').classList.remove('hidden');

    $('insightsBand').textContent = analysis.band;
    const arc = $('bandArcProgress');
    if (arc) {
      const bandNum = Number(analysis.band) || 6.0;
      const ratio = Math.max(0.08, Math.min(1, (bandNum - 3.5) / 5.5));
      arc.style.strokeDashoffset = (188.5 * (1 - ratio)).toFixed(1);
    }
    $('insightsOverall').textContent = `${analysis.scores.overall} / 100`;

    const metaRow = $('insightsMetaRow');
    metaRow.innerHTML = '';
    const badges = [
      `${analysis.wordCount} words`,
      `${analysis.fillerCount} filler${analysis.fillerCount === 1 ? '' : 's'}`,
      `Lexical variety ${analysis.lexicalDiversity}%`,
    ];
    if (analysis.wpm) badges.push(`${analysis.wpm} WPM`);
    for (const b of badges) {
      const span = document.createElement('span');
      span.className = 'stat-badge';
      span.textContent = b;
      metaRow.appendChild(span);
    }

    const pillars = [
      ['pillarFluencyVal', 'pillarFluencyBar', analysis.pillars.fluency],
      ['pillarPronVal', 'pillarPronBar', analysis.pillars.pronunciation],
      ['pillarGrammarVal', 'pillarGrammarBar', analysis.pillars.grammar],
      ['pillarVocabVal', 'pillarVocabBar', analysis.pillars.vocabulary],
    ];
    for (const [valId, barId, score] of pillars) {
      $(valId).textContent = `${score}/100`;
      $(barId).style.width = `${score}%`;
    }

    $('insightsVerdict').textContent = analysis.verdict;

    const rewriteText = analysis.naturalRewrite || originalText;
    if (analysis.naturalRewrite) {
      $('insightsRewriteBlock').classList.remove('hidden');
      $('insightsRewriteText').textContent = analysis.naturalRewrite;
    } else {
      $('insightsRewriteBlock').classList.add('hidden');
    }

    $('insightsHearRewriteBtn').onclick = () => {
      playNeuralTTS(rewriteText, state.settings.rewriteVoice, 1.0);
    };
    $('insightsSlowRewriteBtn').onclick = () => {
      playNeuralTTS(rewriteText, state.settings.rewriteVoice, 0.85);
    };

    prepareRetakeBlock(analysis, originalText, rewriteText);

    const habits = deriveObservedHabits(analysis);
    const habitsList = $('insightsHabitsList');
    if (habitsList) {
      habitsList.innerHTML = '';
      for (const h of habits) {
        const li = document.createElement('li');
        li.textContent = h;
        habitsList.appendChild(li);
      }
      $('insightsHabitsBlock').classList.toggle('hidden', habits.length === 0);
    }
    renderDiagnosticPlan(analysis, originalText, habits);

    const corrList = $('insightsCorrectionsList');
    corrList.innerHTML = '';
    if (!analysis.corrections || analysis.corrections.length === 0) {
      const clean = document.createElement('div');
      clean.className = 'pron-note-card';
      clean.textContent = 'Zero grammar, article, filler, or literal Indian-English phrasing slips detected.';
      corrList.appendChild(clean);
    } else {
      for (const c of analysis.corrections) {
        corrList.appendChild(buildCorrectionElement(c));
      }
    }
  }

  function buildCorrectionElement(c) {
    const card = document.createElement('div');
    card.className = 'correction-item';

    const cat = document.createElement('div');
    cat.className = 'correction-cat';
    cat.textContent = c.category;

    const diff = document.createElement('div');
    diff.className = 'correction-diff';
    if (c.original) {
      const orig = document.createElement('span');
      orig.className = 'diff-orig';
      orig.textContent = c.original;
      diff.appendChild(orig);
    }
    const arrow = document.createElement('span');
    arrow.textContent = '→';
    diff.appendChild(arrow);
    const fix = document.createElement('span');
    fix.className = 'diff-fix';
    fix.textContent = c.suggestion;
    diff.appendChild(fix);

    const why = document.createElement('p');
    why.className = 'correction-why';
    why.textContent = c.issue;

    card.appendChild(cat);
    card.appendChild(diff);
    card.appendChild(why);
    return card;
  }

  // =========================================================================
  // VIEW 2: Roleplay Partners
  // =========================================================================
  function renderModeBadge() {
    const serverOn = isServerAiActive();
    const dot = $('modeStatusDot');
    const txt = $('modeBadgeText');
    const btn = $('modeBadgeBtn');
    const coachTag = $('coachModeTag');
    const statusEl = $('serverAiStatusText');

    if (dot) dot.classList.toggle('gemini', serverOn);
    if (txt) txt.textContent = 'Verbo AI';
    if (btn) btn.title = 'Verbo AI Speech Coach';
    if (coachTag) coachTag.textContent = 'Verbo AI Coach';

    if (statusEl) {
      statusEl.textContent = serverOn
        ? 'Verbo AI Voice Coach is active and ready.'
        : 'Offline Voice Coach ready.';
    }
  }

  function renderAvatarPortrait(el, av) {
    if (!el || !av) return;
    const bg = av.accentColor || '#0d9488';
    const palettes = {
      'sarah-coach': { skin: '#f5d0b5', hair: '#27201e', shirt: '#0f766e', hairBack: '<path d="M9 17c0-6 4-10 11-10s11 4 11 10v10H9V17Z" fill="#27201e"/>' },
      'alex-screener': { skin: '#e9c2a6', hair: '#1e293b', shirt: '#115e59', hairBack: '' },
      'emily-client': { skin: '#fae0cb', hair: '#7c2d12', shirt: '#0d9488', hairBack: '<path d="M10 16c0-5.5 4-9.5 10-9.5s10 4 10 9.5v8H10v-8Z" fill="#7c2d12"/>' },
      'dr-mehta': { skin: '#d7a27d', hair: '#18181b', shirt: '#0f766e', hairBack: '<path d="M10 16c0-5.5 4-9 10-9s10 3.5 10 9v9H10v-9Z" fill="#18181b"/>' },
      'rohan-partner': { skin: '#cfa07a', hair: '#111827', shirt: '#c2410c', hairBack: '' },
    };
    const p = palettes[av.id] || { skin: '#eccbb2', hair: '#1f2937', shirt: '#0f766e', hairBack: '' };
    el.style.background = 'var(--bg-surface)';
    el.innerHTML =
      `<svg viewBox="0 0 40 40" aria-hidden="true">` +
      `<rect width="40" height="40" fill="${bg}" fill-opacity="0.16"/>` +
      `${p.hairBack}` +
      `<path d="M7 40c1-7.5 6-11 13-11s12 3.5 13 11H7Z" fill="${p.shirt}"/>` +
      `<circle cx="20" cy="17" r="7" fill="${p.skin}"/>` +
      `<path d="M13 16c.5-4.5 3.5-7 7-7s6.5 2.5 7 7c-1.5-2-4-3-7-3s-5.5 1-7 3Z" fill="${p.hair}"/>` +
      `</svg>`;
  }

  function getVoiceAccentCode(voiceId) {
    const v = String(voiceId || '');
    if (v.startsWith('en-GB')) return 'UK';
    if (v.startsWith('en-IN')) return 'IN';
    return 'US';
  }

  function renderAvatarList() {
    const container = $('avatarList');
    container.innerHTML = '';

    for (const av of state.avatars) {
      const isActive = av.id === state.activeAvatarId;
      const card = document.createElement('div');
      card.className = `avatar-card${isActive ? ' active' : ''}`;
      card.setAttribute('role', 'button');
      card.tabIndex = 0;

      const badge = document.createElement('div');
      badge.className = 'avatar-badge';
      renderAvatarPortrait(badge, av);

      const info = document.createElement('div');
      info.className = 'avatar-card-info';
      const nameRow = document.createElement('div');
      nameRow.className = 'avatar-card-name-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'avatar-card-name';
      nameEl.textContent = av.name;
      nameRow.appendChild(nameEl);

      const accentTag = document.createElement('span');
      accentTag.className = 'partner-accent-tag';
      accentTag.textContent = getVoiceAccentCode(av.voice);
      nameRow.appendChild(accentTag);

      if (isActive) {
        const activePill = document.createElement('span');
        activePill.className = 'partner-active-pill';
        activePill.textContent = 'Active';
        nameRow.appendChild(activePill);
      }

      const roleEl = document.createElement('div');
      roleEl.className = 'avatar-card-role';
      roleEl.textContent = av.role || av.subtitle || 'Speaking Partner';
      info.appendChild(nameRow);
      info.appendChild(roleEl);

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-xs';
      editBtn.title = `Edit ${av.name}`;
      editBtn.setAttribute('aria-label', `Edit ${av.name}`);
      editBtn.innerHTML =
        '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openAvatarModal(av);
      });

      card.appendChild(badge);
      card.appendChild(info);
      card.appendChild(editBtn);

      card.addEventListener('click', () => selectAvatar(av.id));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectAvatar(av.id);
        }
      });

      container.appendChild(card);
    }
  }

  function renderActiveBanner() {
    const av = getActiveAvatar();
    const badge = $('activeAvatarBadge');
    renderAvatarPortrait(badge, av);

    $('activeAvatarTitle').textContent = `${av.name} • ${av.role}`;
    $('activeAvatarSubtitle').textContent = av.subtitle || av.personalityTraits || '';

    const chips = $('activeSlidersSummary');
    chips.innerHTML = '';
    const items = [
      `Voice: ${getVoiceLabel(av.voice)}`,
      `Formality: ${describeSlider('formality', av.sliders.formality)}`,
      `Directness: ${describeSlider('directness', av.sliders.directness)}`,
      `Speed: ${describeSlider('speakingSpeed', av.sliders.speakingSpeed)}`,
    ];
    for (const label of items) {
      const chip = document.createElement('span');
      chip.className = 'slider-chip';
      chip.textContent = label;
      chips.appendChild(chip);
    }

    $('autoSpeakCheckbox').checked = Boolean(state.settings.autoSpeak);
    $('listeningModeCheckbox').checked = Boolean(state.settings.listeningMode);
    $('activeAvatarOnlineWrap')?.classList.toggle('is-speaking', isPartnerSpeaking);
    $('partnerSpeakingBadge')?.classList.toggle('hidden', !isPartnerSpeaking);
  }

  function renderMemoryPanel() {
    const av = getActiveAvatar();
    $('memoryAvatarName').textContent = av.name;
    $('memoryTextarea').value = (state.memories[av.id] || []).join('\n');
  }

  function startQuickCustomScenario() {
    const input = $('customScenarioInput');
    const scenario = String(input?.value || '').trim();
    if (!scenario) {
      input?.focus();
      return;
    }
    const id = `scenario-${Date.now()}`;
    const shortTitle = scenario.length > 34 ? `${scenario.slice(0, 34)}...` : scenario;
    const newAv = {
      id,
      name: 'Scenario Coach',
      role: shortTitle,
      subtitle: 'Custom real-world practice scenario',
      badge: 'SC',
      accentColor: '#ff6b4a',
      voice: state.settings.rewriteVoice || 'en-US-AvaNeural',
      isStarter: false,
      scenarioPrompt: `Roleplay this exact scenario with the user: ${scenario}. Stay in character, ask realistic follow-up questions, and give direct speaking feedback.`,
      personalityTraits: 'Realistic, focused, practical, encouraging.',
      sliders: { formality: 65, directness: 75, correctionIntensity: 75, speakingSpeed: 1.0 },
      openingLine: `Let's practice "${scenario}". Start with your opening line whenever you're ready!`,
      quickPrompts: [
        'Give me a 30-second opening',
        'Ask me a tough follow-up question',
      ],
      initialMemory: [`Practicing custom scenario: ${scenario}`],
    };
    state.avatars.unshift(newAv);
    state.activeAvatarId = id;
    state.conversations[id] = [makeAssistantMessage(newAv.openingLine)];
    state.memories[id] = [...newAv.initialMemory];
    if (input) input.value = '';
    persistAll();
    renderRoleplayAll();
    switchRoleplayPane('chat');
    speakPartnerOpeningGreeting(newAv, { force: true });
  }

  function renderQuickPrompts() {
    const av = getActiveAvatar();
    const bar = $('quickPromptsBar');
    bar.innerHTML = '';

    const isBeginner = String(state.learnerProfile?.level || '').startsWith('Beginner');
    if (isBeginner) {
      const starters = [
        'In my opinion, ...',
        'I handled this by ...',
        'One challenge I faced was ...',
      ];
      for (const s of starters) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'prompt-chip hint-chip';
        btn.textContent = s;
        btn.addEventListener('click', () => {
          $('interimSpeechBar')?.classList.remove('hidden');
          $('interimSpeechText').textContent = `Starter cue: "${s}" — tap Speak and say it aloud.`;
          $('micBtn')?.focus();
        });
        bar.appendChild(btn);
      }
    }

    const prompts = av.quickPrompts && av.quickPrompts.length > 0
      ? av.quickPrompts
      : ['Introduce myself concisely in 45 seconds', 'Ask a clarifying follow-up question'];

    for (const p of prompts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'prompt-chip';
      btn.textContent = p;
      btn.addEventListener('click', () => {
        $('interimSpeechBar')?.classList.remove('hidden');
        $('interimSpeechText').textContent = `Speaking prompt: "${p}" — tap Speak to answer.`;
        $('micBtn')?.focus();
      });
      bar.appendChild(btn);
    }
  }

  function renderTranscript() {
    const av = getActiveAvatar();
    const list = state.conversations[av.id] || [];
    const container = $('chatTranscript');
    container.innerHTML = '';

    for (const msg of list) {
      const row = document.createElement('div');
      row.className = `msg-row ${msg.role}`;

      const meta = document.createElement('div');
      meta.className = 'msg-meta';

      const who = document.createElement('span');
      const userLabel = displayLearnerName();
      who.textContent = msg.role === 'user' ? (userLabel === 'You' ? 'You' : `${userLabel} (You)`) : av.name;
      meta.appendChild(who);

      const time = document.createElement('span');
      time.textContent = formatTime(msg.timestamp);
      meta.appendChild(time);

      if (msg.role === 'user' && msg.pendingEval) {
        const pill = document.createElement('span');
        pill.className = 'score-pill mid';
        pill.textContent = 'Analyzing...';
        meta.appendChild(pill);
      } else if (msg.role === 'user' && msg.analysis?.band) {
        const overall = msg.analysis.scores.overall;
        const pill = document.createElement('span');
        pill.className = `score-pill ${overall >= 80 ? 'good' : overall >= 66 ? 'mid' : 'low'}`;
        pill.textContent = `Band ${msg.analysis.band}`;
        meta.appendChild(pill);
      }

      row.appendChild(meta);

      // Listening Practice Mode hides unread assistant text until revealed or user replies
      const isMasked = msg.role === 'assistant' && state.settings.listeningMode && msg.revealed === false;
      if (isMasked) {
        const maskedBox = document.createElement('div');
        maskedBox.className = 'msg-masked';
        const label = document.createElement('span');
        label.textContent = 'Listening Mode: Listen first, then reply or reveal text.';
        const revealBtn = document.createElement('button');
        revealBtn.type = 'button';
        revealBtn.className = 'btn btn-secondary btn-xs';
        revealBtn.textContent = 'Reveal Text';
        revealBtn.addEventListener('click', () => {
          msg.revealed = true;
          persistAll();
          renderTranscript();
        });
        const replayBtn = document.createElement('button');
        replayBtn.type = 'button';
        replayBtn.className = 'msg-action-pill';
        replayBtn.textContent = '▶ Replay';
        replayBtn.addEventListener('click', () => playNeuralTTS(msg.text, av.voice, av.sliders.speakingSpeed));
        maskedBox.appendChild(label);
        maskedBox.appendChild(replayBtn);
        maskedBox.appendChild(revealBtn);
        row.appendChild(maskedBox);
      } else {
        const bubble = document.createElement('div');
        bubble.className = 'msg-bubble';
        const textNode = document.createElement('div');
        textNode.textContent = msg.text;
        bubble.appendChild(textNode);

        if (msg.role === 'assistant') {
          const actions = document.createElement('div');
          actions.className = 'msg-bubble-actions';

          const speakBtn = document.createElement('button');
          speakBtn.type = 'button';
          speakBtn.className = 'msg-action-pill';
          speakBtn.textContent = '▶ Replay';
          speakBtn.addEventListener('click', () => playNeuralTTS(msg.text, av.voice, av.sliders.speakingSpeed));

          const slowBtn = document.createElement('button');
          slowBtn.type = 'button';
          slowBtn.className = 'msg-action-pill';
          slowBtn.textContent = '0.85x Slow';
          slowBtn.addEventListener('click', () => playNeuralTTS(msg.text, av.voice, 0.85));

          actions.appendChild(speakBtn);
          actions.appendChild(slowBtn);
          bubble.appendChild(actions);
        }

        row.appendChild(bubble);
      }

      container.appendChild(row);
    }

    container.scrollTop = container.scrollHeight;
  }

  function renderCoachPanel() {
    const av = getActiveAvatar();
    const msgs = state.conversations[av.id] || [];
    const lastUserMsg = [...msgs].reverse().find((m) => m.role === 'user' && m.analysis);

    if (!lastUserMsg) {
      $('coachEmptyState').classList.remove('hidden');
      $('coachContent').classList.add('hidden');
      return;
    }

    $('coachEmptyState').classList.add('hidden');
    $('coachContent').classList.remove('hidden');

    const a = lastUserMsg.analysis;
    $('scoreBand').textContent = a.band || '--';
    $('scoreClarity').textContent = `${a.pillars?.fluency ?? a.scores.clarity}`;
    $('scoreGrammar').textContent = `${a.pillars?.grammar ?? a.scores.grammar}`;
    $('scoreNatural').textContent = `${a.pillars?.vocabulary ?? a.scores.naturalness}`;

    const statsRow = $('turnStatsRow');
    statsRow.innerHTML = '';
    const stats = [
      `${a.wordCount} words`,
      `${a.fillerCount} filler${a.fillerCount === 1 ? '' : 's'}`,
    ];
    if (a.wpm) stats.push(`~${a.wpm} WPM`);
    if (lastUserMsg.voiceMeta?.confidencePct) {
      stats.push(`Mic confidence ${lastUserMsg.voiceMeta.confidencePct}%`);
    }
    for (const s of stats) {
      const badge = document.createElement('span');
      badge.className = 'stat-badge';
      badge.textContent = s;
      statsRow.appendChild(badge);
    }

    $('coachVerdict').textContent = a.verdict || '';

    if (a.naturalRewrite) {
      $('rewriteBlock').classList.remove('hidden');
      $('naturalRewriteText').textContent = a.naturalRewrite;
    } else {
      $('rewriteBlock').classList.add('hidden');
    }

    const corrList = $('correctionsList');
    corrList.innerHTML = '';
    if (!a.corrections || a.corrections.length === 0) {
      const clean = document.createElement('div');
      clean.className = 'pron-note-card';
      clean.textContent = 'Clean turn—no grammar, article, filler, or Indian-English phrasing slips flagged.';
      corrList.appendChild(clean);
    } else {
      for (const c of a.corrections) {
        corrList.appendChild(buildCorrectionElement(c));
      }
    }

    const pron = analyzePronunciation(
      lastUserMsg.text,
      lastUserMsg.voiceMeta?.heard || lastUserMsg.text,
      lastUserMsg.voiceMeta?.confidence
    );
    const pronContainer = $('coachPronunciationNotes');
    pronContainer.innerHTML = '';
    for (const tip of pron.tips) {
      const box = document.createElement('div');
      box.className = 'pron-note-card';
      box.innerHTML = `<strong>${escapeHtml(tip.focus)}:</strong> ${escapeHtml(tip.detail)}`;
      pronContainer.appendChild(box);
    }
  }

  function switchRoleplayPane(paneName) {
    state.mobileRoleplayPane = paneName || 'chat';
    document.querySelectorAll('#mobileRoleplayTabs .mobile-subtab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pane === state.mobileRoleplayPane);
    });
    document.querySelectorAll('#viewRoleplay .workspace > [data-pane]').forEach((el) => {
      el.classList.toggle('mobile-pane-active', el.dataset.pane === state.mobileRoleplayPane);
    });
    if (state.mobileRoleplayPane === 'coach') {
      const dot = $('mobileCoachDot');
      if (dot) dot.classList.add('hidden');
    }
  }

  function selectAvatar(avatarId, options = {}) {
    const prevAvatarId = state.activeAvatarId;
    state.activeAvatarId = avatarId;
    persistAll();
    stopAllAudio();
    renderRoleplayAll();
    switchRoleplayPane('chat');
    if (!options.silent && prevAvatarId !== avatarId) {
      speakPartnerOpeningGreeting(getActiveAvatar(), { force: true });
    }
  }

  async function toggleChatListening() {
    if (!hasMicCapture && !SpeechRecognitionCtor) return;

    if (chatListening) {
      chatListening = false;
      $('micBtn').classList.remove('listening');
      $('micBtnLabel').textContent = 'Speak';
      $('interimSpeechBar').classList.add('hidden');

      if (chatRecognition) {
        try {
          chatRecognition.stop();
        } catch {
          // ignore
        }
        chatRecognition = null;
      }

      if (chatWaveformStop) {
        chatWaveformStop();
        chatWaveformStop = null;
      }

      const durationSec = Math.max(0.5, (Date.now() - chatSpeechStart) / 1000);
      const recorderStopped = new Promise((resolve) => {
        if (chatMediaRecorder && chatMediaRecorder.state !== 'inactive') {
          const prevStop = chatMediaRecorder.onstop;
          chatMediaRecorder.onstop = (ev) => {
            if (typeof prevStop === 'function') prevStop(ev);
            resolve();
          };
          try {
            chatMediaRecorder.stop();
          } catch {
            resolve();
          }
        } else {
          resolve();
        }
      });

      await Promise.race([recorderStopped, new Promise((r) => setTimeout(r, 600))]);
      const clean = chatTranscriptBuffer.trim();
      const input = $('userInput');
      if (clean) {
        input.value = input.value.trim() ? `${input.value.trim()} ${clean}` : clean;
        state.lastSpokenText = input.value;
      } else if (state.pendingChatAudioBlob) {
        input.placeholder = 'Voice clip recorded — click Send to transcribe & evaluate.';
      }
      state.pendingChatDurationSec = durationSec;
      state.lastVoiceMeta = {
        heard: clean,
        confidence: chatBestConfidence,
        confidencePct: chatBestConfidence ? Math.round(chatBestConfidence * 100) : null,
        durationSec,
      };
      input.focus();
      return;
    }

    chatListening = true;
    chatSpeechStart = Date.now();
    chatTranscriptBuffer = '';
    chatBestConfidence = null;
    chatChunks = [];
    state.pendingChatAudioBlob = null;
    state.pendingChatDurationSec = null;

    $('micBtn').classList.add('listening');
    $('micBtnLabel').textContent = 'Stop';
    $('interimSpeechBar').classList.remove('hidden');
    $('interimSpeechText').textContent = 'Listening... speak naturally';

    if (hasMicCapture) {
      try {
        chatStream = await navigator.mediaDevices.getUserMedia(micAudioConstraints);
        if (!chatListening) {
          stopMediaStream(chatStream);
          chatStream = null;
          return;
        }
        chatMediaRecorder = createSafeMediaRecorder(chatStream);
        chatMediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chatChunks.push(e.data);
        };
        chatMediaRecorder.onstop = () => {
          if (chatChunks.length > 0) {
            const mime = chatMediaRecorder.mimeType || pickSupportedAudioMimeType() || 'audio/webm';
            state.pendingChatAudioBlob = new Blob(chatChunks, { type: mime });
          }
          stopMediaStream(chatStream);
          chatStream = null;
        };
        startRecorderSafe(chatMediaRecorder);
        if (chatWaveformStop) chatWaveformStop();
        chatWaveformStop = startWaveformMeter(chatStream, $('chatWaveform'));
      } catch (err) {
        if (chatWaveformStop) chatWaveformStop();
        chatWaveformStop = startWaveformMeter(null, $('chatWaveform'));
        $('speechSupportNotice').textContent =
          err && err.name === 'NotAllowedError'
            ? 'Microphone permission denied. Allow mic access in browser settings.'
            : 'Mic audio recording unavailable—using voice recognition.';
        $('speechSupportNotice').classList.remove('hidden');
      }
    } else {
      if (chatWaveformStop) chatWaveformStop();
      chatWaveformStop = startWaveformMeter(null, $('chatWaveform'));
    }

    if (SpeechRecognitionCtor) {
      chatRecognition = new SpeechRecognitionCtor();
      chatRecognition.lang = 'en-IN';
      chatRecognition.interimResults = true;
      chatRecognition.continuous = true;

      chatRecognition.onresult = (event) => {
        let interim = '';
        let rebuilt = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0]?.transcript || '';
          if (res.isFinal) {
            rebuilt += (rebuilt ? ' ' : '') + txt.trim();
            if (typeof res[0]?.confidence === 'number') chatBestConfidence = res[0].confidence;
          } else {
            interim += txt;
          }
        }
        chatTranscriptBuffer = rebuilt;
        $('interimSpeechText').textContent = rebuilt || interim || 'Listening...';
      };

      chatRecognition.onerror = (event) => {
        if (event && event.error && event.error !== 'no-speech' && event.error !== 'aborted') {
          $('speechSupportNotice').textContent =
            event.error === 'not-allowed'
              ? 'Microphone permission denied. Allow mic access in browser settings.'
              : `Speech recognition notice: ${event.error}`;
          $('speechSupportNotice').classList.remove('hidden');
        }
      };

      try {
        chatRecognition.start();
      } catch {
        // ignore
      }
    }
  }

  async function handleSend() {
    if (state.isSending) return;
    const inputEl = $('userInput');
    const text = inputEl.value.trim();
    const audioBlob = state.pendingChatAudioBlob;
    const audioDuration = state.pendingChatDurationSec;
    const hasAudio = Boolean(audioBlob && audioBlob.size > 0);
    if (!text && !hasAudio) return;

    if (state.settings.autoSpeak || state.settings.listeningMode) {
      unlockTtsAudio();
    }

    const av = getActiveAvatar();
    const history = state.conversations[av.id] || [];
    const memoryNotes = state.memories[av.id] || [];
    const voiceMeta = state.lastVoiceMeta;
    state.lastVoiceMeta = null;
    state.pendingChatAudioBlob = null;
    state.pendingChatDurationSec = null;
    inputEl.placeholder = 'Tap Speak to record your spoken reply...';

    // Reveal previous masked listening-mode messages once user replies
    for (const m of history) {
      if (m.role === 'assistant') m.revealed = true;
    }

    const useServerAi = isServerAiActive();
    inputEl.value = '';
    state.isSending = true;
    $('sendBtn').disabled = true;
    $('sendBtn').textContent = useServerAi ? '... 0s' : '...';

    const displayText = text || 'Voice turn (transcribing...)';
    if (text) state.lastSpokenText = text;

    const localAnalysis = analyzeUserTurn(text || '(voice turn)', av, voiceMeta);
    const userMsg = {
      id: `msg-${Date.now()}`,
      role: 'user',
      text: displayText,
      timestamp: new Date().toISOString(),
      pendingEval: useServerAi,
      analysis: useServerAi ? null : localAnalysis,
      voiceMeta,
    };

    history.push(userMsg);
    state.conversations[av.id] = history;
    renderTranscript();
    renderCoachPanel();

    let replyText = '';
    let finalAnalysis = localAnalysis;

    if (useServerAi) {
      const startedAt = Date.now();
      $('coachModeTag').textContent = 'Analyzing (0s)...';
      const roleplayTick = setInterval(() => {
        const sec = Math.floor((Date.now() - startedAt) / 1000);
        $('sendBtn').textContent = `... ${sec}s`;
        $('coachModeTag').textContent = `Analyzing (${sec}s)...`;
      }, 1000);
      try {
        const form = new FormData();
        form.append('avatar_json', JSON.stringify(av));
        form.append('history_json', JSON.stringify(history.slice(0, -1).slice(-8)));
        form.append('memory_json', JSON.stringify(getCombinedMemoryNotes(av.id)));
        form.append('learner_profile_json', JSON.stringify(state.learnerProfile || {}));
        if (text) form.append('user_text', text);
        if (audioDuration || voiceMeta?.durationSec) {
          form.append('duration_sec', String(audioDuration || voiceMeta.durationSec));
        }
        if (hasAudio) {
          const ext = audioExtensionForMime(audioBlob.type);
          form.append('audio', audioBlob, `turn.${ext}`);
        }

        const res = await fetch(apiUrl('/api/roleplay'), {
          method: 'POST',
          headers: authHeaders(),
          body: form,
        });
        if (!res.ok) {
          let detail = `HTTP ${res.status}`;
          try {
            const errBody = await res.json();
            if (errBody.quota) {
              state.quota = errBody.quota;
              renderQuotaPill();
            }
            detail = errBody.detail || errBody.error || detail;
          } catch {
            // ignore
          }
          throw new Error(detail);
        }
        const data = await res.json();
        if (data.quota) {
          state.quota = data.quota;
          renderQuotaPill();
        }
        replyText = data.reply;
        finalAnalysis = {
          ...data.analysis,
          wpm: data.analysis?.wpm || localAnalysis.wpm,
        };
        if (finalAnalysis.transcript) {
          userMsg.text = finalAnalysis.transcript;
          state.lastSpokenText = finalAnalysis.transcript;
        }
        userMsg.pendingEval = false;
        userMsg.analysis = finalAnalysis;
      } catch (err) {
        const fallbackBase = text || '(voice note recorded)';
        userMsg.text = fallbackBase;
        userMsg.pendingEval = false;
        userMsg.analysis = localAnalysis;
        replyText = generateLocalReply(fallbackBase, av, history, localAnalysis);
      } finally {
        clearInterval(roleplayTick);
        renderModeBadge();
      }
    } else {
      const resolvedText = text || '(voice note recorded)';
      userMsg.text = resolvedText;
      replyText = generateLocalReply(resolvedText, av, history, localAnalysis);
    }

    const assistantMsg = makeAssistantMessage(replyText);
    history.push(assistantMsg);
    state.conversations[av.id] = history;

    if (state.settings.autoMemory) {
      let updatedMem = extractMemoryNotes(userMsg.text, finalAnalysis, memoryNotes);
      if (Array.isArray(finalAnalysis.memoryUpdates) && finalAnalysis.memoryUpdates.length > 0) {
        const seen = new Set(updatedMem.map((m) => m.toLowerCase()));
        for (const u of finalAnalysis.memoryUpdates) {
          if (u && !seen.has(u.toLowerCase())) {
            updatedMem.push(u);
            seen.add(u.toLowerCase());
          }
        }
      }
      state.memories[av.id] = updatedMem.slice(0, 14);
    }

    persistAll();
    renderTranscript();
    renderCoachPanel();
    renderMemoryPanel();
    recordPracticeSession({
      mode: 'roleplay',
      label: av.name,
      analysis: finalAnalysis,
    });

    if (state.mobileRoleplayPane !== 'coach') {
      const dot = $('mobileCoachDot');
      if (dot) dot.classList.remove('hidden');
    }

    if (state.settings.autoSpeak || state.settings.listeningMode) {
      playNeuralTTS(replyText, av.voice, av.sliders.speakingSpeed);
    }

    state.isSending = false;
    $('sendBtn').disabled = false;
    $('sendBtn').textContent = 'Send';
    inputEl.focus();
  }

  function renderRoleplayAll() {
    renderModeBadge();
    renderAvatarList();
    renderActiveBanner();
    renderMemoryPanel();
    renderQuickPrompts();
    renderTranscript();
    renderCoachPanel();
  }

  // =========================================================================
  // VIEW 3: Accent & Clarity Lab
  // =========================================================================
  function initAccentLab() {
    const presetSel = $('drillPresetSelect');
    presetSel.innerHTML = '';
    for (const d of PRONUNCIATION_DRILLS) {
      const opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = d.category;
      presetSel.appendChild(opt);
    }

    const voiceSel = $('labVoiceSelect');
    voiceSel.innerHTML = '';
    for (const v of NEURAL_VOICES) {
      const opt = document.createElement('option');
      opt.value = v.id;
      opt.textContent = v.label;
      voiceSel.appendChild(opt);
    }

    loadDrillPreset(PRONUNCIATION_DRILLS[0].id);
  }

  function loadDrillPreset(drillId) {
    const drill = PRONUNCIATION_DRILLS.find((d) => d.id === drillId) || PRONUNCIATION_DRILLS[0];
    $('drillIntendedInput').value = drill.phrase;
    $('drillHeardBox').textContent = 'Click "Record & Compare" to record your voice and inspect word-by-word clarity.';
    $('drillMetricsBadge').textContent = 'Ready';
    $('drillAlignmentChips').innerHTML = '';
    $('drillTipsList').innerHTML = `<div class="drill-tip-item"><strong>${escapeHtml(drill.category)}:</strong> ${escapeHtml(drill.tip)}</div>`;
  }

  async function toggleLabRecording() {
    if (labActive) {
      stopLabRecording();
      return;
    }

    labActive = true;
    labFinalText = '';
    labConfidence = null;
    labChunks = [];
    labAudioBlob = null;
    const drillSpan = $('speakDrillBtn')?.querySelector('span');
    if (drillSpan) drillSpan.textContent = 'Stop & Score';
    $('speakDrillBtn').classList.add('btn-recording');
    $('labRecStatus').textContent = 'Recording your voice... read the target phrase aloud clearly.';

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
      try {
        labStream = await navigator.mediaDevices.getUserMedia(micAudioConstraints);
        if (!labActive) {
          stopMediaStream(labStream);
          labStream = null;
          return;
        }
        labMediaRecorder = createSafeMediaRecorder(labStream);
        labMediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) labChunks.push(e.data);
        };
        labMediaRecorder.onstop = () => {
          if (labChunks.length > 0) {
            const mime = labMediaRecorder.mimeType || pickSupportedAudioMimeType() || 'audio/webm';
            const blob = new Blob(labChunks, { type: mime });
            labAudioBlob = blob;
            if (labAudioUrl) URL.revokeObjectURL(labAudioUrl);
            labAudioUrl = URL.createObjectURL(blob);
            $('labSelfAudio').src = labAudioUrl;
            $('labSelfAudioWrap').classList.remove('hidden');
          }
          stopMediaStream(labStream);
          labStream = null;
        };
        startRecorderSafe(labMediaRecorder);
      } catch {
        $('labRecStatus').textContent = 'Mic recording permission unavailable—running speech recognition only.';
      }
    }

    if (SpeechRecognitionCtor) {
      labRecognition = new SpeechRecognitionCtor();
      labRecognition.lang = 'en-IN';
      labRecognition.interimResults = true;
      labRecognition.continuous = true;
      labRecognition.onresult = (event) => {
        let built = '';
        let interim = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0]?.transcript || '';
          if (res.isFinal) {
            built += (built ? ' ' : '') + txt.trim();
            if (typeof res[0]?.confidence === 'number' && res[0].confidence > 0) {
              labConfidence = res[0].confidence;
            }
          } else {
            interim += txt;
          }
        }
        labFinalText = built;
        $('drillHeardBox').textContent = [built, interim.trim()].filter(Boolean).join(' ') || 'Listening...';
      };
      labRecognition.onerror = (event) => {
        if (event && event.error && event.error !== 'no-speech' && event.error !== 'aborted') {
          $('labRecStatus').textContent = `Speech transcription notice (${event.error}) — audio recording still active.`;
        }
      };
      try {
        labRecognition.start();
      } catch {
        // ignore
      }
    }
  }

  async function stopLabRecording() {
    if (!labActive) return;
    labActive = false;
    const stopSpan = $('speakDrillBtn')?.querySelector('span');
    if (stopSpan) stopSpan.textContent = 'Record & Compare';
    $('speakDrillBtn').classList.remove('btn-recording');

    if (labRecognition) {
      try {
        labRecognition.stop();
      } catch {
        // ignore
      }
      labRecognition = null;
    }

    const recorderStopped = new Promise((resolve) => {
      if (labMediaRecorder && labMediaRecorder.state !== 'inactive') {
        const prevStop = labMediaRecorder.onstop;
        labMediaRecorder.onstop = (ev) => {
          if (typeof prevStop === 'function') prevStop(ev);
          resolve();
        };
        try {
          labMediaRecorder.stop();
        } catch {
          resolve();
        }
      } else {
        resolve();
      }
    });

    await Promise.race([recorderStopped, new Promise((r) => setTimeout(r, 600))]);
    await new Promise((r) => setTimeout(r, 200));

    const heard = (labFinalText || $('drillHeardBox').textContent || '').trim();
    const cleanHeard = heard && heard !== 'Listening...' ? heard : '';

    if (isServerAiActive() && labAudioBlob && labAudioBlob.size > 0) {
      const intended = ($('drillIntendedInput').value || '').trim();
      $('labRecStatus').textContent = 'Analyzing pronunciation word by word...';
      try {
        const form = new FormData();
        form.append('intended_text', intended);
        if (cleanHeard) form.append('heard_hint', cleanHeard);
        const ext = audioExtensionForMime(labAudioBlob.type);
        form.append('audio', labAudioBlob, `drill.${ext}`);
        const res = await fetch(apiUrl('/api/drill'), {
          method: 'POST',
          headers: authHeaders(),
          body: form,
        });
        if (res.ok) {
          const data = await res.json();
          if (data.quota) {
            state.quota = data.quota;
            renderQuotaPill();
          }
          renderServerDrillEvaluation(intended, data);
          $('labRecStatus').textContent = 'Pronunciation breakdown ready.';
          return;
        }
        const errData = await res.json().catch(() => ({}));
        if (errData.error === 'DAILY_QUOTA_EXCEEDED' || errData.quota) {
          if (errData.quota) {
            state.quota = errData.quota;
            renderQuotaPill();
          }
          $('labRecStatus').textContent = errData.detail || 'Daily AI quota reached — using local clarity match.';
          if (cleanHeard) runDrillEvaluation(cleanHeard, labConfidence);
          return;
        }
      } catch (err) {
        console.warn('Server drill evaluation failed, falling back:', err);
      }
    }

    $('labRecStatus').textContent = 'Compare your playback below against the Native Model.';
    if (cleanHeard) {
      runDrillEvaluation(cleanHeard, labConfidence);
    }
  }

  function renderServerDrillEvaluation(intended, data) {
    const heardText = data.heardTranscript || '';
    const align = analyzePronunciation(intended, heardText, null);
    $('drillHeardBox').textContent = heardText || '(No clear speech detected)';
    $('drillMetricsBadge').textContent = `Clarity ${data.accuracy ?? align.accuracy}%`;

    const chips = $('drillAlignmentChips');
    chips.innerHTML = '';
    for (const item of align.alignment) {
      const chip = document.createElement('span');
      chip.className = `word-chip ${item.status}`;
      chip.textContent = item.word;
      chip.title = item.status === 'match' ? 'Recognized clearly' : 'Missed or heard differently';
      chips.appendChild(chip);
    }

    const tipsEl = $('drillTipsList');
    tipsEl.innerHTML = '';
    if (data.pronunciationNotes) {
      const note = document.createElement('div');
      note.className = 'drill-tip-item';
      note.innerHTML = `<strong>Audio Observation:</strong> ${escapeHtml(data.pronunciationNotes)}`;
      tipsEl.appendChild(note);
    }
    if (Array.isArray(data.unclearWords) && data.unclearWords.length > 0) {
      const missNote = document.createElement('div');
      missNote.className = 'drill-tip-item';
      missNote.innerHTML = `<strong>Unclear / dropped words:</strong> ${escapeHtml(data.unclearWords.join(', '))}`;
      tipsEl.appendChild(missNote);
    }
    for (const t of data.tips || []) {
      const item = document.createElement('div');
      item.className = 'drill-tip-item';
      item.innerHTML = `<strong>${escapeHtml(t.focus)}:</strong> ${escapeHtml(t.detail)}`;
      tipsEl.appendChild(item);
    }

    recordPracticeSession({
      mode: 'accent',
      label: 'Accent Drill',
      analysis: {
        overall: data.accuracy ?? align.accuracy,
        pillars: {
          fluency: data.accuracy ?? align.accuracy,
          pronunciation: data.accuracy ?? align.accuracy,
          grammar: 80,
          vocabulary: 80,
        },
        fillerCount: 0,
        wordCount: intended.split(/\s+/).filter(Boolean).length,
        verdict: data.pronunciationNotes || `Accent drill match ${data.accuracy ?? align.accuracy}%.`,
      },
    });
  }

  function runDrillEvaluation(heardText, confidence) {
    const intended = ($('drillIntendedInput').value || '').trim();
    const res = analyzePronunciation(intended, heardText, confidence);

    $('drillHeardBox').textContent = heardText;
    const confStr = res.confidencePct ? ` • Confidence ${res.confidencePct}%` : '';
    $('drillMetricsBadge').textContent = `Match ${res.accuracy}%${confStr}`;

    const chips = $('drillAlignmentChips');
    chips.innerHTML = '';
    for (const item of res.alignment) {
      const chip = document.createElement('span');
      chip.className = `word-chip ${item.status}`;
      chip.textContent = item.word;
      chip.title = item.status === 'match' ? 'Recognized clearly' : 'Missed or heard differently';
      chips.appendChild(chip);
    }

    const tipsEl = $('drillTipsList');
    tipsEl.innerHTML = '';
    if (res.missedWords.length > 0) {
      const missNote = document.createElement('div');
      missNote.className = 'drill-tip-item';
      missNote.innerHTML = `<strong>Unclear / dropped words:</strong> ${escapeHtml(res.missedWords.join(', '))}. Slow down slightly and finish final consonants clearly.`;
      tipsEl.appendChild(missNote);

      const sample = res.missedWords[0].toLowerCase();
      let mouthHowTo = 'Release the final consonant cleanly instead of dropping the word ending.';
      if (sample.includes('th')) {
        mouthHowTo = `For "${escapeHtml(res.missedWords[0])}", place your tongue tip lightly between your front teeth and blow air gently (/θ/ or /ð/) instead of using a hard /t/ or /d/.`;
      } else if (sample.includes('v') || sample.includes('w')) {
        mouthHowTo = `For "${escapeHtml(res.missedWords[0])}", touch your top teeth gently to your bottom lip for /v/, or round both lips into a tight circle without touching teeth for /w/.`;
      }
      const mouthEl = document.createElement('div');
      mouthEl.className = 'drill-tip-item';
      mouthEl.innerHTML = `<strong>Mouth / Sound How-To:</strong> ${mouthHowTo}`;
      tipsEl.appendChild(mouthEl);
    }
    for (const t of res.tips) {
      const item = document.createElement('div');
      item.className = 'drill-tip-item';
      item.innerHTML = `<strong>${escapeHtml(t.focus)}:</strong> ${escapeHtml(t.detail)}`;
      tipsEl.appendChild(item);
    }

    recordPracticeSession({
      mode: 'accent',
      label: 'Accent Drill',
      analysis: {
        overall: res.accuracy,
        pillars: {
          fluency: res.accuracy,
          pronunciation: res.accuracy,
          grammar: 80,
          vocabulary: 80,
        },
        fillerCount: 0,
        wordCount: intended.split(/\s+/).filter(Boolean).length,
        verdict: `Accent drill match ${res.accuracy}% (${res.missedWords.length} unclear words).`,
      },
    });
  }

  // =========================================================================
  // FIX & REPEAT: record the native rewrite and compare bands
  // =========================================================================
  let retakeContext = null;
  let retakeRecorder = null;
  let retakeStream = null;
  let retakeChunks = [];
  let retakeRecognition = null;
  let retakeTranscriptText = '';
  let retakeConfidence = 0;
  let retakeRecording = false;
  let retakeStartedAt = 0;
  let retakeTimerId = null;

  function setRetakeStatus(message) {
    const el = $('retakeStatus');
    if (el) el.textContent = message || '';
  }

  function prepareRetakeBlock(analysis, originalText, rewriteText) {
    const block = $('insightsRetakeBlock');
    if (!block) return;
    const target = String(rewriteText || analysis?.naturalRewrite || '').trim();
    if (!target || !analysis) {
      block.classList.add('hidden');
      retakeContext = null;
      return;
    }
    block.classList.remove('hidden');
    const activeTopic = state.filteredTopics?.[state.topicIndex % Math.max(1, state.filteredTopics?.length || 1)];
    retakeContext = {
      analysis,
      originalText: String(originalText || ''),
      rewrite: target,
      topic: activeTopic?.title || 'Speaking check',
    };
    $('retakeTargetText').textContent = target;
    const result = $('retakeResult');
    result.classList.add('hidden');
    result.innerHTML = '';
    const transcript = $('retakeTranscript');
    transcript.classList.add('hidden');
    transcript.innerHTML = '';
    const btn = $('retakeRecordBtn');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Record retake';
      btn.classList.remove('btn-recording');
    }
    setRetakeStatus('Tap "Record retake" and read the rewrite aloud.');
  }

  function resetRetakeControl() {
    if (retakeTimerId) clearTimeout(retakeTimerId);
    retakeTimerId = null;
    retakeRecording = false;
    const btn = $('retakeRecordBtn');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Record retake';
      btn.classList.remove('btn-recording');
    }
  }

  function showRetakeManualEntry(message) {
    const host = $('retakeTranscript');
    if (!host) return;
    host.classList.remove('hidden');
    host.innerHTML = '';
    const note = document.createElement('p');
    note.className = 'helper-text';
    note.textContent = message;
    const row = document.createElement('div');
    row.className = 'retake-manual-row';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'text-input';
    input.placeholder = 'Type what you said in your retake…';
    input.setAttribute('aria-label', 'Retake transcript');
    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'btn btn-primary btn-sm';
    checkBtn.textContent = 'Check retake';
    checkBtn.addEventListener('click', () => {
      const text = input.value.trim();
      if (text.split(/\s+/).filter(Boolean).length < 3) {
        setRetakeStatus('Type at least a few words, or record again.');
        return;
      }
      host.classList.add('hidden');
      evaluateRetake(text, 0.9, Math.max(8, Math.round(text.split(/\s+/).length / 2.4)), null);
    });
    row.appendChild(input);
    row.appendChild(checkBtn);
    host.appendChild(note);
    host.appendChild(row);
    input.focus();
  }

  async function toggleRetakeRecording() {
    if (retakeRecording) {
      stopRetakeRecording();
      return;
    }
    if (!retakeContext) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showRetakeManualEntry('Recording is not supported in this browser. Type what you said to check your retake.');
      return;
    }
    const btn = $('retakeRecordBtn');
    try {
      retakeStream = await navigator.mediaDevices.getUserMedia(micAudioConstraints);
    } catch {
      showRetakeManualEntry('Microphone permission is needed to record. Allow it, or type what you said to check your retake.');
      setRetakeStatus('Microphone blocked.');
      return;
    }
    retakeChunks = [];
    retakeTranscriptText = '';
    retakeConfidence = 0;
    retakeRecording = true;
    retakeStartedAt = Date.now();
    try {
      retakeRecorder = createSafeMediaRecorder(retakeStream);
      retakeRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) retakeChunks.push(e.data);
      };
      retakeRecorder.onstop = () => finishRetakeRecording();
      startRecorderSafe(retakeRecorder);
    } catch {
      stopMediaStream(retakeStream);
      retakeStream = null;
      resetRetakeControl();
      showRetakeManualEntry('Voice recording is unavailable here. Type what you said to check your retake.');
      return;
    }
    const host = $('retakeTranscript');
    if (host) {
      host.classList.remove('hidden');
      host.textContent = 'Listening…';
    }
    if (btn) {
      btn.textContent = 'Stop & check';
      btn.classList.add('btn-recording');
    }
    setRetakeStatus('Reading the rewrite aloud — tap stop when you finish (up to 30s).');
    if (SpeechRecognitionCtor) {
      try {
        const rec = new SpeechRecognitionCtor();
        retakeRecognition = rec;
        rec.lang = 'en-IN';
        rec.interimResults = true;
        rec.continuous = true;
        rec.maxAlternatives = 1;
        rec.onresult = (event) => {
          let full = '';
          let confSum = 0;
          let confCount = 0;
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            const alt = res[0];
            if (!alt) continue;
            full += ` ${alt.transcript}`;
            if (res.isFinal && typeof alt.confidence === 'number' && alt.confidence > 0) {
              confSum += alt.confidence;
              confCount += 1;
            }
          }
          retakeTranscriptText = full.trim();
          if (confCount) retakeConfidence = confSum / confCount;
          if (host && retakeTranscriptText) host.textContent = `You: ${retakeTranscriptText}`;
        };
        rec.onerror = () => {};
        rec.start();
      } catch {
        retakeRecognition = null;
      }
    }
    retakeTimerId = setTimeout(() => stopRetakeRecording(), 30000);
  }

  function stopRetakeRecording() {
    if (!retakeRecording) return;
    retakeRecording = false;
    if (retakeTimerId) clearTimeout(retakeTimerId);
    retakeTimerId = null;
    if (retakeRecognition) {
      try {
        retakeRecognition.onend = null;
        retakeRecognition.stop();
      } catch {
        // ignore
      }
      retakeRecognition = null;
    }
    if (retakeRecorder && retakeRecorder.state !== 'inactive') {
      try {
        retakeRecorder.stop();
      } catch {
        finishRetakeRecording();
      }
    } else {
      finishRetakeRecording();
    }
  }

  function finishRetakeRecording() {
    const btn = $('retakeRecordBtn');
    if (btn) {
      btn.textContent = 'Record retake';
      btn.classList.remove('btn-recording');
    }
    const durationSec = Math.max(1, (Date.now() - retakeStartedAt) / 1000);
    const mime = retakeRecorder?.mimeType || pickSupportedAudioMimeType() || 'audio/webm';
    const blob = retakeChunks.length ? new Blob(retakeChunks, { type: mime }) : null;
    retakeChunks = [];
    retakeRecorder = null;
    if (retakeStream) {
      stopMediaStream(retakeStream);
      retakeStream = null;
    }
    const finalText = String(retakeTranscriptText || '').trim();
    const host = $('retakeTranscript');
    if (finalText) {
      if (host) {
        host.classList.remove('hidden');
        host.textContent = `You: ${finalText}`;
      }
      evaluateRetake(finalText, retakeConfidence || 0.9, durationSec, blob);
    } else {
      setRetakeStatus("We didn't catch your retake.");
      showRetakeManualEntry('No speech was captured. Record again, or type what you said.');
    }
  }

  function retakePillarRow(label, before, after) {
    const row = document.createElement('div');
    row.className = 'retake-pillar-row';
    const name = document.createElement('span');
    name.textContent = label;
    const change = document.createElement('strong');
    const delta = Number(after) - Number(before);
    const sign = delta > 0 ? '+' : '';
    change.textContent = `${before}% → ${after}% (${sign}${delta})`;
    change.className = delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : '';
    row.appendChild(name);
    row.appendChild(change);
    return row;
  }

  function renderRetakeResult(before, after, matchInfo) {
    const result = $('retakeResult');
    if (!result) return;
    result.classList.remove('hidden');
    result.innerHTML = '';

    const beforeBand = Number(before?.band);
    const afterBand = Number(after?.band);
    const delta = Number.isFinite(beforeBand) && Number.isFinite(afterBand) ? Math.round((afterBand - beforeBand) * 10) / 10 : null;

    const head = document.createElement('div');
    head.className = 'retake-result-head';
    const bandLine = document.createElement('strong');
    bandLine.className = 'retake-band-line';
    bandLine.textContent = `First try ${before?.band ?? '--'} → Retake ${after?.band ?? '--'}`;
    head.appendChild(bandLine);
    if (delta !== null) {
      const deltaEl = document.createElement('span');
      deltaEl.className = `retake-delta${delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : ''}`;
      deltaEl.textContent = delta > 0 ? `+${delta} band` : delta < 0 ? `${delta} band` : 'Same band — focus on the missed words';
      head.appendChild(deltaEl);
    }
    result.appendChild(head);

    if (matchInfo && Number.isFinite(matchInfo.accuracy)) {
      const matchLine = document.createElement('p');
      matchLine.className = 'retake-match-line';
      matchLine.textContent = `Clarity on the rewrite: ${matchInfo.accuracy}%${matchInfo.missedWords?.length ? ` · check: ${matchInfo.missedWords.slice(0, 5).join(', ')}` : ''}`;
      result.appendChild(matchLine);
    }

    const grid = document.createElement('div');
    grid.className = 'retake-pillars';
    const labels = [
      ['fluency', 'Fluency'],
      ['pronunciation', 'Pronunciation'],
      ['grammar', 'Grammar'],
      ['vocabulary', 'Vocabulary'],
    ];
    for (const [key, label] of labels) {
      const b = before?.pillars?.[key];
      const a = after?.pillars?.[key];
      if (typeof b === 'number' && typeof a === 'number') {
        grid.appendChild(retakePillarRow(label, b, a));
      }
    }
    if (grid.children.length) result.appendChild(grid);

    const habits = Array.isArray(after?.topHabits) ? after.topHabits : [];
    if (habits.length) {
      const tip = document.createElement('p');
      tip.className = 'retake-tip';
      tip.textContent = `Next focus: ${habits[0]}`;
      result.appendChild(tip);
    }

    const btn = $('retakeRecordBtn');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Record retake again';
    }
  }

  async function evaluateRetake(text, confidence, durationSec, audioBlob) {
    const ctx = retakeContext;
    if (!ctx) return;
    setRetakeStatus('Checking your retake…');
    const btn = $('retakeRecordBtn');
    if (btn) btn.disabled = true;
    const clean = String(text || '').trim();
    let analysis = null;
    try {
      const form = new FormData();
      form.append('topic', `Fix & repeat: ${ctx.topic}`);
      form.append('transcript', clean);
      form.append('duration_sec', String(durationSec || 10));
      if (audioBlob && audioBlob.size) form.append('audio', audioBlob, 'retake.webm');
      form.append('memory_json', JSON.stringify(state.memories?.['sarah-coach'] || []));
      form.append('learner_profile_json', JSON.stringify(state.learnerProfile || {}));
      const res = await fetch(apiUrl('/api/evaluate'), { method: 'POST', headers: authHeaders(), body: form });
      const data = await res.json().catch(() => ({}));
      if (data.quota) state.quota = data.quota;
      if (res.ok && data.analysis) analysis = data.analysis;
    } catch {
      analysis = null;
    }
    if (!analysis) {
      const sarah = state.avatars.find((a) => a.id === 'sarah-coach') || getActiveAvatar();
      analysis = analyzeUserTurn(clean, sarah, {
        durationSec: durationSec || 10,
        confidence: confidence || 0.9,
        isImpromptu: true,
      });
    }
    const engine = window.EnglishPracticeEngine;
    const matchInfo = engine?.analyzePronunciation
      ? engine.analyzePronunciation(ctx.rewrite, clean, confidence || 0.9)
      : null;
    renderRetakeResult(ctx.analysis, analysis, matchInfo);
    const delta = (Number(analysis.band) || 0) - (Number(ctx.analysis.band) || 0);
    setRetakeStatus(delta > 0 ? 'Band improved — saved to your progress.' : 'Retake saved — try it once more after reviewing the missed words.');
    recordPracticeSession({
      mode: 'retake',
      label: `Retake: ${ctx.topic}`,
      analysis,
      originalText: clean,
      planLabel: ctx.topic,
    });
  }

  // =========================================================================
  // VIEW 4: Progress Dashboard & Cross-Session Memory
  // =========================================================================
  function localDateKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getCombinedMemoryNotes(avatarId) {
    const shared = Array.isArray(state.sharedMemory) ? state.sharedMemory : [];
    const specific = Array.isArray(state.memories[avatarId]) ? state.memories[avatarId] : [];
    const seen = new Set();
    const merged = [];
    for (const item of [...shared, ...specific]) {
      const clean = String(item || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(clean);
      }
    }
    return merged.slice(0, 16);
  }

  function updateSharedMemoryFromAnalysis(mode, analysis) {
    if (!analysis || !state.settings.autoMemory) return;
    const next = [...(state.sharedMemory || [])].filter(
      (line) => !/^Latest (60s|Roleplay) Band:/i.test(line)
    );

    const bandNum = Number(analysis.band);
    if (Number.isFinite(bandNum) && bandNum > 0) {
      const wpmPart = analysis.wpm ? `, ${analysis.wpm} WPM` : '';
      const modeTag = mode === 'impromptu' ? '60s' : 'Roleplay';
      next.unshift(
        `Latest ${modeTag} Band: ${analysis.band} (${analysis.fillerCount ?? 0} fillers${wpmPart}).`
      );
    }

    const candidates = [];
    if (Array.isArray(analysis.topHabits)) {
      candidates.push(...analysis.topHabits.slice(0, 2));
    }
    if (Array.isArray(analysis.corrections) && analysis.corrections.length > 0) {
      const firstFix = analysis.corrections[0];
      if (firstFix?.category && firstFix?.suggestion) {
        candidates.push(`Watch ${firstFix.category}: prefer "${firstFix.suggestion}".`);
      }
    }

    const seen = new Set(next.map((m) => m.toLowerCase()));
    for (const c of candidates) {
      const clean = String(c || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        next.push(clean);
        seen.add(clean.toLowerCase());
      }
    }
    state.sharedMemory = next.slice(0, 10);
  }

  function recordPracticeSession({ mode, label, analysis, originalText, planLabel }) {
    if (!analysis) return;
    const now = new Date();
    const parsedBand = Number(analysis.band);
    const overallScore = Number(analysis.scores?.overall ?? analysis.overall ?? 0);

    const entry = {
      id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: now.toISOString(),
      dateKey: localDateKey(now),
      mode,
      label: String(label || mode),
      band: Number.isFinite(parsedBand) && parsedBand > 0 ? parsedBand : null,
      overall: Number.isFinite(overallScore) ? Math.round(overallScore) : 0,
      wpm: Number.isFinite(Number(analysis.wpm)) && Number(analysis.wpm) > 0 ? Math.round(Number(analysis.wpm)) : null,
      fillerCount: Number.isFinite(Number(analysis.fillerCount)) ? Number(analysis.fillerCount) : 0,
      wordCount: Number.isFinite(Number(analysis.wordCount)) ? Number(analysis.wordCount) : 0,
      pillars: analysis.pillars || null,
      verdict: String(analysis.verdict || '').slice(0, 180),
    };

    state.sessions.push(entry);
    if (state.sessions.length > 200) {
      state.sessions = state.sessions.slice(-200);
    }

    if (mode !== 'accent') {
      updateSharedMemoryFromAnalysis(mode, analysis);
    }

    if (window.VerboWordBank?.addFromAnalysis) {
      try {
        window.VerboWordBank.addFromAnalysis(
          analysis,
          label,
          originalText || (mode === 'impromptu' ? state.lastSpokenText : '')
        );
      } catch (err) {
        console.warn('Word bank sync failed:', err);
      }
    }
    if (window.VerboPlan?.notifySession) {
      try {
        window.VerboPlan.notifySession({ mode, label: planLabel || label });
      } catch (err) {
        console.warn('Plan update failed:', err);
      }
    }

    persistAll();
    renderStreakPill();
    renderHome();
    if (state.settings.activeView === 'progress') {
      renderProgressView();
    } else if (state.settings.activeView === 'profile') {
      renderProfileView();
    } else if (state.settings.activeView === 'wordbank') {
      window.VerboWordBank?.render();
    }
    pushCloudState();
  }

  function computeStreakStats(sessions) {
    const byDay = new Map();
    for (const s of sessions || []) {
      const key = s.dateKey || localDateKey(new Date(s.ts));
      byDay.set(key, (byDay.get(key) || 0) + 1);
    }

    const today = new Date();
    const todayKey = localDateKey(today);
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yesterdayKey = localDateKey(yesterday);

    let currentStreak = 0;
    const cursor = new Date(today);
    if (!byDay.has(todayKey) && byDay.has(yesterdayKey)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (byDay.has(localDateKey(cursor))) {
      currentStreak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const sortedDays = [...byDay.keys()].sort();
    let bestStreak = 0;
    let run = 0;
    let prevTime = null;
    for (const dayKey of sortedDays) {
      const t = new Date(`${dayKey}T00:00:00`).getTime();
      if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > bestStreak) bestStreak = run;
      prevTime = t;
    }

    const last7 = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = localDateKey(d);
      last7.push({
        key,
        label: d.toLocaleDateString([], { weekday: 'short' }),
        count: byDay.get(key) || 0,
      });
    }

    return {
      currentStreak,
      bestStreak,
      todayCount: byDay.get(todayKey) || 0,
      last7,
    };
  }

  function renderStreakPill() {
    const stats = computeStreakStats(state.sessions);
    const el = $('topbarStreakText');
    if (el) el.textContent = `${stats.currentStreak}d`;
  }

  function renderBandTrendSvg(sessions) {
    const container = $('bandTrendChart');
    const bandEntries = (sessions || []).filter((s) => s.band !== null).slice(-16);
    $('bandChartCount').textContent = `${bandEntries.length} scored turn${bandEntries.length === 1 ? '' : 's'}`;

    if (bandEntries.length === 0) {
      container.innerHTML = '<div class="chart-empty">Complete a 60s take or Roleplay turn to plot your Band trend.</div>';
      return;
    }

    const w = 460;
    const h = 180;
    const padL = 38;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const minBand = 4.5;
    const maxBand = 9.0;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const coords = bandEntries.map((s, idx) => {
      const x = bandEntries.length === 1 ? padL + plotW / 2 : padL + (idx / (bandEntries.length - 1)) * plotW;
      const clamped = Math.min(maxBand, Math.max(minBand, Number(s.band)));
      const y = padT + (1 - (clamped - minBand) / (maxBand - minBand)) * plotH;
      return { x, y, band: clamped };
    });

    const linePts = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPts = `${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${linePts} ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`;

    const yTicks = [5.0, 6.0, 7.0, 8.0, 9.0].map((val) => {
      const y = padT + (1 - (val - minBand) / (maxBand - minBand)) * plotH;
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3" />
              <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="10">${val.toFixed(1)}</text>`;
    }).join('');

    const dots = coords.map((p, idx) => {
      const showLabel = idx === 0 || idx === coords.length - 1 || coords.length <= 8;
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="var(--primary)" stroke="var(--bg-elevated)" stroke-width="1.5" />` +
        (showLabel ? `<text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="600">${p.band.toFixed(1)}</text>` : '');
    }).join('');

    container.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Speaking Band Trend">
        <defs>
          <linearGradient id="bandAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0d9488" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#0d9488" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        ${yTicks}
        ${coords.length > 1 ? `<polygon points="${areaPts}" fill="url(#bandAreaGrad)" />` : ''}
        ${coords.length > 1 ? `<polyline points="${linePts}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${dots}
      </svg>`;
  }

  function renderWpmFillerTrendSvg(sessions) {
    const container = $('wpmFillerTrendChart');
    const timed = (sessions || []).filter((s) => s.mode !== 'accent').slice(-16);
    if (timed.length === 0) {
      container.innerHTML = '<div class="chart-empty">Record timed speech to track WPM pacing &amp; filler counts.</div>';
      return;
    }

    const w = 460;
    const h = 180;
    const padL = 38;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const minWpm = 70;
    const maxWpm = 190;

    const bandTop = padT + (1 - (150 - minWpm) / (maxWpm - minWpm)) * plotH;
    const bandBot = padT + (1 - (125 - minWpm) / (maxWpm - minWpm)) * plotH;
    const barSlotW = plotW / Math.max(timed.length, 1);

    const fillerBars = timed.map((s, idx) => {
      const x = padL + idx * barSlotW + barSlotW * 0.25;
      const barW = Math.max(6, Math.min(18, barSlotW * 0.5));
      const fHeight = Math.min(plotH * 0.45, (s.fillerCount || 0) * 10);
      const y = padT + plotH - fHeight;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${fHeight.toFixed(1)}" rx="3" fill="var(--warn)" fill-opacity="0.45" />`;
    }).join('');

    const wpmPoints = timed
      .map((s, idx) => {
        if (!s.wpm) return null;
        const x = timed.length === 1 ? padL + plotW / 2 : padL + (idx / (timed.length - 1)) * plotW;
        const clamped = Math.min(maxWpm, Math.max(minWpm, s.wpm));
        const y = padT + (1 - (clamped - minWpm) / (maxWpm - minWpm)) * plotH;
        return { x, y, wpm: s.wpm };
      })
      .filter(Boolean);

    const wpmLine = wpmPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const wpmDots = wpmPoints.map((p, idx) => {
      const show = idx === 0 || idx === wpmPoints.length - 1 || wpmPoints.length <= 8;
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.8" fill="var(--accent-cyan)" stroke="var(--bg-elevated)" stroke-width="1.5" />` +
        (show ? `<text x="${p.x.toFixed(1)}" y="${(p.y - 7).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10">${p.wpm}</text>` : '');
    }).join('');

    const yTicks = [90, 125, 150, 180].map((val) => {
      const y = padT + (1 - (val - minWpm) / (maxWpm - minWpm)) * plotH;
      return `<text x="${padL - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="10">${val}</text>`;
    }).join('');

    container.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="WPM and Filler Trend">
        <rect x="${padL}" y="${bandTop.toFixed(1)}" width="${plotW}" height="${(bandBot - bandTop).toFixed(1)}" fill="var(--success)" fill-opacity="0.14" />
        ${yTicks}
        ${fillerBars}
        ${wpmPoints.length > 1 ? `<polyline points="${wpmLine}" fill="none" stroke="var(--accent-cyan)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${wpmDots}
      </svg>`;
  }

  function renderProgressView() {
    const summary = computeScoreSummary(state.sessions);
    const { list: sessions, streak, bandSessions, speechSessions } = summary;
    renderStreakPill();

    $('progStreakVal').textContent = `${streak.currentStreak} day${streak.currentStreak === 1 ? '' : 's'}`;
    $('progStreakSub').textContent = `Best: ${streak.bestStreak}d · Today: ${streak.todayCount} turn${streak.todayCount === 1 ? '' : 's'}`;

    if (bandSessions.length > 0) {
      const delta = summary.latestBand - summary.firstBand;
      const deltaLabel = delta === 0 ? 'Steady vs first' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} vs start`;
      $('progBandVal').textContent = summary.latestBand.toFixed(1);
      $('progBandSub').textContent = `${bandSessions.length} scored · ${deltaLabel}`;
    } else {
      $('progBandVal').textContent = '--';
      $('progBandSub').textContent = 'Complete a 60s or roleplay turn';
    }

    if (summary.avgWpm !== null) {
      $('progWpmVal').textContent = `${summary.avgWpm}`;
      $('progWpmSub').textContent = summary.avgWpm >= 125 && summary.avgWpm <= 150 ? 'In target zone (125–150)' : 'Target zone: 125–150 WPM';
    } else {
      $('progWpmVal').textContent = '--';
      $('progWpmSub').textContent = 'Target zone: 125–150 WPM';
    }

    if (summary.avgFillers !== null) {
      $('progFillerVal').textContent = summary.avgFillers;
      $('progFillerSub').textContent = `Across ${speechSessions.length} speaking turn${speechSessions.length === 1 ? '' : 's'}`;
    } else {
      $('progFillerVal').textContent = '--';
      $('progFillerSub').textContent = 'Lower is sharper';
    }

    renderWeekStrip($('progWeekStrip'), streak.last7);

    renderBandTrendSvg(sessions);
    renderWpmFillerTrendSvg(sessions);

    applyPillarBars(
      [
        ['fluency', 'progPillarFluencyVal', 'progPillarFluencyBar'],
        ['pronunciation', 'progPillarPronVal', 'progPillarPronBar'],
        ['grammar', 'progPillarGrammarVal', 'progPillarGrammarBar'],
        ['vocabulary', 'progPillarVocabVal', 'progPillarVocabBar'],
      ],
      summary.pillarAvgs
    );

    $('sharedMemoryTextarea').value = (state.sharedMemory || []).join('\n');

    const logList = $('progRecentList');
    logList.innerHTML = '';
    const recent = [...sessions].reverse().slice(0, 15);
    $('recentLogCount').textContent = `${sessions.length} total`;
    if (recent.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'chart-empty';
      empty.textContent = 'No sessions logged yet. Record a 60s take, Roleplay turn, or Accent drill to start tracking.';
      logList.appendChild(empty);
      return;
    }

    for (const s of recent) {
      const item = document.createElement('div');
      item.className = 'log-item';

      const head = document.createElement('div');
      head.className = 'log-item-head';
      const title = document.createElement('span');
      title.className = 'log-item-title';
      title.textContent = s.label;
      const scoreBadge = document.createElement('span');
      scoreBadge.className = 'stat-badge';
      scoreBadge.textContent = s.band !== null ? `Band ${s.band}` : `${s.overall}% Match`;
      head.appendChild(title);
      head.appendChild(scoreBadge);

      const meta = document.createElement('div');
      meta.className = 'log-item-meta';
      const parts = [s.dateKey, formatTime(s.ts)];
      if (s.wpm) parts.push(`${s.wpm} WPM`);
      if (s.mode !== 'accent') parts.push(`${s.fillerCount} fillers`);
      meta.textContent = parts.join(' · ');

      item.appendChild(head);
      item.appendChild(meta);
      if (s.verdict) {
        const v = document.createElement('p');
        v.className = 'log-item-verdict';
        v.textContent = s.verdict;
        item.appendChild(v);
      }
      logList.appendChild(item);
    }
  }

  // =========================================================================
  // Modals, Export & Event Binding
  // =========================================================================
  function populateVoiceSelect(selectEl, selectedValue) {
    selectEl.innerHTML = '';
    for (const v of NEURAL_VOICES) {
      const opt = document.createElement('option');
      opt.value = v.id;
      opt.textContent = v.label;
      if (v.id === selectedValue) opt.selected = true;
      selectEl.appendChild(opt);
    }
  }

  function updateModalSliderLabels() {
    $('valFormality').textContent = `${$('sliderFormality').value} (${describeSlider('formality', $('sliderFormality').value)})`;
    $('valDirectness').textContent = `${$('sliderDirectness').value} (${describeSlider('directness', $('sliderDirectness').value)})`;
    $('valCorrection').textContent = `${$('sliderCorrection').value} (${describeSlider('correctionIntensity', $('sliderCorrection').value)})`;
    $('valSpeed').textContent = describeSlider('speakingSpeed', $('sliderSpeed').value);
  }

  function openAvatarModal(avatar) {
    const isEdit = Boolean(avatar);
    const target = avatar || createAvatarDefaults();

    $('avatarModalTitle').textContent = isEdit ? `Edit Partner — ${target.name}` : 'Create Roleplay Partner';
    $('avatarEditId').value = isEdit ? target.id : '';
    $('avatarNameInput').value = isEdit ? target.name : '';
    $('avatarRoleInput').value = isEdit ? target.role : '';
    $('avatarSubtitleInput').value = isEdit ? (target.subtitle || '') : '';
    $('avatarColorInput').value = target.accentColor || '#0d9488';
    $('avatarScenarioInput').value = target.scenarioPrompt || '';
    $('avatarTraitsInput').value = target.personalityTraits || '';
    $('avatarOpeningInput').value = target.openingLine || '';
    populateVoiceSelect($('avatarVoiceSelect'), target.voice || 'en-US-AvaNeural');

    $('sliderFormality').value = target.sliders.formality;
    $('sliderDirectness').value = target.sliders.directness;
    $('sliderCorrection').value = target.sliders.correctionIntensity;
    $('sliderSpeed').value = target.sliders.speakingSpeed;
    updateModalSliderLabels();

    $('deleteAvatarBtn').classList.toggle('hidden', !(isEdit && state.avatars.length > 1));
    $('avatarModal').classList.remove('hidden');
  }

  function closeAvatarModal() {
    $('avatarModal').classList.add('hidden');
  }

  function saveAvatarFromModal(e) {
    e.preventDefault();
    const editId = $('avatarEditId').value;
    const name = $('avatarNameInput').value.trim();
    const role = $('avatarRoleInput').value.trim();
    if (!name || !role) return;

    const payload = {
      name,
      role,
      subtitle: $('avatarSubtitleInput').value.trim() || role,
      badge: makeBadge(name),
      accentColor: $('avatarColorInput').value || '#0d9488',
      voice: $('avatarVoiceSelect').value || 'en-US-AvaNeural',
      scenarioPrompt: $('avatarScenarioInput').value.trim(),
      personalityTraits: $('avatarTraitsInput').value.trim(),
      openingLine:
        $('avatarOpeningInput').value.trim() ||
        `Hi! I'm ${name} (${role}). Ready whenever you are—walk me through your opener.`,
      sliders: {
        formality: Number($('sliderFormality').value),
        directness: Number($('sliderDirectness').value),
        correctionIntensity: Number($('sliderCorrection').value),
        speakingSpeed: Number($('sliderSpeed').value),
      },
    };

    let createdNewAv = null;
    if (editId) {
      const idx = state.avatars.findIndex((a) => a.id === editId);
      if (idx !== -1) state.avatars[idx] = { ...state.avatars[idx], ...payload };
    } else {
      createdNewAv = createAvatarDefaults(payload);
      state.avatars.push(createdNewAv);
      state.conversations[createdNewAv.id] = [makeAssistantMessage(createdNewAv.openingLine)];
      state.memories[createdNewAv.id] = [...createdNewAv.initialMemory];
      state.activeAvatarId = createdNewAv.id;
    }

    persistAll();
    closeAvatarModal();
    renderRoleplayAll();
    if (createdNewAv) {
      switchRoleplayPane('chat');
      speakPartnerOpeningGreeting(createdNewAv, { force: true });
    }
  }

  function deleteEditedAvatar() {
    const editId = $('avatarEditId').value;
    if (!editId || state.avatars.length <= 1) return;
    stopAllAudio();
    state.avatars = state.avatars.filter((a) => a.id !== editId);
    delete state.conversations[editId];
    delete state.memories[editId];
    if (state.activeAvatarId === editId) state.activeAvatarId = state.avatars[0].id;
    persistAll();
    closeAvatarModal();
    renderRoleplayAll();
  }

  function openSettingsModal() {
    $('practiceModeSelect').value = state.settings.practiceMode || 'auto';
    $('autoMemoryCheckbox').checked = Boolean(state.settings.autoMemory);
    if ($('nativeLangSelect')) {
      $('nativeLangSelect').value = state.learnerProfile?.nativeLang || '';
    }
    populateVoiceSelect($('rewriteVoiceSelect'), state.settings.rewriteVoice || 'en-US-AvaNeural');
    renderModeBadge();
    $('settingsModal').classList.remove('hidden');
  }

  function closeSettingsModal() {
    $('settingsModal').classList.add('hidden');
  }

  function saveSettings() {
    state.settings.practiceMode = $('practiceModeSelect').value;
    state.settings.rewriteVoice = $('rewriteVoiceSelect').value || 'en-US-AvaNeural';
    state.settings.autoMemory = $('autoMemoryCheckbox').checked;
    state.learnerProfile = {
      ...DEFAULT_LEARNER_PROFILE,
      ...(state.learnerProfile || {}),
      nativeLang: $('nativeLangSelect')?.value || '',
    };
    persistAll();
    closeSettingsModal();
    renderModeBadge();
    if (state.settings.activeView === 'profile') {
      renderProfileView();
    }
  }

  function exportSessionMarkdown() {
    const av = getActiveAvatar();
    const msgs = state.conversations[av.id] || [];
    const mem = state.memories[av.id] || [];
    const lines = [
      `# Verbo AI Session — ${av.name} (${av.role})`,
      `- **Date:** ${new Date().toLocaleString()}`,
      `- **Neural Voice:** ${av.voice}`,
      `- **Sliders:** Formality ${av.sliders.formality}/100 | Directness ${av.sliders.directness}/100 | Corrections ${av.sliders.correctionIntensity}/100 | Speed ${av.sliders.speakingSpeed}x`,
      '',
      '## Partner Memory Notes',
      ...(mem.length ? mem.map((m) => `- ${m}`) : ['- (None)']),
      '',
      '## Transcript & Coaching',
    ];

    const exportUserLabel = displayLearnerName();
    for (const m of msgs) {
      const speaker = m.role === 'user' ? exportUserLabel : av.name;
      lines.push(`\n### ${speaker} (${formatTime(m.timestamp)})`);
      lines.push(m.text);
      if (m.role === 'user' && m.analysis) {
        const a = m.analysis;
        lines.push(
          `\n> **Band ${a.band}** | Fluency ${a.pillars?.fluency} | Pron ${a.pillars?.pronunciation} | Grammar ${a.pillars?.grammar} | Vocab ${a.pillars?.vocabulary} (${a.wordCount} words, ${a.fillerCount} fillers)`
        );
        lines.push(`> **Verdict:** ${a.verdict}`);
        if (a.naturalRewrite) lines.push(`> **Native Rewrite:** ${a.naturalRewrite}`);
        if (a.corrections && a.corrections.length > 0) {
          for (const c of a.corrections) {
            lines.push(`> - [${c.category}] \`${c.original}\` → \`${c.suggestion}\` — ${c.issue}`);
          }
        }
      }
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `verbo-ai-${av.id}-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function checkSpeechSupport() {
    const notice = $('speechSupportNotice');
    if (!hasMicCapture && !SpeechRecognitionCtor) {
      notice.textContent =
        'Microphone capture is unavailable in this browser. Allow microphone access to practice speaking.';
      notice.classList.remove('hidden');
      $('micBtn').disabled = true;
    } else {
      notice.classList.add('hidden');
      $('micBtn').disabled = false;
    }
  }

  function signOutCurrentUser() {
    state.authToken = '';
    state.authUser = null;
    try {
      localStorage.removeItem(STORAGE_KEYS.authToken);
    } catch {
      // ignore
    }
    state.learnerProfile = {
      ...DEFAULT_LEARNER_PROFILE,
      ...(state.learnerProfile || {}),
      welcomed: true,
      email: '',
    };
    persistAll();
    if ($('loginEmailInput')) $('loginEmailInput').value = '';
    if ($('loginPasswordInput')) $('loginPasswordInput').value = '';
    if ($('loginOtpInput')) $('loginOtpInput').value = '';
    closeSettingsModal();
    renderCloudSyncPanel();
    renderProfileView();
    renderHome();
    checkServerHealth();
  }

  function bindEvents() {
    // New feature entry points: Call Sarah, IELTS Writing, Word Bank, Fix & Repeat
    $('homeStudioCallBtn')?.addEventListener('click', () => window.VerboCall?.startCall({}));
    $('homeStudioWritingBtn')?.addEventListener('click', () => switchView('writing'));
    $('homeStudioWordbankBtn')?.addEventListener('click', () => switchView('wordbank'));
    $('homeStudioReadingBtn')?.addEventListener('click', () => switchView('reading'));
    $('homeStudioExamBtn')?.addEventListener('click', () => switchView('exam'));
    $('wordbankBackBtn')?.addEventListener('click', () => switchView('home'));
    $('writingBackBtn')?.addEventListener('click', () => switchView('home'));
    $('wordbankReviewBtn')?.addEventListener('click', () => window.VerboWordBank?.startReview());
    $('retakeRecordBtn')?.addEventListener('click', () => toggleRetakeRecording());

    // Mode Navigation
    $('navHomeBtn')?.addEventListener('click', () => switchView('home'));
    $('navRoleplayBtn').addEventListener('click', () => switchView('roleplay'));
    $('navAccentBtn').addEventListener('click', () => switchView('accent'));
    $('navProgressBtn').addEventListener('click', () => switchView('progress'));
    $('navProfileBtn')?.addEventListener('click', () => switchView('profile'));
    $('streakPillBtn').addEventListener('click', () => switchView('progress'));

    // Home Dashboard
    $('impromptuBackHomeBtn')?.addEventListener('click', () => switchView('home'));
    $('homeStartSpeakingBtn')?.addEventListener('click', () => launchImpromptuTopic(state.homeHeroTopic));
    $('homeSwapTopicBtn')?.addEventListener('click', () => {
      state.homeHeroOffset = (state.homeHeroOffset || 0) + 1;
      renderHome();
    });
    $('homeSnapshotDetailsBtn')?.addEventListener('click', () => switchView('progress'));
    $('homeSnapshotRunBtn')?.addEventListener('click', () => launchImpromptuTopic(state.homeHeroTopic));
    $('homeStudioSpeakBtn')?.addEventListener('click', () => switchView('roleplay'));
    $('homeStudioAccentBtn')?.addEventListener('click', () => switchView('accent'));
    $('homeStudioTopicsBtn')?.addEventListener('click', () => switchView('impromptu'));

    // Topbar
    $('themeToggleBtn').addEventListener('click', toggleTheme);
    $('exportMdBtn').addEventListener('click', exportSessionMarkdown);
    $('openSettingsBtn').addEventListener('click', openSettingsModal);
    $('modeBadgeBtn').addEventListener('click', openSettingsModal);
    $('quotaPillBtn').addEventListener('click', () => openPaywallModal());
    $('startScenarioBtn')?.addEventListener('click', startQuickCustomScenario);
    $('customScenarioInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        startQuickCustomScenario();
      }
    });

    $('reopenWelcomeBtn')?.addEventListener('click', () => {
      closeSettingsModal();
      switchView('profile');
    });
    $('welcomeNextBtn')?.addEventListener('click', () => setAuthStep('setup'));
    $('welcomeSkipToLoginBtn')?.addEventListener('click', () => setAuthStep('login'));
    $('closeAuthModalBtn')?.addEventListener('click', () => {
      if (state.learnerProfile?.welcomed || state.authUser || isOnboardingOverlayOpen()) closeAuthModal();
    });
    $('authWelcomeModal')?.addEventListener('click', (e) => {
      if (
        e.target === $('authWelcomeModal') &&
        (state.learnerProfile?.welcomed || state.authUser || isOnboardingOverlayOpen())
      ) {
        closeAuthModal();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (
        e.key === 'Escape' &&
        !$('authWelcomeModal')?.classList.contains('hidden') &&
        (state.learnerProfile?.welcomed || state.authUser || isOnboardingOverlayOpen())
      ) {
        closeAuthModal();
      }
    });
    $('setupBackBtn')?.addEventListener('click', () => {
      if (state.authUser || state.learnerProfile?.welcomed) {
        closeAuthModal();
        switchView('profile');
      } else {
        setAuthStep('welcome');
      }
    });
    $('setupContinueBtn')?.addEventListener('click', () => {
      const valid = validateSetupFields();
      if (!valid) return;
      const alreadyActive = Boolean(state.authUser || state.learnerProfile?.welcomed);
      saveSetupFields();
      if (alreadyActive) {
        closeAuthModal();
        switchView('profile');
      } else {
        setAuthStep('login');
      }
    });
    $('loginBackBtn')?.addEventListener('click', () => {
      if (isOnboardingOverlayOpen()) {
        closeAuthModal();
        return;
      }
      if (state.authUser || state.learnerProfile?.welcomed) {
        closeAuthModal();
        switchView('profile');
      } else {
        setAuthStep('setup');
      }
    });

    // Auth Modal Controls
    document.querySelectorAll('#authModeTabs .auth-mode-tab').forEach((btn) => {
      btn.addEventListener('click', () => setAuthMode(btn.dataset.authMode));
    });
    $('authEmailForm')?.addEventListener('submit', submitEmailPasswordAuth);
    $('togglePasswordBtn')?.addEventListener('click', () => {
      const inp = $('loginPasswordInput');
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      $('eyeIconShow')?.classList.toggle('hidden', show);
      $('eyeIconHide')?.classList.toggle('hidden', !show);
      $('togglePasswordBtn')?.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
    $('toggleOtpFallbackBtn')?.addEventListener('click', () => {
      $('otpFallbackBox')?.classList.toggle('hidden');
    });

    // Profile Page (#viewProfile)
    $('profileGuestSyncBtn')?.addEventListener('click', () => openAuthModal('login', 'signin'));
    $('profileInlineNameEditBtn')?.addEventListener('click', () => {
      const form = $('profileInlineNameForm');
      const inp = $('profileInlineNameInput');
      if (!form || !inp) return;
      inp.value = String(state.learnerProfile?.name || state.authUser?.full_name || '').trim();
      form.classList.remove('hidden');
      inp.focus();
    });
    $('profileInlineNameCancelBtn')?.addEventListener('click', () => {
      $('profileInlineNameForm')?.classList.add('hidden');
    });
    $('profileInlineNameForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = $('profileInlineNameInput')?.value?.trim() || '';
      if (!val) return;
      state.learnerProfile = {
        ...DEFAULT_LEARNER_PROFILE,
        ...(state.learnerProfile || {}),
        name: val,
      };
      persistAll();
      $('profileInlineNameForm')?.classList.add('hidden');
      renderProfileView();
      renderHome();
    });

    $('profileGoalSelect')?.addEventListener('change', (e) => {
      updateOnboardingPreferences({ goal: e.target.value });
    });
    $('profileLevelSelect')?.addEventListener('change', (e) => {
      updateOnboardingPreferences({ level: e.target.value });
    });
    document.querySelectorAll('#profileDailyPills .profile-choice-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        updateOnboardingPreferences({ dailyCommitment: btn.dataset.daily });
      });
    });

    $('profileThemeToggle')?.addEventListener('change', () => toggleTheme());
    $('profileAutoSpeakToggle')?.addEventListener('change', (e) => {
      state.settings.autoSpeak = Boolean(e.target.checked);
      if ($('autoSpeakCheckbox')) $('autoSpeakCheckbox').checked = state.settings.autoSpeak;
      persistAll();
      if (!state.settings.autoSpeak) stopAllAudio();
    });
    document.querySelectorAll('#profileSpeedPills .profile-speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSpeed = Number(btn.dataset.speed) === 0.85 ? 0.85 : 1.0;
        state.settings.playbackSpeed = nextSpeed;
        persistAll();
        renderProfileView();
      });
    });
    $('profileReplayOnboardingBtn')?.addEventListener('click', () => {
      if (onboardingCtrl) onboardingCtrl.open(1);
    });
    $('profileRowSettingsBtn')?.addEventListener('click', openSettingsModal);
    $('profileRowExportBtn')?.addEventListener('click', exportSessionMarkdown);
    $('profileSignOutBtn')?.addEventListener('click', () => {
      if (!window.confirm('Sign out of Verbo AI? Your local practice sessions will remain saved on this device.')) {
        return;
      }
      signOutCurrentUser();
    });
    $('profileResetLocalBtn')?.addEventListener('click', () => {
      if (!window.confirm('Reset all local practice data, partner notes, and onboarding plan on this device?')) {
        return;
      }
      stopAllAudio();
      for (const k of Object.values(STORAGE_KEYS)) {
        localStorage.removeItem(k);
      }
      onboardingCtrl?.clearPersisted();
      initState();
      renderRoleplayAll();
      renderProfileView();
      renderHome();
      switchView('home');
      if (onboardingCtrl) onboardingCtrl.open(1);
    });
    $('profileDeleteAccountBtn')?.addEventListener('click', deleteCloudAccount);
    $('continueGuestBtn')?.addEventListener('click', completeGuestOnboarding);
    $('loginGoogleBtn')?.addEventListener('click', () => startOAuthLogin('google'));
    $('loginAppleBtn')?.addEventListener('click', () => startOAuthLogin('apple'));
    $('sendOtpBtn')?.addEventListener('click', sendEmailOtp);
    $('verifyOtpBtn')?.addEventListener('click', verifyEmailOtp);

    $('goalChoicesGrid')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.choice-pill');
      if (!btn || !btn.dataset.goal) return;
      state.learnerProfile = { ...(state.learnerProfile || DEFAULT_LEARNER_PROFILE), goal: btn.dataset.goal };
      syncSetupFormFromState();
      persistAll();
      renderHome();
    });
    $('levelChoicesGrid')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.choice-pill');
      if (!btn || !btn.dataset.level) return;
      state.learnerProfile = { ...(state.learnerProfile || DEFAULT_LEARNER_PROFILE), level: btn.dataset.level };
      syncSetupFormFromState();
      renderQuickPrompts();
      persistAll();
      renderHome();
    });
    $('nativeLangSelect')?.addEventListener('change', (ev) => {
      state.learnerProfile = {
        ...(state.learnerProfile || DEFAULT_LEARNER_PROFILE),
        nativeLang: ev.target.value || '',
      };
      persistAll();
    });
    $('openPaywallFromSettingsBtn').addEventListener('click', () => {
      closeSettingsModal();
      openPaywallModal();
    });
    $('closePaywallModalBtn').addEventListener('click', closePaywallModal);
    $('planAnnualBtn').addEventListener('click', () => selectPaywallPlan('verbo_pro_annual'));
    $('planMonthlyBtn').addEventListener('click', () => selectPaywallPlan('verbo_pro_monthly'));
    $('purchaseProBtn').addEventListener('click', purchaseProPlan);
    $('watchAdRewardBtn')?.addEventListener('click', claimAdReward);
    $('restorePurchasesBtn').addEventListener('click', restoreProPurchases);
    $('paywallModal').addEventListener('click', (e) => {
      if (e.target === $('paywallModal')) closePaywallModal();
    });

    for (const linkId of ['privacyLink', 'paywallPrivacyLink', 'profilePrivacyLink']) {
      const el = $(linkId);
      if (el) el.href = apiUrl('/privacy.html');
    }
    for (const linkId of ['termsLink', 'paywallTermsLink', 'profileTermsLink']) {
      const el = $(linkId);
      if (el) el.href = apiUrl('/terms.html');
    }

    $('googleSignInBtn').addEventListener('click', () => startOAuthLogin('google'));
    $('appleSignInBtn')?.addEventListener('click', () => startOAuthLogin('apple'));
    $('syncNowBtn').addEventListener('click', async () => {
      await pullAndMergeCloudState();
      renderCloudSyncPanel();
    });
    $('signOutBtn').addEventListener('click', signOutCurrentUser);
    $('deleteAccountBtn').addEventListener('click', deleteCloudAccount);

    // View 1: 60-Second Magic
    $('shuffleTopicBtn').addEventListener('click', () => {
      const list = state.filteredTopics;
      if (list.length > 1) {
        let next = Math.floor(Math.random() * list.length);
        if (next === state.topicIndex) next = (next + 1) % list.length;
        state.topicIndex = next;
      }
      renderActiveTopic();
    });
    $('impromptuRecordBtn').addEventListener('click', startImpromptuRecording);
    $('impromptuResetBtn').addEventListener('click', resetImpromptuTimer);
    $('insightsCopyRewriteBtn').addEventListener('click', () => {
      const txt = $('insightsRewriteText').textContent;
      if (navigator.clipboard && txt) {
        navigator.clipboard.writeText(txt).catch(() => {});
        $('insightsCopyRewriteBtn').textContent = 'Copied';
        setTimeout(() => { $('insightsCopyRewriteBtn').textContent = 'Copy'; }, 1200);
      }
    });

    // View 2: Roleplay Partners
    $('sendBtn').addEventListener('click', handleSend);
    $('userInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });
    $('micBtn').addEventListener('click', toggleChatListening);

    $('autoSpeakCheckbox').addEventListener('change', (e) => {
      state.settings.autoSpeak = e.target.checked;
      persistAll();
      if (!state.settings.autoSpeak) {
        stopAllAudio();
      }
    });
    $('listeningModeCheckbox').addEventListener('change', (e) => {
      state.settings.listeningMode = e.target.checked;
      persistAll();
      renderTranscript();
    });
    $('stopSpeakBtn').addEventListener('click', stopAllAudio);

    $('saveMemoryBtn').addEventListener('click', () => {
      const av = getActiveAvatar();
      state.memories[av.id] = $('memoryTextarea')
        .value.split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      persistAll();
      renderMemoryPanel();
    });
    $('resetMemoryBtn').addEventListener('click', () => {
      const av = getActiveAvatar();
      state.memories[av.id] = Array.isArray(av.initialMemory) ? [...av.initialMemory] : [];
      persistAll();
      renderMemoryPanel();
    });
    $('resetChatBtn').addEventListener('click', () => {
      const av = getActiveAvatar();
      stopAllAudio();
      state.conversations[av.id] = [makeAssistantMessage(av.openingLine)];
      persistAll();
      renderTranscript();
      renderCoachPanel();
      switchRoleplayPane('chat');
      speakPartnerOpeningGreeting(av, { force: true });
    });

    $('speakRewriteBtn').addEventListener('click', () => {
      const av = getActiveAvatar();
      playNeuralTTS($('naturalRewriteText').textContent, av.voice || state.settings.rewriteVoice, 1.0);
    });
    $('copyRewriteBtn').addEventListener('click', () => {
      const txt = $('naturalRewriteText').textContent;
      if (navigator.clipboard && txt) {
        navigator.clipboard.writeText(txt).catch(() => {});
        $('copyRewriteBtn').textContent = 'Copied';
        setTimeout(() => { $('copyRewriteBtn').textContent = 'Copy'; }, 1200);
      }
    });

    // View 3: Accent & Clarity Lab
    $('drillPresetSelect').addEventListener('change', (e) => loadDrillPreset(e.target.value));
    $('listenDrillBtn').addEventListener('click', () => {
      playNeuralTTS($('drillIntendedInput').value, $('labVoiceSelect').value, 1.0);
    });
    $('listenSlowDrillBtn').addEventListener('click', () => {
      playNeuralTTS($('drillIntendedInput').value, $('labVoiceSelect').value, 0.85);
    });
    $('speakDrillBtn').addEventListener('click', toggleLabRecording);
    $('useLastTurnDrillBtn').addEventListener('click', () => {
      if (state.lastSpokenText) {
        $('drillIntendedInput').value = state.lastSpokenText;
        $('drillHeardBox').textContent = 'Loaded your latest spoken/typed line. Click "Record & Compare" to drill it.';
      }
    });

    // Onboarding diagnostic, Progress & Mobile sub-tabs
    $('progQuickPracticeBtn').addEventListener('click', () => switchView('impromptu'));
    $('clearHistoryBtn').addEventListener('click', () => {
      state.sessions = [];
      persistAll();
      renderProgressView();
      renderHome();
    });
    $('saveSharedMemoryBtn').addEventListener('click', () => {
      state.sharedMemory = $('sharedMemoryTextarea')
        .value.split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 12);
      persistAll();
      renderProgressView();
    });

    const skipDiagBtn = $('skipOnboardingBtn');
    if (skipDiagBtn) {
      skipDiagBtn.addEventListener('click', () => {
        state.onboarding.status = 'skipped';
        persistAll();
        renderOnboardingBanner();
      });
    }
    const retakeDiagBtn = $('retakeDiagnosticBtn');
    if (retakeDiagBtn) retakeDiagBtn.addEventListener('click', startDiagnosticFlow);
    const reopenDiagBtn = $('reopenDiagnosticBtn');
    if (reopenDiagBtn) {
      reopenDiagBtn.addEventListener('click', () => {
        closeSettingsModal();
        startDiagnosticFlow();
      });
    }
    document.querySelectorAll('#mobileRoleplayTabs .mobile-subtab').forEach((btn) => {
      btn.addEventListener('click', () => switchRoleplayPane(btn.dataset.pane));
    });
    $('coachGoToChatBtn')?.addEventListener('click', () => {
      switchRoleplayPane('chat');
      $('micBtn')?.focus();
    });

    // Modals
    $('newAvatarBtn').addEventListener('click', () => openAvatarModal(null));
    $('editActiveAvatarBtn').addEventListener('click', () => openAvatarModal(getActiveAvatar()));
    $('closeAvatarModalBtn').addEventListener('click', closeAvatarModal);
    $('cancelAvatarModalBtn').addEventListener('click', closeAvatarModal);
    $('avatarForm').addEventListener('submit', saveAvatarFromModal);
    $('deleteAvatarBtn').addEventListener('click', deleteEditedAvatar);

    for (const id of ['sliderFormality', 'sliderDirectness', 'sliderCorrection', 'sliderSpeed']) {
      $(id).addEventListener('input', updateModalSliderLabels);
    }

    $('closeSettingsModalBtn').addEventListener('click', closeSettingsModal);
    $('practiceModeSelect').addEventListener('change', renderModeBadge);
    $('saveSettingsBtn').addEventListener('click', saveSettings);
    $('wipeAllDataBtn').addEventListener('click', () => {
      for (const k of Object.values(STORAGE_KEYS)) {
        localStorage.removeItem(k);
      }
      onboardingCtrl?.clearPersisted();
      stopAllAudio();
      hasEnteredSpeakSession = false;
      lastAutoSpokenGreetingKey = '';
      initState();
      closeSettingsModal();
      renderRoleplayAll();
      renderHome();
      switchView(state.settings.activeView || 'home', { silent: true });
      if (onboardingCtrl) onboardingCtrl.open(1);
    });

    $('avatarModal').addEventListener('click', (e) => {
      if (e.target === $('avatarModal')) closeAvatarModal();
    });
    $('settingsModal').addEventListener('click', (e) => {
      if (e.target === $('settingsModal')) closeSettingsModal();
    });
  }

  // Bootstrap
  try {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('fresh') === '1') {
      for (const k of Object.values(STORAGE_KEYS)) {
        localStorage.removeItem(k);
      }
      localStorage.removeItem('verbo_onboarding_data');
      localStorage.removeItem('onboardingCompleted');
      urlParams.delete('fresh');
      const cleanQs = urlParams.toString();
      const nextUrl = window.location.pathname + (cleanQs ? `?${cleanQs}` : '') + window.location.hash;
      window.history.replaceState(null, '', nextUrl);
    }
  } catch {
    // ignore
  }
  function bridgeSpeak(text, opts = {}) {
    return new Promise((resolve) => {
      const clean = String(text || '').trim();
      if (!clean) {
        resolve();
        return;
      }
      const avatar = state.avatars.find((a) => a.id === (opts.avatarId || 'sarah-coach')) || getActiveAvatar();
      const chosenVoice = resolveVoiceId(avatar?.voiceId) || 'en-US-AvaMultilingualNeural';
      const words = clean.split(/\s+/).length;
      const maxWait = Math.min(60000, 4000 + words * 520);
      const audio = getOrCreateSharedAudio();
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        audio.removeEventListener('ended', finish);
        resolve();
      };
      const guard = setTimeout(finish, maxWait);
      audio.addEventListener('ended', finish);
      const speakWithDevice = () => {
        if (!('speechSynthesis' in window)) {
          finish();
          return;
        }
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(clean);
          utter.lang = 'en-IN';
          utter.rate = opts.rate || 1;
          utter.onend = finish;
          utter.onerror = finish;
          window.speechSynthesis.speak(utter);
        } catch {
          finish();
        }
      };
      playNeuralTTS(clean, chosenVoice, opts.rate || 1)
        .then(() => {
          if (audio && !audio.paused && audio.src) {
            if (audio.ended) finish();
          } else if (audio && audio.paused && !audio.ended) {
            speakWithDevice();
          } else {
            setTimeout(() => {
              if (audio.paused || audio.ended) finish();
            }, 600);
          }
        })
        .catch(speakWithDevice);
    });
  }

  window.VerboBridge = {
    getState: () => state,
    getTopics: () => IMPROMPTU_TOPICS,
    switchView,
    speak: bridgeSpeak,
    stopAudio: stopAllAudio,
    apiUrl,
    authHeaders,
    postJson: (path, body) =>
      fetch(apiUrl(path), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(body),
      }),
    analyzeText: (text, meta = {}) => {
      const sarah = state.avatars.find((a) => a.id === 'sarah-coach') || getActiveAvatar();
      return analyzeUserTurn(String(text || ''), sarah, {
        durationSec: meta.durationSec || null,
        confidence: meta.confidence || 0.9,
        isImpromptu: true,
      });
    },
    localReply: (text, history, analysis) => {
      const sarah = state.avatars.find((a) => a.id === 'sarah-coach') || getActiveAvatar();
      return generateLocalReply(text, sarah, history || [], analysis || null);
    },
    callRoleplayTurn: async ({ text, history, avatarId }) => {
      const av = state.avatars.find((a) => a.id === (avatarId || 'sarah-coach')) || getActiveAvatar();
      const localAnalysis = analyzeUserTurn(text, av, { isImpromptu: false });
      try {
        const form = new FormData();
        form.append('avatar_json', JSON.stringify(av));
        form.append('history_json', JSON.stringify((history || []).slice(-8)));
        form.append('memory_json', JSON.stringify(getCombinedMemoryNotes(av.id)));
        form.append('learner_profile_json', JSON.stringify(state.learnerProfile || {}));
        form.append('user_text', text);
        form.append('duration_sec', '0');
        const res = await fetch(apiUrl('/api/roleplay'), { method: 'POST', headers: authHeaders(), body: form });
        const data = await res.json().catch(() => ({}));
        if (data.quota) state.quota = data.quota;
        if (res.ok && data.reply) {
          return { reply: data.reply, analysis: data.analysis || localAnalysis };
        }
      } catch {
        // fall back to local reply
      }
      return { reply: generateLocalReply(text, av, history || [], localAnalysis), analysis: localAnalysis };
    },
    evaluateTranscript: async ({ topic, transcript, durationSec }) => {
      try {
        const form = new FormData();
        form.append('topic', topic);
        form.append('transcript', transcript);
        form.append('duration_sec', String(durationSec || 30));
        form.append('memory_json', JSON.stringify(getCombinedMemoryNotes('sarah-coach')));
        form.append('learner_profile_json', JSON.stringify(state.learnerProfile || {}));
        const res = await fetch(apiUrl('/api/evaluate'), { method: 'POST', headers: authHeaders(), body: form });
        const data = await res.json().catch(() => ({}));
        if (data.quota) state.quota = data.quota;
        if (res.ok && data.analysis) return data.analysis;
      } catch {
        // fall back to local analysis
      }
      return null;
    },
    recordSession: ({ mode, label, analysis, originalText }) => {
      recordPracticeSession({ mode, label, analysis, originalText });
    },
    launchTopicById: (topicId) => {
      const idx = IMPROMPTU_TOPICS.findIndex((t) => t.id === topicId);
      state.topicCategory = 'All';
      state.filteredTopics = [...IMPROMPTU_TOPICS];
      state.topicIndex = idx >= 0 ? idx : 0;
      renderTopicFilters();
      renderActiveTopic();
      switchView('impromptu');
    },
    launchCustomTopic: ({ title, prompt, cue, category, durationSec }) => {
      const cleanTitle = String(title || '').trim();
      if (!cleanTitle) return;
      const id = `exam-${Date.now()}`;
      IMPROMPTU_TOPICS.unshift({
        id,
        title: cleanTitle,
        prompt: String(prompt || cleanTitle).trim(),
        cue: String(cue || '').trim(),
        category: category || 'IELTS Exam',
        durationSec: Number(durationSec) || 60,
      });
      state.topicCategory = 'All';
      state.filteredTopics = [...IMPROMPTU_TOPICS];
      state.topicIndex = 0;
      renderTopicFilters();
      renderActiveTopic();
      switchView('impromptu');
    },
    startCall: (options) => window.VerboCall?.startCall(options),
    openWordbank: () => switchView('wordbank'),
    refreshHome: () => renderHome(),
    notifyTaskMode: (mode) => window.VerboPlan?.notifyTaskMode(mode),
  };

  loadStoredAuthToken();
  initOnboardingController();
  initState();
  applyTheme();
  renderStreakPill();
  renderOnboardingBanner();
  renderTopicFilters();
  renderActiveTopic();
  updateTimerRing(60);
  initAccentLab();
  renderRoleplayAll();
  switchRoleplayPane('chat');
  renderHome();
  switchView(state.settings.activeView || 'home', { silent: true });
  bindEvents();
  checkSpeechSupport();
  checkServerHealth();
  initNativePlugins();

  if (window.self !== window.top || isCapacitorNative()) {
    $('phonePreviewBtn')?.classList.add('hidden');
  }

  if ('serviceWorker' in navigator && !isCapacitorNative()) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
})();
