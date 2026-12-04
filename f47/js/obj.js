/* 潜水艦の浮上 — 海に浮かぶもの・鳥。
   漁船（漁師さんと黄色い帽子）、遠くのヨット、ブイ（カモメがとまる）、大きな浮き輪、大きなアヒル。
   ぜんぶ海の上の座標（X, Y, Z）で、波に乗って上下する。ゆれ（rock）は少しずつおさまる。
   さわると反応し、潜望鏡でのぞくと特別な反応をする。浮上した船の上に乗ったり、とばされたりもする。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, K = SB.sky, SE = SB.sea, SUB = SB.sub, F = SB.fx, A = SB.audio;
  var rnd = Math.random, TAU = Math.PI * 2;
  var O = SB.obj = { list: [], gulls: [], hearts: [], by: {}, hat: null, timers: [] };
  var wp = {}, wq = {};

  /* 見える横幅の半分（距離 Z で） */
  function halfW(Z) { return cam.cx * Z / cam.f; }
  O.halfW = halfW;

  /* ---------- 種類ごとの決まり ---------- */
  var KIND = {
    boat: { r: 6.5, cy: 2.0, rockW: 2.3, lift: true, peek: true },
    sail: { r: 7, cy: 5, rockW: 1.7, lift: false, peek: false },
    buoy: { r: 3.4, cy: 1.5, rockW: 3.1, lift: false, peek: true },
    ring: { r: 3.2, cy: 0.3, rockW: 3.3, lift: false, peek: true },
    duck: { r: 3.4, cy: 1.6, rockW: 2.7, lift: true, peek: true }
  };

  function mk(kind, xf, Z) {
    var o = {
      kind: kind, k: KIND[kind], xf: xf, bz: Z, Z: Z, bx: xf * halfW(Z), X: 0, Y: 0, vx: 0, vz: 0, hop: 0, hopV: 0,
      ang: 0, rock: 0, rockPh: rnd() * TAU, st: 'float', face: xf < 0 ? 1 : -1, flip: 0, flipT: 0,
      u: 0, vX: 0, vY: 0, spin: 0, lift: 0, z0: Z, hula: 0, hulaV: 0, t: 0, boop: 0, tack: 1, tackT: 1
    };
    o.X = o.bx;
    if (kind === 'boat') o.fm = { wave: 0, jump: 0, jumpV: 0, hold: 0, glow: 0 };
    O.list.push(o); O.by[kind] = o;
    return o;
  }

  /* 回ごとに、漁船とアヒルの場所が入れかわり、少しずつずれる */
  O.init = function (round) {
    O.list.length = 0; O.gulls.length = 0; O.hearts.length = 0; O.timers.length = 0; O.by = {};
    var r = U.rng(round * 7919 + 13), sw = round % 2 === 0, j = function (a) { return (r() - 0.5) * a; };
    mk('sail', -0.62 + j(0.2), 520 + j(60));
    mk('buoy', 0.5 + j(0.08), 212);
    mk(sw ? 'duck' : 'boat', -0.84 + j(0.04), sw ? 173 : 168);
    mk('ring', -0.36 + j(0.08), 158);
    mk(sw ? 'boat' : 'duck', 0.84 + j(0.04), sw ? 168 : 173);
    O.hat = { st: 'on', X: 0, Y: 0, Z: 0, vx: 0, vy: 0, ang: 0, spin: 0, t: 0 };
    /* カモメ：たいていはブイの上、ときどき漁船の帆柱の上 */
    O.gulls.push(newGull('perch', round % 3 === 2 ? 'boat' : 'buoy'));
    O.update(0.001, 0);
  };
  O.resize = function () {
    for (var n = 0; n < O.list.length; n++) { var o = O.list[n]; o.bx = o.xf * halfW(o.bz); }
  };

  /* ---------- 色（光の当たり方で、午後は明るく、夕方は逆光で暗く・だいだい色のふち） ---------- */
  var BASE = {
    white: [0.95, 0.95, 0.93], white2: [0.82, 0.84, 0.85], red: [0.85, 0.2, 0.17], blue: [0.16, 0.36, 0.7], navy: [0.1, 0.15, 0.3],
    win: [0.12, 0.17, 0.24], dark: [0.13, 0.13, 0.15], orange: [1, 0.48, 0.1], yellow: [1, 0.84, 0.16], yellow2: [0.9, 0.68, 0.1],
    beak: [1, 0.5, 0.08], jacket: [0.96, 0.42, 0.12], skin: [0.96, 0.76, 0.6], gray: [0.58, 0.62, 0.66], sailc: [0.98, 0.96, 0.9],
    pink: [1, 0.5, 0.65], wood: [0.55, 0.38, 0.22], black: [0.08, 0.08, 0.1], hull2: [0.2, 0.42, 0.62]
  };
  var C = {}, LM = [1, 1, 1], RIM = '', dusk = 0;
  function prep() {
    var p = K.pal; if (!p) return;
    var S = K.S < 0 ? 0 : K.S, sunK = p.sunI * 0.42 * (1 - 0.6 * U.sstep(0.3, 1, S));
    LM = [p.amb[0] * 0.92 + p.sun[0] * sunK, p.amb[1] * 0.92 + p.sun[1] * sunK, p.amb[2] * 0.92 + p.sun[2] * sunK];
    for (var k in BASE) { var b = BASE[k]; C[k] = U.css([b[0] * LM[0], b[1] * LM[1], b[2] * LM[2]]); }
    RIM = U.css(U.mix3(p.glow, p.sun, 0.5), 0.55 * U.sstep(0.2, 1, S) + 0.18);
    dusk = U.sstep(0.6, 0.95, S);
  }

  /* ---------- 動かす ---------- */
  function seaH(X, Z, t) { return SE.height(X, Z, t); }
  O.followPoint = function (out) {
    var G = SB.game;
    if (G && G.phase === 'surfaced') { SUB.toWorld(-6, 0, out); out.Z = SUB.Z - 7; }
    else if (SUB.scope > 0.5) { SUB.scopeTop(out); out.X += 6; out.Z = SUB.Z - 6; }
    else { out.X = SUB.X - 30; out.Z = SUB.Z - 7; }
    return out;
  };
  var fp = {};
  function floatUpdate(o, dt, t, G) {
    var tx = o.bx, tz = o.bz, k = 0.035;
    if (o.st === 'follow') { O.followPoint(fp); tx = fp.X; tz = fp.Z; k = 0.25; }
    o.vx += ((tx - o.X) * k - o.vx * 0.5) * dt;
    o.vz += ((tz - o.Z) * k - o.vz * 0.5) * dt;
    var sp = Math.sqrt(o.vx * o.vx + o.vz * o.vz), mx = o.st === 'follow' ? 2.2 : 3;
    if (sp > mx) { o.vx *= mx / sp; o.vz *= mx / sp; }
    /* 浮かんでいる潜水艦の船体に押される */
    if (SUB.Y > -10 && Math.abs(o.Z - SUB.Z) < 13 && o.X > SUB.X - 44 && o.X < SUB.X + 42) o.vz -= 4 * dt;
    o.X += o.vx * dt; o.Z += o.vz * dt;
    if (o.Z < 120) o.Z = 120;
    var h = seaH(o.X, o.Z, t), hl = seaH(o.X - 1.6, o.Z, t), hr = seaH(o.X + 1.6, o.Z, t);
    o.Y = h;
    o.rock *= Math.exp(-dt / 24);
    if (o.rock < 0.002) o.rock = 0;
    var wv = G ? Math.max(0, G.waveE - 0.3) : 0;
    o.rockPh += dt * o.k.rockW * (1 + 0.25 * o.rock);
    var surf = o.kind === 'duck' && G && G.waveE > 1.1 ? 2.4 : 1;
    o.ang = Math.atan((hr - hl) / 3.2) * surf + (o.rock + 0.03 * wv) * Math.sin(o.rockPh);
    if (o.kind === 'sail') o.ang *= 0.6;
    if (o.st === 'follow' && Math.abs(o.vx) > 0.3) o.face = o.vx < 0 ? -1 : 1;
  }
  function airUpdate(o, dt, t) {
    o.vY -= 9.81 * dt;
    o.X += o.vX * dt; o.Y += o.vY * dt; o.Z += o.vz * dt; o.ang += o.spin * dt;
    var h = seaH(o.X, o.Z, t);
    if (o.Y < h && o.vY < 0) {
      splashAt(o.X, o.Z, o.kind === 'boat' ? 2 : 1);
      o.st = 'float'; o.vx = o.vX * 0.3; o.vz = 0; o.rock = Math.max(o.rock, 0.22); o.Y = h; o.ang = 0;
      if (o.kind === 'duck' && o.flipNext) { o.flip = 1; o.flipT = 0; }
      o.flipNext = false;
    }
  }
  function rideUpdate(o, dt, t) {
    var w = SUB.deckTop(o.u) || SUB.rad(o.u);
    SUB.toWorld(o.u, w, wp);
    var h = seaH(wp.X, o.z0, t);
    o.lift = U.approach(o.lift, wp.Y > h + 0.2 ? 1 : 0, 3, dt);
    o.X = wp.X; o.Y = Math.max(h, wp.Y);
    o.Z = U.lerp(o.z0, SUB.Z - (o.kind === 'boat' ? 2.6 : 2.0), U.smooth(o.lift));
    o.ang = U.lerp(o.ang, SUB.th, U.sat(dt * 6));
    /* 潜水艦が沈むと、ふわっと浮いてはなれる */
    if (o.lift > 0.5) o.rode = true;
    if (o.rode && wp.Y < seaH(o.X, o.Z, t) + 0.05) {
      o.st = 'float'; o.rode = false; o.Z = SUB.Z - 6; o.vz = -1.2; o.rock = Math.max(o.rock, 0.1);
      A.plop(1.2, (cam.px(o.X, o.Z) / cam.W - 0.5));
    }
  }
  function scopeUpdate(o, dt, t) {
    var top = SUB.SAIL.top + 4.6 * SUB.scope;
    SUB.toWorld(SUB.scopeU(), Math.max(SUB.SAIL.top + 0.35, top - 1.3), wp);
    o.ang = SUB.th * 0.5 + 0.12 * Math.sin(o.hula) * Math.min(1, o.hulaV);
    o.hula += dt * (2 + 10 * o.hulaV); o.hulaV *= Math.exp(-dt / 2.5);
    /* はじめは、ぴょーんと跳んで潜望鏡にはまる */
    if (o.bl < 1) {
      o.bl = Math.min(1, o.bl + dt * 1.1);
      var s = U.smooth(o.bl);
      o.X = U.lerp(o.fX, wp.X, s); o.Y = U.lerp(o.fY, wp.Y, s) + Math.sin(Math.PI * o.bl) * 3; o.Z = U.lerp(o.fZ, SUB.Z - 0.4, s);
      o.ang += Math.sin(Math.PI * o.bl) * 0.6;
      return;
    }
    o.X = wp.X; o.Y = wp.Y; o.Z = SUB.Z - 0.4;
    var h = seaH(o.X, SUB.Z - 3, t);
    if (o.Y < h - 0.4) {
      o.st = 'float'; o.Z = SUB.Z - 6; o.vz = -1.5; o.Y = h; o.rock = 0.12; A.boing();
    }
  }

  O.update = function (dt, t) {
    var G = SB.game, n;
    for (n = 0; n < O.list.length; n++) {
      var o = O.list[n];
      o.t += dt;
      if (o.st === 'float' || o.st === 'follow') floatUpdate(o, dt, t, G);
      else if (o.st === 'air') airUpdate(o, dt, t);
      else if (o.st === 'ride') rideUpdate(o, dt, t);
      else if (o.st === 'scope') scopeUpdate(o, dt, t);
      /* ぴょんと跳ねる */
      if (o.hop > 0 || o.hopV > 0) { o.hopV -= 9.81 * dt; o.hop += o.hopV * dt; if (o.hop < 0) { o.hop = 0; o.hopV = 0; } }
      o.boop = Math.max(0, o.boop - dt);
      if (o.flip > 0) { o.flipT += dt; if (o.flipT > 25 && o.flip >= 1) O.unflip(o, true); }
      if (o.flipping) { o.flip = Math.max(0, o.flip - dt * 1.6); if (o.flip <= 0) o.flipping = false; }
      if (o.kind === 'sail') { o.tack = U.approach(o.tack, o.tackT, 1.6, dt); o.bx += 0.25 * dt * (o.tackT > 0 ? 1 : -1); if (Math.abs(o.bx) > halfW(o.bz) * 1.2) o.tackT = o.bx > 0 ? -1 : 1; }
      if (o.fm) {
        var fm = o.fm;
        fm.wave = Math.max(0, fm.wave - dt); fm.hold = Math.max(0, fm.hold - dt);
        if (fm.jump > 0 || fm.jumpV > 0) { fm.jumpV -= 9.81 * dt; fm.jump += fm.jumpV * dt; if (fm.jump < 0) { fm.jump = 0; fm.jumpV = 0; } }
        if (o.rock > 0.1) fm.hold = 0.5;
        fm.glow = U.approach(fm.glow, dusk, 0.5, dt);
      }
    }
    hatUpdate(dt, t);
    gullsUpdate(dt, t);
    for (n = O.hearts.length - 1; n >= 0; n--) { var hh = O.hearts[n]; hh.age += dt; hh.Y += 1.6 * dt; hh.X += Math.sin(hh.age * 4 + hh.ph) * 0.6 * dt; if (hh.age > 2.2) O.hearts.splice(n, 1); }
    for (n = O.timers.length - 1; n >= 0; n--) { var tm = O.timers[n]; tm.t -= dt; if (tm.t <= 0) { O.timers.splice(n, 1); tm.fn(); } }
  };
  function later(s, fn) { O.timers.push({ t: s, fn: fn }); }
  O.later = later;

  function splashAt(X, Z, s) {
    for (var k = 0; k < 6 * s; k++) F.drop(X + (rnd() - 0.5) * s, 0.2, Z, (rnd() - 0.5) * 3, 2 + rnd() * 3 * s, (rnd() - 0.5) * 2, 0.08 + rnd() * 0.12, 1.5);
    F.blob(X, 0, Z - 0.5, 0, 1.5 + s, 0, 0.6 * s + 0.4, 0.9, 0.8);
    SE.addRing(X, Z, { r0: 0.8, v: 2, lam: 1.6, amp: 0.06 * s, w: 0.8, life: 4, grow: 0.2 });
    A.plop(s, cam.px(X, Z) / cam.W - 0.5);
  }
  function panOf(o) { return U.clamp(cam.px(o.X, o.Z) / cam.W - 0.5, -0.5, 0.5) * 1.4; }

  /* ---------- 帽子 ---------- */
  function hatUpdate(dt, t) {
    var h = O.hat, b = O.by.boat;
    if (!h || !b) return;
    h.t += dt;
    if (h.bounce) h.bounce = Math.max(0, h.bounce - dt * 1.6);
    if (h.st === 'air') {
      h.vy -= 9.81 * dt; h.X += h.vx * dt; h.Y += h.vy * dt; h.ang += h.spin * dt;
      var sh = seaH(h.X, h.Z, t);
      if (h.Y < sh && h.vy < 0) { h.st = 'float'; h.Y = sh; h.t = 0; A.plop(0.6, 0); SE.addRing(h.X, h.Z, { r0: 0.3, v: 1.2, lam: 0.7, amp: 0.03, w: 0.4, life: 3 }); }
    } else if (h.st === 'float') {
      h.Y = seaH(h.X, h.Z, t); h.X += 0.12 * dt; h.ang = 0.25 * Math.sin(t * 2.1);
      /* 長いあいだそのままなら、カモメがひろってくれる */
      if (h.t > 40 && !h.fetching) O.fetchHat(true);
    }
  }
  function knockHat(b) {
    var h = O.hat;
    if (!h || h.st !== 'on') return;
    var hp = fishHead(b, wq);
    h.st = 'air'; h.X = hp.X; h.Y = hp.Y + 0.3; h.Z = b.Z - 0.6; h.vx = (b.X < SUB.X ? -1 : 1) * (1.5 + rnd() * 1.5); h.vy = 4 + rnd() * 2; h.spin = (rnd() - 0.5) * 12; h.ang = 0; h.fetching = false;
  }
  /* 漁師さんの頭の位置（海の上の座標） */
  function fishHead(b, out) {
    var lx = 2.4 * b.face, ly = 1.35 + 1.3 + b.fm.jump, c = Math.cos(b.ang), s = Math.sin(b.ang);
    /* 画面の回転（時計回り）にあわせる */
    out.X = b.X + (lx * c + ly * s); out.Y = b.Y + b.hop + (ly * c - lx * s);
    out.Z = b.Z - 0.3;
    return out;
  }

  /* ---------- カモメ ---------- */
  function newGull(st, host) {
    var gl = { X: 0, Y: 0, Z: 200, vx: 0, vy: 0, vz: 0, st: st, host: host || null, task: null, ph: rnd() * TAU, t: 0, look: -1, cx: 0, cy: 0, cz: 0, cr: 12, ca: rnd() * TAU, dur: 0, carry: false, flap: 0 };
    if (st === 'perch' && host) { hostPoint(host, gl); gl.X = gl.tx; gl.Y = gl.ty; gl.Z = gl.tz; }
    return gl;
  }
  /* とまる場所 */
  function hostPoint(host, out) {
    var o;
    if (host === 'buoy' && (o = O.by.buoy)) {
      out.tx = o.X + Math.sin(o.ang) * 3.3; out.ty = o.Y + o.hop + 3.3 * Math.cos(o.ang); out.tz = o.Z - 0.2; return true;
    }
    if (host === 'scope') {
      if (SUB.scope < 0.5) return false;
      SUB.scopeTop(wp); out.tx = wp.X; out.ty = wp.Y + 0.12; out.tz = SUB.Z - 0.6;
      return wp.Y > seaH(wp.X, SUB.Z, SB.game ? SB.game.t : 0) + 0.5;
    }
    if (host === 'sail') {
      SUB.toWorld(27.5, SUB.SAIL.top, wp); out.tx = wp.X; out.ty = wp.Y + 0.1; out.tz = SUB.Z - 0.8;
      return wp.Y > 1.0;
    }
    if (host === 'boat' && (o = O.by.boat)) {
      var lx = -3.2 * o.face, ly = 5.9, c = Math.cos(o.ang), s = Math.sin(o.ang);
      out.tx = o.X + lx * c + ly * s; out.ty = o.Y + o.hop + ly * c - lx * s; out.tz = o.Z - 0.2; return true;
    }
    return false;
  }
  O.hostPoint = hostPoint;
  function hostTaken(host, me) { for (var k = 0; k < O.gulls.length; k++) { var q = O.gulls[k]; if (q !== me && q.host === host && (q.st === 'perch' || q.task === 'goto')) return true; } return false; }

  var tp = {};
  function gullsUpdate(dt, t) {
    for (var n = O.gulls.length - 1; n >= 0; n--) {
      var gl = O.gulls[n];
      gl.t += dt;
      if (gl.st === 'perch') {
        if (!hostPoint(gl.host, tp)) { flyOff(gl, 'circle'); continue; }
        gl.X = tp.tx; gl.Y = tp.ty; gl.Z = tp.tz; gl.flap = Math.max(0, gl.flap - dt);
        if (rnd() < dt * 0.15) gl.look = -gl.look;
        continue;
      }
      /* 飛んでいる：目的地へ */
      var tx, ty, tz, arrive = false, spd = 9;
      if (gl.task === 'goto' || gl.task === 'deliver') {
        if (gl.task === 'goto') { if (!hostPoint(gl.host, tp)) { gl.task = 'circle'; gl.dur = 4; } }
        else { fishHead(O.by.boat, wq); tp.tx = wq.X; tp.ty = wq.Y + 0.45; tp.tz = wq.Z; }
        tx = tp.tx; ty = tp.ty + 0.05; tz = tp.tz; arrive = true;
      } else if (gl.task === 'fetch') {
        var h = O.hat; tx = h.X; ty = h.Y + 0.35; tz = h.Z; arrive = true;
      }
      if (gl.task === 'circle') {
        gl.ca += dt * 0.55; gl.dur -= dt;
        tx = gl.cx + Math.cos(gl.ca) * gl.cr; ty = gl.cy + Math.sin(gl.ca * 2.3) * 1.5; tz = gl.cz + Math.sin(gl.ca) * gl.cr * 0.5;
        if (gl.dur <= 0) {
          if (gl.next === 'sail') { gl.host = 'sail'; gl.task = 'goto'; } else gl.task = gl.next || 'home';
        }
      }
      if (gl.task === 'home') {
        if (!hostTaken('buoy', gl) && O.by.buoy) { gl.host = 'buoy'; gl.task = 'goto'; } else gl.task = 'leave';
        continue;
      }
      if (gl.task === 'leave' || gl.task === 'pass') { tx = gl.ex; ty = gl.ey; tz = gl.ez; }
      var dx = tx - gl.X, dy = ty - gl.Y, dz = tz - gl.Z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
      var want = arrive ? Math.min(spd, d * 1.4 + 0.6) : spd;
      gl.vx = U.approach(gl.vx, dx / d * want, 2.2, dt); gl.vy = U.approach(gl.vy, dy / d * want, 2.2, dt); gl.vz = U.approach(gl.vz, dz / d * want, 2.2, dt);
      gl.X += gl.vx * dt; gl.Y += gl.vy * dt; gl.Z += gl.vz * dt;
      if (Math.abs(gl.vx) > 0.4) gl.look = gl.vx < 0 ? -1 : 1;
      gl.ph += dt * (gl.vy > 0.5 ? 16 : 9);
      if (arrive && d < 0.45) {
        if (gl.task === 'goto') { gl.st = 'perch'; gl.task = null; gl.flap = 0.6; }
        else if (gl.task === 'fetch') { O.hat.st = 'carry'; gl.carry = true; gl.task = 'deliver'; A.gull(0); }
        else if (gl.task === 'deliver') {
          O.hat.st = 'on'; gl.carry = false; gl.task = 'circle'; gl.cx = gl.X; gl.cy = gl.Y + 6; gl.cz = gl.Z - 10; gl.cr = 8; gl.dur = 3; gl.next = 'home';
          var b = O.by.boat; if (b) { b.fm.wave = 3; A.toot(1, 392, panOf(b)); }
          if (SB.game) SB.game.fixAct++;
        }
      }
      if (O.hat && O.hat.st === 'carry' && gl.carry) { O.hat.X = gl.X; O.hat.Y = gl.Y - 0.4; O.hat.Z = gl.Z; O.hat.ang = 0; }
      if ((gl.task === 'leave' || gl.task === 'pass') && (d < 2 || gl.t > 30)) O.gulls.splice(n, 1);
    }
  }
  function flyOff(gl, task, dur) {
    gl.st = 'fly'; gl.task = task || 'circle'; gl.vy = 3; gl.t = 0;
    gl.cx = gl.X; gl.cy = gl.Y + 10 + rnd() * 6; gl.cz = gl.Z - 20 - rnd() * 20; gl.cr = 10 + rnd() * 8; gl.dur = dur || 8 + rnd() * 4; gl.next = 'home';
    gl.host = gl.task === 'goto' ? gl.host : null;
  }
  O.flyOff = flyOff;
  function offscreenPoint(left, out, Z) { var hw = halfW(Z); out.ex = left ? -hw * 1.35 : hw * 1.35; out.ey = 18 + rnd() * 10; out.ez = Z; }
  /* 空をさわると、カモメが横切る */
  O.gullPass = function (x, y) {
    var n = 0; for (var k = 0; k < O.gulls.length; k++) if (O.gulls[k].task === 'pass') n++;
    if (n >= 3) return;
    var Z = 70 + rnd() * 50, Y = cam.h + (cam.yh - y) * Z / cam.f, X = cam.seaX(x, Z), left = rnd() < 0.5;
    var gl = newGull('fly');
    /* さわった所の近くを、横切って飛んでいく */
    gl.Z = Z; gl.Y = Y - 1.5; gl.X = (left ? -1 : 1) * halfW(Z) * 1.3 + X * 0.2; gl.task = 'pass';
    gl.ex = -gl.X; gl.ey = Y + 1.5; gl.ez = Z; gl.vx = (left ? 1 : -1) * 8; gl.look = left ? 1 : -1;
    O.gulls.push(gl);
    A.gull(left ? -0.5 : 0.5);
  };
  /* 大成功：カモメが3羽、まわりを飛んでお祝い。1羽はセイルにとまる */
  O.cheer = function () {
    for (var k = 0; k < 3; k++) {
      var left = k % 2 === 0, Z = 120 + k * 15, gl = newGull('fly');
      gl.X = (left ? -1 : 1) * halfW(Z) * 1.3; gl.Y = 16 + k * 3; gl.Z = Z;
      gl.task = 'circle'; gl.cx = SUB.X - 14; gl.cy = 20 + k * 2.5; gl.cz = SUB.Z - 25; gl.cr = 14 + k * 4; gl.dur = 7 + k * 2; gl.ca = left ? Math.PI : 0;
      gl.next = (k === 0 && !hostTaken('sail')) ? 'sail' : 'leave';
      if (gl.next === 'leave') offscreenPoint(!left, gl, Z);
      O.gulls.push(gl);
    }
    later(0.4, function () { A.gull(-0.3); }); later(1.6, function () { A.gull(0.4); });
  };
  O.hatFloating = function () { return O.hat && O.hat.st === 'float'; };
  /* 浮いている帽子を、カモメがひろって漁師さんにかえす */
  O.fetchHat = function (auto) {
    var h = O.hat; if (!h || h.st !== 'float' || h.fetching) return false;
    h.fetching = true;
    var gl = null;
    for (var k = 0; k < O.gulls.length; k++) if (O.gulls[k].st === 'perch' && O.gulls[k].host === 'buoy') { gl = O.gulls[k]; break; }
    if (!gl) { gl = newGull('fly'); var left = h.X < 0; gl.Z = h.Z - 20; gl.X = (left ? -1 : 1) * halfW(gl.Z) * 1.3; gl.Y = 18; O.gulls.push(gl); }
    gl.st = 'fly'; gl.task = 'fetch'; gl.host = null; gl.t = 0;
    A.gull(0);
    if (!auto && SB.game) SB.game.fixAct++;
    return true;
  };

  /* ---------- 浮上・しぶきの影響 ---------- */
  function overHull(o) {
    if (!o.k.lift || (o.st !== 'float' && o.st !== 'follow')) return false;
    var u = 42 + (o.X - SUB.X);
    return u > 1 && u < 74 && Math.abs(o.Z - SUB.Z) < 16;
  }
  /* 浮上がはじまるとき：船体の上にいるものは、（ゆっくり〜ふつうなら）甲板に乗ってしまう */
  O.onBreach = function (grade) {
    var got = [];
    if (grade === 'rush' || grade === 'jump') return got;
    for (var n = 0; n < O.list.length; n++) {
      var o = O.list[n];
      if (!overHull(o)) continue;
      var u = 42 + (o.X - SUB.X);
      if (u > 16 && u < 34) u = u < 25 ? 15 : 35;
      o.u = U.clamp(u, 7, 62); o.st = 'ride'; o.lift = 0; o.z0 = o.Z; o.rode = false;
      got.push(o.kind);
    }
    return got;
  };
  /* へさきが海をたたいたとき：まわりのものがゆれる。急すぎると、とばされる */
  O.onSlam = function (P, grade) {
    var hard = grade === 'rush' || grade === 'jump';
    for (var n = 0; n < O.list.length; n++) {
      var o = O.list[n];
      if (o.st !== 'float' && o.st !== 'follow') continue;
      var dxh = Math.max(0, Math.max(SUB.X - 42 - o.X, o.X - (SUB.X + 42))), dz = Math.abs(o.Z - SUB.Z);
      var dist = Math.sqrt(dxh * dxh + dz * dz), kk = P * P / (1 + dist / 18);
      if (hard && overHull(o) && o.kind !== 'boat') {
        o.st = 'air'; o.vY = 6 + 3 * P + rnd() * 2; o.vX = (o.X < SUB.X ? -1 : 1) * (2 + rnd() * 3); o.vz = -1 - rnd() * 2;
        o.spin = (rnd() < 0.5 ? -1 : 1) * (2 + rnd() * 3); o.flipNext = o.kind === 'duck';
        continue;
      }
      o.rock = Math.min(0.5, o.rock + (hard ? 0.3 : 0.12) * kk);
      o.vz += (o.Z < SUB.Z ? -1 : 1) * 2.2 * kk;
      if (o.kind === 'boat') {
        o.fm.hold = 3;
        if (o.rock > 0.14) knockHat(o);
        if (hard && overHull(o)) { o.hopV = 3; o.vz -= 3; }
      }
      if (hard && o.kind === 'duck' && dist < 22) { o.st = 'air'; o.vY = 4 + 2 * P; o.vX = (o.X < SUB.X ? -1 : 1) * 2; o.vz = -1; o.spin = 5; o.flipNext = true; }
    }
    for (var k = 0; k < O.gulls.length; k++) {
      var gl = O.gulls[k];
      if (gl.st === 'perch' && gl.host !== 'scope' && gl.host !== 'sail') { if (P >= 1.1) { flyOff(gl, 'circle', 10 + rnd() * 4); A.gull(0); } else gl.flap = 1; }
    }
  };
  /* まだ散らかっている？（ゆれている船・浮いた帽子・ひっくりかえったアヒル・飛んでいるもの） */
  O.mess = function () {
    for (var n = 0; n < O.list.length; n++) {
      var o = O.list[n];
      if ((o.kind === 'boat' || o.kind === 'sail') && o.rock > 0.07) return true;
      if (o.flip > 0.5 || o.st === 'air') return true;
    }
    return O.hat && O.hat.st !== 'on';
  };
  /* なでて波をしずめる：ゆれが少しおさまる */
  O.soothe = function (k) {
    for (var n = 0; n < O.list.length; n++) O.list[n].rock *= Math.exp(-k);
  };

  /* ---------- 潜望鏡でのぞく ---------- */
  O.peek = function (o, G) {
    var res = [];
    if (o.kind === 'ring' && (o.st === 'float')) {
      o.st = 'scope'; o.hulaV = 1.2; o.bl = 0; o.fX = o.X; o.fY = o.Y; o.fZ = o.Z; A.boing(panOf(o)); res.push('ring');
    } else if (o.kind === 'buoy') {
      A.bell(panOf(o));
    } else if (o.kind === 'duck') {
      o.boop = 1; o.hopV = 2.2; A.squeak(panOf(o)); heart(o, 3); later(0.5, A.heart);
      if (o.st === 'float') o.st = 'follow';
      o.face = SUB.X - 19 < o.X ? -1 : 1;
      res.push('duck');
    } else if (o.kind === 'boat') {
      o.fm.jumpV = 3.2; later(0.9, function () { o.fm.wave = 3.5; A.toot(2, 392, panOf(o)); });
      if (O.hat.st === 'on') O.hat.bounce = 1;   /* びっくりして帽子がぴょん */
      res.push('peek');
    }
    /* その上のカモメは、潜望鏡のてっぺんに引っこしてくる */
    var host = o.kind === 'buoy' ? 'buoy' : o.kind === 'boat' ? 'boat' : '';
    if (host) {
      for (var k = 0; k < O.gulls.length; k++) {
        var gl = O.gulls[k];
        if (gl.host === host && gl.st === 'perch' && !hostTaken('scope', gl)) {
          gl.st = 'fly'; gl.task = 'goto'; gl.host = 'scope'; gl.vy = 2; gl.t = 0;
          later(0.3, function () { A.gull(panOf(o)); }); res.push('gull'); break;
        }
      }
    }
    return res;
  };
  function heart(o, n) {
    for (var k = 0; k < n; k++) O.hearts.push({ X: o.X + (rnd() - 0.5) * 2, Y: o.Y + 3 + k * 0.5, Z: o.Z - 1, age: -k * 0.25, ph: rnd() * 6 });
  }
  O.heart = heart;

  /* ---------- さわったときの反応（潜っていないとき・浮上のあと） ---------- */
  O.tap = function (o, G) {
    var pan = panOf(o);
    if (o.kind === 'boat') {
      if (o.st === 'ride') {
        /* 甲板の上の漁船：そっと海におろす（すべり台） */
        o.st = 'air'; o.vY = 2.5; o.vX = (o.u < 40 ? -1 : 1) * 3.5; o.vz = -2.5; o.spin = (o.u < 40 ? -0.3 : 0.3);
        A.boing(pan); later(0.1, function () { A.toot(1, 392, pan); });
        return 'slide';
      }
      if (o.rock > 0.05) {
        o.rock *= 0.45; o.fm.wave = 0; A.heave(pan);
        var x = cam.px(o.X, o.Z), y = cam.py(o.Y + 2, o.Z);
        for (var k = 0; k < 5; k++) F.glint(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 30, 6 + rnd() * 6);
        if (o.rock < 0.05) { o.rock = 0; o.fm.wave = 2.5; later(0.4, function () { A.toot(1, 392, pan); }); }
        return 'steady';
      }
      o.fm.wave = 2.5; A.toot(1, 392, pan); o.hopV = 0.6;
      return 'toot';
    }
    if (o.kind === 'duck') {
      if (o.flip > 0.5) { O.unflip(o); return 'unflip'; }
      o.face = -o.face; o.hopV = 2.4; o.boop = 0.6; A.squeak(pan);
      if (o.st === 'follow' || o.st === 'ride') heart(o, 2);
      return 'squeak';
    }
    if (o.kind === 'ring') {
      if (o.st === 'scope') { o.hulaV = 2.2; A.boing(pan); return 'hula'; }
      o.hopV = 2.6; o.spin = 0; A.boing(pan); o.vx += (rnd() - 0.5) * 2;
      return 'boing';
    }
    if (o.kind === 'buoy') {
      A.bell(pan); o.rock = Math.max(o.rock, 0.12); o.rockPh = 0;
      for (var q = 0; q < O.gulls.length; q++) { var gl = O.gulls[q]; if (gl.st === 'perch' && gl.host === 'buoy') { gl.flap = 1; if (rnd() < 0.5) A.gull(pan); } }
      return 'bell';
    }
    if (o.kind === 'sail') {
      o.tackT = -o.tackT; A.toot(1, 587, pan); o.rock = Math.max(o.rock, 0.08);
      return 'tack';
    }
    return '';
  };
  O.unflip = function (o, auto) {
    o.flipping = true; o.hopV = 2.5; A.squeak(panOf(o));
    if (!auto && SB.game) SB.game.fixAct++;
  };
  /* 汽笛に3回こたえる（合唱） */
  O.chorus = function () {
    var b = O.by.boat, s = O.by.sail, y = O.by.buoy;
    if (b) { later(0.7, function () { b.fm.wave = 4; A.toot(3, 392, panOf(b)); }); }
    if (s) later(2.0, function () { A.toot(2, 587, panOf(s)); s.tackT = -s.tackT; });
    if (y) later(3.0, function () { A.bell(panOf(y)); });
    for (var k = 0; k < O.gulls.length; k++) if (O.gulls[k].st === 'perch') O.gulls[k].flap = 2;
    later(1.2, function () { A.gull(0.2); });
  };
  /* 直った！：漁船がありがとうの汽笛、漁師さんが手をふる */
  O.thanks = function () {
    var b = O.by.boat;
    if (b) { b.fm.wave = 4; b.hopV = 0.8; var x = cam.px(b.X, b.Z), y = cam.py(b.Y + 3, b.Z); for (var k = 0; k < 10; k++) F.glint(x + (rnd() - 0.5) * 90, y + (rnd() - 0.5) * 50, 7 + rnd() * 7); }
    A.thanks();
  };
  /* 大成功：みんなも喜ぶ */
  O.happy = function () {
    var b = O.by.boat, d = O.by.duck, r = O.by.ring;
    if (b && b.st !== 'air') { b.fm.wave = 4; later(1.0, function () { A.toot(2, 392, panOf(b)); }); }
    if (d && d.st !== 'air') { d.hopV = 2; later(0.6, function () { A.squeak(panOf(d)); }); }
    if (r && r.st === 'float') r.hopV = 1.6;
  };

  /* ---------- さわった所にあるもの ---------- */
  O.hit = function (x, y) {
    var best = null, bd = 1, n, sc, cx, cy, R, d;
    for (n = 0; n < O.list.length; n++) {
      var o = O.list[n];
      sc = cam.f / o.Z; cx = cam.px(o.X, o.Z); cy = cam.py(o.Y + o.hop + o.k.cy, o.Z);
      R = Math.max(o.kind === 'sail' ? 34 : 44, o.k.r * sc);
      d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / R;
      if (d < bd) { bd = d; best = { type: 'obj', o: o }; }
    }
    var h = O.hat;
    if (h && h.st === 'float') {
      cx = cam.px(h.X, h.Z); cy = cam.py(h.Y, h.Z);
      d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / 40;
      if (d < bd * 1.2) { bd = d; best = { type: 'hat' }; }
    }
    for (n = 0; n < O.gulls.length; n++) {
      var gl = O.gulls[n];
      cx = cam.px(gl.X, gl.Z); cy = cam.py(gl.Y, gl.Z);
      d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / 30;
      if (d < bd * 0.9) { bd = d; best = { type: 'gull', g: gl }; }
    }
    return best;
  };
  O.tapGull = function (gl) {
    gl.flap = 1.2; A.gull(U.clamp(cam.px(gl.X, gl.Z) / cam.W - 0.5, -0.5, 0.5));
    if (gl.st === 'perch' && (gl.host === 'buoy' || gl.host === 'boat')) { flyOff(gl, 'circle', 5); }
  };
  O.screenOf = function (o, out) { out.x = cam.px(o.X, o.Z); out.y = cam.py(o.Y + o.hop + o.k.cy * 0.7, o.Z); return out; };

  /* ================= 描く ================= */
  function ell(ctx, x, y, rx, ry, a0, a1) { ctx.ellipse(x, y, Math.max(0.001, rx), Math.max(0.001, ry), 0, a0 === undefined ? 0 : a0, a1 === undefined ? TAU : a1); }

  function drawBoat(ctx, o, t) {
    var fm = o.fm;
    /* 船体 */
    ctx.beginPath();
    ctx.moveTo(-4.9, -1.3); ctx.lineTo(3.0, -1.35);
    ctx.quadraticCurveTo(4.6, -1.45, 5.25, -2.15);
    ctx.quadraticCurveTo(5.0, -0.6, 3.9, 0.9);
    ctx.lineTo(-4.5, 0.9); ctx.quadraticCurveTo(-5.0, 0.2, -4.9, -1.3); ctx.closePath();
    ctx.fillStyle = C.white; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = C.hull2; ctx.fillRect(-6, -0.3, 12, 2);
    ctx.fillStyle = 'rgba(0,10,30,0.12)'; ctx.fillRect(-6, -0.95, 12, 1.0);
    ctx.restore();
    /* 赤い帯 */
    ctx.beginPath(); ctx.moveTo(-4.9, -1.3); ctx.lineTo(3.0, -1.35); ctx.quadraticCurveTo(4.6, -1.45, 5.25, -2.15);
    ctx.lineTo(5.17, -1.78); ctx.quadraticCurveTo(4.5, -1.1, 3.0, -0.98); ctx.lineTo(-4.93, -0.95); ctx.closePath();
    ctx.fillStyle = C.red; ctx.fill();
    /* 船室 */
    ctx.fillStyle = C.white2; ctx.fillRect(-1.9, -3.5, 2.9, 2.2);
    ctx.fillStyle = C.blue; ctx.fillRect(-2.15, -3.78, 3.4, 0.32);
    ctx.fillStyle = C.win; ctx.fillRect(-1.6, -3.15, 0.95, 0.75); ctx.fillRect(-0.45, -3.15, 1.15, 0.75);
    if (fm.glow > 0.02) { ctx.fillStyle = 'rgba(255,214,140,' + (0.85 * fm.glow).toFixed(3) + ')'; ctx.fillRect(-1.6, -3.15, 0.95, 0.75); ctx.fillRect(-0.45, -3.15, 1.15, 0.75); }
    /* 帆柱と旗 */
    ctx.fillStyle = C.dark; ctx.fillRect(-3.3, -5.9, 0.15, 4.6);
    var fw = Math.sin(t * 6.3 + 1) * 0.14, fw2 = Math.sin(t * 6.3 + 2.4) * 0.12;
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.moveTo(-3.15, -5.9); ctx.quadraticCurveTo(-2.6, -5.85 + fw, -1.95, -5.62 + fw2); ctx.lineTo(-3.15, -5.3); ctx.closePath(); ctx.fill();
    if (fm.glow > 0.02) glowDot(ctx, -3.22, -6.0, 0.9, '255,250,230', fm.glow);
    /* 漁師さん */
    drawFisher(ctx, o, t);
    /* ふちの光 */
    ctx.strokeStyle = RIM; ctx.lineWidth = 0.1;
    ctx.beginPath(); ctx.moveTo(-4.9, -1.32); ctx.lineTo(3.0, -1.37); ctx.quadraticCurveTo(4.6, -1.47, 5.25, -2.17); ctx.moveTo(-2.15, -3.8); ctx.lineTo(1.25, -3.8); ctx.stroke();
  }
  function drawFisher(ctx, o, t) {
    var fm = o.fm, h = O.hat;
    ctx.save(); ctx.translate(2.4, -1.35 - fm.jump);
    ctx.lineCap = 'round';
    /* 釣りざお */
    ctx.strokeStyle = C.dark; ctx.lineWidth = 0.06;
    var rodA = fm.hold > 0 ? -0.2 : 0;
    ctx.beginPath(); ctx.moveTo(0.35, -0.75); ctx.lineTo(2.6 + rodA, -2.5 + rodA); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,240,0.5)'; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.moveTo(2.6 + rodA, -2.5 + rodA); ctx.quadraticCurveTo(3.0, -1.2, 3.2 + 0.2 * Math.sin(t), 1.35 + fm.jump); ctx.stroke();
    /* からだ */
    ctx.fillStyle = C.jacket;
    ctx.beginPath(); ctx.moveTo(-0.3, 0); ctx.lineTo(-0.28, -0.95); ctx.quadraticCurveTo(0, -1.12, 0.28, -0.95); ctx.lineTo(0.3, 0); ctx.closePath(); ctx.fill();
    /* うで */
    ctx.strokeStyle = C.jacket; ctx.lineWidth = 0.17;
    ctx.beginPath(); ctx.moveTo(0.15, -0.85); ctx.lineTo(0.38, -0.72); ctx.stroke();
    /* もう片方のうで：ふる（手をふる）・ばんざい（びっくり）・つかまる（ゆれている）・下げる */
    var a;
    if (fm.wave > 0) a = -2.1 + Math.sin(t * 10) * 0.45;
    else if (fm.jump > 0.05) a = -1.75;
    else if (fm.hold > 0) a = -0.25 + 0.2 * Math.sin(t * 7);
    else a = 1.95;
    ctx.beginPath(); ctx.moveTo(-0.12, -0.85); ctx.lineTo(-0.12 + Math.cos(a) * 0.62, -0.85 + Math.sin(a) * 0.62); ctx.stroke();
    /* 顔 */
    ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(0, -1.3, 0.25, 0, TAU); ctx.fill();
    ctx.fillStyle = C.black; ctx.beginPath(); ctx.arc(0.09, -1.33, 0.035, 0, TAU); ctx.fill();
    /* 帽子 */
    if (h && h.st === 'on') {
      var hb = h.bounce ? Math.max(0, Math.sin((1 - h.bounce) * Math.PI)) * 0.35 : 0;
      drawHat(ctx, 0, -1.47 - hb, 0);
    }
    ctx.restore();
  }
  function drawHat(ctx, x, y, ang) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = C.yellow;
    ctx.beginPath(); ell(ctx, 0, 0, 0.4, 0.1); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -0.02, 0.23, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = C.yellow2; ctx.fillRect(-0.23, -0.07, 0.46, 0.05);
    ctx.restore();
  }
  function drawSail(ctx, o, t) {
    ctx.beginPath(); ctx.moveTo(-4.3, -0.95); ctx.lineTo(4.5, -1.05); ctx.quadraticCurveTo(4.2, 0.2, 3.4, 0.7); ctx.lineTo(-3.6, 0.7); ctx.closePath();
    ctx.fillStyle = C.white; ctx.fill();
    ctx.fillStyle = C.blue; ctx.fillRect(-4.2, -0.75, 8.5, 0.22);
    ctx.fillStyle = C.dark; ctx.fillRect(0.2, -11.6, 0.18, 10.7);
    var tk = o.tack, fl = Math.sin(t * 3.1) * 0.15;
    ctx.save(); ctx.translate(0.3, 0); ctx.scale(tk, 1);
    ctx.fillStyle = C.sailc;
    ctx.beginPath(); ctx.moveTo(0.15, -1.7); ctx.lineTo(0.15, -11.2); ctx.quadraticCurveTo(2.6 + fl, -5.5, 3.9, -1.8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.white2;
    ctx.beginPath(); ctx.moveTo(-0.15, -10.4); ctx.quadraticCurveTo(-2.3 - fl, -5.5, -3.9, -1.3); ctx.lineTo(-0.15, -1.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    if (dusk > 0.02) glowDot(ctx, 0.29, -11.7, 1.6, '255,245,225', dusk);
  }
  function drawBuoy(ctx, o, t) {
    /* かご */
    ctx.strokeStyle = C.dark; ctx.lineWidth = 0.09;
    ctx.beginPath(); ctx.moveTo(-0.45, -2.1); ctx.lineTo(0, -3.0); ctx.lineTo(0.45, -2.1); ctx.moveTo(0, -2.1); ctx.lineTo(0, -3.0); ctx.stroke();
    /* からだ：赤白のしま */
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-0.7, 0.6); ctx.lineTo(-0.66, -1.9); ctx.quadraticCurveTo(0, -2.3, 0.66, -1.9); ctx.lineTo(0.7, 0.6); ctx.closePath(); ctx.clip();
    ctx.fillStyle = C.red; ctx.fillRect(-1, -2.4, 2, 3.2);
    ctx.fillStyle = C.white; ctx.fillRect(-1, -1.45, 2, 0.6);
    var gr = ctx.createLinearGradient(-0.7, 0, 0.7, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,20,0.22)');
    ctx.fillStyle = gr; ctx.fillRect(-1, -2.4, 2, 3.2);
    ctx.restore();
    /* てっぺんの灯り（夕方は赤く点滅） */
    var on = dusk * (0.5 + 0.5 * (Math.sin(t * 2.4) > 0.3 ? 1 : 0));
    ctx.fillStyle = on > 0.05 ? 'rgba(255,90,70,1)' : C.red; ctx.beginPath(); ctx.arc(0, -3.08, 0.16, 0, TAU); ctx.fill();
    if (on > 0.05) glowDot(ctx, 0, -3.08, 1.2, '255,90,70', on);
  }
  function ringPath(ctx) {
    ctx.beginPath(); ell(ctx, 0, -0.25, 1.7, 0.62); ell(ctx, 0, -0.33, 0.92, 0.27);
  }
  function drawRing(ctx, o, t, half) {
    ctx.save();
    if (half) { ctx.beginPath(); if (half < 0) ctx.rect(-3, -3, 6, 2.72); else ctx.rect(-3, -0.28, 6, 3); ctx.clip(); }
    ringPath(ctx); ctx.clip('evenodd');
    ctx.fillStyle = C.orange; ctx.fillRect(-2, -1.2, 4, 2);
    ctx.fillStyle = C.white;
    for (var k = 0; k < 8; k += 2) {
      var a0 = k * TAU / 8 + 0.3, a1 = a0 + TAU / 8;
      ctx.beginPath(); ctx.moveTo(0, -0.3); ctx.lineTo(Math.cos(a0) * 3, -0.3 + Math.sin(a0) * 3); ctx.lineTo(Math.cos(a1) * 3, -0.3 + Math.sin(a1) * 3); ctx.closePath(); ctx.fill();
    }
    var gr = ctx.createLinearGradient(0, -0.9, 0, 0.4);
    gr.addColorStop(0, 'rgba(255,255,255,0.3)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,10,30,0.3)');
    ctx.fillStyle = gr; ctx.fillRect(-2, -1.2, 4, 2);
    ctx.restore();
  }
  function drawDuck(ctx, o, t) {
    ctx.save();
    if (o.flip > 0) { ctx.translate(0, -0.7); ctx.rotate(Math.PI * U.smooth(o.flip)); ctx.translate(0, 0.7); }
    var bo = o.boop > 0 ? Math.sin(o.boop * 12) * 0.08 : 0;
    /* そこ（ふだんは水の中） */
    ctx.fillStyle = C.yellow2; ctx.beginPath(); ell(ctx, 0.1, 0.05, 1.55, 0.3); ctx.fill();
    /* しっぽ */
    ctx.fillStyle = C.yellow;
    ctx.beginPath(); ctx.moveTo(1.2, -0.7); ctx.quadraticCurveTo(1.9, -1.0, 2.05, -1.95); ctx.quadraticCurveTo(1.6, -1.55, 1.0, -1.45); ctx.closePath(); ctx.fill();
    /* からだ */
    ctx.beginPath(); ell(ctx, 0.1, -0.8, 1.75, 1.0); ctx.fill();
    /* つばさ */
    ctx.fillStyle = C.yellow2; ctx.beginPath(); ell(ctx, 0.45, -0.95, 0.85, 0.42); ctx.fill();
    ctx.fillStyle = C.yellow; ctx.beginPath(); ell(ctx, 0.38, -1.05, 0.75, 0.32); ctx.fill();
    /* 頭 */
    ctx.save(); ctx.translate(-0.85, -2.3); ctx.rotate(bo);
    ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.arc(0, 0, 0.8, 0, TAU); ctx.fill();
    /* くちばし */
    ctx.fillStyle = C.beak; ctx.beginPath(); ell(ctx, -0.92, 0.12, 0.5, 0.19); ctx.fill();
    ctx.beginPath(); ell(ctx, -0.82, 0.26, 0.38, 0.12); ctx.fill();
    /* 目とほっぺ */
    ctx.fillStyle = C.black; ctx.beginPath(); ctx.arc(-0.32, -0.22, 0.12, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(-0.36, -0.26, 0.04, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,120,120,0.35)'; ctx.beginPath(); ell(ctx, -0.15, 0.15, 0.2, 0.12); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ell(ctx, 0.15, -0.4, 0.3, 0.18); ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  function glowDot(ctx, x, y, r, col, a) {
    var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(' + col + ',' + (0.9 * a).toFixed(3) + ')'); gr.addColorStop(0.25, 'rgba(' + col + ',' + (0.35 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
    var op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = op;
  }

  function drawKind(ctx, o, t, half) {
    if (o.kind === 'boat') drawBoat(ctx, o, t);
    else if (o.kind === 'sail') drawSail(ctx, o, t);
    else if (o.kind === 'buoy') drawBuoy(ctx, o, t);
    else if (o.kind === 'ring') drawRing(ctx, o, t, half);
    else if (o.kind === 'duck') drawDuck(ctx, o, t);
  }
  /* ひとつ描く（水面より下は描かない。水に映る影もうすく） */
  function drawOne(ctx, o, t, half) {
    var sc = cam.f / o.Z, x = cam.px(o.X, o.Z), y = cam.py(o.Y + o.hop, o.Z), floating = o.st === 'float' || o.st === 'follow';
    var yw = floating ? cam.py(o.Y, o.Z) + 0.1 * sc : 1e5;
    /* face：+1 は右向き（アヒルの絵はもともと左向き） */
    var fl = o.kind === 'duck' ? -o.face : (o.kind === 'boat' || o.kind === 'sail') ? o.face : 1;
    if (floating && !half) {
      /* 水に映る姿（さかさま・うすく・少しゆれる） */
      ctx.save();
      ctx.beginPath(); ctx.rect(x - 40 * sc, yw, 80 * sc, 30 * sc); ctx.clip();
      ctx.globalAlpha = 0.2 * (0.5 + 0.5 * Math.min(1, SE.calm));
      ctx.translate(x + Math.sin(t * 2.3 + o.X) * 0.3 * sc, yw); ctx.scale(sc * fl, -sc * 0.75); ctx.rotate(-o.ang * fl);
      drawKind(ctx, o, t, 0);
      ctx.restore();
    }
    ctx.save();
    if (floating) { ctx.beginPath(); ctx.rect(x - 40 * sc, yw - 40 * sc, 80 * sc, 40 * sc); ctx.clip(); }
    ctx.translate(x, y); ctx.rotate(o.ang); ctx.scale(sc * fl, sc);
    drawKind(ctx, o, t, half);
    ctx.restore();
    if (floating && !half) {
      /* 水ぎわの白い線 */
      ctx.save();
      var w = (o.kind === 'boat' ? 4.8 : o.kind === 'sail' ? 4 : o.kind === 'buoy' ? 0.8 : o.kind === 'ring' ? 1.8 : 1.6) * sc;
      ctx.globalAlpha = 0.35; ctx.strokeStyle = C.white; ctx.lineWidth = Math.max(0.8, 0.12 * sc);
      ctx.beginPath(); ctx.moveTo(x - w * Math.cos(o.ang), yw - 0.08 * sc - w * Math.sin(o.ang) * 0.3); ctx.lineTo(x + w * Math.cos(o.ang), yw - 0.08 * sc + w * Math.sin(o.ang) * 0.3); ctx.stroke();
      ctx.restore();
    }
  }
  function drawFloatHat(ctx, t) {
    var h = O.hat;
    if (!h || (h.st !== 'float' && h.st !== 'air' && h.st !== 'carry')) return;
    var sc = cam.f / h.Z, x = cam.px(h.X, h.Z), y = cam.py(h.Y, h.Z);
    ctx.save();
    if (h.st === 'float') { ctx.beginPath(); ctx.rect(x - 10 * sc, y - 10 * sc, 20 * sc, 10 * sc + 0.05 * sc); ctx.clip(); }
    ctx.translate(x, y); ctx.scale(Math.max(sc, 9), Math.max(sc, 9));
    drawHat(ctx, 0, h.st === 'float' ? -0.02 : 0, h.ang);
    ctx.restore();
  }

  /* ---------- カモメ ---------- */
  function drawGull(ctx, gl, t) {
    var sc = cam.f / gl.Z, x = cam.px(gl.X, gl.Z), y = cam.py(gl.Y, gl.Z);
    /* 小さな子にも見えるよう、止まっているときは大きめに */
    var k = gl.st === 'perch' ? Math.max(1.7 * sc, 24) : Math.max(1.4 * sc, 15);
    ctx.save(); ctx.translate(x, y); ctx.scale(k * gl.look * -1, k);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (gl.st === 'perch') {
      var fl = gl.flap > 0 ? Math.sin(gl.flap * 18) * 0.25 : 0;
      ctx.strokeStyle = C.beak; ctx.lineWidth = 0.05;
      ctx.beginPath(); ctx.moveTo(-0.05, -0.12); ctx.lineTo(-0.05, 0); ctx.moveTo(0.06, -0.12); ctx.lineTo(0.06, 0); ctx.stroke();
      ctx.fillStyle = C.white; ctx.beginPath(); ell(ctx, 0.02, -0.27, 0.3, 0.15); ctx.fill();
      ctx.fillStyle = C.gray; ctx.beginPath(); ell(ctx, 0.1, -0.31 - fl * 0.3, 0.25, 0.09); ctx.fill();
      if (fl) { ctx.beginPath(); ctx.moveTo(0, -0.33); ctx.lineTo(0.3, -0.33 - 0.5 - fl); ctx.lineTo(0.35, -0.3); ctx.fill(); }
      ctx.fillStyle = C.dark; ctx.beginPath(); ctx.moveTo(0.3, -0.32); ctx.lineTo(0.48, -0.36); ctx.lineTo(0.32, -0.25); ctx.fill();
      ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(-0.27, -0.42, 0.11, 0, TAU); ctx.fill();
      ctx.fillStyle = C.beak; ctx.beginPath(); ctx.moveTo(-0.36, -0.43); ctx.lineTo(-0.52, -0.4); ctx.lineTo(-0.36, -0.38); ctx.fill();
      ctx.fillStyle = C.black; ctx.beginPath(); ctx.arc(-0.3, -0.45, 0.022, 0, TAU); ctx.fill();
    } else {
      var f = Math.sin(gl.ph) * 0.38;
      ctx.strokeStyle = C.white; ctx.lineWidth = 0.13;
      ctx.beginPath(); ctx.moveTo(-0.72, -0.05 - f); ctx.quadraticCurveTo(-0.35, -0.2 - f * 0.6, 0, 0); ctx.quadraticCurveTo(0.35, -0.2 - f * 0.6, 0.72, -0.05 - f); ctx.stroke();
      ctx.strokeStyle = C.gray; ctx.lineWidth = 0.1;
      ctx.beginPath(); ctx.moveTo(-0.72, -0.05 - f); ctx.lineTo(-0.55, -0.1 - f * 0.85); ctx.moveTo(0.72, -0.05 - f); ctx.lineTo(0.55, -0.1 - f * 0.85); ctx.stroke();
      ctx.fillStyle = C.white; ctx.beginPath(); ell(ctx, 0, 0.02, 0.26, 0.09); ctx.fill();
      ctx.beginPath(); ctx.arc(-0.24, -0.01, 0.07, 0, TAU); ctx.fill();
      ctx.fillStyle = C.beak; ctx.beginPath(); ctx.moveTo(-0.3, -0.01); ctx.lineTo(-0.42, 0.01); ctx.lineTo(-0.3, 0.03); ctx.fill();
    }
    ctx.restore();
  }
  function drawHeart(ctx, h) {
    if (h.age < 0) return;
    var sc = cam.f / h.Z, x = cam.px(h.X, h.Z), y = cam.py(h.Y, h.Z), s = Math.max(9, 0.9 * sc) * (0.7 + 0.3 * Math.min(1, h.age * 4));
    var a = Math.min(1, h.age * 5) * (1 - U.sstep(1.4, 2.2, h.age));
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(s / 2, s / 2);
    ctx.fillStyle = 'rgba(255,110,150,0.95)';
    ctx.beginPath(); ctx.moveTo(0, 0.9); ctx.bezierCurveTo(-1.6, -0.2, -0.9, -1.4, 0, -0.55); ctx.bezierCurveTo(0.9, -1.4, 1.6, -0.2, 0, 0.9); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-0.45, -0.55, 0.18, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* 潜水艦の向こう側（Z が大きい）にあるもの */
  O.drawBack = function (ctx, t) {
    prep();
    var n, o;
    for (n = 0; n < O.list.length; n++) { o = O.list[n]; if (o.Z > SUB.Z + 0.5 && o.st !== 'air') drawOne(ctx, o, t, 0); }
    /* 潜望鏡にかかった浮き輪の、うしろ半分 */
    o = O.by.ring; if (o && o.st === 'scope' && o.bl >= 1) drawOne(ctx, o, t, -1);
    for (n = 0; n < O.gulls.length; n++) if (O.gulls[n].Z > SUB.Z + 0.5) drawGull(ctx, O.gulls[n], t);
  };
  /* 潜水艦の手前にあるもの */
  O.drawFront = function (ctx, t) {
    var n, o, order = [];
    for (n = 0; n < O.list.length; n++) { o = O.list[n]; if ((o.Z <= SUB.Z + 0.5 || o.st === 'air') && !(o.st === 'scope')) order.push(o); }
    order.sort(function (a, b) { return b.Z - a.Z; });
    for (n = 0; n < order.length; n++) drawOne(ctx, order[n], t, 0);
    o = O.by.ring; if (o && o.st === 'scope') drawOne(ctx, o, t, o.bl >= 1 ? 1 : 0);
    drawFloatHat(ctx, t);
  };
  /* 空のもの（飛んでいるカモメ・ハート） */
  O.drawAir = function (ctx, t) {
    for (var n = 0; n < O.gulls.length; n++) if (O.gulls[n].Z <= SUB.Z + 0.5) drawGull(ctx, O.gulls[n], t);
    for (n = 0; n < O.hearts.length; n++) drawHeart(ctx, O.hearts[n]);
  };
  O.gullsOn = function (host) { var c = 0; for (var k = 0; k < O.gulls.length; k++) if (O.gulls[k].st === 'perch' && O.gulls[k].host === host) c++; return c; };
})(window);
