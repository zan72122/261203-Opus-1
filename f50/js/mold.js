/* 製氷 — 型（ステンレスのわく）・水面・凍っていく氷の面・クレーンのつり具 */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U, V = SEI.view, cam = SEI.cam, Wd = SEI.world, S = SEI.scene;
  var M = SEI.mold = {};
  var B = Wd.block, SH = Wd.shell, WY = B.y1;
  var noise = U.makeNoise(301), noiseB = U.makeNoise(77);
  var tmp = [0, 0, 0];

  /* ---------- 凍った面の模様（真上から見た絵） ---------- */
  function makeIceTex() {
    var ppm = 640, w = Math.round((B.x1 - B.x0) * ppm), h = Math.round((B.z1 - B.z0) * ppm);
    var cv = U.canvas(w, h), c = cv.getContext('2d'), id = c.createImageData(w, h), d = id.data;
    var r = U.rng(41), i, j;
    /* 結晶の粒（ボロノイ）の種：ゆらした格子 */
    var GX = 16, GZ = 10, seeds = [];
    for (j = 0; j < GZ; j++) for (i = 0; i < GX; i++) seeds.push([(i + 0.15 + r() * 0.7) / GX, (j + 0.15 + r() * 0.7) / GZ, r()]);
    var hxF = (B.x1 - B.x0) * 0.5, hzF = (B.z1 - B.z0) * 0.5, ridge = hxF - hzF;
    for (j = 0; j < h; j++) {
      var vz = (j + 0.5) / h, z = B.z1 - vz * (B.z1 - B.z0);
      for (i = 0; i < w; i++) {
        var ux = (i + 0.5) / w, x = B.x0 + ux * (B.x1 - B.x0);
        /* ボロノイ：近い2つの種 */
        var gi = Math.floor(ux * GX), gj = Math.floor(vz * GZ), d1 = 9, d2 = 9, tint = 0;
        for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
          var si = gi + a, sj = gj + b;
          if (si < 0 || sj < 0 || si >= GX || sj >= GZ) continue;
          var sd = seeds[sj * GX + si], ex = (sd[0] - ux) * GX * 1.6, ez = (sd[1] - vz) * GZ;
          var dd = Math.sqrt(ex * ex + ez * ez);
          if (dd < d1) { d2 = d1; d1 = dd; tint = sd[2]; } else if (dd < d2) d2 = dd;
        }
        var grain = U.sstep(0.07, 0.0, d2 - d1);
        var dX = Math.min(x - B.x0, B.x1 - x), dZ = Math.min(z - B.z0, B.z1 - z), dw = Math.min(dX, dZ);
        /* 屋根のすじ：四すみから斜めに、まんなかで1本に */
        var seam = Math.exp(-Math.abs(dX - dZ) / 0.005) * (dX < hzF + 0.01 ? 1 : 0);
        seam = Math.max(seam, Math.exp(-Math.abs(z) / 0.004) * (Math.abs(x) < ridge ? 1 : 0));
        var n = noise.fbm(x * 9, z * 9, 3);
        var cr = 0.66 + n * 0.05 + tint * 0.04, cg = 0.77 + n * 0.04 + tint * 0.03, cb = 0.84 + n * 0.03 + tint * 0.02;
        /* かべぎわ（最初に凍ったところ）は少し白い */
        var wall = Math.exp(-dw / 0.035) * 0.16;
        var wh = U.sat(grain * 0.22 + seam * 0.45 + wall);
        cr += (0.97 - cr) * wh; cg += (0.99 - cg) * wh; cb += (1.0 - cb) * wh;
        var k = (j * w + i) * 4;
        d[k] = cr * 255; d[k + 1] = cg * 255; d[k + 2] = cb * 255; d[k + 3] = 255;
      }
    }
    c.putImageData(id, 0, 0);
    /* 羽のような結晶（かべから内側へ） */
    c.lineCap = 'round';
    function feather(px, pz, dx, dz, len, alpha) {
      var X = function (xx) { return (xx - B.x0) * ppm; }, Z = function (zz) { return (B.z1 - zz) * ppm; };
      c.strokeStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')';
      c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(X(px), Z(pz)); c.lineTo(X(px + dx * len), Z(pz + dz * len)); c.stroke();
      c.lineWidth = 0.8;
      c.strokeStyle = 'rgba(255,255,255,' + (alpha * 0.7).toFixed(3) + ')';
      c.beginPath();
      for (var s = 0.012; s < len; s += 0.011) {
        var bx = px + dx * s, bz = pz + dz * s, bl = (len - s) * 0.32;
        var c1 = Math.cos(1.05), s1 = Math.sin(1.05);
        c.moveTo(X(bx), Z(bz)); c.lineTo(X(bx + (dx * c1 - dz * s1) * bl), Z(bz + (dx * s1 + dz * c1) * bl));
        c.moveTo(X(bx), Z(bz)); c.lineTo(X(bx + (dx * c1 + dz * s1) * bl), Z(bz + (-dx * s1 + dz * c1) * bl));
      }
      c.stroke();
    }
    for (i = 0; i < 150; i++) {
      var side = Math.floor(r() * 4), tt = r(), ang = (r() - 0.5) * 0.9, len = 0.03 + r() * r() * 0.16, px, pz, nx, nz;
      if (side === 0) { px = B.x0; pz = B.z0 + tt * (B.z1 - B.z0); nx = 1; nz = 0; }
      else if (side === 1) { px = B.x1; pz = B.z0 + tt * (B.z1 - B.z0); nx = -1; nz = 0; }
      else if (side === 2) { pz = B.z0; px = B.x0 + tt * (B.x1 - B.x0); nx = 0; nz = 1; }
      else { pz = B.z1; px = B.x0 + tt * (B.x1 - B.x0); nx = 0; nz = -1; }
      var ca = Math.cos(ang), sa = Math.sin(ang);
      feather(px, pz, nx * ca - nz * sa, nx * sa + nz * ca, len, 0.18 + r() * 0.25);
    }
    /* 小さな気泡（まんなかのすじのあたりに多い） */
    for (i = 0; i < 700; i++) {
      var bx = B.x0 + r() * (B.x1 - B.x0), bz = (r() - 0.5) * (r() < 0.6 ? 0.08 : 0.7);
      c.fillStyle = 'rgba(255,255,255,' + (0.15 + r() * 0.4).toFixed(2) + ')';
      c.beginPath(); c.arc((bx - B.x0) * ppm, (B.z1 - bz) * ppm, 0.4 + r() * 1.3, 0, U.TAU); c.fill();
    }
    M.iceTex = cv;
  }

  /* さざ波の模様（くりかえしタイル）：高さの地図の傾きで明るい面と暗い面 */
  function makeRipple() {
    var n = 256, cv = U.canvas(n, n), c = cv.getContext('2d'), id = c.createImageData(n, n), d = id.data;
    var nz = U.makeNoise(12), H = new Float32Array(n * n), i, j;
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      /* くりかえすように、円周上でノイズをとる */
      var a = i / n * U.TAU, b = j / n * U.TAU;
      H[j * n + i] = nz.fbm(Math.cos(a) * 1.3 + 5 + Math.cos(b) * 0.4, Math.sin(a) * 1.3 + Math.sin(b) * 2.6, 3) + 0.35 * nz(Math.cos(b) * 2.6 + 9, Math.sin(a) * 1.3 + Math.sin(b) * 2.6);
    }
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      var hx = H[j * n + ((i + 1) % n)] - H[j * n + ((i + n - 1) % n)];
      var hy = H[((j + 1) % n) * n + i] - H[((j + n - 1) % n) * n + i];
      var s = (hx * 0.6 - hy * 0.8) * 26;
      var k = (j * n + i) * 4;
      if (s > 0) { d[k] = 225; d[k + 1] = 238; d[k + 2] = 248; d[k + 3] = Math.min(1, Math.pow(s, 1.6)) * 120; }
      else { d[k] = 6; d[k + 1] = 14; d[k + 2] = 22; d[k + 3] = Math.min(1, -s) * 60; }
    }
    c.putImageData(id, 0, 0);
    M.rippleTile = cv;
  }

  /* 先に伸びる針のような結晶 */
  var needles = [];
  function makeNeedles() {
    var r = U.rng(9);
    for (var i = 0; i < 130; i++) {
      needles.push({ th: r() * U.TAU, qb: 0.01 + Math.pow(r(), 1.15) * 0.86, len: 0.035 + r() * r() * 0.12, ang: (r() - 0.5) * 0.9, nb: 2 + Math.floor(r() * 4), s: null });
    }
  }

  M.init = function () {
    makeIceTex();
    makeRipple();
    makeNeedles();
  };

  /* ---------- 画面の大きさが変わったとき ---------- */
  M.resize = function () { M.bakeIce(B.y1); M.ripPat = null; };
  /* 凍った面の絵を、画面の遠近に合わせて焼きこむ（水の高さが変わったら焼きなおす） */
  M.bakeIce = function (wy) {
    WY = wy;
    var pts = V.proj([[B.x0, WY, B.z0], [B.x1, WY, B.z0], [B.x1, WY, B.z1], [B.x0, WY, B.z1]]);
    var mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9, d = V.dpr;
    for (var i = 0; i < 4; i++) { mnx = Math.min(mnx, pts[i][0]); mxx = Math.max(mxx, pts[i][0]); mny = Math.min(mny, pts[i][1]); mxy = Math.max(mxy, pts[i][1]); }
    var dx0 = Math.floor(mnx * d) - 2, dy0 = Math.floor(mny * d) - 2, dw = Math.ceil(mxx * d) + 2 - dx0, dh = Math.ceil(mxy * d) + 2 - dy0;
    var cv = U.canvas(dw, dh), c = cv.getContext('2d');
    V.drawPlaneTex(c, M.iceTex, WY, B.x0, B.z0, B.x1, B.z1, dy0 / d, (dy0 + dh) / d, dx0 / d, (dx0 + dw) / d, 1.5, d, dx0 / d, dy0 / d);
    M.iceScr = cv; M.iceAt = [dx0, dy0]; M.iceY = wy;
    M.surfA = V.localAffine([0, WY, 0], [1, 0, 0], [0, 0, 1]);
  };
  var bakeAt = -9;
  function syncLevel(G) {
    WY = B.y1;
    if (Math.abs(WY - M.iceY) > 0.004 && G.t - bakeAt > 0.3) { bakeAt = G.t; M.bakeIce(WY); }
    M.surfA = V.localAffine([0, WY, 0], [1, 0, 0], [0, 0, 1]);
  }
  M.syncLevel = syncLevel;

  /* ---------- 開いている水面の形（uv = 世界の x, z） ---------- */
  var HX = (B.x1 - B.x0) * 0.5, HZ = (B.z1 - B.z0) * 0.5;
  function openShape(q, t) {
    var d = q * HZ;
    var hx = HX - d, hz = Math.max(0, HZ - d);
    var k = U.sstep(0.78, 1.0, q);
    hx = hx * (1 - k) + 0.0 * k; hz = hz * (1 - k * 0.4);
    var n = 2 + 30 * Math.pow(1 - q, 3);
    return { hx: Math.max(0, hx), hz: Math.max(0, hz), n: n, d: d };
  }
  M.openShape = openShape;
  function openPoint(sh, th, t, out) {
    var c = Math.cos(th), s = Math.sin(th), e = 2 / sh.n;
    var px = (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e) * sh.hx, pz = (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), e) * sh.hz;
    /* ふちのでこぼこ（ゆっくり動く）。凍りはじめるまでは、かべまでぴったり */
    var amp = Math.min(1, sh.d / 0.03);
    var w = 1 - amp * (0.09 * (0.5 + 0.5 * noise(th * 2.3 + 3, t * 0.05)) + 0.05 * (0.5 + 0.5 * noiseB(th * 7.1, 2 + t * 0.08)));
    px *= w; pz *= w;
    out[0] = px; out[1] = pz;
    return out;
  }
  var NP = 150, polyUV = new Float32Array(NP * 2), polyS = new Float32Array(NP * 2);
  function buildOpen(q, t) {
    var sh = openShape(q, t), o = [0, 0];
    for (var i = 0; i < NP; i++) {
      openPoint(sh, i / NP * U.TAU, t, o);
      polyUV[i * 2] = o[0]; polyUV[i * 2 + 1] = o[1];
      cam.p(o[0], WY, o[1], tmp);
      polyS[i * 2] = tmp[0]; polyS[i * 2 + 1] = tmp[1];
    }
    return sh;
  }
  function pathOpen(c, ccw) {
    c.moveTo(polyS[0], polyS[1]);
    if (!ccw) { for (var i = 1; i < NP; i++) c.lineTo(polyS[i * 2], polyS[i * 2 + 1]); }
    else { for (var j = NP - 1; j > 0; j--) c.lineTo(polyS[j * 2], polyS[j * 2 + 1]); }
    c.closePath();
  }
  function pathRect(c, x0, z0, x1, z1, y) {
    var a = cam.p(x0, y, z0, [0, 0, 0]), b = cam.p(x1, y, z0, [0, 0, 0]), cc = cam.p(x1, y, z1, [0, 0, 0]), dd = cam.p(x0, y, z1, [0, 0, 0]);
    c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(cc[0], cc[1]); c.lineTo(dd[0], dd[1]); c.closePath();
  }

  /* ---------- 型の内側のかべ（水面より上・奥と右） ---------- */
  M.drawInner = function (c, G) {
    syncLevel(G);
    var L = G.liftY, y0 = Math.max(WY, SH.y0 + L), y1 = SH.y1 + L;
    if (L > 0.001) y0 = SH.y0 + L;
    var fr = G.frost;
    /* 奥 */
    V.path(c, [[B.x0, y0, B.z1], [B.x1, y0, B.z1], [B.x1, y1, B.z1], [B.x0, y1, B.z1]]);
    var t = cam.p(0, y1, B.z1, [0, 0, 0]), b = cam.p(0, y0, B.z1, [0, 0, 0]);
    var gr = c.createLinearGradient(0, t[1], 0, b[1] + 0.01);
    gr.addColorStop(0, U.css(U.mix3([0.5, 0.56, 0.61], [0.86, 0.9, 0.93], fr * 0.8)));
    gr.addColorStop(1, U.css(U.mix3([0.3, 0.35, 0.4], [0.7, 0.76, 0.8], fr * 0.8)));
    c.fillStyle = gr; c.fill();
    /* 右 */
    V.path(c, [[B.x1, y0, B.z0], [B.x1, y0, B.z1], [B.x1, y1, B.z1], [B.x1, y1, B.z0]]);
    c.fillStyle = U.css(U.mix3([0.42, 0.47, 0.52], [0.8, 0.85, 0.89], fr * 0.8)); c.fill();
    if (fr > 0.02) {
      c.save();
      c.beginPath();
      var P1 = V.proj([[B.x0, y0, B.z1], [B.x1, y0, B.z1], [B.x1, y1, B.z1], [B.x0, y1, B.z1]]);
      var P2 = V.proj([[B.x1, y0, B.z0], [B.x1, y0, B.z1], [B.x1, y1, B.z1], [B.x1, y1, B.z0]]);
      c.moveTo(P1[0][0], P1[0][1]); for (var i = 1; i < 4; i++) c.lineTo(P1[i][0], P1[i][1]); c.closePath();
      c.moveTo(P2[0][0], P2[0][1]); for (i = 1; i < 4; i++) c.lineTo(P2[i][0], P2[i][1]); c.closePath();
      c.clip();
      c.globalAlpha = 0.8 * fr; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
      c.restore();
    }
  };

  /* ---------- 水面と凍った面 ---------- */
  /* 形 q の開いた水面のふちを、その場でパスにする */
  function pathShapeQ(c, qq, t, ccw) {
    var sh = openShape(qq, t), o = [0, 0], i, first = true;
    for (var k = 0; k < NP; k++) {
      i = ccw ? (NP - k) % NP : k;
      openPoint(sh, i / NP * U.TAU, t, o);
      cam.p(o[0], WY, o[1], tmp);
      if (first) { c.moveTo(tmp[0], tmp[1]); first = false; } else c.lineTo(tmp[0], tmp[1]);
    }
    c.closePath();
    return sh;
  }
  var dispCol = [1, 1, 1], dispConc = 0;
  M.drawSurface = function (c, G, t) {
    syncLevel(G);
    var hollow = G.hollowP > 0 && !G.tubWater;
    var q = hollow ? G.hollowP : G.P, d = V.dpr;
    var sh = buildOpen(q, t);
    var open = sh.hx > 0.002 && sh.hz > 0.001 && q < 0.999;
    var sun = G.sun;
    var empty = G.level < Wd.BOT + 0.012 && !hollow;
    /* 色水：入れた色が、ゆっくり広がって全体にまざる */
    dispConc = U.approach(dispConc, G.wconc, 1.2, 1 / 60);
    for (var ci = 0; ci < 3; ci++) dispCol[ci] = U.approach(dispCol[ci], G.wcol[ci], 2, 1 / 60);
    c.save();
    /* 水（開いているところ） */
    if (open && (empty || hollow)) {
      /* からっぽ：底の板が見える（凍ると白い霜） */
      c.save();
      c.beginPath(); if (hollow) pathOpen(c, false); else pathRect(c, B.x0, B.z0, B.x1, B.z1, WY); c.clip();
      var f0 = cam.p(0, Wd.BOT, B.z1, [0, 0, 0]), n0 = cam.p(0, Wd.BOT, B.z0, [0, 0, 0]);
      var gb = c.createLinearGradient(0, f0[1], 0, n0[1]);
      gb.addColorStop(0, hollow ? '#6f8ea3' : '#59646e'); gb.addColorStop(1, hollow ? '#3d5566' : '#3e4852');
      c.fillStyle = gb; c.fillRect(0, f0[1] - 300, V.W, n0[1] - f0[1] + 600);
      c.globalAlpha = 0.2; c.fillStyle = S.pattern(c, 'brush'); c.fillRect(0, 0, V.W, V.H);
      if (G.P > 0.01 && !hollow) {
        c.globalAlpha = Math.min(1, G.P * 1.2) * 0.9; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
        c.globalAlpha = G.P * 0.3; c.fillStyle = '#eef5fa'; c.fillRect(0, 0, V.W, V.H);
      }
      c.restore();
    } else if (open) {
      c.save();
      c.beginPath(); pathRect(c, B.x0, B.z0, B.x1, B.z1, WY); c.clip();
      var far = cam.p(0, WY, B.z1, [0, 0, 0]), near = cam.p(0, WY, B.z0, [0, 0, 0]);
      var gr = c.createLinearGradient(0, far[1], 0, near[1]);
      gr.addColorStop(0, '#4f6470'); gr.addColorStop(0.3, '#2f414c'); gr.addColorStop(1, '#16222a');
      c.fillStyle = gr; c.fillRect(0, far[1] - 4, V.W, near[1] - far[1] + 8);
      /* 浅いと底が透けて見える */
      var shallow = U.sat(1 - (G.level - Wd.BOT) / 0.25);
      if (shallow > 0.01) { c.globalAlpha = shallow * 0.55; c.fillStyle = '#7f8c96'; c.fillRect(0, far[1] - 4, V.W, near[1] - far[1] + 8); c.globalAlpha = 1; }
      /* 色水 */
      if (dispConc > 0.01) {
        c.fillStyle = U.css(U.mix3(dispCol, [0.05, 0.06, 0.08], 0.28 - 0.18 * shallow), 0.22 + 0.62 * dispConc);
        c.fillRect(0, far[1] - 4, V.W, near[1] - far[1] + 8);
      }
      /* 入れたばかりの色が、ふわっと広がる */
      for (var bi = 0; bi < G.blobs.length; bi++) {
        var bl = G.blobs[bi], u = bl.t / 3, br = 0.05 + 0.42 * U.easeOut(u);
        var bp = cam.p(bl.x, WY, bl.z, [0, 0, 0]), bs = cam.f / bp[2] * br;
        var col = G.DYES[bl.k];
        var rg0 = c.createRadialGradient(bp[0], bp[1], 0, bp[0], bp[1], bs);
        rg0.addColorStop(0, U.css(col, 0.75 * (1 - u))); rg0.addColorStop(0.6, U.css(col, 0.35 * (1 - u))); rg0.addColorStop(1, U.css(col, 0));
        c.save(); c.translate(bp[0], bp[1]); c.scale(1, 0.55); c.translate(-bp[0], -bp[1]);
        c.fillStyle = rg0; c.fillRect(bp[0] - bs, bp[1] - bs, bs * 2, bs * 2);
        c.restore();
      }
      /* さざ波（2枚を別の向きに流す） */
      if (!M.ripPat) M.ripPat = c.createPattern(M.rippleTile, 'repeat');
      var calm = 1 - 0.6 * G.tube;
      var A = M.surfA, sc = 0.55 / 256;
      for (var L = 0; L < 2; L++) {
        c.save();
        c.setTransform(d * A[0] * sc, d * A[1] * sc, d * A[2] * sc * (L ? 1.3 : 1), d * A[3] * sc * (L ? 1.3 : 1), d * A[4], d * A[5]);
        var ox = (L ? -t * 9 : t * 14) % 256, oz = (L ? t * 11 : -t * 6) % 256;
        c.translate(ox, oz);
        c.globalAlpha = (L ? 0.22 : 0.3) * calm;
        c.fillStyle = M.ripPat; c.fillRect(-ox - 700, -oz - 500, 1400, 1000);
        c.restore();
      }
      /* 雪がまじった水（しゃりしゃり） */
      if (G.snowIn > 0.01) {
        c.globalAlpha = Math.min(0.85, G.snowIn * 1.3); c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
        c.globalAlpha = G.snowIn * 0.35; c.fillStyle = '#e8f0f5'; c.fillRect(0, 0, V.W, V.H);
        c.globalAlpha = 1;
      }
      /* 泡立て管：まんなかで泡がわきあがる */
      if (G.tube < 1 && G.level > Wd.BOT + 0.05) {
        var on = 1 - G.tube;
        c.save();
        V.setLocal(c, M.surfA);
        for (var k = 0; k < 4; k++) {
          var uu = ((t * 0.7 + k / 4) % 1), rr = 0.02 + uu * 0.16;
          c.strokeStyle = 'rgba(220,235,245,' + (0.3 * (1 - uu) * on).toFixed(3) + ')';
          c.lineWidth = 0.004;
          c.beginPath(); c.arc(0, 0, rr, 0, U.TAU); c.stroke();
        }
        var rnd = U.rng(Math.floor(t * 12));
        for (k = 0; k < 18; k++) {
          var a = rnd() * U.TAU, dd = Math.sqrt(rnd()) * 0.05, br2 = 0.002 + rnd() * 0.006;
          c.fillStyle = 'rgba(235,245,250,' + ((0.35 + rnd() * 0.5) * on).toFixed(3) + ')';
          c.beginPath(); c.arc(Math.cos(a) * dd, Math.sin(a) * dd, br2, 0, U.TAU); c.fill();
        }
        c.restore();
      }
      /* 窓の光の映りこみ（右奥） */
      var gl = cam.p(0.34, WY, 0.16, [0, 0, 0]);
      var rg = c.createRadialGradient(gl[0], gl[1], 0, gl[0], gl[1], 70);
      rg.addColorStop(0, 'rgba(255,250,235,' + (0.28 * sun).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,250,235,0)');
      c.fillStyle = rg; c.fillRect(gl[0] - 70, gl[1] - 70, 140, 140);
      c.restore();
    }
    /* 氷（まわりから） */
    if (q > 0.001 && !(empty && !hollow)) {
      c.save();
      c.beginPath();
      pathRect(c, B.x0, B.z0, B.x1, B.z1, WY);
      if (open) pathOpen(c, true);
      c.clip('evenodd');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 0.97;
      c.drawImage(M.iceScr, M.iceAt[0], M.iceAt[1]);
      c.setTransform(d, 0, 0, d, 0, 0);
      /* 凍った色：前線が通ったときの水の色が、輪になって残る */
      drawRings(c, G, t, q);
      /* 雪の帽子・シロップのしみ */
      if (G.snowCap > 0.01) {
        c.globalAlpha = Math.min(1, G.snowCap * 1.2) * 0.9; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
        c.globalAlpha = G.snowCap * 0.75; c.fillStyle = '#f4f8fb'; c.fillRect(0, 0, V.W, V.H);
        c.globalAlpha = 1;
      }
      drawStains(c, G, WY, 0);
      /* 日の光で少し明るく */
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.12 * sun;
      c.fillStyle = '#fff4dc'; c.fillRect(0, 0, V.W, V.H);
      c.restore();
      /* 凍るふち：白い帯 */
      if (open) {
        c.save();
        c.beginPath(); pathOpen(c, false);
        c.strokeStyle = 'rgba(235,245,252,0.18)'; c.lineWidth = 7; c.stroke();
        c.strokeStyle = 'rgba(245,250,255,0.7)'; c.lineWidth = 1.4; c.stroke();
        c.restore();
      }
    }
    /* 針の結晶 */
    if (q > 0.005 && q < 0.999 && !empty && !hollow) drawNeedles(c, q, t);
    /* 内側のかべの影（日は右上から） */
    var sx = -Wd.sun[0] / -Wd.sun[1] * (SH.y1 - WY), sz = -Wd.sun[2] / -Wd.sun[1] * (SH.y1 - WY);
    c.fillStyle = 'rgba(15,25,35,' + (0.35 * sun).toFixed(3) + ')';
    V.path(c, [[B.x1, WY, B.z0], [B.x1 - sx, WY, B.z0 - sz], [B.x1 - sx, WY, B.z1 - sz], [B.x1, WY, B.z1]]); c.fill();
    c.restore();
  };

  /* 凍った氷の色の輪（形 q までの範囲）。block.js からも使う */
  function drawRings(c, G, t, qMax, solid) {
    var bins = G.bins, NB = bins.length, i = 0;
    c.save();
    /* solid：できた氷の上の面。下の色に重ねず、輪ごとの色をそのまま見せる */
    c.globalCompositeOperation = solid ? 'source-over' : 'multiply';
    if (solid) c.globalAlpha = 0.62;
    while (i < NB) {
      var b = bins[i];
      if (!b || i / NB >= qMax) { i++; continue; }
      var j = i + 1;
      while (j < NB && bins[j] && Math.abs(bins[j].c[0] - b.c[0]) + Math.abs(bins[j].c[1] - b.c[1]) + Math.abs(bins[j].c[2] - b.c[2]) < 0.08 && Math.abs(bins[j].a - b.a) < 0.15) j++;
      var qa = i / NB, qb = Math.min(qMax, j / NB);
      c.beginPath();
      pathShapeQ(c, Math.max(0, qa - 0.002), t, false);
      if (qb < 0.999) pathShapeQ(c, qb, t, true);
      c.fillStyle = U.css(U.mix3([1, 1, 1], b.c, 0.35 + 0.6 * b.a));
      c.fill('evenodd');
      i = j;
    }
    c.restore();
  }
  M.drawRings = drawRings;
  M.pathShapeQ = pathShapeQ;
  M.setWY = function (y) { WY = y; };

  /* シロップのしみ（凍った上の面）。off：横へずらす量 */
  function drawStains(c, G, y, off) {
    var st = G.stains;
    if (!st.length) return;
    c.save();
    for (var i = 0; i < st.length; i++) {
      var s = st[i], g0 = U.easeOut(U.sat(s.t / 0.6));
      var m = V.localAffine([s.x + off, y + 0.001, s.z], [1, 0, 0], [0, 0, 1]);
      V.setLocal(c, m);
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = U.css(U.mix3([1, 1, 1], s.c, 0.85));
      c.beginPath(); c.ellipse(0, 0, s.r * g0, s.r * 0.75 * g0, 0.4, 0, U.TAU); c.fill();
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.beginPath(); c.ellipse(-s.r * 0.3, s.r * 0.2, s.r * 0.25 * g0, s.r * 0.1 * g0, 0.4, 0, U.TAU); c.fill();
    }
    c.restore();
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  }
  M.drawStains = drawStains;

  function drawNeedles(c, q, t) {
    var sh, o = [0, 0], i, P0 = [0, 0, 0], P1 = [0, 0, 0];
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(240,248,255,0.85)'; c.lineWidth = 1.2;
    var paths = [[], []];
    for (i = 0; i < needles.length; i++) {
      var N = needles[i];
      if (q < N.qb) continue;
      if (!N.s) {
        sh = openShape(N.qb, t);
        openPoint(sh, N.th, t, o);
        var nx, nz;
        if (Math.abs(o[0]) / (sh.hx + 1e-4) > Math.abs(o[1]) / (sh.hz + 1e-4)) { nx = o[0] > 0 ? -1 : 1; nz = 0; } else { nx = 0; nz = o[1] > 0 ? -1 : 1; }
        var ca = Math.cos(N.ang), sa = Math.sin(N.ang);
        N.s = [o[0], o[1]]; N.dir = [nx * ca - nz * sa, nx * sa + nz * ca];
        var tx = o[0] + N.dir[0] * N.len, tz = o[1] + N.dir[1] * N.len;
        N.tipD = Math.min(HX - Math.abs(tx), HZ - Math.abs(tz));
      }
      var grow = U.sat((q - N.qb) / 0.035);
      var dNow = q * HZ;
      var fade = 1 - U.sstep(N.tipD - 0.01, N.tipD + 0.025, dNow);
      if (fade <= 0.01) continue;
      var L = N.len * U.easeOut(grow);
      var sx = N.s[0], sz = N.s[1], dx = N.dir[0], dz = N.dir[1];
      var path = paths[fade > 0.5 ? 0 : 1];
      cam.p(sx, WY, sz, P0); cam.p(sx + dx * L, WY, sz + dz * L, P1);
      path.push(P0[0], P0[1], P1[0], P1[1]);
      for (var k = 1; k <= N.nb; k++) {
        var s = L * k / (N.nb + 1), bl = (L - s) * 0.45;
        var bx = sx + dx * s, bz = sz + dz * s;
        cam.p(bx, WY, bz, P0);
        cam.p(bx + (dx * 0.5 - dz * 0.866) * bl, WY, bz + (dx * 0.866 + dz * 0.5) * bl, P1);
        path.push(P0[0], P0[1], P1[0], P1[1]);
        cam.p(bx + (dx * 0.5 + dz * 0.866) * bl, WY, bz + (-dx * 0.866 + dz * 0.5) * bl, P1);
        path.push(P0[0], P0[1], P1[0], P1[1]);
      }
    }
    for (var pi = 0; pi < 2; pi++) {
      var a = paths[pi];
      if (!a.length) continue;
      c.globalAlpha = pi ? 0.35 : 0.8;
      c.beginPath();
      for (i = 0; i < a.length; i += 4) { c.moveTo(a[i], a[i + 1]); c.lineTo(a[i + 2], a[i + 3]); }
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /* ---------- わくの外側（前と左の面・上のふち・補強の帯・霜） ---------- */
  M.drawShell = function (c, G, t) {
    var L = G.liftY, y0 = SH.y0 + L, y1 = SH.y1 + L, fr = G.frost;
    var x0 = SH.x0, x1 = SH.x1, z0 = SH.z0, z1 = SH.z1;
    if (cam.p(0, y0, z0, tmp)[1] < -20) return;
    var top = cam.p(0, y1, z0, [0, 0, 0]), bot = cam.p(0, y0, z0, [0, 0, 0]);
    /* 前の面：上は明るい壁、下は暗い床を映す */
    V.path(c, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]);
    var gr = c.createLinearGradient(0, top[1], 0, bot[1]);
    gr.addColorStop(0, '#94a2ad'); gr.addColorStop(0.3, '#7f8d99'); gr.addColorStop(0.62, '#6a7783');
    gr.addColorStop(1, '#55616c');
    c.fillStyle = gr; c.fill();
    c.save(); c.clip();
    c.globalAlpha = 0.18; c.fillStyle = S.pattern(c, 'brush'); c.fillRect(0, 0, V.W, V.H);
    /* 映りこみ：ぼんやりした明るいたての帯 */
    var fl = cam.p(x0 + 0.35, y0, z0, [0, 0, 0]), fr2 = cam.p(x0 + 0.75, y0, z0, [0, 0, 0]);
    var hg = c.createLinearGradient(fl[0], 0, fr2[0], 0);
    hg.addColorStop(0, 'rgba(220,232,240,0)'); hg.addColorStop(0.5, 'rgba(220,232,240,0.12)'); hg.addColorStop(1, 'rgba(220,232,240,0)');
    c.globalAlpha = 1; c.fillStyle = hg; c.fillRect(0, 0, V.W, V.H);
    c.restore();
    /* 左の面（少し暗い） */
    V.path(c, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
    var lt = cam.p(x0, y1, 0, [0, 0, 0]), lb = cam.p(x0, y0, 0, [0, 0, 0]);
    gr = c.createLinearGradient(0, lt[1], 0, lb[1]);
    gr.addColorStop(0, '#6f7d89'); gr.addColorStop(1, '#45515b');
    c.fillStyle = gr; c.fill();
    /* 補強の帯 */
    var bands = [0.2, 0.46];
    for (var i = 0; i < bands.length; i++) {
      var yb = y0 + bands[i], e = 0.012;
      V.path(c, [[x0 - e, yb, z0 - e], [x1 + e, yb, z0 - e], [x1 + e, yb + 0.03, z0 - e], [x0 - e, yb + 0.03, z0 - e]]);
      c.fillStyle = 'rgba(120,134,146,1)'; c.fill();
      V.path(c, [[x0 - e, yb, z0 - e], [x0 - e, yb, z1 + e], [x0 - e, yb + 0.03, z1 + e], [x0 - e, yb + 0.03, z0 - e]]);
      c.fillStyle = 'rgba(92,104,116,1)'; c.fill();
      c.strokeStyle = 'rgba(225,232,238,0.7)'; c.lineWidth = 1;
      V.path(c, [[x0 - e, yb + 0.03, z1 + e], [x0 - e, yb + 0.03, z0 - e], [x1 + e, yb + 0.03, z0 - e]], false); c.stroke();
      c.strokeStyle = 'rgba(20,28,36,0.45)'; c.lineWidth = 1.2;
      V.path(c, [[x0 - e, yb - 0.002, z1 + e], [x0 - e, yb - 0.002, z0 - e], [x1 + e, yb - 0.002, z0 - e]], false); c.stroke();
    }
    /* 霜：下から上へのびる */
    if (fr > 0.01) {
      c.save();
      c.beginPath();
      var n = 40, hf = 0.03 + fr * 0.62, q = [0, 0, 0], k;
      cam.p(x1, y0, z0, q); c.moveTo(q[0], q[1]);
      for (k = n; k >= 0; k--) { var xx = x0 + (x1 - x0) * k / n; cam.p(xx, y0 + Math.min(SH.y1 - SH.y0, hf * (1 + 0.25 * noise(xx * 6, 1.7))), z0, q); c.lineTo(q[0], q[1]); }
      for (k = 0; k <= n * 0.6; k++) { var zz = z0 + (z1 - z0) * k / (n * 0.6); cam.p(x0, y0 + Math.min(SH.y1 - SH.y0, hf * (1 + 0.25 * noise(zz * 6, 4.1))), zz, q); c.lineTo(q[0], q[1]); }
      cam.p(x0, y0, z1, q); c.lineTo(q[0], q[1]);
      cam.p(x0, y0, z0, q); c.lineTo(q[0], q[1]);
      c.closePath();
      c.clip();
      c.globalAlpha = Math.min(1, fr * 1.3) * 0.85; c.fillStyle = S.pattern(c, 'frost'); c.fillRect(0, 0, V.W, V.H);
      c.globalAlpha = 0.22 * fr; c.fillStyle = '#e8f0f5'; c.fillRect(0, 0, V.W, V.H);
      c.restore();
    }
    /* 上のふち（厚み） */
    var tt = 0.035;
    c.fillStyle = U.css(U.mix3([0.72, 0.77, 0.81], [0.92, 0.95, 0.97], fr));
    V.path(c, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z0 + tt], [x0, y1, z0 + tt]]); c.fill();
    V.path(c, [[x0, y1, z0], [x0 + tt, y1, z0], [x0 + tt, y1, z1], [x0, y1, z1]]); c.fill();
    c.fillStyle = U.css(U.mix3([0.62, 0.67, 0.72], [0.86, 0.9, 0.93], fr));
    V.path(c, [[x0, y1, z1 - tt], [x1, y1, z1 - tt], [x1, y1, z1], [x0, y1, z1]]); c.fill();
    V.path(c, [[x1 - tt, y1, z0], [x1, y1, z0], [x1, y1, z1], [x1 - tt, y1, z1]]); c.fill();
    /* ふちの明るいすじ */
    c.strokeStyle = 'rgba(240,246,250,0.9)'; c.lineWidth = 1.2;
    V.path(c, [[x0, y1, z1], [x0, y1, z0], [x1, y1, z0]], false); c.stroke();
    c.strokeStyle = 'rgba(230,238,244,0.55)'; c.lineWidth = 1;
    V.path(c, [[x0, y1, z0], [x0, y0, z0]], false); c.stroke();
    /* つり金具（左） */
    lug(c, x0 - 0.012, y1 - 0.07, 0);
  };
  function lug(c, x, y, z) {
    var m = V.localAffine([x, y, z], [0, 0, 1], [0, -1, 0]);
    c.save(); V.setLocal(c, m);
    c.fillStyle = '#6d7a86'; c.fillRect(-0.05, -0.012, 0.1, 0.03);
    c.strokeStyle = '#7d8a95'; c.lineWidth = 0.016;
    c.beginPath(); c.arc(0, -0.04, 0.03, Math.PI * 0.95, Math.PI * 2.05); c.stroke();
    c.restore();
  }

  /* ---------- 持ち上げるとき、わくの下のふちから落ちるしずく ---------- */
  var drops = [], dropAcc = 0, rr = U.rng(5150);
  M.updateDrops = function (dt, G) {
    if (G.phase === 'lift' && G.liftY > 0.03 && G.liftY < 1.6) {
      dropAcc += dt * 26;
      while (dropAcc > 1) {
        dropAcc -= 1;
        var e = rr(), x, z;
        if (e < 0.65) { x = SH.x0 + rr() * (SH.x1 - SH.x0); z = SH.z0; } else { x = SH.x0; z = SH.z0 + rr() * (SH.z1 - SH.z0); }
        drops.push({ x: x, y: SH.y0 + G.liftY, z: z, vy: -rr() * 0.3, t: 0 });
      }
    }
    for (var i = drops.length - 1; i >= 0; i--) {
      var d = drops[i];
      d.vy -= 9.8 * dt; d.y += d.vy * dt; d.t += dt;
      if (d.y < Wd.base.y1 || d.t > 2) drops.splice(i, 1);
    }
  };
  M.drawDrops = function (c) {
    if (!drops.length) return;
    var a = [0, 0, 0], b = [0, 0, 0];
    c.strokeStyle = 'rgba(225,240,250,0.75)'; c.lineWidth = 1.2; c.lineCap = 'round';
    c.beginPath();
    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      cam.p(d.x, d.y, d.z, a); cam.p(d.x, d.y - Math.min(0.06, -d.vy * 0.02 + 0.008), d.z, b);
      c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
    }
    c.stroke();
  };

  /* ---------- クレーンのつり具（梁・くさり・泡立て管） ---------- */
  var SPY = 1.28;
  function chain(c, a, b, k) {
    var A = cam.p(a[0], a[1], a[2], [0, 0, 0]), Bp = cam.p(b[0], b[1], b[2], [0, 0, 0]);
    var dx = Bp[0] - A[0], dy = Bp[1] - A[1], len = Math.sqrt(dx * dx + dy * dy);
    var wl = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2]));
    var n = Math.max(2, Math.round(wl / 0.045)), ang = Math.atan2(dy, dx), step = len / n;
    var w = Math.max(1, step * 0.36);
    c.save();
    c.translate(A[0], A[1]); c.rotate(ang);
    c.lineWidth = Math.max(0.8, step * 0.16);
    for (var i = 0; i < n; i++) {
      var x = (i + 0.5) * step;
      if (i % 2 === 0) {
        c.strokeStyle = '#3d454d';
        c.beginPath(); c.ellipse(x, 0, step * 0.62, w, 0, 0, U.TAU); c.stroke();
        c.strokeStyle = 'rgba(200,210,220,0.55)';
        c.beginPath(); c.ellipse(x, 0, step * 0.62, w, 0, Math.PI * 1.1, Math.PI * 1.6); c.stroke();
      } else {
        c.fillStyle = '#4a535c';
        c.fillRect(x - step * 0.6, -c.lineWidth * 0.7, step * 1.2, c.lineWidth * 1.4);
      }
    }
    c.restore();
  }
  M.drawRigBack = function (c, G) {
    var L = G.liftY;
    chain(c, [SH.x1 + 0.012, SH.y1 - 0.06 + L, 0], [0.8, SPY + L, 0]);
  };
  M.drawRig = function (c, G, t) {
    WY = B.y1;
    var L = G.liftY, y = SPY + L;
    /* 泡立て管（引き上げられていく） */
    var tb = WY - 0.25 + G.tube * 1.0 + L, tTop = y;
    if (tb < tTop) {
      var a = cam.p(0, Math.max(tb, WY + (L > 0 ? L : 0)), 0, [0, 0, 0]), b = cam.p(0, tTop, 0, [0, 0, 0]);
      var w = Math.max(1.5, 0.018 * cam.f / a[2]);
      var gr = c.createLinearGradient(a[0] - w, 0, a[0] + w, 0);
      gr.addColorStop(0, '#59646e'); gr.addColorStop(0.4, '#d4dde4'); gr.addColorStop(1, '#5d6973');
      c.fillStyle = gr;
      c.beginPath(); c.moveTo(a[0] - w * 0.5, a[1]); c.lineTo(b[0] - w * 0.5, b[1]); c.lineTo(b[0] + w * 0.5, b[1]); c.lineTo(a[0] + w * 0.5, a[1]); c.closePath(); c.fill();
      /* 空気の細い管 */
      c.strokeStyle = 'rgba(60,70,80,0.8)'; c.lineWidth = 1;
      var hk = cam.p(0.05, y + 0.6, 0, [0, 0, 0]);
      c.beginPath(); c.moveTo(b[0], b[1]); c.quadraticCurveTo(b[0] + 20, b[1] - 10, hk[0], hk[1]); c.stroke();
    }
    /* 左のくさり */
    chain(c, [SH.x0 - 0.012, SH.y1 - 0.06 + L, 0], [-0.8, y, 0]);
    /* 梁（黄色） */
    var bx0 = -0.86, bx1 = 0.86, h = 0.1, dz = 0.05;
    V.path(c, [[bx0, y + h, -dz], [bx1, y + h, -dz], [bx1, y + h, dz], [bx0, y + h, dz]]);
    c.fillStyle = '#e2b62e'; c.fill();
    V.path(c, [[bx0, y, -dz], [bx1, y, -dz], [bx1, y + h, -dz], [bx0, y + h, -dz]]);
    var p1 = cam.p(0, y + h, -dz, [0, 0, 0]), p2 = cam.p(0, y, -dz, [0, 0, 0]);
    var g2 = c.createLinearGradient(0, p1[1], 0, p2[1]);
    g2.addColorStop(0, '#d9a61c'); g2.addColorStop(1, '#9c7410');
    c.fillStyle = g2; c.fill();
    V.path(c, [[bx0, y, -dz], [bx0, y, dz], [bx0, y + h, dz], [bx0, y + h, -dz]]);
    c.fillStyle = '#8a6610'; c.fill();
    c.strokeStyle = 'rgba(255,236,170,0.7)'; c.lineWidth = 1;
    V.path(c, [[bx0, y + h, -dz], [bx1, y + h, -dz]], false); c.stroke();
    /* 上へのびるくさり（フック） */
    chain(c, [0, y + h, 0], [0, y + 1.5, 0]);
    var hk2 = cam.p(0, y + h + 0.05, 0, [0, 0, 0]);
    c.fillStyle = '#e2b62e';
    c.beginPath(); c.arc(hk2[0], hk2[1], Math.max(3, 0.03 * cam.f / hk2[2]), 0, U.TAU); c.fill();
  };
})(window);
