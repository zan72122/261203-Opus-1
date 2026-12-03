/* ヘリコプター — 流れ（止まっている → エンジン → 浮く → 飛んでいく → 夕方の余韻）とカメラ */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, DEG = U.DEG, TAU = U.TAU;
  var PZ = HL.PAD_Z;
  var H, D, S, GR, LD, AU;

  var G = HL.game = {
    phase: 'idle', T: 0, pt: 0, round: 0,
    prog: 0, ready: 0, turb: 0, wash: 0, gwash: 0, ft: 0,
    fade: 0, fadeIn: 0, ripples: [], hint: 0, wave: 0, waveT: 9,
    taps: 0, liftAt: -1, puffed: false,
    cv: { yaw: 0, pitch: 0, F: 2000 }, snap: true
  };

  G.init = function () {
    H = HL.heli; D = HL.dust; S = HL.sky; GR = HL.grass; LD = HL.land; AU = HL.audio;
    /* 夕日は、ヘリが小さくなっていく方向の少し右に */
    var p = H.path, i = Math.min(p.n - 1, Math.round(80 / p.dt));
    S.sunAzEnd = Math.atan2(p.x[i], p.z[i]) + 3.5 * DEG;
    this.newRound(0);
  };

  G.newRound = function (r) {
    this.round = r;
    H.setPaint(r);
    H.park(); H.w = 0; H.psi = 0.35 + r * 0.4; H.tpsi = 1.2;
    H.beacon = 0; H.nav = 0; H.strobe = 0; H.land = 0;
    D.clear();
    this.phase = 'idle'; this.pt = 0; this.T = 0;
    this.prog = 0; this.ready = 0; this.turb = 0; this.wash = 0; this.gwash = 0; this.ft = 0;
    this.hint = 0; this.wave = 0; this.waveT = 9; this.taps = 0; this.liftAt = -1; this.puffed = false;
    S.setTod(0);
    this.snap = true;
  };

  /* ---------- カメラ ---------- */
  var TV = {}, PV = {};
  G.layout = function () {
    var W = V.W, Hh = V.H;
    /* 縦向きは少し引いて、しっぽまで画面に入れる */
    this.F0 = Math.min((V.portrait ? 1.8 : 2.0) * W, 2.45 * Hh);
    this.ox = V.portrait ? -2.2 : -0.9;
    /* 余韻：左下にヘリポート、右の夕焼けの空に小さくなるヘリ（広く写す） */
    var p = HL.heli.path, i = Math.min(p.n - 1, Math.round(90 / p.dt)), azH = Math.atan2(p.x[i], p.z[i]);
    var m = V.portrait ? 0.3 : 0.25;
    this.yawE = azH * 0.5;
    this.Fe = Math.min(this.F0, m * W / Math.tan(azH * 0.5));
    this.pitchE = Math.atan(0.12 * Hh / this.Fe);
    this.snap = true;
  };
  function camTarget(out) {
    var F0 = G.F0;
    /* 機体の真ん中（ローター軸より少しうしろ）をねらう */
    cam.aim(G.ox, 1.55, PZ, 0.5, V.portrait ? 0.54 : 0.56, F0, PV);
    var yaw = PV.yaw, pitch = PV.pitch, F = F0;
    if (G.phase === 'fly' || G.phase === 'fade') {
      var t = G.ft;
      var fx = 0.5 + 0.1 * U.smooth(9, 22, t), fy = 0.52 - 0.08 * U.smooth(3, 12, t);
      cam.aim(H.x + G.ox * (1 - U.smooth(8, 14, t)), H.y + 1.6, H.z, fx, fy, F0, TV);
      var wt = U.smooth(2.5, 9, t);
      /* 浮いている間は少し見上げるだけ */
      var lowT = 1 - U.smooth(7, 11, t);
      var tyaw = U.lerp(PV.yaw, TV.yaw, wt * (1 - lowT * 0.9));
      var tpitch = U.lerp(PV.pitch, TV.pitch, wt * (1 - lowT * 0.5));
      var we = U.smooth(36, 62, t);
      yaw = U.lerp(tyaw, G.yawE, we);
      pitch = U.lerp(tpitch, G.pitchE, we);
      F = U.lerp(F0, G.Fe, we);
    }
    out.yaw = yaw; out.pitch = pitch; out.F = F;
  }
  var CT = {};
  G.updateCam = function (dt) {
    camTarget(CT);
    var cv = this.cv;
    if (this.snap) { cv.yaw = CT.yaw; cv.pitch = CT.pitch; cv.F = CT.F; this.snap = false; }
    else {
      var k = 2.4;
      cv.yaw = U.damp(cv.yaw, CT.yaw, k, dt); cv.pitch = U.damp(cv.pitch, CT.pitch, k, dt); cv.F = U.damp(cv.F, CT.F, k, dt);
    }
    cam.yaw = cv.yaw; cam.pitch = cv.pitch; cam.F = cv.F;
  };

  /* エンジンをかけてから回りきるまで、さわり続けても最低11秒 */
  function capAt(t) { return Math.max(0.02, (t - 1.5) / 9.5); }

  /* ---------- 進める ---------- */
  G.startEngine = function () {
    if (this.phase !== 'idle') return;
    this.phase = 'spool'; this.pt = 0;
    AU.play('start');
  };

  G.update = function (dt) {
    HL.time += dt;
    this.T += dt; this.pt += dt;
    var t = this.pt;
    S.update(dt);
    GR.update(dt);
    if (this.phase === 'idle') {
      this.hint = U.smooth(3, 4.5, t);
      if (t > 10) this.startEngine();
    } else this.hint = Math.max(0, this.hint - dt * 2);

    if (this.phase === 'spool') {
      /* はじめの2秒半はゆっくり（エンジンに火が入るまで）、そのあと回りが上がる */
      var rate = t < 2.6 ? 0.012 : (1 / 21) * (0.6 + 0.8 * this.prog);
      this.prog = Math.min(1, this.prog + rate * dt);
      this.prog = Math.min(this.prog, capAt(t));
      this.turb = U.smooth(0.6, 2.8, t) * (0.28 + 0.72 * this.prog);
      H.beacon = U.smooth(0.2, 0.4, t); H.nav = U.smooth(0.3, 0.6, t);
      if (!this.puffed && t > 2.6) { this.puffed = true; }
      if (this.puffed && t < 4.2) D.exhaust(H.x - 2.05, H.y + 2.63, H.z + 0.3, Math.random() < dt * 16 ? 1 : 0);
      if (this.prog >= 1) {
        this.ready += dt;
        if (this.ready > 1.4) { this.phase = 'fly'; this.pt = 0; this.ft = 0; this.liftAt = this.T; AU.play('lift'); }
      }
      this.wash = U.smooth(0.3, 1, this.prog) * 0.72;
      /* 浮く直前、スキッドが軽くなる */
      H.y = 0.012 * Math.sin(this.T * 23) * U.smooth(0.92, 1, this.prog);
    }
    if (this.phase === 'fly' || this.phase === 'fade') {
      this.ft += dt;
      var ft = this.ft;
      H.pose(ft);
      this.prog = 1; this.turb = 1;
      this.wash = Math.min(1, 0.72 + 0.28 * U.smooth(0, 2, ft));
      H.strobe = U.smooth(0, 0.5, ft); H.land = U.smooth(0, 0.5, ft) * (1 - U.smooth(25, 30, ft));
      /* 空の色：昼 → 夕方 → たそがれ */
      var tod = U.smooth(13, 46, ft) + 0.32 * U.smooth(70, 112, ft);
      S.setTod(tod);
      /* 手をふる（さわると左右にゆれる） */
      this.waveT += dt;
      H.r += 0.22 * Math.sin(this.waveT * 7) * Math.exp(-this.waveT * 1.3) * this.wave;
      if (this.phase === 'fly' && (ft > 116)) this.toNext();
    }
    if (this.phase === 'fade') {
      this.fade = Math.min(1, this.fade + dt / 2.2);
      if (this.fade >= 1) { this.newRound(this.round + 1); this.fadeIn = 1; this.fade = 0; }
    }
    if (this.fadeIn > 0) this.fadeIn = Math.max(0, this.fadeIn - dt / 1.8);

    /* ローターの回転 */
    var wT = 41 * Math.pow(this.prog, 1.15);
    if (this.phase === 'spool' && this.pt < 2.6) wT = 1.2 * U.smooth(0.8, 2.6, this.pt);
    H.w = U.damp(H.w, wT, 1.4, dt);
    H.psi = (H.psi + H.w * dt) % TAU;
    H.tpsi = (H.tpsi + H.w * 5.3 * dt) % TAU;

    /* 地面に届く風（高く上がると弱く） */
    var hgt = H.y + H.HUB;
    this.gwash = this.wash * Math.exp(-Math.max(0, hgt - 4) / (2.4 * H.R));
    var breeze = 1 - 0.75 * S.env.dusk;
    D.update(dt, { x: H.x, z: H.z, hgt: hgt, wash: this.wash, R: H.R, wind: 0.6 });
    /* 吹き流し：そよ風 ＋ ローターの風 */
    var dx = 10.5 - H.x, dz = 47 - H.z, d = Math.hypot(dx, dz) + 0.01;
    var wv = this.gwash * GR.washAt(d, H.R) * 14;
    LD.updateSock(dt, 1.3 * breeze + dx / d * wv, 0.4 + dz / d * wv);

    /* さわった所の輪 */
    for (var i = this.ripples.length - 1; i >= 0; i--) { this.ripples[i].t += dt; if (this.ripples[i].t > 0.8) this.ripples.splice(i, 1); }

    /* 音 */
    var dist = Math.hypot(H.x - cam.ex, H.y - cam.ey, H.z - cam.ez);
    AU.update({ w: H.w, turb: this.turb, wash: this.gwash, dist: dist, dusk: S.env.dusk,
      calm: 1 - Math.min(1, this.gwash * 1.5 + (this.phase === 'fly' ? Math.max(0, 1 - dist / 600) : 0) + (this.phase === 'spool' ? this.prog : 0)) }, dt);
    this.updateCam(dt);
  };

  G.toNext = function () {
    if (this.phase !== 'fly') return;
    this.phase = 'fade';
  };

  /* ---------- さわる ---------- */
  var GP = {};
  G.tap = function (x, y) {
    this.ripples.push({ x: x, y: y, t: 0 });
    if (this.ripples.length > 5) this.ripples.shift();
    cam.begin();
    if (cam.toGround(x, y, GP) && GP.d < 60) GR.rustle(GP.x, GP.z);
    this.taps++;
    if (this.phase === 'idle') { this.startEngine(); return; }
    if (this.phase === 'spool') {
      /* 回りが少し上がる（早すぎないよう上限あり） */
      this.prog = Math.min(1, capAt(this.pt), this.prog + 0.07);
      AU.play('boost');
      return;
    }
    if (this.phase === 'fly') {
      if (this.ft < 40) { this.wave = 1; this.waveT = 0; AU.play('tap'); }
      else if (this.ft > 84) this.toNext();
      else AU.play('tap');
    }
  };

  /* ---------- 時間を進める（確かめ用） ---------- */
  G.skip = function (sec) {
    var n = Math.round(sec * 30);
    for (var i = 0; i < n; i++) this.update(1 / 30);
  };

  HL.state = function () {
    return { phase: G.phase, T: +G.T.toFixed(2), ft: +G.ft.toFixed(2), prog: +G.prog.toFixed(3), w: +H.w.toFixed(2),
      tod: +S.env.tod.toFixed(3), dust: D.n, bits: D.nb, liftAt: G.liftAt, round: G.round,
      heli: [+H.x.toFixed(1), +H.y.toFixed(1), +H.z.toFixed(1)], q: V.quality, dpr: V.dpr };
  };
})(window);
