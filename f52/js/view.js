/* はしご車の放水 — 画面とカメラ
   カメラは広場に立つ人の目（高さ1.5m）に固定したピンホール。正面（+z）を水平に見る。
   ズームや見上げは「像面の切り抜き」を変えるだけ（シフトレンズと同じ）なので、
   縦の線はまっすぐのまま、遠近もくずれない。像面の座標 u=(x-ex)/z, v=(y-ey)/z。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U;
  var V = HS.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.6e6 };

  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    var w = g.innerWidth || 1024, h = g.innerHeight || 768;
    var d = Math.min(g.devicePixelRatio || 1, 2);
    /* 画素数の上限（重くなりすぎないように） */
    var lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.5, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'medium';
    cam.k = V.dpr;
    if (V.onResize) V.onResize();
  };

  var cam = HS.cam = {
    ex: 0, ey: 1.5,          /* 目の位置（z=0） */
    f: 1000, ox: 0, oy: 0,   /* 像面 → 画面：sx = ox + f*u, sy = oy - f*v（CSS px） */
    my: 1,                   /* 1：ふつう、-1：地面に映った像（y を反転） */
    k: 1, tx: 0, ty: 0,      /* いま描いている面の画素の倍率と、左右・上下のずらし */

    /* 像面の長方形 [u0,u1]×[v0,v1] が画面に入るように（横は少しはみ出してよい：slack） */
    fit: function (r, out) {
      out = out || {};
      var W = V.W, H = V.H, fw = W / (r.u1 - r.u0), fh = H / (r.v1 - r.v0);
      var f = Math.min(fh, fw * (r.slack || 1));
      var vis = W / f, cu;
      if (vis >= r.u1 - r.u0) cu = (r.u0 + r.u1) * 0.5;
      else cu = r.u0 + vis * 0.5 + (r.u1 - r.u0 - vis) * (r.ax === undefined ? 0.5 : r.ax);
      var visV = H / f, cv;
      if (visV >= r.v1 - r.v0) cv = r.v0 + (r.v1 - r.v0) * (r.ay === undefined ? 0.5 : r.ay) + (visV - (r.v1 - r.v0)) * ((r.ay === undefined ? 0.5 : r.ay) - 0.5);
      else cv = (r.v0 + r.v1) * 0.5;
      out.f = f; out.ox = W * 0.5 - f * cu; out.oy = H * 0.5 + f * cv;
      return out;
    },
    set: function (fr) { cam.f = fr.f; cam.ox = fr.ox; cam.oy = fr.oy; },

    P: function (x, y, z, o) {
      var iz = 1 / z;
      o.x = cam.ox + cam.f * (x - cam.ex) * iz;
      o.y = cam.oy - cam.f * (cam.my * y - cam.ey) * iz;
      o.s = cam.f * iz;
      return o;
    },
    /* 奥行き z の縦の面に、世界の (x, y)[m] で描けるようにする */
    plane: function (ctx, z) {
      var s = cam.f / z, k = cam.k;
      ctx.setTransform(k * s, 0, 0, -k * s * cam.my, k * (cam.ox - s * cam.ex + cam.tx), k * (cam.oy + s * cam.ey + cam.ty));
    },
    /* 画面の CSS px で描く */
    screen: function (ctx) { ctx.setTransform(cam.k, 0, 0, cam.k, cam.k * cam.tx, cam.k * cam.ty); },
    sx2u: function (sx) { return (sx - cam.ox) / cam.f; },
    sy2v: function (sy) { return (cam.oy - sy) / cam.f; },
    u2sx: function (u) { return cam.ox + cam.f * u; },
    v2sy: function (v) { return cam.oy - cam.f * v; }
  };
})(window);
