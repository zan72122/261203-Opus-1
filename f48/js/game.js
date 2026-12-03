/* 閘門 — 進行
   まつ → 下の門が開く → 船が入る → 後ろの門が閉まる → 水が満ちる（船が上がる）→ 前の門が開く → 船が進んでいく
   → 前の門が閉まる → 水がぬける → 次の船が来る → まつ … とくり返す。
   さわらなくても時間で進み、60秒以内に船が上の水面の高さに届く。さわると少し早く進む。 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, D = LK.D, S = LK.ship;
  var G = LK.game = {};
  var GL = D.gates.low, GU = D.gates.up;

  G.WAIT = 6;            /* はじめに待つ秒数 */
  G.GATE_T = 4.6;        /* 門が開く・閉まる秒数 */
  G.XWAIT = -20;         /* 待っている船のへさきの位置 */
  G.FILL_K = 0.39;       /* 水の満ちる速さ（流量 ∝ √水位差） */

  G.init = function () {
    G.t = 0; G.phase = 'wait'; G.pt = 0; G.hurry = 0; G.taps = 0; G.idle = 0;
    G.lv = [D.yL, D.yL, D.yU];
    G.fillValve = 0; G.drainValve = 0;
    GL.open = 0; GU.open = 0;
    S.x = G.XWAIT - S.L; S.v = 0; S.y = D.yL;
    G.xIn = D.recess + 2.5;
  };

  G.log = [];
  function go(ph) { G.phase = ph; G.pt = 0; G.log.push([ph, +G.t.toFixed(2)]); if (G.onPhase) G.onPhase(ph); }

  /* 船を目標の位置へ（加速・減速して止まる） */
  function sail(xT, vmax, acc, dt) {
    var d = xT - S.x, v0 = S.v;
    var vWant = Math.min(vmax, Math.sqrt(2 * acc * Math.max(0, d)));
    if (S.v < vWant) S.v = Math.min(vWant, S.v + acc * dt); else S.v = Math.max(vWant, S.v - acc * 1.5 * dt);
    S.x += S.v * dt;
    S.acc = (S.v - v0) / Math.max(1e-3, dt);
    if (d < 0.05 && S.v < 0.05) { S.x = xT; S.v = 0; return true; }
    return false;
  }

  G.update = function (dtReal) {
    G.t += dtReal; G.idle += dtReal;
    G.hurry = U.approach(G.hurry, 0, 0.5, dtReal);
    var dt = dtReal * (1 + G.hurry);
    G.pt += dt;
    var ph = G.phase;
    if (ph === 'wait') {
      if (G.pt > G.WAIT) go('openLow');
    } else if (ph === 'openLow') {
      GL.open = U.smooth(G.pt / G.GATE_T);
      if (G.pt >= G.GATE_T) go('enter');
    } else if (ph === 'enter') {
      if (sail(G.xIn, 11, 2.0, dt)) go('closeLow');
    } else if (ph === 'closeLow') {
      GL.open = 1 - U.smooth(G.pt / G.GATE_T);
      if (G.pt >= G.GATE_T) go('fill');
    } else if (ph === 'fill') {
      G.fillValve = U.smooth(G.pt / 2.5);
      var head = D.yU - G.lv[1];
      G.lv[1] += G.FILL_K * G.fillValve * Math.sqrt(Math.max(0, head)) * dt;
      if (D.yU - G.lv[1] < 0.03) { G.lv[1] = D.yU; go('top'); }
    } else if (ph === 'top') {
      G.fillValve = Math.max(0, G.fillValve - dt / 1.5);
      if (G.pt > 2.5) go('openUp');
    } else if (ph === 'openUp') {
      GU.open = U.smooth(G.pt / G.GATE_T);
      if (G.pt >= G.GATE_T) go('exit');
    } else if (ph === 'exit') {
      sail(D.Lc + 2000, 6.5, 0.45, dt);
      if (S.x > D.Lc + D.recess + 14) go('closeUp');
    } else if (ph === 'closeUp') {
      sail(D.Lc + 2000, 6.5, 0.45, dt);
      GU.open = 1 - U.smooth(G.pt / G.GATE_T);
      if (G.pt >= G.GATE_T) go('away');
    } else if (ph === 'away') {
      /* 余韻：船がゆっくり遠ざかっていくのを見送る */
      sail(D.Lc + 2000, 6.5, 0.45, dt);
      if (G.pt > 14) go('drain');
    } else if (ph === 'drain') {
      if (S.x < D.Lc + 1900) sail(D.Lc + 2000, 6.5, 0.45, dt);
      G.drainValve = U.smooth(G.pt / 2.5);
      var hd = G.lv[1] - D.yL;
      G.lv[1] -= G.FILL_K * 1.15 * G.drainValve * Math.sqrt(Math.max(0, hd)) * dt;
      LK.world.wetA = 1;
      if (G.lv[1] - D.yL < 0.03) { G.lv[1] = D.yL; G.drainValve = 0; G.newShip(); go('arrive'); }
    } else if (ph === 'arrive') {
      if (sail(G.XWAIT - S.L, 7, 0.9, dt)) go('wait');
    }
    G.gateMoving = ph === 'openLow' || ph === 'closeLow' || ph === 'openUp' || ph === 'closeUp';
    var SC = LK.scene;
    SC.signal.low = (ph === 'enter' || (ph === 'openLow' && G.pt > G.GATE_T - 0.6)) ? 'go' : 'stop';
    SC.signal.up = (ph === 'exit' || (ph === 'openUp' && G.pt > G.GATE_T - 0.6)) ? 'go' : 'stop';
    if (ph !== 'enter' && ph !== 'exit' && ph !== 'closeUp' && ph !== 'away' && ph !== 'drain' && ph !== 'arrive') { S.v = 0; S.acc = 0; }
    S.update(dtReal);
    if (ph !== 'drain') LK.world.wetA = Math.max(0, LK.world.wetA - dtReal / 25);
    /* 船は水に浮かぶ */
    var bow = S.x + S.L, lvl = bow < D.apex + 2 ? G.lv[0] : (S.x > D.Lc + 4 ? G.lv[2] : G.lv[1]);
    S.y = lvl; S.wl = lvl;
    S.bob = 0.06 * Math.sin(G.t * 0.9) + 0.03 * Math.sin(G.t * 2.3 + 1);
    S.roll = 0.004 * Math.sin(G.t * 0.7 + 0.5);
  };

  G.newShip = function () {
    G.shipNo = (G.shipNo || 1) + 1;
    S.build(G.shipNo);
    S.x = G.XWAIT - S.L - 170; S.v = 6;
  };

  /* さわった：少し急ぐ */
  G.tap = function () {
    G.taps++; G.idle = 0;
    if (G.phase === 'wait' && G.pt > 0.8) { go('openLow'); return; }
    /* 水が満ちるところは、急いでも見えるくらいの速さに */
    var cap = G.phase === 'fill' ? 1.0 : 2.2;
    if (G.phase !== 'wait') G.hurry = Math.min(Math.max(cap, G.hurry), G.hurry + 0.6 * (G.hurry < cap ? 1 : 0));
  };

  /* 場面が変わるときの音 */
  G.onPhase = function (ph) {
    var A = LK.audio;
    if (ph === 'openLow' || ph === 'closeLow' || ph === 'openUp') A.bell();
    if (ph === 'enter' || ph === 'exit') { A.horn(2.0); S.puff(14, true); }
    if (ph === 'top') A.chime();
    if (ph === 'wait' && G.t > 5) { A.horn(1.0); S.puff(8, true); }
  };
})(window);
