/* 閘門 — 画面・カメラ（見学台から斜めに見下ろす透視投影）・3Dの多角形を描く道具 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U;
  var V = LK.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.4e6 };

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

  /* ---------- カメラ ----------
     世界の座標（m）：x = 運河にそって上流へ（船の進む向き）、y = 上、z = 見学台から向こう岸へ。
     yaw：+z を向いて 0、右（+x）へ回すと正。pitch：見下ろすと正。 */
  var cam = LK.cam = {
    x: 0, y: 30, z: -60, yaw: 0.8, pitch: 0.3, fov: 0.8, f: 800, W: 1, H: 1, ox: 0, oy: 0,
    fit: function () {
      cam.W = V.W; cam.H = V.H;
      cam.update();
    },
    set: function (p) {
      cam.x = p.x; cam.y = p.y; cam.z = p.z; cam.yaw = p.yaw; cam.pitch = p.pitch; cam.fov = p.fov;
      cam.update();
    },
    update: function () {
      /* fov は横長の画面での縦の画角。縦長の画面では横の画角が狭くなりすぎないようにする */
      var fv = cam.H * 0.5 / Math.tan(cam.fov * 0.5);
      var a = cam.W / Math.max(1, cam.H), m = a >= 1 ? 1.36 : 1.0 + 0.36 * Math.max(0, Math.min(1, (a - 0.7) / 0.3));
      var fh = cam.W * 0.5 / Math.tan(cam.fov * 0.5 * m);
      cam.f = Math.min(fv, fh);
      cam.cy_ = Math.cos(cam.yaw); cam.sy_ = Math.sin(cam.yaw);
      cam.cp = Math.cos(cam.pitch); cam.sp = Math.sin(cam.pitch);
      cam.hx = cam.W * 0.5 + cam.ox; cam.hy = cam.H * 0.5 + cam.oy;
    },
    /* 世界 → カメラ空間（out.x 右, out.y 上, out.z 奥） */
    toCam: function (x, y, z, out) {
      var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      var x1 = dx * cam.cy_ - dz * cam.sy_, z1 = dx * cam.sy_ + dz * cam.cy_;
      out.x = x1; out.y = dy * cam.cp + z1 * cam.sp; out.z = z1 * cam.cp - dy * cam.sp;
      return out;
    },
    proj: function (x, y, z, out) {
      cam.toCam(x, y, z, out);
      var iz = cam.f / Math.max(0.05, out.z);
      out.sx = cam.hx + out.x * iz; out.sy = cam.hy - out.y * iz; out.s = iz;
      return out;
    },
    /* 無限遠の方角（方位 az、仰角 el）の画面の位置 */
    dir: function (az, el, out) {
      var ce = Math.cos(el);
      return cam.proj(cam.x + ce * Math.sin(az) * 1e5, cam.y + Math.sin(el) * 1e5, cam.z + ce * Math.cos(az) * 1e5, out);
    },
    horizonY: function () { return cam.hy - cam.f * Math.tan(cam.pitch); },
    /* 画面の点から、高さ y の水平面の上の点へ（さわった場所を探す） */
    unproj: function (sx, sy, y) {
      var rx = (sx - cam.hx) / cam.f, ry = -(sy - cam.hy) / cam.f, rz = 1;
      /* カメラ空間 → 世界の向き */
      var y1 = ry * cam.cp - rz * cam.sp, z1 = ry * cam.sp + rz * cam.cp;
      var dx = rx * cam.cy_ + z1 * cam.sy_, dz = -rx * cam.sy_ + z1 * cam.cy_, dy = y1;
      if (dy > -1e-4) return null;
      var t = (y - cam.y) / dy;
      return { x: cam.x + dx * t, y: y, z: cam.z + dz * t, d: t };
    }
  };

  /* ---------- 3Dの多角形 ---------- */
  var R = LK.r3d = {};
  var NEAR = 1.0, MAXV = 96;
  var ax = new Float64Array(MAXV), ay = new Float64Array(MAXV), az = new Float64Array(MAXV);
  var bx = new Float64Array(MAXV), by = new Float64Array(MAXV), bz = new Float64Array(MAXV);
  var wx = new Float64Array(MAXV), wy = new Float64Array(MAXV), wz = new Float64Array(MAXV);
  var tmp = {};
  R.count = 0;

  /* 世界の高さ yMin より下を切りおとす（水面より下は見えない） */
  function clipY(pts, n, yMin) {
    var m = 0;
    for (var i = 0; i < n; i++) {
      var j = (i + 1) % n;
      var x0 = pts[i * 3], y0 = pts[i * 3 + 1], z0 = pts[i * 3 + 2];
      var x1 = pts[j * 3], y1 = pts[j * 3 + 1], z1 = pts[j * 3 + 2];
      var in0 = y0 >= yMin, in1 = y1 >= yMin;
      if (in0) { wx[m] = x0; wy[m] = y0; wz[m] = z0; m++; }
      if (in0 !== in1) {
        var t = (yMin - y0) / (y1 - y0);
        wx[m] = x0 + (x1 - x0) * t; wy[m] = yMin; wz[m] = z0 + (z1 - z0) * t; m++;
      }
    }
    return m;
  }

  /* 多角形をパスに加える（pts は [x,y,z, x,y,z, ...]）。yMin があれば、その高さより下を切る。
     見えなければ false */
  R.mirror = null;   /* 水面の高さ。映り込みを描くあいだだけ数を入れる */
  R.lo = false;      /* 映り込みなど、細部をはぶいて描くとき */
  R.path = function (ctx, pts, n, yMin) {
    var i, m, M = R.mirror;
    if (M !== null) {
      /* 水面より上だけを、水面を軸にひっくり返す */
      m = clipY(pts, n, yMin !== undefined && yMin > M ? yMin : M);
      if (m < 3) return false;
      for (i = 0; i < m; i++) { cam.toCam(wx[i], 2 * M - wy[i], wz[i], tmp); ax[i] = tmp.x; ay[i] = tmp.y; az[i] = tmp.z; }
      n = m;
    } else if (yMin !== undefined) {
      m = clipY(pts, n, yMin);
      if (m < 3) return false;
      for (i = 0; i < m; i++) { cam.toCam(wx[i], wy[i], wz[i], tmp); ax[i] = tmp.x; ay[i] = tmp.y; az[i] = tmp.z; }
      n = m;
    } else {
      for (i = 0; i < n; i++) { cam.toCam(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], tmp); ax[i] = tmp.x; ay[i] = tmp.y; az[i] = tmp.z; }
    }
    /* 手前の面で切る */
    var allIn = true;
    for (i = 0; i < n; i++) if (az[i] < NEAR) { allIn = false; break; }
    var X = ax, Y = ay, Z = az;
    if (!allIn) {
      m = 0;
      for (i = 0; i < n; i++) {
        var j = (i + 1) % n, in0 = az[i] >= NEAR, in1 = az[j] >= NEAR;
        if (in0) { bx[m] = ax[i]; by[m] = ay[i]; bz[m] = az[i]; m++; }
        if (in0 !== in1) {
          var t = (NEAR - az[i]) / (az[j] - az[i]);
          bx[m] = ax[i] + (ax[j] - ax[i]) * t; by[m] = ay[i] + (ay[j] - ay[i]) * t; bz[m] = NEAR; m++;
        }
      }
      if (m < 3) return false;
      X = bx; Y = by; Z = bz; n = m;
    }
    var f = cam.f, hx = cam.hx, hy = cam.hy;
    ctx.moveTo(hx + X[0] * f / Z[0], hy - Y[0] * f / Z[0]);
    for (i = 1; i < n; i++) ctx.lineTo(hx + X[i] * f / Z[i], hy - Y[i] * f / Z[i]);
    ctx.closePath();
    R.count++;
    return true;
  };

  /* 1つの多角形をぬる */
  R.fill = function (ctx, pts, n, style, yMin) {
    ctx.beginPath();
    if (R.path(ctx, pts, n, yMin)) { ctx.fillStyle = style; ctx.fill(); return true; }
    return false;
  };
  /* ぬって、同じ色でふちを少し太らせる（となりの面とのすき間を消す） */
  R.fillS = function (ctx, pts, n, style, yMin) {
    ctx.beginPath();
    if (R.path(ctx, pts, n, yMin)) { ctx.fillStyle = style; ctx.fill(); if (!R.lo) { ctx.strokeStyle = style; ctx.stroke(); } return true; }
    return false;
  };

  /* 線（3Dの2点）。手前の面で切る */
  var la = {}, lb = {};
  R.line = function (ctx, x0, y0, z0, x1, y1, z1) {
    if (R.mirror !== null) { if (y0 < R.mirror || y1 < R.mirror) return false; y0 = 2 * R.mirror - y0; y1 = 2 * R.mirror - y1; }
    var a = cam.toCam(x0, y0, z0, la), b = cam.toCam(x1, y1, z1, lb);
    if (a.z < NEAR && b.z < NEAR) return false;
    if (a.z < NEAR) { var t = (NEAR - a.z) / (b.z - a.z); a.x += (b.x - a.x) * t; a.y += (b.y - a.y) * t; a.z = NEAR; }
    if (b.z < NEAR) { var u = (NEAR - b.z) / (a.z - b.z); b.x += (a.x - b.x) * u; b.y += (a.y - b.y) * u; b.z = NEAR; }
    var f = cam.f;
    ctx.moveTo(cam.hx + a.x * f / a.z, cam.hy - a.y * f / a.z);
    ctx.lineTo(cam.hx + b.x * f / b.z, cam.hy - b.y * f / b.z);
    return true;
  };

  /* 面がカメラのほうを向いているか（法線 n、面上の点 p） */
  R.facing = function (nx, ny, nz, px, py, pz) {
    var cy = R.mirror !== null ? 2 * R.mirror - cam.y : cam.y;
    return nx * (cam.x - px) + ny * (cy - py) + nz * (cam.z - pz) > 0;
  };
  /* カメラからの奥行き（ならべかえ用） */
  R.depth = function (x, y, z) { return cam.toCam(x, R.mirror !== null ? 2 * R.mirror - y : y, z, tmp).z; };

  /* ---------- 光 ---------- */
  /* 太陽の向き（地面から太陽へ）。見学台の左うしろ上から照らす */
  var L = R.sun = (function () {
    var az = -0.55, el = 0.72;
    return [Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)];
  })();
  /* 面の明るさ（法線 n） */
  R.lit = function (nx, ny, nz) {
    var d = nx * L[0] + ny * L[1] + nz * L[2];
    var sky = 0.5 + 0.5 * ny;
    return 0.42 + 0.18 * sky + 0.62 * Math.max(0, d);
  };
  /* 基本色 c を明るさ k で */
  R.shade = function (c, k, a) { return U.css([c[0] * k, c[1] * k, c[2] * k], a); };
})(window);
