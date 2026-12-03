/* はしご車の放水 — 広場の訓練の道具と、小さな生きもの・つぶ
   的（3つ）：ちょうどいい水で「パタン」と倒れる。弱いとゆらゆら、強すぎると台ごとひっくり返る。
   看板：強い水で倒れる。植木ばち：弱い水・霧で花が咲く、強い水で倒れて土がこぼれる。
   倒れた物は、さわって起こす（何回かさわる）。水が多すぎると排水口があふれ、カモが来る。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, cam = HS.cam, V = HS.view, SK = HS.sky, T = HS.truck, GR = HS.ground, CT = HS.city;
  var PR = HS.props = {};
  var o = {}, o2 = {};
  function A() { return HS.audio; }
  function G() { return HS.game; }

  PR.targets = []; PR.pots = []; PR.sign = null;
  var birds = [], parts = [], ducks = [];
  PR.flood = 0; PR.drainT = 0; PR.floodOn = false;
  var MAN = { x: -2.2, z: 8.5 };
  PR.MAN = MAN;

  /* ---------- 一日のはじめ ---------- */
  var SS = 1.3, PS = 1.3;   /* 看板と植木ばちの大きさ */
  PR.newDay = function (seed) {
    var r = U.rng(seed);
    var base = [[5.2, 14.2], [12.6, 18.6], [21.8, 24.4]];
    PR.targets = [];
    for (var i = 0; i < 3; i++) {
      PR.targets.push({
        x: base[i][0] + r.range(-0.8, 0.8), z: base[i][1] + r.range(-0.7, 0.7), r: 0.78, hy: 1.15,
        st: 'up', flip: 0, push: 0, wob: 0, wobV: 0, hitT: 0, hitPw: 0, hitFog: 0, knock: 0, knockA: 0, fixN: 0,
        grade: -1, flag: 0, weakT: 0, rise: 0
      });
    }
    var tc = PR.targets[2];
    PR.sign = { x: tc.x + 4.3 + r.range(-0.3, 0.3), z: tc.z + 0.3, lean: 0, leanV: 0, fall: 0, fallen: false, fixN: 0, wet: 0, hitT: 0, hitPw: 0, hitFog: 0, pig: r() < 0.65, pigT: 0 };
    var ta = PR.targets[0], tb = PR.targets[1];
    /* 植木ばちは、的の「向こう側」（強すぎる水が落ちるところ）に置く */
    function beyond(t, d) { var dx = t.x + 2.4, dz = t.z - 25, l = Math.hypot(dx, dz); return { x: t.x + dx / l * d, z: t.z + dz / l * d }; }
    var pa = beyond(ta, 2.0), pb = beyond(tb, 2.7);
    PR.pots = [
      { x: pa.x, z: pa.z, k: 0 },
      { x: pb.x, z: pb.z, k: 1 },
      { x: -0.4 + r.range(-0.6, 0.6), z: 11.2, k: 2 }
    ];
    for (var j = 0; j < PR.pots.length; j++) {
      var p = PR.pots[j];
      p.water = 0; p.bloom = 0; p.knock = 0; p.fallen = false; p.fallA = 0; p.soil = 0; p.fixN = 0; p.wob = 0; p.wobV = 0;
      p.hitT = 0; p.hitPw = 0; p.hitFog = 0; p.wet = 0;
    }
    birds.length = 0; parts.length = 0; ducks.length = 0;
    PR.flood = 0; PR.drainT = 0; PR.floodOn = false;
    treeCool = {};
    PR.allDownT = -1;
  };
  var treeCool = {};

  /* ---------- 水が当たる ---------- */
  function near2(x, z, cx, cz, rx, rz) { var dx = (x - cx) / rx, dz = (z - cz) / rz; return dx * dx + dz * dz < 1; }
  function mark(q, pw, fog) {
    q.hitT = 0.28;
    if (q.hitPw < pw || q.hitT <= 0) q.hitPw = pw;
    q.hitPw = Math.max(q.hitPw * 0.98, pw);
    q.hitFog = fog ? 1 : 0;
  }
  PR.hit = function (x, y, z, pw, fog) {
    var i;
    /* 消防車（洗車） */
    var b = T.box();
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y < b.y1) { G().washHit(x, y, z, pw, fog); return true; }
    /* 地上の隊員 */
    var op = T.OP;
    if (y < 2.7 && near2(x, z, op.x, op.z, 1.3, 1.1)) { G().opHit(pw, fog); if (T.umb > 0.5) return true; }
    if (y > 3.2) {
      /* 木の上のほう（鳥が飛び立つ） */
      if (z > 46) {
        var tr = CT.trees;
        for (i = 0; i < tr.length; i++) {
          var t = tr[i];
          if (Math.abs(x - t.x) < t.h * 0.45 && y < t.h * 1.02 && y > t.h * 0.3 && Math.abs(z - t.z) < 4) { treeHit(t, i); return true; }
        }
      }
      return false;
    }
    /* 的 */
    for (i = 0; i < PR.targets.length; i++) {
      var tg = PR.targets[i];
      if (tg.st === 'up' || tg.st === 'flip') {
        if (y < tg.hy + tg.r * 2 + 0.25 && near2(x, z, tg.x, tg.z, tg.r + 0.4, 0.9)) { mark(tg, pw, fog); return true; }
      } else if (tg.st === 'down' && !fog && pw >= 1.15) {
        /* 倒れた的に強い水を当てつづけると、台ごと転がっていく */
        if (y < 0.9 && near2(x, z, tg.x + 0.6, tg.z, 1.3, 0.9)) { mark(tg, pw, fog); return true; }
      }
    }
    /* 看板 */
    var s = PR.sign;
    if (!s.fallen && y < 1.95 * SS && near2(x, z, s.x, s.z, 1.25 * SS, 0.9)) { mark(s, pw, fog); return true; }
    if (s.pig && near2(x, z, s.x, s.z, 4, 3)) pigeonsFly();
    /* 植木ばち */
    for (i = 0; i < PR.pots.length; i++) {
      var p = PR.pots[i];
      if (!p.fallen && y < 1.3 * PS && near2(x, z, p.x, p.z, 0.72 * PS, 0.72 * PS)) { mark(p, pw, fog); return true; }
    }
    return false;
  };
  /* 地面に落ちた水（水たまりの量） */
  PR.land = function (x, z, pw, fog) {
    PR.flood += fog ? 0.00025 : 0.00048;
    /* やさしい水（弱い水・霧）が植木ばちのまわりに降ると、それも水やりになる */
    if (fog || pw < 0.85) {
      for (var i = 0; i < PR.pots.length; i++) {
        var p = PR.pots[i];
        if (!p.fallen && near2(x, z, p.x, p.z, 3.4, 3.4)) { p.water += fog ? 0.012 : 0.008; p.wet = Math.min(1, p.wet + 0.01); if (fog) p.hitFog = 1; }
      }
    }
    var s = PR.sign;
    if (s.pig && near2(x, z, s.x, s.z, 4, 3)) pigeonsFly();
  };
  function treeHit(t, i) {
    if (treeCool[i] && treeCool[i] > G().t) return;
    treeCool[i] = G().t + 9;
    flock(t.x, t.h * 0.75, t.z - 1, 6, 0.7);
    if (A().flutter) A().flutter();
    G().rec('birds', 1, t.x, t.h * 0.8, t.z);
  }
  function pigeonsFly() {
    var s = PR.sign;
    if (!s.pig || s.fallen && s.fall < 0.2) return;
    s.pig = false;
    var b = { x: s.x, y: 1.85, z: s.z - 0.05 };
    flock(b.x, b.y, b.z, 2, 0.45);
    if (A().flutter) A().flutter();
    G().rec('birds', 1, b.x, b.y, b.z);
  }
  function flock(x, y, z, n, sz) {
    for (var k = 0; k < n; k++) {
      birds.push({ x: x + (Math.random() - 0.5) * 2, y: y + Math.random() * 1.5, z: z + (Math.random() - 0.5), vx: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 3),
        vy: 2.5 + Math.random() * 2, vz: 1 + Math.random() * 3, ph: Math.random() * 6, life: 6, sz: sz });
    }
  }

  /* ---------- つぶ（花びら・キラキラ・湯気など） ---------- */
  function addPart(kind, x, y, z, vx, vy, vz, life, col) {
    if (parts.length > 160) parts.shift();
    parts.push({ k: kind, x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, life: life, t: 0, col: col, ph: Math.random() * 6 });
  }
  PR.sparkle = function (x, y, z, n, gold) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * U.TAU, sp = 0.6 + Math.random() * 1.4;
      addPart('star', x, y, z, Math.cos(a) * sp, 0.6 + Math.random() * 1.6, Math.sin(a) * sp * 0.4, 1.0 + Math.random() * 0.6, gold ? 1 : 0);
    }
  };
  function petals(x, y, z, n) {
    var cols = [[1, 0.62, 0.78], [1, 0.86, 0.3], [1, 1, 1]];
    for (var i = 0; i < n; i++) addPart('petal', x + (Math.random() - 0.5) * 0.6, y, z, (Math.random() - 0.2) * 2.2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 1.2, 3 + Math.random() * 2, cols[i % 3]);
  }
  function dust(x, z, n) {
    for (var i = 0; i < n; i++) addPart('puff', x + (Math.random() - 0.5) * 1.2, 0.1, z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.5, 0, 1.1, 0);
  }
  PR.puff = dust;

  /* ---------- 動かす ---------- */
  PR.update = function (dt) {
    var i, k;
    /* 的 */
    for (i = 0; i < PR.targets.length; i++) updTarget(PR.targets[i], dt, i);
    var nDown = 0;
    for (i = 0; i < PR.targets.length; i++) if (PR.targets[i].st === 'down') nDown++;
    if (nDown === 3 && PR.allDownT < 0) { PR.allDownT = 0; G().rec('all', 2, PR.targets[1].x, 2.5, PR.targets[1].z); }
    if (PR.allDownT >= 0) {
      PR.allDownT += dt;
      /* 全部倒れたら、しばらくして起き上がる（もう一回あそべる） */
      if (PR.allDownT > 9 && G().phase === 'work') {
        for (i = 0; i < 3; i++) { var tq = PR.targets[i]; tq.st = 'rise'; tq.rise = 0; }
        PR.allDownT = -1;
        if (A().pop) A().pop(0);
      }
    }
    updSign(PR.sign, dt);
    for (i = 0; i < PR.pots.length; i++) updPot(PR.pots[i], dt);
    /* 鳥 */
    for (i = birds.length - 1; i >= 0; i--) {
      var b = birds[i];
      b.life -= dt; b.ph += dt * 14;
      b.vy = U.approach(b.vy, 1.2, 0.6, dt);
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.life <= 0) birds.splice(i, 1);
    }
    /* つぶ */
    for (i = parts.length - 1; i >= 0; i--) {
      var q = parts[i];
      q.t += dt;
      if (q.k === 'petal') {
        q.vy = U.approach(q.vy, -0.5, 1.6, dt); q.vx = U.approach(q.vx, 0.3 + Math.sin(q.t * 3 + q.ph) * 0.6, 1.2, dt);
        if (q.y <= 0.01) { q.y = 0.01; q.vx = q.vy = q.vz = 0; }
      } else if (q.k === 'star') { q.vy -= dt * 1.2; } else if (q.k === 'puff') { q.vx *= 1 - dt; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.t > q.life) parts.splice(i, 1);
    }
    /* 水たまり（排水口があふれる） */
    PR.flood = Math.max(0, PR.flood - dt * 0.0035);
    if (PR.drainT > 0) {
      PR.drainT -= dt;
      PR.flood = Math.max(0, PR.flood - dt * 0.35);
      GR.dry(dt * 0.9);
      if (PR.drainT <= 0 && PR.floodOn) { PR.floodOn = false; }
    }
    if (!PR.floodOn && PR.flood > 1 && PR.drainT <= 0) {
      PR.floodOn = true;
      G().rec('flood', 0, MAN.x, 0.3, MAN.z);
      callDucks();
    }
    if (PR.floodOn && A().gurgle) { PR.gurT = (PR.gurT || 0) - dt; if (PR.gurT <= 0) { PR.gurT = 1.6 + Math.random(); A().gurgle(); } }
    updDucks(dt);
  };

  function updTarget(t, dt, idx) {
    if (t.st === 'up') {
      if (t.hitT > 0) {
        t.hitT -= dt;
        var pw = t.hitPw;
        if (t.hitFog) { t.wobV += dt * 1.2; }
        else if (pw >= 1.45) {
          /* 強すぎ：台ごとひっくり返る */
          t.knock += dt * 2.6; t.wobV += dt * 9;
          if (t.knock >= 1) { t.st = 'knock'; t.knockA = 0; t.fixN = 0; if (A().thud) A().thud(0.8); G().rec('knock', 0, t.x, 1, t.z); }
        } else if (pw >= 0.85) {
          t.push += dt * (pw >= 1.15 ? 2.4 : 1.2); t.wobV += dt * (pw >= 1.15 ? 7 : 4);
          if (t.push >= 1) startFlip(t, pw >= 1.15 ? 1 : 2);
        } else {
          /* 弱い：ゆらゆら。ずっと当てていると、ゆっくり倒れる */
          t.push += dt * 0.2; t.wobV += dt * 5.5; t.weakT += dt;
          if (t.weakT > 1.1 && !t.wobRec) { t.wobRec = true; G().rec('wobble', 0, t.x, 1.6, t.z); }
          if (t.push >= 1) startFlip(t, 0);
        }
        if (t.hitT <= 0) t.hitPw = 0;
      } else t.push = Math.max(0, t.push - dt * 0.08);
      /* ゆれ（ばね） */
      t.wobV += (-28 * t.wob - 3.2 * t.wobV) * dt;
      t.wob += t.wobV * dt;
      t.wob = U.clamp(t.wob, -0.5, 0.6);
    } else if (t.st === 'flip') {
      var sp = t.grade === 0 ? 0.55 : t.grade === 1 ? 3.2 : 2.2;
      t.flip = Math.min(1, t.flip + dt * sp);
      t.wob *= Math.exp(-dt * 6);
      if (t.flip >= 1) {
        t.st = 'down';
        if (A().thud) A().thud(t.grade === 1 ? 0.7 : 0.4);
        if (t.grade === 2) { if (A().chime) A().chime(2); PR.sparkle(t.x, 1.3, t.z, 14, true); }
        else if (t.grade === 1) { if (A().chime) A().chime(1); PR.sparkle(t.x, 1.1, t.z, 6, false); }
        G().rec('hit', t.grade, t.x, 1.4, t.z);
      }
    } else if (t.st === 'down') {
      t.flag = Math.min(1, t.flag + dt * 2.5);
      if (t.hitT > 0) {
        t.hitT -= dt;
        t.knock += dt * (t.hitPw >= 1.45 ? 1.1 : 0.5);
        if (t.knock >= 1) { t.st = 'knock'; t.knockA = 0.3; t.fixN = 0; t.flag = 0; if (A().thud) A().thud(0.8); dust(t.x + 0.8, t.z, 4); G().rec('knock', 0, t.x, 1, t.z); }
      }
      if (t.grade === 1) t.bounce = (t.bounce || 0) + dt;
    } else if (t.st === 'knock') {
      /* 直しかけ（1 回さわった）なら、少し起きたまま待つ */
      t.knockA = t.fixN ? U.approach(t.knockA, 1 - t.fixN * 0.45, 7, dt) : Math.min(1, t.knockA + dt * 2.2);
    } else if (t.st === 'rise') {
      t.rise = Math.min(1, t.rise + dt * 1.6);
      t.flip = 1 - U.easeOut(t.rise); t.flag = 1 - t.rise; t.knockA = Math.min(t.knockA, 1 - t.rise);
      if (t.rise >= 1) { t.st = 'up'; t.flip = 0; t.flag = 0; t.push = 0; t.grade = -1; t.knock = 0; t.knockA = 0; t.weakT = 0; t.wobRec = false; t.wobV = 2; }
    }
  }
  function startFlip(t, grade) { t.st = 'flip'; t.grade = grade; t.flip = Math.max(t.flip, 0.02); if (A().whoosh) A().whoosh(); }

  function updSign(s, dt) {
    if (!s.fallen) {
      var tgt = 0;
      if (s.hitT > 0) {
        s.hitT -= dt;
        var pw = s.hitPw;
        tgt = s.hitFog ? 0.06 : pw < 0.85 ? 0.16 : pw < 1.15 ? 0.5 : pw < 1.45 ? 1.4 : 2.2;
        s.wet = Math.min(1, s.wet + dt * 0.6);
        s.leanV += (tgt - s.lean) * 6 * dt;
        if (s.hitT <= 0) s.hitPw = 0;
      }
      s.leanV += (-14 * s.lean - 2.6 * s.leanV) * dt * (s.hitT > 0 ? 0.35 : 1);
      s.lean += s.leanV * dt;
      if (s.lean > 1) {
        s.fallen = true; s.fall = 0; s.fixN = 0;
        if (A().thud) A().thud(1);
        dust(s.x + 1.2, s.z, 6);
        G().rec('sign', 0, s.x, 1.2, s.z);
        pigeonsFly();
      }
    } else {
      if (s.fixN === 0) s.fall = Math.min(1, s.fall + dt * 2.4);
      else s.fall = U.approach(s.fall, 1 - s.fixN / 3, 7, dt);
    }
    s.wet = Math.max(0, s.wet - dt * 0.03);
  }

  function updPot(p, dt) {
    if (!p.fallen) {
      if (p.hitT > 0) {
        p.hitT -= dt;
        var pw = p.hitPw;
        p.wet = Math.min(1, p.wet + dt * 0.5);
        if (p.hitFog || pw < 0.85) {
          /* やさしい水：水やり。花が咲く */
          p.water += dt * (p.hitFog ? 0.55 : 0.45); p.wobV += dt * 1.5;
        } else if (pw < 1.25) {
          p.water += dt * 0.14; p.wobV += dt * 4;
          if (p.bloom > 0.5 && Math.random() < dt * 2) petals(p.x, 1.0, p.z, 1);
        } else {
          p.knock += dt * (pw >= 1.45 ? 3 : 1.5); p.wobV += dt * 10;
          if (p.bloom > 0.3 && Math.random() < dt * 8) petals(p.x, 1.0, p.z, 2);
          if (p.knock >= 1) {
            p.fallen = true; p.fallA = 0; p.soil = 1; p.fixN = 0; p.knock = 0;
            if (A().thud) A().thud(0.6);
            if (p.bloom > 0.2) petals(p.x, 0.9, p.z, 8);
            dust(p.x + 0.8, p.z, 5);
            G().rec('pot', 0, p.x, 0.8, p.z);
          }
        }
        if (p.hitT <= 0) p.hitPw = 0;
      }
      if (p.water >= 1 && p.bloom < 1) {
        var was = p.bloom;
        p.bloom = Math.min(1, p.bloom + dt * 0.45);
        if (Math.floor(was * 5) !== Math.floor(p.bloom * 5) && A().pop) A().pop(1);
        if (p.bloom >= 1) { PR.sparkle(p.x, 1.1, p.z, 8, false); G().rec('bloom', p.hitFog ? 2 : 1, p.x, 1.1, p.z); }
      }
      p.wobV += (-30 * p.wob - 3 * p.wobV) * dt;
      p.wob += p.wobV * dt;
      p.wob = U.clamp(p.wob, -0.35, 0.35);
      p.fallA = U.approach(p.fallA, 0, 6, dt);
    } else {
      if (p.fixN === 0) p.fallA = Math.min(1, p.fallA + dt * 2.6);
      else if (p.fixN < 2) p.fallA = U.approach(p.fallA, 0.5, 7, dt);
      else p.fallA = U.approach(p.fallA, 0, 7, dt);
    }
    p.wet = Math.max(0, p.wet - dt * 0.03);
  }

  /* ---------- さわって直す ---------- */
  /* いま、さわると直せる所（画面の位置と半径）の一覧 */
  PR.hotspots = function (out) {
    out = out || [];
    var i, s;
    for (i = 0; i < PR.targets.length; i++) {
      var t = PR.targets[i];
      if (t.st === 'knock' && (t.knockA > 0.6 || t.fixN > 0)) { cam.P(t.x + 0.7, 0.35, t.z, o); out.push({ x: o.x, y: o.y, r: Math.max(46, 1.3 * o.s), kind: 'target', i: i }); }
    }
    s = PR.sign;
    if (s.fallen && (s.fall > 0.5 || s.fixN > 0)) { cam.P(s.x + 1.0 * SS, 0.45 * SS, s.z, o); out.push({ x: o.x, y: o.y, r: Math.max(46, 1.6 * o.s), kind: 'sign' }); }
    for (i = 0; i < PR.pots.length; i++) {
      var p = PR.pots[i];
      if (p.fallen && p.fixN < 2) { cam.P(p.x + 0.55 * PS, 0.45 * PS, p.z, o); out.push({ x: o.x, y: o.y, r: Math.max(44, 1.3 * o.s), kind: 'pot', i: i }); }
      else if (p.fallen && p.soil > 0.02) { cam.P(p.x + 1.0, 0.05, p.z - 0.3, o); out.push({ x: o.x, y: o.y, r: Math.max(44, 1.1 * o.s), kind: 'soil', i: i }); }
    }
    for (i = 0; i < T.coneFall.length; i++) {
      if (T.coneFall[i] > 0.6) { var c = T.cones[i]; cam.P(c[0] + 0.4, 0.2, c[1], o); out.push({ x: o.x, y: o.y, r: Math.max(40, 0.9 * o.s), kind: 'cone', i: i }); }
    }
    if (PR.floodOn) { cam.P(MAN.x, 0, MAN.z, o); out.push({ x: o.x, y: o.y, r: Math.max(48, 1.2 * o.s), kind: 'drain' }); }
    return out;
  };
  /* 画面の点の近くに立っている的・看板・植木鉢があれば、それ（ねらう先）を返す。
     的の絵そのものをさわっても、地面の奥ではなく、その的をねらえるように */
  PR.pickAt = function (sx, sy) {
    var best = null, bd = 1e9, i, d, rr;
    function cand(x, y, z, rad, kind, idx) {
      cam.P(x, y, z, o);
      rr = Math.max(rad[0], rad[1] * o.s);
      d = Math.hypot(sx - o.x, (sy - o.y) * 0.8);
      if (d < rr && d / rr < bd) { bd = d / rr; best = { x: x, z: z, kind: kind, i: idx }; }
    }
    for (i = 0; i < PR.targets.length; i++) {
      var t = PR.targets[i];
      if (t.st === 'up' || t.st === 'rise') cand(t.x, t.hy * 0.75, t.z, [42, 1.5], 'target', i);
    }
    if (!PR.sign.fallen) cand(PR.sign.x, 1.1 * SS, PR.sign.z, [44, 1.3 * SS], 'sign', -1);
    for (i = 0; i < PR.pots.length; i++) if (!PR.pots[i].fallen) cand(PR.pots[i].x, 0.5 * PS, PR.pots[i].z, [34, 0.9 * PS], 'pot', i);
    return best;
  };
  /* 直す：1 回さわる。直りきったら true */
  PR.fix = function (h) {
    var a = A();
    if (h.kind === 'target') {
      var t = PR.targets[h.i];
      t.fixN++;
      if (a.lift) a.lift(t.fixN);
      t.knockA = 1 - t.fixN / 2 * 0.9;
      if (t.fixN >= 2) { t.st = 'rise'; t.rise = 0.5; t.knockA = 0; t.flip = 0; PR.sparkle(t.x, 1, t.z, 6, false); return true; }
      return false;
    }
    if (h.kind === 'sign') {
      var s = PR.sign;
      s.fixN++;
      if (a.lift) a.lift(s.fixN);
      if (s.fixN >= 3) { s.fallen = false; s.fall = 0; s.lean = -0.25; s.leanV = 0; s.fixN = 0; PR.sparkle(s.x, 1.4, s.z, 6, false); return true; }
      return false;
    }
    if (h.kind === 'pot') {
      var p = PR.pots[h.i];
      p.fixN++;
      if (a.lift) a.lift(p.fixN);
      return false;
    }
    if (h.kind === 'soil') {
      var q = PR.pots[h.i];
      q.soil = Math.max(0, q.soil - 0.5);
      if (a.sweep) a.sweep();
      dust(q.x + 0.9, q.z - 0.3, 3);
      if (q.soil <= 0.02) { q.fallen = false; q.fallA = 0; q.fixN = 0; q.knock = 0; q.soil = 0; PR.sparkle(q.x, 0.9, q.z, 6, false); return true; }
      return false;
    }
    if (h.kind === 'cone') {
      T.coneFall[h.i] = 0;
      if (a.lift) a.lift(2);
      return true;
    }
    if (h.kind === 'drain') {
      PR.drainT = 5;
      if (a.drain) a.drain();
      return true;
    }
    return false;
  };
  /* 夕方：隊員が片づける（倒れた物をつぎつぎ起こす）。まだあれば true */
  PR.tidyOne = function () {
    var i;
    for (i = 0; i < PR.targets.length; i++) if (PR.targets[i].st === 'knock') { PR.targets[i].st = 'rise'; PR.targets[i].rise = 0.4; return true; }
    if (PR.sign.fallen) { PR.sign.fallen = false; PR.sign.fall = 0; PR.sign.lean = -0.2; return true; }
    for (i = 0; i < PR.pots.length; i++) if (PR.pots[i].fallen) { var p = PR.pots[i]; p.fallen = false; p.fallA = 0; p.soil = 0; p.fixN = 0; return true; }
    for (i = 0; i < T.coneFall.length; i++) if (T.coneFall[i] > 0.1) { T.coneFall[i] = 0; return true; }
    if (PR.floodOn) { PR.drainT = 5; return true; }
    return false;
  };
  PR.anyBroken = function () {
    var i;
    for (i = 0; i < PR.targets.length; i++) if (PR.targets[i].st === 'knock') return true;
    if (PR.sign.fallen) return true;
    for (i = 0; i < PR.pots.length; i++) if (PR.pots[i].fallen) return true;
    return false;
  };

  /* ---------- カモの親子（水たまりができると来る） ---------- */
  function callDucks() {
    if (ducks.length) return;
    for (var i = 0; i < 4; i++) ducks.push({ x: 34 + i * 1.1, z: 10 + i * 0.25, tx: 6 + i * 1.0 - (i ? 0.5 : 0), tz: 9.6 + (i % 2) * 0.5, sz: i === 0 ? 1 : 0.6, ph: Math.random() * 6, leave: false });
    if (A().quack) A().quack();
  }
  PR.ducksStay = false;
  function updDucks(dt) {
    for (var i = ducks.length - 1; i >= 0; i--) {
      var d = ducks[i];
      if (!PR.floodOn && !PR.ducksStay) d.leave = true;
      var tx = d.leave ? 46 : d.tx, tz = d.leave ? 9 : d.tz;
      var dx = tx - d.x, dz = tz - d.z, dd = Math.sqrt(dx * dx + dz * dz);
      var sp = d.leave ? 1.6 : 1.3;
      if (dd > 0.05) { d.x += dx / dd * Math.min(dd, sp * dt); d.z += dz / dd * Math.min(dd, sp * dt); d.walk = 1; } else d.walk = 0;
      d.dir = dx < 0 ? -1 : 1;
      d.ph += dt * (d.walk ? 9 : 2.5);
      if (d.leave && d.x > 45) ducks.splice(i, 1);
    }
  }

  /* ========== 描く ========== */
  function F(base, occ) { return SK.front(base, occ); }
  PR.drawShadows = function (ctx) {
    cam.screen(ctx);
    var i;
    for (i = 0; i < PR.targets.length; i++) { var t = PR.targets[i]; GR.contact(ctx, t.x, t.z, 0.55, 0.4, 0.35); }
    if (!PR.sign.fallen) GR.contact(ctx, PR.sign.x, PR.sign.z, 1.0, 0.5, 0.3);
    for (i = 0; i < PR.pots.length; i++) { var p = PR.pots[i]; if (!p.fallen) GR.contact(ctx, p.x, p.z, 0.55, 0.45, 0.4); }
  };
  /* 奥から順に */
  var order = [];
  PR.draw = function (ctx, mirror) {
    order.length = 0;
    var i;
    for (i = 0; i < PR.targets.length; i++) order.push([PR.targets[i].z, 0, PR.targets[i]]);
    order.push([PR.sign.z, 1, PR.sign]);
    for (i = 0; i < PR.pots.length; i++) order.push([PR.pots[i].z, 2, PR.pots[i]]);
    for (i = 0; i < ducks.length; i++) order.push([ducks[i].z, 3, ducks[i]]);
    order.sort(function (a, b) { return b[0] - a[0]; });
    for (i = 0; i < order.length; i++) {
      var it = order[i];
      if (it[1] === 0) drawTarget(ctx, it[2]);
      else if (it[1] === 1) drawSign(ctx, it[2]);
      else if (it[1] === 2) drawPot(ctx, it[2]);
      else drawDuck(ctx, it[2]);
    }
    if (!mirror) drawManholeFx(ctx);
  };

  /* 的：台・柱・ちょうつがい・まるい板（赤と白）。倒れると板がうしろへ寝る */
  function drawTarget(ctx, t) {
    cam.plane(ctx, t.z);
    var x = t.x, r = t.r, hy = t.hy;
    ctx.save();
    if (t.knockA > 0.001) { var px = x + 0.5; ctx.translate(px, 0); ctx.rotate(-1.42 * U.easeOut(t.knockA)); ctx.translate(-px, 0); }
    /* 台（おもり） */
    ctx.fillStyle = F([0.22, 0.22, 0.24]);
    ctx.fillRect(x - 0.5, 0, 1.0, 0.1);
    ctx.fillStyle = F([0.95, 0.78, 0.12]);
    for (var k = 0; k < 4; k++) ctx.fillRect(x - 0.45 + k * 0.25, 0.02, 0.1, 0.06);
    /* 柱 */
    ctx.fillStyle = SK.litCss([0.62, 0.63, 0.66], -0.4, 0, -0.9);
    ctx.fillRect(x - 0.05, 0.1, 0.1, hy - 0.06);
    ctx.fillStyle = F([0.3, 0.3, 0.32]);
    ctx.fillRect(x - 0.32, hy - 0.06, 0.64, 0.08);
    /* 旗（倒したしるし） */
    if (t.flag > 0.01 && t.grade >= 1) {
      var fh = 0.4 + 1.1 * U.easeOut(t.flag), wv = Math.sin(G().t * 6 + x) * 0.05;
      ctx.strokeStyle = F([0.35, 0.35, 0.37]); ctx.lineWidth = 0.04;
      ctx.beginPath(); ctx.moveTo(x + 0.38, 0.1); ctx.lineTo(x + 0.38, fh + 0.4); ctx.stroke();
      ctx.fillStyle = t.grade === 2 ? F([1.0, 0.82, 0.12]) : F([0.98, 0.98, 0.96]);
      ctx.beginPath(); ctx.moveTo(x + 0.38, fh + 0.4); ctx.quadraticCurveTo(x + 0.6, fh + 0.3 + wv, x + 0.85, fh + 0.32 + wv); ctx.lineTo(x + 0.82, fh + 0.06 + wv); ctx.quadraticCurveTo(x + 0.6, fh + 0.06 - wv, x + 0.38, fh + 0.1); ctx.fill();
      if (t.grade === 2) { ctx.fillStyle = F([0.85, 0.12, 0.1]); ctx.beginPath(); ctx.arc(x + 0.6, fh + 0.2, 0.07, 0, U.TAU); ctx.fill(); }
    }
    /* 板：うしろへ倒れるほど、上下につぶれて見える */
    var ang = t.flip * Math.PI * 0.5 + Math.max(0, t.wob) * 0.55;
    if (t.grade === 1 && t.st === 'down') ang += Math.max(0, Math.sin((t.bounce || 0) * 14)) * 0.25 * Math.exp(-(t.bounce || 0) * 4);
    var c = Math.max(0.07, Math.cos(Math.min(Math.PI * 0.5, ang))), sx = (t.wob < 0 ? t.wob : 0) * 0.12;
    var cy = hy + r * c, ry = r * c;
    var rings = [[1, [0.96, 0.96, 0.94]], [0.8, [0.86, 0.1, 0.1]], [0.58, [0.96, 0.96, 0.94]], [0.36, [0.86, 0.1, 0.1]], [0.15, [0.98, 0.85, 0.15]]];
    ctx.fillStyle = F([0.35, 0.35, 0.37]);
    ctx.beginPath(); ctx.ellipse(x + sx, cy, r * 1.04, ry * 1.04 + 0.015, 0, 0, U.TAU); ctx.fill();
    for (var j = 0; j < rings.length; j++) {
      ctx.fillStyle = SK.litCss(rings[j][1], 0, Math.sin(ang) * 0.9, -Math.cos(ang));
      ctx.beginPath(); ctx.ellipse(x + sx, cy, r * rings[j][0], ry * rings[j][0], 0, 0, U.TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* 立て看板（A 字の足、白い板に水のしずくと波の絵） */
  function drawSign(ctx, s) {
    cam.plane(ctx, s.z);
    var x = s.x;
    ctx.save();
    /* 小さい子にも見えるように、少し大きめ */
    ctx.translate(x, 0); ctx.scale(SS, SS); ctx.translate(-x, 0);
    var a = s.fallen ? 1.45 * U.easeOut(s.fall) : Math.max(-0.2, s.lean) * 0.2;
    var px = x + 0.8;
    ctx.translate(px, 0); ctx.rotate(-a); ctx.translate(-px, 0);
    /* 足 */
    ctx.strokeStyle = F([0.40, 0.40, 0.42]); ctx.lineWidth = 0.08;
    ctx.beginPath(); ctx.moveTo(x - 0.8, 0); ctx.lineTo(x - 0.66, 1.8); ctx.moveTo(x + 0.8, 0); ctx.lineTo(x + 0.66, 1.8); ctx.stroke();
    /* 板 */
    var wetK = 1 - 0.18 * s.wet;
    ctx.fillStyle = F([0.12 * wetK, 0.35 * wetK, 0.72 * wetK]);
    ctx.fillRect(x - 0.86, 0.52, 1.72, 1.32);
    ctx.fillStyle = F([0.97 * wetK, 0.97 * wetK, 0.95 * wetK]);
    ctx.fillRect(x - 0.78, 0.6, 1.56, 1.16);
    ctx.fillStyle = F([0.85, 0.12, 0.1]);
    ctx.fillRect(x - 0.78, 1.6, 1.56, 0.16);
    /* しずく */
    ctx.fillStyle = F([0.2, 0.55, 0.95]);
    ctx.beginPath(); ctx.moveTo(x, 1.52); ctx.quadraticCurveTo(x + 0.3, 1.12, x + 0.22, 1.0); ctx.arc(x, 1.0, 0.22, 0, Math.PI, true); ctx.quadraticCurveTo(x - 0.3, 1.12, x, 1.52); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(x - 0.08, 1.06, 0.05, 0.09, -0.4, 0, U.TAU); ctx.fill();
    /* 波 */
    ctx.strokeStyle = F([0.2, 0.55, 0.95]); ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (var w = 0; w < 2; w++) {
      var yy = 0.76 - w * 0.0 + w * 0.0;
      ctx.moveTo(x - 0.6, yy + w * 0.0);
    }
    ctx.moveTo(x - 0.6, 0.74);
    for (var q = 0; q <= 12; q++) ctx.lineTo(x - 0.6 + q * 0.1, 0.74 + Math.sin(q * 1.6) * 0.04);
    ctx.stroke();
    /* ぬれてたれる水 */
    if (s.wet > 0.05) {
      ctx.strokeStyle = 'rgba(230,242,255,' + (0.6 * s.wet).toFixed(3) + ')'; ctx.lineWidth = 0.03;
      for (var d = 0; d < 5; d++) { var u = (G().t * 0.5 + d * 0.37) % 1, dx = x - 0.6 + d * 0.3; ctx.beginPath(); ctx.moveTo(dx, 1.7 - u * 1.1); ctx.lineTo(dx, 1.58 - u * 1.1); ctx.stroke(); }
    }
    /* ハト（ときどき、上にとまっている） */
    if (s.pig) {
      for (var b = 0; b < 2; b++) pigeon(ctx, x - 0.35 + b * 0.62, 1.84, b ? -1 : 1, G().t * 1.3 + b * 2);
    }
    ctx.restore();
  }
  function pigeon(ctx, x, y, dir, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(dir * 0.85, 0.85);
    var bob = Math.max(0, Math.sin(t * 2.2)) * 0.05;
    ctx.fillStyle = F([0.52, 0.54, 0.6]);
    ctx.beginPath(); ctx.ellipse(0, 0.13, 0.16, 0.1, -0.15, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0.14, 0.25 - bob, 0.065, 0, U.TAU); ctx.fill();
    ctx.fillStyle = F([0.38, 0.4, 0.46]);
    ctx.beginPath(); ctx.moveTo(-0.14, 0.14); ctx.lineTo(-0.28, 0.08); ctx.lineTo(-0.12, 0.08); ctx.fill();
    ctx.fillStyle = F([0.9, 0.55, 0.3]);
    ctx.beginPath(); ctx.moveTo(0.2, 0.25 - bob); ctx.lineTo(0.26, 0.23 - bob); ctx.lineTo(0.2, 0.22 - bob); ctx.fill();
    ctx.restore();
  }

  /* 植木ばち（テラコッタ）とこんもりした緑、つぼみ → 花 */
  var potCols = [[1, 0.55, 0.74], [1, 0.84, 0.25], [0.98, 0.98, 1.0]];
  function drawPot(ctx, p) {
    /* こぼれた土（地面） */
    if (p.soil > 0.02) {
      cam.screen(ctx);
      cam.P(p.x + 1.0, 0, p.z - 0.25, o);
      var sr = (0.55 * p.soil + 0.1) * o.s;
      ctx.fillStyle = U.css(SK.lit([0.36, 0.24, 0.15], 0, 1, 0));
      ctx.beginPath(); ctx.ellipse(o.x, o.y, sr, Math.max(1.5, sr * cam.ey / p.z * 1.4), 0, 0, U.TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(o.x + sr * 0.6, o.y + 1, sr * 0.4, Math.max(1, sr * cam.ey / p.z * 0.8), 0, 0, U.TAU); ctx.fill();
    }
    cam.plane(ctx, p.z);
    var x = p.x;
    ctx.save();
    ctx.translate(x, 0); ctx.scale(PS, PS); ctx.translate(-x, 0);
    var px = x + 0.45, a = 1.35 * U.easeOut(p.fallA) + p.wob * 0.18;
    ctx.translate(px, 0); ctx.rotate(-a); ctx.translate(-px, 0);
    var wk = 1 - 0.15 * p.wet;
    /* 緑のかたまり */
    var leaf = SK.litCss([0.22 * wk, 0.48 * wk, 0.2 * wk], -0.3, 0.6, -0.7), leafD = F([0.13, 0.32, 0.13], 0.8);
    var droop = p.fallen ? 0 : 0;
    ctx.fillStyle = leafD;
    ctx.beginPath(); ctx.ellipse(x, 0.86 + droop, 0.52, 0.3, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = leaf;
    ctx.beginPath(); ctx.ellipse(x - 0.2, 0.95, 0.28, 0.22, 0, 0, U.TAU); ctx.ellipse(x + 0.2, 0.97, 0.3, 0.24, 0, 0, U.TAU); ctx.ellipse(x, 1.08, 0.3, 0.22, 0, 0, U.TAU); ctx.fill();
    /* つぼみ・花 */
    var spots = [[-0.32, 0.98], [-0.1, 1.18], [0.14, 1.12], [0.34, 0.96], [0.02, 0.9], [-0.2, 1.06], [0.24, 1.22]];
    var b = p.bloom, col = potCols[p.k % 3];
    for (var i = 0; i < spots.length; i++) {
      var fx = x + spots[i][0], fy = spots[i][1];
      var bi = U.sat(b * 1.4 - i * 0.06);
      if (bi < 0.05) {
        ctx.fillStyle = F([0.45, 0.65, 0.3]);
        ctx.beginPath(); ctx.arc(fx, fy, 0.045, 0, U.TAU); ctx.fill();
      } else {
        var rr = 0.05 + 0.08 * bi;
        ctx.fillStyle = F(col);
        for (var k = 0; k < 5; k++) { var an = k * U.TAU / 5 + i; ctx.beginPath(); ctx.arc(fx + Math.cos(an) * rr * 0.6, fy + Math.sin(an) * rr * 0.6, rr * 0.55, 0, U.TAU); ctx.fill(); }
        ctx.fillStyle = F([1.0, 0.78, 0.15]);
        ctx.beginPath(); ctx.arc(fx, fy, rr * 0.3, 0, U.TAU); ctx.fill();
      }
    }
    /* はち */
    var pc = [0.72 * wk, 0.36 * wk, 0.2 * wk];
    var pg = ctx.createLinearGradient(x - 0.45, 0, x + 0.45, 0);
    pg.addColorStop(0, SK.litCss(pc, -0.7, 0, -0.7)); pg.addColorStop(0.45, SK.litCss(pc, 0, 0.1, -1)); pg.addColorStop(1, SK.litCss(pc, 0.6, 0, -0.6, 0.85));
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.moveTo(x - 0.3, 0); ctx.lineTo(x - 0.42, 0.62); ctx.lineTo(x + 0.42, 0.62); ctx.lineTo(x + 0.3, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = SK.litCss(U.scale3(pc, 1.08), 0, 0.4, -0.9);
    ctx.fillRect(x - 0.47, 0.56, 0.94, 0.12);
    ctx.restore();
  }

  /* カモ（親は茶色、子は黄色） */
  function drawDuck(ctx, d) {
    cam.plane(ctx, d.z);
    var s = d.sz, x = d.x, bob = Math.abs(Math.sin(d.ph)) * 0.04 * s, wet = PR.floodOn && !d.walk;
    ctx.save(); ctx.translate(x, bob); ctx.scale(d.dir * s, s);
    var body = s === 1 ? [0.55, 0.42, 0.28] : [0.98, 0.85, 0.3];
    ctx.fillStyle = F(body);
    ctx.beginPath(); ctx.ellipse(0, 0.22, 0.32, 0.17, 0, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-0.3, 0.28); ctx.lineTo(-0.42, 0.36); ctx.lineTo(-0.26, 0.2); ctx.fill();
    ctx.beginPath(); ctx.arc(0.24, 0.45, 0.12, 0, U.TAU); ctx.fill();
    ctx.fillStyle = F([0.98, 0.62, 0.12]);
    ctx.beginPath(); ctx.moveTo(0.33, 0.47); ctx.lineTo(0.46, 0.43); ctx.lineTo(0.33, 0.41); ctx.fill();
    ctx.fillStyle = F([0.08, 0.08, 0.1]);
    ctx.beginPath(); ctx.arc(0.28, 0.48, 0.022, 0, U.TAU); ctx.fill();
    if (!wet) {
      ctx.strokeStyle = F([0.98, 0.62, 0.12]); ctx.lineWidth = 0.04;
      var st = Math.sin(d.ph) * 0.06 * (d.walk ? 1 : 0);
      ctx.beginPath(); ctx.moveTo(-0.04, 0.08); ctx.lineTo(-0.04 + st, 0); ctx.moveTo(0.06, 0.08); ctx.lineTo(0.06 - st, 0); ctx.stroke();
    }
    ctx.restore();
  }
  /* 排水口：あふれるとぶくぶく、直すとうずをまいて水がひく */
  function drawManholeFx(ctx) {
    if (!PR.floodOn && PR.drainT <= 0) return;
    cam.screen(ctx);
    cam.P(MAN.x, 0, MAN.z, o);
    var rx = 0.45 * o.s, ry = rx * cam.ey / MAN.z, t = G().t, i;
    if (PR.drainT > 0) {
      ctx.strokeStyle = 'rgba(230,242,255,0.7)'; ctx.lineWidth = 2;
      for (i = 0; i < 3; i++) {
        var a0 = t * 6 + i * 2.1;
        ctx.beginPath(); ctx.ellipse(o.x, o.y, rx * (0.4 + i * 0.3), ry * (0.4 + i * 0.3), 0, a0, a0 + 2.2); ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(235,245,255,0.8)';
      for (i = 0; i < 6; i++) {
        var u = (t * 0.9 + i / 6) % 1, bx = o.x + Math.sin(i * 2.7) * rx * 0.7, by = o.y - u * ry * 4;
        ctx.globalAlpha = 0.8 * (1 - u);
        ctx.beginPath(); ctx.arc(bx, by, 2 + u * 4, 0, U.TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  /* 飛ぶ鳥・つぶ（水より手前に描く） */
  PR.drawFx = function (ctx) {
    var i;
    cam.screen(ctx);
    if (birds.length) {
      ctx.strokeStyle = U.css(U.mix3([0.2, 0.2, 0.24], SK.cols[2], 0.15));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (i = 0; i < birds.length; i++) {
        var b = birds[i];
        cam.P(b.x, b.y, b.z, o);
        var s = b.sz * o.s, fl = Math.sin(b.ph);
        ctx.globalAlpha = U.sat(b.life);
        ctx.lineWidth = Math.max(1.2, s * 0.14);
        ctx.beginPath();
        ctx.moveTo(o.x - s, o.y - s * 0.4 * fl);
        ctx.quadraticCurveTo(o.x - s * 0.4, o.y - s * 0.45 * fl - s * 0.15, o.x, o.y);
        ctx.quadraticCurveTo(o.x + s * 0.4, o.y - s * 0.45 * fl - s * 0.15, o.x + s, o.y - s * 0.4 * fl);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (i = 0; i < parts.length; i++) {
      var q = parts[i], life = 1 - q.t / q.life;
      cam.P(q.x, q.y, q.z, o);
      if (q.k === 'petal') {
        ctx.fillStyle = U.css(q.col, 0.9 * U.sat(life * 3));
        var ps = Math.max(2, 0.07 * o.s);
        ctx.beginPath(); ctx.ellipse(o.x, o.y, ps, ps * (0.4 + 0.4 * Math.abs(Math.sin(q.t * 5 + q.ph))), q.t * 3 + q.ph, 0, U.TAU); ctx.fill();
      } else if (q.k === 'star') {
        ctx.fillStyle = q.col ? 'rgba(255,215,90,' + U.sat(life * 1.5).toFixed(3) + ')' : 'rgba(255,255,255,' + U.sat(life * 1.5).toFixed(3) + ')';
        var ss = Math.max(4, 0.16 * o.s) * (0.6 + 0.4 * Math.sin(q.t * 12 + q.ph));
        T.star4(ctx, o.x, o.y, ss);
      } else if (q.k === 'puff') {
        var pr = Math.max(3, (0.25 + q.t * 0.4) * o.s);
        ctx.fillStyle = 'rgba(235,228,215,' + (0.45 * life).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(o.x, o.y, pr, 0, U.TAU); ctx.fill();
      }
    }
  };

  /* 直せる所の合図（やわらかく光る輪） */
  var hs = [];
  PR.drawHints = function (ctx, t) {
    hs.length = 0;
    PR.hotspots(hs);
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i], u = (t * 0.8 + i * 0.3) % 1;
      ctx.strokeStyle = 'rgba(255,246,200,' + (0.6 * (1 - u)).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r * (0.55 + 0.45 * u), 0, U.TAU); ctx.stroke();
    }
    return hs.length;
  };
  PR.stats = function () {
    return { targets: PR.targets.map(function (t) { return t.st + ':' + t.grade; }), sign: PR.sign.fallen, pots: PR.pots.map(function (p) { return (p.fallen ? 'F' : '') + p.bloom.toFixed(2); }), flood: +PR.flood.toFixed(2), birds: birds.length, ducks: ducks.length };
  };
})(window);
