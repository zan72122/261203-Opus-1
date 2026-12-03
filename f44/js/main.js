/* 飛行機の離陸 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, V = AP.view, cam = AP.cam, SK = AP.sky, CL = AP.clouds, W = AP.world, PL = AP.plane, G = AP.game;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(AP.param('speed', '1')) || 1;

  SK.update(3.6);
  W.init();
  CL.init();
  G.init();
  CL.bakeAll();

  /* 確認用：?skip=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(AP.param('skip', '0')) || 0;
  var autotap = AP.param('autotap', '');
  function step(dt) {
    G.update(dt);
    /* さわって急がせると、エンジンの音も少し高くなる */
    if (AP.audio) AP.audio.record(G.t, PL.x, PL.y, PL.z, Math.min(1.04, G.n1 + G.boost * 0.05));
  }
  if (skip > 0) {
    for (var s = 0; s < skip * 30; s++) { step(1 / 30); CL.update(1 / 30, 0); }
    CL.bakeAll();
  }

  var pcen = [0, 0, 0];
  function render() {
    var t = G.t, night = SK.pal.night;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SK.render(ctx);
    SK.drawStars(ctx, t);
    SK.drawVenus(ctx, W.glow);
    var hz = cam.horizonY();
    SK.drawSun(ctx, hz + 1);
    /* 雲：飛行機より遠いものを先に */
    CL.prepare();
    var air = PL.y > 30, pd = air ? PL.depth() : 1e9;
    CL.draw(ctx, air ? pd : -1, 1e12);
    W.drawSkyline(ctx);
    W.drawCity(ctx, t, night);
    W.drawGrass(ctx, night);
    W.drawGround(ctx, night);
    W.drawSlabs(ctx, night);
    W.drawApronLines(ctx);
    W.drawPools(ctx, night);
    W.drawBuildings(ctx, night, t);
    W.drawCars(ctx, lastDt, night);
    W.drawSock(ctx, t);
    /* 飛行機（動く1機とゲートの3機）と灯火を、遠いものから順に重ねる */
    var pdep = PL.depth();
    PL.center(pcen);
    var cover = air ? CL.cover(pcen[0], pcen[1], pcen[2]) : 0;
    var objs = parkedList(t);
    objs.push([pdep, null]);
    objs.sort(function (a, b) { return b[0] - a[0]; });
    var prev = 1e9;
    for (var oi = 0; oi < objs.length; oi++) {
      W.drawLights(ctx, t, night, objs[oi][0], prev, G);
      if (objs[oi][1]) PL.drawOther(ctx, t, W, objs[oi][1]);
      else {
        /* 地上で力いっぱい回っているときは、うしろの景色がゆらぐ */
        if (PL.y < 40) PL.drawHaze(ctx, t, U.sat((G.n1 - 0.55) / 0.35) * (1 - PL.y / 40));
        /* 雲の中に入ると、うすく見える */
        PL.draw(ctx, t, W, 1 - cover * 0.9);
      }
      prev = objs[oi][0];
    }
    W.drawLights(ctx, t, night, 0, prev, G);
    if (air) { CL.draw(ctx, -1, pd); PL.cloudGlow(ctx, t, W, cover); }
    drawUI();
  }

  var pk = {};
  /* 画面に入っているゲートの飛行機と、その奥行き */
  function parkedList(t) {
    var list = W.parked, ds = [];
    for (var i = 0; i < list.length; i++) { cam.proj(list[i].x, 5, list[i].z, pk); if (pk.s > 0 && pk.x > -400 && pk.x < cam.W + 400) ds.push([pk.d, list[i]]); }
    return ds;
  }
  var lastDt = 0.016;

  /* さわったところの合図（文字は使わない） */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  var pp = {};
  function drawUI() {
    var t = G.t, i;
    /* はじめ：飛行機のまわりに、やさしく広がる輪 */
    if (G.phase === 'wait' && G.t > 1.8 && G.taps === 0) {
      PL.center(pcen); cam.proj(pcen[0], pcen[1], pcen[2], pp);
      var rr = Math.max(50, PL.screenSize().size * 0.42);
      for (i = 0; i < 2; i++) {
        var u = ((t * 0.55 + i * 0.5) % 1);
        ring(pp.x, pp.y, rr * (0.9 + u * 0.5), 0.36 * (1 - u) * U.sstep(1.8, 2.8, t), 3);
      }
    }
    for (i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t / 0.9;
      ring(q.x, q.y, 14 + 46 * U.easeOut(k), 0.4 * (1 - k), 2.5);
    }
    /* 次の飛行機へ：やわらかな夕方の色でつなぐ */
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(46,40,72,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    AP.audio.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { AP.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function () { AP.audio.unlock(); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  function doResize() { V.resize(); SK.resize(); }
  document.addEventListener('visibilitychange', function () { AP.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); SK.resize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  /* 確認用：子どもが適当にさわり続ける */
  var atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.3 : 1.2;
    G.tap(Math.random() * V.W, Math.random() * V.H);
  }

  var last = 0;
  AP.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now; lastDt = dt;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s2 = 0; s2 < steps; s2++) { if (autotap) autoTap(dt); step(dt); }
    CL.update(dt * steps, 2);
    AP.audio.update(dt, G.t);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = AP.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  AP.render = render;
  AP.step = step;
})(window);
