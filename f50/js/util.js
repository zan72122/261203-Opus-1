/* 製氷 — 共通の小道具（数値・乱数・ノイズ・色・キャンバス） */
(function (g) {
  'use strict';
  var SEI = g.SEI = g.SEI || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = SEI.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    /* 目標値へなめらかに近づく（フレーム時間に依存しない） */
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },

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

    /* 2次元の値ノイズ（-1..1）と fbm */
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
        var top = a + (b - a) * u;
        return top + ((c + (d - c) * u) - top) * v;
      }
      n2.fbm = function (x, y, oct, lac, gain) {
        var s = 0, a = 1, f = 1, n = 0; lac = lac || 2.03; gain = gain || 0.5;
        for (var k = 0; k < oct; k++) { s += a * n2(x * f + k * 17.3, y * f - k * 9.1); n += a; a *= gain; f *= lac; }
        return s / n;
      };
      return n2;
    },

    /* 色 [r,g,b] 0..1 */
    mix3: function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },
    css: function (c, a) {
      var r = Math.round(U.clamp(c[0], 0, 1) * 255), gg = Math.round(U.clamp(c[1], 0, 1) * 255), b = Math.round(U.clamp(c[2], 0, 1) * 255);
      return a === undefined ? 'rgb(' + r + ',' + gg + ',' + b + ')' : 'rgba(' + r + ',' + gg + ',' + b + ',' + U.clamp(a, 0, 1).toFixed(3) + ')';
    },
    rgba: function (r, gg, b, a) { return 'rgba(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ',' + U.clamp(a, 0, 1).toFixed(3) + ')'; },

    /* 画面外のキャンバス */
    canvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
      return c;
    },

    /* 3次元ベクトル（配列） */
    v3: function (x, y, z) { return [x, y, z]; },
    norm: function (v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; },
    dot: function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; },

    /* 点 (x,y) が多角形 [[x,y],...] の中か */
    inPoly: function (pts, x, y) {
      var c = false;
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        var a = pts[i], b = pts[j];
        if (((a[1] > y) !== (b[1] > y)) && (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])) c = !c;
      }
      return c;
    }
  };

  /* ページの ?key=value を読む（確認用） */
  SEI.param = function (k, def) {
    var m = new RegExp('[?&]' + k + '=([^&]*)').exec((g.location && g.location.search) || '');
    return m ? decodeURIComponent(m[1]) : def;
  };
})(window);
