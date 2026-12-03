/* 観覧車 — 進み方（止まっている夕方 → 回り出す → 夜になって光る → 光の輪が回り続ける） */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, WH = KR.wheel, A = KR.audio;
  const G = KR.game = {
    phase: 'still', t: 0, tStart: -1, N: 0, S: 0, taps: 0, rings: [],
    lightsT: -1, parkK: 0, turn: 0
  };
  const AUTO_START = 6.5;      /* さわらなくても回り出す */
  const OMEGA = U.TAU / 110;   /* ひとまわり 110 秒 */
  const DUR_N = 21;            /* 回り出してから明かりまで（さわらない場合） */
  const N_LIGHTS = 0.72;       /* 明かりがつく暗さ */
  const N_AFTER = 13;          /* 明かりのあと夜になりきるまで */

  G.start = function () {
    if (G.phase !== 'still') return;
    G.phase = 'turn'; G.tStart = G.t;
    A.start();
  };
  G.update = function (dt) {
    G.t += dt;
    const t = G.t;
    if (G.phase === 'still' && t > AUTO_START) G.start();
    /* 回る速さ：ゆっくり上がる */
    let target = G.phase === 'still' ? 0 : OMEGA;
    const prev = WH.omega;
    if (G.tStart >= 0) {
      const k = U.clamp((t - G.tStart) / 7, 0, 1);
      target = OMEGA * U.easeInOut(k);
    }
    WH.omega = target;
    const odot = (WH.omega - prev) / Math.max(dt, 1e-3);
    G.turn = WH.omega / OMEGA;
    /* 日が暮れる */
    if (G.phase === 'turn') {
      G.N = Math.min(capN(), G.N + dt / DUR_N);
      if (G.N >= N_LIGHTS) lightsOn();
    } else if (G.phase === 'lights' || G.phase === 'night') {
      G.N = Math.min(1, G.N + dt * (1 - N_LIGHTS) / N_AFTER);
      if (G.phase === 'lights' && t - G.lightsT > 5) G.phase = 'night';
    } else {
      /* 止まっている間も、ほんの少しずつ */
      G.N = Math.min(0.06, G.N + dt * 0.004);
    }
    G.S = G.N;
    /* 遊園地の明かりは観覧車のあとで */
    if (G.lightsT >= 0) G.parkK = U.clamp((t - G.lightsT - 2.6) / 1.2, 0, 1);
    WH.update(dt, t, odot);
    WH.updateLights(dt, t);
    for (let i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 1) G.rings.splice(i, 1); }
    /* ゴンドラの中の明かりは、ゆっくりつく */
    for (const gd of WH.gond) {
      if (gd.litT >= 0 && gd.lit < 1) gd.lit = Math.min(1, gd.lit + dt * 3);
    }
  };
  /* たくさんさわっても、回り出してから MIN_TURN 秒は夕方の観覧車を見られるように */
  const MIN_TURN = 10;
  function capN() { return G.tStart < 0 ? N_LIGHTS : Math.min(1, N_LIGHTS * Math.max(0, G.t - G.tStart) / MIN_TURN + 0.02); }
  function lightsOn() {
    if (G.phase !== 'turn') return;
    G.phase = 'lights'; G.lightsT = G.t;
    WH.lightsStart(G.t);
    A.lights();
  }
  G.tap = function (x, y) {
    G.taps++;
    if (G.rings.length > 6) G.rings.shift();
    /* 池をさわったら波紋（輪の合図のかわり） */
    if (!KR.water.ripple(x, y, G.t)) G.rings.push({ x: x, y: y, t: 0 });
    /* ゴンドラが反応するのは観覧車のあたりをさわったときだけ（どこをさわっても進み方は同じ） */
    const hb = WH.hub(), inWheel = Math.hypot(x - hb.x, y - hb.y) < hb.r * 1.15;
    const ng = inWheel ? WH.nearest(x, y) : { i: -1 };
    const V = KR.view;
    if (G.phase === 'still') {
      G.start();
      if (ng.i >= 0) { WH.push(ng.i, 0.35); WH.gond[ng.i].flash = 0.8; }
      return;
    }
    if (ng.i >= 0) {
      WH.push(ng.i, 0.3 * (Math.random() < 0.5 ? -1 : 1));
      WH.gond[ng.i].flash = 0.9;
      if (G.phase === 'turn' && WH.gond[ng.i].litT < 0) WH.gond[ng.i].litT = G.t;
    }
    if (G.phase === 'turn') {
      /* さわるほど早く暗くなる */
      G.N = Math.min(N_LIGHTS, capN(), G.N + 0.03);
      if (G.N >= N_LIGHTS) lightsOn();
      A.tap(1 - y / V.H);
    } else {
      WH.wave(G.t);
      A.wave();
    }
  };
})(window);
