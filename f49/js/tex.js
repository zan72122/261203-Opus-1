/* からくり時計台 — 素材の模様（れんが・石・しっくい）を数値で作る。
   模様は「1メートル = s 画素」で作り、ぬるときは画素の座標そのままで使う（拡大しない）。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U;
  var TX = KT.tex = {};
  var H = U.hash2;

  function tile(wm, hm, s, fn) {
    var w = Math.max(8, Math.round(wm * s)), h = Math.max(8, Math.round(hm * s));
    var c = U.canvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data, o = [0, 0, 0];
    for (var j = 0; j < h; j++) {
      for (var i = 0; i < w; i++) {
        fn((i + 0.5) / w * wm, (j + 0.5) / h * hm, i, j, o);
        var p = (j * w + i) * 4;
        d[p] = o[0] * 255; d[p + 1] = o[1] * 255; d[p + 2] = o[2] * 255; d[p + 3] = 255;
      }
    }
    x.putImageData(im, 0, 0);
    c.wm = wm; c.hm = hm;
    return c;
  }
  /* 周期的な値ノイズ（格子の数 n で一周する） */
  function pnoise(x, y, nx, ny, seed) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var x0 = ((xi % nx) + nx) % nx, x1 = (x0 + 1) % nx, y0 = ((yi % ny) + ny) % ny, y1 = (y0 + 1) % ny;
    var a = H(x0, y0, seed), b = H(x1, y0, seed), c = H(x0, y1, seed), d = H(x1, y1, seed);
    return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
  }

  /* れんが（長手積み）：1枚 0.225 × 0.075 m（目地こみ） */
  TX.brick = function (s) {
    var BL = 0.225, BH = 0.075, NX = 16, NY = 32, mort = Math.max(0.009, 1.1 / s);
    var base = [[0.60, 0.29, 0.20], [0.66, 0.34, 0.23], [0.55, 0.26, 0.20], [0.70, 0.40, 0.28], [0.50, 0.24, 0.21], [0.63, 0.31, 0.24]];
    return tile(BL * NX, BH * NY, s, function (x, y, i, j, o) {
      var row = Math.floor(y / BH), off = (row & 1) ? BL * 0.5 : 0;
      var xx = x + off, col = Math.floor(xx / BL) % NX;
      var lx = xx - Math.floor(xx / BL) * BL, ly = y - row * BH;
      var hb = H(col, row, 11), c = base[Math.floor(hb * base.length) % base.length];
      var tone = 0.86 + 0.26 * H(col, row, 12);
      /* 焼きむら：れんがの中で少し濃淡 */
      var n = pnoise(x * 18, y * 18, Math.round(BL * NX * 18), Math.round(BH * NY * 18), 5) - 0.5;
      var fine = H(i, j, 7) - 0.5;
      var dark = H(col, row, 13) < 0.08 ? 0.72 : 1;
      var r = c[0] * tone * dark * (1 + n * 0.22 + fine * 0.10), gg = c[1] * tone * dark * (1 + n * 0.2 + fine * 0.10), b = c[2] * tone * dark * (1 + n * 0.18 + fine * 0.10);
      /* 目地：上と左は影（れんがが張り出している）、下の縁は少し明るい */
      var inX = lx > mort, inY = ly > mort;
      if (!inX || !inY) {
        var m = 0.72 + 0.12 * fine;
        r = m * 0.86; gg = m * 0.83; b = m * 0.77;
        if (ly < mort * 0.6 || lx < mort * 0.5) { r *= 0.62; gg *= 0.62; b *= 0.64; }
      } else {
        var e = Math.min((lx - mort) / mort, (ly - mort) / mort, 1);
        var k = 0.84 + 0.16 * e;
        if (ly > BH - mort * 0.9) k *= 1.08;
        r *= k; gg *= k; b *= k;
      }
      o[0] = r; o[1] = gg; o[2] = b;
    });
  };

  /* 切り石（石灰岩）：段の高さ bh、長さ bl、目地 j。rustic は面取りした深い目地 */
  TX.stone = function (s, opt) {
    opt = opt || {};
    var BL = opt.bl || 0.9, BH = opt.bh || 0.45, NX = opt.nx || 6, NY = opt.ny || 8;
    var col = opt.col || [0.80, 0.74, 0.63], rustic = opt.rustic || 0, seed = opt.seed || 21;
    var jw = Math.max(0.008, 1.1 / s), ch = rustic ? 0.055 : 0;
    var W = BL * NX, HH = BH * NY;
    return tile(W, HH, s, function (x, y, i, j, o) {
      var row = Math.floor(y / BH), off = (row & 1) ? BL * (0.5 + 0.13 * (H(row, 0, seed) - 0.5)) : 0;
      var xx = (x + off) % W, cl = Math.floor(xx / BL);
      var lx = xx - cl * BL, ly = y - row * BH;
      var hb = H(cl, row, seed + 1);
      var tone = 0.9 + 0.14 * hb;
      var warm = (H(cl, row, seed + 2) - 0.5) * 0.10;
      var n = pnoise(x * 6, y * 6, Math.round(W * 6), Math.round(HH * 6), seed + 3) - 0.5;
      var n2 = pnoise(x * 30, y * 30, Math.round(W * 30), Math.round(HH * 30), seed + 4) - 0.5;
      var fine = H(i, j, seed + 5) - 0.5;
      var pit = H(i, j, seed + 6) < 0.012 ? 0.8 : 1;
      var k = tone * (1 + n * 0.16 + n2 * 0.08 + fine * 0.06) * pit;
      var r = col[0] * k * (1 + warm), gg = col[1] * k, b = col[2] * k * (1 - warm);
      var dx = Math.min(lx, BL - lx), dy = Math.min(ly, BH - ly);
      /* 石ごとのよごれ（上のほうが少し黒ずむ） */
      var dirt = 1 - 0.07 * (1 - ly / BH) * H(cl, row, seed + 8);
      r *= dirt; gg *= dirt; b *= dirt;
      if (rustic) {
        /* 面取り：上と左の斜面は日なた、下と右の斜面は影。目地の奥は暗い */
        var dt = ly, db = BH - ly, dl = lx, dr = BL - lx, m2 = Math.min(dt, db, dl, dr);
        if (m2 < jw * 0.8) { r *= 0.42; gg *= 0.42; b *= 0.46; }
        else if (m2 < ch) {
          var f = m2 === dt ? 1.16 : m2 === dl ? 1.08 : m2 === db ? 0.58 : 0.7;
          r *= f; gg *= f; b *= f * (f < 1 ? 1.06 : 0.98);
        } else {
          var rough = pnoise(x * 60, y * 60, Math.round(W * 60), Math.round(HH * 60), seed + 7) - 0.5;
          r *= 1 + rough * 0.12; gg *= 1 + rough * 0.12; b *= 1 + rough * 0.12;
        }
      } else {
        if (lx < jw || ly < jw) { var m = 0.86; r *= m; gg *= m; b *= m; if (ly < jw * 0.5) { r *= 0.85; gg *= 0.85; b *= 0.87; } }
        else if (dx < jw * 2.2 || dy < jw * 2.2) { r *= 0.97; gg *= 0.97; b *= 0.97; }
      }
      o[0] = r; o[1] = gg; o[2] = b;
    });
  };

  /* しっくい（ぬり壁）：うすいまだらとこまかなざらつき */
  TX.stucco = function (s, col) {
    var W = 3.2, HH = 3.2;
    return tile(W, HH, s, function (x, y, i, j, o) {
      var n = pnoise(x * 3, y * 3, Math.round(W * 3), Math.round(HH * 3), 31) - 0.5;
      var n2 = pnoise(x * 14, y * 14, Math.round(W * 14), Math.round(HH * 14), 32) - 0.5;
      var fine = H(i, j, 33) - 0.5;
      var k = 1 + n * 0.10 + n2 * 0.06 + fine * 0.05;
      o[0] = col[0] * k; o[1] = col[1] * k; o[2] = col[2] * k;
    });
  };

  /* 石だたみ用ではない、汎用の「こまかなむら」（乗算で使う。中間は白に近い） */
  TX.grain = function (n) {
    n = n || 256;
    var c = U.canvas(n, n), x = c.getContext('2d'), im = x.createImageData(n, n), d = im.data;
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
      var v = 0.93 + 0.07 * (pnoise(i / 9, j / 9, Math.ceil(n / 9), Math.ceil(n / 9), 41) * 0.6 + H(i, j, 42) * 0.4);
      var p = (j * n + i) * 4; d[p] = d[p + 1] = d[p + 2] = Math.min(255, v * 255); d[p + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  };

  /* パターンでぬる：パスはすでに作ってある前提。模様の原点を画素 (ox,oy) に合わせる */
  TX.fillPat = function (ctx, pat, ox, oy) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, ox || 0, oy || 0);
    ctx.fillStyle = pat;
    ctx.fill();
    ctx.restore();
  };
})(window);
