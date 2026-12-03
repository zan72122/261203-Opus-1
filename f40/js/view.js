/* 観覧車 — 画面・カメラ（池のほとりに立って観覧車を見上げる） */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U;
  const V = KR.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.7e6, land: 1 };

  /* 世界の大きさ（m）。カメラは原点、+z が前、y が上 */
  KR.world = {
    eye: 1.7,          /* 目の高さ */
    D: 95,             /* 観覧車の軸までの距離 */
    Hc: 31.5,          /* 軸の高さ */
    R: 26.0,           /* リムの外側の半径（直径52m） */
    shoreZ: 62,        /* 向こう岸（池のふち） */
    topY: 58.2,        /* いちばん上（ゴンドラの金具・明かり） */
    halfW: 28.5        /* 画面での横はばの半分（m、ななめの分をふくむ） */
  };

  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    const w = g.innerWidth || 1024, h = g.innerHeight || 768;
    const d = Math.min(g.devicePixelRatio || 1, 2);
    const lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.6, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in V.ctx) V.ctx.imageSmoothingQuality = 'medium';
    cam.fit();
  };

  const cam = KR.cam = {
    f: 1000, pitch: 0.18, cp: 1, sp: 0, cx: 0, cy: 0, eye: 1.7, yh: 0,
    fit: function () {
      const W = V.W, H = V.H, w = KR.world, a = W / H;
      const land = V.land = U.sstep(0.85, 1.3, a);
      cam.eye = w.eye;
      const yh = U.lerp(0.70, 0.735, land) * H;
      const yt = U.lerp(0.13, 0.05, land) * H;
      cam.cx = U.lerp(0.5, 0.585, land) * W;
      cam.cy = H * 0.5;
      const A = yh - cam.cy, B = cam.cy - yt;
      const eTop = Math.atan((w.topY - w.eye) / w.D);
      /* tan p / tan(eTop - p) = A / B を二分法で解く */
      let lo = 0, hi = eTop * 0.999;
      for (let i = 0; i < 40; i++) {
        const p = (lo + hi) * 0.5, r = Math.tan(p) / Math.tan(eTop - p);
        if (r < A / B) lo = p; else hi = p;
      }
      let p = (lo + hi) * 0.5, f = A / Math.tan(p);
      /* 横にはみ出さないように */
      const room = Math.min(cam.cx, W - cam.cx) - W * 0.035;
      const fMax = room * w.D / w.halfW;
      if (f > fMax) { f = fMax; p = Math.atan(A / f); }
      cam.f = f; cam.pitch = p; cam.cp = Math.cos(p); cam.sp = Math.sin(p);
      cam.yh = cam.cy + f * Math.tan(p);
    },
    proj: function (x, y, z, o) {
      const yy = y - cam.eye, y2 = yy * cam.cp - z * cam.sp, z2 = yy * cam.sp + z * cam.cp;
      o.z = z2; o.s = cam.f / z2;
      o.x = cam.cx + cam.f * x / z2;
      o.y = cam.cy - cam.f * y2 / z2;
      return o;
    },
    /* 画面の点 → 見る向き（単位ベクトル） */
    ray: function (sx, sy, o) {
      const x = (sx - cam.cx) / cam.f, y2 = (cam.cy - sy) / cam.f;
      const dy = y2 * cam.cp + cam.sp, dz = -y2 * cam.sp + cam.cp;
      const n = 1 / Math.sqrt(x * x + dy * dy + dz * dz);
      o.x = x * n; o.y = dy * n; o.z = dz * n;
      return o;
    },
    /* 地面（高さ y0）の奥行き z の画面の高さ */
    groundY: function (z, y0) {
      const yy = (y0 || 0) - cam.eye, y2 = yy * cam.cp - z * cam.sp, z2 = yy * cam.sp + z * cam.cp;
      return cam.cy - cam.f * y2 / z2;
    }
  };
})(window);
