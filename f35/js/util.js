/* ガントリークレーン — 共通の小道具（数値・色・乱数・キャンバス） */
(function (g) {
  'use strict';
  const GC = g.GC = g.GC || {};
  const PI = Math.PI, TAU = PI * 2;

  const U = GC.U = {
    PI, TAU, DEG: PI / 180,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    sat: (t) => (t < 0 ? 0 : t > 1 ? 1 : t),
    lerp: (a, b, t) => a + (b - a) * t,
    smooth: (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    sstep: (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); },
    easeInOut: (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    easeOut: (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return 1 - (1 - t) * (1 - t) * (1 - t); },
    easeIn: (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * t; },
    easeOutBack: (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    /* フレーム時間に依存しない指数的な追従 */
    approach: (v, target, rate, dt) => target + (v - target) * Math.exp(-rate * dt),
    wrapAngle: (a) => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; },
    /* 角度の補間（近いほうを回る） */
    lerpAngle: (a, b, t) => a + U.wrapAngle(b - a) * t,
    hash: (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); },
    noise1: (x, seed) => {
      const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      const s = (seed || 0) * 131, a = U.hash(i + s), b = U.hash(i + 1 + s);
      return a + (b - a) * u;
    },
    /* 再現性のある乱数 */
    rng: (seed) => {
      let s = seed >>> 0;
      const f = () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      f.range = (a, b) => a + (b - a) * f();
      f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
      f.pick = (arr) => arr[Math.floor(f() * arr.length)];
      return f;
    },

    /* 色 [r,g,b]（0〜255） */
    css: (c, a) => {
      const r = c[0] < 0 ? 0 : c[0] > 255 ? 255 : c[0] | 0;
      const gg = c[1] < 0 ? 0 : c[1] > 255 ? 255 : c[1] | 0;
      const b = c[2] < 0 ? 0 : c[2] > 255 ? 255 : c[2] | 0;
      if (a === undefined || a >= 1) return 'rgb(' + r + ',' + gg + ',' + b + ')';
      return 'rgba(' + r + ',' + gg + ',' + b + ',' + (a < 0 ? 0 : a).toFixed(3) + ')';
    },
    mix: (c1, c2, t) => [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t],
    mul: (c, k) => [c[0] * k, c[1] * k, c[2] * k],
    mulc: (c, l) => [c[0] * l[0], c[1] * l[1], c[2] * l[2]],
    add: (a, b, k) => [a[0] + b[0] * (k === undefined ? 1 : k), a[1] + b[1] * (k === undefined ? 1 : k), a[2] + b[2] * (k === undefined ? 1 : k)],
    hex: (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; },
    /* キーフレーム [[t, value], ...] を補間（value は数値か色） */
    keys: (k, t) => {
      if (t <= k[0][0]) return k[0][1];
      for (let i = 1; i < k.length; i++) {
        if (t <= k[i][0]) {
          const a = k[i - 1], b = k[i], u = (t - a[0]) / (b[0] - a[0]);
          if (typeof a[1] === 'number') return a[1] + (b[1] - a[1]) * u;
          return U.mix(a[1], b[1], u);
        }
      }
      return k[k.length - 1][1];
    },

    canvas: (w, h) => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
      return c;
    },
    /* 角を丸めた四角 */
    rrect: (ctx, x, y, w, h, r) => {
      r = Math.min(r, w / 2, h / 2);
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  };
  /* 光のにじみ（放射グラデーション）を一度だけ小さな画像に作っておく
     stops: [[位置, 'r,g,b', 不透明度], ...]。描くときは globalAlpha で強さを変える */
  U.glow = function (stops, size) {
    const n = size || 64, c = U.canvas(n, n), x = c.getContext('2d');
    const gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    for (const st of stops) gr.addColorStop(st[0], 'rgba(' + st[1] + ',' + st[2] + ')');
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
    return c;
  };
})(window);
(function (g) {
  'use strict';
  /* URL の確認用パラメータ */
  g.GC.param = function (name, def) {
    const m = new RegExp('[?&]' + name + '=([^&]*)').exec((g.location && g.location.search) || '');
    return m ? decodeURIComponent(m[1]) : def;
  };
})(window);
