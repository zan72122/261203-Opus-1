/* 輪転印刷機 — 進行
   朝：止まった機械と、台車の上の4色のインキ缶。缶をさわる順番で、どのユニットにどの色が入るかが決まる。
   レバーを上げると「ポーン」と合図して回りはじめる。レバーの段で速さが変わる（速くしすぎると紙がつまる）。
   紙がなくなる・止めたまましばらくたつと夕方になり、今日の刷り上がりの山と、かべの絵がならぶ。さわると次の朝へ。
   何もしないと、缶がひとりでに順番どおり入って回りはじめる（はじめの60秒の流れはもとのまま）。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, W = RP.web, P = RP.press, DL = RP.del, H = RP.hall, cam = RP.cam, A = RP.art, AU = RP.audio;
  var IK = RP.ink, TR = RP.trb, GL = RP.gal, LY = RP.layout, D = RP.draw;
  var G = RP.game = { t: 0 };
  var SPEEDS = G.SPEEDS = [0, 1.0, 2.0, 3.0, 4.0, 5.3];
  G.VMAX = 4.2;
  var ROLL_LEN = G.ROLL_LEN = 260;

  /* カメラ：近くのショット（機械にそって x で変わる）、全体、夕方 */
  var KF = [
    { tx: 2.4, ty: 1.0, tz: 0, vw: 7.6, vh: 5.6, ay: 0.57, hy: 4.4, dz: 11.5 },
    { tx: 6.4, ty: 0.95, tz: 0, vw: 12.6, vh: 8.9, ay: 0.53, hy: 6.2, dz: 17.5 },
    { tx: 14.2, ty: 1.1, tz: 0, vw: 11.5, vh: 8.0, ay: 0.56, hy: 6.2, dz: 16.5 },
    { tx: 23.1, ty: 1.0, tz: 0, vw: 6.8, vh: 4.9, ay: 0.53, hy: 4.6, dz: 9.2 },
    { tx: 25.6, ty: 1.0, tz: 0, vw: 8.4, vh: 6.0, ay: 0.56, hy: 5.2, dz: 12 }
  ];
  var SH = {
    wide: { tx: 12.6, ty: 1.2, tz: 0, vw: 25.5, vh: 14.2, ay: 0.58, hy: 18, dz: 30 },
    after: { tx: 23.6, ty: 0.9, tz: 0, vw: 9.4, vh: 6.6, ay: 0.6, hy: 5.2, dz: 13 }
  };
  G.SH = SH; G.KF = KF;
  var tmpA = {}, tmpB = {}, tmpC = {};
  function closeShot(x, out) {
    x = U.clamp(x, KF[0].tx, KF[KF.length - 1].tx);
    for (var i = 0; i < KF.length - 1; i++) if (x <= KF[i + 1].tx) break;
    var a = KF[i], b = KF[Math.min(i + 1, KF.length - 1)], t = b.tx > a.tx ? (x - a.tx) / (b.tx - a.tx) : 0;
    return cam.blend(a, b, U.smooth(t), out);
  }

  G.init = function () {
    GL.load();
    G.design = Math.floor(Math.random() * A.DESIGNS.length);
    var d = parseInt(RP.param('design', ''), 10); if (!isNaN(d)) G.design = d;
    G.set = A.make(G.design);
    G.reset(true);
  };
  G.reset = function (first) {
    G.phase = 'ready'; G.pt = 0; G.rt = 0; G.started = false;
    G.lever = 0; G.leverPos = 0; G.leverHist = []; G.estop = false;
    G.regErr = 0; G.overT = 0; G.idle = 0; G.stuck = 0; G.autoT = 0; G.autoStep = 0; G.jerk = 0;
    G.flip = 0; W.flip = false; G.rollStart = 0; G.rollLeft = 1; G.rollOut = false;
    G.stats = { kinds: {}, g: [0, 0, 0], n: 0, jams: 0, splash: 0, ribbon: 0 };
    G.ending = null; G.endT = 0;
    G.fade = first ? 0 : 1; G.fadeDir = first ? 0 : -1;
    G.rings = []; G.taps = 0; G.sample = null; G.focus = null;
    G.eve = 0; H.day = 1;
    G.camX = KF[1].tx; G.camXc = G.camX; G.wide = 0; G.wideC = 0; G.manual = 99;
    W.reset(G.set);
    P.reset(); DL.reset(); IK.reset(); TR.reset();
    W.build(P.rollR, P.dancerY());
    G.camera(0, true);
  };

  /* ---------- 出来事（カメラが見に行く・かべに飾る） ---------- */
  G.event = function (ev, a) {
    if (ev === 'land') {
      var s = a;
      if (s.waste) return;
      G.stats.n++; G.stats.g[s.grade]++;
      G.stats.kinds[s.kind] = (G.stats.kinds[s.kind] || 0) + 1;
      if (!GL.has(s.kind)) GL.discover(s.kind, s.rec, { x: 23.65, y: 1.05, z: 0 });
    } else if (ev === 'ribbon') {
      G.stats.ribbon++;
      if (!GL.has('ribbon')) GL.discover('ribbon', a, { x: 23.65, y: 1.2, z: 0 });
    } else if (ev === 'splash') {
      G.stats.splash++;
      G.lookAt(LY.units[a].xc, 5);
    } else if (ev === 'unjam') {
      G.lookAt(null, 0);
    }
  };
  /* しばらくその場所を見る（指でうごかしている間はしない） */
  G.lookAt = function (x, sec) {
    if (x === null) { G.focus = null; return; }
    if (G.manual < 4) return;
    G.focus = { x: x, t: sec };
  };

  /* ---------- レバー ---------- */
  G.setLever = function (n) {
    n = U.clamp(Math.round(n), 0, 5);
    if (n === G.lever) return;
    if (n > G.lever) {
      if (G.phase === 'end' || G.fadeDir) return;
      if (TR.jam) { AU.nope(); G.nudge = { what: 'jam', t: 1.2 }; return; }
      if (G.estop) { AU.nope(); G.nudge = { what: 'estop', t: 1.2 }; return; }
      if (G.rollOut) { AU.nope(); G.nudge = { what: 'reel', t: 1.2 }; return; }
    }
    G.leverHist.push({ t: G.t, d: n - G.lever });
    while (G.leverHist.length && G.leverHist[0].t < G.t - 1.1) G.leverHist.shift();
    G.lever = n;
    AU.click(n);
    if (n > 0 && G.phase === 'ready') startWarn();
    /* 急に上げすぎ（連打・いっきに引く）：ゆれて色がずれる。いちばん上までなら、紙がつまる */
    var up = 0; for (var i = 0; i < G.leverHist.length; i++) if (G.leverHist[i].d > 0) up += G.leverHist[i].d;
    if (up >= 3 && n >= 3) { G.regErr = Math.max(G.regErr, 2.2); G.jerk = 1; if (n >= 5) G.overT = Math.max(G.overT, 1.4); }
  };
  function startWarn() { G.phase = 'warn'; G.pt = 0; AU.chime(); }
  G.toggleStop = function () {
    G.estop = !G.estop;
    if (G.estop) { G.lever = 0; AU.estop(); }
    else AU.release();
  };
  G.regLevel = function () {
    var steady = W.v > 3.5 ? (G.lever >= 5 ? 1.4 : G.lever >= 4 ? 0.5 : 0) : 0;
    var e = Math.max(G.regErr, steady);
    return e > 1.2 ? 2 : e > 0.35 ? 1 : 0;
  };

  /* ---------- 巻取紙 ---------- */
  G.tapReel = function () {
    if (G.phase === 'end') return;
    var stopped = W.v < 0.05;
    if (P.flipA > 0 || P.spliceA > 0) return;
    if ((stopped && G.rollLeft < 0.15) || (!stopped && G.rollLeft < 0.4) || G.rollOut) { P.spliceA = 0.001; AU.splice(); return; }
    if (stopped) { P.flipA = 0.001; AU.flip(); return; }
    P.tug = 1; AU.boing();
  };
  G.newRoll = function () { G.rollStart = W.feed; G.rollLeft = 1; G.rollOut = false; };
  G.flipNow = function () { G.flip = G.flip ? 0 : 1; W.flip = !!G.flip; };

  /* ---------- さわる所（機械） ---------- */
  G.hits = function (list) {
    var uu = LY.units, i;
    for (i = 0; i < 4; i++) (function (u) {
      var b = D.sbox(uu[u].x0, uu[u].x1, 0, 2.85, -0.85, 0.85, 4);
      list.push({ pri: 30, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, kind: 'unit', u: u });
    })(i);
    var r = LY.roll, R = Math.max(P.rollR, 0.3), bb = D.sbox(r.x - R - 0.1, r.x + R + 0.1, 0, r.y + R + 0.1, -0.8, 0.8, 6);
    list.push({ pri: 31, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, kind: 'reel' });
    var d = LY.dryer; bb = D.sbox(d.x0, d.x1, 0, d.y1 + 0.1, -0.95, 0.95, 4);
    list.push({ pri: 30, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, kind: 'dryer' });
    bb = D.sbox(16.5, 18.45, 0, 2.0, -0.72, 0.74, 4);
    list.push({ pri: 30, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, kind: 'chill' });
  };

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    if (!(dt > 0)) return;
    G.t += dt; G.pt += dt; G.idle += dt; G.manual += dt;
    /* さわってはいるけれど先へ進めない時間（止まったまま・非常停止・紙づまり）。手伝いとヒントに使う */
    if ((G.phase === 'run' && !TR.jam && !G.estop) || G.phase === 'warn' || G.phase === 'end' || G.fadeDir) G.stuck = 0; else if (!G.sample) G.stuck += dt;
    var i;
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
    if (G.nudge) { G.nudge.t -= dt; if (G.nudge.t <= 0) G.nudge = null; }
    if (G.focus) { G.focus.t -= dt; if (G.focus.t <= 0) G.focus = null; }
    autopilot(dt);

    var vT = 0, acc = 0.55;
    if (G.phase === 'ready') {
      P.run = U.approach(P.run, 0, 2, dt);
    } else if (G.phase === 'warn') {
      P.warn = (Math.floor(G.pt * 2.5) % 2 === 0) ? 1 : 0.15;
      if (G.pt > 1.3) { G.phase = 'run'; G.pt = 0; P.warn = 0; AU.start(); if (!G.started) { G.started = true; G.rt = 0; } }
    } else if (G.phase === 'run') {
      G.rt += dt;
      P.run = U.approach(P.run, 1, 2.5, dt);
      vT = SPEEDS[G.lever];
      if (G.jerk) acc = 1.5;
      if (vT < W.v) acc = 0.8;
      if (G.estop) { vT = 0; acc = 3.0; }
      if (TR.jam) { vT = 0; acc = 3.5; }
      /* 速すぎ：紙がつまる */
      if (G.lever >= 5 && W.v > 4.5) G.overT += dt; else G.overT = Math.max(0, G.overT - dt * 0.5);
      if (G.overT > 2.2 && !TR.jam) {
        G.overT = 0; TR.startJam('fast'); G.lever = 0; G.stats.jams++;
        var pj = Math.floor((W.feed - W.lAtX(Math.min(TR.jam.x, 16))) / W.L);
        if (!GL.has('crumple')) GL.discover('crumple', W.rec(pj), { x: TR.jam.x, y: W.y + 0.4, z: 0 });
        G.lookAt(TR.jam.x, 6);
      }
      /* 紙がなくなる */
      if (G.rollLeft <= 0.015 && !G.rollOut) { G.rollOut = true; G.lever = 0; AU.nope(); }
      if (G.lever === 0 && W.v < 0.01) { W.v = 0; G.phase = 'ready'; G.pt = 0; AU.hiss(); }
    }
    G.jerk = Math.max(0, (G.jerk || 0) - dt);
    G.regErr = Math.max(0, G.regErr - dt * 0.5);
    W.v = U.toward(W.v, vT, acc * dt * (vT < W.v ? (0.35 + 0.65 * U.sat(W.v / 1.5)) : 1));
    if (W.v < 0) W.v = 0;
    P.accel = W.v < vT - 0.05 ? 1 : 0;
    P.red = G.estop ? 1 : TR.jam ? (Math.floor(G.t * 2) % 2 ? 1 : 0.2) : 0;
    P.orange = DL.knifeLamp();

    /* 紙を送る */
    W.advance(W.v * dt);
    G.rollLeft = Math.max(0, 1 - (W.feed - G.rollStart) / ROLL_LEN);
    P.update(dt, G.t);
    W.build(P.rollR, P.dancerY());
    stamp();
    DL.cut();
    DL.update(dt);
    IK.update(dt, P.run, W.v, G.lever);
    for (i = 0; i < 4; i++) P.inkUp[i] = IK.units[i].up;
    TR.update(dt, P.run, W.v);
    P.heat = TR.heat;
    GL.update(dt);

    /* 夕方 */
    if (G.phase === 'ready' && G.started && !G.fadeDir) {
      var long = G.rollOut ? 2.5 : 22;
      if (G.pt > long && G.idle > Math.min(long, 12) && !TR.jam && !G.estop && G.stats.n + G.stats.ribbon > 0) goEnd();
    }
    if (G.phase === 'end') {
      G.endT += dt;
      if (G.endT > 28 && G.idle > 20) G.next();
    }
    var eT = G.phase === 'end' ? 1 : 0;
    G.eve = U.approach(G.eve, eT, 0.2, dt);
    H.eve = G.eve;
    H.day = U.approach(H.day === undefined ? 1 : H.day, (!G.started) ? 1 : 0, 0.4, dt);
    RP.light.c = U.mix3([1, 1, 1], [1.02, 0.95, 0.9], G.eve);
    /* 次の朝へ */
    if (G.fadeDir > 0) {
      G.fade = Math.min(1, G.fade + dt / 1.4);
      if (G.fade >= 1) { G.design = (G.design + 1 + Math.floor(Math.random() * (A.DESIGNS.length - 1))) % A.DESIGNS.length; G.set = A.make(G.design); G.reset(false); }
    } else if (G.fadeDir < 0) {
      G.fade = Math.max(0, G.fade - dt / 1.4); if (G.fade <= 0) G.fadeDir = 0;
    }
    G.camera(dt);
  };

  /* ページが各ユニット・乾燥機を通るとき、その時の状態を紙に記録する */
  function stamp() {
    for (var u = 0; u < 4; u++) (function (uu) {
      W.pass('u' + uu, W.lAtX(LY.units[uu].xc), function (r, p) {
        var o = IK.units[uu], d = IK.dens(uu);
        r.d[uu] = d; r.ink[uu] = d > 0 ? o.id : -1; r.hit = true; r.seen |= 1 << uu;
        if (o.amt > 0.02 && o.up < 0.92) r.ramp = true;
        if (uu === 0) r.rot = G.flip;
        if (d > 0 && IK.dirty(uu)) r.dot |= (1 << uu) | ((((p % 3) + 3) % 3) << 4);
        if (uu === 3) r.reg = G.regLevel();
        if (d > 0) IK.use(uu, d);
      });
    })(u);
    W.pass('dry', W.lAtX(14.35), function (r) { r.toast = TR.toast(); if (r.hit && r.seen !== 15) r.ramp = true; });
  }

  function goEnd() {
    G.phase = 'end'; G.pt = 0; G.endT = 0; G.lever = 0;
    DL.shipNow();
    var s = G.stats, n = Math.max(1, s.n), k = s.kinds;
    var funny = (k.swap || 0) + (k.mix || 0) + (k.upside || 0) + (k.lines || 0) + (k.nolines || 0);
    var messy = (k.dots || 0) + (k.toast || 0);
    if (s.n > 0 && (k.blank || 0) >= n * 0.5) G.ending = 'planes';
    else if (funny >= n * 0.4 || s.ribbon > 0) G.ending = 'funny';
    else if (messy >= n * 0.3 || s.jams >= 2 || s.splash >= 2) G.ending = 'bubbles';
    else if (s.g[2] >= n * 0.55) G.ending = 'confetti';
    else G.ending = 'calm';
    GL.days++; GL.save();
    AU.evening(G.ending);
    RP.ui && RP.ui.startEnd(G.ending);
  }
  G.goEnd = goEnd;
  G.next = function () { if (G.fadeDir === 0) G.fadeDir = 1; };

  /* ---------- 何もしないときの手伝い ---------- */
  G.help = function (extra) { return Math.max(G.idle, G.stuck - (extra || 0)); };
  function autopilot(dt) {
    G.autoT -= dt;
    if (G.fadeDir) return;
    var i, idle = G.help(22);
    if (G.phase === 'ready' && !G.started) {
      if (idle > 8 && !IK.allInk() && G.autoT <= 0) {
        /* まだ使っていない缶を、順番に。それでも空のユニットがあれば、そのユニットの色の缶を */
        for (i = 0; i < 4; i++) { var c = IK.cans[i]; if (c.st === 'home' && !c.used) { IK.tapCan(i); G.autoT = 0.8; break; } }
        if (i === 4 && !IK.busy()) for (var u = 0; u < 4; u++) if (IK.units[u].amt < 0.02 && IK.cans[u].st === 'home') { IK.tapCan(u, u); G.autoT = 0.8; break; }
      } else if (idle > 8 && IK.allInk() && !IK.busy() && G.autoT <= -1.5) { G.setLever(G.lever + 1); G.autoT = 0.9; }
    } else if (G.phase === 'ready' && G.started) {
      if (idle > 14 && !TR.jam && !G.estop && !G.rollOut && G.stats.n === 0 && G.autoT <= 0) { G.setLever(G.lever + 1); G.autoT = 0.9; }
    } else if (G.phase === 'run') {
      if (G.idle > 9 && G.lever < 3 && G.lever > 0 && G.autoT <= 0 && G.rt < 30) { G.setLever(G.lever + 1); G.autoT = 0.9; }
      if (G.idle > 70 && G.lever > 0 && G.autoT <= 0) { G.setLever(G.lever - 1); G.autoT = 1.2; }
    }
    if (TR.jam && idle > 25 && G.autoT <= 0) { TR.tapJam(); G.autoT = 2.5; }
    if (G.estop && idle > 25) G.toggleStop();
  }

  /* ---------- カメラ ---------- */
  G.pan = function (dxPx) {
    var ppm = cam.f / (0 - cam.z);
    if (G.wideC > 0.3) { G.camX = cam.shot.tx; G.camXc = G.camX; }
    G.wide = 0; G.wideC = Math.min(G.wideC, 0.3);
    G.camX = U.clamp(G.camX - dxPx / ppm, KF[0].tx, KF[KF.length - 1].tx);
    G.camXc = G.camX;
    G.manual = 0; G.focus = null;
  };
  G.camera = function (dt, snap) {
    /* 自動で見る所 */
    if (G.manual > 9) {
      var rt = G.rt;
      if (G.focus) { G.camX = G.focus.x; G.wide = 0; }
      else if (G.phase === 'ready' || G.phase === 'warn') { G.camX = G.started && G.stats.n > 0 && G.pt > 3 ? KF[3].tx : KF[1].tx; G.wide = 0; }
      else if (G.phase === 'run') {
        if (rt < 6.5) { G.camX = KF[1].tx; G.wide = 0; }
        else if (rt < 17) G.wide = 1;
        else { var q = (rt - 17) % 26; if (q < 15) { G.camX = KF[3].tx; G.wide = 0; } else G.wide = 1; }
      }
    } else if (G.focus) { G.camX = G.focus.x; G.wide = 0; }
    var r = snap ? 1 : 1 - Math.exp(-dt * 2.2);
    G.camXc += (G.camX - G.camXc) * r;
    G.wideC += (G.wide - G.wideC) * (snap ? 1 : 1 - Math.exp(-dt * 1.6));
    var s = closeShot(G.camXc, tmpA);
    if (G.phase === 'ready' && !G.started) s.tx += 0.12 * Math.sin(G.t * 0.12);
    if (G.wideC > 0.002) s = cam.blend(s, SH.wide, U.smooth(G.wideC), tmpB);
    var e = G.phase === 'end' ? U.sstep(0, 4, G.pt) : 0;
    if (e > 0) {
      s = cam.blend(s, SH.after, e, tmpC);
      if (G.pt > 8) { var k = U.smooth((G.pt - 8) / 16); s.vw *= 1 - 0.08 * k; s.tx -= 0.5 * k; }
    }
    for (var key in s) cam.shot[key] = s[key];
    cam.apply();
  };
})(window);
