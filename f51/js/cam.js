/* モノレール — 画面・透視カメラ・投影・近面での切り取り・光 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U;

  /* ---------- 画面 ---------- */
  var V = MR.view = { dpr: 1, W: 1, H: 1, quality: 1, maxPix: 2.2e6 };
  V.init = function (canvas) {
    V.canvas = canvas;
    V.ctx = canvas.getContext('2d', { alpha: false });
    V.resize();
  };
  V.resize = function () {
    var w = g.innerWidth || 1024, h = g.innerHeight || 768;
    var d = Math.min(g.devicePixelRatio || 1, 2);
    var lim = Math.sqrt(V.maxPix / (w * h));
    V.dpr = Math.max(0.5, Math.min(d, lim) * V.quality);
    V.W = w; V.H = h;
    V.canvas.width = Math.round(w * V.dpr); V.canvas.height = Math.round(h * V.dpr);
    V.ctx.imageSmoothingEnabled = true;
    cam.size(w, h);
  };

  /* ---------- カメラ ---------- */
  /* 世界座標: x=線路の進む向き, y=上, z=線路の向こう側（メートル）。地面 y=0、海面 y=-2 */
  var cam = MR.cam = {
    W: 1024, H: 768, cx: 512, cy: 384, f: 900, near: 0.5,
    x: 0, y: 10, z: -40, yaw: 0, pitch: 0, hfov: 1.1,
    rx: 1, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1,
    sx: 0, sy: 0, sz: 1,
    size: function (W, H) { this.W = W; this.H = H; this.cx = W * 0.5; this.cy = H * 0.5; },
    /* 位置・向き（yaw：+z から +x へまわる角、pitch：上向きが正）・横の画角の目安 */
    set: function (px, py, pz, yaw, pitch, hfov) {
      this.x = px; this.y = py; this.z = pz; this.yaw = yaw; this.pitch = pitch; this.hfov = hfov;
      var cp = Math.cos(pitch), sp = Math.sin(pitch), cyw = Math.cos(yaw), syw = Math.sin(yaw);
      this.fx = syw * cp; this.fy = sp; this.fz = cyw * cp;
      this.rx = cyw; this.rz = -syw;
      this.ux = this.fy * this.rz;
      this.uy = this.fz * this.rx - this.fx * this.rz;
      this.uz = -this.fy * this.rx;
      /* 横長でも縦長でも：横の画角を基本に、縦が広がりすぎないように */
      var fw = (this.W * 0.5) / Math.tan(hfov * 0.5);
      var fh = (this.H * 0.5) / Math.tan(hfov * 0.62);
      this.f = Math.max(fw, Math.min(fh, fw * 1.45));
    },
    /* 投影：結果は sx, sy, sz（奥行き）。手前すぎるときは false */
    p: function (x, y, z) {
      var dx = x - this.x, dy = y - this.y, dz = z - this.z;
      var zc = dx * this.fx + dy * this.fy + dz * this.fz;
      this.sz = zc;
      if (zc < this.near) return false;
      var k = this.f / zc;
      this.sx = this.cx + (dx * this.rx + dz * this.rz) * k;
      this.sy = this.cy - (dx * this.ux + dy * this.uy + dz * this.uz) * k;
      return true;
    },
    depth: function (x, y, z) { return (x - this.x) * this.fx + (y - this.y) * this.fy + (z - this.z) * this.fz; },
    /* 無限遠の方向（太陽・雲・遠い岸） */
    pdir: function (dx, dy, dz) {
      var zc = dx * this.fx + dy * this.fy + dz * this.fz;
      this.sz = zc;
      if (zc <= 1e-4) return false;
      var k = this.f / zc;
      this.sx = this.cx + (dx * this.rx + dz * this.rz) * k;
      this.sy = this.cy - (dx * this.ux + dy * this.uy + dz * this.uz) * k;
      return true;
    },
    /* 画面上の地平線の高さ */
    horizonY: function () { return this.cy + this.f * Math.tan(this.pitch); },
    /* 中心 (x,y,z)・半径 r の球が画面に入るか（大まかに） */
    vis: function (x, y, z, r) {
      var dx = x - this.x, dy = y - this.y, dz = z - this.z;
      var zc = dx * this.fx + dy * this.fy + dz * this.fz;
      if (zc < -r) return false;
      var zz = zc > this.near ? zc : this.near;
      var k = this.f / zz, rr = r * k + 2;
      var sx = this.cx + (dx * this.rx + dz * this.rz) * k;
      var sy = this.cy - (dx * this.ux + dy * this.uy + dz * this.uz) * k;
      if (zc < r) return true;
      return sx > -rr && sx < this.W + rr && sy > -rr && sy < this.H + rr;
    },
    dist: function (x, y, z) { var dx = x - this.x, dy = y - this.y, dz = z - this.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
  };

  /* ---------- 近面で切り取りながらパスを作る ---------- */
  var CX = new Float64Array(96), CY = new Float64Array(96), CZ = new Float64Array(96);
  var OX = new Float64Array(120), OY = new Float64Array(120), OZ = new Float64Array(120);
  /* pts: [x,y,z, ...]（n 点）を今のパスに追加。描けたら true */
  MR.poly = function (ctx, pts, n) {
    var behind = 0, i;
    for (i = 0; i < n; i++) {
      var dx = pts[i * 3] - cam.x, dy = pts[i * 3 + 1] - cam.y, dz = pts[i * 3 + 2] - cam.z;
      CX[i] = dx * cam.rx + dz * cam.rz;
      CY[i] = dx * cam.ux + dy * cam.uy + dz * cam.uz;
      CZ[i] = dx * cam.fx + dy * cam.fy + dz * cam.fz;
      if (CZ[i] < cam.near) behind++;
    }
    if (behind === n) return false;
    var m = n, X = CX, Y = CY, Z = CZ;
    if (behind) {
      m = 0;
      for (i = 0; i < n; i++) {
        var j = (i + 1) % n, ai = CZ[i] >= cam.near, aj = CZ[j] >= cam.near;
        if (ai) { OX[m] = CX[i]; OY[m] = CY[i]; OZ[m] = CZ[i]; m++; }
        if (ai !== aj) {
          var t = (cam.near - CZ[i]) / (CZ[j] - CZ[i]);
          OX[m] = CX[i] + (CX[j] - CX[i]) * t; OY[m] = CY[i] + (CY[j] - CY[i]) * t; OZ[m] = cam.near; m++;
        }
      }
      if (m < 3) return false;
      X = OX; Y = OY; Z = OZ;
    }
    var f = cam.f, cx = cam.cx, cy = cam.cy;
    ctx.moveTo(cx + X[0] * f / Z[0], cy - Y[0] * f / Z[0]);
    for (i = 1; i < m; i++) ctx.lineTo(cx + X[i] * f / Z[i], cy - Y[i] * f / Z[i]);
    ctx.closePath();
    return true;
  };
  var Q = new Float64Array(12);
  MR.quad = function (ctx, x1, y1, z1, x2, y2, z2, x3, y3, z3, x4, y4, z4) {
    Q[0] = x1; Q[1] = y1; Q[2] = z1; Q[3] = x2; Q[4] = y2; Q[5] = z2;
    Q[6] = x3; Q[7] = y3; Q[8] = z3; Q[9] = x4; Q[10] = y4; Q[11] = z4;
    return MR.poly(ctx, Q, 4);
  };
  /* 線分を今のパスに追加 */
  MR.line = function (ctx, x1, y1, z1, x2, y2, z2) {
    var dx = x1 - cam.x, dy = y1 - cam.y, dz = z1 - cam.z;
    var ax = dx * cam.rx + dz * cam.rz, ay = dx * cam.ux + dy * cam.uy + dz * cam.uz, az = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    dx = x2 - cam.x; dy = y2 - cam.y; dz = z2 - cam.z;
    var bx = dx * cam.rx + dz * cam.rz, by = dx * cam.ux + dy * cam.uy + dz * cam.uz, bz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    var n = cam.near, t;
    if (az < n && bz < n) return false;
    if (az < n) { t = (n - az) / (bz - az); ax += (bx - ax) * t; ay += (by - ay) * t; az = n; }
    else if (bz < n) { t = (n - bz) / (az - bz); bx += (ax - bx) * t; by += (ay - by) * t; bz = n; }
    var f = cam.f;
    ctx.moveTo(cam.cx + ax * f / az, cam.cy - ay * f / az);
    ctx.lineTo(cam.cx + bx * f / bz, cam.cy - by * f / bz);
    return true;
  };

  /* ---------- 平らな面の上の点（同次座標で一次式） ---------- */
  /* 面の原点 O と 2つの軸 U, V（世界座標）を一度カメラ座標にしておくと、
     面の上の (u,v) は掛け算と割り算2回で画面に出せる（窓・扉などの細かい模様用） */
  var F = MR.face = {
    ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0, ok: true,
    /* u0..u1, v0..v1：使う範囲（この範囲の4隅が近面より奥にあるか調べる） */
    set: function (x, y, z, ax, ay, az, bx, by, bz, u0, u1, v0, v1) {
      var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      this.ox = dx * cam.rx + dz * cam.rz; this.oy = dx * cam.ux + dy * cam.uy + dz * cam.uz; this.oz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
      this.ux = ax * cam.rx + az * cam.rz; this.uy = ax * cam.ux + ay * cam.uy + az * cam.uz; this.uz = ax * cam.fx + ay * cam.fy + az * cam.fz;
      this.vx = bx * cam.rx + bz * cam.rz; this.vy = bx * cam.ux + by * cam.uy + bz * cam.uz; this.vz = bx * cam.fx + by * cam.fy + bz * cam.fz;
      if (u0 === undefined) { u0 = 0; u1 = 1; v0 = 0; v1 = 1; }
      var n = cam.near * 1.5, oz = this.oz, uz = this.uz, vz = this.vz;
      this.ok = oz + u0 * uz + v0 * vz > n && oz + u1 * uz + v0 * vz > n && oz + u0 * uz + v1 * vz > n && oz + u1 * uz + v1 * vz > n;
      return this.ok;
    },
    pt: function (u, v) {
      var z = this.oz + u * this.uz + v * this.vz, k = cam.f / z;
      this.sx = cam.cx + (this.ox + u * this.ux + v * this.vx) * k;
      this.sy = cam.cy - (this.oy + u * this.uy + v * this.vy) * k;
    },
    /* (u0,v0)-(u1,v1) の四角を今のパスに追加 */
    rect: function (ctx, u0, v0, u1, v1) {
      this.pt(u0, v0); ctx.moveTo(this.sx, this.sy);
      this.pt(u1, v0); ctx.lineTo(this.sx, this.sy);
      this.pt(u1, v1); ctx.lineTo(this.sx, this.sy);
      this.pt(u0, v1); ctx.lineTo(this.sx, this.sy);
      ctx.closePath();
    },
    /* 面の上で 1m が画面で何 px か（面のまんなかで） */
    scale: function () {
      var z = this.oz + 0.5 * (this.uz + this.vz);
      return cam.f / Math.max(cam.near, z);
    }
  };

  /* ---------- 光 ---------- */
  var light = MR.light = {
    L: [-0.45, 0.72, -0.52],   /* 太陽への向き */
    sun: [1, 0.97, 0.9],       /* 直射光の色と強さ */
    amb: [0.5, 0.55, 0.64],    /* 空からの光 */
    bounce: [0.12, 0.11, 0.1], /* 地面からの照り返し */
    haze: [0.78, 0.84, 0.9], hazeD: 1400, hazeMax: 0.9,
    night: 0
  };
  /* 距離 d のかすみの強さ */
  light.hk = function (d) { return light.hazeMax * (1 - Math.exp(-d / light.hazeD)); };
  /* 法線 n・距離 d での色 → out */
  light.shade = function (base, nx, ny, nz, d, out) {
    var L = light.L, s = light.sun, a = light.amb, b = light.bounce;
    var dd = nx * L[0] + ny * L[1] + nz * L[2]; if (dd < 0) dd = 0;
    var up = 0.66 + 0.34 * ny, dn = ny < 0 ? -ny : 0;
    var h = d > 0 ? light.hk(d) : 0, hc = light.haze;
    out = out || [0, 0, 0];
    for (var i = 0; i < 3; i++) {
      var v = base[i] * (a[i] * up + b[i] * dn + s[i] * dd);
      out[i] = v * (1 - h) + hc[i] * h;
    }
    return out;
  };
  var tmp = [0, 0, 0];
  light.css = function (base, nx, ny, nz, d, alpha) { return U.css(light.shade(base, nx, ny, nz, d, tmp), alpha); };
  /* 自分で光るもの（夜の窓など）にかすみだけかける */
  light.emit = function (c, d, k, alpha) {
    var h = light.hk(d) * 0.8, hc = light.haze;
    tmp[0] = c[0] * k * (1 - h) + hc[0] * h; tmp[1] = c[1] * k * (1 - h) + hc[1] * h; tmp[2] = c[2] * k * (1 - h) + hc[2] * h;
    return U.css(tmp, alpha);
  };
  /* かすみだけ（色そのまま） */
  light.fog = function (c, d, out) {
    var h = light.hk(d), hc = light.haze;
    out = out || tmp;
    out[0] = c[0] * (1 - h) + hc[0] * h; out[1] = c[1] * (1 - h) + hc[1] * h; out[2] = c[2] * (1 - h) + hc[2] * h;
    return out;
  };

  /* ---------- 光のにじみの画像（作り置き） ---------- */
  MR.glowImg = (function () {
    var s = 64, c = U.canvas(s, s), x = c.getContext('2d');
    var gr = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0.14)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, s, s);
    return c;
  })();
  /* その場で加算のにじみを描く（手前のものに隠れるように） */
  MR.glowAt = function (ctx, x, y, s, hex, a) {
    if (s < 1 || a <= 0.01) return;
    /* 画面いっぱいの加算はとても重いので、大きさに上限 */
    if (s > 200) s = 200;
    if (x + s < 0 || y + s < 0 || x - s > cam.W || y - s > cam.H) return;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a > 1 ? 1 : a;
    ctx.drawImage(MR.glow(hex), x - s, y - s, s * 2, s * 2);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  };
  /* 色つきのにじみ（色ごとに1枚） */
  var glowCache = {};
  MR.glow = function (hex) {
    if (glowCache[hex]) return glowCache[hex];
    var s = 64, c = U.canvas(s, s), x = c.getContext('2d');
    var col = U.hex(hex), r = col[0] * 255 | 0, gg = col[1] * 255 | 0, b = col[2] * 255 | 0;
    var gr = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, 'rgba(' + r + ',' + gg + ',' + b + ',0.85)');
    gr.addColorStop(0.4, 'rgba(' + r + ',' + gg + ',' + b + ',0.22)');
    gr.addColorStop(1, 'rgba(' + r + ',' + gg + ',' + b + ',0)');
    x.fillStyle = gr; x.fillRect(0, 0, s, s);
    glowCache[hex] = c;
    return c;
  };
})(window);
