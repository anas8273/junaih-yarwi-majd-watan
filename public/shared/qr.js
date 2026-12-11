(function (globalScope) {
  'use strict';

  // ISO/IEC 18004 QR Code Generator (Byte mode UTF-8, ECC Level M, Versions 1..10)
  // Zero external dependencies, 100% CSP-safe self-hosted module.

  var GF_EXP = new Uint8Array(512);
  var GF_LOG = new Uint8Array(256);
  (function initGaloisTables() {
    var x = 1;
    for (var i = 0; i < 255; i += 1) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j += 1) {
      GF_EXP[j] = GF_EXP[j - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i += 1) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = GF_EXP[i];
      for (var j = 0; j < poly.length; j += 1) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecCount) {
    var gen = rsGeneratorPoly(ecCount);
    var msg = new Uint8Array(data.length + ecCount);
    msg.set(data, 0);
    for (var i = 0; i < data.length; i += 1) {
      var coef = msg[i];
      if (coef !== 0) {
        for (var j = 1; j < gen.length; j += 1) {
          msg[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return msg.slice(data.length);
  }

  // [version, dataCodewords, ecPerBlock, [[blockCount, dataPerBlock], ...], alignmentCenters]
  var VERSION_SPECS_M = [
    null,
    { v: 1, data: 16, ec: 10, blocks: [[1, 16]], align: [] },
    { v: 2, data: 28, ec: 16, blocks: [[1, 28]], align: [6, 18] },
    { v: 3, data: 44, ec: 26, blocks: [[1, 44]], align: [6, 22] },
    { v: 4, data: 64, ec: 18, blocks: [[2, 32]], align: [6, 26] },
    { v: 5, data: 86, ec: 24, blocks: [[2, 43]], align: [6, 30] },
    { v: 6, data: 108, ec: 16, blocks: [[4, 27]], align: [6, 34] },
    { v: 7, data: 124, ec: 18, blocks: [[4, 31]], align: [6, 22, 38] },
    { v: 8, data: 154, ec: 22, blocks: [[2, 38], [2, 39]], align: [6, 24, 42] },
    { v: 9, data: 182, ec: 22, blocks: [[3, 36], [2, 37]], align: [6, 26, 46] },
    { v: 10, data: 216, ec: 26, blocks: [[4, 43], [1, 44]], align: [6, 28, 50] },
  ];

  function toUtf8Bytes(text) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(String(text)));
    }
    var utf8 = unescape(encodeURIComponent(String(text)));
    var out = [];
    for (var i = 0; i < utf8.length; i += 1) out.push(utf8.charCodeAt(i));
    return out;
  }

  function pickVersionSpec(byteLen) {
    for (var v = 1; v < VERSION_SPECS_M.length; v += 1) {
      var spec = VERSION_SPECS_M[v];
      var countBits = v <= 9 ? 8 : 16;
      var neededBits = 4 + countBits + byteLen * 8;
      if (neededBits <= spec.data * 8) return spec;
    }
    throw new Error('QR payload exceeds maximum capacity (Version 10 ECC-M)');
  }

  function encodeDataCodewords(bytes, spec) {
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i -= 1) {
        bits.push((val >>> i) & 1);
      }
    }
    // Byte mode indicator: 0100
    pushBits(0x4, 4);
    pushBits(bytes.length, spec.v <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i += 1) {
      pushBits(bytes[i], 8);
    }
    var capacityBits = spec.data * 8;
    var terminator = Math.min(4, capacityBits - bits.length);
    pushBits(0, terminator);
    while (bits.length % 8 !== 0) bits.push(0);

    var codewords = new Uint8Array(spec.data);
    var idx = 0;
    for (var b = 0; b < bits.length; b += 8) {
      var val = 0;
      for (var k = 0; k < 8; k += 1) val = (val << 1) | bits[b + k];
      codewords[idx++] = val;
    }
    var padBytes = [0xec, 0x11];
    var p = 0;
    while (idx < spec.data) {
      codewords[idx++] = padBytes[p++ & 1];
    }
    return codewords;
  }

  function interleaveBlocks(codewords, spec) {
    var dataBlocks = [];
    var ecBlocks = [];
    var offset = 0;
    var maxDataLen = 0;
    for (var g = 0; g < spec.blocks.length; g += 1) {
      var count = spec.blocks[g][0];
      var dataLen = spec.blocks[g][1];
      if (dataLen > maxDataLen) maxDataLen = dataLen;
      for (var b = 0; b < count; b += 1) {
        var chunk = codewords.slice(offset, offset + dataLen);
        offset += dataLen;
        dataBlocks.push(chunk);
        ecBlocks.push(rsComputeRemainder(chunk, spec.ec));
      }
    }

    var finalBytes = [];
    for (var i = 0; i < maxDataLen; i += 1) {
      for (var d = 0; d < dataBlocks.length; d += 1) {
        if (i < dataBlocks[d].length) finalBytes.push(dataBlocks[d][i]);
      }
    }
    for (var e = 0; e < spec.ec; e += 1) {
      for (var eb = 0; eb < ecBlocks.length; eb += 1) {
        finalBytes.push(ecBlocks[eb][e]);
      }
    }
    return finalBytes;
  }

  function computeFormatBits(mask) {
    // ECC Level M = 00
    var data = (0x00 << 3) | (mask & 7);
    var rem = data;
    for (var i = 0; i < 10; i += 1) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function computeVersionBits(version) {
    var rem = version;
    for (var i = 0; i < 12; i += 1) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    return (version << 12) | rem;
  }

  function buildQrMatrix(text) {
    var bytes = toUtf8Bytes(text);
    var spec = pickVersionSpec(bytes.length);
    var size = spec.v * 4 + 17;
    var codewords = encodeDataCodewords(bytes, spec);
    var finalBytes = interleaveBlocks(codewords, spec);

    var modules = [];
    var isFunction = [];
    for (var r = 0; r < size; r += 1) {
      modules.push(new Uint8Array(size));
      isFunction.push(new Uint8Array(size));
    }

    function setFunc(row, col, dark) {
      if (row < 0 || row >= size || col < 0 || col >= size) return;
      modules[row][col] = dark ? 1 : 0;
      isFunction[row][col] = 1;
    }

    function drawFinder(top, left) {
      for (var dr = -1; dr <= 7; dr += 1) {
        for (var dc = -1; dc <= 7; dc += 1) {
          var rr = top + dr;
          var cc = left + dc;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          var dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          var dark = dist !== 2 && dist !== 4;
          setFunc(rr, cc, dark);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (var i = 8; i < size - 8; i += 1) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    var centers = spec.align;
    for (var a = 0; a < centers.length; a += 1) {
      for (var b = 0; b < centers.length; b += 1) {
        var cr = centers[a];
        var cc = centers[b];
        if ((a === 0 && b === 0) || (a === 0 && b === centers.length - 1) || (a === centers.length - 1 && b === 0)) {
          continue;
        }
        for (var dr = -2; dr <= 2; dr += 1) {
          for (var dc = -2; dc <= 2; dc += 1) {
            var d = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(cr + dr, cc + dc, d !== 1);
          }
        }
      }
    }

    // Reserve format information areas + dark module
    for (var f = 0; f < 9; f += 1) {
      if (f !== 6) {
        setFunc(8, f, false);
        setFunc(f, 8, false);
      }
    }
    for (var f2 = 0; f2 < 8; f2 += 1) {
      setFunc(8, size - 1 - f2, false);
      setFunc(size - 1 - f2, 8, false);
    }
    setFunc(size - 8, 8, true);

    // Version information (V7+)
    if (spec.v >= 7) {
      var vBits = computeVersionBits(spec.v);
      for (var vi = 0; vi < 18; vi += 1) {
        var bit = ((vBits >>> vi) & 1) === 1;
        var vr = Math.floor(vi / 3);
        var vc = size - 11 + (vi % 3);
        setFunc(vr, vc, bit);
        setFunc(vc, vr, bit);
      }
    }

    // Place data bits in zigzag columns
    var totalBits = finalBytes.length * 8;
    var bitIdx = 0;
    var upward = true;
    for (var col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (var step = 0; step < size; step += 1) {
        var row = upward ? size - 1 - step : step;
        for (var cOff = 0; cOff < 2; cOff += 1) {
          var c = col - cOff;
          if (!isFunction[row][c]) {
            var darkBit = 0;
            if (bitIdx < totalBits) {
              darkBit = (finalBytes[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
              bitIdx += 1;
            }
            modules[row][c] = darkBit;
          }
        }
      }
      upward = !upward;
    }

    function applyFormat(mat, mask) {
      var fBits = computeFormatBits(mask);
      for (var i0 = 0; i0 <= 5; i0 += 1) mat[8][i0] = (fBits >>> (14 - i0)) & 1;
      mat[8][7] = (fBits >>> 8) & 1;
      mat[8][8] = (fBits >>> 7) & 1;
      mat[7][8] = (fBits >>> 6) & 1;
      for (var i1 = 9; i1 < 15; i1 += 1) mat[14 - i1][8] = (fBits >>> (14 - i1)) & 1;

      for (var i2 = 0; i2 < 7; i2 += 1) mat[size - 1 - i2][8] = (fBits >>> (14 - i2)) & 1;
      for (var i3 = 7; i3 < 15; i3 += 1) mat[8][size - 15 + i3] = (fBits >>> (14 - i3)) & 1;
      mat[size - 8][8] = 1;
    }

    function maskPredicate(mask, r, c) {
      switch (mask) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
        default: return false;
      }
    }

    function penaltyScore(mat) {
      var penalty = 0;
      // N1: 5+ consecutive same-color modules in rows/cols
      for (var r1 = 0; r1 < size; r1 += 1) {
        var runColor = mat[r1][0];
        var runLen = 1;
        for (var c1 = 1; c1 < size; c1 += 1) {
          if (mat[r1][c1] === runColor) {
            runLen += 1;
          } else {
            if (runLen >= 5) penalty += 3 + (runLen - 5);
            runColor = mat[r1][c1];
            runLen = 1;
          }
        }
        if (runLen >= 5) penalty += 3 + (runLen - 5);
      }
      for (var c2 = 0; c2 < size; c2 += 1) {
        var runColorC = mat[0][c2];
        var runLenC = 1;
        for (var r2 = 1; r2 < size; r2 += 1) {
          if (mat[r2][c2] === runColorC) {
            runLenC += 1;
          } else {
            if (runLenC >= 5) penalty += 3 + (runLenC - 5);
            runColorC = mat[r2][c2];
            runLenC = 1;
          }
        }
        if (runLenC >= 5) penalty += 3 + (runLenC - 5);
      }
      // N2: 2x2 blocks
      for (var r3 = 0; r3 < size - 1; r3 += 1) {
        for (var c3 = 0; c3 < size - 1; c3 += 1) {
          var v = mat[r3][c3];
          if (v === mat[r3][c3 + 1] && v === mat[r3 + 1][c3] && v === mat[r3 + 1][c3 + 1]) {
            penalty += 3;
          }
        }
      }
      // N4: dark ratio balance
      var darkCount = 0;
      for (var r4 = 0; r4 < size; r4 += 1) {
        for (var c4 = 0; c4 < size; c4 += 1) {
          if (mat[r4][c4]) darkCount += 1;
        }
      }
      var k = Math.floor(Math.abs(darkCount * 20 - size * size * 10) / (size * size));
      penalty += k * 10;
      return penalty;
    }

    var bestMat = null;
    var bestScore = Infinity;
    for (var m = 0; m < 8; m += 1) {
      var candidate = [];
      for (var mr = 0; mr < size; mr += 1) {
        var rowArr = new Uint8Array(size);
        for (var mc = 0; mc < size; mc += 1) {
          var val = modules[mr][mc];
          if (!isFunction[mr][mc] && maskPredicate(m, mr, mc)) {
            val ^= 1;
          }
          rowArr[mc] = val;
        }
        candidate.push(rowArr);
      }
      applyFormat(candidate, m);
      var score = penaltyScore(candidate);
      if (score < bestScore) {
        bestScore = score;
        bestMat = candidate;
      }
    }

    return { size: size, version: spec.v, matrix: bestMat };
  }

  function drawQrToCanvas(canvas, text, options) {
    var opts = options || {};
    var qr = buildQrMatrix(text);
    var quiet = typeof opts.quietZone === 'number' ? opts.quietZone : 4;
    var totalModules = qr.size + quiet * 2;
    var pixelSize = opts.size || 280;
    var cell = Math.max(2, Math.floor(pixelSize / totalModules));
    var actualSize = cell * totalModules;

    canvas.width = actualSize;
    canvas.height = actualSize;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = opts.light || '#ffffff';
    ctx.fillRect(0, 0, actualSize, actualSize);
    ctx.fillStyle = opts.dark || '#241133';

    for (var r = 0; r < qr.size; r += 1) {
      for (var c = 0; c < qr.size; c += 1) {
        if (qr.matrix[r][c]) {
          ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
        }
      }
    }
    return qr;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function renderQrPosterCanvas(opts) {
    var url = String((opts && opts.url) || '');
    var schoolName = String((opts && opts.title) || 'مبادرة جنيه يروي مجد وطن');
    var subtitle = String((opts && opts.subtitle) || 'امسحي الرمز بالكاميرا للدخول المباشر إلى صفحة المبادرة');
    var W = 900;
    var H = 1140;
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');

    // Sunlit ivory royal background
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#fffdf7');
    bg.addColorStop(0.55, '#fbf4e7');
    bg.addColorStop(1, '#f4e8d2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Royal decorative borders
    ctx.strokeStyle = '#6b3986';
    ctx.lineWidth = 10;
    roundRectPath(ctx, 26, 26, W - 52, H - 52, 34);
    ctx.stroke();

    ctx.strokeStyle = '#c89e4c';
    ctx.lineWidth = 3;
    roundRectPath(ctx, 44, 44, W - 88, H - 88, 24);
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';

    // Top badge
    ctx.fillStyle = 'rgba(107, 57, 134, 0.1)';
    roundRectPath(ctx, W / 2 - 220, 78, 440, 50, 25);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 158, 76, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#6b3986';
    ctx.font = '700 24px "Alexandria", "Tajawal", Tahoma, sans-serif';
    ctx.fillText('✦ مبادرة جنيه يروي مجد وطن ١٤٤٨هـ ✦', W / 2, 112);

    // School title
    ctx.fillStyle = '#241133';
    ctx.font = '700 42px "Amiri", Georgia, serif';
    ctx.fillText(schoolName, W / 2, 198, W - 140);

    // Subtitle
    ctx.fillStyle = '#5c4968';
    ctx.font = '600 24px "Alexandria", "Tajawal", Tahoma, sans-serif';
    ctx.fillText(subtitle, W / 2, 250, W - 150);

    // White QR card container
    var boxSize = 540;
    var boxX = (W - boxSize) / 2;
    var boxY = 296;
    ctx.save();
    ctx.shadowColor = 'rgba(36, 17, 51, 0.14)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, boxX, boxY, boxSize, boxSize, 28);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#c89e4c';
    ctx.lineWidth = 3;
    roundRectPath(ctx, boxX, boxY, boxSize, boxSize, 28);
    ctx.stroke();

    var qrCanvas = document.createElement('canvas');
    drawQrToCanvas(qrCanvas, url, { size: 480, quietZone: 4, dark: '#241133', light: '#ffffff' });
    var drawOffset = (boxSize - qrCanvas.width) / 2;
    ctx.drawImage(qrCanvas, boxX + drawOffset, boxY + drawOffset);

    // Steps hint
    ctx.fillStyle = '#6b3986';
    ctx.font = '700 25px "Alexandria", "Tajawal", Tahoma, sans-serif';
    ctx.fillText('وجّهي كاميرا الجوال نحو الرمز لفتح الصفحة فورًا', W / 2, 912, W - 140);

    // URL pill (LTR)
    ctx.fillStyle = 'rgba(36, 17, 51, 0.06)';
    roundRectPath(ctx, 84, 948, W - 168, 60, 16);
    ctx.fill();
    ctx.direction = 'ltr';
    ctx.fillStyle = '#3b204d';
    ctx.font = '600 21px ui-monospace, Consolas, monospace';
    ctx.fillText(url, W / 2, 986, W - 210);

    // Footer ornament
    ctx.direction = 'rtl';
    ctx.fillStyle = '#8b6826';
    ctx.font = '700 22px "Amiri", Georgia, serif';
    ctx.fillText('ثلاثة قرون من المجد • من إرث الأجداد إلى ابتكار الأحفاد', W / 2, 1062);

    return canvas;
  }

  var api = {
    buildQrMatrix: buildQrMatrix,
    drawQrToCanvas: drawQrToCanvas,
    renderQrPosterCanvas: renderQrPosterCanvas,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.JunaihQR = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
