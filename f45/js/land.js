/* ヘリコプター — 地面・ヘリポート・格納庫・木・吹き流し */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, DEG = U.DEG, TAU = U.TAU;
  var PZ = HL.PAD_Z, HALF = 7.5;          /* ヘリポート（コンクリートの四角）半分の大きさ */
  var land = HL.land = { apronR: [], trees: [], specks: [], pebbles: [], lights: [] };

  var P = {}, Q = {}, C = [0, 0, 0], C2 = [0, 0, 0];
  var env = function () { return HL.sky.env; };
  /* 昼の色に、光の色と遠さのかすみをかける */
  function lit(base, dist, out) {
    var e = env();
    out = out || C;
    out[0] = base[0] * e.light * e.lcol[0] / 255;
    out[1] = base[1] * e.light * e.lcol[1] / 255;
    out[2] = base[2] * e.light * e.lcol[2] / 255;
    if (dist > 0) {
      var h = 1 - Math.exp(-dist / 900);
      U.mix(out, e.haze, h * 0.85, out);
    }
    return out;
  }
  land.lit = lit;

  land.init = function () {
    var r = U.rng(9001), i;
    /* ヘリポートのまわりの砂利（でこぼこの丸） */
    this.apronR = [];
    for (i = 0; i < 48; i++) this.apronR.push(12.2 + 0.9 * (U.noise1(i * 0.55 + 3) - 0.5) * 2 + 0.3 * (r() - 0.5));
    /* 遠くの木の列 */
    this.trees = [];
    var x = -420;
    while (x < 520) {
      var gap = r() < 0.12;
      if (!gap) {
        var z = 210 + r() * 170 + 50 * U.noise1(x * 0.01);
        this.trees.push({ x: x, z: z, h: 8 + r() * 6, w: 5 + r() * 4, seed: (r() * 1e6) | 0, tone: r() });
      }
      x += 6 + r() * 12;
    }
    /* 少し近い木 */
    var near = [[44, 104], [52, 112], [37, 118], [-62, 100], [-70, 108], [-55, 115], [90, 130], [-100, 125]];
    for (i = 0; i < near.length; i++) this.trees.push({ x: near[i][0], z: near[i][1], h: 10 + r() * 4, w: 6 + r() * 3, seed: (r() * 1e6) | 0, tone: r() });
    this.trees.sort(function (a, b) { return b.z - a.z; });
    /* 芝の細かいすじ（止まっている絵の中だけ） */
    this.specks = [];
    for (i = 0; i < 800; i++) {
      var sz = 17 + Math.pow(r(), 1.6) * 70, sx = (r() - 0.5) * (30 + sz * 1.3) + sz * 0.12;
      var dd = Math.hypot(sx, sz - PZ);
      if (dd < 12.8) continue;
      this.specks.push(sx, sz, 0.06 + r() * 0.1, r() < 0.5 ? 0 : 1, (r() - 0.5) * 0.5);
    }
    /* 砂利の小石 */
    this.pebbles = [];
    for (i = 0; i < 900; i++) {
      var a = r() * TAU, d = 8.2 + r() * 4.2;
      this.pebbles.push(Math.cos(a) * d * 1.02, PZ + Math.sin(a) * d, 0.02 + r() * 0.045, r());
    }
    /* ヘリポートのふちのライト */
    this.lights = [];
    var L = HALF + 0.35;
    for (i = 0; i < 4; i++) {
      var t = -1 + i * (2 / 3);
      this.lights.push([t * L, PZ - L], [t * L, PZ + L]);
      if (i > 0 && i < 3) this.lights.push([-L, PZ + t * L], [L, PZ + t * L]);
    }
  };

  /* ---------- 地面のグラデーション ---------- */
  function groundY(z) { return cam.oy + cam.F * Math.tan(Math.atan(HL.EYE / z) + cam.pitch); }
  var GZ = [6000, 900, 250, 80, 35, 15, 6];
  var GC = [[132, 156, 112], [116, 150, 86], [104, 146, 70], [92, 140, 60], [86, 134, 56], [80, 126, 52], [74, 118, 48]];
  function drawGround(ctx) {
    var yh = cam.horizonY(), H = V.H;
    if (yh >= H) return;
    var y0 = Math.max(-10, yh - 1);
    var gr = ctx.createLinearGradient(0, y0, 0, H);
    for (var i = 0; i < GZ.length; i++) {
      var y = groundY(GZ[i]), t = (y - y0) / (H - y0);
      if (t < 0 || t > 1) { if (t > 1 && i > 0) { gr.addColorStop(1, U.rgb(lit(GC[i], GZ[i]))); break; } continue; }
      gr.addColorStop(t, U.rgb(lit(GC[i], GZ[i])));
    }
    ctx.fillStyle = gr;
    ctx.fillRect(0, y0, V.W, H - y0);
  }

  /* ---------- 刈った芝のしま ---------- */
  var PTS = [];
  function quad(x0, z0, x1, z1, y) {
    PTS.length = 0; y = y || 0;
    PTS.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
    return PTS;
  }
  function drawStripes(ctx) {
    var e = env();
    ctx.fillStyle = '#e8f8c0';
    var Z = [12, 60, 140, 300];
    for (var b = 0; b < 3; b++) {
      ctx.globalAlpha = [0.08, 0.05, 0.025][b] * e.light;
      ctx.beginPath();
      for (var k = -16; k < 30; k++) {
        var x0 = k * 9 - 2;
        HL.polyPath(ctx, quad(x0, Z[b], x0 + 4.5, Z[b + 1]), true);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawSpecks(ctx) {
    var s = land.specks, cols = [lit([60, 98, 40], 40, [0, 0, 0]), lit([140, 176, 96], 40, [0, 0, 0])];
    for (var c = 0; c < 2; c++) {
      ctx.beginPath();
      for (var i = 0; i < s.length; i += 5) {
        if (s[i + 3] !== c) continue;
        cam.proj(s[i], 0, s[i + 1], P);
        if (P.z < 3 || P.x < -5 || P.x > V.W + 5 || P.y > V.H + 5) continue;
        var h = s[i + 2] * P.s;
        if (h < 0.6) continue;
        ctx.moveTo(P.x, P.y); ctx.lineTo(P.x + s[i + 4] * h, P.y - h);
      }
      ctx.strokeStyle = U.rgb(cols[c], 0.55);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  /* ---------- 木 ---------- */
  function drawTree(ctx, t) {
    cam.proj(t.x, 0, t.z, P);
    if (P.z < 5) return;
    var s = P.s, w = t.w * s, h = t.h * s;
    if (P.x + w < -10 || P.x - w > V.W + 10) return;
    var d = P.z, r = U.rng(t.seed);
    /* 幹 */
    ctx.fillStyle = U.rgb(lit([70, 56, 44], d));
    ctx.fillRect(P.x - w * 0.04, P.y - h * 0.3, w * 0.08, h * 0.31);
    /* 葉のかたまり：暗い色 → 明るい色（左上から日が当たる） */
    var base = t.tone < 0.5 ? [46, 82, 40] : [58, 92, 44];
    var dark = lit(U.mul(base, 0.75, C2), d, [0, 0, 0]), mid = lit(base, d, [0, 0, 0]), hi = lit(U.mul(base, 1.35, C2), d, [0, 0, 0]);
    var n = 7, i, bx = [], by = [], br = [];
    for (i = 0; i < n; i++) {
      var a = r() * TAU, rr = r() * 0.32;
      bx.push(P.x + Math.cos(a) * rr * w * 0.9);
      by.push(P.y - h * (0.6 + 0.16 * Math.sin(a) * rr * 2 + 0.1 * r()));
      br.push(w * (0.26 + 0.14 * r()));
    }
    ctx.fillStyle = U.rgb(dark);
    ctx.beginPath();
    for (i = 0; i < n; i++) { ctx.moveTo(bx[i] + br[i], by[i] + br[i] * 0.15); ctx.arc(bx[i], by[i] + br[i] * 0.15, br[i], 0, TAU); }
    ctx.fill();
    ctx.fillStyle = U.rgb(mid);
    ctx.beginPath();
    for (i = 0; i < n; i++) { var rr2 = br[i] * 0.82; ctx.moveTo(bx[i] - br[i] * 0.12 + rr2, by[i] - br[i] * 0.1); ctx.arc(bx[i] - br[i] * 0.12, by[i] - br[i] * 0.1, rr2, 0, TAU); }
    ctx.fill();
    ctx.fillStyle = U.rgb(hi, 0.8);
    ctx.beginPath();
    for (i = 0; i < n; i += 2) { var rr3 = br[i] * 0.45; ctx.moveTo(bx[i] - br[i] * 0.3 + rr3, by[i] - br[i] * 0.35); ctx.arc(bx[i] - br[i] * 0.3, by[i] - br[i] * 0.35, rr3, 0, TAU); }
    ctx.fill();
  }

  /* ---------- 柵 ---------- */
  function drawFence(ctx) {
    var z = 122, col = lit([110, 110, 104], z);
    ctx.strokeStyle = U.rgb(col);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var x = -150; x <= 190; x += 3) {
      cam.proj(x, 0, z, P); if (P.z < 5 || P.x < -4 || P.x > V.W + 4) continue;
      cam.proj(x, 1.3, z, Q);
      ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.6;
    for (var k = 0; k < 2; k++) {
      var y = 0.55 + k * 0.6;
      ctx.beginPath();
      cam.proj(-150, y, z, P); ctx.moveTo(P.x, P.y);
      cam.proj(190, y, z, Q); ctx.lineTo(Q.x, Q.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 格納庫（灰色の金属の建物） ---------- */
  function drawHangar(ctx) {
    var x0 = -48, x1 = -23, z0 = 76, z1 = 98, hw = 7, hr = 9.4, xm = (x0 + x1) / 2, d = 80;
    var front = lit([200, 204, 208], d, [0, 0, 0]), side = lit([160, 168, 178], d, [0, 0, 0]);
    /* 横の壁（右側、日かげ） */
    HL.fillPoly(ctx, [x1, 0, z0, x1, 0, z1, x1, hw, z1, x1, hw, z0], U.rgb(side));
    /* 横の窓 */
    ctx.fillStyle = U.rgb(lit([60, 72, 88], d));
    for (var w = 0; w < 5; w++) {
      var zz = z0 + 3 + w * 3.8;
      HL.fillPoly(ctx, [x1, 4.2, zz, x1, 4.2, zz + 2, x1, 5.4, zz + 2, x1, 5.4, zz], ctx.fillStyle);
    }
    /* 正面（三角の屋根の形） */
    HL.fillPoly(ctx, [x0, 0, z0, x1, 0, z0, x1, hw, z0, xm, hr, z0, x0, hw, z0], U.rgb(front));
    /* 波板のすじ */
    ctx.strokeStyle = U.rgb(lit([150, 156, 164], d), 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var x = x0 + 0.6; x < x1; x += 0.7) {
      var top = hw + (hr - hw) * (1 - Math.abs(x - xm) / (xm - x0));
      cam.proj(x, 0, z0, P); cam.proj(x, top, z0, Q);
      ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y);
    }
    ctx.stroke();
    /* 大きな扉 */
    var dx0 = x0 + 3, dx1 = x1 - 3, dh = 6;
    HL.fillPoly(ctx, [dx0, 0, z0 - 0.05, dx1, 0, z0 - 0.05, dx1, dh, z0 - 0.05, dx0, dh, z0 - 0.05], U.rgb(lit([132, 140, 150], d)));
    ctx.strokeStyle = U.rgb(lit([92, 98, 108], d));
    ctx.beginPath();
    for (var k = 1; k < 4; k++) {
      var xx = dx0 + (dx1 - dx0) * k / 4;
      cam.proj(xx, 0, z0 - 0.06, P); cam.proj(xx, dh, z0 - 0.06, Q);
      ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y);
    }
    cam.proj(dx0, dh, z0 - 0.06, P); cam.proj(dx1, dh, z0 - 0.06, Q);
    ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y);
    ctx.stroke();
    /* 屋根のふち */
    ctx.strokeStyle = U.rgb(lit([80, 86, 96], d));
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    cam.proj(x0 - 0.3, hw - 0.1, z0 - 0.1, P); ctx.moveTo(P.x, P.y);
    cam.proj(xm, hr + 0.1, z0 - 0.1, P); ctx.lineTo(P.x, P.y);
    cam.proj(x1 + 0.3, hw - 0.1, z0 - 0.1, P); ctx.lineTo(P.x, P.y);
    cam.proj(x1 + 0.3, hw - 0.1, z1, P); ctx.lineTo(P.x, P.y);
    ctx.stroke();
    /* 足もとの影 */
    HL.fillPoly(ctx, [x1, 0, z0, x1 + 2.2, 0, z0 + 1.5, x1 + 2.2, 0, z1, x1, 0, z1], U.rgb(lit([60, 90, 50], d), 0.35));
  }

  /* ---------- ヘリポート ---------- */
  var RING = [];
  function circlePts(cx, cz, r, n, y, arr) {
    arr = arr || []; arr.length = 0;
    for (var i = 0; i < n; i++) { var a = i / n * TAU; arr.push(cx + Math.cos(a) * r, y || 0, cz + Math.sin(a) * r); }
    return arr;
  }
  function drawApron(ctx) {
    var e = env(), n = land.apronR.length;
    /* 車の通り道（格納庫へ） */
    var sand = lit([178, 162, 128], 30, [0, 0, 0]);
    HL.fillPoly(ctx, [-6, 0, 38, -2, 0, 40.5, -22, 0, 76, -27, 0, 76], U.rgb(sand));
    ctx.strokeStyle = U.rgb(lit([140, 124, 96], 40), 0.6); ctx.lineWidth = 1.5;
    ctx.beginPath();
    cam.proj(-4.6, 0, 40, P); ctx.moveTo(P.x, P.y); cam.proj(-23.4, 0, 76, P); ctx.lineTo(P.x, P.y);
    cam.proj(-3.2, 0, 41, P); ctx.moveTo(P.x, P.y); cam.proj(-25.6, 0, 76, P); ctx.lineTo(P.x, P.y);
    ctx.stroke();
    /* 砂利の丸 */
    RING.length = 0;
    for (var i = 0; i < n; i++) { var a = i / n * TAU; RING.push(Math.cos(a) * land.apronR[i], 0, PZ + Math.sin(a) * land.apronR[i]); }
    HL.fillPoly(ctx, RING, U.rgb(sand));
    /* ふちの土の色 */
    ctx.strokeStyle = U.rgb(lit([150, 130, 96], 30), 0.5); ctx.lineWidth = 2;
    HL.polyPath(ctx, RING); ctx.stroke();
    /* 小石 */
    var pb = land.pebbles, c1 = U.rgb(lit([140, 128, 106], 30), 0.7), c2 = U.rgb(lit([212, 202, 180], 30), 0.8);
    for (var c = 0; c < 2; c++) {
      ctx.fillStyle = c ? c2 : c1;
      ctx.beginPath();
      for (i = 0; i < pb.length; i += 4) {
        if ((pb[i + 3] < 0.5) !== (c === 0)) continue;
        cam.proj(pb[i], 0, pb[i + 1], P);
        if (P.z < 2 || P.x < -4 || P.x > V.W + 4 || P.y < -4 || P.y > V.H + 4) continue;
        var r = Math.max(0.5, pb[i + 2] * P.s);
        ctx.moveTo(P.x + r, P.y); ctx.ellipse(P.x, P.y, r, r * 0.4, 0, 0, TAU);
      }
      ctx.fill();
    }
  }
  function drawPad(ctx) {
    var y = 0.15, d = 30;
    var top = lit([196, 194, 188], d, [0, 0, 0]), face = lit([150, 148, 142], d, [0, 0, 0]);
    /* 手前の側面 */
    HL.fillPoly(ctx, [-HALF, 0, PZ - HALF, HALF, 0, PZ - HALF, HALF, y, PZ - HALF, -HALF, y, PZ - HALF], U.rgb(face));
    HL.fillPoly(ctx, [HALF, 0, PZ - HALF, HALF, 0, PZ + HALF, HALF, y, PZ + HALF, HALF, y, PZ - HALF], U.rgb(U.mul(face, 0.9, C2)));
    HL.fillPoly(ctx, [-HALF, 0, PZ - HALF, -HALF, 0, PZ + HALF, -HALF, y, PZ + HALF, -HALF, y, PZ - HALF], U.rgb(U.mul(face, 0.85, C2)));
    /* 上の面：奥ほど少し明るい（空が映る） */
    cam.proj(0, y, PZ - HALF, P); cam.proj(0, y, PZ + HALF, Q);
    var gr = ctx.createLinearGradient(0, P.y, 0, Q.y);
    gr.addColorStop(0, U.rgb(top)); gr.addColorStop(1, U.rgb(U.mix(top, env().hor, 0.25, C2)));
    HL.fillPoly(ctx, quad(-HALF, PZ - HALF, HALF, PZ + HALF, y), gr);
    /* 目地 */
    ctx.strokeStyle = U.rgb(lit([140, 138, 132], d), 0.6); ctx.lineWidth = 1;
    ctx.beginPath();
    for (var k = -1; k <= 1; k++) {
      var v = k * HALF / 1.5 * 1.0;
      if (k === 0) continue;
      cam.proj(v, y, PZ - HALF, P); ctx.moveTo(P.x, P.y); cam.proj(v, y, PZ + HALF, P); ctx.lineTo(P.x, P.y);
      cam.proj(-HALF, y, PZ + v, P); ctx.moveTo(P.x, P.y); cam.proj(HALF, y, PZ + v, P); ctx.lineTo(P.x, P.y);
    }
    ctx.stroke();
    /* しみ（タイヤやオイルのうすいあと） */
    ctx.fillStyle = U.rgb(lit([120, 118, 112], d), 0.18);
    ctx.beginPath();
    cam.proj(-0.4, y, PZ + 0.3, P); ctx.ellipse(P.x, P.y, 2.6 * P.s, 2.6 * P.s * HL.EYE / PZ, 0, 0, TAU);
    ctx.fill();
    /* ふちの白い線 */
    var white = U.rgb(lit([238, 238, 232], d));
    ctx.fillStyle = white;
    var e0 = HALF - 0.15, e1 = HALF - 0.55;
    ctx.beginPath();
    HL.polyPath(ctx, quad(-e0, PZ - e0, e0, PZ - e1, y), true);
    HL.polyPath(ctx, quad(-e0, PZ + e1, e0, PZ + e0, y), true);
    HL.polyPath(ctx, quad(-e0, PZ - e1, -e1, PZ + e1, y), true);
    HL.polyPath(ctx, quad(e1, PZ - e1, e0, PZ + e1, y), true);
    ctx.fill();
    /* 黄色い輪 */
    var yel = U.rgb(lit([236, 196, 52], d));
    var A = circlePts(0, PZ, 5.9, 64, y, []), B = circlePts(0, PZ, 5.4, 64, y, []);
    ctx.beginPath();
    HL.polyPath(ctx, A, true);
    /* 内側は逆回りで穴をあける */
    var Brev = [];
    for (var i = B.length - 3; i >= 0; i -= 3) Brev.push(B[i], B[i + 1], B[i + 2]);
    HL.polyPath(ctx, Brev, true);
    ctx.fillStyle = yel; ctx.fill();
    /* 白い H */
    ctx.beginPath();
    HL.polyPath(ctx, quad(-1.35, PZ - 1.9, -0.8, PZ + 1.9, y), true);
    HL.polyPath(ctx, quad(0.8, PZ - 1.9, 1.35, PZ + 1.9, y), true);
    HL.polyPath(ctx, quad(-0.8, PZ - 0.28, 0.8, PZ + 0.28, y), true);
    ctx.fillStyle = white; ctx.fill();
    /* ふちのライトの台 */
    var L = land.lights, dark = U.rgb(lit([60, 64, 66], d)), glass = U.rgb(lit([150, 190, 150], d));
    for (i = 0; i < L.length; i++) {
      cam.proj(L[i][0], 0, L[i][1], P);
      var s = P.s, w = 0.13 * s, h = 0.22 * s;
      ctx.fillStyle = dark; ctx.fillRect(P.x - w * 0.5, P.y - h, w, h);
      ctx.fillStyle = glass; ctx.beginPath(); ctx.ellipse(P.x, P.y - h, w * 0.55, w * 0.45, 0, Math.PI, TAU); ctx.fill();
    }
  }

  /* 止まっているもの全部（キャッシュに描く） */
  land.drawStatic = function (ctx) {
    var pf = HL.prof, i;
    if (pf) pf('start');
    HL.sky.drawBack(ctx); if (pf) pf('sky');
    HL.sky.drawRidges(ctx); if (pf) pf('ridges');
    drawGround(ctx); if (pf) pf('ground');
    drawStripes(ctx); if (pf) pf('stripes');
    for (i = 0; i < this.trees.length; i++) if (this.trees[i].z > 125) drawTree(ctx, this.trees[i]);
    drawFence(ctx);
    for (i = 0; i < this.trees.length; i++) if (this.trees[i].z <= 125) drawTree(ctx, this.trees[i]);
    if (pf) pf('trees');
    drawHangar(ctx); if (pf) pf('hangar');
    drawSpecks(ctx); if (pf) pf('specks');
    drawApron(ctx); if (pf) pf('apron');
    drawPad(ctx); if (pf) pf('pad');
    if (HL.world && HL.world.drawStatic) HL.world.drawStatic(ctx);
  };

  /* ---------- ライトの光（夕方から） ---------- */
  land.drawLights = function (ctx, on, glow) {
    if (on < 0.01) return;
    var L = this.lights;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < L.length; i++) {
      cam.proj(L[i][0], 0.24, L[i][1], P);
      var r = Math.max(2.5, 0.38 * P.s);
      ctx.globalAlpha = on * (0.8 + 0.2 * Math.sin(i * 1.7 + HL.time * 0.6));
      ctx.drawImage(glow, P.x - r, P.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- 吹き流し ---------- */
  var WS = { x: 10.5, z: 47, h: 6 };
  land.sock = { ang: 0.2, dir: 0, flap: 0 };
  land.updateSock = function (dt, wx, wz) {
    var s = this.sock, sp = Math.hypot(wx, wz);
    var target = U.clamp(0.15 + Math.atan(sp / 4) * 1.05, 0.15, 1.5);
    s.ang = U.damp(s.ang, target, 1.6, dt);
    if (sp > 0.05) {
      var d = Math.atan2(wz, wx), dd = d - s.dir;
      while (dd > Math.PI) dd -= TAU; while (dd < -Math.PI) dd += TAU;
      s.dir += dd * (1 - Math.exp(-2 * dt));
    }
    s.sp = sp;
  };
  var SP = [];
  land.drawSock = function (ctx) {
    var s = this.sock, t = HL.time;
    cam.proj(WS.x, 0, WS.z, P); cam.proj(WS.x, WS.h, WS.z, Q);
    if (P.z < 2 || P.x < -80 || P.x > V.W + 120) return;
    var pole = lit([226, 226, 222], 40);
    ctx.strokeStyle = U.rgb(pole); ctx.lineWidth = Math.max(1, 0.09 * P.s);
    ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); ctx.stroke();
    /* 筒：6つの輪の列。風が弱いと垂れ、強いとまっすぐ */
    var n = 6, len = 2.8, x = WS.x, y = WS.h - 0.1, z = WS.z;
    SP.length = 0;
    var fl = (0.25 + 0.75 * U.clamp((s.sp || 0) / 6, 0, 1));
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      var a = s.ang * (1 - 0.35 * u * (1 - s.ang / 1.5)) + Math.sin(t * 7 * fl + u * 4) * 0.06 * u * fl;
      var dir = s.dir + Math.sin(t * 5.3 + u * 3) * 0.12 * u * fl;
      var dx = Math.cos(dir) * Math.sin(a), dz = Math.sin(dir) * Math.sin(a), dy = -Math.cos(a);
      if (i > 0) { x += dx * len / n; y += dy * len / n; z += dz * len / n; }
      cam.proj(x, y, z, Q);
      SP.push(Q.x, Q.y, Q.s * (0.32 - 0.18 * u));
    }
    var orange = U.rgb(lit([236, 96, 40], 40)), white = U.rgb(lit([240, 236, 230], 40));
    for (i = 0; i < n; i++) {
      var ax = SP[i * 3], ay = SP[i * 3 + 1], ar = SP[i * 3 + 2], bx = SP[i * 3 + 3], by = SP[i * 3 + 4], br = SP[i * 3 + 5];
      var nx = -(by - ay), ny = bx - ax, nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      ctx.fillStyle = i % 2 ? white : orange;
      ctx.beginPath();
      ctx.moveTo(ax + nx * ar, ay + ny * ar); ctx.lineTo(bx + nx * br, by + ny * br);
      ctx.lineTo(bx - nx * br, by - ny * br); ctx.lineTo(ax - nx * ar, ay - ny * ar);
      ctx.closePath(); ctx.fill();
    }
    /* 口の輪 */
    ctx.strokeStyle = U.rgb(lit([90, 90, 90], 40)); ctx.lineWidth = Math.max(1, 0.04 * P.s);
    ctx.beginPath(); ctx.moveTo(SP[0] - (SP[4] - SP[1]) * 0, SP[1] - SP[2]); ctx.lineTo(SP[0], SP[1] + SP[2]); ctx.stroke();
  };
  land.HALF = HALF;
})(window);
