/* ヘリコプター — 空（時間帯の色・太陽・雲・遠くの山） */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, DEG = U.DEG, TAU = U.TAU;

  /* 時間帯（tod）：0 昼の青空 → 1 夕日 → 1.45 たそがれ */
  var K = {
    top:   [[0, [52, 112, 200]], [0.35, [58, 112, 195]], [0.7, [72, 104, 172]], [1.0, [64, 76, 138]], [1.2, [36, 42, 92]], [1.45, [14, 20, 48]]],
    mid:   [[0, [108, 162, 226]], [0.35, [118, 164, 220]], [0.7, [156, 160, 198]], [1.0, [184, 138, 158]], [1.2, [110, 82, 120]], [1.45, [42, 40, 76]]],
    hor:   [[0, [192, 216, 238]], [0.35, [208, 220, 232]], [0.7, [238, 206, 172]], [1.0, [255, 168, 96]], [1.2, [218, 108, 72]], [1.45, [98, 62, 72]]],
    lcol:  [[0, [255, 255, 255]], [0.35, [255, 250, 240]], [0.7, [255, 226, 190]], [1.0, [255, 186, 136]], [1.2, [214, 146, 140]], [1.45, [120, 112, 150]]],
    haze:  [[0, [178, 200, 222]], [0.35, [190, 204, 220]], [0.7, [214, 192, 176]], [1.0, [222, 150, 112]], [1.2, [160, 96, 92]], [1.45, [62, 52, 72]]],
    light: [[0, 1], [0.35, 0.97], [0.7, 0.86], [1.0, 0.64], [1.2, 0.4], [1.45, 0.2]]
  };

  var sky = HL.sky = {
    env: { tod: 0, top: [0, 0, 0], mid: [0, 0, 0], hor: [0, 0, 0], lcol: [0, 0, 0], haze: [0, 0, 0], light: 1,
           sunAz: 0, sunEl: 0, dusk: 0, ver: 0 },
    sunAzEnd: 26 * DEG,
    clouds: [],
    sprites: []
  };

  sky.setTod = function (t) {
    var e = this.env;
    if (Math.abs(t - e.tod) < 1e-4 && e.ver) return;
    e.tod = t;
    U.ramp(K.top, t, e.top); U.ramp(K.mid, t, e.mid); U.ramp(K.hor, t, e.hor);
    U.ramp(K.lcol, t, e.lcol); U.ramp(K.haze, t, e.haze);
    e.light = U.rampN(K.light, t);
    /* 太陽：昼は左上の高い所、夕方はヘリの飛んでいく方の地平線 */
    var k = U.smooth(0, 1, t);
    e.sunAz = U.lerp(-58 * DEG, this.sunAzEnd, k);
    e.sunEl = t <= 1 ? U.lerp(52 * DEG, 2.4 * DEG, Math.pow(U.clamp(t, 0, 1), 0.8)) : U.lerp(2.4 * DEG, -5 * DEG, U.clamp((t - 1) / 0.45, 0, 1));
    e.dusk = U.smooth(0.55, 1.1, t);
    e.ver++;
  };

  /* ---------- 雲の絵（形4つ × 昼・夕・たそがれ） ---------- */
  var VAR = [
    { lit: [255, 255, 255], shade: [168, 182, 206], shadeA: 0.6, base: [150, 162, 190], baseA: 0.42, top: null, lx: -0.45, ly: -0.55 },
    { lit: [255, 182, 140], shade: [196, 128, 140], shadeA: 0.4, base: [255, 168, 112], baseA: 0.5, top: [170, 128, 160], topA: 0.45, lx: 0.3, ly: 0.6 },
    { lit: [220, 128, 116], shade: [120, 82, 110], shadeA: 0.4, base: [214, 112, 96], baseA: 0.4, top: [96, 76, 112], topA: 0.5, lx: 0.3, ly: 0.6 }
  ];
  function cloudSprite(seed, v) {
    var w = 512, h = 256, c = U.canvas(w, h), x = c.getContext('2d'), r = U.rng(seed), base = h * 0.86;
    var puffs = [], n = 70, i;
    for (i = 0; i < n; i++) {
      var u = 0.08 + 0.84 * r(), cen = Math.max(0, 1 - Math.pow((u - 0.5) / 0.46, 2));
      var env = h * (0.1 + 0.6 * Math.pow(cen, 0.8)) * (0.75 + 0.5 * U.noise1(u * 9 + seed));
      var rr = h * (0.06 + 0.11 * r()) * (0.6 + 0.6 * cen);
      var py = base - rr * 0.75 - Math.pow(r(), 0.75) * env;
      if (py - rr < 3) py = rr + 3;
      puffs.push([u * w, py, rr]);
    }
    /* 形：光の色で、ふちはやわらかく */
    for (i = 0; i < puffs.length; i++) {
      var p = puffs[i], g1 = x.createRadialGradient(p[0], p[1], p[2] * 0.55, p[0], p[1], p[2] * 1.1);
      g1.addColorStop(0, U.rgb(v.lit)); g1.addColorStop(1, U.rgb(v.lit, 0));
      x.fillStyle = g1; x.beginPath(); x.arc(p[0], p[1], p[2] * 1.1, 0, TAU); x.fill();
    }
    /* もこもこの陰：ひとつひとつの、光と反対側 */
    x.globalCompositeOperation = 'source-atop';
    puffs.sort(function (a, b) { return b[1] - a[1]; });
    for (i = 0; i < puffs.length; i++) {
      var q = puffs[i], cx = q[0] - v.lx * q[2] * 0.55, cy = q[1] - v.ly * q[2] * 0.55, rq = q[2] * 0.9;
      var g2 = x.createRadialGradient(cx, cy, 0, cx, cy, rq);
      g2.addColorStop(0, U.rgb(v.shade, v.shadeA)); g2.addColorStop(0.6, U.rgb(v.shade, v.shadeA * 0.4)); g2.addColorStop(1, U.rgb(v.shade, 0));
      x.fillStyle = g2; x.beginPath(); x.arc(cx, cy, rq, 0, TAU); x.fill();
    }
    /* 平らな底 */
    x.globalCompositeOperation = 'destination-out';
    var cut = x.createLinearGradient(0, base - 8, 0, base + 8);
    cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = cut; x.fillRect(0, base - 8, w, h - base + 8);
    x.globalCompositeOperation = 'source-atop';
    var bg = x.createLinearGradient(0, base - h * 0.45, 0, base);
    bg.addColorStop(0, U.rgb(v.base, 0)); bg.addColorStop(1, U.rgb(v.base, v.baseA));
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    if (v.top) {
      var tg = x.createLinearGradient(0, 0, 0, base);
      tg.addColorStop(0, U.rgb(v.top, v.topA)); tg.addColorStop(0.7, U.rgb(v.top, 0));
      x.fillStyle = tg; x.fillRect(0, 0, w, h);
    }
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  sky.init = function () {
    this.sprites = [];
    for (var s = 0; s < 4; s++) {
      var set = [];
      for (var v = 0; v < 3; v++) set.push(cloudSprite(101 + s * 37, VAR[v]));
      this.sprites.push(set);
    }
    var r = U.rng(77);
    var list = [[-40, 9, 16], [-17, 6.2, 8], [-3, 8.5, 10], [8, 5.6, 6], [9, 17, 12], [36, 11, 11], [50, 15, 15], [-62, 13, 15], [64, 7, 12], [24, 27, 10], [-28, 22, 12], [40, 4.6, 6]];
    this.clouds = [];
    for (var i = 0; i < list.length; i++) {
      this.clouds.push({ az: list[i][0] * DEG, el: list[i][1] * DEG, w: list[i][2] * DEG * (0.85 + 0.3 * r()),
        spr: i % 4, flip: r() < 0.5, drift: (0.012 + 0.018 * r()) * DEG });
    }
    this.setTod(0);
  };

  sky.update = function (dt) {
    for (var i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i];
      c.az += c.drift * dt * (this.windK || 1);
      if (c.az > 95 * DEG) c.az -= 190 * DEG;
    }
  };

  /* ---------- 空のグラデーションと太陽 ---------- */
  var P = {}, Q = {};
  function glowSprite(stops) {
    var n = 256, c = U.canvas(n, n), x = c.getContext('2d'), g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    x.fillStyle = g; x.fillRect(0, 0, n, n);
    return c;
  }
  var glowWide = glowSprite([[0, 'rgba(255,170,90,0.5)'], [0.35, 'rgba(240,120,80,0.18)'], [1, 'rgba(200,90,80,0)']]);
  var glowSun = glowSprite([[0, 'rgba(255,236,190,0.7)'], [0.18, 'rgba(255,200,130,0.35)'], [1, 'rgba(255,150,90,0)']]);
  /* 下は yb で切る（地面の下まで塗らない） */
  function glowRect(ctx, img, x, y, w, h, yb) {
    if (y >= yb || w <= 0) return;
    var hh = Math.min(h, yb - y), sh = img.height * hh / h;
    if (sh < 1) return;
    ctx.drawImage(img, 0, 0, img.width, sh, x, y, w, hh);
  }
  sky.drawBack = function (ctx) {
    var e = this.env, W = V.W, H = V.H;
    var yh = cam.horizonY();
    if (yh <= 0) return;
    var y40 = cam.oy - cam.F * Math.tan(40 * DEG - cam.pitch);
    var y12 = cam.oy - cam.F * Math.tan(12 * DEG - cam.pitch);
    var y3 = cam.oy - cam.F * Math.tan(3 * DEG - cam.pitch);
    var gr = ctx.createLinearGradient(0, y40, 0, yh);
    var span = yh - y40;
    gr.addColorStop(0, U.rgb(e.top));
    gr.addColorStop(U.clamp((y12 - y40) / span, 0, 1), U.rgb(e.mid));
    gr.addColorStop(U.clamp((y3 - y40) / span, 0, 1), U.rgb(U.mix(e.mid, e.hor, 0.7, Q)));
    gr.addColorStop(1, U.rgb(e.hor));
    ctx.fillStyle = gr;
    var yb = Math.min(H, yh + 30);
    ctx.fillRect(0, 0, W, yb);
    if (e.dusk < 0.01) return;
    /* 夕日の光 */
    cam.projDir(e.sunAz, Math.max(e.sunEl, -1 * DEG), P);
    if (P.z <= 0.05) return;
    var k = e.dusk * (1 - 0.6 * U.smooth(1.1, 1.45, e.tod));
    /* 光のにじみは小さな絵を引きのばして重ねる（グラデーションを毎回塗るより軽い） */
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, k);
    var R = Math.max(W, H) * 1.1;
    glowRect(ctx, glowWide, P.x - R, P.y - 0.32 * R, 2 * R, 0.64 * R, yb);
    var r2 = Math.min(W, H) * 0.42;
    glowRect(ctx, glowSun, P.x - r2, P.y - r2, 2 * r2, 2 * r2, yb);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    /* 太陽の丸（実物より少し大きめ） */
    if (e.sunEl > -1.2 * DEG) {
      var sr = Math.max(7, cam.F * Math.tan(0.6 * DEG));
      var g4 = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, sr);
      g4.addColorStop(0, 'rgba(255,250,228,' + k.toFixed(3) + ')');
      g4.addColorStop(0.8, 'rgba(255,226,160,' + k.toFixed(3) + ')');
      g4.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = g4; ctx.beginPath(); ctx.arc(P.x, P.y, sr, 0, TAU); ctx.fill();
    }
  };

  /* ---------- 遠くの山と丘 ---------- */
  function ridgeFar(az) { return (1.0 + 2.6 * Math.pow(U.fbm1(az * 2.1 + 5.3, 4), 1.7)) * DEG; }
  function ridgeHill(az) { return (0.25 + 1.0 * Math.pow(U.fbm1(az * 4.3 + 11.7, 4), 1.4) + 0.06 * U.noise1(az * 160)) * DEG; }
  var C1 = [0, 0, 0], C2 = [0, 0, 0];
  function drawRidge(ctx, fn, col) {
    var W = V.W, step = 8, x0 = -step, x1 = W + step;
    ctx.beginPath();
    var first = true;
    for (var x = x0; x <= x1; x += step) {
      var az = cam.xToAz(x), el = fn(az);
      cam.projDir(az, el, P);
      if (first) { ctx.moveTo(P.x, P.y); first = false; } else ctx.lineTo(P.x, P.y);
    }
    cam.projDir(cam.xToAz(x1), -2 * DEG, P); ctx.lineTo(x1, P.y + 4);
    cam.projDir(cam.xToAz(x0), -2 * DEG, P); ctx.lineTo(x0, P.y + 4);
    ctx.closePath();
    ctx.fillStyle = col; ctx.fill();
  }
  sky.drawRidges = function (ctx) {
    var e = this.env;
    /* 遠い山：空気の色に近い */
    U.mix([120, 150, 188], e.lcol, 0.15, C1); U.mul(C1, e.light, C1);
    U.mix(C1, e.haze, 0.55, C1);
    if (e.dusk > 0) U.mix(C1, [96, 72, 110], e.dusk * 0.6, C1);
    drawRidge(ctx, ridgeFar, U.rgb(C1));
    /* 手前の丘：木におおわれた緑 */
    U.mix([66, 104, 70], e.lcol, 0.12, C2); U.mul(C2, e.light, C2);
    U.mix(C2, e.haze, 0.3, C2);
    if (e.dusk > 0) U.mix(C2, [60, 48, 70], e.dusk * 0.55, C2);
    drawRidge(ctx, ridgeHill, U.rgb(C2));
  };

  /* ---------- 雲 ---------- */
  sky.drawClouds = function (ctx) {
    var e = this.env, W = V.W, H = V.H;
    var t = e.tod, a0, a1, a2;
    if (t <= 1) { a1 = U.smooth(0.45, 1.0, t); a0 = 1 - a1; a2 = 0; }
    else { a2 = U.smooth(1.0, 1.35, t); a1 = 1 - a2; a0 = 0; }
    var fade = 1 - 0.45 * U.smooth(1.25, 1.45, t);
    for (var i = 0; i < this.clouds.length; i++) {
      var c = this.clouds[i];
      cam.projDir(c.az, c.el, P);
      if (P.z < 0.2) continue;
      var w = cam.F * Math.tan(c.w) / P.z * 1.0, h = w * 256 / 512;
      var x = P.x - w * 0.5, y = P.y - h * 0.86;
      if (x > W || x + w < 0 || y > H || y + h < 0) continue;
      var set = this.sprites[c.spr];
      ctx.save();
      if (c.flip) { ctx.translate(P.x * 2, 0); ctx.scale(-1, 1); }
      if (a0 > 0.003) { ctx.globalAlpha = a0 * fade; ctx.drawImage(set[0], x, y, w, h); }
      if (a1 > 0.003) { ctx.globalAlpha = a1 * fade; ctx.drawImage(set[1], x, y, w, h); }
      if (a2 > 0.003) { ctx.globalAlpha = a2 * fade; ctx.drawImage(set[2], x, y, w, h); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
})(window);
