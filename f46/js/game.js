/* 大型フェリーの出港 — 進み方・船の動き・カメラ・さわったときの反応
   積み込み load → 準備 ready（坂を上げてロープをほどく）→ 離岸 unberth → 出港 depart → 夕日 after（空っぽなら U ターン uturn）
   ・船体をさわる：車をその場所へ呼ぶ／止まっている車を降ろす／（海の上では）バラスト水をピューッ
   ・船の上の方：短く＝ポッ、長押し＝出港の汽笛、長すぎ＝かすれる。何度も鳴らすと港の船が返事
   ・船首／船尾のはしや岸の作業員：ロープをほどく／もう一度つなぐ
   何もしなくても、作業員と船長が順に進めて 60 秒以内に岸を離れる */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam, DEG = U.DEG;
  var HB = FE.harbor, SH = FE.ship, RP = FE.ropes, CA = FE.cars, WK = FE.wake, FX = FE.fx, GU = FE.gulls, A = FE.audio;

  var UNBERTH_T = 15, OFFSET = 30, AFTER_T = 58;
  var FIRST_CALL = 1.2, CALL_GAP = 2.0, RAMP_IDLE = 2.0;
  var ROPE_AUTO_START = 1.0, ROPE_GAP = 1.9, KID_ROPE_PAUSE = 4;
  var AUTO_HORN_IDLE = 1.6;
  var HOLD_TOOT = 0.42, HOLD_DEPART = 1.0, HOLD_SPUTTER = 3.8;
  var TRIM_K = 0.0075 * DEG;            /* 重さのかたより → かたむき */
  var TILT_BAD = 1.2 * DEG, TILT_OK = 0.6 * DEG, TILT_GREAT = 0.45 * DEG;
  var ROPE_LIM = 1.5;                   /* ロープが張るまでに動ける幅 */
  var BAL_W = 80;                        /* バラスト1回ぶんの重さ×うでの長さ */

  var G = FE.game = {
    phase: 'load', t: 0, pt: 0, roundT: 0, round: 0, fade: 1, ts: 1, S: 0, taps: 0,
    engine: 0, churn: 0, hint: 0, simT: 0, lat: 0, dist: 0, events: [], idleT: 0
  };
  function log(name) { G.events.push([name, +G.roundT.toFixed(2)]); if (G.events.length > 400) G.events.shift(); }
  G.log = log;
  /* 結果（スタンプ）。同じ回では1度だけ */
  function outcome(id) {
    if (G.got[id]) return;
    G.got[id] = 1; log('oc:' + id);
    if (FE.save) FE.save.mark(id);
  }
  G.outcome = outcome;

  /* ---------- カメラ ---------- */
  var tgt = { yaw: 0, pitch: 0, F: 1200 }, F0 = 1200, D0 = 220;
  function shipSpanF(frac) {
    var bx = SH.x + Math.sin(SH.psi) * 96, bz = SH.z + Math.cos(SH.psi) * 96;
    var sx = SH.x - Math.sin(SH.psi) * 96, sz = SH.z - Math.cos(SH.psi) * 96;
    var a1 = Math.atan2(bx, bz), a2 = Math.atan2(sx, sz), span = Math.abs(U.adiff(a1, a2));
    return { F: frac * V.W / (2 * Math.tan(Math.max(0.02, span) / 2)), mid: a2 + U.adiff(a1, a2) * 0.5 };
  }
  function pitchFor(hyFrac, F) { return Math.atan((hyFrac * V.H - V.H * 0.5) / F); }
  function atQuay() { return G.phase === 'load' || G.phase === 'ready' || (G.phase === 'fadeout' && !G.prevAfter && !G.wasUturn); }
  G.atQuay = atQuay;
  function camTarget() {
    var por = V.portrait, d = Math.hypot(SH.x, SH.z);
    if (atQuay()) {
      /* 船を少し左に。右に車の列、左に船首のロープが入る広さ */
      var hx = HB.C0[0], hz = HB.C0[1], o = shipSpanF(por ? 0.78 : 0.7);
      F0 = Math.min(o.F, V.H * 2.2); D0 = Math.hypot(hx, hz);
      tgt.F = F0; tgt.yaw = o.mid - Math.atan(((por ? 0.43 : 0.44) - 0.5) * V.W / tgt.F); tgt.pitch = pitchFor(por ? 0.5 : 0.56, tgt.F);
      tgt.yaw += 0.004 * Math.sin(G.t * 0.21) * 1200 / cam.F;
      return 1.5;
    }
    /* 船を追う：船を少し左に置き、うしろの引き波が見えるように */
    var lead = G.phase === 'after' ? 0.44 : 0.46;
    var rr = d / D0, Ft = F0 * (rr < 1 ? rr : Math.pow(rr, G.phase === 'after' ? 0.62 : 0.55));
    Ft = Math.min(Ft, shipSpanF(por ? 0.9 : 0.72).F * (G.phase === 'after' ? 1.6 : 1), V.H * (por ? 2.6 : 3.6));
    var ax = SH.x + Math.sin(SH.psi) * 30, az = SH.z + Math.cos(SH.psi) * 30;
    var az0 = Math.atan2(ax, az);
    tgt.F = Ft;
    tgt.yaw = az0 - Math.atan((lead - 0.5) * V.W / Ft);
    if (G.phase === 'after' || (G.phase === 'fadeout' && G.prevAfter)) {
      /* 夕日・船・港の明かり（右の岸）が入る広さ */
      var Fa = 0.5 * V.W / Math.tan((por ? 11.5 : 13.5) * DEG);
      var ka = U.smooth(0, 10, G.phase === 'after' ? G.pt : 99);
      tgt.F = Math.exp(U.lerp(Math.log(Ft), Math.log(Fa), ka));
      tgt.yaw = U.lerp(tgt.yaw, az0 * 0.72 + (-68 * DEG) * 0.28 - Math.atan((0.46 - 0.5) * V.W / tgt.F), ka);
    }
    if (G.phase === 'uturn' || (G.phase === 'fadeout' && G.wasUturn)) tgt.F = Math.min(tgt.F, F0 * 0.9);
    var after = G.phase === 'after' || (G.phase === 'fadeout' && G.prevAfter);
    tgt.pitch = pitchFor(por ? 0.55 : (after ? 0.63 : 0.54), tgt.F);
    return G.phase === 'unberth' ? 1.0 : 0.7;
  }
  function updateCam(dt) {
    var k = camTarget();
    cam.yaw = cam.yaw + U.adiff(tgt.yaw, cam.yaw) * (1 - Math.exp(-k * dt));
    cam.pitch = U.damp(cam.pitch, tgt.pitch, k, dt);
    cam.F = Math.exp(U.damp(Math.log(cam.F), Math.log(tgt.F), k * 0.8, dt));
  }
  G.camSnap = function () { camTarget(); cam.yaw = tgt.yaw; cam.pitch = tgt.pitch; cam.F = tgt.F; };

  /* ---------- 一日のはじまり ---------- */
  G.newRound = function (round, leftover) {
    G.round = round; G.phase = 'load'; G.pt = 0; G.roundT = 0; G.ts = 1; G.S = 0; G.taps = 0;
    G.engine = 0; G.churn = 0; G.lat = 0; G.fwd = 0; G.dist = 0; G.prevAfter = false; G.wasUturn = false; G.simDepart = 0;
    G.idleT = 0; G.callT = 0; G.vehIdle = 0; G.ropeT = 0; G.kidRopeT = -99; G.readyIdle = 0;
    G.press = null; G.hornCD = 0; G.toots = []; G.chorusT = -99; G.chorusN = 0; G.songDone = false; G.hornH = null;
    G.departBy = null; G.hornQ = 0; G.pending = null; G.ropeOrder = []; G.swing = 0; G.ub = 0; G.pulled = false; G.pullT = 0; G.bounce = 0;
    G.tiltOn = false; G.tiltT = 0; G.tiltAuto = 0; G.bal = { f: 3, b: 3 }; G.balM = 0; G.pitchV = 0;
    G.grade = null; G.pre = null; G.empty = false; G.late = 0; G.skyTaps = 0; G.prepT = 0; G.got = {};
    G.splashT = 0; G.coughT = 0; G.fwT = []; G.byeT = []; G.byeDone = false; G.fwStarted = false; G.pulledEver = false;
    G.tootLater = 0; G.autoRope = 0; G.reT = 0; G.swingSign = 0; G.hornPuffT = 0; G.leftover = null; G.honkWait = 0;
    SH.x = HB.C0[0]; SH.z = HB.C0[1]; SH.psi = HB.PSI0; SH.v = 0; SH.stripe = round % 3; SH.lightsOn = 0; SH.pitch = 0; SH.rise = 0; SH.roll = 0;
    RP.reset(); CA.reset(round, leftover || []); WK.reset(); FX.reset(); GU.reset(); if (FE.boats) FE.boats.reset();
    SH.rise = riseTarget();
    FX.smokeRate = 1.6; FX.dark = 0;
    FE.sky.setS(0);
    log('round' + round);
    if (leftover && leftover.length) { G.honkWait = 1.2; }
  };
  G.init = function () {
    var left = FE.save ? FE.save.leftover() : [];
    G.newRound(FE.save ? FE.save.data.rounds % 3 : 0, left); G.camSnap(); G.fade = 1;
  };

  function riseTarget() { return 2.3 * (1 - Math.min(1, CA.weight() / 8)); }
  /* 見た目のかたむき（走っている車の重さも少し）と、止まったあとのかたむき */
  function pitchTarget() { return -(CA.moment(false) * 0.3 + CA.moment(true) * 0.7 + G.balM) * TRIM_K; }
  function settledPitch() { return -(CA.moment(true) + G.balM) * TRIM_K; }
  G.settledPitch = settledPitch;

  /* ---------- 汽笛 ---------- */
  function hornStartNow(kind) {
    if (G.hornH) return;
    G.hornH = A.hornStart(1);
    FX.hornPuff(); GU.scare(); FX.dark = 1; FX.smokeRate = 9;
    G.hornPuffT = 0.5;
    log('horn-' + kind);
  }
  function hornStopNow() { if (G.hornH) { G.hornH.stop(); G.hornH = null; } }
  function shortToot() {
    if (G.hornCD > 0) { cough(); return; }
    A.play('tootS', Math.hypot(SH.x, SH.z)); FX.hornPuff();
    countToot();
  }
  function cough() { SH.local(-25, 0, 40, PT); FX.puff(PT.x, PT.y, PT.z, 1.2, true); A.play('cough'); }
  function countToot() {
    var t = G.t;
    G.toots.push(t);
    while (G.toots.length && t - G.toots[0] > 4.5) G.toots.shift();
    if (G.t - G.chorusT > 6 && G.toots.length >= 4) {
      G.chorusT = t; G.chorusN = 0; G.toots.length = 0;
      if (FE.boats) FE.boats.chorus();
      GU.scare(); RP.alert(0);
      outcome('chorus'); log('chorus');
    } else if (G.t - G.chorusT <= 9) {
      G.chorusN++;
      if (G.chorusN >= 4 && !G.songDone) {
        G.songDone = true;
        if (FE.boats) FE.boats.song();
        outcome('song'); log('song');
      }
    }
  }

  /* 出港の合図（子どもの長い汽笛、または船長） */
  function departSignal(by, q) {
    if (G.phase !== 'load' && G.phase !== 'ready') return;
    if (G.pending) return;
    G.departBy = by; G.hornQ = q;
    G.pending = { t: 0 };
    if (CA.ramp < 1) { var n = CA.liftRamp(true); if (n) outcome('slide'); }
    log('signal-' + by);
  }

  function startUnberth() {
    G.pending = null;
    var trim = Math.abs(settledPitch()), loaded = CA.loaded(), left = CA.leftBehind().length;
    G.leftover = CA.leftBehind();
    G.empty = loaded === 0;
    var tight = RP.tight();
    var pre;
    if (G.empty) pre = 'empty';
    else if (trim >= TILT_BAD) pre = 'meh';
    else if (G.departBy === 'kid' && G.hornQ >= 1 && tight === 0 && trim < TILT_GREAT && loaded >= 5 && left === 0 && G.swing >= -0.2 * DEG) pre = 'great';
    else pre = 'normal';
    G.pre = pre;
    G.phase = 'unberth'; G.pt = 0; G.ub = 0;
    G.swing0 = G.swing; G.lat0 = G.lat;
    RP.waveAll = true; RP.cheer = pre === 'great';
    FX.streamers(pre === 'great' ? 20 : pre === 'normal' ? 9 : pre === 'meh' ? 3 : 0);
    if (pre === 'empty') { outcome('empty'); for (var i = 0; i < CA.list.length; i++) CA.list[i].honkT = 0.8 + i * 0.5; }
    if (FE.save) FE.save.setLeft(G.leftover);
    log('unberth:' + pre + ' trim=' + (trim / DEG).toFixed(2) + ' loaded=' + loaded + ' tight=' + tight);
  }

  function finishGrade() {
    var gr = G.pre;
    if (gr === 'great' && G.pulledEver) gr = 'normal';
    G.grade = gr;
    if (gr === 'great') { outcome('great'); A.play('chime', 3); if (FE.boats) FE.boats.escort(true); GU.follow(5); }
    else if (gr === 'normal') { outcome('normal'); A.play('chime', 2); GU.follow(3); }
    else if (gr === 'meh') { outcome('meh'); A.play('chime', 1); GU.follow(1); }
    else { GU.follow(2); }
    log('grade:' + gr);
  }

  /* ---------- 毎フレーム ---------- */
  var PT = {};
  G.update = function (rdt) {
    G.t += rdt; G.pt += rdt; G.roundT += rdt; G.idleT += rdt;
    var dt = rdt * G.ts;
    G.simT += dt;
    if (G.fade > 0 && G.phase !== 'fadeout') G.fade = Math.max(0, G.fade - rdt / 1.4);
    G.hornCD = Math.max(0, G.hornCD - rdt);
    updatePress(rdt);

    var quay = G.phase === 'load' || G.phase === 'ready';
    if (quay) G.prepT += rdt;
    switch (G.phase) {
      case 'load': loadPhase(rdt); break;
      case 'ready': readyPhase(rdt); break;
      case 'unberth':
        if (G.ub >= 1) { G.phase = 'depart'; G.pt = 0; finishGrade(); log('depart'); }
        break;
      case 'depart':
        if (G.empty && G.pt > 10) { G.phase = 'uturn'; G.pt = 0; A.play('tootS', 300); G.tootLater = 0.55; log('uturn'); }
        else if (G.pt > 40) { G.phase = 'after'; G.pt = 0; log('after'); if (G.late >= 0.5) outcome('night'); }
        break;
      case 'after':
        afterPhase(rdt);
        if (G.pt > AFTER_T) { G.phase = 'fadeout'; G.pt = 0; G.prevAfter = true; log('fadeout'); }
        break;
      case 'uturn':
        if (G.tootLater > 0) { G.tootLater -= rdt; if (G.tootLater <= 0) A.play('tootS', 300); }
        if ((G.pt > 7 && Math.abs(U.adiff(Math.atan2(HB.C0[0] - SH.x, HB.C0[1] - SH.z), SH.psi)) < 45 * DEG) || G.pt > 18) { G.phase = 'fadeout'; G.pt = 0; G.prevAfter = false; G.wasUturn = true; log('fadeout'); }
        break;
      case 'fadeout':
        G.fade = Math.min(1, G.pt / 2.5);
        if (G.pt > 3) {
          var left = G.leftover || [];
          if (FE.save) FE.save.roundDone(left);
          G.newRound(G.round + 1, left); G.camSnap();
        }
        break;
    }
    if (G.pending) { G.pending.t += rdt; if (CA.ramp >= 1 && G.pending.t > 0.9 && !G.hornH) startUnberth(); }

    timeAndLight(rdt);
    trimAndLoad(dt);
    moveShip(dt);
    SH.prep();
    /* こまったとき（引っ張られる・かたむく・ごっつん）は、すぐに合図を出す */
    var trouble = (G.pulled && G.pullT > 0.8) || (G.tiltOn && G.tiltT > 1.5) || (atQuay() && CA.stalled());
    G.hint = (G.idleT > 3.5 || trouble) && G.fade < 0.2 ? G.hint + rdt : 0;

    RP.update(dt);
    CA.update(dt, SIM);
    WK.update(dt, G.churn); FX.update(dt); GU.update(dt);
    if (FE.boats) FE.boats.update(dt);
    FE.water.update(dt); FE.sky.update(rdt);
    SH.radar += dt * 2.4;
    SH.prop += dt * (2 + G.engine * 14);
    FX.dark = Math.max(0, FX.dark - rdt * 0.25);
    if (FX.dark <= 0 && G.phase !== 'depart') FX.smokeRate = U.damp(FX.smokeRate, quay ? 1.6 : 3.5, 0.5, rdt);
    updateCam(rdt);
    A.update({ engine: G.engine, churn: G.churn, calm: 1 - G.engine * 0.5, dusk: FE.sky.env.dusk, S: G.S, dist: Math.hypot(SH.x, SH.z) }, rdt);
  };

  var SIM = {
    onEvent: function (name, v) {
      log('car-' + name);
      if (name === 'bump') { outcome('bump'); RP.alert(2); var bo = {}; CA.screenPos(v, bo); if (bo.x > -50) FX.sparkle(bo.x, bo.y - 10); }
      if (name === 'slid') outcome('slide');
    }
  };

  /* 積み込み：車を順に呼ぶ。動きが落ち着いたら坂を上げる */
  function loadPhase(rdt) {
    if (CA.busy()) G.vehIdle = 0; else G.vehIdle += rdt;
    if (G.honkWait > 0) { G.honkWait -= rdt; if (G.honkWait <= 0) for (var i = 0; i < CA.list.length; i++) if (CA.list[i].back) CA.list[i].honkT = 0.1 + i * 0.35; }
    G.callT += rdt;
    var first = G.pt > FIRST_CALL;
    if (first && G.callT > CALL_GAP && !G.tiltOn && !G.pending && G.t - CA.lastCall > 1.4) {
      if (CA.autoCall()) { G.callT = 0; G.vehIdle = 0; log('autocall'); }
    }
    /* 船尾のロープを全部ほどくと、坂が岸からはずれる → 急いで上げる */
    if (RP.tight('stern') === 0 && CA.rampTarget === 0) { var n = CA.liftRamp(); if (n) outcome('slide'); log('ramp-forced'); }
    if (!G.pending && CA.rampTarget === 0 && !CA.busy() && CA.waitingAuto() === 0 && G.vehIdle > RAMP_IDLE && !G.tiltOn) { CA.liftRamp(); log('ramp-up'); }
    if (CA.ramp >= 1 && CA.rampTarget === 1) { G.phase = 'ready'; G.pt = 0; G.ropeT = 0; G.readyIdle = 0; log('ready'); }
  }
  /* 準備：作業員が順にロープをほどく → 船長が長い汽笛 */
  function readyPhase(rdt) {
    G.ropeT += rdt;
    if (CA.busy() || RP.busy() || G.press || G.hornH) G.readyIdle = 0; else G.readyIdle += rdt;
    /* 車がまだ待っている（すべって戻った車など）：船尾のロープを付けなおして、坂を下ろす */
    /* ずっとさわりつづけていても、しばらくしたら作業員と船長が進める（60秒以内に離岸） */
    var push = G.roundT > 42 || G.pt > 12;
    var more = CA.waitingAuto() > 0 && !G.pending && !G.tiltOn && G.roundT < 70;
    if (more) {
      G.reT += rdt;
      if (RP.tight('stern') === 0) {
        if (G.reT > 2.5 && RP.stowed('stern') > 0 && !RP.busy() && G.t - G.kidRopeT > 2) { RP.attachNext('stern'); G.reT = 0; log('rope-crew-attach'); }
      } else if (G.reT > 1 && !RP.busy() && backToLoad()) G.reT = 0;
      return;
    }
    G.reT = 0;
    if (!G.pending && !G.tiltOn && RP.tight() > 0 && G.pt > ROPE_AUTO_START && G.ropeT > ROPE_GAP && G.t - G.kidRopeT > (push ? 1.5 : KID_ROPE_PAUSE) && (G.idleT > 1.2 || push)) {
      RP.releaseNext(); G.ropeT = 0; log('rope-auto');
    }
    var calm = G.readyIdle > AUTO_HORN_IDLE && G.idleT > 2;
    if (!G.pending && !G.tiltOn && RP.tight() === 0 && (calm || (push && G.ropeT > 1.5 && !G.press && !G.hornH && !RP.busy()))) {
      /* 船長の汽笛（ふつうの長さ） */
      A.play('horn', 1); FX.hornPuff(); GU.scare(); FX.dark = 1; FX.smokeRate = 9;
      departSignal('auto', 0.8);
    }
  }

  /* かたむき・重さ・バラスト */
  function trimAndLoad(dt) {
    var tp = pitchTarget(), sp = settledPitch();
    /* ばねのように少しゆれてから落ち着く */
    G.pitchV += ((tp - SH.pitch) * 5 - G.pitchV * 2.6) * dt;
    SH.pitch += G.pitchV * dt;
    SH.rise = U.damp(SH.rise, riseTarget(), 0.9, dt);
    var ap = Math.abs(SH.pitch), quay = G.phase === 'load' || G.phase === 'ready';
    if (!G.tiltOn && ap > TILT_BAD && Math.abs(sp) > TILT_BAD) {
      G.tiltOn = true; G.tiltT = 0; G.tiltAuto = 0;
      A.play('creak'); RP.alert(3); outcome('tilt'); log('tilt');
      for (var i = 0; i < CA.list.length; i++) if (CA.list[i].st === 'park') CA.list[i].blink = 3;
    } else if (G.tiltOn && ap < TILT_OK && Math.abs(sp) < TILT_OK) {
      G.tiltOn = false; log('tilt-fixed'); A.play('ding');
      if (G.grade === 'meh') { G.grade = 'normal'; outcome('normal'); A.play('chime', 2); GU.follow(2); log('grade:normal(fixed)'); }
    }
    if (G.tiltOn) {
      G.tiltT += dt; G.splashT -= dt;
      if (G.splashT <= 0) {
        G.splashT = 1.7;
        var low = SH.pitch < 0 ? 88 : -94;
        SH.local(low, SH.visSide() * 12, 0, PT); FX.splash(PT.x, PT.z, 0.6);
        if (Math.random() < 0.4) A.play('creak');
        for (i = 0; i < CA.list.length; i++) if (CA.list[i].st === 'park') CA.list[i].blink = Math.max(CA.list[i].blink, 1.8);
      }
      /* しばらく直らなければ、乗組員がバラスト水で直す */
      if (quay && G.tiltT > 12 && (G.idleT > 4 || G.roundT > 40)) {
        G.tiltAuto -= dt;
        if (G.tiltAuto <= 0) { G.tiltAuto = 1.6; crewFix(); }
      }
    }
  }
  function crewFix() {
    var lowFront = SH.pitch < 0;
    if (!ballast(lowFront ? 30 : -70, true)) {
      var hv = CA.heavySideCars(lowFront);
      if (hv.length) { hv.sort(function (a, b) { return Math.abs(b.a - SH.PIV) - Math.abs(a.a - SH.PIV); }); CA.unload(hv[0]); log('crew-unload'); }
    }
  }
  /* バラスト水：低い方をさわると水を出して軽くする（もう無ければ反対側に水を入れる）。
     そうでない所をさわると、そちらから水を出す（かたむきが変わる） */
  function ballast(a, crew) {
    var front = a > SH.PIV, key = front ? 'f' : 'b', other = front ? 'b' : 'f';
    var lowFront = SH.pitch < -0.2 * DEG, lowBack = SH.pitch > 0.2 * DEG;
    var isLow = (front && lowFront) || (!front && lowBack);
    var side = SH.visSide();
    if (G.bal[key] > 0) {
      G.bal[key]--; G.balM += front ? -BAL_W : BAL_W;
      var ja = U.clamp(a, front ? 10 : -86, front ? 60 : -30);
      FX.jet(ja, side * 13.6, 2.2 + SH.rise * 0.4, side);
      A.play('squirt');
      outcome('ballast'); log('ballast-out-' + key + (crew ? '-crew' : ''));
      return true;
    }
    if (isLow && G.bal[other] < 5) {
      G.bal[other]++; G.balM += front ? -BAL_W : BAL_W;
      SH.local(front ? -60 : 30, side * 13.6, 0.5, PT);
      FX.intake(PT.x, PT.z);
      A.play('gurgle');
      outcome('ballast'); log('ballast-in-' + other + (crew ? '-crew' : ''));
      return true;
    }
    if (!crew) { SH.local(a, side * 13.6, 2.2, PT); FX.puff(PT.x, PT.y, PT.z, 0.5); A.play('pfft'); }
    return false;
  }

  function afterPhase(rdt) {
    if (G.grade === 'great' && !G.fwStarted && G.pt > 6) {
      G.fwStarted = true; G.fwT = [0, 1.6, 3.4, 4.0, 6.2, 8.5, 9.0, 11.5, 14];
    }
    for (var i = G.fwT.length - 1; i >= 0; i--) {
      G.fwT[i] -= rdt;
      if (G.fwT[i] <= 0) {
        G.fwT.splice(i, 1);
        /* カメラの向きの少し先、船の向こうに */
        var ang = cam.yaw + U.rand(-9, 9) * DEG, d = U.rand(1150, 1450);
        FX.firework(cam.ex + Math.sin(ang) * d, U.rand(110, 190), cam.ez + Math.cos(ang) * d);
      }
    }
    if (G.chorusT > -50 && !G.byeDone && G.pt > 5) { G.byeDone = true; if (FE.boats) FE.boats.chorus(true); }
  }

  function timeAndLight(rdt) {
    var ts = 1, late = Math.min(1, U.clamp((G.prepT - 50) / 40, 0, 1) * 0.6 + G.skyTaps * 0.1);
    if (G.phase === 'load' || G.phase === 'ready') G.late = late;
    var L = G.late;
    if (G.phase === 'depart') {
      var p = G.pt;
      ts = 1 + 4 * U.smooth(9, 15, p) * (1 - U.smooth(31, 38, p));
      G.S = U.lerp(0.35 * L, 1.0, U.smooth(11, 36, p));
    } else if (G.phase === 'after' || (G.phase === 'fadeout' && G.prevAfter)) {
      G.S = 1.0 + (0.16 + 0.34 * L) * U.smooth(0, AFTER_T * (1 - 0.5 * L), G.phase === 'after' ? G.pt : AFTER_T);
    } else if (G.phase === 'uturn') {
      G.S = U.damp(G.S, 0.35 * L + 0.1, 0.2, rdt);
    } else if (G.phase === 'fadeout') {
      /* そのまま */
    } else G.S = U.damp(G.S, 0.35 * L, 1.2, rdt);
    G.ts = ts;
    FE.sky.setS(G.S);
    SH.lightsOn = U.smooth(0.8, 1.02, G.S);
  }

  /* 船の動き */
  function moveShip(dt) {
    var fx = Math.sin(SH.psi), fz = Math.cos(SH.psi);
    var p = G.pt, vt = 0, rr = 0;
    var light = 1 - Math.min(1, CA.weight() / 8);
    G.engine = U.damp(G.engine, 0, 0.3, dt);
    var S0x = Math.cos(HB.PSI0), S0z = -Math.sin(HB.PSI0), F0x = Math.sin(HB.PSI0), F0z = Math.cos(HB.PSI0);
    switch (G.phase) {
      case 'load': case 'ready': {
        G.engine = Math.max(G.engine, G.phase === 'ready' ? 0.35 : 0.22); G.churn = U.damp(G.churn, 0.12, 1, dt);
        /* 片方のロープだけ残すと、ほどいた側が風で岸から離れる */
        var bt = RP.tight('bow'), st = RP.tight('stern'), sw = 0, lt = 0;
        if (bt === 0 && st > 0) { sw = 2.2 * DEG; lt = 2.2 * DEG * 90; }
        else if (st === 0 && bt > 0) { sw = -2.2 * DEG; lt = 2.2 * DEG * 90; }
        else if (st === 0 && bt === 0) { sw = G.swing * 0.5; lt = 2.0; }
        if (Math.abs(sw) > 1 * DEG && G.swingSign !== Math.sign(sw)) {
          G.swingSign = Math.sign(sw); log('swing:' + (sw > 0 ? 'bow' : 'stern'));
          if (G.t - G.kidRopeT < 1) outcome('swing');
        }
        if (sw === 0) G.swingSign = 0;
        G.swing = U.damp(G.swing, sw, 0.35, dt);
        G.lat = U.damp(G.lat, lt, 0.35, dt);
        placeShip(G.lat, G.swing, 0);
        SH.v = 0; G.simDepart = 0;
        break;
      }
      case 'unberth': {
        G.engine = Math.max(G.engine, 0.55);
        var bt2 = RP.tight('bow'), st2 = RP.tight('stern');
        var ubNext = Math.min(1, G.ub + dt / UNBERTH_T);
        var k = ubNext;
        var latD = U.lerp(G.lat0, OFFSET, U.ease(k)), swD = G.swing0 * (1 - U.smooth(0, 0.6, k));
        var bowD = latD + swD * 90, sternD = latD - swD * 90;
        var con = (bt2 && bowD > ROPE_LIM) || (st2 && sternD > ROPE_LIM);
        if (con) {
          if (!G.pulled) {
            G.pulled = true; G.pulledEver = true; G.pullT = 0; G.bounce = 1;
            A.play('twang'); RP.alert(4); outcome('pull'); log('pull');
          }
          G.pullT += dt; G.bounce = Math.max(0.25, G.bounce - dt * 0.35);
          /* 張ったロープに引きもどされて、ぼよんぼよん */
          var wob = Math.sin(G.pullT * 4.2) * 0.9 * G.bounce;
          if (bt2 && st2) { bowD = sternD = ROPE_LIM - Math.abs(wob); }
          else if (bt2) { bowD = ROPE_LIM - Math.abs(wob); sternD = Math.min(sternD, 9); }
          else { sternD = ROPE_LIM - Math.abs(wob); bowD = Math.min(bowD, 9); }
          for (var r = 0; r < RP.list.length; r++) if (RP.list[r].state === 'tight') RP.list[r].strain = 0.6 + 0.4 * Math.abs(Math.sin(G.pullT * 4.2));
          G.churn = 1; G.engine = 0.75;
          SH.roll = -0.012 * G.bounce * Math.sin(G.pullT * 4.2 + 0.5);
          G.coughT -= dt; if (G.coughT <= 0) { G.coughT = 1.5; cough(); if (Math.random() < 0.5) A.play('twang'); }
          if (Math.random() < dt * 10) { var q0 = {}; SH.local(U.rand(-92, -80), SH.visSide() * 13 * U.rand(0.4, 1.2), 0, q0); WK.boil(q0.x, q0.z, U.rand(6, 11), U.rand(5, 9), 0.9); }
          /* しばらくしたら、作業員がほどいてくれる */
          if (G.pullT > 7) { G.autoRope = (G.autoRope || 0) - dt; if (G.autoRope <= 0) { G.autoRope = 1.4; RP.releaseNext(); log('rope-crew'); } }
          G.lat = (bowD + sternD) / 2; G.swing = (bowD - sternD) / 180;
          placeShip(G.lat, G.swing, G.fwd);
        } else {
          if (G.pulled) { G.pulled = false; log('pull-free'); A.play('ding'); }
          G.ub = ubNext;
          var lat = (bowD + sternD) / 2, swg = (bowD - sternD) / 180;
          G.lat = U.damp(G.lat, lat, 6, dt); G.swing = U.damp(G.swing, swg, 6, dt);
          vt = 0.9 * U.smooth(0.65, 1, k);
          SH.v = U.damp(SH.v, vt, 0.35, dt);
          G.fwd += SH.v * dt;
          placeShip(G.lat, G.swing, G.fwd);
          G.churn = 0.75 * Math.sin(Math.min(1, k * 1.4) * Math.PI) + 0.25;
          if (Math.random() < dt * 9) {
            var q = {};
            SH.local(U.rand(-92, -80), SH.visSide() * 14 * U.rand(0.4, 1.2), 0, q); WK.boil(q.x, q.z, U.rand(6, 11), U.rand(5, 9), 0.7);
            SH.local(U.rand(70, 82), SH.visSide() * 14 * U.rand(0.8, 1.3), 0, q); WK.boil(q.x, q.z, U.rand(4, 8), U.rand(4, 7), 0.6);
          }
        }
        G.dist += 0;
        break;
      }
      case 'depart': case 'after': case 'fadeout': case 'uturn': {
        if (G.phase === 'fadeout' && G.wasUturn) { SH.v = U.damp(SH.v, 0, 1, dt); break; }
        var meh = G.grade === 'meh' && G.tiltOn;
        vt = U.lerp(1.2, 9.5, U.smooth(0, G.empty ? 16 : 50, G.simDepart || 0)) * (meh ? 0.72 : 1) * (1 + 0.25 * light);
        G.simDepart = (G.simDepart || 0) + dt;
        G.engine = Math.max(G.engine, G.phase === 'depart' ? 0.9 - 0.3 * U.smooth(20, 40, p) : 0.5 - 0.3 * U.smooth(0, 30, p));
        G.churn = U.damp(G.churn, G.phase === 'depart' ? 1 : 0.6, 0.6, dt);
        FX.smokeRate = G.phase === 'depart' ? 6 : 3;
        var target = G.dist > 300 ? -68 * DEG : SH.psi;
        if (G.phase === 'uturn') {
          target = Math.atan2(HB.C0[0] - SH.x, HB.C0[1] - SH.z);
          vt = U.lerp(2.5, 7, U.smooth(0, 8, p));
        }
        var dpsi = U.adiff(target, SH.psi), rmax = (G.phase === 'uturn' ? 9 : 0.95) * DEG * Math.min(1, SH.v / 5 + (G.phase === 'uturn' ? 0.6 : 0));
        rr = U.clamp(dpsi * 0.4, -rmax, rmax);
        /* かたむいたまま：ふらふら */
        if (meh) {
          rr += Math.sin(G.simT * 0.7) * 0.9 * DEG;
          G.splashT -= dt;
          if (G.splashT <= 0) { G.splashT = 1.3; var qq = {}; SH.local(SH.pitch < 0 ? 92 : -94, SH.visSide() * 6, 0, qq); FX.splash(qq.x, qq.z, 0.9); }
          if (Math.random() < dt * 0.8) cough();
        }
        if (Math.random() < dt * 6 && SH.v < 7) { var q2 = {}; SH.local(-92 - Math.random() * 6, U.rand(-6, 6), 0, q2); WK.boil(q2.x, q2.z, U.rand(7, 12), U.rand(6, 10), 0.8); }
        SH.v = U.damp(SH.v, vt, 0.35, dt);
        SH.psi += rr * dt;
        SH.x += fx * SH.v * dt; SH.z += fz * SH.v * dt;
        G.dist += SH.v * dt;
        break;
      }
    }
    /* ほんの少しのゆれ（回るときは外へかたむく）。軽い船はよくゆれる */
    var bob = 1 + light * 4 * (G.phase === 'load' || G.phase === 'ready' ? 0.4 : 1);
    if (!G.pulled) SH.roll = 0.0025 * bob * Math.sin(G.simT * 0.55 * (1 + light)) + U.clamp(rr * 2.2, -0.03, 0.03);
    SH.heave = 0.06 * bob * Math.sin(G.simT * 0.8 * (1 + light * 0.8));
  }
  /* 岸からの横の距離 lat（左舷＝見る人の側へ）、船首の振れ sw（＋で船首が岸から離れる）、前への距離 fwd */
  function placeShip(lat, sw, fwd) {
    var S0x = Math.cos(HB.PSI0), S0z = -Math.sin(HB.PSI0), F0x = Math.sin(HB.PSI0), F0z = Math.cos(HB.PSI0);
    SH.psi = HB.PSI0 - sw;
    SH.x = HB.C0[0] - S0x * lat + F0x * fwd; SH.z = HB.C0[1] - S0z * lat + F0z * fwd;
  }

  /* ---------- さわったとき ---------- */
  var W = {};
  G.press = null;
  G.pointerDown = function (id, x, y) {
    G.taps++; G.idleT = 0; G.hint = 0;
    if (G.phase === 'fadeout') return;
    /* 船の上の方（汽笛）は、前を飛ぶカモメよりも先 */
    var onUpper = SH.hit(x, y).zone === 'upper';
    if (!onUpper && GU.tapAt(x, y)) { A.play('gull'); log('tap-gull'); return; }
    var quay = G.phase === 'load' || G.phase === 'ready';
    /* ロープの柱のすぐ近くなら、手前のタグボートよりロープを先に */
    var near = (quay || G.phase === 'unberth') ? RP.pickSide(x, y) : null;
    if (near && RP.pickD < 40) { ropeTap(near); return; }
    if (FE.boats) { var b = FE.boats.pick(x, y); if (b) { FE.boats.toot(b); log('tap-boat'); return; } }
    if (quay || G.phase === 'unberth') {
      var v = CA.pick(x, y), side = RP.pickSide(x, y);
      if (v && side && RP.pickD < CA.pickD) v = null;
      if (v && quay) { var r = CA.tapCar(v, G.t); log('tap-car:' + r); if (r === 'call') G.callT = 0; if (r === 'call' && G.phase === 'ready') backToLoad(); return; }
      if (side) { ropeTap(side); return; }
    }
    var h = SH.hit(x, y);
    if (h.zone === 'upper') { G.press = { id: id, x: x, y: y, t0: G.t, horn: false, spt: false }; return; }
    if (h.zone === 'hull') { hullTap(h.a); return; }
    if (!quay && h.zone === null) {
      var bb = SH.bbox();
      if (x > bb.x0 - 20 && x < bb.x1 + 20 && y > bb.y0 - 20 && y < bb.y1 + 20) {
        if (y > bb.y0 + (bb.y1 - bb.y0) * 0.55) hullTap(SH.pitch < 0 ? 40 : -70);
        else G.press = { id: id, x: x, y: y, t0: G.t, horn: false, spt: false };
        return;
      }
    }
    if (cam.screenToWater(x, y, W) && Math.hypot(W.x, W.z) < 3000) {
      FX.ripple(W.x, W.z, 1.2); FX.ripple(W.x, W.z, 0.7, 0.35); A.play('plop', Math.hypot(W.x, W.z)); log('tap-water');
      return;
    }
    if (y < cam.horizonY()) {
      /* 空：時間が少し進む（夕方へ） */
      if (quay && G.skyTaps < 10) { G.skyTaps++; FX.sparkle(x, y); A.play('skyNote', G.skyTaps); log('tap-sky'); }
      else { FX.sparkle(x, y); A.play('skyNote', 3); }
    }
  };
  G.pointerUp = function (id) {
    var P = G.press;
    if (!P || P.id !== id) return;
    G.press = null;
    var dur = G.t - P.t0;
    if (P.spt) return;
    if (P.horn) {
      hornStopNow();
      if (dur >= HOLD_DEPART && (G.phase === 'load' || G.phase === 'ready')) {
        departSignal('kid', dur >= 1.2 && dur <= 3.2 ? 1 : 0.7);
      } else countToot();
      return;
    }
    if (dur < HOLD_TOOT) shortToot();
  };
  /* 押しているあいだ：0.42秒で汽笛が鳴りはじめ、長すぎるとかすれる */
  function updatePress(rdt) {
    var P = G.press;
    if (G.hornH) { G.hornPuffT -= rdt; if (G.hornPuffT <= 0) { G.hornPuffT = 0.6; FX.hornPuff(); } }
    if (!P) return;
    var dur = G.t - P.t0;
    if (!P.horn && !P.spt && dur > HOLD_TOOT) {
      if (G.hornCD > 0) { P.spt = true; cough(); return; }
      P.horn = true; hornStartNow('kid');
    }
    if (P.horn && dur > HOLD_SPUTTER) {
      /* かすれて「ぷすぷす」、煙の輪 */
      if (G.hornH) { G.hornH.sputter(); G.hornH = null; }
      P.horn = false; P.spt = true; G.hornCD = 4.5;
      FX.smokeRing(); outcome('sputter'); log('sputter');
    }
  }
  G.pressInfo = function () { return G.press ? { x: G.press.x, y: G.press.y, d: G.t - G.press.t0, spt: G.press.spt } : null; };

  function backToLoad() {
    if (G.phase === 'ready' && CA.waiting() > 0 && RP.tight('stern') > 0 && G.lat < 1.5 && !G.pending) {
      CA.lowerRamp(); G.phase = 'load'; G.pt = FIRST_CALL; G.vehIdle = 0; log('ramp-down');
      return true;
    }
    return false;
  }
  function hullTap(a) {
    var quay = G.phase === 'load' || G.phase === 'ready';
    if (quay) {
      if (a > SH.DECK.a1 + 5) { ropeTap('bow'); return; }
      if (a < SH.DECK.a0 - 4) { ropeTap('stern'); return; }
      var r = CA.tapHull(a, G.t);
      if (r === 'rampUp') { if (backToLoad()) r = CA.tapHull(a, G.t); }
      log('tap-hull:' + r);
      if (r === 'call') { G.callT = 0; G.vehIdle = 0; }
      if (r === 'unload') G.vehIdle = 0;
      if (r === 'none' || r === 'full' || r === 'rampUp') ballast(a, false);
      return;
    }
    if (G.phase === 'fadeout') return;
    ballast(a, false);
  }
  function ropeTap(side) {
    var quay = G.phase === 'load' || G.phase === 'ready';
    if (quay || G.phase === 'unberth') {
      if (RP.tight(side) > 0) {
        RP.releaseNext(side); G.kidRopeT = G.t; G.ropeOrder.push(side); log('rope-kid-' + side);
        return;
      }
      if (quay && RP.stowed(side) > 0 && !G.pending) { RP.attachNext(side); G.kidRopeT = G.t; log('rope-attach-' + side); return; }
    }
    shortToot();
  }

  /* ---------- 合図（文字なし）：次にさわるとよい所に、やわらかい光の輪 ---------- */
  var HP = {};
  function hintPos(o) {
    var ph = G.phase;
    if (ph === 'load' || ph === 'ready') {
      var st = CA.stalled();
      if (st) return CA.screenPos(st, o);
      if (G.tiltOn) { var hv = CA.heavySideCars(SH.pitch < 0); if (hv.length) return CA.screenPos(hv[0], o); }
      if (ph === 'load') {
        for (var i = 0; i < CA.list.length; i++) if (CA.list[i].st === 'q') { CA.screenPos(CA.list[i], o); if (o.x > 0 && o.x < V.W) return o; }
        return null;
      }
      if (RP.tight('bow')) return RP.screenOf('bow', o);
      if (RP.tight('stern')) return RP.screenOf('stern', o);
      SH.local(-16, 0, 30, o); cam.proj(o.x, o.y, o.z, o); o.long = true; return o;
    }
    if (ph === 'unberth' && G.pulled) return RP.screenOf(RP.tight('bow') ? 'bow' : 'stern', o);
    if ((ph === 'depart' || ph === 'after') && G.tiltOn) { SH.proj(SH.pitch < 0 ? 40 : -70, SH.visSide() * 13.5, 4, o); return o; }
    return null;
  }
  G.drawHint = function (ctx) {
    /* 長押しの輪：押した所で輪がのびる（1秒でひとまわり＝出港の汽笛） */
    var pi = G.pressInfo();
    if (pi && !pi.spt && pi.d > 0.12) {
      var k1 = Math.min(1, pi.d / HOLD_DEPART), k2 = U.clamp((pi.d - HOLD_DEPART) / (HOLD_SPUTTER - HOLD_DEPART), 0, 1);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(pi.x, pi.y, 46, 0, U.TAU); ctx.stroke();
      ctx.strokeStyle = k1 >= 1 ? 'rgba(255,230,120,0.95)' : 'rgba(255,255,255,0.95)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(pi.x, pi.y, 46, -Math.PI / 2, -Math.PI / 2 + U.TAU * k1); ctx.stroke();
      if (k2 > 0) {
        ctx.strokeStyle = 'rgba(255,150,80,' + (0.5 + 0.4 * k2).toFixed(2) + ')'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(pi.x, pi.y, 58, -Math.PI / 2, -Math.PI / 2 + U.TAU * k2); ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
    if (G.hint <= 0) return;
    HP.long = false;
    if (!hintPos(HP)) return;
    var a = Math.min(1, G.hint / 1.2), sp = HP.long ? 0.32 : 0.55;
    for (var i = 0; i < 2; i++) {
      var ph = ((G.hint * sp + i * 0.5) % 1);
      var r = (HP.long ? 40 : 26) + ph * (HP.long ? 130 : 70);
      ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.75 * (1 - ph)).toFixed(3) + ')';
      ctx.lineWidth = 5 * (1 - ph) + 1.5;
      ctx.beginPath(); ctx.arc(HP.x, HP.y, r, 0, U.TAU); ctx.stroke();
    }
  };
})(window);
