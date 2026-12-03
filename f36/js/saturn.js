/* 天文台の望遠鏡 — 接眼レンズの視界の土星
   画素ごとに光線を追って描く：少しつぶれた本体（しま模様・ふちが暗い）、輪（C環・B環・カッシーニのすきま・A環・エンケのすきま）、
   輪が本体に落とす影、本体が輪に落とす影、うすい輪を通して見える本体。起動後、少しずつ焼きこむ。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view;
  var SAT = OB.saturn = { done: false };
  var B = 21 * U.D2R, SB = Math.sin(B), CB = Math.cos(B);          /* 地球から見た輪の傾き */
  var FL = 0.902, IF2 = 1 / (FL * FL);                               /* 本体のつぶれ */
  var SUN = (function () {                                            /* 太陽の向き（地球と少しずれる → 影が見える） */
    var bs = 23.5 * U.D2R, ps = 5.5 * U.D2R;
    return [Math.sin(ps) * Math.cos(bs), -Math.cos(ps) * Math.cos(bs), Math.sin(bs)];
  })();
  var EX = [1, 0, 0], EU = [0, SB, CB], EE = [0, -CB, SB];

  /* 輪の構造：[半径, 光学的な厚さ τ, 明るさ, 色] （半径は土星の赤道半径=1） */
  var RN = [
    [1.235, 0, 0, '#8a7c6c'], [1.24, 0.05, 0.07, '#8a7c6c'], [1.32, 0.06, 0.09, '#8d7f70'], [1.42, 0.08, 0.11, '#958676'],
    [1.45, 0.13, 0.15, '#9a8b78'], [1.49, 0.09, 0.12, '#9a8b78'], [1.522, 0.16, 0.19, '#a39380'],
    [1.527, 1.0, 0.5, '#cdbd9e'], [1.6, 1.3, 0.58, '#d4c4a4'], [1.66, 2.0, 0.72, '#dccdb0'], [1.75, 2.6, 0.86, '#e6d8bc'],
    [1.85, 3.0, 0.96, '#ebdec3'], [1.92, 2.6, 0.93, '#e8dbc0'], [1.948, 1.6, 0.76, '#ddd0b4'],
    [1.951, 0.02, 0.02, '#5f5a55'], [1.958, 0.02, 0.02, '#5f5a55'], [1.962, 0.12, 0.07, '#6c6660'], [2.0, 0.1, 0.06, '#6c6660'],
    [2.02, 0.15, 0.09, '#7a736a'], [2.027, 0.55, 0.6, '#d3c9b5'], [2.1, 0.62, 0.66, '#d6ccb9'], [2.18, 0.62, 0.6, '#d0c6b3'],
    [2.207, 0.55, 0.56, '#ccc2af'], [2.209, 0, 0, '#000000'], [2.215, 0, 0, '#000000'], [2.217, 0.5, 0.54, '#c9bfac'],
    [2.262, 0.42, 0.48, '#c4baa8'], [2.269, 0, 0, '#c4baa8'], [2.322, 0, 0, '#bbb'], [2.326, 0.12, 0.25, '#ccc'], [2.33, 0, 0, '#bbb']
  ].map(function (a) { return [a[0], a[1], a[2], U.hex(a[3].length === 4 ? '#' + a[3][1] + a[3][1] + a[3][2] + a[3][2] + a[3][3] + a[3][3] : a[3])]; });
  var RMIN = 1.235, RMAX = 2.33;
  /* 細かい波（レコードの溝のような） */
  var rnz = U.makeNoise(8);
  function ring(r, out) {
    if (r < RMIN || r > RMAX) return 0;
    var i = 1; while (i < RN.length - 1 && r > RN[i][0]) i++;
    var a = RN[i - 1], b = RN[i], t = (r - a[0]) / (b[0] - a[0] || 1);
    var tau = a[1] + (b[1] - a[1]) * t, br = a[2] + (b[2] - a[2]) * t;
    var rip = 1 + 0.06 * rnz.n1(r * 160) + 0.025 * rnz.n1(r * 420 + 5);
    if (r > 1.527 && r < 1.95) rip += 0.07 * rnz.n1(r * 45);
    tau *= Math.max(0.2, rip); br *= rip;
    out[0] = (a[3][0] + (b[3][0] - a[3][0]) * t) * br;
    out[1] = (a[3][1] + (b[3][1] - a[3][1]) * t) * br;
    out[2] = (a[3][2] + (b[3][2] - a[3][2]) * t) * br;
    return tau;
  }

  /* 本体のしま模様（緯度ごとの色） */
  var BANDS = [
    [-90, '#bcae8e'], [-60, '#c6b48f'], [-45, '#d2bf95'], [-32, '#d9c69c'], [-24, '#d2b98c'], [-19, '#c2a171'], [-13, '#c9a874'],
    [-8, '#e6d2a7'], [0, '#eee0bb'], [7, '#ecdcb3'], [10, '#d9bf8c'], [13, '#c49f6c'], [18, '#c8a673'], [21, '#dfcb9e'],
    [26, '#e1cea2'], [30, '#cdb284'], [35, '#d6c196'], [42, '#dac9a0'], [48, '#c8b48b'], [55, '#cbbd99'], [63, '#bcb59d'],
    [70, '#aaaa9c'], [74, '#959c9b'], [77, '#a1a8a5'], [82, '#909ca4'], [90, '#86939d']
  ].map(function (a) { return [a[0], U.hex(a[1])]; });
  var bnz = U.makeNoise(23);
  function band(lat, lon, out) {
    /* ゆらぎ：経度方向にのびた筋 */
    var l = lat + 0.8 * bnz.fbm(lon * 2.2, lat * 0.18, 3) + 0.2 * bnz(lon * 9, lat * 0.9);
    var i = 1; while (i < BANDS.length - 1 && l > BANDS[i][0]) i++;
    var a = BANDS[i - 1], b = BANDS[i], t = U.smooth((l - a[0]) / (b[0] - a[0]));
    var k = 1 + 0.02 * bnz(lon * 5, lat * 1.2) + 0.012 * Math.sin(lat * 1.3);
    out[0] = (a[1][0] + (b[1][0] - a[1][0]) * t) * k;
    out[1] = (a[1][1] + (b[1][1] - a[1][1]) * t) * k;
    out[2] = (a[1][2] + (b[1][2] - a[1][2]) * t) * k;
  }

  /* 点 p から太陽の向きへ：本体に当たるか */
  function hitsGlobe(px, py, pz) {
    var dx = SUN[0], dy = SUN[1], dz = SUN[2];
    var a = dx * dx + dy * dy + dz * dz * IF2, b = 2 * (px * dx + py * dy + pz * dz * IF2), c = px * px + py * py + pz * pz * IF2 - 1;
    var disc = b * b - 4 * a * c;
    if (disc < 0) return false;
    var t = (-b + Math.sqrt(disc)) / (2 * a);
    return t > 0;
  }

  var RC = [0, 0, 0], GC = [0, 0, 0], SC = [0, 0, 0];
  /* 1つの光線：画面の点 (X,Y)（土星の半径の単位）→ out[r,g,b,a]（直線的な明るさ・不透明さ） */
  function sample(X, Y, out) {
    out[0] = out[1] = out[2] = out[3] = 0;
    /* 輪の面 */
    var tr = -Y * CB / SB, ry = Y / SB, rr = Math.sqrt(X * X + ry * ry);
    var tau = ring(rr, RC), ra = 0;
    if (tau > 0) {
      ra = 1 - Math.exp(-tau / SB);
      /* 本体の影 */
      if (hitsGlobe(X, ry, 0)) { RC[0] *= 0.03; RC[1] *= 0.03; RC[2] *= 0.035; }
    }
    /* 本体 */
    var ox = X, oy = Y * SB, oz = Y * CB;
    var a = CB * CB + SB * SB * IF2, b = 2 * (oy * -CB + oz * SB * IF2), c = ox * ox + oy * oy + oz * oz * IF2 - 1;
    var disc = b * b - 4 * a * c, tg = -1e9;
    if (disc > 0) {
      tg = (-b + Math.sqrt(disc)) / (2 * a);
      var hx = ox, hy = oy - tg * CB, hz = oz + tg * SB;
      var nx = hx, ny = hy, nz = hz * IF2, nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= nl; ny /= nl; nz /= nl;
      var mu = nx * EE[0] + ny * EE[1] + nz * EE[2];   /* 地球の向きとの cos */
      var mu0 = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
      var lat = Math.atan2(hz * IF2, Math.sqrt(hx * hx + hy * hy)) / U.D2R, lon = Math.atan2(hy, hx);
      band(lat, lon, GC);
      var I = mu0 > 0 ? Math.pow(mu0, 0.9) * (0.6 + 0.4 * Math.pow(Math.max(mu, 0), 0.5)) : 0;
      /* 夜側との境めを少しやわらかく */
      I *= U.sstep(-0.02, 0.06, mu0);
      /* 輪の影（太陽から見て輪のむこう側＝南半球） */
      if (hz < 0 && SUN[2] > 0) {
        var u = -hz / SUN[2], sx = hx + SUN[0] * u, sy = hy + SUN[1] * u, sr = Math.sqrt(sx * sx + sy * sy);
        var st = ring(sr, SC);
        if (st > 0) I *= 0.04 + 0.96 * Math.exp(-st / SUN[2]);
      }
      /* ふちのかすみ（少し青白く） */
      var haze = Math.pow(1 - Math.max(mu, 0), 4) * 0.25;
      out[0] = (GC[0] * (1 - haze) + 0.72 * haze) * I;
      out[1] = (GC[1] * (1 - haze) + 0.76 * haze) * I;
      out[2] = (GC[2] * (1 - haze) + 0.8 * haze) * I;
      out[3] = 1;
    }
    /* 輪が手前なら重ねる（奥なら本体にかくれる） */
    if (ra > 0 && (out[3] === 0 || tr > tg)) {
      out[0] = RC[0] * ra + out[0] * (1 - ra);
      out[1] = RC[1] * ra + out[1] * (1 - ra);
      out[2] = RC[2] * ra + out[2] * (1 - ra);
      out[3] = ra + out[3] * (1 - ra);
    }
  }

  function shrink(src, k) {
    var c = U.canvas(src.width / k, src.height / k), x = c.getContext('2d');
    x.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  var b1 = null, b2 = null;
  var cv = null, img = null, row = 0, rs = 0, W = 0, H = 0, HW = 2.42, HH = 1.02;
  SAT.size = function () { return { w: W, h: H, rs: rs, cv: cv }; };
  /* 必要な大きさ（画面の画素）で作りなおす */
  SAT.prepare = function (rsPx) {
    rsPx = Math.round(U.clamp(rsPx, 60, 260));
    if (cv && Math.abs(rsPx - rs) / rs < 0.15) return;
    rs = rsPx; W = Math.ceil(HW * 2 * rs); H = Math.ceil(HH * 2 * rs);
    cv = U.canvas(W, H); img = cv.getContext('2d').createImageData(W, H); row = 0; SAT.done = false;
  };
  var S4 = [-0.25, 0.25], smp = [0, 0, 0, 0];
  SAT.step = function (budget) {
    if (SAT.done || !cv) return true;
    var t0 = g.performance.now(), d = img.data;
    while (row < H) {
      var j = row++;
      for (var i = 0; i < W; i++) {
        var X0 = (i + 0.5) / rs - HW, Y0 = HH - (j + 0.5) / rs;
        var o = (j * W + i) * 4;
        /* 何もないところは飛ばす */
        var ry = Y0 / SB;
        if (X0 * X0 + ry * ry > (RMAX + 0.03) * (RMAX + 0.03) && X0 * X0 + Y0 * Y0 > 1.05) { d[o + 3] = 0; continue; }
        var r = 0, gg = 0, b = 0, a = 0;
        for (var p = 0; p < 2; p++) for (var q = 0; q < 2; q++) {
          sample(X0 + S4[p] / rs, Y0 + S4[q] / rs, smp);
          r += smp[0]; gg += smp[1]; b += smp[2]; a += smp[3];
        }
        if (a <= 0) { d[o + 3] = 0; continue; }
        /* 不透明さで割って色にもどす（重ねるときに使う） */
        r /= a; gg /= a; b /= a; a /= 4;
        d[o] = Math.round(Math.pow(U.sat(r * 1.05), 1 / 1.25) * 255);
        d[o + 1] = Math.round(Math.pow(U.sat(gg * 1.05), 1 / 1.25) * 255);
        d[o + 2] = Math.round(Math.pow(U.sat(b * 1.05), 1 / 1.25) * 255);
        d[o + 3] = Math.round(a * 255);
      }
      if ((j & 3) === 3 && g.performance.now() - t0 > budget) break;
    }
    if (row >= H) {
      cv.getContext('2d').putImageData(img, 0, 0); img = null; SAT.done = true;
      /* ぼけた絵（小さくして大きくもどす）：ピントを合わせるところに使う */
      b1 = shrink(cv, 5); b2 = shrink(b1, 3);
    }
    return SAT.done;
  };

  /* ---------- 接眼レンズの視界 ---------- */
  var moons = [[1.6, -1.29, 0.6], [-2.2, 1.56, 0.95], [-2.5, 0.64, 0.35]];
  var fstars = null, seeN = U.makeNoise(61);
  SAT.fieldR = function () { return Math.min(V.W, V.H) * 0.44; };

  /* k：視界の現れぐあい（0..1）、grow：土星の大きさ（0..1）、blur：ぼけ、t：時間 */
  /* opt.shake：筒のゆれ（0..1）、opt.wash：空の明るさ（夕方は白っぽく見える）、opt.bg：背景を描かない */
  SAT.draw = function (ctx, k, grow, blur, t, cx, cy, opt) {
    var Rf = SAT.fieldR(), dpr = V.dpr;
    opt = opt || {};
    var shake = opt.shake || 0, wash = opt.wash || 0;
    if (!fstars) {
      var r = U.rng(5); fstars = [];
      for (var i = 0; i < 9; i++) fstars.push([r() * 2 - 1, r() * 2 - 1, 0.2 + 0.5 * r()]);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, Rf, 0, U.TAU); ctx.clip();
    /* 視界の空：ほとんど黒、ほんの少し青い */
    ctx.globalAlpha = k;
    var gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, Rf);
    gr.addColorStop(0, '#0b0e17'); gr.addColorStop(0.8, '#080a12'); gr.addColorStop(1, '#040509');
    ctx.fillStyle = gr; ctx.fillRect(cx - Rf, cy - Rf, Rf * 2, Rf * 2);
    if (wash > 0.01) {
      /* まだ空が明るい：青い空の中に、うすい土星 */
      ctx.globalAlpha = k * wash;
      var wg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Rf);
      wg.addColorStop(0, '#5a74aa'); wg.addColorStop(1, '#3c5288');
      ctx.fillStyle = wg; ctx.fillRect(cx - Rf, cy - Rf, Rf * 2, Rf * 2);
      ctx.globalAlpha = k;
    }
    /* うすい星 */
    for (i = 0; i < fstars.length; i++) {
      var s = fstars[i];
      if (s[0] * s[0] + s[1] * s[1] > 0.85) continue;
      ctx.fillStyle = 'rgba(220,228,255,' + (s[2] * k * grow).toFixed(3) + ')';
      ctx.fillRect(cx + s[0] * Rf, cy + s[1] * Rf, 1.3, 1.3);
    }
    if (cv && SAT.done) {
      /* 大気のゆらぎ：少しふるえて、ときどき少しぼける */
      var jx = seeN(t * 7, 1) * 0.6 + Math.sin(t * 0.21) * Rf * 0.012, jy = seeN(t * 7, 5) * 0.6 + Math.sin(t * 0.17 + 1) * Rf * 0.01;
      jx += shake * Rf * 0.035 * Math.sin(t * 19.7); jy += shake * Rf * 0.028 * Math.sin(t * 23.3 + 2);
      var bad = Math.max(0, seeN(t * 0.6, 9)) * 0.9;
      var Rs = Rf * 0.345 * grow, sc = Rs / rs, rot = -11 * U.D2R;
      /* まわりのうすい光 */
      var hg = ctx.createRadialGradient(cx, cy, Rs * 0.4, cx, cy, Rs * 3.2);
      hg.addColorStop(0, 'rgba(255,236,200,' + (0.09 * grow * k).toFixed(3) + ')'); hg.addColorStop(1, 'rgba(255,236,200,0)');
      ctx.fillStyle = hg; ctx.fillRect(cx - Rs * 3.2, cy - Rs * 3.2, Rs * 6.4, Rs * 6.4);
      ctx.save();
      ctx.translate(cx + jx, cy + jy); ctx.rotate(rot);
      var w = W * sc, h = H * sc;
      /* ピント：くっきりした絵と、ぼけた絵2枚を重ねる */
      var bl = U.clamp(blur / 0.3, 0, 1) * 2;
      k *= 1 - 0.6 * wash;
      ctx.globalAlpha = k;
      if (bl < 1) {
        ctx.drawImage(cv, -w / 2, -h / 2, w, h);
        var ba = Math.max(bl, bad * 0.35);
        if (ba > 0.01) { ctx.globalAlpha = k * ba; ctx.drawImage(b1, -w / 2, -h / 2, w, h); }
      } else {
        ctx.drawImage(b1, -w / 2, -h / 2, w, h);
        ctx.globalAlpha = k * Math.min(1, bl - 1); ctx.drawImage(b2, -w / 2, -h / 2, w, h);
      }
      /* 衛星（小さな点） */
      ctx.globalAlpha = k * U.sstep(0.6, 1, grow);
      for (i = 0; i < moons.length; i++) {
        var m = moons[i], mx = m[0] * Rs, my = -m[1] * Rs * 0.92;
        var mg = ctx.createRadialGradient(mx, my, 0, mx, my, 3.2);
        mg.addColorStop(0, 'rgba(255,250,235,' + m[2].toFixed(3) + ')'); mg.addColorStop(1, 'rgba(255,250,235,0)');
        ctx.fillStyle = mg; ctx.fillRect(mx - 4, my - 4, 8, 8);
      }
      ctx.restore();
    }
    /* 視界のふちは少し暗く */
    ctx.globalAlpha = k;
    var vg = ctx.createRadialGradient(cx, cy, Rf * 0.7, cx, cy, Rf);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(cx - Rf, cy - Rf, Rf * 2, Rf * 2);
    ctx.restore();
    ctx.globalAlpha = 1;
    /* 視野のふちの細い光の輪（レンズの中の反射） */
    ctx.strokeStyle = 'rgba(120,130,160,' + (0.08 * k).toFixed(3) + ')'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, Rf + 0.5, 0, U.TAU); ctx.stroke();
  };
})(window);
