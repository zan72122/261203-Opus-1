/* 新幹線 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, V = SK.view, cam = SK.cam, S = SK.sky, ST = SK.station, TN = SK.train, F = SK.fx, G = SK.game, AU = SK.audio;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(SK.param('speed', '1')); if (isNaN(speed)) speed = 1;
  if (SK.param('freeze', '')) speed = 0;
  var autotap = SK.param('autotap', '');

  G.init();
  /* 確かめ用：?tz=鼻先の位置 で止まった列車、?yaw=向き（度） */
  if (SK.param('tz', '') !== '') { G.train = TN.make({ z: parseFloat(SK.param('tz', '0')), v: 0 }); G.train.vT = 0; G.phase = 'debug'; }
  if (SK.param('yaw', '') !== '') { G.base = G.yaw = parseFloat(SK.param('yaw', '-22')) * U.DEG; }
  var t0 = U.now();
  S.bakePanorama();
  S.bakeClouds();
  SK.bakeMs = U.now() - t0;
  F.init();
  ST.trainShadowFn = null;

  function step(dt) {
    G.update(dt);
    F.update(dt, G.train, G.t);
    if (G.train) G.train.shutter = 1 / 60;
    var ev = G.events; G.events = [];
    for (var i = 0; i < ev.length; i++) AU.event(ev[i][0], ev[i][1]);
  }
  /* 確かめ用：?t=秒 でその時刻まで進める、?tap=秒 で最初にさわる時刻 */
  var skip = parseFloat(SK.param('t', '0')) || 0, taps = SK.param('tap', '').split(',').filter(function (x) { return x !== ''; }).map(parseFloat);
  if (skip > 0) {
    for (var s = 0; s < skip * 60; s++) {
      if (taps.length && G.t >= taps[0]) { G.tap(-100, -100); taps.shift(); }
      step(1 / 60);
    }
    S.recolor(true);
  }

  var PROF = SK.param('prof', '') ? {} : null, pT = 0;
  function pm(k) { if (!PROF) return; var n = U.now(); PROF[k] = (PROF[k] || 0) + n - pT; pT = n; }
  SK.prof = function () { return PROF; };
  function render() {
    var W = V.W, H = V.H, t = G.t, tr = G.train;
    if (PROF) pT = U.now();
    cam.update();
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    S.drawSky(ctx, W, H); pm('sky');
    S.drawClouds(ctx, W); pm('clouds');
    S.drawPanorama(ctx, W);
    S.drawHorizonHaze(ctx, W); pm('pano');
    ST.drawFar(ctx, t); pm('far');
    ST.drawTracks(ctx); pm('tracks');
    if (tr) TN.drawShadow(ctx, tr, 0.42 * S.pal.sunI);
    F.drawLeaves(ctx, true);
    if (tr) TN.draw(ctx, tr, t); pm('train');
    F.drawDust(ctx);
    ST.drawNearPoles(ctx);
    ST.drawWires(ctx); pm('wires');
    ST.drawNear(ctx, t); pm('near');
    F.drawLeaves(ctx, false);
    if (tr) TN.drawGlare(ctx, tr, t);
    drawUI(t); pm('fx');
  }

  var hintA = 0;
  function drawUI(t) {
    /* はじめ：ホームの床に合図の輪（さわる前だけ） */
    var want = (G.phase === 'wait' && G.idle > 3 && G.taps === 0 && G.passes === 0) ? 1 : 0;
    hintA += (want - hintA) * 0.05;
    F.drawHint(ctx, hintA, t);
    F.drawRings(ctx);
    /* 夜は全体を少し落ちつかせる（周辺を暗く） */
    var vg = 0.18 + 0.2 * S.pal.night;
    var gr = ctx.createRadialGradient(V.W / 2, V.H / 2, Math.min(V.W, V.H) * 0.45, V.W / 2, V.H / 2, Math.max(V.W, V.H) * 0.8);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,12,20,' + vg.toFixed(3) + ')');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, V.W, V.H);
  }

  /* ---------- 入力（どこをさわってもよい） ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    AU.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  document.addEventListener('touchend', function () { AU.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function () { AU.unlock(); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  document.addEventListener('visibilitychange', function () { AU.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = U.now(); ft.length = 0; V.resize(); }
  var fixq = SK.param('fixq', '');   /* 確かめ用：解像度を固定 */
  function adapt(ms, now) {
    if (document.hidden || fixq) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 21 && V.quality > 0.5) { ceil = V.quality * 0.96; setQuality(V.quality * 0.84); }
    else if (avg < 15 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  var atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.25 : 1.3;
    G.tap(Math.random() * V.W, Math.random() * V.H);
  }

  var last = 0;
  SK.stats = { upd: 0, ren: 0, n: 0, frames: [] };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) V.resize(); }
    var a = U.now();
    var steps = speed > 1 ? Math.round(speed) : speed > 0 ? 1 : 0;
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(dt); step(dt); }
    if (G.train) G.train.shutter = Math.min(1 / 45, Math.max(1 / 90, dt));
    S.recolor(false);
    AU.update(dt, G);
    var b = U.now();
    render();
    var c = U.now();
    var st = SK.stats; st.upd += b - a; st.ren += c - b; st.n++;
    st.frames.push(c - a); if (st.frames.length > 600) st.frames.shift();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  SK.render = render;
  /* 確かめ用：時間を進めて描く */
  SK.advance = function (sec) { for (var i = 0; i < Math.round(sec * 60); i++) step(1 / 60); S.recolor(true); if (G.train) G.train.shutter = 1 / 60; render(); };
})(window);
