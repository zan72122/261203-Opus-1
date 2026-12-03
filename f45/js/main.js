/* ヘリコプター — 起動・描く順番・入力・ループ */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, TAU = U.TAU;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  HL.time = 0;
  var params = (g.location && g.location.search) || '';
  function num(name, def) { var m = new RegExp(name + '=(-?\\d+(\\.\\d+)?)').exec(params); return m ? parseFloat(m[1]) : def; }
  var speed = num('speed', 1);

  HL.sky.init(); HL.land.init(); HL.grass.init(); HL.heli.init(); HL.model.build(); HL.dust.init();
  var G = HL.game, H = HL.heli, S = HL.sky, D = HL.dust;
  G.layout();
  G.init();
  if (num('round', 0)) G.newRound(num('round', 0));
  var glows = { red: U.blob(64, [255, 60, 50], 0.18, 1), green: U.blob(64, [80, 255, 120], 0.2, 1),
    white: U.blob(64, [255, 255, 250], 0.15, 1), pad: U.blob(64, [120, 255, 150], 0.12, 0.9) };
  var skip = num('skip', 0); if (skip > 0) G.skip(skip);
  G.updateCam(0); G.snap = true; G.updateCam(0);

  /* ---------- 止まっている背景はとっておく（カメラと時間帯が変わらない間） ---------- */
  var bg = U.canvas(4, 4), bgx = bg.getContext('2d'), bgKey = '', misses = 0;
  function bgKeyNow() {
    return [cam.yaw.toFixed(4), cam.pitch.toFixed(4), cam.F.toFixed(1), V.W, V.H, V.dpr, S.env.tod.toFixed(2)].join('|');
  }
  function drawBackground() {
    var key = bgKeyNow();
    if (key === bgKey) { misses = 0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0); return; }
    misses++;
    if (misses > 3) {
      /* 動いている間は直接描く */
      HL.land.drawStatic(ctx); bgKey = ''; return;
    }
    if (bg.width !== canvas.width || bg.height !== canvas.height) { bg.width = canvas.width; bg.height = canvas.height; }
    bgx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    HL.land.drawStatic(bgx);
    bgKey = key;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
  }

  var stillCam = { yaw: 0, pitch: 0, F: 0 };
  function render() {
    var d = V.dpr, W = V.W, Hh = V.H;
    /* カメラが止まっていれば背景を使い回せるよう、細かいゆれを丸める */
    cam.begin();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    drawBackground();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    S.drawClouds(ctx);
    HL.land.drawLights(ctx, U.smooth(0.75, 1.05, S.env.tod), glows.pad);
    HL.land.drawSock(ctx);
    /* ヘリの絵の明るさ */
    var e = S.env;
    if (H.cacheIx !== H.paintIx || Math.abs(H.cacheL - e.light) > 0.04 || Math.abs(H.cacheTod - e.tod) > 0.06 || H.cacheV !== V.ver) {
      H.buildCache(G.F0 / HL.PAD_Z * d * 1.05); H.cacheV = V.ver;
    }
    H.screen();
    var dist = Math.hypot(H.x - cam.ex, H.y - cam.ey, H.z - cam.ez);
    var alpha = 1 - U.smooth(2800, 4300, dist);
    H.drawShadow(ctx, { az: e.sunAz, el: e.sunEl }, 1 - e.dusk * 0.8);
    var wash = { x: H.x, z: H.z, wash: G.gwash, R: H.R, breeze: 1 - 0.65 * e.dusk };
    HL.grass.draw(ctx, wash, 'back');
    D.draw(ctx, false, H.z);
    if (alpha > 0.005 && H.sz > 0.5) {
      H.drawBody(ctx, alpha);
      H.drawRotor(ctx, alpha);
    }
    HL.grass.draw(ctx, wash, 'front');
    D.draw(ctx, true, H.z);
    D.drawBits(ctx);
    if (alpha > 0.005) H.drawLights(ctx, glows, alpha);
    drawHint();
    drawRipples();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    var f = Math.max(G.fade, G.fadeIn);
    if (f > 0.001) { ctx.fillStyle = 'rgba(8,10,20,' + f.toFixed(3) + ')'; ctx.fillRect(0, 0, W, Hh); }
  }

  /* さわってね の合図（文字なし）：ヘリのまわりに白い輪が広がる */
  var HP = {};
  function drawHint() {
    if (G.hint < 0.01) return;
    H.toScreen(-1.2, 1.7, HP);
    var s = H.ss, t = HL.time;
    for (var k = 0; k < 2; k++) {
      var ph = ((t * 0.55 + k * 0.5) % 1);
      var r = s * (2.2 + ph * 4.5);
      ctx.strokeStyle = 'rgba(255,255,255,' + (G.hint * 0.55 * (1 - ph)).toFixed(3) + ')';
      ctx.lineWidth = 3 + 4 * (1 - ph);
      ctx.beginPath(); ctx.ellipse(HP.x, HP.y, r * 1.35, r * 0.62, 0, 0, TAU); ctx.stroke();
    }
  }
  function drawRipples() {
    var rp = G.ripples;
    for (var i = 0; i < rp.length; i++) {
      var q = rp[i], u = q.t / 0.8;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - u)).toFixed(3) + ')';
      ctx.lineWidth = 3 * (1 - u) + 1;
      ctx.beginPath(); ctx.arc(q.x, q.y, 14 + 46 * u, 0, TAU); ctx.stroke();
    }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    HL.audio.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  document.addEventListener('touchend', function () { HL.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面の大きさ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.2; });
  function doResize() { V.resize(); D.resize(); G.layout(); bgKey = ''; }
  document.addEventListener('visibilitychange', function () { HL.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる（行ったり来たりしない） ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; doResize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 21 && V.quality > 0.4) { ceil = V.quality * 0.95; setQuality(V.quality * 0.8); }
    else if (avg < 17.4 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) G.update(dt);
    render();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  HL.render = render;
  HL.adaptInfo = function () { return { q: V.quality, dpr: V.dpr, ceil: ceil }; };
})(window);
