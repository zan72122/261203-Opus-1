/* 大型フェリーの出港 — 空（時間帯 S：0=昼すぎ, 1=日の入り, 1.3=たそがれ）・太陽・雲 */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam, DEG = U.DEG;

  var KZEN = [[0, [58, 116, 196]], [0.55, [66, 116, 188]], [0.85, [72, 100, 166]], [1.0, [60, 74, 136]], [1.15, [38, 48, 100]], [1.35, [18, 24, 56]]];
  var KMID = [[0, [118, 168, 222]], [0.55, [138, 172, 214]], [0.85, [172, 160, 184]], [1.0, [176, 120, 140]], [1.15, [112, 84, 124]], [1.35, [52, 48, 88]]];
  var KHOR = [[0, [208, 226, 240]], [0.55, [226, 228, 224]], [0.85, [255, 202, 146]], [1.0, [255, 150, 78]], [1.15, [236, 112, 72]], [1.35, [140, 76, 84]]];
  var KSUN = [[0, [255, 250, 240]], [0.6, [255, 240, 214]], [0.85, [255, 206, 150]], [1.0, [255, 150, 80]], [1.1, [240, 110, 70]]];
  var KAMB = [[0, [150, 168, 196]], [0.6, [150, 160, 186]], [0.85, [150, 136, 160]], [1.0, [120, 100, 130]], [1.15, [78, 70, 106]], [1.35, [40, 40, 70]]];
  var KWAT = [[0, [20, 70, 96]], [0.6, [24, 66, 92]], [0.85, [34, 56, 84]], [1.0, [38, 42, 70]], [1.2, [20, 24, 48]], [1.35, [10, 14, 32]]];
  var KCLD = [[0, [252, 252, 255]], [0.6, [250, 246, 238]], [0.85, [255, 214, 170]], [1.0, [255, 160, 110]], [1.15, [240, 120, 110]], [1.35, [120, 80, 110]]];
  var KCSH = [[0, [176, 188, 210]], [0.6, [176, 180, 200]], [0.85, [170, 150, 170]], [1.0, [140, 106, 134]], [1.15, [92, 72, 108]], [1.35, [44, 40, 70]]];
  var KCBT = [[0, 0], [0.7, 0], [0.92, 0.6], [1.05, 1], [1.35, 0.7]];

  var env = {
    S: -1, sunAz: 0, sunEl: 0, sunDir: [0, 1, 0], sunI: 1, sunCol: [255, 255, 255], amb: [150, 160, 190],
    zen: [0, 0, 0], mid: [0, 0, 0], hor: [0, 0, 0], water: [0, 0, 0], cloud: [0, 0, 0], cshade: [0, 0, 0], cbot: 0,
    lamps: 0, dusk: 0, key: -1
  };
  var sky = FE.sky = { env: env };

  sky.setS = function (S) {
    if (Math.abs(S - env.S) < 1e-4) return;
    env.S = S;
    env.sunAz = (S <= 1 ? U.lerp(-150, -81, Math.pow(Math.max(0, S), 0.8)) : -81 + (S - 1) * 12) * DEG;
    env.sunEl = (S <= 1.08 ? 34 * Math.pow(1 - S / 1.08, 1.2) : -(S - 1.08) * 16) * DEG;
    var ce = Math.cos(env.sunEl);
    env.sunDir[0] = Math.sin(env.sunAz) * ce; env.sunDir[1] = Math.sin(env.sunEl); env.sunDir[2] = Math.cos(env.sunAz) * ce;
    env.sunI = U.clamp(1 - U.smooth(0.8, 1.04, S), 0, 1) * 0.9 + 0.1 * (1 - U.smooth(1, 1.1, S));
    U.ramp(KSUN, S, env.sunCol); U.ramp(KAMB, S, env.amb);
    U.ramp(KZEN, S, env.zen); U.ramp(KMID, S, env.mid); U.ramp(KHOR, S, env.hor);
    U.ramp(KWAT, S, env.water); U.ramp(KCLD, S, env.cloud); U.ramp(KCSH, S, env.cshade);
    env.cbot = U.rampN(KCBT, S);
    env.lamps = U.smooth(0.8, 1.06, S);
    env.dusk = U.smooth(1.0, 1.3, S);
    env.key = Math.round(S * 120);
  };

  /* 仰角（度）での空の色 */
  var T1 = [0, 0, 0];
  sky.colAt = function (elDeg, out) {
    out = out || [0, 0, 0];
    var k = U.smooth(0.7, 1.0, env.S), e1 = 8 - 4.5 * k, e2 = 26 - 13 * k, e3 = 76 - 36 * k;
    if (elDeg < e1) return U.mix(env.hor, env.mid, U.smooth(0, e1, elDeg) * 0.55, out);
    if (elDeg < e2) { U.mix(env.hor, env.mid, 0.55, T1); return U.mix(T1, env.mid, (elDeg - e1) / (e2 - e1), out); }
    return U.mix(env.mid, env.zen, U.clamp((elDeg - e2) / (e3 - e2), 0, 1), out);
  };

  /* ---------- 雲（方位・仰角で置く。遠いので向きだけで写す） ---------- */
  var CL = [
    /* az, el, 幅(度), 高さ(度), 絵, 流れ */
    [-96, 3.2, 26, 3.0, 0, 0.010], [-70, 6.5, 30, 4.6, 1, 0.012], [-118, 9, 34, 6.0, 4, 0.008],
    [-40, 4.0, 22, 3.4, 4, 0.010], [-12, 9.5, 20, 7.5, 2, 0.014], [22, 6.0, 26, 6.5, 3, 0.012],
    [52, 4.4, 28, 3.6, 0, 0.009], [-58, 15, 38, 7.0, 1, 0.011], [8, 17, 34, 8.0, 4, 0.010],
    [-84, 1.6, 18, 1.4, 4, 0.006], [80, 11, 30, 7.0, 2, 0.012], [-150, 7, 30, 5, 0, 0.01]
  ];
  var drift = 0, tintIx = 0;
  /* 明るい部分を雲の色にするため、top/bot は白い絵 → 色をつけた複製を作る */
  var tinted = {};
  function litMask(c, which) {
    var id = which + c.w + 'x' + c.h + FE.spr.clouds.indexOf(c);
    var t = tinted[id];
    if (!t) { t = tinted[id] = { cv: U.canvas(c.w, c.h), key: -1 }; }
    if (t.key !== env.key) {
      var x = t.cv.getContext('2d');
      x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, c.w, c.h);
      x.drawImage(which === 'top' ? c.top : c.bot, 0, 0);  /* shade も bot（下側）の形を使う */
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = U.rgb(which === 'top' ? env.cloud : which === 'shade' ? env.cshade : [255, 176, 120]);
      x.fillRect(0, 0, c.w, c.h);
      x.globalCompositeOperation = 'source-over';
      t.key = env.key;
    }
    return t.cv;
  }
  function recolor(c) {
    var x = c.tint.getContext('2d');
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.clearRect(0, 0, c.w, c.h);
    x.drawImage(c.body, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = U.rgb(U.mix(env.cloud, env.cshade, 0.12 + 0.3 * env.cbot)); x.fillRect(0, 0, c.w, c.h);
    x.globalCompositeOperation = 'source-atop';
    /* 昼：下に影。夕方：下が夕日で光る */
    x.globalAlpha = 0.6 * (1 - env.cbot); x.drawImage(litMask(c, 'shade'), 0, 0);
    x.globalAlpha = env.cbot; x.drawImage(litMask(c, 'bot'), 0, 0);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    c.key = env.key;
  }

  var P = {}, Q = {};
  sky.update = function (dt) {
    drift += dt;
    /* 色の作り直しは1フレームに1枚まで */
    var cs = FE.spr.clouds;
    for (var k = 0; k < cs.length; k++) {
      var c = cs[(tintIx + k) % cs.length];
      if (c.key !== env.key) { recolor(c); tintIx = (tintIx + k + 1) % cs.length; break; }
    }
  };

  sky.drawBack = function (ctx) {
    var W = V.W, H = V.H, hy = cam.horizonY();
    /* 縦のグラデーション（仰角ごとの色） */
    var y0 = Math.min(hy - 1, -10), gr = ctx.createLinearGradient(0, hy, 0, Math.min(0, hy - 10));
    var span = hy - Math.min(0, hy - 10);
    var stops = [0, 1, 2.5, 5, 9, 15, 24, 36, 55, 80];
    var c = [0, 0, 0];
    for (var i = 0; i < stops.length; i++) {
      var el = stops[i] * DEG, y = cam.oy - cam.F * Math.tan(el - cam.pitch);
      var t = (hy - y) / span; if (t > 1) { t = 1; }
      sky.colAt(stops[i], c);
      gr.addColorStop(U.clamp(t, 0, 1), U.rgb(c));
      if (t >= 1) break;
    }
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Math.max(0, hy + 2));
    starsAndMoon(ctx, hy);
    /* 太陽のほうの明るさ */
    var S = env.S;
    cam.projDir(env.sunAz, Math.max(env.sunEl, -2 * DEG), P);
    if (P.z > 0) {
      var warm = U.smooth(0.55, 0.95, S) * (1 - 0.6 * U.smooth(1.1, 1.35, S));
      var rad = cam.F * Math.tan(38 * DEG);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, hy); ctx.clip();
      ctx.globalAlpha = 0.25 + 0.45 * warm;
      ctx.translate(P.x, Math.max(P.y, hy - 4)); ctx.scale(1, 0.42 + 0.3 * (1 - warm));
      var sc = warm > 0.05 ? FE.spr.glows.sun : FE.spr.glows.white;
      ctx.drawImage(sc, -rad, -rad, rad * 2, rad * 2);
      if (warm > 0.03) {
        ctx.globalAlpha = 0.35 * warm;
        ctx.drawImage(FE.spr.glows.warm, -rad * 2.2, -rad * 2.2, rad * 4.4, rad * 4.4);
      }
      ctx.restore();
    }
  };

  /* 夜の星と三日月（遅く出港したときの夜） */
  var MC = [0, 0, 0];
  function starsAndMoon(ctx, hy) {
    var k = U.smooth(1.16, 1.36, env.S);
    if (k < 0.02) return;
    ctx.fillStyle = 'rgb(255,250,230)';
    for (var i = 0; i < 150; i++) {
      var az = (-135 + U.hash(i * 3 + 1) * 120) * DEG, el = (1.5 + Math.pow(U.hash(i * 3 + 2), 1.8) * 30) * DEG;
      cam.projDir(az, el, P); if (P.z <= 0 || P.y > hy - 3 || P.x < 0 || P.x > V.W) continue;
      var tw = 0.6 + 0.4 * Math.sin(drift * 3 + i * 1.7), r = 0.6 + U.hash(i * 3 + 3) * 1.1;
      ctx.globalAlpha = k * tw * U.smooth(0, 4 * DEG, el);
      ctx.fillRect(P.x - r, P.y - r, r * 2, r * 2);
    }
    cam.projDir(-86 * DEG, 8.5 * DEG, P);
    if (P.z > 0) {
      var mr = Math.max(7, cam.F * Math.tan(0.9 * DEG));
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgb(255,246,210)'; ctx.beginPath(); ctx.arc(P.x, P.y, mr, 0, U.TAU); ctx.fill();
      sky.colAt(8.5, MC); ctx.fillStyle = U.rgb(MC); ctx.beginPath(); ctx.arc(P.x + mr * 0.45, P.y - mr * 0.2, mr * 0.9, 0, U.TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* 太陽の円盤（雲より前、海の地平線で切れる） */
  sky.drawSun = function (ctx) {
    if (env.sunEl < -0.8 * DEG) return;
    cam.projDir(env.sunAz, env.sunEl, P);
    if (P.z <= 0) return;
    var hy = cam.horizonY(), r = Math.max(2.5, cam.F * Math.tan(0.27 * DEG));
    if (P.y - r > hy) return;
    var S = env.S;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, V.W, hy); ctx.clip();
    /* まわりのまぶしさ */
    ctx.globalCompositeOperation = 'lighter';
    var gr = r * (14 - 6 * U.smooth(0.8, 1, S));
    ctx.globalAlpha = 0.5 * (1 - 0.4 * U.smooth(0.9, 1.05, S));
    ctx.drawImage(FE.spr.glows.sun, P.x - gr, P.y - gr, gr * 2, gr * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    var low = U.smooth(0.82, 1.0, S);
    var col = U.mix([255, 252, 236], [255, 128, 52], low);
    ctx.fillStyle = U.rgb(col);
    ctx.beginPath(); ctx.ellipse(P.x, P.y, r, r * (1 - 0.14 * low), 0, 0, U.TAU); ctx.fill();
    ctx.restore();
  };

  sky.drawClouds = function (ctx) {
    var cs = FE.spr.clouds, hy = cam.horizonY();
    for (var i = 0; i < CL.length; i++) {
      var d = CL[i], c = cs[d[4]];
      var az = (d[0] + drift * d[5] * 6) * DEG, el = d[1] * DEG;
      cam.projDir(az, el, P);
      if (P.z <= 0) continue;
      var w = cam.F * Math.tan(d[2] * DEG * 0.5) * 2, h = cam.F * Math.tan(d[3] * DEG);
      /* 地平線に近いほど遠くて平たい */
      if (P.x + w * 0.5 < -20 || P.x - w * 0.5 > V.W + 20) continue;
      var y = P.y - h * 0.78;
      if (y > hy) continue;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(c.tint, P.x - w * 0.5, y, w, h);
    }
    ctx.globalAlpha = 1;
  };

  sky.init = function () { sky.setS(0); for (var i = 0; i < FE.spr.clouds.length; i++) recolor(FE.spr.clouds[i]); };
})(window);
