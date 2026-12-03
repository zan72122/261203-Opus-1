/* 輪転印刷機 — 共通の小道具（数値・乱数・色） */
(function (g) {
  'use strict';
  var RP = g.RP = g.RP || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = RP.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    /* 減衰しながら目標値へ（フレーム時間に依存しない） */
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    /* 一定の速さで目標値へ */
    toward: function (v, target, step) { return v < target ? Math.min(target, v + step) : Math.max(target, v - step); },
    wrap: function (v, m) { v = v % m; return v < 0 ? v + m : v; },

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

    /* 色 [r,g,b] 0..1 */
    mix3: function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },
    mul3: function (a, k) { return [a[0] * k, a[1] * k, a[2] * k]; },
    tint3: function (a, b) { return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]; },
    hex: function (h) { var n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
    css: function (c, a) {
      var r = Math.round(U.clamp(c[0], 0, 1) * 255), gg = Math.round(U.clamp(c[1], 0, 1) * 255), b = Math.round(U.clamp(c[2], 0, 1) * 255);
      return a === undefined ? 'rgb(' + r + ',' + gg + ',' + b + ')' : 'rgba(' + r + ',' + gg + ',' + b + ',' + U.clamp(a, 0, 1).toFixed(3) + ')';
    },
    /* 光の色 L をかけた色の css */
    lit: function (c, k, L, a) {
      L = L || RP.light.c;
      return U.css([c[0] * k * L[0], c[1] * k * L[1], c[2] * k * L[2]], a);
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
    canvas: function (w, h) {
      var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c;
    }
  };

  /* 部屋の光（時間で色が変わる）。lit() が使う */
  RP.light = { c: [1, 1, 1], warm: 0 };

  /* ページの ?key=value を読む（確認用） */
  RP.param = function (k, def) {
    var m = new RegExp('[?&]' + k + '=([^&]*)').exec((g.location && g.location.search) || '');
    return m ? decodeURIComponent(m[1]) : def;
  };
})(window);
