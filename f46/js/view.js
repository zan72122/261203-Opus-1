/* 大型フェリーの出港 — 画面とカメラ（岸壁に立つ人の目の高さから、ふつうのカメラのように写す） */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U;

  var V = FE.view = {
    canvas: null, ctx: null, W: 1194, H: 834, dpr: 1, maxPix: 3.2e6, quality: 1,
    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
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
    }
  };

  /* 世界：x 東（右）, y 上, z 北（奥）。見る人は向かいの桟橋 (0, EYE, 0) に立つ。単位は m */
  FE.EYE = 9;

  var cam = FE.cam = {
    yaw: 0, pitch: 0, F: 1200,
    ex: 0, ey: FE.EYE, ez: 0,
    cy: 1, sy: 0, cp: 1, sp: 0, ox: 0, oy: 0,
    mirror: false,          /* true のとき水面に映った姿（y を反転）を写す */
    begin: function () {
      this.cy = Math.cos(this.yaw); this.sy = Math.sin(this.yaw);
      this.cp = Math.cos(this.pitch); this.sp = Math.sin(this.pitch);
      this.ox = V.W * 0.5; this.oy = V.H * 0.5;
    },
    /* 世界 → 画面。o.s は 1m が何 px か、o.z は奥行き（負なら後ろ） */
    proj: function (x, y, z, o) {
      var dx = x - this.ex, dy = (this.mirror ? -y : y) - this.ey, dz = z - this.ez;
      var x1 = dx * this.cy - dz * this.sy, z1 = dx * this.sy + dz * this.cy;
      var y2 = dy * this.cp - z1 * this.sp, z2 = dy * this.sp + z1 * this.cp;
      o.z = z2;
      if (z2 < 0.5) z2 = 0.5;
      o.x = this.ox + this.F * x1 / z2; o.y = this.oy - this.F * y2 / z2; o.s = this.F / z2;
      return o;
    },
    /* 方位・仰角（ラジアン）→ 画面（遠くのもの用） */
    projDir: function (az, el, o) {
      var ce = Math.cos(el);
      return this.proj(this.ex + Math.sin(az) * ce * 1e5, this.ey + Math.sin(el) * 1e5, this.ez + Math.cos(az) * ce * 1e5, o);
    },
    horizonY: function () { return this.oy + this.F * Math.tan(this.pitch); },
    /* 画面の行 → 水面までの水平の奥行き v（カメラの向き）と、奥行き z2。地平線より上なら null */
    rowToWater: function (y, o) {
      var k = (this.oy - y) / this.F, h = this.ey;
      var den = this.sp + k * this.cp;
      if (den >= -1e-6) return null;
      var v = h * (k * this.sp - this.cp) / den;
      o.v = v; o.z2 = -h * this.sp + v * this.cp;   /* z2 = dy*sp + v*cp, dy = -h */
      return o;
    },
    /* 画面の点 → 水面の世界座標 */
    screenToWater: function (sx, sy, o) {
      var r = this.rowToWater(sy, o); if (!r) return null;
      var u = (sx - this.ox) * r.z2 / this.F, v = r.v;
      o.x = this.ex + u * this.cy + v * this.sy;
      o.z = this.ez - u * this.sy + v * this.cy;
      return o;
    },
    /* 多角形を画面に（目の前の面で切ってから）。pts は [x,y,z, x,y,z, ...] */
    path: function (ctx, pts, close) {
      var n = pts.length / 3, i, A = this._a, B = this._b, any = false, first = true, prevIn = false, px = 0, py = 0, pz = 0;
      var NEAR = 2;
      for (i = 0; i <= n; i++) {
        if (i === n && !close) break;
        var k = (i % n) * 3, x = pts[k], y = pts[k + 1], z = pts[k + 2];
        this.proj(x, y, z, A);
        var inn = A.z > NEAR;
        if (i > 0 && inn !== prevIn) {
          /* 境目の点 */
          this.proj(px, py, pz, B);
          var t = (NEAR - B.z) / (A.z - B.z);
          this.proj(px + (x - px) * t, py + (y - py) * t, pz + (z - pz) * t, B);
          if (first) { ctx.moveTo(B.x, B.y); first = false; } else ctx.lineTo(B.x, B.y);
          any = true;
        }
        if (inn && !(i === n)) { if (first) { ctx.moveTo(A.x, A.y); first = false; } else ctx.lineTo(A.x, A.y); any = true; }
        prevIn = inn; px = x; py = y; pz = z;
      }
      if (close && any) ctx.closePath();
      return any;
    },
    _a: {}, _b: {},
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
})(window);
