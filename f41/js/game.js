/* メリーゴーラウンド — 進行
   止まっている（夕方）→ さわる（さわらなくても8秒で）→ ベル・明かりがつく・ゆっくり回り出す
   → 約22秒後に速く、音楽と光でいっぱい（転機）→ ゆっくり止まる → 明かりだけが残る（さわるともう一度） */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U;
  var G = MG.game = {};

  G.AUTO_START = 8;      /* さわらなくても、この秒数で動きはじめる */
  G.SPIN_UP = 6.5;       /* ゆっくりの速さになるまで */
  G.RIDE = 15.5;         /* ゆっくり回っている時間（さわると短くなる） */
  G.CLIMB = 5;           /* 速くなるまで */
  G.CLIMAX = 24;         /* 速く回っている時間 */
  G.STOP = 17;           /* 止まるまで */
  G.W_SLOW = U.TAU / 19; /* ゆっくり：1周19秒 */
  G.W_FAST = U.TAU / 7.2;/* 速い：1周7.2秒 */

  G.init = function () {
    G.t = 0; G.phase = 'idle'; G.phT = 0; G.rot = 0; G.w = 0; G.onT = -1; G.lit = 0; G.party = 0;
    G.dusk = 0.08; G.taps = 0; G.rideT = 0; G.sparks = []; G.rings = []; G.rounds = 0; G.wFrom = 0; G.hint = 0;
  };
  function go(ph) {
    G.phase = ph; G.phT = 0; G.wFrom = G.w;
    if (MG.audio) MG.audio.phase(ph);
  }
  G.start = function () {
    if (G.onT < 0) G.onT = 0;
    G.rideT = 0; G.rounds++;
    go('start');
    if (MG.audio) MG.audio.bell();
  };

  G.update = function (dt) {
    G.t += dt; G.phT += dt;
    if (G.onT >= 0) G.onT += dt;
    G.lit = G.onT < 0 ? 0 : U.smooth(G.onT / 2.2);
    var ph = G.phase, k, dTarget = 0.1;
    if (ph === 'idle') {
      if (G.t > G.AUTO_START) G.start();
      dTarget = 0.12;
    } else if (ph === 'start') {
      k = U.sat(G.phT / G.SPIN_UP);
      G.w = U.lerp(G.wFrom, G.W_SLOW, k * k * (3 - 2 * k));
      if (G.phT >= G.SPIN_UP) go('ride');
      dTarget = 0.35;
    } else if (ph === 'ride') {
      G.w = G.W_SLOW; G.rideT += dt;
      if (G.rideT >= G.RIDE) go('climax');
      dTarget = 0.5;
    } else if (ph === 'climax') {
      k = U.sat(G.phT / G.CLIMB);
      G.w = U.lerp(G.wFrom, G.W_FAST, U.easeInOut(k));
      if (G.phT >= G.CLIMAX) go('slow');
      dTarget = 0.72;
    } else if (ph === 'slow') {
      k = U.sat(G.phT / G.STOP);
      /* なめらかに減速（最後はそっと止まる） */
      G.w = G.wFrom * (1 - k) * (1 - k) * (1 + 0.6 * k);
      if (k >= 1) { G.w = 0; go('rest'); }
      dTarget = 0.92;
    } else if (ph === 'rest') {
      G.w = 0; dTarget = 1;
    }
    G.rot += G.w * dt;
    /* にぎやかさ */
    var pt = ph === 'climax' ? U.sat(G.phT / 3) : ph === 'slow' ? 1 - U.sat(G.phT / 5) : 0;
    G.party = U.approach(G.party, pt, 2.5, dt);
    /* 空はだんだん夜へ（もどらない） */
    G.dusk = Math.max(G.dusk, U.approach(G.dusk, dTarget, 0.05, dt));
    G.hint = ph === 'idle' && G.t > 2.2 ? Math.min(1, G.hint + dt) : Math.max(0, G.hint - dt * 2);
    /* きらきら */
    for (var i = G.sparks.length - 1; i >= 0; i--) {
      var s = G.sparks[i]; s.t += dt;
      s.vy += 260 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.exp(-1.5 * dt);
      if (s.t > s.life) G.sparks.splice(i, 1);
    }
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
  };

  G.tap = function (x, y) {
    G.taps++;
    G.rings.push({ x: x, y: y, t: 0 });
    var ph = G.phase;
    if (MG.carousel) MG.carousel.touch(x, y);
    if (ph === 'idle' || ph === 'rest') { G.start(); burst(x, y, 10); return; }
    if (ph === 'start' || ph === 'ride') G.rideT += 2.2;
    burst(x, y, ph === 'climax' ? 16 : 11);
    if (MG.audio) MG.audio.chime(x / Math.max(1, MG.view.W));
  };
  function burst(x, y, n) {
    if (G.sparks.length > 140) G.sparks.splice(0, n);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * U.TAU, v = 120 + Math.random() * 260;
      G.sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, t: 0, life: 0.9 + Math.random() * 0.7, sz: 10 + Math.random() * 16, ci: Math.floor(Math.random() * 6) });
    }
  }
})(window);
