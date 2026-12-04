/* 新幹線 — 駅（高架の通過駅・2面4線）：ホーム・線路・架線・屋根・ホーム柵 */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, S = SK.sky;
  var ST = SK.station = {};

  /* ---------- 寸法（m）。x 右・y 上（ホーム面が 0）・z 奥 ---------- */
  var YR = -1.25, YS = -1.42, YD = -1.6;           /* レール面・軌道スラブ・高架の床 */
  var TR = [-1.8, -6.8, -11.1, -16.1];             /* 4番線（こちらのホーム）・3番（通過・こちら向き）・2番（通過・向こう向き）・1番 */
  var PL_Z0 = -205, PL_Z1 = 205;                   /* ホームの長さ */
  var CN_Z0 = -150, CN_Z1 = 160;                   /* 屋根 */
  var OC_Z0 = -170, OC_Z1 = 72;                    /* 向かいのホームの屋根（短い。先は空と山が見える） */
  var OPX = -17.9, OPB = -26;                      /* 向かいのホーム */
  var WALLX = 8.6, FENCEX = 0.5, CEIL = 3.7;
  ST.YR = YR; ST.TR = TR; ST.FENCEX = FENCEX; ST.CEIL = CEIL;
  ST.zMax = 3200;                                   /* 運転台のときは本線のつなぎ目まで（その先は route.js） */
  var GA = 0.7175;                                  /* レールの中心まで（標準軌 1435mm の半分） */

  /* 線路の中心 x（ホームの外で 4番→3番、1番→2番 に合流） */
  function trackX(i, z) {
    var x = TR[i];
    if (i === 0 || i === 3) {
      var to = i === 0 ? TR[1] : TR[2], az = Math.abs(z);
      if (az > 250) { var u = U.smooth((az - 250) / 190); x = x + (to - x) * u; }
    }
    return x;
  }
  ST.trackX = trackX;

  /* ---------- 色 ---------- */
  var A = {
    floor: [170, 168, 162], edge: [204, 202, 194], tactile: [228, 186, 36], deck: [128, 126, 120], slab: [156, 154, 148],
    railSide: [104, 80, 62], railTop: [214, 216, 220], pole: [158, 160, 158], wire: [52, 48, 44], col: [216, 212, 200],
    ceil: [196, 198, 200], fascia: [214, 216, 218], fenceP: [186, 190, 194], fencePanel: [156, 166, 176], wall: [176, 174, 166],
    viad: [168, 166, 158], wallTile: [196, 192, 180], glass: [120, 150, 176], bench: [40, 96, 170], beam: [176, 178, 176]
  };
  ST.A = A;
  var tmpc = [0, 0, 0], tmpf = [0, 0, 0];
  var LK = 0;   /* ホームの照明がどれだけ届くか（描く場所ごとに切りかえる） */
  /* 面の色（法線・日なた・遠さ） */
  function col(alb, nx, ny, nz, sh, dist) {
    S.light(alb, nx, ny, nz, sh, tmpc, LK);
    if (dist > 30) S.fog(tmpc, dist, tmpc);
    return U.rgb(tmpc);
  }
  ST.col = col;
  function colA(alb, nx, ny, nz, sh, dist, a) {
    S.light(alb, nx, ny, nz, sh, tmpc, LK);
    if (dist > 30) S.fog(tmpc, dist, tmpc);
    return U.rgb(tmpc, a);
  }

  /* 箱（見える面だけ） */
  function box(ctx, x0, x1, y0, y1, z0, z1, alb, sh, dist) {
    var c = cam;
    sh = sh === undefined ? 1 : sh;
    if (c.y > y1) { ctx.beginPath(); if (cam.quad(ctx, x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1)) { ctx.fillStyle = col(alb, 0, 1, 0, sh, dist); ctx.fill(); } }
    if (c.y < y0) { ctx.beginPath(); if (cam.quad(ctx, x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1)) { ctx.fillStyle = col(alb, 0, -1, 0, sh, dist); ctx.fill(); } }
    if (c.x < x0) { ctx.beginPath(); if (cam.quad(ctx, x0, y0, z0, x0, y1, z0, x0, y1, z1, x0, y0, z1)) { ctx.fillStyle = col(alb, -1, 0, 0, sh, dist); ctx.fill(); } }
    if (c.x > x1) { ctx.beginPath(); if (cam.quad(ctx, x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1)) { ctx.fillStyle = col(alb, 1, 0, 0, sh, dist); ctx.fill(); } }
    if (c.z < z0) { ctx.beginPath(); if (cam.quad(ctx, x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0)) { ctx.fillStyle = col(alb, 0, 0, -1, sh, dist); ctx.fill(); } }
    if (c.z > z1) { ctx.beginPath(); if (cam.quad(ctx, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1)) { ctx.fillStyle = col(alb, 0, 0, 1, sh, dist); ctx.fill(); } }
  }
  ST.box = box;

  /* 画面上の大きさ（m → px）でのおおまかな省略 */
  function pxSize(x, y, z, m) {
    var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return m * cam.f / Math.max(0.5, d);
  }
  function dist(x, z) { var dx = x - cam.x, dz = z - cam.z; return Math.sqrt(dx * dx + dz * dz); }
  /* カメラの見ている向きの前か（ざっくり） */
  function inFront(x, z, r) {
    var dx = x - cam.x, dz = z - cam.z;
    return dx * cam.syw + dz * cam.cyw > -r;
  }

  /* z の区切り（カメラの近くは細かく） */
  var ZS = [];
  (function () {
    var a = [0], s = 2;
    while (s < 3200) { a.push(s); a.push(-s); s *= 1.45; }
    a.push(3200); a.push(-3200);
    a.sort(function (p, q) { return p - q; });
    ZS = a;
  })();

  /* ---------- 太陽の影：高さ h の点が地面 y0 に落ちるずれ ---------- */
  function shOff(h) {
    var L = S.pal.L, ly = Math.max(0.03, L[1]);
    return [-h * L[0] / ly, -h * L[2] / ly];
  }
  ST.shOff = shOff;

  /* ======================================================================= */
  /* 遠い側：向かいのホーム・左の高架の壁・奥の架線柱                        */
  /* ======================================================================= */
  ST.drawFar = function (ctx, t) {
    var p = S.pal, i, z, d;
    LK = 0.1;
    /* 高架の左の壁（ホームの外） */
    drawViaductWalls(ctx, -1);
    LK = 0.5;
    /* 向かいのホーム：奥は腰の高さの壁と手すり（その上は外の景色が見える） */
    for (i = 0; i < ZS.length - 1; i++) {
      var za = Math.max(PL_Z0, ZS[i]), zb = Math.min(PL_Z1, ZS[i + 1]);
      if (zb <= za) continue;
      d = dist(OPB, (za + zb) / 2);
      ctx.beginPath();
      if (cam.quad(ctx, OPB, 0, za, OPB, 1.1, za, OPB, 1.1, zb, OPB, 0, zb)) { ctx.fillStyle = col(A.wall, 1, 0, 0, 0.3, d); ctx.fill(); }
      ctx.beginPath();
      if (cam.quad(ctx, OPB, 1.1, za, OPB + 0.2, 1.1, za, OPB + 0.2, 1.1, zb, OPB, 1.1, zb)) { ctx.fillStyle = col(A.edge, 0, 1, 0, 0.5, d); ctx.fill(); }
    }
    /* 屋根の下面と前のふち */
    var sh = shOff(1);
    for (i = 0; i < ZS.length - 1; i++) {
      var z0 = Math.max(OC_Z0, ZS[i]), z1 = Math.min(OC_Z1, ZS[i + 1]);
      if (z1 <= z0) continue;
      d = dist(OPX, (z0 + z1) / 2);
      ctx.beginPath();
      if (cam.quad(ctx, OPX - 0.35, CEIL, z0, OPB, CEIL, z0, OPB, CEIL, z1, OPX - 0.35, CEIL, z1)) {
        ctx.fillStyle = col(A.ceil, 0, -1, 0, 0, d); ctx.fill();
      }
      ctx.beginPath();
      if (cam.quad(ctx, OPX + 0.35, CEIL - 0.15, z0, OPX + 0.35, CEIL + 0.55, z0, OPX + 0.35, CEIL + 0.55, z1, OPX + 0.35, CEIL - 0.15, z1)) {
        ctx.fillStyle = col(A.fascia, 1, 0, 0, 1, d); ctx.fill();
      }
    }
    /* 屋根の先の端（こちらを向いた面） */
    if (cam.z < OC_Z1) {
      d = dist(OPX, OC_Z1);
      ctx.beginPath();
      if (cam.quad(ctx, OPB, CEIL - 0.15, OC_Z1, OPX + 0.35, CEIL - 0.15, OC_Z1, OPX + 0.35, CEIL + 0.55, OC_Z1, OPB, CEIL + 0.55, OC_Z1)) { ctx.fillStyle = col(A.fascia, 0, 0, -1, 0.6, d); ctx.fill(); }
    }
    /* 屋根の照明（夕方から） */
    if (p.lights > 0.02) drawCeilLights(ctx, OPX - 1.4, OPB + 1.5, 1, OC_Z0, OC_Z1);
    /* ホームの床 */
    for (i = 0; i < ZS.length - 1; i++) {
      var zz0 = Math.max(PL_Z0, ZS[i]), zz1 = Math.min(PL_Z1, ZS[i + 1]);
      if (zz1 <= zz0) continue;
      d = dist(OPX, (zz0 + zz1) / 2);
      ctx.beginPath();
      if (cam.quad(ctx, OPB, 0, zz0, OPX, 0, zz0, OPX, 0, zz1, OPB, 0, zz1)) { ctx.fillStyle = col(A.floor, 0, 1, 0, 0.4, d); ctx.fill(); }
      /* ホームのふち（白っぽい） */
      ctx.beginPath();
      if (cam.quad(ctx, OPX - 0.5, 0.005, zz0, OPX, 0.005, zz0, OPX, 0.005, zz1, OPX - 0.5, 0.005, zz1)) { ctx.fillStyle = col(A.edge, 0, 1, 0, 1, d); ctx.fill(); }
      /* ホームの側面（線路に向いた面）とその下の暗いすき間 */
      ctx.beginPath();
      if (cam.quad(ctx, OPX, 0, zz0, OPX, -0.25, zz0, OPX, -0.25, zz1, OPX, 0, zz1)) { ctx.fillStyle = col(A.edge, 1, 0, 0, 1, d); ctx.fill(); }
      ctx.beginPath();
      if (cam.quad(ctx, OPX, -0.25, zz0, OPX, -0.95, zz0, OPX, -0.95, zz1, OPX, -0.25, zz1)) { ctx.fillStyle = col([132, 130, 124], 1, 0, 0, 0.3, d); ctx.fill(); }
      ctx.beginPath();
      if (cam.quad(ctx, OPX, -0.95, zz0, OPX, YD, zz0, OPX, YD, zz1, OPX, -0.95, zz1)) { ctx.fillStyle = col([70, 70, 70], 1, 0, 0, 0, d); ctx.fill(); }
    }
    /* 柱 */
    for (z = OC_Z0 + 6; z < OC_Z1; z += 15) {
      if (!inFront(OPB + 3, z, 6)) continue;
      d = dist(OPB + 3, z); if (d > 900) continue;
      box(ctx, OPB + 2.6, OPB + 3.1, 0, CEIL, z - 0.25, z + 0.25, A.col, 0.5, d);
    }
    /* 向かいのホーム柵 */
    drawFence(ctx, OPX - FENCEX, -1);
    /* 奥側の架線柱（2番と1番のあいだ） */
    LK = 0.12;
    drawPoles(ctx, -13.6);
  };

  /* 高架の壁（side = -1 左、+1 右）。ホームの外だけ */
  function drawViaductWalls(ctx, side) {
    var segs = [[PL_Z1 - 1, ST.zMax], [-3200, PL_Z0 + 1]];
    for (var s = 0; s < 2; s++) {
      var za = segs[s][0], zb = segs[s][1];
      for (var i = 0; i < ZS.length - 1; i++) {
        var z0 = Math.max(za, ZS[i]), z1 = Math.min(zb, ZS[i + 1]);
        if (z1 <= z0) continue;
        /* 細かく分けて合流のカーブにそわせる */
        var n = Math.min(8, Math.max(1, Math.round((z1 - z0) / 30)));
        for (var k = 0; k < n; k++) {
          var q0 = z0 + (z1 - z0) * k / n, q1 = z0 + (z1 - z0) * (k + 1) / n;
          var xa = wallX(side, q0), xb = wallX(side, q1), d = dist(xa, (q0 + q1) / 2);
          var yt = YR + 2.0;
          /* 内側の面 */
          ctx.beginPath();
          if (cam.quad(ctx, xa, YD, q0, xa, yt, q0, xb, yt, q1, xb, YD, q1)) { ctx.fillStyle = col(A.viad, -side, 0, 0, 0.6, d); ctx.fill(); }
          /* 上のふち */
          ctx.beginPath();
          if (cam.quad(ctx, xa, yt, q0, xa + side * 0.25, yt, q0, xb + side * 0.25, yt, q1, xb, yt, q1)) { ctx.fillStyle = col(A.edge, 0, 1, 0, 1, d); ctx.fill(); }
        }
      }
    }
  }
  function wallX(side, z) {
    if (side < 0) return trackX(3, z) - 2.6;
    return trackX(0, z) + 2.6;
  }

  /* ======================================================================= */
  /* 線路：高架の床・スラブ・レール                                         */
  /* ======================================================================= */
  ST.drawTracks = function (ctx) {
    var i, k, d;
    LK = 0.1;
    /* 高架の床（全体） */
    for (i = 0; i < ZS.length - 1; i++) {
      var z0 = ZS[i], z1 = Math.min(ST.zMax, ZS[i + 1]), zm = (z0 + z1) / 2;
      if (z1 <= z0) continue;
      var n = (Math.abs(zm) > 240 && Math.abs(zm) < 480) ? 6 : 1;
      for (k = 0; k < n; k++) {
        var q0 = z0 + (z1 - z0) * k / n, q1 = z0 + (z1 - z0) * (k + 1) / n;
        var inSt = Math.max(Math.abs(q0), Math.abs(q1)) <= PL_Z1 + 1;
        var xl0 = inSt ? OPX : wallX(-1, q0), xl1 = inSt ? OPX : wallX(-1, q1);
        var xr0 = inSt ? 0 : wallX(1, q0), xr1 = inSt ? 0 : wallX(1, q1);
        d = dist(-8, (q0 + q1) / 2);
        ctx.beginPath();
        if (cam.quad(ctx, xl0, YD, q0, xr0, YD, q0, xr1, YD, q1, xl1, YD, q1)) { ctx.fillStyle = col(A.deck, 0, 1, 0, 1, d); ctx.fill(); }
      }
    }
    /* 影（屋根・車両）を床に */
    drawTrackShadows(ctx);
    /* 4本の線路（遠い順） */
    for (var tI = 3; tI >= 0; tI--) drawTrack(ctx, tI);
  };

  /* 線路の区間をめぐる（合流のカーブは細かく） */
  var SEG = [];
  function trackSegs(ti) {
    SEG.length = 0;
    for (var i = 0; i < ZS.length - 1; i++) {
      var z0 = ZS[i], z1 = Math.min(ST.zMax, ZS[i + 1]), zm = (z0 + z1) / 2;
      if (z1 <= z0) continue;
      var merge = (ti === 0 || ti === 3) && Math.abs(zm) > 240;
      if (merge && Math.abs(z0) > 445 && Math.abs(z1) > 445) continue;
      var n = merge ? 8 : 1;
      for (var k = 0; k < n; k++) {
        var q0 = z0 + (z1 - z0) * k / n, q1 = z0 + (z1 - z0) * (k + 1) / n;
        if (merge && (Math.abs(q0) > 440 || Math.abs(q1) > 440)) continue;
        var xa = trackX(ti, q0), xb = trackX(ti, q1), d = dist(xa, (q0 + q1) / 2);
        SEG.push([q0, q1, xa, xb, d < 160 ? 0 : d < 800 ? 1 : 2]);
      }
    }
    return SEG;
  }
  var BAND_D = [40, 400, 1600];
  function drawTrack(ctx, ti) {
    var i, b, s, hw = 1.2, segs = trackSegs(ti);
    var sx = cam.x > TR[ti] ? 1 : -1;
    for (b = 0; b < 3; b++) {
      var d = BAND_D[b];
      /* スラブ（コンクリートの板）の上面と側面 */
      ctx.beginPath();
      for (i = 0; i < segs.length; i++) { s = segs[i]; if (s[4] !== b) continue; cam.quad(ctx, s[2] - hw, YS, s[0], s[2] + hw, YS, s[0], s[3] + hw, YS, s[1], s[3] - hw, YS, s[1]); }
      ctx.fillStyle = col(A.slab, 0, 1, 0, 1, d); ctx.fill();
      ctx.beginPath();
      for (i = 0; i < segs.length; i++) { s = segs[i]; if (s[4] !== b) continue; cam.quad(ctx, s[2] + sx * hw, YS, s[0], s[2] + sx * hw, YD, s[0], s[3] + sx * hw, YD, s[1], s[3] + sx * hw, YS, s[1]); }
      ctx.fillStyle = col(A.slab, sx, 0, 0, 0.5, d); ctx.fill();
    }
    /* スラブの継ぎ目と、レールを留める金具（近くだけ） */
    var zc = Math.round(cam.z / 4.95) * 4.95;
    ctx.beginPath();
    for (var zj = zc - 120; zj < zc + 120; zj += 4.95) {
      if (zj > ST.zMax || !inFront(TR[ti], zj, 3)) continue;
      var xj = trackX(ti, zj);
      cam.seg(ctx, xj - hw, YS + 0.002, zj, xj + hw, YS + 0.002, zj);
    }
    ctx.strokeStyle = 'rgba(40,40,40,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath();
    var zf = Math.round(cam.z / 0.625) * 0.625;
    for (var zk = zf - 40; zk < zf + 40; zk += 0.625) {
      if (zk > ST.zMax || !inFront(TR[ti], zk, 1)) continue;
      var xk = trackX(ti, zk);
      for (var r2 = -1; r2 <= 1; r2 += 2) {
        var xr = xk + r2 * GA;
        cam.quad(ctx, xr - 0.11, YS + 0.003, zk - 0.04, xr + 0.11, YS + 0.003, zk - 0.04, xr + 0.11, YS + 0.003, zk + 0.04, xr - 0.11, YS + 0.003, zk + 0.04);
      }
    }
    ctx.fillStyle = col([60, 60, 62], 0, 1, 0, 1, 10); ctx.fill();
    /* レール 2本：側面（さび色）と頭（光る） */
    for (b = 0; b < 3; b++) {
      var dd = BAND_D[b];
      ctx.beginPath();
      for (i = 0; i < segs.length; i++) {
        s = segs[i]; if (s[4] !== b) continue;
        for (var r = -1; r <= 1; r += 2) {
          var ra = s[2] + r * GA, rb = s[3] + r * GA, s2 = cam.x > ra ? 0.036 : -0.036;
          cam.quad(ctx, ra + s2, YR - 0.015, s[0], ra + s2, YS, s[0], rb + s2, YS, s[1], rb + s2, YR - 0.015, s[1]);
        }
      }
      ctx.fillStyle = col(A.railSide, sx, 0, 0, 0.7, dd); ctx.fill();
      ctx.beginPath();
      for (i = 0; i < segs.length; i++) {
        s = segs[i]; if (s[4] !== b) continue;
        for (var r3 = -1; r3 <= 1; r3 += 2) {
          var ra3 = s[2] + r3 * GA, rb3 = s[3] + r3 * GA;
          cam.quad(ctx, ra3 - 0.034, YR, s[0], ra3 + 0.034, YR, s[0], rb3 + 0.034, YR, s[1], rb3 - 0.034, YR, s[1]);
        }
      }
      ctx.fillStyle = railTopCol(dd); ctx.fill();
    }
  }
  function railTopCol(d) {
    /* レールの頭は空を映して明るい（夕方は空の色） */
    var p = S.pal, c = U.mix(p.hor, [230, 232, 236], 0.4 * p.sunI);
    c = U.mul(c, 0.92);
    if (d > 30) S.fog(c, d, c);
    return U.rgb(c);
  }

  /* 屋根や車両の影（線路の床の上） */
  ST.trainShadowFn = null;
  function drawTrackShadows(ctx) {
    var p = S.pal; if (p.sunI < 0.03) return;
    var a = 0.42 * p.sunI;
    ctx.fillStyle = 'rgba(30,34,50,' + a.toFixed(3) + ')';
    /* 向かいの屋根の影 */
    var o = shOff(CEIL + 0.4 - YD);
    ctx.beginPath();
    cam.quad(ctx, OPX + 0.35 + o[0], YD + 0.01, OC_Z0 + o[1], OPX + 0.35 + o[0], YD + 0.01, OC_Z1 + o[1], OPX, YD + 0.01, OC_Z1 + o[1], OPX, YD + 0.01, OC_Z0 + o[1]);
    ctx.fill();
    if (ST.trainShadowFn) ST.trainShadowFn(ctx, a);
  }

  /* ======================================================================= */
  /* 架線：柱・はり・ちょう架線とトロリ線                                    */
  /* ======================================================================= */
  var POLE_DZ = 50, POLE_Z0 = 22;
  function drawPoles(ctx, x) {
    for (var k = -50; k < 60; k++) {
      var z = POLE_Z0 + k * POLE_DZ;
      if (z > ST.zMax) continue;
      var xx = x;
      if (Math.abs(z) > 250) xx = x < -8 ? wallX(-1, z) + 0.5 : wallX(1, z) - 0.5;
      if (!inFront(xx, z, 4)) continue;
      var d = dist(xx, z); if (d > 2500) continue;
      if (pxSize(xx, 3, z, 0.4) < 0.25) continue;
      box(ctx, xx - 0.2, xx + 0.2, YD, 6.0, z - 0.2, z + 0.2, A.pole, 1, d);
    }
  }
  ST.drawNearPoles = function (ctx) { LK = 0.2; drawPoles(ctx, -4.3); };

  ST.drawWires = function (ctx) {
    var p = S.pal, k, z, d;
    LK = 0.15;
    /* はり（2本の柱をつなぐ） */
    for (k = -50; k < 60; k++) {
      z = POLE_Z0 + k * POLE_DZ;
      if (z > ST.zMax) continue;
      if (!inFront(-8, z, 6)) continue;
      d = dist(-8, z); if (d > 2500) continue;
      var xl = Math.abs(z) > 250 ? wallX(-1, z) + 0.5 : -13.6, xr = Math.abs(z) > 250 ? wallX(1, z) - 0.5 : -4.3;
      if (Math.abs(z) <= 250) { xl = -17.0; xr = -0.9; }
      box(ctx, xl, xr, 5.75, 6.05, z - 0.12, z + 0.12, A.beam, 1, d);
      if (d < 400) {
        /* 線をつる細い腕 */
        ctx.beginPath();
        for (var ti = 0; ti < 4; ti++) {
          var tx = trackX(ti, z);
          if ((ti === 0 || ti === 3) && Math.abs(z) > 440) continue;
          cam.seg(ctx, tx, 5.75, z, tx, YR + 6.25, z);
        }
        ctx.strokeStyle = col(A.pole, 0, 0, -1, 1, d); ctx.lineWidth = Math.max(0.6, Math.min(3, 0.08 * cam.f / Math.max(1, d))); ctx.stroke();
      }
    }
    /* 線（遠いほど細く・うすく）：遠さの帯ごとにまとめて描く */
    var WB = [[70, 200], [200, 600], [600, 4000]];
    /* 近くは区間ごとに太さを合わせる */
    for (var tn = 0; tn < 4; tn++) {
      var sg = trackSegs(tn);
      for (var si = 0; si < sg.length; si++) {
        var s0 = sg[si], dn = dist(s0[2], (s0[0] + s0[1]) * 0.5);
        if (dn >= 70) continue;
        var dnear = Math.max(1, Math.min(dist(s0[2], s0[0]), dist(s0[3], s0[1])) * 0.6 + dn * 0.4);
        var wn = Math.max(0.35, Math.min(2.2, 0.016 * cam.f / dnear));
        ctx.beginPath();
        cam.seg(ctx, s0[2], YR + 5.0, s0[0], s0[3], YR + 5.0, s0[1]);
        cam.seg(ctx, s0[2], YR + 6.25, s0[0], s0[3], YR + 6.25, s0[1]);
        ctx.strokeStyle = U.rgb(U.mix(A.wire, p.amb, 0.15), Math.min(1, wn * 0.9 + 0.15) * 0.85); ctx.lineWidth = wn; ctx.stroke();
      }
    }
    for (var wb = 0; wb < WB.length; wb++) {
      var dm = Math.sqrt(WB[wb][0] * WB[wb][1] + 1) + 4;
      var w = Math.max(0.35, Math.min(2.2, 0.016 * cam.f / dm));
      var al = Math.min(1, w * 0.9 + 0.15);
      ctx.beginPath();
      for (var tj = 0; tj < 4; tj++) {
        var segs = trackSegs(tj), hC = YR + 5.0, hM = YR + 6.25;
        for (var i = 0; i < segs.length; i++) {
          var s = segs[i]; d = dist(s[2], (s[0] + s[1]) * 0.5);
          if (d < WB[wb][0] || d >= WB[wb][1]) continue;
          cam.seg(ctx, s[2], hC, s[0], s[3], hC, s[1]);
          cam.seg(ctx, s[2], hM, s[0], s[3], hM, s[1]);
        }
      }
      ctx.strokeStyle = U.rgb(S.fog(U.mix(A.wire, p.amb, 0.15), dm, tmpf), al * 0.85); ctx.lineWidth = w; ctx.stroke();
    }
    for (var tj2 = 0; tj2 < 4; tj2++) {
      /* ハンガー（たて線、近くだけ） */
      ctx.beginPath();
      var zc = Math.round(cam.z / 5) * 5;
      for (z = zc - 60; z < zc + 60; z += 5) {
        if (z > ST.zMax || !inFront(TR[tj2], z, 2)) continue;
        cam.seg(ctx, trackX(tj2, z), YR + 5.0, z, trackX(tj2, z), YR + 6.15 - 0.1 * Math.cos((z % 50) / 50 * U.TAU), z);
      }
      ctx.strokeStyle = 'rgba(50,48,46,0.45)'; ctx.lineWidth = 0.6; ctx.stroke();
    }
  };

  /* ======================================================================= */
  /* こちらのホーム                                                           */
  /* ======================================================================= */
  /* 床の汚れ（あらかじめ決めた形） */
  var STAINS = (function () {
    var r = U.rng(9191), a = [];
    for (var i = 0; i < 46; i++) {
      var pts = [], n = 9, cx = 1.3 + r() * 6.6, cz = -70 + r() * 230, rx = 0.25 + r() * 1.0, rz = rx * (0.8 + r() * 1.6);
      for (var k = 0; k < n; k++) { var an = k / n * U.TAU, w = 0.7 + r() * 0.5; pts.push(cx + Math.cos(an) * rx * w, 0.0015, cz + Math.sin(an) * rz * w); }
      a.push({ z: cz, x: cx, p: new Float32Array(pts), n: n });
    }
    return a;
  })();
  function drawFloorWear(ctx) {
    var i, s;
    ctx.beginPath();
    for (i = 0; i < STAINS.length; i++) {
      s = STAINS[i];
      if (!inFront(s.x, s.z, 2) || dist(s.x, s.z) > 140) continue;
      cam.path(ctx, s.p, s.n);
    }
    ctx.fillStyle = 'rgba(60,58,52,0.05)'; ctx.fill();
    /* 柵の内側（点字ブロックのそば）は少しすり減って色が濃い */
    ctx.beginPath();
    var wz0 = Math.max(PL_Z0, cam.z - 60), wz1 = Math.min(PL_Z1, cam.z + 160);
    if (wz1 > wz0) cam.quad(ctx, 1.25, 0.001, wz0, 2.6, 0.001, wz0, 2.6, 0.001, wz1, 1.25, 0.001, wz1);
    ctx.fillStyle = 'rgba(70,66,60,0.05)'; ctx.fill();
  }
  /* 乗車位置：車両のドアごとに、ふちと直角の2本の線と小さな三角 */
  function drawQueueMarks(ctx) {
    var z0 = Math.ceil((cam.z - 30) / 25) * 25 + 13.5, d, shd, k;
    ctx.beginPath();
    for (var z = z0; z < cam.z + 130; z += 25) {
      if (z < PL_Z0 || z > PL_Z1 || !inFront(2, z, 2)) continue;
      for (k = -1; k <= 1; k += 2) {
        var zl = z + k * 0.75;
        cam.quad(ctx, 1.3, 0.004, zl - 0.07, 3.5, 0.004, zl - 0.07, 3.5, 0.004, zl + 0.07, 1.3, 0.004, zl + 0.07);
      }
      /* 三角（ドアの位置） */
      cam.path(ctx, quadTri(1.3, z), 3);
    }
    d = 20; shd = 1;
    ctx.fillStyle = colA([56, 104, 186], 0, 1, 0, shd, d, 0.85); ctx.fill();
  }
  var TRI = new Float32Array(9);
  function quadTri(x, z) {
    TRI[0] = x; TRI[1] = 0.004; TRI[2] = z - 0.45; TRI[3] = x; TRI[4] = 0.004; TRI[5] = z + 0.45; TRI[6] = x + 0.55; TRI[7] = 0.004; TRI[8] = z;
    return TRI;
  }
  function drawFloorGlints(ctx) {
    var L = S.pal.lights;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var zc = Math.round((cam.z - CN_Z0 - 1.5) / 3) * 3 + CN_Z0 + 1.5;
    for (var z = zc - 6; z < zc + 60; z += 3) {
      if (z < CN_Z0 || z > CN_Z1) continue;
      for (var k = 0; k < 2; k++) {
        var x = k ? 5.2 : 1.0;
        if (!inFront(x, z, 1)) continue;
        var dd = dist(x, z); if (dd > 55) continue;
        var q = cam.proj(x, -(CEIL - 0.06), z); if (!q) continue;
        var r = 0.5 * q.s; if (r < 2) continue;
        var a = 0.09 * L * (1 - dd / 55);
        ctx.save(); ctx.translate(q.x, q.y); ctx.scale(0.45, 1.6);
        var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, 'rgba(255,244,220,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,244,220,0)');
        ctx.fillStyle = gr; ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  ST.drawNear = function (ctx, t) {
    var p = S.pal, i, d, z;
    /* 右側の高架の壁（ホームの外） */
    LK = 0.05;
    drawViaductWalls(ctx, 1);
    LK = 0.55;
    /* 奥の壁と窓 */
    for (i = 0; i < ZS.length - 1; i++) {
      var za = Math.max(PL_Z0, ZS[i]), zb = Math.min(PL_Z1, ZS[i + 1]);
      if (zb <= za) continue;
      d = dist(WALLX, (za + zb) / 2);
      ctx.beginPath();
      if (cam.quad(ctx, WALLX, 0, za, WALLX, CEIL + 0.3, za, WALLX, CEIL + 0.3, zb, WALLX, 0, zb)) { ctx.fillStyle = col(A.wall, -1, 0, 0, 0, d); ctx.fill(); }
      ctx.beginPath();
      if (cam.quad(ctx, WALLX - 0.02, 2.2, za, WALLX - 0.02, 3.4, za, WALLX - 0.02, 3.4, zb, WALLX - 0.02, 2.2, zb)) {
        var gl = U.mix(p.hor, [255, 220, 170], 0.3 * p.lights);
        ctx.fillStyle = U.rgb(S.fog(U.mul(gl, 0.84), d, tmpf)); ctx.fill();
      }
      ctx.beginPath();
      if (cam.quad(ctx, WALLX - 0.02, 0, za, WALLX - 0.02, 1.0, za, WALLX - 0.02, 1.0, zb, WALLX - 0.02, 0, zb)) { ctx.fillStyle = col(A.wallTile, -1, 0, 0, 0, d); ctx.fill(); }
    }
    /* 窓わく（たて） */
    ctx.beginPath();
    for (z = Math.round(cam.z / 3) * 3 - 90; z < cam.z + 150; z += 3) {
      if (z < PL_Z0 || z > PL_Z1 || !inFront(WALLX, z, 2)) continue;
      cam.seg(ctx, WALLX - 0.03, 2.2, z, WALLX - 0.03, 3.4, z);
    }
    ctx.strokeStyle = col([120, 122, 126], -1, 0, 0, 0, 20); ctx.lineWidth = 1.2; ctx.stroke();

    /* 床 */
    for (i = 0; i < ZS.length - 1; i++) {
      var zz0 = Math.max(PL_Z0, ZS[i]), zz1 = Math.min(PL_Z1, ZS[i + 1]);
      if (zz1 <= zz0) continue;
      d = dist(3, (zz0 + zz1) / 2);
      ctx.beginPath();
      if (cam.quad(ctx, 0, 0, zz0, WALLX, 0, zz0, WALLX, 0, zz1, 0, 0, zz1)) { ctx.fillStyle = col(A.floor, 0, 1, 0, 1, d); ctx.fill(); }
      /* 線路から見たときのホームの側面（運転台から見える） */
      if (cam.x < 0) {
        ctx.beginPath();
        if (cam.quad(ctx, 0, 0, zz0, 0, -0.25, zz0, 0, -0.25, zz1, 0, 0, zz1)) { ctx.fillStyle = col(A.edge, -1, 0, 0, 1, d); ctx.fill(); }
        ctx.beginPath();
        if (cam.quad(ctx, 0, -0.25, zz0, 0, -0.95, zz0, 0, -0.95, zz1, 0, -0.25, zz1)) { ctx.fillStyle = col([132, 130, 124], -1, 0, 0, 0.3, d); ctx.fill(); }
        ctx.beginPath();
        if (cam.quad(ctx, 0, -0.95, zz0, 0, YD, zz0, 0, YD, zz1, 0, -0.95, zz1)) { ctx.fillStyle = col([70, 70, 70], -1, 0, 0, 0, d); ctx.fill(); }
      }
    }
    /* 床の汚れ・人がよく歩くところのすり減り */
    drawFloorWear(ctx);
    /* 屋根の影（床） */
    drawFloorShadows(ctx);
    /* 乗車位置のしるし（床に引かれた線。文字はなし） */
    drawQueueMarks(ctx);
    /* 夜：つやのある床に天井の明かりがうつる */
    if (p.lights > 0.05) drawFloorGlints(ctx);
    /* 床の目地（近く） */
    ctx.beginPath();
    var jz0 = Math.max(PL_Z0, cam.z - 120), jz1 = Math.min(PL_Z1, cam.z + 160);
    if (jz1 > jz0) for (var xk = 1.6; xk < WALLX; xk += 1.2) cam.seg(ctx, xk, 0.002, jz0, xk, 0.002, jz1);
    var zc = Math.round(cam.z / 1.2) * 1.2;
    for (z = zc - 30; z < zc + 40; z += 1.2) { if (z > PL_Z0 && z < PL_Z1 && inFront(4, z, 2)) cam.seg(ctx, 1.4, 0.002, z, WALLX, 0.002, z); }
    ctx.strokeStyle = 'rgba(70,70,74,0.16)'; ctx.lineWidth = 1; ctx.stroke();
    /* 点字ブロック（黄色い帯）とふち */
    for (i = 0; i < ZS.length - 1; i++) {
      var y0 = Math.max(PL_Z0, ZS[i]), y1 = Math.min(PL_Z1, ZS[i + 1]);
      if (y1 <= y0) continue;
      d = dist(1, (y0 + y1) / 2);
      var shd = floorShade(0.9, (y0 + y1) / 2);
      ctx.beginPath();
      if (cam.quad(ctx, 0.85, 0.004, y0, 1.15, 0.004, y0, 1.15, 0.004, y1, 0.85, 0.004, y1)) { ctx.fillStyle = col(A.tactile, 0, 1, 0, shd, d); ctx.fill(); }
      ctx.beginPath();
      if (cam.quad(ctx, 0, 0.003, y0, 0.42, 0.003, y0, 0.42, 0.003, y1, 0, 0.003, y1)) { ctx.fillStyle = col(A.edge, 0, 1, 0, 1, d); ctx.fill(); }
    }
    /* 点字ブロックの粒（近くだけ） */
    ctx.beginPath();
    var zd = Math.round(cam.z / 0.3) * 0.3;
    for (z = zd - 6; z < zd + 14; z += 0.3) {
      if (z < PL_Z0 || z > PL_Z1 || !inFront(1, z, 0.5)) continue;
      for (var xd = 0.9; xd < 1.13; xd += 0.06) {
        var pp = cam.proj(xd, 0.01, z); if (!pp) continue;
        var rr = 0.012 * pp.s; if (rr < 0.4) continue;
        ctx.moveTo(pp.x + rr, pp.y); ctx.ellipse(pp.x, pp.y, rr, rr * 0.45, 0, 0, U.TAU);
      }
    }
    ctx.fillStyle = 'rgba(150,110,10,0.35)'; ctx.fill();

    /* 屋根の下面（天井）・はり・前のふち */
    drawCanopy(ctx);
    /* ベンチ・自動販売機・ごみ箱 */
    drawFurniture(ctx, t);
    /* 柱（遠い順） */
    var cols = [];
    for (z = CN_Z0 + 6; z < CN_Z1; z += 15) { if (inFront(6.4, z, 3)) cols.push(z); }
    cols.sort(function (a, b) { return Math.abs(b - cam.z) - Math.abs(a - cam.z); });
    for (i = 0; i < cols.length; i++) {
      z = cols[i]; d = dist(6.4, z);
      box(ctx, 6.15, 6.65, 0, CEIL, z - 0.25, z + 0.25, A.col, floorShade(6.4, z) * 0.5 + 0.2, d);
      /* 柱の接近灯（列車が来ると点滅） */
      if (d < 200) drawWarnLamp(ctx, 6.14, 2.75, z, t, d);
    }
    /* 天井の時計 */
    drawClock(ctx, 3.4, 3.05, 14, t);
    /* ホーム柵 */
    drawFence(ctx, FENCEX, 1);
  };

  /* 床の日なた（屋根の影の外か） */
  function floorShade(x, z) {
    var o = shOff(CEIL), xs = x - o[0], zs = z - o[1];
    return (xs > -0.35 && xs < WALLX + 2 && zs > CN_Z0 && zs < CN_Z1) ? 0 : 1;
  }
  ST.floorShade = floorShade;

  function drawFloorShadows(ctx) {
    var p = S.pal; if (p.sunI < 0.02) return;
    var o = shOff(CEIL + 0.1);
    var x0 = Math.max(0, -0.35 + o[0]), x1 = Math.min(WALLX, WALLX + 3 + o[0]);
    var z0 = Math.max(PL_Z0, CN_Z0 + o[1]), z1 = Math.min(PL_Z1, CN_Z1 + o[1]);
    if (x1 <= x0 || z1 <= z0) return;
    /* 影の色＝日の当たらない床の色との差。少しやわらかいふち */
    var shCol = col(A.floor, 0, 1, 0, 0, 10);
    ctx.fillStyle = shCol;
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); cam.quad(ctx, x0 - 0.12, 0.001, z0, x1, 0.001, z0, x1, 0.001, z1, x0 - 0.12, 0.001, z1); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath(); cam.quad(ctx, x0 + 0.1, 0.001, z0, x1, 0.001, z0, x1, 0.001, z1, x0 + 0.1, 0.001, z1); ctx.fill();
    /* ホーム柵の影（日なたの所だけ） */
    var of = shOff(1.15), om = shOff(0.62), op = shOff(0.5);
    ctx.beginPath();
    var za = Math.max(PL_Z0, cam.z - 60), zb = Math.min(PL_Z1, cam.z + 120);
    if (zb <= za) return;
    cam.quad(ctx, FENCEX + of[0] - 0.03, 0.002, za + of[1], FENCEX + of[0] + 0.03, 0.002, za + of[1], FENCEX + of[0] + 0.03, 0.002, zb + of[1], FENCEX + of[0] - 0.03, 0.002, zb + of[1]);
    cam.quad(ctx, FENCEX + om[0] - 0.02, 0.002, za + om[1], FENCEX + om[0] + 0.02, 0.002, za + om[1], FENCEX + om[0] + 0.02, 0.002, zb + om[1], FENCEX + om[0] - 0.02, 0.002, zb + om[1]);
    cam.quad(ctx, FENCEX, 0.002, za, FENCEX + op[0], 0.002, za + op[1], FENCEX + op[0], 0.002, zb + op[1], FENCEX, 0.002, zb);
    ctx.fillStyle = 'rgba(40,44,60,' + (0.3 * p.sunI).toFixed(3) + ')'; ctx.fill();
  }

  function drawCanopy(ctx) {
    var p = S.pal, i, d, z;
    for (i = 0; i < ZS.length - 1; i++) {
      var z0 = Math.max(OC_Z0, ZS[i]), z1 = Math.min(OC_Z1, ZS[i + 1]);
      if (z1 <= z0) continue;
      d = dist(2, (z0 + z1) / 2);
      /* 天井（下から見る面）：ホームの照り返しで少し明るい */
      ctx.beginPath();
      if (cam.quad(ctx, -0.05, CEIL, z0, WALLX, CEIL, z0, WALLX, CEIL, z1, -0.05, CEIL, z1)) {
        var cc = S.light(A.ceil, 0, -1, 0, 0, tmpc);
        cc = U.add(cc, [255, 236, 200], 0.06 * p.lights);
        cc = U.add(cc, p.sun, 0.05 * p.sunI);
        if (d > 30) S.fog(cc, d, cc);
        ctx.fillStyle = U.rgb(cc); ctx.fill();
      }
      /* 前のふち（下から見える：底の面と内側の面） */
      ctx.beginPath();
      if (cam.quad(ctx, -0.4, CEIL - 0.26, z0, -0.05, CEIL - 0.26, z0, -0.05, CEIL - 0.26, z1, -0.4, CEIL - 0.26, z1)) { ctx.fillStyle = col(A.fascia, 0, -1, 0, 0, d); ctx.fill(); }
      ctx.beginPath();
      if (cam.quad(ctx, -0.05, CEIL - 0.26, z0, -0.05, CEIL, z0, -0.05, CEIL, z1, -0.05, CEIL - 0.26, z1)) { ctx.fillStyle = col(U.mul(A.fascia, 0.92), 1, 0, 0, 0, d); ctx.fill(); }
    }
    /* 天井の板の継ぎ目（z 方向の線） */
    ctx.beginPath();
    for (var xs = 0.6; xs < WALLX; xs += 0.9) cam.seg(ctx, xs, CEIL - 0.003, CN_Z0, xs, CEIL - 0.003, CN_Z1);
    ctx.strokeStyle = 'rgba(80,84,90,0.18)'; ctx.lineWidth = 1; ctx.stroke();
    /* 横のはり（天井の下に出ている） */
    for (z = CN_Z0 + 6; z < CN_Z1; z += 15) {
      if (!inFront(3, z, 3)) continue;
      d = dist(3, z); if (d > 500) continue;
      box(ctx, -0.3, WALLX, CEIL - 0.32, CEIL, z - 0.12, z + 0.12, A.beam, 0, d);
    }
    drawCeilLights(ctx, 1.0, 5.2, -1);
  }

  /* 天井の蛍光灯（2列）。夕方は明るく光る */
  function drawCeilLights(ctx, xa, xb, side, za, zb) {
    var p = S.pal, L = p.lights, Z0 = za === undefined ? CN_Z0 : za, Z1 = zb === undefined ? CN_Z1 : zb;
    var on = 0.25 + 0.75 * L;
    var zc = Math.round(cam.z / 3) * 3;
    var cOn = U.mix([206, 210, 214], [255, 252, 238], on);
    var cnt = 0;
    ctx.beginPath();
    for (var z = Z0 + 1.5; z < Z1; z += 3) {
      if (!inFront(xa, z, 2)) continue;
      var d = dist(xa, z); if (d > 260) continue;
      for (var k = 0; k < 2; k++) {
        var x = k ? xb : xa;
        cam.quad(ctx, x - 0.09, CEIL - 0.06, z - 0.6, x + 0.09, CEIL - 0.06, z - 0.6, x + 0.09, CEIL - 0.06, z + 0.6, x - 0.09, CEIL - 0.06, z + 0.6);
        cnt++;
      }
    }
    ctx.fillStyle = U.rgb(cOn); ctx.fill();
    /* 光のにじみ */
    if (L > 0.05 && side < 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var z2 = Z0 + 1.5; z2 < Z1; z2 += 3) {
        if (!inFront(xa, z2, 1)) continue;
        var d2 = dist(xa, z2); if (d2 > 45) continue;
        for (var k2 = 0; k2 < 2; k2++) {
          var q = cam.proj(k2 ? xb : xa, CEIL - 0.1, z2); if (!q) continue;
          var r = 0.9 * q.s; if (r < 2) continue;
          var gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
          gr.addColorStop(0, 'rgba(255,240,210,' + (0.16 * L * (1 - d2 / 45)).toFixed(3) + ')');
          gr.addColorStop(1, 'rgba(255,240,210,0)');
          ctx.fillStyle = gr; ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
        }
      }
      ctx.restore();
    }
  }

  /* ホーム柵（side +1：こちら、-1：向かい） */
  var GATE = 25, GATE_W = 3.4;
  function drawFence(ctx, x, side) {
    var p = S.pal, z, d, i;
    var nx = side > 0 ? -1 : 1;
    if (side > 0) nx = cam.x < x ? -1 : 1;
    var zs = [];
    for (z = PL_Z0 + 1; z < PL_Z1; z += 1.8) {
      if (!inFront(x, z, 1)) continue;
      d = dist(x, z); if (d > 600) continue;
      zs.push(z);
    }
    zs.sort(function (a, b) { return Math.abs(b - cam.z) - Math.abs(a - cam.z); });
    var lit = side > 0 ? 1 : 0.6;
    /* 下の板（すき間＝乗り口はあける） */
    for (i = 0; i < ZS.length - 1; i++) {
      var z0 = Math.max(PL_Z0, ZS[i]), z1 = Math.min(PL_Z1, ZS[i + 1]);
      if (z1 <= z0) continue;
      d = dist(x, (z0 + z1) / 2);
      ctx.beginPath();
      var drew = false;
      if (d < 120) {
        for (var gz = Math.floor(z0 / GATE) * GATE; gz < z1; gz += GATE) {
          var a0 = Math.max(z0, gz + GATE_W * 0.5), a1 = Math.min(z1, gz + GATE - GATE_W * 0.5);
          if (a1 > a0) drew = cam.quad(ctx, x, 0.06, a0, x, 0.52, a0, x, 0.52, a1, x, 0.06, a1) || drew;
        }
      } else drew = cam.quad(ctx, x, 0.06, z0, x, 0.52, z0, x, 0.52, z1, x, 0.06, z1);
      if (drew) { ctx.fillStyle = col(A.fencePanel, nx, 0, 0, 0.7 * lit, d); ctx.fill(); }
      /* 上の手すりと中の横棒 */
      ctx.beginPath();
      cam.quad(ctx, x - 0.03, 1.15, z0, x + 0.03, 1.15, z0, x + 0.03, 1.15, z1, x - 0.03, 1.15, z1);
      cam.quad(ctx, x, 1.1, z0, x, 1.15, z0, x, 1.15, z1, x, 1.1, z1);
      cam.quad(ctx, x, 0.6, z0, x, 0.64, z0, x, 0.64, z1, x, 0.6, z1);
      ctx.fillStyle = col(A.fenceP, nx, 0.3, 0, lit, d); ctx.fill();
    }
    /* 支柱 */
    ctx.beginPath();
    for (i = 0; i < zs.length; i++) {
      z = zs[i];
      if (pxSize(x, 0.6, z, 0.06) < 0.3) continue;
      cam.quad(ctx, x, 0, z - 0.03, x, 1.15, z - 0.03, x, 1.15, z + 0.03, x, 0, z + 0.03);
    }
    ctx.fillStyle = col(A.fenceP, nx, 0, 0, lit * 0.8, 40); ctx.fill();
  }

  /* ベンチなど */
  function drawFurniture(ctx, t) {
    var p = S.pal;
    var items = [[-26, 'b'], [-11, 'v'], [19, 'b'], [34, 't'], [49, 'b'], [64, 'v'], [79, 'b'], [109, 'b'], [124, 't']];
    items.sort(function (a, b) { return Math.abs(b[0] - cam.z) - Math.abs(a[0] - cam.z); });
    for (var i = 0; i < items.length; i++) {
      var z = items[i][0], k = items[i][1];
      if (!inFront(7, z, 3)) continue;
      var d = dist(7.2, z);
      if (k === 'b') {
        /* 青い座席が4つ並ぶベンチ */
        box(ctx, 7.6, 7.9, 0, 0.42, z - 1.0, z - 0.95, [90, 92, 96], 0, d);
        box(ctx, 7.6, 7.9, 0, 0.42, z + 0.95, z + 1.0, [90, 92, 96], 0, d);
        box(ctx, 7.25, 8.0, 0.42, 0.47, z - 1.05, z + 1.05, A.bench, 0.2, d);
        box(ctx, 7.95, 8.05, 0.47, 0.88, z - 1.05, z + 1.05, A.bench, 0.2, d);
      } else if (k === 'v') {
        /* 自動販売機（夜は光る） */
        box(ctx, 7.6, 8.5, 0, 1.83, z - 0.55, z + 0.55, [200, 60, 60], 0, d);
        ctx.beginPath();
        if (cam.quad(ctx, 7.59, 1.0, z - 0.45, 7.59, 1.7, z - 0.45, 7.59, 1.7, z + 0.45, 7.59, 1.0, z + 0.45)) {
          ctx.fillStyle = U.rgb(U.mix([180, 190, 200], [255, 250, 230], 0.3 + 0.7 * p.lights)); ctx.fill();
        }
        ctx.beginPath();
        for (var r = 0; r < 3; r++) for (var c2 = 0; c2 < 5; c2++) {
          var zz = z - 0.36 + c2 * 0.18, yy = 1.12 + r * 0.2;
          cam.quad(ctx, 7.585, yy, zz - 0.05, 7.585, yy + 0.12, zz - 0.05, 7.585, yy + 0.12, zz + 0.05, 7.585, yy, zz + 0.05);
        }
        ctx.fillStyle = 'rgba(60,110,170,0.75)'; ctx.fill();
      } else {
        /* ごみ箱 */
        box(ctx, 7.7, 8.2, 0, 0.95, z - 0.6, z + 0.6, [150, 156, 160], 0, d);
      }
    }
  }

  /* 柱の接近灯（オレンジにまたたく） */
  ST.warn = 0;
  function drawWarnLamp(ctx, x, y, z, t, d) {
    var w = ST.warn;
    box(ctx, x - 0.08, x, y - 0.12, y + 0.12, z - 0.1, z + 0.1, [70, 70, 72], 0, d);
    var on = w > 0 && (Math.floor(t * 2.2) % 2 === 0);
    var q = cam.proj(x - 0.09, y, z); if (!q) return;
    var r = Math.max(0.8, 0.07 * q.s);
    ctx.fillStyle = on ? 'rgb(255,170,40)' : 'rgb(120,80,40)';
    ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 0.55, r, 0, 0, U.TAU); ctx.fill();
    if (on) {
      var R = r * 7;
      var gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R);
      gr.addColorStop(0, 'rgba(255,170,60,' + (0.5 * w).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.fillRect(q.x - R, q.y - R, R * 2, R * 2); ctx.restore();
    }
  }

  /* つり下げの時計（数字なし・針だけ）。夕方へ進む */
  ST.clockMin = 15 * 60 + 40;
  function drawClock(ctx, x, y, z, t) {
    if (!inFront(x, z, 1)) return;
    var q = cam.proj(x, y, z); if (!q) return;
    var d = dist(x, z);
    ctx.beginPath(); cam.seg(ctx, x, y + 0.32, z, x, CEIL, z);
    ctx.strokeStyle = col([90, 90, 94], 0, 0, -1, 0, d); ctx.lineWidth = Math.max(0.8, 0.03 * q.s); ctx.stroke();
    /* 文字盤（カメラ向きの楕円。横から見るとつぶれる） */
    var r = 0.3 * q.s;
    var fz = -cam.cyw, fx = -cam.syw;
    var squash = Math.abs(Math.cos(cam.yaw)) * 0.95 + 0.05;
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.scale(squash, 1);
    ctx.fillStyle = col([60, 62, 66], 0, 0, -1, 0, d);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.1, 0, U.TAU); ctx.fill();
    var face = U.mix(S.light([238, 238, 232], 0, 0, -1, 0, [0, 0, 0]), [255, 250, 236], 0.6 * S.pal.lights);
    ctx.fillStyle = U.rgb(face);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(30,30,34,0.85)';
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * U.TAU;
      ctx.lineWidth = Math.max(0.6, r * (i % 3 === 0 ? 0.07 : 0.035));
      ctx.beginPath(); ctx.moveTo(Math.sin(a) * r * 0.78, -Math.cos(a) * r * 0.78); ctx.lineTo(Math.sin(a) * r * 0.92, -Math.cos(a) * r * 0.92); ctx.stroke();
    }
    var m = ST.clockMin, ha = (m / 720) * U.TAU, ma = (m % 60) / 60 * U.TAU;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.8, r * 0.09);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(ha) * r * 0.5, -Math.cos(ha) * r * 0.5); ctx.stroke();
    ctx.lineWidth = Math.max(0.6, r * 0.06);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(ma) * r * 0.75, -Math.cos(ma) * r * 0.75); ctx.stroke();
    ctx.restore();
  }
})(window);
