/* 大型フェリーの出港 — 起動・描く順番・入力・ループ */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, V = FE.view, cam = FE.cam;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var params = (g.location && g.location.search) || '';
  function num(name, def) { var m = new RegExp(name + '=(-?\\d+(\\.\\d+)?)').exec(params); return m ? parseFloat(m[1]) : def; }
  var speed = num('speed', 1), paused = num('pause', 0) > 0;
  if (num('fresh', 0) > 0 && FE.save) FE.save.reset();
  FE.params = { num: num };

  FE.spr.init(); FE.sky.init(); FE.land.init(); FE.water.init(); FE.ship.init();
  FE.ropes.init(); FE.cars.init(); FE.wake.init(); FE.fx.init(); FE.gulls.init(); FE.boats.init();
  var G = FE.game;
  G.init();
  FE.water.update(0); FE.water.forceTint();
  var skip = num('skip', 0);
  if (skip > 0) { for (var s = 0; s < skip * 30; s++) G.update(1 / 30); FE.water.forceTint(); }

  var sky = FE.sky, W = FE.water, HB = FE.harbor, SH = FE.ship;

  /* 水に映る姿（半分の細かさで描いて、ゆらしながら重ねる） */
  var RC = U.canvas(4, 4), rctx = RC.getContext('2d'), RS = 0.5;
  function drawReflection() {
    var d = V.dpr, w = Math.ceil(V.W * d * RS), h = Math.ceil(V.H * d * RS);
    if (RC.width !== w || RC.height !== h) { RC.width = w; RC.height = h; }
    rctx.setTransform(1, 0, 0, 1, 0, 0); rctx.clearRect(0, 0, w, h);
    rctx.setTransform(d * RS, 0, 0, d * RS, 0, 0);
    cam.mirror = true;
    HB.drawQuay(rctx);
    FE.ropes.drawMirror(rctx);
    FE.boats.draw(rctx, false);
    SH.draw(rctx);
    FE.boats.draw(rctx, true);
    FE.gulls.drawPosts(rctx);
    cam.mirror = false;
    var hy = cam.horizonY(), H = V.H, t = W.t;
    var y = Math.max(0, Math.floor(hy)), sl = 2;
    ctx.save();
    ctx.globalAlpha = 0.72;
    while (y < H) {
      var dd = y - hy, amp = 0.4 + dd * 0.018, hh = Math.min(sl + dd * 0.01, 6);
      var dx = Math.sin(y * 0.41 + t * 2.3) * amp + Math.sin(y * 0.137 - t * 1.4) * amp * 0.8;
      ctx.drawImage(RC, 0, y * d * RS, w, hh * d * RS, dx, y, V.W, hh);
      y += hh;
    }
    ctx.restore();
  }

  function render() {
    var d = V.dpr;
    cam.begin();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    sky.drawBack(ctx);
    sky.drawClouds(ctx);
    sky.drawSun(ctx);
    W.drawBase(ctx);
    drawReflection();
    HB.drawLightReflections(ctx, W.t);
    FE.land.drawShoreLights(ctx, W.t, true);
    W.drawRipples(ctx);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    W.drawGlitter(ctx);
    FE.fx.drawRings(ctx);
    FE.land.drawFar(ctx);
    HB.drawGround(ctx);
    FE.land.drawCity(ctx);
    HB.drawFar(ctx);
    HB.drawQuay(ctx);
    HB.drawGangway(ctx);
    FE.cars.drawQuay(ctx);
    FE.wake.draw(ctx);
    FE.ropes.draw(ctx);
    FE.boats.draw(ctx, false);
    SH.draw(ctx);
    FE.wake.drawFront(ctx);
    FE.boats.draw(ctx, true);
    FE.fx.draw(ctx);
    FE.gulls.draw(ctx);
    FE.land.drawShoreLights(ctx, W.t, false);
    HB.drawLights(ctx, W.t);
    SH.drawLights(ctx);
    G.drawHint(ctx);
    FE.fx.drawScreen(ctx);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (G.fade > 0.001) { ctx.fillStyle = 'rgba(0,0,0,' + G.fade.toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
    FE.save.draw(ctx, renderDt);
  }
  var renderDt = 0;

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    FE.audio.unlock();
    var p = pos(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    G.pointerDown(e.pointerId, p.x, p.y);
  }, { passive: false });
  function up(e) { G.pointerUp(e.pointerId); }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  document.addEventListener('touchend', function () { FE.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.2; });
  function doResize() { V.resize(); }
  document.addEventListener('visibilitychange', function () { FE.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる（行ったり来たりしない） ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; doResize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 2500 || ft.length < 40) return;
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
    /* 大きさを変えるとキャンバスが消えるので、変えるのは必ず描く前（黒い1コマを出さない） */
    adapt(dt * 1000, now);
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    if (!paused) for (var s = 0; s < steps; s++) G.update(dt);
    renderDt = dt;
    render();
  }
  g.requestAnimationFrame(frame);
  FE.render = render;
  FE.adaptInfo = function () { return { q: V.quality, dpr: V.dpr, ceil: ceil }; };
})(window);
