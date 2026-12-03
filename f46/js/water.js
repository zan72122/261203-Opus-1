/* 大型フェリーの出港 — 海面
   波の凹凸（傾き）から「明るい面／暗い面」の模様を作り、遠近に合わせて横帯ごとに貼る。
   遠いほど縦方向にならした模様（横に流れるすじ）を使うので、ちらつかない。 */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam, DEG = U.DEG, TAU = U.TAU;
  var WA = FE.water = { t: 0 };
  var NU = 512, NV = 256, NL = 10, S0 = 5.5, STEP = 1.62, TEXPX = 1.15, FREF = 1400;
  var lightA = [], darkA = [], tex = [], pats = [], texKey = [], ctxRef = null;
  var tintIx = 0;

  function genSlopes(seed) {
    var r = U.rng(seed), n = NU * NV, sv = new Float32Array(n), su = new Float32Array(n), env = new Float32Array(n);
    var comps = [], i, j, c;
    for (i = 0; i < 30; i++) {
      var lam = Math.pow(2, 3.0 + r() * 3.0);
      var ang = (r() - 0.5) * 1.5;
      var mx = Math.round(NU * Math.sin(ang) / lam), mz = Math.round(NV * Math.cos(ang) / lam);
      if (mx === 0 && mz === 0) mz = 1;
      comps.push({ mx: mx, mz: mz, a: (0.5 + r()) * 1, ph: r() * TAU, lam: lam });
    }
    /* うねり（荒いところ・なめらかなところのむら） */
    var lows = [];
    for (i = 0; i < 5; i++) lows.push({ mx: Math.round((r() - 0.5) * 6), mz: 1 + Math.round(r() * 2), ph: r() * TAU });
    var sa = new Float32Array(NU), ca = new Float32Array(NU), sb = new Float32Array(NV), cb = new Float32Array(NV);
    for (c = 0; c < comps.length; c++) {
      var cp = comps[c], kv = cp.a * TAU * cp.mz / NV * cp.lam / TAU, ku = cp.a * TAU * cp.mx / NU * cp.lam / TAU;
      for (i = 0; i < NU; i++) { var aa = TAU * cp.mx * i / NU + cp.ph; sa[i] = Math.sin(aa); ca[i] = Math.cos(aa); }
      for (j = 0; j < NV; j++) { var bb = TAU * cp.mz * j / NV; sb[j] = Math.sin(bb); cb[j] = Math.cos(bb); }
      for (j = 0; j < NV; j++) {
        var row = j * NU, sbj = sb[j], cbj = cb[j];
        for (i = 0; i < NU; i++) {
          var s = sa[i] * cbj + ca[i] * sbj;
          sv[row + i] -= kv * s; su[row + i] -= ku * s;
        }
      }
    }
    for (j = 0; j < NV; j++) for (i = 0; i < NU; i++) {
      var e = 0;
      for (c = 0; c < lows.length; c++) e += Math.sin(TAU * (lows[c].mx * i / NU + lows[c].mz * j / NV) + lows[c].ph);
      env[j * NU + i] = 0.62 + 0.38 * Math.tanh(e * 0.6);
    }
    /* 大きさをそろえる */
    var m = 0;
    for (i = 0; i < n; i++) m += sv[i] * sv[i];
    m = Math.sqrt(m / n);
    for (i = 0; i < n; i++) { sv[i] = sv[i] / m * env[i]; su[i] = su[i] / m * env[i]; }
    return { sv: sv, su: su };
  }

  /* 縦（奥行き）方向にならす（つながるように端は回りこむ） */
  function blurV(src, r) {
    if (r < 1) return src;
    var out = new Float32Array(src.length), w = 2 * r + 1;
    for (var i = 0; i < NU; i++) {
      var acc = 0, j;
      for (j = -r; j <= r; j++) acc += src[((j + NV) % NV) * NU + i];
      for (j = 0; j < NV; j++) {
        out[j * NU + i] = acc / w;
        acc += src[((j + r + 1) % NV) * NU + i] - src[((j - r + NV) % NV) * NU + i];
      }
    }
    return out;
  }
  function blurU(src, r) {
    if (r < 1) return src;
    var out = new Float32Array(src.length), w = 2 * r + 1;
    for (var j = 0; j < NV; j++) {
      var row = j * NU, acc = 0, i;
      for (i = -r; i <= r; i++) acc += src[row + ((i + NU) % NU)];
      for (i = 0; i < NU; i++) {
        out[row + i] = acc / w;
        acc += src[row + ((i + r + 1) % NU)] - src[row + ((i - r + NU) % NU)];
      }
    }
    return out;
  }

  WA.init = function () {
    var base = genSlopes(4601);
    for (var k = 0; k < NL; k++) {
      var Sk = S0 * Math.pow(STEP, k), zk = Sk * FREF / (TEXPX * NU);
      var rv = Math.round(zk / (2.6 * FE.EYE)), ru = k > 6 ? 1 : 0;
      var s = blurU(blurV(base.sv, Math.min(rv, 90)), ru), su = blurV(base.su, Math.min(rv, 90));
      /* ならすほど、ならした後の強さを持ち上げる（遠くでもすじは見える） */
      var gain = 1 + Math.min(2.2, Math.sqrt(rv) * 0.42), n = NU * NV;
      var la = new Uint8ClampedArray(n), da = new Uint8ClampedArray(n);
      for (var i = 0; i < n; i++) {
        var v = (s[i] + 0.3 * su[i]) * gain;
        /* 手前を向いた面＝高い空（濃い青）が映る暗いすじ、向こうを向いた急な面＝明るいきらめき */
        var D = v - 0.25, L = -v - 0.75;
        la[i] = L > 0 ? Math.min(255, Math.pow(L * 0.8, 1.1) * 255) : 0;
        da[i] = D > 0 ? Math.min(235, Math.pow(D * 0.62, 0.95) * 255) : 0;
      }
      lightA.push(la); darkA.push(da);
      tex.push(U.canvas(NU, NV)); pats.push(null); texKey.push('');
    }
  };

  /* 模様に色をつける（明るい面＝空の映り、暗い面＝深い水の色） */
  var IMG = null;
  function tint(k, lc, dc) {
    var key = (lc[0] | 0) + ',' + (lc[1] | 0) + ',' + (lc[2] | 0) + '/' + (dc[0] | 0) + ',' + (dc[1] | 0) + ',' + (dc[2] | 0);
    if (texKey[k] === key) return false;
    var c = tex[k], x = c.getContext('2d');
    if (!IMG) IMG = x.createImageData(NU, NV);
    var d = IMG.data, la = lightA[k], da = darkA[k], n = NU * NV;
    var lr = lc[0], lg = lc[1], lb = lc[2], dr = dc[0], dg = dc[1], db = dc[2];
    for (var i = 0, p = 0; i < n; i++, p += 4) {
      var a = la[i];
      if (a > 0) { d[p] = lr; d[p + 1] = lg; d[p + 2] = lb; d[p + 3] = a; }
      else { d[p] = dr; d[p + 1] = dg; d[p + 2] = db; d[p + 3] = da[i]; }
    }
    x.putImageData(IMG, 0, 0);
    texKey[k] = key; pats[k] = null;
    return true;
  }

  var LC = [0, 0, 0], DC = [0, 0, 0], TMP = [0, 0, 0];
  WA.update = function (dt) {
    WA.t += dt;
    var env = FE.sky.env;
    /* 明るい面の色：地平線近くの空 ＋ 少し白 */
    FE.sky.colAt(9, TMP); U.mix(TMP, [255, 255, 255], 0.18 * (1 - env.dusk), LC);
    U.mix(env.water, [0, 6, 14], 0.45, DC);
    LC[0] = Math.round(LC[0] / 4) * 4; LC[1] = Math.round(LC[1] / 4) * 4; LC[2] = Math.round(LC[2] / 4) * 4;
    DC[0] = Math.round(DC[0] / 3) * 3; DC[1] = Math.round(DC[1] / 3) * 3; DC[2] = Math.round(DC[2] / 3) * 3;
    /* 1フレームに1枚まで塗りなおす */
    for (var j = 0; j < NL; j++) {
      var k = (tintIx + j) % NL;
      if (tint(k, LC, DC)) { tintIx = (k + 1) % NL; break; }
    }
  };
  WA.forceTint = function () { for (var k = 0; k < NL; k++) tint(k, LC, DC); };

  /* 見る角度で、空がどれだけ映るか（フレネル） */
  function fres(sinA) { var m = 1 - sinA; return 0.02 + 0.98 * m * m * m * m * m; }

  var R = {}, C1 = [0, 0, 0], C2 = [0, 0, 0];
  /* 下地：遠くは空の色、近くは水の色 */
  WA.drawBase = function (ctx) {
    var env = FE.sky.env, hy = cam.horizonY(), H = V.H, W = V.W;
    if (hy >= H) return;
    var gr = ctx.createLinearGradient(0, Math.max(hy, -1), 0, H);
    var y0 = Math.max(hy, 0);
    for (var i = 0; i <= 10; i++) {
      var t = i / 10, y = hy + (H - hy) * Math.pow(t, 1.6);
      if (y < y0) continue;
      var r = cam.rowToWater(Math.max(y, hy + 0.3), R);
      var v = r ? r.v : 1e5, sa = FE.EYE / Math.sqrt(v * v + FE.EYE * FE.EYE);
      var f = fres(sa) * 0.78;
      FE.sky.colAt(4 + 10 * U.smooth(0.6, 1.0, env.S) + Math.asin(sa) / DEG * 2.2, C1);
      U.mix(C1, env.water, 0.18 + 0.2 * U.smooth(0.7, 1.1, env.S), C1);
      U.mix(env.water, C1, f, C2);
      gr.addColorStop(U.clamp((y - hy) / (H - hy), 0, 1), U.rgb(C2));
    }
    ctx.fillStyle = gr;
    ctx.fillRect(0, Math.floor(hy), W, H - Math.floor(hy));
    /* 太陽のほうの海はあたたかく光る */
    var warm = U.smooth(0.6, 0.95, env.S) * (1 - 0.7 * env.dusk);
    if (warm > 0.01) {
      var P = {};
      cam.projDir(env.sunAz, 0, P);
      if (P.z > 0) {
        var rad = cam.F * Math.tan(30 * DEG);
        ctx.save();
        ctx.beginPath(); ctx.rect(0, hy, W, H - hy); ctx.clip();
        ctx.translate(P.x, hy); ctx.scale(1, 0.55);
        ctx.globalAlpha = 0.55 * warm;
        ctx.drawImage(FE.spr.glows.warm, -rad, -rad, rad * 2, rad * 2);
        ctx.restore();
      }
    }
  };

  /* 波の模様（2層） */
  var LAY = [
    { sc: 1, vu: 0.35, vv: -0.55, ou: 0, ov: 0, a: 1 },
    { sc: 1.47, vu: -0.42, vv: -0.8, ou: 173.3, ov: 91.7, a: 0.75 }
  ];
  var yaw0 = null;
  WA.drawRipples = function (ctx) {
    var hy = cam.horizonY(), H = V.H, W = V.W, d = V.dpr;
    if (hy >= H) return;
    if (yaw0 === null) yaw0 = cam.yaw;
    var dyaw = cam.yaw - yaw0, t = WA.t, F = cam.F;
    var y = Math.max(0, Math.ceil((hy + 0.6) * d)), yEnd = Math.ceil(H * d), hyd = hy * d;
    ctx.save();
    while (y < yEnd) {
      var dd = y - hyd, step = Math.max(1, Math.min(22, Math.round(dd * 0.034)));
      if (dd < 40) step = Math.max(step, 2);
      var y1 = Math.min(yEnd, y + step), yc = (y + y1) * 0.5 / d;
      var r = cam.rowToWater(yc, R);
      if (!r) { y = y1; continue; }
      var ra = cam.rowToWater(y / d, {}), rb = cam.rowToWater(y1 / d, {});
      var va = ra ? ra.v : r.v * 3, vb = rb ? rb.v : r.v;
      var z2 = r.z2, v = r.v;
      /* 近いほど濃く、遠いほど淡く */
      var con = 0.95 - 0.55 * U.smooth(30, 900, v) - 0.25 * U.smooth(900, 6000, v);
      for (var li = 0; li < 2; li++) {
        var L = LAY[li];
        var need = TEXPX * NU * z2 / F / L.sc;
        var k = Math.round(Math.log(need / S0) / Math.log(STEP));
        k = k < 0 ? 0 : k >= NL ? NL - 1 : k;
        var Sk = S0 * Math.pow(STEP, k) * L.sc, tau = Sk / NU;
        var pat = pats[k];
        if (!pat) pat = pats[k] = ctx.createPattern(tex[k], 'repeat');
        /* u：画面の左端の位置（カメラの向きの横）、v：奥行き */
        var u0 = (0 - cam.ox) * z2 / F + v * dyaw + L.vu * t + L.ou;
        var vv = va + L.vv * t * (k < 3 ? 1 : 0.6) + L.ov;
        var sxp = W * d / (W * z2 / F / tau);     /* 1テクセルが何デバイスpx（横） */
        var syp = (y1 - y) / Math.max(1e-3, (va - vb) / tau);  /* 縦 */
        if (syp < (y1 - y) / (NV - 1)) syp = (y1 - y) / (NV - 1);
        var tu0 = u0 / tau, tv0 = -vv / tau;
        ctx.setTransform(sxp, 0, 0, syp, -tu0 * sxp, y - tv0 * syp);
        ctx.globalAlpha = con * L.a;
        ctx.fillStyle = pat;
        ctx.fillRect(tu0, tv0, W * d / sxp, (y1 - y) / syp);
      }
      y = y1;
    }
    ctx.restore();
  };

  /* 夕日の光の道：太陽の下に、きらきら光る横長の点がたくさん */
  var GP = {};
  WA.drawGlitter = function (ctx) {
    var env = FE.sky.env, S = env.S;
    var k = U.smooth(0.55, 0.9, S) * (1 - U.smooth(1.06, 1.16, S));
    if (k < 0.01) return;
    cam.projDir(env.sunAz, 0, GP);
    if (GP.z <= 0) return;
    var hy = cam.horizonY(), H = V.H, cx = GP.x;
    var colw = cam.F * Math.tan(3.2 * DEG);
    if (cx + colw * 3 < 0 || cx - colw * 3 > V.W) return;
    var hot = [255, U.lerp(236, 170, U.smooth(0.85, 1.05, S)), U.lerp(200, 90, U.smooth(0.85, 1.05, S))];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    /* やわらかい光の柱 */
    var soft = FE.spr.soft;
    var bands = 6;
    for (var b = 0; b < bands; b++) {
      var y0 = hy + (H - hy) * Math.pow(b / bands, 1.6), y1 = hy + (H - hy) * Math.pow((b + 1) / bands, 1.6);
      var near0 = (y0 - hy) / (H - hy), ww = colw * (0.9 + 2.2 * near0);
      ctx.globalAlpha = k * (0.5 - 0.42 * Math.sqrt(near0));
      ctx.drawImage(soft, 0, 40, 128, 48, cx - ww, y0, ww * 2, y1 - y0 + 1);
    }
    ctx.globalAlpha = 1;
    /* きらめき（0.12秒ごとに並びが変わる） */
    var seed = Math.floor(WA.t * 8), r = U.rng(seed * 7919 + 13);
    ctx.fillStyle = U.rgb(hot);
    ctx.beginPath();
    var n = 220;
    for (var i = 0; i < n; i++) {
      var v = Math.pow(r(), 2.2);            /* 地平線の近くに多く */
      var y = hy + 1 + v * (H - hy);
      var spread = colw * (0.35 + 1.1 * v) * (r() + r() + r() - 1.5) * 1.3;
      var x = cx + spread;
      var near = (y - hy) / (H - hy);
      var w = 1.5 + near * 9 * r(), hh = 0.7 + near * 1.6;
      ctx.rect(x - w / 2, y, w, hh);
    }
    ctx.globalAlpha = 0.85 * k;
    ctx.fill();
    ctx.restore();
  };

  WA.debugLevels = function () { return { NL: NL, S0: S0, STEP: STEP }; };
})(window);
