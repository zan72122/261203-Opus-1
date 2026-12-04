/* 潜水艦の浮上 — 海。
   (1) 大きな面：低い解像度で1画素ずつ、うねり・盛り上がり・波の輪の傾きから、空の映り込み（フレネル）と
       水の色、太陽の照り返しを計算する。遠くは画素より細かい波を「ざらつき」として扱う（ちらつかない）。
   (2) 細かい波：起動時に作る周期的な波の模様（2種類）を、距離に合わせた縮尺の横帯で重ねる（overlay）。
   (3) きらめき：太陽を映す小さな面の光を、確率にしたがって一瞬ずつ光らせる。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, V = SB.view, K = SB.sky;
  var GR = 9.81;

  var S = SB.sea = {
    ms: 5,            /* 大きな面の1画素 = 画面の ms px */
    calm: 1,          /* 波の強さ（夕方に下がる） */
    sigFine: 0.012,   /* 細かい波の傾きの分散 */
    rings: [],        /* 波の輪 */
    dome: { X: 0, Z: 180, A: 0, Rx: 30, Rz: 16, boil: 0, slick: 0, blobs: [] },
    t: 0
  };

  /* うねり（ゆっくり長い波）：波長 m、進む向き（0=こちらへ）、高さ m */
  var SW = [
    { lam: 74, dir: -0.22, a: 0.34, ph: 0.0 },
    { lam: 46, dir: 0.38, a: 0.20, ph: 1.3 },
    { lam: 24, dir: -0.55, a: 0.09, ph: 2.1 },
    { lam: 13.5, dir: 0.12, a: 0.045, ph: 0.4 },
    { lam: 8.2, dir: -0.35, a: 0.024, ph: 4.0 }
  ];
  var NC = SW.length, i;
  for (i = 0; i < NC; i++) {
    var c = SW[i], k = U.TAU / c.lam;
    c.k = k; c.kx = k * Math.sin(c.dir); c.kz = -k * Math.cos(c.dir); c.w = Math.sqrt(GR * k);
  }

  /* 海面の高さ（その場所の目に見える大きな波だけ） */
  S.height = function (X, Z, t) {
    var h = 0, n, cl = S.calm;
    for (n = 0; n < NC; n++) { var c = SW[n]; h += c.a * cl * Math.sin(c.kx * X + c.kz * Z - c.w * t + c.ph); }
    var d = S.dome;
    if (d.A > 0.001) { var qx = (X - d.X) / d.Rx, qz = (Z - d.Z) / d.Rz; h += d.A * Math.exp(-qx * qx - qz * qz); }
    for (n = 0; n < S.rings.length; n++) {
      var r = S.rings[n], dx = X - r.X, dz = Z - r.Z, rho = Math.sqrt(dx * dx + dz * dz), dd = rho - r.r;
      if (Math.abs(dd) < r.w * 2.5) h += r.amp * Math.sin(r.k * dd) * Math.exp(-dd * dd / (r.w * r.w));
    }
    return h;
  };

  /* 波の輪を足す（X,Z 中心、速さ v m/s、波長、高さ、幅、寿命） */
  S.addRing = function (X, Z, opt) {
    if (S.rings.length > 14) S.rings.shift();
    S.rings.push({ X: X, Z: Z, r: opt.r0 || 0.5, v: opt.v || 2, k: U.TAU / (opt.lam || 2), amp0: opt.amp || 0.1, amp: opt.amp || 0.1,
      w: opt.w || 1.5, life: opt.life || 6, age: 0, grow: opt.grow || 0.15 });
  };

  S.update = function (dt, t) {
    S.t = t;
    for (var n = S.rings.length - 1; n >= 0; n--) {
      var r = S.rings[n];
      r.age += dt; r.r += r.v * dt; r.w += r.grow * dt;
      r.amp = r.amp0 * Math.max(0, 1 - r.age / r.life) * Math.min(1, 6 / (r.r + 6));
      if (r.age > r.life) S.rings.splice(n, 1);
    }
    var d = S.dome;
    /* わき上がる水のかたまり（盛り上がりの中で外へ広がる小さな山） */
    for (n = d.blobs.length - 1; n >= 0; n--) {
      var b = d.blobs[n]; b.age += dt;
      b.X += b.vx * dt; b.Z += b.vz * dt; b.R += 1.6 * dt;
      if (b.age > b.life) d.blobs.splice(n, 1);
    }
    if (d.boil > 0.02 && d.blobs.length < 14 && Math.random() < d.boil * dt * 7) {
      var ang = Math.random() * U.TAU, rr = Math.random() * 0.45;
      d.blobs.push({ X: d.X + Math.cos(ang) * d.Rx * rr, Z: d.Z + Math.sin(ang) * d.Rz * rr, R: 2 + Math.random() * 3,
        vx: Math.cos(ang) * 2.2, vz: Math.sin(ang) * 1.2, age: 0, life: 1.6 + Math.random() * 1.6, a: 0.25 + Math.random() * 0.35 });
    }
  };

  /* ================= (1) 大きな面 ================= */
  var mw = 0, mh = 0, mcv = null, mcx = null, mimg = null, mbuf = null;
  var rz = null, rfz = null, rdep = null, rwr = null, rwg = null, rwb = null, rgz = null;
  var AX = new Float32Array(NC), AZ = new Float32Array(NC), CC = new Float32Array(NC), SS = new Float32Array(NC), CD = new Float32Array(NC), SD = new Float32Array(NC);

  S.resize = function () {
    var ms = S.ms;
    mw = Math.ceil(cam.W / ms) + 1; mh = Math.ceil((cam.H - cam.yh) / ms) + 1;
    mcv = U.canvas(mw, mh); mcx = mcv.getContext('2d');
    mimg = mcx.createImageData(mw, mh); mbuf = new Uint32Array(mimg.data.buffer);
    rz = new Float32Array(mh); rfz = new Float32Array(mh); rdep = new Float32Array(mh); rgz = new Float32Array(mh);
    rwr = new Float32Array(mh); rwg = new Float32Array(mh); rwb = new Float32Array(mh);
    for (var j = 0; j < mh; j++) {
      var dy = (j + 0.5) * ms, z = cam.f * cam.h / dy;
      rz[j] = z;
      rfz[j] = z * z / (cam.f * cam.h) * ms;        /* 1画素の奥行きの幅 */
      rdep[j] = Math.atan(dy / cam.f);               /* 見下ろす角度 */
    }
    buildStrips();
    prewarm();
    S.waterKey = '';
  };

  var activeR = [], aRamp = new Float32Array(32);
  function renderMacro(t) {
    var p = K.pal, f = cam.f, h = cam.h, cx = cam.cx, ms = S.ms, cl = S.calm;
    var lut = K.lut, NE = K.NE, NA = K.NA, EMAX = K.EMAX, AMAX = K.AMAX;
    var ce = Math.cos(K.sunE), Lx = ce * Math.sin(K.sunA), Ly = Math.sin(K.sunE), Lz = ce * Math.cos(K.sunA);
    var sunR = p.sun[0] * (0.75 + 0.25 * p.glow[0]), sunG = p.sun[1] * (0.7 + 0.3 * p.glow[1]), sunB = p.sun[2] * (0.6 + 0.4 * p.glow[2]);
    /* 照り返しの平均の明るさ（ひとつひとつの光の粒は (3) で描く） */
    var sunK = p.sunI * U.lerp(0.32, 1.1, U.sstep(0.2, 1, K.S));
    var d = S.dome, dA = d.A, blobs = d.blobs, nb = blobs.length;
    var aerR = 0.20, aerG = 0.50, aerB = 0.50;
    var j, i, n, idx = 0;
    /* 水の色：見下ろすほど明るい青緑、遠くは深い青 */
    for (j = 0; j < mh; j++) {
      var gz = U.sstep(0.02, 0.2, rdep[j]);
      rwr[j] = p.water[0] + (p.waterN[0] - p.water[0]) * gz;
      rwg[j] = p.water[1] + (p.waterN[1] - p.water[1]) * gz;
      rwb[j] = p.water[2] + (p.waterN[2] - p.water[2]) * gz;
      rgz[j] = Math.exp(-rdep[j] / 0.035);
    }
    var rings = S.rings, nr = rings.length;
    for (j = 0; j < mh; j++) {
      var z = rz[j], dX = ms * z / f, X0 = (0.5 * ms - cx) * z / f, fz = rfz[j];
      var lost = 0, nc = 0;
      for (n = 0; n < NC; n++) {
        var c = SW[n];
        var att = Math.exp(-0.5 * ((c.kx * dX) * (c.kx * dX) + (c.kz * fz) * (c.kz * fz)));
        var ak = c.a * cl * c.k;
        lost += ak * ak * 0.5 * (1 - att * att);
        /* 遠くて見えない波（画素より細かい）は計算しない */
        if (ak * att < 6e-4) continue;
        AX[nc] = c.a * cl * c.kx * att; AZ[nc] = c.a * cl * c.kz * att;
        var ph = c.kx * X0 + c.kz * z - c.w * t + c.ph, dph = c.kx * dX;
        CC[nc] = Math.cos(ph); SS[nc] = Math.sin(ph); CD[nc] = Math.cos(dph); SD[nc] = Math.sin(dph);
        nc++;
      }
      var sigBase = S.sigFine * (0.55 + 0.45 * cl) + lost;
      var graze = rgz[j];
      var wr = rwr[j], wg = rwg[j], wb = rwb[j];
      /* この行にかかる波の輪 */
      var na = 0;
      for (n = 0; n < nr; n++) {
        var r = rings[n], ro = r.r + r.w * 2.5;
        if (Math.abs(z - r.Z) < ro && r.amp > 0.002) {
          var fa = Math.exp(-0.5 * (r.k * fz) * (r.k * fz) - 0.5 * (r.k * dX) * (r.k * dX));
          if (fa * r.amp * r.k > 0.002) { activeR[na] = r; aRamp[na] = r.amp * r.k * fa; na++; }
        }
      }
      var dz = (z - d.Z) / d.Rz, inDome = dA > 0.002 && Math.abs(dz) < 2.8;
      /* 盛り上がりの山：視線をたどって、山の前の面や頂上に当たる所を探す（山の向こうの海は隠れる） */
      var zA = d.Z - 2.2 * d.Rz, zLim = (d.Z + 2.2 * d.Rz) * h / Math.max(0.5, h - dA * 1.05);
      var march = dA > 0.08 && z > zA && z < zLim;
      if (march) inDome = true;
      for (i = 0; i < mw; i++, idx++) {
        var X = X0 + i * dX, sx = 0, sz = 0;
        for (n = 0; n < nc; n++) {
          var cc = CC[n], ss = SS[n];
          sx += AX[n] * cc; sz += AZ[n] * cc;
          CC[n] = cc * CD[n] - ss * SD[n]; SS[n] = ss * CD[n] + cc * SD[n];
        }
        var sig2 = sigBase, aer = 0;
        if (inDome) {
          var Xd = X, Zd = z, qx = (X - d.X) / d.Rx;
          if (march && qx > -2 && qx < 2) {
            var kxr = X / z, zB = Math.min(z, d.Z + 2.2 * d.Rz), zp = zA, hit = -1, st;
            for (st = 1; st <= 14; st++) {
              var zr = zA + (zB - zA) * st / 14, qa = (kxr * zr - d.X) / d.Rx, qb = (zr - d.Z) / d.Rz;
              if (h * (1 - zr / z) < dA * Math.exp(-qa * qa - qb * qb) || st === 14) { hit = zr; break; }
              zp = zr;
            }
            /* 2つに分けて、当たる所をしぼる */
            for (st = 0; st < 3; st++) {
              var zm = (zp + hit) * 0.5, qm = (kxr * zm - d.X) / d.Rx, qn = (zm - d.Z) / d.Rz;
              if (h * (1 - zm / z) < dA * Math.exp(-qm * qm - qn * qn)) hit = zm; else zp = zm;
            }
            Zd = hit; Xd = kxr * hit; qx = (Xd - d.X) / d.Rx;
          }
          var dzz = (Zd - d.Z) / d.Rz;
          if (qx > -2.8 && qx < 2.8 && dzz > -2.8 && dzz < 2.8) {
            var e = Math.exp(-qx * qx - dzz * dzz);
            sx -= 2 * dA * qx / d.Rx * e; sz -= 2 * dA * dzz / d.Rz * e;
            /* 盛り上がりの上はなめらか（小さな波が消える）で、泡で白っぽい青緑 */
            sig2 *= 1 - 0.7 * d.slick * e;
            aer = d.boil * e;
            for (n = 0; n < nb; n++) {
              var b = blobs[n], bx = Xd - b.X, bz = Zd - b.Z, R2 = b.R * b.R, q = (bx * bx + bz * bz * 3) / R2;
              if (q < 6) {
                var u = b.age / b.life, ea = b.a * Math.exp(-q) * (1 - u) * Math.min(1, b.age * 4);
                sx -= 2 * ea * bx / R2; sz -= 6 * ea * bz / R2; aer += ea * 0.9;
              }
            }
            if (aer > 1) aer = 1;
          }
        }
        for (n = 0; n < na; n++) {
          var rr = activeR[n], rx = X - rr.X;
          var ro2 = rr.r + rr.w * 2.5;
          if (rx > -ro2 && rx < ro2) {
            var rzz = z - rr.Z, rho = Math.sqrt(rx * rx + rzz * rzz) + 1e-4, dd = rho - rr.r;
            if (dd > -rr.w * 2.5 && dd < rr.w * 2.5) {
              var s = aRamp[n] * Math.cos(rr.k * dd) * Math.exp(-dd * dd / (rr.w * rr.w)) / rho;
              sx += s * rx; sz += s * rzz;
            }
          }
        }
        /* 法線 n = (-sx, 1, -sz)/len、目への向き e = (-X, h, -z)/dist */
        var len = Math.sqrt(sx * sx + 1 + sz * sz), il = 1 / len;
        var dist = Math.sqrt(X * X + h * h + z * z), id = 1 / dist;
        var ex = -X * id, ey = h * id, ez = -z * id;
        var cs = (sx * X + h + sz * z) * id * il;
        if (cs < 0.001) cs = 0.001;
        /* 反射した向き r = 2c n - e */
        var ry = 2 * cs * il - ey, rxx = -2 * cs * sx * il - ex, rzz2 = -2 * cs * sz * il - ez;
        /* 遠くは、こちらを向いた小さな面が多く見える → 少し高い空を映す */
        ry += graze * 1.1 * Math.sqrt(sig2);
        if (ry < 0) ry = 0;
        var ue = Math.sqrt(ry / EMAX) * (NE - 1); if (ue > NE - 1.001) ue = NE - 1.001;
        var ie = ue | 0, fe = ue - ie;
        var ta = rzz2 > 0.05 ? rxx / rzz2 : 0;
        var ua = (ta + AMAX) / (2 * AMAX) * (NA - 1); if (ua < 0) ua = 0; else if (ua > NA - 1.001) ua = NA - 1.001;
        var ia = ua | 0, fa2 = ua - ia;
        var o0 = (ie * NA + ia) * 3, o1 = o0 + NA * 3;
        /* 表を縦横なめらかに補間 */
        var a0r = lut[o0] + (lut[o0 + 3] - lut[o0]) * fa2, a0g = lut[o0 + 1] + (lut[o0 + 4] - lut[o0 + 1]) * fa2, a0b = lut[o0 + 2] + (lut[o0 + 5] - lut[o0 + 2]) * fa2;
        var a1r = lut[o1] + (lut[o1 + 3] - lut[o1]) * fa2, a1g = lut[o1 + 1] + (lut[o1 + 4] - lut[o1 + 1]) * fa2, a1b = lut[o1 + 2] + (lut[o1 + 5] - lut[o1 + 2]) * fa2;
        var kr = a0r + (a1r - a0r) * fe, kg = a0g + (a1g - a0g) * fe, kb = a0b + (a1b - a0b) * fe;
        var m1 = 1 - cs, m2 = m1 * m1, F = 0.02 + 0.98 * m2 * m2 * m1;
        F *= 1 - 0.12 * graze;
        var w_r = wr, w_g = wg, w_b = wb;
        if (aer > 0) { w_r += (aerR - w_r) * aer; w_g += (aerG - w_g) * aer; w_b += (aerB - w_b) * aer; F *= 1 - 0.3 * aer; }
        var R = F * kr + (1 - F) * w_r, G = F * kg + (1 - F) * w_g, B = F * kb + (1 - F) * w_b;
        /* 太陽の照り返し（面の傾きのばらつき sig2 で広がる） */
        var hx = Lx + ex, hy = Ly + ey, hz = Lz + ez;
        var hn = (-sx * hx + hy - sz * hz) * il;
        if (hn > 0) {
          var hl2 = hx * hx + hy * hy + hz * hz, c2 = hn * hn / hl2, t2 = (1 - c2) / c2;
          if (t2 < sig2 * 12) {
            var sp = sunK * Math.exp(-t2 / sig2) * Math.sqrt(0.0135 / sig2) * (0.25 + 0.75 * F);
            R += sp * sunR; G += sp * sunG; B += sp * sunB;
          }
        }
        R = R * 255 + 0.5; G = G * 255 + 0.5; B = B * 255 + 0.5;
        mbuf[idx] = 0xff000000 | ((B > 255 ? 255 : B) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R);
      }
    }
    mcx.putImageData(mimg, 0, 0);
  }

  /* ================= (2) 細かい波のタイル ================= */
  var TN = 256;
  var TILES = [
    { seed: 11, T: 15, dir: -0.15, spread: 0.85, lmin: 0.9, lmax: 7.5, n: 44, gain: 1.05, vel: [0.25, 1.25] },
    { seed: 29, T: 8.5, dir: 0.5, spread: 1.1, lmin: 0.35, lmax: 3.2, n: 40, gain: 0.95, vel: [-0.45, 0.8] }
  ];
  function makeTile(def) {
    var r = U.rng(def.seed), N = TN, data = new Float32Array(N * N);
    var cu = new Float32Array(N), su = new Float32Array(N), cv = new Float32Array(N), sv = new Float32Array(N);
    var used = {}, made = 0, tries = 0;
    while (made < def.n && tries < 2000) {
      tries++;
      var lam = Math.exp(U.lerp(Math.log(def.lmin), Math.log(def.lmax), Math.pow(r(), 0.8)));
      var th = def.dir + (r() * 2 - 1) * def.spread;
      /* 周期でつながるよう、波数を整数にそろえる（v はこちら向きが正） */
      var m = Math.round(def.T / lam * Math.sin(th)), nn = Math.round(def.T / lam * Math.cos(th));
      if (m === 0 && nn === 0) continue;
      var key = m + ',' + nn; if (used[key]) continue; used[key] = 1;
      var kk = Math.sqrt(m * m + nn * nn), ph = r() * U.TAU;
      /* 奥行き方向の傾き（こちらを向く面は暗く、向こうへ傾く面は空を映して明るい） */
      var amp = 0.032 * (nn / kk) * (0.7 + 0.6 * r());
      var a, b;
      for (a = 0; a < N; a++) {
        var pu = U.TAU * m * a / N + ph, pv = U.TAU * nn * a / N;
        cu[a] = Math.cos(pu); su[a] = Math.sin(pu); cv[a] = Math.cos(pv); sv[a] = Math.sin(pv);
      }
      for (b = 0; b < N; b++) {
        var cvb = cv[b] * amp, svb = sv[b] * amp, o = b * N;
        for (a = 0; a < N; a++) data[o + a] += cu[a] * cvb - su[a] * svb;
      }
      made++;
    }
    /* とがった波頭：明るい側を少し強める */
    for (i = 0; i < N * N; i++) {
      var v = data[i] * def.gain;
      data[i] = v > 0 ? v * (1 + v * 1.8) : v * 0.9;
    }
    return data;
  }
  /* 縦横べつべつの縮小（ちらつき防止のミップマップ） */
  function down(src, w, h, fx, fy) {
    var nw = w / fx, nh = h / fy, out = new Float32Array(nw * nh), x, y, a, b;
    for (y = 0; y < nh; y++) for (x = 0; x < nw; x++) {
      var s = 0;
      for (b = 0; b < fy; b++) for (a = 0; a < fx; a++) s += src[(y * fy + b) * w + x * fx + a];
      out[y * nw + x] = s / (fx * fy);
    }
    return out;
  }
  var tiles = [];
  function prepTiles() {
    for (var n = 0; n < TILES.length; n++) tiles.push({ def: TILES[n], data: makeTile(TILES[n]), mips: {} });
  }
  function getMip(tl, lu, lv) {
    var key = lu * 16 + lv, m = tl.mips[key];
    if (m) return m;
    var w = TN >> lu, h = TN >> lv;
    var d = down(tl.data, TN, TN, 1 << lu, 1 << lv);
    var cv = U.canvas(w, h), cx = cv.getContext('2d'), img = cx.createImageData(w, h), px = img.data;
    for (var k = 0; k < w * h; k++) {
      var L = 0.5 + d[k]; L = L < 0.04 ? 0.04 : L > 0.96 ? 0.96 : L;
      var v = (L * 255) | 0;
      px[k * 4] = v; px[k * 4 + 1] = v; px[k * 4 + 2] = v; px[k * 4 + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    m = tl.mips[key] = { cv: cv, w: w, h: h, pat: V.ctx.createPattern(cv, 'repeat') };
    return m;
  }

  /* 使う縮小版を先に作っておく（最初のフレームが重くならないように） */
  function prewarm() {
    if (!tiles.length) return;
    var f = cam.f, h = cam.h, dpr = V.dpr;
    for (var n = 0; n < tiles.length; n++) for (var k = 0; k < strips.length; k++) {
      var z = strips[k].z, sxp = f * tiles[n].def.T / (TN * z), syp = sxp * h / z, lu = 0, lv = 0, ax = sxp * dpr, ay = syp * dpr;
      while (ax < 0.7 && lu < 4) { ax *= 2; lu++; }
      while (ay < 0.7 && lv < 6) { ay *= 2; lv++; }
      getMip(tiles[n], lu, lv);
    }
  }
  /* 横帯：手前は帯をうすくして模様のずれが見えないように */
  var strips = [];
  var ZMAX = 2600;
  function buildStrips() {
    strips = [];
    var y = cam.H, f = cam.f, h = cam.h, yh = cam.yh;
    var cst = 2 * 4 * f * f * TILES[0].T * h / (cam.W * TN);
    while (y > yh + 1.5) {
      var z = f * h / (y - yh);
      if (z > ZMAX) break;
      var hs = U.clamp(cst / (z * z), 2, 10);
      if (z > 140) hs = U.clamp((y - yh) * 0.035, 1.5, 4);
      var y0 = Math.max(yh + 1, y - hs);
      var zc = f * h / ((y0 + y) * 0.5 - yh);
      strips.push({ y0: y0, y1: y, z: zc });
      y = y0;
    }
  }

  var scroll = [[0, 0], [0, 0]];
  S.detailA = 1;
  function drawDetail(ctx, dt) {
    var f = cam.f, h = cam.h, cx = cam.cx, dpr = V.dpr, W = cam.W;
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    for (var n = 0; n < tiles.length; n++) {
      var tl = tiles[n], T = tl.def.T, sc = scroll[n];
      /* 流れる速さ（m/s → テクセル/s） */
      sc[0] = (sc[0] + tl.def.vel[0] * dt * TN / T) % TN;
      sc[1] = (sc[1] + tl.def.vel[1] * dt * TN / T * (0.7 + 0.3 * S.calm)) % TN;
      var layerA = Math.min(1, S.detailA * (n === 0 ? 0.85 : 0.6) * (0.45 + 0.55 * Math.min(1.35, S.calm)));
      for (var k = 0; k < strips.length; k++) {
        var st = strips[k], z = st.z;
        var sxp = f * T / (TN * z), syp = sxp * h / z;
        var lu = 0, lv = 0, ax = sxp * dpr, ay = syp * dpr;
        while (ax < 0.7 && lu < 4) { ax *= 2; lu++; }
        while (ay < 0.7 && lv < 6) { ay *= 2; lv++; }
        var m = getMip(tl, lu, lv);
        var fade = z < 500 ? 1 : U.sstep(ZMAX, 500, z);
        ctx.globalAlpha = U.sat(layerA * fade);
        var yc = (st.y0 + st.y1) * 0.5;
        var vc = -(z / T) * TN + sc[1];
        var ox = cx - sc[0] * sxp, oy = yc - vc * syp;
        var px = sxp * (1 << lu), py = syp * (1 << lv);
        /* 大きな値で精度が落ちないよう、周期ぶんずらす */
        var perX = TN * sxp, perY = TN * syp;
        ox = ox - Math.floor(ox / perX) * perX; oy = oy - Math.floor((oy - st.y0) / perY) * perY;
        ctx.setTransform(px * dpr, 0, 0, py * dpr, ox * dpr, oy * dpr);
        ctx.fillStyle = m.pat;
        var u0 = (0 - ox) / px, u1 = (W - ox) / px, v0 = (st.y0 - oy) / py, v1 = (st.y1 - oy) / py;
        ctx.fillRect(u0, v0, u1 - u0, v1 - v0);
      }
    }
    ctx.restore();
  }

  /* ================= (3) きらめき ================= */
  var spk = [], spkSprite = null, spkTint = null, rnd = Math.random;
  function makeSparkle() {
    var c = U.canvas(32, 16), x = c.getContext('2d');
    var gr = x.createRadialGradient(16, 8, 0, 16, 8, 8);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.setTransform(2, 0, 0, 1, -16, 0); x.fillStyle = gr; x.fillRect(0, 0, 32, 16);
    spkSprite = c; spkTint = U.tinter(c);
  }
  S.sparkleRate = 1;
  function updateSparkles(dt) {
    var n;
    for (n = spk.length - 1; n >= 0; n--) { spk[n].age += dt; if (spk[n].age > spk[n].life) { spk[n] = spk[spk.length - 1]; spk.pop(); } }
    var f = cam.f, h = cam.h, cx = cam.cx, yh = cam.yh, H = cam.H;
    var ce = Math.cos(K.sunE), Lx = ce * Math.sin(K.sunA), Ly = Math.sin(K.sunE), Lz = ce * Math.cos(K.sunA);
    var sunX = cam.dirX(K.sunA);
    var sig2 = (S.sigFine * (0.55 + 0.45 * S.calm) + 0.0016 * S.calm) * 1.4;
    var yTop = yh + f * Math.tan(Math.max(0.0008, K.sunE * 0.25));
    if (yTop > H) return;
    var tries = Math.round(520 * Math.min(3, dt * 60) * S.sparkleRate);
    for (n = 0; n < tries && spk.length < 760; n++) {
      var y = yTop + (H - yTop) * Math.pow(rnd(), 1.4);
      var wx = (y - yh) * 0.9 + 6;
      var x = sunX + (rnd() * 2 - 1) * wx;
      var z = f * h / (y - yh), X = (x - cx) * z / f;
      var dist = Math.sqrt(X * X + h * h + z * z);
      var ex = -X / dist, ey = h / dist, ez = -z / dist;
      var hx = Lx + ex, hy = Ly + ey, hz = Lz + ez;
      var t2 = (hx * hx + hz * hz) / (hy * hy);
      var pr = Math.exp(-t2 / sig2);
      if (rnd() > pr * 0.9) continue;
      var sw = U.clamp(0.28 * f / z, 1.1, 8);
      spk.push({ x: x, y: y, w: sw * (1.6 + rnd()), h: Math.max(0.8, sw * Math.max(0.3, h / z) * 1.1), age: 0, life: 0.06 + rnd() * 0.2, a: 0.5 + 0.5 * rnd() });
    }
  }
  function drawSparkles(ctx) {
    if (!spk.length) return;
    var p = K.pal, col = U.mix3(p.sun, p.glow, 0.35);
    var img = spkTint(col);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var I = p.sunI;
    for (var n = 0; n < spk.length; n++) {
      var s = spk[n], u = s.age / s.life, a = Math.sin(Math.PI * u) * s.a * I;
      if (S.mask && S.mask(s.x, s.y)) continue;
      ctx.globalAlpha = a > 1 ? 1 : a;
      ctx.drawImage(img, s.x - s.w, s.y - s.h, s.w * 2, s.h * 2);
    }
    ctx.restore();
  }

  S.init = function () { prepTiles(); makeSparkle(); };

  /* 描く：大きな面 → 反射など（外から） → 細かい波 → きらめき */
  S.drawBase = function (ctx, t) {
    renderMacro(t);
    var ms = S.ms;
    ctx.drawImage(mcv, 0, 0, mw, mh, 0, cam.yh, mw * ms, mh * ms);
  };
  S.drawDetail = function (ctx, dt) { drawDetail(ctx, dt); };
  S.drawSparkles = function (ctx, dt) { updateSparkles(dt); drawSparkles(ctx); };

  /* 確認用：大きな面の計算時間 */
  S.stats = { strips: function () { return strips.length; } };
})(window);
