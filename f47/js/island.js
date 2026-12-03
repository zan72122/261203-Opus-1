/* 潜水艦の浮上 — 遠くの島（約8km先）と小島。
   形（山の高さの断面）・森と岩のむら・斜面の明るさを1画素ずつ作りおき、時間帯が変わったら色だけ塗りなおす。
   遠いので空気のかすみで青白くなる。夕方は逆光で紫がかった影絵になり、灯台がともる。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, V = SB.view;
  var I = SB.island = { light: 0 };
  var noise = U.makeNoise(913);

  /* 島の定義：中心 X、距離 D、幅、ピークの高さ、乱数の種 */
  var DEFS = [
    { X: 1450, D: 8200, w: 1900, hgt: 235, seed: 3, peaks: [[-0.18, 1.0, 0.33], [0.22, 0.62, 0.25], [0.42, 0.35, 0.12]], light: 0.43 },
    { X: -2900, D: 10500, w: 520, hgt: 62, seed: 9, peaks: [[0.0, 1.0, 0.45]] },
    { X: 3900, D: 14000, w: 1600, hgt: 120, seed: 17, peaks: [[0.1, 1.0, 0.5], [-0.3, 0.6, 0.3]], far: true }
  ];
  var isl = [];

  function profile(d, u) {
    /* u: -0.5..0.5。山の重ね合わせ＋細かな尾根＋岸のがけ */
    var h = 0, k;
    for (k = 0; k < d.peaks.length; k++) {
      var p = d.peaks[k], x = (u - p[0]) / p[2];
      h = Math.max(h, p[1] * Math.exp(-x * x * 1.6) * (1 - 0.18 * x));
    }
    h += 0.07 * noise.fbm(u * 18 + d.seed * 7, d.seed, 4) + 0.03 * noise(u * 70, d.seed * 3);
    /* 岸のがけ：端でストンと落ちる */
    var edge = 0.5 - Math.abs(u);
    var cliff = U.sstep(0.0, 0.035, edge);
    h = h * U.sstep(0.0, 0.16, edge) + 0.05 * cliff;
    return Math.max(0, h * cliff);
  }

  I.resize = function () {
    isl = [];
    var sc = Math.min(2, V.dpr * 1.2);
    for (var n = 0; n < DEFS.length; n++) {
      var d = DEFS[n];
      var x0 = cam.px(d.X - d.w * 0.5, d.D), x1 = cam.px(d.X + d.w * 0.5, d.D);
      var yb = cam.py(0, d.D), ht = cam.f * d.hgt * 1.15 / d.D;
      var w = Math.ceil((x1 - x0) * sc) + 4, h = Math.ceil(ht * sc) + 4;
      var cv = U.canvas(w, h), cx = cv.getContext('2d');
      var img = cx.createImageData(w, h), buf = new Uint32Array(img.data.buffer);
      var A = new Float32Array(w * h), SH = new Float32Array(w * h), VG = new Float32Array(w * h);
      var top = new Float32Array(w);
      var i, j;
      for (i = 0; i < w; i++) {
        var u = ((i - 2) / sc) / (x1 - x0) - 0.5;
        top[i] = h - 2 - profile(d, u) * (h - 4);
      }
      /* 斜面の向きは、なめらかにした稜線から（細かいぎざぎざで縦じまにならないように） */
      var ww6 = Math.max(3, Math.round(5 * sc));
      for (i = 0; i < w; i++) {
        var slope = (top[Math.min(w - 1, i + ww6)] - top[Math.max(0, i - ww6)]) / (2 * ww6);
        var uu = i / w;
        for (j = 0; j < h; j++) {
          var k = j * w + i, cov = U.sat(j - top[i] + 0.5);
          if (j >= h - 2) cov = 0;
          if (cov <= 0) continue;
          A[k] = cov;
          var depth = (j - top[i]) / (h - top[i] + 1);
          /* 斜面の明るさ：左（太陽の側）を向く面が明るい。尾根のすじも少し */
          /* 画素の大きさにあわせたノイズ（縦じまにならないよう縦横同じ縮尺） */
          var qx = i / sc, qy = j / sc;
          var rid = noise.fbm(qx * 0.11 + d.seed * 5, qy * 0.16, 3);
          SH[k] = U.clamp(-slope * 1.2 * (1 - depth * 0.5) + rid * 0.6 - depth * 0.3, -1, 1);
          /* 森（暗い）と草地・岩（明るい）のむら。根元はがけの岩 */
          var veg = noise.fbm(qx * 0.22 + 11, qy * 0.3 + d.seed, 3);
          VG[k] = U.sat(0.6 + veg * 1.4) * (1 - U.sstep(0.8, 0.97, depth + 0.05 * noise(qx * 0.5, 1)));
        }
      }
      /* 灯台（島の右の岬の上） */
      var lh = null;
      if (d.light) {
        var lx = Math.round((0.5 + d.light) * (w - 4)) + 2;
        lx = Math.min(w - 4, Math.max(2, lx));
        var lt = top[lx], tw = Math.max(1.4, 0.9 * sc), th = Math.max(4, cam.f * 14 / d.D * sc);
        lh = { x: lx, y: lt - th, w: tw, h: th };
        for (j = Math.floor(lt - th); j < Math.ceil(lt) + 1; j++) for (i = Math.floor(lx - tw / 2); i <= Math.ceil(lx + tw / 2); i++) {
          if (i < 0 || i >= w || j < 0 || j >= h) continue;
          var kk = j * w + i; A[kk] = 1; SH[kk] = 2; VG[kk] = -1;
        }
      }
      isl.push({ d: d, cv: cv, cx: cx, img: img, buf: buf, A: A, SH: SH, VG: VG, w: w, h: h, sc: sc,
        x: x0 - 2 / sc, y: yb - (h - 2) / sc, yb: yb, lh: lh });
    }
    I.S = -1;
  };

  var tmp = [0, 0, 0];
  I.update = function (S) {
    if (Math.abs(S - I.S) < 0.004) return;
    I.S = S;
    var K = SB.sky, p = K.pal, bl = U.sstep(0.3, 1, S);
    for (var n = 0; n < isl.length; n++) {
      var o = isl[n], d = o.d, a = Math.atan(d.X / d.D);
      K.col(0.004, a, tmp);
      /* 夕方の逆光では、島の手前の空気は地平線の色より青むらさきに沈む */
      var hr = U.lerp(tmp[0], 0.52, 0.45 * bl), hg = U.lerp(tmp[1], 0.44, 0.45 * bl), hb = U.lerp(tmp[2], 0.56, 0.45 * bl);
      /* かすみの量：遠いほど多い。夕方は逆光なので島は暗く、かすみも少し暗い */
      var hz = U.clamp(1 - Math.exp(-d.D / (d.far ? 9000 : 11500)), 0, 0.92) * (1 - 0.3 * bl);
      var amb = U.lerp(0.55, 0.32, bl), sun = U.lerp(0.42, 0.12, bl);
      var N = o.w * o.h, k;
      for (k = 0; k < N; k++) {
        var al = o.A[k];
        if (al <= 0) { o.buf[k] = 0; continue; }
        var sh = o.SH[k], vg = o.VG[k], r, gg, b;
        if (vg < 0) { r = 0.95; gg = 0.94; b = 0.9; sh = 0.6; }
        else {
          /* 森は深い緑、草と岩は明るい黄土色 */
          r = U.lerp(0.32, 0.10, vg); gg = U.lerp(0.33, 0.17, vg); b = U.lerp(0.27, 0.11, vg);
        }
        var L = amb + sun * sh;
        /* 夕方は逆光：青むらさきの影絵に近づく */
        r *= L * (1 - 0.1 * bl); gg *= L * (1 - 0.12 * bl); b *= L * (1 + 0.55 * bl);
        r += (hr - r) * hz; gg += (hg - gg) * hz; b += (hb - b) * hz;
        var R = r * 255 + 0.5, G = gg * 255 + 0.5, B = b * 255 + 0.5;
        o.buf[k] = ((al * 255 + 0.5) << 24) | ((B > 255 ? 255 : B) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R);
      }
      o.cx.putImageData(o.img, 0, 0);
    }
  };

  I.draw = function (ctx, t) {
    for (var n = isl.length - 1; n >= 0; n--) {
      var o = isl[n];
      ctx.drawImage(o.cv, o.x, o.y, o.w / o.sc, o.h / o.sc);
    }
    /* 灯台の光（夕方、ゆっくりまわる光が5秒ごとに強く見える） */
    var o0 = isl[0];
    if (o0 && o0.lh && I.light > 0.01) {
      var lx = o0.x + o0.lh.x / o0.sc, ly = o0.y + o0.lh.y / o0.sc;
      var ph = (t % 5) / 5, flash = Math.exp(-Math.pow((ph - 0.5) / 0.05, 2));
      var a = I.light * (0.35 + 0.65 * flash), R = 2 + 7 * flash;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var gr = ctx.createRadialGradient(lx, ly, 0, lx, ly, R * 2.2);
      gr.addColorStop(0, 'rgba(255,246,220,' + (0.9 * a).toFixed(3) + ')');
      gr.addColorStop(0.3, 'rgba(255,230,180,' + (0.35 * a).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,220,160,0)');
      ctx.fillStyle = gr; ctx.fillRect(lx - R * 2.2, ly - R * 2.2, R * 4.4, R * 4.4);
      ctx.restore();
    }
  };

  /* 海に映る島（波でくずれて、ぼやけて暗い）。島の根元の線で上下を反転し、少し縮める */
  I.drawReflection = function (ctx, t, calm) {
    ctx.save();
    for (var n = isl.length - 1; n >= 0; n--) {
      var o = isl[n], hh = o.h / o.sc, ww = o.w / o.sc, yb = o.yb, k = 0.55;
      var a = 0.07 + 0.1 * calm;
      ctx.setTransform(V.dpr, 0, 0, -V.dpr * k, 0, V.dpr * yb * (1 + k));
      for (var s = 0; s < 3; s++) {
        ctx.globalAlpha = a * (s === 0 ? 0.55 : 0.28);
        ctx.drawImage(o.cv, 0, 0, o.w, o.h, o.x + (s - 1) * 0.7, o.y + s * 1.2, ww, hh);
      }
    }
    ctx.restore();
  };
})(window);
