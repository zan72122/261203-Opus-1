/* ジェットコースター — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, V = JC.view, cam = JC.cam, TR = JC.track, SC = JC.scene, D = JC.draw, G = JC.game;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(JC.param('speed', '1')) || 1;
  var t0 = g.performance.now();

  TR.build();
  D.initTrack();
  SC.init();
  G.init();
  JC.bootMs = g.performance.now() - t0;

  /* 確認用：?t=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(JC.param('t', '0')) || 0;
  var autotap = JC.param('autotap', '');
  function step(dt) {
    G.update(dt);
    SC.t = G.t;
    D.chainPhase = (D.chainPhase + JC.trainCfg.chain * dt * (anyChain() ? 1 : 0)) % 1000;
  }
  function anyChain() { for (var i = 0; i < G.trains.length; i++) if (G.trains[i].chainOn && G.trains[i].v < 4) return true; return false; }
  if (skip > 0) for (var s = 0; s < skip * 60; s++) step(1 / 60);

  function render() {
    var W = V.W, H = V.H;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SC.drawSky(ctx);
    SC.drawFar(ctx);
    SC.drawGround(ctx);
    SC.drawShadows(ctx);
    D.projectTrack();
    D.frameSetup();
    D.drawShadows(ctx, G.trains);
    D.begin();
    D.pushTrack();
    D.pushSupports();
    SC.push(D);
    for (var i = 0; i < G.trains.length; i++) D.pushTrain(G.trains[i]);
    D.flush(ctx);
    drawUI();
  }
  for (var k in SC.kinds) D.kinds[k] = SC.kinds[k];

  /* 合図（文字は使わない） */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  function drawUI() {
    var t = G.t, i;
    /* はじめ：駅の列車のまわりに、やさしく広がる輪 */
    if (!G.started && t > 1.5) {
      var p = G.featureScreen(), rr = U.clamp(8 * cam.f / Math.max(5, p.d), 40, 170);
      for (i = 0; i < 2; i++) {
        var u = ((t * 0.55 + i * 0.5) % 1);
        ring(p.x, p.y, rr * (0.75 + u * 0.5), 0.42 * (1 - u) * U.sstep(1.5, 2.5, t), 3);
      }
    }
    for (i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t;
      ring(q.x, q.y, 14 + 50 * U.easeOut(k), 0.45 * (1 - k), 2.5);
    }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    JC.audio.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  document.addEventListener('touchend', function () { JC.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function () { JC.audio.unlock(); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  document.addEventListener('visibilitychange', function () { JC.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  var fixedQ = parseFloat(JC.param('q', '0')) || 0;
  if (fixedQ) { V.quality = fixedQ; V.resize(); }
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); }
  function adapt(ms, now) {
    if (document.hidden || fixedQ) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.84); }
    else if (avg < 17.5 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  var atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.3 : 1.3;
    G.tap(Math.random() * V.W, Math.random() * V.H);
  }

  var last = 0;
  JC.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) V.resize(); }
    var a = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(dt); step(dt); }
    JC.audio.update(dt, G);
    var b = g.performance.now();
    render();
    var c = g.performance.now();
    var st = JC.stats; st.upd += b - a; st.ren += c - b; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  JC.render = render; JC.step = step;
})(window);
