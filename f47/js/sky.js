/* 潜水艦の浮上 — 空（時間帯 S：0=午後 → 1=夕日）。
   空の色は「仰角と太陽からの角度」の式で決め、雲は遠近のついた雲の層を1画素ずつ計算して作りおく。
   海の映り込み用に、同じ式から表（LUT）も作る。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam;
  var hex = U.hex;

  var K = SB.sky = { S: -1, sunE: 0.28, sunA: -0.14, pal: null };

  /* 時間帯ごとの色（0=午後、0.5=金色の時間、1=夕日） */
  var KEYS = {
    hor:   [[0, hex('#cfdce4')], [0.5, hex('#e9dcc4')], [1, hex('#f6b47a')]],
    horAw: [[0, hex('#c6d6e2')], [0.5, hex('#d9cfc4')], [1, hex('#d9a093')]],
    up:    [[0, hex('#7fa6cb')], [0.5, hex('#8ea3bf')], [1, hex('#8b88a6')]],
    zen:   [[0, hex('#4e7db3')], [0.5, hex('#5f78a2')], [1, hex('#4b5784')]],
    glow:  [[0, hex('#fff6e0')], [0.5, hex('#ffd890')], [1, hex('#ff9a48')]],
    sun:   [[0, hex('#fffaf0')], [0.5, hex('#fff0c8')], [1, hex('#ffc070')]],
    water: [[0, hex('#0b2f40')], [0.5, hex('#0d2a3a')], [1, hex('#121f30')]],
    waterN:[[0, hex('#14465a')], [0.5, hex('#163e50')], [1, hex('#1c2c40')]],
    cLit:  [[0, hex('#fbfbf8')], [0.5, hex('#fff0d2')], [1, hex('#ffb27a')]],
    cShd:  [[0, hex('#a8b6c6')], [0.5, hex('#a7a6b4')], [1, hex('#8e7186')]],
    amb:   [[0, hex('#9fb4c8')], [0.5, hex('#b0aab0')], [1, hex('#a08690')]]
  };
  var NUMS = {
    gk1: [[0, 0.30], [0.5, 0.42], [1, 0.6]],
    gk2: [[0, 0.12], [0.5, 0.22], [1, 0.42]],
    sunI: [[0, 1.0], [0.5, 0.95], [1, 0.85]]
  };

  K.palette = function (S) {
    var p = {}, k;
    for (k in KEYS) p[k] = U.keyed(KEYS[k], S, true);
    for (k in NUMS) p[k] = U.keyed(NUMS[k], S, false);
    return p;
  };
  /* 太陽の高さ：午後 16° → 夕日 1.1° */
  K.sunElev = function (S) { return (16 - 14.9 * U.smooth(S * 0.92 + 0.08 * S * S)) * Math.PI / 180; };

  /* 空の色：e 仰角, a 方位（右が正）。out に [r,g,b] */
  K.col = function (e, a, out) {
    var p = K.pal, ee = e < 0 ? 0 : e;
    var da = Math.abs(a - K.sunA);
    var hs = Math.exp(-da / 0.55);
    var hr = p.horAw[0] + (p.hor[0] - p.horAw[0]) * hs, hg = p.horAw[1] + (p.hor[1] - p.horAw[1]) * hs, hb = p.horAw[2] + (p.hor[2] - p.horAw[2]) * hs;
    var r, gg, b;
    if (ee < 0.2) {
      var t = Math.pow(ee / 0.2, 0.55);
      r = hr + (p.up[0] - hr) * t; gg = hg + (p.up[1] - hg) * t; b = hb + (p.up[2] - hb) * t;
    } else {
      var t2 = Math.min(1, (ee - 0.2) / 0.5);
      r = p.up[0] + (p.zen[0] - p.up[0]) * t2; gg = p.up[1] + (p.zen[1] - p.up[1]) * t2; b = p.up[2] + (p.zen[2] - p.up[2]) * t2;
    }
    /* 太陽のまわりの光（前方散乱）と、太陽の側の地平線の明るさ */
    /* 光のにじみは地平線にそって横に長い */
    var de = ee - K.sunE, gam = Math.sqrt(da * da * 0.45 + de * de * 1.3);
    var gl = p.gk1 * Math.exp(-gam / 0.07) + p.gk2 * Math.exp(-gam / 0.32) + 0.10 * p.gk2 * hs * Math.exp(-ee / 0.05);
    r += p.glow[0] * gl; gg += p.glow[1] * gl; b += p.glow[2] * gl;
    out[0] = r; out[1] = gg; out[2] = b;
    return out;
  };

  /* ---------- 雲の層（高さ 2.4km）：密度と光の当たり方を作りおき ---------- */
  var SCL = 2;               /* 空の絵は 1/2 の解像度 */
  var sw = 0, sh = 0, skyCv = null, skyCx = null, img = null, buf = null;
  var dens = null, lit = null, haze = null, elev = null, azim = null;
  var noise = U.makeNoise(4721);
  var baked = false;

  K.resize = function () {
    sw = Math.ceil(cam.W / SCL); sh = Math.ceil((cam.yh + 3) / SCL);
    skyCv = U.canvas(sw, sh); skyCx = skyCv.getContext('2d');
    img = skyCx.createImageData(sw, sh); buf = new Uint32Array(img.data.buffer);
    var n = sw * sh;
    dens = new Float32Array(n); lit = new Float32Array(n); haze = new Float32Array(n);
    elev = new Float32Array(sh); azim = new Float32Array(sw);
    var i, j;
    for (j = 0; j < sh; j++) elev[j] = Math.atan((cam.yh - (j + 0.5) * SCL) / cam.f);
    for (i = 0; i < sw; i++) azim[i] = Math.atan(((i + 0.5) * SCL - cam.cx) / cam.f);
    bakeClouds();
    K.S = -1;
  };

  function cloudAt(X, Z) {
    /* 横に長い層積雲。大きなむらで、かたまる所とすき間を作る */
    var m = noise.fbm(X / 21000 + 3.1, Z / 16000 - 1.7, 3);
    var n = noise.fbm(X / 4300, Z / 2300, 5, 2.1, 0.52);
    var c = n + m * 0.9 + 0.02;
    return U.sstep(0.04, 0.3, c);
  }

  function bakeClouds() {
    var Hc = 2400 - cam.h, i, j, k = 0;
    /* 太陽の方向（雲の層の上で一歩すすむ向き） */
    var sx = Math.sin(K.sunA), sz = Math.cos(K.sunA);
    for (j = 0; j < sh; j++) {
      var e = elev[j];
      for (i = 0; i < sw; i++, k++) {
        if (e <= 0.004) { dens[k] = 0; lit[k] = 0; haze[k] = 1; continue; }
        var Z = Hc / Math.tan(e), X = Math.tan(azim[i]) * Z;
        var d0 = cloudAt(X, Z);
        var d1 = d0 > 0.003 ? cloudAt(X + sx * 500, Z + sz * 500) : 0;
        /* 地平線に近い（遠い）ほど、かすみにとける */
        var hz = 1 - Math.exp(-Z / 38000);
        dens[k] = d0 * (1 - hz * 0.75) * U.sstep(0.004, 0.02, e);
        lit[k] = U.sat(0.62 + 2.2 * (d0 - d1)) * (1 - 0.35 * d0);
        haze[k] = hz;
      }
    }
    baked = true;
  }

  /* S が変わったら空の絵を塗りなおす（雲の色も時間帯で変わる）。
     重いので数行ずつ塗り、ぜんぶ塗れたら入れかえる（途中の絵は見せない） */
  var tmp = [0, 0, 0], paintRow = -1;
  function paintRows(j0, j1) {
    var p = K.pal, i, j, k = j0 * sw;
    var lr = p.cLit[0], lg = p.cLit[1], lb = p.cLit[2], dr = p.cShd[0], dg = p.cShd[1], db = p.cShd[2];
    for (j = j0; j < j1; j++) {
      var e = elev[j];
      for (i = 0; i < sw; i++, k++) {
        var a = azim[i];
        K.col(e, a, tmp);
        var r = tmp[0], gg = tmp[1], b = tmp[2], d = dens[k];
        if (d > 0.002) {
          var l = lit[k];
          /* 太陽に近い薄いふちは明るく光る（逆光のふち） */
          var de = e - K.sunE, da = a - K.sunA, gam = Math.sqrt(da * da + de * de);
          var rim = Math.exp(-gam / 0.12) * (1 - d) * 1.4 * p.gk1;
          var cr = dr + (lr - dr) * l + rim * p.glow[0], cg = dg + (lg - dg) * l + rim * p.glow[1], cb = db + (lb - db) * l + rim * p.glow[2];
          var hz = haze[k] * 0.55;
          cr += (r - cr) * hz; cg += (gg - cg) * hz; cb += (b - cb) * hz;
          r += (cr - r) * d; gg += (cg - gg) * d; b += (cb - b) * d;
        }
        var R = r * 255 + 0.5, G = gg * 255 + 0.5, B = b * 255 + 0.5;
        buf[k] = (255 << 24) | ((B > 255 ? 255 : B) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R);
      }
    }
  }
  function paint() { paintRows(0, sh); skyCx.putImageData(img, 0, 0); paintRow = -1; }

  /* ---------- 海の映り込み用の表：仰角（平方根で細かく）× 方位 ---------- */
  var NE = 72, NA = 40, EMAX = 0.45, AMAX = 0.8;
  K.NE = NE; K.NA = NA; K.EMAX = EMAX; K.AMAX = AMAX;
  K.lut = new Float32Array(NE * NA * 3);
  function buildLut() {
    for (var ie = 0; ie < NE; ie++) {
      /* 行：仰角の sin（平方根の目盛り）、列：方位の tan */
      var u = ie / (NE - 1), e = Math.asin(u * u * EMAX);
      for (var ia = 0; ia < NA; ia++) {
        var a = Math.atan(-AMAX + 2 * AMAX * ia / (NA - 1));
        K.col(e, a, tmp);
        var o = (ie * NA + ia) * 3;
        /* 空の平均的な雲の明るさも少し混ぜる */
        K.lut[o] = tmp[0]; K.lut[o + 1] = tmp[1]; K.lut[o + 2] = tmp[2];
      }
    }
  }

  K.update = function (S, dt, force) {
    if (!baked) return;
    if (force || K.S < 0) {
      K.S = S; K.pal = K.palette(S); K.sunE = K.sunElev(S);
      paint(); buildLut(); K.changed = true;
      return;
    }
    /* 塗っている途中：時間の許すかぎり続ける */
    if (paintRow >= 0) {
      var t0 = g.performance.now();
      while (paintRow < sh && g.performance.now() - t0 < 2.2) { var j1 = Math.min(sh, paintRow + 6); paintRows(paintRow, j1); paintRow = j1; }
      if (paintRow >= sh) { skyCx.putImageData(img, 0, 0); paintRow = -1; }
      return;
    }
    if (Math.abs(S - K.S) > 0.002) {
      K.S = S; K.pal = K.palette(S); K.sunE = K.sunElev(S);
      buildLut(); K.changed = true;
      paintRow = 0;
    }
  };

  /* 太陽の画面上の位置 */
  K.sunXY = function () { return { x: cam.dirX(K.sunA), y: cam.dirY(K.sunE, K.sunA), r: cam.f * 0.0078 }; };

  K.draw = function (ctx) {
    ctx.drawImage(skyCv, 0, 0, sw, sh, 0, 0, sw * SCL, sh * SCL);
  };

  /* 太陽：円盤と光のにじみ（地平線近くでは少しつぶれて赤い） */
  K.drawSun = function (ctx) {
    var s = K.sunXY(), p = K.pal;
    if (s.y < -s.r * 40) return;
    var low = U.sstep(0.09, 0.015, K.sunE);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var R = s.r * (6 + 4 * low), gr = ctx.createRadialGradient(s.x, s.y, s.r * 0.6, s.x, s.y, R);
    gr.addColorStop(0, U.css(p.glow, 0.8)); gr.addColorStop(0.12, U.css(p.glow, 0.42)); gr.addColorStop(0.35, U.css(p.glow, 0.12)); gr.addColorStop(1, U.css(p.glow, 0));
    ctx.fillStyle = gr; ctx.fillRect(s.x - R, s.y - R, R * 2, R * 2);
    ctx.restore();
    ctx.save();
    ctx.translate(s.x, s.y); ctx.scale(1, 1 - 0.13 * low);
    /* 夕日は上が黄色っぽく下が赤い（大気を通る道のりのちがい）。球のような陰はつけない */
    var c0 = U.mix3([1, 1, 0.97], [1, 0.97, 0.82], low), c1 = U.mix3([1, 0.99, 0.92], [1, 0.74, 0.42], low);
    var gd = ctx.createLinearGradient(0, -s.r, 0, s.r);
    gd.addColorStop(0, U.css(c0)); gd.addColorStop(0.55, U.css(U.mix3(c0, c1, 0.45))); gd.addColorStop(1, U.css(c1));
    ctx.fillStyle = gd;
    ctx.beginPath(); ctx.arc(0, 0, s.r, 0, U.TAU); ctx.fill();
    ctx.restore();
  };
})(window);
