/* 製氷 — 進み方（はじめ → 冷やす・凍る → はがす・持ち上げる → 透明な氷 → 余韻） */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U;
  var G = SEI.game = {};
  var AUTO_START = 6.5;      /* さわらなくても、この秒で冷やしはじめる */
  var BASE_TIME = 27;        /* さわらないときの凍る時間（秒） */

  G.init = function () {
    G.t = 0; G.phase = 'idle'; G.pt = 0;        /* pt：いまの段階に入ってからの秒 */
    G.P = 0;                 /* 凍った割合 0..1 */
    G.cold = 0.12;           /* 冷気の強さ（霧の濃さ・ファン） */
    G.fan = 1.2;             /* ファンの回る速さ（rad/s） */
    G.fanAng = 0;
    G.frost = 0;             /* 型の外側の霜 */
    G.boost = 0;
    G.tube = 0;              /* 泡立て管を引き上げた割合 */
    G.lift = 0;              /* わくを持ち上げた割合 */
    G.liftY = 0;             /* わくの高さ（m） */
    G.steam = 0;             /* はがすときの湯気 */
    G.reveal = 0;            /* 透明な氷が現れて光る */
    G.clear = 0;             /* 氷の表面の霜がとけて透きとおる */
    G.sun = 0.32;            /* 窓からの光の強さ */
    G.taps = 0; G.lastTap = -9;
    G.ev = [];               /* 音や霧へのできごと */
    G.rings = [];            /* さわったところの小さな輪 */
    G.turnAt = -1;           /* 転機（透明な氷が見えた）時刻 */
  };

  function emit(type, x, y) { G.ev.push({ type: type, x: x, y: y, t: G.t }); }
  G.emit = emit;

  function startFreeze() {
    G.phase = 'freeze'; G.pt = 0;
    G.cold = Math.max(G.cold, 0.75);
    emit('start');
  }

  G.tap = function (x, y) {
    G.taps++; G.lastTap = G.t;
    G.rings.push({ x: x, y: y, t: 0 });
    if (G.rings.length > 8) G.rings.shift();
    if (G.phase === 'idle') { startFreeze(); emit('surge', x, y); return; }
    if (G.phase === 'freeze') {
      G.boost = Math.min(2.4, G.boost + 0.62);
      G.cold = Math.min(1.45, G.cold + 0.32);
      emit('surge', x, y);
      return;
    }
    if (G.phase === 'after') { emit('sparkle', x, y); emit('puff', x, y); return; }
    emit('puff', x, y);
  };

  G.update = function (dt) {
    G.t += dt; G.pt += dt;
    var i;
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 1.1) G.rings.splice(i, 1); }
    G.boost *= Math.exp(-0.42 * dt);
    /* ファン：冷やしている間は速く */
    var fanT = G.phase === 'idle' ? 1.4 : G.phase === 'freeze' ? 9 + G.boost * 6 : G.phase === 'after' ? 3.2 : 5;
    G.fan = U.approach(G.fan, fanT, 1.2, dt);
    G.fanAng += G.fan * dt;

    if (G.phase === 'idle') {
      G.cold = U.approach(G.cold, 0.16, 0.5, dt);
      if (G.t >= AUTO_START) startFreeze();
    } else if (G.phase === 'freeze') {
      var rate = (1 + 1.55 * G.boost) / BASE_TIME;
      G.P = Math.min(1, G.P + rate * dt);
      G.cold = U.approach(G.cold, 0.95, 0.35, dt);
      if (G.P > 0.8) G.tube = Math.min(1, G.tube + dt / 2.2);
      if (G.P >= 1) { G.phase = 'frozen'; G.pt = 0; emit('frozen'); }
    } else if (G.phase === 'frozen') {
      G.tube = Math.min(1, G.tube + dt / 1.5);
      G.cold = U.approach(G.cold, 0.8, 0.5, dt);
      if (G.pt > 1.5) { G.phase = 'release'; G.pt = 0; emit('release'); }
    } else if (G.phase === 'release') {
      /* 型をあたためて氷からはがす：すき間から湯気 */
      G.steam = U.sat(G.pt / 0.4) * (1 - U.sstep(1.0, 1.7, G.pt));
      if (G.pt > 1.6) { G.phase = 'lift'; G.pt = 0; emit('lift'); }
    } else if (G.phase === 'lift') {
      var dur = 3.6;
      G.lift = U.sat(G.pt / dur);
      G.liftY = U.easeInOut(G.lift) * 2.6;
      G.steam = 0.25 * (1 - G.lift);
      if (G.liftY > 0.4) G.reveal = Math.min(1, G.reveal + dt / 3);
      if (G.turnAt < 0 && G.liftY > 0.45) { G.turnAt = G.t; emit('reveal'); }
      if (G.lift >= 1) { G.phase = 'after'; G.pt = 0; }
    } else if (G.phase === 'after') {
      G.reveal = Math.min(1, G.reveal + dt / 3);
      G.steam = 0;
      G.cold = U.approach(G.cold, 0.5, 0.25, dt);
    }
    if (G.phase !== 'idle' && G.phase !== 'freeze') G.P = 1;
    G.frost = U.approach(G.frost, U.sstep(0.02, 0.85, G.P) * (G.phase === 'release' || G.phase === 'lift' || G.phase === 'after' ? 0.55 : 1), 1.2, dt);
    if (G.reveal > 0) G.clear = Math.min(1, G.clear + dt / 5);
    /* 光：はじめは雲ごしの弱い光、氷ができると雲が切れて強く */
    var sunT = 0.32 + 0.68 * U.smooth(G.reveal);
    if (G.phase === 'after') sunT *= 0.93 + 0.07 * Math.sin(G.pt * 0.21) * Math.sin(G.pt * 0.13 + 1);
    G.sun = U.approach(G.sun, sunT, 1.5, dt);
  };

  /* 前線（凍ったところのふち）の進み方 q：はじめ速く、あとはゆっくり、最後はすっと閉じる */
  G.front = function () {
    var P = G.P;
    return U.sat(P);
  };
})(window);
