/* 飛行機の離陸 — 画面とカメラ（展望デッキに立って見る） */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U;
  var V = AP.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.6e6 };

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
    cam.fit();
  };

  /* カメラ：位置 (x,y,z)［m］、向き yaw（北=+z から東=+x へ）、見上げ pitch、焦点距離 f（画面の px）
     世界：x 東、y 上、z 北 */
  var cam = AP.cam = {
    x: 0, y: 16, z: 0, yaw: 0, pitch: 0, f: 1000, f0: 1000, zoom: 1, W: 1, H: 1, near: 0.4,
    cy: 1, sy: 0, cp: 1, sp: 0,
    fit: function () {
      cam.W = V.W; cam.H = V.H;
      /* 横長なら横の見える角度が約62°、縦長でもせまくなりすぎないように */
      cam.f0 = Math.min(V.W * 0.83, V.H * 1.18);
      cam.f = cam.f0 * cam.zoom;
    },
    set: function (yaw, pitch, zoom) {
      cam.yaw = yaw; cam.pitch = pitch; cam.zoom = zoom; cam.f = cam.f0 * zoom;
      cam.cy = Math.cos(yaw); cam.sy = Math.sin(yaw); cam.cp = Math.cos(pitch); cam.sp = Math.sin(pitch);
    },
    /* 世界 → カメラ空間（x 右、y 上、z 奥） */
    toCam: function (x, y, z, out) {
      var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      var x1 = dx * cam.cy - dz * cam.sy, z1 = dx * cam.sy + dz * cam.cy;
      out[0] = x1; out[1] = dy * cam.cp - z1 * cam.sp; out[2] = dy * cam.sp + z1 * cam.cp;
      return out;
    },
    /* 世界 → 画面。out.x, out.y, out.d（奥行き）, out.s（1m が何 px か） */
    proj: function (x, y, z, out) {
      var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      var x1 = dx * cam.cy - dz * cam.sy, z1 = dx * cam.sy + dz * cam.cy;
      var y2 = dy * cam.cp - z1 * cam.sp, z2 = dy * cam.sp + z1 * cam.cp;
      out.d = z2;
      if (z2 < cam.near) { out.s = 0; out.x = out.y = -1e5; return out; }
      var s = cam.f / z2;
      out.s = s; out.x = cam.W * 0.5 + x1 * s; out.y = cam.H * 0.5 - y2 * s;
      return out;
    },
    /* 方向（仰角 e・方位 a）の画面の位置。後ろなら null */
    dirToScreen: function (a, e, out) {
      var ce = Math.cos(e);
      return cam.proj(cam.x + Math.sin(a) * ce * 1e4, cam.y + Math.sin(e) * 1e4, cam.z + Math.cos(a) * ce * 1e4, out);
    },
    /* 画面の点 → 方向ベクトル（世界） */
    ray: function (sx, sy, out) {
      var x1 = (sx - cam.W * 0.5) / cam.f, y2 = -(sy - cam.H * 0.5) / cam.f, z2 = 1;
      /* pitch を戻す */
      var dy = y2 * cam.cp + z2 * cam.sp, z1 = -y2 * cam.sp + z2 * cam.cp;
      /* yaw を戻す */
      var dx = x1 * cam.cy + z1 * cam.sy, dz = -x1 * cam.sy + z1 * cam.cy;
      var l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      out[0] = dx / l; out[1] = dy / l; out[2] = dz / l;
      return out;
    },
    /* 地平線（仰角0）の画面の高さ（ロールなし） */
    horizonY: function () { return cam.H * 0.5 - cam.f * Math.tan(-cam.pitch); }
  };

  /* 多角形（世界座標の点の配列）をカメラ手前の面で切って、画面の点の配列を返す */
  var cbuf = [], tmp = [0, 0, 0];
  V.projPoly = function (pts, out) {
    var n = pts.length, i, m = 0, near = cam.near;
    while (cbuf.length < n) cbuf.push([0, 0, 0]);
    for (i = 0; i < n; i++) cam.toCam(pts[i][0], pts[i][1], pts[i][2], cbuf[i]);
    out.length = 0;
    for (i = 0; i < n; i++) {
      var a = cbuf[i], b = cbuf[(i + 1) % n];
      var ai = a[2] >= near, bi = b[2] >= near;
      if (ai) { out.push(cam.W * 0.5 + a[0] * cam.f / a[2], cam.H * 0.5 - a[1] * cam.f / a[2]); m++; }
      if (ai !== bi) {
        var t = (near - a[2]) / (b[2] - a[2]);
        var x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        out.push(cam.W * 0.5 + x * cam.f / near, cam.H * 0.5 - y * cam.f / near); m++;
      }
    }
    return m;
  };
  /* 画面の点の配列（x,y,x,y…）でパスを作る */
  V.path = function (ctx, a) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    for (var i = 2; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1]);
    ctx.closePath();
  };
  V.tmp = tmp;
})(window);
