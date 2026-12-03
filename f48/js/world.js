/* 閘門 — 閘門の形（寸法・地形・壁・門）と、その描きかた
   x = 0 が下の門（下流）の軸、x = Lc が上の門（上流）の軸。z = 0 が手前の壁の内がわ、z = Wc が向こうの壁。
   y = 0 が下の水面、y = yU が上の水面、y = yTop が壁のてっぺん。 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam;

  var D = LK.D = {
    Wc: 24, Lc: 150, yL: 0, yU: 12, yTop: 14.2,
    yLowG: 3.2,          /* 下流の岸の高さ */
    T: 7,                /* 壁のてっぺんのはば */
    xS0: -16, xS1: -58,  /* 下流で土地が下がっていく範囲 */
    alpha: 18 * U.D2R,   /* 合掌（ごうしょう）門の角度 */
    lowBot: -5, upBot: 7, /* 門の下のはし（下の門は川底から、上の門は敷居の上から） */
    gateTop: 13.9, gateT: 1.3
  };
  D.half = D.Wc * 0.5;
  D.apex = D.half * Math.tan(D.alpha);          /* 閉じた門の先が上流へ出るぶん */
  D.leaf = D.half / Math.cos(D.alpha);          /* 扉1枚の長さ */
  D.recess = D.leaf + 1.2;                      /* 開いた扉がおさまる壁のくぼみ */

  /* ---------- 色 ---------- */
  var C = LK.colors = {
    concrete: U.hex('#c9c3b5'), concreteDark: U.hex('#9c978b'), coping: U.hex('#dcd7cb'),
    wet: U.hex('#7d7f74'), algae: U.hex('#4f6448'), stain: U.hex('#a39f8f'),
    grass: U.hex('#7fa957'), grassFar: U.hex('#9cbd72'), grassDark: U.hex('#5f8a43'),
    path: U.hex('#bdb5a2'),
    steel: U.hex('#3d4650'), steelLight: U.hex('#56616d'), rail: U.hex('#f2f2ee'), yellow: U.hex('#f0c419'),
    water: U.hex('#2f5b5e'), waterFar: U.hex('#8fb8c4')
  };

  /* ---------- 多角形の置き場 ---------- */
  function P() { return Array.prototype.slice.call(arguments); }
  function face(pts, col, nx, ny, nz, opt) {
    var k = R.lit(nx, ny, nz);
    return { p: pts, n: pts.length / 3, col: col, k: k, style: R.shade(col, k), nx: nx, ny: ny, nz: nz, o: opt || {} };
  }

  var W = LK.world = { far: [], near: [], farWall: [], wetA: 0 };

  W.build = function () {
    var Wc = D.Wc, Lc = D.Lc, yT = D.yTop, yG = D.yLowG, T = D.T, x0 = D.xS0, x1 = D.xS1, FAR = 6000;
    var far = W.far = [], near = W.near = [];

    /* --- 向こう岸（z > Wc）--- */
    far.push(face(P(x0, yT, Wc + T, FAR, yT, Wc + T, FAR, yT, 6000, x0, yT, 6000), C.grassFar, 0, 1, 0));
    far.push(face(P(x1, yG, Wc + T, x0, yT, Wc + T, x0, yT, 6000, x1, yG, 6000), C.grassFar, -0.26, 0.97, 0));
    far.push(face(P(-FAR, yG, Wc, x1, yG, Wc, x1, yG, 6000, -FAR, yG, 6000), C.grassFar, 0, 1, 0));
    /* 向こうの壁のてっぺん（笠石） */
    far.push(face(P(x0, yT, Wc, Lc + D.recess + 30, yT, Wc, Lc + D.recess + 30, yT, Wc + T, x0, yT, Wc + T), C.coping, 0, 1, 0));
    far.push(face(P(x1, yG, Wc, x0, yT, Wc, x0, yT, Wc + T, x1, yG, Wc + T), C.coping, -0.26, 0.97, 0));
    /* 上の運河の向こう岸 */
    far.push(face(P(Lc + D.recess + 30, yT, Wc, FAR, yT, Wc, FAR, yT, Wc + T, Lc + D.recess + 30, yT, Wc + T), C.coping, 0, 1, 0));

    /* --- 手前（z < 0）--- */
    near.push(face(P(x0, yT, -T, FAR, yT, -T, FAR, yT, -400, x0, yT, -400), C.grass, 0, 1, 0));
    near.push(face(P(x1, yG, 0, x0, yT, 0, x0, yT, -400, x1, yG, -400), C.grass, -0.26, 0.97, 0));
    near.push(face(P(-FAR, yG, 0, x1, yG, 0, x1, yG, -400, -FAR, yG, -400), C.grass, 0, 1, 0));
    near.push(face(P(x0, yT, 0, FAR, yT, 0, FAR, yT, -T, x0, yT, -T), C.coping, 0, 1, 0));
  };

  /* 向こうの壁の内がわの面（水面から上）。lv = [下の水位, 室の水位, 上の水位]
     いつも水につかる下のほうは暗く緑がかり、上の水位のあたりに水あかの線、その上はかわいたコンクリート */
  function band(ctx, x0, x1, y0, y1, c, k) {
    if (y1 <= y0) return;
    R.fillS(ctx, [x0, y0, D.Wc, x1, y0, D.Wc, x1, y1, D.Wc, x0, y1, D.Wc], 4, R.shade(c, k));
  }
  W.drawFarWalls = function (ctx, lv) {
    var Wc = D.Wc, Lc = D.Lc, yT = D.yTop, yG = D.yLowG, yU = D.yU;
    var k = R.lit(0, 0, -1);
    /* 下流がわ（土地の高さにあわせて壁のてっぺんが下がる） */
    R.fillS(ctx, [-2400, lv[0], Wc, 0, lv[0], Wc, 0, yT, Wc, D.xS0, yT, Wc, D.xS1, yG, Wc, -2400, yG, Wc], 6, R.shade(C.concrete, k * 0.97));
    band(ctx, -2400, 0, lv[0], lv[0] + 0.7, C.wet, k);
    /* 閘室：ぬれた帯・水あかの線・かわいた面 */
    var h = lv[1];
    band(ctx, 0, Lc, h, Math.min(yU - 0.2, D.yL + 1.6), C.algae, k);
    band(ctx, 0, Lc, Math.max(h, D.yL + 1.6), yU - 0.2, C.wet, k);
    band(ctx, 0, Lc, Math.max(h, yU - 0.2), yU + 0.5, C.stain, k);
    band(ctx, 0, Lc, Math.max(h, yU + 0.5), yT, C.concrete, k);
    /* 水がひいたばかりの壁は、しばらくぬれて光る */
    if (W.wetA > 0.02 && h < yU - 0.3) { ctx.globalAlpha = 0.5 * W.wetA; band(ctx, 0, Lc, h, yU - 0.2, [0.2, 0.24, 0.24], 1); ctx.globalAlpha = 1; }
    /* 上の運河（水がへると、いつもは水の中のぬれた壁が見える） */
    var h2 = lv[2];
    band(ctx, Lc, 2400, h2, Math.min(yU - 0.2, D.upBot + 1.4), C.algae, k);
    band(ctx, Lc, 2400, Math.max(h2, D.upBot + 1.4), yU - 0.2, C.wet, k);
    band(ctx, Lc, 2400, Math.max(h2, yU - 0.2), yU + 0.5, C.stain, k);
    band(ctx, Lc, 2400, Math.max(h2, yU + 0.5), yT, C.concrete, k);
    if (!R.lo) W.drawWallDetail(ctx, lv);
  };

  /* 壁のつなぎ目・はしご・係船柱のくぼみ（高さがわかるように） */
  W.drawWallDetail = function (ctx, lv) {
    var Wc = D.Wc - 0.02, Lc = D.Lc, yT = D.yTop, h = lv[1], x, i;
    var k = R.lit(0, 0, -1);
    ctx.beginPath();
    for (x = 12; x < Lc; x += 12) R.line(ctx, x, Math.max(h, 0), Wc, x, yT - 0.6, Wc);
    for (var y = 2; y < yT - 1; y += 2.4) if (y > h) R.line(ctx, 0, y, Wc, Lc, y, Wc);
    ctx.strokeStyle = 'rgba(60,58,52,0.18)'; ctx.lineWidth = 1; ctx.stroke();
    /* はしご（壁にうめこまれた鉄のはしご） */
    ctx.beginPath();
    var LAD = [30, 75, 120];
    for (i = 0; i < LAD.length; i++) {
      x = LAD[i];
      R.line(ctx, x - 0.25, Math.max(h, -1), Wc, x - 0.25, yT, Wc);
      R.line(ctx, x + 0.25, Math.max(h, -1), Wc, x + 0.25, yT, Wc);
      for (var r = Math.ceil(h / 0.4) * 0.4; r < yT; r += 0.4) R.line(ctx, x - 0.25, r, Wc, x + 0.25, r, Wc);
    }
    ctx.strokeStyle = 'rgba(70,70,70,0.75)'; ctx.lineWidth = Math.max(0.8, cam.f / 1400); ctx.stroke();
    /* 浮き係船柱のみぞ（黒いみぞと、水に浮かぶ黄色い柱） */
    var BOL = [52, 98];
    for (i = 0; i < BOL.length; i++) {
      x = BOL[i];
      R.fill(ctx, [x - 0.6, Math.max(h, D.yL - 1), Wc, x + 0.6, Math.max(h, D.yL - 1), Wc, x + 0.6, yT - 0.3, Wc, x - 0.6, yT - 0.3, Wc], 4, R.shade(C.concreteDark, k * 0.55));
      var fb = Math.min(h + 0.4, yT - 1.6);
      R.fill(ctx, [x - 0.5, Math.max(h, fb - 1.3), Wc - 0.05, x + 0.5, Math.max(h, fb - 1.3), Wc - 0.05, x + 0.5, fb + 1.2, Wc - 0.05, x - 0.5, fb + 1.2, Wc - 0.05], 4, R.shade(C.yellow, k));
    }
    ctx.lineWidth = 0.8;
  };

  /* 閘室の上のはし（上の門の下の「敷居」の壁）。室の水位 h より上が見える */
  W.drawLiftWall = function (ctx, h) {
    if (h >= D.upBot) return;
    var Wc = D.Wc, Lc = D.Lc;
    R.fill(ctx, [Lc, h, 0, Lc, h, Wc, Lc, D.upBot, Wc, Lc, D.upBot, 0], 4, R.shade(C.concreteDark, R.lit(-1, 0, 0)));
    /* 敷居の上面（三角） */
    R.fill(ctx, [Lc, D.upBot, 0, Lc + D.apex, D.upBot, D.half, Lc, D.upBot, Wc], 3, R.shade(C.concreteDark, R.lit(0, 1, 0)));
  };

  W.drawList = function (ctx, list) {
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      R.fillS(ctx, f.p, f.n, f.style);
    }
  };

  /* ---------- 合掌門（扉2枚） ----------
     open = 0 で閉じる（V の先が上流）、1 で壁のくぼみにおさまる */
  function Gate(xh, bot) { this.xh = xh; this.bot = bot; this.open = 0; this.bent = 0; this.wob = 0; }
  D.gates = { low: new Gate(0, D.lowBot), up: new Gate(D.Lc, D.upBot) };

  /* 扉の8つの角。side = 0 手前の扉（蝶番 z=0）、1 向こうの扉（蝶番 z=Wc） */
  var gbuf = new Float64Array(24);
  Gate.prototype.corners = function (side) {
    var beta = (1 - this.open) * (Math.PI * 0.5 - D.alpha);
    /* ぶつかって曲がった扉は少しずれて、ゆれる */
    if (side === 0) beta -= this.bent * 0.12;
    if (this.wob > 0.01) beta += this.wob * 0.03 * Math.sin((LK.game ? LK.game.t : 0) * 24 + side * 2);
    var s = side ? -1 : 1, zh = side ? D.Wc : 0;
    var dx = Math.cos(beta), dz = Math.sin(beta) * s;     /* 扉の向き */
    var nx = Math.sin(beta), nz = -Math.cos(beta) * s;      /* 厚みの向き（開くとかべの中へ） */
    var L = D.leaf, t = D.gateT, b = this.bot, tp = D.gateTop, xh = this.xh;
    var q = gbuf;
    var pts = [[0, 0], [L, 0], [L, t], [0, t]];
    for (var i = 0; i < 4; i++) {
      var u = pts[i][0], v = pts[i][1];
      var X = xh + dx * u + nx * v, Z = zh + dz * u + nz * v;
      q[i * 3] = X; q[i * 3 + 1] = b; q[i * 3 + 2] = Z;
      q[12 + i * 3] = X; q[12 + i * 3 + 1] = tp; q[12 + i * 3 + 2] = Z;
    }
    this.dir = [dx, dz]; this.nrm = [nx, nz];
    return q;
  };

  var FACES = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
  var fp = new Float64Array(12);
  /* 1枚の扉を描く。yClip より下は水の中 */
  Gate.prototype.drawLeaf = function (ctx, side, yClip) {
    var q = this.corners(side);
    for (var f = 0; f < 6; f++) {
      var F = FACES[f];
      /* 法線 */
      var ax = q[F[1] * 3] - q[F[0] * 3], ay = q[F[1] * 3 + 1] - q[F[0] * 3 + 1], az = q[F[1] * 3 + 2] - q[F[0] * 3 + 2];
      var bx = q[F[3] * 3] - q[F[0] * 3], by = q[F[3] * 3 + 1] - q[F[0] * 3 + 1], bz = q[F[3] * 3 + 2] - q[F[0] * 3 + 2];
      var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      /* 向きをそろえる：箱の中心から外へ */
      var cxm = 0, cym = 0, czm = 0, k;
      for (k = 0; k < 8; k++) { cxm += q[k * 3]; cym += q[k * 3 + 1]; czm += q[k * 3 + 2]; }
      cxm /= 8; cym /= 8; czm /= 8;
      var px = q[F[0] * 3], py = q[F[0] * 3 + 1], pz = q[F[0] * 3 + 2];
      if (nx * (px - cxm) + ny * (py - cym) + nz * (pz - czm) < 0) { nx = -nx; ny = -ny; nz = -nz; }
      if (!R.facing(nx, ny, nz, px, py, pz)) continue;
      for (k = 0; k < 4; k++) { fp[k * 3] = q[F[k] * 3]; fp[k * 3 + 1] = q[F[k] * 3 + 1]; fp[k * 3 + 2] = q[F[k] * 3 + 2]; }
      var col = ny > 0.5 ? C.steelLight : C.steel;
      R.fillS(ctx, fp, 4, R.shade(col, R.lit(nx, ny, nz)), yClip);
    }
    if (!R.lo) this.detail(ctx, side, yClip);
  };

  /* 扉の細部：横のけた・両はしの柱・上の通路の手すり */
  Gate.prototype.detail = function (ctx, side, yClip) {
    var xh = this.xh, zh = side ? D.Wc : 0, d = this.dir, n = this.nrm, L = D.leaf, t = D.gateT;
    var b = Math.max(this.bot, yClip), tp = D.gateTop, y, u;
    /* 見えている大きな面（v = 0 か v = t） */
    var px = xh + d[0] * L * 0.5, pz = zh + d[1] * L * 0.5;
    var v = R.facing(-n[0], 0, -n[1], px, tp * 0.5, pz) ? -0.06 : t + 0.06;
    function P(uu, vv) { return [xh + d[0] * uu + n[0] * vv, zh + d[1] * uu + n[1] * vv]; }
    var a = P(0.25, v), c = P(L - 0.25, v);
    var lw = Math.max(0.8, cam.f / Math.max(20, R.depth(px, tp, pz)) * 0.22);
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (y = this.bot + 0.9; y < tp - 0.2; y += 1.7) if (y > b + 0.05) R.line(ctx, a[0], y, a[1], c[0], y, c[1]);
    var e0 = P(0.35, v), e1 = P(L - 0.35, v);
    R.line(ctx, e0[0], b, e0[1], e0[0], tp, e0[1]);
    R.line(ctx, e1[0], b, e1[1], e1[0], tp, e1[1]);
    ctx.strokeStyle = 'rgba(128,142,156,0.95)'; ctx.stroke();
    ctx.beginPath();
    for (y = this.bot + 0.9; y < tp - 0.2; y += 1.7) if (y - 0.2 > b + 0.05) R.line(ctx, a[0], y - 0.2, a[1], c[0], y - 0.2, c[1]);
    ctx.strokeStyle = 'rgba(10,14,18,0.45)'; ctx.stroke();
    /* 上の通路の手すり（白） */
    ctx.beginPath();
    var r0 = P(0, t * 0.15), r1 = P(L, t * 0.15), q0 = P(0, t * 0.85), q1 = P(L, t * 0.85);
    R.line(ctx, r0[0], tp + 1.05, r0[1], r1[0], tp + 1.05, r1[1]);
    R.line(ctx, q0[0], tp + 1.05, q0[1], q1[0], tp + 1.05, q1[1]);
    for (u = 0; u <= L; u += 1.6) {
      var k0 = P(u, t * 0.15), k1 = P(u, t * 0.85);
      R.line(ctx, k0[0], tp, k0[1], k0[0], tp + 1.05, k0[1]);
      R.line(ctx, k1[0], tp, k1[1], k1[0], tp + 1.05, k1[1]);
    }
    ctx.strokeStyle = 'rgba(240,240,232,0.95)'; ctx.lineWidth = Math.max(0.7, lw * 0.6); ctx.stroke();
    ctx.lineWidth = 0.8;
  };
})(window);
