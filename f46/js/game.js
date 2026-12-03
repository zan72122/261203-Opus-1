/* 大型フェリーの出港 — 進み方（停泊 → 汽笛 → ロープ → 離岸 → 出港 → 夕日）・船の動き・カメラ */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam, DEG = U.DEG;
  var HB = FE.harbor, SH = FE.ship, RP = FE.ropes, WK = FE.wake, FX = FE.fx, GU = FE.gulls, A = FE.audio;

  var AUTO_HORN = 9;          /* さわらなくても汽笛が鳴る（秒） */
  var ROPE_GAP = 3.1;         /* ロープを自動ではずす間かく */
  var UNBERTH_T = 15;         /* 岸からはなれる時間 */
  var OFFSET = 30;            /* 岸からはなれる距離 */
  var AFTER_T = 58;           /* 余韻の長さ */

  var G = FE.game = {
    phase: 'moored', t: 0, pt: 0, roundT: 0, round: 0, fade: 1, ts: 1, S: 0,
    taps: 0, lastRope: -9, lastToot: -9, hornT: -9, engine: 0, churn: 0, hint: 0, simT: 0,
    lat: 0, dist: 0, events: []
  };
  function log(name) { G.events.push([name, +G.roundT.toFixed(2)]); }

  /* ---------- カメラ ---------- */
  var tgt = { yaw: 0, pitch: 0, F: 1200 }, F0 = 1200, D0 = 220;
  function shipSpanF(frac) {
    var bx = SH.x + Math.sin(SH.psi) * 96, bz = SH.z + Math.cos(SH.psi) * 96;
    var sx = SH.x - Math.sin(SH.psi) * 96, sz = SH.z - Math.cos(SH.psi) * 96;
    var a1 = Math.atan2(bx, bz), a2 = Math.atan2(sx, sz), span = Math.abs(U.adiff(a1, a2));
    return { F: frac * V.W / (2 * Math.tan(Math.max(0.02, span) / 2)), mid: a2 + U.adiff(a1, a2) * 0.5 };
  }
  function pitchFor(hyFrac, F) { return Math.atan((hyFrac * V.H - V.H * 0.5) / F); }
  function camTarget() {
    var por = V.portrait, d = Math.hypot(SH.x, SH.z);
    if (G.phase === 'moored' || G.phase === 'horn' || G.phase === 'lines' || G.phase === 'fadeout' && G.prevAfter === false) {
      var o = shipSpanF(por ? 0.92 : 0.8);
      F0 = Math.min(o.F, V.H * 2.2); D0 = d;
      tgt.F = F0; tgt.yaw = o.mid; tgt.pitch = pitchFor(por ? 0.5 : 0.56, tgt.F);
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
    if (G.phase === 'after' || G.phase === 'fadeout') {
      /* 夕日・船・港の明かり（右の岸）が入る広さ */
      var Fa = 0.5 * V.W / Math.tan((por ? 11.5 : 13.5) * DEG);
      var ka = U.smooth(0, 10, G.phase === 'after' ? G.pt : 99);
      tgt.F = Math.exp(U.lerp(Math.log(Ft), Math.log(Fa), ka));
      tgt.yaw = U.lerp(tgt.yaw, az0 * 0.72 + (-68 * DEG) * 0.28 - Math.atan((0.46 - 0.5) * V.W / tgt.F), ka);
    }
    tgt.pitch = pitchFor(por ? 0.55 : (G.phase === 'after' || G.phase === 'fadeout' ? 0.63 : 0.54), tgt.F);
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
  G.newRound = function (round) {
    G.round = round; G.phase = 'moored'; G.pt = 0; G.roundT = 0; G.ts = 1; G.S = 0; G.taps = 0;
    G.lastRope = -9; G.hornT = -9; G.engine = 0; G.churn = 0; G.lat = 0; G.dist = 0; G.prevAfter = false;
    SH.x = HB.C0[0]; SH.z = HB.C0[1]; SH.psi = HB.PSI0; SH.v = 0; SH.stripe = round % 3; SH.lightsOn = 0;
    RP.reset(); RP.waveAll = false; WK.reset(); FX.reset(); GU.reset();
    FX.smokeRate = 1.6; FX.dark = 0;
    FE.sky.setS(0);
    G.events.length = 0; log('round' + round);
  };
  G.init = function () { G.newRound(0); G.camSnap(); G.fade = 1; };

  function startHorn() {
    G.phase = 'horn'; G.pt = 0; G.hornT = G.t;
    A.play('horn', 1); FX.hornPuff(); GU.scare();
    FX.dark = 1; FX.smokeRate = 9;
    log('horn');
  }
  function toot() {
    if (G.t - G.lastToot < 1.3 || G.t - G.hornT < 3.8) return;
    G.lastToot = G.t;
    A.play('toot', Math.hypot(SH.x, SH.z)); FX.hornPuff();
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (rdt) {
    G.t += rdt; G.pt += rdt; G.roundT += rdt;
    /* 夕方へのタイムラプス中は、船・波・鳥の時間だけ早く進む */
    var dt = rdt * G.ts;
    G.simT += dt;
    if (G.fade > 0 && G.phase !== 'fadeout') G.fade = Math.max(0, G.fade - rdt / 1.4);

    switch (G.phase) {
      case 'moored':
        if (G.pt > AUTO_HORN) startHorn();
        break;
      case 'horn':
        if (G.pt > 3.6) { G.phase = 'lines'; G.pt = 0; G.lastRope = -9; log('lines'); }
        break;
      case 'lines':
        if (RP.remaining() > 0) {
          var auto = G.lastRope < 0 ? 0.8 : ROPE_GAP;
          if (G.pt - Math.max(0, G.lastRope) > auto && (G.lastRope >= 0 || G.pt > 0.8)) releaseRope();
        } else if (RP.allClear()) {
          G.phase = 'unberth'; G.pt = 0; RP.waveAll = true; log('unberth');
          A.play('toot', Math.hypot(SH.x, SH.z));
        }
        break;
      case 'unberth':
        if (G.pt > UNBERTH_T) { G.phase = 'depart'; G.pt = 0; GU.follow(); log('depart'); }
        break;
      case 'depart':
        if (G.pt > 40) { G.phase = 'after'; G.pt = 0; log('after'); }
        break;
      case 'after':
        if (G.pt > AFTER_T) { G.phase = 'fadeout'; G.pt = 0; G.prevAfter = true; log('fadeout'); }
        break;
      case 'fadeout':
        G.fade = Math.min(1, G.pt / 2.5);
        if (G.pt > 3) { G.newRound(G.round + 1); G.camSnap(); }
        break;
    }
    timeAndLight(rdt);
    moveShip(dt);
    G.hint = G.phase === 'moored' && G.pt > 3.2 ? G.hint + rdt : 0;

    RP.update(dt); WK.update(dt, G.churn); FX.update(dt); GU.update(dt);
    FE.water.update(dt); FE.sky.update(rdt);
    SH.radar += dt * 2.4;
    FX.dark = Math.max(0, FX.dark - rdt * 0.25);
    if (FX.dark <= 0 && G.phase !== 'depart') FX.smokeRate = U.damp(FX.smokeRate, G.phase === 'moored' ? 1.6 : 3.5, 0.5, rdt);
    updateCam(rdt);
    A.update({ engine: G.engine, churn: G.churn, calm: 1 - G.engine * 0.5, dusk: FE.sky.env.dusk, S: G.S, dist: Math.hypot(SH.x, SH.z) }, rdt);
  };

  function releaseRope() {
    var r = RP.releaseNext();
    if (r) { G.lastRope = G.pt; log('rope'); }
    return r;
  }

  function timeAndLight(rdt) {
    var ts = 1;
    if (G.phase === 'depart') {
      var p = G.pt;
      ts = 1 + 4 * U.smooth(9, 15, p) * (1 - U.smooth(31, 38, p));
      G.S = 1.0 * U.smooth(11, 36, p);
    } else if (G.phase === 'after' || G.phase === 'fadeout') {
      G.S = 1.0 + 0.16 * U.smooth(0, AFTER_T, G.phase === 'after' ? G.pt : AFTER_T);
    } else G.S = 0;
    G.ts = ts;
    FE.sky.setS(G.S);
    SH.lightsOn = U.smooth(0.8, 1.02, G.S);
  }

  /* 船の動き */
  var PREV = { x: 0, z: 0 };
  function moveShip(dt) {
    var fx = Math.sin(SH.psi), fz = Math.cos(SH.psi), sx = fz, sz = -fx;
    PREV.x = SH.x; PREV.z = SH.z;
    var p = G.pt, vt = 0, wl = 0, rr = 0;
    G.engine = U.damp(G.engine, 0, 0.3, dt);
    switch (G.phase) {
      case 'horn': case 'lines':
        G.engine = Math.max(G.engine, 0.35); G.churn = U.damp(G.churn, 0.15, 1, dt);
        break;
      case 'unberth': {
        /* 横へ（左舷側＝見る人の方へ）ゆっくり。船首と船尾の水がわきたつ */
        var k = p / UNBERTH_T;
        var lat = OFFSET * U.ease(k);
        wl = (lat - G.lat) / Math.max(1e-4, dt); G.lat = lat;
        vt = 0.9 * U.smooth(0.65, 1, k);
        G.engine = Math.max(G.engine, 0.55); G.churn = 0.75 * Math.sin(Math.min(1, k * 1.4) * Math.PI) + 0.25;
        if (Math.random() < dt * 9) {
          var q = {};
          SH.local(U.rand(-92, -80), -14 * U.rand(0.4, 1.2), 0, q); WK.boil(q.x, q.z, U.rand(6, 11), U.rand(5, 9), 0.7);
          SH.local(U.rand(70, 82), -14 * U.rand(0.8, 1.3), 0, q); WK.boil(q.x, q.z, U.rand(4, 8), U.rand(4, 7), 0.6);
        }
        break;
      }
      case 'depart': case 'after': case 'fadeout': {
        var tt = G.phase === 'depart' ? p : 40 + p;
        vt = U.lerp(1.2, 9.5, U.smooth(0, 50, G.simDepart || 0));
        G.simDepart = (G.simDepart || 0) + dt;
        G.engine = Math.max(G.engine, G.phase === 'depart' ? 0.9 - 0.3 * U.smooth(20, 40, p) : 0.5 - 0.3 * U.smooth(0, 30, p));
        G.churn = U.damp(G.churn, G.phase === 'depart' ? 1 : 0.6, 0.6, dt);
        FX.smokeRate = G.phase === 'depart' ? 6 : 3;
        /* 進路：まず西南西へ、それから右へ回って港の口（西）へ */
        var target = G.dist > 300 ? -68 * DEG : SH.psi;
        var dpsi = U.adiff(target, SH.psi), rmax = 0.95 * DEG * Math.min(1, SH.v / 5);
        rr = U.clamp(dpsi * 0.4, -rmax, rmax);
        if (Math.random() < dt * 6 && SH.v < 7) { var q2 = {}; SH.local(-92 - Math.random() * 6, U.rand(-6, 6), 0, q2); WK.boil(q2.x, q2.z, U.rand(7, 12), U.rand(6, 10), 0.8); }
        break;
      }
    }
    if (G.phase === 'moored' || G.phase === 'horn' || G.phase === 'lines') { SH.v = 0; G.simDepart = 0; }
    else SH.v = U.damp(SH.v, vt, 0.35, dt);
    SH.psi += rr * dt;
    /* 横の動きは左舷へ（-右舷） */
    SH.x += (fx * SH.v - sx * wl) * dt; SH.z += (fz * SH.v - sz * wl) * dt;
    G.dist += SH.v * dt;
    /* ほんの少しのゆれ（回るときは外へかたむく） */
    SH.roll = 0.0025 * Math.sin(G.simT * 0.55) + rr * 2.2;
    SH.heave = 0.06 * Math.sin(G.simT * 0.8);
  }

  /* ---------- さわったとき ---------- */
  var W = {};
  G.tap = function (x, y) {
    G.taps++;
    var bb = SH.bbox(), onShip = x > bb.x0 - 30 && x < bb.x1 + 30 && y > bb.y0 - 40 && y < bb.y1 + 30;
    switch (G.phase) {
      case 'moored':
        startHorn(); return;
      case 'horn': return;
      case 'lines':
        if (RP.remaining() > 0 && G.pt - Math.max(0, G.lastRope) > 0.8 && G.pt > 0.3) { releaseRope(); return; }
        if (onShip) toot();
        return;
      case 'fadeout': return;
    }
    if (GU.tapAt(x, y)) { A.play('gull'); return; }
    if (onShip) { toot(); return; }
    if (cam.screenToWater(x, y, W) && Math.hypot(W.x, W.z) < 3000) {
      FX.ripple(W.x, W.z, 1.2); FX.ripple(W.x, W.z, 0.7, 0.35); A.play('plop', Math.hypot(W.x, W.z));
    } else toot();
  };

  /* ---------- さわる合図（文字なし）：船のまわりにやわらかい光の輪 ---------- */
  var HP = {};
  G.drawHint = function (ctx) {
    if (G.hint <= 0) return;
    SH.local(-16, 0, 30, HP); cam.proj(HP.x, HP.y, HP.z, HP);
    var a = Math.min(1, G.hint / 1.2);
    for (var i = 0; i < 2; i++) {
      var ph = ((G.hint * 0.55 + i * 0.5) % 1);
      var r = 30 + ph * 120;
      ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.75 * (1 - ph)).toFixed(3) + ')';
      ctx.lineWidth = 5 * (1 - ph) + 1.5;
      ctx.beginPath(); ctx.arc(HP.x, HP.y, r, 0, U.TAU); ctx.stroke();
    }
  };
})(window);
