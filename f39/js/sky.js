/* ロープウェイ — 空・太陽・時刻の光
   k: 0 = 昼（朝の高い光）、1 = 夕日、1.6 = たそがれ */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, T = RW.terrain;
  var S = RW.sky = { k: 0, L: null, sun: [0, 1, 0], under: 1 };

  var KEYS = {
    zen: [[0, [46, 104, 192]], [0.6, [52, 96, 170]], [1, [44, 62, 124]], [1.3, [26, 34, 78]], [1.7, [12, 16, 40]]],
    mid: [[0, [110, 160, 220]], [0.6, [130, 160, 205]], [1, [150, 130, 170]], [1.3, [90, 78, 120]], [1.7, [30, 30, 62]]],
    hor: [[0, [196, 216, 234]], [0.6, [214, 214, 220]], [1, [236, 168, 132]], [1.3, [190, 110, 100]], [1.7, [62, 48, 70]]],
    horSun: [[0, [236, 238, 236]], [0.6, [248, 230, 200]], [1, [255, 186, 96]], [1.3, [240, 120, 60]], [1.7, [110, 60, 60]]],
    sun: [[0, [255, 246, 226]], [0.6, [255, 226, 180]], [1, [255, 150, 70]], [1.2, [210, 90, 50]], [1.35, [60, 30, 30]], [1.7, [0, 0, 0]]],
    sky: [[0, [120, 150, 190]], [0.6, [118, 132, 170]], [1, [112, 100, 150]], [1.3, [70, 60, 104]], [1.7, [26, 26, 50]]],
    cSun: [[0, [250, 250, 252]], [0.6, [255, 240, 214]], [1, [255, 168, 96]], [1.2, [230, 110, 80]], [1.4, [90, 60, 80]], [1.7, [10, 10, 20]]],
    cSky: [[0, [140, 166, 206]], [0.6, [146, 156, 192]], [1, [136, 110, 166]], [1.3, [96, 74, 124]], [1.7, [34, 34, 58]]],
    haze: [[0, [182, 202, 224]], [0.6, [196, 200, 212]], [1, [180, 140, 150]], [1.3, [120, 86, 100]], [1.7, [38, 36, 58]]],
    hazeSun: [[0, [226, 230, 236]], [0.6, [240, 222, 196]], [1, [255, 170, 100]], [1.3, [220, 110, 70]], [1.7, [70, 50, 60]]]
  };

  S.set = function (k) {
    S.k = k;
    var sk = U.clamp(k, 0, 1);
    /* 太陽の向き（昼 → 夕日）。たそがれでは地平線の下へ */
    var a = W.SUN_DAY, b = W.SUN_SET, t = U.smooth(sk);
    var v = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    if (k > 1) v[1] = b[1] - (k - 1) * 0.12;
    var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    S.sun = [v[0] / l, v[1] / l, v[2] / l];
    var R = U.ramp;
    S.zen = R(KEYS.zen, k); S.mid = R(KEYS.mid, k); S.hor = R(KEYS.hor, k); S.horSun = R(KEYS.horSun, k);
    S.sunCol = R(KEYS.sun, k);
    /* 地形の光：日なたの強さは 夕日 ほど 斜めの面だけ */
    var sunI = 1.05 - 0.15 * U.sstep(0.6, 1, k);
    /* 雲の下にいる間は、日ざしが雲にさえぎられて やわらかい光 */
    var und = S.under || 0;
    /* 雲の明るさ（たそがれには暗くなる） */
    var lf = 1 - 0.72 * U.sstep(0.95, 1.6, k);
    S.L = {
      sunK: U.smooth(U.sstep(0.35, 1, k)),
      sun: U.mul(R(KEYS.sun, k), sunI * 1.02 * (1 - 0.74 * und)),
      /* 雲の上では 雲の照り返しで かげも明るい。雲の下（くもり）は 青より灰色の光 */
      sky: U.mul(U.mix(R(KEYS.sky, k), U.mul([150, 152, 156], lf), 0.55 * und), 0.8 + 0.26 * und),
      cSun: R(KEYS.cSun, k),
      cSky: U.mul(R(KEYS.cSky, k), 1.0)
    };
    /* 雲の底の色（厚い所は暗く、うすい所は光が透けて明るい） */
    T.deckLo = U.mix(U.mul(R(KEYS.cSky, k), 1.05), U.mul([150, 158, 172], lf), 0.5);
    T.deckHi = U.mix(R(KEYS.cSun, k), U.mul([250, 251, 252], lf), 0.3);
    T.hz = R(KEYS.haze, k);
    T.hzSun = R(KEYS.hazeSun, k);
    var hl = Math.sqrt(S.sun[0] * S.sun[0] + S.sun[2] * S.sun[2]);
    T.sunDirX = S.sun[0] / hl; T.sunDirZ = S.sun[2] / hl;
    T.sunPow = 0.25 + 0.75 * U.sstep(0.3, 1, k);
  };

  /* 太陽の画面の位置 */
  S.sunScreen = function () {
    var s = S.sun, o = {};
    var d = s[0] * V.fx + s[2] * V.fz;
    if (d <= 0.05) return null;
    var r = s[0] * V.rx + s[2] * V.rz;
    return { x: V.ox + V.f * r / d, y: V.oy - V.f * s[1] / d, d: d };
  };

  S.draw = function (c) {
    var Wd = V.W, H = V.H, hy = V.oy;
    /* 縦のグラデーション（上ほど濃い青） */
    var topAng = Math.atan2(hy, V.f);   /* 画面上端の見上げ角 */
    var gr = c.createLinearGradient(0, 0, 0, Math.max(hy + 40, 1));
    gr.addColorStop(0, U.rgb(U.mix(S.mid, S.zen, U.sat(topAng / 0.7))));
    gr.addColorStop(U.clamp(1 - 0.35 / Math.max(0.3, topAng / 0.3), 0.05, 0.8), U.rgb(S.mid));
    /* 見下ろす時（地平線が画面の上の外）も 0..1 におさめる */
    gr.addColorStop(U.clamp(hy / (hy + 40) - 0.0001, 0.81, 0.9999), U.rgb(S.hor));
    gr.addColorStop(1, U.rgb(S.hor));
    c.fillStyle = gr;
    c.fillRect(0, 0, Wd, H);
    /* 太陽の方の明るさ（横に広い光） */
    var sp = S.sunScreen(), k = S.k;
    var sx, sy;
    if (sp) { sx = sp.x; sy = sp.y; }
    else {
      /* 画面の外：左右どちらか */
      var r = S.sun[0] * V.rx + S.sun[2] * V.rz;
      sx = r > 0 ? Wd * 1.6 : -Wd * 0.6; sy = hy;
    }
    var glowA = 0.35 + 0.5 * U.sstep(0.4, 1, k) - 0.6 * U.sstep(1.25, 1.7, k);
    if (glowA > 0.01) {
      c.save();
      c.translate(sx, Math.min(sy, hy));
      c.scale(1.8, 1);
      var R1 = Math.max(Wd, H) * (0.55 + 0.35 * U.sat(k));
      var gg = c.createRadialGradient(0, 0, 0, 0, 0, R1);
      var hs = S.horSun;
      gg.addColorStop(0, U.rgb(hs, glowA));
      gg.addColorStop(0.35, U.rgb(hs, glowA * 0.4));
      gg.addColorStop(1, U.rgb(hs, 0));
      c.fillStyle = gg;
      c.fillRect(-R1, -R1, R1 * 2, R1 * 2);
      c.restore();
    }
    /* 夕方：太陽の高さあたりに赤い帯 */
    var band = U.sstep(0.65, 1.0, k) * (1 - U.sstep(1.35, 1.75, k));
    if (band > 0.01) {
      var bg = c.createLinearGradient(0, hy - H * 0.22, 0, hy + 10);
      bg.addColorStop(0, 'rgba(255,140,90,0)');
      bg.addColorStop(0.7, U.rgb([255, 150, 90], band * 0.35));
      bg.addColorStop(1, U.rgb([255, 120, 70], band * 0.5));
      c.fillStyle = bg;
      c.fillRect(0, hy - H * 0.22, Wd, H * 0.22 + 10);
    }
  };

  /* 太陽の円盤とまぶしさ（地形のあとに重ねる：山に沈むときは地形が手前） */
  S.drawSun = function (c, occl) {
    var sp = S.sunScreen();
    if (!sp) return;
    var k = S.k, col = S.sunCol;
    if (k > 1.32) return;
    var r = Math.max(5, V.f * 0.0047);
    c.save();
    c.globalCompositeOperation = 'lighter';
    var R = r * (6 + 6 * U.sat(k));
    var gg = c.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, R);
    var a = 0.7 - 0.3 * U.sstep(1, 1.3, k);
    gg.addColorStop(0, U.rgb(col, a));
    gg.addColorStop(0.15, U.rgb(col, a * 0.45));
    gg.addColorStop(1, U.rgb(col, 0));
    c.fillStyle = gg;
    c.fillRect(sp.x - R, sp.y - R, R * 2, R * 2);
    c.restore();
    c.fillStyle = U.rgb(U.mix([255, 252, 240], col, 0.5 * U.sat(k)));
    c.beginPath();
    /* 地平線ちかくは少しつぶれる */
    c.ellipse(sp.x, sp.y, r, r * (1 - 0.12 * U.sstep(0.8, 1.1, k)), 0, 0, Math.PI * 2);
    c.fill();
  };
})(window);
