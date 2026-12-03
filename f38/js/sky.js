/* 風車 — 空の色・太陽・月・星（時間帯 S：0 昼 → 1 日の入り → 2 たそがれ） */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam, H = U.hex;
  var SK = WF.sky = {};
  var D2R = Math.PI / 180;

  /* 時間帯ごとの色（キーフレーム） */
  var K = {
    zen: [[0, H('#2a64b8')], [0.5, H('#3266b0')], [1.0, H('#344f92')], [1.5, H('#22356a')], [2.0, H('#0e1736')]],
    mid: [[0, H('#5c97dc')], [0.5, H('#7ea2cc')], [1.0, H('#8a86b4')], [1.5, H('#5b5a8c')], [2.0, H('#25325e')]],
    hor: [[0, H('#c4dcf0')], [0.5, H('#f0dcb8')], [1.0, H('#f4b47c')], [1.5, H('#e48a5c')], [2.0, H('#6a5a78')]],
    /* 太陽のまわりの光 */
    glow: [[0, H('#fff8e8')], [0.5, H('#ffe6b0')], [1.0, H('#ffa850')], [1.5, H('#ff8a48')], [2.0, H('#c0604a')]],
    glowA: [[0, 0.22], [0.5, 0.38], [1.0, 0.75], [1.5, 0.55], [2.0, 0.22]],
    sun: [[0, H('#fffaf0')], [0.5, H('#fff0d0')], [0.9, H('#ffc080')], [1.1, H('#ff9850')], [1.5, H('#ff7040')], [2, H('#ff7040')]],
    sunI: [[0, 1.0], [0.5, 0.95], [0.9, 0.75], [1.08, 0.35], [1.25, 0.0], [2, 0]],
    /* 空からのまわりの光（日かげの色） */
    amb: [[0, H('#9cb4d6')], [0.5, H('#a2acc6')], [1.0, H('#8e7e9e')], [1.5, H('#4e4a6c')], [2.0, H('#262c4a')]],
    /* 地面の色にかける色（multiply） */
    land: [[0, H('#ffffff')], [0.5, H('#f8ecd6')], [0.8, H('#d8b89e')], [1.0, H('#a08490')], [1.3, H('#605678')], [1.7, H('#3e4262')], [2.0, H('#30354f')]],
    haze: [[0, H('#b4cce6')], [0.5, H('#d6d0c4')], [1.0, H('#e6a88a')], [1.5, H('#9a7890')], [2.0, H('#3a4166')]],
    hazeK: [[0, 1.0], [0.5, 1.0], [1.0, 1.05], [1.5, 0.9], [2.0, 0.8]],
    cLit: [[0, H('#ffffff')], [0.5, H('#fff4e2')], [0.85, H('#ffd8a8')], [1.1, H('#ffb090')], [1.4, H('#f49a9c')], [1.7, H('#a07a9a')], [2.0, H('#4a4664')]],
    cSh: [[0, H('#a9b6ca')], [0.5, H('#a8a8b8')], [1.0, H('#8c7c98')], [1.4, H('#5e5274')], [2.0, H('#242840')]],
    cLow: [[0, 0], [0.7, 0.0], [1.0, 0.55], [1.3, 1.0], [1.7, 0.7], [2.0, 0.2]],
    /* 太陽の向き：昼は左うしろの高いところ、夕方は左前の地平線へ */
    az: [[0, -112], [0.5, -60], [1.0, -14], [2.0, -10]],
    el: [[0, 48], [0.5, 22], [0.85, 6], [1.05, 0.6], [1.25, -3], [2.0, -10]],
    shadowA: [[0, 0.30], [0.5, 0.26], [0.9, 0.12], [1.1, 0.0], [2, 0]],
    star: [[0, 0], [1.4, 0], [1.75, 0.6], [2.0, 1.0]],
    moon: [[0, 0], [1.1, 0], [1.5, 0.75], [2.0, 1.0]]
  };

  SK.pal = function (S) {
    var p = {};
    for (var k in K) p[k] = U.keyed(K[k], S, K[k][0][1].length === 3);
    var az = p.az * D2R, el = p.el * D2R;
    /* 太陽へ向かう向き（x 右、y 上、z 奥） */
    p.L = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    p.sunX = cam.W * 0.5 + cam.f * Math.tan(U.clamp(az, -1.3, 1.3));
    p.sunY = cam.hy - cam.f * Math.tan(el);
    p.S = S;
    return p;
  };

  /* ---------- 星と月（起動時に一度だけ用意） ---------- */
  var stars = [], moonC = null;
  SK.init = function () {
    var r = U.rng(38);
    stars.length = 0;
    for (var i = 0; i < 140; i++) stars.push({ x: r(), y: Math.pow(r(), 1.4), m: r(), ph: r() * U.TAU, sp: 0.6 + r() * 1.8 });
    /* 細い三日月（日の入りのあと西の空に見える） */
    var R = 64; moonC = U.canvas(R * 2 + 8, R * 2 + 8);
    var c = moonC.getContext('2d'), cx = R + 4, cy = R + 4;
    c.fillStyle = 'rgba(200,205,225,0.16)';
    c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.fill();       /* 地球照 */
    var t = U.canvas(R * 2 + 8, R * 2 + 8), tc = t.getContext('2d');
    var gr = tc.createRadialGradient(cx - R * 0.3, cy, R * 0.2, cx, cy, R);
    gr.addColorStop(0, '#fffbe8'); gr.addColorStop(1, '#f6e6b8');
    tc.fillStyle = gr; tc.beginPath(); tc.arc(cx, cy, R, 0, U.TAU); tc.fill();
    tc.globalCompositeOperation = 'destination-out';
    tc.beginPath(); tc.arc(cx + R * 0.36, cy - R * 0.12, R * 0.98, 0, U.TAU); tc.fill();
    c.drawImage(t, 0, 0);
  };

  var skyC = null, skyS = -9, skyW = 0, skyHy = 0, skyG = null, glowR = null, skyFull = false;
  /* 太陽のまわりの光だけを小さな絵に描く（空のグラデーションは毎フレーム直接ぬる） */
  function paintSky(c, p, k) {
    var W = cam.W, hy = cam.hy;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(k, 0, 0, k, 0, 0);
    var sx = U.clamp(p.sunX, -W * 0.3, W * 1.3), sy = Math.min(Math.max(p.sunY, hy - cam.H * 0.9), hy + 10);
    var wide = U.sstep(0.6, 1.3, p.S), sc = 1 + 1.4 * wide;
    var R = cam.H * (0.55 + 0.25 * wide);
    var x0 = Math.max(0, sx - R * sc), x1 = Math.min(W, sx + R * sc), y0 = Math.max(0, sy - R), y1 = Math.min(hy + 8, sy + R);
    /* 光の輪が空の大部分にかかるときは、グラデーションごと小さな絵に描いて1回で貼る */
    skyFull = (x1 - x0) * (y1 - y0) > W * (hy + 8) * 0.35;
    if (skyFull) {
      var gr = c.createLinearGradient(0, 0, 0, hy + 4);
      gr.addColorStop(0, U.css(p.zen)); gr.addColorStop(0.55, U.css(p.mid));
      gr.addColorStop(0.9, U.css(U.mix3(p.mid, p.hor, 0.75))); gr.addColorStop(1, U.css(p.hor));
      c.fillStyle = gr; c.fillRect(0, 0, W, hy + 8);
    }
    c.save();
    c.translate(sx, sy);
    c.scale(sc, 1);
    var rg = c.createRadialGradient(0, 0, 0, 0, 0, R);
    rg.addColorStop(0, U.css(p.glow, p.glowA));
    rg.addColorStop(0.25, U.css(p.glow, p.glowA * 0.45));
    rg.addColorStop(1, U.css(p.glow, 0));
    c.fillStyle = rg; c.fillRect(-R, -R, R * 2, R * 2);
    c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
    /* 光の届く四角（画面の中だけ） */
    glowR = x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
    skyG = null;
  }

  SK.draw = function (ctx, p, t) {
    var W = cam.W, hy = cam.hy;
    /* 空のグラデーションと太陽のまわりの光は、なめらかなので小さな絵に描いておいて広げて貼る（色が変わったときだけ描きなおす） */
    var cw = Math.max(16, Math.ceil(W / 6)), ch = Math.max(16, Math.ceil((hy + 8) / 6));
    if (!skyC || skyC.width !== cw || skyC.height !== ch) { skyC = U.canvas(cw, ch); skyS = -9; }
    if (Math.abs(skyS - p.S) > 0.002 || skyW !== W || skyHy !== hy) { paintSky(skyC.getContext('2d'), p, cw / W); skyS = p.S; skyW = W; skyHy = hy; }
    if (skyFull) {
      ctx.drawImage(skyC, 0, 0, cw, ch, 0, 0, W, ch * W / cw);
    } else {
    if (!skyG) {
      skyG = ctx.createLinearGradient(0, 0, 0, hy + 4);
      skyG.addColorStop(0, U.css(p.zen));
      skyG.addColorStop(0.55, U.css(p.mid));
      skyG.addColorStop(0.9, U.css(U.mix3(p.mid, p.hor, 0.75)));
      skyG.addColorStop(1, U.css(p.hor));
    }
    ctx.fillStyle = skyG; ctx.fillRect(0, 0, W, hy + 8);
    if (glowR) {
      var k = cw / W, gx = glowR[0], gy = glowR[1], gw = glowR[2] - gx, gh = glowR[3] - gy;
      ctx.drawImage(skyC, gx * k, gy * k, Math.max(1, gw * k), Math.max(1, gh * k), gx, gy, gw, gh);
    }
    }
    var sx = U.clamp(p.sunX, -W * 0.3, W * 1.3);
    /* 星 */
    if (p.star > 0.01) {
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i], a = p.star * (0.25 + 0.75 * st.m) * (0.75 + 0.25 * Math.sin(t * st.sp + st.ph));
        var yy = st.y * hy * 0.75;
        /* 夕焼けの残る西（太陽のほう）の低い空には出さない */
        var dx = (st.x * W - sx) / W, dy = (hy - yy) / hy;
        a *= U.sstep(0.05, 0.45, Math.sqrt(dx * dx * 0.5 + dy * dy));
        if (a < 0.03) continue;
        ctx.fillStyle = 'rgba(255,250,235,' + a.toFixed(3) + ')';
        var s = 0.7 + st.m * 1.1;
        ctx.fillRect(st.x * W, yy, s, s);
      }
    }
    /* 三日月 */
    if (p.moon > 0.01 && moonC) {
      var mx = W * 0.5 + cam.f * Math.tan((p.az + 14) * D2R), my = hy - cam.f * Math.tan(14 * D2R);
      var ms = Math.max(9, cam.f * 0.0105);
      ctx.globalAlpha = p.moon;
      ctx.drawImage(moonC, mx - ms, my - ms, ms * 2, ms * 2);
      ctx.globalAlpha = 1;
    }
  };

  /* 太陽の円盤（山の向こうに沈むので、地面より先に描く） */
  SK.drawSun = function (ctx, p) {
    if (p.sunI < 0.01 || p.sunY < -40) return;
    var r = Math.max(7, cam.f * 0.0048);
    var g2 = ctx.createRadialGradient(p.sunX, p.sunY, 0, p.sunX, p.sunY, r * 7);
    g2.addColorStop(0, U.css(p.sun, p.sunI));
    g2.addColorStop(0.14, U.css(p.sun, p.sunI * 0.95));
    g2.addColorStop(0.22, U.css(p.sun, p.sunI * 0.35));
    g2.addColorStop(1, U.css(p.sun, 0));
    ctx.fillStyle = g2;
    ctx.fillRect(p.sunX - r * 7, p.sunY - r * 7, r * 14, r * 14);
  };
})(window);
