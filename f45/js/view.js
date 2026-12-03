/* ヘリコプター — 画面とカメラ（見る人の目の位置から、ふつうのカメラのように写す） */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U;

  var V = HL.view = {
    canvas: null, ctx: null, W: 1194, H: 834, dpr: 1, maxPix: 3.4e6, quality: 1,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      this.resize();
    },
    resize: function () {
      var w = g.innerWidth || 1194, h = g.innerHeight || 834;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix * this.quality / (w * h));
      dpr = Math.max(0.6, Math.min(dpr, lim));
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
      this.portrait = h > w * 1.05;
      this.ver = (this.ver || 0) + 1;
    }
  };

  /* 世界：x 右, y 上, z 奥（m）。見る人は (0, EYE, 0)、ヘリポートの中心は (0, 0, PAD_Z) */
  HL.EYE = 2.4;
  HL.PAD_Z = 30;
  HL.NEAR = 0.6;

  var cam = HL.cam = {
    yaw: 0, pitch: 0, F: 2000,
    ex: 0, ey: HL.EYE, ez: 0,
    cy: 1, sy: 0, cp: 1, sp: 0, ox: 0, oy: 0, shx: 0, shy: 0,
    begin: function () {
      this.cy = Math.cos(this.yaw); this.sy = Math.sin(this.yaw);
      this.cp = Math.cos(this.pitch); this.sp = Math.sin(this.pitch);
      this.ox = V.W * 0.5 + this.shx; this.oy = V.H * 0.5 + this.shy;
    },
    /* 世界 → カメラの座標（o.x 右, o.y 上, o.z 奥） */
    toCam: function (x, y, z, o) {
      var dx = x - this.ex, dy = y - this.ey, dz = z - this.ez;
      var x1 = dx * this.cy - dz * this.sy, z1 = dx * this.sy + dz * this.cy;
      o.x = x1; o.y = dy * this.cp - z1 * this.sp; o.z = dy * this.sp + z1 * this.cp;
      return o;
    },
    /* 世界 → 画面。o.s は 1m が何 px か、o.z は奥行き（小さすぎると後ろ） */
    proj: function (x, y, z, o) {
      this.toCam(x, y, z, o);
      var z2 = o.z < HL.NEAR ? HL.NEAR : o.z;
      o.x = this.ox + this.F * o.x / z2; o.y = this.oy - this.F * o.y / z2; o.s = this.F / z2;
      return o;
    },
    /* 方向（方位 az：0 が正面奥・右が正、仰角 el）→ 画面 */
    projDir: function (az, el, o) {
      var ce = Math.cos(el), dx = Math.sin(az) * ce, dy = Math.sin(el), dz = Math.cos(az) * ce;
      var x1 = dx * this.cy - dz * this.sy, z1 = dx * this.sy + dz * this.cy;
      var y2 = dy * this.cp - z1 * this.sp, z2 = dy * this.sp + z1 * this.cp;
      o.z = z2;
      if (z2 < 0.02) z2 = 0.02;
      o.x = this.ox + this.F * x1 / z2; o.y = this.oy - this.F * y2 / z2;
      return o;
    },
    /* 画面の横位置 → 方位（だいたい） */
    xToAz: function (x) { return this.yaw + Math.atan((x - this.ox) / this.F); },
    /* 地平線（仰角0）の画面の高さ（画面の中央で） */
    horizonY: function () { return this.oy + this.F * Math.tan(this.pitch); },
    /* 画面の点 → 地面（y=0）の点。見つからなければ null */
    toGround: function (sx, sy, out) {
      var x1 = (sx - this.ox) / this.F, y2 = -(sy - this.oy) / this.F, z2 = 1;
      /* カメラ → 世界の向き */
      var dy = y2 * this.cp + z2 * this.sp, z1 = -y2 * this.sp + z2 * this.cp;
      var dx = x1 * this.cy + z1 * this.sy, dz = -x1 * this.sy + z1 * this.cy;
      if (dy > -1e-4) return null;
      var t = -this.ey / dy;
      out.x = this.ex + dx * t; out.z = this.ez + dz * t; out.d = t;
      return out;
    },
    /* 世界の点を画面の (fx, fy) 割合の位置に置く向き */
    aim: function (x, y, z, fx, fy, F, out) {
      var dx = x - this.ex, dy = y - this.ey, dz = z - this.ez, h = Math.sqrt(dx * dx + dz * dz);
      var az = Math.atan2(dx, dz), el = Math.atan2(dy, h);
      out.yaw = az - Math.atan((fx - 0.5) * V.W / F);
      out.pitch = el - Math.atan((0.5 - fy) * V.H / F);
      out.F = F;
      return out;
    }
  };

  /* 多角形（世界の点 [x,y,z,...]）を手前で切って画面の道を作る。点が残れば true */
  var CA = [], CB = [], TP = {};
  HL.polyPath = function (ctx, pts, noBegin) {
    var n = pts.length / 3, i, k = 0;
    CA.length = 0;
    for (i = 0; i < n; i++) { cam.toCam(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], TP); CA.push(TP.x, TP.y, TP.z); }
    /* 手前の面で切る */
    var near = HL.NEAR, inAll = true;
    for (i = 0; i < n; i++) if (CA[i * 3 + 2] < near) { inAll = false; break; }
    var src = CA;
    if (!inAll) {
      CB.length = 0;
      for (i = 0; i < n; i++) {
        var j = (i + 1) % n;
        var az = CA[i * 3 + 2], bz = CA[j * 3 + 2];
        var ain = az >= near, bin = bz >= near;
        if (ain) CB.push(CA[i * 3], CA[i * 3 + 1], az);
        if (ain !== bin) {
          var t = (near - az) / (bz - az);
          CB.push(CA[i * 3] + (CA[j * 3] - CA[i * 3]) * t, CA[i * 3 + 1] + (CA[j * 3 + 1] - CA[i * 3 + 1]) * t, near);
        }
      }
      src = CB; n = CB.length / 3;
      if (n < 3) return false;
    }
    if (!noBegin) ctx.beginPath();
    var F = cam.F, ox = cam.ox, oy = cam.oy;
    for (i = 0; i < n; i++) {
      var X = ox + F * src[i * 3] / src[i * 3 + 2], Y = oy - F * src[i * 3 + 1] / src[i * 3 + 2];
      if (k++ === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
    }
    ctx.closePath();
    return true;
  };
  HL.fillPoly = function (ctx, pts, style) {
    if (HL.polyPath(ctx, pts)) { ctx.fillStyle = style; ctx.fill(); }
  };
})(window);
