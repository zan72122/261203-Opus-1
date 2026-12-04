/* 潜水艦の浮上 — 進行と遊び。
   calm（静かな海）→ under（潜水艦は海の中。さわると空気を吹きこんで浮く／長押しで空気を抜いて潜る）
   → 浮上（どう浮いたかで変わる：ぷかっ・ふつう・虹の大浮上・急浮上の大しぶき・大ジャンプ）
   → surfaced（海の上。さわった所へ進む・汽笛・長押しでまた潜る）→ 夕日。長く見ていると、ふわっと最初にもどる。
   ・どこを：海（その場所へ向かう）／浮かぶもの（潜望鏡でのぞきに行く・反応）／潜水艦（汽笛）／空（カモメ）／丸窓（あかり）
   ・何回：吹きこむ回数で浮く速さ、汽笛3回で合唱、潜って浮くのをくりかえすと大波
   ・どの間隔で：一定のリズム＝大成功、連打＝急浮上（失敗）、長押し＝潜る（長すぎると深すぎて真っ暗）
   ・どの順番で：のぞいてから浮上＝浮き輪やカモメをつれて浮上、潜ってから連打＝大ジャンプ */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, SE = SB.sea, SUB = SB.sub, F = SB.fx, A = SB.audio, O = SB.obj, P = SB.scope, L = SB.lens, B = SB.badge;
  var rnd = Math.random;

  var G = SB.game = {
    t: 0, phase: 'calm', T: 0, S: 0, idle: 0, fade: 0, fadeDir: 0, breachAt: -1, rings: [], round: 0, vy: 0
  };
  var X0 = 4, Z0 = 180;
  G.X0 = X0; G.Z0 = Z0;
  var YDEEP = -42, YSCOPE = -15, YTOP = -13.2, YARM = -14.6, YTOODEEP = -48, YOK = -44, YBOTTOM = -62, IMP = 0.6;
  var WAVE_ADD = { pop: 0.2, normal: 0.35, great: 0.4, rush: 0.6, jump: 0.9 };
  var POWER = { normal: 0.85, great: 1.0, rush: 1.2, jump: 1.5 };
  var wpA = {}, wpB = {};

  /* 潜水艦が動ける横の範囲（ふつう／のぞきに行くとき） */
  function xr() {
    var hw = O.halfW(SUB.Z), vmin = -hw + 46, vmax = hw - 40;
    if (vmin > vmax) vmin = vmax = (vmin + vmax) / 2;
    /* min/max：潜っているとき、smin/smax：潜望鏡でのぞきに行くとき、vmin/vmax：海の上（船ぜんたいが見える所） */
    return { min: -hw * 0.52, max: hw * 0.92, smin: -hw * 0.64, smax: hw * 1.2, vmin: vmin, vmax: vmax };
  }

  G.init = function () {
    G.round = (G.round || 0) + 1;
    G.t = 0; G.phase = 'calm'; G.T = 0; G.S = 0; G.dayT = -1; G.idle = 0; G.started = false;
    G.vy = 0; G.taps = []; G.holdN = 0; G.holding = false; G.holdY0 = 0; G.lastDive = -99; G.diveDepth = 0;
    G.slowRise = false; G.hover = 0; G.hoverWait = 0; G.armed = true; G.deep = false; G.deepT = 0; G.ping = 0;
    G.sneak = null; G.sneakT = 0; G.peekDone = false;
    G.waveE = 0; G.wavesGot = false; G.shoreT = 4; G.grade = ''; G.P = 0.85; G.bx = X0;
    G.horns = []; G.horn = -9; G.mess = false; G.fixAct = 0; G.messT = 0; G.calmK = 1; G.shhT = -9;
    G.cruiseV = 0; G.wakeT = 0; G.ventT = 9; G.cycles = 0; G.sunsetGot = false; G.popY0 = -13; G.popTh0 = 0.08;
    G.breachAt = -1; G.slammed = false; G.sailOut = false; G.hint = 0; G.domeRing = 0;
    var x0 = X0 + ((G.round % 3) - 1) * 5;
    G.tx = x0;
    var d = SE.dome; d.X = x0 - 2; d.Z = Z0; d.A = 0; d.boil = 0; d.slick = 0; d.blobs.length = 0;
    SE.rings.length = 0; SE.calm = 1;
    SUB.X = x0 + 6; SUB.Y = YDEEP; SUB.th = 0.08; SUB.vis = 1; SUB.scope = 0; SUB.mast = 0; SUB.lights = 0; SUB.shadowA = 0;
    F.clear(); F.cascade = 0; F.sheet = 0; F.wash = 0;
    SB.island.light = 0;
    O.init(G.round); P.reset(); L.clear();
  };

  function start() { if (!G.started) { G.started = true; G.phase = 'under'; G.hover = 0; } }

  /* ================= 入力 ================= */
  /* 指がふれたとき：何をさわったかを返す（長押し・なでるの判定は main.js） */
  G.down = function (x, y) {
    G.idle = 0;
    if (G.fadeDir > 0) return 'none';
    G.rings.push({ x: x, y: y, t: 0 }); if (G.rings.length > 8) G.rings.shift();
    if (P.hit(x, y)) { P.tap(G); return 'scope'; }
    var h = O.hit(x, y);
    if (h) { tapHit(h); return 'obj'; }
    if ((G.phase === 'surfaced' || G.phase === 'breach' || G.phase === 'pop') && subHit(x, y)) return 'sub';
    if (y < cam.yh - 2) { O.gullPass(x, y); return 'sky'; }
    seaTap(x, y);
    return 'sea';
  };
  /* 指をはなしたとき（長押しでも、なでたのでもない） */
  G.up = function (kind, x) {
    if (kind === 'sub') hornTap();
    else if (kind === 'sea' && G.phase === 'surfaced') cruiseTo(x);
  };
  /* 長押し：空気を抜いて潜る */
  G.holdStart = function (kind) {
    if (kind !== 'sea' && kind !== 'sub') return false;
    if (G.phase === 'breach' || G.phase === 'pop') return false;
    if (G.phase === 'calm') start();
    if (G.phase === 'surfaced') diveFromSurface();
    G.holdN++; G.holding = true; G.holdY0 = Math.max(G.holdY0, SUB.Y); if (G.holdN === 1) G.holdY0 = SUB.Y;
    G.sneak = null; G.hover = 0;
    A.bubbles(0.4, 0);
    return true;
  };
  G.holdEnd = function () {
    if (G.holdN <= 0) return;
    G.holdN--;
    if (G.holdN > 0) return;
    G.holding = false;
    G.lastDive = G.t; G.diveDepth = G.armed ? G.holdY0 - SUB.Y : 11;
    if (G.holdY0 > -25) G.slowRise = true;
    G.hover = 0; G.hoverWait = G.slowRise ? 4 : 3;
  };
  /* なでる：海ならゆれと波がしずまる、水滴があればふきとる */
  G.stroke = function (x0, y0, x1, y1) {
    G.idle = 0;
    var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
    var n = L.wipe(x0, y0, x1, y1);
    if (n) { A.wipe(); if (G.mess) G.fixAct++; }
    if (y1 > cam.yh + 4 && !n) {
      var busy = G.waveE > 0.25 || O.mess();
      G.waveE = Math.max(0, G.waveE - len * 0.0016);
      O.soothe(len * 0.005);
      G.calmK = Math.max(0.5, G.calmK - len * 0.0009);
      if (rnd() < 0.6) F.glint(x1 + (rnd() - 0.5) * 24, y1 + (rnd() - 0.5) * 12, 4 + rnd() * 6);
      if (G.t - G.shhT > 0.35) { G.shhT = G.t; A.shh(x1 / cam.W - 0.5); if (busy && G.mess) G.fixAct++; }
    }
  };

  function subHit(x, y) {
    var b = SUB.screenBox();
    return x > b.x0 && x < b.x1 && y > b.y0 - 20 && y < cam.py(0, SUB.Z) + 25;
  }
  function tapHit(h) {
    if (h.type === 'hat') { O.fetchHat(false); return; }
    if (h.type === 'gull') { O.tapGull(h.g); return; }
    var o = h.o;
    /* 潜っているときに浮かぶものをさわる：潜望鏡でこっそりのぞきに行く */
    if ((G.phase === 'calm' || G.phase === 'under') && o.k.peek && (o.st === 'float' || o.st === 'follow')) {
      start();
      G.sneak = o; G.sneakT = 0; G.peekDone = false; G.hover = 0;
      var R = xr(); if (!G.deep) G.tx = U.clamp(o.X + 19.4, R.smin, R.smax);
      /* 見つけた合図に、ちょっとだけ反応 */
      if (o.kind === 'duck') A.squeak(cam.px(o.X, o.Z) / cam.W - 0.5);
      else if (o.kind === 'buoy') A.bell(cam.px(o.X, o.Z) / cam.W - 0.5);
      else if (o.kind === 'ring') { o.hopV = 1.2; A.boing(); }
      else if (o.kind === 'boat') { o.fm.wave = 1.5; }
      P.blow(3);
      return;
    }
    var r = O.tap(o, G);
    if (r === 'steady' && G.mess) G.fixAct++;
  }
  function tapBubbles(X, Z) {
    var size = U.clamp(Z * 0.0028, 0.05, 1.2);
    F.bubbles(X, Z, Z < 120 ? 10 : 5, size);
    if (Z > 60) F.burst(X, Z, U.clamp(Z * 0.006, 0.4, 3));
    SE.addRing(X, Z, { r0: 0.3, v: Z < 80 ? 1.2 : 2.5, lam: U.clamp(Z * 0.012, 0.5, 4), amp: U.clamp(Z * 0.0006, 0.02, 0.12), w: U.clamp(Z * 0.006, 0.4, 3), life: 4, grow: 0.15 });
  }
  function seaTap(x, y) {
    var Z = U.clamp(cam.seaZ(y), 14, 900), X = cam.seaX(x, Z), k;
    var Xs = (x - cam.cx) * SUB.Z / cam.f, R = xr(), pan = x / cam.W - 0.5, near = U.clamp(1 - Z / 400, 0.15, 1);
    tapBubbles(X, Z);
    if (G.phase === 'calm') start();
    if (G.phase === 'under') {
      /* 空気を吹きこむ：上向きに押す。さわった所の下へ向かう */
      if (!G.deep) G.tx = U.clamp(Xs + 10, R.min, R.max);
      G.vy = Math.min(7, G.vy + IMP);
      G.taps.push(G.t); if (G.taps.length > 10) G.taps.shift();
      G.hover = 0; G.hoverWait = 0; G.sneak = null;
      var d = SE.dome;
      if (SUB.Y > -45) for (k = 0; k < 2; k++) F.burst(d.X + (rnd() - 0.5) * d.Rx * 0.8, d.Z + (rnd() - 0.5) * d.Rz * 0.6, 0.8 + 1.4 * U.sat((SUB.Y + 42) / 29));
      P.blow(G.deep ? 9 : 5);
      A.bubbles(near, pan);
    } else if (G.phase === 'surfaced') {
      A.bubbles(near * 0.6, pan);   /* 進む先は指をはなした時に決める（なでるのと区別） */
    } else A.bubbles(near, pan);
  }
  /* 海の上：さわった所へ進む */
  function cruiseTo(x) {
    var R = xr();
    G.tx = U.clamp((x - cam.cx) * SUB.Z / cam.f + 10, R.vmin, R.vmax);
  }
  function hornTap() {
    if (G.t - G.horn < 1.1) return;
    G.horn = G.t; A.horn(1.1);
    for (var k = 0; k < O.gulls.length; k++) if (O.gulls[k].st === 'perch') O.gulls[k].flap = 0.8;
    G.horns.push(G.t);
    while (G.horns.length && G.t - G.horns[0] > 8) G.horns.shift();
    if (G.horns.length >= 3) { G.horns.length = 0; O.chorus(); B.got('chorus'); }
  }

  /* ================= 潜る・浮く ================= */
  function diveFromSurface() {
    G.phase = 'under'; G.armed = false; G.ventT = 0; G.vy = -0.6; G.slowRise = true; G.hover = 0;
    G.waveE += 0.35;
    A.vent(); A.setPour(0);
    SE.addRing(SUB.X - 6, SUB.Z, { r0: 26, v: 3, lam: 8, amp: 0.16, w: 4, life: 10, grow: 0.3 });
  }
  function tapsWithin(s) { var n = 0; for (var k = 0; k < G.taps.length; k++) if (G.t - G.taps[k] <= s) n++; return n; }
  /* 一定のリズムでさわっている？（間隔がそろっている） */
  function steady() {
    var ts = G.taps, n = ts.length;
    if (n < 4 || G.t - ts[n - 1] > 2.2) return false;
    var mn = 9, mx = 0;
    for (var i = n - 3; i < n; i++) {
      var iv = ts[i] - ts[i - 1];
      if (iv < 0.24 || iv > 1.4) return false;
      mn = Math.min(mn, iv); mx = Math.max(mx, iv);
    }
    return mx / mn <= 2.0;
  }
  function rushLevel() { return U.sat((tapsWithin(1.6) - 3) / 3); }
  function gradeNow() {
    var mash = tapsWithin(1.6) >= 6 || G.vy > 3.4;
    if (mash) return (G.t - G.lastDive < 12 && G.diveDepth > 5) ? 'jump' : 'rush';
    if (steady()) return 'great';
    if (G.vy < 0.6) return 'pop';
    return 'normal';
  }
  function driftV() {
    if (G.deep) return G.deepT < 6 ? 0 : 0.9;
    if (G.hover < G.hoverWait) return 0;
    return G.slowRise ? 0.45 : 0.9;
  }
  function startSurface() {
    var gr = gradeNow();
    G.grade = gr; G.sneak = null; G.T = 0; G.slammed = false; G.sailOut = false; G.cycles++;
    G.breachAt = G.t; G.cruiseV = 0;
    if (G.dayT < 0) G.dayT = 0;
    B.got(gr);
    var lifted = O.onBreach(gr);
    if (lifted.indexOf('boat') >= 0) O.later(2.5, function () { B.got('boatlift'); var b = O.by.boat; if (b) { b.fm.jumpV = 2.5; O.later(1, function () { b.fm.wave = 3; A.toot(2, 392, 0); }); } });
    if (lifted.indexOf('duck') >= 0) O.later(2.2, function () { var d = O.by.duck; if (d) { A.squeak(0); O.heart(d, 2); } });
    G.waveE += WAVE_ADD[gr];
    if (gr === 'rush' || gr === 'jump') { G.mess = true; G.fixAct = 0; G.messT = 0; }
    if (gr === 'pop') {
      G.phase = 'pop'; G.popY0 = SUB.Y; G.popTh0 = SUB.th; A.pop();
      SE.addRing(SUB.X - 8, SUB.Z, { r0: 12, v: 2.5, lam: 6, amp: 0.12, w: 3, life: 8, grow: 0.3 });
      O.later(1.0, function () { O.onSlam(0.35, 'pop'); });
    } else {
      G.phase = 'breach'; G.P = POWER[gr]; G.bx = SUB.X; A.breach(G.P);
    }
    G.taps.length = 0; G.slowRise = false; G.hoverWait = 0;
  }
  function toSurfaced() { var R = xr(); G.phase = 'surfaced'; G.tx = U.clamp(SUB.X, R.vmin, R.vmax); G.cruiseV = 0; }

  /* ---------- 緊急浮上の動き（時刻 T のキーフレームをなめらかにつなぐ） ---------- */
  var KT = [0, 0.8, 1.5, 2.2, 2.75, 3.25, 3.55, 4.25, 5.05, 6.0, 7.2, 9];
  var KTH = [0.10, 0.21, 0.355, 0.40, 0.31, 0.065, -0.042, 0.024, -0.011, 0.005, 0, 0];
  var KY = [-13.0, -8.6, -4.6, -3.55, -3.1, -2.85, -3.75, -2.95, -3.38, -3.12, -3.2, -3.2];
  function cat(K, T) {
    var n = KT.length, i = 0;
    if (T <= KT[0]) return K[0];
    if (T >= KT[n - 1]) return K[n - 1];
    while (i < n - 2 && T > KT[i + 1]) i++;
    var t0 = KT[i], t1 = KT[i + 1], u = (T - t0) / (t1 - t0);
    var p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(n - 1, i + 2)];
    var m1 = (p2 - p0) / (KT[Math.min(n - 1, i + 1)] - KT[Math.max(0, i - 1)]) * (t1 - t0);
    var m2 = (p3 - p1) / (KT[Math.min(n - 1, i + 2)] - KT[i]) * (t1 - t0);
    var u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
  }

  /* 船体が水面を横切る所から、白い水を投げ上げる */
  function emergeSpray(dt, T, P) {
    var k, n = Math.round(110 * dt * P * U.sstep(0.35, 0.7, T) * (1 - U.sstep(2.1, 2.8, T)));
    var Z = SUB.Z;
    for (k = 0; k < n; k++) {
      var u = rnd() * 40, r = SUB.rad(u);
      SUB.toWorld(u, -r, wpA);
      SUB.toWorld(u, SUB.deckTop(u) || r, wpB);
      var near = Math.abs(wpA.Y) < 2.5;
      if (wpB.Y > 0.5 && wpA.Y > 0.2) {
        var yy = wpA.Y + rnd() * (wpB.Y - wpA.Y) * 0.5;
        F.drop(wpA.X + (rnd() - 0.5) * 1.5, yy, Z - SUB.R * (0.6 + rnd() * 0.4), (rnd() - 0.5) * 1.2, -rnd() * 1.5, -rnd() * 1.5, 0.16 + rnd() * 0.3, 2.5);
      }
      if (near || (wpA.Y < 0 && wpB.Y > -0.5)) {
        var side = rnd() < 0.6 ? -1 : 1, vy = 3 + rnd() * 6 * (1 - T / 2.6);
        if (rnd() < 0.45) F.blob(wpA.X + (rnd() - 0.5) * 3, Math.max(0, wpA.Y), Z + side * (SUB.R + 0.5), (rnd() - 0.6) * 3, vy, side * (1 + rnd() * 2), 0.9 + rnd() * 1.3, 1.1 + rnd() * 0.8, 1.0);
        for (var q = 0; q < 5; q++) F.drop(wpA.X + (rnd() - 0.5) * 3, Math.max(0.2, wpA.Y), Z + side * SUB.R, (rnd() - 0.6) * 4, vy + rnd() * 4, side * rnd() * 3, 0.1 + rnd() * 0.25, 3);
      }
    }
  }

  /* へさきが落ちて海面をたたく：大きな水しぶき（強さ P） */
  function slam(P) {
    var Z = SUB.Z, k, nb = Math.round(52 * P), nd = Math.round(620 * Math.min(P, 1.4)), pk = Math.min(1.25, P);
    for (k = 0; k < nb; k++) {
      var u = 1 + rnd() * 40, side = rnd() < 0.55 ? -1 : 1;
      SUB.toWorld(u, 0, wpA);
      var power = 1 - u / 46;
      var vy = ((7 + rnd() * 8) * power + 2.5) * pk;
      F.blob(wpA.X + (rnd() - 0.5) * 2, 0.3 + rnd(), Z + side * (SUB.R + 0.3 + rnd()), (rnd() - 0.55) * 5, vy, side * (1.5 + rnd() * 3.5),
        2.0 + rnd() * 2.6 * power * pk, 1.5 + rnd() * 1.0, 2.2);
    }
    for (k = 0; k < nd; k++) {
      var u2 = rnd() * 42, side2 = rnd() < 0.5 ? -1 : 1, pw = 1 - u2 / 50;
      SUB.toWorld(u2, 0, wpA);
      F.drop(wpA.X + (rnd() - 0.5) * 2, 0.5 + rnd() * 3, Z + side2 * (SUB.R + rnd() * 1.5), (rnd() - 0.6) * 8, ((6 + rnd() * 13) * pw + 2) * pk, side2 * (1 + rnd() * 6), 0.12 + rnd() * 0.38, 4);
    }
    for (k = 0; k < Math.round(9 * P); k++) {
      SUB.toWorld(2 + rnd() * 32, 0, wpA);
      F.mist(wpA.X, 2 + rnd() * 5, Z - 6 - rnd() * 4, 5 + rnd() * 5, 4 + rnd() * 2.5);
    }
    SUB.toWorld(14, 0, wpA);
    SE.addRing(wpA.X, Z, { r0: 8, v: 7, lam: 11, amp: 0.55 * P * P, w: 5, life: 14, grow: 0.5 });
    SE.addRing(wpA.X + 8, Z, { r0: 4, v: 4.5, lam: 6, amp: 0.3 * P, w: 3, life: 12, grow: 0.4 });
    A.slam(P);
    O.onSlam(P, G.grade);
    if (G.grade === 'great') {
      F.rainbow = 1; F.rbX = SUB.X - 16; F.rbZ = SUB.Z - 8;
      O.cheer(); O.happy(); O.later(0.5, A.sparkle);
    }
    if (G.grade === 'jump') O.later(2.4, function () { shoreSplash(1.3); });
    else if (G.grade === 'rush' && rnd() < 0.5) O.later(3, function () { shoreSplash(0.8); });
  }
  /* 大きな波が、カメラのいる岸の岩にあたる：しぶきが上がって、レンズに水滴 */
  function shoreSplash(power) {
    var k;
    for (k = 0; k < Math.round(14 * power); k++) {
      var X = (rnd() - 0.5) * 30, Z = 17 + rnd() * 9;
      F.blob(X, 3.5 + rnd() * 2, Z, (rnd() - 0.5) * 2, 5.5 + rnd() * 3 * power, -rnd() * 1.5, 1.1 + rnd() * 1.3, 1.5, 1.2);
    }
    for (k = 0; k < Math.round(150 * power); k++) {
      var X2 = (rnd() - 0.5) * 34, Z2 = 16 + rnd() * 10;
      F.drop(X2, 4 + rnd() * 2, Z2, (rnd() - 0.5) * 3, 5 + rnd() * 5 * power, -rnd() * 2, 0.04 + rnd() * 0.1, 2.5);
    }
    A.shore();
    O.later(0.5, function () { L.splash(Math.round(7 + 9 * power), power); });
    if (!G.mess) { G.mess = true; G.fixAct = 0; G.messT = 0; }
  }
  G.shoreSplash = shoreSplash;

  /* 浮かんでいるとき：波にあわせてゆっくりゆれる */
  function floatOnWaves(dt) {
    var hb = SE.height(SUB.X - 25, SUB.Z, G.t), hs = SE.height(SUB.X + 25, SUB.Z, G.t);
    SUB.Y = U.approach(SUB.Y, -3.2 + (hb + hs) * 0.5 * 0.8, 1.2, dt);
    SUB.th = U.approach(SUB.th, (hb - hs) / 50 * 0.6 - G.cruiseV * 0.004, 1.2, dt);
  }

  /* ---------- 浮上（大きく）〜浮かんでいるあいだ ---------- */
  function updateBreach(dt) {
    G.T += dt;
    var T = G.T, P = G.P, d = SE.dome, k;
    if (G.phase === 'breach') {
      SUB.th = cat(KTH, T) * P;
      SUB.Y = cat(KY, T) + (G.grade === 'jump' ? 2.4 * Math.sin(Math.PI * U.sat(T / 3.3)) : 0);
      SUB.X = G.bx - Math.min(T, 8) * 0.25 * P;
      if (T > 7.2) floatOnWaves(dt);
    } else floatOnWaves(dt);
    d.A = U.approach(d.A, T < 0.6 ? 3.2 * Math.min(1.2, P) : 0, T < 0.6 ? 3 : 1.4, dt);
    d.boil = U.approach(d.boil, T < 1.2 ? 1 : 0, T < 1.2 ? 3 : 0.12, dt);
    d.slick = U.approach(d.slick, 0, 0.2, dt);
    SUB.shadowA = U.approach(SUB.shadowA, T < 2 ? 0.55 : 0.25, 1, dt);
    if (T < 0.9 && rnd() < dt * 18 * P) F.burst(d.X + (rnd() - 0.5) * d.Rx, d.Z + (rnd() - 0.5) * d.Rz * 0.7, 1.5 + rnd() * 2.5);
    if (T < 0.7 && rnd() < dt * 10 * P) {
      F.blob(d.X + (rnd() - 0.5) * 16, 0, SUB.Z + (rnd() - 0.7) * 6, (rnd() - 0.5) * 2, 2 + rnd() * 3.5, -rnd() * 2, 1.4 + rnd() * 1.4, 1.1, 1.0);
    }
    emergeSpray(dt, T, P);
    if (!G.sailOut && T > 1.0) {
      G.sailOut = true;
      for (k = 0; k < Math.round(8 * P); k++) {
        SUB.toWorld(19 + rnd() * 12, 6 + rnd() * 3, wpA);
        F.blob(wpA.X, Math.max(0.5, wpA.Y), SUB.Z - SUB.R * 0.4, (rnd() - 0.5) * 3, 3 + rnd() * 4, -1 - rnd() * 2, 1.1 + rnd() * 1.2, 1.3, 0.9);
      }
    }
    if (!G.slammed && T > 3.18) { G.slammed = true; slam(P); }
    F.sheet = T < 1.0 ? 0 : T < 3.4 ? U.sstep(1.0, 1.6, T) : Math.exp(-(T - 3.4) / 3.2);
    F.cascade = U.sstep(3.0, 4.2, T) * (T < 18 ? 1 : Math.max(0, 1 - (T - 18) / 30)) * 0.9;
    F.wash = U.sstep(2.6, 3.6, T) * (0.45 + 0.55 * Math.exp(-(T - 3.6) / 8)) * (1 - 0.4 * U.sstep(0, 1, G.S));
    A.setBoil(Math.max(0, 1 - T / 1.5));
    if (G.phase === 'breach' && T > 7.5) toSurfaced();
    SUB.mast = U.sstep(10, 16, T);
    SUB.scope = U.approach(SUB.scope, T > 12 ? 0.55 : 1, 0.4, dt);
  }
  /* ---------- 浮上（ゆっくり、ぷかっ） ---------- */
  function updatePop(dt) {
    G.T += dt;
    var T = G.T, u = U.sat(T / 3.6), d = SE.dome;
    if (G.phase === 'pop') {
      var e = 1 - Math.pow(1 - u, 3) + 0.08 * Math.sin(u * Math.PI);
      SUB.Y = U.lerp(G.popY0, -3.2, e);
      SUB.th = U.lerp(G.popTh0, 0, U.smooth(u)) + 0.015 * Math.sin(T * 2.6) * (1 - u);
      if (T > 3.9) toSurfaced();
    } else floatOnWaves(dt);
    d.A = U.approach(d.A, 0, 1.5, dt); d.boil = U.approach(d.boil, T < 0.6 ? 0.5 : 0, 0.8, dt); d.slick = U.approach(d.slick, 0, 0.3, dt);
    SUB.shadowA = U.approach(SUB.shadowA, 0.25, 1, dt);
    if (T > 0.8 && T < 2.2 && rnd() < dt * 3) { SUB.toWorld(4 + rnd() * 60, 0, wpA); F.foam(wpA.X, SUB.Z - SUB.R - rnd() * 2, 2 + rnd() * 2.5, 14, 0.55); }
    F.sheet = 0.55 * U.sstep(0.9, 1.6, T) * Math.exp(-Math.max(0, T - 1.6) / 2.5);
    F.cascade = 0.7 * U.sstep(1.3, 2.4, T) * (T < 12 ? 1 : Math.max(0, 1 - (T - 12) / 25));
    F.wash = U.sstep(0.8, 2, T) * (0.4 + 0.5 * Math.exp(-Math.max(0, T - 2) / 6)) * (1 - 0.4 * U.sstep(0, 1, G.S));
    A.setBoil(0);
    SUB.mast = U.sstep(6, 11, T);
    SUB.scope = U.approach(SUB.scope, T > 8 ? 0.55 : 1, 0.4, dt);
  }
  /* ---------- 海の上で進む ---------- */
  function cruise(dt) {
    var dx = G.tx - SUB.X, want = U.clamp(dx * 0.35, -2.6, 2.6);
    if (Math.abs(dx) < 0.3) want = 0;
    G.cruiseV = U.approach(G.cruiseV, want, 0.7, dt);
    SUB.X += G.cruiseV * dt;
    var sp = Math.abs(G.cruiseV);
    if (sp > 0.35) {
      G.wakeT -= dt;
      if (G.wakeT <= 0) {
        G.wakeT = 0.22;
        var fwd = G.cruiseV < 0;
        SUB.toWorld(fwd ? 1 : 83, 0, wpA);
        F.foam(wpA.X + (fwd ? -1.2 : 1.2), SUB.Z - SUB.R - 0.4, 1.2 + sp * 0.7, 7, 0.65);
        SUB.toWorld(fwd ? 84 : 0, 0, wpA);
        F.foam(wpA.X + (fwd ? 2 : -2), SUB.Z - SUB.R * 0.5, 2.2 + sp * 0.5, 14, 0.45);
        if (rnd() < 0.3) SE.addRing(wpA.X, SUB.Z, { r0: 2, v: 2, lam: 3, amp: 0.04 * sp, w: 1.5, life: 5 });
      }
      F.wash = Math.max(F.wash, 0.55 * sp / 2.6);
    }
  }

  /* ---------- 海の中 ---------- */
  function sneakUpdate(dt, R) {
    var o = G.sneak;
    G.sneakT += dt;
    if (!G.deep && !G.peekDone) G.tx = U.clamp(o.X + 19.4, R.smin, R.smax);
    SUB.scopeTop(wpA);
    var reach = o.kind === 'boat' ? 8.5 : 5;
    if (!G.peekDone && SUB.scope > 0.85 && wpA.Y > 0.3 && Math.abs(wpA.X - o.X) < reach) {
      G.peekDone = true; G.sneakT = 0;
      var res = O.peek(o, G);
      for (var k = 0; k < res.length; k++) B.got(res[k]);
    }
    if ((G.peekDone && G.sneakT > 5) || (!G.peekDone && G.sneakT > 25)) {
      G.sneak = null; G.hover = 0; G.hoverWait = 4;
      G.tx = U.clamp(SUB.X, R.min, R.max);
    }
  }
  function updateUnder(dt) {
    var d = SE.dome, k, R = xr();
    G.hover += dt;
    if (G.deep) G.deepT += dt;
    /* 上下：吹きこみ（さわる）で上へ、長押しで下へ。さわらなければ、ゆっくり浮いてくる */
    if (G.holding) G.vy = Math.max(-3.5, G.vy - 3.4 * dt);
    else if (G.sneak && !G.deep) G.vy = U.approach(G.vy, U.clamp((YSCOPE - SUB.Y) * 0.55, -2.4, 2.4), 1.6, dt);
    else G.vy += (driftV() - G.vy) * (1 - Math.exp(-dt / 1.2));
    if (!G.armed && !G.holding) G.vy = Math.min(G.vy, -1.3);
    SUB.Y += G.vy * dt;
    if (SUB.Y < YBOTTOM) { SUB.Y = YBOTTOM; G.vy = Math.max(0, G.vy); }
    if (!G.armed && SUB.Y < YARM) G.armed = true;
    /* 深すぎる：暗くて何も見えない（丸窓が紺色になり、あかりがつく） */
    if (!G.deep && SUB.Y < YTOODEEP) { G.deep = true; G.deepT = 0; G.ping = 2.5; B.got('deep'); A.sonar(); }
    if (G.deep) {
      G.ping -= dt; if (G.ping <= 0) { G.ping = 4.5; A.sonar(); }
      if (SUB.Y > YOK) { G.deep = false; A.chime(); G.hover = 0; G.hoverWait = 0; }
    }
    /* 横：目当ての所へ（深すぎるときは、見えないので動けない） */
    var spd = G.deep ? 0 : G.sneak ? 5 : (SUB.Y < -30 ? 2.2 : 3.2), dx = G.tx - SUB.X, mv = U.clamp(dx, -spd * dt, spd * dt);
    SUB.X += mv;
    var vx = mv / Math.max(dt, 1e-4);
    SUB.th = U.approach(SUB.th, 0.06 + 0.05 * U.clamp(G.vy / 2.5, -1.6, 1), 1.2, dt);
    /* 海面のようす：速く浮くほど大きく盛り上がり、泡立つ */
    var p = U.sat((SUB.Y + 42) / 29), sp = U.smooth(p), rise = U.sat(G.vy / 1.1), rush = rushLevel(), near = SUB.Y > -45 ? 1 : 0;
    d.X = SUB.X - 8; d.Z = SUB.Z;
    d.A = U.approach(d.A, near * (0.15 + 2.35 * sp) * (0.2 + 0.8 * rise) * (1 + 0.35 * rush) * (G.armed ? 1 : 0), 0.9, dt);
    d.Rx = 26 + 10 * p; d.Rz = 14 + 6 * p;
    d.boil = U.approach(d.boil, near * ((0.12 + 0.75 * p) * (0.3 + 0.7 * rise) + 0.5 * rush), 1.2, dt);
    d.slick = U.approach(d.slick, near * (0.35 + 0.6 * p) * (G.armed ? 1 : 0.3), 1, dt);
    SUB.shadowA = U.approach(SUB.shadowA, 0.5 * U.sstep(-36, -20, SUB.Y), 1.5, dt);
    SUB.scope = U.approach(SUB.scope, U.sstep(-18, -15.8, SUB.Y), 3, dt);
    SUB.mast = U.approach(SUB.mast, 0, 2.5, dt);
    SUB.lights = U.approach(SUB.lights, 0, 2, dt);
    F.sheet = U.approach(F.sheet, 0, 1.5, dt); F.cascade = U.approach(F.cascade, 0, 1.2, dt); F.wash = U.approach(F.wash, 0, 1, dt);
    A.setPour(Math.max(F.sheet, F.cascade * 0.7));
    if (near && G.armed) {
      var act = (0.25 + 0.75 * rise) * (1 + rush);
      if (rnd() < (0.5 + 5 * p) * act * dt) F.burst(d.X + (rnd() - 0.5) * d.Rx * 1.1, d.Z + (rnd() - 0.5) * d.Rz * 0.9, 0.6 + 1.8 * p * rnd() + 0.4);
      if (rnd() < (0.2 + 1.6 * p) * act * dt) F.foam(d.X + (rnd() - 0.5) * d.Rx, d.Z + (rnd() - 0.5) * d.Rz * 0.8, 3 + 5 * p * rnd(), 16, 0.5 + 0.3 * p);
      G.domeRing -= dt * (0.3 + 0.7 * rise);
      if (G.domeRing <= 0) { G.domeRing = 3.2 - 1.6 * p; SE.addRing(d.X, d.Z, { r0: d.Rx * 0.5, v: 3, lam: 7, amp: (0.06 + 0.1 * p) * (0.4 + 0.6 * rise), w: 4, life: 9, grow: 0.3 }); }
    }
    /* 深いところで止まっていると、ときどき小さな泡（ここにいるよ） */
    if (SUB.Y < -36 && !G.deep && rise < 0.2) {
      G.hint -= dt;
      if (G.hint <= 0) { G.hint = 1.8 + rnd() * 1.2; F.burst(d.X + (rnd() - 0.5) * 10, d.Z + (rnd() - 0.5) * 6, 0.5 + rnd() * 0.4); }
    }
    /* 空気を抜いているあいだ：上で泡がはじける */
    if (G.holding && rnd() < dt * 5) F.burst(SUB.X - 20 + rnd() * 40, SUB.Z + (rnd() - 0.5) * 8, 0.8 + rnd() * 1.4);
    /* 水面から潜りはじめ：タンクの空気がプシューと吹き出す */
    if (G.ventT < 1.5) {
      G.ventT += dt;
      var vk = 1 - G.ventT / 1.5;
      for (k = 0; k < Math.round(60 * dt * vk + rnd()); k++) {
        var uu = 8 + rnd() * 52;
        SUB.toWorld(uu, SUB.deckTop(uu) || SUB.rad(uu), wpA);
        if (wpA.Y > 0.2) F.drop(wpA.X + (rnd() - 0.5), wpA.Y, SUB.Z - 1, (rnd() - 0.5) * 1.5, 5 + rnd() * 5 * vk, (rnd() - 0.5), 0.06 + rnd() * 0.12, 2);
      }
      if (rnd() < dt * 8 * vk) { SUB.toWorld(10 + rnd() * 45, SUB.DECK, wpA); if (wpA.Y > 0) F.mist(wpA.X, wpA.Y + 2, SUB.Z - 3, 3 + rnd() * 2, 2.5); }
    }
    /* 潜望鏡が水を切る：小さな白い羽。横に動くと、うしろに泡の筋 */
    if (SUB.scope > 0.05) {
      SUB.toWorld(SUB.scopeU(), SUB.SAIL.top + 4.6 * SUB.scope, wpA);
      if (wpA.Y > 0) {
        if (rnd() < dt * 20) F.drop(wpA.X + 0.2, 0.1, SUB.Z - 0.5, 0.5 + rnd(), 0.8 + rnd() * 1.5, -rnd(), 0.07 + rnd() * 0.06, 1.5);
        if (rnd() < dt * (2 + Math.abs(vx) * 3)) F.foam(wpA.X - Math.sign(vx || 1) * 1.5, SUB.Z - 0.5, 0.9 + rnd() * 0.6 + Math.abs(vx) * 0.3, 7, 0.6);
      }
    }
    A.setBoil(near * (0.15 + 0.85 * p) * (0.25 + 0.75 * rise) * (G.armed ? 1 : 0) + 0.3 * rush);
    if (G.sneak) sneakUpdate(dt, R);
    if (G.armed && SUB.Y >= YTOP) startSurface();
  }

  /* ================= 毎フレーム ================= */
  G.update = function (dt) {
    G.t += dt; G.idle += dt;
    var d = SE.dome, k;
    for (k = G.rings.length - 1; k >= 0; k--) { G.rings[k].t += dt; if (G.rings[k].t > 0.9) G.rings.splice(k, 1); }

    if (G.phase === 'calm') {
      /* はじめ：何もしないと、沖の一か所でときどき小さな泡（ここに何かいる？）。6秒で動きだす */
      d.X = SUB.X - 8; d.Z = SUB.Z;
      G.hint -= dt;
      if (G.t > 2.5 && G.hint <= 0) { G.hint = 1.8 + rnd() * 1.2; F.burst(d.X + (rnd() - 0.5) * 10, d.Z + (rnd() - 0.5) * 6, 0.5 + rnd() * 0.4); }
      if (G.t > 6) start();
    }
    if (G.phase === 'under') updateUnder(dt);
    else if (G.phase === 'breach' || (G.phase === 'surfaced' && G.grade !== 'pop')) updateBreach(dt);
    else if (G.phase === 'pop' || G.phase === 'surfaced') updatePop(dt);
    if (G.phase === 'surfaced') cruise(dt);
    if (G.phase !== 'under') A.setPour(Math.max(F.sheet, F.cascade * 0.7));

    /* 余韻：浮上してから夕日へ。波は静かに。灯りがともる */
    if (G.dayT >= 0) G.dayT += dt;
    G.S = U.smooth(U.sat((G.dayT - 14) / 50));
    G.calmK = U.approach(G.calmK, 1, 0.25, dt);
    G.waveE = Math.max(0, G.waveE - dt * 0.02);
    SE.calm = (1 - 0.5 * G.S) * (1 + 1.6 * Math.min(1.5, G.waveE)) * G.calmK;
    if (G.phase !== 'under') SUB.lights = U.approach(SUB.lights, U.sstep(0.62, 0.95, G.S), 1, dt);
    SB.island.light = U.sstep(0.72, 1, G.S);
    if (G.S > 0.97 && !G.sunsetGot) { G.sunsetGot = true; B.got('sunset'); }
    /* 大波：浮いたり潜ったりをくりかえすと、波が大きくなって岸の岩にザッパーン */
    if (G.waveE > 1.0 && !G.wavesGot) { G.wavesGot = true; B.got('waves'); var dk = O.by.duck; if (dk && dk.st !== 'ride') { dk.hopV = 2.5; A.squeak(0); } }
    if (G.waveE < 0.5) G.wavesGot = false;
    if (G.waveE > 0.95) { G.shoreT -= dt; if (G.shoreT <= 0) { G.shoreT = 6 + rnd() * 3; shoreSplash(0.6 + 0.4 * Math.min(1, G.waveE - 0.95)); } }
    else G.shoreT = Math.max(G.shoreT, 2.5);
    /* 余韻のあいだ、船のまわりにときどき細かな泡 */
    if (G.phase === 'surfaced' && G.T > 8 && rnd() < dt * 0.8 * (1 - G.S * 0.7)) { SUB.toWorld(5 + rnd() * 60, 0, wpA); F.foam(wpA.X, SUB.Z - SUB.R - rnd() * 3, 1.5 + rnd() * 2, 14, 0.45); }
    /* 散らかったのが元にもどった？（自分で直したら「直った！」） */
    if (G.mess) {
      G.messT += dt;
      if (G.messT > 3 && G.phase !== 'breach' && !O.mess() && !L.drops.length) {
        G.mess = false;
        if (G.fixAct >= 2) { B.got('fixed'); O.thanks(); }
      }
    }
    /* ずっと見ていて、しばらくさわらなければ、暗くなって最初にもどる */
    if (G.dayT > 110 && G.idle > 25 && G.fadeDir === 0 && G.phase === 'surfaced') G.fadeDir = 1;
    if (G.fadeDir > 0) {
      G.fade = Math.min(1, G.fade + dt / 3);
      if (G.fade >= 1) { G.init(); G.fadeDir = -1; }
    } else if (G.fadeDir < 0) {
      G.fade = Math.max(0, G.fade - dt / 2.5);
      if (G.fade <= 0) G.fadeDir = 0;
    }
  };
})(window);
