/* 潜水艦の浮上 — 進行。
   calm（静かな海）→ stir（さわると海面が盛り上がり、泡がわく。さわらなくても少しずつ進む）
   → breach（緊急浮上：へさきが斜めに飛び出し、落ちて大きな水しぶき）→ surfaced（ゆれて落ちつき、水が流れ落ちる）
   → 夕日（波がしずまり、灯りがともる）。長く見ていると、ふわっと暗くなって最初にもどる。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, SE = SB.sea, SUB = SB.sub, F = SB.fx, A = SB.audio;
  var rnd = Math.random;

  var G = SB.game = {
    t: 0, phase: 'calm', p: 0, pT: 0, T: 0, S: 0, taps: 0, lastTap: -99, idle: 0, fade: 0, fadeDir: 0,
    breachAt: -1, rings: []
  };
  var X0 = 4, Z0 = 180;
  G.X0 = X0; G.Z0 = Z0;

  G.init = function () {
    G.t = 0; G.phase = 'calm'; G.p = 0; G.pT = 0; G.T = 0; G.S = 0; G.taps = 0; G.lastTap = -99; G.idle = 0;
    G.breachAt = -1; G.slammed = false; G.sailOut = false; G.hint = 0; G.domeRing = 0; G.horn = 0;
    var d = SE.dome; d.X = X0 - 6; d.Z = Z0; d.A = 0; d.boil = 0; d.slick = 0; d.blobs.length = 0;
    SE.rings.length = 0; SE.calm = 1;
    SUB.X = X0 + 10; SUB.Y = -42; SUB.th = 0.08; SUB.vis = 1; SUB.scope = 0; SUB.mast = 0; SUB.lights = 0; SUB.shadowA = 0;
    F.clear(); F.cascade = 0; F.sheet = 0; F.wash = 0;
    SB.island.light = 0;
  };

  /* ---------- さわったとき ---------- */
  G.tap = function (x, y) {
    G.idle = 0;
    if (G.fadeDir > 0) return;
    var onSea = y > cam.yh + 3, X, Z;
    if (onSea) { Z = U.clamp(cam.seaZ(y), 14, 900); X = cam.seaX(x, Z); }
    G.rings.push({ x: x, y: y, t: 0 });
    if (G.rings.length > 8) G.rings.shift();
    if (G.phase === 'calm' || G.phase === 'stir') {
      /* 何回さわっても、盛り上がりはゆっくり（目標だけ進める） */
      var gap = G.t - G.lastTap;
      G.pT = Math.min(1, G.pT + (gap > 0.35 ? 0.075 : 0.035));
      G.lastTap = G.t; G.taps++;
      if (G.phase === 'calm') G.phase = 'stir';
      /* さわった所から泡（遠くは大きな空気のかたまりに見える） */
      if (onSea) tapBubbles(X, Z);
      /* 盛り上がりの所からも泡がはじける */
      var d = SE.dome;
      for (var k = 0; k < 2; k++) F.burst(d.X + (rnd() - 0.5) * d.Rx * 0.8, d.Z + (rnd() - 0.5) * d.Rz * 0.6, 0.8 + 1.4 * G.p);
      A.bubbles(onSea ? U.clamp(1 - Z / 400, 0.15, 1) : 0.3, onSea ? (x / cam.W - 0.5) : 0);
    } else {
      if (onSea) tapBubbles(X, Z);
      /* 潜水艦をさわると汽笛 */
      var b = SUB.screenBox();
      if (x > b.x0 && x < b.x1 && y > b.y0 - 20 && y < cam.py(0, Z0) + 25 && G.t - G.horn > 3.2 && G.phase === 'surfaced') {
        G.horn = G.t; A.horn();
      } else A.bubbles(onSea ? U.clamp(1 - Z / 400, 0.15, 1) : 0.3, onSea ? (x / cam.W - 0.5) : 0);
    }
  };
  function tapBubbles(X, Z) {
    var size = U.clamp(Z * 0.0028, 0.05, 1.2);
    F.bubbles(X, Z, Z < 120 ? 10 : 5, size);
    if (Z > 60) F.burst(X, Z, U.clamp(Z * 0.006, 0.4, 3));
    SE.addRing(X, Z, { r0: 0.3, v: Z < 80 ? 1.2 : 2.5, lam: U.clamp(Z * 0.012, 0.5, 4), amp: U.clamp(Z * 0.0006, 0.02, 0.12), w: U.clamp(Z * 0.006, 0.4, 3), life: 4, grow: 0.15 });
  }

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
  var wpA = {}, wpB = {};
  function emergeSpray(dt, T) {
    var k, n = Math.round(110 * dt * U.sstep(0.35, 0.7, T) * (1 - U.sstep(2.1, 2.8, T)));
    var Z = SUB.Z;
    for (k = 0; k < n; k++) {
      /* 船体の下のふちで水面の近く：水が持ち上げられてくずれ落ちる */
      var u = rnd() * 40, r = SUB.rad(u);
      SUB.toWorld(u, -r, wpA);
      SUB.toWorld(u, SUB.deckTop(u) || r, wpB);
      var near = Math.abs(wpA.Y) < 2.5;
      if (wpB.Y > 0.5 && wpA.Y > 0.2) {
        /* 水面より上の船体から、水が流れ落ちる */
        var yy = wpA.Y + rnd() * (wpB.Y - wpA.Y) * 0.5;
        F.drop(wpA.X + (rnd() - 0.5) * 1.5, yy, Z - R0() * (0.6 + rnd() * 0.4), (rnd() - 0.5) * 1.2, -rnd() * 1.5, -rnd() * 1.5, 0.16 + rnd() * 0.3, 2.5);
      }
      if (near || (wpA.Y < 0 && wpB.Y > -0.5)) {
        var side = rnd() < 0.6 ? -1 : 1, vy = 3 + rnd() * 6 * (1 - T / 2.6);
        if (rnd() < 0.45) F.blob(wpA.X + (rnd() - 0.5) * 3, Math.max(0, wpA.Y), Z + side * (SUB.R + 0.5), (rnd() - 0.6) * 3, vy, side * (1 + rnd() * 2), 0.9 + rnd() * 1.3, 1.1 + rnd() * 0.8, 1.0);
        for (var q = 0; q < 5; q++) F.drop(wpA.X + (rnd() - 0.5) * 3, Math.max(0.2, wpA.Y), Z + side * SUB.R, (rnd() - 0.6) * 4, vy + rnd() * 4, side * rnd() * 3, 0.1 + rnd() * 0.25, 3);
      }
    }
  }
  function R0() { return SUB.R; }

  /* へさきが落ちて海面をたたく：大きな水しぶき */
  function slam() {
    var Z = SUB.Z, k;
    /* 船の両わきに白い水のかべが立ち上がる（へさきに近いほど高い） */
    for (k = 0; k < 52; k++) {
      var u = 1 + rnd() * 40, side = rnd() < 0.55 ? -1 : 1;
      SUB.toWorld(u, 0, wpA);
      var power = 1 - u / 46;
      var vy = (7 + rnd() * 8) * power + 2.5;
      F.blob(wpA.X + (rnd() - 0.5) * 2, 0.3 + rnd(), Z + side * (SUB.R + 0.3 + rnd()), (rnd() - 0.55) * 5, vy, side * (1.5 + rnd() * 3.5),
        2.0 + rnd() * 2.6 * power, 1.5 + rnd() * 1.0, 2.2);
    }
    for (k = 0; k < 620; k++) {
      var u2 = rnd() * 42, side2 = rnd() < 0.5 ? -1 : 1, pw = 1 - u2 / 50;
      SUB.toWorld(u2, 0, wpA);
      F.drop(wpA.X + (rnd() - 0.5) * 2, 0.5 + rnd() * 3, Z + side2 * (SUB.R + rnd() * 1.5), (rnd() - 0.6) * 8, (6 + rnd() * 13) * pw + 2, side2 * (1 + rnd() * 6), 0.12 + rnd() * 0.38, 4);
    }
    for (k = 0; k < 9; k++) {
      SUB.toWorld(2 + rnd() * 32, 0, wpA);
      F.mist(wpA.X, 2 + rnd() * 5, Z - 6 - rnd() * 4, 5 + rnd() * 5, 4 + rnd() * 2.5);
    }
    SUB.toWorld(14, 0, wpA);
    SE.addRing(wpA.X, Z, { r0: 8, v: 7, lam: 11, amp: 0.55, w: 5, life: 14, grow: 0.5 });
    SE.addRing(wpA.X + 8, Z, { r0: 4, v: 4.5, lam: 6, amp: 0.3, w: 3, life: 12, grow: 0.4 });
    A.slam();
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.idle += dt;
    var d = SE.dome, k;
    for (k = G.rings.length - 1; k >= 0; k--) { G.rings[k].t += dt; if (G.rings[k].t > 0.9) G.rings.splice(k, 1); }

    if (G.phase === 'calm' || G.phase === 'stir') {
      /* さわらなくても、6秒すぎたら少しずつ進む（40秒で浮上がはじまる） */
      if (G.t > 6) G.pT = Math.min(1, G.pT + dt / 34);
      if (G.phase === 'calm' && G.t > 6) G.phase = 'stir';
      G.p = Math.min(G.pT, G.p + 0.072 * dt);
      var p = G.p, sp = U.smooth(p);
      d.X = SUB.X - 8; d.Z = Z0;
      d.A = U.approach(d.A, G.phase === 'stir' ? 0.15 + 2.35 * sp : 0, 0.9, dt);
      d.Rx = 26 + 10 * p; d.Rz = 14 + 6 * p;
      d.boil = U.approach(d.boil, G.phase === 'stir' ? 0.12 + 0.75 * p : 0, 1.2, dt);
      d.slick = U.approach(d.slick, G.phase === 'stir' ? 0.35 + 0.6 * p : 0, 1, dt);
      /* 船は深い所からななめに上がってくる（少し前へ進む） */
      SUB.Y = -42 + 29 * U.easeInOut(p * 0.6 + 0.4 * sp);
      SUB.X = X0 + 10 - 10 * p;
      SUB.th = 0.06 + 0.04 * p;
      SUB.shadowA = 0.5 * U.sstep(0.3, 0.95, p);
      SUB.scope = U.sstep(0.74, 0.9, p);
      /* 泡：盛り上がりの所で空気がはじける。小さな波の輪も */
      if (G.phase === 'stir') {
        if (rnd() < (0.5 + 5 * p) * dt) F.burst(d.X + (rnd() - 0.5) * d.Rx * 1.1, d.Z + (rnd() - 0.5) * d.Rz * 0.9, 0.6 + 1.8 * p * rnd() + 0.4);
        if (rnd() < (0.2 + 1.6 * p) * dt) F.foam(d.X + (rnd() - 0.5) * d.Rx, d.Z + (rnd() - 0.5) * d.Rz * 0.8, 3 + 5 * p * rnd(), 16, 0.5 + 0.3 * p);
        G.domeRing -= dt;
        if (G.domeRing <= 0) { G.domeRing = 3.2 - 1.6 * p; SE.addRing(d.X, d.Z, { r0: d.Rx * 0.5, v: 3, lam: 7, amp: 0.06 + 0.1 * p, w: 4, life: 9, grow: 0.3 }); }
      } else {
        /* はじめ：何もしないと、沖の一か所でときどき小さな泡（ここに何かいる？） */
        G.hint -= dt;
        if (G.t > 2.5 && G.hint <= 0) { G.hint = 1.8 + rnd() * 1.2; F.burst(d.X + (rnd() - 0.5) * 10, d.Z + (rnd() - 0.5) * 6, 0.5 + rnd() * 0.4); }
      }
      /* 潜望鏡が水を切る：小さな白い羽 */
      if (SUB.scope > 0.05) {
        var top = SUB.toWorld(SUB.sailEdges(SUB.SAIL.top)[0] + 2.6, SUB.SAIL.top + 4.6 * SUB.scope, wpA);
        if (wpA.Y > 0) {
          if (rnd() < dt * 20) F.drop(wpA.X + 0.2, 0.1, SUB.Z - 0.5, 0.5 + rnd(), 0.8 + rnd() * 1.5, -rnd(), 0.07 + rnd() * 0.06, 1.5);
          if (rnd() < dt * 2) F.foam(wpA.X + 1.5, SUB.Z - 0.5, 0.9 + rnd() * 0.6, 7, 0.6);
        }
      }
      A.setBoil(G.phase === 'stir' ? 0.15 + 0.85 * p : 0);
      if (G.p >= 0.999 && G.t > 8) { G.phase = 'breach'; G.T = 0; G.breachAt = G.t; A.breach(); }
    } else if (G.phase === 'breach' || G.phase === 'surfaced') {
      G.T += dt;
      var T = G.T;
      SUB.th = cat(KTH, T); SUB.Y = cat(KY, T);
      SUB.X = X0 - Math.min(T, 8) * 0.25;
      if (T > 7.2) {
        /* 波にあわせてゆっくりゆれる */
        var hb = SE.height(SUB.X - 25, SUB.Z, G.t), hs = SE.height(SUB.X + 25, SUB.Z, G.t);
        SUB.Y = U.approach(SUB.Y, -3.2 + (hb + hs) * 0.5 * 0.8, 1.2, dt);
        SUB.th = U.approach(SUB.th, (hb - hs) / 50 * 0.6, 1.2, dt);
      }
      /* 盛り上がりは、船が出ると消えていく。泡立ちはしばらく残る */
      d.A = U.approach(d.A, T < 0.6 ? 3.2 : 0, T < 0.6 ? 3 : 1.4, dt);
      d.boil = U.approach(d.boil, T < 1.2 ? 1 : 0, T < 1.2 ? 3 : 0.12, dt);
      d.slick = U.approach(d.slick, 0, 0.2, dt);
      SUB.shadowA = U.approach(SUB.shadowA, T < 2 ? 0.55 : 0.25, 1, dt);
      if (T < 0.9 && rnd() < dt * 18) F.burst(d.X + (rnd() - 0.5) * d.Rx, d.Z + (rnd() - 0.5) * d.Rz * 0.7, 1.5 + rnd() * 2.5);
      if (T < 0.7 && rnd() < dt * 10) {
        F.blob(d.X + (rnd() - 0.5) * 16, 0, Z0 + (rnd() - 0.7) * 6, (rnd() - 0.5) * 2, 2 + rnd() * 3.5, -rnd() * 2, 1.4 + rnd() * 1.4, 1.1, 1.0);
      }
      emergeSpray(dt, T);
      if (!G.sailOut && T > 1.0) {
        G.sailOut = true;
        /* セイルが水を割る */
        for (k = 0; k < 8; k++) {
          SUB.toWorld(19 + rnd() * 12, 6 + rnd() * 3, wpA);
          F.blob(wpA.X, Math.max(0.5, wpA.Y), SUB.Z - SUB.R * 0.4, (rnd() - 0.5) * 3, 3 + rnd() * 4, -1 - rnd() * 2, 1.1 + rnd() * 1.2, 1.3, 0.9);
        }
      }
      if (!G.slammed && T > 3.18) { G.slammed = true; slam(); }
      F.sheet = T < 1.0 ? 0 : T < 3.4 ? U.sstep(1.0, 1.6, T) : Math.exp(-(T - 3.4) / 3.2);
      F.cascade = U.sstep(3.0, 4.2, T) * (T < 18 ? 1 : Math.max(0, 1 - (T - 18) / 30)) * 0.9;
      F.wash = U.sstep(2.6, 3.6, T) * (0.45 + 0.55 * Math.exp(-(T - 3.6) / 8)) * (1 - 0.4 * U.sstep(0, 1, G.S));
      A.setBoil(Math.max(0, 1 - T / 1.5));
      A.setPour(Math.max(F.sheet, F.cascade * 0.7));
      if (G.phase === 'breach' && T > 7.5) G.phase = 'surfaced';
      /* 余韻：夕日へ。波は静かに。マストが上がり、灯りがともる */
      G.S = U.smooth(U.sat((T - 9) / 30));
      SE.calm = 1 - 0.5 * G.S;
      SUB.mast = U.sstep(10, 16, T);
      SUB.scope = U.approach(SUB.scope, T > 12 ? 0.55 : 1, 0.4, dt);
      SUB.lights = U.sstep(0.62, 0.95, G.S);
      SB.island.light = U.sstep(0.72, 1, G.S);
      /* 余韻のあいだ、船のまわりにときどき細かな泡 */
      if (T > 8 && rnd() < dt * 0.8 * (1 - G.S * 0.7)) { SUB.toWorld(5 + rnd() * 60, 0, wpA); F.foam(wpA.X, SUB.Z - SUB.R - rnd() * 3, 1.5 + rnd() * 2, 14, 0.45); }
      /* ずっと見ていて、しばらくさわらなければ、暗くなって最初にもどる */
      if (T > 85 && G.idle > 25 && G.fadeDir === 0) G.fadeDir = 1;
    }
    if (G.fadeDir > 0) {
      G.fade = Math.min(1, G.fade + dt / 3);
      if (G.fade >= 1) { G.init(); G.fadeDir = -1; }
    } else if (G.fadeDir < 0) {
      G.fade = Math.max(0, G.fade - dt / 2.5);
      if (G.fade <= 0) G.fadeDir = 0;
    }
  };
})(window);
