/* 大型フェリーの出港 — 遠くの山・丘・岬・島、港のうしろの町 */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam, DEG = U.DEG;
  var L = FE.land = {};

  /* 尾根：方位の範囲・距離・高さ・色・かすみ */
  var RIDGES = [
    { az0: -46, az1: 118, d: 16000, h0: 380, h1: 1350, seed: 3, oct: 5, fr: 0.06, col: [92, 112, 140], haze: 0.62 },
    { az0: -174, az1: -112, d: 9000, h0: 120, h1: 520, seed: 9, oct: 4, fr: 0.08, col: [96, 116, 136], haze: 0.6 },
    { az0: -30, az1: 104, d: 3600, h0: 70, h1: 330, seed: 5, oct: 5, fr: 0.09, col: [70, 98, 78], haze: 0.36 },
    { az0: -66, az1: -28, d: 5200, h0: 20, h1: 210, seed: 7, oct: 4, fr: 0.14, col: [72, 96, 80], haze: 0.42, taper0: 9 },
    { az0: -116, az1: -98, d: 21000, h0: 40, h1: 260, seed: 11, oct: 3, fr: 0.3, col: [104, 120, 142], haze: 0.7, taper0: 4, taper1: 4 },
    { az0: -84, az1: -77, d: 26000, h0: 10, h1: 110, seed: 13, oct: 3, fr: 0.5, col: [110, 124, 146], haze: 0.74, taper0: 2.5, taper1: 2.5 },
    { az0: -164, az1: -108, d: 2400, h0: 30, h1: 140, seed: 17, oct: 4, fr: 0.12, col: [72, 96, 80], haze: 0.3 }
  ];
  function buildRidge(R) {
    var n = Math.max(24, Math.round((R.az1 - R.az0) * 2.2)), pts = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n, az = U.lerp(R.az0, R.az1, t);
      var f = U.fbm1(R.seed * 31.7 + az * R.fr, R.oct);
      var h = R.h0 + (R.h1 - R.h0) * U.smooth(0.25, 0.85, f);
      var e0 = R.taper0 || 6, e1 = R.taper1 || 6;
      h *= U.smooth(0, e0, az - R.az0) * U.smooth(0, e1, R.az1 - az);
      pts.push(az * DEG, h);
    }
    R.pts = pts;
  }

  /* 町の建物（前の面だけ。見る人の場所は動かないので、それで十分） */
  var BLD = [];
  function buildCity() {
    var r = U.rng(77);
    function add(az, d, w, h, col) {
      BLD.push({ az: az * DEG, d: d, w: w, h: h, col: col, lit: r(), seed: (r() * 1e6) | 0 });
    }
    var cols = [[226, 224, 216], [206, 210, 214], [232, 226, 210], [190, 196, 204], [214, 206, 196], [170, 178, 186], [238, 236, 230]];
    var az, i;
    /* 岸の近くの町（北・北東） */
    for (az = -24; az < 98; az += 1.2 + r() * 1.6) {
      var d = 700 + r() * 900;
      add(az, d, 18 + r() * 40, 10 + Math.pow(r(), 2.2) * 48, cols[(r() * cols.length) | 0]);
    }
    for (az = -22; az < 96; az += 2 + r() * 3) {
      add(az, 1600 + r() * 900, 26 + r() * 50, 12 + Math.pow(r(), 2) * 30, cols[(r() * cols.length) | 0]);
    }
    /* 岬のほうの小さな家 */
    for (az = -58; az < -30; az += 1.5 + r() * 2.5) add(az, 900 + r() * 1400, 10 + r() * 16, 6 + r() * 8, cols[(r() * cols.length) | 0]);
    BLD.sort(function (a, b) { return b.d - a.d; });
    for (i = 0; i < BLD.length; i++) {
      var b = BLD[i], rr = U.rng(b.seed), wins = [];
      var nx = Math.max(2, Math.round(b.w / 4)), ny = Math.max(1, Math.round(b.h / 3.4));
      for (var yy = 0; yy < ny; yy++) for (var xx = 0; xx < nx; xx++) if (rr() < 0.45) wins.push((xx + 0.5) / nx, (yy + 0.5) / ny, rr());
      b.wins = wins;
    }
  }
  /* 丘の上の家の明かり（夜） */
  var HILL_LIGHTS = [];
  function buildHillLights() {
    var r = U.rng(91), R = RIDGES[2];
    for (var i = 0; i < 260; i++) {
      var t = r(), k = Math.round(t * (R.pts.length / 2 - 1)) * 2, az = R.pts[k], h = R.pts[k + 1];
      var hh = h * Math.pow(r(), 1.8) * 0.8;
      HILL_LIGHTS.push(az, hh, R.d * (0.92 + r() * 0.08), r());
    }
  }

  /* 北西の岸（岬へ続く道と家）の明かり：夕方の港の明かり */
  var SHORE = [];
  function buildShore() {
    var r = U.rng(53), pts = [[-650, 650], [-1300, 920], [-2200, 1300], [-3300, 1700], [-4700, 2080]];
    for (var k = 0; k < pts.length - 1; k++) {
      var a = pts[k], b = pts[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 55);
      for (var i = 0; i < n; i++) {
        var t = i / n, x = U.lerp(a[0], b[0], t), z = U.lerp(a[1], b[1], t);
        SHORE.push(x, 7, z + 25, 0, r());                    /* 道の街灯（だいだい） */
        if (r() < 0.6) SHORE.push(x + U.rand(-20, 20), 6 + r() * 30, z + 60 + r() * 220, 1, r());   /* 家の窓 */
      }
    }
    /* 赤い航空灯（山の上の鉄塔） */
    SHORE.push(-2600, 190, 2400, 2, 0.1);
    SHORE.push(-1500, 150, 1900, 2, 0.4);
  }
  L.init = function () {
    for (var i = 0; i < RIDGES.length; i++) buildRidge(RIDGES[i]);
    buildCity(); buildHillLights(); buildShore();
  };
  L.drawShoreLights = function (ctx, t, reflect) {
    var lamps = FE.sky.env.lamps; if (lamps < 0.02) return;
    var gl = FE.spr.glows, half = Math.atan(V.W * 0.5 / cam.F) + 0.05;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < SHORE.length; i += 5) {
      var x = SHORE[i], y = SHORE[i + 1], z = SHORE[i + 2], k = SHORE[i + 3], on = SHORE[i + 4];
      if (on > lamps * 1.15 - 0.1) continue;
      var a = U.adiff(Math.atan2(x, z), cam.yaw); if (a < -half || a > half) continue;
      if (k === 2) { if (((t + on * 3) % 2) > 1) continue; }
      if (reflect) {
        if (k !== 0) continue;
        cam.proj(x, 0, z, P); var top = P.y; cam.proj(x, -y * 2.5, z, P);
        ctx.globalAlpha = lamps * 0.35;
        ctx.drawImage(gl.lamp, P.x - 2, top, 4, Math.max(3, P.y - top));
        continue;
      }
      cam.proj(x, y, z, P);
      var r = k === 0 ? 4.5 : k === 1 ? 2.6 : 5;
      ctx.globalAlpha = lamps * (k === 1 ? 0.8 : 1);
      ctx.drawImage(k === 2 ? gl.red : k === 0 ? gl.lamp : gl.white, P.x - r, P.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  };

  var P = {}, C = [0, 0, 0], C2 = [0, 0, 0], HZ = [0, 0, 0];
  function lightCol(base, out) {
    var e = FE.sky.env, s = e.sunI;
    out[0] = base[0] * (e.amb[0] / 255 * 0.75 + e.sunCol[0] / 255 * 0.45 * s);
    out[1] = base[1] * (e.amb[1] / 255 * 0.75 + e.sunCol[1] / 255 * 0.45 * s);
    out[2] = base[2] * (e.amb[2] / 255 * 0.75 + e.sunCol[2] / 255 * 0.45 * s);
    return out;
  }
  L.lightCol = lightCol;
  function hazeCol(out) { U.mix(FE.sky.env.hor, FE.sky.env.mid, 0.25, out); return out; }
  L.hazeCol = hazeCol;

  function ridgeX(az) { cam.projDir(az, 0, P); return P; }

  L.drawFar = function (ctx) {
    var hy = cam.horizonY(), W = V.W;
    hazeCol(HZ);
    for (var i = 0; i < RIDGES.length; i++) {
      var R = RIDGES[i];
      /* 画面に入るか（両端の向き） */
      var a0 = U.adiff(R.az0 * DEG, cam.yaw), a1 = U.adiff(R.az1 * DEG, cam.yaw);
      var half = Math.atan(W * 0.5 / cam.F) + 0.05;
      if (a1 < -half || a0 > half) continue;
      lightCol(R.col, C); U.mix(C, HZ, R.haze, C);
      U.mix(C, HZ, Math.min(0.9, R.haze + 0.3), C2);
      var pts = R.pts, n = pts.length / 2, top = 1e9;
      ctx.beginPath();
      var started = false, lastX = 0;
      for (var k = 0; k < n; k++) {
        var az = pts[k * 2], h = pts[k * 2 + 1];
        var da = U.adiff(az, cam.yaw);
        if (da < -half - 0.1 || da > half + 0.1) continue;
        cam.proj(Math.sin(az) * R.d, h - 30, Math.cos(az) * R.d, P);
        if (!started) { ctx.moveTo(P.x, hy + 3); started = true; }
        ctx.lineTo(P.x, P.y); lastX = P.x;
        if (P.y < top) top = P.y;
      }
      if (!started) continue;
      ctx.lineTo(lastX, hy + 3); ctx.closePath();
      var gr = ctx.createLinearGradient(0, top, 0, hy);
      gr.addColorStop(0, U.rgb(C)); gr.addColorStop(1, U.rgb(C2));
      ctx.fillStyle = gr; ctx.fill();
    }
  };

  /* 町（建物の正面） */
  L.drawCity = function (ctx) {
    var e = FE.sky.env, hy = cam.horizonY(), W = V.W, half = Math.atan(W * 0.5 / cam.F) + 0.05;
    hazeCol(HZ);
    var lamps = e.lamps, i, b, x0, x1, yt, yb, a;
    var litPath = lamps > 0.02;
    for (i = 0; i < BLD.length; i++) {
      b = BLD[i];
      a = U.adiff(b.az, cam.yaw);
      if (a < -half || a > half) continue;
      var cx = Math.sin(b.az) * b.d, cz = Math.cos(b.az) * b.d;
      var tx = Math.cos(b.az), tz = -Math.sin(b.az);
      cam.proj(cx - tx * b.w * 0.5, 0, cz - tz * b.w * 0.5, P); x0 = P.x; yb = P.y;
      cam.proj(cx + tx * b.w * 0.5, b.h, cz + tz * b.w * 0.5, P); x1 = P.x; yt = P.y;
      if (x1 < 0 || x0 > W) continue;
      var hz = U.clamp(0.25 + b.d / 3400, 0, 0.8);
      lightCol(b.col, C); U.mix(C, HZ, hz, C);
      ctx.fillStyle = U.rgb(C);
      ctx.fillRect(x0, yt, x1 - x0, yb - yt);
      /* 日のあたらない横の面（右） */
      U.mix(C, [40, 50, 70], 0.22, C2);
      ctx.fillStyle = U.rgb(C2);
      ctx.fillRect(x1, yt + (yb - yt) * 0.02, Math.max(0.6, (x1 - x0) * 0.18), yb - yt);
    }
    if (!litPath) return;
    /* 窓の明かり */
    ctx.fillStyle = U.rgb([255, 214, 150], Math.min(1, lamps * 1.1));
    ctx.beginPath();
    for (i = 0; i < BLD.length; i++) {
      b = BLD[i];
      a = U.adiff(b.az, cam.yaw);
      if (a < -half || a > half) continue;
      var cx2 = Math.sin(b.az) * b.d, cz2 = Math.cos(b.az) * b.d, tx2 = Math.cos(b.az), tz2 = -Math.sin(b.az);
      cam.proj(cx2 - tx2 * b.w * 0.5, 0, cz2 - tz2 * b.w * 0.5, P); x0 = P.x; yb = P.y;
      cam.proj(cx2 + tx2 * b.w * 0.5, b.h, cz2 + tz2 * b.w * 0.5, P); x1 = P.x; yt = P.y;
      var ww = Math.max(0.7, (x1 - x0) / Math.max(2, Math.round(b.w / 4)) * 0.45), wh = Math.max(0.7, (yb - yt) / Math.max(1, Math.round(b.h / 3.4)) * 0.4);
      for (var k = 0; k < b.wins.length; k += 3) {
        if (b.wins[k + 2] > lamps * 1.2 - 0.1) continue;
        ctx.rect(x0 + (x1 - x0) * b.wins[k] - ww * 0.5, yt + (yb - yt) * b.wins[k + 1] - wh * 0.5, ww, wh);
      }
    }
    ctx.fill();
    /* 丘の家の明かり */
    ctx.beginPath();
    for (i = 0; i < HILL_LIGHTS.length; i += 4) {
      if (HILL_LIGHTS[i + 3] > lamps * 1.1 - 0.05) continue;
      var az = HILL_LIGHTS[i];
      a = U.adiff(az, cam.yaw);
      if (a < -half || a > half) continue;
      cam.proj(Math.sin(az) * HILL_LIGHTS[i + 2], HILL_LIGHTS[i + 1], Math.cos(az) * HILL_LIGHTS[i + 2], P);
      ctx.rect(P.x - 0.6, P.y - 0.6, 1.2, 1.2);
    }
    ctx.fill();
  };
})(window);
