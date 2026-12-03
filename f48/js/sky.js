/* 閘門 — 空・遠くの山 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam;
  var SK = LK.sky = {};
  var tmp = {};

  SK.draw = function (ctx, t) {
    var hy = cam.horizonY(), W = cam.W, H = cam.H;
    var gr = ctx.createLinearGradient(0, hy - cam.f * 0.9, 0, hy);
    gr.addColorStop(0, '#4f8fd0'); gr.addColorStop(0.55, '#9cc6ea'); gr.addColorStop(0.9, '#d6e6ef'); gr.addColorStop(1, '#e6eef0');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Math.max(0, hy + 2));
    ctx.fillStyle = '#b4c6b2'; ctx.fillRect(0, hy, W, H - hy);
    LK.scene.drawClouds(ctx, t);
    /* 遠くの山なみ（方位ごとの高さ） */
    var n2 = SK.noise || (SK.noise = U.makeNoise(11));
    for (var layer = 0; layer < 3; layer++) {
      var dist = [9000, 5200, 2900][layer], col = ['#b9ccd8', '#a7bfc4', '#93b09c'][layer];
      ctx.beginPath();
      var first = true;
      for (var a = -1.4; a <= 2.6; a += 0.02) {
        var hgt = [420, 170, 70][layer] * (0.35 + 0.65 * n2.fbm(a * [1.6, 2.4, 3.5][layer] + layer * 7, 0.3, 3));
        cam.proj(cam.x + Math.sin(a) * dist, hgt, cam.z + Math.cos(a) * dist, tmp);
        if (tmp.z < 1) continue;
        if (first) { ctx.moveTo(tmp.sx, hy + 2); first = false; }
        ctx.lineTo(tmp.sx, tmp.sy);
      }
      ctx.lineTo(tmp.sx, hy + 2); ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    }
  };
})(window);
