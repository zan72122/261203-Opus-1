/* 大型フェリーの出港 — 小さな道具 */
(function (g) {
  'use strict';
  var FE = g.FE = g.FE || {};
  var U = FE.U = {};
  U.TAU = Math.PI * 2;
  U.DEG = Math.PI / 180;
  U.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.smooth = function (e0, e1, x) { var t = U.clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  U.ease = function (t) { t = U.clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
  U.damp = function (a, b, k, dt) { return b + (a - b) * Math.exp(-k * dt); };
  /* 角度の差（-π..π） */
  U.adiff = function (a, b) { var d = (a - b) % U.TAU; if (d > Math.PI) d -= U.TAU; if (d < -Math.PI) d += U.TAU; return d; };
  /* 決まった並びの乱数 */
  U.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0; var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.rand = function (a, b) { return a + Math.random() * (b - a); };
  var PERM = [], r0 = U.rng(4646);
  for (var i = 0; i < 1024; i++) PERM.push(r0());
  U.hash = function (i) { return PERM[(i | 0) & 1023]; };
  U.noise1 = function (x) {
    var i = Math.floor(x), f = x - i, a = PERM[i & 1023], b = PERM[(i + 1) & 1023];
    f = f * f * (3 - 2 * f); return a + (b - a) * f;
  };
  U.fbm1 = function (x, oct) {
    var v = 0, a = 0.5, fr = 1, n = 0; oct = oct || 4;
    for (var i = 0; i < oct; i++) { v += a * U.noise1(x * fr + i * 17.31); n += a; a *= 0.5; fr *= 2.03; }
    return v / n;
  };
  U.canvas = function (w, h) {
    var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c;
  };
  U.mix = function (a, b, t, out) {
    out = out || [0, 0, 0];
    out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
    return out;
  };
  U.mul = function (a, b, out) { out = out || [0, 0, 0]; out[0] = a[0] * b[0] / 255; out[1] = a[1] * b[1] / 255; out[2] = a[2] * b[2] / 255; return out; };
  U.rgb = function (c, a) {
    var r = c[0] < 0 ? 0 : c[0] > 255 ? 255 : c[0] | 0, gg = c[1] < 0 ? 0 : c[1] > 255 ? 255 : c[1] | 0, b = c[2] < 0 ? 0 : c[2] > 255 ? 255 : c[2] | 0;
    if (a === undefined) return 'rgb(' + r + ',' + gg + ',' + b + ')';
    return 'rgba(' + r + ',' + gg + ',' + b + ',' + (a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3) + ')';
  };
  /* 区切り点の表から色や数を取る [[x, [r,g,b]], ...] */
  U.ramp = function (tab, x, out) {
    out = out || [0, 0, 0];
    var n = tab[0][1].length;
    if (x <= tab[0][0]) { for (var k = 0; k < n; k++) out[k] = tab[0][1][k]; return out; }
    for (var i = 1; i < tab.length; i++) {
      if (x <= tab[i][0]) {
        var a = tab[i - 1][1], b = tab[i][1], t = (x - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]);
        for (var j = 0; j < n; j++) out[j] = a[j] + (b[j] - a[j]) * t;
        return out;
      }
    }
    var c1 = tab[tab.length - 1][1]; for (var m = 0; m < n; m++) out[m] = c1[m]; return out;
  };
  U.rampN = function (tab, x) {
    if (x <= tab[0][0]) return tab[0][1];
    for (var i = 1; i < tab.length; i++) if (x <= tab[i][0]) return tab[i - 1][1] + (tab[i][1] - tab[i - 1][1]) * (x - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]);
    return tab[tab.length - 1][1];
  };
})(window);
