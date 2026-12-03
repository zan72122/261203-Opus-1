/* モノレール — 遊びの進行
   駅：ドアをしめる → すすむ（ドアが開いたままだと安全装置で止まる）。連結（＋−）と色の塗りかえ。
   運転：すすむ（ノッチ）・ブレーキ（長押しで強く）・警笛（連打でメロディ、長押しで長く）。
   カーブ：短い列車は速すぎると傾いて止まる。長い列車はカーブで遅くなり、全力だとモーターが熱くなって煙が出る。
   駅：ぴったり止めると大成功。行きすぎたらバック。止まらずに通過すると、待つ人がふえて、夜の周へ → 朝の駅へ。
   イタズラ：通過・色の並び（虹・おそろい・カラフル）・海の上で止める（カモメがとまる）・警笛のメロディ。
   旅の結果はスタンプ帳に保存（localStorage）。さわらなければ、元の通りに自動で1周する。 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam, R = MR.route, TR = MR.train, TK = MR.track;
  var G = MR.game = {};
  function AU() { return MR.audio; }
  function FX() { return MR.fx; }

  var STOP_OFF = 34;          /* 止まる位置：先頭が駅の中心からこれだけ先 */
  var VMAX = [0, 8, 13, 18, 23];
  var ACCN = [0, 0.55, 0.7, 0.85, 1.0];
  var BRK = [0, 0.75, 1.4, 2.5];
  var VC = [0, 0, 20, 20, 19, 15, 11, 8, 6];   /* 両数ごとの、カーブで出せる速さ */
  var SEA0 = 380, SEA1 = 1400;                 /* 1周のうち海の上（距離） */
  var SEA_REST = 760;                          /* 自動で海の上に一休みする場所（出発からの距離） */

  /* ---------- スタンプ（保存） ---------- */
  G.STAMPS = ['perfect', 'ok', 'meh', 'back', 'safety', 'doorfix', 'bounce', 'lean', 'heat', 'lurch',
    'long', 'pass', 'allnight', 'rainbow', 'copy', 'colorful', 'gulls', 'gullride', 'melody', 'hanabi'];
  var KEY = 'f51-monorail-v1';
  var SV = G.save = { st: {}, n: 4, c: [0, 0, 0, 0, 0, 0, 0, 0], trips: 0 };
  (function load() {
    if (MR.param('fresh', '')) return;
    try {
      var j = JSON.parse(g.localStorage.getItem(KEY) || 'null');
      if (!j || typeof j !== 'object') return;
      if (j.st && typeof j.st === 'object') for (var k in j.st) if (G.STAMPS.indexOf(k) >= 0) SV.st[k] = Math.max(0, j.st[k] | 0);
      if (j.n >= TR.MINC && j.n <= TR.MAXC) SV.n = j.n | 0;
      if (j.c && j.c.length) for (var i = 0; i < 8; i++) SV.c[i] = U.clamp(j.c[i] | 0, 0, TR.NPAL - 1);
      SV.trips = Math.max(0, j.trips | 0);
    } catch (e) { /* 保存できなくても遊べる */ }
  })();
  function persist() { try { g.localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { } }
  G.persist = persist;
  G.stamp = function (id) {
    if (!G.trip || G.trip.got[id]) return;
    G.trip.got[id] = 1;
    var first = !SV.st[id];
    SV.st[id] = (SV.st[id] || 0) + 1; persist();
    G.log.push(id);
    if (MR.ui) MR.ui.popStamp(id, first);
    AU().stamp(first);
  };
  G.log = [];

  /* ---------- カーブの強さ（0..1）の表 ---------- */
  var KC = null;
  function buildCurve() {
    var n = Math.ceil(R.LS) + 2, mx = 0, i;
    KC = new Float32Array(n); G.KS = new Int8Array(n);
    for (i = 0; i < n; i++) {
      var x = R.xOfS(i), d1 = R.dzAt(x), d2 = R.dzAt(x + 0.5) - R.dzAt(x - 0.5);
      var k = Math.abs(d2) / Math.pow(1 + d1 * d1, 1.5);
      KC[i] = k; G.KS[i] = d2 > 0 ? 1 : -1; if (k > mx) mx = k;
    }
    for (i = 0; i < n; i++) KC[i] /= mx;
  }
  function curveAt(s) { return KC[Math.floor(U.mod(s, R.LS))] || 0; }
  function curveSign(s) { return G.KS[Math.floor(U.mod(s, R.LS))] || 1; }
  G.curveAt = function (s) { return curveAt(s); };
  function stopS(k) { return R.ST_S + STOP_OFF + k * R.LS; }
  G.stopS = stopS;

  /* ---------- 時間帯：旅の距離で（昼の周 → 夜の周 → 朝の周 …） ---------- */
  var SK0 = [[0, 0], [430, 0.03], [700, 0.3], [1000, 0.78], [1180, 1.0], [1380, 1.28], [1560, 1.58], [1720, 1.74], [1722, 1.745]];
  var SKN = [[0, 1.745], [260, 1.9], [1000, 1.93], [1240, 1.6], [1440, 1.15], [1620, 0.75], [1722, 0.42]];
  var SKM = [[0, 0.42], [260, 0.08], [430, 0.03], [700, 0.3], [1000, 0.78], [1180, 1.0], [1380, 1.28], [1560, 1.58], [1720, 1.74], [1722, 1.745]];
  function timeOf(D) {
    D = Math.max(0, D);
    var L = Math.floor(D / R.LS), u = D - L * R.LS;
    if (L % 2 === 1) return U.keyed(SKN, u, false);
    return U.keyed(L === 0 ? SK0 : SKM, u, false);
  }

  /* ---------- はじめ ---------- */
  G.init = function () {
    if (!KC) buildCurve();
    G.cycle = 0; G.k0 = 0;
    newTrip(0);
  };
  function newTrip(k0) {
    G.cycle++;
    G.k0 = k0; G.s0 = stopS(k0);
    G.t = 0; G.pt = 0; G.phase = 'play';
    var tr = G.tr = TR.make(-R.G, 1, SV.n, SV.c);
    tr.s = G.s0; tr.v = 0; tr.doors = 1; tr.lamp = 1; tr.cabin = 1;
    G.op = TR.make(R.G, -1, 4);
    G.gap = 760; G.meet = 0; G.meetLap = 0; G.copyDone = false;
    G.op.s = tr.s + G.gap; G.op.v = 17;
    G.D = 0; G.S = 0; G.u = 0; G.L = 0;
    G.doorT = 1; G.gate = 1; G.bounceT = 0;
    G.pow = 0; G.powT = 0; G.brk = 0; G.brkHold = 0; G.backing = 0; G.backLeft = 0; G.creep = false; G.creepTaps = 0;
    G.fault = null; G.ft = 0; G.knob = 0; G.knobAnim = 0; G.knobSpring = 0; G.goExtra = 0; G.knobDone = 0; G.answerT = 0; G.closeSnd = 0;
    G.heat = 0; G.over = 0; G.lean = 0; G.dragT = 0; G.drag = 0; G.curve = 0; G.vlim = 26; G.curveAhead = 0;
    G.auto = true; G.manual = false; G.idle = 0;
    G.autoClose = -1; G.autoGo = -1;
    /* さわらずに見ているときも、周ごとに少しちがう：2周目ごとに海の上で一休み（カモメがとまりに来る） */
    G.autoSea = G.cycle % 2 === 0 ? 1 : 0; G.seaWait = 0;
    G.tail = null;
    G.trip = { got: {}, passes: 0, faults: 0, hard: 0, grade: null, adjusted: false, opened: {}, graded: {}, reacted: {}, passed: {} };
    G.trip.opened[k0] = 1; G.trip.graded[k0] = 1;
    G.wasStopped = true; G.midT = 0; G.stoppedAt = null;
    G.horn = { last: -9, seq: 0, held: 0, long: false };
    G.held = {};
    G.rings = []; G.flash = 0; G.shake = 0;
    G.fade = G.cycle > 1 ? 1 : 0;
    G.rain = 0; G.endT = 0; G.party = null;
    G.lbPassed = false; G.want = null;
    G.taps = 0;
    G.e = 0; G.stK = k0;
    G.crowdK = k0;
    G.people = TK.makePeople(6, 100 + G.cycle * 17);
    updateGates();
    /* 待っている人は扉の前に */
    var offs = doorXs();
    for (var i = 0; i < G.people.length; i++) {
      var p = G.people[i], door = offs[(i * 3 + 1) % offs.length];
      p.x = door + (i % 2 ? 1.2 : -1.3) + (Math.random() - 0.5) * 0.6; p.z = -5.4 - Math.random() * 1.6;
      p.tx = door; p.tz = -3.4; p.delay = 1.2 + i * 0.9 + Math.random() * 0.6; p.a = 1; p.state = 'wait'; p.sp = 1;
    }
    G.shots = null; setShot(shotStation, 0); G.want = 'station';
    if (MR.ui) MR.ui.reset();
  }

  /* 今の列車の扉の位置（駅の中心からの x）。ホームの中にある扉だけ */
  function doorXs(k) {
    var tr = G.tr, offs = TR.doorOffsets(tr), out = [];
    var front = (k === undefined ? 0 : tr.s - stopS(k)) + STOP_OFF;
    for (var i = 0; i < offs.length; i++) {
      var x = front - offs[i];
      if (Math.abs(x) < 35.5) out.push(x);
    }
    if (!out.length) out.push(front - 6);
    return out;
  }
  function updateGates() {
    var offs = TR.doorOffsets(G.tr), list = [];
    for (var i = 0; i < offs.length; i++) { var x = STOP_OFF - offs[i]; if (Math.abs(x) < 35.5) list.push(x); }
    TK.setGatesRel(list);
  }

  /* ---------- カメラのショット ---------- */
  var pc = {}, pf = {};
  function trainCenter() { return TR.center(G.tr, pc); }
  function sideYaw(p) { return -p.th; }
  function pose(x, y, z, yaw, pitch, fov) { return { x: x, y: y, z: z, yaw: yaw, pitch: pitch, fov: fov }; }

  /* 駅：ホームの先のななめ前から */
  function shotStation() {
    var X = R.near(R.ST_X, R.xOfS(G.tr.s));
    var night = G.S > 1.2;
    if (night) return pose(X + 53, 16.7, -10.5, -1.31, -0.03, 1.1);
    var push = U.easeInOut(U.clamp(G.t / 10, 0, 1));
    return pose(X + 64 - push * 4, 17.4 - push * 0.4, -23.5 + push * 1.2, -1.0, -0.045, 1.12);
  }
  function shotDepart() {
    var p = shotStation();
    R.at(G.tr.s - 8, -R.G, pc);
    var want = Math.atan2(pc.x - p.x, pc.z - p.z);
    p.yaw = p.yaw + U.wrapAng(want - p.yaw) * 0.75;
    return p;
  }
  function shotFollow() {
    var c = trainCenter(), nx = -c.sn, nz = c.c;
    var along = 3, lat = -43, y = R.BT + 8.5;
    return pose(c.x + c.c * along + nx * lat, y + Math.sin(G.t * 0.21) * 0.6, c.z + c.sn * along + nz * lat, sideYaw(c) + 0.2 + Math.sin(G.t * 0.13) * 0.02, -0.12, 1.1);
  }
  function shotSea() {
    var c = trainCenter(), nx = -c.sn, nz = c.c;
    var along = 16, lat = -82, y = R.WY + 9;
    return pose(c.x + c.c * along + nx * lat, y + Math.sin(G.t * 0.25) * 0.4, c.z + c.sn * along + nz * lat, sideYaw(c) + 0.27, 0.02, 1.15);
  }
  /* 近くから（海の上で止まったとき：カモメや煙が見えるように） */
  function shotNear() {
    var c = trainCenter(), nx = -c.sn, nz = c.c;
    var gl = G.tr.gulls.length > 0, along = 2, lat = -27 - G.tr.nc * 1.5, y = R.BT + (gl ? 7 : 4.5);
    return pose(c.x + c.c * along + nx * lat, y + Math.sin(G.t * 0.3) * 0.3, c.z + c.sn * along + nz * lat, sideYaw(c) + 0.06, gl ? -0.12 : -0.06, 1.05);
  }
  var LB = null;
  function shotLookBack() {
    if (!LB) {
      var s = G.tr.s + 230, p = R.at(s, -36, {});
      LB = { x: p.x, z: p.z, y: R.WY + 8 };
    }
    TR.center(G.tr, pc);
    R.at(G.tr.s - 6, -R.G, pf);
    var tx = U.lerp(pc.x, pf.x, 0.6), tz = U.lerp(pc.z, pf.z, 0.6);
    var yaw = Math.atan2(tx - LB.x, tz - LB.z);
    var dist = Math.sqrt((tx - LB.x) * (tx - LB.x) + (tz - LB.z) * (tz - LB.z));
    var pitch = Math.atan2(R.BT + 1.5 - LB.y, dist) * 0.8;
    var kb = U.clamp((dist - 50) / 110, 0, 1);
    yaw += U.clamp(U.wrapAng(MR.pal.sunAz - yaw), -0.5, 0.5) * 0.5 * kb * (G.S < 1.25 ? 1 : 0);
    return pose(LB.x, LB.y, LB.z, yaw, pitch, 1.1);
  }
  function shotDusk() {
    var c = trainCenter(), nx = -c.sn, nz = c.c;
    var along = -6, lat = -40, y = R.BT + 10;
    return pose(c.x + c.c * along + nx * lat, y, c.z + c.sn * along + nz * lat, sideYaw(c) + 0.12, -0.13, 1.12);
  }
  var SHOTS = { station: shotStation, depart: shotDepart, follow: shotFollow, sea: shotSea, look: shotLookBack, dusk: shotDusk, near: shotNear };
  var DUR = { station: 7, depart: 3, follow: 6.5, sea: 8, look: 5.5, dusk: 7, near: 3.5 };

  function evalShot(sh) {
    if (sh.fn) return sh.fn();
    var a = evalShot(sh.a), b = evalShot(sh.b), k = U.easeInOut(U.clamp((G.t - sh.t0) / sh.dur, 0, 1));
    if (k >= 1) return b;
    return pose(U.lerp(a.x, b.x, k), U.lerp(a.y, b.y, k), U.lerp(a.z, b.z, k), a.yaw + U.wrapAng(b.yaw - a.yaw) * k, U.lerp(a.pitch, b.pitch, k), U.lerp(a.fov, b.fov, k));
  }
  function setShot(fn, dur) {
    var nu = { fn: fn, name: fn.name };
    if (!G.shots || dur <= 0) { G.shots = nu; return; }
    var prev = G.shots;
    if (prev.b && G.t - prev.t0 >= prev.dur) prev = prev.b;
    /* まざりの途中なら、今の位置を始まりにする（入れ子が深くならないように） */
    if (prev.a && prev.a.a) { var now = evalShot(prev); prev = { fn: (function (p) { return function () { return p; }; })(now), name: 'frozen' }; }
    G.shots = { a: prev, b: nu, t0: G.t, dur: dur, name: fn.name };
  }
  function curName() { var s = G.shots; return s.fn ? s.name : s.b.name; }

  function director() {
    var tr = G.tr, u = G.u, e = G.e, want;
    var sea = u > SEA0 + 20 && u < SEA1 - 30;
    if (G.phase !== 'play') want = 'station';
    else if (Math.abs(tr.v) < 0.6 && e > -90 && e < 70) want = 'station';
    else if (sea && (G.fault === 'heat' || G.fault === 'estop' || (Math.abs(tr.v) < 0.6 && (tr.gulls.length || G.midT > 1.2)))) want = 'near';
    else if (u > R.LS - 150 || u < 1) want = 'station';
    else if (u < 48) want = 'depart';
    else if (u < 345) want = 'follow';
    else if (u < 860) want = 'sea';
    else if (u < 1330 && !G.lbPassed) want = 'look';
    else if (u < 1340) want = 'sea';
    else want = 'dusk';
    if (want === 'look' && G.want !== 'look' && G.want !== null) LB = null;
    if (want !== G.want) {
      G.want = want;
      setShot(SHOTS[want], DUR[want]);
    }
    if (want === 'look' && passed()) G.lbPassed = true;
  }
  function passed() {
    if (!LB) return false;
    R.at(G.tr.s - G.tr.len, 0, pf);
    return pf.x - LB.x > 25;
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.pt += dt; G.idle += dt;
    var tr = G.tr, i;
    if (G.fade > 0 && G.phase !== 'fade') G.fade = Math.max(0, G.fade - dt / 1.6);
    G.flash = Math.max(0, G.flash - dt * 1.5);
    G.shake = Math.max(0, G.shake - dt * 1.6);
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }

    if (G.phase === 'fade') {
      G.fade = U.smooth(G.pt / 2.2);
      if (G.pt > 2.4) { SV.trips++; persist(); newTrip(G.stK); return; }
    }

    holds(dt);
    G.post(dt);
    autoConductor(dt);
    drive(dt);
    station(dt);
    doorsAndGates(dt);
    people(dt);
    gullsUpd(dt);
    opposite(dt);
    look(dt);
    ending(dt);

    /* 時間帯 */
    G.D = tr.s - G.s0;
    G.L = Math.floor(Math.max(0, G.D) / R.LS); G.u = Math.max(0, G.D) - G.L * R.LS;
    if (G.phase === 'play') G.S = timeOf(G.D);
    else G.S = G.S > 1.2 ? Math.min(1.86, G.S + dt * 0.01) : Math.max(0.25, G.S - dt * 0.004);
    if (MR.sky) MR.sky.rainbow = G.rain;

    /* カメラ */
    director();
    var ps = evalShot(G.shots);
    var sw = 0.12 + 0.18 * Math.min(1, Math.abs(tr.v) / 15), sk = G.shake * G.shake;
    cam.set(ps.x + Math.sin(G.t * 0.71) * sw * 0.6 + Math.sin(G.t * 37) * sk * 0.25,
      ps.y + Math.sin(G.t * 0.93 + 1) * sw * 0.4 + Math.sin(G.t * 41 + 1) * sk * 0.2,
      ps.z + Math.sin(G.t * 0.53 + 2) * sw * 0.4,
      ps.yaw + Math.sin(G.t * 0.37) * 0.0025, ps.pitch + Math.sin(G.t * 0.43 + 1) * 0.002 + Math.sin(G.t * 33) * sk * 0.004, ps.fov);
    MR.setPal(G.S);
  };

  /* ---------- 長押し ---------- */
  function holds(dt) {
    var h = G.held;
    if (h.go !== undefined) {
      var before = h.go; h.go += dt;
      if (G.fault === 'safety' && before < 0.9 && h.go >= 0.9) slipDoor();
      else if (!G.fault && G.phase === 'play' && Math.floor(h.go / 0.55) > Math.floor(before / 0.55)) goNotch(true);
    }
    if (h.brake !== undefined) {
      h.brake += dt;
      if (!G.fault) { var b = Math.min(3, 1 + Math.floor(h.brake / 0.5)); if (b > G.brk) { G.brk = b; AU().notch(-b); } }
      G.brkHold = 0.35;
    } else if (G.brk > 0) {
      G.brkHold -= dt; if (G.brkHold <= 0) G.brk = 0;
    }
    if (h.horn !== undefined) {
      h.horn += dt;
      if (h.horn > 0.55 && !G.horn.long) { G.horn.long = true; AU().hornHold(true); longHorn(); }
      if (h.horn > 3.2 && G.horn.long) { G.horn.long = false; AU().hornHold(false); }
    }
    if (h.back !== undefined) { h.back += dt; G.backLeft = Math.max(G.backLeft, 0.4); }
    if (G.pow > 0) G.powT += dt; else G.powT = 0;
  }

  /* ---------- さわらないときの自動運転（元の流れ） ---------- */
  function autoConductor(dt) {
    var tr = G.tr;
    if (G.phase !== 'play') return;
    /* 駅にちゃんと止まったのに扉をあけなければ、しばらくして自動であける */
    if (G.aligned && G.stK !== G.k0 && !G.trip.opened[G.stK] && G.doorT < 0.5 && (G.auto ? G.pt > 1.6 : G.idle > 10)) {
      G.doorT = 1; AU().doorOpen(); arrive(G.stK); return;
    }
    if (!G.auto && G.idle > 25 && !G.fault && Math.abs(tr.v) < 0.05 && !G.tail) {
      /* しばらくさわらなければ、また自動で */
      G.auto = true; G.pow = 0; G.brk = 0;
      if (Math.abs(G.e) > 6 && G.doorT < 0.5) G.autoGo = 0;
    }
    if (G.fault && G.ft > 18 && G.idle > 12) autoRepair();
    if (!G.auto) return;
    /* 海の上の一休み：しばらく止まって、また出発 */
    if (G.autoSea === 1 && Math.abs(tr.v) < 0.05 && Math.abs(tr.s - G.s0 - SEA_REST) < 1.5) {
      G.seaWait += dt;
      if (G.seaWait > 10) { G.autoSea = 2; G.autoGo = 0; AU().chime(); }
    }
    var atSt = Math.abs(G.e) < 6 && Math.abs(tr.v) < 0.05;
    if (atSt && G.doorT > 0.5 && G.autoClose < 0 && !G.tail && !G.fault) {
      /* 駅：扉が開いていたら、しばらくして閉める（さわって遊んでいるあいだは待つ） */
      if (G.pt > 7.5 && G.idle > 7.5 && (G.stK === G.k0 || G.trip.opened[G.stK])) startClose(true);
    }
    if (atSt && G.doorT < 0.5 && G.autoClose < 0 && G.autoGo < 0 && G.stK === G.k0 && G.D < R.LS * 0.5 && G.idle > 3 && !G.fault && !G.tail) G.autoGo = 0;
    if (G.autoClose >= 0) {
      G.autoClose += dt;
      if (G.autoClose > 1.3 && G.doorT > 0.5) { G.doorT = 0; }
      if (G.autoClose > 3.8 && tr.doors < 0.02 && G.gate < 0.02) { G.autoClose = -1; G.autoGo = 0; }
    }
  }
  function startClose(auto) {
    if (G.autoClose >= 0) return;
    AU().chime(); AU().melody();
    G.closeSnd = 1.3;
    G.autoClose = 0;
    for (var i = 0; i < G.people.length; i++) if (G.people[i].state === 'wait') { G.people[i].delay = Math.min(G.people[i].delay, G.t); G.people[i].sp = 1.6; }
  }
  function autoAccel(dt) {
    var tr = G.tr, v = tr.v;
    var k = G.stK;
    /* 出発したばかりの駅、または通りすぎた駅なら、次の駅をめざす（着く直前に次へ切りかえない） */
    var past = tr.s - stopS(k);
    if ((k === G.k0 && G.D < R.LS * 0.5) || past > 2 || (past > -0.5 && G.autoGo < 2)) k++;
    var dist = stopS(k) - tr.s;
    if (G.autoSea === 1) { var ds = G.s0 + SEA_REST - tr.s; if (ds > -1) dist = Math.min(dist, ds); else G.autoSea = 0; }
    var u = G.u, lim = u < 400 ? 17 : u < 1390 ? 21 : 14;
    if (G.autoGo < 0 && v < 0.05) return 0;
    var vb = Math.sqrt(2 * 0.9 * Math.max(0, dist)) + 0.15;
    var target = Math.min(lim, G.vlim - 1, vb);
    if (dist < 0.05 && v < 0.6) { tr.s = tr.s + Math.max(0, dist); tr.v = 0; G.autoGo = -1; return null; }
    if (v < target) return 0.95 * U.clamp(0.35 + G.autoGo * 0.5, 0, 1);
    return -Math.min(1.0, (v - target) / dt);
  }

  /* ---------- 走る ---------- */
  function drive(dt) {
    var tr = G.tr, n = tr.nc, v = tr.v;
    var c = Math.max(curveAt(tr.s), curveAt(tr.s - tr.len * 0.5), curveAt(tr.s - tr.len));
    G.curve = c;
    var kc = U.sstep(0.3, 0.65, c);
    G.vlim = U.lerp(26, VC[n], kc);
    G.curveAhead = Math.max(curveAt(tr.s + 50), curveAt(tr.s + 110)) > 0.45 && kc < 0.5 ? 1 : 0;
    G.vlimAhead = U.lerp(26, VC[n], U.sstep(0.3, 0.65, Math.max(c, curveAt(tr.s + 50), curveAt(tr.s + 110))));
    var a = 0;
    if (G.autoGo >= 0) G.autoGo += dt;
    if (G.fault) {
      G.creep = false;
      a = v > 0 ? -(G.fault === 'heat' ? 1.6 : 3) : 0;
    } else if (G.backLeft > 0 || G.held.back !== undefined) {
      /* バック：ゆっくり。止まる位置まで戻ったら、そこでぴたっと止まる */
      var vt = -1.3;
      tr.v = Math.max(vt, v - 1.5 * dt);
      G.backLeft -= dt;
      tr.s += tr.v * dt;
      var eb = tr.s - stopS(G.stK);
      if (eb <= 0 && eb > -3) { tr.s = stopS(G.stK); tr.v = 0; G.backLeft = 0; delete G.held.back; AU().clunk(); return; }
      if (G.backLeft <= 0 && G.held.back === undefined) G.backLeft = 0;
      return;
    } else if (G.creep) {
      /* よせる：ゆっくり進んで、止まる位置でぴたっと */
      var dc = stopS(G.stK) - tr.s;
      if (dc < 0.05 && v < 0.6) { tr.s += Math.max(0, dc); tr.v = 0; G.creep = false; G.pow = 0; return; }
      var vc = Math.min(3.2, Math.sqrt(2 * 0.6 * Math.max(0, dc)) + 0.12);
      a = v < vc ? 0.6 : -Math.min(1.5, (v - vc) / dt);
    } else if (G.auto) {
      a = autoAccel(dt);
      if (a === null) { G.drag = 0; G.lean = U.approach(G.lean, 0, 4, dt); return; }  /* 駅の止まる位置にぴたり */
    } else if (G.brk > 0) {
      a = -BRK[G.brk];
      if (G.brk === 3 && v > 7 && !G.lurchOn) { G.lurchOn = true; tr.lurch = 1; G.trip.hard++; AU().oops(); G.stamp('lurch'); }
    } else if (G.pow > 0) {
      var vt2 = VMAX[G.pow], load = 1.15 - 0.06 * n;
      a = v < vt2 ? ACCN[G.pow] * load * U.clamp(0.35 + G.powT * 0.6, 0, 1) : -0.25;
    } else a = -0.12;
    if (G.brk < 3) G.lurchOn = false;
    if (v < 0 && G.backLeft <= 0) { tr.v = Math.min(0, v + 2 * dt); tr.s += tr.v * dt; return; }

    /* 長い列車：カーブで重くなる */
    G.drag = 0;
    if (n >= 5 && kc > 0.2 && v > G.vlim - 0.4) {
      G.drag = 1;
      if (v > G.vlim + 0.3) a = Math.min(a, -1.1); else a = Math.min(a, 0);
      G.dragT += dt; if (G.dragT > 2) G.stamp('long');
      if (n >= 6 && G.pow >= 3 && !G.fault && !G.auto) G.heat += dt * 0.045 * (G.pow - 2) * (n - 4.6);
    }
    if (!G.drag || G.pow < 3 || G.auto) G.heat = Math.max(0, G.heat - dt * (G.fault === 'heat' ? 0.03 : 0.06));
    if (G.heat >= 1 && !G.fault) overheat();
    /* 短い列車：カーブで速すぎると傾く → 安全装置 */
    var ov = v - G.vlim;
    if (n <= 4 && !G.fault && !G.auto) {
      if (ov > 2.5) G.over += dt; else G.over = Math.max(0, G.over - dt * 0.6);
      if (G.over > 1.1) estop();
    }
    var leanT = n <= 4 ? U.clamp(ov / 4, 0, 1.25) : 0;
    if (G.fault === 'estop') leanT = Math.max(0, G.lean - dt * 0.35);
    G.lean = U.approach(G.lean, leanT, 4, dt);
    tr.v = Math.max(0, v + a * dt);
    tr.s += tr.v * dt;
    if (G.fault && tr.v === 0 && v > 0) { tr.wob = Math.max(tr.wob, 0.03); G.shake = Math.max(G.shake, 0.4); AU().clunk(); }
  }

  /* ---------- 失敗 ---------- */
  function safetyStop() {
    var tr = G.tr;
    G.fault = 'safety'; G.ft = 0; G.knob = 0; G.goExtra = 0; G.trip.faults++;
    G.pow = 0; G.brk = 0;
    tr.v = 1.1; tr.wob = 0.045; tr.beacon = 1; G.shake = 0.7;
    AU().safety(); AU().clunk();
    puffAt(0, 6);
  }
  function slipDoor() {
    var tr = G.tr;
    if (tr.doorOff || G.fault !== 'safety') return;
    /* カメラにいちばん近い車両の扉がずれる */
    var best = 0, bd = 1e9, j = 0, o = {};
    for (var k = 0; k < tr.nc; k++) {
      if (!TR.carScreen(tr, k, o)) continue;
      var d = Math.abs(o.cx - cam.W * 0.5) + Math.abs(o.cy - cam.H * 0.5);
      if (d < bd) { bd = d; best = k; }
    }
    j = tr.cars[best].front ? 1 : 0;
    tr.doorOff = { k: best, j: j, a: 0, fix: 0, shake: 1 };
    tr.wob = 0.05; G.shake = 0.9;
    AU().boing(); AU().clunk();
  }
  function estop() {
    var tr = G.tr;
    G.fault = 'estop'; G.ft = 0; G.knob = 0; G.pow = 0; G.brk = 0; G.trip.faults++; G.over = 0;
    tr.beacon = 1;
    AU().squeal(1.4); AU().safety();
  }
  function overheat() {
    G.fault = 'heat'; G.ft = 0; G.pow = 0; G.brk = 0; G.heat = 1; G.trip.faults++;
    AU().overheat();
    for (var i = 0; i < 6; i++) puffAt(1 + (i % Math.max(1, G.tr.nc - 1)), 1, true);
  }
  var UP = {};
  function puffAt(k, n, dark) {
    var tr = G.tr; k = U.clamp(k, 0, tr.nc - 1);
    TR.underPoint(tr, k, UP);
    for (var i = 0; i < n; i++) FX().smoke(UP.x + (Math.random() - 0.5) * 6 * UP.fx, UP.y, UP.z + (Math.random() - 0.5) * 6 * UP.fz, dark ? 1 : 0);
  }
  function clearFault() {
    var f = G.fault, tr = G.tr;
    G.fault = null; G.knob = 0; G.heat = 0; G.over = 0;
    AU().ok();
    sparkleTrain(10);
    if (f === 'safety') G.stamp('safety');
    else if (f === 'estop') G.stamp('lean');
    else if (f === 'heat') G.stamp('heat');
    G.flash = 0.6;
  }
  function autoRepair() {
    var tr = G.tr;
    if (Math.abs(tr.v) > 0.05) return;
    tr.doorOff = null;
    if (G.fault === 'safety') { G.doorT = 0; if (tr.doors > 0.02 || G.gate > 0.02) return; }
    G.fault = null; G.knob = 0; G.heat = 0; G.over = 0;
    AU().ok(); sparkleTrain(6);
  }
  var CC = {};
  function sparkleTrain(n) {
    var tr = G.tr;
    for (var i = 0; i < n; i++) {
      var k = (Math.random() * tr.nc) | 0;
      TR.roofPoint(tr, k, Math.random() * tr.cars[k].lb, CC);
      FX().spark(CC.x, CC.y - Math.random() * 3.5, CC.z, '#fff2a0');
    }
  }

  /* ---------- 駅 ---------- */
  function station(dt) {
    var tr = G.tr;
    var k = Math.round((tr.s - stopS(0)) / R.LS), e = tr.s - stopS(k);
    G.e = e; G.stK = k;
    var inZone = e > -75 && e < 60;
    var stopped = Math.abs(tr.v) < 0.02 && G.backLeft <= 0 && G.held.back === undefined;

    /* 次の駅で待っている人 */
    if (k !== G.crowdK && e > -520 && e < -80) makeCrowd(k);
    /* 通過：待っている人がおどろく */
    if (k !== G.k0 && !G.trip.reacted[k] && tr.v > 3 && e > -45 && e < 20 && !G.trip.opened[k]) {
      G.trip.reacted[k] = 1; react(e);
    }
    if (k !== G.k0 && !G.trip.passed[k] && !G.trip.opened[k] && e > 60 && tr.v > 0.5) {
      G.trip.passed[k] = 1; G.trip.passes++; G.stamp('pass'); AU().whoosh();
    }
    /* 止まった */
    if (stopped && !G.wasStopped && G.phase === 'play') onStop(k, e, inZone);
    if (!stopped) { G.midT = 0; G.stoppedAt = null; }
    else if (!inZone) G.midT += dt;
    G.wasStopped = stopped;
    G.aligned = stopped && Math.abs(e) <= 6 && !G.fault;

    /* 海の上で止まると、カモメがやってくる */
    var sea = G.u > SEA0 + 30 && G.u < SEA1 - 40;
    if (stopped && sea && G.midT > 2.2 && !tr.gulls.length && G.phase === 'play' && G.gullCool <= 0) gullsLand();
    if (G.gullCool > 0) G.gullCool -= dt;
  }
  G.gullCool = 0;

  function onStop(k, e, inZone) {
    if (!inZone) return;
    if (k === G.k0 && G.D < R.LS * 0.5) return;
    if (G.trip.opened[k]) return;
    var a = Math.abs(e), gr = a <= 1 ? 'perfect' : a <= 3 ? 'ok' : a <= 6 ? 'meh' : (e > 0 ? 'over' : 'short');
    if (G.auto && (gr === 'perfect' || gr === 'ok')) gr = 'auto';
    if (G.trip.adjusted && gr !== 'over' && gr !== 'short') { G.stamp('back'); if (gr === 'perfect') gr = 'ok'; }
    G.trip.grade = gr;
    G.lastGrade = { g: gr, t: G.t };
    if (gr === 'perfect') { AU().fanfare(2); G.stamp('perfect'); sparkleTrain(18); G.flash = 1; }
    else if (gr === 'ok') { AU().fanfare(1); G.stamp('ok'); sparkleTrain(6); }
    else if (gr === 'meh') { AU().fanfare(0); G.stamp('meh'); }
    else if (gr === 'auto') { /* 自動：そのまま */ }
    else { AU().oops(); }
    G.pt = 0;
  }

  function makeCrowd(k) {
    G.crowdK = k;
    var n = Math.min(16, 3 + 4 * G.trip.passes + (G.tr.nc >= 6 ? 2 : 0));
    var ppl = TK.makePeople(n, 500 + G.cycle * 31 + k * 7);
    for (var i = 0; i < ppl.length; i++) {
      var p = ppl[i];
      p.x = -30 + 60 * ((i + 0.5) / n) + (Math.random() - 0.5) * 3; p.z = -5.1 - Math.random() * 2.9;
      p.state = 'stand'; p.a = 1; p.tx = p.x; p.tz = p.z;
    }
    G.people = ppl;
  }
  function react(e) {
    var pat = pattern();
    for (var i = 0; i < G.people.length; i++) {
      var p = G.people[i];
      if (p.state !== 'stand') continue;
      p.reactT = 0.1 + Math.max(0, p.x + 40 + e) / Math.max(5, G.tr.v) + Math.random() * 0.2;
      p.cheer = pat === 'colorful' || pat === 'rainbow' || pat === 'mono' ? 1 : 0.6;
    }
    if (pat === 'colorful' || pat === 'rainbow' || pat === 'mono') {
      G.stamp('colorful');
      AU().cheer(1);
      for (var j = 0; j < 30; j++) FX().confetti(R.near(R.ST_X, R.xOfS(G.tr.s)) + (Math.random() - 0.5) * 60, TK.PLAT + 3 + Math.random() * 3, -6 + Math.random() * 3);
    } else AU().cheer(0.5);
  }

  /* 扉とホーム柵 */
  function doorsAndGates(dt) {
    var tr = G.tr;
    if (G.bounceT > 0) {
      G.bounceT -= dt;
      var k = U.clamp(1 - G.bounceT / 1.1, 0, 1);
      tr.doors = 1 - 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.25));
      return;
    }
    var canGate = G.aligned || (G.gate > 0.001 && Math.abs(tr.v) < 0.02);
    var gT = canGate ? G.doorT : 0;
    if (gT < G.gate) { if (tr.doors < 0.55) G.gate = Math.max(gT, G.gate - dt / 1.4); }
    else if (gT > G.gate) G.gate = Math.min(gT, G.gate + dt / 1.4);
    if (G.doorT > tr.doors) { if (G.gate > 0.25) tr.doors = Math.min(1, tr.doors + dt / 1.4); }
    else if (G.doorT < tr.doors) tr.doors = Math.max(0, tr.doors - dt / 1.3);
    if (tr.doorOff) { tr.doorOff.a = Math.min(1 - tr.doorOff.fix * 0.28, tr.doorOff.a + dt * 3); tr.doorOff.shake = Math.max(0, tr.doorOff.shake - dt * 2); }
  }

  /* 扉が開いた（駅に着いた） */
  function arrive(k) {
    var tr = G.tr;
    G.trip.opened[k] = 1;
    AU().chime();
    var xs = doorXs(k), n = Math.min(14, 2 + tr.nc * 2), i, p;
    var out = TK.makePeople(n, 300 + G.cycle * 13 + k);
    for (i = 0; i < out.length; i++) {
      p = out[i]; var door = xs[(i * 2 + 1) % xs.length];
      p.x = door; p.z = -3.5; p.a = 0; p.tx = door + (i % 2 ? 6 : -6) + (Math.random() - 0.5) * 3; p.tz = -6 - Math.random() * 1.5;
      p.delay = G.t + 1.2 + i * 0.45; p.state = 'out';
    }
    /* 待っていた人は、おりる人のあとに乗る */
    var j = 0;
    for (i = 0; i < G.people.length; i++) {
      p = G.people[i];
      if (p.state !== 'stand') continue;
      var best = xs[0], bd = 1e9;
      for (var q = 0; q < xs.length; q++) { var dd = Math.abs(xs[q] - p.x); if (dd < bd) { bd = dd; best = xs[q]; } }
      p.state = 'wait'; p.tx = best; p.tz = -3.4; p.delay = G.t + 3 + j * 0.35 + Math.random() * 0.4; p.sp = 1.1; j++;
    }
    G.people = G.people.concat(out);
    if (G.D > R.LS * 0.6) startEnding(k);
  }

  /* ---------- 旅の終わり ---------- */
  function startEnding(k) {
    var tr = G.tr, tp = G.trip;
    G.phase = 'end'; G.pt = 0; G.endT = 0;
    var night = G.S > 1.2;
    var smooth = tp.faults === 0 && tp.hard === 0 && tp.grade === 'perfect';
    G.party = { fire: smooth && night, conf: smooth && !night, gulls: tr.gulls.length > 0, morning: tp.passes > 0 && !night, fired: 0 };
    if (tp.passes > 0 && !night) G.stamp('allnight');
    if (tr.gulls.length) G.stamp('gullride');
    if (smooth) G.stamp('hanabi');
    if (tp.passes > 0) tr.packedT = 1;
  }
  function ending(dt) {
    if (G.phase !== 'end') return;
    var tr = G.tr, pa = G.party;
    G.endT += dt;
    if (tr.packedT) tr.packed = Math.min(1, tr.packed + dt * 0.12);
    if (pa) {
      if (pa.gulls && G.endT > 2.5 && tr.gulls.length) { gullsFly(); AU().cheer(0.8); }
      if (pa.fire && G.endT > 2.2) {
        pa.fired -= dt;
        if (pa.fired <= 0 && G.endT < 14) { FX().firework(cam.yaw + (Math.random() - 0.5) * 0.9, 0.12 + Math.random() * 0.2); pa.fired = 0.7 + Math.random() * 0.6; }
      }
      if (pa.conf && G.endT > 2 && G.endT < 9) {
        pa.fired -= dt;
        if (pa.fired <= 0) {
          var X = R.near(R.ST_X, R.xOfS(tr.s));
          for (var i = 0; i < 10; i++) FX().confetti(X + (Math.random() - 0.5) * 60, TK.PLAT + 6 + Math.random() * 4, -6 + Math.random() * 10);
          pa.fired = 0.35;
          if (G.endT < 2.4) AU().cheer(1);
        }
      }
    }
    if (G.endT > 24) { G.phase = 'fade'; G.pt = 0; }
  }

  /* ---------- 人 ---------- */
  function walkTo(p, tx, tz, dt, sp) {
    var dx = tx - p.x, dz = tz - p.z, l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.05) { p.walk = Math.max(0, (p.walk || 0) - dt * 4); return; }
    var st = Math.min(l, sp * dt);
    p.x += dx / l * st; p.z += dz / l * st; p.walk = Math.min(1, (p.walk || 0) + dt * 4);
  }
  function people(dt) {
    var tr = G.tr;
    for (var i = 0; i < G.people.length; i++) {
      var p = G.people[i];
      /* とぶ・手をあげる */
      if (p.reactT !== undefined && p.reactT > 0) { p.reactT -= dt; if (p.reactT <= 0) { p.jv = 2.2 + Math.random() * 1.2; p.armT = 1.6 + p.cheer; } }
      if (p.jv !== undefined && (p.y > 0 || p.jv > 0)) { p.y = (p.y || 0) + p.jv * dt; p.jv -= 9.8 * dt; if (p.y <= 0) { p.y = 0; p.jv = p.armT > 0.8 && p.cheer > 0.9 ? 1.8 : 0; } }
      if (p.armT > 0) { p.armT -= dt; p.arms = Math.min(1, (p.arms || 0) + dt * 5); }
      else p.arms = Math.max(0, (p.arms || 0) - dt * 3);
      if (p.coverT > 0) { p.coverT -= dt; p.cover = Math.min(1, (p.cover || 0) + dt * 6); }
      else p.cover = Math.max(0, (p.cover || 0) - dt * 3);

      if (p.state === 'wait') {
        if (G.t < p.delay) { p.walk = 0; continue; }
        if (tr.doors < 0.6 && p.z < -4.2) { p.walk = 0; if (G.doorT < 0.5) { p.state = 'stand'; } continue; }
        walkTo(p, p.tx, p.tz, dt, p.sp || 1.0);
        if (p.z > -4.05) { p.a = Math.max(0, p.a - dt * 3); if (p.a <= 0) p.state = 'in'; }
      } else if (p.state === 'out') {
        if (G.t < p.delay) { p.walk = 0; continue; }
        p.a = Math.min(1, p.a + dt * 3);
        if (p.z > -5.4) walkTo(p, p.x, -5.6, dt, 1.0);
        else walkTo(p, p.tx + (p.tx > p.x ? 30 : -30), p.tz, dt, 1.0);
        if (Math.abs(p.x - p.tx) > 22) p.a = Math.max(0, p.a - dt * 0.8);
      }
    }
  }
  function nearestDoor(x) {
    var xs = doorXs(G.stK), best = xs[0], bd = 1e9;
    for (var q = 0; q < xs.length; q++) { var dd = Math.abs(xs[q] - x); if (dd < bd) { bd = dd; best = xs[q]; } }
    return best;
  }
  /* 扉の近くに乗りかけの人がいるか（はさまりそう） */
  function someoneAtDoor() {
    for (var i = 0; i < G.people.length; i++) {
      var p = G.people[i];
      if (p.state !== 'wait' || p.a < 0.3 || G.t < p.delay - 0.4) continue;
      var dx = p.tx - p.x, dz = p.tz - p.z;
      if (Math.sqrt(dx * dx + dz * dz) < 4.5) return p;
    }
    return null;
  }

  /* ---------- カモメ ---------- */
  function gullsLand() {
    var tr = G.tr, n = 3 + ((Math.random() * 3) | 0), o = {}, W = cam.W || 1200;
    tr.gulls.length = 0;
    for (var i = 0; i < n; i++) {
      /* 見えている屋根にとまる（画面の外にとまっても見えないので、何回か選びなおす） */
      var k = 0, u = 0, a = Math.random() * U.TAU;
      for (var tries = 0; tries < 14; tries++) {
        k = (Math.random() * tr.nc) | 0; u = 2 + Math.random() * (tr.cars[k].lb - 4);
        TR.roofPoint(tr, k, u, o);
        if (cam.p(o.x, o.y, o.z) && cam.sx > W * 0.1 && cam.sx < W * 0.88) break;
      }
      tr.gulls.push({ k: k, u: u, w: (Math.random() - 0.5) * 1.2, land: -i * 0.35, ph: Math.random() * 9,
        ox: Math.cos(a), oz: Math.sin(a) * 0.5 - 0.6, face: Math.random() < 0.5 ? 1 : -1, hop: 0, hopT: 2 + Math.random() * 4 });
    }
    AU().gull();
  }
  function gullsFly() {
    var tr = G.tr;
    for (var i = 0; i < tr.gulls.length; i++) tr.gulls[i].fly = true;
    MR.sea.scatter();
    AU().gull();
    G.gullCool = 6;
  }
  function gullsUpd(dt) {
    var tr = G.tr, landed = 0;
    for (var i = tr.gulls.length - 1; i >= 0; i--) {
      var gl = tr.gulls[i];
      if (gl.fly) { gl.land -= dt * 0.8; if (gl.land <= -0.2) tr.gulls.splice(i, 1); continue; }
      gl.land = Math.min(1, gl.land + dt * 0.45);
      if (gl.land >= 1) landed++;
      if (gl.hop > 0) gl.hop = Math.max(0, gl.hop - dt * 2.5);
      gl.hopT -= dt; if (gl.hopT <= 0 && gl.land >= 1) { gl.hop = 1; gl.hopT = 2 + Math.random() * 5; if (Math.random() < 0.4) gl.face = -gl.face; }
    }
    if (landed && !G.trip.got.gulls) G.stamp('gulls');
    if (tr.gulls.length && tr.v > 12.5 && G.phase === 'play') gullsFly();
  }

  /* ---------- 向かいの列車 ---------- */
  function opposite(dt) {
    var tr = G.tr, op = G.op, vop = 17;
    if (G.L !== G.meetLap) { G.meetLap = G.L; G.meet = 0; }
    G.gap -= (Math.max(0, tr.v) + vop) * dt;
    if (G.meet === 0 && G.u > 600) { G.meet = 1; G.gap = 980; resetOp(); }
    if (G.meet === 1 && G.u > 1260) { G.meet = 2; G.gap = 640; resetOp(); }
    op.s = tr.s + G.gap; op.v = vop;
    op.cabin = 1; op.lamp = 1; op.doors = 0;
    /* おそろいの色にすると、向かいの列車がまねをする */
    var pat = pattern();
    if (pat === 'mono' && !G.opCopied && G.gap < 520 && G.gap > 60) {
      G.opCopied = true;
      for (var k = 0; k < 8; k++) op.col[k] = tr.col[0];
      op.glow = 1; AU().copy();
    }
    if (G.opCopied && G.gap < 0 && G.gap > -60) G.stamp('copy');
    op.glow = Math.max(0, op.glow - dt * 0.8);
  }
  function resetOp() { G.opCopied = false; for (var k = 0; k < 8; k++) G.op.col[k] = 0; }

  /* ---------- 見た目のための値（傾き・ゆれ・虹） ---------- */
  function look(dt) {
    var tr = G.tr;
    var sgn = curveSign(tr.s - tr.len * 0.5);
    tr.roll = G.lean * 0.1 * sgn;
    tr.wob = Math.max(0, tr.wob - dt * 0.035);
    tr.lurch = Math.max(0, tr.lurch - dt * 0.9);
    tr.beacon = G.fault === 'safety' || G.fault === 'estop' ? 1 : Math.max(0, tr.beacon - dt * 1.5);
    tr.glow = Math.max(0, tr.glow - dt * 0.9);
    /* 熱：煙 */
    if (G.heat > 0.55 && Math.random() < dt * (G.heat - 0.4) * (G.fault === 'heat' ? 9 : 4)) puffAt(1 + ((Math.random() * (tr.nc - 1)) | 0), 1, true);
    /* 虹の並び：海の上で空に虹 */
    var pat = pattern(), sea = G.u > SEA0 && G.u < SEA1 + 50;
    var want = pat === 'rainbow' && (sea || (G.phase === 'end' && G.S < 1.2)) ? 1 : 0;
    G.rain = U.approach(G.rain, want, 0.5, dt);
    if (G.rain > 0.5) G.stamp('rainbow');
  }

  /* 色の並び */
  function pattern() {
    var tr = G.tr, n = tr.nc, c = tr.col, i, all0 = true, same = true, kinds = 0, seen = {};
    for (i = 0; i < n; i++) { if (c[i]) all0 = false; if (c[i] !== c[0]) same = false; if (!seen[c[i]]) { seen[c[i]] = 1; kinds++; } }
    if (all0) return 'plain';
    if (same) return 'mono';
    if (n >= 4) {
      var up = true, dn = true;
      for (i = 1; i < n; i++) {
        if (!c[i] || !c[i - 1]) { up = dn = false; break; }
        if (c[i] !== c[i - 1] + 1) up = false;
        if (c[i] !== c[i - 1] - 1) dn = false;
      }
      if (up || dn) return 'rainbow';
    }
    if (kinds >= 3) return 'colorful';
    return 'mixed';
  }
  G.pattern = pattern;

  /* ---------- 操作 ---------- */
  function touch() { G.idle = 0; G.taps++; }
  function manual() { touch(); if (G.auto) { G.auto = false; G.autoGo = -1; } G.manual = true; }
  function deny() { AU().deny(); if (MR.ui) MR.ui.shake(G.lastBtn); }

  function goNotch(repeat) {
    var tr = G.tr;
    if (G.tail) { deny(); return; }
    if (Math.abs(tr.v) < 0.3 && (tr.doors > 0.04 || G.gate > 0.04 || G.doorT > 0.5)) { safetyStop(); return; }
    /* 駅の手前で止まりすぎたとき：1回押すと、止まる位置までゆっくり「よせて」ぴたっと止まる。
       よせている途中にさらに何回も押すと、ふつうに走り出す（行きすぎたらバックで直す） */
    if (G.creep) {
      if (repeat) return;                 /* 押しっぱなしは「よせる」のまま */
      G.creepTaps++;
      if (G.creepTaps < 2) { AU().notch(1); return; }
      G.creep = false;
    } else if (Math.abs(tr.v) < 0.3 && G.phase === 'play' && G.pow === 0 && G.e < -6 && G.e > -75 &&
               !G.trip.opened[G.stK] && !(G.stK === G.k0 && G.D < R.LS * 0.5)) {
      G.creep = true; G.creepTaps = 0; G.trip.adjusted = true;
      G.pow = 1; G.brk = 0; G.brkHold = 0; AU().notch(1);
      return;
    }
    if (G.pow >= 4) { if (!repeat) AU().notch(4); return; }
    G.pow++; G.brk = 0; G.brkHold = 0;
    AU().notch(G.pow);
  }

  /* ボタン：id = go / brake / door / horn / back / knob / add / rem / car0..7 */
  G.press = function (id) {
    var tr = G.tr;
    G.lastBtn = id;
    if (G.phase === 'fade') return;
    if (G.phase === 'end') {
      touch();
      if (id === 'horn') { hornTap(); G.held.horn = 0; return; }
      if (G.endT > 6) { G.phase = 'fade'; G.pt = 0; }
      return;
    }
    switch (id) {
      case 'go':
        manual(); G.held.go = 0;
        if (G.fault) {
          if (G.fault === 'safety' && G.ft < 1.6) { G.goExtra++; if (G.goExtra >= 2) slipDoor(); }
          deny(); return;
        }
        goNotch(false);
        return;
      case 'brake':
        manual(); G.held.brake = 0; G.creep = false;
        G.pow = 0; G.brk = Math.max(G.brk, 1); G.brkHold = 0.35;
        AU().notch(-1);
        return;
      case 'door': manual(); doorBtn(); return;
      case 'horn': touch(); G.held.horn = 0; hornTap(); return;
      case 'back':
        manual();
        if (!canBack()) { deny(); return; }
        G.held.back = 0; G.backLeft = 0.8; G.trip.adjusted = true; G.pow = 0; G.brk = 0;
        AU().notch(-1);
        return;
      case 'knob': manual(); knob(); return;
      case 'add': manual(); addCar(); return;
      case 'rem': manual(); remCar(); return;
    }
    if (id.indexOf('car') === 0) { touch(); paint(+id.slice(3)); }
  };
  G.release = function (id) {
    if (id === 'go') delete G.held.go;
    if (id === 'brake') { delete G.held.brake; G.brkHold = 0.35; }
    if (id === 'horn') { delete G.held.horn; if (G.horn.long) { G.horn.long = false; AU().hornHold(false); } }
    if (id === 'back') { delete G.held.back; G.backLeft = Math.min(G.backLeft, 0.25); }
  };
  G.releaseAll = function () { for (var k in G.held) G.release(k); };

  function canBack() {
    var tr = G.tr;
    return G.phase === 'play' && !G.fault && Math.abs(tr.v) < 0.3 && G.e > 1 && G.e < 60 && tr.doors < 0.02 && !G.trip.opened[G.stK];
  }
  G.canBack = function () { return canBack() || G.held.back !== undefined; };

  function doorBtn() {
    var tr = G.tr;
    if (Math.abs(tr.v) > 0.2) { deny(); return; }
    if (tr.doorOff) { deny(); AU().rattle(); return; }
    if (G.bounceT > 0) return;
    if (G.doorT > 0.5) {
      /* しめる：乗りかけの人がいたら、ぽよんと開きなおす */
      var p = someoneAtDoor();
      if (p) {
        G.bounceT = 1.1; AU().poyon(); G.stamp('bounce');
        for (var i = 0; i < G.people.length; i++) if (G.people[i].state === 'wait') { G.people[i].delay = Math.min(G.people[i].delay, G.t); G.people[i].sp = 2.4; }
        return;
      }
      G.doorT = 0; AU().doorClose(); AU().chime();
      return;
    }
    /* あける：駅にちゃんと止まっているときだけ */
    var k = G.stK, e = G.e;
    if (Math.abs(e) <= 6 && !G.fault && G.phase === 'play') {
      G.doorT = 1; AU().doorOpen();
      if (k !== G.k0 && !G.trip.opened[k]) arrive(k);
      else for (var q = 0; q < G.people.length; q++) {
        var pp = G.people[q];
        if (pp.state === 'stand') { pp.state = 'wait'; pp.delay = G.t + 0.8 + q * 0.3; pp.sp = 1.1; pp.tx = nearestDoor(pp.x); pp.tz = -3.4; }
      }
      return;
    }
    if (Math.abs(e) <= 6 && G.fault === 'safety') { G.doorT = 1; AU().doorOpen(); return; }
    deny();
  }

  function knob() {
    var tr = G.tr;
    if (!G.fault || G.fault === 'heat') { deny(); return; }
    if (Math.abs(tr.v) > 0.05) { deny(); return; }
    if (G.fault === 'safety' && (tr.doorOff || tr.doors > 0.04 || G.doorT > 0.5)) { G.knobSpring = 1; AU().poyon(); if (MR.ui) MR.ui.shake('door'); return; }
    G.knob++; G.knobAnim = 1; AU().knob(G.knob);
    if (G.knob >= 3) G.knobDone = 0.3;
  }

  function hornTap() {
    var h = G.horn, gap = G.t - h.last, tr = G.tr;
    h.last = G.t;
    if (gap < 0.6 && h.seq > 0) {
      AU().hornNote(h.seq); h.seq++;
      noteFx();
      if (h.seq >= 8) { h.seq = 0; melodyDone(); }
    } else { h.seq = 1; AU().horn(); }
    G.flash = 1;
    if (G.u > SEA0 && G.u < SEA1) MR.sea.scatter();
    if (tr.gulls.length && tr.gulls[0].land >= 1) gullsFly();
  }
  function noteFx() {
    var tr = G.tr;
    TR.roofPoint(tr, 0, tr.cars[0].lb - 1, CC);
    FX().note(CC.x, CC.y + 1, CC.z);
  }
  function melodyDone() {
    G.stamp('melody');
    var sea = G.u > SEA0 && G.u < SEA1;
    G.answerT = 0.7; G.answerSea = sea;
    if (sea) { for (var i = 0; i < MR.sea.gulls.length; i++) MR.sea.gulls[i].sp *= 1.6; }
    sparkleTrain(8);
  }
  function longHorn() {
    var tr = G.tr;
    if (G.u > SEA0 && G.u < SEA1) { MR.sea.scatter(); MR.sea.scatter(); }
    if (tr.gulls.length) gullsFly();
    if (Math.abs(G.e) < 120) for (var i = 0; i < G.people.length; i++) G.people[i].coverT = 2.2;
  }

  /* 色の塗りかえ（止まっているときだけ） */
  function paint(k) {
    var tr = G.tr;
    if (k < 0 || k >= tr.nc) return;
    if (Math.abs(tr.v) > 0.3 || G.phase !== 'play') { deny(); return; }
    var before = pattern();
    tr.col[k] = (tr.col[k] + 1) % TR.NPAL; SV.c[k] = tr.col[k]; persist();
    AU().paint(tr.col[k]);
    TR.roofPoint(tr, k, tr.cars[k].lb * 0.5, CC);
    var hex = TR.PALHEX[tr.col[k]];
    for (var i = 0; i < 14; i++) FX().drop(CC.x, CC.y - 1.5, CC.z, hex);
    var after = pattern();
    if (after !== before && (after === 'rainbow' || after === 'mono' || after === 'colorful')) { tr.glow = 1; AU().sparkle(); sparkleTrain(10); }
    if (MR.ui) MR.ui.bump('car' + k);
  }
  /* 連結・切りはなし（駅に止まっているときだけ） */
  function canCouple() {
    var tr = G.tr;
    return G.phase === 'play' && !G.fault && Math.abs(tr.v) < 0.05 && Math.abs(G.e) < 8 && !G.tail;
  }
  G.canCouple = canCouple;
  function addCar() {
    var tr = G.tr;
    if (!canCouple() || tr.nc >= TR.MAXC) { deny(); return; }
    TR.setCars(tr, tr.nc + 1);
    tr.col[tr.nc - 1] = 0; SV.c[tr.nc - 1] = 0;
    tr.tailOff = 24; G.tail = 'in';
    SV.n = tr.nc; persist();
    AU().roll();
  }
  function remCar() {
    var tr = G.tr;
    if (!canCouple() || tr.nc <= TR.MINC) { deny(); return; }
    G.tail = 'out'; AU().uncouple();
  }
  G.tailUpd = function (dt) {
    var tr = G.tr;
    if (G.tail === 'in') {
      tr.tailOff = Math.max(0, tr.tailOff - dt * 15);
      if (tr.tailOff === 0) { G.tail = null; AU().couple(); tr.wob = 0.025; G.shake = 0.35; updateGates(); }
    } else if (G.tail === 'out') {
      tr.tailOff += dt * (3 + tr.tailOff * 0.8);
      if (tr.tailOff > 40) { tr.tailOff = 0; G.tail = null; TR.setCars(tr, tr.nc - 1); SV.n = tr.nc; persist(); updateGates(); }
    }
  };

  /* 画面（操作盤の外）をさわった */
  G.tap = function (x, y) {
    var tr = G.tr, o = {};
    touch();
    G.rings.push({ x: x, y: y, t: 0 });
    if (G.phase === 'fade') return;
    if (G.phase === 'end') { if (G.endT > 6) { G.phase = 'fade'; G.pt = 0; } return; }
    /* 熱い：煙をあおいで冷やす */
    if (G.fault === 'heat') {
      var k = TR.hitCar(tr, x, y, 90);
      if (k >= 0) {
        G.heat = Math.max(0, G.heat - 0.17); AU().fan();
        TR.underPoint(tr, k, UP); FX().blow(UP.x, UP.y, UP.z);
        if (MR.ui) MR.ui.fanAt(x, y);
        if (G.heat < 0.05) clearFault();
        return;
      }
    }
    /* ずれた扉：押しもどす */
    if (tr.doorOff && TR.doorScreen(tr, tr.doorOff.k, tr.doorOff.j, o)) {
      var dx = x - o.x, dy = y - o.y;
      if (Math.sqrt(dx * dx + dy * dy) < o.r * 2.2 + 45) {
        var d = tr.doorOff; d.fix++; d.shake = 1; AU().clonk(d.fix);
        if (d.fix >= 3) { tr.doorOff = null; G.stamp('doorfix'); AU().ok(); sparkleTrain(6); }
        return;
      }
    }
    /* 屋根のカモメ */
    if (tr.gulls.length && hitGull(x, y)) return;
    /* 車両：止まっていれば塗りかえ、走っていれば警笛 */
    var kc = TR.hitCar(tr, x, y, 22);
    if (kc >= 0) {
      if (Math.abs(tr.v) < 0.3 && G.phase === 'play') { paint(kc); return; }
      hornTap(); return;
    }
    /* ホームの人 */
    var p = TK.hitPerson(G.people, x, y);
    if (p) { p.jv = 2.4; p.armT = 1.4; p.cheer = 1; AU().hop(); return; }
    /* 海：カモメが飛びたつ */
    if (G.u > SEA0 && G.u < SEA1) { MR.sea.scatter(); AU().gullCry(); }
  };
  var GP = {};
  function hitGull(x, y) {
    var tr = G.tr;
    for (var i = 0; i < tr.gulls.length; i++) {
      var gl = tr.gulls[i];
      if (gl.land < 1) continue;
      TR.roofPoint(tr, gl.k, gl.u, GP);
      if (!cam.p(GP.x, GP.y + 0.4, GP.z)) continue;
      var r = Math.max(26, 1.5 * cam.f / cam.sz);
      if (Math.abs(x - cam.sx) < r && Math.abs(y - cam.sy) < r) { gl.hop = 1; gl.face = -gl.face; AU().gullCry(); return true; }
    }
    return false;
  }

  /* 毎フレームの小さな更新（main から） */
  G.post = function (dt) {
    G.tailUpd(dt);
    if (G.answerT > 0) { G.answerT -= dt; if (G.answerT <= 0) { AU().answer(G.answerSea); if (!G.answerSea && Math.abs(G.gap) < 500) G.op.glow = 1; } }
    if (G.closeSnd > 0) { G.closeSnd -= dt; if (G.closeSnd <= 0) AU().doorClose(); }
    if (G.fault) G.ft += dt;
    G.knobAnim = Math.max(0, G.knobAnim - dt * 3);
    if (G.knobDone > 0) { G.knobDone -= dt; if (G.knobDone <= 0 && G.fault && G.knob >= 3) clearFault(); }
    G.knobSpring = Math.max(0, G.knobSpring - dt * 2);
  };

  /* 確認用：今のショットの名前 */
  G.shotName = function () { return curName(); };
})(window);
