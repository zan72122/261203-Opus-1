/* 大型フェリーの出港 — 港（岸壁・ターミナル・倉庫・街灯・防波堤・灯台） */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam, DEG = U.DEG;
  var HB = FE.harbor = {};

  /* フェリーが着いている岸壁。船首は西南西（方位 -105°）、右舷（北側）を岸につける */
  var PSI0 = -116 * DEG;
  var FX = Math.sin(PSI0), FZ = Math.cos(PSI0);          /* 船首の向き */
  var SX = FZ, SZ = -FX;                                  /* 右舷の向き（北） */
  HB.PSI0 = PSI0; HB.C0 = [20, 215];
  HB.QH = 2.6;                                            /* 岸壁の高さ */
  var QC = [HB.C0[0] + SX * 15, HB.C0[1] + SZ * 15];
  function Q(t, back) { back = back || 0; return [QC[0] + FX * t + SX * back, QC[1] + FZ * t + SZ * back]; }
  HB.Q = Q;
  HB.FX = FX; HB.FZ = FZ; HB.SX = SX; HB.SZ = SZ;

  /* ---------- 光のあたり方（船や建物の面） ---------- */
  FE.shade = function (paint, nx, ny, nz, out, kd, ka) {
    var e = FE.sky.env, d = nx * e.sunDir[0] + ny * e.sunDir[1] + nz * e.sunDir[2];
    if (d < 0) d = 0;
    d *= e.sunI * (kd === undefined ? 1 : kd);
    var a = (ka === undefined ? 1 : ka) * (0.8 + 0.16 * ny);
    out[0] = paint[0] * (e.amb[0] / 255 * a + e.sunCol[0] / 255 * d * 0.62);
    out[1] = paint[1] * (e.amb[1] / 255 * a + e.sunCol[1] / 255 * d * 0.62);
    out[2] = paint[2] * (e.amb[2] / 255 * a + e.sunCol[2] / 255 * d * 0.62);
    return out;
  };

  /* ---------- 箱（建物・防波堤・通路） ---------- */
  var P = [{}, {}, {}, {}, {}, {}, {}, {}], C = [0, 0, 0], HZ = [0, 0, 0];
  function hazeAmt(d) { return U.clamp((d - 150) / 4200, 0, 0.55); }
  HB.hazeAmt = hazeAmt;
  function quad(ctx, a, b, c, d) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); }
  /* o: {cx, cz, fx, fz, hl, hw, y0, y1, col, roof, glass:{rows, y0, y1, col}, night: 0..1 } */
  function box(ctx, o) {
    var ex = cam.ex, ey = cam.mirror ? -cam.ey : cam.ey, ez = cam.ez;
    var fx = o.fx, fz = o.fz, sx = fz, sz = -fx;
    var dist = Math.hypot(o.cx - ex, o.cz - ez), hz = hazeAmt(dist);
    FE.land.hazeCol(HZ);
    var xs = [], zs = [];
    var sg = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (var i = 0; i < 4; i++) {
      xs.push(o.cx + fx * o.hl * sg[i][0] + sx * o.hw * sg[i][1]);
      zs.push(o.cz + fz * o.hl * sg[i][0] + sz * o.hw * sg[i][1]);
    }
    for (i = 0; i < 4; i++) { cam.proj(xs[i], o.y0, zs[i], P[i]); cam.proj(xs[i], o.y1, zs[i], P[i + 4]); }
    for (i = 0; i < 8; i++) if (P[i].z < 2) return;
    /* 側面 */
    for (i = 0; i < 4; i++) {
      var j = (i + 1) % 4;
      var mx = (xs[i] + xs[j]) * 0.5, mz = (zs[i] + zs[j]) * 0.5;
      var nx = (zs[j] - zs[i]), nz = -(xs[j] - xs[i]), nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      /* 外向きに */
      if ((mx - o.cx) * nx + (mz - o.cz) * nz < 0) { nx = -nx; nz = -nz; }
      if ((ex - mx) * nx + (ez - mz) * nz <= 0) continue;
      FE.shade(o.col, nx, 0, nz, C); U.mix(C, HZ, hz, C);
      ctx.fillStyle = U.rgb(C);
      quad(ctx, P[i], P[j], P[j + 4], P[i + 4]); ctx.fill();
      if (o.glass && nl > 8) facadeGlass(ctx, o, P[i], P[j], P[i + 4], P[j + 4], hz);
    }
    /* 屋根 */
    if (ey > o.y1) {
      FE.shade(o.roof || o.col, 0, 1, 0, C); U.mix(C, HZ, hz, C);
      ctx.fillStyle = U.rgb(C);
      quad(ctx, P[4], P[5], P[6], P[7]); ctx.fill();
    }
  }
  HB.box = box;
  /* ガラスの壁（横の帯・夜は明かり） */
  function facadeGlass(ctx, o, A, B, At, Bt, hz) {
    var gl = o.glass, e = FE.sky.env, h = o.y1 - o.y0, ca = [0, 0, 0];
    FE.sky.colAt(20, ca); U.mix(ca, gl.col, 0.55, ca); U.mix(ca, HZ, hz, ca);
    var lit = e.lamps * (o.night === undefined ? 1 : o.night);
    if (lit > 0.01) U.mix(ca, [255, 214, 150], lit * 0.85, ca);
    ctx.fillStyle = U.rgb(ca);
    ctx.beginPath();
    for (var r = 0; r < gl.rows; r++) {
      var f0 = (gl.y0 + (gl.y1 - gl.y0) * r / gl.rows) / h, f1 = f0 + (gl.y1 - gl.y0) / gl.rows / h * gl.fill;
      ctx.moveTo(U.lerp(A.x, At.x, f0), U.lerp(A.y, At.y, f0)); ctx.lineTo(U.lerp(B.x, Bt.x, f0), U.lerp(B.y, Bt.y, f0));
      ctx.lineTo(U.lerp(B.x, Bt.x, f1), U.lerp(B.y, Bt.y, f1)); ctx.lineTo(U.lerp(A.x, At.x, f1), U.lerp(A.y, At.y, f1)); ctx.closePath();
    }
    ctx.fill();
  }

  /* ---------- 地面（陸） ---------- */
  var NORTH = [], SOUTH = [], WESTQ = [];
  var A = Q(330), B = Q(-440);
  function pts(list, y) { var o = []; for (var i = 0; i < list.length; i++) o.push(list[i][0], y, list[i][1]); return o; }
  NORTH = pts([A, [-335, 300], [-480, 420], [-650, 650], [-2200, 1300], [-4700, 2080], [-5200, 2600], [-5200, 9000], [6000, 9000], [6000, -40], [490, -40], [470, 320], B], HB.QH);
  SOUTH = pts([[490, -40], [6000, -40], [6000, -3000], [-720, -3000], [-720, -72], [-30, -62], [-12, -6], [12, -6], [30, -60], [490, -60]], 2.4);

  /* 防波堤 */
  var BW = [
    { a: [-720, -72], b: [-1000, 150], w: 12, h: 4.6 },
    { a: [-650, 650], b: [-1000, 430], w: 12, h: 4.6 }
  ];
  HB.LIGHTHOUSE = [
    { x: -1000, z: 150, col: [214, 52, 46], lamp: 'red', ph: 0 },
    { x: -1000, z: 430, col: [240, 240, 236], lamp: 'green', ph: 1.7 }
  ];

  /* 建物（箱） */
  var BOX = [];
  function addBox(t, back, len, dep, h, col, roof, glass, extra) {
    var c = Q(t, back);
    var o = { cx: c[0], cz: c[1], fx: FX, fz: FZ, hl: len / 2, hw: dep / 2, y0: HB.QH, y1: HB.QH + h, col: col, roof: roof, glass: glass };
    if (extra) for (var k in extra) o[k] = extra[k];
    BOX.push(o); return o;
  }
  /* ターミナル（ガラスの壁） */
  addBox(-6, 42, 112, 34, 15, [236, 238, 240], [200, 204, 210], { rows: 3, y0: 2.5, y1: 14, fill: 0.72, col: [70, 100, 130] });
  addBox(-48, 46, 22, 22, 27, [236, 238, 240], [190, 196, 204], { rows: 6, y0: 3, y1: 26, fill: 0.7, col: [70, 100, 130] });
  /* 乗船橋（岸からのびる通路） */
  HB.gangway = addBox(-12, 16, 7, 30, 4.2, [226, 228, 232], [190, 194, 200], { rows: 1, y0: 1, y1: 3.4, fill: 0.6, col: [80, 110, 140] }, { y0: 10.5, y1: 14.7, fx: SX, fz: SZ, hl: 15, hw: 3.5, cx: Q(-12, 16)[0], cz: Q(-12, 16)[1] });
  /* 倉庫・建物 */
  addBox(-205, 34, 92, 40, 13, [214, 222, 228], [160, 178, 194]);
  addBox(-330, 38, 104, 44, 15, [232, 232, 226], [176, 184, 190]);
  addBox(-430, 44, 60, 40, 11, [200, 206, 214], [150, 164, 180]);
  addBox(150, 40, 70, 34, 10, [222, 214, 200], [170, 160, 150]);
  addBox(260, 46, 54, 30, 12, [206, 212, 218], [160, 170, 182]);
  addBox(-60, 230, 36, 26, 46, [226, 226, 222], [180, 184, 188], { rows: 12, y0: 3, y1: 45, fill: 0.55, col: [80, 100, 120] });
  addBox(-140, 150, 44, 30, 32, [214, 210, 200], [170, 168, 160], { rows: 9, y0: 3, y1: 31, fill: 0.5, col: [90, 104, 120] });
  addBox(-280, 180, 60, 30, 22, [230, 228, 222], [180, 178, 172], { rows: 6, y0: 2, y1: 21, fill: 0.5, col: [90, 104, 120] });
  addBox(10, 220, 50, 40, 18, [206, 212, 216], [170, 176, 182], { rows: 5, y0: 2, y1: 17, fill: 0.5, col: [90, 104, 120] });
  addBox(-380, 260, 50, 30, 26, [222, 218, 210], [170, 168, 160], { rows: 7, y0: 2, y1: 25, fill: 0.5, col: [90, 104, 120] });
  /* 西の岸（漁港のあたり）の小屋 */
  BOX.push({ cx: -420, cz: 380, fx: -0.6, fz: 0.8, hl: 30, hw: 14, y0: 2.6, y1: 10, col: [214, 206, 192], roof: [150, 90, 70] });
  BOX.push({ cx: -560, cz: 560, fx: -0.6, fz: 0.8, hl: 24, hw: 12, y0: 2.6, y1: 9, col: [206, 210, 214], roof: [110, 130, 150] });
  BOX.push({ cx: 520, cz: 160, fx: 0, fz: 1, hl: 60, hw: 18, y0: 2.6, y1: 14, col: [220, 224, 228], roof: [170, 180, 190] });

  /* 街灯 */
  var LAMPS = [];
  for (var t = -420; t <= 320; t += 42) { var q = Q(t, 7); LAMPS.push(q[0], q[1]); }
  [[-340, 260], [-420, 360], [-520, 480], [-600, 590], [480, 60], [480, 180], [478, 290]].forEach(function (p) { LAMPS.push(p[0], p[1]); });
  HB.LAMPS = LAMPS;
  /* 係船柱（ロープをかける柱） */
  HB.BOLLARDS = [];
  for (t = -420; t <= 320; t += 30) HB.BOLLARDS.push(t);

  function sortBoxes() {
    BOX.forEach(function (b) { b.d = Math.hypot(b.cx, b.cz); });
    BOX.sort(function (a, b) { return b.d - a.d; });
  }
  sortBoxes();

  /* 岸壁の壁（水に面したところ） */
  var Pq = {}, Pq2 = {};
  function quayWall(ctx, a, b, h) {
    var n = 24, i;
    var dx = (b[0] - a[0]) / n, dz = (b[1] - a[1]) / n;
    var nx = -(b[1] - a[1]), nz = b[0] - a[0], nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
    if ((cam.ex - (a[0] + b[0]) / 2) * nx + (cam.ez - (a[1] + b[1]) / 2) * nz < 0) { nx = -nx; nz = -nz; }
    var dist = Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), hz = hazeAmt(dist);
    FE.land.hazeCol(HZ);
    var c1 = [0, 0, 0], c2 = [0, 0, 0];
    FE.shade([150, 148, 140], nx, 0, nz, c1); U.mix(c1, HZ, hz, c1);
    U.mix(c1, [30, 36, 34], 0.55, c2);
    var pts1 = [], pts2 = [];
    for (i = 0; i <= n; i++) {
      cam.proj(a[0] + dx * i, h, a[1] + dz * i, Pq); pts1.push(Pq.x, Pq.y, Pq.z);
      cam.proj(a[0] + dx * i, 0, a[1] + dz * i, Pq); pts2.push(Pq.x, Pq.y, Pq.z);
    }
    ctx.beginPath();
    var started = false;
    for (i = 0; i <= n; i++) { if (pts1[i * 3 + 2] < 2) continue; if (!started) { ctx.moveTo(pts1[i * 3], pts1[i * 3 + 1]); started = true; } else ctx.lineTo(pts1[i * 3], pts1[i * 3 + 1]); }
    for (i = n; i >= 0; i--) { if (pts2[i * 3 + 2] < 2) continue; ctx.lineTo(pts2[i * 3], pts2[i * 3 + 1]); }
    ctx.closePath();
    ctx.fillStyle = U.rgb(c1); ctx.fill();
    /* 水ぎわのぬれた暗いところ */
    ctx.beginPath(); started = false;
    for (i = 0; i <= n; i++) {
      if (pts2[i * 3 + 2] < 2) continue;
      var yy = U.lerp(pts2[i * 3 + 1], pts1[i * 3 + 1], 0.38);
      if (!started) { ctx.moveTo(pts2[i * 3], yy); started = true; } else ctx.lineTo(pts2[i * 3], yy);
    }
    for (i = n; i >= 0; i--) { if (pts2[i * 3 + 2] < 2) continue; ctx.lineTo(pts2[i * 3], pts2[i * 3 + 1]); }
    ctx.closePath(); ctx.fillStyle = U.rgb(c2); ctx.fill();
    /* 上のふち（明るい） */
    FE.shade([230, 228, 220], 0, 1, 0, c1); U.mix(c1, HZ, hz, c1);
    ctx.strokeStyle = U.rgb(c1); ctx.lineWidth = Math.max(0.6, 0.4 * (cam.F / dist));
    ctx.beginPath(); started = false;
    for (i = 0; i <= n; i++) { if (pts1[i * 3 + 2] < 2) continue; if (!started) { ctx.moveTo(pts1[i * 3], pts1[i * 3 + 1]); started = true; } else ctx.lineTo(pts1[i * 3], pts1[i * 3 + 1]); }
    ctx.stroke();
  }
  /* 防げん材（黒いゴム） */
  function fenders(ctx) {
    ctx.fillStyle = U.rgb(U.mix([24, 26, 28], FE.land.hazeCol(HZ), 0.12, C));
    for (var t = -430; t <= 330; t += 24) {
      var q = Q(t, -0.6);
      cam.proj(q[0], HB.QH - 0.2, q[1], Pq); if (Pq.z < 30) continue;
      cam.proj(q[0], 0.4, q[1], Pq2);
      var w = Math.max(0.8, 1.6 * Pq.s);
      ctx.fillRect(Pq.x - w / 2, Pq.y, w, Pq2.y - Pq.y);
    }
  }

  function ground(ctx, list, col, hzExtra) {
    var c = [0, 0, 0];
    FE.shade(col, 0, 1, 0, c, 0.7); U.mix(c, FE.land.hazeCol(HZ), 0.2 + (hzExtra || 0), c);
    ctx.beginPath();
    if (cam.path(ctx, list, true)) { ctx.fillStyle = U.rgb(c); ctx.fill(); }
  }

  function breakwater(ctx, bw) {
    var cx = (bw.a[0] + bw.b[0]) / 2, cz = (bw.a[1] + bw.b[1]) / 2;
    var dx = bw.b[0] - bw.a[0], dz = bw.b[1] - bw.a[1], L = Math.hypot(dx, dz);
    box(ctx, { cx: cx, cz: cz, fx: dx / L, fz: dz / L, hl: L / 2, hw: bw.w / 2, y0: 0, y1: bw.h, col: [176, 176, 170], roof: [196, 194, 186] });
    /* 根もとの消波ブロックのでこぼこ */
    var c = [0, 0, 0];
    FE.shade([120, 120, 116], 0, 0.5, 0.5, c); U.mix(c, FE.land.hazeCol(HZ), hazeAmt(Math.hypot(cx, cz)), c);
    ctx.fillStyle = U.rgb(c);
    var n = Math.round(L / 6);
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var t = i / n, x = bw.a[0] + dx * t, z = bw.a[1] + dz * t;
      var off = bw.w / 2 + 3;
      /* 見る人の側 */
      var sx = -dz / L, sz = dx / L;
      if (sx * (cam.ex - cx) + sz * (cam.ez - cz) < 0) { sx = -sx; sz = -sz; }
      cam.proj(x + sx * off, 1.2 + 1.4 * U.hash(i * 7 + 3), z + sz * off, Pq);
      if (Pq.z < 2) continue;
      var r = Math.max(0.8, 2.4 * Pq.s);
      ctx.moveTo(Pq.x + r, Pq.y); ctx.arc(Pq.x, Pq.y, r, 0, U.TAU);
    }
    ctx.fill();
  }

  function lighthouse(ctx, L) {
    var dist = Math.hypot(L.x, L.z), hz = hazeAmt(dist);
    var c = [0, 0, 0], c2 = [0, 0, 0];
    cam.proj(L.x, 4.6, L.z, Pq); cam.proj(L.x, 19, L.z, Pq2);
    if (Pq.z < 2) return;
    var s = Pq.s, w0 = 4.4 * s, w1 = 3.2 * s;
    FE.shade(L.col, -0.8, 0, -0.6, c); U.mix(c, FE.land.hazeCol(HZ), hz, c);
    U.mix(c, [20, 24, 30], 0.3, c2);
    /* 塔（左が明るい：西日） */
    var gr = ctx.createLinearGradient(Pq.x - w0 / 2, 0, Pq.x + w0 / 2, 0);
    gr.addColorStop(0, U.rgb(c)); gr.addColorStop(1, U.rgb(c2));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(Pq.x - w0 / 2, Pq.y); ctx.lineTo(Pq2.x - w1 / 2, Pq2.y); ctx.lineTo(Pq2.x + w1 / 2, Pq2.y); ctx.lineTo(Pq.x + w0 / 2, Pq.y); ctx.closePath(); ctx.fill();
    /* 灯室 */
    var lx = Pq2.x, ly = Pq2.y;
    ctx.fillStyle = U.rgb(U.mix([40, 44, 50], FE.land.hazeCol(HZ), hz, c));
    ctx.fillRect(lx - w1 * 0.75, ly - 0.6 * s, w1 * 1.5, 0.8 * s);
    ctx.fillRect(lx - w1 * 0.4, ly - 3.2 * s, w1 * 0.8, 2.6 * s);
    ctx.beginPath(); ctx.moveTo(lx - w1 * 0.5, ly - 3.2 * s); ctx.lineTo(lx, ly - 4.4 * s); ctx.lineTo(lx + w1 * 0.5, ly - 3.2 * s); ctx.fill();
    L.sx = lx; L.sy = ly - 1.9 * s; L.ss = s;
  }

  HB.drawGround = function (ctx) {
    ground(ctx, NORTH, [150, 152, 140]);
    ground(ctx, SOUTH, [150, 152, 140]);
  };
  HB.drawFar = function (ctx) {
    for (var i = 0; i < BW.length; i++) breakwater(ctx, BW[i]);
    for (i = 0; i < HB.LIGHTHOUSE.length; i++) lighthouse(ctx, HB.LIGHTHOUSE[i]);
  };
  HB.drawQuay = function (ctx) {
    quayWall(ctx, Q(-440), Q(330), HB.QH);
    quayWall(ctx, [490, -40], [470, 320], HB.QH);
    fenders(ctx);
    for (var i = 0; i < BOX.length; i++) {
      var b = BOX[i];
      if (b === HB.gangway) continue;
      box(ctx, b);
    }
    if (!cam.mirror) lampPosts(ctx);
  };
  HB.drawGangway = function (ctx) { box(ctx, HB.gangway); };

  function lampPosts(ctx) {
    var c = [0, 0, 0];
    FE.shade([90, 96, 104], -0.7, 0, -0.7, c); U.mix(c, FE.land.hazeCol(HZ), 0.18, c);
    ctx.strokeStyle = U.rgb(c);
    ctx.beginPath();
    var smax = 0;
    for (var i = 0; i < LAMPS.length; i += 2) {
      cam.proj(LAMPS[i], HB.QH, LAMPS[i + 1], Pq); if (Pq.z < 30) continue;
      cam.proj(LAMPS[i], HB.QH + 16, LAMPS[i + 1], Pq2);
      ctx.moveTo(Pq.x, Pq.y); ctx.lineTo(Pq2.x, Pq2.y); ctx.lineTo(Pq2.x + 1.4 * Pq2.s, Pq2.y);
      if (Pq.s > smax) smax = Pq.s;
    }
    ctx.lineWidth = Math.min(3, Math.max(0.6, 0.35 * smax)); ctx.stroke();
  }

  /* 夜の明かり（街灯・灯台）：光の輪と水面のすじ */
  HB.drawLights = function (ctx, t) {
    var e = FE.sky.env, lamps = e.lamps;
    var gl = FE.spr.glows;
    ctx.globalCompositeOperation = 'lighter';
    if (lamps > 0.02) {
      for (var i = 0; i < LAMPS.length; i += 2) {
        cam.proj(LAMPS[i] + 1.4, HB.QH + 15.6, LAMPS[i + 1], Pq); if (Pq.z < 2) continue;
        var r = U.clamp(2.4 * Pq.s, 5, 24);
        ctx.globalAlpha = lamps * 0.9;
        ctx.drawImage(gl.lamp, Pq.x - r, Pq.y - r, r * 2, r * 2);
      }
    }
    /* 灯台：4秒に1回光る */
    for (var k = 0; k < HB.LIGHTHOUSE.length; k++) {
      var L = HB.LIGHTHOUSE[k];
      if (L.sx === undefined) continue;
      var ph = (t + L.ph) % 4, fl = ph < 0.6 ? Math.sin(ph / 0.6 * Math.PI) : 0;
      var on = Math.max(lamps * fl, 0.0);
      if (on < 0.01) continue;
      var rr = Math.max(10, 9 * L.ss) * (1 + fl);
      ctx.globalAlpha = on;
      ctx.drawImage(gl[L.lamp], L.sx - rr, L.sy - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };
  /* 水に映る明かりのすじ（水面の模様より先に描く） */
  HB.drawLightReflections = function (ctx, t) {
    var e = FE.sky.env, lamps = e.lamps;
    if (lamps < 0.03) return;
    var gl = FE.spr.soft;
    ctx.globalCompositeOperation = 'lighter';
    var hy = cam.horizonY();
    for (var i = 0; i < LAMPS.length; i += 2) {
      cam.proj(LAMPS[i] + 1.4, -(HB.QH + 15.6), LAMPS[i + 1], Pq); if (Pq.z < 2) continue;
      cam.proj(LAMPS[i] + 1.4, 0, LAMPS[i + 1], Pq2);
      var w = Math.max(2, 3 * Pq.s), h = (Pq.y - Pq2.y) * 1.6;
      ctx.globalAlpha = lamps * 0.5;
      ctx.fillStyle = 'rgb(255,190,120)';
      ctx.drawImage(gl, Pq.x - w, Pq2.y, w * 2, h * 1.4);
    }
    for (var k = 0; k < HB.LIGHTHOUSE.length; k++) {
      var L = HB.LIGHTHOUSE[k];
      var ph = (t + L.ph) % 4, fl = ph < 0.6 ? Math.sin(ph / 0.6 * Math.PI) : 0;
      if (lamps * fl < 0.02) continue;
      cam.proj(L.x, -17, L.z, Pq); cam.proj(L.x, 0, L.z, Pq2);
      if (Pq.z < 2) continue;
      var ww = Math.max(3, 5 * Pq.s), hh = (Pq.y - Pq2.y) * 2;
      ctx.globalAlpha = lamps * fl * 0.6;
      ctx.drawImage(FE.spr.glows[L.lamp], Pq.x - ww, Pq2.y, ww * 2, hh);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };
})(window);
