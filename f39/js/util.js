/* ロープウェイ — 共通の小道具（数値・乱数・ノイズ・色） */
(function (g) {
  'use strict';
  var RW = g.RW = g.RW || {};
  var PI = Math.PI, TAU = PI * 2;

  /* 値ノイズ用の乱数表（256×256、くり返し） */
  var NT = new Float32Array(256 * 256);
  (function () {
    var s = 7654321;
    for (var i = 0; i < NT.length; i++) {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      NT[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
  })();

  var U = RW.U = {
    PI: PI, TAU: TAU, DEG: PI / 180, NT: NT,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeInOut: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    /* なめらかな max / min（k は つなぎ目の幅） */
    smax: function (a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; },
    smin: function (a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; },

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
    hash2: function (ix, iy) { return NT[((iy & 255) << 8) | (ix & 255)]; },

    /* 2次元の値ノイズ（0..1） */
    n2: function (x, y) {
      var fx = Math.floor(x), fy = Math.floor(y);
      var ax = x - fx, ay = y - fy;
      var ix = fx & 255, iy = fy & 255, jx = (ix + 1) & 255, jy = (iy + 1) & 255;
      var ux = ax * ax * (3 - 2 * ax), uy = ay * ay * (3 - 2 * ay);
      var r0 = iy << 8, r1 = jy << 8;
      var a = NT[r0 + ix], b = NT[r0 + jx], c = NT[r1 + ix], d = NT[r1 + jx];
      var top = a + (b - a) * ux, bot = c + (d - c) * ux;
      return top + (bot - top) * uy;
    },
    fbm: function (x, y, oct) {
      var s = 0, a = 0.5, n = U.n2, tot = 0;
      for (var i = 0; i < oct; i++) {
        s += a * n(x, y); tot += a;
        var nx = x * 1.62 - y * 1.18 + 17.3, ny = x * 1.18 + y * 1.62 + 9.1;
        x = nx; y = ny; a *= 0.5;
      }
      return s / tot;
    },
    /* 尾根の立ったノイズ（山の形） 0..1 */
    ridged: function (x, y, oct, gain) {
      var s = 0, a = 0.5, n = U.n2, tot = 0, w = 1;
      for (var i = 0; i < oct; i++) {
        var v = 1 - Math.abs(n(x, y) * 2 - 1);
        v = v * v * w;
        w = U.clamp(v * (gain || 1.6), 0, 1);
        s += a * v; tot += a;
        var nx = x * 1.71 - y * 1.05 + 31.7, ny = x * 1.05 + y * 1.71 + 5.3;
        x = nx; y = ny; a *= 0.52;
      }
      return s / tot;
    },
    n1: function (x, seed) { return U.n2(x, (seed || 0) * 7.31 + 0.5); },

    rgb: function (c, a) {
      if (a === undefined || a >= 1) return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
      return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    mix: function (c1, c2, t) { return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t]; },
    mul: function (c, k) { return [c[0] * k, c[1] * k, c[2] * k]; },
    /* 色の表（キー t の配列）から補間 */
    ramp: function (keys, t) {
      if (t <= keys[0][0]) return keys[0][1].slice();
      for (var i = 1; i < keys.length; i++) {
        if (t <= keys[i][0]) {
          var a = keys[i - 1], b = keys[i], u = (t - a[0]) / (b[0] - a[0]);
          return U.mix(a[1], b[1], u);
        }
      }
      return keys[keys.length - 1][1].slice();
    },

    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    },
    now: function () { return (g.performance && g.performance.now) ? g.performance.now() : Date.now(); },
    qp: function (name) {
      var m = new RegExp('[?&]' + name + '=(-?[\\d.]+)').exec((g.location && g.location.search) || '');
      return m ? parseFloat(m[1]) : null;
    }
  };
})(window);
