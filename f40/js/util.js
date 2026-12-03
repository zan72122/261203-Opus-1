/* 観覧車 — 数の道具（数学・乱数・ノイズ・色） */
(function (g) {
  'use strict';
  const KR = g.KR = g.KR || {};
  const U = KR.U = {};
  U.TAU = Math.PI * 2;
  U.clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
  U.sstep = (a, b, x) => U.smooth((x - a) / (b - a));
  U.easeOut = (t) => { t = U.clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); };
  U.easeInOut = (t) => { t = U.clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  U.fract = (x) => x - Math.floor(x);
  /* 角度の差（-π〜π） */
  U.adiff = (a, b) => { let d = (a - b) % U.TAU; if (d > Math.PI) d -= U.TAU; if (d < -Math.PI) d += U.TAU; return d; };

  /* 種つきの乱数 */
  U.rng = function (seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.hash = function (i, j) {
    let h = (i * 374761393 + j * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  /* 値ノイズ */
  U.noise = function (x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = U.hash(xi, yi), b = U.hash(xi + 1, yi), c = U.hash(xi, yi + 1), d = U.hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  U.fbm = function (x, y, oct) {
    let s = 0, a = 0.5, n = 0;
    for (let i = 0; i < oct; i++) { s += a * U.noise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
    return s / n;
  };

  /* 色：配列 [r,g,b]（0〜255） */
  U.mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  U.mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  U.rgb = (c, a) => {
    const r = Math.round(U.clamp(c[0], 0, 255)), gg = Math.round(U.clamp(c[1], 0, 255)), b = Math.round(U.clamp(c[2], 0, 255));
    return a === undefined || a >= 1 ? 'rgb(' + r + ',' + gg + ',' + b + ')' : 'rgba(' + r + ',' + gg + ',' + b + ',' + U.clamp(a, 0, 1).toFixed(3) + ')';
  };
  /* キーフレームの色（[[s, [r,g,b]], ...]） */
  U.keys = function (ks, s) {
    if (s <= ks[0][0]) return ks[0][1].slice();
    for (let i = 1; i < ks.length; i++) {
      if (s <= ks[i][0]) {
        const t = (s - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0]);
        return U.mix(ks[i - 1][1], ks[i][1], U.smooth(t));
      }
    }
    return ks[ks.length - 1][1].slice();
  };
  U.keyv = function (ks, s) {
    if (s <= ks[0][0]) return ks[0][1];
    for (let i = 1; i < ks.length; i++) {
      if (s <= ks[i][0]) { const t = (s - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0]); return U.lerp(ks[i - 1][1], ks[i][1], U.smooth(t)); }
    }
    return ks[ks.length - 1][1];
  };
  U.hsv = function (h, s, v) {
    h = U.fract(h) * 6; const i = Math.floor(h), f = h - i;
    const p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
    const r = [v, q, p, p, t, v][i], gg = [t, v, v, q, p, p][i], b = [p, p, t, v, v, q][i];
    return [r * 255, gg * 255, b * 255];
  };
  U.canvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  };
  KR.param = function (name, def) {
    const m = new RegExp('[?&]' + name + '=([^&]*)').exec((g.location && g.location.search) || '');
    return m ? decodeURIComponent(m[1]) : def;
  };
})(window);
