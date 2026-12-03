/* はしご車の放水 — 太陽・空・雲・光の当たり方
   太陽はカメラの左うしろにある（だから見ている空は太陽と反対がわ）。
   時間とともに太陽の高さ el が下がり、昼 → 夕方 → たそがれ。
   ものの色 = もとの色 ×（空の光 + 太陽の光 × 面の向き）。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, cam = HS.cam, V = HS.view;
  var SK = HS.sky = {};
  var D = U.D2R;

  /* 太陽と反対の点（虹の中心）の方位：正面から右へ 36° */
  SK.az = 36 * D;
  SK.elDeg = 45;

  var keysSunCol = [
    [-3, [0.80, 0.36, 0.26]], [0, [0.98, 0.50, 0.30]], [3, [1.0, 0.63, 0.40]], [8, [1.0, 0.78, 0.56]],
    [15, [1.0, 0.89, 0.76]], [28, [1.0, 0.95, 0.88]], [50, [1.0, 0.97, 0.93]]
  ];
  var keysSunI = [[-2.5, 0], [0, 0.42], [3, 0.82], [8, 0.95], [20, 1.0]];
  var keysAmb = [
    [-8, [0.10, 0.11, 0.20]], [-4, [0.18, 0.20, 0.33]], [-1, [0.28, 0.28, 0.42]], [3, [0.36, 0.36, 0.48]],
    [10, [0.40, 0.43, 0.54]], [25, [0.42, 0.47, 0.58]], [50, [0.44, 0.49, 0.60]]
  ];
  /* 空のいろ：[地平線, 4°, 12°, 30°, 60°] を太陽の高さごとに */
  var keysSky = [
    [-8, [[0.13, 0.15, 0.28], [0.12, 0.14, 0.28], [0.09, 0.11, 0.25], [0.06, 0.08, 0.20], [0.04, 0.05, 0.15]]],
    [-4, [[0.33, 0.33, 0.48], [0.40, 0.36, 0.52], [0.30, 0.31, 0.50], [0.17, 0.21, 0.42], [0.10, 0.14, 0.32]]],
    [-1.5, [[0.50, 0.46, 0.60], [0.72, 0.56, 0.64], [0.55, 0.50, 0.66], [0.34, 0.39, 0.62], [0.19, 0.26, 0.50]]],
    [1.5, [[0.86, 0.70, 0.66], [0.94, 0.70, 0.66], [0.74, 0.64, 0.76], [0.47, 0.53, 0.76], [0.27, 0.37, 0.64]]],
    [5, [[0.92, 0.80, 0.72], [0.93, 0.77, 0.73], [0.76, 0.73, 0.83], [0.50, 0.60, 0.83], [0.29, 0.43, 0.73]]],
    [12, [[0.88, 0.86, 0.84], [0.80, 0.83, 0.88], [0.62, 0.73, 0.89], [0.42, 0.59, 0.88], [0.25, 0.45, 0.80]]],
    [25, [[0.82, 0.88, 0.93], [0.72, 0.82, 0.93], [0.54, 0.71, 0.92], [0.36, 0.58, 0.90], [0.21, 0.44, 0.83]]],
    [50, [[0.80, 0.88, 0.95], [0.69, 0.81, 0.94], [0.50, 0.69, 0.93], [0.32, 0.56, 0.90], [0.19, 0.42, 0.84]]]
  ];
  function keyedArr(keys, s) {
    if (s <= keys[0][0]) return keys[0][1];
    for (var i = 1; i < keys.length; i++) {
      if (s <= keys[i][0]) {
        var t = U.smooth((s - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])), a = keys[i - 1][1], b = keys[i][1], o = [];
        for (var j = 0; j < a.length; j++) o.push(U.mix3(a[j], b[j], t));
        return o;
      }
    }
    return keys[keys.length - 1][1];
  }

  /* 太陽の高さ（度）を決めて、光と空の色をまとめて計算 */
  SK.set = function (elDeg) {
    SK.elDeg = elDeg;
    var el = Math.max(-0.5, elDeg) * D;
    SK.L = [-Math.sin(SK.az) * Math.cos(el), Math.sin(el), -Math.cos(SK.az) * Math.cos(el)];
    SK.sunCol = U.keyed(keysSunCol, elDeg, true);
    SK.sunI = U.keyed(keysSunI, elDeg, false);
    SK.amb = U.keyed(keysAmb, elDeg, true);
    SK.sun = U.scale3(SK.sunCol, SK.sunI);
    SK.cols = keyedArr(keysSky, elDeg);
    SK.horizon = SK.cols[0];
    /* 遠くのかすみの色（地平線の空より少し暗い） */
    SK.haze = U.mix3(SK.cols[0], SK.cols[1], 0.3);
    /* 影の濃さ（太陽が弱いと影はうすい） */
    SK.shadowA = 0.42 * U.sat(SK.sunI * 1.15);
    /* 夕方の度合い（0：昼、1：日の入り） */
    SK.eve = U.sstep(22, 2, elDeg);
    SK.night = U.sstep(1, -6, elDeg);
  };

  /* 面の色：base[rgb] と法線 (nx,ny,nz)、occ（くぼみの暗さ 0..1） */
  SK.lit = function (base, nx, ny, nz, occ) {
    var L = SK.L, d = nx * L[0] + ny * L[1] + nz * L[2];
    if (d < 0) d = 0;
    var o = occ === undefined ? 1 : occ, a = SK.amb, s = SK.sun;
    /* 上向きの面は空の光を多く受ける */
    var sk = 0.85 + 0.25 * ny;
    return [base[0] * (a[0] * sk * o + s[0] * d), base[1] * (a[1] * sk * o + s[1] * d), base[2] * (a[2] * sk * o + s[2] * d)];
  };
  SK.litCss = function (base, nx, ny, nz, occ, alpha) { return U.css(SK.lit(base, nx, ny, nz, occ), alpha); };
  /* 正面（カメラ向き）の面 */
  SK.front = function (base, occ) { return SK.litCss(base, 0, 0, -1, occ); };

  /* ---------- 空 ---------- */
  var ELS = [0, 4, 12, 30, 60];
  SK.drawSky = function (ctx, yTop, yBot) {
    cam.screen(ctx);
    var oy = cam.oy, f = cam.f * cam.my, y0 = oy - f * Math.tan(60 * D), gr = ctx.createLinearGradient(0, y0, 0, oy);
    var span = oy - y0;
    for (var i = ELS.length - 1; i >= 0; i--) {
      var yy = oy - f * Math.tan(ELS[i] * D);
      gr.addColorStop(U.clamp((yy - y0) / span, 0, 1), U.css(SK.cols[i]));
    }
    ctx.fillStyle = gr;
    ctx.fillRect(0, yTop, V.W, yBot - yTop);
  };

  /* ---------- 雲（遠くの小さなわた雲） ----------
     濃さの場（ドームの形 + もこもこ + 細かいノイズ）を数値で作り、平らな底で切る。
     太陽はうしろ上なので、見えている面は明るく、底と、もこもこの下側は青みの灰色。 */
  var clouds = [], cloudKey = '';
  function bakeCloudMasks(c) {
    var w = 220, h = Math.round(w * c.h / c.w) + 8, r = U.rng(c.seed), n = U.makeNoise(c.seed & 1023);
    var bil = [], nb = 7 + Math.floor(r() * 4), i;
    for (i = 0; i < nb; i++) {
      var t = (i + 0.5) / nb + r.range(-0.04, 0.04), dome = Math.sin(Math.PI * t);
      bil.push({ x: w * (0.1 + 0.8 * t), y: h * (0.88 - 0.55 * dome * r.range(0.75, 1.05)), r: w * (0.07 + 0.08 * dome) * r.range(0.8, 1.2) });
    }
    bil.push({ x: w * 0.5 + r.range(-15, 15), y: h * 0.32, r: w * 0.13 });
    var A = new Float32Array(w * h), B = new Float32Array(w * h), base = h * 0.9;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var dmax = 0, lit = 0;
        for (i = 0; i < bil.length; i++) {
          var q = bil[i], dx = (x - q.x) / q.r, dy = (y - q.y) / (q.r * 0.9), dd = 1 - (dx * dx + dy * dy);
          if (dd > dmax) { dmax = dd; lit = 0.5 + 0.5 * (-dy * 0.75 - dx * 0.35); }
        }
        var nz = n.fbm(x * 0.06, y * 0.06, 4) * 0.55;
        var dens = U.sstep(-0.02, 0.4, dmax + nz * 0.4 - 0.05) * U.sstep(base + 2, base - 5, y);
        var hgt = U.sat((base - y) / (h * 0.75));
        var L = U.sat(0.25 + 0.45 * lit + 0.45 * hgt + nz * 0.35) * U.sstep(base, base - h * 0.25, y);
        A[y * w + x] = dens; B[y * w + x] = dens * L;
      }
    }
    c.tt = { a: U.alphaCanvas(w, h, A), b: U.alphaCanvas(w, h, B), out: U.canvas(w, h) };
  }
  SK.initClouds = function (seed) {
    var r = U.rng(seed);
    clouds.length = 0;
    var spots = [[-0.62, 0.62], [-0.05, 0.92], [0.62, 0.55], [1.15, 0.80], [-1.1, 0.42], [0.28, 0.33], [1.5, 0.38], [-0.4, 1.25], [0.75, 1.3]];
    for (var i = 0; i < spots.length; i++) {
      var z = r.range(2200, 3600), wm = r.range(380, 760) * (spots[i][1] < 0.45 ? 0.7 : 1);
      var c = { x: spots[i][0] * z + r.range(-80, 80), y: spots[i][1] * z, z: z, w: wm, h: wm * r.range(0.32, 0.46), seed: Math.floor(r() * 1e9) };
      bakeCloudMasks(c);
      clouds.push(c);
    }
    cloudKey = '';
  };
  SK.drawClouds = function (ctx, t) {
    var key = Math.round(SK.elDeg * 3);
    if (key !== cloudKey) {
      cloudKey = key;
      var lit = U.css(U.mix3(SK.lit([1, 1, 1], -0.3, 0.5, -0.8), [1, 1, 1], 0.05));
      var dark = U.css(U.mix3(SK.lit([0.82, 0.85, 0.92], 0, -0.4, -0.6, 0.95), SK.cols[2], 0.35));
      for (var i = 0; i < clouds.length; i++) U.tint2(clouds[i].tt, dark, lit);
    }
    cam.screen(ctx);
    var o = {};
    ctx.globalAlpha = 0.96 * (1 - 0.4 * SK.night);
    for (var j = 0; j < clouds.length; j++) {
      var c = clouds[j];
      cam.P(c.x + t * 3.5, c.y, c.z, o);
      var w = c.w * o.s, h = w * c.tt.out.height / c.tt.out.width;
      if (o.x + w < 0 || o.x - w > V.W || o.y + h < 0) continue;
      ctx.drawImage(c.tt.out, o.x - w * 0.5, o.y - h * 0.85, w, h);
    }
    ctx.globalAlpha = 1;
  };

  /* 夕方：ねぐらへ帰る鳥（遠くの小さな影） */
  SK.drawBirds = function (ctx, t, amount) {
    if (amount <= 0.01) return;
    cam.screen(ctx);
    ctx.strokeStyle = U.css(U.mix3([0.12, 0.10, 0.14], SK.cols[2], 0.25), 0.8 * amount);
    ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var i = 0; i < 5; i++) {
      var ph = t * 0.035 + i * 0.07, u = -1.1 + ((ph % 1.3 + 1.3) % 1.3) * 2.2, v = 0.42 + 0.06 * Math.sin(i * 2.1) + i * 0.025;
      var sx = cam.u2sx(u + 0.03 * Math.sin(i)), sy = cam.v2sy(v), s = 7 + (i % 2) * 2;
      var fl = Math.sin(t * 7 + i * 1.7);
      ctx.moveTo(sx - s, sy - s * 0.35 * fl - 1);
      ctx.quadraticCurveTo(sx - s * 0.45, sy - s * 0.4 * fl - 1.5, sx, sy);
      ctx.quadraticCurveTo(sx + s * 0.45, sy - s * 0.4 * fl - 1.5, sx + s, sy - s * 0.35 * fl - 1);
    }
    ctx.stroke();
  };
})(window);
