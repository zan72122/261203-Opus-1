/* ヘリコプター — 流れ（止まっている → エンジン → 浮く → 自由に飛ぶ／飛んでいく → 一日の終わり）とカメラ・さわった時 */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, DEG = U.DEG, TAU = U.TAU;
  var PZ = HL.PAD_Z;
  var H, D, S, GR, LD, AU, W, P, FX, SV;

  /* 天気：おだやか／そよ風／風の強い日 */
  var WEATHER = {
    calm: { name: 'calm', base: 0.6, every: null, str: 0 },
    breezy: { name: 'breezy', base: 1.6, every: [15, 24], str: 0.55 },
    windy: { name: 'windy', base: 2.6, every: [10, 16], str: 1.0 }
  };
  var DAYS = ['calm', 'breezy', 'windy', 'calm', 'windy', 'breezy'];

  var G = HL.game = {
    phase: 'idle', T: 0, pt: 0, round: 0,
    prog: 0, ready: 0, turb: 0, wash: 0, gwash: 0, ft: 0,
    fade: 0, fadeIn: 0, ripples: [], hint: 0, wave: 0, waveT: 9,
    taps: 0, liftAt: -1, puffed: false,
    cv: { yaw: 0, pitch: 0, F: 2000 }, snap: true,
    engaged: false, lastTouch: 0, weather: WEATHER.calm, ptrs: {}, tapHist: [],
    broken: false, levelled: true, hopT: -1, gdizzy: 0, spoolTaps: [], capOff: 0, liftQ: 1,
    ending: null, endT: 0, tod0: 0, playT: 0, homeOrdered: false, windNow: 0, bounce: 0,
    fly2play: false, results: 0
  };

  G.init = function () {
    H = HL.heli; D = HL.dust; S = HL.sky; GR = HL.grass; LD = HL.land; AU = HL.audio;
    W = HL.world; P = HL.play; FX = HL.fx; SV = HL.save;
    /* 夕日は、ヘリが小さくなっていく方向の少し右に */
    var p = H.path, i = Math.min(p.n - 1, Math.round(80 / p.dt));
    S.sunAzEnd = Math.atan2(p.x[i], p.z[i]) + 3.5 * DEG;
    var d = SV.data;
    W.hill = d.hill; W.garden = d.garden; W.stack = d.stack;
    this.newRound(d.day);
  };

  G.newRound = function (r) {
    this.round = r;
    H.setPaint(r);
    H.park(); H.w = 0; H.psi = 0.35 + r * 0.4; H.tpsi = 1.2;
    H.beacon = 0; H.nav = 0; H.strobe = 0; H.land = 0; H.door = 0; H.dizzy = 0; H.over = 0;
    D.clear(); FX.clear();
    this.phase = 'idle'; this.pt = 0; this.T = 0;
    this.prog = 0; this.ready = 0; this.turb = 0; this.wash = 0; this.gwash = 0; this.ft = 0;
    this.hint = 0; this.wave = 0; this.waveT = 9; this.taps = 0; this.liftAt = -1; this.puffed = false;
    this.engaged = false; this.lastTouch = 0; this.broken = false; this.levelled = true; this.hopT = -1; this.gdizzy = 0;
    this.spoolTaps.length = 0; this.capOff = 0; this.liftQ = 1; this.ending = null; this.endT = 0; this.playT = 0;
    this.homeOrdered = false; this.bounce = 0; this.fly2play = false; this.sunsetGiven = false; this.autoStart = 10;
    this.weather = WEATHER[DAYS[r % DAYS.length]];
    S.windK = 0.6 + this.weather.base * 0.6;
    W.reset(); P.resetDay();
    S.setTod(0); this.tod0 = 0;
    SV.data.day = r; SV.write();
    this.snap = true;
  };

  /* ---------- カメラ ---------- */
  var TV = {}, PV = {};
  G.layout = function () {
    var W2 = V.W, Hh = V.H;
    /* 縦向きは少し引いて、しっぽまで画面に入れる */
    this.F0 = Math.min((V.portrait ? 1.8 : 2.0) * W2, 2.45 * Hh);
    this.ox = V.portrait ? -2.2 : -0.9;
    this.Fp = Math.min(0.86 * W2, 1.24 * Hh);
    /* 余韻：左下にヘリポート、右の夕焼けの空に小さくなるヘリ（広く写す） */
    var p = HL.heli.path, i = Math.min(p.n - 1, Math.round(90 / p.dt)), azH = Math.atan2(p.x[i], p.z[i]);
    var m = V.portrait ? 0.3 : 0.25;
    this.yawE = azH * 0.5;
    this.Fe = Math.min(this.F0, m * W2 / Math.tan(azH * 0.5));
    this.pitchE = Math.atan(0.12 * Hh / this.Fe);
    this.snap = true;
    this.pyaw = undefined;
  };
  /* 近くで止まっているヘリを見る */
  function parkView(out) {
    var d = Math.hypot(H.x, H.z), k = U.clamp(d / PZ, 0.62, 1.5), F = G.F0 * k;
    var ch = Math.cos(H.h), sh = Math.sin(H.h), o = G.ox * (Math.abs(ch) > 0.3 ? Math.sign(ch) : 0.3);
    cam.aim(H.x + ch * o, 1.55 + H.y * 0.6, H.z + sh * o, 0.5, V.portrait ? 0.54 : 0.56, F, out);
  }
  /* 自由に飛ぶ間：ヘリが画面のはしに近づいたときだけ動く */
  function playView(out) {
    /* 横：ヘリの方へ半分だけ向く。少しの動きでは止まったまま（背景の絵を使い回せる） */
    var Fp = G.Fp, az = Math.atan2(H.x, H.z);
    var want = U.clamp(az * 0.45, -12 * DEG, 12 * DEG);
    if (G.pyaw === undefined) { G.pyaw = want; G.ppitch = 0.06; }
    if (Math.abs(want - G.pyaw) > 4 * DEG || (Math.abs(want - G.pyaw) > 0.3 * DEG && Math.abs(az - G.pyaw) > 22 * DEG)) G.pyaw = want;
    var dist = Math.hypot(H.x, H.z), el = Math.atan2(H.y + 1.6 - HL.EYE, dist);
    var lo = el - Math.atan((0.5 - 0.3) * V.H / Fp), hi = el - Math.atan((0.5 - 0.56) * V.H / Fp);
    if (G.ppitch < lo) G.ppitch = lo;
    if (G.ppitch > hi) G.ppitch = hi;
    G.ppitch = U.clamp(G.ppitch, -0.02, 0.46);
    out.yaw = G.pyaw; out.pitch = G.ppitch; out.F = Fp;
  }
  function camTarget(out) {
    var ph = G.phase;
    /* 原っぱのキャンプは広く写す（小屋・山・池が入る） */
    if (ph === 'lift' || ph === 'play' || ((ph === 'night' || ph === 'fade') && G.ending === 'camp')) { playView(out); return; }
    if (ph === 'fly' || ph === 'fade') {
      if (ph === 'fade' && G.ending) { parkView(out); return; }
      var F0 = G.F0;
      cam.aim(G.ox, 1.55, PZ, 0.5, V.portrait ? 0.54 : 0.56, F0, PV);
      var t = G.ft;
      var fx = 0.5 + 0.1 * U.smooth(9, 22, t), fy = 0.52 - 0.08 * U.smooth(3, 12, t);
      cam.aim(H.x + G.ox * (1 - U.smooth(8, 14, t)), H.y + 1.6, H.z, fx, fy, F0, TV);
      var wt = U.smooth(2.5, 9, t);
      var lowT = 1 - U.smooth(7, 11, t);
      var tyaw = U.lerp(PV.yaw, TV.yaw, wt * (1 - lowT * 0.9));
      var tpitch = U.lerp(PV.pitch, TV.pitch, wt * (1 - lowT * 0.5));
      var we = U.smooth(36, 62, t);
      out.yaw = U.lerp(tyaw, G.yawE, we);
      out.pitch = U.lerp(tpitch, G.pitchE, we);
      out.F = U.lerp(F0, G.Fe, we);
      if (G.fly2play) { /* 飛んでいく途中から戻ってきた */ }
      return;
    }
    parkView(out);
    if (ph !== 'idle' && ph !== 'spool' && ph !== 'stall' && ph !== 'night') return;
  }
  var CT = {};
  G.updateCam = function (dt) {
    camTarget(CT);
    var cv = this.cv;
    if (this.snap) { cv.yaw = CT.yaw; cv.pitch = CT.pitch; cv.F = CT.F; this.snap = false; }
    else {
      var k = this.phase === 'play' ? 2.0 : 2.4;
      cv.yaw = U.damp(cv.yaw, CT.yaw, k, dt); cv.pitch = U.damp(cv.pitch, CT.pitch, k, dt); cv.F = U.damp(cv.F, CT.F, k, dt);
      /* 止まりきったら止める（背景をとっておけるように） */
      if (Math.abs(cv.yaw - CT.yaw) < 0.0003) cv.yaw = CT.yaw;
      if (Math.abs(cv.pitch - CT.pitch) < 0.0003) cv.pitch = CT.pitch;
      if (Math.abs(cv.F - CT.F) < 0.3) cv.F = CT.F;
    }
    cam.yaw = cv.yaw; cam.pitch = cv.pitch; cam.F = cv.F;
  };

  /* エンジンをかけてから回りきるまで、さわり続けても最低11秒 */
  function capAt(t) { return Math.max(0.02, G.capOff, (t - 1.5) / 9.5 + G.capOff * 0.5); }

  /* ---------- 進める ---------- */
  G.startEngine = function () {
    if (this.phase !== 'idle') return;
    this.phase = 'spool'; this.pt = 0; this.spoolTaps.length = 0; this.capOff = Math.min(0.6, this.prog);
    AU.play('start');
  };

  G.update = function (dt) {
    HL.time += dt;
    this.T += dt; this.pt += dt;
    var t = this.pt, i;
    S.update(dt);
    GR.update(dt);
    /* 長押し */
    var heldHeli = false;
    for (var id in this.ptrs) {
      var pp = this.ptrs[id];
      pp.t += dt;
      if (!pp.long && !pp.moved && pp.t > 0.45) { pp.long = true; this.onHold(pp); }
      if (pp.hit && pp.hit.k === 'heli') heldHeli = true;
      if (pp.moved && pp.drag && this.phase === 'play' && !P.ground) this.dragTo(pp);
    }
    P.brace = heldHeli;
    var sinceTouch = this.T - this.lastTouch;

    if (this.phase === 'idle') {
      this.hint = U.smooth(3, 4.5, t);
      this.prog = Math.max(0, this.prog - dt * 0.12);
      this.turb = Math.max(0, this.turb - dt * 0.3); this.wash = U.smooth(0.3, 1, this.prog) * 0.72;
      H.strobe = Math.max(0, H.strobe - dt); H.land = Math.max(0, H.land - dt); H.beacon = Math.max(0, H.beacon - dt * 0.3);
      if (t > this.autoStart && sinceTouch > this.autoStart) this.startEngine();
    } else this.hint = Math.max(0, this.hint - dt * 2);

    if (this.phase === 'spool') {
      /* はじめの2秒半はゆっくり（エンジンに火が入るまで）、そのあと回りが上がる */
      var rate = t < 2.6 && this.capOff < 0.05 ? 0.012 : (1 / 21) * (0.6 + 0.8 * this.prog);
      this.prog = Math.min(1, this.prog + rate * dt);
      this.prog = Math.min(this.prog, capAt(t));
      this.turb = U.smooth(0.6, 2.8, t) * (0.28 + 0.72 * this.prog);
      H.beacon = U.smooth(0.2, 0.4, t); H.nav = U.smooth(0.3, 0.6, t);
      if (!this.puffed && t > 2.6) { this.puffed = true; }
      if (this.puffed && t < 4.2) D.exhaust(H.x - 2.05 * Math.cos(H.h), H.y + 2.63, H.z - 2.05 * Math.sin(H.h) + 0.3, Math.random() < dt * 16 ? 1 : 0);
      /* 地面で目が回る：その場でくるくる */
      if (this.gdizzy > 0) {
        this.gdizzy -= dt;
        var en = U.smooth(0, 0.5, 3.2 - this.gdizzy) * U.smooth(0, 1.2, this.gdizzy);
        H.h += 3.6 * en * dt; H.dizzy = en; H.r = 0.04 * Math.sin(HL.time * 7) * en;
        if (Math.random() < dt * 20 * en) D.exhaust(H.x, 0.2, H.z, 0);
        if (this.gdizzy <= 0) { H.dizzy = 0; H.r = 0; this.turnBack = true; }
      } else if (this.turnBack) {
        /* ゆっくり元の向きへ */
        var dh = -Math.atan2(H.x, H.z) - H.h; while (dh > Math.PI) dh -= TAU; while (dh < -Math.PI) dh += TAU;
        H.h += U.clamp(dh, -0.8 * dt, 0.8 * dt);
        if (Math.abs(dh) < 0.01) this.turnBack = false;
      }
      if (this.prog >= 1 && this.gdizzy <= 0) {
        this.ready += dt;
        if (this.ready > 1.4 && !this.turnBack) this.liftOff(this.liftQ);
      }
      this.wash = U.smooth(0.3, 1, this.prog) * 0.72;
      /* 浮く直前、スキッドが軽くなる */
      H.y = 0.012 * Math.sin(this.T * 23) * U.smooth(0.92, 1, this.prog) + W.heliFloor(H.x, H.z) * 0;
    }

    if (this.phase === 'stall') this.updateStall(dt, t);

    if (this.phase === 'lift') {
      /* ふわりと浮く（浮き方は回し方で変わる） */
      var q = this.liftQ, dur = q === 2 ? 2.4 : 3.4;
      H.y = 3.3 * U.smooth(0.2, dur, t) + 0.03 * Math.sin(t * 9) * (1 - U.smooth(0.3, 1.2, t));
      H.r = q === 0 ? 0.09 * Math.sin(t * 3.3) * (1 - U.smooth(1, dur + 1, t)) : 0.006 * Math.sin(t * 1.1);
      H.p = 0.02 * Math.sin(Math.PI * U.clamp(t / dur, 0, 1));
      this.prog = 1; this.turb = 1;
      this.wash = Math.min(1, 0.72 + 0.28 * U.smooth(0, 2, t));
      H.strobe = U.smooth(0, 0.5, t); H.land = U.smooth(0, 0.5, t) * 0.6;
      if (t > dur + 0.3) { this.phase = 'play'; this.pt = 0; P.begin(0, 0, 0); }
    }

    if (this.phase === 'play') {
      this.playT += dt;
      /* 一日がすすむ：3分半くらいで夕方 */
      var tod = Math.min(1.3, S.env.tod + dt * 0.85 / 210);
      S.setTod(tod);
      P.update(dt);
      this.prog = P.ground ? Math.max(0.8, this.prog - dt * 0.1) : 1;
      this.turb = P.ground ? 0.85 : 1;
      this.wash = P.ground ? 0.8 : Math.min(1, 0.72 + 0.28 + 0.15 * P.boost);
      H.strobe = P.ground ? 0.3 : 1; H.beacon = 1; H.nav = 1;
      H.land = P.ground ? 0 : (0.4 + 0.6 * U.smooth(0.7, 1, tod)) * (1 - U.smooth(8, 14, H.y));
      this.playLogic(dt, sinceTouch);
    }

    if (this.phase === 'fly' || this.phase === 'fade') {
      if (this.phase === 'fly' || !this.ending) {
        this.ft += dt;
        var ft = this.ft;
        H.pose(ft);
        this.prog = 1; this.turb = 1;
        this.wash = Math.min(1, 0.72 + 0.28 * U.smooth(0, 2, ft));
        H.strobe = U.smooth(0, 0.5, ft); H.land = U.smooth(0, 0.5, ft) * (1 - U.smooth(25, 30, ft));
        /* 空の色：昼 → 夕方 → たそがれ */
        var tod2 = U.smooth(13, 46, ft) + 0.32 * U.smooth(70, 112, ft);
        S.setTod(Math.max(this.tod0, tod2) + (tod2 > 1 ? 0 : 0));
        /* 手をふる（さわると左右にゆれる） */
        this.waveT += dt;
        H.r += 0.22 * Math.sin(this.waveT * 7) * Math.exp(-this.waveT * 1.3) * this.wave;
        if (ft > 60 && !this.sunsetGiven) { this.sunsetGiven = true; this.result('sunset', H.x, H.y, H.z, 2); }
        if (this.phase === 'fly' && (ft > 116)) this.toNext();
      }
    }

    if (this.phase === 'night') {
      this.endT += dt;
      S.setTod(Math.min(1.45, U.lerp(this.tod0, 1.45, U.smooth(0, 10, this.endT))));
      this.prog = Math.max(0, this.prog - dt * 0.25); this.turb = Math.max(0, this.turb - dt * 0.3);
      this.wash = U.smooth(0.3, 1, this.prog) * 0.72;
      H.beacon = Math.max(0, H.beacon - dt * 0.3); H.strobe = 0; H.land = 0; H.nav = Math.max(0.3, H.nav - dt * 0.2);
      if (this.endT > 1.8 && !this.endGiven) { this.endGiven = true; this.result(this.ending, H.x, H.y + 2, H.z, 2); }
      if (this.endT > 16) this.toNext();
    }

    if (this.phase === 'fade') {
      this.fade = Math.min(1, this.fade + dt / 2.2);
      if (this.fade >= 1) { this.newRound(this.round + 1); this.fadeIn = 1; this.fade = 0; }
    }
    if (this.fadeIn > 0) this.fadeIn = Math.max(0, this.fadeIn - dt / 1.8);

    /* ローターの回転 */
    var wT = 41 * Math.pow(this.prog, 1.15) + (this.phase === 'play' ? 22 * P.boost : 0) + (this.gdizzy > 0 ? 30 * H.dizzy : 0);
    if (this.phase === 'spool' && this.pt < 2.6 && this.capOff < 0.05) wT = 1.2 * U.smooth(0.8, 2.6, this.pt);
    H.w = U.damp(H.w, wT, 1.4, dt);
    H.psi = (H.psi + H.w * dt) % TAU;
    H.tpsi = (H.tpsi + H.w * 5.3 * dt) % TAU;

    /* 届けた箱・新しい箱 */
    this.updateItems(dt);
    W.update(dt);
    FX.update(dt);
    SV.update(dt);

    /* 風 */
    var wind = P.windAt();
    this.windNow = wind / 9;
    FX.wind.x = P.WDIR.x * wind * 0.6; FX.wind.z = P.WDIR.z * wind * 0.6;

    /* 地面に届く風（高く上がると弱く） */
    var hgt = H.y + H.HUB - (this.phase === 'play' ? Math.max(0, W.floorLoad(H.x, H.z)) : 0);
    this.gwash = this.wash * Math.exp(-Math.max(0, hgt - 4) / (2.4 * H.R));
    var breeze = 1 - 0.75 * S.env.dusk;
    var onWater = W.inPond(H.x, H.z, 1.5);
    D.update(dt, { x: H.x, z: H.z, hgt: hgt + (onWater ? 3 : 0), wash: this.wash * (onWater ? 0.3 : 1), R: H.R, wind: 0.3 + wind * 0.35 });
    /* 吹き流し：風 ＋ ローターの風 */
    var dx = 10.5 - H.x, dz = 47 - H.z, d = Math.hypot(dx, dz) + 0.01;
    var wv = this.gwash * GR.washAt(d, H.R) * 14;
    LD.updateSock(dt, (0.6 + wind) * breeze * P.WDIR.x * 1.6 + dx / d * wv, 0.4 + wind * P.WDIR.z + dz / d * wv);

    /* さわった所の輪 */
    for (i = this.ripples.length - 1; i >= 0; i--) { this.ripples[i].t += dt; if (this.ripples[i].t > 0.8) this.ripples.splice(i, 1); }

    /* 音 */
    var dist = Math.hypot(H.x - cam.ex, H.y - cam.ey, H.z - cam.ez);
    AU.update({ w: H.w, turb: this.turb, wash: this.gwash, dist: dist, dusk: S.env.dusk, gust: P.gustK() + (P.gust.st === 'warn' ? 0.25 * P.gust.str : 0),
      calm: 1 - Math.min(1, this.gwash * 1.5 + (this.phase === 'fly' ? Math.max(0, 1 - dist / 600) : 0) + (this.phase === 'spool' ? this.prog : 0)) }, dt);
    this.updateCam(dt);
  };

  /* ---------- 浮けなかった・強く着地した ---------- */
  G.updateStall = function (dt, t) {
    this.prog = Math.max(0, this.prog - dt * 0.22);
    this.turb = Math.max(0, this.turb - dt * 0.35);
    this.wash = U.smooth(0.3, 1, this.prog) * 0.72;
    H.beacon = Math.max(0, H.beacon - dt * 0.5);
    H.strobe = 0; H.land = 0;
    var base = W.heliFloor(H.x, H.z);
    if (this.hopT >= 0) {
      /* ぴょこん → どすん（やさしく） */
      this.hopT += dt;
      var u = this.hopT;
      H.y = base + 0.55 * Math.sin(Math.PI * U.clamp(u / 0.75, 0, 1)) + (u > 0.75 && u < 1.05 ? 0.06 * Math.sin((u - 0.75) / 0.3 * Math.PI) : 0);
      H.r = 0.13 * Math.sin(u * 5) * Math.exp(-u * 1.4);
      H.p = 0.05 * Math.sin(u * 4) * Math.exp(-u * 1.6);
      if (u > 0.75 && !this.hopBump) {
        this.hopBump = true;
        D.exhaust(H.x, 0.3, H.z, 6);
        FX.puff(H.x - 2.05 * Math.cos(H.h), H.y + 2.7, H.z - 2.05 * Math.sin(H.h), 3, 0.35, true);
        AU.play('stall');
      }
      if (u > 2.2) { this.hopT = -1; H.y = base; H.r = 0; H.p = 0; }
    }
    if (this.broken) {
      if (!this.levelled) H.r = U.damp(H.r, 0.085 * this.tiltSide, 3, dt);
      else H.r = U.damp(H.r, 0, 3, dt);
      H.p = U.damp(H.p, 0, 3, dt);
      H.y = U.damp(H.y, base + (this.levelled ? 0 : 0.05), 3, dt);
      if (this.doorClosing) { H.door = Math.max(0, H.door - dt * 2.2); if (H.door <= 0) this.doorClosing = false; }
      else if (H.door < 1 && !this.doorShut) H.door = Math.min(1, H.door + dt * 1.8);
      if (Math.random() < dt * 1.2 * (1 - U.smooth(4, 9, t))) FX.puff(H.x - 1.8 * Math.cos(H.h), H.y + 2.75, H.z - 1.8 * Math.sin(H.h), 1, 0.3, true);
    }
    this.hint = U.smooth(2, 3, t);
    /* だれもさわらなければ、自分で直す */
    var wait = this.broken ? 22 : 6;
    if ((this.T - this.lastTouch > wait && t > wait) || t > wait + 16) {
      if (this.broken) { this.doorShut = true; H.door = 0; this.levelled = true; }
      this.toIdleFromStall(); this.startEngine();
    }
  };
  G.toIdleFromStall = function () {
    this.broken = false; this.phase = 'idle'; this.pt = 0; this.autoStart = 25; H.door = 0; H.r = 0;
  };
  /* 回りきる前に浮こうとした */
  G.hopFail = function () {
    this.phase = 'stall'; this.pt = 0; this.hopT = 0; this.hopBump = false; this.broken = false; this.liftQ = 0;
    this.gdizzy = 0; H.dizzy = 0;
    this.result('stall', H.x, H.y + 3, H.z, 0);
  };
  G.liftOff = function (q) {
    this.liftQ = q;
    this.liftAt = this.T;
    AU.play('lift');
    if (!this.engaged) {
      /* 見ているだけ：今までどおり飛んでいく */
      this.phase = 'fly'; this.pt = 0; this.ft = 0;
      return;
    }
    this.phase = 'lift'; this.pt = 0;
    H.dizzy = 0; this.gdizzy = 0;
    if (q === 2) {
      FX.sparkle(H.x, 0.4, H.z, 14, 2.5, 1);
      AU.play('great');
      this.result('lift', H.x, H.y + 3, H.z, 2);
    }
  };

  /* ---------- 自由に飛ぶ間の決まりごと ---------- */
  G.playLogic = function (dt, since) {
    var tod = S.env.tod;
    /* 夕方：自分でヘリポートへ帰る */
    /* （ほかへ飛ばされても、しばらくさわらなければまた帰る） */
    /* すっかり暮れて30秒たったら、もう寄り道しないで帰る */
    this.duskT = tod >= 1.28 ? (this.duskT || 0) + dt : 0;
    if (tod >= 1.02 && !P.ground && (!this.homeOrdered || ((since > 8 || this.duskT > 30) && !(P.intent && (P.intent.home || P.intent.type === 'land'))))) {
      this.homeOrdered = true;
      var list = [];
      if (P.load) list.push({ type: 'put', x: -3.8, z: PZ - 5.2, home: true });
      list.push({ type: 'land', x: 0, z: PZ, home: true });
      P.order(list, 'careful');
    }
    /* 長いあいだ触らない：夕焼けの方へ飛んでいく */
    if (since > 55 && !P.ground && tod < 1.0 && !(P.intent && (P.intent.type === 'depart' || P.intent.type === 'land'))) {
      var l2 = [];
      if (P.load) l2.push({ type: 'put', x: -3.8, z: PZ - 5.2 });
      l2.push({ type: 'depart' });
      P.order(l2, 'cruise');
    }
    /* 着陸したまま夕方 → エンジンを止めて一日おわり */
    if (P.ground && !this.broken) {
      this.groundT = (this.groundT || 0) + dt;
      if (tod >= 0.86 && this.groundT > 3.5 && since > 2.5) this.engineOff();
      /* すっかり暮れたら、下りたところでおやすみ（もう飛ばない） */
      if (tod >= 1.2 && this.groundT > 2.2) this.engineOff();
      if (tod < 0.86 && since > 40) this.engineOff();
    } else this.groundT = 0;
    /* あふれた水たまりの上で低く飛ぶと乾く */
    if (W.flood > 0 && W.floodPt && !P.ground) {
      var fd = Math.hypot(H.x - W.floodPt.x, H.z - W.floodPt.z);
      if (fd < 6 && H.y < 9) {
        W.flood = Math.max(0, W.flood - dt / 5);
        if (Math.random() < dt * 8) FX.mist(W.floodPt.x, 0.2, W.floodPt.z, 1, 3);
        if (W.flood <= 0) { FX.sparkle(W.floodPt.x, 0.6, W.floodPt.z, 10, 2.5, 2); AU.play('fixed'); }
      }
    }
    /* 花の山の上を低く飛ぶと花びらが舞う */
    if (W.hill >= 2 && !P.ground) {
      var hh = W.hillH(H.x, H.z);
      if (hh > 0.5 && H.y - hh < 9 && Math.random() < dt * 5) FX.petals(H.x + (Math.random() - 0.5) * 6, hh, H.z + (Math.random() - 0.5) * 6, 2);
    }
    /* 合図：次にできること */
    this.hintT = (this.hintT || 0) - dt;
    if (this.hintT <= 0) {
      this.hintT = 0.5;
      W.hint = since > 7 && !P.ground ? this.nextHint() : (P.ground && since > 7 ? { x: H.x, z: H.z, r: 3 } : null);
    }
  };
  G.nextHint = function () {
    var tod = S.env.tod, ld = P.load;
    if (tod > 0.86) return { x: 0, z: PZ, r: 6 };
    if (ld && ld.kind === 'crate') return { x: W.MAT.x, z: W.MAT.z, r: 2.4 };
    if (ld && ld.kind === 'bucket') {
      if (ld.water < 0.3) return { x: W.POND.x, z: W.POND.z, r: 5 };
      if (W.flood > 0 || (W.hill >= 2 && W.garden < 3)) return { x: W.HOUSE.x, z: W.HOUSE.z - 3.3, r: 3 };
      return { x: W.HILL.x, z: W.HILL.z, r: W.HILL.R * 1.05 };
    }
    for (var i = 0; i < W.apples.length; i++) if (W.apples[i].st !== 'hop') return { x: W.apples[i].x, z: W.apples[i].z, r: 0.8 };
    /* あふれた水たまり：低く飛んで風で乾かせる */
    if (W.flood > 0.2 && W.floodPt && !ld) return { x: W.floodPt.x, z: W.floodPt.z, r: 3.5 };
    var c = W.crate;
    if (c && c.st !== 'gone' && c.st !== 'deliv' && (this.round + Math.floor(this.T / 30)) % 2 === 0) return { x: c.x, z: c.z, r: 1.6 };
    var b = W.bucket;
    if (b && b.st !== 'hook') return { x: b.x, z: b.z, r: 1.4 };
    return null;
  };
  G.engineOff = function () {
    if (this.phase !== 'play' || !P.ground) return;
    var tod = S.env.tod;
    AU.play('off');
    this.prog = Math.min(this.prog, 0.8); this.liftQ = 1;
    if (tod >= 0.82) {
      this.phase = 'night'; this.endT = 0; this.endGiven = false; this.tod0 = tod;
      this.ending = W.onPad(H.x, H.z) ? 'sleep' : 'camp';
      W.hint = null;
    } else {
      this.phase = 'idle'; this.pt = 0; this.autoStart = 25;
    }
  };
  G.depart = function () {
    /* 原っぱから元の飛び方（夕焼けへ）につなぐ */
    this.phase = 'fly'; this.ft = 8; this.pt = 0; this.tod0 = S.env.tod;
    W.hint = null;
  };
  G.toNext = function () {
    if (this.phase !== 'fly' && this.phase !== 'night') return;
    this.phase = 'fade';
  };

  /* ---------- 届けた箱・新しい箱 ---------- */
  G.updateItems = function (dt) {
    var L = W.items;
    for (var i = 0; i < L.length; i++) {
      var it = L[i];
      if (it.st === 'deliv') {
        it.delivT += dt;
        if (it.delivT > 2.4) {
          /* 小屋の横へ（ふわっと消えて、積んだ箱がふえる） */
          it.st = 'gone'; W.stack++; SV.data.stack = W.stack; SV.write();
          FX.sparkle(it.x, it.y - 1, it.z, 6, 0.8, 0);
          W.respawn = 3.5;
        }
      }
    }
    if (W.respawn > 0) {
      W.respawn -= dt;
      if (W.respawn <= 0) {
        var c = W.newItem('crate', W.CRATE_HOME.x, W.CRATE_HOME.z);
        c.pop = 1;
        L[0] = c; W.crate = c;
        FX.sparkle(c.x, 0.8, c.z, 8, 1, 1);
        AU.play('pop');
      }
    }
  };

  /* ---------- できごと ---------- */
  var SP = {};
  G.result = function (id, x, y, z, tier) {
    cam.begin();
    cam.proj(x, y, z, SP);
    var sx = SP.z > 1 ? SP.x : V.W / 2, sy = SP.z > 1 ? SP.y : V.H / 2;
    SV.earn(id, sx, sy);
    this.results++;
  };
  G.noteDone = function (what) { this.lastNote = what; };
  /* 荷物を置いた */
  G.onPut = function (it, impact) {
    if (it.kind === 'crate' && W.onMat(it.x, it.z, 0.7)) {
      var tier = it.apples < 4 ? 0 : impact < 1.3 ? 2 : impact < 2.6 ? 1 : 0;
      this.lastTier = tier; this.lastImpact = impact;
      if (impact >= 2.5) { W.spillApples(it, 2, 1.6); AU.play('bonk'); }
      it.st = 'deliv'; it.delivT = 0;
      W.doorT = 4;
      var x = it.x, y = it.y, z = it.z;
      if (tier === 2) { FX.confetti(x, 1.2, z, it.shiny ? 60 : 40); FX.sparkle(x, 1, z, 10, 1.2, 1); AU.play('great'); }
      else if (tier === 1) { FX.sparkle(x, 1, z, 6, 1, 0); FX.confetti(x, 1, z, 12); AU.play('ok'); }
      else { FX.puff(x, 0.5, z, 3, 0.4, false); AU.play('meh'); }
      if (tier >= 1) this.result(it.shiny ? 'shiny' : 'deliver', x, y, z, tier);
      if (it.shiny && tier >= 1) { for (var k = 0; k < 5; k++) FX.puff(W.HOUSE.x + 1.4, W.HOUSE.ridge + 1.4 + k * 0.4, W.HOUSE.z + 0.9, 1, 0.5, false); FX.sparkle(W.HOUSE.x + 1.4, W.HOUSE.ridge + 2, W.HOUSE.z + 0.9, 12, 1.4, 1); }
      return;
    }
    if (it.kind === 'crate' && W.inPond(it.x, it.z, -0.3)) { FX.splash(it.x, 0.05, it.z, 10, 2); }
  };
  G.onDrop = function (it) {
    FX.sparkle(it.x, it.y - 0.6, it.z, 4, 0.6, 2);
  };
  /* 落ちた箱が地面についた */
  G.onLanded = function (it, imp) {
    if (it.st === 'float') { FX.splash(it.x, 0.05, it.z, 16, 2.8); W.ripple(it.x, it.z, 3.5, 1.8); AU.play('splash'); this.result('drop', it.x, it.y, it.z, 0); return; }
    var n = it.chute > 0.3 ? 3 + ((Math.random() * 2) | 0) : imp > 3 ? 2 : 1;
    W.spillApples(it, n, it.chute > 0.3 ? 2.2 : 1.6);
    D.exhaust(it.x, 0.3, it.z, 0);
    FX.puff(it.x, 0.3, it.z, 4, 0.5, false);
    AU.play('thud');
    this.result('drop', it.x, it.y, it.z, 0);
  };
  /* 水をまき終わった */
  G.onPoured = function (b, amt, x, z) {
    var hl = W.HILL, hd = Math.hypot(x - hl.x, z - hl.z), rb = W.rainbow;
    this.lastAmt = amt;
    if (hd < hl.R * 0.8) {
      W.wetHill = 1;
      if (amt >= 0.55) {
        if (W.hill < 2) {
          /* なみなみのまま運べた＝二重の虹 */
          var full = amt >= 0.9;
          W.hill++; SV.data.hill = W.hill; SV.write();
          rb.k = W.hill >= 2 || full ? 2 : 1; rb.amp = 1; rb.hold = full ? 44 : 34;
          FX.sparkle(x, W.hillH(x, z) + 2, z, full ? 28 : 16, 4, 1); AU.play('rainbow');
          if (full) { FX.sparkle(hl.x, hl.H + 7, hl.z, 14, 9, 0); AU.play('great'); }
          this.result(W.hill === 1 ? 'rainbow' : 'flowers', hl.x, hl.H + 4, hl.z, full ? 2 : 1);
          if (W.hill === 1) {} else FX.petals(hl.x, hl.H, hl.z, 24);
        } else {
          /* やりすぎ：あふれて流れる（ローターの風で乾かせる） */
          W.flood = 1; rb.k = 1; rb.amp = 0.5; rb.hold = 14;
          AU.play('flood');
          this.result('flood', hl.x, hl.H, hl.z, 0);
        }
      } else if (amt >= 0.22) {
        rb.k = 1; rb.amp = 0.55; rb.hold = 20;
        if (W.hill < 1) { W.hill = 1; SV.data.hill = 1; SV.write(); }
        AU.play('ok');
        this.result('rainbow', hl.x, hl.H + 4, hl.z, 1);
      } else {
        FX.mist(x, W.hillH(x, z) + 1, z, 6, 1.5); FX.sparkle(x, W.hillH(x, z) + 2, z, 5, 2, 2);
        AU.play('meh');
      }
      return;
    }
    var HO = W.HOUSE;
    if (Math.hypot(x - HO.x, z - (HO.z - HO.d / 2 - 0.8)) < 4.6 && amt >= 0.2) {
      W.garden = Math.min(3, W.garden + 1); SV.data.garden = W.garden; SV.write();
      FX.petals(HO.x, 1, HO.z - HO.d / 2 - 0.8, 12); FX.sparkle(HO.x, 1.5, HO.z - 3, 8, 2, 1);
      AU.play('grow');
      this.result('sunflower', HO.x, 2, HO.z - 3, 2);
      return;
    }
    if (W.inPond(x, z)) { W.ripple(x, z, 3, 1.6); return; }
    var c = W.crate;
    if (c && (c.st === 'ground') && Math.hypot(x - c.x, z - c.z) < 1.8) {
      c.wet = 1; if (c.apples > 0) { c.shiny = true; FX.sparkle(c.x, 1.2, c.z, 6, 0.6, 0); AU.play('shine'); }
    }
    if (W.floodPt && Math.hypot(x - W.floodPt.x, z - W.floodPt.z) < 5 && W.flood > 0) { W.flood = Math.min(1, W.flood + 0.3); return; }
    W.puddle(x, z, 0.8 + amt * 1.6);
  };
  /* ヘリが地面についた */
  G.onTouchDown = function (q, onPad, off, vy) {
    var x = H.x, z = H.z;
    this.groundT = 0;
    D.exhaust(x, 0.3, z, 0);
    if (q === 2) {
      FX.sparkle(x, 0.3, z, 12, 2.6, 1);
      AU.play('great');
      if (onPad) this.result('land', x, 1, z, 2);
    } else if (q === 1) {
      AU.play('ok');
      FX.puff(x, 0.2, z, 2, 0.5, false);
    } else {
      /* どすん：はねて、かたむいて、ドアが開いて、エンジンが止まる */
      AU.play('bonk');
      for (var k = 0; k < 4; k++) FX.puff(x + (Math.random() - 0.5) * 3, 0.3, z + (Math.random() - 0.5) * 2, 1, 0.6, false);
      FX.puff(x - 2 * Math.cos(H.h), H.y + 2.7, z - 2 * Math.sin(H.h), 3, 0.35, true);
      this.broken = true; this.levelled = false; this.doorShut = false; this.doorClosing = false; this.tiltSide = Math.random() < 0.5 ? -1 : 1;
      this.phase = 'stall'; this.pt = 0; this.hopT = 0; this.hopBump = true;
      P.ground = true;
      this.result('bump', x, 2, z, 0);
    }
  };

  /* ================= さわる ================= */
  var GP = {}, HP2 = {};
  /* どこをさわったか */
  G.hitTest = function (x, y) {
    cam.begin();
    var i, B;
    /* 左上の棚 */
    B = SV.shelfBox();
    if (x < B.x1 && y < B.y1) return { k: 'shelf' };
    /* りんご */
    for (i = 0; i < W.apples.length; i++) {
      var a = W.apples[i];
      if (a.st === 'hop' || a.sx === undefined) continue;
      if (Math.hypot(x - a.sx, y - a.sy) < Math.max(30, a.sr * 2.6)) return { k: 'apple', a: a };
    }
    /* 開いたドア */
    if (H.door > 0.3) {
      H.localToScreen(-0.5, 1.6, H.nearSide() * 1.2, HP2);
      if (Math.hypot(x - HP2.x, y - HP2.y) < Math.max(40, 1.3 * H.ss)) return { k: 'door' };
    }
    /* つっている荷物（からのバケツが池の前にあるときは池を優先） */
    if (P.load) {
      var ld = P.load;
      cam.proj(ld.x, ld.y - ld.hang * 0.7, ld.z, HP2);
      if (Math.hypot(x - HP2.x, y - HP2.y) < Math.max(36, 1.1 * HP2.s)) {
        if (ld.kind === 'bucket' && ld.water < 0.5 && pondHit(x, y, PH)) return { k: 'pond', x: PH.x, z: PH.z };
        return { k: 'load', it: ld };
      }
    }
    /* ヘリ */
    if (this.heliHit(x, y)) return { k: 'heli' };
    /* 地面の物 */
    var best = null, bd = 1e9;
    for (i = 0; i < W.items.length; i++) {
      var it = W.items[i];
      if (it.st === 'hook' || it.st === 'gone' || it.st === 'deliv') continue;
      cam.proj(it.x, it.y - it.hang * 0.6, it.z, HP2);
      var r = Math.max(40, 1.3 * HP2.s), dd = Math.hypot(x - HP2.x, y - HP2.y);
      if (dd < r && dd < bd) { bd = dd; best = it; }
    }
    if (best) return { k: best.kind, it: best };
    /* 吹き流し */
    cam.proj(W.SOCK.x, 0, W.SOCK.z, GP); cam.proj(W.SOCK.x + 1.2, 5.5, W.SOCK.z, HP2);
    if (x > Math.min(GP.x, HP2.x) - 22 && x < Math.max(GP.x, HP2.x) + 40 && y > HP2.y - 30 && y < GP.y) return { k: 'sock' };
    /* 小屋 */
    B = W.houseBox;
    if (x > B.x0 && x < B.x1 && y > B.y0 && y < B.y1) return { k: 'house' };
    /* 山 */
    if (W.hillHull.length > 4 && inPoly(W.hillHull, x, y)) return { k: 'hill' };
    if (pondHit(x, y, PH)) return { k: 'pond', x: PH.x, z: PH.z };
    /* 地面の上の場所 */
    var gh = cam.toGround(x, y, GP);
    if (gh && GP.d < 140) {
      if (W.inPond(GP.x, GP.z, 0.8)) return { k: 'pond', x: GP.x, z: GP.z };
      if (W.onMat(GP.x, GP.z, 0.8)) return { k: 'house' };
      if (W.onPad(GP.x, GP.z)) return { k: 'pad', x: GP.x, z: GP.z };
      return { k: 'ground', x: GP.x, z: GP.z, d: GP.d };
    }
    return { k: 'sky', x: x, y: y };
  };
  /* 池（遠くて細く見えるので、画面の上で広めにさわれる） */
  var PH = { k: 'pond', x: 0, z: 0 }, PG = {}, PG2 = {};
  function pondHit(x, y, out) {
    var po = W.POND;
    cam.proj(po.x, 0, po.z, PG); cam.proj(po.x + po.rx, 0, po.z, PG2);
    if (PG.z <= 0) return false;
    var prx = Math.abs(PG2.x - PG.x) + 18, pry = Math.max(42, prx * 0.3);
    var ex = (x - PG.x) / prx, ey = (y - PG.y) / pry;
    if (ex * ex + ey * ey >= 1) return false;
    out.k = 'pond'; out.x = U.clamp(po.x + (x - PG.x) / prx * po.rx, po.x - po.rx * 0.75, po.x + po.rx * 0.75); out.z = po.z;
    return true;
  }
  var LP = {}, BOX = [[2.8, 1.5], [-7.2, 2.6], [0, 0], [0, 3.3], [2.4, 0.1], [-2, 0.1], [-6.9, 3.1]];
  G.heliHit = function (x, y) {
    if (H.ss === undefined) return false;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var s = -1; s <= 1; s += 2) for (var i = 0; i < BOX.length; i++) {
      H.localToScreen(BOX[i][0], BOX[i][1], s * 0.9, LP);
      x0 = Math.min(x0, LP.x); y0 = Math.min(y0, LP.y); x1 = Math.max(x1, LP.x); y1 = Math.max(y1, LP.y);
    }
    var pad = 12, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    var hw = Math.max(40, (x1 - x0) / 2 + pad), hh = Math.max(36, (y1 - y0) / 2 + pad);
    return Math.abs(x - cx) < hw && Math.abs(y - cy) < hh;
  };
  function inPoly(p, x, y) {
    var c = false, n = p.length / 2;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = p[i * 2], yi = p[i * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  /* 空をさわった：今の距離の筒の上の点 */
  G.skyPoint = function (x, y, out) {
    var d = U.clamp(Math.hypot(H.x, H.z), 18, 62);
    var x1 = (x - cam.ox) / cam.F, y2 = -(y - cam.oy) / cam.F, z2 = 1;
    var dy = y2 * cam.cp + z2 * cam.sp, z1 = -y2 * cam.sp + z2 * cam.cp;
    var dx = x1 * cam.cy + z1 * cam.sy, dz = -x1 * cam.sy + z1 * cam.cy;
    var hl = Math.hypot(dx, dz), tt = d / hl;
    out.x = dx * tt; out.z = dz * tt; out.y = U.clamp(HL.EYE + dy * tt - 1.2, 2.5, 22);
    return out;
  };

  /* ---------- 指の出入り ---------- */
  G.down = function (id, x, y) {
    this.ripples.push({ x: x, y: y, t: 0 });
    if (this.ripples.length > 5) this.ripples.shift();
    cam.begin();
    if (cam.toGround(x, y, GP) && GP.d < 60) GR.rustle(GP.x, GP.z);
    this.taps++;
    this.lastTouch = this.T;
    var hit = this.hitTest(x, y);
    var p = { id: id, x: x, y: y, x0: x, y0: y, t: 0, hit: hit, long: false, moved: false, drag: false };
    this.ptrs[id] = p;
    if (hit.k !== 'shelf') this.engaged = true;
    this.onTap(p);
  };
  G.move = function (id, x, y) {
    var p = this.ptrs[id]; if (!p) return;
    p.x = x; p.y = y;
    if (!p.moved && Math.hypot(x - p.x0, y - p.y0) > 26) {
      p.moved = true;
      if (p.hit.k === 'sky' || p.hit.k === 'ground' || p.hit.k === 'pad') p.drag = true;
    }
  };
  G.up = function (id) { delete this.ptrs[id]; };
  G.dragTo = function (p) {
    this.lastTouch = this.T;
    var o = this.pointTarget(p.x, p.y);
    var it = P.intent;
    if (it && (it.type === 'goto' || it.type === 'hover')) { it.x = o.x; it.y = o.y; it.z = o.z; it.type = 'goto'; }
    else P.order([{ type: 'goto', x: o.x, y: o.y, z: o.z }], 'cruise');
  };
  var PTG = {};
  G.pointTarget = function (x, y) {
    var h = this.hitTest(x, y);
    if (h.k === 'ground' || h.k === 'pad') {
      var o = { x: h.x, z: h.z, y: 0 };
      P.clampArea(o);
      o.y = Math.max(W.heliFloor(o.x, o.z) + (P.load ? 0 : 2.6), 2.6);
      return o;
    }
    this.skyPoint(x, y, PTG);
    return { x: PTG.x, y: PTG.y, z: PTG.z };
  };
  /* 同じ所をすばやく何回もさわると「いそぐ」 */
  G.tapMode = function (k) {
    var now = this.T, n = 0;
    this.tapHist.push({ t: now, k: k });
    for (var i = this.tapHist.length - 1; i >= 0; i--) { if (now - this.tapHist[i].t > 1.3) { this.tapHist.splice(i, 1); continue; } if (this.tapHist[i].k === k) n++; }
    return n >= 3 ? 'dash' : 'cruise';
  };

  /* ---------- さわった（すぐ） ---------- */
  G.onTap = function (p) {
    var h = p.hit, ph = this.phase;
    if (h.k === 'shelf') { AU.play('tap'); return; }
    if (h.k === 'apple') { this.appleHome(h.a); return; }
    if (ph === 'idle') {
      if (h.k === 'crate' || h.k === 'bucket') { h.it.rattle = 1; AU.play('knock'); }
      if (h.k === 'sock') this.sockTap();
      this.startEngine(); return;
    }
    if (ph === 'spool') {
      if (h.k === 'sky') {
        /* 空をさわった＝浮こうとする。回りきる前だと失敗 */
        if (this.prog < 0.9 || this.gdizzy > 0) this.hopFail();
        else this.liftOff(this.liftQ === 0 ? 0 : 2);
        return;
      }
      /* 回りが少し上がる（早すぎないよう上限あり）。すばやく何回も＝目が回る */
      var now = this.T;
      this.spoolTaps.push(now);
      var n = 0; for (var i = 0; i < this.spoolTaps.length; i++) if (now - this.spoolTaps[i] < 2.6) n++;
      if (n >= 7 && this.gdizzy <= 0 && h.k === 'heli') {
        this.gdizzy = 3.2; this.spoolTaps.length = 0; this.prog *= 0.6; this.capOff = this.prog * 0.8; this.ready = 0;
        AU.play('dizzy');
        this.result('dizzy', H.x, H.y + 4, H.z, 1);
        return;
      }
      this.prog = Math.min(1, capAt(this.pt), this.prog + 0.07);
      /* ゆっくりリズムよく回すと、上手に浮ける */
      var st = this.spoolTaps, good = 0;
      for (i = 1; i < st.length; i++) { var iv = st[i] - st[i - 1]; if (iv > 0.35 && iv < 1.7) good++; }
      if (good >= 3 && this.liftQ !== 0) this.liftQ = 2;
      AU.play('boost');
      if (h.k === 'sock') this.sockTap();
      return;
    }
    if (ph === 'stall') {
      if (h.k === 'door') { this.doorClosing = true; this.doorShut = true; AU.play('door'); this.checkFixed(); return; }
      if (h.k === 'heli') {
        if (this.broken && !this.levelled) {
          this.levelled = true; H.y += 0.08; FX.sparkle(H.x, 0.5, H.z, 6, 2, 1); AU.play('yoisho'); this.checkFixed(); return;
        }
        if (this.broken && H.door > 0.3) { AU.play('knock'); P.wobble = 1; P.wobT = 0; return; }
        this.toIdleFromStall(); this.startEngine(); return;
      }
      AU.play('tap'); return;
    }
    if (ph === 'lift') { P.wobble = 1; P.wobT = 0; AU.play('tap'); return; }
    if (ph === 'fly') {
      if (this.ft < 26 && this.ft > 0.5) { this.comeBack(); return; }
      if (this.ft < 40) { this.wave = 1; this.waveT = 0; AU.play('tap'); }
      else if (this.ft > 84) this.toNext();
      else AU.play('tap');
      return;
    }
    if (ph === 'night') { if (this.endT > 3) this.toNext(); return; }
    if (ph !== 'play') return;
    this.playTap(h, p, false);
  };
  G.checkFixed = function () {
    if (this.broken && this.levelled && this.doorShut) {
      FX.sparkle(H.x, 1.5, H.z, 10, 3, 1); AU.play('fixed');
      this.broken = false; this.levelled = true;
      this.hint = 1; this.pt = 0;
    }
  };
  G.appleHome = function (a) {
    var to = a.home && a.home.st !== 'gone' && a.home.st !== 'deliv' ? a.home : W.crate;
    if (!to || to.st === 'gone' || to.st === 'deliv' || to.apples >= 6) to = W.crate;
    if (!to || to.st === 'gone' || to.st === 'deliv') { a.vy = 2.5; AU.play('tap'); return; }
    a.home = to;
    W.hopApple(a, to);
    AU.play('hop');
  };
  G.sockTap = function () {
    if (P.callGust(this.weather.name === 'calm' ? 0.5 : Math.max(0.7, this.weather.str))) FX.leaves(W.SOCK.x - 8, 2, W.SOCK.z - 6, 6, 4);
  };
  /* 飛んでいく途中で呼びもどす */
  G.comeBack = function () {
    var pv = H.path, f = Math.min(pv.n - 2, this.ft / pv.dt | 0);
    var vx = (pv.x[f + 1] - pv.x[f]) / pv.dt, vy = (pv.y[f + 1] - pv.y[f]) / pv.dt, vz = (pv.z[f + 1] - pv.z[f]) / pv.dt;
    this.phase = 'play'; this.pt = 0; this.fly2play = true;
    P.begin(vx, vy, vz);
    P.order([{ type: 'goto', x: 3, y: 6, z: PZ + 2 }], 'cruise');
    AU.play('tap');
    this.wave = 0;
  };

  /* 自由に飛ぶ間のタップ */
  G.playTap = function (h, p, careful) {
    var k = h.k, mode = careful ? 'careful' : this.tapMode(k + (h.it ? h.it.kind : ''));
    if (P.dizzy > 0 && k !== 'heli') return;
    if (k === 'heli') { if (!careful) P.tapHeli(); return; }
    if (k === 'load') { P.pokeLoad(); return; }
    if (k === 'door') { H.door = 0; return; }
    if (k === 'sock') { this.sockTap(); return; }
    var ld = P.load, list = null, o;
    if ((P.ground && S.env.tod >= 1.2) || this.duskT > 30) { P.wobble = 1; P.wobT = 0; AU.play('soft'); return; }
    var lift = function () { if (P.ground) P.liftOff(); };
    switch (k) {
      case 'crate': case 'bucket':
        if (ld === h.it) { P.pokeLoad(); return; }
        if (h.it.st === 'fall') return;
        list = [];
        if (ld) {
          var aw = Math.atan2(H.x - h.it.x, H.z - h.it.z), px = h.it.x + Math.sin(aw) * 3.4, pz = h.it.z + Math.cos(aw) * 3.4;
          if (W.inPond(px, pz, 0.5)) { px = h.it.x + 3.4; pz = h.it.z; }
          list.push({ type: 'put', x: px, z: pz });
        }
        list.push({ type: 'pick', item: h.it });
        break;
      case 'pond':
        o = { x: h.x, z: h.z };
        if (!W.inPond(o.x, o.z, -1)) { o.x = U.lerp(o.x, W.POND.x, 0.5); o.z = U.lerp(o.z, W.POND.z, 0.5); }
        if (ld) list = [{ type: 'dip', x: o.x, z: o.z }];
        else list = [{ type: 'goto', x: o.x, y: 2.6, z: o.z }];
        break;
      case 'hill':
        var hl = W.HILL;
        if (ld && ld.kind === 'bucket') list = [{ type: 'pour', x: hl.x - 2, z: hl.z - 3 }];
        else list = [{ type: 'goto', x: hl.x - 2, y: hl.H + (ld ? 9 : 4.5), z: hl.z - 3 }];
        if (!ld && W.hill >= 2) this.petalsT = 3;
        break;
      case 'house':
        var HO = W.HOUSE;
        if (ld && ld.kind === 'crate') list = [{ type: 'put', x: W.MAT.x, z: W.MAT.z }];
        else if (ld && ld.kind === 'bucket') list = [{ type: 'pour', x: HO.x - 0.3, z: HO.z - HO.d / 2 - 0.8 }];
        else list = [{ type: 'goto', x: W.MAT.x, y: 4.5, z: W.MAT.z }];
        break;
      case 'pad':
        if (P.ground && W.onPad(H.x, H.z)) { P.wobble = 1; P.wobT = 0; AU.play('tap'); return; }
        list = [];
        if (ld) list.push({ type: 'put', x: h.x < 0 ? 9.8 : -9.8, z: PZ - 2 });
        list.push({ type: 'land', x: U.clamp(h.x, -5, 5) * 0.4, z: PZ + U.clamp(h.z - PZ, -5, 5) * 0.4 });
        break;
      case 'ground': case 'sky':
        o = this.pointTarget(p.x, p.y);
        /* 日がくれたら：地面をさわる＝そこに下りる（原っぱでおやすみ） */
        if (k === 'ground' && S.env.tod >= 1.12 && W.canLand(o.x, o.z)) {
          list = [];
          if (ld) list.push({ type: 'put', x: o.x + 3.2, z: o.z - 1 });
          list.push({ type: 'land', x: o.x, z: o.z });
          if (mode !== 'dash') mode = 'careful';
          break;
        }
        list = [{ type: 'goto', x: o.x, y: o.y, z: o.z }];
        break;
    }
    if (!list) return;
    lift();
    P.order(list, mode);
    if (mode === 'dash') { AU.play('dash'); }
  };

  /* ---------- 長押し ---------- */
  G.onHold = function (p) {
    var h = p.hit, ph = this.phase;
    if (ph !== 'play') return;
    if (h.k === 'heli') {
      if (P.ground) { if (!this.broken) this.engineOff(); return; }
      /* 突風の時はふんばる。そうでなければ、そっと下りる */
      if (P.gust.st !== 'none') { AU.play('brace'); return; }
      if (W.canLand(H.x, H.z)) P.order([{ type: 'land', x: H.x, z: H.z }], 'careful');
      else P.order([{ type: 'goto', x: H.x, y: W.heliFloor(H.x, H.z) + 1.5, z: H.z }], 'careful');
      AU.play('soft');
      return;
    }
    if (h.k === 'sky' || h.k === 'ground') { p.drag = true; P.mode = 'careful'; return; }
    if (h.k === 'apple' || h.k === 'shelf' || h.k === 'door' || h.k === 'load' || h.k === 'sock') return;
    /* 物・場所を長押し＝そっと */
    this.playTap(h, p, true);
    AU.play('soft');
  };

  /* ---------- 時間を進める（確かめ用） ---------- */
  G.skip = function (sec) {
    var n = Math.round(sec * 30);
    for (var i = 0; i < n; i++) this.update(1 / 30);
  };

  HL.state = function () {
    return { phase: G.phase, T: +G.T.toFixed(2), ft: +G.ft.toFixed(2), prog: +G.prog.toFixed(3), w: +H.w.toFixed(2),
      tod: +S.env.tod.toFixed(3), dust: D.n, bits: D.nb, liftAt: G.liftAt, round: G.round,
      heli: [+H.x.toFixed(1), +H.y.toFixed(1), +H.z.toFixed(1)], q: V.quality, dpr: V.dpr,
      weather: G.weather.name, ground: P.ground, load: P.load ? P.load.kind : null, intent: P.intent ? P.intent.type : null,
      swing: +P.swing.toFixed(2), water: +W.bucket.water.toFixed(2), apples: W.crate ? W.crate.apples : -1, loose: W.apples.length,
      hill: W.hill, flood: +W.flood.toFixed(2), garden: W.garden, stack: W.stack, rainbow: +W.rainbow.a.toFixed(2),
      dizzy: +P.dizzy.toFixed(2), blown: +P.blown.toFixed(2), gust: P.gust.st, broken: G.broken, door: +H.door.toFixed(2),
      ending: G.ending, stickers: SV.data.st, crate: W.crate ? W.crate.st : null, bucketSt: W.bucket.st };
  };
})(window);
