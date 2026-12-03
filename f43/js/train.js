/* 新幹線 — 車両：長い鼻の先頭車・16両・青い帯・窓・パンタグラフ・前照灯 */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, S = SK.sky, ST = SK.station;
  var TN = SK.train = {};
  var YR = ST.YR;

  /* ---------- 寸法（m） ---------- */
  var NCAR = 16, CAR = 25, LEAD = 27.35, NOSE = 10.6, GAP = 0.32;
  function carSpan(i, n) {
    n = n || NCAR;
    if (i === 0) return [0, LEAD];
    var a = LEAD + GAP + (i - 1) * (CAR + GAP);
    return [a, a + (i === n - 1 ? LEAD : CAR)];
  }
  TN.carSpan = carSpan;
  TN.LEN = carSpan(NCAR - 1)[1];
  TN.NCAR = NCAR;
  TN.lenOf = function (n) { return carSpan(n - 1, n)[1]; };

  /* 断面：h（0 下 → 1 上）ごとの高さの区切り。帯や窓の境目を含む */
  var HS = [0, 0.053, 0.155, 0.25, 0.317, 0.335, 0.363, 0.432, 0.481, 0.668, 0.714, 0.77, 0.829, 0.875, 0.916, 0.95, 0.972, 0.99, 1.0];
  var NH = HS.length;
  var YB = 0.45, YT = 3.67;                          /* 胴の下端・屋根（レール面から） */
  var BP = [[0.45, 1.40], [0.62, 1.58], [0.95, 1.66], [1.5, 1.69], [2.3, 1.69], [2.75, 1.66], [3.12, 1.57], [3.40, 1.38], [3.58, 1.05], [3.65, 0.55], [3.67, 0.0]];
  function bodyX(y) {
    if (y <= BP[0][0]) return BP[0][1];
    for (var i = 1; i < BP.length; i++) {
      if (y <= BP[i][0]) { var a = BP[i - 1], b = BP[i], u = (y - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * u; }
    }
    return 0;
  }
  /* 胴の断面（右半分）：[x, y] */
  var BODY = [];
  for (var i0 = 0; i0 < NH; i0++) { var yy0 = YB + HS[i0] * (YT - YB); BODY.push([bodyX(yy0), yy0]); }
  /* 区切りの種類：0 白・1 細い帯・2 太い帯・3 窓の高さ・4 すそ */
  function bandOf(j) {
    var h = (HS[j] + HS[j + 1]) * 0.5;
    if (h < 0.053) return 4;
    if (h > 0.317 && h < 0.335) return 1;
    if (h > 0.363 && h < 0.432) return 2;
    if (h > 0.481 && h < 0.668) return 3;
    return 0;
  }

  /* ---------- 鼻（先頭の流線形）の形 ---------- */
  var KTOP = [[0, 0.98], [0.04, 1.12], [0.1, 1.27], [0.2, 1.45], [0.3, 1.6], [0.4, 1.78], [0.5, 2.02], [0.6, 2.42], [0.7, 2.9], [0.8, 3.3], [0.9, 3.56], [1, 3.67]];
  var KBOT = [[0, 0.6], [0.06, 0.5], [0.2, 0.45], [1, 0.45]];
  var KW = [[0, 0.22], [0.02, 0.62], [0.06, 0.95], [0.12, 1.22], [0.22, 1.44], [0.4, 1.6], [0.6, 1.67], [1, 1.69]];
  function kf(keys, s) {
    if (s <= keys[0][0]) return keys[0][1];
    for (var i = 1; i < keys.length; i++) {
      if (s <= keys[i][0]) { var a = keys[i - 1], b = keys[i], u = (s - a[0]) / (b[0] - a[0]); u = u * u * (3 - 2 * u) * 0.5 + u * 0.5; return a[1] + (b[1] - a[1]) * u; }
    }
    return keys[keys.length - 1][1];
  }
  var SS = [0, 0.015, 0.04, 0.08, 0.13, 0.19, 0.26, 0.34, 0.42, 0.5, 0.57, 0.64, 0.71, 0.78, 0.85, 0.92, 1.0];
  var NS = SS.length;
  /* 鼻の断面の点（右半分 NH 点 → 左右で 2NH-1 点）。x はレール中心から、y はレールから、d は鼻先からの距離 */
  var NOSEPTS = [];
  (function () {
    for (var k = 0; k < NS; k++) {
      var s = SS[k], top = kf(KTOP, s), bot = kf(KBOT, s), w = kf(KW, s);
      var nt = 2.1 + 2.4 * s, nb = 2.6 + 3.4 * s, hc = 0.42 - 0.1 * s;
      var bl = U.smooth(Math.pow(s, 1.3));
      var ring = [];
      for (var j = 0; j < NH; j++) {
        var h = HS[j], u, xs;
        if (h >= hc) { u = (h - hc) / (1 - hc); xs = Math.pow(Math.max(0, 1 - Math.pow(u, nt)), 1 / nt); }
        else { u = (hc - h) / hc; xs = Math.pow(Math.max(0, 1 - Math.pow(u, nb)), 1 / nb); }
        var y = bot + h * (top - bot);
        var xb = bodyX(YB + h * (YT - YB)) / 1.69;
        var x = w * (xs + (xb - xs) * bl);
        ring.push([x, y]);
      }
      NOSEPTS.push({ d: s * NOSE, s: s, r: ring, cy: bot + (top - bot) * 0.45 });
    }
  })();
  /* 遠いときは鼻の網目をあらく */
  function mirrorJ(hs) { var a = hs.slice(); for (var i = hs.length - 2; i >= 0; i--) a.push(2 * NH - 2 - hs[i]); return a; }
  var LK_I = [], LJ_I = [];
  (function () {
    var all = []; for (var i = 0; i < NS; i++) all.push(i);
    var allJ = []; for (var j = 0; j < 2 * NH - 1; j++) allJ.push(j);
    LK_I = [all, [0, 1, 2, 3, 4, 6, 8, 10, 12, 14, 16], [0, 2, 4, 8, 12, 16]];
    LJ_I = [allJ, mirrorJ([0, 2, 4, 6, 7, 8, 9, 11, 13, 16, 18]), mirrorJ([0, 4, 7, 9, 13, 18])];
  })();
  /* 鼻の面の種類：5 運転席の窓・6 前照灯・1/2 帯・0 白 */
  function noseType(s, h, side) {
    if (s > 0.55 && s < 0.8 && h > 0.6 + 0.25 * U.sat((0.62 - s) / 0.07) + 0.18 * U.sat((s - 0.74) / 0.06)) return 5;
    if (s > 0.19 && s < 0.31 && h > 0.46 && h < 0.6) return 6;
    if (s > 0.2) { if (h > 0.317 && h < 0.335) return 1; if (h > 0.363 && h < 0.432) return 2; }
    if (h < 0.053) return 4;
    return 0;
  }

  /* ---------- 色 ---------- */
  var WHITE = [236, 238, 238], BLUE = [16, 58, 150], GLASS = [22, 28, 36], SKIRT = [196, 198, 198], LAMP = [255, 250, 236], RED = [255, 40, 30];
  var tmp = [0, 0, 0], PLAT_C = [196, 192, 182];
  /* 光沢のある塗装：拡散＋周りの映りこみ（空・地面）＋太陽の照り返し */
  /* ホームの屋根の下では、夕方から照明が車体を照らす（ホーム側の面ほど明るい） */
  function canopyK(pz) { return U.sat((pz + 175) / 35) * U.sat((185 - pz) / 35); }
  var SHINE = 0;
  function shade(alb, nx, ny, nz, px, py, pz, gloss, d) {
    var p = S.pal, ck = p.lights > 0 ? canopyK(pz) : 0;
    gloss *= 1 + 0.7 * SHINE;
    S.light(alb, nx, ny, nz, 1, tmp, ck * (0.12 + 0.38 * Math.max(0, nx)) + 0.05);
    var vx = cam.x - px, vy = cam.y - py, vz = cam.z - pz, vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    vx /= vl; vy /= vl; vz /= vl;
    var nv = nx * vx + ny * vy + nz * vz; if (nv < 0) nv = 0;
    var rx = 2 * nv * nx - vx, ry = 2 * nv * ny - vy, rz = 2 * nv * nz - vz;
    var env;
    if (ry > 0.02) env = U.mix(U.mix(p.hor, [255, 255, 255], 0.1), p.zen, Math.sqrt(Math.min(1, ry)) * 0.9);
    else if (ry > -0.03) env = U.mix([70, 72, 76], p.hor, (ry + 0.03) / 0.05);
    else env = U.mix([96, 96, 98], [70, 72, 76], Math.min(1, -ry * 3));
    env = U.mix(env, U.mul(p.amb, 0.5), 0.15);
    /* ホーム側を映す面には、明るいホームが映る */
    if (ck > 0 && rx > 0) env = U.mix(env, PLAT_C, Math.min(1, rx * 1.4) * ck * p.lights * 0.75);
    var f = (0.05 + 0.55 * Math.pow(1 - nv, 5)) * gloss;
    var c0 = tmp[0] * (1 - f) + env[0] * f, c1 = tmp[1] * (1 - f) + env[1] * f, c2 = tmp[2] * (1 - f) + env[2] * f;
    var sd = rx * p.L[0] + ry * p.L[1] + rz * p.L[2];
    if (sd > 0.9 && p.sunI > 0) { var sp = Math.pow((sd - 0.9) / 0.1, 6) * p.sunI * gloss * 0.9; c0 += p.sun[0] * sp; c1 += p.sun[1] * sp; c2 += p.sun[2] * sp; }
    if (SHINE > 0) { var bk = 1 + 0.08 * SHINE; c0 *= bk; c1 *= bk; c2 *= bk; }
    var out = [c0, c1, c2];
    if (d > 40) S.fog(out, d, out);
    return out;
  }

  /* ---------- 列車 ---------- */
  TN.make = function (o) {
    var n = o.ncar || NCAR;
    return { x: o.x !== undefined ? o.x : ST.TR[1], z: o.z, v: o.v || 0, vT: o.v || 0, dir: -1, light: o.light === undefined ? 1 : o.light, vis: 1, shutter: 1 / 60,
      ncar: n, len: TN.lenOf(n), panto: 1, shine: o.shine || 0, foam: o.foam || 0, doors: 0 };
  };
  /* 鼻先からの距離 d → 世界の z（列車は -z へ進む） */
  function wz(tr, d) { return tr.z + d; }

  var Pq = new Float32Array(12);
  function quadPts(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    Pq[0] = ax; Pq[1] = ay; Pq[2] = az; Pq[3] = bx; Pq[4] = by; Pq[5] = bz; Pq[6] = cx; Pq[7] = cy; Pq[8] = cz; Pq[9] = dx; Pq[10] = dy; Pq[11] = dz;
    return Pq;
  }

  /* ---- 鼻を描く（rear=true で最後尾：向きが逆） ---- */
  function drawNose(ctx, tr, rear, dist) {
    var p = S.pal, cx = tr.x, yb = YR;
    var base = rear ? wz(tr, tr.len || TN.LEN) : wz(tr, 0), sg = rear ? -1 : 1;
    var nr = 2 * NH - 1, k, j;
    /* 輪の点を世界座標へ */
    var W = [];
    for (k = 0; k < NS; k++) {
      var r = NOSEPTS[k], z = base + sg * r.d, ring = [];
      for (j = 0; j < nr; j++) {
        var jj = j < NH ? j : 2 * NH - 2 - j, sx = j < NH ? 1 : -1;
        ring.push([cx + sx * r.r[jj][0], yb + r.r[jj][1], z]);
      }
      W.push(ring);
    }
    var lampOn = tr.light, lamps = [];
    var far = dist > 200;
    var lod = dist > 400 ? 2 : dist > 90 ? 1 : 0, KI = LK_I[lod], JI = LJ_I[lod];
    /* 面ごとに：見える面だけ、色をつけて */
    for (var ki = 0; ki < KI.length - 1; ki++) {
      k = KI[ki]; var k2 = KI[ki + 1];
      var sm = (SS[k] + SS[k2]) * 0.5;
      for (var ji = 0; ji < JI.length - 1; ji++) {
        j = JI[ji]; var j2 = JI[ji + 1];
        var a = W[k][j], b = W[k][j2], c = W[k2][j2], d = W[k2][j];
        /* 法線（対角線の外積） */
        var e1x = c[0] - a[0], e1y = c[1] - a[1], e1z = c[2] - a[2], e2x = d[0] - b[0], e2y = d[1] - b[1], e2z = d[2] - b[2];
        var nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        var nl = Math.sqrt(nx * nx + ny * ny + nz * nz); if (nl < 1e-9) continue;
        nx /= nl; ny /= nl; nz /= nl;
        /* 右半分と左半分で向きをそろえる（外向き） */
        var mx = (a[0] + c[0]) * 0.5, my = (a[1] + c[1]) * 0.5, mz = (a[2] + c[2]) * 0.5;
        var ox = mx - cx, oy = my - (yb + (NOSEPTS[k].cy + NOSEPTS[k2].cy) * 0.5);
        if (nx * ox + ny * oy < 0 && Math.abs(ox) + Math.abs(oy) > 0.05) { nx = -nx; ny = -ny; nz = -nz; }
        if (nx * (cam.x - mx) + ny * (cam.y - my) + nz * (cam.z - mz) <= 0) continue;
        var hm = (HS[j < NH ? j : 2 * NH - 2 - j] + HS[j2 < NH ? j2 : 2 * NH - 2 - j2]) * 0.5;
        var ty = noseType(sm, hm);
        var alb = WHITE, gl = 0.9;
        if (ty === 1 || ty === 2) alb = BLUE;
        else if (ty === 5) { alb = GLASS; gl = 1.6; }
        else if (ty === 4) alb = SKIRT;
        var colr;
        if (ty === 6) {
          var on = rear ? 0 : lampOn;
          colr = U.mix(shade([60, 64, 70], nx, ny, nz, mx, my, mz, 1.4, dist), rear ? [170, 30, 26] : LAMP, rear ? 0.55 * tr.light : on);
          if (!rear || tr.light > 0) lamps.push([mx, my, mz]);
        } else colr = shade(alb, nx, ny, nz, mx, my, mz, gl, dist);
        ctx.beginPath();
        if (cam.path(ctx, quadPts(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]), 4)) {
          var cs = U.rgb(colr);
          ctx.fillStyle = cs; ctx.fill();
          if (!far) { ctx.strokeStyle = cs; ctx.lineWidth = 0.7; ctx.stroke(); }
        }
      }
    }
    /* 鼻先の小さな面（ふさぐ） */
    ctx.beginPath();
    var tip = W[0], pts = [];
    for (j = 0; j < nr; j++) pts.push(tip[j][0], tip[j][1], tip[j][2]);
    if (cam.path(ctx, pts, nr)) { ctx.fillStyle = U.rgb(shade(WHITE, 0, 0.3, -sg, tip[0][0], tip[0][1], tip[0][2], 0.9, dist)); ctx.fill(); }
    return lamps;
  }

  /* ---- 胴（車両 i の、カメラ側の面） ---- */
  function drawBody(ctx, tr, i, d0, d1, dist, blur) {
    var p = S.pal, cx = tr.x, z0 = wz(tr, d0), z1 = wz(tr, d1), j;
    var lod = dist > 260 ? 2 : dist > 90 ? 1 : 0;
    var zn = U.clamp(cam.z, Math.min(z0, z1), Math.max(z0, z1));
    if (dist > 420) { drawBodyFar(ctx, tr, d0, d1, dist); return; }
    for (j = 0; j < NH - 1; j++) {
      var A = BODY[j], B = BODY[j + 1];
      var ex = B[0] - A[0], ey = B[1] - A[1], el = Math.sqrt(ex * ex + ey * ey);
      var nx = ey / el, ny = -ex / el;
      var xa = cx + A[0], ya = YR + A[1], xb = cx + B[0], yb2 = YR + B[1];
      /* カメラから見えるか */
      if (nx * (cam.x - (xa + xb) * 0.5) + ny * (cam.y - (ya + yb2) * 0.5) <= 0) continue;
      var band = bandOf(j);
      var alb = band === 1 || band === 2 ? BLUE : band === 4 ? SKIRT : WHITE;
      ctx.beginPath();
      if (!cam.path(ctx, quadPts(xa, ya, z0, xb, yb2, z0, xb, yb2, z1, xa, ya, z1), 4)) continue;
      if (lod === 0) {
        /* 映りこみは場所で変わる：近い端・最寄り・遠い端の色でグラデーション */
        var pa = cam.proj((xa + xb) * 0.5, (ya + yb2) * 0.5, z0, PA), qa = pa ? { x: pa.x, y: pa.y } : null;
        var pb = cam.proj((xa + xb) * 0.5, (ya + yb2) * 0.5, z1, PB);
        var cA = shade(alb, nx, ny, 0, xa, ya, z0, 1, dist), cB = shade(alb, nx, ny, 0, xa, ya, z1, 1, dist);
        if (qa && pb) {
          var gr = ctx.createLinearGradient(qa.x, qa.y, pb.x, pb.y);
          gr.addColorStop(0, U.rgb(cA));
          var cN = shade(alb, nx, ny, 0, xa, ya, zn, 1, dist);
          var tN = (zn - z0) / (z1 - z0);
          if (tN > 0.02 && tN < 0.98) gr.addColorStop(tN, U.rgb(cN));
          gr.addColorStop(1, U.rgb(cB));
          ctx.fillStyle = gr;
        } else ctx.fillStyle = U.rgb(shade(alb, nx, ny, 0, xa, ya, zn, 1, dist));
      } else {
        ctx.fillStyle = U.rgb(shade(alb, nx, ny, 0, xa, ya, (z0 + z1) * 0.5, 1, dist));
      }
      ctx.fill();
    }
    /* 窓 */
    drawWindows(ctx, tr, i, d0, d1, dist, lod, blur);
    /* すそのかげ（車体の下） */
    if (lod < 2) {
      ctx.beginPath();
      if (cam.path(ctx, quadPts(cx + 1.4, YR + 0.45, z0, cx + 1.35, YR + 0.2, z0, cx + 1.35, YR + 0.2, z1, cx + 1.4, YR + 0.45, z1), 4)) {
        ctx.fillStyle = U.rgb(S.fog(S.light([46, 48, 52], 1, 0, 0, 0.3, tmp), dist, tmp)); ctx.fill();
      }
    }
  }
  var PA = { x: 0, y: 0, d: 0 }, PB = { x: 0, y: 0, d: 0 };
  /* 遠い車両：白い胴・窓の帯・青い帯の3つだけ */
  var FARB = [[0, 0.481, WHITE], [0.481, 0.668, [150, 156, 166]], [0.668, 1, WHITE], [0.363, 0.432, BLUE]];
  function drawBodyFar(ctx, tr, d0, d1, dist) {
    var cx = tr.x + 1.69, z0 = wz(tr, d0), z1 = wz(tr, d1);
    for (var i = 0; i < FARB.length; i++) {
      var y0 = YR + YB + FARB[i][0] * (YT - YB), y1 = YR + YB + FARB[i][1] * (YT - YB);
      var xo = i === 2 ? -0.5 : 0;
      ctx.beginPath();
      if (cam.path(ctx, quadPts(cx, y0, z0, cx + xo, y1, z0, cx + xo, y1, z1, cx, y0, z1), 4)) {
        ctx.fillStyle = U.rgb(shade(FARB[i][2], 1, i === 2 ? 0.5 : 0, 0, cx, y0, (z0 + z1) * 0.5, 1, dist)); ctx.fill();
      }
    }
  }

  /* 窓：遠くは帯、近くは1枚ずつ（速いと横に流れてにじむ） */
  function drawWindows(ctx, tr, i, d0, d1, dist, lod, blur) {
    var p = S.pal, cx = tr.x, xw = cx + 1.695, y0 = YR + 2.0, y1 = YR + 2.6;
    var lit = U.sat(p.lights * 1.2) * tr.light;
    var glassC = shade(GLASS, 1, 0.05, 0, xw, (y0 + y1) / 2, wz(tr, (d0 + d1) / 2), 1.4, dist);
    var litC = [255, 236, 196];
    var c = U.mix(glassC, litC, lit * 0.85);
    var a0 = d0 + (i === 0 ? 2.2 : 2.4), a1 = d1 - (i === tr.ncar - 1 ? 2.2 : 2.4);
    if (lod === 2) {
      ctx.beginPath();
      if (cam.path(ctx, quadPts(xw, y0, wz(tr, a0), xw, y1, wz(tr, a0), xw, y1, wz(tr, a1), xw, y0, wz(tr, a1)), 4)) {
        ctx.fillStyle = U.rgb(c, 0.72); ctx.fill();
      }
      return;
    }
    var pitch = 1.04, ww = 0.66, n = Math.floor((a1 - a0) / pitch);
    var off = a0 + ((a1 - a0) - n * pitch) * 0.5;
    var bl = blur, al = ww / (ww + bl);
    /* ガラス */
    ctx.beginPath();
    for (var k = 0; k < n; k++) {
      var wa = off + k * pitch + (pitch - ww) * 0.5, wb = wa + ww + bl;
      cam.path(ctx, quadPts(xw, y0, wz(tr, wa), xw, y1 - 0.02, wz(tr, wa), xw - 0.012, y1, wz(tr, wb), xw, y0, wz(tr, wb)), 4);
    }
    /* 速いと窓は横に流れて、暗い帯になる */
    var cov = Math.min(1, n * ww / Math.max(1, a1 - a0));
    var aw = bl > 0.25 ? 0.5 + 0.38 * cov : 1;
    ctx.fillStyle = U.rgb(bl > 0.25 ? U.mul(c, 0.8) : c, aw); ctx.fill();
    if (bl > 0.25) {
      /* 流れる窓わくの線（横のすじ） */
      ctx.beginPath();
      cam.path(ctx, quadPts(xw + 0.003, y1 - 0.06, wz(tr, a0), xw + 0.003, y1 - 0.035, wz(tr, a0), xw + 0.003, y1 - 0.035, wz(tr, a1), xw + 0.003, y1 - 0.06, wz(tr, a1)), 4);
      cam.path(ctx, quadPts(xw + 0.003, y0 + 0.03, wz(tr, a0), xw + 0.003, y0 + 0.05, wz(tr, a0), xw + 0.003, y0 + 0.05, wz(tr, a1), xw + 0.003, y0 + 0.03, wz(tr, a1)), 4);
      ctx.fillStyle = U.rgb(U.mix(p.hor, [255, 255, 255], 0.3), 0.22 * (1 - lit)); ctx.fill();
    }
    /* 窓の上半分に空が映る（明るい） */
    if (lit < 0.6) {
      ctx.beginPath();
      for (var k2 = 0; k2 < n; k2++) {
        var wa2 = off + k2 * pitch + (pitch - ww) * 0.5, wb2 = wa2 + ww + bl;
        cam.path(ctx, quadPts(xw + 0.002, y1 - 0.24, wz(tr, wa2), xw + 0.002, y1 - 0.02, wz(tr, wa2), xw + 0.002, y1 - 0.02, wz(tr, wb2), xw + 0.002, y1 - 0.24, wz(tr, wb2)), 4);
      }
      ctx.fillStyle = U.rgb(U.mix(p.hor, p.zen, 0.4), 0.22 * (1 - lit) * Math.max(0.5, al)); ctx.fill();
    }
    /* 夜は座席の背もたれの影 */
    if (lit > 0.05) {
      ctx.beginPath();
      for (var k3 = 0; k3 < n; k3++) {
        var wa3 = off + k3 * pitch + (pitch - ww) * 0.5 + 0.1, wb3 = wa3 + 0.32 + bl;
        cam.path(ctx, quadPts(xw + 0.002, y0, wz(tr, wa3), xw + 0.002, y0 + 0.2, wz(tr, wa3), xw + 0.002, y0 + 0.2, wz(tr, wb3), xw + 0.002, y0, wz(tr, wb3)), 4);
      }
      ctx.fillStyle = U.rgb([90, 70, 60], 0.5 * lit * al); ctx.fill();
    }
    /* 乗り口のドア（車両の端）：細い線とドアの小窓（速いとほとんど見えない） */
    if (lod === 0) {
      var doors = [];
      if (i !== 0) doors.push(d0 + 1.1);
      if (i !== tr.ncar - 1) doors.push(d1 - 1.1 - 1.0);
      var dc = U.mix([60, 64, 70], litC, lit * 0.6), xd = cx + 1.693, q;
      ctx.beginPath();
      for (q = 0; q < doors.length; q++) {
        var da = doors[q], db = da + 1.0;
        cam.path(ctx, quadPts(xd, YR + 1.3, wz(tr, da), xd, YR + 3.2, wz(tr, da), xd, YR + 3.2, wz(tr, da + 0.03 + bl), xd, YR + 1.3, wz(tr, da + 0.03 + bl)), 4);
        cam.path(ctx, quadPts(xd, YR + 1.3, wz(tr, db), xd, YR + 3.2, wz(tr, db), xd, YR + 3.2, wz(tr, db + 0.03 + bl), xd, YR + 1.3, wz(tr, db + 0.03 + bl)), 4);
      }
      ctx.fillStyle = U.rgb(dc, 0.5 * 0.03 / (0.03 + bl)); ctx.fill();
      if (tr.doors > 0.02) {
        /* ドアがひらく：明るい車内が見える */
        ctx.beginPath();
        for (q = 0; q < doors.length; q++) {
          var o0 = doors[q] + 0.5 - 0.5 * tr.doors, o1 = doors[q] + 0.5 + 0.5 * tr.doors;
          cam.path(ctx, quadPts(xd + 0.002, YR + 1.3, wz(tr, o0), xd + 0.002, YR + 3.2, wz(tr, o0), xd + 0.002, YR + 3.2, wz(tr, o1), xd + 0.002, YR + 1.3, wz(tr, o1)), 4);
        }
        ctx.fillStyle = U.rgb(U.mix([150, 146, 136], [255, 236, 200], 0.4 + 0.5 * p.lights)); ctx.fill();
      }
      ctx.beginPath();
      for (q = 0; q < doors.length; q++) {
        var dw = doors[q];
        cam.path(ctx, quadPts(xd + 0.001, YR + 2.25, wz(tr, dw + 0.3), xd + 0.001, YR + 2.85, wz(tr, dw + 0.3), xd + 0.001, YR + 2.85, wz(tr, dw + 0.7 + bl), xd + 0.001, YR + 2.25, wz(tr, dw + 0.7 + bl)), 4);
      }
      ctx.fillStyle = U.rgb(U.mix(glassC, litC, lit * 0.55), 0.85 * 0.4 / (0.4 + bl)); ctx.fill();
    }
  }

  /* 車両のつなぎ目（黒いほろ） */
  function drawGap(ctx, tr, d, dist, blur) {
    var cx = tr.x, za = wz(tr, d), zb = wz(tr, d + GAP + blur);
    ctx.beginPath();
    if (cam.path(ctx, quadPts(cx + 1.6, YR + 0.6, za, cx + 1.6, YR + 3.4, za, cx + 1.6, YR + 3.4, zb, cx + 1.6, YR + 0.6, zb), 4)) {
      ctx.fillStyle = U.rgb(S.fog([34, 36, 40], dist, tmp), Math.min(1, GAP / (GAP + blur) * 1.2)); ctx.fill();
    }
  }

  /* 台車と車輪（近いときだけ） */
  function drawBogies(ctx, tr, d0, d1, dist, t) {
    var cx = tr.x + 0.75;
    var cs = [d0 + 3.6, d1 - 3.6];
    for (var q = 0; q < 2; q++) {
      var bc = cs[q];
      ctx.beginPath();
      cam.path(ctx, quadPts(cx + 0.55, YR + 0.12, wz(tr, bc - 1.6), cx + 0.55, YR + 0.62, wz(tr, bc - 1.6), cx + 0.55, YR + 0.62, wz(tr, bc + 1.6), cx + 0.55, YR + 0.12, wz(tr, bc + 1.6)), 4);
      ctx.fillStyle = U.rgb(S.light([54, 56, 60], 1, 0, 0, 0.4, tmp)); ctx.fill();
      for (var w = -1; w <= 1; w += 2) {
        var wzc = wz(tr, bc + w * 1.25), pc = cam.proj(cx + 0.02, YR + 0.43, wzc);
        if (!pc) continue;
        var pr = cam.proj(cx + 0.02, YR + 0.86, wzc), pzz = cam.proj(cx + 0.02, YR + 0.43, wzc + 0.43);
        if (!pr || !pzz) continue;
        var ry = Math.abs(pr.y - pc.y), rx = Math.max(0.5, Math.abs(pzz.x - pc.x));
        ctx.fillStyle = U.rgb(S.light([70, 66, 64], 1, 0, 0, 0.3, tmp));
        ctx.beginPath(); ctx.ellipse(pc.x, pc.y, rx, ry, 0, 0, U.TAU); ctx.fill();
        ctx.fillStyle = U.rgb(S.light([120, 118, 114], 1, 0, 0, 0.3, tmp));
        ctx.beginPath(); ctx.ellipse(pc.x, pc.y, rx * 0.35, ry * 0.35, 0, 0, U.TAU); ctx.fill();
      }
    }
  }

  /* パンタグラフ（カバーと、架線にとどく腕） */
  function drawPanto(ctx, tr, d, dist) {
    var cx = tr.x, za = wz(tr, d - 2.2), zb = wz(tr, d + 2.2), yr = YR + YT;
    /* 横のカバー */
    ctx.beginPath();
    cam.path(ctx, quadPts(cx + 1.0, yr - 0.02, za, cx + 1.0, yr + 0.55, wz(tr, d - 1.2), cx + 1.0, yr + 0.55, wz(tr, d + 1.2), cx + 1.0, yr - 0.02, zb), 4);
    ctx.fillStyle = U.rgb(shade(WHITE, 0.6, 0.8, 0, cx + 1, yr, za, 0.8, dist)); ctx.fill();
    /* 腕（くの字）と上の舟 */
    var pu = tr.panto === undefined ? 1 : tr.panto, ywire = YR + 5.0, ytop = yr + 0.5 + (ywire - 0.04 - yr - 0.5) * pu, ymid = yr + 0.35 + 0.6 * pu;
    var dk = 1.4 - 0.9 * pu;
    ctx.beginPath();
    cam.seg(ctx, cx + 0.3, yr + 0.35, wz(tr, d + 0.6), cx + 0.3, ymid, wz(tr, d - 0.8 - dk));
    cam.seg(ctx, cx + 0.3, ymid, wz(tr, d - 0.8 - dk), cx + 0.3, ytop, wz(tr, d + 0.1));
    ywire = ytop + 0.04;
    tr.pantoTop = tr.pantoTop || [];
    var ps = cam.proj(cx, yr, wz(tr, d)), lw = ps ? Math.max(0.6, 0.06 * ps.s) : 1;
    ctx.strokeStyle = U.rgb(S.fog([70, 72, 76], dist, tmp)); ctx.lineWidth = lw; ctx.stroke();
    ctx.beginPath();
    cam.seg(ctx, cx - 0.8, ywire - 0.04, wz(tr, d + 0.1), cx + 0.8, ywire - 0.04, wz(tr, d + 0.1));
    ctx.lineWidth = lw * 1.4; ctx.stroke();
    tr.pantoTop.push([cx, ywire - 0.04, wz(tr, d + 0.1)]);
  }

  /* ---------- 列車全体 ---------- */
  TN.draw = function (ctx, tr, t) {
    if (!tr || !tr.vis) return [];
    var lamps = [], i, NC = tr.ncar || NCAR;
    var blur = Math.abs(tr.v) * tr.shutter;
    SHINE = tr.shine || 0;
    tr.pantoTop = [];
    /* 遠い車両から順に描く（カメラからの近さ） */
    var order = [];
    for (i = 0; i < NC; i++) {
      var sp = carSpan(i, NC), zc = wz(tr, (sp[0] + sp[1]) * 0.5);
      var dz = Math.max(0, Math.abs(zc - cam.z) - 13), dx = tr.x - cam.x;
      order.push([i, Math.sqrt(dz * dz + dx * dx)]);
    }
    order.sort(function (a, b) { return b[1] - a[1]; });
    for (var o = 0; o < order.length; o++) {
      i = order[o][0];
      var dist = order[o][1];
      var s2 = carSpan(i, NC);
      /* 画面の外の車両はとばす */
      var za = wz(tr, s2[0]), zb = wz(tr, s2[1]);
      var fa = (tr.x - cam.x) * cam.syw + (za - cam.z) * cam.cyw, fb = (tr.x - cam.x) * cam.syw + (zb - cam.z) * cam.cyw;
      if (fa < -2 && fb < -2) continue;
      if (dist > 3500) continue;
      var b0 = s2[0] + (i === 0 ? NOSE : 0), b1 = s2[1] - (i === NC - 1 ? NOSE : 0);
      if (i < NC - 1) drawGap(ctx, tr, s2[1], dist, blur);
      if (dist < 70) drawBogies(ctx, tr, s2[0], s2[1], dist, t);
      drawBody(ctx, tr, i, b0, b1, dist, blur);
      if (i === 0) lamps = lamps.concat(drawNose(ctx, tr, false, dist));
      if (i === NC - 1) lamps = lamps.concat(drawNose(ctx, tr, true, dist).map(function (q) { q.rear = 1; return q; }));
      if ((NC === 16 ? (i === 4 || i === 12) : (i === 2 || i === 5)) && dist < 1500) drawPanto(ctx, tr, s2[0] + 6, dist);
      if (tr.foam > 0.02 && dist < 400) drawFoam(ctx, tr, b0, b1, i);
    }
    SHINE = 0;
    tr.lamps = lamps;
    return lamps;
  };

  /* あわ（洗車機を速く通ったとき）：車体の横に白いかたまり */
  /* 洗車機のあわ：小さな玉のかたまり（下は少し青い影、上に光） */
  var FT = [0, 0, 0];
  function drawFoam(ctx, tr, d0, d1, i) {
    var r = U.rng(31 + i * 7), n = Math.round((d1 - d0) / 2.0 * tr.foam), xs = tr.x + 1.74;
    var c0 = S.light([255, 255, 255], 1, 0.3, 0, 0.95, FT), c1 = U.rgb(c0), c2 = U.rgb(S.light([150, 178, 220], 1, 0, 0, 0.6, FT));
    var P = [];
    for (var k = 0; k < n; k++) {
      var d = d0 + 1 + r() * (d1 - d0 - 2), y = YR + 0.9 + r() * 2.6, rr = 0.24 + r() * 0.36;
      var q = cam.proj(xs, y, wz(tr, d)); if (!q) continue;
      var R2 = rr * q.s; if (R2 < 0.7) continue;
      var m = 3 + (r() * 3 | 0);
      for (var j = 0; j < m; j++) {
        var a = j / m * U.TAU + r(), o = j ? R2 * (0.55 + r() * 0.35) : 0;
        P.push(q.x + Math.cos(a) * o, q.y + Math.sin(a) * o * 0.8, R2 * (j ? 0.45 + r() * 0.35 : 0.75));
      }
    }
    if (i === 0) {
      /* 鼻の上にも、こんもり */
      var nn = Math.round(26 * tr.foam);
      for (k = 0; k < nn; k++) {
        var ks = 3 + (r() * (NS - 3) | 0), np = NOSEPTS[ks], jj = Math.round(NH * 0.45 + r() * (NH * 0.55 - 1));
        var pp = np.r[Math.min(NH - 1, jj)];
        var q2 = cam.proj(tr.x + pp[0] * (r() < 0.75 ? 1 : 0.3), YR + pp[1] + 0.05, wz(tr, np.d)); if (!q2) continue;
        var R4 = (0.2 + r() * 0.3) * q2.s; if (R4 < 0.7) continue;
        var m2 = 3 + (r() * 3 | 0);
        for (var j2 = 0; j2 < m2; j2++) {
          var a2 = j2 / m2 * U.TAU + r(), o2 = j2 ? R4 * (0.55 + r() * 0.35) : 0;
          P.push(q2.x + Math.cos(a2) * o2, q2.y + Math.sin(a2) * o2 * 0.8, R4 * (j2 ? 0.45 + r() * 0.35 : 0.75));
        }
      }
    }
    if (!P.length) return;
    var L;
    ctx.fillStyle = c2; ctx.beginPath();
    for (L = 0; L < P.length; L += 3) { ctx.moveTo(P[L] + P[L + 2], P[L + 1] + P[L + 2] * 0.18); ctx.arc(P[L], P[L + 1] + P[L + 2] * 0.18, P[L + 2], 0, U.TAU); }
    ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath();
    for (L = 0; L < P.length; L += 3) { ctx.moveTo(P[L] + P[L + 2] * 0.9, P[L + 1]); ctx.arc(P[L], P[L + 1], P[L + 2] * 0.9, 0, U.TAU); }
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath();
    for (L = 0; L < P.length; L += 12) { var hr = P[L + 2] * 0.22; if (hr < 0.8) continue; ctx.moveTo(P[L] - P[L + 2] * 0.3 + hr, P[L + 1] - P[L + 2] * 0.35); ctx.arc(P[L] - P[L + 2] * 0.3, P[L + 1] - P[L + 2] * 0.35, hr, 0, U.TAU); }
    ctx.fill();
  }

  /* ピカピカのきらめき（車体のあちこちで光る星） */
  TN.drawShine = function (ctx, tr, t) {
    if (!tr || !tr.vis || !(tr.shine > 0.3)) return;
    var r = U.rng(77), n = Math.round(28 * Math.min(1.4, tr.shine)), NC = tr.ncar || NCAR, len = tr.len || TN.LEN;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var k = 0; k < n; k++) {
      var d = 3 + r() * (len - 6), y = YR + 1.0 + r() * 2.5, ph = r() * 10, sp = 0.7 + r() * 1.2;
      var a = Math.pow(Math.max(0, Math.sin(t * sp + ph)), 8);
      if (a < 0.05) continue;
      var q = cam.proj(tr.x + 1.72, y, wz(tr, d)); if (!q) continue;
      var R3 = Math.max(3, Math.min(22, 0.5 * q.s)) * a;
      SK.ui.spark(ctx, q.x, q.y, R3, 'rgba(255,255,235,' + (0.9 * a).toFixed(3) + ')');
    }
    ctx.restore();
  };

  /* ---------- 前照灯のまぶしさ（最後に重ねる） ---------- */
  TN.drawGlare = function (ctx, tr, t) {
    if (!tr || !tr.vis || !tr.lamps) return;
    var p = S.pal;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    /* 左右のランプをまとめて、先頭と最後尾それぞれ1つの光に */
    var groups = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 1]];
    for (var i = 0; i < tr.lamps.length; i++) {
      var q = tr.lamps[i], gi = q.rear ? 1 : 0;
      groups[gi][0] += q[0]; groups[gi][1] += q[1]; groups[gi][2] += q[2]; groups[gi][3]++;
    }
    for (var k = 0; k < 2; k++) {
      var G = groups[k]; if (!G[3]) continue;
      var x = G[0] / G[3], y = G[1] / G[3], z = G[2] / G[3];
      var rear = k === 1;
      /* 光の向き：先頭は -z、最後尾は +z */
      var dx = cam.x - x, dy = cam.y - y, dz = cam.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var face = (rear ? dz : -dz) / d; face = face < 0 ? 0 : face;
      var I = Math.pow(face, rear ? 2 : 3) * tr.light * (rear ? 0.6 : 1);
      if (I < 0.01) continue;
      var q2 = cam.proj(x, y, z); if (!q2) continue;
      var day = 1 - 0.55 * p.lights;
      /* 遠くでは陽炎でちらちら */
      var shim = d > 300 ? 0.8 + 0.2 * Math.sin(t * 23 + d) * Math.sin(t * 7.3) : 1;
      var R = cam.f * (0.03 + 0.035 * Math.pow(Math.min(1, 80 / d), 0.5)) * (0.7 + 0.6 * I) * (1.25 - 0.25 * day);
      var a = Math.min(1, I * (0.55 + 0.45 * Math.min(1, 300 / d))) * shim * (0.62 + 0.38 * p.lights);
      var cc = rear ? [255, 60, 40] : [255, 246, 226];
      var gr = ctx.createRadialGradient(q2.x, q2.y, 0, q2.x, q2.y, R);
      gr.addColorStop(0, U.rgb(cc, a));
      gr.addColorStop(0.12, U.rgb(cc, a * 0.55));
      gr.addColorStop(0.4, U.rgb(cc, a * 0.14));
      gr.addColorStop(1, U.rgb(cc, 0));
      ctx.fillStyle = gr; ctx.fillRect(q2.x - R, q2.y - R, R * 2, R * 2);
      /* 2つのランプ（近いと分かれて見える） */
      for (var m = 0; m < tr.lamps.length; m++) {
        var L2 = tr.lamps[m]; if (!!L2.rear !== rear) continue;
        var q3 = cam.proj(L2[0], L2[1], L2[2], { x: 0, y: 0, d: 0, s: 0 }); if (!q3) continue;
        var r3 = Math.max(1.6, Math.min(cam.f * 0.03, 0.35 * q3.s)) * (0.8 + 0.4 * I);
        var g3 = ctx.createRadialGradient(q3.x, q3.y, 0, q3.x, q3.y, r3 * 2.5);
        g3.addColorStop(0, U.rgb(cc, Math.min(1, a * 1.2)));
        g3.addColorStop(0.35, U.rgb(cc, a * 0.5));
        g3.addColorStop(1, U.rgb(cc, 0));
        ctx.fillStyle = g3; ctx.fillRect(q3.x - r3 * 2.5, q3.y - r3 * 2.5, r3 * 5, r3 * 5);
      }
      /* 夕方は線路を照らす光の筋 */
      if (!rear && p.lights > 0.1 && d < 1400) {
        var a2 = 0.16 * p.lights * tr.light;
        ctx.beginPath();
        var x0 = tr.x;
        for (var r = -1; r <= 1; r += 2) {
          cam.quad(ctx, x0 + r * 0.7175 - 0.05, YR + 0.01, z - 1, x0 + r * 0.7175 + 0.05, YR + 0.01, z - 1, x0 + r * 0.7175 + 0.05, YR + 0.01, z - 60, x0 + r * 0.7175 - 0.05, YR + 0.01, z - 60);
        }
        ctx.fillStyle = U.rgb([255, 240, 210], a2); ctx.fill();
      }
    }
    ctx.restore();
  };

  /* 2次元の凸包 */
  function hull(P) {
    P = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < P.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], P[i]) <= 0) lo.pop(); lo.push(P[i]); }
    for (i = P.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], P[i]) <= 0) up.pop(); up.push(P[i]); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  TN.hull = hull;

  /* ---------- 影（線路の床に落ちる） ---------- */
  TN.drawShadow = function (ctx, tr, alpha) {
    if (!tr || !tr.vis) return;
    var o = ST.shOff(YT + 0.15), x0 = tr.x - 1.69, x1 = tr.x + 1.69;
    var LN = tr.len || TN.LEN;
    var za = wz(tr, 2), zb = wz(tr, LN - 2), y = ST.YR - 0.16;
    /* 鼻は低いので、影の前のほうは短い */
    var ol = ST.shOff(1.5), zr = wz(tr, NOSE * 0.75), zr2 = wz(tr, LN - NOSE * 0.75);
    var P2 = [[x0, za], [x1, za], [x1, zb], [x0, zb],
      [x0 + ol[0], za + ol[1]], [x1 + ol[0], za + ol[1]], [x0 + ol[0], zb + ol[1]], [x1 + ol[0], zb + ol[1]],
      [x0 + o[0], zr + o[1]], [x1 + o[0], zr + o[1]], [x1 + o[0], zr2 + o[1]], [x0 + o[0], zr2 + o[1]]];
    var H = hull(P2), pts = [];
    for (var i = 0; i < H.length; i++) pts.push(H[i][0], y, H[i][1]);
    ctx.beginPath();
    cam.path(ctx, pts, H.length);
    ctx.fillStyle = 'rgba(24,28,44,' + (alpha * 1.25).toFixed(3) + ')'; ctx.fill();
  };
})(window);
