/* モノレール — 共通の小道具（数値・乱数・色） */
(function (g) {
  'use strict';
  var MR = g.MR = g.MR || {};
  var PI = Math.PI, TAU = PI * 2;

  var U = MR.U = {
    PI: PI, TAU: TAU,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    sat: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
    smooth: function (t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: function (a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeOut: function (t) { t = U.sat(t); return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeInOut: function (t) { t = U.sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    approach: function (v, target, rate, dt) { return target + (v - target) * Math.exp(-rate * dt); },
    /* 角度の差を -PI..PI に */
    wrapAng: function (a) { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; },
    /* x を [0, L) にくり返す */
    mod: function (x, L) { x = x % L; return x < 0 ? x + L : x; },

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
      f.pick = function (arr) { return arr[Math.floor(f() * arr.length) % arr.length]; };
      return f;
    },
    /* 整数の組から 0..1 の値（窓の明かりなど、毎フレーム同じ値がほしいとき） */
    hash: function (a, b, c) {
      var h = (a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 2147483647;
      h = (h ^ (h >>> 13)) >>> 0; h = Math.imul(h, 1274126177) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    },

    /* 色 [r,g,b] 0..1 */
    hex: function (h) { var n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; },
    mix3: function (a, b, t, out) {
      out = out || [0, 0, 0];
      out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
      return out;
    },
    css: function (c, a) {
      var r = c[0] * 255 + 0.5 | 0, gg = c[1] * 255 + 0.5 | 0, b = c[2] * 255 + 0.5 | 0;
      r = r < 0 ? 0 : r > 255 ? 255 : r; gg = gg < 0 ? 0 : gg > 255 ? 255 : gg; b = b < 0 ? 0 : b > 255 ? 255 : b;
      if (a === undefined || a >= 1) return 'rgb(' + r + ',' + gg + ',' + b + ')';
      return 'rgba(' + r + ',' + gg + ',' + b + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    css3: function (r, gg, b, a) {
      r = r * 255 + 0.5 | 0; gg = gg * 255 + 0.5 | 0; b = b * 255 + 0.5 | 0;
      r = r < 0 ? 0 : r > 255 ? 255 : r; gg = gg < 0 ? 0 : gg > 255 ? 255 : gg; b = b < 0 ? 0 : b > 255 ? 255 : b;
      if (a === undefined || a >= 1) return 'rgb(' + r + ',' + gg + ',' + b + ')';
      return 'rgba(' + r + ',' + gg + ',' + b + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    /* キーフレームの表（[s, 値] の並び）を s で補間 */
    keyed: function (keys, s, isColor) {
      if (s <= keys[0][0]) return isColor ? keys[0][1].slice() : keys[0][1];
      for (var i = 1; i < keys.length; i++) {
        if (s <= keys[i][0]) {
          var t = (s - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
          t = t * t * (3 - 2 * t);
          return isColor ? U.mix3(keys[i - 1][1], keys[i][1], t) : keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * t;
        }
      }
      var l = keys[keys.length - 1][1];
      return isColor ? l.slice() : l;
    },
    /* 小さなキャンバス */
    canvas: function (w, h) {
      var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
      return c;
    }
  };

  /* ページの ?key=value を読む（確認用） */
  MR.param = function (k, def) {
    var m = new RegExp('[?&]' + k + '=([^&]*)').exec((g.location && g.location.search) || '');
    return m ? decodeURIComponent(m[1]) : def;
  };
})(window);
