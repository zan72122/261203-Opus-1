/* 輪転印刷機 — 画面とカメラ（一点透視：奥行き方向にだけ縮む。円筒の端面はそのまま円に見える）
   世界の座標（メートル）：x＝紙が流れる向き（左→右）、y＝上、z＝奥（カメラは手前の z<0 側の高い通路から見下ろす） */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U;
  var V = RP.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.6e6 };

  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    var w = g.innerWidth || 1024, h = g.innerHeight || 768;
    var d = Math.min(g.devicePixelRatio || 1, 2);
    var lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.6, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'medium';
    cam.apply();
  };

  /* カメラ
     ショット：目標点 (tx,ty,tz) を画面の (0.5W, ay*H) に、tz の奥行きで横 vw m・縦 vh m が入るように。
     カメラは目標点から 高さ hy 上・dz 手前。 */
  var cam = RP.cam = {
    x: 0, y: 4, z: -6, f: 1000, px: 0, py: 0,
    shot: { tx: 2, ty: 1.2, tz: 0, vw: 7, vh: 5, ay: 0.55, hy: 2.6, dz: 5.5 },
    apply: function () {
      var s = cam.shot, W = V.W, H = V.H;
      cam.x = s.tx; cam.y = s.ty + s.hy; cam.z = s.tz - s.dz;
      /* たて長の画面では、横を少し切って機械を大きく見せる */
      var sa = s.vw / s.vh, a = W / H, pt = Math.max(0, Math.min(1, (1.15 - a) / 0.3));
      var vw = s.vw * (a < sa ? 1 + (Math.pow(a / sa, 0.6) - 1) * pt : 1);
      cam.f = Math.min(W / vw, H / s.vh) * s.dz;
      cam.px = W * 0.5;
      cam.py = s.ay * H - cam.f * s.hy / s.dz;
    },
    k: function (z) { var d = z - cam.z; return cam.f / (d < 0.05 ? 0.05 : d); },
    sx: function (x, z) { var d = z - cam.z; return cam.px + cam.f * (x - cam.x) / (d < 0.05 ? 0.05 : d); },
    sy: function (y, z) { var d = z - cam.z; return cam.py - cam.f * (y - cam.y) / (d < 0.05 ? 0.05 : d); },
    /* 画面の点 → 奥行き z の面の上の (x,y) */
    unx: function (sx, z) { return cam.x + (sx - cam.px) * (z - cam.z) / cam.f; },
    uny: function (sy, z) { return cam.y - (sy - cam.py) * (z - cam.z) / cam.f; }
  };

  /* ショットの補間（大きさは対数で） */
  cam.blend = function (a, b, t, out) {
    out = out || {};
    for (var k in a) {
      if (k === 'vw' || k === 'vh' || k === 'dz') out[k] = Math.exp(U.lerp(Math.log(a[k]), Math.log(b[k]), t));
      else out[k] = U.lerp(a[k], b[k], t);
    }
    return out;
  };

  /* ---------- 立体の小道具 ---------- */
  var D = RP.draw = {};
  /* 面 (x0..x1, y0..y1) を奥行き z に */
  D.rectZ = function (ctx, x0, y0, x1, y1, z) {
    var a = cam.sx(x0, z), b = cam.sx(x1, z), c = cam.sy(y1, z), d = cam.sy(y0, z);
    ctx.rect(a, c, b - a, d - c);
  };
  D.mv = function (ctx, x, y, z) { ctx.moveTo(cam.sx(x, z), cam.sy(y, z)); };
  D.ln = function (ctx, x, y, z) { ctx.lineTo(cam.sx(x, z), cam.sy(y, z)); };
  /* 水平面（y 一定）の四角 */
  D.flat = function (ctx, x0, x1, y, z0, z1) {
    D.mv(ctx, x0, y, z0); D.ln(ctx, x1, y, z0); D.ln(ctx, x1, y, z1); D.ln(ctx, x0, y, z1); ctx.closePath();
  };
  /* 縦の面（x 一定） */
  D.side = function (ctx, x, y0, y1, z0, z1) {
    D.mv(ctx, x, y0, z0); D.ln(ctx, x, y1, z0); D.ln(ctx, x, y1, z1); D.ln(ctx, x, y0, z1); ctx.closePath();
  };
  /* 箱。col＝[r,g,b]、見える面だけ塗る。opt.front=false で前面を塗らない */
  D.box = function (ctx, x0, x1, y0, y1, z0, z1, col, opt) {
    opt = opt || {};
    var L = RP.light.c;
    if (cam.x < x0) { ctx.fillStyle = U.lit(col, opt.ks || 0.78, L); ctx.beginPath(); D.side(ctx, x0, y0, y1, z0, z1); ctx.fill(); }
    else if (cam.x > x1) { ctx.fillStyle = U.lit(col, opt.ks || 0.78, L); ctx.beginPath(); D.side(ctx, x1, y0, y1, z0, z1); ctx.fill(); }
    if (cam.y > y1) { ctx.fillStyle = U.lit(col, opt.kt || 1.1, L); ctx.beginPath(); D.flat(ctx, x0, x1, y1, z0, z1); ctx.fill(); }
    else if (cam.y < y0) { ctx.fillStyle = U.lit(col, 0.6, L); ctx.beginPath(); D.flat(ctx, x0, x1, y0, z0, z1); ctx.fill(); }
    if (opt.front !== false) { ctx.fillStyle = U.lit(col, opt.kf || 0.92, L); ctx.beginPath(); D.rectZ(ctx, x0, y0, x1, y1, z0); ctx.fill(); }
  };


  /* 箱の画面上の範囲（さわる所の判定用） */
  D.sbox = function (x0, x1, y0, y1, z0, z1, pad) {
    var a = 1e9, b = 1e9, c = -1e9, d = -1e9, xs = [x0, x1], ys = [y0, y1], zs = [z0, z1];
    for (var i = 0; i < 2; i++) for (var j = 0; j < 2; j++) for (var k = 0; k < 2; k++) {
      var sx = cam.sx(xs[i], zs[k]), sy = cam.sy(ys[j], zs[k]);
      if (sx < a) a = sx; if (sx > c) c = sx; if (sy < b) b = sy; if (sy > d) d = sy;
    }
    pad = pad || 0;
    return { x0: a - pad, y0: b - pad, x1: c + pad, y1: d + pad };
  };
  /* 縦の面（z 一定）に絵を貼る（左上・右上・左下の3点の写し） */
  D.texV = function (ctx, img, x0, y0, x1, y1, z) {
    var dpr = V.dpr, ax = cam.sx(x0, z), ay = cam.sy(y1, z), bx = cam.sx(x1, z), by = cam.sy(y0, z);
    ctx.drawImage(img, ax, ay, bx - ax, by - ay);
  };
  /* 3点（画面）に絵を写す：p0＝絵の左上、p1＝右上、p2＝左下 */
  D.tri = function (ctx, img, p0x, p0y, p1x, p1y, p2x, p2y) {
    var dpr = V.dpr, w = img.width, h = img.height;
    ctx.setTransform(dpr * (p1x - p0x) / w, dpr * (p1y - p0y) / w, dpr * (p2x - p0x) / h, dpr * (p2y - p0y) / h, dpr * p0x, dpr * p0y);
    ctx.drawImage(img, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  /* 水平な面 (x0..x1, 高さ y, z0..z1) に絵を貼る。絵の左右＝x、絵の上＝奥（z1）。奥行きの帯に分けて近似 */
  D.texFlat = function (ctx, img, su, sv, sw, sh, x0, x1, y, z0, z1, ns) {
    var dpr = V.dpr;
    /* 面の形で切り抜く（帯の近似で、はしが段々にならないように） */
    ctx.save();
    ctx.beginPath(); D.flat(ctx, x0, x1, y, z0, z1); ctx.clip();
    if (!ns) {
      var hp = Math.abs(cam.sy(y, z0) - cam.sy(y, z1));
      ns = U.clamp(Math.round(hp / 26), 1, 8);
    }
    for (var i = 0; i < ns; i++) {
      var za = z0 + (z1 - z0) * i / ns, zb = z0 + (z1 - z0) * (i + 1) / ns;
      var va = sv + sh * (1 - i / ns), vb = sv + sh * (1 - (i + 1) / ns);
      var Cx = cam.sx(x0, zb), Cy = cam.sy(y, zb), Dx = cam.sx(x1, zb), Dy = cam.sy(y, zb), Ax = cam.sx(x0, za), Ay = cam.sy(y, za);
      var dv = va - vb;
      ctx.setTransform(dpr * (Dx - Cx) / sw, dpr * (Dy - Cy) / sw, dpr * (Ax - Cx) / dv, dpr * (Ay - Cy) / dv, dpr * Cx, dpr * Cy);
      ctx.drawImage(img, su, vb, sw, dv, -sw * 0.04, -0.15, sw * 1.08, dv + 0.4);
    }
    ctx.restore();
  };

  /* 円筒（軸は z 向き、中心 (x,y)、半径 r、z0..z1）。
     st: { body:[r,g,b], cap:[r,g,b], shine:0..1, a: 回転角, marks: fn(ctx, cx, cy, R, a) } */
  var tmpG = null;
  D.cyl = function (ctx, x, y, r, z0, z1, st) {
    var k0 = cam.k(z0), k1 = cam.k(z1);
    var c0x = cam.sx(x, z0), c0y = cam.sy(y, z0), r0 = r * k0;
    var c1x = cam.sx(x, z1), c1y = cam.sy(y, z1), r1 = r * k1;
    var L = RP.light.c, b = st.body;
    var dx = c1x - c0x, dy = c1y - c0y, Ld = Math.sqrt(dx * dx + dy * dy);
    if (Ld > r0 - r1 + 0.3) {
      var phi = Math.atan2(dy, dx), al = Math.acos(U.clamp((r0 - r1) / Ld, -1, 1));
      var a1 = phi + al, a2 = phi - al;
      ctx.beginPath();
      ctx.moveTo(c0x + r0 * Math.cos(a1), c0y + r0 * Math.sin(a1));
      ctx.lineTo(c1x + r1 * Math.cos(a1), c1y + r1 * Math.sin(a1));
      ctx.arc(c1x, c1y, r1, a1, a2, true);
      ctx.lineTo(c0x + r0 * Math.cos(a2), c0y + r0 * Math.sin(a2));
      ctx.arc(c0x, c0y, r0, a2, a1, false);
      ctx.closePath();
      if (r0 > 2.5 && !st.flat) {
        /* 胴の陰影：軸に直角の向きにグラデーション（上から光） */
        var nx = -Math.sin(phi), ny = Math.cos(phi);
        if (ny > 0) { nx = -nx; ny = -ny; }
        var gx0 = c0x + nx * r0, gy0 = c0y + ny * r0, gx1 = c0x - nx * r0, gy1 = c0y - ny * r0;
        var gr = ctx.createLinearGradient(gx0, gy0, gx1, gy1), sh = st.shine || 0;
        gr.addColorStop(0, U.lit(b, 0.62, L));
        gr.addColorStop(0.22, U.lit(b, 1.0 + 0.25 * sh, L));
        gr.addColorStop(0.3, U.lit(b, 1.05 + 0.6 * sh, L));
        gr.addColorStop(0.42, U.lit(b, 0.95 + 0.1 * sh, L));
        gr.addColorStop(1, U.lit(b, 0.45, L));
        ctx.fillStyle = gr;
      } else ctx.fillStyle = U.lit(b, 0.85, L);
      ctx.fill();
    }
    /* 手前の端面 */
    if (st.noCap) return;
    ctx.beginPath(); ctx.arc(c0x, c0y, r0, 0, U.TAU);
    ctx.fillStyle = U.lit(st.cap || b, st.kc || 0.8, L);
    ctx.fill();
    if (st.marks && r0 > 1.5) st.marks(ctx, c0x, c0y, r0, st.a || 0, st);
  };
})(window);
