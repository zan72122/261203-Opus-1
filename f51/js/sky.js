/* モノレール — 時間帯の色・空・太陽・雲・星・遠い岸 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam, light = MR.light;
  var H = U.hex, D2R = Math.PI / 180;

  /* ---------- 時間帯 S：0 昼 → 0.5 夕方の金色 → 1 日の入り → 1.5 たそがれ → 2 夜 ---------- */
  var K = {
    zen: [[0, H('#2d6cc4')], [0.5, H('#3767b2')], [1.0, H('#3b4f8a')], [1.3, H('#2a3872')], [1.6, H('#1b2858')], [1.8, H('#111c46')], [2.0, H('#060a20')]],
    mid: [[0, H('#5f9edd')], [0.5, H('#79a2d2')], [1.0, H('#8784b2')], [1.3, H('#695f96')], [1.6, H('#34407a')], [1.8, H('#232f62')], [2.0, H('#0c1230')]],
    hor: [[0, H('#c0d8ec')], [0.5, H('#e4dccb')], [1.0, H('#eab6a2')], [1.3, H('#b88694')], [1.6, H('#6a5a84')], [1.8, H('#4a4672')], [2.0, H('#191f40')]],
    glow: [[0, H('#fff3dc')], [0.5, H('#ffd690')], [1.0, H('#ff8c48')], [1.3, H('#e8604a')], [1.6, H('#9a4a60')], [1.8, H('#5e3052')], [2.0, H('#2a1530')]],
    haze: [[0, H('#c3d6e6')], [0.5, H('#dcd4c2')], [1.0, H('#d8a090')], [1.3, H('#9a7488')], [1.6, H('#4a4c74')], [1.8, H('#30365e')], [2.0, H('#141a36')]],
    sun: [[0, [1.08, 1.02, 0.94]], [0.5, [1.03, 0.89, 0.7]], [0.9, [0.93, 0.6, 0.42]], [1.06, [0.45, 0.22, 0.15]], [1.2, [0, 0, 0]]],
    amb: [[0, [0.5, 0.57, 0.68]], [0.5, [0.5, 0.51, 0.6]], [1.0, [0.44, 0.38, 0.5]], [1.3, [0.3, 0.28, 0.43]], [1.6, [0.17, 0.18, 0.33]], [1.8, [0.12, 0.13, 0.25]], [2.0, [0.075, 0.085, 0.17]]],
    deep: [[0, H('#1d5a80')], [0.5, H('#285574')], [1.0, H('#3a4566')], [1.4, H('#232c4c')], [2.0, H('#070c20')]],
    land: [[0, H('#9c9a92')], [0.5, H('#a3988a')], [1.0, H('#8a7a7e')], [1.4, H('#4e4a5e')], [2.0, H('#1a1c2a')]]
  };
  var sunEl = [[0, 40], [0.5, 13], [0.85, 3.5], [1.0, 0.6], [1.12, -1.6], [1.5, -6], [2.0, -14]];
  var sunAz = [[0, -150], [0.6, -114], [0.85, -96], [1.0, -90], [2.0, -86]];
  var glowA = [[0, 0.22], [0.5, 0.5], [1.0, 0.9], [1.3, 0.75], [1.6, 0.45], [1.8, 0.26], [2.0, 0.08]];

  var P = MR.pal = { S: 0 };
  MR.setPal = function (S) {
    P.S = S;
    P.zen = U.keyed(K.zen, S, true); P.mid = U.keyed(K.mid, S, true); P.hor = U.keyed(K.hor, S, true);
    P.glow = U.keyed(K.glow, S, true); P.glowA = U.keyed(glowA, S, false);
    P.haze = U.keyed(K.haze, S, true); P.deep = U.keyed(K.deep, S, true); P.land = U.keyed(K.land, S, true);
    P.sunEl = U.keyed(sunEl, S, false) * D2R; P.sunAz = U.keyed(sunAz, S, false) * D2R;
    var ce = Math.cos(P.sunEl);
    P.sunDir = [Math.sin(P.sunAz) * ce, Math.sin(P.sunEl), Math.cos(P.sunAz) * ce];
    /* 地面を照らす光は、低い太陽でも少し上から（真横からだけにならないように） */
    var le = Math.max(P.sunEl, 0.12);
    light.L = [Math.sin(P.sunAz) * Math.cos(le), Math.sin(le), Math.cos(P.sunAz) * Math.cos(le)];
    light.sun = U.keyed(K.sun, S, true); light.amb = U.keyed(K.amb, S, true);
    light.haze = P.haze; light.hazeD = U.lerp(1500, 950, U.sstep(0.6, 2, S));
    light.bounce = [0.12 * light.amb[0] * 2, 0.11 * light.amb[1] * 2, 0.1 * light.amb[2] * 2];
    /* 明かりがつく度合い・星 */
    P.night = U.sstep(0.95, 1.55, S);
    light.night = P.night;
    P.star = U.sstep(1.42, 1.95, S);
    /* 海の遠く（空の映りこみ） */
    P.far = U.mix3(P.hor, P.haze, 0.45);
    return P;
  };

  /* ---------- 星（上の半球のでたらめな向き） ---------- */
  var stars = [];
  (function () {
    var r = U.rng(51);
    for (var i = 0; i < 260; i++) {
      var az = r() * U.TAU, el = Math.asin(0.04 + 0.96 * r());
      stars.push([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el), 0.3 + r() * 0.7, r() * 6]);
    }
  })();

  /* ---------- 遠い岸（無限遠の山なみと、遠くの街） ---------- */
  var FAR = [];   /* 0.25°ごとの高さ（度） */
  var FARC = [];  /* 遠くの街のビルの高さ（度）。0 なら街なし */
  (function () {
    var r = U.rng(7), n = 1440, i;
    var ph = [r() * 9, r() * 9, r() * 9];
    for (i = 0; i < n; i++) {
      var a = i / n * 360 - 180;  /* 方位（度）：0 が +z、+90 が +x */
      var h = 0;
      /* 線路の向こう側（+z）の対岸の低い山なみ */
      var w1 = U.sstep(-75, -40, a) * (1 - U.sstep(70, 105, a));
      h += w1 * (0.28 + 0.22 * Math.sin(a * 0.11 + ph[0]) + 0.12 * Math.sin(a * 0.37 + ph[1]) + 0.05 * Math.sin(a * 1.3 + ph[2]));
      /* 右うしろ（+x, -z）の遠い半島 */
      var w2 = U.sstep(118, 132, a) * (1 - U.sstep(160, 172, a));
      h += w2 * (0.16 + 0.08 * Math.sin(a * 0.5));
      FAR.push(Math.max(0, h));
      /* 遠くの街：対岸の一部に */
      var city = (a > -20 && a < 38) || (a > 125 && a < 150);
      FARC.push(city ? (0.05 + 0.22 * Math.pow(r(), 2.2)) * (r() < 0.75 ? 1 : 0) : 0);
    }
  })();

  /* ---------- 雲（無限遠に置いた絵。色は時間帯で作りなおす） ---------- */
  var clouds = [];
  (function () {
    var r = U.rng(23);
    var defs = [[-30, 9, 7], [20, 14, 9], [62, 7, 6], [-88, 12, 8], [-135, 6, 9], [-112, 16, 6], [140, 10, 8], [100, 18, 7], [-5, 24, 10], [-160, 20, 8]];
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i], w = 220, h = 80;
      var mask = U.canvas(w, h), x = mask.getContext('2d');
      /* 横に長い雲：小さな丸をたくさん重ねる */
      var n = 26 + (r() * 10 | 0);
      for (var k = 0; k < n; k++) {
        var u = r(), cx = 20 + u * (w - 40), base = h * 0.62;
        var hump = Math.sin(u * Math.PI) * (0.55 + 0.45 * r());
        var rr = 6 + 16 * hump * r() + 4;
        var cy = base - hump * h * 0.32 * r();
        var gr = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, rr, 0, U.TAU); x.fill();
      }
      clouds.push({ az: d[0] * D2R, el: d[1] * D2R, size: d[2] * D2R, mask: mask, img: U.canvas(w, h), S: -9, w: w, h: h, drift: (r() - 0.5) * 0.004 });
    }
  })();
  function bakeCloud(c, S) {
    var x = c.img.getContext('2d'), w = c.w, h = c.h;
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, w, h);
    x.drawImage(c.mask, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    /* 上は光の色、下は影の色 */
    var lit = U.mix3([1, 1, 1], P.glow, U.sstep(0.3, 1.1, S) * 0.85);
    var mul = 1 - 0.75 * U.sstep(1.1, 1.9, S);
    lit = [lit[0] * mul, lit[1] * mul, lit[2] * mul];
    var sh = U.mix3(U.mix3(P.mid, [0.85, 0.88, 0.95], 0.55), P.zen, U.sstep(1, 1.8, S) * 0.6);
    if (S > 0.7 && S < 1.6) sh = U.mix3(sh, [0.62, 0.42, 0.6], U.sstep(0.7, 1.2, S) * (1 - U.sstep(1.3, 1.6, S)) * 0.6);
    var gr = x.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, U.css(lit)); gr.addColorStop(0.45, U.css(U.mix3(lit, sh, 0.4))); gr.addColorStop(0.85, U.css(sh));
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    c.S = S;
  }

  var SKY = MR.sky = {};
  /* 雲の色を、時間帯が変わったぶんだけ少しずつ作りなおす（1フレームに n 枚まで） */
  SKY.update = function (S, n, force) {
    for (var i = 0; i < clouds.length && n > 0; i++) {
      var c = clouds[i];
      if (force || Math.abs(c.S - S) > 0.025) { bakeCloud(c, S); n--; }
    }
  };

  /* 仰角 e（ラジアン）の画面の高さ（画面のまんなかの列で） */
  function elY(e) { return cam.cy - cam.f * Math.tan(U.clamp(e - cam.pitch, -1.45, 1.45)); }

  SKY.draw = function (ctx, t) {
    var W = cam.W, Hh = cam.H, S = P.S;
    /* 空のグラデーション（太陽と反対側の色が基本） */
    var es = [-0.02, 0, 0.05, 0.16, 0.38, 0.75, 1.3];
    var cs = [P.haze, P.hor, U.mix3(P.hor, P.mid, 0.4), P.mid, U.mix3(P.mid, P.zen, 0.55), P.zen, P.zen];
    var y0 = elY(es[es.length - 1]), y1 = elY(es[0]);
    if (y1 - y0 < 1) y1 = y0 + 1;
    var gr = ctx.createLinearGradient(0, y0, 0, y1);
    for (var i = es.length - 1; i >= 0; i--) gr.addColorStop(U.clamp((elY(es[i]) - y0) / (y1 - y0), 0, 1), U.css(cs[i]));
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);

    /* 星 */
    if (P.star > 0.01) {
      ctx.fillStyle = 'rgba(255,255,240,' + (0.9 * P.star).toFixed(3) + ')';
      ctx.beginPath();
      for (i = 0; i < stars.length; i++) {
        var st = stars[i];
        if (!cam.pdir(st[0], st[1], st[2])) continue;
        if (cam.sx < -2 || cam.sx > W + 2 || cam.sy < -2 || cam.sy > Hh) continue;
        var tw = 0.6 + 0.4 * Math.sin(t * 1.7 + st[4] * 3), sz = (0.6 + 1.1 * st[3] * tw);
        ctx.rect(cam.sx, cam.sy, sz, sz);
      }
      ctx.fill();
    }

    /* 太陽のまわりの明るさ（夕方は地平線にそって横に広がる） */
    var sd = P.sunDir, hy = cam.horizonY();
    var ce = Math.cos(P.sunEl);
    if (cam.pdir(Math.sin(P.sunAz), 0, Math.cos(P.sunAz))) {
      var hx = cam.sx;
      var R = W * (0.55 + 0.5 * U.sstep(0.3, 1.1, S));
      ctx.save();
      ctx.translate(hx, hy); ctx.scale(2.6, 1);
      var g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, R / 2.6 * 1.6);
      g2.addColorStop(0, U.css(P.glow, P.glowA * 0.95));
      g2.addColorStop(0.35, U.css(P.glow, P.glowA * 0.42));
      g2.addColorStop(1, U.css(P.glow, 0));
      ctx.fillStyle = g2; ctx.fillRect(-R, -R * 1.2, R * 2, R * 1.4);
      ctx.restore();
    }
    if (P.sunEl > -0.04 && cam.pdir(sd[0], sd[1], sd[2])) {
      var sx = cam.sx, sy = cam.sy, rs = cam.f * 0.0093 * (1 + 0.15 * U.sstep(0.6, 1, S));
      var g3 = ctx.createRadialGradient(sx, sy, 0, sx, sy, rs * 9);
      var sc = U.mix3([1, 0.98, 0.9], P.glow, U.sstep(0.4, 1, S) * 0.6);
      g3.addColorStop(0, U.css(sc, 0.95)); g3.addColorStop(0.15, U.css(sc, 0.45)); g3.addColorStop(1, U.css(sc, 0));
      ctx.fillStyle = g3; ctx.fillRect(sx - rs * 9, sy - rs * 9, rs * 18, rs * 18);
      ctx.fillStyle = U.css(U.mix3([1, 1, 0.96], [1, 0.72, 0.45], U.sstep(0.5, 1.05, S)));
      ctx.beginPath();
      /* 沈むときは地平線で切る */
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, hy); ctx.clip();
      ctx.beginPath(); ctx.ellipse(sx, sy, rs, rs * (1 - 0.12 * U.sstep(0.8, 1, S)), 0, 0, U.TAU); ctx.fill();
      ctx.restore();
    }

    /* 雲 */
    for (i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      var az = c.az + t * c.drift, el = c.el, cel = Math.cos(el);
      if (!cam.pdir(Math.sin(az) * cel, Math.sin(el), Math.cos(az) * cel)) continue;
      var w = cam.f * c.size * 2.2, h = w * c.h / c.w;
      if (cam.sx + w < 0 || cam.sx - w > W || cam.sy + h < 0 || cam.sy - h > Hh) continue;
      ctx.globalAlpha = 0.92 * (1 - 0.55 * P.star);
      ctx.drawImage(c.img, cam.sx - w / 2, cam.sy - h * 0.62, w, h);
    }
    ctx.globalAlpha = 1;

    /* 月（夜） */
    var mk = U.sstep(0.3, 0.75, P.night);
    if (mk > 0.01) {
      var maz = 0.55, mel = 0.36, mce = Math.cos(mel);
      if (cam.pdir(Math.sin(maz) * mce, Math.sin(mel), Math.cos(maz) * mce) && cam.sx > -60 && cam.sx < W + 60) {
        var mr = cam.f * 0.011;
        MR.glowAt(ctx, cam.sx, cam.sy, mr * 7, '#fff4d8', 0.35 * mk);
        ctx.fillStyle = 'rgba(255,248,226,' + (0.95 * mk).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(cam.sx, cam.sy, mr, 0, U.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(220,214,196,' + (0.5 * mk).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(cam.sx - mr * 0.3, cam.sy - mr * 0.2, mr * 0.22, 0, U.TAU); ctx.arc(cam.sx + mr * 0.35, cam.sy + mr * 0.3, mr * 0.16, 0, U.TAU); ctx.fill();
      }
    }
    /* 虹（車両を虹の順に塗ると、海の上の空にかかる） */
    if (SKY.rainbow > 0.01) drawRainbow(ctx, SKY.rainbow);
  };
  SKY.rainbow = 0;
  var RBC = ['#ff4a4a', '#ff9a2a', '#ffe23a', '#4fd05a', '#3a9aff', '#4a5ae0', '#a05ae0'];
  function drawRainbow(ctx, amt) {
    var az = 0.3, el = -0.1, ce = Math.cos(el);
    var C = [Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce], Rv = [Math.cos(az), 0, -Math.sin(az)];
    var Uv = [C[1] * Rv[2] - C[2] * Rv[1], C[2] * Rv[0] - C[0] * Rv[2], C[0] * Rv[1] - C[1] * Rv[0]];
    var bw = 0.016, R0 = 0.47;
    ctx.lineCap = 'butt';
    ctx.lineWidth = bw * cam.f * 1.08;
    for (var b = 0; b < RBC.length; b++) {
      var r = R0 - b * bw, cr = Math.cos(r), sr = Math.sin(r), started = false;
      ctx.strokeStyle = RBC[b]; ctx.globalAlpha = 0.3 * amt * (b === 0 || b === 6 ? 0.7 : 1);
      ctx.beginPath();
      for (var i = 0; i <= 48; i++) {
        var th = i / 48 * Math.PI, ct = Math.cos(th), st = Math.sin(th);
        var dx = C[0] * cr + (Rv[0] * ct + Uv[0] * st) * sr, dy = C[1] * cr + (Rv[1] * ct + Uv[1] * st) * sr, dz = C[2] * cr + (Rv[2] * ct + Uv[2] * st) * sr;
        if (!cam.pdir(dx, dy, dz)) { started = false; continue; }
        if (!started) { ctx.moveTo(cam.sx, cam.sy); started = true; } else ctx.lineTo(cam.sx, cam.sy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* 遠い岸（地平線の上の、かすんだ山なみと遠くの街） */
  SKY.drawFar = function (ctx, t) {
    var W = cam.W, S = P.S;
    var yaw = cam.yaw, half = Math.atan((W * 0.5) / cam.f) + 0.05;
    var a0 = (yaw - half) / D2R, a1 = (yaw + half) / D2R;
    var hy = cam.horizonY();
    var col = U.mix3(P.haze, U.mix3(P.deep, [0.35, 0.4, 0.5], 0.5), 0.32 + 0.2 * P.night);
    ctx.fillStyle = U.css(col);
    ctx.beginPath();
    var first = true, n = FAR.length, step = 0.25, x = 0, idx, a, ar, he;
    for (a = Math.floor(a0 / step) * step; a <= a1 + step; a += step) {
      idx = U.mod(Math.round((a + 180) / step), n);
      he = (FAR[idx] + FARC[idx] * 0.9) * D2R; ar = a * D2R;
      if (!cam.pdir(Math.sin(ar) * Math.cos(he), Math.sin(he), Math.cos(ar) * Math.cos(he))) continue;
      x = cam.sx;
      if (first) { ctx.moveTo(x, hy + 2); first = false; }
      ctx.lineTo(x, cam.sy);
    }
    if (!first) { ctx.lineTo(x, hy + 2); ctx.closePath(); ctx.fill(); }
    /* 夜：遠くの街の小さな明かり */
    if (P.night > 0.05) {
      ctx.fillStyle = 'rgba(255,214,150,' + (0.75 * P.night).toFixed(3) + ')';
      ctx.beginPath();
      for (a = Math.floor(a0 / step) * step; a <= a1; a += step) {
        idx = U.mod(Math.round((a + 180) / step), n);
        if (FARC[idx] <= 0) continue;
        ar = a * D2R;
        for (var k = 0; k < 3; k++) {
          if (U.hash(idx, k, 3) < 0.45) continue;
          he = (FAR[idx] + FARC[idx] * 0.9) * D2R * (0.15 + 0.75 * U.hash(idx, k, 9));
          if (!cam.pdir(Math.sin(ar) * Math.cos(he), Math.sin(he), Math.cos(ar) * Math.cos(he))) continue;
          ctx.rect(cam.sx + (U.hash(idx, k, 5) - 0.5) * 3, cam.sy, 1.3, 1.3);
        }
      }
      ctx.fill();
    }
  };
})(window);
