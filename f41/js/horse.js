/* メリーゴーラウンド — 木馬の絵を起動時に数値で作る
   楕円体を組み合わせた立体（胴・胸・おしり・首・頭・脚・たてがみ・しっぽ・くら）を、
   向き別に正射影で描き、つなぎ目をなめらかにして、塗り（毛色・くら掛け・金のふち・手綱）と光を計算する。
   向きは 0°（こちらを向く）〜180°（おしりを向ける）を 47 段階（約3.9°きざみ）。まず1つおきの24段階を作り、残りはあとから少しずつ。
   夕方の暗い絵は24段階だけ。反対向きは左右反転で使う。
   明かりは「夕方の暗いまま」と「電球がついた」の2組。 */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U;
  var HS = MG.horse = { NA: 47, step: 180 / 46, sets: [null, null], ready: false, ppm: 150, tilt: 0.07 };

  /* ---------- 材質と、つなぎ目をなめらかにする組 ---------- */
  var M_COAT = 0, M_HAIR = 1, M_HOOF = 2, M_SADDLE = 3, M_EYE = 4, M_GOLD = 5, M_HEAD = 6, M_LEG = 7, M_TAIL = 8;
  var B = 1, HD = 2, FL = 4, FR = 8, HL = 16, HR = 32, MN = 64, TL = 128, SD = 256;

  var prims = [];
  function norm(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  /* 楕円体：中心、長い軸の向き、半径 a（その軸）・b（上下）・c（左右）、材質、組 */
  function E(cx, cy, cz, ux, uy, uz, a, b, c, mat, grp) {
    var u = norm([ux, uy, uz]);
    var up = Math.abs(u[1]) > 0.97 ? [1, 0, 0] : [0, 1, 0];
    var d = up[0] * u[0] + up[1] * u[1] + up[2] * u[2];
    var v = norm([up[0] - d * u[0], up[1] - d * u[1], up[2] - d * u[2]]);
    var w = cross(u, v);
    prims.push({ c: [cx, cy, cz], u: u, v: v, w: w, a: a, b: b, cc: c, mat: mat, grp: grp });
  }
  /* 2点を結ぶ太さ r の部分（脚・首など） */
  function S(x0, y0, z0, x1, y1, z1, r, rz, mat, grp, ext) {
    var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    E((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, dx, dy, dz, L / 2 + (ext === undefined ? r * 0.3 : ext), r, rz || r, mat, grp);
  }

  /* 木馬の形（外側の列の大きさ。原点は柱が通る胴のまんなか、x が前、y が上、z が右） */
  function buildModel() {
    prims.length = 0;
    /* 胴 */
    E(0.0, 0.0, 0, 1, 0.03, 0, 0.47, 0.2, 0.172, M_COAT, B);
    E(0.05, -0.08, 0, 1, 0, 0, 0.34, 0.15, 0.158, M_COAT, B);
    E(0.33, 0.02, 0, 1, 0.45, 0, 0.215, 0.205, 0.178, M_COAT, B);          /* 胸・肩 */
    E(-0.35, 0.035, 0, 1, -0.12, 0, 0.25, 0.212, 0.182, M_COAT, B);        /* おしり */
    E(0.2, 0.14, 0, 1, 0.22, 0, 0.18, 0.08, 0.11, M_COAT, B);              /* き甲 */
    /* 首（弓なり） */
    S(0.34, 0.1, 0, 0.63, 0.5, 0, 0.13, 0.098, M_COAT, B | HD, 0.06);
    E(0.42, 0.17, 0, 0.8, 1, 0, 0.17, 0.165, 0.13, M_COAT, B | HD);
    E(0.6, 0.53, 0, 0.5, 1, 0, 0.12, 0.1, 0.085, M_COAT, B | HD);
    /* 頭：うなじ (0.69,0.66) → 鼻先 (0.97,0.41) */
    S(0.69, 0.645, 0, 0.94, 0.43, 0, 0.088, 0.075, M_HEAD, HD, 0.04);
    E(0.72, 0.585, 0, 1, -0.5, 0, 0.11, 0.1, 0.084, M_HEAD, HD);           /* ほお */
    E(0.95, 0.415, 0, 1, -1.05, 0, 0.08, 0.068, 0.07, M_HEAD, HD);         /* 鼻先 */
    E(0.9, 0.39, 0, 1, -0.4, 0, 0.07, 0.035, 0.055, M_HEAD, HD);           /* あご */
    /* 耳 */
    S(0.675, 0.69, 0.045, 0.665, 0.8, 0.06, 0.026, 0.018, M_HEAD, HD, 0.012);
    S(0.675, 0.69, -0.045, 0.665, 0.8, -0.06, 0.026, 0.018, M_HEAD, HD, 0.012);
    /* 目 */
    E(0.79, 0.598, 0.068, 1, 0, 0, 0.024, 0.02, 0.018, M_EYE, 0);
    E(0.79, 0.598, -0.068, 1, 0, 0, 0.024, 0.02, 0.018, M_EYE, 0);
    /* たてがみ：首の上の峰から、右側へ波うって流れる房 */
    var i, t;
    S(0.67, 0.705, 0.012, 0.27, 0.235, 0.012, 0.05, 0.05, M_HAIR, MN, 0.04);
    for (i = 0; i < 7; i++) {
      t = i / 6;
      var mx = U.lerp(0.64, 0.3, t), my = U.lerp(0.68, 0.27, t), wv = 0.012 * Math.sin(i * 2.3);
      S(mx, my, 0.03, mx - 0.07 - 0.02 * t, my - 0.15 + wv, 0.085 + 0.01 * Math.sin(i), 0.052 - 0.008 * t, 0.032, M_HAIR, MN, 0.03);
    }
    E(0.735, 0.69, 0.01, 1, -0.35, 0.2, 0.065, 0.034, 0.05, M_HAIR, MN);   /* 前髪 */
    /* しっぽ：おしりからうしろへ流れて下がる */
    var tp = [[-0.56, 0.15, 0], [-0.68, 0.135, 0.01], [-0.78, 0.04, 0.02], [-0.83, -0.12, 0.03], [-0.82, -0.29, 0.03], [-0.77, -0.43, 0.02]];
    var tr = [0.06, 0.07, 0.076, 0.072, 0.062, 0.048];
    for (i = 0; i < tp.length - 1; i++) {
      S(tp[i][0], tp[i][1], tp[i][2], tp[i + 1][0], tp[i + 1][1], tp[i + 1][2], tr[i], tr[i] * 0.8, M_TAIL, i === 0 ? (TL | B) : TL, 0.075);
    }
    /* 前脚：ひざを曲げて持ち上げる（とびはねる姿） */
    legF(0.105, 0.55, -0.27, 0.45, -0.47, FR);
    legF(-0.105, 0.6, -0.19, 0.58, -0.41, FL);
    /* うしろ脚：うしろへのばす */
    legH(0.11, -0.57, -0.33, -0.7, -0.57, HR);
    legH(-0.11, -0.53, -0.36, -0.62, -0.61, HL);
    /* くら */
    E(0.0, 0.192, 0, 1, 0, 0, 0.21, 0.05, 0.168, M_SADDLE, SD);
    E(0.165, 0.235, 0, 1, 0.6, 0, 0.05, 0.055, 0.065, M_GOLD, SD);         /* 前の山 */
    E(-0.19, 0.225, 0, 1, -0.35, 0, 0.05, 0.05, 0.14, M_GOLD, SD);         /* うしろの山 */
    /* あぶみ */
    E(0.03, -0.2, 0.205, 0, 1, 0, 0.055, 0.04, 0.016, M_GOLD, 0);
    E(0.03, -0.2, -0.205, 0, 1, 0, 0.055, 0.04, 0.016, M_GOLD, 0);
  }
  function legF(z, kx, ky, fx, fy, grp) {
    S(0.35, -0.05, z * 0.9, kx, ky, z, 0.078, 0.066, M_LEG, B | grp, 0.04);   /* うで */
    E(kx, ky, z, 1, 0, 0, 0.05, 0.05, 0.046, M_LEG, grp);                      /* ひざ */
    S(kx, ky, z, fx, fy, z, 0.035, 0.033, M_LEG, grp, 0.01);                   /* すね */
    var hx = fx + 0.05, hy = fy - 0.06;
    S(fx, fy, z, hx, hy, z, 0.036, 0.034, M_LEG, grp, 0.0);                    /* つなぎ */
    E(hx + 0.012, hy - 0.012, z, 1, -0.8, 0, 0.05, 0.038, 0.044, M_HOOF, grp); /* ひづめ */
  }
  function legH(z, hx0, hy0, fx, fy, grp) {
    S(-0.38, -0.02, z * 0.9, hx0, hy0, z, 0.1, 0.082, M_LEG, B | grp, 0.04);  /* もも */
    E(hx0, hy0, z, 1, -1, 0, 0.056, 0.046, 0.042, M_LEG, grp);                 /* かかと */
    S(hx0, hy0, z, fx, fy, z, 0.036, 0.033, M_LEG, grp, 0.01);
    var px = fx - 0.035, py = fy - 0.06;
    S(fx, fy, z, px, py, z, 0.036, 0.034, M_LEG, grp, 0.0);
    E(px - 0.012, py - 0.015, z, 1, 0.9, 0, 0.05, 0.038, 0.044, M_HOOF, grp);
  }

  /* ---------- 毛色とかざり（4種） ---------- */
  var VAR = [
    { coat: [0.95, 0.93, 0.88], hair: 'gold', blanket: [0.74, 0.08, 0.12], saddle: [0.6, 0.1, 0.12], hoof: 'gold' },
    { coat: [0.83, 0.84, 0.87], dapple: [0.56, 0.58, 0.64], hair: [0.95, 0.95, 0.96], blanket: [0.13, 0.27, 0.66], saddle: [0.42, 0.24, 0.12], hoof: [0.12, 0.12, 0.14] },
    { coat: [0.6, 0.29, 0.12], socks: 1, hair: [0.97, 0.88, 0.66], blanket: [0.07, 0.46, 0.33], saddle: [0.3, 0.16, 0.08], hoof: [0.16, 0.13, 0.12] },
    { coat: [0.11, 0.1, 0.12], star: 1, hair: 'gold', blanket: [0.66, 0.17, 0.5], saddle: [0.36, 0.1, 0.27], hoof: 'gold' }
  ];
  HS.NV = VAR.length;
  var GOLD = [1.0, 0.76, 0.32];

  function fract(x) { return x - Math.floor(x); }
  /* 塗りの色：out = [r,g,b, 金属っぽさ] */
  function paint(vi, mat, x, y, z, out) {
    var v = VAR[vi], c, metal = 0, k;
    if (mat === M_GOLD) { c = GOLD; metal = 1; }
    else if (mat === M_EYE) { c = [0.05, 0.035, 0.03]; metal = 0.3; }
    else if (mat === M_HOOF) { if (v.hoof === 'gold') { c = GOLD; metal = 1; } else c = v.hoof; }
    else if (mat === M_HAIR || mat === M_TAIL) {
      if (v.hair === 'gold') { c = GOLD; metal = 1; } else c = v.hair;
      /* 彫った毛すじ */
      var gr = mat === M_HAIR ? Math.sin((x * 0.82 - y * 0.57) * 70 + z * 55) : Math.sin((x * 0.95 + y * 0.3) * 60 + z * 70);
      k = 0.78 + 0.22 * U.smooth(gr * 0.5 + 0.5);
      c = [c[0] * k, c[1] * k, c[2] * k];
    } else if (mat === M_SADDLE) {
      c = v.saddle;
      if (Math.abs(z) > 0.125 || x < -0.17) { c = GOLD; metal = 1; }
      else if (Math.abs(z) > 0.105) c = [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7];
    } else {
      c = v.coat;
      /* まだら（灰色の馬） */
      if (v.dapple) {
        var f = Math.sin(x * 37 + z * 11) * Math.sin(y * 41 + x * 9) * Math.sin(z * 33 + y * 13);
        var sp = U.sstep(0.05, 0.3, f) * 0.85;
        var legd = U.sstep(-0.2, -0.5, y);
        c = U.mix3(U.mix3(v.dapple, c, sp), U.mix3(v.dapple, [0.3, 0.3, 0.34], 0.4), legd * 0.7);
      }
      /* 白いくつ下と鼻すじ（栗毛） */
      if (v.socks && mat === M_LEG && y < -0.4) c = [0.95, 0.93, 0.88];
      if (v.socks && mat === M_HEAD && Math.abs(z) < 0.028 + 0.01 * (x - 0.7)) c = [0.95, 0.93, 0.88];
      if (v.star && mat === M_HEAD && Math.abs(z) < 0.02 && (x - 0.74) * (x - 0.74) + (y - 0.63) * (y - 0.63) < 0.0012) c = [0.95, 0.93, 0.88];
      if (mat === M_COAT) {
        /* くら掛け：くらの下、波形のすそと金のふち、小さな金の点 */
        var ax = Math.abs(x - 0.0);
        var yEdge = -0.075 + 0.016 * Math.cos(x * 48);
        var d1 = 0.31 - ax, d2 = y - yEdge;
        if (d1 > 0 && d2 > 0) {
          var dm = Math.min(d1, d2);
          if (dm < 0.024) { c = GOLD; metal = 1; }
          else {
            c = v.blanket;
            var gx = fract(x * 11 + 0.5) - 0.5, gy = fract(y * 11 + (Math.floor(x * 11 + 0.5) & 1) * 0.5) - 0.5;
            if (gx * gx + gy * gy < 0.022) { c = GOLD; metal = 1; }
          }
        }
        /* 胸がい：肩から胸へななめのベルト、金のびょう */
        var by = 0.06 - 0.62 * (x - 0.3);
        if (x > 0.27 && x < 0.62 && Math.abs(y - by) < 0.022 && !(d1 > 0 && d2 > 0)) {
          c = U.scale3(v.blanket, 0.85);
          if (Math.abs(fract(x * 22) - 0.5) < 0.16 && Math.abs(y - by) < 0.012) { c = GOLD; metal = 1; }
        }
      } else if (mat === M_HEAD) {
        /* 手綱（おもがい）：鼻革・額革・ほお革、ほおの金のかざり */
        var hx = x - 0.69, hy = y - 0.645, L = Math.sqrt(0.25 * 0.25 + 0.215 * 0.215);
        var s = (hx * 0.25 - hy * 0.215) / L, tt = (hx * 0.215 + hy * 0.25) / L;
        var strap = (Math.abs(s - 0.245) < 0.018) || (Math.abs(s - 0.045) < 0.014 && y > 0.6) ||
          (Math.abs(tt + 0.0) < 0.012 && s > 0.05 && s < 0.245 && Math.abs(z) > 0.045);
        if (strap) c = U.scale3(v.blanket, 0.9);
        var rx = s - 0.045, ry = tt;
        if (Math.abs(z) > 0.05 && rx * rx + ry * ry < 0.0005) { c = GOLD; metal = 1; }
        /* 鼻のあな */
        var nx = x - 0.985, ny = y - 0.43;
        if (Math.abs(z) > 0.025 && nx * nx + ny * ny < 0.0005) c = U.scale3(c, 0.35);
      }
    }
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = metal;
  }

  /* ---------- 光（カメラの空間：x 右、y 上、z こちら） ---------- */
  function nrm(x, y, z) { var l = Math.sqrt(x * x + y * y + z * z); return [x / l, y / l, z / l]; }
  var LK = nrm(0.2, 0.9, 0.5), LF = nrm(0.0, -0.45, 0.9), LH = nrm(0, 0.3, 1);
  var HK = nrm(LK[0], LK[1], LK[2] + 1);

  /* ---------- 1つの向きの絵を作る ---------- */
  function bakeAngle(ai, ppm, withDark) {
    var psi = ai * HS.step * Math.PI / 180, eps = HS.tilt;
    var sps = Math.sin(psi), cps = Math.cos(psi), se = Math.sin(eps), ce = Math.cos(eps);
    /* 木馬の空間 → カメラの空間 */
    function T(v) {
      var X = v[0] * sps - v[2] * cps, Y = v[1], Z = v[0] * cps + v[2] * sps;
      return [X, Y * ce - Z * se, Y * se + Z * ce];
    }
    /* その逆（直交行列なので転置） */
    var ex = T([1, 0, 0]), ey = T([0, 1, 0]), ez = T([0, 0, 1]);
    var np = prims.length, P = [];
    var xmin = 1e9, xmax = -1e9, ymin = 1e9, ymax = -1e9, i;
    for (i = 0; i < np; i++) {
      var p = prims[i], C = T(p.c), u = T(p.u), v = T(p.v), w = T(p.w);
      var a = p.a, b = p.b, c = p.cc;
      var ex_ = Math.sqrt(a * a * u[0] * u[0] + b * b * v[0] * v[0] + c * c * w[0] * w[0]);
      var ey_ = Math.sqrt(a * a * u[1] * u[1] + b * b * v[1] * v[1] + c * c * w[1] * w[1]);
      /* M = S^-1 R^T の列 m1,m2,m3 */
      var m1 = [u[0] / a, v[0] / b, w[0] / c], m2 = [u[1] / a, v[1] / b, w[1] / c], m3 = [u[2] / a, v[2] / b, w[2] / c];
      P.push({ C: C, m1: m1, m2: m2, m3: m3, A: m3[0] * m3[0] + m3[1] * m3[1] + m3[2] * m3[2], x0: C[0] - ex_, x1: C[0] + ex_, y0: C[1] - ey_, y1: C[1] + ey_, mat: p.mat, grp: p.grp });
      xmin = Math.min(xmin, C[0] - ex_); xmax = Math.max(xmax, C[0] + ex_);
      ymin = Math.min(ymin, C[1] - ey_); ymax = Math.max(ymax, C[1] + ey_);
    }
    var pad = 2 / ppm;
    xmin -= pad; xmax += pad; ymin -= pad; ymax += pad;
    var W = Math.ceil((xmax - xmin) * ppm), H = Math.ceil((ymax - ymin) * ppm);
    var ss = 2, W2 = W * ss, H2 = H * ss, N2 = W2 * H2, pp2 = ppm * ss, inv2 = 1 / pp2;
    var zb = new Float32Array(N2).fill(-1e9), id = new Int16Array(N2).fill(-1);
    var nx = new Float32Array(N2), ny = new Float32Array(N2), nz = new Float32Array(N2), ws = new Float32Array(N2);
    var K = 0.035;
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < np; i++) {
        var q = P[i], m1x = q.m1[0], m1y = q.m1[1], m1z = q.m1[2], m2x = q.m2[0], m2y = q.m2[1], m2z = q.m2[2];
        var m3x = q.m3[0], m3y = q.m3[1], m3z = q.m3[2], A = q.A, Cz = q.C[2], gi = q.grp;
        var i0 = Math.max(0, Math.floor((q.x0 - xmin) * pp2)), i1 = Math.min(W2 - 1, Math.ceil((q.x1 - xmin) * pp2));
        var j0 = Math.max(0, Math.floor((ymax - q.y1) * pp2)), j1 = Math.min(H2 - 1, Math.ceil((ymax - q.y0) * pp2));
        for (var j = j0; j <= j1; j++) {
          var Y = ymax - (j + 0.5) * inv2 - q.C[1];
          for (var ii = i0; ii <= i1; ii++) {
            var X = xmin + (ii + 0.5) * inv2 - q.C[0];
            var q0x = X * m1x + Y * m2x, q0y = X * m1y + Y * m2y, q0z = X * m1z + Y * m2z;
            var Bq = q0x * m3x + q0y * m3y + q0z * m3z, Cq = q0x * q0x + q0y * q0y + q0z * q0z - 1;
            var disc = Bq * Bq - A * Cq;
            if (disc < 0) continue;
            var s = (-Bq + Math.sqrt(disc)) / A, z = Cz + s, k = j * W2 + ii;
            if (pass === 0) {
              if (z > zb[k]) { zb[k] = z; id[k] = i; }
            } else {
              var dz = zb[k] - z;
              if (dz > K) continue;
              var o = id[k];
              if (o !== i && (P[o].grp & gi) === 0) continue;
              var hx = q0x + s * m3x, hy = q0y + s * m3y, hz = q0z + s * m3z;
              var n0 = m1x * hx + m1y * hy + m1z * hz, n1 = m2x * hx + m2y * hy + m2z * hz, n2 = m3x * hx + m3y * hy + m3z * hz;
              var nl = 1 / Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2), wgt = (1 - dz / K); wgt *= wgt;
              nx[k] += n0 * nl * wgt; ny[k] += n1 * nl * wgt; nz[k] += n2 * nl * wgt; ws[k] += wgt;
            }
          }
        }
      }
    }
    /* 2x2 をまとめて 1 画素に（ふちのギザギザを消す） */
    var N = W * H;
    var al = new Float32Array(N), Z = new Float32Array(N).fill(-1e9), NX = new Float32Array(N), NY = new Float32Array(N), NZ = new Float32Array(N);
    var CR = new Float32Array(N), MT = new Int8Array(N).fill(-1);
    var LX = new Float32Array(N), LY = new Float32Array(N), LZ = new Float32Array(N);
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var cnt = 0, sx = 0, sy = 0, sz = 0, szb = 0, scr = 0, bestz = -1e9, bm = -1, cxs = 0, cys = 0;
        for (var dy = 0; dy < 2; dy++) for (var dx = 0; dx < 2; dx++) {
          var k2 = (y * 2 + dy) * W2 + x * 2 + dx;
          if (id[k2] < 0) continue;
          var l = 1 / Math.sqrt(nx[k2] * nx[k2] + ny[k2] * ny[k2] + nz[k2] * nz[k2] + 1e-12);
          sx += nx[k2] * l; sy += ny[k2] * l; sz += nz[k2] * l; szb += zb[k2]; scr += ws[k2] - 1;
          cxs += dx; cys += dy;
          if (zb[k2] > bestz) { bestz = zb[k2]; bm = P[id[k2]].mat; }
          cnt++;
        }
        if (!cnt) continue;
        var k1 = y * W + x, ln = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
        al[k1] = cnt / 4; NX[k1] = sx / ln; NY[k1] = sy / ln; NZ[k1] = sz / ln; Z[k1] = szb / cnt; CR[k1] = scr / cnt; MT[k1] = bm;
        /* カメラの空間の位置 → 木馬の空間 */
        var Xc = xmin + (x + (cxs / cnt + 0.5) * 0.5) / ppm, Yc = ymax - (y + (cys / cnt + 0.5) * 0.5) / ppm, Zc = Z[k1];
        LX[k1] = Xc * ex[0] + Yc * ex[1] + Zc * ex[2];
        LY[k1] = Xc * ey[0] + Yc * ey[1] + Zc * ey[2];
        LZ[k1] = Xc * ez[0] + Yc * ez[1] + Zc * ez[2];
      }
    }
    zb = id = nx = ny = nz = ws = null;
    /* くぼみの暗さ（まわりの手前にあるものに囲まれていると暗い） */
    var AO = new Float32Array(N), R1 = Math.max(2, Math.round(0.035 * ppm)), R2 = R1 * 2;
    var DIRS = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var kk = y * W + x; if (al[kk] <= 0) continue;
      var occ = 0, z0 = Z[kk];
      for (var di = 0; di < 8; di++) {
        for (var rr = 0; rr < 2; rr++) {
          var R = rr ? R2 : R1, xx = Math.round(x + DIRS[di][0] * R), yy = Math.round(y + DIRS[di][1] * R);
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          var kn = yy * W + xx; if (al[kn] <= 0) continue;
          var dd = Z[kn] - z0 - 0.012; if (dd > 0) occ += Math.min(1, dd / 0.09) * (rr ? 0.6 : 1);
        }
      }
      AO[kk] = 1 - Math.min(0.55, occ * 0.075);
    }
    /* 塗りと光 */
    var NV = VAR.length, imgs = [[], []], ctxs = [[], []], v_, set, set0 = withDark ? 0 : 1;
    var cvs = [[], []];
    for (set = set0; set < 2; set++) for (v_ = 0; v_ < NV; v_++) {
      var cv = U.canvas(W, H), cx = cv.getContext('2d');
      cvs[set].push(cv); ctxs[set].push(cx); imgs[set].push(cx.createImageData(W, H));
    }
    var pc = [0, 0, 0, 0];
    for (var k3 = 0; k3 < N; k3++) {
      var a3 = al[k3]; if (a3 <= 0) continue;
      var Nx = NX[k3], Ny = NY[k3], Nz = NZ[k3], mt = MT[k3];
      var ndl = Math.max(0, Nx * LK[0] + Ny * LK[1] + Nz * LK[2]);
      var ndf = Math.max(0, Nx * LF[0] + Ny * LF[1] + Nz * LF[2]);
      var ndh = Math.max(0, Nx * LH[0] + Ny * LH[1] + Nz * LH[2]);
      var ndv = Math.max(0, Nz), fres = Math.pow(1 - ndv, 3);
      var nh = Math.max(0, Nx * HK[0] + Ny * HK[1] + Nz * HK[2]);
      /* 映りこみの向き R = 2(N·V)N - V */
      var Ry = 2 * Nz * Ny;
      var occl = AO[k3] * (1 - 0.3 * U.sat(CR[k3] * 0.6)) * (0.82 + 0.18 * U.sat(Ny * 0.5 + 0.5));
      /* 電球の明かり：上からの暖かい光・床の照り返し・ふちの光・まわりの電球の映りこみ（帯） */
      var dL = 0.3 + 0.95 * ndl + 0.22 * ndf + 0.35 * fres;
      var band = U.sstep(0.12, 0.3, Ry) * (1 - U.sstep(0.5, 0.75, Ry));
      var spL = Math.pow(nh, 60) * 0.75 + band * 0.5 * (0.35 + 0.65 * fres) + Math.pow(nh, 9) * 0.06;
      /* 夕方の暗いまま：空の青むらさきと、正面からの夕焼けの名残 */
      var dD = 0.2 + 0.17 * U.sat(Ny * 0.5 + 0.5) + 0.2 * ndh;
      var spD = U.sstep(0.0, 0.6, Ry) * 0.12 * (0.3 + 0.7 * fres) + Math.pow(Math.max(0, Nx * LH[0] + Ny * LH[1] + Nz * LH[2]), 40) * 0.05;
      var px = k3 * 4;
      for (v_ = 0; v_ < NV; v_++) {
        paint(v_, mt, LX[k3], LY[k3], LZ[k3], pc);
        var met = pc[3], dif = 1 - 0.3 * met;
        /* 明かりあり（暖かい白熱電球の色） */
        var r = pc[0] * dif * dL * 1.0 * occl, gg = pc[1] * dif * dL * 0.88 * occl, bb = pc[2] * dif * dL * 0.68 * occl;
        var st = spL * occl, mr = met ? pc[0] : 1, mg = met ? pc[1] : 0.93, mb = met ? pc[2] : 0.8;
        /* 金ぱく：まわりじゅうの電球が映りこんで、どの向きでも明るい */
        if (met) st = st * 1.5 + 0.22 * met * occl;
        var d = imgs[1][v_].data;
        d[px] = Math.min(255, (r + st * mr) * 255); d[px + 1] = Math.min(255, (gg + st * mg) * 255); d[px + 2] = Math.min(255, (bb + st * mb) * 255); d[px + 3] = a3 * 255;
        /* 夕方（暗い） */
        if (!withDark) continue;
        var sd = spD * occl * (met ? 1.8 : 1);
        var dr = pc[0] * dif * occl, dg = pc[1] * dif * occl, db = pc[2] * dif * occl;
        var d0 = imgs[0][v_].data;
        d0[px] = Math.min(255, (dr * (0.17 * dD / 0.37 + 0.33 * ndh * 0.9) + sd * 0.55) * 255);
        d0[px + 1] = Math.min(255, (dg * (0.17 * dD / 0.37 + 0.33 * ndh * 0.55) + sd * 0.55) * 255);
        d0[px + 2] = Math.min(255, (db * (0.3 * dD / 0.37 + 0.33 * ndh * 0.5) + sd * 0.8) * 255);
        d0[px + 3] = a3 * 255;
      }
    }
    var res = [[], []];
    for (set = set0; set < 2; set++) for (v_ = 0; v_ < NV; v_++) {
      ctxs[set][v_].putImageData(imgs[set][v_], 0, 0);
      res[set].push({ c: cvs[set][v_], w: W, h: H, ax: -xmin * ppm, ay: ymax * ppm });
    }
    return res;
  }

  /* ppm：1m あたりの画素数（画面の大きさから決める） */
  HS.init = function (ppm) {
    buildModel();
    HS.ppm = ppm;
    HS.sets = [[], []];
    HS.next = 0;
    HS.ready = false; HS.done = false;
    HS.order = [];
    for (var i = 0; i < HS.NA; i += 2) HS.order.push(i);
    for (i = 1; i < HS.NA; i += 2) HS.order.push(i);
  };
  /* 少しずつ作る（1回に n 向き）。1つおきの分ができたら ready、全部できたら done */
  HS.bakeSome = function (n) {
    while (n-- > 0 && HS.next < HS.NA) {
      var ai = HS.order[HS.next], even = ai % 2 === 0;
      var r = bakeAngle(ai, HS.ppm, even);
      if (even && HS.sets[0]) HS.sets[0][ai] = r[0];
      HS.sets[1][ai] = r[1];
      HS.next++;
    }
    if (HS.next >= (HS.NA + 1) / 2) HS.ready = true;
    if (HS.next >= HS.NA) HS.done = true;
    return HS.ready;
  };
  /* 明かりがついたあとは、暗い組はもう使わない（メモリを返す） */
  HS.dropDark = function () { HS.sets[0] = null; };

  /* 相対の向き rel（0 = こちらを向く、+PI/2 = 右を向く）→ 絵と左右反転 */
  HS.pick = function (rel, out) {
    rel = U.wrap(rel);
    var flip = rel < 0, a = Math.abs(rel) * 180 / Math.PI;
    var f = a / HS.step, i = Math.min(HS.NA - 1, Math.round(f)), ie = Math.min(HS.NA - 1, Math.round(f / 2) * 2);
    out.i = HS.sets[1][i] ? i : ie; out.ie = ie; out.flip = flip;
    return out;
  };
})(window);
