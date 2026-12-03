/* 潜水艦の浮上 — 画面とカメラ（岸の岩の上、海面から 12m の高さで沖を見る） */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U;
  var V = SB.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.6e6 };

  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    var w = g.innerWidth || 1024, h = g.innerHeight || 768;
    var d = Math.min(g.devicePixelRatio || 1, 2);
    var q = parseFloat(SB.param('q', '0')) || 0;
    if (q > 0) V.quality = q;
    /* 画素数の上限（重くなりすぎないように） */
    var lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.6, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'medium';
    cam.fit();
  };

  /* ピンホールカメラ（傾けずにレンズを上下にずらす＝縦の線はまっすぐ）。
     x：右、y：上、z：沖へ。目は (0, h, 0)。 */
  var cam = SB.cam = {
    h: 12, f: 1000, cx: 0, yh: 0, W: 1, H: 1,
    fit: function () {
      var W = V.W, H = V.H;
      cam.W = W; cam.H = H;
      cam.f = W >= H ? Math.min(W * 1.42, H * 2.15) : W * 1.62;
      cam.cx = W * 0.5;
      cam.yh = H * (W >= H ? 0.37 : 0.42);
    },
    px: function (x, z) { return cam.cx + cam.f * x / z; },
    py: function (y, z) { return cam.yh + cam.f * (cam.h - y) / z; },
    /* 画面の行 → 海面までの距離 */
    seaZ: function (sy) { var d = sy - cam.yh; return d > 0.01 ? cam.f * cam.h / d : 1e6; },
    /* 画面の点 → 海面上の x */
    seaX: function (sx, z) { return (sx - cam.cx) * z / cam.f; },
    /* 仰角 e・方位 a（右が正）の方向が画面のどこに来るか */
    dirX: function (a) { return cam.cx + cam.f * Math.tan(a); },
    dirY: function (e, a) { return cam.yh - cam.f * Math.tan(e) / Math.cos(a); }
  };
})(window);
