/* 新幹線 — 画面とカメラ（自前の透視投影・多角形のクリップ） */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U;
  var V = SK.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.5e6 };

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
    cam.fit();
    if (V.onResize) V.onResize();
  };

  var NEAR = 0.12;
  /* カメラ：x 右・y 上・z 奥（はじめの向き）。yaw は右回りが正、pitch は上向きが正 */
  var cam = SK.cam = {
    x: 1.7, y: 1.5, z: 0, yaw: 0, pitch: 0, f: 800, f0: 800, zoom: 1, W: 1, H: 1, cx: 0, cy: 0, shx: 0, shy: 0,
    cyw: 1, syw: 0, cp: 1, sp: 0, near: NEAR,
    fit: function () {
      cam.W = V.W; cam.H = V.H;
      var a = V.W / V.H;
      /* 横長は左右に広く、縦長でも線路と山が入るように */
      cam.f0 = a >= 1 ? Math.min(V.W * 0.58, V.H * 0.98) : V.W * 0.78;
      cam.horizonFrac = cam.horizonFrac0 = a >= 1 ? 0.47 : 0.44;
      cam.update();
    },
    update: function () {
      cam.f = cam.f0 * cam.zoom;
      cam.cyw = Math.cos(cam.yaw); cam.syw = Math.sin(cam.yaw);
      cam.cp = Math.cos(cam.pitch); cam.sp = Math.sin(cam.pitch);
      cam.cx = cam.W * 0.5 + cam.shx;
      cam.cy = cam.H * cam.horizonFrac + cam.shy;
    }
  };

  /* 世界 → カメラ空間（out[0] 右, out[1] 上, out[2] 奥行き） */
  function toCam(x, y, z, out, o) {
    var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    var x1 = dx * cam.cyw - dz * cam.syw, z1 = dx * cam.syw + dz * cam.cyw;
    out[o] = x1;
    out[o + 1] = dy * cam.cp - z1 * cam.sp;
    out[o + 2] = dy * cam.sp + z1 * cam.cp;
  }
  cam.toCam = toCam;

  /* 1点を画面へ。奥行きが近すぎると null */
  var P = { x: 0, y: 0, d: 0, s: 0 }, T = [0, 0, 0];
  cam.proj = function (x, y, z, out) {
    out = out || P;
    toCam(x, y, z, T, 0);
    if (T[2] < NEAR) { out.d = T[2]; return null; }
    var s = cam.f / T[2];
    out.x = cam.cx + T[0] * s; out.y = cam.cy - T[1] * s; out.d = T[2]; out.s = s;
    return out;
  };
  /* 方向（無限遠）を画面へ */
  cam.projDir = function (dx, dy, dz, out) {
    out = out || P;
    var x1 = dx * cam.cyw - dz * cam.syw, z1 = dx * cam.syw + dz * cam.cyw;
    var y2 = dy * cam.cp - z1 * cam.sp, z2 = dy * cam.sp + z1 * cam.cp;
    if (z2 < 1e-4) { out.d = z2; return null; }
    out.x = cam.cx + x1 * cam.f / z2; out.y = cam.cy - y2 * cam.f / z2; out.d = z2;
    return out;
  };
  /* 方位角 az（ラジアン、+z が 0、右回り正）と仰角 el の画面位置 */
  cam.projAzEl = function (az, el, out) {
    var ce = Math.cos(el);
    return cam.projDir(Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce, out);
  };

  /* ---------- 多角形（近い面でクリップ） ---------- */
  var CB = new Float32Array(96), CB2 = new Float32Array(96);
  /* pts: [x,y,z, x,y,z, ...]。今のパスに足す（beginPath はしない）。描いたら true */
  cam.path = function (ctx, pts, n) {
    n = n || (pts.length / 3) | 0;
    var i, inside = 0, minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
    for (i = 0; i < n; i++) {
      toCam(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], CB, i * 3);
      if (CB[i * 3 + 2] >= NEAR) inside++;
    }
    if (inside === 0) return false;
    var src = CB, m = n;
    if (inside < n) {
      /* Sutherland–Hodgman：z >= NEAR */
      m = 0;
      for (i = 0; i < n; i++) {
        var j = (i + 1) % n;
        var az = CB[i * 3 + 2], bz = CB[j * 3 + 2];
        var ain = az >= NEAR, bin = bz >= NEAR;
        if (ain) { CB2[m * 3] = CB[i * 3]; CB2[m * 3 + 1] = CB[i * 3 + 1]; CB2[m * 3 + 2] = az; m++; }
        if (ain !== bin) {
          var t = (NEAR - az) / (bz - az);
          CB2[m * 3] = CB[i * 3] + (CB[j * 3] - CB[i * 3]) * t;
          CB2[m * 3 + 1] = CB[i * 3 + 1] + (CB[j * 3 + 1] - CB[i * 3 + 1]) * t;
          CB2[m * 3 + 2] = NEAR; m++;
        }
      }
      src = CB2;
      if (m < 3) return false;
    }
    var f = cam.f, cx = cam.cx, cy = cam.cy;
    for (i = 0; i < m; i++) {
      var s = f / src[i * 3 + 2], X = cx + src[i * 3] * s, Y = cy - src[i * 3 + 1] * s;
      src[i * 3] = X; src[i * 3 + 1] = Y;
      if (X < minx) minx = X; if (X > maxx) maxx = X; if (Y < miny) miny = Y; if (Y > maxy) maxy = Y;
    }
    if (maxx < -4 || minx > cam.W + 4 || maxy < -4 || miny > cam.H + 4) return false;
    ctx.moveTo(src[0], src[1]);
    for (i = 1; i < m; i++) ctx.lineTo(src[i * 3], src[i * 3 + 1]);
    ctx.closePath();
    return true;
  };
  /* 1つの多角形をぬる */
  cam.fill = function (ctx, pts, style, n) {
    ctx.beginPath();
    if (cam.path(ctx, pts, n)) { ctx.fillStyle = style; ctx.fill(); return true; }
    return false;
  };
  /* 四角（4点）を直接 */
  var Q = new Float32Array(12);
  cam.quad = function (ctx, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    Q[0] = ax; Q[1] = ay; Q[2] = az; Q[3] = bx; Q[4] = by; Q[5] = bz;
    Q[6] = cx; Q[7] = cy; Q[8] = cz; Q[9] = dx; Q[10] = dy; Q[11] = dz;
    return cam.path(ctx, Q, 4);
  };
  /* 線分（近い面でクリップ）を今のパスに足す */
  var LA = [0, 0, 0], LB = [0, 0, 0];
  cam.seg = function (ctx, x1, y1, z1, x2, y2, z2) {
    toCam(x1, y1, z1, LA, 0); toCam(x2, y2, z2, LB, 0);
    if (LA[2] < NEAR && LB[2] < NEAR) return false;
    if (LA[2] < NEAR || LB[2] < NEAR) {
      var t = (NEAR - LA[2]) / (LB[2] - LA[2]);
      var px = LA[0] + (LB[0] - LA[0]) * t, py = LA[1] + (LB[1] - LA[1]) * t;
      if (LA[2] < NEAR) { LA[0] = px; LA[1] = py; LA[2] = NEAR; } else { LB[0] = px; LB[1] = py; LB[2] = NEAR; }
    }
    var f = cam.f;
    var ax = cam.cx + LA[0] * f / LA[2], ay = cam.cy - LA[1] * f / LA[2];
    var bx = cam.cx + LB[0] * f / LB[2], by = cam.cy - LB[1] * f / LB[2];
    if ((ax < -2 && bx < -2) || (ax > cam.W + 2 && bx > cam.W + 2)) return false;
    ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    return true;
  };
  /* 見ている向きの単位ベクトル（世界） */
  cam.fwd = function () {
    return [cam.syw * cam.cp, cam.sp, cam.cyw * cam.cp];
  };
})(window);
