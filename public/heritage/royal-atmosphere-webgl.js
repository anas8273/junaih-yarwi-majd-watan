/* ==========================================================================
   ROYAL DIRIYAH 2026 LIVING ATMOSPHERE ENGINE (WebGL2 Silk-Gold Shader + Motion)
   Zero dependencies · 100% CSP-safe (no eval) · prefers-reduced-motion aware
   ========================================================================== */
(function (global) {
  'use strict';

  var VS_SRC =
    '#version 300 es\n' +
    'in vec2 a_pos;\n' +
    'out vec2 v_uv;\n' +
    'void main() {\n' +
    '  v_uv = a_pos * 0.5 + 0.5;\n' +
    '  gl_Position = vec4(a_pos, 0.0, 1.0);\n' +
    '}\n';

  var FS_SRC =
    '#version 300 es\n' +
    'precision mediump float;\n' +
    'in vec2 v_uv;\n' +
    'out vec4 fragColor;\n' +
    'uniform float u_time;\n' +
    'uniform vec2 u_res;\n' +
    'uniform vec2 u_mouse;\n' +
    'uniform float u_scroll;\n' +
    'uniform float u_intensity;\n' +
    'float hash(vec2 p) {\n' +
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);\n' +
    '}\n' +
    'float noise(vec2 p) {\n' +
    '  vec2 i = floor(p);\n' +
    '  vec2 f = fract(p);\n' +
    '  vec2 u = f * f * (3.0 - 2.0 * f);\n' +
    '  return mix(\n' +
    '    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),\n' +
    '    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),\n' +
    '    u.y\n' +
    '  );\n' +
    '}\n' +
    'float fbm(vec2 p) {\n' +
    '  float v = 0.0;\n' +
    '  float a = 0.5;\n' +
    '  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);\n' +
    '  for (int i = 0; i < 4; i++) {\n' +
    '    v += a * noise(p);\n' +
    '    p = rot * p * 2.02;\n' +
    '    a *= 0.5;\n' +
    '  }\n' +
    '  return v;\n' +
    '}\n' +
    'void main() {\n' +
    '  vec2 uv = v_uv;\n' +
    '  float aspect = u_res.x / max(u_res.y, 1.0);\n' +
    '  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);\n' +
    '  vec2 m = vec2((u_mouse.x - 0.5) * aspect, (1.0 - u_mouse.y) - 0.5);\n' +
    '  float t = u_time * 0.16;\n' +
    '  float scrollShift = u_scroll * 0.45;\n' +
    '  // Flowing silk aurora ribbons (liquid gold + Saudi lavender)\n' +
    '  vec2 q = vec2(fbm(p * 1.45 + vec2(t, -t * 0.6 + scrollShift)), fbm(p * 1.65 + vec2(-t * 0.7, t * 0.5)));\n' +
    '  float wave = fbm(p * 1.9 + q * 1.85 + vec2(t * 0.4, scrollShift * 0.5));\n' +
    '  float ribbon = smoothstep(0.46, 0.84, wave);\n' +
    '  // Soft interactive pointer halo\n' +
    '  float distM = length(p - m);\n' +
    '  float pointerGlow = exp(-distM * distM * 5.2) * 0.42;\n' +
    '  // Shimmering floating golden starlight motes\n' +
    '  vec2 grid = uv * vec2(aspect * 18.0, 18.0) + vec2(0.0, -u_time * 0.28);\n' +
    '  vec2 cell = floor(grid);\n' +
    '  vec2 f = fract(grid) - 0.5;\n' +
    '  float rnd = hash(cell);\n' +
    '  float spark = 0.0;\n' +
    '  if (rnd > 0.86) {\n' +
    '    vec2 off = vec2(hash(cell + 13.7) - 0.5, hash(cell + 29.3) - 0.5) * 0.55;\n' +
    '    float d = length(f - off);\n' +
    '    float pulse = 0.55 + 0.45 * sin(u_time * (1.8 + rnd * 2.5) + rnd * 12.0);\n' +
    '    spark = smoothstep(0.11, 0.0, d) * pulse * 0.75;\n' +
    '  }\n' +
    '  vec3 colGold = vec3(0.98, 0.84, 0.52);\n' +
    '  vec3 colLavender = vec3(0.76, 0.56, 0.98);\n' +
    '  vec3 colWarm = vec3(1.0, 0.94, 0.78);\n' +
    '  float mixFactor = clamp(0.42 + 0.38 * sin(u_scroll * 2.2 + uv.x * 2.4 + t), 0.0, 1.0);\n' +
    '  vec3 aurora = mix(colLavender, colGold, mixFactor);\n' +
    '  vec3 color = aurora * ribbon * 0.34 + mix(colGold, colLavender, 0.35) * pointerGlow + colWarm * spark;\n' +
    '  float alpha = clamp((ribbon * 0.28 + pointerGlow * 0.52 + spark * 0.72) * u_intensity, 0.0, 0.72);\n' +
    '  fragColor = vec4(color * alpha, alpha);\n' +
    '}\n';

  function isReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function createShader(gl, type, source) {
    var sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function mountSilkShader(canvas, intensity) {
    if (!canvas || isReducedMotion()) return null;
    var gl = null;
    try {
      gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    } catch (e) { gl = null; }
    if (!gl) return null;

    var vs = createShader(gl, gl.VERTEX_SHADER, VS_SRC);
    var fs = createShader(gl, gl.FRAGMENT_SHADER, FS_SRC);
    if (!vs || !fs) return null;

    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    var aPos = gl.getAttribLocation(prog, 'a_pos');
    var uTime = gl.getUniformLocation(prog, 'u_time');
    var uRes = gl.getUniformLocation(prog, 'u_res');
    var uMouse = gl.getUniformLocation(prog, 'u_mouse');
    var uScroll = gl.getUniformLocation(prog, 'u_scroll');
    var uIntensity = gl.getUniformLocation(prog, 'u_intensity');

    var mx = 0.5, my = 0.45, tmx = 0.5, tmy = 0.45;
    var active = true;
    var rafId = 0;
    var startTs = performance.now();

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(global.devicePixelRatio || 1, 1.5);
      var w = Math.max(2, Math.floor((rect.width || global.innerWidth) * dpr * 0.65));
      var h = Math.max(2, Math.floor((rect.height || global.innerHeight) * dpr * 0.65));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function onPointer(e) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      tmx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      tmy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    }

    global.addEventListener('pointermove', onPointer, { passive: true });
    global.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', function () {
      active = !document.hidden;
      if (active && !rafId) rafId = requestAnimationFrame(render);
    });

    if ('IntersectionObserver' in global) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (ent) {
          active = ent.isIntersecting && !document.hidden;
          if (active && !rafId) rafId = requestAnimationFrame(render);
        });
      }, { threshold: 0.01 });
      io.observe(canvas);
    }

    resize();
    function render(now) {
      rafId = 0;
      if (!active) return;
      mx += (tmx - mx) * 0.06;
      my += (tmy - my) * 0.06;
      var maxS = Math.max(1, document.documentElement.scrollHeight - global.innerHeight);
      var sc = Math.min(1, Math.max(0, (global.scrollY || 0) / maxS));

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(uTime, (now - startTs) * 0.001);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, mx, my);
      gl.uniform1f(uScroll, sc);
      gl.uniform1f(uIntensity, typeof intensity === 'number' ? intensity : 0.92);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = requestAnimationFrame(render);
    }
    rafId = requestAnimationFrame(render);
    return { resize: resize };
  }

  function initMagneticButtons() {
    if (isReducedMotion()) return;
    document.querySelectorAll('.magnetic-btn').forEach(function (btn) {
      if (btn.dataset.magBound) return;
      btn.dataset.magBound = '1';
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var dx = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2)) * 7;
        var dy = ((e.clientY - (r.top + r.height / 2)) / (r.height / 2)) * 5;
        btn.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) scale(1.02)';
      }, { passive: true });
      btn.addEventListener('pointerleave', function () {
        btn.style.transform = '';
      }, { passive: true });
    });
  }

  function init3DTiltCards() {
    if (isReducedMotion()) return;
    document.querySelectorAll('[data-tilt-card]').forEach(function (card) {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = '1';
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var nx = ((e.clientX - r.left) / r.width) * 2 - 1;
        var ny = ((e.clientY - r.top) / r.height) * 2 - 1;
        card.style.setProperty('--rx', (-ny * 5.2).toFixed(2) + 'deg');
        card.style.setProperty('--ry', (nx * 5.8).toFixed(2) + 'deg');
        card.style.setProperty('--mx', (((nx + 1) * 50)).toFixed(1) + '%');
        card.style.setProperty('--my', (((ny + 1) * 50)).toFixed(1) + '%');
      }, { passive: true });
      card.addEventListener('pointerleave', function () {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      }, { passive: true });
    });
  }

  function initAmbientVideos() {
    var reduced = isReducedMotion();
    var videos = Array.from(document.querySelectorAll('video.ambient-bg-video'));
    if (!videos.length) return;
    videos.forEach(function (v) {
      v.muted = true;
      v.defaultMuted = true;
      v.playsInline = true;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      if (reduced) {
        try { v.pause(); } catch (e) {}
      }
    });
    if (reduced) return;

    if ('IntersectionObserver' in global) {
      var vio = new IntersectionObserver(function (entries) {
        entries.forEach(function (ent) {
          var vid = ent.target;
          if (ent.isIntersecting) {
            var p = vid.play();
            if (p && typeof p.catch === 'function') p.catch(function () {});
          } else {
            try { vid.pause(); } catch (e) {}
          }
        });
      }, { rootMargin: '120px 0px', threshold: 0.02 });
      videos.forEach(function (v) { vio.observe(v); });
    } else {
      videos.forEach(function (v) {
        var p = v.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      });
    }
  }

  function init() {
    var gateCanvas = document.getElementById('openingShaderCanvas');
    if (gateCanvas) mountSilkShader(gateCanvas, 0.96);
    var globalCanvas = document.getElementById('ambientSilkCanvas');
    if (globalCanvas) mountSilkShader(globalCanvas, 0.68);
    initMagneticButtons();
    init3DTiltCards();
    initAmbientVideos();
  }

  global.JunaihAtmosphereFX = { init: init, mountSilkShader: mountSilkShader };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
