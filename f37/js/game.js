/* 輪転印刷機 — 進行：しずかな工場 → 合図 → 回りはじめ（インキ着け・色が重なる） → 加速 → 全速（紙の川と絵の紙）
   → ゆっくり止まる → 夕方の光の中の紙の山 → 次の朝（新しいロールと新しい絵） */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, W = RP.web, P = RP.press, DL = RP.del, H = RP.hall, cam = RP.cam, A = RP.art, AU = RP.audio;
  var G = RP.game = { t: 0 };
  var VMAX = 4.2;
  G.VMAX = VMAX;

  /* カメラのショット */
  var SH = {
    calm: { tx: 2.4, ty: 1.0, tz: 0, vw: 7.2, vh: 5.4, ay: 0.57, hy: 4.4, dz: 11.5 },
    units: { tx: 7.1, ty: 1.15, tz: 0, vw: 10.8, vh: 7.6, ay: 0.57, hy: 6.2, dz: 16.5 },
    wide: { tx: 13.0, ty: 1.2, tz: 0, vw: 22, vh: 12.4, ay: 0.6, hy: 18, dz: 29 },
    del: { tx: 23.05, ty: 1.1, tz: 0, vw: 4.8, vh: 3.5, ay: 0.52, hy: 4.4, dz: 7.0 },
    after: { tx: 23.6, ty: 0.8, tz: 0, vw: 8.6, vh: 6.0, ay: 0.58, hy: 5.2, dz: 13 }
  };
  G.SH = SH;
  var tmpShot = {};

  G.init = function () {
    G.design = Math.floor(Math.random() * A.DESIGNS.length);
    var d = parseInt(RP.param('design', ''), 10); if (!isNaN(d)) G.design = d;
    G.set = A.make(G.design);
    G.reset(true);
  };
  G.reset = function (first) {
    G.phase = 'calm'; G.pt = 0; G.rt = 0; G.warp = 0; G.taps = 0; G.fade = first ? 0 : 1; G.fadeDir = first ? 0 : -1;
    G.rings = [];
    G.dens = [0, 0, 0, 0];
    G.eve = 0; G.stopT = 0; H.day = 1;
    W.reset(G.set);
    P.reset();
    DL.reset();
    W.build(P.rollR, P.dancerY());
    for (var k in SH.calm) cam.shot[k] = SH.calm[k];
    cam.apply();
  };

  G.tap = function (x, y) {
    G.rings.push({ x: x, y: y, t: 0 });
    if (G.rings.length > 8) G.rings.shift();
    G.taps++;
    AU.tap();
    if (G.phase === 'calm') startWarn();
    else if (G.phase === 'warn') G.pt = Math.max(G.pt, 1.4);
    else if (G.phase === 'run') { if (G.rt < 18) G.warp = Math.min(G.warp + 1.6, 6); else G.surge = 1; }
    else if (G.phase === 'stop' && G.pt > 3) beginNext();
  };
  function startWarn() { G.phase = 'warn'; G.pt = 0; AU.chime(); }
  function beginNext() { if (G.fadeDir === 0) { G.fadeDir = 1; } }

  G.update = function (dt) {
    if (!(dt > 0)) return;
    G.t += dt; G.pt += dt;
    var i;
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
    var vT = 0, accel = 0.35;
    if (G.phase === 'calm') {
      if (G.pt > 9) startWarn();
    } else if (G.phase === 'warn') {
      P.warn = (Math.floor(G.pt * 2) % 2 === 0) ? 1 : 0.15;
      if (G.pt > 2.0) { G.phase = 'run'; G.pt = 0; G.rt = 0; P.warn = 0; AU.start(); }
    } else if (G.phase === 'run') {
      /* さわると先へ進む（早送り） */
      var w = Math.min(G.warp, dt * 2.5); G.warp -= w;
      G.rt += dt + w;
      var rt = G.rt;
      P.run = U.sat(rt * 2);
      for (i = 0; i < 4; i++) {
        P.inkUp[i] = U.sat((rt - 0.8 - i * 0.6) / 3.5);
        G.dens[i] = U.smooth((rt - 2.5 - i * 1.4) / 2.2);
      }
      vT = rt < 7.5 ? 0.6 : VMAX;
      if (rt > 7.5 && W.v < VMAX && dt > 0) accel = 0.35 + w / dt * 0.25;
      if (rt > 52) { G.phase = 'slow'; G.pt = 0; }
    } else if (G.phase === 'slow') {
      vT = 0; accel = 0.32 * (W.v > 0.6 ? 1 : 0.6);
      if (W.v <= 0.0005) { W.v = 0; G.phase = 'stop'; G.pt = 0; P.run = 0; AU.hiss(); }
    } else if (G.phase === 'stop') {
      P.run = 0;
      if (G.pt > 24) beginNext();
    }
    /* 全速のときにさわると、少しだけ勢いがつく */
    if (G.surge) { G.surge = Math.max(0, G.surge - dt * 0.8); }
    var vT2 = vT + (G.phase === 'run' && G.rt > 18 ? 0.5 * (G.surge || 0) : 0);
    W.v = U.toward(W.v, vT2, accel * dt * (vT2 < W.v && G.phase === 'slow' ? (0.3 + 0.7 * U.sat(W.v / 1.5)) : 1));
    P.accel = W.v < vT2 ? 1 : 0;
    /* 紙を送る */
    W.advance(W.v * dt);
    P.update(dt, G.t);
    W.build(P.rollR, P.dancerY());
    W.print(G.dens);
    DL.cut();
    DL.update(dt);
    P.heat = U.approach(P.heat || 0, P.run, 0.25, dt);
    /* 夕方の光 */
    var eT = (G.phase === 'slow' ? 0.5 : G.phase === 'stop' ? 1 : 0);
    G.eve = U.approach(G.eve, eT, 0.18, dt);
    H.eve = G.eve;
    /* 昼の光の筋：しずかなときだけ（回りはじめると、うすれていく） */
    H.day = U.approach(H.day === undefined ? 1 : H.day, (G.phase === 'calm' || G.phase === 'warn') ? 1 : 0, 0.4, dt);
    RP.light.c = U.mix3([1, 1, 1], [1.02, 0.95, 0.9], G.eve);
    /* 次の朝へ */
    if (G.fadeDir > 0) {
      G.fade = Math.min(1, G.fade + dt / 1.4);
      if (G.fade >= 1) { G.design = (G.design + 1 + Math.floor(Math.random() * (A.DESIGNS.length - 1))) % A.DESIGNS.length; G.set = A.make(G.design); G.reset(false); }
    } else if (G.fadeDir < 0) {
      G.fade = Math.max(0, G.fade - dt / 1.4); if (G.fade <= 0) G.fadeDir = 0;
    }
    camera(dt);
  };

  /* ---------- カメラ ---------- */
  function camera(dt) {
    var s, rt = G.rt;
    if (G.phase === 'calm' || G.phase === 'warn') {
      s = cam.blend(SH.calm, SH.calm, 0, tmpShot);
      s.tx += 0.15 * Math.sin(G.t * 0.12);
    } else if (G.phase === 'run') {
      if (rt < 9.5) s = cam.blend(SH.calm, SH.units, U.sstep(1.5, 9.5, rt), tmpShot);
      else if (rt < 17) s = cam.blend(SH.units, SH.wide, U.sstep(9.5, 16, rt), tmpShot);
      else if (rt < 29) s = cam.blend(SH.wide, SH.del, U.sstep(21, 28, rt), tmpShot);
      else s = cam.blend(SH.del, SH.after, U.sstep(42, 52, rt), tmpShot);
    } else {
      var k = U.sat(G.pt / 20);
      s = cam.blend(SH.after, SH.after, 0, tmpShot);
      if (G.phase === 'stop') { s.vw *= 1 - 0.12 * U.smooth(k); s.tx -= 0.8 * U.smooth(k); }
    }
    /* なめらかに追う */
    var c = cam.shot, r = 1 - Math.exp(-dt * 3);
    for (var key in s) c[key] += (s[key] - c[key]) * r;
    cam.apply();
  }
  G.camera = camera;
})(window);
