/* 新幹線 — 空・時間帯の色・太陽・雲・遠くの山と町（パノラマ） */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, D = U.DEG;
  var S = SK.sky = {};

  /* ---------- 時間帯（tod）：0 昼すぎ → 1 日の入り → 1.5 たそがれ → 1.9 夜 ---------- */
  var KZ = [[0, [72, 124, 196]], [0.55, [78, 118, 186]], [0.85, [80, 104, 168]], [1.0, [70, 82, 146]], [1.25, [46, 52, 108]], [1.5, [26, 32, 76]], [1.9, [10, 16, 40]]];
  var KM = [[0, [128, 168, 214]], [0.55, [140, 170, 208]], [0.85, [168, 162, 186]], [1.0, [176, 136, 150]], [1.25, [120, 92, 128]], [1.5, [62, 58, 104]], [1.9, [22, 30, 62]]];
  var KH = [[0, [206, 220, 232]], [0.55, [226, 220, 208]], [0.85, [246, 196, 142]], [1.0, [252, 160, 96]], [1.25, [216, 114, 92]], [1.5, [126, 86, 110]], [1.9, [40, 44, 76]]];
  var KSUN = [[0, [255, 246, 228]], [0.55, [255, 232, 196]], [0.85, [255, 196, 128]], [1.0, [255, 140, 64]], [1.2, [240, 96, 60]], [1.5, [160, 70, 80]], [1.9, [40, 40, 70]]];
  var KSI = [[0, 1.0], [0.55, 0.95], [0.85, 0.75], [1.0, 0.45], [1.08, 0.12], [1.2, 0], [2, 0]];
  var KAMB = [[0, [150, 166, 190]], [0.55, [152, 160, 180]], [0.85, [150, 140, 150]], [1.0, [128, 110, 128]], [1.25, [86, 76, 104]], [1.5, [52, 52, 84]], [1.9, [22, 26, 48]]];
  var KEL = [[0, 24], [0.55, 14], [0.85, 6], [1.0, 1.2], [1.15, -2.5], [1.5, -7], [1.9, -12]];

  var P = S.pal = {};
  S.setTod = function (t) {
    P.tod = t;
    P.zen = U.keyc(KZ, t); P.mid = U.keyc(KM, t); P.hor = U.keyc(KH, t);
    P.sun = U.keyc(KSUN, t); P.sunI = U.keyv(KSI, t);
    P.amb = U.keyc(KAMB, t);
    P.sunEl = U.keyv(KEL, t) * D;
    P.sunAz = (-30 - 8 * U.sat(t / 1.5)) * D;
    var ce = Math.cos(P.sunEl);
    P.L = [Math.sin(P.sunAz) * ce, Math.sin(P.sunEl), Math.cos(P.sunAz) * ce];
    /* 灯り（ホームの照明・窓）の強さ */
    P.lights = U.sstep(0.55, 1.15, t);
    /* かすみの色（地平線の空） */
    P.haze = U.mix(P.hor, P.mid, 0.25);
    P.night = U.sstep(1.1, 1.8, t);
    return P;
  };

  /* 面の明るさ：法線 n（世界）、日なた sh（0..1）、地面からの照り返し */
  S.light = function (alb, nx, ny, nz, sh, out, lk) {
    var p = P, d = nx * p.L[0] + ny * p.L[1] + nz * p.L[2];
    if (d < 0) d = 0;
    var sk = ny >= 0 ? 0.8 + 0.2 * ny : 0.8 - 0.25 * ny * ny, k = p.sunI * d * (sh === undefined ? 1 : sh) * 1.05;
    /* 下向きの面は、日の当たった床からの照り返し */
    var b = ny < 0 ? -ny * 0.26 * p.sunI : 0.17 * p.sunI * (1 - ny);
    out = out || [0, 0, 0];
    var l = lk ? lk * p.lights * (ny < -0.5 ? 0.8 : 1) : 0;
    out[0] = alb[0] * (p.amb[0] * sk + p.sun[0] * (k + b) + 255 * l) / 255;
    out[1] = alb[1] * (p.amb[1] * sk + p.sun[1] * (k + b) + 246 * l) / 255;
    out[2] = alb[2] * (p.amb[2] * sk + p.sun[2] * (k + b) + 228 * l) / 255;
    return out;
  };
  /* 遠さによるかすみ（d メートル） */
  S.fog = function (c, d, out) {
    var f = 1 - Math.exp(-d / 2600);
    f = f * (0.82 + 0.18 * P.night);
    out = out || [0, 0, 0];
    out[0] = c[0] + (P.haze[0] - c[0]) * f; out[1] = c[1] + (P.haze[1] - c[1]) * f; out[2] = c[2] + (P.haze[2] - c[2]) * f;
    return out;
  };

  /* ---------- 空のグラデーション ---------- */
  var tmpP = { x: 0, y: 0, d: 0 };
  function elY(e) {
    /* 見ている向きでの仰角 e の画面の高さ */
    var r = cam.projAzEl(cam.yaw, e, tmpP);
    return r ? r.y : (e > 0 ? -1e5 : 1e5);
  }
  S.drawSky = function (ctx, W, H) {
    var p = P;
    var y0 = elY(0), y5 = elY(6 * D), y20 = elY(22 * D), y60 = elY(60 * D);
    var top = Math.min(0, y60), bot = Math.max(H, y0 + 10);
    var gr = ctx.createLinearGradient(0, top, 0, y0);
    function st(y, c) { var u = (y - top) / Math.max(1, y0 - top); gr.addColorStop(U.clamp(u, 0, 1), U.rgb(c)); }
    st(top, p.zen);
    if (y60 > top) st(y60, U.mix(p.zen, p.mid, 0.25));
    st(y20, U.mix(p.mid, p.zen, 0.1));
    st(y5, U.mix(p.hor, p.mid, 0.45));
    st(y0, p.hor);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Math.max(0, y0) + 1);
    if (y0 < H) { ctx.fillStyle = U.rgb(U.mix(p.hor, p.amb, 0.3)); ctx.fillRect(0, y0, W, bot - y0); }

    /* 太陽のまわりの光と、地平線にそった夕焼けの帯 */
    var sp = cam.projAzEl(p.sunAz, Math.max(p.sunEl, -4 * D), { x: 0, y: 0, d: 0 });
    var warm = U.sstep(0.5, 1.0, p.tod) * (1 - U.sstep(1.35, 1.8, p.tod));
    if (sp) {
      var R = cam.f * (0.9 + 0.6 * warm);
      var gg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, R);
      var sc = p.sun, a0 = 0.55 * Math.max(p.sunI, warm * 0.8) + 0.1;
      gg.addColorStop(0, U.rgb(U.mix(sc, [255, 255, 255], 0.3), a0));
      gg.addColorStop(0.08, U.rgb(sc, a0 * 0.55));
      gg.addColorStop(0.3, U.rgb(sc, a0 * 0.18));
      gg.addColorStop(1, U.rgb(sc, 0));
      ctx.fillStyle = gg; ctx.fillRect(sp.x - R, sp.y - R, R * 2, R * 2);
    }
    if (warm > 0.01) {
      var hp = cam.projAzEl(p.sunAz, 0, { x: 0, y: 0, d: 0 });
      if (hp) {
        ctx.save();
        ctx.translate(hp.x, y0); ctx.scale(3.2, 1);
        var Rb = cam.f * 0.55;
        var gb = ctx.createRadialGradient(0, 0, 0, 0, 0, Rb);
        gb.addColorStop(0, U.rgb([255, 150, 80], 0.45 * warm));
        gb.addColorStop(0.5, U.rgb([250, 120, 90], 0.18 * warm));
        gb.addColorStop(1, U.rgb([240, 110, 100], 0));
        ctx.fillStyle = gb; ctx.fillRect(-Rb, -Rb, Rb * 2, Rb * 2);
        ctx.restore();
      }
    }
    /* 太陽 */
    if (sp && p.sunEl > -1.5 * D) {
      var rs = cam.f * 0.0048 * (1 + 0.25 * warm);
      ctx.fillStyle = U.rgb(U.mix(p.sun, [255, 255, 240], 0.55));
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, rs, rs * (1 - 0.12 * warm), 0, 0, U.TAU); ctx.fill();
    }
    /* 星（夜だけ） */
    if (p.night > 0.05) {
      var r = U.rng(99);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.7 * p.night).toFixed(3) + ')';
      for (var i = 0; i < 90; i++) {
        var az = r() * U.TAU - Math.PI, el = (4 + r() * 70) * D, q = cam.projAzEl(az, el, tmpP);
        var sz = 0.6 + r() * 1.1;
        if (q && q.x > 0 && q.x < W && q.y > 0 && q.y < y0 - 8) ctx.fillRect(q.x, q.y, sz, sz);
      }
    }
  };

  /* ---------- 雲（低い層雲・高積雲。時間帯で色が変わる） ---------- */
  var clouds = [];
  S.bakeClouds = function () {
    var r = U.rng(9191);
    var defs = [
      [-48, 13, 22, 0.5], [-20, 8.5, 26, 0.4], [-2, 15, 18, 0.45], [18, 9.5, 24, 0.38], [-75, 7, 20, 0.35],
      [-115, 10, 26, 0.45], [-150, 14, 22, 0.4], [-178, 8, 28, 0.36], [40, 18, 16, 0.5], [-34, 26, 20, 0.5], [70, 9, 22, 0.4]
    ];
    for (var i = 0; i < defs.length; i++) {
      var w = 220, h = 84, n = w * h;
      var dens = new Float32Array(n), top = new Float32Array(n);
      var sx = r() * 50, sy = r() * 50, flat = defs[i][3];
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var u = (x / w - 0.5) * 2, v = (y / h - 0.55) * 2;
        var env = 1 - (u * u + (v < 0 ? v * v * 0.8 : v * v * 2.4));
        var f = U.fbm(sx + x * 0.035, sy + y * 0.07 / flat * 0.45, 5);
        var dd = env * 0.9 + (f - 0.5) * 1.6 - 0.25;
        dens[y * w + x] = dd;
      }
      for (var y2 = 0; y2 < h; y2++) for (var x2 = 0; x2 < w; x2++) {
        var k = y2 * w + x2, a = dens[k], b2 = y2 + 4 < h ? dens[k + 4 * w] : -1, c2 = y2 - 4 >= 0 ? dens[k - 4 * w] : -1;
        top[k] = U.sat(0.5 + (a - b2) * 1.6 - (a - c2) * 0.6);
      }
      var cv = U.makeCanvas(w, h);
      clouds.push({ az: defs[i][0] * D, el: defs[i][1] * D, wd: defs[i][2] * D, w: w, h: h, dens: dens, top: top, cv: cv, img: cv.getContext('2d').createImageData(w, h) });
    }
    S.recolorClouds();
  };
  S.recolorClouds = function () {
    var p = P;
    var warm = U.sstep(0.55, 1.0, p.tod), post = U.sstep(1.0, 1.35, p.tod), night = p.night;
    /* 日なた側の色・日かげ側の色 */
    var lit = U.mix(U.mix([255, 255, 252], U.mix(p.sun, [255, 230, 200], 0.25), warm), [236, 120, 120], post * 0.8);
    lit = U.mix(lit, U.mix(p.mid, p.zen, 0.3), night * 0.85);
    var shd = U.mix(U.mix([168, 178, 196], [150, 120, 140], warm), U.mix(p.mid, p.zen, 0.5), post * 0.6 + night * 0.3);
    var under = warm * 0.75;   /* 夕方は下から照らされる */
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i], d = c.img.data, n = c.w * c.h;
      var hz = U.sat((c.el / D - 5) / 10);
      for (var k = 0; k < n; k++) {
        var a = c.dens[k];
        if (a <= 0) { d[k * 4 + 3] = 0; continue; }
        var L = c.top[k] * (1 - under) + (1 - c.top[k]) * under;
        L = L * 0.75 + 0.25 * U.sat(1 - a * 2.2);
        d[k * 4] = shd[0] + (lit[0] - shd[0]) * L; d[k * 4 + 1] = shd[1] + (lit[1] - shd[1]) * L; d[k * 4 + 2] = shd[2] + (lit[2] - shd[2]) * L;
        d[k * 4 + 3] = 255 * U.sat(a * 2.4) * (0.55 + 0.4 * hz);
      }
      c.cv.getContext('2d').putImageData(c.img, 0, 0);
    }
  };
  S.drawClouds = function (ctx, W) {
    var pc = { x: 0, y: 0, d: 0 };
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      var da = Math.abs(((c.az - cam.yaw + Math.PI) % U.TAU + U.TAU) % U.TAU - Math.PI);
      if (da > 1.4) continue;
      var q = cam.projAzEl(c.az, c.el, pc); if (!q) continue;
      var ww = cam.f * c.wd / Math.max(0.3, Math.cos(da)), hh = ww * c.h / c.w;
      if (q.x + ww < 0 || q.x - ww > W) continue;
      ctx.drawImage(c.cv, q.x - ww * 0.5, q.y - hh * 0.55, ww, hh);
    }
  };

  /* ---------- パノラマ（遠くの山と町）。方位 360° × 仰角 -3.6°〜+7.4° ---------- */
  var PW = 6144, PH = 196, TW = 1024, NT = PW / TW;
  var T_TOP = Math.tan(7.4 * D), T_BOT = Math.tan(-3.6 * D);
  var EYE_G = 12.6; /* 地面からの目の高さ（高架） */
  var tiles = [], base = null, fogd = null, alpha = null, img = [];
  function vOf(e) { return (T_TOP - Math.tan(e)) / (T_TOP - T_BOT) * PH; }
  function uOf(az) { var a = az / U.TAU + 0.5; a -= Math.floor(a); return a * PW; }

  S.bakePanorama = function () {
    var cv = U.makeCanvas(PW, PH), cf = U.makeCanvas(PW, PH);
    var c = cv.getContext('2d'), f = cf.getContext('2d');
    c.clearRect(0, 0, PW, PH); f.fillStyle = '#000'; f.fillRect(0, 0, PW, PH);
    var r = U.rng(4242);
    var i, u;

    /* 山の稜線：方位ごとの高さ（度） */
    function ridge(seed, az, amp, base, rough) {
      var x = (az / U.TAU + 0.5) * 360;
      var h = U.fbm(x * rough + seed * 31.7, seed * 3.1, 5);
      return base + amp * h;
    }
    /* 正面（+z 方向）と後ろに高い山並み */
    function env(az, c0, w) { var d = Math.abs(((az - c0 + Math.PI) % U.TAU + U.TAU) % U.TAU - Math.PI); return Math.exp(-(d * d) / (w * w)); }
    var layers = [
      { seed: 1, fog: 180, col: [92, 112, 136], fn: function (az) { return (Math.max(0, ridge(1, az, 9.0, -2.2, 0.03)) * (0.3 + 0.75 * env(az, -0.2, 0.75) + 0.45 * env(az, 2.9, 0.6)) + 0.5) * (1 - 0.55 * env(az, -0.26, 0.32)); } },
      { seed: 2, fog: 150, col: [80, 100, 108], fn: function (az) { return (Math.max(0, ridge(2, az, 5.0, -1.2, 0.055)) * (0.35 + 0.6 * env(az, 0.4, 0.8) + 0.4 * env(az, -2.6, 0.7)) + 0.3) * (1 - 0.4 * env(az, -0.26, 0.25)); } },
      { seed: 3, fog: 90, col: [58, 80, 64], fn: function (az) { return Math.max(0, ridge(3, az, 2.6, -0.6, 0.1)) * (0.45 + 0.5 * env(az, -0.7, 0.9)) + 0.1; } }
    ];
    /* いちばん遠くに、雪をかぶった大きな山（すそ野の長い円すい形） */
    var PK = -0.26, HW = 0.3;
    (function () {
      var HT = 6.7, prof = new Float32Array(PW + 1), u0 = Math.floor(uOf(PK - HW * 1.6)), u1 = Math.ceil(uOf(PK + HW * 1.6)), uu;
      function hOf(az) {
        var dd = Math.abs(az - PK) / HW, h;
        if (dd > 1.6) return -1;
        h = HT * Math.pow(Math.max(0, 1 - dd / 1.6), 2.1);
        if (dd < 0.06) h = HT * Math.pow(1 - 0.06 / 1.6, 2.1) - 0.05 * (1 - dd / 0.06);   /* 平らな頂上と小さなくぼみ */
        return h + 0.08 * (U.n1(az * 300, 7) - 0.5);
      }
      c.beginPath(); f.beginPath(); c.moveTo(u0, PH); f.moveTo(u0, PH);
      for (uu = u0; uu <= u1; uu++) { var e0 = hOf((uu / PW - 0.5) * U.TAU); prof[uu] = e0 < 0 ? PH : vOf(e0 * D); c.lineTo(uu, prof[uu]); f.lineTo(uu, prof[uu]); }
      c.lineTo(u1, PH); f.lineTo(u1, PH); c.closePath(); f.closePath();
      c.fillStyle = 'rgb(66,84,122)'; c.fill(); f.fillStyle = 'rgb(140,140,140)'; f.fill();
      c.save(); c.clip(); f.save(); f.clip();
      /* 雪：頂上から、細い筋になって下へのびる */
      var snowE = HT * 0.7;
      c.fillStyle = 'rgb(246,248,252)'; f.fillStyle = 'rgb(70,70,70)';
      for (uu = u0; uu <= u1; uu++) {
        var az1 = (uu / PW - 0.5) * U.TAU, e1 = hOf(az1);
        if (e1 < snowE - 0.3) continue;
        var finger = Math.pow(U.n1(az1 * 150, 3), 2.6) * 1.5 + Math.pow(U.n1(az1 * 420, 5), 2) * 0.5;
        var lo = snowE + 0.25 - finger;
        var y0 = prof[uu], y1 = vOf(lo * D);
        if (y1 > y0) { c.fillRect(uu, y0, 1.2, y1 - y0); f.fillRect(uu, y0, 1.2, y1 - y0); }
      }
      /* 日の当たらない側（右）の山肌を少しずつ暗く */
      var su = uOf(PK), gs = c.createLinearGradient(su - 8, 0, su + 90, 0);
      gs.addColorStop(0, 'rgba(30,40,70,0)'); gs.addColorStop(1, 'rgba(30,40,70,0.24)');
      c.fillStyle = gs; c.fillRect(su - 8, 0, u1 - su + 8, PH);
      c.restore(); f.restore();
    })();
    for (var L = 0; L < layers.length; L++) {
      var ly = layers[L];
      c.beginPath(); f.beginPath();
      c.moveTo(0, PH); f.moveTo(0, PH);
      var prof = new Float32Array(PW + 1);
      for (u = 0; u <= PW; u += 2) {
        var az = (u / PW - 0.5) * U.TAU, e = ly.fn(az) * D;
        prof[u] = vOf(e); if (u > 0) prof[u - 1] = (prof[u] + prof[u - 2]) * 0.5;
        c.lineTo(u, prof[u]); f.lineTo(u, prof[u]);
      }
      c.lineTo(PW, PH); f.lineTo(PW, PH); c.closePath(); f.closePath();
      /* 山肌：上ほど少し明るく、下はかすむ */
      var gy = c.createLinearGradient(0, vOf(5 * D), 0, vOf(0));
      gy.addColorStop(0, U.rgb(U.mul(ly.col, 1.08)));
      gy.addColorStop(1, U.rgb(U.mul(ly.col, 0.92)));
      c.fillStyle = gy; c.fill();
      f.fillStyle = 'rgb(' + ly.fog + ',' + ly.fog + ',' + ly.fog + ')'; f.fill();
      /* 尾根と谷のすじ（ななめの影） */
      c.save(); c.clip();
      for (i = 0; i < PW / (L === 2 ? 3 : 5); i++) {
        u = r() * PW;
        var top = prof[u | 0] || PH, len = (6 + r() * 28) * (L === 2 ? 0.7 : 1);
        var sl = (r() < 0.5 ? -1 : 1) * (0.3 + r() * 0.9);
        c.strokeStyle = r() < 0.55 ? 'rgba(20,30,40,' + (0.06 + r() * 0.08).toFixed(3) + ')' : 'rgba(255,255,255,' + (0.03 + r() * 0.05).toFixed(3) + ')';
        c.lineWidth = 0.8 + r() * 2.2;
        c.beginPath(); c.moveTo(u, top + r() * 3); c.lineTo(u + sl * len, top + len); c.stroke();
      }
      if (L === 2) {
        /* 近い丘の木々：小さな点々 */
        for (i = 0; i < 9000; i++) {
          u = r() * PW;
          var tp = prof[u | 0] || PH, v = tp + r() * (PH - tp);
          var k = r();
          c.fillStyle = k < 0.5 ? 'rgba(30,48,34,0.28)' : k < 0.8 ? 'rgba(90,110,80,0.2)' : 'rgba(120,120,90,0.16)';
          c.fillRect(u, v, 1.5 + r() * 2.5, 1 + r() * 1.6);
        }
      }
      c.restore();
    }

    /* 平地：遠くから順に、田畑・家・木・電柱（地面の上の小さな縦長の形） */
    var vH = vOf(-0.06 * D);
    c.fillStyle = 'rgb(108,122,92)'; c.fillRect(0, vH, PW, PH - vH);
    f.fillStyle = 'rgb(95,95,95)'; f.fillRect(0, vH, PW, PH - vH);
    var dists = [];
    for (var dd = 7000; dd > 380; dd *= 0.94) dists.push(dd);
    for (var di = 0; di < dists.length; di++) {
      var d = dists[di], eG = -Math.atan(EYE_G / d), vG = vOf(eG);
      var fogv = Math.min(255, Math.round(255 * (1 - Math.exp(-d / 2400)) * 0.95 + 10));
      var pxPerM = PW / (U.TAU * d);
      var pxPerMv = PH / ((T_TOP - T_BOT) * d);
      /* 田畑の帯 */
      var bandH = Math.max(1, (vOf(-Math.atan(EYE_G / (d * 0.94))) - vG));
      for (u = 0; u < PW; ) {
        var w = (40 + r() * 160) * pxPerM;
        var kk = r(), fc = kk < 0.35 ? [124, 142, 84] : kk < 0.6 ? [150, 140, 92] : kk < 0.8 ? [104, 118, 78] : [132, 126, 110];
        c.fillStyle = U.rgb(fc); c.fillRect(u, vG, w + 1, bandH + 1);
        f.fillStyle = 'rgb(' + fogv + ',' + fogv + ',' + fogv + ')'; f.fillRect(u, vG, w + 1, bandH + 1);
        u += w;
      }
      /* 町（家の集まり）と木 */
      var nObj = Math.min(1400, Math.round(U.TAU * d / 22));
      if (pxPerM * 8 < 0.6) continue;
      for (i = 0; i < nObj; i++) {
        u = r() * PW;
        var az2 = (u / PW - 0.5) * U.TAU;
        var town = U.fbm(Math.sin(az2) * d * 0.0016 + 40, Math.cos(az2) * d * 0.0016, 3);
        var kind = r();
        var bw, bh, col;
        if (town > 0.5 && kind < 0.8) {
          bw = (7 + r() * 10) * pxPerM; bh = (5 + r() * 4 + (r() < 0.03 ? 8 : 0)) * pxPerMv;
          var wc = r(); col = wc < 0.4 ? [222, 220, 212] : wc < 0.7 ? [196, 188, 172] : wc < 0.85 ? [170, 176, 182] : [206, 196, 170];
          c.fillStyle = U.rgb(col); c.fillRect(u, vG - bh, bw, bh);
          /* 屋根 */
          var rc = r(); c.fillStyle = rc < 0.4 ? 'rgb(70,74,84)' : rc < 0.65 ? 'rgb(64,84,120)' : rc < 0.85 ? 'rgb(120,76,62)' : 'rgb(150,150,146)';
          c.fillRect(u - bw * 0.05, vG - bh - Math.max(0.7, bh * 0.28), bw * 1.1, Math.max(0.7, bh * 0.3));
          /* 日かげ側 */
          c.fillStyle = 'rgba(40,50,70,0.25)'; c.fillRect(u + bw * 0.6, vG - bh, bw * 0.4, bh);
          f.fillStyle = 'rgb(' + fogv + ',' + fogv + ',' + fogv + ')';
          f.fillRect(u - bw * 0.05, vG - bh * 1.32, bw * 1.1, bh * 1.32 + 0.5);
        } else if (kind < 0.92 || town <= 0.5) {
          if (town <= 0.5 && r() < 0.6) continue;
          bw = (5 + r() * 9) * pxPerM; bh = (5 + r() * 9) * pxPerMv;
          c.fillStyle = r() < 0.5 ? 'rgb(52,72,50)' : 'rgb(70,88,58)';
          c.beginPath(); c.ellipse(u, vG - bh * 0.5, bw * 0.5, bh * 0.55, 0, 0, U.TAU); c.fill();
          f.fillStyle = 'rgb(' + fogv + ',' + fogv + ',' + fogv + ')';
          f.beginPath(); f.ellipse(u, vG - bh * 0.5, bw * 0.5, bh * 0.55, 0, 0, U.TAU); f.fill();
        } else {
          /* 電柱 */
          bh = 11 * pxPerMv;
          c.fillStyle = 'rgba(90,90,90,0.7)'; c.fillRect(u, vG - bh, Math.max(0.5, 0.3 * pxPerM), bh);
        }
      }
    }
    var bd = c.getImageData(0, 0, PW, PH).data, fd = f.getImageData(0, 0, PW, PH).data;
    var n = PW * PH;
    base = new Uint8Array(n * 3); fogd = new Uint8Array(n); alpha = new Uint8Array(n);
    for (i = 0; i < n; i++) {
      base[i * 3] = bd[i * 4]; base[i * 3 + 1] = bd[i * 4 + 1]; base[i * 3 + 2] = bd[i * 4 + 2];
      alpha[i] = bd[i * 4 + 3]; fogd[i] = fd[i * 4];
    }
    for (i = 0; i < NT; i++) {
      var tc = U.makeCanvas(TW, PH);
      tiles.push(tc);
      img.push(tc.getContext('2d').createImageData(TW, PH));
    }
    S.recolor(true);
  };

  /* 時間帯に合わせて色をぬり直す（全部か、少しずつ） */
  var lastTod = -1, rcPos = 0, rcTod = 0, colFog = new Float32Array(PW * 3);
  S.recolor = function (all) {
    if (!base) return;
    if (all || rcPos === 0) {
      if (!all && Math.abs(P.tod - lastTod) < 0.012) return;
      rcTod = P.tod;
      /* 方位ごとのかすみ色（太陽のほうは明るく暖かい） */
      var warm = U.sstep(0.4, 1.0, P.tod) * (1 - U.sstep(1.4, 1.9, P.tod));
      for (var u = 0; u < PW; u++) {
        var az = (u / PW - 0.5) * U.TAU;
        var c = Math.cos(az - P.sunAz), k = Math.pow(Math.max(0, c), 6) * (0.35 + 0.65 * warm);
        var h = U.mix(P.haze, U.mix(P.sun, [255, 255, 255], 0.2), k * 0.55);
        colFog[u * 3] = h[0]; colFog[u * 3 + 1] = h[1]; colFog[u * 3 + 2] = h[2];
      }
    }
    var p = P;
    /* 光の色（太陽の向きで逆光の山は暗く） */
    var amb = p.amb, sun = p.sun, sI = p.sunI;
    var t0 = all ? 0 : rcPos, t1 = all ? NT : rcPos + 1;
    var fk = 1.0 + 0.6 * p.night;
    for (var ti = t0; ti < t1; ti++) {
      var d = img[ti].data, u0 = ti * TW;
      for (var x = 0; x < TW; x++) {
        var uu = u0 + x, az2 = (uu / PW - 0.5) * U.TAU;
        var face = 0.35 - 0.65 * Math.cos(az2 - p.sunAz); if (face < 0) face = 0;
        var lr = (amb[0] * 0.9 + sun[0] * sI * (0.25 + 0.75 * face)) / 255;
        var lg = (amb[1] * 0.9 + sun[1] * sI * (0.25 + 0.75 * face)) / 255;
        var lb = (amb[2] * 0.9 + sun[2] * sI * (0.25 + 0.75 * face)) / 255;
        var fr = colFog[uu * 3], fg = colFog[uu * 3 + 1], fb = colFog[uu * 3 + 2];
        for (var y = 0; y < PH; y++) {
          var i = y * PW + uu, o = (y * TW + x) * 4;
          var a = alpha[i];
          if (a === 0) { d[o + 3] = 0; continue; }
          var fo = fogd[i] / 255 * fk; if (fo > 1) fo = 1;
          var br = base[i * 3] * lr, bg = base[i * 3 + 1] * lg, bb = base[i * 3 + 2] * lb;
          d[o] = br + (fr - br) * fo; d[o + 1] = bg + (fg - bg) * fo; d[o + 2] = bb + (fb - bb) * fo; d[o + 3] = a;
        }
      }
      tiles[ti].getContext('2d').putImageData(img[ti], 0, 0);
    }
    if (all || rcPos === 0) S.recolorClouds();
    if (all) { lastTod = rcTod; rcPos = 0; }
    else { rcPos++; if (rcPos >= NT) { rcPos = 0; lastTod = rcTod; } }
  };

  /* パノラマを画面へ（縦の短冊ごとに、投影に合わせて置く） */
  var pa = { x: 0, y: 0, d: 0 }, pb = { x: 0, y: 0, d: 0 };
  S.drawPanorama = function (ctx, W) {
    if (!tiles.length) return;
    var half = Math.atan((W * 0.5 + Math.abs(cam.shx) + 40) / cam.f);
    var a0 = cam.yaw - half, a1 = cam.yaw + half;
    var N = 28, step = (a1 - a0) / N;
    var eTop = Math.atan(T_TOP), eBot = Math.atan(T_BOT);
    for (var i = 0; i < N; i++) {
      var az0 = a0 + step * i, az1 = az0 + step, azm = az0 + step * 0.5;
      var p0 = cam.projAzEl(az0, 0, pa); if (!p0) continue;
      var x0 = p0.x;
      var p1 = cam.projAzEl(az1, 0, pb); if (!p1) continue;
      var x1 = p1.x;
      var pt = cam.projAzEl(azm, eTop, pa), yT = pt ? pt.y : 0;
      var pbm = cam.projAzEl(azm, eBot, pb), yB = pbm ? pbm.y : 0;
      /* 元の短冊（タイルをまたぐときは2回に分ける） */
      var u0 = uOf(az0), u1 = u0 + step / U.TAU * PW;
      drawSlice(ctx, u0, u1, x0, x1, yT, yB);
    }
  };
  function drawSlice(ctx, u0, u1, x0, x1, yT, yB) {
    var span = u1 - u0, w = x1 - x0, u = u0;
    while (u < u1 - 1e-3) {
      var uw = ((u % PW) + PW) % PW;
      var ti = Math.floor(uw / TW), uIn = uw - ti * TW;
      var take = Math.min(u1 - u, TW - uIn);
      var fx0 = x0 + w * (u - u0) / span, fx1 = x0 + w * (u + take - u0) / span;
      if (take > 0.05) ctx.drawImage(tiles[ti], uIn, 0, take, PH, fx0, yT, fx1 - fx0 + 0.5, yB - yT);
      u += take;
    }
  }

  /* 地平線の霞（遠くの物の足もとをやわらげる） */
  S.drawHorizonHaze = function (ctx, W) {
    var y0 = elY(0), y1 = elY(-1.2 * D), yU = elY(0.8 * D);
    var gr = ctx.createLinearGradient(0, yU, 0, y1);
    gr.addColorStop(0, U.rgb(P.haze, 0));
    gr.addColorStop(0.45, U.rgb(P.haze, 0.22));
    gr.addColorStop(1, U.rgb(P.haze, 0));
    ctx.fillStyle = gr; ctx.fillRect(0, yU, W, y1 - yU);
  };
  S.elY = elY;
  S._tiles = tiles;
})(window);
