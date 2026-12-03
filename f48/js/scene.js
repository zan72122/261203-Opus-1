/* 閘門 — まわりの景色：畑・道・木・家・管制塔・門の機械室・街灯・係船柱・さく・信号 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam, D = LK.D, C = LK.colors;
  var SC = LK.scene = { far: [], near: [], lowLand: [], fields: [] };
  var tmp = {};
  var HAZE = U.hex('#c9d8dc');

  /* 遠いほど空気の色に（見学台あたりからの距離で） */
  function hazed(c, x, y, z) {
    var dx = x + 5, dz = z + 30, d = Math.sqrt(dx * dx + dz * dz);
    return U.mix3(c, HAZE, 0.85 * (1 - Math.exp(-d / 1400)));
  }
  SC.hazed = hazed;

  /* ---------- 木の絵 ---------- */
  var treeSp = [];
  function makeTree(kind, seed, hz) {
    var w = kind === 1 ? 64 : 128, h = 160, c = U.mk(w, h), x = c.getContext('2d'), r = U.rng(seed);
    var base = kind === 1 ? [0.30, 0.45, 0.22] : kind === 2 ? [0.36, 0.52, 0.24] : [0.33, 0.49, 0.22];
    /* みき */
    x.fillStyle = '#5a4634'; x.fillRect(w / 2 - (kind === 1 ? 2.5 : 4), h * 0.62, kind === 1 ? 5 : 8, h * 0.38);
    var n = kind === 1 ? 26 : 30;
    for (var i = 0; i < n; i++) {
      var cx, cy, rr;
      if (kind === 1) { cy = 12 + r() * 112; cx = w / 2 + (r() - 0.5) * 30 * Math.sin(Math.PI * (cy - 4) / 130); rr = 9 + r() * 8; }
      else { var a = r() * U.TAU, d = Math.sqrt(r()); cx = w / 2 + Math.cos(a) * d * 40; cy = 62 + Math.sin(a) * d * 40; rr = 14 + r() * 14; }
      var lit = 0.75 + 0.45 * (1 - (cy / h)) + (cx < w / 2 ? 0.08 : -0.05) + (r() - 0.5) * 0.15;
      var col = U.mul3(base, lit), dark = U.mul3(base, lit * 0.62);
      var gr = x.createRadialGradient(cx - rr * 0.3, cy - rr * 0.35, rr * 0.1, cx, cy, rr);
      gr.addColorStop(0, U.css(U.mix3(col, [0.75, 0.85, 0.45], 0.18))); gr.addColorStop(0.7, U.css(col)); gr.addColorStop(1, U.css(dark));
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, rr, 0, U.TAU); x.fill();
    }
    if (hz > 0) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = U.css(HAZE, hz); x.fillRect(0, 0, w, h); }
    return c;
  }

  /* ---------- 雲の絵 ---------- */
  var cloudSp = [];
  function makeCloud(seed) {
    var c = U.mk(256, 128), x = c.getContext('2d'), r = U.rng(seed);
    for (var i = 0; i < 34; i++) {
      var cx = 40 + r() * 176, cy = 70 - Math.sin(Math.PI * (cx - 40) / 176) * (20 + r() * 26) + r() * 14, rr = 14 + r() * 22;
      var gr = x.createRadialGradient(cx - rr * 0.2, cy - rr * 0.45, rr * 0.1, cx, cy, rr);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.65, 'rgba(244,247,250,0.85)'); gr.addColorStop(1, 'rgba(214,224,234,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, rr, 0, U.TAU); x.fill();
    }
    /* 平らな底 */
    x.globalCompositeOperation = 'destination-out';
    var fade = x.createLinearGradient(0, 84, 0, 104); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = fade; x.fillRect(0, 84, 256, 44);
    return c;
  }

  /* ---------- 置くもの ---------- */
  function Tree(x, y, z, hgt, kind, seed) { this.x = x; this.y = y; this.z = z; this.h = hgt; this.kind = kind; this.seed = seed; }
  var L = R.sun;
  Tree.prototype.draw = function (ctx) {
    cam.proj(this.x, this.y, this.z, tmp);
    if (tmp.z < 3) return;
    /* 地面に落ちる影（太陽と反対へのびる） */
    if (tmp.z < 700) {
      var sh = this.h * 0.55 / L[1], cx = this.x - L[0] * sh * 0.6, cz = this.z - L[2] * sh * 0.6, rr = this.h * (this.kind === 1 ? 0.16 : 0.3);
      var sx0 = tmp.sx, sy0 = tmp.sy, s0 = tmp.s;
      cam.proj(cx, this.y + 0.05, cz, tmp);
      var dy = cam.y - this.y, kk = Math.max(0.15, dy / Math.sqrt(dy * dy + tmp.z * tmp.z));
      ctx.fillStyle = 'rgba(30,50,20,0.22)';
      ctx.beginPath(); ctx.ellipse(tmp.sx, tmp.sy, rr * tmp.s * 1.25, rr * tmp.s * kk * 1.1, 0, 0, U.TAU); ctx.fill();
      tmp.sx = sx0; tmp.sy = sy0; tmp.s = s0;
    }
    var d = tmp.z, band = d > 900 ? 2 : d > 300 ? 1 : 0;
    var sp = treeSp[band * 3 + this.kind], hh = this.h * tmp.s, ww = hh * sp.width / sp.height;
    if (hh < 1.5) return;
    ctx.drawImage(sp, tmp.sx - ww / 2, tmp.sy - hh * 0.98, ww, hh);
  };

  function Box(x0, x1, y0, y1, z0, z1, col, roof, opt) {
    this.x0 = x0; this.x1 = x1; this.y0 = y0; this.y1 = y1; this.z0 = z0; this.z1 = z1; this.col = col; this.roof = roof; this.o = opt || {};
    this.x = (x0 + x1) / 2; this.y = y1; this.z = (z0 + z1) / 2;
  }
  var bp = new Float64Array(30);
  function q4(a) { for (var i = 0; i < a.length; i++) bp[i] = a[i]; return bp; }
  Box.prototype.draw = function (ctx) {
    var x0 = this.x0, x1 = this.x1, y0 = this.y0, y1 = this.y1, z0 = this.z0, z1 = this.z1, c = hazed(this.col, this.x, this.y, this.z), o = this.o;
    /* 地面の影 */
    if (!o.noShadow) {
      var t = (y1 + (this.roof || 0) * 0.5 - y0) / L[1], ox = -L[0] * t, oz = -L[2] * t;
      ctx.beginPath();
      R.path(ctx, q4([x0, y0 + 0.05, z0, x1, y0 + 0.05, z0, x1 + ox, y0 + 0.05, z0 + oz, x0 + ox, y0 + 0.05, z0 + oz]), 4);
      R.path(ctx, q4([x1, y0 + 0.05, z0, x1, y0 + 0.05, z1, x1 + ox, y0 + 0.05, z1 + oz, x1 + ox, y0 + 0.05, z0 + oz]), 4);
      R.path(ctx, q4([x0, y0 + 0.05, z1, x1, y0 + 0.05, z1, x1 + ox, y0 + 0.05, z1 + oz, x0 + ox, y0 + 0.05, z1 + oz]), 4);
      R.path(ctx, q4([x0, y0 + 0.05, z0, x0, y0 + 0.05, z1, x0 + ox, y0 + 0.05, z1 + oz, x0 + ox, y0 + 0.05, z0 + oz]), 4);
      ctx.fillStyle = 'rgba(30,45,25,0.22)'; ctx.fill('nonzero');
    }
    var faces = [
      [-1, 0, 0, [x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0]],
      [1, 0, 0, [x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1]],
      [0, 0, -1, [x0, y0, z0, x0, y1, z0, x1, y1, z0, x1, y0, z0]],
      [0, 0, 1, [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]]
    ];
    for (var i = 0; i < 4; i++) {
      var F = faces[i];
      if (!R.facing(F[0], F[1], F[2], F[3][0], F[3][1], F[3][2])) continue;
      R.fillS(ctx, q4(F[3]), 4, R.shade(c, R.lit(F[0], F[1], F[2])));
      if (o.win) windows(ctx, F, o);
    }
    var rh = this.roof || 0, rc = hazed(o.roofCol || [0.55, 0.25, 0.2], this.x, this.y, this.z);
    if (rh <= 0) {
      R.fillS(ctx, q4([x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1]), 4, R.shade(o.topCol ? hazed(o.topCol, this.x, y1, this.z) : c, R.lit(0, 1, 0)));
      return;
    }
    /* 切妻屋根（棟は x の向き） */
    var zc = (z0 + z1) / 2, e = 0.5, top = y1 + rh;
    var sl = rh / ((z1 - z0) / 2 + e), nn = 1 / Math.sqrt(1 + sl * sl);
    if (R.facing(-1, 0, 0, x0, y1, z0)) R.fillS(ctx, q4([x0, y1, z0, x0, y1, z1, x0, top, zc]), 3, R.shade(c, R.lit(-1, 0, 0)));
    if (R.facing(1, 0, 0, x1, y1, z0)) R.fillS(ctx, q4([x1, y1, z0, x1, top, zc, x1, y1, z1]), 3, R.shade(c, R.lit(1, 0, 0)));
    if (R.facing(0, nn, -sl * nn, x0, top, zc)) R.fillS(ctx, q4([x0 - e, y1 - 0.2, z0 - e, x1 + e, y1 - 0.2, z0 - e, x1 + e, top, zc, x0 - e, top, zc]), 4, R.shade(rc, R.lit(0, nn, -sl * nn)));
    if (R.facing(0, nn, sl * nn, x0, top, zc)) R.fillS(ctx, q4([x0 - e, y1 - 0.2, z1 + e, x0 - e, top, zc, x1 + e, top, zc, x1 + e, y1 - 0.2, z1 + e]), 4, R.shade(rc, R.lit(0, nn, sl * nn)));
  };
  function windows(ctx, F, o) {
    var p = F[3], nx = F[0], nz = F[2], y0 = p[1], y1 = Math.max(p[4], p[7], p[10]);
    /* 下のへりの2点 */
    var ax = p[0], az = p[2], bx, bz;
    if (p[4] === y0) { bx = p[3]; bz = p[5]; } else { bx = p[9]; bz = p[11]; }
    var len = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)), cnt = Math.max(1, Math.round(len / (o.wgap || 3.2)));
    var floors = Math.max(1, Math.round((y1 - y0) / (o.fh || 3)));
    ctx.beginPath();
    for (var f = 0; f < floors; f++) {
      var wy0 = y0 + (y1 - y0) * (f + 0.35) / floors, wy1 = y0 + (y1 - y0) * (f + 0.78) / floors;
      for (var i = 0; i < cnt; i++) {
        var u0 = (i + 0.3) / cnt, u1 = (i + 0.7) / cnt;
        var X0 = U.lerp(ax, bx, u0) + nx * 0.03, X1 = U.lerp(ax, bx, u1) + nx * 0.03, Z0 = U.lerp(az, bz, u0) + nz * 0.03, Z1 = U.lerp(az, bz, u1) + nz * 0.03;
        R.path(ctx, q4([X0, wy0, Z0, X1, wy0, Z1, X1, wy1, Z1, X0, wy1, Z0]), 4);
      }
    }
    ctx.fillStyle = o.glass || 'rgba(40,52,64,0.85)'; ctx.fill();
  }

  /* 柱（街灯・信号のさお）：下 (x,y,z) から高さ h */
  function Pole(x, y, z, h, kind) { this.x = x; this.y = y; this.z = z; this.h = h; this.kind = kind; }
  Pole.prototype.draw = function (ctx) {
    cam.proj(this.x, this.y, this.z, tmp);
    if (tmp.z < 3) return;
    var s = tmp.s, x0 = tmp.sx, y0 = tmp.sy;
    cam.proj(this.x, this.y + this.h, this.z, tmp);
    ctx.strokeStyle = this.kind === 'sig' ? '#2a2d30' : '#5d646b';
    ctx.lineWidth = Math.max(0.8, 0.22 * s);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(tmp.sx, tmp.sy); ctx.stroke();
    if (this.kind === 'lamp') {
      /* 腕と灯具 */
      var hx = tmp.sx, hy = tmp.sy;
      cam.proj(this.x + 1.2, this.y + this.h + 0.2, this.z + (this.z > 10 ? -1.2 : 1.2), tmp);
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tmp.sx, tmp.sy); ctx.stroke();
      ctx.fillStyle = '#e9ecee'; var r = Math.max(1, 0.35 * s);
      ctx.fillRect(tmp.sx - r * 1.4, tmp.sy - r * 0.3, r * 2.8, r * 0.9);
    } else if (this.kind === 'sig') {
      /* 信号：黒い板に赤と青（緑）のランプ */
      var bx = tmp.sx, by = tmp.sy, w = Math.max(3, 0.9 * s), hh = Math.max(6, 2.0 * s);
      ctx.fillStyle = '#1e2124'; ctx.fillRect(bx - w / 2, by, w, hh);
      var red = SC.signal[this.which] !== 'go', rr = w * 0.36;
      lamp(ctx, bx, by + hh * 0.28, rr, red ? '#ff3b2f' : '#3a1210', red);
      lamp(ctx, bx, by + hh * 0.72, rr, red ? '#0c2a1a' : '#3dff8a', !red);
    }
  };
  function lamp(ctx, x, y, r, col, on) {
    if (on) {
      var gr = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
      gr.addColorStop(0, col); gr.addColorStop(0.25, col.length === 7 ? col + '88' : col); gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r * 5, 0, U.TAU); ctx.fill();
    }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
  }
  SC.signal = { low: 'stop', up: 'stop' };

  /* 係船柱（岸壁の小さな黒い柱）を並べて一度に描く */
  function Bollards(list) { this.list = list; this.x = list[0][0]; this.y = D.yTop; this.z = list[0][2]; this.flat = true; }
  Bollards.prototype.draw = function (ctx) {
    ctx.fillStyle = '#2b2e31';
    for (var i = 0; i < this.list.length; i++) {
      var b = this.list[i];
      cam.proj(b[0], b[1], b[2], tmp);
      if (tmp.z < 3) continue;
      var w = 0.7 * tmp.s, h = 0.75 * tmp.s;
      if (w < 0.8) continue;
      ctx.fillRect(tmp.sx - w / 2, tmp.sy - h, w, h);
      ctx.beginPath(); ctx.ellipse(tmp.sx, tmp.sy - h, w * 0.7, w * 0.3, 0, 0, U.TAU); ctx.fill();
    }
  };

  /* さく（柱と2本の横棒） */
  function Fence(x0, x1, y, z, col) { this.x0 = x0; this.x1 = x1; this.y = y; this.z = z; this.x = (x0 + x1) / 2; this.col = col; this.flat = true; }
  Fence.prototype.draw = function (ctx) {
    ctx.beginPath();
    R.line(ctx, this.x0, this.y + 1.1, this.z, this.x1, this.y + 1.1, this.z);
    R.line(ctx, this.x0, this.y + 0.55, this.z, this.x1, this.y + 0.55, this.z);
    for (var x = this.x0; x <= this.x1; x += 2.5) R.line(ctx, x, this.y, this.z, x, this.y + 1.1, this.z);
    ctx.strokeStyle = this.col; ctx.lineWidth = Math.max(0.7, cam.f / 1600); ctx.stroke(); ctx.lineWidth = 0.8;
  };

  /* 門を動かす油圧シリンダー（岸の上の支点から扉の上へ） */
  function Ram(gate, side) { this.g = gate; this.s = side; var zh = side ? D.Wc : 0; this.x = gate.xh + 6; this.y = D.yTop; this.z = zh + (side ? 4 : -4); }
  Ram.prototype.draw = function (ctx) {
    var gt = this.g, s = this.s, q = gt.corners(s), zh = s ? D.Wc : 0, sg = s ? 1 : -1;
    /* 扉の上の、蝶番から 4.5m のところ */
    var ax = gt.xh + gt.dir[0] * 4.5, az = zh + gt.dir[1] * 4.5, ay = D.gateTop + 0.4;
    var px = gt.xh + 7.5, pz = zh + sg * 3.4, py = D.yTop + 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath(); R.line(ctx, px, py, pz, U.lerp(px, ax, 0.55), U.lerp(py, ay, 0.55), U.lerp(pz, az, 0.55));
    ctx.strokeStyle = '#47718c'; ctx.lineWidth = Math.max(1.5, 0.5 * cam.f / Math.max(10, R.depth(px, py, pz))); ctx.stroke();
    ctx.beginPath(); R.line(ctx, U.lerp(px, ax, 0.5), U.lerp(py, ay, 0.5), U.lerp(pz, az, 0.5), ax, ay, az);
    ctx.strokeStyle = '#d8dde2'; ctx.lineWidth = Math.max(1, 0.24 * cam.f / Math.max(10, R.depth(px, py, pz))); ctx.stroke();
    ctx.lineCap = 'butt'; ctx.lineWidth = 0.8;
  };

  /* ---------- 地面の多角形（土地の上に重ねる：道・畑） ---------- */
  function poly(list, pts, c, flat) { list.push({ p: pts, n: pts.length / 3, c: c, style: null, x: pts[0], z: pts[2] }); }

  SC.build = function () {
    var r = U.rng(2026), i, x, z, Wc = D.Wc, Lc = D.Lc, yT = D.yTop, yG = D.yLowG, T = D.T;
    var x0 = D.xS0, x1 = D.xS1;
    for (i = 0; i < 3; i++) for (var k = 0; k < 3; k++) treeSp.push(makeTree(k, 31 + k * 7 + i, i === 0 ? 0 : i === 1 ? 0.28 : 0.55));
    for (i = 0; i < 3; i++) cloudSp.push(makeCloud(90 + i));
    var far = SC.far, near = SC.near, fl = SC.fields;
    function hy(x) { return x >= x0 ? yT : x <= x1 ? yG : yG + (yT - yG) * (x - x1) / (x0 - x1); }

    /* --- 畑のつぎはぎ（向こう岸の高い土地・低い土地） --- */
    var FC = ['#8fb35e', '#a8c46a', '#7aa54f', '#c9c46a', '#b9a46a', '#9fbf74', '#d6c27a', '#86ad5a', '#a39066'];
    var zs = [62], zz = 62;
    while (zz < 1500) { zz += 40 + r() * 70 * (1 + zz / 300); zs.push(zz); }
    for (var zi = 0; zi < zs.length - 1; zi++) {
      var xx = -1500;
      while (xx < 1600) {
        var w = 50 + r() * 110 * (1 + zs[zi] / 400), xa = xx, xb = Math.min(1600, xx + w);
        xx = xb + 4 + zs[zi] / 120;
        if (xa < x0 && xb > x1) continue;   /* 坂のところはあける */
        var yA = hy(xa), yB = hy(xb);
        if (yA !== yB) continue;
        var cc = U.hex(FC[Math.floor(r() * FC.length)]);
        poly(fl, [xa, yA + 0.02, zs[zi] + 2, xb, yA + 0.02, zs[zi] + 2, xb, yA + 0.02, zs[zi + 1] - 2, xa, yA + 0.02, zs[zi + 1] - 2], cc);
      }
    }
    /* --- 道（アスファルト）--- */
    var asph = U.hex('#6f7276');
    poly(fl, [x0, yT + 0.03, 36, 1600, yT + 0.03, 36, 1600, yT + 0.03, 42, x0, yT + 0.03, 42], asph);
    poly(fl, [x1, yG + 0.03, 36, x0, yT + 0.03, 36, x0, yT + 0.03, 42, x1, yG + 0.03, 42], asph);
    poly(fl, [-1500, yG + 0.03, 36, x1, yG + 0.03, 36, x1, yG + 0.03, 42, -1500, yG + 0.03, 42], asph);
    poly(SC.nearFlat = [], [x0, yT + 0.03, -16, 1600, yT + 0.03, -16, 1600, yT + 0.03, -10, x0, yT + 0.03, -10], asph);
    poly(SC.nearFlat, [x1, yG + 0.03, -16, x0, yT + 0.03, -16, x0, yT + 0.03, -10, x1, yG + 0.03, -10], asph);
    poly(SC.nearFlat, [-1500, yG + 0.03, -16, x1, yG + 0.03, -16, x1, yG + 0.03, -10, -1500, yG + 0.03, -10], asph);
    /* 手前の芝生：刈ったあとのしま模様 */
    var mow = U.hex('#87b05e');
    for (z = -19; z > -100; z -= 9) {
      poly(SC.nearFlat, [x0 + 3, yT + 0.02, z, 900, yT + 0.02, z, 900, yT + 0.02, z - 4.5, x0 + 3, yT + 0.02, z - 4.5], mow);
      poly(SC.nearFlat, [x1 - 3, yG + 0.02, z, -900, yG + 0.02, z, -900, yG + 0.02, z - 4.5, x1 - 3, yG + 0.02, z - 4.5], mow);
    }
    /* 岸のふちの黄色い線 */
    poly(SC.nearFlat, [x0, yT + 0.04, -0.45, Lc + 60, yT + 0.04, -0.45, Lc + 60, yT + 0.04, 0, x0, yT + 0.04, 0], C.yellow);
    poly(fl, [x0, yT + 0.04, Wc, Lc + 60, yT + 0.04, Wc, Lc + 60, yT + 0.04, Wc + 0.45, x0, yT + 0.04, Wc + 0.45], C.yellow);

    /* --- 向こう岸のもの --- */
    for (x = -12; x < Lc + 70; x += 30) far.push(new Pole(x, yT, Wc + T - 1, 9, 'lamp'));
    for (x = Lc + 100; x < 900; x += 45) far.push(new Pole(x, yT, Wc + T - 1, 9, 'lamp'));
    far.push(new Fence(x0, Lc + 60, yT, Wc + T + 0.3, 'rgba(235,238,236,0.9)'));
    var bl = [];
    for (x = 8; x < Lc; x += 16) bl.push([x, yT, Wc + 1.2]);
    far.push(new Bollards(bl));
    /* ポプラ並木 */
    for (x = -8; x < 1100; x += 11 + r() * 7) if (r() < 0.85) far.push(new Tree(x, yT, 50 + r() * 3, 15 + r() * 5, 1, 0));
    for (x = -1400; x < x1 - 10; x += 12 + r() * 10) if (r() < 0.8) far.push(new Tree(x, yG, 50 + r() * 3, 14 + r() * 5, 1, 0));
    /* 畑の中の木立ち */
    for (i = 0; i < 90; i++) {
      x = -1300 + r() * 2800; z = 90 + Math.pow(r(), 1.3) * 1300;
      if (x > x1 - 20 && x < x0 + 20) continue;
      var n = 1 + Math.floor(r() * 5);
      for (var j = 0; j < n; j++) far.push(new Tree(x + (r() - 0.5) * 30, hy(x), z + (r() - 0.5) * 20, 9 + r() * 7, r() < 0.3 ? 1 : (r() < 0.5 ? 0 : 2), 0));
    }
    /* 農家 */
    var HC = [[0.93, 0.91, 0.86], [0.86, 0.82, 0.74], [0.95, 0.93, 0.9]], RC = [[0.55, 0.22, 0.18], [0.35, 0.36, 0.4], [0.5, 0.3, 0.2]];
    for (i = 0; i < 16; i++) {
      x = -1000 + r() * 2200; z = 110 + r() * 900;
      if (x > x1 - 30 && x < x0 + 30) continue;
      var bw = 9 + r() * 8, bd = 7 + r() * 4, bh = 5 + r() * 3, yb = hy(x);
      far.push(new Box(x, x + bw, yb, yb + bh, z, z + bd, HC[i % 3], 3 + r() * 2, { roofCol: RC[i % 3], win: 1, wgap: 3 }));
      if (r() < 0.6) far.push(new Box(x + bw + 3, x + bw + 15, yb, yb + 6, z - 2, z + 8, [0.62, 0.32, 0.24], 2.5, { roofCol: [0.4, 0.4, 0.42] }));
    }
    /* 低い土地の村と教会 */
    for (i = 0; i < 18; i++) {
      x = -560 + r() * 330; z = 70 + r() * 220;
      far.push(new Box(x, x + 8 + r() * 6, yG, yG + 6 + r() * 4, z, z + 7 + r() * 4, HC[i % 3], 3 + r() * 1.5, { roofCol: RC[(i + 1) % 3], win: 1, wgap: 2.8 }));
    }
    far.push(new Box(-420, -380, yG, yG + 11, 180, 196, [0.92, 0.9, 0.85], 6, { roofCol: [0.36, 0.37, 0.42], win: 1, wgap: 5, fh: 6 }));
    far.push(new Box(-436, -424, yG, yG + 30, 182, 194, [0.92, 0.9, 0.85], 0, { topCol: [0.36, 0.37, 0.42], win: 1, wgap: 6, fh: 7 }));
    far.push(new Spire(-430, yG + 30, 188, 14));
    /* 門の機械室（向こう岸） */
    far.push(new Box(-10, -3, yT, yT + 3.2, Wc + 3, Wc + 6.5, [0.88, 0.86, 0.8], 1.2, { roofCol: [0.3, 0.42, 0.55], win: 1, wgap: 3.5 }));
    far.push(new Box(Lc + D.recess + 2, Lc + D.recess + 9, yT, yT + 3.2, Wc + 3, Wc + 6.5, [0.88, 0.86, 0.8], 1.2, { roofCol: [0.3, 0.42, 0.55], win: 1, wgap: 3.5 }));
    far.push(new Ram(D.gates.low, 1)); far.push(new Ram(D.gates.up, 1));

    /* --- 手前のもの --- */
    for (x = -12; x < Lc + 70; x += 30) near.push(new Pole(x, yT, -T + 1, 9, 'lamp'));
    var bn = [];
    for (x = 8; x < Lc; x += 16) bn.push([x, yT, -1.2]);
    near.push(new Bollards(bn));
    near.push(new Box(-10, -3, yT, yT + 3.2, -6.5, -3, [0.88, 0.86, 0.8], 1.2, { roofCol: [0.3, 0.42, 0.55], win: 1, wgap: 3.5 }));
    near.push(new Box(Lc + D.recess + 2, Lc + D.recess + 9, yT, yT + 3.2, -6.5, -3, [0.88, 0.86, 0.8], 1.2, { roofCol: [0.3, 0.42, 0.55], win: 1, wgap: 3.5 }));
    near.push(new Ram(D.gates.low, 0)); near.push(new Ram(D.gates.up, 0));
    /* 管制塔（ガラスの部屋がのった塔）：向こう岸の道の先 */
    far.push(new Box(66, 82, yT, yT + 8, 46, 56, [0.9, 0.88, 0.83], 0, { win: 1, wgap: 3, fh: 4, topCol: [0.6, 0.6, 0.6] }));
    far.push(new Box(70, 78, yT + 8, yT + 17, 48, 54, [0.9, 0.88, 0.83], 0, { win: 1, wgap: 2.6, fh: 3, topCol: [0.6, 0.6, 0.6], noShadow: true }));
    far.push(new Box(68.5, 79.5, yT + 17, yT + 20.5, 46.8, 55.2, [0.24, 0.34, 0.42], 0, { topCol: [0.85, 0.85, 0.83], noShadow: true }));
    /* 手前の駐車場と車 */
    SC.nearFlat.push({ p: [176, yT + 0.03, -30, 206, yT + 0.03, -30, 206, yT + 0.03, -17, 176, yT + 0.03, -17], n: 4, c: U.hex('#8a8d90'), style: null });
    var CARC = [[0.85, 0.15, 0.15], [0.95, 0.95, 0.95], [0.15, 0.35, 0.75], [0.95, 0.75, 0.1], [0.2, 0.55, 0.3]];
    for (i = 0; i < 5; i++) {
      var cx0 = 178 + i * 5.5;
      near.push(new Box(cx0, cx0 + 2.0, yT, yT + 0.9, -28, -23.6, CARC[i], 0, { topCol: CARC[i] }));
      near.push(new Box(cx0 + 0.2, cx0 + 1.8, yT + 0.9, yT + 1.5, -27, -24.8, [0.3, 0.35, 0.4], 0, { topCol: CARC[i], noShadow: true }));
    }
    /* 信号 */
    var sl = new Pole(-13, yT, -1.6, 6.5, 'sig'); sl.which = 'low'; near.push(sl);
    var su = new Pole(Lc + D.recess + 12, yT, -1.6, 6.5, 'sig'); su.which = 'up'; near.push(su);
    /* 手前の木 */
    for (i = 0; i < 26; i++) {
      x = 30 + r() * 600; z = -24 - r() * 40;
      /* 操作台（ハンドル・浮き輪の台・宝物の棚）と駐車場のまわりはあける */
      if (x < 215 || (x > 170 && x < 215)) { x += 190; z -= 30; }
      near.push(new Tree(x, yT, z, 9 + r() * 6, r() < 0.4 ? 2 : 0, 0));
    }
    for (i = 0; i < 14; i++) { x = -500 + r() * 420; z = -22 - r() * 60; near.push(new Tree(x, yG, z, 10 + r() * 6, r() < 0.4 ? 2 : 0, 0)); }
    /* 坂（土手）の木と、下の運河の岸の木 */
    for (i = 0; i < 22; i++) {
      x = x1 + 4 + r() * (x0 - x1 - 8); z = -80 - r() * 70;
      near.push(new Tree(x, hy(x), z, 8 + r() * 5, r() < 0.5 ? 2 : 0, 0));
      x = x1 + 4 + r() * (x0 - x1 - 8); z = Wc + 14 + r() * 60;
      far.push(new Tree(x, hy(x), z, 8 + r() * 5, r() < 0.5 ? 2 : 0, 0));
    }
    for (x = -420; x < x1 - 50; x += 14 + r() * 16) { if (r() < 0.7) near.push(new Tree(x, yG, -20 - r() * 6, 9 + r() * 5, r() < 0.5 ? 2 : 0, 0)); }

    /* 雲 */
    SC.clouds = [];
    for (i = 0; i < 9; i++) SC.clouds.push({ az: -1.6 + i * 0.5 + r() * 0.3, el: 0.06 + r() * 0.12, s: 0.6 + r() * 0.7, k: i % 3 });
  };

  /* 教会の塔の先 */
  function Spire(x, y, z, h) { this.x = x; this.y = y; this.z = z; this.h = h; }
  Spire.prototype.draw = function (ctx) {
    var c = hazed([0.36, 0.37, 0.42], this.x, this.y, this.z), x = this.x, y = this.y, z = this.z, h = this.h, w = 6;
    R.fillS(ctx, [x - w, y, z - w, x + w, y, z - w, x, y + h, z], 3, R.shade(c, R.lit(0, 0.4, -0.9)));
    R.fillS(ctx, [x - w, y, z - w, x, y + h, z, x - w, y, z + w], 3, R.shade(c, R.lit(-0.9, 0.4, 0)));
  };

  /* ---------- 描く ---------- */
  SC.drawClouds = function (ctx, t) {
    for (var i = 0; i < SC.clouds.length; i++) {
      var c = SC.clouds[i];
      cam.dir(c.az + t * 0.0012, c.el, tmp);
      if (tmp.z <= 0) continue;
      var w = cam.f * 0.55 * c.s, h = w * 0.5;
      if (tmp.sx < -w || tmp.sx > cam.W + w) continue;
      ctx.globalAlpha = 0.92;
      ctx.drawImage(cloudSp[c.k], tmp.sx - w / 2, tmp.sy - h * 0.75, w, h);
    }
    ctx.globalAlpha = 1;
  };
  SC.drawFields = function (ctx, list) {
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (!f.style) f.style = R.shade(hazed(f.c, f.p[0], f.p[1], f.p[2]), R.lit(0, 1, 0));
      R.fillS(ctx, f.p, f.n, f.style);
    }
  };
  var order = [];
  function drawSorted(ctx, list) {
    order.length = 0;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      cam.toCam(o.x, o.y, o.z, tmp);
      if (tmp.z < -40) continue;
      o._d = tmp.z;
      order.push(o);
    }
    order.sort(function (a, b) { return b._d - a._d; });
    for (i = 0; i < order.length; i++) order[i].draw(ctx);
  }
  SC.drawFar = function (ctx) { drawSorted(ctx, SC.far); };
  SC.drawNear = function (ctx) { SC.drawFields(ctx, SC.nearFlat); drawSorted(ctx, SC.near); };
})(window);
