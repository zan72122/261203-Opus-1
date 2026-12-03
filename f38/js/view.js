/* 風車 — 画面とカメラ（丘の中腹に立って、水平に尾根をながめる） */
(function (g) {
  'use strict';
  var WF = g.WF;
  var V = WF.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.6e6 };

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
    V.dpr = Math.max(0.6, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'medium';
    cam.fit(w, h);
  };

  /* カメラ：目の高さ e(m)。水平に見るので、たての線はたてのまま。
     地平線の高さ hy、焦点距離 f（画面の px） */
  var cam = WF.cam = {
    W: 1, H: 1, f: 1000, hy: 600, e: 40, portrait: false,
    fit: function (w, h) {
      cam.W = w; cam.H = h;
      cam.portrait = h > w * 1.05;
      /* 横長でも縦長でも、見える横の広さ（約48度）がほぼ同じになるように */
      cam.f = cam.portrait ? Math.min(w * 1.5, h * 1.15) : Math.min(w * 1.15, h * 1.5);
      cam.hy = h * (cam.portrait ? 0.655 : 0.615);
    },
    sx: function (x, z) { return cam.W * 0.5 + cam.f * x / z; },
    sy: function (h, z) { return cam.hy - cam.f * (h - cam.e) / z; },
    /* 画面の x → 奥行き z での世界の x */
    wx: function (sx, z) { return (sx - cam.W * 0.5) * z / cam.f; },
    proj: function (x, y, z, out) {
      out.x = cam.W * 0.5 + cam.f * x / z;
      out.y = cam.hy - cam.f * (y - cam.e) / z;
      return out;
    }
  };
})(window);
