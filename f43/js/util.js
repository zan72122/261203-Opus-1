/* 新幹線 — 共通の小道具（数値・乱数・ノイズ・色） */
(function (g) {
  'use strict';
  var SK = g.SK = g.SK || {};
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

  var U = SK.U = {
    PI: PI, TAU: TAU, DEG: PI / 180,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeInOut: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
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
        x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; a *= 0.5;
      }
      return s / tot;
    },
    n1: function (x, seed) { return U.n2(x, (seed || 0) * 7.31 + 0.5); },

    /* 色 [r,g,b]（0..255） */
    rgb: function (c, a) {
      var r = c[0] < 0 ? 0 : c[0] > 255 ? 255 : c[0] | 0, gg = c[1] < 0 ? 0 : c[1] > 255 ? 255 : c[1] | 0, b = c[2] < 0 ? 0 : c[2] > 255 ? 255 : c[2] | 0;
      if (a === undefined || a >= 1) return 'rgb(' + r + ',' + gg + ',' + b + ')';
      return 'rgba(' + r + ',' + gg + ',' + b + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    mix: function (c1, c2, t) { return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t]; },
    mul: function (c, k) { return [c[0] * k, c[1] * k, c[2] * k]; },
    mulc: function (c, d) { return [c[0] * d[0] / 255, c[1] * d[1] / 255, c[2] * d[2] / 255]; },
    add: function (c, d, k) { k = k === undefined ? 1 : k; return [c[0] + d[0] * k, c[1] + d[1] * k, c[2] + d[2] * k]; },

    /* キーフレームの色：keys = [[t, [r,g,b]], ...] */
    keyc: function (keys, t) {
      if (t <= keys[0][0]) return keys[0][1].slice();
      for (var i = 1; i < keys.length; i++) {
        if (t <= keys[i][0]) {
          var a = keys[i - 1], b = keys[i], u = (t - a[0]) / (b[0] - a[0]);
          u = u * u * (3 - 2 * u);
          return U.mix(a[1], b[1], u);
        }
      }
      return keys[keys.length - 1][1].slice();
    },
    keyv: function (keys, t) {
      if (t <= keys[0][0]) return keys[0][1];
      for (var i = 1; i < keys.length; i++) {
        if (t <= keys[i][0]) {
          var a = keys[i - 1], b = keys[i], u = (t - a[0]) / (b[0] - a[0]);
          u = u * u * (3 - 2 * u);
          return a[1] + (b[1] - a[1]) * u;
        }
      }
      return keys[keys.length - 1][1];
    },

    makeCanvas: function (w, h) {
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
      return c;
    },
    now: function () { return (g.performance && g.performance.now) ? g.performance.now() : Date.now(); }
  };

  /* URL の確かめ用パラメータ */
  SK.param = function (k, d) {
    var m = new RegExp('[?&]' + k + '=([^&#]*)').exec(g.location.search);
    return m ? decodeURIComponent(m[1]) : d;
  };
})(window);
