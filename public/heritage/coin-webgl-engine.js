(function () {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var SEGMENTS = 128;
  var THICKNESS_RATIO = 0.088;
  var UV_INSET = 0.494;
  var DEFAULT_ASSETS = {
    yellow: { front: '/heritage/gy-mint.png', back: '/heritage/gy-royal.png' },
    purple: { front: '/heritage/gp-mint.png', back: '/heritage/gp-royal.png' },
  };

  var instances = typeof WeakMap === 'function' ? new WeakMap() : null;
  var activeList = [];
  var rafId = 0;
  var webgl2Support = null;
  var reducedMotionQuery = null;
  var isReducedMotion = false;
  var currentDispatchEvent = null;

  // --- GLSL ES 3.00 Shaders (Zero eval, GPU Sobel Relief + Blinn-Phong + Fresnel + Reeded Edge) ---
  var COIN_VS =
    '#version 300 es\n' +
    'precision highp float;\n' +
    'layout(location=0) in vec3 aPos;\n' +
    'layout(location=1) in vec3 aNorm;\n' +
    'layout(location=2) in vec2 aUv;\n' +
    'layout(location=3) in float aTheta;\n' +
    'layout(location=4) in float aPart;\n' +
    'uniform mat4 uMVP;\n' +
    'uniform mat4 uModel;\n' +
    'out vec3 vWorldPos;\n' +
    'out vec3 vNormal;\n' +
    'out vec2 vUv;\n' +
    'out float vTheta;\n' +
    'out float vPart;\n' +
    'out float vLocalZ;\n' +
    'void main(){\n' +
    '  vec4 wp=uModel*vec4(aPos,1.0);\n' +
    '  vWorldPos=wp.xyz;\n' +
    '  vNormal=normalize(mat3(uModel)*aNorm);\n' +
    '  vUv=aUv;\n' +
    '  vTheta=aTheta;\n' +
    '  vPart=aPart;\n' +
    '  vLocalZ=aPos.z;\n' +
    '  gl_Position=uMVP*vec4(aPos,1.0);\n' +
    '}\n';

  var COIN_FS =
    '#version 300 es\n' +
    'precision highp float;\n' +
    'in vec3 vWorldPos;\n' +
    'in vec3 vNormal;\n' +
    'in vec2 vUv;\n' +
    'in float vTheta;\n' +
    'in float vPart;\n' +
    'in float vLocalZ;\n' +
    'uniform sampler2D uFrontTex;\n' +
    'uniform sampler2D uBackTex;\n' +
    'uniform mat4 uModel;\n' +
    'uniform vec3 uCamPos;\n' +
    'uniform vec3 uLightPos;\n' +
    'uniform float uAlloy;\n' +
    'uniform float uTime;\n' +
    'out vec4 fragColor;\n' +
    'float luma(vec3 c){return dot(c,vec3(0.299,0.587,0.114));}\n' +
    'vec2 sobelGrad(sampler2D t,vec2 uv){\n' +
    '  vec2 tx=1.0/vec2(textureSize(t,0));\n' +
    '  float tl=luma(texture(t,uv+vec2(-tx.x, tx.y)).rgb);\n' +
    '  float tc=luma(texture(t,uv+vec2( 0.0,  tx.y)).rgb);\n' +
    '  float tr=luma(texture(t,uv+vec2( tx.x, tx.y)).rgb);\n' +
    '  float ml=luma(texture(t,uv+vec2(-tx.x, 0.0 )).rgb);\n' +
    '  float mr=luma(texture(t,uv+vec2( tx.x, 0.0 )).rgb);\n' +
    '  float bl=luma(texture(t,uv+vec2(-tx.x,-tx.y)).rgb);\n' +
    '  float bc=luma(texture(t,uv+vec2( 0.0, -tx.y)).rgb);\n' +
    '  float br=luma(texture(t,uv+vec2( tx.x,-tx.y)).rgb);\n' +
    '  float dx=(tr+2.0*mr+br)-(tl+2.0*ml+bl);\n' +
    '  float dy=(tl+2.0*tc+tr)-(bl+2.0*bc+br);\n' +
    '  return vec2(dx,dy);\n' +
    '}\n' +
    'void main(){\n' +
    '  vec3 V=normalize(uCamPos-vWorldPos);\n' +
    '  vec3 L1=normalize(uLightPos-vWorldPos);\n' +
    '  vec3 L2=normalize(vec3(-1.6,-1.0,1.9)-vWorldPos);\n' +
    '  vec3 L3=normalize(vec3(0.3,2.0,-0.8)-vWorldPos);\n' +
    '  vec3 goldSpec=vec3(1.0,0.949,0.737);\n' +
    '  vec3 goldRim=vec3(0.910,0.757,0.353);\n' +
    '  vec3 purpSpec=vec3(0.914,0.769,1.0);\n' +
    '  vec3 purpDeep=vec3(0.620,0.322,0.878);\n' +
    '  vec3 specCol=mix(goldSpec,purpSpec,uAlloy*0.72);\n' +
    '  vec3 rimCol=mix(goldRim,mix(purpSpec,goldRim,0.45),uAlloy);\n' +
    '  mat3 rotM=mat3(uModel);\n' +
    '  if(vPart>1.5){\n' +
    '    float groove=sin(vTheta*140.0);\n' +
    '    float dGroove=cos(vTheta*140.0);\n' +
    '    vec3 tanLocal=vec3(-sin(vTheta),cos(vTheta),0.0);\n' +
    '    vec3 T=normalize(rotM*tanLocal);\n' +
    '    vec3 N=normalize(vNormal+T*(dGroove*0.58));\n' +
    '    float bevel=smoothstep(0.088,0.068,abs(vLocalZ));\n' +
    '    vec3 edgeBase=mix(vec3(0.84,0.64,0.21),mix(vec3(0.76,0.56,0.28),vec3(0.58,0.34,0.74),0.36),uAlloy);\n' +
    '    edgeBase*=(0.74+0.26*groove)*(0.86+0.14*bevel);\n' +
    '    float diff1=max(dot(N,L1),0.0);\n' +
    '    float diff2=max(dot(N,L2),0.0);\n' +
    '    vec3 H1=normalize(L1+V);\n' +
    '    vec3 H2=normalize(L2+V);\n' +
    '    float sp1=pow(max(dot(N,H1),0.0),52.0);\n' +
    '    float sp2=pow(max(dot(N,H2),0.0),24.0);\n' +
    '    float fres=pow(1.0-max(dot(N,V),0.0),2.6);\n' +
    '    vec3 col=edgeBase*(0.42+0.68*diff1+0.28*diff2)+specCol*(sp1*0.95+sp2*0.35)+rimCol*(fres*0.42);\n' +
    '    fragColor=vec4(col,1.0);\n' +
    '    return;\n' +
    '  }\n' +
    '  bool isBack=vPart>0.5;\n' +
    '  vec4 tex=isBack?texture(uBackTex,vUv):texture(uFrontTex,vUv);\n' +
    '  vec2 g=isBack?sobelGrad(uBackTex,vUv):sobelGrad(uFrontTex,vUv);\n' +
    '  vec3 T=normalize(rotM*(isBack?vec3(-1.0,0.0,0.0):vec3(1.0,0.0,0.0)));\n' +
    '  vec3 B=normalize(rotM*vec3(0.0,1.0,0.0));\n' +
    '  vec3 N=normalize(vNormal+T*(-g.x*1.55)+B*(-g.y*1.55));\n' +
    '  float diff1=max(dot(N,L1),0.0);\n' +
    '  float diff2=max(dot(N,L2),0.0);\n' +
    '  float diff3=max(dot(N,L3),0.0);\n' +
    '  vec3 H1=normalize(L1+V);\n' +
    '  vec3 H2=normalize(L2+V);\n' +
    '  float spTight=pow(max(dot(N,H1),0.0),56.0);\n' +
    '  float spBroad=pow(max(dot(N,H1),0.0),14.0);\n' +
    '  float spFill=pow(max(dot(N,H2),0.0),22.0);\n' +
    '  float fres=pow(1.0-max(dot(N,V),0.0),3.1);\n' +
    '  float sweep=exp(-pow((vUv.x*0.7+vUv.y*0.7)-(0.65+0.22*sin(uTime*0.55)),2.0)*22.0)*0.11;\n' +
    '  vec3 base=mix(mix(goldRim,purpDeep,uAlloy*0.6),tex.rgb,smoothstep(0.08,0.45,tex.a));\n' +
    '  vec3 fillTint=mix(vec3(1.0,0.88,0.62),vec3(0.86,0.68,1.0),uAlloy);\n' +
    '  vec3 lit=base*(0.80+0.18*diff1+0.05*diff2+0.02*diff3);\n' +
    '  lit+=specCol*(spTight*0.24+spBroad*0.04+sweep*0.45)+fillTint*(spFill*0.05)+rimCol*(fres*0.16);\n' +
    '  lit=lit/(1.0+max(lit-0.90,0.0)*0.90);\n' +
    '  fragColor=vec4(lit,1.0);\n' +
    '}\n';

  var LOUPE_VS =
    '#version 300 es\n' +
    'precision highp float;\n' +
    'const vec2 P[4]=vec2[4](vec2(-1.0,-1.0),vec2(1.0,-1.0),vec2(-1.0,1.0),vec2(1.0,1.0));\n' +
    'out vec2 vScreen;\n' +
    'void main(){vec2 p=P[gl_VertexID];vScreen=p*0.5+0.5;gl_Position=vec4(p,0.0,1.0);}\n';

  var LOUPE_FS =
    '#version 300 es\n' +
    'precision highp float;\n' +
    'in vec2 vScreen;\n' +
    'uniform sampler2D uTex;\n' +
    'uniform vec2 uFocus;\n' +
    'uniform vec2 uLightDir;\n' +
    'uniform float uZoom;\n' +
    'uniform float uAlloy;\n' +
    'uniform float uAspect;\n' +
    'out vec4 fragColor;\n' +
    'float luma(vec3 c){return dot(c,vec3(0.299,0.587,0.114));}\n' +
    'void main(){\n' +
    '  vec2 d=vScreen-vec2(0.5);\n' +
    '  if(uAspect>1.0) d.x*=uAspect; else d.y/=max(uAspect,0.01);\n' +
    '  float rad=length(d);\n' +
    '  if(rad>0.495) discard;\n' +
    '  vec2 uv=uFocus+d/uZoom;\n' +
    '  vec2 cDist=uv-vec2(0.5);\n' +
    '  float inCoin=1.0-smoothstep(0.485,0.502,length(cDist));\n' +
    '  vec4 tex=texture(uTex,clamp(uv,0.004,0.996));\n' +
    '  vec2 tx=1.0/vec2(textureSize(uTex,0));\n' +
    '  float tl=luma(texture(uTex,clamp(uv+vec2(-tx.x, tx.y),0.004,0.996)).rgb);\n' +
    '  float tc=luma(texture(uTex,clamp(uv+vec2( 0.0,  tx.y),0.004,0.996)).rgb);\n' +
    '  float tr=luma(texture(uTex,clamp(uv+vec2( tx.x, tx.y),0.004,0.996)).rgb);\n' +
    '  float ml=luma(texture(uTex,clamp(uv+vec2(-tx.x, 0.0 ),0.004,0.996)).rgb);\n' +
    '  float mr=luma(texture(uTex,clamp(uv+vec2( tx.x, 0.0 ),0.004,0.996)).rgb);\n' +
    '  float bl=luma(texture(uTex,clamp(uv+vec2(-tx.x,-tx.y),0.004,0.996)).rgb);\n' +
    '  float bc=luma(texture(uTex,clamp(uv+vec2( 0.0, -tx.y),0.004,0.996)).rgb);\n' +
    '  float br=luma(texture(uTex,clamp(uv+vec2( tx.x,-tx.y),0.004,0.996)).rgb);\n' +
    '  float dx=(tr+2.0*mr+br)-(tl+2.0*ml+bl);\n' +
    '  float dy=(tl+2.0*tc+tr)-(bl+2.0*bc+br);\n' +
    '  vec3 N=normalize(vec3(-dx*3.1,-dy*3.1,1.0));\n' +
    '  vec3 V=vec3(0.0,0.0,1.0);\n' +
    '  vec3 L=normalize(vec3(uLightDir.x,uLightDir.y,0.34));\n' +
    '  float diff=max(dot(N,L),0.0);\n' +
    '  float shadow=smoothstep(-0.35,0.65,dot(N,L));\n' +
    '  vec3 H=normalize(L+V);\n' +
    '  float spec=pow(max(dot(N,H),0.0),36.0);\n' +
    '  float edgeGlow=smoothstep(0.455,0.492,rad);\n' +
    '  float vig=1.0-smoothstep(0.32,0.495,rad)*0.42;\n' +
    '  vec3 beamCol=mix(vec3(1.0,0.93,0.68),vec3(0.92,0.77,1.0),uAlloy*0.65);\n' +
    '  vec3 vault=vec3(0.035,0.018,0.062);\n' +
    '  vec3 coinCol=tex.rgb*(0.72+0.24*shadow+0.10*diff)+beamCol*(spec*0.28);\n' +
    '  coinCol=coinCol/(1.0+max(coinCol-0.90,0.0)*0.85);\n' +
    '  vec3 col=mix(vault,coinCol,inCoin*smoothstep(0.05,0.35,tex.a))*vig;\n' +
    '  col+=vec3(0.91,0.757,0.353)*(edgeGlow*0.45);\n' +
    '  float aa=1.0-smoothstep(0.486,0.495,rad);\n' +
    '  fragColor=vec4(col,aa);\n' +
    '}\n';

  // --- Minimal 4x4 Matrix Math (Column-Major for WebGL2) ---
  function mat4Perspective(fovRad, aspect, near, far) {
    var f = 1 / Math.tan(fovRad * 0.5);
    var nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function mat4Model(rx, ry, zOffset) {
    var cx = Math.cos(rx), sx = Math.sin(rx);
    var cy = Math.cos(ry), sy = Math.sin(ry);
    // M = Translate(0,0,zOffset) * RotX(rx) * RotY(ry)
    return new Float32Array([
      cy,      sx * sy,  -cx * sy, 0,
      0,       cx,       sx,       0,
      sy,      -sx * cy, cx * cy,  0,
      0,       0,        zOffset,  1,
    ]);
  }

  function mat4Mul(a, b) {
    var out = new Float32Array(16);
    for (var col = 0; col < 4; col++) {
      var b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
      out[col * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
      out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
      out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  // --- Geometry Builder (128-segment cylinder + zero-mirror front/back UVs + reeded edge) ---
  function buildCoinGeometry(segments, thicknessRatio) {
    var segs = segments || SEGMENTS;
    var h = typeof thicknessRatio === 'number' ? thicknessRatio : THICKNESS_RATIO;
    var verts = [];
    var indices = [];

    function pushV(px, py, pz, nx, ny, nz, u, v, theta, part) {
      var idx = verts.length / 10;
      verts.push(px, py, pz, nx, ny, nz, u, v, theta, part);
      return idx;
    }

    // 1. Front Face (z = +h, normal +Z, u = 0.5 + UV_INSET * cos, v = 0.5 + UV_INSET * sin)
    var fCenter = pushV(0, 0, h, 0, 0, 1, 0.5, 0.5, 0, 0);
    var fStart = verts.length / 10;
    for (var i = 0; i <= segs; i++) {
      var th = (i / segs) * TWO_PI;
      var c = Math.cos(th), s = Math.sin(th);
      pushV(c, s, h, 0, 0, 1, 0.5 + UV_INSET * c, 0.5 + UV_INSET * s, th, 0);
    }
    for (var fi = 0; fi < segs; fi++) {
      indices.push(fCenter, fStart + fi, fStart + fi + 1);
    }

    // 2. Back Face (z = -h, normal -Z, ZERO-MIRROR UV: u = 0.5 - UV_INSET * cos, v = 0.5 + UV_INSET * sin)
    var bCenter = pushV(0, 0, -h, 0, 0, -1, 0.5, 0.5, 0, 1);
    var bStart = verts.length / 10;
    for (var j = 0; j <= segs; j++) {
      var bth = (j / segs) * TWO_PI;
      var bc = Math.cos(bth), bs = Math.sin(bth);
      pushV(bc, bs, -h, 0, 0, -1, 0.5 - UV_INSET * bc, 0.5 + UV_INSET * bs, bth, 1);
    }
    for (var bi = 0; bi < segs; bi++) {
      indices.push(bCenter, bStart + bi + 1, bStart + bi);
    }

    // 3. Reeded Metallic Edge (128 outward CCW quads)
    var eStart = verts.length / 10;
    for (var k = 0; k <= segs; k++) {
      var eth = (k / segs) * TWO_PI;
      var ec = Math.cos(eth), es = Math.sin(eth);
      pushV(ec, es, h, ec, es, 0, k / segs, 1, eth, 2);
      pushV(ec, es, -h, ec, es, 0, k / segs, 0, eth, 2);
    }
    for (var ei = 0; ei < segs; ei++) {
      var a = eStart + ei * 2;
      var b = a + 1;
      var cIdx = a + 2;
      var d = a + 3;
      indices.push(a, b, cIdx, cIdx, b, d);
    }

    return {
      vertices: new Float32Array(verts),
      indices: new Uint16Array(indices),
      segments: segs,
      thicknessRatio: h,
    };
  }

  // --- Shared Environment & WebGL2 Helpers ---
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
  }

  function checkWebGL2() {
    if (webgl2Support !== null) return webgl2Support;
    try {
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
        webgl2Support = false;
        return false;
      }
      var c = document.createElement('canvas');
      var gl = c && typeof c.getContext === 'function'
        ? c.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' })
        : null;
      webgl2Support = Boolean(gl);
      if (gl) {
        var lose = gl.getExtension && gl.getExtension('WEBGL_lose_context');
        if (lose && typeof lose.loseContext === 'function') lose.loseContext();
      }
    } catch (e) {
      webgl2Support = false;
    }
    return webgl2Support;
  }

  function injectStyles() {
    try {
      if (!document || !document.head || document.getElementById('junaih-webgl-coin-style')) return;
      var s = document.createElement('style');
      s.id = 'junaih-webgl-coin-style';
      s.textContent =
        ':where([data-webgl-coin],[data-webgl-loupe]){position:relative;display:inline-flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;}' +
        ':where([data-webgl-coin]){cursor:grab;touch-action:pan-y;}' +
        ':where([data-webgl-coin].is-dragging){cursor:grabbing;}' +
        ':where(.junaih-gl-canvas){position:absolute;inset:0;width:100%;height:100%;display:block;z-index:3;opacity:0;transition:opacity 260ms ease;}' +
        ':where([data-webgl-ready="1"] > .junaih-gl-canvas){opacity:1;}' +
        ':where([data-webgl-ready="1"] > .junaih-gl-fallback),:where([data-webgl-ready="1"] > .coin3d-rotor),:where([data-webgl-ready="1"] > img){opacity:0;pointer-events:none;transition:opacity 220ms ease;}' +
        ':where(.junaih-gl-fallback){position:relative;width:100%;height:100%;border-radius:50%;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;transition:transform 620ms cubic-bezier(0.22,1,0.36,1);}' +
        ':where([data-webgl-coin].is-flipped .junaih-gl-fallback){transform:rotateY(180deg);-webkit-transform:rotateY(180deg);}' +
        ':where(.junaih-gl-fallback img){position:absolute;inset:0;width:100%;height:100%;object-fit:contain;border-radius:50%;backface-visibility:hidden;-webkit-backface-visibility:hidden;}' +
        ':where(.junaih-gl-fallback .gl-fb-back){transform:rotateY(180deg);-webkit-transform:rotateY(180deg);}' +
        '@media (prefers-reduced-motion:reduce){:where(.junaih-gl-fallback){transition:none!important;}}';
      document.head.appendChild(s);
    } catch (e) {}
  }

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  function createPlaceholderTex(gl, isPurple) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    var px = isPurple ? new Uint8Array([158, 82, 224, 255]) : new Uint8Array([232, 193, 90, 255]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  function loadTextureImage(gl, tex, url, onReady) {
    if (!url || typeof Image !== 'function') return;
    var img = new Image();
    img.decoding = 'async';
    img.onload = function () {
      try {
        if (gl.isContextLost && gl.isContextLost()) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (onReady) onReady();
      } catch (e) {}
    };
    img.src = url;
  }

  function normalizeAlloy(raw, el) {
    var v = String(raw || '').toLowerCase();
    if (!v && el && el.getAttribute) {
      v = String(el.getAttribute('data-webgl-coin') || el.getAttribute('data-alloy') || el.getAttribute('data-coin-alloy') || '').toLowerCase();
    }
    if (/purple|lavender|18|gp/.test(v)) return 'purple';
    return 'yellow';
  }

  function ensureFallbackMarkup(el, frontSrc, backSrc) {
    try {
      if (el.querySelector && (el.querySelector('img') || el.querySelector('.coin3d-rotor') || el.querySelector('.junaih-gl-fallback'))) {
        return;
      }
      var wrap = document.createElement('span');
      wrap.className = 'junaih-gl-fallback';
      wrap.setAttribute('aria-hidden', 'true');
      var fImg = document.createElement('img');
      fImg.src = frontSrc;
      fImg.alt = '';
      wrap.appendChild(fImg);
      if (backSrc) {
        var bImg = document.createElement('img');
        bImg.src = backSrc;
        bImg.alt = '';
        bImg.className = 'gl-fb-back';
        wrap.appendChild(bImg);
      }
      el.appendChild(wrap);
    } catch (e) {}
  }

  function resizeCanvas(st) {
    if (!st.canvas || !st.gl) return false;
    var rect = st.el.getBoundingClientRect ? st.el.getBoundingClientRect() : { width: 200, height: 200 };
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(2, Math.round((rect.width || 200) * dpr));
    var h = Math.max(2, Math.round((rect.height || 200) * dpr));
    if (st.canvas.width !== w || st.canvas.height !== h) {
      st.canvas.width = w;
      st.canvas.height = h;
      st.gl.viewport(0, 0, w, h);
      st.dirty = true;
      return true;
    }
    return false;
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  // --- Shared rAF Loop (auto-pauses offscreen via IntersectionObserver) ---
  function startLoop() {
    if (rafId || typeof window.requestAnimationFrame !== 'function') return;
    rafId = window.requestAnimationFrame(frame);
  }

  function frame(now) {
    rafId = 0;
    var t = (now || Date.now()) * 0.001;
    var anyNeedLoop = false;

    for (var i = activeList.length - 1; i >= 0; i--) {
      var st = activeList[i];
      if (!st.el || (document.documentElement && typeof document.documentElement.contains === 'function' && !document.documentElement.contains(st.el))) {
        activeList.splice(i, 1);
        continue;
      }
      if (!st.visible) continue;
      if (st.mode === 'coin') {
        if (stepCoin(st, t)) anyNeedLoop = true;
      } else if (st.mode === 'loupe') {
        if (stepLoupe(st, t)) anyNeedLoop = true;
      }
    }

    if (anyNeedLoop) {
      rafId = window.requestAnimationFrame(frame);
    }
  }

  function stepCoin(st, t) {
    if (!st.gl || (st.gl.isContextLost && st.gl.isContextLost())) return false;
    resizeCanvas(st);

    if (isReducedMotion) {
      st.rotY = st.targetRotY;
      st.rotX = st.targetRotX;
      st.omegaY = 0;
      st.omegaX = 0;
      st.lightX = 0.8;
      st.lightY = 1.1;
      renderCoin(st, 0);
      st.dirty = false;
      return false;
    }

    if (st.dragging) {
      st.rotY += st.omegaY;
      st.rotX = clamp(st.rotX + st.omegaX, -0.78, 0.78);
      st.omegaY *= 0.8;
      st.omegaX *= 0.8;
    } else if (Math.abs(st.omegaY) > 0.0015 || Math.abs(st.omegaX) > 0.0015) {
      // Inertial fling decay (omega *= 0.94)
      st.rotY += st.omegaY;
      st.rotX = clamp(st.rotX + st.omegaX, -0.78, 0.78);
      st.omegaY *= 0.94;
      st.omegaX *= 0.94;
      st.targetRotY = Math.round(st.rotY / Math.PI) * Math.PI;
      syncFlippedClassFromAngle(st, st.targetRotY);
    } else {
      st.omegaY = 0;
      st.omegaX = 0;
      var idleY = st.externalDriven || st.hovering ? 0 : Math.sin(t * 0.72 + st.phase) * 0.095;
      var idleX = st.externalDriven || st.hovering ? 0 : Math.cos(t * 0.54 + st.phase) * 0.045;
      var scrollBias = st.externalDriven || st.hovering ? 0 : (st.scrollYaw || 0);
      var goalY = st.targetRotY + st.hoverTiltY + idleY + scrollBias;
      var goalX = clamp(st.targetRotX + st.hoverTiltX + idleX, -0.82, 0.82);
      st.rotY += (goalY - st.rotY) * 0.13;
      st.rotX += (goalX - st.rotX) * 0.13;
    }

    st.lightX += (st.targetLightX - st.lightX) * 0.14;
    st.lightY += (st.targetLightY - st.lightY) * 0.14;

    renderCoin(st, t);
    st.dirty = false;
    return true;
  }

  function renderCoin(st, t) {
    var gl = st.gl;
    var aspect = st.canvas.width / Math.max(1, st.canvas.height);
    var proj = mat4Perspective(0.62, aspect, 0.1, 20.0);
    var zDist = -3.55 / Math.min(1, aspect);
    var model = mat4Model(st.rotX, st.rotY, zDist);
    var mvp = mat4Mul(proj, model);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(st.program);
    gl.bindVertexArray(st.vao);

    gl.uniformMatrix4fv(st.u.uMVP, false, mvp);
    gl.uniformMatrix4fv(st.u.uModel, false, model);
    gl.uniform3f(st.u.uCamPos, 0, 0, 0);
    gl.uniform3f(st.u.uLightPos, st.lightX * 2.4, st.lightY * 2.2, 3.2);
    gl.uniform1f(st.u.uAlloy, st.alloy === 'purple' ? 1.0 : 0.0);
    gl.uniform1f(st.u.uTime, t);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, st.frontTex);
    gl.uniform1i(st.u.uFrontTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, st.backTex);
    gl.uniform1i(st.u.uBackTex, 1);

    gl.drawElements(gl.TRIANGLES, st.indexCount, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  function stepLoupe(st, t) {
    if (!st.gl || (st.gl.isContextLost && st.gl.isContextLost())) return false;
    resizeCanvas(st);

    if (isReducedMotion) {
      st.focusU = st.targetFocusU;
      st.focusV = st.targetFocusV;
      st.lightX = st.targetLightX;
      st.lightY = st.targetLightY;
      renderLoupe(st);
      st.dirty = false;
      return false;
    }

    st.focusU += (st.targetFocusU - st.focusU) * 0.14;
    st.focusV += (st.targetFocusV - st.focusV) * 0.14;

    var autoLx = st.hovering ? st.targetLightX : Math.cos(t * 0.85) * 0.85;
    var autoLy = st.hovering ? st.targetLightY : Math.sin(t * 0.85) * 0.75;
    st.lightX += (autoLx - st.lightX) * 0.12;
    st.lightY += (autoLy - st.lightY) * 0.12;

    renderLoupe(st);
    st.dirty = false;
    return true;
  }

  function renderLoupe(st) {
    var gl = st.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(st.program);
    gl.bindVertexArray(st.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, st.alloy === 'purple' ? st.purpleTex : st.yellowTex);
    gl.uniform1i(st.u.uTex, 0);
    gl.uniform2f(st.u.uFocus, st.focusU, st.focusV);
    gl.uniform2f(st.u.uLightDir, st.lightX, st.lightY);
    gl.uniform1f(st.u.uZoom, st.zoom);
    gl.uniform1f(st.u.uAlloy, st.alloy === 'purple' ? 1.0 : 0.0);
    gl.uniform1f(st.u.uAspect, st.canvas.width / Math.max(1, st.canvas.height));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  function syncFlippedClassFromAngle(st, angleY) {
    var halfTurns = Math.round(angleY / Math.PI);
    var flipped = Math.abs(halfTurns % 2) === 1;
    if (st.flipped !== flipped) {
      st.flipped = flipped;
      if (st.el.classList) st.el.classList.toggle('is-flipped', flipped);
      if (st.el.setAttribute) st.el.setAttribute('aria-pressed', String(flipped));
    }
  }

  function attachVisibilityObservers(st) {
    if (typeof IntersectionObserver === 'function') {
      st.io = new IntersectionObserver(
        function (entries) {
          for (var i = 0; i < entries.length; i++) {
            st.visible = entries[i].isIntersecting;
          }
          if (st.visible) startLoop();
        },
        { rootMargin: '120px' }
      );
      st.io.observe(st.el);
    }
    if (typeof ResizeObserver === 'function') {
      st.ro = new ResizeObserver(function () {
        resizeCanvas(st);
        if (st.visible) startLoop();
      });
      st.ro.observe(st.el);
    }
  }

  // --- Mount Interactive 3D Coin ---
  function mountCoin(el, opts) {
    if (!el || el.nodeType !== 1) return null;
    syncReducedMotion();
    injectStyles();
    if (instances && instances.has(el)) return instances.get(el);

    var cfg = opts || {};
    var alloy = normalizeAlloy(cfg.alloy, el);
    var defaults = DEFAULT_ASSETS[alloy] || DEFAULT_ASSETS.yellow;
    var frontSrc = cfg.frontSrc || (el.getAttribute && el.getAttribute('data-front-src')) || defaults.front;
    var backSrc = cfg.backSrc || (el.getAttribute && el.getAttribute('data-back-src')) || defaults.back;

    ensureFallbackMarkup(el, frontSrc, backSrc);

    var st = {
      mode: 'coin',
      el: el,
      alloy: alloy,
      frontSrc: frontSrc,
      backSrc: backSrc,
      canvas: null,
      gl: null,
      program: null,
      vao: null,
      vbo: null,
      ebo: null,
      frontTex: null,
      backTex: null,
      u: null,
      indexCount: 0,
      rotX: 0,
      rotY: el.classList && el.classList.contains('is-flipped') ? Math.PI : 0,
      targetRotX: 0,
      targetRotY: el.classList && el.classList.contains('is-flipped') ? Math.PI : 0,
      hoverTiltX: 0,
      hoverTiltY: 0,
      omegaX: 0,
      omegaY: 0,
      lightX: 0.75,
      lightY: 1.05,
      targetLightX: 0.75,
      targetLightY: 1.05,
      flipped: Boolean(el.classList && el.classList.contains('is-flipped')),
      hovering: false,
      dragging: false,
      wasDragged: false,
      externalDriven: false,
      visible: true,
      dirty: true,
      readyCount: 0,
      phase: Math.random() * TWO_PI,
      lastFlipEvent: null,
      io: null,
      ro: null,
      handlers: {},
      fallbackOnly: false,
    };

    if (instances) instances.set(el, st);

    if (!checkWebGL2()) {
      st.fallbackOnly = true;
      return st;
    }

    var canvas = document.createElement('canvas');
    canvas.className = 'junaih-gl-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    var gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) {
      st.fallbackOnly = true;
      return st;
    }

    var program = createProgram(gl, COIN_VS, COIN_FS);
    if (!program) {
      st.fallbackOnly = true;
      return st;
    }

    var geom = buildCoinGeometry(SEGMENTS, THICKNESS_RATIO);
    var vao = gl.createVertexArray();
    var vbo = gl.createBuffer();
    var ebo = gl.createBuffer();

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, geom.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.indices, gl.STATIC_DRAW);

    var stride = 10 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 32);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 36);
    gl.bindVertexArray(null);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    st.canvas = canvas;
    st.gl = gl;
    st.program = program;
    st.vao = vao;
    st.vbo = vbo;
    st.ebo = ebo;
    st.indexCount = geom.indices.length;
    st.u = {
      uMVP: gl.getUniformLocation(program, 'uMVP'),
      uModel: gl.getUniformLocation(program, 'uModel'),
      uCamPos: gl.getUniformLocation(program, 'uCamPos'),
      uLightPos: gl.getUniformLocation(program, 'uLightPos'),
      uAlloy: gl.getUniformLocation(program, 'uAlloy'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uFrontTex: gl.getUniformLocation(program, 'uFrontTex'),
      uBackTex: gl.getUniformLocation(program, 'uBackTex'),
    };

    var isPurple = alloy === 'purple';
    st.frontTex = createPlaceholderTex(gl, isPurple);
    st.backTex = createPlaceholderTex(gl, isPurple);

    function markTexLoaded() {
      st.readyCount++;
      st.dirty = true;
      if (st.readyCount >= 1) {
        el.setAttribute('data-webgl-ready', '1');
      }
      if (st.visible) startLoop();
    }

    loadTextureImage(gl, st.frontTex, frontSrc, markTexLoaded);
    loadTextureImage(gl, st.backTex, backSrc, markTexLoaded);

    el.appendChild(canvas);
    resizeCanvas(st);

    // Interactive Drag / Fling / Studio Pointer Tilt
    var startX = 0, startY = 0, lastX = 0, lastY = 0, dragDist = 0, activePid = null;

    function onPointerDown(e) {
      if (e.button && e.button !== 0) return;
      activePid = e.pointerId;
      startX = lastX = e.clientX;
      startY = lastY = e.clientY;
      dragDist = 0;
      st.wasDragged = false;
      st.dragging = !isReducedMotion;
      st.externalDriven = false;
      if (el.classList && st.dragging) el.classList.add('is-dragging');
      if (canvas.setPointerCapture && e.pointerId !== undefined) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
      startLoop();
    }

    function onPointerMove(e) {
      var rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (rect && rect.width && rect.height && !isReducedMotion) {
        var nx = clamp((e.clientX - rect.left) / rect.width, 0, 1) * 2 - 1;
        var ny = clamp((e.clientY - rect.top) / rect.height, 0, 1) * 2 - 1;
        st.hovering = true;
        st.hoverTiltY = nx * 0.28;
        st.hoverTiltX = ny * 0.22;
        st.targetLightX = nx * 1.45;
        st.targetLightY = -ny * 1.35 + 0.45;
      }

      if (st.dragging && (activePid === null || e.pointerId === activePid)) {
        var dx = e.clientX - lastX;
        var dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        dragDist += Math.hypot(dx, dy);
        if (dragDist >= 8) st.wasDragged = true;
        st.omegaY = clamp(dx * 0.018, -0.45, 0.45);
        st.omegaX = clamp(dy * 0.012, -0.28, 0.28);
      }
      if (st.visible) startLoop();
    }

    function onPointerUp(e) {
      if (activePid !== null && e.pointerId !== undefined && e.pointerId !== activePid) return;
      activePid = null;
      st.dragging = false;
      if (el.classList) el.classList.remove('is-dragging');
      if (!st.wasDragged) {
        st.omegaX = 0;
        st.omegaY = 0;
      }
    }

    function onPointerLeave() {
      st.hovering = false;
      st.hoverTiltX = 0;
      st.hoverTiltY = 0;
      st.targetLightX = 0.75;
      st.targetLightY = 1.05;
      if (!st.dragging && st.visible) startLoop();
    }

    function onClick(e) {
      if (st.wasDragged) {
        st.wasDragged = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      currentDispatchEvent = e;
      if (!el.hasAttribute('onclick') && el.getAttribute('data-webgl-click') !== 'manual') {
        flipCoin(el);
      }
      currentDispatchEvent = null;
    }

    function onContextLost(e) {
      if (e && e.preventDefault) e.preventDefault();
      el.removeAttribute('data-webgl-ready');
      st.fallbackOnly = true;
    }

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove, { passive: true });
    el.addEventListener('pointerup', onPointerUp, { passive: true });
    el.addEventListener('pointercancel', onPointerUp, { passive: true });
    el.addEventListener('pointerleave', onPointerLeave, { passive: true });
    el.addEventListener('click', onClick);
    canvas.addEventListener('webglcontextlost', onContextLost);

    st.handlers = {
      onPointerDown: onPointerDown,
      onPointerMove: onPointerMove,
      onPointerUp: onPointerUp,
      onPointerLeave: onPointerLeave,
      onClick: onClick,
      onContextLost: onContextLost,
    };

    attachVisibilityObservers(st);
    activeList.push(st);
    renderCoin(st, 0);
    startLoop();
    return st;
  }

  // --- Mount Raking-Light Macro Loupe ---
  function mountLoupe(container, opts) {
    if (!container || container.nodeType !== 1) return null;
    syncReducedMotion();
    injectStyles();
    if (instances && instances.has(container)) return instances.get(container);

    var cfg = opts || {};
    var alloy = normalizeAlloy(cfg.alloy || (container.getAttribute && container.getAttribute('data-alloy')), container);
    var yellowSrc = cfg.yellowSrc || (container.getAttribute && container.getAttribute('data-yellow-src')) || DEFAULT_ASSETS.yellow.front;
    var purpleSrc = cfg.purpleSrc || (container.getAttribute && container.getAttribute('data-purple-src')) || DEFAULT_ASSETS.purple.front;
    var customSrc = cfg.src || (container.getAttribute && container.getAttribute('data-src'));
    if (customSrc) {
      if (alloy === 'purple') purpleSrc = customSrc;
      else yellowSrc = customSrc;
    }

    ensureFallbackMarkup(container, alloy === 'purple' ? purpleSrc : yellowSrc, null);

    var st = {
      mode: 'loupe',
      el: container,
      alloy: alloy,
      zoom: clamp(Number(cfg.zoom || (container.getAttribute && container.getAttribute('data-zoom')) || 1.75), 1.2, 2.6),
      focusU: clamp(typeof cfg.focusU === 'number' ? cfg.focusU : 0.5, 0.14, 0.86),
      focusV: clamp(typeof cfg.focusV === 'number' ? cfg.focusV : 0.5, 0.14, 0.86),
      targetFocusU: clamp(typeof cfg.focusU === 'number' ? cfg.focusU : 0.5, 0.14, 0.86),
      targetFocusV: clamp(typeof cfg.focusV === 'number' ? cfg.focusV : 0.5, 0.14, 0.86),
      lightX: 0.72,
      lightY: 0.55,
      targetLightX: 0.72,
      targetLightY: 0.55,
      hovering: false,
      visible: true,
      dirty: true,
      canvas: null,
      gl: null,
      program: null,
      vao: null,
      yellowTex: null,
      purpleTex: null,
      u: null,
      io: null,
      ro: null,
      handlers: {},
      fallbackOnly: false,
    };

    if (instances) instances.set(container, st);

    if (!checkWebGL2()) {
      st.fallbackOnly = true;
      return st;
    }

    var canvas = document.createElement('canvas');
    canvas.className = 'junaih-gl-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    var gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) {
      st.fallbackOnly = true;
      return st;
    }

    var program = createProgram(gl, LOUPE_VS, LOUPE_FS);
    if (!program) {
      st.fallbackOnly = true;
      return st;
    }

    var vao = gl.createVertexArray();
    st.canvas = canvas;
    st.gl = gl;
    st.program = program;
    st.vao = vao;
    st.u = {
      uTex: gl.getUniformLocation(program, 'uTex'),
      uFocus: gl.getUniformLocation(program, 'uFocus'),
      uLightDir: gl.getUniformLocation(program, 'uLightDir'),
      uZoom: gl.getUniformLocation(program, 'uZoom'),
      uAlloy: gl.getUniformLocation(program, 'uAlloy'),
      uAspect: gl.getUniformLocation(program, 'uAspect'),
    };
    st.yellowTex = createPlaceholderTex(gl, false);
    st.purpleTex = createPlaceholderTex(gl, true);

    function onTexReady() {
      container.setAttribute('data-webgl-ready', '1');
      st.dirty = true;
      if (st.visible) startLoop();
    }

    loadTextureImage(gl, st.yellowTex, yellowSrc, onTexReady);
    loadTextureImage(gl, st.purpleTex, purpleSrc, onTexReady);

    container.appendChild(canvas);
    resizeCanvas(st);

    function onMove(e) {
      var rect = container.getBoundingClientRect ? container.getBoundingClientRect() : null;
      if (!rect || !rect.width || !rect.height) return;
      var nx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      var ny = clamp((e.clientY - rect.top) / rect.height, 0, 1);
      st.hovering = true;
      st.targetLightX = (nx * 2 - 1) * 1.15;
      st.targetLightY = (1 - ny * 2) * 1.15;
      if (st.visible) startLoop();
    }

    function onLeave() {
      st.hovering = false;
      if (st.visible) startLoop();
    }

    container.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerleave', onLeave, { passive: true });
    st.handlers = { onMove: onMove, onLeave: onLeave };

    attachVisibilityObservers(st);
    activeList.push(st);
    renderLoupe(st);
    startLoop();
    return st;
  }

  // --- Control API Methods ---
  function flipCoin(el) {
    if (!el || el.nodeType !== 1) return false;
    var st = (instances && instances.get(el)) || mountCoin(el);
    if (!st || st.mode !== 'coin') return false;

    var activeEv = currentDispatchEvent || (typeof window !== 'undefined' && window.event && window.event.type === 'click' ? window.event : null);
    if (activeEv && st.lastFlipEvent === activeEv) {
      return st.flipped;
    }
    if (activeEv) st.lastFlipEvent = activeEv;

    st.externalDriven = false;
    st.omegaY = 0;
    st.omegaX = 0;
    st.flipped = !st.flipped;

    var baseStep = Math.round(st.targetRotY / Math.PI);
    var nextStep = baseStep + 1;
    if ((Math.abs(nextStep % 2) === 1) !== st.flipped) nextStep++;
    st.targetRotY = nextStep * Math.PI;
    st.targetRotX = 0;

    if (el.classList) el.classList.toggle('is-flipped', st.flipped);
    if (el.setAttribute) el.setAttribute('aria-pressed', String(st.flipped));

    if (isReducedMotion && st.gl) {
      st.rotY = st.targetRotY;
      st.rotX = 0;
      renderCoin(st, 0);
    } else if (st.gl) {
      startLoop();
    }

    try {
      if (window.JunaihAudio && typeof window.JunaihAudio.playChime === 'function') {
        window.JunaihAudio.playChime('flip');
      }
    } catch (e) {}

    return st.flipped;
  }

  function spin360(el) {
    if (!el || el.nodeType !== 1) return false;
    var st = (instances && instances.get(el)) || mountCoin(el);
    if (!st || st.mode !== 'coin') return false;
    st.externalDriven = false;
    st.omegaY = 0;
    st.targetRotY += TWO_PI;
    if (!isReducedMotion && st.gl) startLoop();
    try {
      if (window.JunaihAudio && typeof window.JunaihAudio.playChime === 'function') {
        window.JunaihAudio.playChime('spark');
      }
    } catch (e) {}
    return true;
  }

  function setTargetRotation(el, rotY, rotX) {
    if (!el || el.nodeType !== 1) return false;
    var st = (instances && instances.get(el)) || mountCoin(el);
    if (!st || st.mode !== 'coin') return false;
    st.externalDriven = true;
    st.omegaX = 0;
    st.omegaY = 0;
    if (typeof rotY === 'number' && Number.isFinite(rotY)) {
      st.targetRotY = rotY;
      syncFlippedClassFromAngle(st, rotY);
    }
    if (typeof rotX === 'number' && Number.isFinite(rotX)) {
      st.targetRotX = clamp(rotX, -0.82, 0.82);
    }
    if (isReducedMotion && st.gl) {
      st.rotY = st.targetRotY;
      st.rotX = st.targetRotX;
      renderCoin(st, 0);
    } else if (st.gl) {
      startLoop();
    }
    return true;
  }

  function setLightAngle(deg, target) {
    var angle = Number(deg);
    if (!Number.isFinite(angle)) return false;
    var rad = (angle * Math.PI) / 180;
    var lx = Math.cos(rad) * 1.18;
    var ly = Math.sin(rad) * 1.18;
    var touched = false;
    for (var i = 0; i < activeList.length; i++) {
      var st = activeList[i];
      if (!st || st.mode !== 'coin' || (target && st.el !== target)) continue;
      st.targetLightX = lx;
      st.targetLightY = ly;
      touched = true;
      if (isReducedMotion && st.gl) {
        st.lightX = lx;
        st.lightY = ly;
        renderCoin(st, 0);
      }
    }
    if (touched && !isReducedMotion) startLoop();
    return touched;
  }

  function setScrollYaw(el, rad) {
    if (!el || el.nodeType !== 1) return false;
    var st = (instances && instances.get(el)) || null;
    if (!st || st.mode !== 'coin') return false;
    st.scrollYaw = clamp(Number(rad) || 0, -0.42, 0.42);
    if (!isReducedMotion && st.visible && st.gl) startLoop();
    return true;
  }

  function setLoupeFocus(el, u, v, alloy) {
    if (!el || el.nodeType !== 1) return false;
    var st = (instances && instances.get(el)) || mountLoupe(el);
    if (!st || st.mode !== 'loupe') return false;
    if (typeof u === 'number' && Number.isFinite(u)) {
      st.targetFocusU = clamp(u, 0.14, 0.86);
      st.targetLightX = clamp((u - 0.5) * 2.2, -1.1, 1.1);
    }
    if (typeof v === 'number' && Number.isFinite(v)) {
      // Convert standard top-down 0..1 image coordinate or bottom-up UV cleanly
      st.targetFocusV = clamp(v, 0.14, 0.86);
      st.targetLightY = clamp((v - 0.5) * 2.2, -1.1, 1.1);
    }
    if (alloy) {
      st.alloy = normalizeAlloy(alloy, el);
      if (st.fallbackOnly && el.querySelector) {
        var fbImg = el.querySelector('.junaih-gl-fallback img');
        if (fbImg) fbImg.src = st.alloy === 'purple' ? DEFAULT_ASSETS.purple.front : DEFAULT_ASSETS.yellow.front;
      }
    }
    if (isReducedMotion && st.gl) {
      st.focusU = st.targetFocusU;
      st.focusV = st.targetFocusV;
      st.lightX = st.targetLightX;
      st.lightY = st.targetLightY;
      renderLoupe(st);
    } else if (st.gl) {
      startLoop();
    }
    return true;
  }

  function destroy(el) {
    if (!el || !instances || !instances.has(el)) return;
    var st = instances.get(el);
    var idx = activeList.indexOf(st);
    if (idx !== -1) activeList.splice(idx, 1);

    if (st.io) { try { st.io.disconnect(); } catch (e) {} }
    if (st.ro) { try { st.ro.disconnect(); } catch (e) {} }

    var h = st.handlers || {};
    if (st.mode === 'coin') {
      el.removeEventListener('pointerdown', h.onPointerDown);
      el.removeEventListener('pointermove', h.onPointerMove);
      el.removeEventListener('pointerup', h.onPointerUp);
      el.removeEventListener('pointercancel', h.onPointerUp);
      el.removeEventListener('pointerleave', h.onPointerLeave);
      el.removeEventListener('click', h.onClick);
      if (st.canvas) st.canvas.removeEventListener('webglcontextlost', h.onContextLost);
    } else if (st.mode === 'loupe') {
      el.removeEventListener('pointermove', h.onMove);
      el.removeEventListener('pointerleave', h.onLeave);
    }

    if (st.gl) {
      try {
        if (st.vbo) st.gl.deleteBuffer(st.vbo);
        if (st.ebo) st.gl.deleteBuffer(st.ebo);
        if (st.vao) st.gl.deleteVertexArray(st.vao);
        if (st.frontTex) st.gl.deleteTexture(st.frontTex);
        if (st.backTex) st.gl.deleteTexture(st.backTex);
        if (st.yellowTex) st.gl.deleteTexture(st.yellowTex);
        if (st.purpleTex) st.gl.deleteTexture(st.purpleTex);
        if (st.program) st.gl.deleteProgram(st.program);
      } catch (e) {}
    }
    if (st.canvas && st.canvas.parentNode) {
      st.canvas.parentNode.removeChild(st.canvas);
    }
    el.removeAttribute('data-webgl-ready');
    instances.delete(el);
  }

  function initAll(root) {
    syncReducedMotion();
    injectStyles();
    var scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    if (!scope || typeof scope.querySelectorAll !== 'function') return 0;
    var count = 0;
    var coins = scope.querySelectorAll('[data-webgl-coin]');
    for (var i = 0; i < coins.length; i++) {
      if (mountCoin(coins[i])) count++;
    }
    var loupes = scope.querySelectorAll('[data-webgl-loupe]');
    for (var j = 0; j < loupes.length; j++) {
      if (mountLoupe(loupes[j])) count++;
    }
    return count;
  }

  window.JunaihWebGLCoin = {
    init: initAll,
    mount: mountCoin,
    mountLoupe: mountLoupe,
    flip: flipCoin,
    spin360: spin360,
    setTargetRotation: setTargetRotation,
    setLightAngle: setLightAngle,
    setScrollYaw: setScrollYaw,
    setLoupeFocus: setLoupeFocus,
    destroy: destroy,
    isSupported: checkWebGL2,
    _buildCoinGeometry: buildCoinGeometry,
    _shaders: { coinVS: COIN_VS, coinFS: COIN_FS, loupeVS: LOUPE_VS, loupeFS: LOUPE_FS },
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        initAll(document);
      });
    } else {
      initAll(document);
    }
  }
})();
