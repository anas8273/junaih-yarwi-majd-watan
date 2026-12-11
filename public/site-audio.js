(function () {
  'use strict';

  var STORAGE_KEY = 'junaih-audio-pref-v2';
  var WELCOME_V5_SRC = '/heritage/v5-welcome-saudi.mp3';
  var WELCOME_FALLBACK_SRC = '/welcome-audio.m4a';
  var NATIONAL_SONG_SRC = '/national-song.m4a';
  var DUCKED_VOLUME = 0.18;

  function readStorage() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function writeStorage(obj) {
    try {
      var serialized = JSON.stringify(obj);
      localStorage.setItem(STORAGE_KEY, serialized);
      sessionStorage.setItem(STORAGE_KEY, serialized);
    } catch (e) {
      // ignore storage errors in restricted contexts
    }
  }

  function setClass(el, cls, force) {
    if (!el || !el.classList) return;
    if (force) {
      if (typeof el.classList.add === 'function') el.classList.add(cls);
      else if (typeof el.classList.toggle === 'function') el.classList.toggle(cls, true);
    } else {
      if (typeof el.classList.remove === 'function') el.classList.remove(cls);
      else if (typeof el.classList.toggle === 'function') el.classList.toggle(cls, false);
    }
  }

  var rawMode = (document.body && document.body.dataset && document.body.dataset.audioMode) || '';
  var allowAudioAttr = document.body && document.body.dataset ? document.body.dataset.allowAudio : undefined;
  var audioMode =
    rawMode === 'off' || rawMode === 'welcome_only' || rawMode === 'full'
      ? rawMode
      : allowAudioAttr === 'false'
        ? 'off'
        : 'full';

  // Strictly opt-in by default: never auto-plays, ordinary clicks never enable audio.
  var state = {
    track: 'welcome',
    time: 0,
    paused: true,
    userEnabled: false,
  };

  var saved = readStorage();
  if (saved) {
    if (saved.track === 'welcome' || saved.track === 'song') state.track = saved.track;
    if (typeof saved.time === 'number' && Number.isFinite(saved.time) && saved.time >= 0) {
      state.time = saved.time;
    }
    state.userEnabled = Boolean(saved.userEnabled);
    state.paused = saved.paused === false && state.userEnabled ? false : true;
  }
  if (audioMode === 'welcome_only' && state.track !== 'welcome') {
    state.track = 'welcome';
    state.time = 0;
  }

  var activeSfx = null;
  var activeStory = null;
  var activeStoryUrl = '';
  var activeStoryBtn = null;
  var chimeCtx = null;

  function isAudioAllowed() {
    return window.parent === window && audioMode !== 'off' && allowAudioAttr !== 'false';
  }

  function isUserAudioEnabled() {
    return audioMode !== 'off' && Boolean(state.userEnabled && !state.paused);
  }

  function getChimeContext() {
    if (chimeCtx) return chimeCtx;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (typeof Ctx !== 'function') return null;
    try {
      chimeCtx = new Ctx();
      return chimeCtx;
    } catch (e) {
      return null;
    }
  }

  function playSynthChime(kind) {
    if (!isUserAudioEnabled()) return;
    var ctx = getChimeContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(function () {});
      }
      var now = ctx.currentTime + 0.005;

      function scheduleTone(freq, startOffset, duration, peakGain, waveType) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = waveType || 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      }

      if (kind === 'flip') {
        scheduleTone(1760, 0, 0.17, 0.042, 'sine');
        scheduleTone(2637.02, 0.018, 0.14, 0.024, 'triangle');
      } else if (kind === 'discover') {
        scheduleTone(587.33, 0, 0.34, 0.048, 'sine');
        scheduleTone(880, 0.055, 0.36, 0.044, 'sine');
        scheduleTone(1174.66, 0.11, 0.42, 0.036, 'triangle');
      } else if (kind === 'balance') {
        scheduleTone(523.25, 0, 0.44, 0.046, 'sine');
        scheduleTone(1046.5, 0.012, 0.38, 0.028, 'sine');
        scheduleTone(1567.98, 0.03, 0.3, 0.016, 'triangle');
      } else {
        // 'spark' (default)
        scheduleTone(1318.51, 0, 0.15, 0.034, 'sine');
        scheduleTone(1975.53, 0.035, 0.16, 0.022, 'triangle');
      }
    } catch (e) {
      // Never disrupt interaction if Web Audio is unavailable
    }
  }

  var api = {
    isEnabled: function () {
      return isUserAudioEnabled();
    },
    isStoryPlaying: function () {
      return Boolean(activeStory && !activeStory.paused && !activeStory.ended);
    },
    playSfx: function (src) {
      if (!isUserAudioEnabled() || !src) return;
      try {
        var sfx = new Audio(src);
        sfx.volume = 0.45;
        activeSfx = sfx;
        sfx.addEventListener(
          'ended',
          function () {
            if (activeSfx === sfx) activeSfx = null;
          },
          { once: true }
        );
        sfx.play().catch(function () {});
      } catch (e) {}
    },
    playChime: function (kind) {
      playSynthChime(kind || 'spark');
    },
    playStory: function () {
      return Promise.resolve(false);
    },
    stopStory: function () {},
  };

  // Expose both PascalCase (V5) and camelCase (legacy) handles pointing to the same API
  window.JunaihAudio = api;
  window.junaihAudio = api;

  if (!isAudioAllowed()) {
    return;
  }

  // Inject scoped equalizer & story-wave styles cleanly once in real browser documents
  function injectStyles() {
    try {
      if (!document.head || typeof document.head.appendChild !== 'function') return;
      if (typeof document.getElementById === 'function' && document.getElementById('junaih-audio-eq-style')) return;
      var style = document.createElement('style');
      style.id = 'junaih-audio-eq-style';
      style.textContent =
        '.audio-toggle{' +
          'position:fixed!important;right:16px!important;left:auto!important;' +
          'bottom:max(16px,env(safe-area-inset-bottom))!important;z-index:12001!important;' +
          'display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:9px 15px;' +
          'border-radius:999px;border:1px solid rgba(243,216,151,.64);' +
          'background:rgba(36,16,52,.88);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);' +
          'color:#fff2d6;font-size:13.5px;font-weight:700;white-space:nowrap;' +
          'box-shadow:0 8px 26px rgba(10,4,18,.62),0 0 18px rgba(243,216,151,.18);cursor:pointer;' +
          'transition:transform .24s cubic-bezier(.22,1,.36,1),box-shadow .24s ease,border-color .22s ease,background .22s ease;' +
        '}' +
        '.audio-toggle:hover,.audio-toggle:focus-visible{' +
          'transform:translateY(-2px);border-color:#fff0c6;' +
          'box-shadow:0 12px 30px rgba(10,4,18,.68),0 0 22px rgba(243,216,151,.34);outline:none;' +
        '}' +
        '.audio-toggle:focus-visible{box-shadow:0 0 0 3px rgba(255,243,207,.6),0 10px 26px rgba(10,4,18,.64);}' +
        '.audio-toggle.is-playing{' +
          'background:linear-gradient(125deg,rgba(78,38,104,.94),rgba(42,18,62,.95));' +
          'border-color:#fae6b8;box-shadow:0 10px 28px rgba(10,4,18,.66),0 0 24px rgba(212,162,248,.34);' +
        '}' +
        '@media(max-width:640px){' +
          '.audio-toggle{right:12px!important;bottom:max(12px,env(safe-area-inset-bottom))!important;padding:8px 13px;font-size:12.5px;}' +
        '}' +
        'html.is-embedded .audio-toggle{display:none!important;}' +
        '@media print{.audio-toggle{display:none!important;}}' +
        '.audio-toggle .audio-eq{' +
          'display:inline-flex;align-items:flex-end;gap:2.5px;height:14px;padding:1px 1px 0;flex-shrink:0;' +
        '}' +
        '.audio-toggle .audio-eq-bar{' +
          'width:2.5px;height:13px;border-radius:999px;' +
          'background:linear-gradient(180deg,#f7e3ae 0%,#d7a7ff 100%);' +
          'transform-origin:bottom center;transform:scaleY(0.24);' +
          'transition:transform 90ms linear,opacity 180ms ease;opacity:0.72;will-change:transform;' +
        '}' +
        '.audio-toggle.is-playing .audio-eq-bar{opacity:1;}' +
        '.audio-toggle.is-playing .audio-eq.is-fallback-wave .audio-eq-bar:nth-child(1){animation:junaihEqWave 0.88s ease-in-out infinite 0.00s;}' +
        '.audio-toggle.is-playing .audio-eq.is-fallback-wave .audio-eq-bar:nth-child(2){animation:junaihEqWave 0.74s ease-in-out infinite 0.14s;}' +
        '.audio-toggle.is-playing .audio-eq.is-fallback-wave .audio-eq-bar:nth-child(3){animation:junaihEqWave 0.96s ease-in-out infinite 0.28s;}' +
        '.audio-toggle.is-playing .audio-eq.is-fallback-wave .audio-eq-bar:nth-child(4){animation:junaihEqWave 0.79s ease-in-out infinite 0.08s;}' +
        '.audio-toggle.is-playing .audio-eq.is-fallback-wave .audio-eq-bar:nth-child(5){animation:junaihEqWave 0.91s ease-in-out infinite 0.22s;}' +
        '@keyframes junaihEqWave{' +
          '0%,100%{transform:scaleY(0.24);}' +
          '45%{transform:scaleY(0.95);}' +
          '70%{transform:scaleY(0.48);}' +
        '}' +
        '@media (prefers-reduced-motion:reduce){' +
          '.audio-toggle{transition:none;}' +
          '.audio-toggle:hover,.audio-toggle:focus-visible{transform:none;}' +
          '.audio-toggle.is-playing .audio-eq.is-fallback-wave .audio-eq-bar{animation:none;transform:scaleY(0.65);}' +
        '}';
      document.head.appendChild(style);
    } catch (e) {}
  }

  injectStyles();

  // Use the verified V5 Saudi voiceover in real browser documents without eager HEAD probes
  // (preserves /welcome-audio.m4a default in headless VM sandboxes and falls back on audio error)
  var hasBrowserDom = Boolean(document && document.head && typeof document.head.appendChild === 'function');
  var activeWelcomeSrc = hasBrowserDom ? WELCOME_V5_SRC : WELCOME_FALLBACK_SRC;
  var triedWelcomeFallback = false;

  var audio = new Audio();
  audio.preload = 'none';
  audio.playsInline = true;
  audio.volume = 1;
  var sourceLoaded = false;

  var button = document.createElement('button');
  button.type = 'button';
  button.className = 'audio-toggle';
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', 'تشغيل الصوت الترحيبي (اختياري)');

  var eqContainer = null;
  var eqBars = [];
  var eqLabel = null;
  var eqIcon = null;

  // Build reusable button children so equalizer bars persist smoothly across frames
  function initButtonDom() {
    if (typeof button.appendChild !== 'function') return;
    try {
      eqIcon = document.createElement('span');
      eqIcon.setAttribute('aria-hidden', 'true');
      eqIcon.textContent = '🔇';

      eqContainer = document.createElement('span');
      eqContainer.className = 'audio-eq';
      eqContainer.setAttribute('aria-hidden', 'true');
      if (eqContainer.style) eqContainer.style.display = 'none';

      eqBars = [];
      for (var i = 0; i < 5; i++) {
        var bar = document.createElement('span');
        bar.className = 'audio-eq-bar';
        eqBars.push(bar);
        if (typeof eqContainer.appendChild === 'function') {
          eqContainer.appendChild(bar);
        }
      }

      eqLabel = document.createElement('span');
      eqLabel.textContent = 'الصوت (اختياري)';

      button.appendChild(eqIcon);
      button.appendChild(eqContainer);
      button.appendChild(eqLabel);
    } catch (e) {
      eqContainer = null;
      eqBars = [];
      eqLabel = null;
      eqIcon = null;
    }
  }

  initButtonDom();

  // Web Audio AnalyserNode for live 5-bar equalizer (lazy-initialized on user play)
  var eqCtx = null;
  var eqAnalyser = null;
  var eqFreqData = null;
  var eqConnected = false;
  var eqUseFallback = false;
  var eqRafId = 0;
  var zeroEnergyFrames = 0;

  function prefersReducedMotion() {
    try {
      return Boolean(
        typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch (e) {
      return false;
    }
  }

  function ensureAnalyser() {
    if (eqConnected || eqUseFallback) return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (typeof Ctx !== 'function') {
      eqUseFallback = true;
      return;
    }
    try {
      eqCtx = chimeCtx || new Ctx();
      if (!chimeCtx) chimeCtx = eqCtx;
      if (typeof eqCtx.createMediaElementSource !== 'function' || typeof eqCtx.createAnalyser !== 'function') {
        eqUseFallback = true;
        return;
      }
      var srcNode = eqCtx.createMediaElementSource(audio);
      eqAnalyser = eqCtx.createAnalyser();
      eqAnalyser.fftSize = 64;
      eqAnalyser.smoothingTimeConstant = 0.76;
      srcNode.connect(eqAnalyser);
      eqAnalyser.connect(eqCtx.destination);
      eqFreqData = new Uint8Array(eqAnalyser.frequencyBinCount);
      eqConnected = true;
    } catch (e) {
      eqUseFallback = true;
    }
  }

  function stopEqLoop() {
    if (eqRafId && typeof window.cancelAnimationFrame === 'function') {
      try {
        window.cancelAnimationFrame(eqRafId);
      } catch (e) {}
    }
    eqRafId = 0;
    zeroEnergyFrames = 0;
    if (eqContainer) {
      setClass(eqContainer, 'is-fallback-wave', false);
    }
    for (var i = 0; i < eqBars.length; i++) {
      if (eqBars[i] && eqBars[i].style) {
        eqBars[i].style.transform = 'scaleY(0.24)';
      }
    }
  }

  function startEqLoop() {
    if (!eqContainer || eqBars.length !== 5) return;
    if (prefersReducedMotion()) {
      setClass(eqContainer, 'is-fallback-wave', false);
      var calmHeights = [0.45, 0.72, 0.9, 0.65, 0.42];
      for (var r = 0; r < eqBars.length; r++) {
        if (eqBars[r] && eqBars[r].style) {
          eqBars[r].style.transform = 'scaleY(' + calmHeights[r] + ')';
        }
      }
      return;
    }

    ensureAnalyser();
    if (eqCtx && eqCtx.state === 'suspended' && typeof eqCtx.resume === 'function') {
      eqCtx.resume().catch(function () {});
    }

    if (eqUseFallback || !eqAnalyser || !eqFreqData || typeof window.requestAnimationFrame !== 'function') {
      setClass(eqContainer, 'is-fallback-wave', true);
      return;
    }

    setClass(eqContainer, 'is-fallback-wave', false);
    zeroEnergyFrames = 0;
    var bins = [1, 3, 6, 10, 15];

    function tick() {
      if (audio.paused || !state.userEnabled) {
        stopEqLoop();
        return;
      }
      if (eqCtx && eqCtx.state === 'suspended') {
        setClass(eqContainer, 'is-fallback-wave', true);
        eqRafId = 0;
        return;
      }
      try {
        eqAnalyser.getByteFrequencyData(eqFreqData);
      } catch (e) {
        eqUseFallback = true;
        setClass(eqContainer, 'is-fallback-wave', true);
        eqRafId = 0;
        return;
      }

      var total = 0;
      for (var b = 0; b < 5; b++) {
        var idx = Math.min(bins[b], eqFreqData.length - 1);
        var val = eqFreqData[idx] || 0;
        total += val;
        var scale = Math.max(0.22, Math.min(1, 0.22 + (val / 255) * 0.85));
        if (eqBars[b] && eqBars[b].style) {
          eqBars[b].style.transform = 'scaleY(' + scale.toFixed(3) + ')';
        }
      }

      if (total === 0) {
        zeroEnergyFrames++;
        if (zeroEnergyFrames > 40) {
          // Graceful smooth fallback if browser hides spectrum (CORS/muted pipeline)
          setClass(eqContainer, 'is-fallback-wave', true);
          eqRafId = 0;
          return;
        }
      } else {
        zeroEnergyFrames = 0;
      }

      eqRafId = window.requestAnimationFrame(tick);
    }

    if (eqRafId && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(eqRafId);
    }
    eqRafId = window.requestAnimationFrame(tick);
  }

  // Smooth volume ramping for background music ducking during curatorial narration
  var volumeFadeTimer = 0;
  function fadeAudioVolume(targetVol, durationMs) {
    var clamped = Math.max(0, Math.min(1, targetVol));
    if (volumeFadeTimer && typeof clearInterval === 'function') {
      clearInterval(volumeFadeTimer);
      volumeFadeTimer = 0;
    }
    if (typeof setInterval !== 'function' || !durationMs || durationMs <= 0) {
      try {
        audio.volume = clamped;
      } catch (e) {}
      return;
    }
    var startVol = typeof audio.volume === 'number' ? audio.volume : 1;
    var steps = Math.max(1, Math.round(durationMs / 25));
    var step = 0;
    volumeFadeTimer = setInterval(function () {
      step++;
      var ratio = Math.min(1, step / steps);
      var next = startVol + (clamped - startVol) * ratio;
      try {
        audio.volume = Math.max(0, Math.min(1, next));
      } catch (e) {}
      if (ratio >= 1) {
        clearInterval(volumeFadeTimer);
        volumeFadeTimer = 0;
      }
    }, 25);
  }

  function pauseAllVideos() {
    try {
      if (typeof document.querySelectorAll !== 'function') return;
      var videos = document.querySelectorAll('video');
      if (!videos || !videos.length) return;
      for (var i = 0; i < videos.length; i++) {
        var v = videos[i];
        if (v && v.tagName === 'VIDEO' && !v.paused && typeof v.pause === 'function') {
          try {
            v.pause();
          } catch (err) {}
        }
      }
    } catch (e) {}
  }

  function clearStoryButtonState(btn) {
    if (!btn) return;
    setClass(btn, 'is-speaking', false);
    if (typeof btn.setAttribute === 'function') {
      btn.setAttribute('aria-pressed', 'false');
    }
  }

  function stopStoryInternal(restoreMusic) {
    var prevStory = activeStory;
    var prevBtn = activeStoryBtn;
    activeStory = null;
    activeStoryUrl = '';
    activeStoryBtn = null;

    clearStoryButtonState(prevBtn);

    if (prevStory) {
      try {
        if (!prevStory.paused && typeof prevStory.pause === 'function') {
          prevStory.pause();
        }
        prevStory.currentTime = 0;
      } catch (e) {}
    }

    if (restoreMusic !== false) {
      fadeAudioVolume(1, 420);
    }
  }

  api.stopStory = function () {
    stopStoryInternal(true);
  };

  api.playStory = function (url, buttonEl) {
    if (!isAudioAllowed() || !url) {
      return Promise.resolve(false);
    }

    // Clicking the same active narration button/clip toggles it off cleanly
    var isSameActive =
      activeStory &&
      !activeStory.paused &&
      !activeStory.ended &&
      ((buttonEl && activeStoryBtn === buttonEl) || (!buttonEl && activeStoryUrl === url));

    if (isSameActive) {
      stopStoryInternal(true);
      return Promise.resolve(false);
    }

    // Stop any previous story clip or active SFX without restoring volume prematurely
    stopStoryInternal(false);
    if (activeSfx && !activeSfx.paused) {
      try {
        activeSfx.pause();
      } catch (e) {}
      activeSfx = null;
    }

    // Prevent video audio clash
    pauseAllVideos();

    // Smoothly duck background audio if currently playing
    if (!audio.paused) {
      fadeAudioVolume(DUCKED_VOLUME, 320);
    }

    var storyAudio;
    try {
      storyAudio = new Audio(url);
      storyAudio.playsInline = true;
      storyAudio.volume = 1;
    } catch (e) {
      fadeAudioVolume(1, 320);
      return Promise.resolve(false);
    }

    activeStory = storyAudio;
    activeStoryUrl = url;
    activeStoryBtn = buttonEl || null;

    if (activeStoryBtn) {
      setClass(activeStoryBtn, 'is-speaking', true);
      if (typeof activeStoryBtn.setAttribute === 'function') {
        activeStoryBtn.setAttribute('aria-pressed', 'true');
      }
    }

    var retriedFallback = false;

    function finishStory() {
      if (activeStory !== storyAudio) return;
      stopStoryInternal(true);
    }

    function tryFallbackOrStop() {
      if (activeStory !== storyAudio) return;
      if (!retriedFallback && url === WELCOME_V5_SRC) {
        retriedFallback = true;
        try {
          storyAudio.src = WELCOME_FALLBACK_SRC;
          var retryPlay = storyAudio.play();
          if (retryPlay && typeof retryPlay.catch === 'function') {
            retryPlay.catch(finishStory);
          }
          return;
        } catch (err) {
          finishStory();
          return;
        }
      }
      finishStory();
    }

    storyAudio.addEventListener('ended', finishStory, { once: true });
    storyAudio.addEventListener('error', tryFallbackOrStop);

    try {
      var playPromise = storyAudio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        return playPromise
          .then(function () {
            return true;
          })
          .catch(function () {
            tryFallbackOrStop();
            return false;
          });
      }
      return Promise.resolve(true);
    } catch (e) {
      tryFallbackOrStop();
      return Promise.resolve(false);
    }
  };

  function mountButton() {
    // Always mount as a unified floating bottom-right pill matching Version 1 across all versions & subpages
    document.body.appendChild(button);
  }

  function save(timeOverride) {
    var t = typeof timeOverride === 'number' ? timeOverride : audio.currentTime || state.time || 0;
    state.time = t;
    writeStorage({
      track: state.track,
      time: t,
      paused: state.paused,
      userEnabled: state.userEnabled,
    });
  }

  function setSource() {
    audio.src = state.track === 'welcome' ? activeWelcomeSrc : NATIONAL_SONG_SRC;
    audio.loop = audioMode === 'full' && state.track === 'song';
    sourceLoaded = true;
    if (state.time > 0) {
      audio.addEventListener(
        'loadedmetadata',
        function seek() {
          audio.removeEventListener('loadedmetadata', seek);
          try {
            audio.currentTime = Math.min(state.time, Math.max(0, audio.duration - 0.2));
          } catch (e) {}
        },
        { once: true }
      );
    }
  }

  function updateUi() {
    var playing = !audio.paused && state.userEnabled;
    button.setAttribute('aria-pressed', String(playing));
    button.classList.toggle('is-playing', playing);
    if (eqContainer && eqLabel && eqIcon) {
      if (playing) {
        if (eqIcon.style) eqIcon.style.display = 'none';
        if (eqContainer.style) eqContainer.style.display = 'inline-flex';
        eqLabel.textContent = 'إيقاف الصوت';
        button.setAttribute('aria-label', 'إيقاف الصوت الخلفي');
        startEqLoop();
      } else {
        stopEqLoop();
        if (eqIcon.style) eqIcon.style.display = '';
        if (eqContainer.style) eqContainer.style.display = 'none';
        eqLabel.textContent = 'الصوت (اختياري)';
        button.setAttribute('aria-label', 'تشغيل الصوت الترحيبي (اختياري)');
      }
      return;
    }

    if (playing) {
      button.innerHTML =
        '<span class="audio-eq is-fallback-wave" aria-hidden="true">' +
        '<span class="audio-eq-bar"></span><span class="audio-eq-bar"></span><span class="audio-eq-bar"></span><span class="audio-eq-bar"></span><span class="audio-eq-bar"></span>' +
        '</span><span>إيقاف الصوت</span>';
      button.setAttribute('aria-label', 'إيقاف الصوت الخلفي');
    } else {
      button.innerHTML = '<span aria-hidden="true">🔇</span><span>الصوت (اختياري)</span>';
      button.setAttribute('aria-label', 'تشغيل الصوت الترحيبي (اختياري)');
    }
  }

  async function playUserRequested() {
    if (!sourceLoaded) setSource();
    if (api.isStoryPlaying()) {
      fadeAudioVolume(DUCKED_VOLUME, 200);
    } else {
      audio.volume = 1;
    }
    try {
      await audio.play();
      state.userEnabled = true;
      state.paused = false;
      save();
      updateUi();
    } catch (e) {
      if (state.track === 'welcome' && activeWelcomeSrc === WELCOME_V5_SRC && !triedWelcomeFallback) {
        triedWelcomeFallback = true;
        activeWelcomeSrc = WELCOME_FALLBACK_SRC;
        state.time = 0;
        setSource();
        try {
          await audio.play();
          state.userEnabled = true;
          state.paused = false;
          save(0);
          updateUi();
          return;
        } catch (err2) {}
      }
      state.paused = true;
      save();
      updateUi();
    }
  }

  function pauseAudio(preserveUserEnabled) {
    if (!audio.paused) {
      audio.pause();
    }
    stopEqLoop();
    state.paused = true;
    if (!preserveUserEnabled) {
      state.userEnabled = false;
    }
    save();
    updateUi();
  }

  audio.addEventListener('error', function () {
    if (state.track === 'welcome' && activeWelcomeSrc === WELCOME_V5_SRC && !triedWelcomeFallback) {
      triedWelcomeFallback = true;
      activeWelcomeSrc = WELCOME_FALLBACK_SRC;
      state.time = 0;
      setSource();
      if (state.userEnabled && !state.paused) {
        playUserRequested();
      }
    }
  });

  audio.addEventListener('ended', function () {
    if (state.track === 'welcome') {
      if (audioMode === 'welcome_only') {
        state.paused = true;
        state.time = 0;
        try {
          audio.currentTime = 0;
        } catch (e) {}
        save(0);
        updateUi();
        return;
      }
      state.track = 'song';
      state.time = 0;
      setSource();
      save(0);
      if (state.userEnabled) {
        playUserRequested();
      }
    }
  });

  audio.addEventListener('timeupdate', function () {
    if (!audio.paused) save();
  });
  audio.addEventListener('play', updateUi);
  audio.addEventListener('pause', updateUi);
  window.addEventListener('pagehide', function () {
    stopEqLoop();
    save();
  });

  // Pause background audio, story narration, and any SFX whenever any film/video starts playing
  function handleVideoPlay(e) {
    if (!e || !e.target || e.target.tagName !== 'VIDEO') return;
    if (!audio.paused) {
      pauseAudio(true);
    }
    if (activeStory && !activeStory.paused) {
      stopStoryInternal(true);
    }
    if (activeSfx && !activeSfx.paused) {
      try {
        activeSfx.pause();
      } catch (err) {}
      activeSfx = null;
    }
  }
  document.addEventListener('play', handleVideoPlay, true);
  document.addEventListener('playing', handleVideoPlay, true);

  // Only an explicit click on the audio button enables or mutes sound
  button.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.paused) {
      if (audio.ended) {
        try {
          audio.currentTime = 0;
        } catch (err) {}
      }
      playUserRequested();
    } else {
      pauseAudio(false);
    }
  });

  mountButton();
  updateUi();
})();
