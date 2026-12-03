/* ヘリコプター — 立体の機体（ななめ・うしろから見るとき用。横から近くで見るときは heli.js の絵を使う） */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, TAU = U.TAU;
  /* 機体の座標：x 前, y 上, z 右（右側＝はじめに見る人の方） */
  var M = HL.model = { verts: [], faces: [], lines: [], decals: [] };

  /* ---------- 横から見た輪郭（heli.js の絵と同じ線）---------- */
  function bez(p0, p1, p2, p3, n, out) {
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
                u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
    }
  }
  function curveY(pts, x) {
    pts.sort(function (a, b) { return a[0] - b[0]; });
    if (x <= pts[0][0]) return pts[0][1];
    for (var i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) { var a = pts[i - 1], b = pts[i], t = (x - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * t; }
    }
    return pts[pts.length - 1][1];
  }
  var TOP = [], BOT = [], COWL = [];
  bez([2.78, 1.28], [2.82, 1.75], [2.55, 2.08], [2.05, 2.22], 16, TOP);
  bez([2.05, 2.22], [1.6, 2.34], [1.2, 2.36], [0.9, 2.36], 10, TOP);
  TOP.push([-1.3, 2.33]);
  bez([-1.3, 2.33], [-1.75, 2.32], [-2.15, 2.22], [-2.5, 2.08], 10, TOP);
  bez([2.78, 1.28], [2.6, 0.92], [2.0, 0.8], [1.3, 0.8], 14, BOT);
  BOT.push([-1.15, 0.86]);
  bez([-1.15, 0.86], [-1.55, 1.0], [-2.0, 1.5], [-2.5, 1.56], 12, BOT);
  bez([0.98, 2.35], [0.7, 2.62], [0.35, 2.75], [-0.1, 2.79], 10, COWL);
  COWL.push([-1.15, 2.81]);
  bez([-1.15, 2.81], [-1.62, 2.79], [-1.9, 2.62], [-2.1, 2.2], 10, COWL);

  function hwAt(x) {
    var w = 0.79;
    if (x > 1.75) w *= Math.sqrt(U.clamp((2.84 - x) / 1.09, 0, 1));
    if (x < -1.1) w = U.lerp(0.79, 0.27, U.smooth(-1.1, -2.48, x));
    return Math.max(0.03, w);
  }
  var NEXP = 2 / 2.6;   /* 断面のまるさ（四角に近い楕円） */
  function sp(v) { return v < 0 ? -Math.pow(-v, NEXP) : Math.pow(v, NEXP); }
  /* 表面の横の位置（z）：高さ y のところ */
  function zSurf(x, y) {
    var t = curveY(TOP, x), b = curveY(BOT, x), yc = (t + b) / 2, hb = (t - b) / 2;
    var u = U.clamp(Math.abs(y - yc) / hb, 0, 0.999);
    var s = Math.pow(u, 1 / NEXP), c = Math.sqrt(Math.max(0, 1 - s * s));
    return hwAt(x) * Math.pow(c, NEXP);
  }

  var V3 = [];
  function vtx(x, y, z) { V3.push(x, y, z); return V3.length / 3 - 1; }
  function face(idx, mat, cull) { M.faces.push({ i: idx, mat: mat, cull: cull !== false, d: 0, col: '' }); }

  M.build = function () {
    V3 = []; this.faces = []; this.lines = []; this.decals = [];
    var NS = 18, j, i, ring = [], prev = null;
    /* 胴体 */
    var XS = [2.8, 2.76, 2.66, 2.5, 2.28, 2.0, 1.62, 1.15, 0.6, 0.0, -0.6, -1.15, -1.6, -2.0, -2.3, -2.48];
    var rings = [];
    for (i = 0; i < XS.length; i++) {
      var x = XS[i], t = curveY(TOP, x), b = curveY(BOT, x), yc = (t + b) / 2, hb = (t - b) / 2, hw = hwAt(x);
      if (i === 0) { hb = 0.03; hw = 0.03; }
      ring = [];
      for (j = 0; j < NS; j++) {
        var a = j / NS * TAU;
        ring.push(vtx(x, yc + hb * sp(Math.sin(a)), hw * sp(Math.cos(a))));
      }
      rings.push(ring);
    }
    for (i = 0; i < rings.length - 1; i++) {
      for (j = 0; j < NS; j++) {
        var j2 = (j + 1) % NS, A = rings[i][j], B = rings[i][j2], C = rings[i + 1][j2], D = rings[i + 1][j];
        var cx = (XS[i] + XS[i + 1]) / 2, cy = (V3[A * 3 + 1] + V3[B * 3 + 1] + V3[C * 3 + 1] + V3[D * 3 + 1]) / 4;
        var cz = (V3[A * 3 + 2] + V3[B * 3 + 2] + V3[C * 3 + 2] + V3[D * 3 + 2]) / 4;
        var mat = 'body';
        if (cy < 1.1 || (cx > 2.2 && cy < 1.22)) mat = 'belly';
        if (cx > 1.45 && cy > 1.52 && cx < 2.75) mat = 'glass';
        if (cx > 1.95 && cy > 0.95 && cy < 1.28 && Math.abs(cz) > 0.12) mat = 'glass';
        face([A, D, C, B], mat);
      }
    }
    /* 後ろのふた */
    var last = rings[rings.length - 1], cap = [];
    for (j = NS - 1; j >= 0; j--) cap.push(last[j]);
    face(cap, 'body');
    /* エンジンのおおい（上半分だけ） */
    var CX = [0.98, 0.75, 0.4, 0.0, -0.55, -1.15, -1.6, -1.9, -2.08], NC = 9, cr = [];
    for (i = 0; i < CX.length; i++) {
      var x2 = CX[i], top = curveY(COWL, x2), bot = 2.26, hw2 = 0.5 * Math.sqrt(U.clamp((top - bot) / 0.5, 0.15, 1));
      var r2 = [];
      for (j = 0; j < NC; j++) {
        var a2 = j / (NC - 1) * Math.PI;
        r2.push(vtx(x2, bot + (top - bot) * sp(Math.sin(a2)), hw2 * sp(Math.cos(a2))));
      }
      cr.push(r2);
    }
    for (i = 0; i < cr.length - 1; i++) {
      for (j = 0; j < NC - 1; j++) face([cr[i][j], cr[i + 1][j], cr[i + 1][j + 1], cr[i][j + 1]], 'cowl');
    }
    var cf = [], cb = [];
    for (j = 0; j < NC; j++) { cf.push(cr[0][NC - 1 - j]); cb.push(cr[cr.length - 1][j]); }
    face(cf, 'cowl'); face(cb, 'dark');
    /* 尾の棒（細くなる筒） */
    var BX = [-2.3, -4.5, -6.78], BY = [1.83, 1.9, 1.965], BR = [0.27, 0.19, 0.11], NB = 10, br = [];
    for (i = 0; i < 3; i++) {
      var r3 = [];
      for (j = 0; j < NB; j++) { var a3 = j / NB * TAU; r3.push(vtx(BX[i], BY[i] + BR[i] * Math.sin(a3), BR[i] * Math.cos(a3))); }
      br.push(r3);
    }
    for (i = 0; i < 2; i++) for (j = 0; j < NB; j++) {
      var k2 = (j + 1) % NB;
      face([br[i][j], br[i + 1][j], br[i + 1][k2], br[i][k2]], 'boom');
    }
    var bc = [];
    for (j = NB - 1; j >= 0; j--) bc.push(br[2][j]);
    face(bc, 'boom');
    /* 縦の尾翼（両面） */
    var fin = [[-6.12, 2.05], [-6.8, 3.08], [-7.0, 3.14], [-7.34, 3.06], [-7.02, 1.98]], fi = [];
    for (i = 0; i < fin.length; i++) fi.push(vtx(fin[i][0], fin[i][1], 0));
    face(fi, 'fin', false);
    var ven = [[-6.42, 1.9], [-6.8, 1.33], [-7.08, 1.3], [-6.96, 1.92]], vi = [];
    for (i = 0; i < ven.length; i++) vi.push(vtx(ven[i][0], ven[i][1], 0));
    face(vi, 'fin', false);
    /* 水平の尾翼と、両はしの板 */
    face([vtx(-5.42, 1.95, -1.1), vtx(-5.42, 1.95, 1.1), vtx(-6.22, 1.95, 1.1), vtx(-6.22, 1.95, -1.1)], 'body', false);
    var ep = [[-5.72, 1.64], [-6.02, 1.62], [-6.32, 2.3], [-6.04, 2.33]];
    for (var sd = -1; sd <= 1; sd += 2) {
      var e1 = [];
      for (i = 0; i < ep.length; i++) e1.push(vtx(ep[i][0], ep[i][1], sd * 1.1));
      face(e1, 'fin', false);
    }
    /* スキッド・脚・マスト（線） */
    for (sd = -1; sd <= 1; sd += 2) {
      this.lines.push({ i: [vtx(-2.05, 0.065, sd * 1.12), vtx(2.15, 0.065, sd * 1.12), vtx(2.4, 0.13, sd * 1.12), vtx(2.6, 0.42, sd * 1.12)], w: 0.095, mat: 'metal' });
      this.lines.push({ i: [vtx(1.08, 0.07, sd * 1.12), vtx(1.05, 0.5, sd * 1.04), vtx(1.0, 0.76, sd * 0.74), vtx(0.96, 0.82, 0)], w: 0.085, mat: 'metal' });
      this.lines.push({ i: [vtx(-0.95, 0.07, sd * 1.12), vtx(-0.92, 0.5, sd * 1.04), vtx(-0.86, 0.79, sd * 0.74), vtx(-0.82, 0.85, 0)], w: 0.085, mat: 'metal' });
    }
    this.lines.push({ i: [vtx(0, 2.76, 0), vtx(0, 3.14, 0)], w: 0.16, mat: 'dark' });
    this.lines.push({ i: [vtx(-6.92, 1.34, 0), vtx(-7.15, 1.24, 0), vtx(-7.38, 1.2, 0)], w: 0.04, mat: 'metal' });
    /* 窓と帯（表面に貼る） */
    var door = [[1.2, 2.22], [1.4, 1.62], [0.42, 1.6], [0.36, 1.66], [0.36, 2.16], [0.42, 2.22]];
    var rear = [[0.06, 2.18], [0.06, 1.62], [0.0, 1.58], [-0.86, 1.6], [-0.95, 1.66], [-1.1, 2.1], [-1.04, 2.18]];
    var stripe = [];
    for (i = 0; i <= 12; i++) { var sx = 2.62 - i * (5.0 / 12); stripe.push([sx, stripeY(sx, true)]); }
    for (i = 12; i >= 0; i--) { var sx2 = 2.62 - i * (5.0 / 12); stripe.push([sx2, stripeY(sx2, false)]); }
    for (sd = -1; sd <= 1; sd += 2) {
      this.decal(door, sd, 'glass');
      this.decal(rear, sd, 'glass');
      this.decal(stripe, sd, 'stripe');
      /* 尾の棒の帯 */
      var bs = [];
      for (i = 0; i <= 4; i++) { var bx = -2.3 - i * 1.12; bs.push(boomPt(bx, 0.55, sd)); }
      for (i = 4; i >= 0; i--) { var bx2 = -2.3 - i * 1.12; bs.push(boomPt(bx2, 0.15, sd)); }
      this.decals.push({ i: bs, side: sd, mat: 'stripe' });
    }
    this.verts = new Float32Array(V3);
    this.nv = V3.length / 3;
    this.sx = new Float32Array(this.nv); this.sy = new Float32Array(this.nv); this.sz = new Float32Array(this.nv);
    this.wx = new Float32Array(this.nv); this.wy = new Float32Array(this.nv); this.wz = new Float32Array(this.nv);
  };
  function stripeY(x, top) {
    /* heli.js の帯と同じ形 */
    var y;
    if (x > 1.6) y = top ? U.lerp(1.36, 1.5, (x - 1.6) / 1.4) : U.lerp(1.22, 1.38, (x - 1.6) / 1.4);
    else if (x > -1.6) y = top ? U.lerp(1.5, 1.36, (x + 1.6) / 3.2) : U.lerp(1.34, 1.22, (x + 1.6) / 3.2);
    else y = top ? U.lerp(1.62, 1.5, (x + 3) / 1.4) : U.lerp(1.45, 1.34, (x + 3) / 1.4);
    return y;
  }
  function boomPt(x, v, sd) {
    var t = (-2.3 - x) / 4.48, yc = U.lerp(1.83, 1.965, t), r = U.lerp(0.27, 0.11, t);
    var a = (v - 0.5) * 1.2;
    return vtx(x, yc + r * Math.sin(a) * 0.6 - 0.04, sd * (r * Math.cos(a * 0.6) + 0.006));
  }
  M.decal = function (pts, sd, mat) {
    var idx = [];
    for (var i = 0; i < pts.length; i++) idx.push(vtx(pts[i][0], pts[i][1], sd * (zSurf(pts[i][0], pts[i][1]) + 0.008)));
    this.decals.push({ i: idx, side: sd, mat: mat });
  };

  /* ---------- 描く ---------- */
  var ORDER = [], P = {};
  M.draw = function (ctx, H, alpha, light) {
    var n = this.nv, v = this.verts, i, k;
    var FW = light.FW, UP = light.UP, RT = light.RT;
    var ox = H.x, oy = H.y, oz = H.z, vk = H.k || 1;
    var minS = 1e9;
    /* 頂点：機体 → 世界 → 画面 */
    for (i = 0; i < n; i++) {
      var lx = v[i * 3] * vk, ly = v[i * 3 + 1] * vk, lz = v[i * 3 + 2] * vk;
      var wx = ox + FW[0] * lx + UP[0] * ly + RT[0] * lz, wy = oy + FW[1] * lx + UP[1] * ly + RT[1] * lz, wz = oz + FW[2] * lx + UP[2] * ly + RT[2] * lz;
      this.wx[i] = wx; this.wy[i] = wy; this.wz[i] = wz;
      cam.proj(wx, wy, wz, P);
      this.sx[i] = P.x; this.sy[i] = P.y; this.sz[i] = P.z;
      if (P.s < minS) minS = P.s;
    }
    var small = minS < 6;
    var pal = H.paint, e = HL.sky.env, LK = e.light, LC = e.lcol;
    var L = light.L, ex = cam.ex, ey = cam.ey, ez = cam.ez;
    ORDER.length = 0;
    var F = this.faces;
    for (k = 0; k < F.length; k++) {
      var f = F[k], id = f.i, a0 = id[0], a1 = id[1], a2 = id[2];
      /* 面の向き */
      var ux = this.wx[a1] - this.wx[a0], uy = this.wy[a1] - this.wy[a0], uz = this.wz[a1] - this.wz[a0];
      var vx = this.wx[a2] - this.wx[a0], vy = this.wy[a2] - this.wy[a0], vz = this.wz[a2] - this.wz[a0];
      if (ux * ux + uy * uy + uz * uz < 1e-6 && id.length > 3) { a1 = id[2]; a2 = id[3];
        ux = this.wx[a1] - this.wx[a0]; uy = this.wy[a1] - this.wy[a0]; uz = this.wz[a1] - this.wz[a0];
        vx = this.wx[a2] - this.wx[a0]; vy = this.wy[a2] - this.wy[a0]; vz = this.wz[a2] - this.wz[a0]; }
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nl < 1e-9) continue;
      nx /= nl; ny /= nl; nz /= nl;
      var cx = 0, cy = 0, cz = 0, sd = 0;
      for (var j = 0; j < id.length; j++) { cx += this.wx[id[j]]; cy += this.wy[id[j]]; cz += this.wz[id[j]]; sd += this.sz[id[j]]; }
      cx /= id.length; cy /= id.length; cz /= id.length; sd /= id.length;
      var tx = ex - cx, ty = ey - cy, tz = ez - cz, tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
      var facing = (nx * tx + ny * ty + nz * tz) / tl;
      if (f.cull && facing < 0) continue;   /* 裏の面は描かない */
      if (!f.cull && facing < 0) { nx = -nx; ny = -ny; nz = -nz; }
      f.d = sd;
      f.col = shade(f.mat, pal, nx, ny, nz, L, tx / tl, ty / tl, tz / tl, LK, LC);
      ORDER.push(f);
    }
    var Ls = this.lines;
    for (k = 0; k < Ls.length; k++) {
      var ln = Ls[k], dsum = 0;
      for (j = 0; j < ln.i.length; j++) dsum += this.sz[ln.i[j]];
      ln.d = dsum / ln.i.length; ln.line = true;
      ORDER.push(ln);
    }
    if (!small) {
      var Ds = this.decals;
      for (k = 0; k < Ds.length; k++) {
        var dc = Ds[k];
        /* 見えている側だけ */
        var sxw = RT[0] * dc.side, syw = RT[1] * dc.side, szw = RT[2] * dc.side;
        var c0 = dc.i[0], dvx = ex - this.wx[c0], dvy = ey - this.wy[c0], dvz = ez - this.wz[c0];
        if (sxw * dvx + syw * dvy + szw * dvz <= 0) continue;
        var ds = 0;
        for (j = 0; j < dc.i.length; j++) ds += this.sz[dc.i[j]];
        dc.d = ds / dc.i.length - 0.05; dc.line = false; dc.decal = true;
        var nn = -dc.side;
        dc.col = shade(dc.mat, pal, -RT[0] * nn, -RT[1] * nn, -RT[2] * nn, L, dvx, dvy, dvz, LK, LC);
        ORDER.push(dc);
      }
    }
    ORDER.sort(function (a, b) { return b.d - a.d; });
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    var sx = this.sx, sy = this.sy, s0 = cam.F / Math.max(1, this.sz[0]);
    for (k = 0; k < ORDER.length; k++) {
      var o = ORDER[k], ii = o.i;
      if (o.line) {
        ctx.strokeStyle = matLine(o.mat, LK, LC);
        ctx.lineWidth = Math.max(0.7, o.w * vk * cam.F / Math.max(1, o.d));
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx[ii[0]], sy[ii[0]]);
        for (j = 1; j < ii.length; j++) ctx.lineTo(sx[ii[j]], sy[ii[j]]);
        ctx.stroke();
        continue;
      }
      ctx.beginPath(); ctx.moveTo(sx[ii[0]], sy[ii[0]]);
      for (j = 1; j < ii.length; j++) ctx.lineTo(sx[ii[j]], sy[ii[j]]);
      ctx.closePath();
      ctx.fillStyle = o.col; ctx.fill();
      if (!o.decal) { ctx.strokeStyle = o.col; ctx.lineWidth = 0.8; ctx.stroke(); }
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    ctx.globalAlpha = 1;
  };

  var SC = [0, 0, 0];
  function shade(mat, pal, nx, ny, nz, L, vx, vy, vz, LK, LC) {
    var base;
    switch (mat) {
      case 'belly': base = pal.belly; break;
      case 'stripe': base = pal.stripe; break;
      case 'fin': base = pal.fin; break;
      case 'cowl': base = pal.body; break;
      case 'boom': base = pal.body; break;
      case 'dark': base = [40, 40, 44]; break;
      case 'glass': base = [42, 54, 68]; break;
      default: base = pal.body;
    }
    var dif = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    var k = 0.88 + 0.3 * ny + 0.28 * dif;
    if (mat === 'cowl') k *= 0.96;
    var lk = LK * (0.85 + 0.15 * dif);
    SC[0] = base[0] * k * lk * LC[0] / 255; SC[1] = base[1] * k * lk * LC[1] / 255; SC[2] = base[2] * k * lk * LC[2] / 255;
    /* つや：太陽の光の照り返し、ガラスは空の映りこみ */
    var hx = L[0] + vx, hy = L[1] + vy, hz = L[2] + vz, hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
    var spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), 28) * (mat === 'glass' ? 0.8 : 0.45) * LK;
    if (mat === 'glass') {
      var refl = 0.25 + 0.35 * Math.max(0, ny);
      var sky = HL.sky.env.mid;
      SC[0] += (sky[0] - SC[0]) * refl; SC[1] += (sky[1] - SC[1]) * refl; SC[2] += (sky[2] - SC[2]) * refl;
    }
    SC[0] += (255 * LC[0] / 255 - SC[0]) * spec; SC[1] += (255 * LC[1] / 255 - SC[1]) * spec; SC[2] += (255 * LC[2] / 255 - SC[2]) * spec;
    return U.rgb(SC);
  }
  function matLine(mat, LK, LC) {
    var b = mat === 'metal' ? [160, 164, 170] : [56, 58, 64];
    return U.rgb([b[0] * LK * LC[0] / 255, b[1] * LK * LC[1] / 255, b[2] * LK * LC[2] / 255]);
  }
})(window);
