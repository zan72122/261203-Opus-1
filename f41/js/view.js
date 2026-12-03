/* メリーゴーラウンド — 画面とカメラ（回転木馬の正面、少しはなれて立って見る） */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U;
  var V = MG.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.6e6 };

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
    cam.fit();
  };

  /* カメラ：世界は メートル、y が上。回転木馬の中心が原点。カメラは +z の側から -z の向きを見る。
     pitch は上向きの角度。F は焦点距離（画面の px）。 */
  var cam = MG.cam = {
    x: 0, y: 1.6, z: 16, pitch: 0.12, F: 1200, W: 1, H: 1, cx: 0, cy: 0, sp: 0, cp: 1,
    fit: function () {
      var W = V.W, H = V.H, asp = W / H;
      cam.W = W; cam.H = H; cam.cx = W * 0.5; cam.cy = H * 0.5;
      /* 縦長の画面では少し寄る（木馬を大きく） */
      var por = U.sstep(1.15, 0.7, asp);
      cam.z = 16 - 1.5 * por; cam.y = 1.6;
      var D = cam.z;
      var halfW = Math.asin(6.45 / D);
      var top = Math.atan2(9.85 - cam.y, D), bot = Math.atan2(0 - cam.y, D - 8.6);
      cam.pitch = (top + bot) * 0.5 - 0.01;
      var wfit = W * U.lerp(0.86, 1.1, por), hfit = H * 0.98;
      var f1 = wfit / (2 * Math.tan(halfW));
      var f2 = hfit / (Math.tan(top - cam.pitch) + Math.tan(cam.pitch - bot));
      cam.F = Math.min(f1, f2);
      /* 縦長では、空を多めに・地面を少なめに */
      cam.cy = H * (0.5 + 0.07 * por);
      cam.sp = Math.sin(cam.pitch); cam.cp = Math.cos(cam.pitch);
    },
    /* 世界の点 → 画面。out.d は奥行き、out.s は 1m あたりの px */
    proj: function (x, y, z, out) {
      var rx = x - cam.x, ry = y - cam.y, rz = z - cam.z;
      var d = ry * cam.sp - rz * cam.cp, up = ry * cam.cp + rz * cam.sp;
      if (d < 0.05) d = 0.05;
      var s = cam.F / d;
      out.x = cam.cx + rx * s; out.y = cam.cy - up * s; out.d = d; out.s = s;
      return out;
    },
    /* 画面の点 → 地面（高さ y の水平面）の上の点 */
    unproj: function (sx, sy, y, out) {
      var dx = (sx - cam.cx) / cam.F, dy = -(sy - cam.cy) / cam.F;
      /* 視線 = forward + dx*right + dy*up */
      var fx = dx, fy = cam.sp + dy * cam.cp, fz = -cam.cp + dy * cam.sp;
      if (Math.abs(fy) < 1e-4) fy = -1e-4;
      var t = (y - cam.y) / fy;
      out.x = cam.x + fx * t; out.z = cam.z + fz * t; out.t = t;
      return out;
    }
  };
})(window);
