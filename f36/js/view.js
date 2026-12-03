/* 天文台の望遠鏡 — 画面の大きさ・構図・カメラ
   構図は「引き（はじめ・余韻）」と「寄り（ドームが開くところ）」の2つ。
   遠いものほど動きが小さい（視差）。画面の座標は CSS px。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U;
  var V = OB.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.6e6 };
  var L = OB.layout = {};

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
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'high';
    layout();
  };

  /* 構図：ドームの台（ドームと円筒の境め）の位置と、ドームの半径 */
  function layout() {
    var W = V.W, H = V.H, land = W >= H * 1.05, big = Math.max(W, H);
    L.land = land;
    if (land) {
      L.rW = Math.min(big * 0.088, W * 0.15);
      L.X0 = W * 0.6; L.Y0 = H * 0.645 - L.rW * 1.0;
      L.rM = Math.min(big * 0.165, W * 0.27, H * 0.24);
      L.X1 = W * 0.56; L.Y1 = H * 0.2 + L.rM * 1.06;
      L.satX = W * 0.43; L.satY = H * 0.12;
    } else {
      L.rW = Math.min(big * 0.088, W * 0.15);
      L.X0 = W * 0.56; L.Y0 = H * 0.665 - L.rW * 1.0;
      L.rM = Math.min(big * 0.165, W * 0.27, H * 0.24);
      L.X1 = W * 0.53; L.Y1 = H * 0.33 + L.rM * 1.06;
      L.satX = W * 0.36; L.satY = H * 0.13;
    }
    /* 地面（丘のてっぺん）の高さ・遠くの山のすそ */
    L.groundY = L.Y0 + L.rW * 1.05;
    L.horizon = L.groundY + H * 0.045;   /* 目の高さ（丘のてっぺんより下から見上げる） */
    cam.set(cam.k);
  }

  /* カメラ：k=0 引き、k=1 寄り。p は視差（0=空、1=天文台の丘） */
  var cam = OB.cam = {
    k: 0, r: 1, X: 0, Y: 0, ez: 1, ex: 0, ey: 0, ecx: 0, ecy: 0,
    set: function (k) {
      cam.k = k;
      var e = U.easeInOut(k);
      cam.r = U.lerp(L.rW, L.rM, e);
      cam.X = U.lerp(L.X0, L.X1, e); cam.Y = U.lerp(L.Y0, L.Y1, e);
    },
    /* 層ごとの拡大率と、画面の点へ */
    m: function (p) { return Math.pow(cam.r / L.rW, p); },
    tx: function (x, p) { return L.X0 + (cam.X - L.X0) * p + (x - L.X0) * cam.m(p); },
    ty: function (y, p) { return L.Y0 + (cam.Y - L.Y0) * p + (y - L.Y0) * cam.m(p); },
    /* ctx を層 p の座標（引きの構図の CSS px）にする */
    layer: function (ctx, p) {
      var m = cam.m(p), ax = L.X0 + (cam.X - L.X0) * p, ay = L.Y0 + (cam.Y - L.Y0) * p;
      var d = V.dpr, z = cam.ez;
      /* 望遠鏡の視界へ入るときのズーム：点 (ex,ey) を z 倍にして (ecx,ecy) へ動かす */
      var a = d * z * m, ox = d * (cam.ecx + z * (ax - L.X0 * m - cam.ex)), oy = d * (cam.ecy + z * (ay - L.Y0 * m - cam.ey));
      ctx.setTransform(a, 0, 0, a, ox, oy);
    },
    /* 画面の点（CSS px）→ 層 p の座標 */
    inv: function (sx, sy, p) {
      var z = cam.ez;
      sx = cam.ex + (sx - cam.ecx) / z; sy = cam.ey + (sy - cam.ecy) / z;
      var m = cam.m(p), ax = L.X0 + (cam.X - L.X0) * p, ay = L.Y0 + (cam.Y - L.Y0) * p;
      return { x: L.X0 + (sx - ax) / m, y: L.Y0 + (sy - ay) / m };
    },
    screen: function (ctx) { ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); }
  };
})(window);
