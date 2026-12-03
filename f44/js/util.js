/* 飛行機の離陸 — 共通の小道具（数値・乱数・ノイズ・色） */
(function (g) {
  'use strict';
  var AP = g.AP = g.AP || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = AP.U = {
    PI: PI, TAU: TAU, DEG: PI / 180,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    /* 減衰しながら目標値へ（フレーム時間に依存しない） */
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    /* 角度の差（-π..π） */
    adiff: function (a, b) { var d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; },

    /* 再現性のある乱数 */
    rng: function (seed) {
      var s = seed >>> 0;
      var f = function () {
        s = (s + 0x6D2B79F5) >>> 0;
        var t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      f.range = function (a, b) { return a + (b - a) * f(); };
      return f;
    },

    /* 2次元の値ノイズ（なめらか補間）と fbm */
    makeNoise: function (seed) {
      var r = U.rng(seed), P = new Uint8Array(512), V = new Float32Array(256), i;
      for (i = 0; i < 256; i++) { P[i] = i; V[i] = r() * 2 - 1; }
      for (i = 255; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = P[i]; P[i] = P[j]; P[j] = t; }
      for (i = 0; i < 256; i++) P[i + 256] = P[i];
      function n2(x, y) {
        var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
        var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        xi &= 255; yi &= 255;
        var a = V[P[P[xi] + yi]], b = V[P[P[xi + 1] + yi]], c = V[P[P[xi] + yi + 1]], d = V[P[P[xi + 1] + yi + 1]];
        return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
      }
      n2.fbm = function (x, y, oct, lac, gain) {
        var s = 0, a = 1, f = 1, n = 0; lac = lac || 2.03; gain = gain || 0.5;
        for (var k = 0; k < oct; k++) { s += a * n2(x * f + k * 17.3, y * f - k * 9.1); n += a; a *= gain; f *= lac; }
        return s / n;
      };
      return n2;
    },

    /* 色 [r,g,b] 0..1（1を超えてもよい：光の強さ） */
    mix3: function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },
    mul3: function (a, b) { return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]; },
    scale3: function (a, s) { return [a[0] * s, a[1] * s, a[2] * s]; },
    add3: function (a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; },
    hex: function (h) { var n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
    css: function (c, a) {
      var r = Math.round(U.clamp(c[0], 0, 1) * 255), gg = Math.round(U.clamp(c[1], 0, 1) * 255), b = Math.round(U.clamp(c[2], 0, 1) * 255);
      return a === undefined ? 'rgb(' + r + ',' + gg + ',' + b + ')' : 'rgba(' + r + ',' + gg + ',' + b + ',' + U.clamp(a, 0, 1).toFixed(3) + ')';
    },
    /* 明るすぎる色をやわらかく丸める（白とびを自然に） */
    tone: function (c) {
      var m = Math.max(c[0], c[1], c[2]);
      if (m <= 0.85) return c;
      var k = (0.85 + 0.15 * (1 - Math.exp(-(m - 0.85) / 0.15 * 1.2))) / m;
      /* 明るい所は少し白に寄せる */
      var w = U.sat((m - 1) * 0.35);
      return [c[0] * k + (1 - c[0] * k) * w, c[1] * k + (1 - c[1] * k) * w, c[2] * k + (1 - c[2] * k) * w];
    },
    /* キーフレームの表（[s, 値] の並び）を s で補間 */
    keyed: function (keys, s, isColor) {
      if (s <= keys[0][0]) return keys[0][1];
      for (var i = 1; i < keys.length; i++) {
        if (s <= keys[i][0]) {
          var t = (s - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
          t = t * t * (3 - 2 * t);
          return isColor ? U.mix3(keys[i - 1][1], keys[i][1], t) : keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * t;
        }
      }
      return keys[keys.length - 1][1];
    },

    /* 3次元ベクトル */
    v3: function (x, y, z) { return [x, y, z]; },
    dot: function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; },
    cross: function (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; },
    norm: function (a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    len: function (a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  };

  /* ページの ?key=value を読む（確認用） */
  AP.param = function (k, def) {
    var m = new RegExp('[?&]' + k + '=([^&]*)').exec((g.location && g.location.search) || '');
    return m ? decodeURIComponent(m[1]) : def;
  };
})(window);
