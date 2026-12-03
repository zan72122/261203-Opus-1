/* 天文台の望遠鏡 — 天文台（ドーム・円筒の建物・スリットとシャッター・中の望遠鏡）
   単位はドームの半径=1。原点はドームの台の中心。x 右、y 上、z 向こう。
   見上げる角度 6° の平行投影。建物は画素ごとに光を計算して「焼きこみ」、時間帯ごとの4枚を重ねて使う。
   ドームは回るので、継ぎ目・スリット・シャッター・望遠鏡は毎フレーム線と面で描く。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam, SKY = OB.sky;
  var D = OB.dome = {};
  var AL = -6 * U.D2R, CA = Math.cos(AL), SA = Math.sin(AL);   /* 下から見上げる */
  var VX = 0, VY = -SA, VZ = CA;                                /* 見る向き（奥へ） */
  var DOOR = -24 * U.D2R, DOORW = 0.178, WIN = 38 * U.D2R, WINW = 0.085;
  D.SLIT_H = 0.3;                       /* スリットの半分の幅 */
  D.SLIT_END = 112 * U.D2R;              /* スリットは天頂を少しこえる */

  /* ---------- 投影 ---------- */
  D.sy = function (y, z) { return y * CA + z * SA; };
  D.depth = function (y, z) { return -y * SA + z * CA; };
  /* 3D → 層1の座標 */
  function LX(x) { return L.X0 + x * L.rW; }
  function LY(y, z) { return L.Y0 - (y * CA + z * SA) * L.rW; }

  /* ---------- 焼きこみ（形と材質） ---------- */
  var BX0 = -1.1, BX1 = 1.1, BY0 = -1.08, BY1 = 1.03;
  var bw = 0, bh = 0, sb = 0, gid, gN, gA, gF, gO, gC;
  var keys = [{ S: 0, exp: 1.0 }, { S: 0.22, exp: 1.0 }, { S: 0.5, exp: 1.05 }, { S: 1, exp: 1.3 }];
  var drumN = U.makeNoise(77);

  function cylHit(sx, sy, R, y0, y1) {
    if (sx >= R || sx <= -R) return 1e9;
    var zf = -Math.sqrt(R * R - sx * sx), t = (zf - sy * SA) / CA, y = sy * CA - t * SA;
    return (y >= y0 && y <= y1) ? t : 1e9;
  }
  /* 1点の形と材質。o に法線・色・反射・くぼみの暗さを入れて、部品の番号を返す */
  function geom(sx, sy, o) {
    var best = 1e9, id = 0, t, q = 1 - sx * sx - sy * sy;
    if (q > 0) { t = -Math.sqrt(q); if (sy * CA - t * SA >= 0) { best = t; id = 1; } }
    t = cylHit(sx, sy, 1.0, -0.075, 0.0); if (t < best) { best = t; id = 2; }
    t = (sy * CA + 0.075) / SA;
    if (t < best) { var zz = sy * SA + t * CA, rr = sx * sx + zz * zz; if (rr <= 1.0 && rr >= 0.955 * 0.955) { best = t; id = 3; } }
    t = cylHit(sx, sy, 0.955, -1.05, -0.075); if (t < best) { best = t; id = 4; }
    t = cylHit(sx, sy, 0.99, -1.05, -0.985); if (t < best) { best = t; id = 5; }
    if (!id) return 0;
    var x = sx, y = sy * CA - best * SA, z = sy * SA + best * CA;
    o.y = y;
    var a = o.alb, F = 0.04, ao = 1;
    if (id === 1) {
      o.n[0] = x; o.n[1] = y; o.n[2] = z;
      a[0] = 0.86; a[1] = 0.865; a[2] = 0.86; F = 0.06;
      ao = 0.9 + 0.1 * U.sstep(0, 0.25, y);
    } else if (id === 2) {
      o.n[0] = x; o.n[1] = 0; o.n[2] = z;
      a[0] = 0.8; a[1] = 0.8; a[2] = 0.79; F = 0.05;
      if (y < -0.068) { a[0] *= 0.7; a[1] *= 0.7; a[2] *= 0.7; }   /* 下のふち */
    } else if (id === 3) {
      o.n[0] = 0; o.n[1] = -1; o.n[2] = 0;
      a[0] = a[1] = a[2] = 0.5; ao = 0.6; F = 0.02;
    } else {
      var R = id === 4 ? 0.955 : 0.99;
      o.n[0] = x / R; o.n[1] = 0; o.n[2] = z / R;
      var ph = Math.atan2(x, -z);
      if (id === 5) { a[0] = 0.52; a[1] = 0.51; a[2] = 0.48; ao = 0.8; }
      else drumMat(ph, y, a, o);
      F = o.F !== undefined ? o.F : 0.03; o.F = undefined;
      if (id === 4) {
        ao = (0.42 + 0.58 * U.sstep(0, 0.32, -0.075 - y)) * (0.72 + 0.28 * U.sstep(0, 0.3, y + 1.05));
        ao *= o.ao2 !== undefined ? o.ao2 : 1; o.ao2 = undefined;
      }
    }
    o.F0 = F; o.ao = ao;
    return id;
  }
  /* 円筒の壁：白いコンクリート（雨のすじ・継ぎ目）、ドア、小さな窓 */
  function drumMat(ph, y, a, o) {
    var dd = ph - DOOR, dw = ph - WIN;
    if (Math.abs(dd) < DOORW + 0.03 && y < -0.38) {
      var ex = (DOORW - Math.abs(dd)) * 0.955, ey = -0.4 - y;
      if (ex < 0 || ey < 0.02) { a[0] = 0.5; a[1] = 0.5; a[2] = 0.48; o.ao2 = 0.85; return; }   /* わく */
      a[0] = 0.2; a[1] = 0.25; a[2] = 0.29; o.F = 0.07;
      if (ey < 0.05) o.ao2 = 0.7;                       /* 上のわくの影 */
      if (Math.abs(y + 0.62) < 0.006 || Math.abs(y + 0.86) < 0.006) o.ao2 = 0.7;
      var hx = (dd - 0.12) * 0.955, hy = y + 0.72;
      if (hx * hx + hy * hy < 0.017 * 0.017) { a[0] = 0.85; a[1] = 0.78; a[2] = 0.55; o.F = 0.4; }
      return;
    }
    if (Math.abs(dw) < WINW + 0.022 && y < -0.28 && y > -0.54) {
      var wx = (WINW - Math.abs(dw)) * 0.955, wy = Math.min(y + 0.52, -0.3 - y);
      if (wx < 0 || wy < 0.018) { a[0] = 0.62; a[1] = 0.62; a[2] = 0.6; return; }
      a[0] = 0.025; a[1] = 0.03; a[2] = 0.04; o.F = 0.35;
      if (wx < 0.03 || wy < 0.03) o.ao2 = 0.8;
      return;
    }
    var base = 0.95 + 0.05 * drumN.fbm(ph * 6, y * 3, 3);
    /* 雨のすじ（スカートの下から流れる） */
    var st = Math.max(0, drumN(ph * 38, y * 0.8 + 3) + 0.25 * drumN(ph * 90, 1.1));
    base *= 1 - 0.13 * st * U.sstep(-1.05, -0.2, y);
    if (Math.abs(y + 0.4) < 0.005 || Math.abs(y + 0.72) < 0.005) base *= 0.78;      /* よこの継ぎ目 */
    var seg = ph / (30 * U.D2R), fr = Math.abs(seg - Math.round(seg)) * 30 * U.D2R * 0.955;
    if (fr < 0.0045) base *= 0.82;
    if (y < -0.96) base *= 0.85;                                                     /* 土のよごれ */
    a[0] = 0.79 * base; a[1] = 0.76 * base; a[2] = 0.69 * base;
    if (y > -0.2) { a[0] *= 0.98; a[1] *= 0.98; a[2] *= 0.98; }
  }

  D.bakeScale = function () { return Math.min(300, L.rM * V.dpr * 1.02); };

  D.build = function () {
    var s = D.bakeScale();
    if (sb && Math.abs(s - sb) / sb < 0.12) return false;
    sb = s; bw = Math.ceil((BX1 - BX0) * sb); bh = Math.ceil((BY1 - BY0) * sb);
    var N = bw * bh;
    gid = new Uint8Array(N); gN = new Float32Array(N * 3); gA = new Float32Array(N * 3);
    gF = new Float32Array(N); gO = new Float32Array(N); gC = new Float32Array(N);
    var o = { n: [0, 0, 0], alb: [0, 0, 0] }, i, j, k;
    for (j = 0; j < bh; j++) {
      var sy = BY1 - (j + 0.5) / sb;
      for (i = 0; i < bw; i++) {
        k = j * bw + i;
        var id = geom(BX0 + (i + 0.5) / sb, sy, o);
        gid[k] = id;
        if (id) store(k, o, 1);
      }
    }
    /* ふち（部品の境め）だけ 4 点で取りなおす（ぎざぎざを消す） */
    var sub = [-0.25, 0.25], acc = { n: [0, 0, 0], alb: [0, 0, 0] };
    for (j = 0; j < bh; j++) for (i = 0; i < bw; i++) {
      k = j * bw + i;
      var c = gid[k], edge = false;
      if (i > 0 && gid[k - 1] !== c) edge = true; else if (i < bw - 1 && gid[k + 1] !== c) edge = true;
      else if (j > 0 && gid[k - bw] !== c) edge = true; else if (j < bh - 1 && gid[k + bw] !== c) edge = true;
      if (!edge) continue;
      var hits = 0; acc.n[0] = acc.n[1] = acc.n[2] = 0; acc.alb[0] = acc.alb[1] = acc.alb[2] = 0; acc.F0 = 0; acc.ao = 0;
      for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) {
        var id2 = geom(BX0 + (i + 0.5 + sub[a]) / sb, BY1 - (j + 0.5 + sub[b]) / sb, o);
        if (!id2) continue;
        hits++;
        acc.n[0] += o.n[0]; acc.n[1] += o.n[1]; acc.n[2] += o.n[2];
        acc.alb[0] += o.alb[0]; acc.alb[1] += o.alb[1]; acc.alb[2] += o.alb[2]; acc.F0 += o.F0; acc.ao += o.ao;
      }
      if (!hits) { gC[k] = 0; continue; }
      var nl = Math.sqrt(acc.n[0] * acc.n[0] + acc.n[1] * acc.n[1] + acc.n[2] * acc.n[2]) || 1;
      acc.n[0] /= nl; acc.n[1] /= nl; acc.n[2] /= nl;
      acc.alb[0] /= hits; acc.alb[1] /= hits; acc.alb[2] /= hits; acc.F0 /= hits; acc.ao /= hits;
      store(k, acc, hits / 4);
      if (!gid[k]) gid[k] = 9;
    }
    for (k = 0; k < keys.length; k++) { keys[k].cv = U.canvas(bw, bh); keys[k].row = 0; keys[k].done = false; }
    return true;
  };
  function store(k, o, cov) {
    gN[k * 3] = o.n[0]; gN[k * 3 + 1] = o.n[1]; gN[k * 3 + 2] = o.n[2];
    gA[k * 3] = o.alb[0]; gA[k * 3 + 1] = o.alb[1]; gA[k * 3 + 2] = o.alb[2];
    gF[k] = o.F0; gO[k] = o.ao; gC[k] = cov;
  }

  /* ---------- 焼きこみ（光） ---------- */
  var NG = 16, NA = 32, NE = 32, NEA = 64;
  function lin(c) { return [Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)]; }
  function prepLight(K) {
    var p = SKY.pal(K.S), tmp = [0, 0, 0], i, j;
    /* 空の明るさの表（反射用） */
    var env = new Float32Array(NE * NEA * 3);
    for (j = 0; j < NE; j++) {
      var th = (j + 0.5) / NE * Math.PI, sy = Math.cos(th), sr = Math.sin(th);
      for (i = 0; i < NEA; i++) {
        var ph = (i + 0.5) / NEA * U.TAU - Math.PI;
        SKY.radiance(p, sr * Math.sin(ph), sy, sr * Math.cos(ph), tmp);
        var o = (j * NEA + i) * 3;
        env[o] = Math.pow(tmp[0], 2.2); env[o + 1] = Math.pow(tmp[1], 2.2); env[o + 2] = Math.pow(tmp[2], 2.2);
      }
    }
    /* 拡散光の表：法線ごとに空全体を足しあわせる */
    var NS = 400, dirs = [], rads = [];
    for (i = 0; i < NS; i++) {
      var yy = 1 - 2 * (i + 0.5) / NS, rr = Math.sqrt(1 - yy * yy), a = i * 2.39996;
      var dx = rr * Math.cos(a), dz = rr * Math.sin(a);
      dirs.push(dx, yy, dz);
      SKY.radiance(p, dx, yy, dz, tmp);
      rads.push(Math.pow(tmp[0], 2.2), Math.pow(tmp[1], 2.2), Math.pow(tmp[2], 2.2));
    }
    var irr = new Float32Array(NG * NA * 3);
    for (j = 0; j < NG; j++) {
      var t2 = (j + 0.5) / NG * Math.PI, ny = Math.cos(t2), nr = Math.sin(t2);
      for (i = 0; i < NA; i++) {
        var p2 = (i + 0.5) / NA * U.TAU - Math.PI, nx = nr * Math.sin(p2), nz = nr * Math.cos(p2);
        var r0 = 0, r1 = 0, r2 = 0;
        for (var s = 0; s < NS; s++) {
          var c = nx * dirs[s * 3] + ny * dirs[s * 3 + 1] + nz * dirs[s * 3 + 2];
          if (c <= 0) continue;
          r0 += rads[s * 3] * c; r1 += rads[s * 3 + 1] * c; r2 += rads[s * 3 + 2] * c;
        }
        var o2 = (j * NA + i) * 3, nrm = 4 / NS;
        irr[o2] = r0 * nrm; irr[o2 + 1] = r1 * nrm; irr[o2 + 2] = r2 * nrm;
      }
    }
    var sa = p.sunAz * U.D2R, se = p.sunE * U.D2R;
    var sun = p.sunE > -0.5 ? U.sat((p.sunE + 0.5) / 1.5) : 0;
    K.L = { env: env, irr: irr, sx: Math.cos(se) * Math.sin(sa), sy: Math.sin(se), sz: Math.cos(se) * Math.cos(sa),
      sc: [1.7 * sun, 0.88 * sun, 0.38 * sun] };
  }
  function look(tab, na, ng, x, y, z, out) {
    var th = Math.acos(U.clamp(y, -1, 1)), ph = Math.atan2(x, z);
    var fj = th / Math.PI * ng - 0.5, fi = (ph + Math.PI) / U.TAU * na - 0.5;
    var j0 = Math.floor(fj), i0 = Math.floor(fi), tj = fj - j0, ti = fi - i0;
    var j1 = j0 + 1; if (j0 < 0) j0 = 0; if (j1 > ng - 1) j1 = ng - 1;
    var i1 = (i0 + 1 + na) % na; i0 = (i0 + na) % na;
    for (var c = 0; c < 3; c++) {
      var a = tab[(j0 * na + i0) * 3 + c], b = tab[(j0 * na + i1) * 3 + c], d = tab[(j1 * na + i0) * 3 + c], e = tab[(j1 * na + i1) * 3 + c];
      out[c] = (a + (b - a) * ti) + ((d + (e - d) * ti) - (a + (b - a) * ti)) * tj;
    }
  }
  /* 1枚の焼きこみを、行ごとに少しずつ進める（budget ミリ秒まで） */
  function shade(K, budget) {
    if (K.done) return true;
    if (!K.L) prepLight(K);
    var x = K.cv.getContext('2d');
    if (!K.img) K.img = x.createImageData(bw, bh);
    var d = K.img.data, LL = K.L, E = [0, 0, 0], R = [0, 0, 0], exp = K.exp, t0 = g.performance.now();
    var hx = LL.sx - VX, hy = LL.sy - VY, hz = LL.sz - VZ, hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
    hx /= hl; hy /= hl; hz /= hl;
    while (K.row < bh) {
      var j = K.row++;
      for (var i = 0; i < bw; i++) {
        var k = j * bw + i, o = k * 4;
        if (!gid[k] || gC[k] <= 0) { d[o + 3] = 0; continue; }
        var nx = gN[k * 3], ny = gN[k * 3 + 1], nz = gN[k * 3 + 2];
        look(LL.irr, NA, NG, nx, ny, nz, E);
        var ao = gO[k], ns = nx * LL.sx + ny * LL.sy + nz * LL.sz;
        if (ns < 0) ns = 0;
        /* 反射（ペンキのつや）：見る向きを法線で折り返す */
        var vn = VX * nx + VY * ny + VZ * nz;
        var rx = VX - 2 * vn * nx, ry = VY - 2 * vn * ny, rz = VZ - 2 * vn * nz;
        look(LL.env, NEA, NE, rx, ry, rz, R);
        var cs = -vn; if (cs < 0) cs = 0;
        var F = gF[k] + (1 - gF[k]) * Math.pow(1 - cs, 5) * 0.35;
        var nh = nx * hx + ny * hy + nz * hz, sp = nh > 0 ? Math.pow(nh, 40) * gF[k] * 6 * (ns > 0 ? 1 : 0) : 0;
        for (var c = 0; c < 3; c++) {
          var a = gA[k * 3 + c];
          var v = a * (E[c] * ao + LL.sc[c] * ns) * (1 - F) + R[c] * F * (0.5 + 0.5 * ao) + LL.sc[c] * sp;
          v = v * exp; v = v > 1 ? 1 : v;
          d[o + c] = Math.round(Math.pow(v, 1 / 2.2) * 255);
        }
        d[o + 3] = Math.round(gC[k] * 255);
      }
      if ((j & 7) === 7 && g.performance.now() - t0 > budget) break;
    }
    if (K.row >= bh) { x.putImageData(K.img, 0, 0); K.done = true; K.img = null; K.L = null; }
    return K.done;
  }
  /* 毎フレーム：まだの焼きこみを少しずつ（最初の1枚は一気に） */
  D.bakeStep = function (budget) {
    for (var k = 0; k < keys.length; k++) {
      if (!keys[k].done) { shade(keys[k], k === 0 ? 1e9 : budget); return false; }
    }
    return true;
  };
  D.bakeAll = function () { for (var k = 0; k < keys.length; k++) shade(keys[k], 1e9); };

  /* ---------- スリット・シャッター ---------- */
  /* tilt：ぶつかって筒がかたむいた量、wob：筒のゆれ、shake：建物のゆれ（ぶつかったとき） */
  var st = { gamma: 75 * U.D2R, beta: 0, alt: 0, red: 0, lamp: 0, win: 0, S: 0, tilt: 0, wob: 0, shake: 0, t: 0 };
  D.state = st;

  /* 球面上の点：スリットの横の位置 q（-h..h）と、根もとから天頂をこえる角 β */
  function slitP(q, b, rad, out) {
    var gm = st.gamma, fx = Math.sin(gm), fz = -Math.cos(gm), nx = Math.cos(gm), nz = Math.sin(gm);
    var s = Math.sqrt(Math.max(0, 1 - q * q)), cb = Math.cos(b), sbn = Math.sin(b);
    out.x = (q * nx + s * cb * fx) * rad; out.y = (s * sbn) * rad; out.z = (q * nz + s * cb * fz) * rad;
    out.g = -(out.x * VX + out.y * VY + out.z * VZ);   /* >0 なら手前を向いている */
    return out;
  }
  var P1 = {}, P2 = {}, PM = {};
  /* (q,β) の四角形のふちをなぞり、手前（sign=1）または奥（sign=-1）の部分を多角形にする */
  function region(q0, q1, b0, b1, sign, rad) {
    var bound = [], n = 10, i, nb = Math.max(4, Math.ceil((b1 - b0) / (4 * U.D2R)));
    for (i = 0; i < n; i++) bound.push([q0 + (q1 - q0) * i / n, b0]);
    for (i = 0; i < nb; i++) bound.push([q1, b0 + (b1 - b0) * i / nb]);
    for (i = 0; i < n; i++) bound.push([q1 - (q1 - q0) * i / n, b1]);
    for (i = 0; i < nb; i++) bound.push([q0, b1 - (b1 - b0) * i / nb]);
    var out = [], M = bound.length, prevExit = null;
    for (i = 0; i < M; i++) {
      var A = bound[i], B = bound[(i + 1) % M];
      slitP(A[0], A[1], rad, P1); slitP(B[0], B[1], rad, P2);
      var ain = P1.g * sign > 0, bin = P2.g * sign > 0;
      if (ain) out.push({ x: P1.x, y: D.sy(P1.y, P1.z) });
      if (ain !== bin) {
        var lo = 0, hi = 1;
        for (var it = 0; it < 14; it++) {
          var m = (lo + hi) / 2;
          slitP(A[0] + (B[0] - A[0]) * m, A[1] + (B[1] - A[1]) * m, rad, PM);
          if ((PM.g * sign > 0) === ain) lo = m; else hi = m;
        }
        out.push({ x: PM.x, y: D.sy(PM.y, PM.z), cross: ain ? 'out' : 'in' });
      }
    }
    /* 外へ出た点から次に入る点までは、輪郭の円をたどる */
    var res = [];
    for (i = 0; i < out.length; i++) {
      res.push(out[i]);
      if (out[i].cross === 'out') {
        for (var j = 1; j <= out.length; j++) {
          var nxt = out[(i + j) % out.length];
          if (nxt.cross === 'in') {
            var a0 = Math.atan2(out[i].y, out[i].x), a1 = Math.atan2(nxt.y, nxt.x), da = a1 - a0;
            while (da > Math.PI) da -= U.TAU; while (da < -Math.PI) da += U.TAU;
            var ns = Math.ceil(Math.abs(da) / (3 * U.D2R));
            for (var k = 1; k < ns; k++) res.push({ x: Math.cos(a0 + da * k / ns) * rad, y: Math.sin(a0 + da * k / ns) * rad });
            break;
          }
        }
      }
    }
    return res;
  }
  function pathOf(ctx, pts) {
    if (pts.length < 3) return false;
    ctx.moveTo(LX(pts[0].x), L.Y0 - pts[0].y * L.rW);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(LX(pts[i].x), L.Y0 - pts[i].y * L.rW);
    ctx.closePath();
    return true;
  }
  /* 球面上の線（q 一定で β を動かす / β 一定で q を動かす）を、手前の部分だけ描く */
  function lineQ(ctx, q, b0, b1, rad) {
    var n = Math.max(3, Math.ceil(Math.abs(b1 - b0) / (3 * U.D2R))), on = false;
    for (var i = 0; i <= n; i++) {
      slitP(q, b0 + (b1 - b0) * i / n, rad, P1);
      if (P1.g > 0.004) {
        var X = LX(P1.x), Y = L.Y0 - D.sy(P1.y, P1.z) * L.rW;
        if (on) ctx.lineTo(X, Y); else { ctx.moveTo(X, Y); on = true; }
      } else on = false;
    }
  }
  function lineB(ctx, b, q0, q1, rad) {
    var on = false;
    for (var i = 0; i <= 8; i++) {
      slitP(q0 + (q1 - q0) * i / 8, b, rad, P1);
      if (P1.g > 0.004) {
        var X = LX(P1.x), Y = L.Y0 - D.sy(P1.y, P1.z) * L.rW;
        if (on) ctx.lineTo(X, Y); else { ctx.moveTo(X, Y); on = true; }
      } else on = false;
    }
  }

  /* ---------- 望遠鏡（3D の円筒を投影して描く） ---------- */
  function v3(x, y, z) { return [x, y, z]; }
  function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function pr(p) { return [LX(p[0]), LY(p[1], p[2]), D.depth(p[1], p[2])]; }
  function hull(pts) {
    pts.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop(); up.push(pts[i]); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  /* 円筒：c0→c1、半径 r。e1,e2 は軸に垂直な2本 */
  function ring(c, e1, e2, r, n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = i / n * U.TAU, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      out.push(pr([c[0] + e1[0] * ca + e2[0] * sa, c[1] + e1[1] * ca + e2[1] * sa, c[2] + e1[2] * ca + e2[2] * sa]));
    }
    return out;
  }
  function polyFill(ctx, pts, style) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fillStyle = style; ctx.fill();
  }
  /* 筒の明るさ：上を向いた側が明るい（スリットからの空の光）、夜は赤い明かり */
  function tubeGrad(ctx, c0, c1, r, base, hiK) {
    var a = pr(c0), b = pr(c1), ax = b[0] - a[0], ay = b[1] - a[1], l = Math.sqrt(ax * ax + ay * ay) || 1;
    var mx = -ay / l, my = ax / l; if (my > 0) { mx = -mx; my = -my; }   /* m は画面の上がわ */
    var cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, R = r * L.rW;
    var gr = ctx.createLinearGradient(cx - mx * R, cy - my * R, cx + mx * R, cy + my * R);
    gr.addColorStop(0, U.css(U.mul3(base, 0.42)));
    gr.addColorStop(0.45, U.css(U.mul3(base, 0.78)));
    gr.addColorStop(0.78, U.css(U.mul3(base, hiK)));
    gr.addColorStop(0.93, U.css(U.mul3(base, hiK * 0.92)));
    gr.addColorStop(1, U.css(U.mul3(base, 0.6)));
    return gr;
  }
  function cylinder(ctx, c0, c1, r, e1, e2, base, hiK) {
    var pts = ring(c0, e1, e2, r, 18).concat(ring(c1, e1, e2, r, 18));
    polyFill(ctx, hull(pts.map(function (p) { return [p[0], p[1]]; })), tubeGrad(ctx, c0, c1, r, base, hiK));
  }
  function ellipse3(ctx, c, e1, e2, r, style) {
    var pts = ring(c, e1, e2, r, 28);
    polyFill(ctx, pts, style);
    return pts;
  }

  D.scope = { tx: 0, ty: 0 };   /* 筒の先の画面の位置（音や光の目安） */
  function drawScope(ctx, lt) {
    var tt = st.t, wb = st.wob;
    var gm = st.gamma + st.tilt * 0.55 + wb * 0.05 * Math.sin(tt * 17.3), A = st.alt - st.tilt * 0.4 + wb * 0.06 * Math.sin(tt * 23.1 + 1);
    var hx = Math.sin(gm), hz = -Math.cos(gm);
    var d = v3(Math.cos(A) * hx, Math.sin(A), Math.cos(A) * hz);
    var ax = v3(Math.cos(gm), 0, Math.sin(gm));
    var w = v3(-Math.sin(A) * hx, Math.cos(A), -Math.sin(A) * hz);
    var C = v3(0, 0.1, 0);
    var white = lt.tube, dark = lt.dark;
    var parts = [];
    /* フォークの腕（左右） */
    [-1, 1].forEach(function (sgn) {
      var top = add(C, ax, 0.27 * sgn), bot = add(top, [0, 1, 0], -0.5);
      parts.push({ z: pr(top)[2], f: function () {
        var a = pr(bot), b = pr(top);
        ctx.strokeStyle = U.css(U.mul3(white, 0.62)); ctx.lineWidth = 0.13 * L.rW; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.strokeStyle = U.css(U.mul3(white, 0.85)); ctx.lineWidth = 0.035 * L.rW;
        ctx.beginPath(); ctx.moveTo(a[0] - 0.04 * L.rW, a[1]); ctx.lineTo(b[0] - 0.04 * L.rW, b[1]); ctx.stroke();
        ellipse3(ctx, add(top, ax, 0.05 * sgn), [0, 1, 0], [hx, 0, hz], 0.085, U.css(U.mul3(dark, 1.6)));
      } });
    });
    /* 筒 */
    var e1 = ax, e2 = w;
    var back = add(C, d, -0.48), front = add(C, d, 0.72);
    parts.push({ z: pr(C)[2], f: function () {
      cylinder(ctx, back, front, 0.2, e1, e2, white, 1.0);
      cylinder(ctx, add(C, d, -0.48), add(C, d, -0.38), 0.19, e1, e2, dark, 1.2);      /* 主鏡のうしろ */
      cylinder(ctx, add(C, d, -0.08), add(C, d, 0.08), 0.212, e1, e2, U.mul3(dark, 1.3), 1.2); /* 架台にとめる帯 */
      cylinder(ctx, add(C, d, 0.6), front, 0.207, e1, e2, dark, 1.3);                     /* 先の黒い輪 */
      /* ファインダー（小さな望遠鏡） */
      var fo = add(add(C, w, 0.265), ax, -0.07);
      cylinder(ctx, add(fo, d, 0.02), add(fo, d, 0.4), 0.032, e1, e2, U.mul3(white, 0.8), 1.4);
      cylinder(ctx, add(fo, d, 0.34), add(fo, d, 0.4), 0.036, e1, e2, dark, 1.3);
      /* 先の口：手前を向いていれば、中の鏡と副鏡の支え（十字）が見える */
      var facing = -(d[0] * VX + d[1] * VY + d[2] * VZ);
      if (facing > 0.02) {
        ellipse3(ctx, front, e1, e2, 0.207, U.css(U.mul3(dark, 0.9)));
        ellipse3(ctx, front, e1, e2, 0.185, U.css(lt.hole));
        /* 奥の主鏡に映る、スリットの空 */
        var mir = add(C, d, -0.36);
        ellipse3(ctx, mir, e1, e2, 0.16, U.css(lt.mirror, 0.9));
        ellipse3(ctx, front, e1, e2, 0.05, U.css(U.mul3(dark, 0.7)));
        ctx.strokeStyle = U.css(U.mul3(dark, 1.2)); ctx.lineWidth = Math.max(0.6, 0.008 * L.rW);
        ctx.beginPath();
        for (var k = 0; k < 4; k++) {
          var an = k * Math.PI / 2 + 0.3, ca2 = Math.cos(an), sa2 = Math.sin(an);
          var p0 = pr(add(add(front, e1, 0.05 * ca2), e2, 0.05 * sa2)), p1 = pr(add(add(front, e1, 0.185 * ca2), e2, 0.185 * sa2));
          ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
        }
        ctx.stroke();
      } else {
        ellipse3(ctx, back, e1, e2, 0.19, U.css(U.mul3(dark, 0.8)));
      }
      var tp = pr(front); D.scope.tx = tp[0]; D.scope.ty = tp[1];
    } });
    parts.sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < parts.length; i++) parts[i].f();
  }

  /* ---------- 描く ---------- */
  var tmpc = [0, 0, 0];
  D.draw = function (ctx, p, t) {
    var S = p.S, R = L.rW;
    cam.layer(ctx, 1);
    /* 1. 焼きこんだ建物（時間帯の2枚を重ねる） */
    var ka = 0, kb = 0, f = 0;
    for (var k = 0; k < keys.length - 1; k++) if (S >= keys[k].S) ka = k;
    kb = Math.min(keys.length - 1, ka + 1);
    f = U.smooth((S - keys[ka].S) / (keys[kb].S - keys[ka].S || 1));
    if (!keys[kb].done) f = 0;
    if (!keys[ka].done) { ka = 0; f = 0; }
    var ix = LX(BX0), iy = L.Y0 - BY1 * R, iw = (BX1 - BX0) * R, ih = (BY1 - BY0) * R;
    /* ぶつかったときは、建物が少しゆれる */
    ctx.save();
    if (st.shake > 0.003) ctx.translate(st.shake * 0.025 * R * Math.sin(t * 47), st.shake * 0.006 * R * Math.sin(t * 61));
    ctx.drawImage(keys[ka].cv, ix, iy, iw, ih);
    if (f > 0.003) { ctx.globalAlpha = f; ctx.drawImage(keys[kb].cv, ix, iy, iw, ih); ctx.globalAlpha = 1; }

    var lt = lights(p);
    /* 2. 開いたスリットの中 */
    var h = D.SLIT_H, bo = st.beta;
    if (bo > 0.002) {
      var front = region(-h, h, 0, bo, 1, 1);
      ctx.save();
      ctx.beginPath();
      if (pathOf(ctx, front)) {
        ctx.clip();
        /* 奥の内壁：下ほど暗い。夜は赤い明かり */
        var gr = ctx.createLinearGradient(0, L.Y0 - R, 0, L.Y0 + 0.1 * R);
        gr.addColorStop(0, U.css(lt.wallTop)); gr.addColorStop(1, U.css(lt.wallBot));
        ctx.fillStyle = gr; ctx.fillRect(LX(-1.2), L.Y0 - 1.2 * R, 2.4 * R, 1.4 * R);
        /* 内側の骨組み（奥の壁のたての骨） */
        ctx.strokeStyle = U.css(U.mul3(lt.wallTop, 0.55)); ctx.lineWidth = Math.max(0.7, 0.012 * R);
        ctx.beginPath();
        for (var m = 0; m < 16; m++) {
          var az = m / 16 * U.TAU, on = false;
          for (var e = 0; e <= 12; e++) {
            var ps = e / 12 * 1.45, cx = Math.cos(ps) * Math.sin(az) * 0.97, cy = Math.sin(ps) * 0.97, cz = Math.cos(ps) * Math.cos(az) * 0.97;
            if (cx * VX + cy * VY + cz * VZ < 0) { on = false; continue; }
            var X = LX(cx), Y = LY(cy, cz);
            if (on) ctx.lineTo(X, Y); else { ctx.moveTo(X, Y); on = true; }
          }
        }
        ctx.stroke();
        /* 奥のスリット（天頂の向こう）から見える空 */
        if (bo > 80 * U.D2R) {
          var backR = region(-h, h, 60 * U.D2R, bo, -1, 1);
          ctx.beginPath();
          if (pathOf(ctx, backR)) {
            SKY.radiance(p, 0, 0.85, 0.5, tmpc);
            ctx.fillStyle = U.css(tmpc); ctx.fill();
          }
        }
        drawScope(ctx, lt);
        /* 開いたふちの影（シャッターの下） */
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1.5, 0.04 * R);
        ctx.beginPath(); lineB(ctx, bo, -h, h, 1); ctx.stroke();
      }
      ctx.restore();
    }
    /* 3. ドームの継ぎ目・スリットのレール・シャッター */
    var li = lt.seam;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(30,34,44,' + (0.2 * li).toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.7, 0.008 * R);
    ctx.beginPath();
    var gm = st.gamma, nx = Math.cos(gm), nz = Math.sin(gm), fx = Math.sin(gm), fz = -Math.cos(gm);
    for (m = 0; m < 16; m++) {
      var a2 = gm + Math.PI / 16 + m / 16 * U.TAU, on2 = false;
      for (e = 0; e <= 14; e++) {
        var ps2 = e / 14 * 1.5, px = Math.cos(ps2) * Math.sin(a2), py = Math.sin(ps2), pz = -Math.cos(ps2) * Math.cos(a2);
        var qq = px * nx + pz * nz, ff = px * fx + pz * fz + py * 0.2;
        var vis = -(py * VY + pz * VZ) > 0.01 && !(Math.abs(qq) < h + 0.07 && ff > -0.45);
        if (!vis) { on2 = false; continue; }
        var X2 = LX(px), Y2 = LY(py, pz);
        if (on2) ctx.lineTo(X2, Y2); else { ctx.moveTo(X2, Y2); on2 = true; }
      }
    }
    ctx.stroke();
    /* レール：内がわの影の線と、外がわの明るい線 */
    ctx.strokeStyle = 'rgba(20,24,32,' + (0.42 * li).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 0.016 * R);
    ctx.beginPath(); lineQ(ctx, -h, 0, D.SLIT_END, 1.004); lineQ(ctx, h, 0, D.SLIT_END, 1.004); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.28 * li).toFixed(3) + ')'; ctx.lineWidth = Math.max(0.8, 0.01 * R);
    ctx.beginPath(); lineQ(ctx, -h - 0.055, 0, D.SLIT_END, 1.006); lineQ(ctx, h + 0.055, 0, D.SLIT_END, 1.006); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,24,32,' + (0.22 * li).toFixed(3) + ')'; ctx.lineWidth = Math.max(0.7, 0.008 * R);
    ctx.beginPath(); lineQ(ctx, -h - 0.06, 0, D.SLIT_END, 1.006); lineQ(ctx, h + 0.06, 0, D.SLIT_END, 1.006); ctx.stroke();
    /* シャッターの継ぎ目と、下のふち */
    ctx.strokeStyle = 'rgba(25,30,40,' + (0.22 * li).toFixed(3) + ')'; ctx.lineWidth = Math.max(0.7, 0.008 * R);
    ctx.beginPath();
    for (k = 1; k < 8; k++) { var bb = bo + k * 15 * U.D2R; if (bb < D.SLIT_END) lineB(ctx, bb, -h, h, 1.004); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 * li).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 0.014 * R);
    ctx.beginPath(); lineB(ctx, bo + 0.01, -h, h, 1.006); ctx.stroke();

    /* 4. 夜の明かり：ドアの上のランプと、小さな窓 */
    drawLamps(ctx, p, t, lt);
    ctx.restore();
    /* 5. 建物の足もとをかくす、手前の草のふくらみ */
    drawMound(ctx, p, t);
  };

  /* 時間帯ごとの、中の明るさ */
  function lights(p) {
    var S = p.S, sky = [0, 0, 0];
    SKY.radiance(p, 0, 0.8, 0.6, sky);
    /* スリットから入る空の光（夕方は明るく、夜はほとんどない）と、夜の観測用の暗い赤い明かり */
    var open = U.sat(st.beta / (60 * U.D2R)), red = st.red;
    var amb = U.mul3(sky, (0.75 - 0.55 * U.sstep(0.3, 0.95, S)) * (0.35 + 0.65 * open));
    var redc = [0.34 * red, 0.07 * red, 0.06 * red];
    var star = 0.05 * U.sstep(0.5, 1, S);
    var tube = [0.07 + star + amb[0] * 2.1 + redc[0] * 0.9, 0.07 + star * 1.1 + amb[1] * 2.1 + redc[1] * 0.9, 0.08 + star * 1.5 + amb[2] * 2.0 + redc[2] * 0.9];
    return {
      tube: tube,
      dark: [0.035 + amb[0] * 0.2 + redc[0] * 0.2, 0.035 + amb[1] * 0.2 + redc[1] * 0.2, 0.045 + amb[2] * 0.2 + redc[2] * 0.2],
      hole: [0.012, 0.014, 0.022],
      mirror: U.mix3(U.mul3(sky, 0.45), [0.16, 0.03, 0.03], red * 0.6),
      wallTop: [0.025 + amb[0] * 0.16 + redc[0] * 0.06, 0.027 + amb[1] * 0.16 + redc[1] * 0.06, 0.035 + amb[2] * 0.16 + redc[2] * 0.06],
      wallBot: [0.012 + redc[0] * 0.12, 0.013 + redc[1] * 0.1, 0.018 + redc[2] * 0.1],
      seam: 1 - U.sstep(0.35, 1, S) * 0.75
    };
  }

  function drawLamps(ctx, p, t, lt) {
    var R = L.rW, a = st.lamp;
    if (a > 0.01) {
      /* ドアの上のランプ */
      var ph = DOOR, lx = Math.sin(ph) * 0.975, lz = -Math.cos(ph) * 0.975, ly = -0.33;
      var X = LX(lx), Y = LY(ly, lz);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      /* 壁にあたる光：ランプの下へ、ドアを照らす */
      ctx.beginPath(); ctx.rect(LX(-0.955), LY(-0.075, 0), 1.91 * R, 1.1 * R); ctx.clip();
      ctx.save(); ctx.translate(X, Y + 0.12 * R); ctx.scale(1, 1.6);
      var gr = ctx.createRadialGradient(0, -0.06 * R, 0, 0, 0, 0.4 * R);
      gr.addColorStop(0, 'rgba(255,190,110,' + (0.3 * a).toFixed(3) + ')');
      gr.addColorStop(0.3, 'rgba(255,160,80,' + (0.13 * a).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = gr; ctx.fillRect(-0.42 * R, -0.42 * R, 0.84 * R, 0.84 * R);
      ctx.restore();
      ctx.restore();
      /* ランプの本体と光 */
      ctx.fillStyle = 'rgba(30,30,32,1)';
      ctx.fillRect(X - 0.035 * R, Y - 0.05 * R, 0.07 * R, 0.035 * R);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var hg = ctx.createRadialGradient(X, Y - 0.005 * R, 0, X, Y - 0.005 * R, 0.22 * R);
      hg.addColorStop(0, 'rgba(255,236,190,' + (0.95 * a).toFixed(3) + ')');
      hg.addColorStop(0.06, 'rgba(255,205,140,' + (0.7 * a).toFixed(3) + ')');
      hg.addColorStop(0.2, 'rgba(255,175,100,' + (0.14 * a).toFixed(3) + ')');
      hg.addColorStop(1, 'rgba(255,150,70,0)');
      ctx.fillStyle = hg; ctx.fillRect(X - 0.22 * R, Y - 0.22 * R, 0.44 * R, 0.44 * R);
      ctx.restore();
    }
    var w = st.win;
    if (w > 0.01) {
      /* 小さな窓：中のあたたかい明かり */
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      var n = 6;
      for (var i = 0; i <= n; i++) { var ph2 = WIN - WINW + 2 * WINW * i / n; ctx[i ? 'lineTo' : 'moveTo'](LX(Math.sin(ph2) * 0.955), LY(-0.3, -Math.cos(ph2) * 0.955)); }
      for (i = n; i >= 0; i--) { ph2 = WIN - WINW + 2 * WINW * i / n; ctx.lineTo(LX(Math.sin(ph2) * 0.955), LY(-0.52, -Math.cos(ph2) * 0.955)); }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,186,105,' + (0.55 * w).toFixed(3) + ')'; ctx.fill();
      var cx = LX(Math.sin(WIN) * 0.955), cy = LY(-0.41, -Math.cos(WIN) * 0.955);
      var wg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 0.2 * R);
      wg.addColorStop(0, 'rgba(255,180,100,' + (0.1 * w).toFixed(3) + ')'); wg.addColorStop(1, 'rgba(255,160,80,0)');
      ctx.fillStyle = wg; ctx.fillRect(cx - 0.2 * R, cy - 0.2 * R, 0.4 * R, 0.4 * R);
      /* 窓わくの十字 */
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(40,36,34,0.8)'; ctx.lineWidth = Math.max(0.7, 0.012 * R);
      ctx.beginPath(); ctx.moveTo(cx, LY(-0.3, -Math.cos(WIN) * 0.955)); ctx.lineTo(cx, LY(-0.52, -Math.cos(WIN) * 0.955)); ctx.stroke();
      ctx.restore();
    }
  }

  var moundN = U.makeNoise(3);
  function drawMound(ctx, p, t) {
    var C = OB.land.colors(p), R = L.rW, gy = L.groundY;
    var sh = new Path2D();
    var x0 = L.X0 - 1.6 * R, x1 = L.X0 + 1.6 * R;
    sh.moveTo(x0, OB.land.hillY(x0) + 2);
    for (var x = x0; x <= x1; x += R * 0.03) {
      var k = Math.abs(x - L.X0) / (1.6 * R);
      var y = gy - 0.05 * R * (1 - k * k) + moundN(x / (R * 0.12), 1) * 0.012 * R;
      sh.lineTo(x, Math.min(y, OB.land.hillY(x) + 2));
    }
    for (x = x1; x >= x0; x -= R * 0.05) sh.lineTo(x, OB.land.hillY(x) + 1.5);
    sh.closePath();
    ctx.fillStyle = OB.land.hillFill(ctx, C); ctx.fill(sh);
    OB.land.grassTex(ctx, p.S, sh);
    /* 草の穂先 */
    ctx.strokeStyle = U.css(C.ht); ctx.lineWidth = Math.max(0.7, 0.006 * R);
    ctx.beginPath();
    for (var j = 0; j < 140; j++) {
      x = x0 + R * 0.1 + (j * 0.618034 % 1) * (x1 - x0 - R * 0.2);
      var k2 = Math.abs(x - L.X0) / (1.6 * R), y2 = gy - 0.05 * R * (1 - k2 * k2) + moundN(x / (R * 0.12), 1) * 0.012 * R;
      var hh = (0.012 + 0.045 * Math.pow(Math.abs(moundN(x / (R * 0.03), 4)), 1.5)) * R, sw = Math.sin(t * 1.3 + x * 0.05) * 0.006 * R;
      ctx.moveTo(x, y2 + 1.5); ctx.lineTo(x + sw + moundN(x * 0.7, 7) * 0.02 * R, y2 - hh);
    }
    ctx.stroke();
    /* ランプの光が地面にも */
    if (st.lamp > 0.01) {
      var X = LX(Math.sin(DOOR) * 0.95), Y = gy - 0.02 * R;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.translate(X, Y); ctx.scale(1, 0.3);
      var gg = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.7 * R);
      gg.addColorStop(0, 'rgba(255,170,90,' + (0.22 * st.lamp).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,150,70,0)');
      ctx.fillStyle = gg; ctx.fillRect(-0.7 * R, -0.7 * R, 1.4 * R, 1.4 * R);
      ctx.restore();
    }
  }

  /* ---------- ほかのモジュールから使う ---------- */
  /* 望遠鏡が土星を向くための、ドームの向きと筒の高さ（寄りの構図で、筒の線が土星の点へ向かう） */
  D.aim = function () {
    var gm = -18 * U.D2R, A = 52 * U.D2R;
    D.aimGamma = gm; D.aimAlt = A;
    var k = cam.k; cam.set(1);
    var px = cam.tx(L.X0, 1), py = cam.ty(L.Y0 - 0.1 * CA * L.rW, 1);
    cam.set(k);
    var dx = Math.cos(A) * Math.sin(gm), dy = Math.sin(A) * CA - Math.cos(A) * Math.cos(gm) * SA;
    L.satY = V.H * (L.land ? 0.1 : 0.15);
    L.satX = px + dx / dy * (py - L.satY);
  };
  /* ドームの輪郭（引きの層1の座標）：u=0 左のすそ → 1 右のすそ */
  D.outline = function (u, rad) {
    var a = Math.PI * (1 - u); rad = rad || 1.04;
    return { x: L.X0 + Math.cos(a) * rad * L.rW, y: L.Y0 - Math.sin(a) * rad * L.rW };
  };
  /* 画面の点がドームのあたりか（大きめにとる） */
  D.near = function (sx, sy, k) {
    var q = cam.inv(sx, sy, 1), dx = (q.x - L.X0) / L.rW, dy = (q.y - (L.Y0 - 0.25 * L.rW)) / L.rW;
    return Math.sqrt(dx * dx + dy * dy * 0.8) < (k || 1.75);
  };
  D._region = function (a, b, c, d, e, f) { return region(a, b, c, d, e, f); };

  /* 望遠鏡の根もと（画面の座標、いまのカメラで） */
  D.base = function () { return { x: cam.tx(L.X0, 1), y: cam.ty(L.Y0 - 0.1 * CA * L.rW, 1) }; };
  /* 画面の点 (sx,sy) へ筒を向けるための、ドームの向き gm と筒の高さ A（画面の上で、筒の線がその点へ向かう） */
  function screenAng(gm, A, down) {
    var dx = Math.cos(A) * Math.sin(gm), dy = Math.sin(A) * CA - Math.cos(A) * Math.cos(gm) * SA;
    return down ? Math.atan2(dx, -dy) : Math.atan2(dx, dy);
  }
  D.solveAim = function (sx, sy) {
    var b = D.base(), vx = sx - b.x, vy = b.y - sy;
    var th = Math.atan2(vx, vy), ath = Math.abs(th) / U.D2R, A, down = false, goal = th;
    if (ath <= 100) A = Math.max(-9, (90 - ath) * 0.8) * U.D2R;
    else { A = (-12 - (ath - 100) / 80 * 6) * U.D2R; down = true; goal = Math.atan2(vx, -vy); }
    var lo = -80 * U.D2R, hi = 80 * U.D2R;
    for (var i = 0; i < 26; i++) {
      var m = (lo + hi) / 2;
      if (screenAng(m, A, down) < goal) lo = m; else hi = m;
    }
    return { gm: (lo + hi) / 2, alt: A };
  };
  /* シャッターの開きぐあいで、筒が動ける高さの範囲 */
  D.altLimits = function () {
    var b = st.beta;
    return { lo: b > 12 * U.D2R ? -22 * U.D2R : -0.02, hi: b > 16 * U.D2R ? b - 14 * U.D2R : 0.03 };
  };
  /* 層1の座標：スリットの開いたふち（ほこり・湯気の出る所）、ランプ、ドア、筒の先 */
  D.slitTop = function () {
    var b = Math.max(0.25, st.beta);
    slitP(0, b, 1.0, P1);
    return { x: LX(P1.x), y: L.Y0 - D.sy(P1.y, P1.z) * L.rW };
  };
  D.lampPos = function () { var ph = DOOR; return { x: LX(Math.sin(ph) * 0.975), y: LY(-0.33, -Math.cos(ph) * 0.975) }; };
  D.doorPos = function () { var ph = DOOR; return { x: LX(Math.sin(ph) * 0.955), y: LY(-0.72, -Math.cos(ph) * 0.955), w: DOORW * 0.955 * L.rW, h: 0.32 * L.rW }; };
  D.tubeTip = function () { return { x: D.scope.tx, y: D.scope.ty }; };
  D.redraw = function () { for (var k = 0; k < keys.length; k++) keys[k].done = false; };
})(window);
