/* メリーゴーラウンド — 光の絵（電球のにじみ・消えた電球・影・きらきら）を起動時に作る */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U;
  var GL = MG.glow = {};
  /* 電球の色：0 暖かい白、1 こはく、2 赤、3 緑、4 青、5 もも */
  GL.COLORS = [[1.0, 0.8, 0.5], [1.0, 0.6, 0.22], [1.0, 0.3, 0.24], [0.45, 1.0, 0.42], [0.4, 0.62, 1.0], [1.0, 0.42, 0.78]];

  function bulb(col) {
    var S = 64, c = U.canvas(S, S), x = c.getContext('2d'), h = S / 2;
    var gr = x.createRadialGradient(h, h, 0, h, h, h);
    var r = Math.round(col[0] * 255), gg = Math.round(col[1] * 255), b = Math.round(col[2] * 255);
    function cs(a) { return 'rgba(' + r + ',' + gg + ',' + b + ',' + a + ')'; }
    gr.addColorStop(0, 'rgba(255,255,245,1)');
    gr.addColorStop(0.07, 'rgba(255,250,228,1)');
    gr.addColorStop(0.13, cs(0.75));
    gr.addColorStop(0.22, cs(0.32));
    gr.addColorStop(0.4, cs(0.11));
    gr.addColorStop(0.7, cs(0.03));
    gr.addColorStop(1, cs(0));
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
    return c;
  }
  function soft(col, S, a0) {
    var c = U.canvas(S, S), x = c.getContext('2d'), h = S / 2;
    var gr = x.createRadialGradient(h, h, 0, h, h, h);
    var r = Math.round(col[0] * 255), gg = Math.round(col[1] * 255), b = Math.round(col[2] * 255);
    for (var i = 0; i <= 8; i++) {
      var t = i / 8, a = a0 * Math.pow(1 - t, 2.2);
      gr.addColorStop(t, 'rgba(' + r + ',' + gg + ',' + b + ',' + a.toFixed(4) + ')');
    }
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
    return c;
  }
  GL.init = function () {
    GL.bulbs = GL.COLORS.map(bulb);
    /* 消えている電球：小さなガラス玉 */
    var c = U.canvas(16, 16), x = c.getContext('2d');
    var gr = x.createRadialGradient(6.5, 6, 0.5, 8, 8, 7.5);
    gr.addColorStop(0, 'rgba(255,250,235,0.95)'); gr.addColorStop(0.45, 'rgba(205,195,185,0.9)');
    gr.addColorStop(0.85, 'rgba(90,80,90,0.85)'); gr.addColorStop(1, 'rgba(60,50,60,0)');
    x.fillStyle = gr; x.beginPath(); x.arc(8, 8, 7.5, 0, U.TAU); x.fill();
    GL.off = c;
    /* 大きなやわらかい光（加算で重ねる） */
    GL.warm = soft([1.0, 0.72, 0.4], 128, 1);
    GL.white = soft([1, 1, 1], 128, 1);
    GL.pinks = [soft([1.0, 0.45, 0.7], 128, 1), soft([0.7, 0.45, 1.0], 128, 1), soft([1.0, 0.7, 0.35], 128, 1), soft([0.45, 0.75, 1.0], 128, 1)];
    /* 影（ふつうの合成で重ねる） */
    GL.shadow = soft([0.05, 0.02, 0.03], 128, 0.55);
    /* きらきら星 */
    var s = U.canvas(64, 64), y = s.getContext('2d');
    y.globalCompositeOperation = 'lighter';
    var g2 = y.createRadialGradient(32, 32, 0, 32, 32, 32);
    g2.addColorStop(0, 'rgba(255,255,240,1)'); g2.addColorStop(0.12, 'rgba(255,235,180,0.6)');
    g2.addColorStop(0.35, 'rgba(255,200,120,0.15)'); g2.addColorStop(1, 'rgba(255,200,120,0)');
    y.fillStyle = g2; y.fillRect(0, 0, 64, 64);
    y.fillStyle = 'rgba(255,248,220,0.9)';
    for (var k = 0; k < 2; k++) {
      y.save(); y.translate(32, 32); y.rotate(k * Math.PI / 2);
      y.beginPath(); y.moveTo(-31, 0); y.quadraticCurveTo(0, -1.6, 31, 0); y.quadraticCurveTo(0, 1.6, -31, 0); y.fill();
      y.restore();
    }
    GL.star = s;
  };
})(window);
