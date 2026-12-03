/* 輪転印刷機 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, V = RP.view, cam = RP.cam, H = RP.hall, P = RP.press, DL = RP.del, G = RP.game, W = RP.web;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(RP.param('speed', '1')); if (!(speed >= 0)) speed = 1;

  H.init();
  G.init();

  /* 確認用：?skip=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(RP.param('skip', '0')) || 0;
  var autotap = RP.param('autotap', ''), atT = 0;
  var tapAt = parseFloat(RP.param('tap', '-1'));
  if (tapAt >= 0 && tapAt < 0.01) G.tap(V.W * 0.5, V.H * 0.5);
  if (skip > 0) {
    for (var s = 0; s < skip * 30; s++) {
      if (tapAt > 0 && Math.abs(G.t - tapAt) < 0.017) G.tap(V.W * 0.5, V.H * 0.5);
      if (autotap) autoTap(1 / 30);
      G.update(1 / 30);
    }
  }

  /* 描く物の順番：奥 → 機械の列（カメラから x がはなれている物から）→ 手前 */
  var objs = P.objects().concat(DL.objects());
  function dist(o) { return cam.x < o.x0 ? o.x0 - cam.x : cam.x > o.x1 ? cam.x - o.x1 : 0; }
  function render() {
    var Wd = V.W, Hd = V.H;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var sk = RP.dbgSkip || {};
    if (!sk.back) H.drawBack(ctx); else { ctx.fillStyle = '#777'; ctx.fillRect(0, 0, Wd, Hd); }
    if (!sk.shadow) P.drawShadows(ctx);
    var xa = cam.unx(-Wd * 0.3, 0), xb = cam.unx(Wd * 1.3, 0);
    var list = [];
    for (var i = 0; i < objs.length; i++) { var o = objs[i]; if (o.x1 < xa - 2 || o.x0 > xb + 2) continue; o.d = dist(o); list.push(o); }
    list.sort(function (a, b) { return b.d - a.d; });
    if (!sk.objs) for (i = 0; i < list.length; i++) list[i].f(ctx);
    if (!sk.front) { DL.drawWaste(ctx); P.drawConsole(ctx); H.drawFront(ctx); }
    if (!sk.dust) H.drawDust(ctx, G.t);
    /* 夕方の色合いは、壁・床・物の色（RP.light）に直接まぜてある（全面に重ねる塗りは重いので使わない） */
    drawUI();
  }

  /* さわる場所の合図（文字は使わない） */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  function drawUI() {
    var t = G.t, i;
    /* はじめ：ロールのまわりに、やさしく広がる輪 */
    if (G.phase === 'calm' && G.pt > 2.2 && G.taps === 0) {
      var r = RP.layout.roll, cx = cam.sx(r.x, -0.5), cy = cam.sy(r.y, -0.5), rr = P.rollR * cam.k(-0.5);
      for (i = 0; i < 2; i++) {
        var u = ((t * 0.55 + i * 0.5) % 1);
        ring(cx, cy, rr * (1.05 + u * 0.5), 0.42 * (1 - u) * U.sstep(2.2, 3.2, G.pt), 3);
      }
    }
    for (i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t / 0.9;
      ring(q.x, q.y, 14 + 46 * U.easeOut(k), 0.45 * (1 - k), 2.5);
    }
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(236,236,230,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    RP.audio.unlock();
    var p = pos(e);
    G.tap(p.x, p.y);
  }, { passive: false });
  document.addEventListener('touchend', function () { RP.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function () { RP.audio.unlock(); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  document.addEventListener('visibilitychange', function () { RP.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.84); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  /* 確認用：子どもが適当にさわり続ける */
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.25 : 1.2;
    G.tap(Math.random() * V.W, Math.random() * V.H);
  }

  var last = 0;
  RP.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) V.resize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : speed > 0 ? 1 : 0;
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(dt); G.update(dt); }
    RP.audio.update(dt, W.v, P.run);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = RP.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  RP.render = render;
})(window);
