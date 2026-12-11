(function () {
  'use strict';

  var MAX_TILT_DEG = 15;
  var LERP_FACTOR = 0.16;
  var REST_EPSILON = 0.03;

  var boundMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var activeStates = [];
  var rafId = 0;

  var reducedMotionQuery = null;
  var isReducedMotion = false;

  function syncReducedMotion(ev) {
    try {
      if (ev && typeof ev.matches === 'boolean') {
        isReducedMotion = ev.matches;
      } else if (typeof window.matchMedia === 'function') {
        if (!reducedMotionQuery) {
          reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
          if (typeof reducedMotionQuery.addEventListener === 'function') {
            reducedMotionQuery.addEventListener('change', syncReducedMotion);
          } else if (typeof reducedMotionQuery.addListener === 'function') {
            reducedMotionQuery.addListener(syncReducedMotion);
          }
        }
        isReducedMotion = Boolean(reducedMotionQuery.matches);
      }
    } catch (e) {
      isReducedMotion = false;
    }

    if (isReducedMotion) {
      // Immediately flatten all active coins when reduced motion is enabled
      for (var i = 0; i < activeStates.length; i++) {
        resetStateImmediate(activeStates[i]);
      }
      stopLoop();
    }
  }

  function injectStyles() {
    try {
      if (!document || !document.head || typeof document.head.appendChild !== 'function') return;
      if (document.getElementById('junaih-coin3d-engine-style')) return;
      var style = document.createElement('style');
      style.id = 'junaih-coin3d-engine-style';
      style.textContent =
        ':where([data-coin-3d]){' +
          '--tilt-x:0deg;--tilt-y:0deg;--glint-x:50%;--glint-y:50%;--glint-o:0;' +
          'position:relative;perspective:1100px;-webkit-perspective:1100px;' +
          'transform-style:preserve-3d;-webkit-transform-style:preserve-3d;' +
          'touch-action:manipulation;' +
        '}' +
        ':where([data-coin-3d] .coin3d-rotor){' +
          'position:relative;display:block;width:100%;height:100%;border-radius:50%;' +
          'transform-style:preserve-3d;-webkit-transform-style:preserve-3d;' +
          'transform:rotateX(var(--tilt-x,0deg)) rotateY(var(--tilt-y,0deg));' +
          '-webkit-transform:rotateX(var(--tilt-x,0deg)) rotateY(var(--tilt-y,0deg));' +
          'transition:transform 620ms cubic-bezier(0.22,1,0.36,1);' +
          'will-change:transform;' +
        '}' +
        ':where([data-coin-3d].is-tilting .coin3d-rotor){' +
          'transition:none;' +
        '}' +
        ':where([data-coin-3d].is-flipped .coin3d-rotor){' +
          'transform:rotateX(var(--tilt-x,0deg)) rotateY(calc(180deg + var(--tilt-y,0deg)));' +
          '-webkit-transform:rotateX(var(--tilt-x,0deg)) rotateY(calc(180deg + var(--tilt-y,0deg)));' +
        '}' +
        ':where([data-coin-3d] .coin3d-face){' +
          'position:absolute;inset:0;border-radius:50%;overflow:hidden;' +
          'backface-visibility:hidden;-webkit-backface-visibility:hidden;' +
        '}' +
        ':where([data-coin-3d] .coin3d-face--front){' +
          'transform:rotateY(0deg) translateZ(1px);-webkit-transform:rotateY(0deg) translateZ(1px);' +
        '}' +
        ':where([data-coin-3d] .coin3d-face--back){' +
          'transform:rotateY(180deg) translateZ(1px);-webkit-transform:rotateY(180deg) translateZ(1px);' +
        '}' +
        /* WebKit / iOS Safari backface visibility failsafe */
        ':where([data-coin-3d].is-flipped .coin3d-face--front){' +
          'opacity:0;visibility:hidden;transition:opacity 120ms linear 180ms,visibility 0s linear 300ms;' +
        '}' +
        ':where([data-coin-3d]:not(.is-flipped) .coin3d-face--front){' +
          'opacity:1;visibility:visible;transition:opacity 120ms linear 180ms,visibility 0s linear 0s;' +
        '}' +
        ':where([data-coin-3d]:not(.is-flipped) .coin3d-face--back){' +
          'opacity:0;visibility:hidden;transition:opacity 120ms linear 180ms,visibility 0s linear 300ms;' +
        '}' +
        ':where([data-coin-3d].is-flipped .coin3d-face--back){' +
          'opacity:1;visibility:visible;transition:opacity 120ms linear 180ms,visibility 0s linear 0s;' +
        '}' +
        /* Dynamic metallic specular sheen layer (24K champagne gold & 18K lavender-gold) */
        ':where([data-coin-3d] .coin3d-glint){' +
          'position:absolute;inset:0;border-radius:50%;pointer-events:none;z-index:4;' +
          'opacity:var(--glint-o,0);mix-blend-mode:screen;' +
          'background:radial-gradient(circle at var(--glint-x,50%) var(--glint-y,50%),' +
            'rgba(255,247,214,0.82) 0%,rgba(247,223,148,0.42) 24%,rgba(212,155,42,0.12) 48%,transparent 72%);' +
          'transition:opacity 220ms ease;' +
        '}' +
        ':where([data-coin-3d][data-coin-alloy="purple"] .coin3d-glint){' +
          'background:radial-gradient(circle at var(--glint-x,50%) var(--glint-y,50%),' +
            'rgba(255,245,255,0.84) 0%,rgba(217,167,255,0.48) 24%,rgba(247,223,148,0.18) 46%,transparent 72%);' +
        '}' +
        '@media (prefers-reduced-motion:reduce){' +
          ':where([data-coin-3d] .coin3d-rotor){transition:none!important;transform:none!important;-webkit-transform:none!important;}' +
          ':where([data-coin-3d].is-flipped .coin3d-rotor){transform:rotateY(180deg)!important;-webkit-transform:rotateY(180deg)!important;}' +
          ':where([data-coin-3d] .coin3d-face--front),:where([data-coin-3d] .coin3d-face--back){transition:none!important;}' +
          ':where([data-coin-3d] .coin3d-glint){display:none!important;}' +
        '}';
      document.head.appendChild(style);
    } catch (e) {}
  }

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function detectAlloy(btn) {
    var explicit =
      (btn.getAttribute && (btn.getAttribute('data-coin-alloy') || btn.getAttribute('data-coin-metal') || btn.getAttribute('data-coin'))) ||
      '';
    if (/purple|lavender|18k|gp/i.test(explicit)) return 'purple';
    if (/yellow|gold|24k|gy/i.test(explicit)) return 'yellow';
    if (btn.className && /purple|lavender/i.test(String(btn.className))) return 'purple';
    try {
      var img = btn.querySelector && btn.querySelector('img');
      if (img && /gp-/i.test(img.getAttribute('src') || '')) return 'purple';
    } catch (e) {}
    return 'yellow';
  }

  function ensureGlintLayers(btn) {
    try {
      var rotor = btn.querySelector ? btn.querySelector('.coin3d-rotor') : null;
      if (!rotor || typeof document.createElement !== 'function') return;
      if (!btn.getAttribute('data-coin-alloy')) {
        btn.setAttribute('data-coin-alloy', detectAlloy(btn));
      }
      var faces = rotor.querySelectorAll ? rotor.querySelectorAll('.coin3d-face') : [];
      if (faces && faces.length) {
        for (var i = 0; i < faces.length; i++) {
          if (!faces[i].querySelector('.coin3d-glint')) {
            var glint = document.createElement('span');
            glint.className = 'coin3d-glint';
            glint.setAttribute('aria-hidden', 'true');
            faces[i].appendChild(glint);
          }
        }
      } else if (!rotor.querySelector('.coin3d-glint')) {
        var singleGlint = document.createElement('span');
        singleGlint.className = 'coin3d-glint';
        singleGlint.setAttribute('aria-hidden', 'true');
        rotor.appendChild(singleGlint);
      }
    } catch (e) {}
  }

  function applyVars(st) {
    var el = st.el;
    if (!el || !el.style || typeof el.style.setProperty !== 'function') return;
    el.style.setProperty('--tilt-x', st.curX.toFixed(2) + 'deg');
    el.style.setProperty('--tilt-y', st.curY.toFixed(2) + 'deg');
    el.style.setProperty('--glint-x', st.curGX.toFixed(1) + '%');
    el.style.setProperty('--glint-y', st.curGY.toFixed(1) + '%');
    el.style.setProperty('--glint-o', st.curGO.toFixed(3));
  }

  function resetStateImmediate(st) {
    st.curX = 0;
    st.curY = 0;
    st.tgtX = 0;
    st.tgtY = 0;
    st.curGX = 50;
    st.curGY = 50;
    st.tgtGX = 50;
    st.tgtGY = 50;
    st.curGO = 0;
    st.tgtGO = 0;
    st.hovering = false;
    if (st.el && st.el.classList) {
      st.el.classList.remove('is-tilting');
    }
    applyVars(st);
  }

  function stopLoop() {
    if (rafId && typeof window.cancelAnimationFrame === 'function') {
      try {
        window.cancelAnimationFrame(rafId);
      } catch (e) {}
    }
    rafId = 0;
  }

  function scheduleLoop() {
    if (rafId || isReducedMotion || typeof window.requestAnimationFrame !== 'function') return;
    rafId = window.requestAnimationFrame(tick);
  }

  function tick() {
    rafId = 0;
    if (isReducedMotion) return;

    var anyMoving = false;
    for (var i = activeStates.length - 1; i >= 0; i--) {
      var st = activeStates[i];
      if (!st.el || (document.documentElement && typeof document.documentElement.contains === 'function' && !document.documentElement.contains(st.el))) {
        activeStates.splice(i, 1);
        continue;
      }

      st.curX += (st.tgtX - st.curX) * LERP_FACTOR;
      st.curY += (st.tgtY - st.curY) * LERP_FACTOR;
      st.curGX += (st.tgtGX - st.curGX) * LERP_FACTOR;
      st.curGY += (st.tgtGY - st.curGY) * LERP_FACTOR;
      st.curGO += (st.tgtGO - st.curGO) * LERP_FACTOR;

      var dx = Math.abs(st.tgtX - st.curX);
      var dy = Math.abs(st.tgtY - st.curY);
      var dgo = Math.abs(st.tgtGO - st.curGO);

      if (!st.hovering && dx < REST_EPSILON && dy < REST_EPSILON && dgo < 0.008) {
        st.curX = st.tgtX;
        st.curY = st.tgtY;
        st.curGX = st.tgtGX;
        st.curGY = st.tgtGY;
        st.curGO = st.tgtGO;
        if (st.el.classList) st.el.classList.remove('is-tilting');
        applyVars(st);
        activeStates.splice(i, 1);
      } else {
        applyVars(st);
        anyMoving = true;
      }
    }

    if (anyMoving) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function activateState(st) {
    if (activeStates.indexOf(st) === -1) {
      activeStates.push(st);
    }
    scheduleLoop();
  }

  function updateTargetFromClientPoint(st, clientX, clientY) {
    if (isReducedMotion) return;
    var rect = st.el.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;

    var nx = clamp((clientX - rect.left) / rect.width, 0, 1);
    var ny = clamp((clientY - rect.top) / rect.height, 0, 1);

    // Center-relative (-1 to +1)
    var rx = (nx - 0.5) * 2;
    var ry = (ny - 0.5) * 2;

    // Natural physical tilt: pointer at top-right tips top-right away/toward light cleanly
    st.tgtY = clamp(rx * MAX_TILT_DEG, -MAX_TILT_DEG, MAX_TILT_DEG);
    st.tgtX = clamp(-ry * MAX_TILT_DEG, -MAX_TILT_DEG, MAX_TILT_DEG);

    // Specular highlight tracks pointer; invert X when coin is flipped so light stays true on back face
    var isFlipped = Boolean(st.el.classList && st.el.classList.contains('is-flipped'));
    st.tgtGX = clamp((isFlipped ? 1 - nx : nx) * 100, 4, 96);
    st.tgtGY = clamp(ny * 100, 4, 96);

    var distFromCenter = Math.min(1, Math.sqrt(rx * rx + ry * ry));
    st.tgtGO = 0.34 + distFromCenter * 0.52;

    st.hovering = true;
    if (st.el.classList) st.el.classList.add('is-tilting');
    activateState(st);
  }

  function releaseTilt(st) {
    st.hovering = false;
    st.tgtX = 0;
    st.tgtY = 0;
    st.tgtGX = 50;
    st.tgtGY = 50;
    st.tgtGO = 0;
    if (isReducedMotion) {
      resetStateImmediate(st);
      return;
    }
    activateState(st);
  }

  function triggerFlipFlash(st) {
    if (isReducedMotion || !st) return;
    st.curGX = 18;
    st.curGY = 22;
    st.curGO = 0.78;
    st.tgtGX = 82;
    st.tgtGY = 78;
    st.tgtGO = st.hovering ? 0.5 : 0;
    applyVars(st);
    activateState(st);
  }

  function bindCoin(btn) {
    if (!btn || btn.nodeType !== 1) return null;
    if (boundMap && boundMap.has(btn)) return boundMap.get(btn);
    if (btn.dataset && btn.dataset.coin3dBound === '1') return null;

    ensureGlintLayers(btn);

    var st = {
      el: btn,
      curX: 0,
      curY: 0,
      tgtX: 0,
      tgtY: 0,
      curGX: 50,
      curGY: 50,
      tgtGX: 50,
      tgtGY: 50,
      curGO: 0,
      tgtGO: 0,
      hovering: false,
      handlers: {},
    };

    applyVars(st);

    function onPointerEnter(e) {
      if (isReducedMotion || !e) return;
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        updateTargetFromClientPoint(st, e.clientX, e.clientY);
      }
    }

    function onPointerMove(e) {
      if (isReducedMotion || !e) return;
      if (e.pointerType === 'touch' && e.buttons === 0) return;
      updateTargetFromClientPoint(st, e.clientX, e.clientY);
    }

    function onPointerDown(e) {
      if (isReducedMotion || !e) return;
      updateTargetFromClientPoint(st, e.clientX, e.clientY);
    }

    function onPointerEnd() {
      releaseTilt(st);
    }

    function onTouchMove(e) {
      if (isReducedMotion || !e || !e.touches || !e.touches.length) return;
      var t = e.touches[0];
      updateTargetFromClientPoint(st, t.clientX, t.clientY);
    }

    function onTouchEnd() {
      releaseTilt(st);
    }

    function onAutoClick() {
      // Only auto-flip if button opted into self-managed flipping via data-coin-3d="auto"
      // (so views with inline onclick="flipHeroCoin(this)" never double-flip!)
      if (btn.getAttribute('data-coin-3d') === 'auto') {
        api.flip(btn);
      }
    }

    btn.addEventListener('pointerenter', onPointerEnter, { passive: true });
    btn.addEventListener('pointermove', onPointerMove, { passive: true });
    btn.addEventListener('pointerdown', onPointerDown, { passive: true });
    btn.addEventListener('pointerleave', onPointerEnd, { passive: true });
    btn.addEventListener('pointercancel', onPointerEnd, { passive: true });
    btn.addEventListener('blur', onPointerEnd, { passive: true });
    btn.addEventListener('touchmove', onTouchMove, { passive: true });
    btn.addEventListener('touchend', onTouchEnd, { passive: true });
    btn.addEventListener('touchcancel', onTouchEnd, { passive: true });
    btn.addEventListener('click', onAutoClick);

    st.handlers = {
      onPointerEnter: onPointerEnter,
      onPointerMove: onPointerMove,
      onPointerDown: onPointerDown,
      onPointerEnd: onPointerEnd,
      onTouchMove: onTouchMove,
      onTouchEnd: onTouchEnd,
      onAutoClick: onAutoClick,
    };

    if (btn.dataset) btn.dataset.coin3dBound = '1';
    if (boundMap) boundMap.set(btn, st);
    return st;
  }

  function flipCoin(btn) {
    if (!btn || btn.nodeType !== 1) return false;
    var st = (boundMap && boundMap.get(btn)) || bindCoin(btn);

    // Ensure CSS transition runs smoothly during the 180-degree flip
    if (btn.classList) {
      btn.classList.remove('is-tilting');
    }

    var flipped = Boolean(btn.classList && btn.classList.toggle('is-flipped'));
    if (typeof btn.setAttribute === 'function') {
      btn.setAttribute('aria-pressed', String(flipped));
    }

    var rotor = btn.querySelector ? btn.querySelector('.coin3d-rotor') : null;
    if (rotor && rotor.classList) {
      rotor.classList.toggle('is-flipped', flipped);
    }

    if (st) {
      // Ease tilt gently to neutral during flip + sweep metallic glint
      st.tgtX = 0;
      st.tgtY = 0;
      if (isReducedMotion) {
        resetStateImmediate(st);
      } else {
        triggerFlipFlash(st);
      }
    }

    // Optional whisper-soft chime ONLY when user opted in to audio
    try {
      if (window.JunaihAudio && typeof window.JunaihAudio.playChime === 'function') {
        window.JunaihAudio.playChime('flip');
      }
    } catch (e) {}

    return flipped;
  }

  function initCoins(root) {
    syncReducedMotion();
    injectStyles();
    var scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    if (!scope || typeof scope.querySelectorAll !== 'function') return 0;
    var nodes = scope.querySelectorAll('[data-coin-3d]');
    var count = 0;
    for (var i = 0; i < nodes.length; i++) {
      if (bindCoin(nodes[i])) count++;
    }
    return count;
  }

  function destroyCoin(btn) {
    if (!btn || !boundMap || !boundMap.has(btn)) return;
    var st = boundMap.get(btn);
    var h = st.handlers || {};
    btn.removeEventListener('pointerenter', h.onPointerEnter);
    btn.removeEventListener('pointermove', h.onPointerMove);
    btn.removeEventListener('pointerdown', h.onPointerDown);
    btn.removeEventListener('pointerleave', h.onPointerEnd);
    btn.removeEventListener('pointercancel', h.onPointerEnd);
    btn.removeEventListener('blur', h.onPointerEnd);
    btn.removeEventListener('touchmove', h.onTouchMove);
    btn.removeEventListener('touchend', h.onTouchEnd);
    btn.removeEventListener('touchcancel', h.onTouchEnd);
    btn.removeEventListener('click', h.onAutoClick);
    resetStateImmediate(st);
    var idx = activeStates.indexOf(st);
    if (idx !== -1) activeStates.splice(idx, 1);
    if (btn.dataset) delete btn.dataset.coin3dBound;
    boundMap.delete(btn);
  }

  var api = {
    init: initCoins,
    flip: flipCoin,
    destroy: destroyCoin,
  };

  window.JunaihCoin3D = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        initCoins(document);
      });
    } else {
      initCoins(document);
    }
  }
})();
