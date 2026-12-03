/* からくり時計台 — 画面・配置（広場に立って時計台を見上げる）・カメラ（ズーム） */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U;
  var V = KT.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 3.2e6 };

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
    V.dpr0 = Math.min(d, lim);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'high';
    L.fit(w, h);
  };

  /* 配置：時計台の正面は目から D メートル。目の高さ eye。縦の線は平行（建築写真の撮り方）。
     画面の座標（ズーム 1 のときの CSS px）を「基準の座標」とよぶ。 */
  var L = KT.L = {
    D: 30, eye: 1.6, top: 25.8,
    fit: function (W, H) {
      L.W = W; L.H = H;
      var portrait = H > W * 1.05;
      var yb = H * (portrait ? 0.86 : 0.885), yt = H * (portrait ? 0.07 : 0.035);
      L.k = (yb - yt) / L.top;
      L.k = Math.min(L.k, W * 0.62 / 9.4);
      L.yb = yb; L.cx = W * 0.5;
      L.f = L.k * L.D;
      L.hy = yb - L.eye * L.k;
      L.portrait = portrait;
    },
    /* 時計台の正面の面の上の点（x 右、h 上、メートル） */
    sx: function (x) { return L.cx + x * L.k; },
    sy: function (h) { return L.yb - h * L.k; },
    /* 正面から z メートル手前に出た点（遠近） */
    pz: function (x, h, z, out) {
      var s = L.D / (L.D - z);
      out.x = L.cx + x * s * L.k;
      out.y = L.hy - (h - L.eye) * s * L.k;
      out.s = s;
      return out;
    },
    /* 目からの距離 Z の点（世界の座標） */
    world: function (X, Y, Z, out) {
      out.x = L.cx + L.f * X / Z;
      out.y = L.hy - L.f * (Y - L.eye) / Z;
      out.s = L.f / Z;
      return out;
    },
    /* 地面の画面の高さ → 距離 */
    groundZ: function (sy) { return L.f * L.eye / Math.max(0.01, sy - L.hy); }
  };

  /* カメラ：基準の座標の点 (x,y) を画面のまんなかに、zoom 倍で見る */
  var cam = KT.cam = { zoom: 1, x: 0, y: 0 };
  cam.clamp = function () {
    var z = cam.zoom, hw = L.W / (2 * z), hh = L.H / (2 * z);
    cam.x = U.clamp(cam.x, hw, L.W - hw);
    cam.y = U.clamp(cam.y, hh, L.H - hh);
  };
  cam.apply = function (ctx) {
    var d = V.dpr, z = cam.zoom;
    ctx.setTransform(d * z, 0, 0, d * z, d * (L.W * 0.5 - cam.x * z), d * (L.H * 0.5 - cam.y * z));
  };
  /* 画面の点 → 基準の座標 */
  cam.unproj = function (px, py) {
    return { x: (px - L.W * 0.5) / cam.zoom + cam.x, y: (py - L.H * 0.5) / cam.zoom + cam.y };
  };
  /* 基準の座標で見えている範囲 */
  cam.box = function () {
    var z = cam.zoom, hw = L.W / (2 * z), hh = L.H / (2 * z);
    return { x0: cam.x - hw, x1: cam.x + hw, y0: cam.y - hh, y1: cam.y + hh };
  };
})(window);
