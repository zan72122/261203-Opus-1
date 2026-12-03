/* 飛行機の離陸 — 夕方の空（太陽の高さで色が変わる）・太陽・星
   空と地面の遠くは、低い解像度の画像に方向ごとの色を計算して、画面いっぱいに引きのばす。 */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, V = AP.view, cam = AP.cam;
  var D = U.DEG;
  var SK = AP.sky = {};

  SK.sunAz = -92 * D;       /* 太陽の方位（北=0、東=+）：ほぼ真西 */
  SK.sunEl = 3 * D;         /* 太陽の高さ */
  SK.dir = [0, 0, 1];       /* 太陽の方向 */

  /* 太陽の高さ（度）ごとの色 */
  var K = function (a) { return a.map(function (k) { return [k[0], k[1]]; }); };
  var ZEN = K([[-8, [0.035, 0.05, 0.14]], [-5, [0.09, 0.12, 0.29]], [-3, [0.15, 0.20, 0.43]], [-1, [0.20, 0.28, 0.55]], [1, [0.23, 0.34, 0.63]], [3.5, [0.26, 0.41, 0.70]], [7, [0.29, 0.47, 0.76]]]);
  var HSUN = K([[-8, [0.20, 0.10, 0.14]], [-5, [0.56, 0.24, 0.17]], [-3, [0.86, 0.38, 0.18]], [-1, [0.99, 0.50, 0.21]], [1, [1.00, 0.58, 0.27]], [3.5, [1.00, 0.69, 0.38]], [7, [1.00, 0.80, 0.55]]]);
  var HANTI = K([[-8, [0.08, 0.08, 0.17]], [-5, [0.22, 0.21, 0.36]], [-3, [0.40, 0.35, 0.52]], [-1, [0.60, 0.48, 0.62]], [1, [0.70, 0.56, 0.66]], [3.5, [0.74, 0.66, 0.76]], [7, [0.72, 0.73, 0.83]]]);
  var GLOW = K([[-8, [0.10, 0.04, 0.04]], [-5, [0.38, 0.16, 0.08]], [-3, [0.70, 0.30, 0.12]], [-1, [0.95, 0.48, 0.20]], [1, [1.00, 0.58, 0.26]], [3.5, [1.00, 0.72, 0.42]], [7, [1.00, 0.86, 0.62]]]);
  /* 直接の日ざし（色と強さ） */
  var SUN = K([[-1.5, [0, 0, 0]], [-0.3, [0.30, 0.10, 0.04]], [0.6, [0.85, 0.40, 0.17]], [2, [1.05, 0.60, 0.30]], [4, [1.15, 0.78, 0.48]], [8, [1.20, 0.95, 0.72]]]);
  var BELT = K([[-8, [0, 0, 0]], [-5, [0.10, 0.05, 0.08]], [-3, [0.22, 0.10, 0.14]], [-1, [0.26, 0.12, 0.15]], [1, [0.16, 0.08, 0.10]], [3.5, [0.06, 0.03, 0.04]], [7, [0, 0, 0]]]);
  /* 太陽の側の、地平線と天頂のあいだ（サーモンピンク〜むらさき） */
  var MSUN = K([[-8, [0.07, 0.06, 0.15]], [-5, [0.28, 0.17, 0.30]], [-3, [0.52, 0.28, 0.38]], [-1, [0.76, 0.40, 0.42]], [1, [0.90, 0.50, 0.45]], [3.5, [0.95, 0.62, 0.52]], [7, [0.92, 0.74, 0.64]]]);
  var GRASS = K([[-8, [0.012, 0.016, 0.018]], [-5, [0.03, 0.038, 0.04]], [-3, [0.06, 0.07, 0.06]], [-1, [0.11, 0.12, 0.08]], [1, [0.17, 0.17, 0.10]], [3.5, [0.22, 0.22, 0.12]], [7, [0.25, 0.27, 0.15]]]);

  var P = SK.pal = {};
  SK.update = function (elDeg) {
    SK.sunEl = elDeg * D;
    var ce = Math.cos(SK.sunEl);
    SK.dir = [Math.sin(SK.sunAz) * ce, Math.sin(SK.sunEl), Math.cos(SK.sunAz) * ce];
    SK.hx = Math.sin(SK.sunAz); SK.hz = Math.cos(SK.sunAz);
    var s = elDeg;
    P.el = s;
    P.zen = U.keyed(ZEN, s, true);
    P.hSun = U.keyed(HSUN, s, true);
    P.hAnti = U.keyed(HANTI, s, true);
    P.glow = U.keyed(GLOW, s, true);
    P.sun = U.keyed(SUN, s, true);
    P.belt = U.keyed(BELT, s, true);
    P.mSun = U.keyed(MSUN, s, true);
    P.mAnti = U.mix3(U.mix3(P.hAnti, P.zen, 0.5), P.belt, 0.0);
    P.grass = U.keyed(GRASS, s, true);
    /* 地球の影の高さ（日が沈むと東の地平線から上がってくる） */
    P.shH = Math.max(0, -s * D * 1.1) + 0.012;
    /* 夜の暗さ 0（昼）..1（夜） */
    P.night = U.sstep(1, -7, s);
    /* 物を照らす空の明かり（上から・横から・下から） */
    P.ambTop = U.mix3(P.zen, P.hAnti, 0.35);
    /* 下からの照り返し：芝生とコンクリートのまざった色 */
    P.ambGround = U.mix3(U.scale3(P.grass, 0.9), U.scale3(P.ambTop, 0.6), 0.5);
  };

  /* 方向 (dx,dy,dz)（単位ベクトル）の空の色。out に書く */
  SK.color = function (dx, dy, dz, out) {
    var hl = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    var ca = (dx * SK.hx + dz * SK.hz) / hl;
    var w = (1 + ca) * 0.5, ws = w * w * w;
    var hr = P.hAnti[0] + (P.hSun[0] - P.hAnti[0]) * ws, hg = P.hAnti[1] + (P.hSun[1] - P.hAnti[1]) * ws, hb = P.hAnti[2] + (P.hSun[2] - P.hAnti[2]) * ws;
    var r, gg, b;
    if (dy >= 0) {
      /* 地平線 → まんなかの色 → 天頂 の3段 */
      var mr = P.mAnti[0] + (P.mSun[0] - P.mAnti[0]) * ws, mg = P.mAnti[1] + (P.mSun[1] - P.mAnti[1]) * ws, mb = P.mAnti[2] + (P.mSun[2] - P.mAnti[2]) * ws;
      var t1 = 1 - Math.exp(-dy * (11 - 5 * ws)), t2 = Math.pow(1 - Math.exp(-dy * (3.4 - 1.2 * ws)), 1.15);
      r = hr + (mr - hr) * t1; gg = hg + (mg - hg) * t1; b = hb + (mb - hb) * t1;
      r += (P.zen[0] - r) * t2; gg += (P.zen[1] - gg) * t2; b += (P.zen[2] - b) * t2;
      /* 太陽と反対の空：地球の影（青灰色）と、その上のもも色の帯 */
      var wa = (1 - ca) * 0.5; wa *= wa;
      if (wa > 0.01) {
        var bz = (dy - P.shH - 0.06) / 0.07, bk = Math.exp(-bz * bz) * wa;
        r += P.belt[0] * bk * 2.2; gg += P.belt[1] * bk * 2.2; b += P.belt[2] * bk * 2.2;
        if (dy < P.shH) { var sk = 0.38 * wa * (1 - dy / P.shH); r *= 1 - sk; gg *= 1 - sk * 0.85; b *= 1 - sk * 0.55; }
      }
      /* 太陽のまわりの光 */
      var cg = dx * SK.dir[0] + dy * SK.dir[1] + dz * SK.dir[2];
      var hz = 0.55 + 0.45 * Math.exp(-dy * 6);
      var gl = (Math.exp((cg - 1) * 420) * 1.3 + Math.exp((cg - 1) * 28) * 0.5 + Math.exp((cg - 1) * 4.5) * 0.22) * hz;
      r += P.glow[0] * gl; gg += P.glow[1] * gl; b += P.glow[2] * gl;
    } else {
      /* 地面：遠いほど地平線のかすみの色 */
      var dist = cam.y / Math.max(-dy, 1e-5);
      var fog = 1 - Math.exp(-dist / 5200);
      var hk = 0.82;
      var cg2 = dx * SK.dir[0] + dz * SK.dir[2];
      var sh = Math.max(0, cg2) * Math.max(0, cg2) * 0.25 * (1 - P.night);
      r = P.grass[0] + (hr * hk - P.grass[0]) * fog + P.glow[0] * sh * fog;
      gg = P.grass[1] + (hg * hk - P.grass[1]) * fog + P.glow[1] * sh * fog;
      b = P.grass[2] + (hb * hk - P.grass[2]) * fog + P.glow[2] * sh * fog;
    }
    out[0] = r; out[1] = gg; out[2] = b;
    return out;
  };

  /* ---------- 画面いっぱいの空（低い解像度で計算して引きのばす） ---------- */
  var buf = null, bctx = null, img = null, bw = 0, bh = 0, cell = 8;
  var col = [0, 0, 0];
  SK.resize = function () {
    cell = Math.max(6, Math.round(V.W / 150));
    bw = Math.ceil(V.W / cell) + 2; bh = Math.ceil(V.H / cell) + 2;
    buf = document.createElement('canvas'); buf.width = bw; buf.height = bh;
    bctx = buf.getContext('2d');
    img = bctx.createImageData(bw, bh);
  };
  /* 少しの色むら（帯のような段差を目立たなくする） */
  var dither = new Float32Array(64);
  (function () { var r = U.rng(5); for (var i = 0; i < 64; i++) dither[i] = (r() - 0.5) * 1.6; })();

  SK.render = function (ctx) {
    if (!buf) SK.resize();
    var d = img.data, W = cam.W, H = cam.H, f = cam.f, i, j, k = 0;
    for (j = 0; j < bh; j++) {
      var sy = (j - 0.5) * cell;
      var y2 = -(sy - H * 0.5) / f;
      var dyr = y2 * cam.cp + cam.sp, z1 = -y2 * cam.sp + cam.cp;
      for (i = 0; i < bw; i++) {
        var sx = (i - 0.5) * cell;
        var x1 = (sx - W * 0.5) / f;
        var dx = x1 * cam.cy + z1 * cam.sy, dz = -x1 * cam.sy + z1 * cam.cy;
        var il = 1 / Math.sqrt(x1 * x1 + y2 * y2 + 1);
        SK.color(dx * il, dyr * il, dz * il, col);
        var c = U.tone(col), dd = dither[(i & 7) + ((j & 7) << 3)];
        d[k] = c[0] * 255 + dd; d[k + 1] = c[1] * 255 + dd; d[k + 2] = c[2] * 255 + dd; d[k + 3] = 255;
        k += 4;
      }
    }
    bctx.putImageData(img, 0, 0);
    ctx.drawImage(buf, 0, 0, bw, bh, -cell, -cell, bw * cell, bh * cell);
  };

  /* ---------- 太陽 ---------- */
  var sp = {};
  var sunSprite = null;
  function makeSun() {
    var c = document.createElement('canvas'), n = 128; c.width = c.height = n;
    var x = c.getContext('2d'), gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, 'rgba(255,240,210,0.9)');
    gr.addColorStop(0.3, 'rgba(255,190,120,0.35)');
    gr.addColorStop(0.6, 'rgba(255,140,70,0.10)');
    gr.addColorStop(1, 'rgba(255,120,60,0)');
    x.fillStyle = gr; x.fillRect(0, 0, n, n);
    sunSprite = c;
  }
  /* 地平線（山や木の線）より上だけに描く。clipY は地平線の画面の高さ */
  SK.drawSun = function (ctx, clipY) {
    if (!sunSprite) makeSun();
    var el = SK.sunEl;
    if (el < -0.9 * D) return;
    cam.dirToScreen(SK.sunAz, el, sp);
    if (sp.s <= 0) return;
    var r = Math.max(3, cam.f * Math.tan(0.62 * D) * 0.5) * 1.15;
    if (sp.x < -r * 30 || sp.x > cam.W + r * 30) return;
    var dim = U.sstep(-0.9 * D, 1.5 * D, el);
    ctx.save();
    ctx.beginPath(); ctx.rect(-10, -10, cam.W + 20, clipY + 10); ctx.clip();
    /* まぶしいにじみ */
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 * dim;
    var R = r * 14;
    ctx.drawImage(sunSprite, sp.x - R, sp.y - R, R * 2, R * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    /* 太陽の円（地平線の近くは少しつぶれて赤い） */
    var low = U.sstep(4 * D, 0, el);
    var gr = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r);
    gr.addColorStop(0, U.css([1, 0.97 - 0.12 * low, 0.86 - 0.35 * low]));
    gr.addColorStop(0.75, U.css([1, 0.86 - 0.22 * low, 0.6 - 0.35 * low]));
    gr.addColorStop(1, U.css([1, 0.62 - 0.2 * low, 0.3 - 0.15 * low], 0.9));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y, r, r * (1 - 0.12 * low), 0, 0, U.TAU); ctx.fill();
    ctx.restore();
  };
  SK.sunScreen = function (out) { return cam.dirToScreen(SK.sunAz, SK.sunEl, out); };

  /* ---------- 虹：太陽と反対の点を中心に、半径42度（外が赤・内がむらさき）。dbl なら外側にうすい2本目 ---------- */
  var RB = [[0.62, 0.3, 0.95], [0.3, 0.42, 1.0], [0.25, 0.85, 0.95], [0.35, 0.95, 0.35], [1.0, 0.92, 0.3], [1.0, 0.55, 0.15], [1.0, 0.2, 0.18]];
  var rbp = {}, rbq = {};
  SK.drawRainbow = function (ctx, k, dbl) {
    if (k < 0.01) return;
    var A0 = -SK.dir[0], A1 = -SK.dir[1], A2 = -SK.dir[2];
    /* 横の軸 e1 と、上向きの軸 e2 */
    var e1x = A2, e1z = -A0, l1 = Math.sqrt(e1x * e1x + e1z * e1z) || 1; e1x /= l1; e1z /= l1;
    var e2x = -e1z * A1, e2y = e1z * A0 - e1x * A2, e2z = e1x * A1;
    var l2 = Math.sqrt(e2x * e2x + e2y * e2y + e2z * e2z) || 1; e2x /= l2; e2y /= l2; e2z /= l2;
    if (e2y < 0) { e2x = -e2x; e2y = -e2y; e2z = -e2z; }
    var bw = Math.max(1.2, cam.f * Math.tan(0.36 * D));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineWidth = bw * 1.25;
    for (var bow = 0; bow < (dbl ? 2 : 1); bow++) {
      for (var b = 0; b < RB.length; b++) {
        /* 1本目：内側むらさき 40.4° → 外側赤 42.3°。2本目は色の順が逆で、うすい */
        var rad = bow === 0 ? 40.4 + b * 0.32 : 52.6 - b * 0.36, rho = rad * D, cr = Math.cos(rho), sr = Math.sin(rho);
        var aBase = (bow === 0 ? 0.22 : 0.09) * k * (b === 3 ? 0.85 : 1);
        ctx.strokeStyle = U.css(RB[b]);
        var px = 0, py = 0, has = false;
        for (var ph = -96; ph <= 96; ph += 4) {
          var p = ph * D, sp = Math.sin(p), cp = Math.cos(p);
          var dx = A0 * cr + (e1x * sp + e2x * cp) * sr, dy = A1 * cr + (e2y * cp) * sr, dz = A2 * cr + (e1z * sp + e2z * cp) * sr;
          cam.proj(cam.x + dx * 1e4, cam.y + dy * 1e4, cam.z + dz * 1e4, rbp);
          var ok = rbp.s > 0;
          /* 地平線の近くで、すっと消える */
          var fade = U.sstep(-0.01, 0.07, dy);
          if (ok && has && fade > 0.01) {
            ctx.globalAlpha = aBase * fade;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(rbp.x, rbp.y); ctx.stroke();
          }
          px = rbp.x; py = rbp.y; has = ok;
        }
      }
    }
    /* 虹の内側は、空が少し明るい */
    cam.proj(cam.x + A0 * 1e4, cam.y + A1 * 1e4, cam.z + A2 * 1e4, rbq);
    if (rbq.s > 0) {
      var R = cam.f * Math.tan(40 * D);
      var gr = ctx.createRadialGradient(rbq.x, rbq.y, R * 0.55, rbq.x, rbq.y, R);
      gr.addColorStop(0, 'rgba(255,250,240,0)');
      gr.addColorStop(0.9, 'rgba(255,250,240,' + (0.05 * k).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,250,240,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(rbq.x, rbq.y, R, Math.PI, 0); ctx.fill();
    }
    ctx.restore();
  };

  /* ---------- 星と宵の明星 ---------- */
  var stars = [];
  (function () {
    var r = U.rng(31);
    for (var i = 0; i < 140; i++) {
      var e = Math.asin(r.range(0.06, 0.95)), a = r() * U.TAU;
      stars.push({ a: a, e: e, m: Math.pow(r(), 3), tw: r() * 10 });
    }
  })();
  SK.drawStars = function (ctx, t) {
    var n = P.night;
    if (n < 0.25) return;
    var k = U.sstep(0.25, 0.9, n);
    ctx.fillStyle = '#fff';
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      /* 太陽の近くの空は明るいので見えない */
      var near = Math.cos(s.a - SK.sunAz) * Math.cos(s.e);
      var a = k * (0.25 + 0.75 * s.m) * (1 - U.sstep(-0.2, 0.9, near) * (1 - P.night * 0.6)) * (0.8 + 0.2 * Math.sin(t * 3 + s.tw));
      if (a < 0.04) continue;
      cam.dirToScreen(s.a, s.e, sp);
      if (sp.s <= 0 || sp.x < 0 || sp.x > cam.W || sp.y < 0 || sp.y > cam.H) continue;
      ctx.globalAlpha = a;
      var rr = 0.6 + 0.9 * s.m;
      ctx.fillRect(sp.x - rr * 0.5, sp.y - rr * 0.5, rr, rr);
    }
    ctx.globalAlpha = 1;
  };
  /* 宵の明星（金星）：日が沈むと西の空に最初に光る */
  SK.drawVenus = function (ctx, glowSprite) {
    var k = U.sstep(0.5 * D, -2.5 * D, SK.sunEl);
    if (k <= 0.01) return;
    cam.dirToScreen(SK.sunAz + 14 * D, 17 * D, sp);
    if (sp.s <= 0) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.9 * k;
    var r = 9;
    ctx.drawImage(glowSprite, sp.x - r, sp.y - r, r * 2, r * 2);
    ctx.fillStyle = '#fffbe8';
    ctx.fillRect(sp.x - 1, sp.y - 1, 2, 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };
})(window);
