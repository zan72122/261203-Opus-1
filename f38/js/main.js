/* 風車 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, V = WF.view, cam = WF.cam, SK = WF.sky, CL = WF.clouds, LD = WF.land,
    TB = WF.turbines, W = WF.wind, G = WF.game, A = WF.audio;
  var canvas = document.getElementById('c');
  var t0b = g.performance.now();
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(WF.param('speed', '1')) || 1;

  SK.init();
  LD.init(38);
  LD.build();
  CL.init(3801);
  TB.init(5);
  G.init();
  var pal = SK.pal(0);
  CL.tintAll(pal);
  WF.bootMs = g.performance.now() - t0b;

  /* 確認用：?skip=秒 で、その時間まで先に進めておく。?autoswipe=1 で子どもがなぞり続けるまね */
  var skip = parseFloat(WF.param('skip', '0')) || 0;
  var autoswipe = WF.param('autoswipe', '');
  function step(dt) {
    G.update(dt);
    TB.update(dt, W, G.t);
    CL.update(dt, W.speed, W.dir);
    pal = SK.pal(G.S);
  }
  if (skip > 0) {
    for (var s = 0; s < skip * 30; s++) { if (autoswipe) autoSwipe(1 / 30); step(1 / 30); }
    CL.tintAll(pal);
    LD.tintAll(pal);
  }

  /* ---------- 描く ---------- */
  function render() {
    var t = G.t, k;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SK.draw(ctx, pal, t);
    SK.drawSun(ctx, pal);
    CL.draw(ctx, pal);
    for (k = 0; k < LD.layers.length; k++) {
      LD.drawLayer(ctx, k, pal, W.drawSheens);
      LD.drawLights(ctx, k, pal, t);
      TB.drawLayer(ctx, k, pal, t);
    }
    LD.drawGrass(ctx, pal, W, t);
    W.drawAir(ctx, pal);
    W.drawHint(ctx, t, G.hintA);
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(226,236,246,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* 近くの大きな風車の羽根が、塔の前を通るときの音の大きさ */
  function swishAmount() {
    var sum = 0, list = TB.byLayer[4] || [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i], rpm = t.om * 60 / U.TAU;
      if (rpm < 1) continue;
      var a = 0;
      for (var b = 0; b < 3; b++) {
        var d = U.wrapA(t.th + b * U.TAU / 3 + Math.PI / 2);
        a += Math.exp(-d * d / (2 * 0.32 * 0.32));
      }
      sum += a * Math.pow(rpm / 19, 1.6) * 0.6;
    }
    return Math.min(1, sum);
  }

  /* ---------- 入力（なぞる。どこをさわってもよい） ---------- */
  var ptrs = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    A.unlock();
    var p = pos(e);
    G.touch();
    ptrs[e.pointerId] = { tr: W.down(p.x, p.y), tm: g.performance.now() };
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    var q = ptrs[e.pointerId];
    if (!q) return;
    e.preventDefault();
    var p = pos(e), now = g.performance.now(), dt = Math.max(0.008, (now - q.tm) / 1000);
    q.tm = now;
    var v = W.move(q.tr, p.x, p.y, dt);
    if (v > 0) { G.touch(); if (v > 300) A.whoosh(U.sat(v / 2500), p.x / V.W * 2 - 1); }
  }, { passive: false });
  function up(e) { var q = ptrs[e.pointerId]; if (q) { W.up(q.tr); delete ptrs[e.pointerId]; } A.unlock(); }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { A.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  function doResize() { V.resize(); LD.build(); LD.tintAll(pal); CL.place(); }
  document.addEventListener('visibilitychange', function () { A.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); LD.build(); LD.tintAll(pal); }
  var noAdapt = WF.param('noadapt', '') !== '';
  function adapt(ms, now) {
    if (document.hidden || noAdapt) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.84); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  /* 確認用：子どもが空を適当になぞり続ける */
  var asT = 0, asTr = null, asP = null, asV = null, asLeft = 0;
  function autoSwipe(dt) {
    if (asTr) {
      asLeft -= dt;
      asP.x += asV.x * dt; asP.y += asV.y * dt;
      W.move(asTr, asP.x, asP.y, dt);
      if (asLeft <= 0) { W.up(asTr); asTr = null; }
      return;
    }
    asT -= dt; if (asT > 0) return;
    asT = autoswipe === 'fast' ? 0.25 : 1.4;
    G.touch();
    asP = { x: Math.random() * V.W * 0.6 + V.W * 0.1, y: Math.random() * cam.hy * 0.8 + 20 };
    var a = (Math.random() - 0.5) * 1.2 + (Math.random() < 0.8 ? 0 : Math.PI);
    var sp = 600 + Math.random() * 900;
    asV = { x: Math.cos(a) * sp, y: Math.sin(a) * sp };
    asLeft = 0.25 + Math.random() * 0.35;
    asTr = W.down(asP.x, asP.y);
  }

  var last = 0;
  WF.stats = { upd: 0, ren: 0, n: 0, max: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s2 = 0; s2 < steps; s2++) { if (autoswipe) autoSwipe(dt); step(dt); }
    CL.tint(pal, 2);
    LD.tint(pal, 2);
    A.update(dt, W.speed, G.S, swishAmount(), G.t);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = WF.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++; st.max = Math.max(st.max, t2 - t1);
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  WF.render = render;
  WF.step = step;
})(window);
