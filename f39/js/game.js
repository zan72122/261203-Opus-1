/* ロープウェイ — 進み方（場面・ゴンドラの動き・カメラ）
   wait  : ふもとの駅にとまっている（さわる or 8秒で出発）
   up    : のぼり（赤いゴンドラにカメラが並んで飛ぶ。途中で青いゴンドラとすれちがう）
   arrive: 山頂駅に着く → カメラがふり返って雲の上の景色
   view  : 景色。だんだん夕方に
   down  : 夕日にむかって ふもとへ下っていく（うしろ上から追いかける）
   dusk  : 雲海にしずみ、雲をぬけると たそがれのふもと（町の灯り）。駅へ帰る
   home  : ふもとの駅に着く → 朝にもどる */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, R = RW.rope, S = RW.sky;
  var G = RW.game = {
    t: 0, phase: 'wait', pt: 0, k: 0,
    cabA: null, cabB: null,
    sA: 0, vA: 0, dir: 1,
    hint: 0, taps: 0, autoT: 8,
    cam: { x: 0, y: 0, z: 0, yaw: 0, zoom: 1, oyK: 0.4 },
    camV: null, fade: 0, events: []
  };
  var TOWER_S = 0;

  function makeCab(z, col, seed) {
    var r = U.rng(seed), people = [];
    for (var j = 0; j < 9; j++) people.push({ u: -4.0 + j * 1.0 + r.range(-0.2, 0.2), w: r() < 0.5 ? -1.25 : 1.25, h: r.range(1.38, 1.66), s: r.range(0.8, 1.15), wave: 0, wt: r() * 10, jump: 0 });
    return { s: 0, z: z, col: col, phi: 0, dphi: 0, roll: 0, droll: 0, people: people, vis: 1, v: 0 };
  }

  G.init = function () {
    G.cabA = makeCab(-W.GAUGE, [200, 32, 38], 11);
    G.cabB = makeCab(W.GAUGE, [24, 78, 168], 12);
    /* 鉄塔の位置（道のり） */
    for (var s = 0; s < R.L; s += 1) if (R.xAt(s) >= W.TOWER.x) { TOWER_S = s; break; }
    G.reset();
  };
  G.reset = function () {
    G.phase = 'wait'; G.pt = 0; G.k = 0; G.sA = 0; G.vA = 0; G.dir = 1; G.hint = 0;
    G.cabA.s = 0; G.cabB.s = R.L; G.cabA.phi = G.cabB.phi = 0; G.cabA.dphi = G.cabB.dphi = 0;
    setCam(G.cam, camWait(0), true);
    G.camV = null;
  };
  G.emit = function (name, a) { G.events.push({ n: name, a: a }); };

  /* ---------- 速さ ---------- */
  var VMAX = 64, ACC = 6.5, DEC = 5.2, VTOWER = 30, VDOCK = 1.4;
  function targetV(s, L) {
    var v = VMAX;
    var dT = Math.abs(s - TOWER_S);
    if (dT < 120) v = Math.min(v, VTOWER + (VMAX - VTOWER) * U.sstep(30, 120, dT));
    var rem = L - s;
    v = Math.min(v, Math.sqrt(2 * DEC * Math.max(0, rem - 3)) + VDOCK);
    return v;
  }
  /* 進める：sA は のぼりで 0→L、くだりで L→0 */
  function move(dt) {
    var L = R.L, along = G.dir > 0 ? G.sA : L - G.sA;
    var vt = targetV(along, L);
    /* くだりの鉄塔は反対側 */
    if (G.dir < 0) {
      var dT = Math.abs(G.sA - TOWER_S);
      if (dT < 120) vt = Math.min(vt, VTOWER + (VMAX - VTOWER) * U.sstep(30, 120, dT));
    }
    var v = G.vA, a = vt > v ? Math.min(ACC, (vt - v) / dt) : Math.max(-DEC * 1.6, (vt - v) / dt);
    v += a * dt;
    G.vA = v;
    G.acc = a * G.dir;
    G.sA += v * dt * G.dir;
    var done = false;
    if (G.sA >= L) { G.sA = L; done = true; }
    if (G.sA <= 0) { G.sA = 0; done = true; }
    G.cabA.s = G.sA; G.cabB.s = L - G.sA;
    return done;
  }

  /* ゴンドラのゆれ（ふりこ） */
  function swing(cab, accX, dt, slope) {
    var Lh = 6.2, gr = 9.8;
    /* 時間をちぢめて走っているので、加速の効き目は実物ていどに弱める */
    var a = -(gr / Lh) * Math.sin(cab.phi) - (accX * 0.09 / Lh) * Math.cos(cab.phi) - 0.5 * cab.dphi;
    cab.dphi += a * dt; cab.phi += cab.dphi * dt;
    cab.phi = U.clamp(cab.phi, -0.14, 0.14);
    /* 横風のゆれ（ごく小さく） */
    var ra = -(gr / Lh) * cab.roll - 0.6 * cab.droll + 0.012 * Math.sin(G.t * 0.7 + cab.z) * (cab === G.cabA ? 1 : 0.8);
    cab.droll += ra * dt; cab.roll += cab.droll * dt;
  }
  var lastXA = 0, lastXB = 0;

  /* ---------- カメラの場所 ---------- */
  function setCam(c, t, snap) {
    c.x = t.x; c.y = t.y; c.z = t.z; c.yaw = t.yaw; c.zoom = t.zoom; c.oyK = t.oyK;
  }
  /* 駅でまっているとき：駅の南西の空から。駅・ゴンドラ・谷・鉄塔の丘が一度に見える */
  function camWait(tt) {
    /* 止めておく（止まっている間は細かく描き直されて くっきりする） */
    return { x: -60, y: 45, z: -75, yaw: 56 * U.DEG, zoom: 1.0, oyK: 0.40 };
  }
  /* のぼり：ゴンドラの左うしろ・少し上 */
  function camFollow(p, prog) {
    var dz = -58 - 14 * U.sstep(0.1, 0.5, prog);
    var dy = 16 + 20 * U.sstep(0.05, 0.4, prog) - 8 * U.sstep(0.8, 1, prog);
    return { x: p.x - 26 + 10 * U.sstep(0.7, 1, prog), y: p.y - 7 + dy, z: -W.GAUGE + dz, yaw: (14 - 6 * U.sstep(0.6, 1, prog)) * U.DEG, zoom: 1.0, oyK: 0.22 + 0.06 * U.sstep(0.85, 1, prog) };
  }
  /* 山頂駅の前の空から：北の雲海と山なみを見わたし、ゆっくり西（夕日の方）へ */
  function camView(tt) {
    var pan = U.easeInOut(U.sat(tt / 20));
    return { x: 1452 - 10 * pan, y: W.SUMMIT.y + 48, z: -96 + 20 * pan, yaw: (-6 - 52 * pan) * U.DEG, zoom: 1.0, oyK: 0.36 };
  }
  /* くだり：ゴンドラのうしろ上から、夕日にむかって下っていくのを追う。雲の上でとまって見送る */
  function camDown(p) {
    var x = Math.max(1105, Math.min(1446, p.x + 58));
    var y = Math.max(W.CLOUD_TOP + 78, Math.min(W.SUMMIT.y + 40, p.y + 24));
    return { x: x, y: y, z: -40, yaw: -74 * U.DEG, zoom: 1.0, oyK: 0.3 };
  }
  /* 帰り道（雲の下）：ゴンドラの右うしろから、ふもとの駅へ向かうのを追う */
  function camHome(p) {
    return { x: Math.max(66, p.x + 44), y: Math.max(34, p.y + 13), z: -66, yaw: -50 * U.DEG, zoom: 1.0, oyK: 0.38 };
  }
  function blendCam(a, b, t) {
    return { x: U.lerp(a.x, b.x, t), y: U.lerp(a.y, b.y, t), z: U.lerp(a.z, b.z, t), yaw: U.lerp(a.yaw, b.yaw, t), zoom: U.lerp(a.zoom, b.zoom, t), oyK: U.lerp(a.oyK, b.oyK, t) };
  }

  /* ---------- 入力 ---------- */
  G.tap = function (x, y) {
    G.taps++;
    if (G.phase === 'wait' && G.t > 0.6) { depart(1); return; }
    if (G.phase === 'view' && G.pt > 6) { G.k = Math.max(G.k, 0.7); depart(-1); return; }
    /* それ以外：乗っている人が手をふる */
    var cab = G.cabA;
    for (var i = 0; i < cab.people.length; i++) { var p = cab.people[i]; p.wave = 1; p.wt = 0; }
    G.emit('wave');
  };
  function depart(dir) {
    G.phase = dir > 0 ? 'up' : 'down'; G.pt = 0; G.dir = dir; G.vA = 0;
    G.camFrom = { x: G.cam.x, y: G.cam.y, z: G.cam.z, yaw: G.cam.yaw, zoom: G.cam.zoom, oyK: G.cam.oyK };
    G.emit('bell');
    G.emit('depart', dir);
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.pt += dt;
    var cam = G.cam, tgt;
    var pA = R.pose(G.cabA.s);
    switch (G.phase) {
      case 'wait':
        G.hint = U.sstep(2.5, 4, G.pt);
        tgt = camWait(G.pt);
        if (G.pt > G.autoT) depart(1);
        break;
      case 'up': {
        var doneU = move(dt);
        var prog = G.sA / R.L;
        var f = camFollow(R.pose(G.cabA.s), prog);
        var bl = U.smooth(G.pt / 7);
        tgt = blendCam(G.camFrom, f, bl);
        if (doneU) { G.phase = 'arrive'; G.pt = 0; G.emit('arrive'); G.camFrom = { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, zoom: cam.zoom, oyK: cam.oyK }; }
        G.hint = 0;
        break;
      }
      case 'arrive':
        tgt = blendCam(G.camFrom, camView(0), U.easeInOut(G.pt / 5));
        if (G.pt > 5) { G.phase = 'view'; G.pt = 0; }
        break;
      case 'view':
        tgt = camView(G.pt);
        /* だんだん夕方に */
        G.k = Math.min(0.84, G.k + dt / 28);
        if (G.pt > 24) depart(-1);
        G.hint = U.sstep(8, 10, G.pt) * 0.6;
        break;
      case 'down': {
        move(dt);
        /* 夕日が沈んでいく（雲に入るころに沈む） */
        G.k = Math.min(1.34, G.k + dt / 36);
        var cd = camDown(R.pose(G.cabA.s));
        tgt = G.pt < 6 ? blendCam(G.camFrom, cd, U.easeInOut(G.pt / 6)) : cd;
        /* 雲に入って見えなくなったら、たそがれへ */
        if (R.pose(G.cabA.s).y < W.CLOUD_TOP - 60) { G.phase = 'dusk'; G.pt = 0; G.camFrom = tgt; }
        G.hint = 0;
        break;
      }
      case 'dusk': {
        var doneD = move(dt);
        G.k = Math.min(1.5, G.k + dt / 40);
        /* カメラも雲の中へ。ぬけるとふもと */
        tgt = blendCam(G.camFrom, camHome(R.pose(G.cabA.s)), U.easeInOut(U.sat(G.pt / 6)));
        if (doneD) { G.phase = 'home'; G.pt = 0; G.emit('arrive'); G.camFrom = tgt; }
        break;
      }
      case 'home':
        tgt = G.camFrom;
        G.k = Math.min(1.55, G.k + dt / 40);
        if (G.pt > 1.5 && G.pt < 1.6) { var cb2 = G.cabA; for (var q = 0; q < cb2.people.length; q++) { cb2.people[q].wave = 1; cb2.people[q].wt = 0; } }
        if (G.pt > 5) G.fade = Math.min(1, (G.pt - 5) / 2.5);
        if (G.pt > 8) { G.reset(); G.t = 0; }
        break;
    }
    /* 朝の明るくなる途中で出発しても、暗いまま残らないように */
    if (G.phase !== 'home' && G.fade > 0) G.fade = Math.max(0, G.fade - dt / 1.5);
    if (G.camOverride) tgt = G.camOverride;   /* 確かめ用 */
    setCam(cam, tgt);
    /* ゆれ */
    var xA = R.xAt(G.cabA.s), xB = R.xAt(G.cabB.s);
    var vxA = (xA - lastXA) / Math.max(dt, 1e-3), vxB = (xB - lastXB) / Math.max(dt, 1e-3);
    var axA = (vxA - (G.vxA || 0)) / Math.max(dt, 1e-3), axB = (vxB - (G.vxB || 0)) / Math.max(dt, 1e-3);
    G.vxA = vxA; G.vxB = vxB;
    /* 鉄塔をこえる瞬間に少しゆれる */
    if ((lastXA - W.TOWER.x) * (xA - W.TOWER.x) < 0) { G.cabA.dphi += 0.05 * Math.sign(vxA); G.emit('tower', 'A'); }
    if ((lastXB - W.TOWER.x) * (xB - W.TOWER.x) < 0) { G.cabB.dphi += 0.05 * Math.sign(vxB); G.emit('tower', 'B'); }
    lastXA = xA; lastXB = xB;
    swing(G.cabA, U.clamp(axA, -8, 8), dt);
    swing(G.cabB, U.clamp(axB, -8, 8), dt);
    /* 手をふる */
    [G.cabA, G.cabB].forEach(function (cb) {
      for (var i = 0; i < cb.people.length; i++) { var p = cb.people[i]; if (p.wave > 0) { p.wt += dt; p.wave = Math.max(0, p.wave - dt / 3.5); } }
    });
    S.set(G.k);
  };
})(window);
