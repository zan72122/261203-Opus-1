/* モノレール — 軌道桁（コンクリートの太い桁）・T字の橋脚・高架駅（ホーム・ホーム柵・屋根・改札階・階段）・人 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam, light = MR.light, R = MR.route, F = MR.face;
  var P = MR.pal, quad = MR.quad, H = U.hex;
  var TK = MR.track = {};
  var BT = R.BT, BH = R.BH, BW = R.BW, G = R.G, WY = R.WY;
  var CONC = H('#b9b4aa'), CONC2 = H('#a9a59c'), RUN = H('#8e8a82');

  /* 駅の範囲（x）：ST_X ± 37 */
  var SX = R.ST_X, SHALF = 37;
  function inStation(x) { var xm = U.mod(x, R.LX); return Math.abs(xm - SX) < SHALF + 4; }
  TK.inStation = inStation;

  /* カメラの位置に近い弧長 */
  function camS() { return R.sOfX(cam.x); }

  /* ---------- 軌道桁 ---------- */
  var pA = {}, pB = {}, pC = {}, pD = {};
  /* n：線路の位置（-G 手前 / +G 向こう）。距離の帯ごとにまとめて塗る */
  TK.drawBeam = function (ctx, n) {
    var step = R.PSTEP / 2, cs = camS(), reach = 1100;
    var k0 = Math.floor((cs - reach) / step), k1 = Math.ceil((cs + reach) / step);
    var bands = [0, 120, 320, 99999], b, k;
    var hw = BW / 2, top = BT, bot = BT - BH;
    for (b = 0; b < 3; b++) {
      var dm = (bands[b] + Math.min(bands[b + 1], 900)) / 2;
      /* 横の面（見える側）・上の面・下の面 */
      for (var pass = 0; pass < 3; pass++) {
        var any = false;
        ctx.beginPath();
        for (k = k0; k < k1; k++) {
          var s0 = k * step, s1 = s0 + step;
          R.at(s0, n, pA);
          var dx = pA.x - cam.x, dz = pA.z - cam.z, dd = Math.sqrt(dx * dx + dz * dz);
          if (dd < bands[b] - step || dd >= bands[b + 1] + step) continue;
          R.at(s1, n, pB);
          var mx = (pA.x + pB.x) / 2, mz = (pA.z + pB.z) / 2;
          var dd2 = Math.sqrt((mx - cam.x) * (mx - cam.x) + (mz - cam.z) * (mz - cam.z));
          if (dd2 < bands[b] || dd2 >= bands[b + 1]) continue;
          if (!cam.vis(mx, BT - 0.75, mz, step * 0.6 + 2)) continue;
          var nx = -pA.sn, nz = pA.c;   /* +n の向き */
          if (pass === 0) {
            var sd = ((cam.x - mx) * nx + (cam.z - mz) * nz) > 0 ? 1 : -1;
            var ax = pA.x + nx * hw * sd, az = pA.z + nz * hw * sd, bx = pB.x + (-pB.sn) * hw * sd, bz = pB.z + pB.c * hw * sd;
            any = quad(ctx, ax, top, az, bx, top, bz, bx, bot, bz, ax, bot, az) || any;
          } else if (pass === 1 && cam.y > top) {
            any = quad(ctx, pA.x - nx * hw, top, pA.z - nz * hw, pB.x + pB.sn * hw, top, pB.z - pB.c * hw,
              pB.x - pB.sn * hw, top, pB.z + pB.c * hw, pA.x + nx * hw, top, pA.z + nz * hw) || any;
          } else if (pass === 2 && cam.y < bot) {
            any = quad(ctx, pA.x - nx * hw, bot, pA.z - nz * hw, pB.x + pB.sn * hw, bot, pB.z - pB.c * hw,
              pB.x - pB.sn * hw, bot, pB.z + pB.c * hw, pA.x + nx * hw, bot, pA.z + nz * hw) || any;
          }
        }
        if (!any) continue;
        if (pass === 0) {
          /* 横の面は、カメラに向いている向きで明るさを */
          var sdn = n > 0 ? -1 : -1;
          ctx.fillStyle = light.css(CONC, 0.0, 0, sdn, dm);
        } else if (pass === 1) ctx.fillStyle = light.css(RUN, 0, 1, 0, dm);
        else ctx.fillStyle = light.css(CONC2, 0, -1, 0, dm);
        ctx.fill();
      }
    }
    /* 近いところ：桁の継ぎ目と、横の電車線（給電レール） */
    ctx.strokeStyle = light.css([0.25, 0.26, 0.28], 0, 0, -1, 80);
    ctx.lineWidth = 1;
    var near = 260, kk0 = Math.floor((cs - near) / step), kk1 = Math.ceil((cs + near) / step);
    ctx.beginPath();
    var started = false;
    for (k = kk0; k <= kk1; k++) {
      R.at(k * step, n, pA);
      var nx2 = -pA.sn, nz2 = pA.c;
      var sd2 = ((cam.x - pA.x) * nx2 + (cam.z - pA.z) * nz2) > 0 ? 1 : -1;
      var x = pA.x + nx2 * (hw + 0.03) * sd2, z = pA.z + nz2 * (hw + 0.03) * sd2;
      if (cam.p(x, BT - 0.95, z)) {
        if (!started) { ctx.moveTo(cam.sx, cam.sy); started = true; } else ctx.lineTo(cam.sx, cam.sy);
      } else started = false;
    }
    var k2 = cam.f / Math.max(5, Math.abs(cam.z - n));
    ctx.lineWidth = Math.max(0.8, 0.12 * k2);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.6, 0.05 * k2);
    ctx.strokeStyle = light.css([0.42, 0.42, 0.42], 0, 0, -1, 80);
    ctx.beginPath();
    for (k = Math.floor((cs - near) / R.PSTEP); k <= Math.ceil((cs + near) / R.PSTEP); k++) {
      R.at(k * R.PSTEP, n, pA);
      var sd3 = ((cam.x - pA.x) * (-pA.sn) + (cam.z - pA.z) * pA.c) > 0 ? 1 : -1;
      var px = pA.x - pA.sn * (hw + 0.02) * sd3, pz = pA.z + pA.c * (hw + 0.02) * sd3;
      MR.line(ctx, px, BT, pz, px, BT - BH, pz);
    }
    ctx.stroke();
  };

  /* ---------- 橋脚 ---------- */
  /* 向きのある箱：中心の下 (x, y0, z)、前向き (fx,fz)、長さ L（前後）、幅 B（左右）、高さ */
  function obox(ctx, x, y0, y1, z, fx, fz, L, B, col, d, top) {
    var nx = -fz, nz = fx, hl = L / 2, hb = B / 2;
    var faces = [[fx, fz, hl, hb, nx, nz], [-fx, -fz, hl, hb, nx, nz], [nx, nz, hb, hl, fx, fz], [-nx, -nz, hb, hl, fx, fz]];
    for (var i = 0; i < 4; i++) {
      var f = faces[i], ox = f[0], oz = f[1];
      var cx = x + ox * f[2], cz = z + oz * f[2];
      if ((cam.x - cx) * ox + (cam.z - cz) * oz <= 0) continue;
      var tx = f[4] * f[3], tz = f[5] * f[3];
      ctx.fillStyle = light.css(col, ox, 0, oz, d);
      ctx.beginPath(); quad(ctx, cx - tx, y0, cz - tz, cx + tx, y0, cz + tz, cx + tx, y1, cz + tz, cx - tx, y1, cz - tz); ctx.fill();
    }
    if (top !== false && cam.y > y1) {
      ctx.fillStyle = light.css(col, 0, 1, 0, d);
      ctx.beginPath();
      quad(ctx, x + fx * hl + nx * hb, y1, z + fz * hl + nz * hb, x + fx * hl - nx * hb, y1, z + fz * hl - nz * hb,
        x - fx * hl - nx * hb, y1, z - fz * hl - nz * hb, x - fx * hl + nx * hb, y1, z - fz * hl + nz * hb);
      ctx.fill();
    }
  }
  TK.obox = obox;

  /* 柱の上の横ばり（はり出し部分の下が斜め） */
  var CH = new Float64Array(18);
  function crosshead(ctx, x, z, fx, fz, d) {
    var nx = -fz, nz = fx, hl = 0.95, W = G + 1.25, y1 = BT - BH, y0 = y1 - 1.7, ye = y1 - 0.75, wi = 1.2;
    /* 前と後ろの面（6角形） */
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      var ox = fx * sgn, oz = fz * sgn, cx = x + ox * hl, cz = z + oz * hl;
      if ((cam.x - cx) * ox + (cam.z - cz) * oz <= 0) continue;
      var pts = [[-W, y1], [W, y1], [W, ye], [wi, y0], [-wi, y0], [-W, ye]];
      for (var i = 0; i < 6; i++) { CH[i * 3] = cx + nx * pts[i][0]; CH[i * 3 + 1] = pts[i][1]; CH[i * 3 + 2] = cz + nz * pts[i][0]; }
      ctx.fillStyle = light.css(CONC, ox, 0, oz, d);
      ctx.beginPath(); MR.poly(ctx, CH, 6); ctx.fill();
    }
    /* 両はしの面と、斜めの下面 */
    for (var e = -1; e <= 1; e += 2) {
      var ex = x + nx * W * e, ez = z + nz * W * e;
      if ((cam.x - ex) * nx * e + (cam.z - ez) * nz * e > 0) {
        ctx.fillStyle = light.css(CONC, nx * e, 0, nz * e, d);
        ctx.beginPath(); quad(ctx, ex - fx * hl, y1, ez - fz * hl, ex + fx * hl, y1, ez + fz * hl, ex + fx * hl, ye, ez + fz * hl, ex - fx * hl, ye, ez - fz * hl); ctx.fill();
      }
      if (cam.y < ye) {
        var ix = x + nx * wi * e, iz = z + nz * wi * e;
        ctx.fillStyle = light.css(CONC2, nx * e * 0.6, -0.8, nz * e * 0.6, d);
        ctx.beginPath(); quad(ctx, ex - fx * hl, ye, ez - fz * hl, ex + fx * hl, ye, ez + fz * hl, ix + fx * hl, y0, iz + fz * hl, ix - fx * hl, y0, iz - fz * hl); ctx.fill();
      }
    }
    if (cam.y > y1) {
      ctx.fillStyle = light.css(CONC, 0, 1, 0, d);
      ctx.beginPath(); quad(ctx, x - fx * hl - nx * W, y1, z - fz * hl - nz * W, x + fx * hl - nx * W, y1, z + fz * hl - nz * W, x + fx * hl + nx * W, y1, z + fz * hl + nz * W, x - fx * hl + nx * W, y1, z - fz * hl + nz * W); ctx.fill();
    }
  }

  var pillars = [];
  TK.collectPillars = function () {
    pillars.length = 0;
    var cs = camS(), reach = 1100;
    var k0 = Math.floor((cs - reach) / R.PSTEP), k1 = Math.ceil((cs + reach) / R.PSTEP);
    for (var k = k0; k <= k1; k++) {
      var s = k * R.PSTEP;
      var p = R.at(s, 0, {});
      if (inStation(p.x)) continue;
      if (!cam.vis(p.x, BT / 2, p.z, BT)) continue;
      p.d = cam.depth(p.x, 6, p.z);
      p.land = R.onLand(p.x, p.z);
      p.dist = cam.dist(p.x, 6, p.z);
      pillars.push(p);
    }
    pillars.sort(function (a, b) { return b.d - a.d; });
  };
  TK.drawPillars = function (ctx) {
    for (var i = 0; i < pillars.length; i++) {
      var p = pillars[i], fx = p.c, fz = p.sn, d = p.dist;
      var base = p.land ? 0 : WY + 0.6;
      if (!p.land) obox(ctx, p.x, WY - 0.4, WY + 0.6, p.z, fx, fz, 4.2, 5.2, [0.7, 0.68, 0.64], d);
      obox(ctx, p.x, base, BT - BH - 1.5, p.z, fx, fz, 1.7, 2.1, CONC, d, false);
      crosshead(ctx, p.x, p.z, fx, fz, d);
    }
  };
  /* 映りこみ用：橋脚の柱の暗い影（水面の下へ） */
  TK.drawReflect = function (ctx, alpha) {
    var my = 2 * WY;
    ctx.fillStyle = U.css(U.mix3(light.shade(CONC, 0, 0, -1, 300, [0, 0, 0]), P.deep, 0.5), alpha);
    ctx.beginPath();
    for (var i = 0; i < pillars.length; i++) {
      var p = pillars[i];
      if (p.land) continue;
      var nx = -p.sn, nz = p.c, w = 1.05;
      /* 柱 */
      quad(ctx, p.x - p.c * w, my - (WY + 0.6), p.z - p.sn * w, p.x + p.c * w, my - (WY + 0.6), p.z + p.sn * w,
        p.x + p.c * w, my - (BT - BH), p.z + p.sn * w, p.x - p.c * w, my - (BT - BH), p.z - p.sn * w);
      /* 横ばり */
      quad(ctx, p.x - nx * (G + 1.2), my - (BT - BH - 1.4), p.z - nz * (G + 1.2), p.x + nx * (G + 1.2), my - (BT - BH - 1.4), p.z + nz * (G + 1.2),
        p.x + nx * (G + 1.2), my - (BT - BH), p.z + nz * (G + 1.2), p.x - nx * (G + 1.2), my - (BT - BH), p.z - nz * (G + 1.2));
    }
    ctx.fill();
    /* 桁（2本） */
    var cs = camS(), step = R.PSTEP;
    ctx.beginPath();
    for (var k = Math.floor((cs - 700) / step); k < Math.ceil((cs + 700) / step); k++) {
      R.at(k * step, 0, pA); R.at((k + 1) * step, 0, pB);
      if (R.onLand(pA.x, pA.z) && R.onLand(pB.x, pB.z)) continue;
      quad(ctx, pA.x + pA.sn * 2.6, my - BT, pA.z - pA.c * 2.6, pB.x + pB.sn * 2.6, my - BT, pB.z - pB.c * 2.6,
        pB.x + pB.sn * 2.6, my - (BT - BH), pB.z - pB.c * 2.6, pA.x + pA.sn * 2.6, my - (BT - BH), pA.z - pA.c * 2.6);
    }
    ctx.fill();
  };

  /* ---------- 駅 ---------- */
  var PLAT = 13.75;          /* ホームの床の高さ */
  var ROOF0 = 18.7, ROOF1 = 19.25;
  var gateU = [];            /* ホーム柵の開口（x） */
  TK.PLAT = PLAT;
  TK.setGates = function (stopFrontX, offsets) {
    gateU.length = 0;
    for (var i = 0; i < offsets.length; i++) gateU.push(stopFrontX - offsets[i] - SX);
  };
  /* 駅の中心からの x で、ホーム柵の開口を決める */
  TK.setGatesRel = function (xs) {
    gateU.length = 0;
    for (var i = 0; i < xs.length; i++) gateU.push(xs[i]);
  };
  function sx(o) { return SX + o; }
  /* 駅の中心のコピー（くり返し） */
  function stOff() { return R.near(SX, cam.x) - SX; }

  function abox(ctx, x0, x1, y0, y1, z0, z1, col, d, skipTop) {
    MR.city.abox(ctx, x0, x1, y0, y1, z0, z1, col, d);
  }

  /* 改札階・駅の柱・階段（線路より下にあるもの） */
  TK.drawStationLow = function (ctx, t) {
    var o = stOff(), X = SX + o, d = cam.dist(X, 10, 0);
    if (d > 1300 || !cam.vis(X, 10, 0, 60)) return;
    var night = P.night;
    /* 大きな柱（分離帯の中） */
    for (var i = -1; i <= 1; i += 2) for (var j = 0; j < 2; j++) {
      var px = X + i * (j ? 31 : 12);
      abox(ctx, px - 1.3, px + 1.3, 0, 10.6, -1.6, 1.6, CONC, d);
    }
    /* 改札階の箱（パネルと窓） */
    var cx0 = X - 24, cx1 = X + 24, cz0 = -11.5, cz1 = 11.5, y0 = 6.0, y1 = 10.6;
    var wall = H('#d9dad6');
    abox(ctx, cx0, cx1, y0, y1, cz0, cz1, wall, d);
    if (cam.z < cz0 && F.set(cx0, y0, cz0, 1, 0, 0, 0, 1, 0, 0, 48, 0, 4.6)) {
      var sc = F.scale();
      ctx.fillStyle = night > 0.1 ? light.emit([1, 0.95, 0.85], d, 0.95, 1) : light.css([0.3, 0.38, 0.46], 0, 0.2, -1, d);
      ctx.beginPath(); F.rect(ctx, 1.5, 0.9, 46.5, 3.6); ctx.fill();
      if (sc > 2) {
        ctx.fillStyle = light.css([0.75, 0.77, 0.78], 0, 0, -1, d);
        ctx.beginPath(); for (var u = 1.5; u <= 46.6; u += 3) F.rect(ctx, u - 0.08, 0.9, u + 0.08, 3.6); ctx.fill();
      }
      /* 駅の色の帯（文字なし） */
      ctx.fillStyle = light.css(H('#1f5fae'), 0, 0, -1, d);
      ctx.beginPath(); F.rect(ctx, 0, 3.85, 48, 4.25); ctx.fill();
    }
    /* 下の床（ホームを支える床） */
    abox(ctx, X - SHALF, X + SHALF, 10.6, 11.45, -9.3, 9.3, CONC, d);
    /* 階段（歩道から改札階へ。屋根つき） */
    var s0 = X + 7, s1 = X + 25, z0 = -21.2, z1 = -17.4;
    var stairCol = H('#c9ccce');
    /* 渡り廊下 */
    abox(ctx, X + 3, X + 9, 6.0, 9.4, -17.4, -11.5, stairCol, d);
    if (cam.z < -17.4 && F.set(X + 3, 6.0, -17.4, 1, 0, 0, 0, 1, 0, 0, 6, 0, 3.4)) {
      ctx.fillStyle = night > 0.1 ? light.emit([1, 0.95, 0.85], d, 0.9, 1) : light.css([0.32, 0.4, 0.48], 0, 0.2, -1, d);
      ctx.beginPath(); F.rect(ctx, 0.5, 1.0, 5.5, 3.0); ctx.fill();
    }
    /* 斜めの階段の箱：側面（台形）と屋根 */
    var hS = 6.0, roofH = 3.2;
    ctx.fillStyle = light.css(stairCol, 0, 0, -1, d);
    ctx.beginPath();
    MR.poly(ctx, [s0, 0, z0, s0, hS + roofH, z0, s1, roofH, z0, s1, 0, z0], 4);
    ctx.fill();
    /* ガラスの窓（斜め） */
    ctx.fillStyle = night > 0.1 ? light.emit([1, 0.94, 0.82], d, 0.8, 0.9) : light.css([0.36, 0.45, 0.52], 0, 0.3, -1, d);
    ctx.beginPath();
    MR.poly(ctx, [s0 + 0.8, hS + 0.9, z0 - 0.02, s0 + 0.8, hS + roofH - 0.5, z0 - 0.02, s1 - 0.8, roofH - 0.5 + 0.27, z0 - 0.02, s1 - 0.8, 0.9 + 0.27, z0 - 0.02], 4);
    ctx.fill();
    if (cam.y > roofH) {
      ctx.fillStyle = light.css(stairCol, 0.3, 0.95, 0, d);
      ctx.beginPath(); MR.poly(ctx, [s0, hS + roofH, z0, s1, roofH, z0, s1, roofH, z1, s0, hS + roofH, z1], 4); ctx.fill();
    }
    if (cam.x > s1) { ctx.fillStyle = light.css(stairCol, 1, 0, 0, d); ctx.beginPath(); quad(ctx, s1, 0, z0, s1, 0, z1, s1, roofH, z1, s1, roofH, z0); ctx.fill(); }
  };

  /* ホーム（向こう側）：線路より奥 */
  TK.drawStationFar = function (ctx, t) {
    var o = stOff(), X = SX + o, d = cam.dist(X, 14, 6);
    if (d > 1300 || !cam.vis(X, 14, 6, 50)) return;
    var plat = H('#c5c3bc');
    abox(ctx, X - SHALF + 1, X + SHALF - 1, 11.45, PLAT, 3.55, 9.0, plat, d);
    /* 向こうのホームの柵と屋根の柱 */
    roofCols(ctx, X, 8.6, d);
    if (P.night > 0.1) {
      ctx.fillStyle = light.emit([1, 0.96, 0.88], d, 0.55 * P.night, 1);
      ctx.beginPath(); quad(ctx, X - SHALF, PLAT + 0.01, 3.6, X + SHALF, PLAT + 0.01, 3.6, X + SHALF, PLAT + 0.01, 9, X - SHALF, PLAT + 0.01, 9); ctx.fill();
    }
  };
  function roofCols(ctx, X, z, d) {
    ctx.fillStyle = light.css([0.82, 0.83, 0.84], 0, 0, -1, d);
    ctx.beginPath();
    for (var x = X - SHALF + 3; x <= X + SHALF - 2; x += 12.4) quad(ctx, x - 0.18, PLAT, z, x + 0.18, PLAT, z, x + 0.18, ROOF0, z, x - 0.18, ROOF0, z);
    ctx.fill();
  }

  /* ホーム（手前）・ホーム柵・人：自分の列車の手前 */
  TK.drawStationNear = function (ctx, t, people, gateOpen) {
    var o = stOff(), X = SX + o, d = cam.dist(X, 14, -6);
    if (d > 1300 || !cam.vis(X, 14, -6, 50)) return;
    var plat = H('#c9c7c0'), night = P.night;
    abox(ctx, X - SHALF + 1, X + SHALF - 1, 11.45, PLAT, -9.0, -3.55, plat, d);
    /* 外側の白い化粧板と、色の帯 */
    if (cam.z < -9 && F.set(X - SHALF + 1, 11.45, -9.0, 1, 0, 0, 0, 1, 0, 0, 2 * SHALF - 2, 0, 2.3)) {
      ctx.fillStyle = light.css(H('#eceeed'), 0, 0, -1, d);
      ctx.beginPath(); F.rect(ctx, 0, 0, 2 * SHALF - 2, 2.3); ctx.fill();
      ctx.fillStyle = light.css(H('#1f5fae'), 0, 0, -1, d);
      ctx.beginPath(); F.rect(ctx, 0, 1.45, 2 * SHALF - 2, 1.75); ctx.fill();
    }
    if (cam.y > PLAT) {
      /* 床の明かり（夜） */
      if (night > 0.1) {
        ctx.fillStyle = light.emit([1, 0.97, 0.9], d, 0.6 * night, 0.8);
        ctx.beginPath(); quad(ctx, X - SHALF + 1, PLAT + 0.01, -9, X + SHALF - 1, PLAT + 0.01, -9, X + SHALF - 1, PLAT + 0.01, -3.6, X - SHALF + 1, PLAT + 0.01, -3.6); ctx.fill();
      }
      /* 点字ブロック（黄色い線） */
      ctx.fillStyle = light.css(H('#e8c232'), 0, 1, 0, d);
      ctx.beginPath(); quad(ctx, X - SHALF + 2, PLAT + 0.02, -4.75, X + SHALF - 2, PLAT + 0.02, -4.75, X + SHALF - 2, PLAT + 0.02, -4.45, X - SHALF + 2, PLAT + 0.02, -4.45); ctx.fill();
    }
    /* 人 */
    drawPeople(ctx, people, X, t);
    /* ホーム柵（腰の高さの白いパネル。扉の前は開く） */
    var gz = -3.95, gy0 = PLAT, gy1 = PLAT + 1.25;
    var panel = H('#eef0ef'), segs = [], a = X - SHALF + 2;
    var ops = [];
    for (var i = 0; i < gateU.length; i++) ops.push(X + gateU[i]);
    ops.sort(function (p, q) { return p - q; });
    for (i = 0; i < ops.length; i++) { segs.push([a, ops[i] - 1.1]); a = ops[i] + 1.1; }
    segs.push([a, X + SHALF - 2]);
    ctx.fillStyle = light.css(panel, 0, 0, -1, d);
    ctx.beginPath();
    for (i = 0; i < segs.length; i++) if (segs[i][1] > segs[i][0]) quad(ctx, segs[i][0], gy0, gz, segs[i][1], gy0, gz, segs[i][1], gy1, gz, segs[i][0], gy1, gz);
    /* 開く扉（左右にしまわれる） */
    var gw = 0.95 * (1 - gateOpen);
    for (i = 0; i < ops.length; i++) {
      quad(ctx, ops[i] - 1.1, gy0, gz - 0.05, ops[i] - 1.1 + gw, gy0, gz - 0.05, ops[i] - 1.1 + gw, gy1 - 0.08, gz - 0.05, ops[i] - 1.1, gy1 - 0.08, gz - 0.05);
      quad(ctx, ops[i] + 1.1 - gw, gy0, gz - 0.05, ops[i] + 1.1, gy0, gz - 0.05, ops[i] + 1.1, gy1 - 0.08, gz - 0.05, ops[i] + 1.1 - gw, gy1 - 0.08, gz - 0.05);
    }
    ctx.fill();
    /* 柵の上の線と、扉のふちの色 */
    ctx.fillStyle = light.css(H('#1f5fae'), 0, 0, -1, d);
    ctx.beginPath();
    for (i = 0; i < segs.length; i++) if (segs[i][1] > segs[i][0]) quad(ctx, segs[i][0], gy1 - 0.16, gz - 0.01, segs[i][1], gy1 - 0.16, gz - 0.01, segs[i][1], gy1, gz - 0.01, segs[i][0], gy1, gz - 0.01);
    ctx.fill();
    /* 外側のガラスの柵 */
    ctx.fillStyle = U.css(U.mix3(light.shade([0.75, 0.85, 0.9], 0, 0, -1, d, [0, 0, 0]), P.hor, 0.3), 0.28);
    ctx.beginPath(); quad(ctx, X - SHALF + 1, PLAT, -8.95, X + SHALF - 1, PLAT, -8.95, X + SHALF - 1, PLAT + 1.3, -8.95, X - SHALF + 1, PLAT + 1.3, -8.95); ctx.fill();
    ctx.strokeStyle = light.css([0.7, 0.72, 0.74], 0, 0, -1, d); ctx.lineWidth = Math.max(0.7, 0.05 * cam.f / Math.max(1, d));
    ctx.beginPath(); MR.line(ctx, X - SHALF + 1, PLAT + 1.3, -8.95, X + SHALF - 1, PLAT + 1.3, -8.95);
    for (var x = X - SHALF + 1; x <= X + SHALF - 1; x += 2.5) MR.line(ctx, x, PLAT, -8.95, x, PLAT + 1.3, -8.95);
    ctx.stroke();
    roofCols(ctx, X, -8.6, d);
  };

  /* 屋根（いちばん上） */
  TK.drawRoof = function (ctx, t) {
    var o = stOff(), X = SX + o, d = cam.dist(X, 19, 0);
    if (d > 1300 || !cam.vis(X, 19, 0, 50)) return;
    var x0 = X - SHALF - 1, x1 = X + SHALF + 1, z0 = -9.8, z1 = 9.8, night = P.night;
    var top = H('#d4d6d6');
    /* 屋根の下面（明かり） */
    if (cam.y < ROOF0) {
      ctx.fillStyle = night > 0.1 ? light.emit([0.98, 0.95, 0.88], d, 0.55 + 0.4 * night, 1) : light.css([1.25, 1.25, 1.22], 0, 0.3, 0, d);
      ctx.beginPath(); quad(ctx, x0, ROOF0, z0, x1, ROOF0, z0, x1, ROOF0, z1, x0, ROOF0, z1); ctx.fill();
      /* 照明の列 */
      ctx.fillStyle = night > 0.1 ? 'rgba(255,255,245,0.95)' : light.css([0.95, 0.95, 0.93], 0, -1, 0, d);
      ctx.beginPath();
      for (var zz = -6.5; zz <= 6.5; zz += 13) quad(ctx, x0 + 2, ROOF0 - 0.01, zz - 0.15, x1 - 2, ROOF0 - 0.01, zz - 0.15, x1 - 2, ROOF0 - 0.01, zz + 0.15, x0 + 2, ROOF0 - 0.01, zz + 0.15);
      ctx.fill();
    }
    /* ふち（手前と横） */
    MR.city.abox(ctx, x0, x1, ROOF0, ROOF1, z0, z1, top, d);
    /* 屋根の上のゆるい山形 */
    if (cam.y > ROOF1) {
      ctx.fillStyle = light.css(top, 0, 0.9, -0.3, d);
      ctx.beginPath(); quad(ctx, x0, ROOF1, z0, x1, ROOF1, z0, x1, ROOF1 + 0.9, 0, x0, ROOF1 + 0.9, 0); ctx.fill();
      ctx.fillStyle = light.css(top, 0, 0.9, 0.3, d);
      ctx.beginPath(); quad(ctx, x0, ROOF1, z1, x1, ROOF1, z1, x1, ROOF1 + 0.9, 0, x0, ROOF1 + 0.9, 0); ctx.fill();
    }
    
  };

  /* ---------- 人（ホームで待つ・おりてくる） ---------- */
  var SKIN = ['#f1c9a5', '#e6b48c', '#f4d2b4', '#d9a57e'];
  var CLOTH = ['#3a5a8c', '#c44a3a', '#e8e0cc', '#4f7a4a', '#2c2f38', '#d88a2e', '#7a5a9a', '#f0f0ee'];
  TK.makePeople = function (n, seed) {
    var r = U.rng(seed), out = [];
    for (var i = 0; i < n; i++) {
      var child = r() < 0.25;
      out.push({ x: (r() - 0.5) * 50, z: -5.2 - r() * 2.6, h: child ? 1.15 + r() * 0.15 : 1.55 + r() * 0.25, skin: SKIN[(r() * 4) | 0],
        top: CLOTH[(r() * CLOTH.length) | 0], bot: r() < 0.5 ? '#2a2d36' : '#5a4e44', hair: r() < 0.8 ? '#2a201a' : '#6a5040',
        tx: 0, tz: -5.2, a: 1, ph: r() * 9, walk: 0, bag: r() < 0.4 ? CLOTH[(r() * CLOTH.length) | 0] : null });
    }
    return out;
  };
  function drawPeople(ctx, people, X, t) {
    if (!people || !people.length) return;
    for (var q = 0; q < people.length; q++) people[q].sh = 0;
    var d0 = cam.dist(X, 14, -6);
    if (d0 > 260) return;
    /* 奥から */
    var list = people.slice().sort(function (a, b) { return cam.depth(X + b.x, 14, b.z) - cam.depth(X + a.x, 14, a.z); });
    var dark = P.night * 0.35;
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (p.a <= 0.01) continue;
      if (!cam.p(X + p.x, PLAT + (p.y || 0), p.z)) continue;
      var bx = cam.sx, by = cam.sy, k = cam.f / cam.sz, h = p.h * k;
      p.sx = bx; p.sy = by - h * 0.5; p.sh = h;
      if (h < 3) continue;
      ctx.globalAlpha = p.a;
      /* うで：手をあげる（よろこぶ・おどろく）／耳をふさぐ */
      var ar = p.arms || 0, cv = p.cover || 0;
      if (ar > 0.02 || cv > 0.02) {
        var wv = Math.sin(t * 9 + p.ph) * 0.25 * ar;
        ctx.strokeStyle = shadeCss(p.top, dark); ctx.lineWidth = Math.max(1, h * 0.065); ctx.lineCap = 'round';
        ctx.beginPath();
        for (var sd = -1; sd <= 1; sd += 2) {
          var shx = bx + sd * h * 0.12, shy = by - h * 0.76;
          var hx = cv > ar ? bx + sd * h * 0.1 : bx + sd * h * (0.22 + wv * sd * 0.3), hy = cv > ar ? by - h * 0.9 : by - h * (0.76 + 0.32 * ar);
          ctx.moveTo(shx, shy); ctx.quadraticCurveTo(bx + sd * h * 0.24, shy - h * 0.06, hx, hy);
        }
        ctx.stroke(); ctx.lineCap = 'butt';
      }
      var sw = p.walk > 0.05 ? Math.sin(t * 7 + p.ph) * 0.12 * h * p.walk : 0;
      var hw = h * 0.13;
      /* あし */
      ctx.strokeStyle = p.bot; ctx.lineWidth = Math.max(1, h * 0.08); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx - hw * 0.45, by - h * 0.46); ctx.lineTo(bx - hw * 0.45 + sw, by - h * 0.02);
      ctx.moveTo(bx + hw * 0.45, by - h * 0.46); ctx.lineTo(bx + hw * 0.45 - sw, by - h * 0.02); ctx.stroke();
      /* からだ */
      ctx.fillStyle = shadeCss(p.top, dark);
      ctx.beginPath();
      ctx.moveTo(bx - hw, by - h * 0.78); ctx.quadraticCurveTo(bx - hw * 1.15, by - h * 0.62, bx - hw * 0.95, by - h * 0.44);
      ctx.lineTo(bx + hw * 0.95, by - h * 0.44); ctx.quadraticCurveTo(bx + hw * 1.15, by - h * 0.62, bx + hw, by - h * 0.78);
      ctx.quadraticCurveTo(bx, by - h * 0.84, bx - hw, by - h * 0.78);
      ctx.fill();
      if (p.bag) { ctx.fillStyle = shadeCss(p.bag, dark + 0.1); ctx.fillRect(bx + hw * 0.7, by - h * 0.62, hw * 0.7, h * 0.16); }
      /* あたま */
      var hr = h * 0.085;
      ctx.fillStyle = shadeCss(p.skin, dark);
      ctx.beginPath(); ctx.arc(bx, by - h * 0.9, hr, 0, U.TAU); ctx.fill();
      ctx.fillStyle = p.hair;
      ctx.beginPath(); ctx.arc(bx, by - h * 0.915, hr * 1.02, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      ctx.lineCap = 'butt';
    }
    ctx.globalAlpha = 1;
  }
  /* 画面の点に近い人（さわると、とんで手をふる） */
  TK.hitPerson = function (people, x, y) {
    var best = null, bd = 1e9;
    if (!people) return null;
    for (var i = 0; i < people.length; i++) {
      var p = people[i];
      if (p.a < 0.3 || !p.sh || p.sh < 6) continue;
      var r = Math.max(28, p.sh * 0.7), dx = x - p.sx, dy = y - p.sy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < r && d < bd) { bd = d; best = p; }
    }
    return best;
  };
  var shc = {};
  function shadeCss(hex, k) {
    var key = hex + (k * 20 | 0);
    if (shc[key]) return shc[key];
    var c = U.hex(hex);
    return (shc[key] = U.css([c[0] * (1 - k), c[1] * (1 - k), c[2] * (1 - k * 0.6)]));
  }
})(window);
