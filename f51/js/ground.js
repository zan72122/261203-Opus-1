/* モノレール — 陸地・道路・歩道・横断歩道・公園・護岸 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam, light = MR.light, R = MR.route;
  var P = MR.pal;

  /* 大通り（線路の下）：まんなかに植えこみ、片側3車線、歩道 */
  var GR = MR.ground = {
    MED: 3.5,      /* 中央分離帯（橋脚が立つ） */
    ROAD: 14.6,    /* 車道の外のふち */
    CURB: 16.4,    /* 歩道のはじまり */
    WALK: 23,      /* 歩道の外のふち（ここから建物） */
    XS: [70, 205, 392, 522, 632],   /* 横の道（x の中心） */
    XW: 12,
    lanes: [5.3, 8.8, 12.3]
  };
  var SX = R.ST_X;
  GR.parks = [
    /* x0, x1, z0, z1 */
    [418, 498, 182, 268],
    [642, 692, 25, 200],
    [96, 170, -140, -70],
    [SX - 27, SX + 27, -56, -40, 200],      /* 駅前ロータリーのまんなかの植えこみ */
    [12, 62, -125, -29, 150],               /* 海ぞいの公園（街の入口） */
    [646, 694, -150, -29, 150]              /* 海ぞいの公園（街の出口） */
  ];
  /* 駅前広場（石だたみ）とロータリー（車道） */
  GR.plaza = [SX - 60, SX + 60, -94, GR.WALK > 0 ? -23 : -23];
  GR.rotary = [SX - 44, SX + 44, -68, -28];

  var poly = MR.poly, quad = MR.quad;
  var tmp = [0, 0, 0];
  function col(c, k, d) {
    tmp[0] = c[0] * k; tmp[1] = c[1] * k; tmp[2] = c[2] * k;
    return U.css(light.fog(tmp, d, tmp));
  }

  /* 陸地のコピー（くり返し）のずれ。カメラに近い順に */
  GR.copies = function () {
    var base = R.LX * Math.round((cam.x - 350) / R.LX), out = [];
    for (var k = -1; k <= 1; k++) {
      var o = base + k * R.LX;
      if (o + 720 < cam.x - 1600 || o - 20 > cam.x + 1600) continue;
      out.push(o);
    }
    return out;
  };

  var LP = new Float64Array(R.land.length * 3);
  GR.drawLand = function (ctx) {
    var cps = GR.copies(), i, k, L = R.land, n = L.length;
    var hy = cam.horizonY(), Hh = cam.H;
    /* 遠いほどかすむ（画面の縦のグラデーションで近似） */
    var lit = light.shade(P.land, 0, 1, 0, 0, [0, 0, 0]);
    var gr = ctx.createLinearGradient(0, Math.max(0, hy), 0, Hh);
    gr.addColorStop(0, U.css(U.mix3(lit, light.haze, 0.85)));
    gr.addColorStop(0.08, U.css(U.mix3(lit, light.haze, 0.55)));
    gr.addColorStop(0.35, U.css(U.mix3(lit, light.haze, 0.2)));
    gr.addColorStop(1, U.css(lit));
    for (k = 0; k < cps.length; k++) {
      var o = cps[k];
      /* 護岸（陸のふちのコンクリートの壁）：海から見える側だけ */
      ctx.fillStyle = col([0.72, 0.7, 0.66], light.amb[0] * 1.15 + light.sun[0] * 0.25, Math.abs(cam.x - o - 350));
      ctx.beginPath();
      for (i = 0; i < n; i++) {
        var a = L[i], b = L[(i + 1) % n];
        var ax = a[0] + o, az = a[1], bx = b[0] + o, bz = b[1];
        /* 外向きの法線（反時計回りか時計回りかに関係なく、カメラが外側にいるか） */
        var ex = bx - ax, ez = bz - az, nx = ez, nz = -ex;
        /* 陸の内側の点との位置関係で向きを決める */
        var mx = (ax + bx) / 2, mz = (az + bz) / 2;
        if (R.onLand(mx + nx * 0.01, mz + nz * 0.01)) { nx = -nx; nz = -nz; }
        if ((cam.x - mx) * nx + (cam.z - mz) * nz <= 0) continue;
        quad(ctx, ax, 0.3, az, bx, 0.3, bz, bx, R.WY - 0.4, bz, ax, R.WY - 0.4, az);
      }
      ctx.fill();
      /* 陸の面 */
      for (i = 0; i < n; i++) { LP[i * 3] = L[i][0] + o; LP[i * 3 + 1] = 0; LP[i * 3 + 2] = L[i][1]; }
      ctx.fillStyle = gr;
      ctx.beginPath(); poly(ctx, LP, n); ctx.fill();
    }
  };

  /* 道路・歩道・公園（陸地の上に重ねる） */
  GR.drawRoads = function (ctx) {
    var cps = GR.copies(), k, i, o, z0, z1, d;
    var night = P.night;
    var asph = [0.36, 0.37, 0.39], walk = [0.74, 0.71, 0.66], green = [0.36, 0.5, 0.3], med = [0.42, 0.52, 0.36];
    for (k = 0; k < cps.length; k++) {
      o = cps[k];
      d = Math.abs(cam.z) + 40;
      var up = light.amb[1] * 1.05 + light.sun[1] * Math.max(0, light.L[1]) * 0.9;
      /* 駅前広場とロータリー */
      var pl = GR.plaza, ro = GR.rotary;
      if (Math.abs(cam.x - (SX + o)) < 900) {
        ctx.fillStyle = col([0.8, 0.76, 0.7], up, d);
        ctx.beginPath(); quad(ctx, pl[0] + o, 0.03, pl[2], pl[1] + o, 0.03, pl[2], pl[1] + o, 0.03, pl[3], pl[0] + o, 0.03, pl[3]); ctx.fill();
        ctx.fillStyle = col(asph, up * (1 - 0.15 * night), d);
        ctx.beginPath(); quad(ctx, ro[0] + o, 0.05, ro[2], ro[1] + o, 0.05, ro[2], ro[1] + o, 0.05, ro[3], ro[0] + o, 0.05, ro[3]);
        /* 大通りへの出入り口 */
        quad(ctx, ro[0] + o, 0.05, ro[3], ro[0] + 9 + o, 0.05, ro[3], ro[0] + 9 + o, 0.05, -GR.CURB, ro[0] + o, 0.05, -GR.CURB);
        quad(ctx, ro[1] - 9 + o, 0.05, ro[3], ro[1] + o, 0.05, ro[3], ro[1] + o, 0.05, -GR.CURB, ro[1] - 9 + o, 0.05, -GR.CURB);
        ctx.fill();
        /* 島のふち石 */
        var pk = GR.parks[3];
        ctx.fillStyle = col([0.82, 0.81, 0.78], up, d);
        ctx.beginPath(); quad(ctx, pk[0] - 1 + o, 0.06, pk[2] - 1, pk[1] + 1 + o, 0.06, pk[2] - 1, pk[1] + 1 + o, 0.06, pk[3] + 1, pk[0] - 1 + o, 0.06, pk[3] + 1); ctx.fill();
      }
      /* 公園・植えこみ */
      ctx.fillStyle = col(green, up, d + 60);
      ctx.beginPath();
      for (i = 0; i < GR.parks.length; i++) {
        var p = GR.parks[i];
        quad(ctx, p[0] + o, 0.02, p[2], p[1] + o, 0.02, p[2], p[1] + o, 0.02, p[3], p[0] + o, 0.02, p[3]);
      }
      ctx.fill();
      /* 歩道（大通りの両側と、横の道の両側） */
      ctx.fillStyle = col(walk, up, d);
      ctx.beginPath();
      quad(ctx, o, 0.04, -GR.WALK, o + 700, 0.04, -GR.WALK, o + 700, 0.04, GR.WALK, o, 0.04, GR.WALK);
      for (i = 0; i < GR.XS.length; i++) {
        var xc = GR.XS[i] + o, hw = GR.XW / 2 + 3;
        quad(ctx, xc - hw, 0.03, GR.WALK, xc + hw, 0.03, GR.WALK, xc + hw, 0.03, 620, xc - hw, 0.03, 620);
        quad(ctx, xc - hw, 0.03, -560, xc + hw, 0.03, -560, xc + hw, 0.03, -GR.WALK, xc - hw, 0.03, -GR.WALK);
      }
      ctx.fill();
      /* 車道 */
      ctx.fillStyle = col(asph, up * (1 - 0.15 * night), d);
      ctx.beginPath();
      quad(ctx, o, 0.06, -GR.CURB, o + 700, 0.06, -GR.CURB, o + 700, 0.06, GR.CURB, o, 0.06, GR.CURB);
      for (i = 0; i < GR.XS.length; i++) {
        xc = GR.XS[i] + o; hw = GR.XW / 2;
        quad(ctx, xc - hw, 0.05, GR.CURB, xc + hw, 0.05, GR.CURB, xc + hw, 0.05, 620, xc - hw, 0.05, 620);
        quad(ctx, xc - hw, 0.05, -560, xc + hw, 0.05, -560, xc + hw, 0.05, -GR.CURB, xc - hw, 0.05, -GR.CURB);
      }
      ctx.fill();
      /* 中央分離帯（植えこみ） */
      ctx.fillStyle = col(med, up, d);
      ctx.beginPath();
      var x0 = o, gaps = GR.XS;
      for (i = 0; i <= gaps.length; i++) {
        var xa = (i === 0 ? 0 : gaps[i - 1] + GR.XW / 2 + 2) + o, xb = (i === gaps.length ? 700 : gaps[i] - GR.XW / 2 - 2) + o;
        quad(ctx, xa, 0.25, -GR.MED + 0.3, xb, 0.25, -GR.MED + 0.3, xb, 0.25, GR.MED - 0.3, xa, 0.25, GR.MED - 0.3);
      }
      ctx.fill();
      /* 分離帯のふち石 */
      ctx.fillStyle = col([0.78, 0.77, 0.74], up, d);
      ctx.beginPath();
      for (i = 0; i <= gaps.length; i++) {
        xa = (i === 0 ? 0 : gaps[i - 1] + GR.XW / 2 + 2) + o; xb = (i === gaps.length ? 700 : gaps[i] - GR.XW / 2 - 2) + o;
        quad(ctx, xa, 0.25, -GR.MED, xb, 0.25, -GR.MED, xb, 0.25, -GR.MED + 0.3, xa, 0.25, -GR.MED + 0.3);
        quad(ctx, xa, 0.25, GR.MED - 0.3, xb, 0.25, GR.MED - 0.3, xb, 0.25, GR.MED, xa, 0.25, GR.MED);
      }
      ctx.fill();
      drawMarks(ctx, o, up);
    }
  };

  /* 白線・横断歩道（近いところだけ） */
  function drawMarks(ctx, o, up) {
    var reach = 340, xa = Math.max(o, cam.x - reach), xb = Math.min(o + 700, cam.x + reach);
    if (xb <= xa) return;
    var wcol = [0.93, 0.93, 0.9];
    ctx.fillStyle = col(wcol, up * 1.05, 60);
    ctx.beginPath();
    var s, i, j, zs = [7.05, 10.55], w = 0.15;
    /* 車線の区切り（破線） */
    for (s = Math.floor(xa / 12) * 12; s < xb; s += 12) {
      if (nearCross(s - o, 10)) continue;
      for (j = 0; j < 2; j++) {
        quad(ctx, s, 0.07, zs[j] - w, s + 5, 0.07, zs[j] - w, s + 5, 0.07, zs[j] + w, s, 0.07, zs[j] + w);
        quad(ctx, s, 0.07, -zs[j] - w, s + 5, 0.07, -zs[j] - w, s + 5, 0.07, -zs[j] + w, s, 0.07, -zs[j] + w);
      }
    }
    /* 外側線（実線） */
    quad(ctx, xa, 0.07, 14.1, xb, 0.07, 14.1, xb, 0.07, 14.3, xa, 0.07, 14.3);
    quad(ctx, xa, 0.07, -14.3, xb, 0.07, -14.3, xb, 0.07, -14.1, xa, 0.07, -14.1);
    quad(ctx, xa, 0.07, 3.75, xb, 0.07, 3.75, xb, 0.07, 3.9, xa, 0.07, 3.9);
    quad(ctx, xa, 0.07, -3.9, xb, 0.07, -3.9, xb, 0.07, -3.75, xa, 0.07, -3.75);
    /* 横断歩道 */
    for (i = 0; i < GR.XS.length; i++) {
      var xc = GR.XS[i] + o;
      if (xc < cam.x - 260 || xc > cam.x + 260) continue;
      for (var side = -1; side <= 1; side += 2) {
        var x0 = xc + side * (GR.XW / 2 + 2.5), x1 = x0 + side * 4;
        if (x1 < x0) { var tt = x0; x0 = x1; x1 = tt; }
        for (var z = -GR.ROAD + 0.4; z < GR.ROAD; z += 0.9) {
          if (Math.abs(z) < GR.MED + 0.2) continue;
          quad(ctx, x0, 0.07, z, x1, 0.07, z, x1, 0.07, z + 0.45, x0, 0.07, z + 0.45);
        }
        /* 横の道を渡る横断歩道 */
        for (var zz = -1; zz <= 1; zz += 2) {
          var zc0 = zz * (GR.CURB + 2.5), zc1 = zc0 + zz * 4;
          if (zc1 < zc0) { tt = zc0; zc0 = zc1; zc1 = tt; }
          for (var xx = xc - GR.XW / 2 + 0.4; xx < xc + GR.XW / 2 - 0.3; xx += 0.9)
            quad(ctx, xx, 0.07, zc0, xx + 0.45, 0.07, zc0, xx + 0.45, 0.07, zc1, xx, 0.07, zc1);
        }
      }
      /* 停止線 */
      quad(ctx, xc - GR.XW / 2 - 7.2, 0.07, 3.9, xc - GR.XW / 2 - 6.8, 0.07, 3.9, xc - GR.XW / 2 - 6.8, 0.07, 14.1, xc - GR.XW / 2 - 7.2, 0.07, 14.1);
      quad(ctx, xc + GR.XW / 2 + 6.8, 0.07, -14.1, xc + GR.XW / 2 + 7.2, 0.07, -14.1, xc + GR.XW / 2 + 7.2, 0.07, -3.9, xc + GR.XW / 2 + 6.8, 0.07, -3.9);
    }
    ctx.fill();
  }
  function nearCross(x, m) {
    for (var i = 0; i < GR.XS.length; i++) if (Math.abs(x - GR.XS[i]) < GR.XW / 2 + m) return true;
    return false;
  }
  GR.nearCross = nearCross;
})(window);
