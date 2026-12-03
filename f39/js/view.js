/* ロープウェイ — 画面とカメラ
   カメラは水平向き（上下には傾けない）。下を見たいときは画面の中心をずらす（シフトレンズ）。
   左右の向き（yaw）は自由。世界：x 東（右）・y 上・z 北（奥）、単位 m。 */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U;

  var V = RW.view = {
    canvas: null, ctx: null,
    W: 1, H: 1, dpr: 1, quality: 1,
    maxPix: 3.2e6,
    /* カメラ */
    x: 0, y: 0, z: 0, yaw: 0, f: 1000, ox: 0, oy: 0,
    fx: 0, fz: 1, rx: 1, rz: 0,
    zoom: 1, oyK: 0.4,
    near: 1.5,

    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      var q = U.qp('q');
      if (q) this.quality = q;
      this.resize();
    },
    resize: function () {
      var W = Math.max(320, g.innerWidth || 1024), H = Math.max(240, g.innerHeight || 768);
      this.W = W; this.H = H;
      var dpr = Math.min(g.devicePixelRatio || 1, 2);
      var lim = Math.sqrt(this.maxPix / (W * H));
      dpr = Math.min(dpr, lim) * this.quality;
      this.dpr = Math.max(0.5, dpr);
      this.canvas.width = Math.round(W * this.dpr);
      this.canvas.height = Math.round(H * this.dpr);
      this.update();
    },
    /* 基本の焦点距離：長い辺に約 62° の画角（縦向きでは横がせまく、上下が広くなる） */
    baseF: function () { return 0.5 * Math.max(this.W, this.H * 1.25) / Math.tan(31 * U.DEG); },
    set: function (x, y, z, yaw, zoom, oyK) {
      this.x = x; this.y = y; this.z = z; this.yaw = yaw;
      if (zoom !== undefined) this.zoom = zoom;
      if (oyK !== undefined) this.oyK = oyK;
      this.update();
    },
    update: function () {
      this.f = this.baseF() * this.zoom;
      this.ox = this.W * 0.5;
      this.oy = this.H * this.oyK;
      this.fx = Math.sin(this.yaw); this.fz = Math.cos(this.yaw);
      this.rx = this.fz; this.rz = -this.fx;
    },
    /* 世界 → 画面（CSS px）。o.x, o.y, o.d（奥行き）。手前すぎるときは false */
    proj: function (X, Y, Z, o) {
      var dx = X - this.x, dz = Z - this.z;
      var d = dx * this.fx + dz * this.fz;
      o.d = d;
      if (d < this.near) return false;
      var r = dx * this.rx + dz * this.rz;
      var k = this.f / d;
      o.x = this.ox + r * k;
      o.y = this.oy - (Y - this.y) * k;
      o.k = k;
      return true;
    },
    depth: function (X, Z) { return (X - this.x) * this.fx + (Z - this.z) * this.fz; }
  };
})(window);
