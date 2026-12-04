/* 輪転印刷機 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, V = RP.view, cam = RP.cam, H = RP.hall, P = RP.press, DL = RP.del, G = RP.game, W = RP.web;
  var IK = RP.ink, TR = RP.trb, GL = RP.gal, UI = RP.ui;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(RP.param('speed', '1')); if (!(speed >= 0)) speed = 1;

  H.init();
  G.init();

  /* 確認用：?skip=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(RP.param('skip', '0')) || 0;
  var autotap = RP.param('autotap', ''), atT = 0;
  if (RP.param('fresh', '')) { try { g.localStorage.removeItem('f37.rinten.gallery.v1'); } catch (e) { } GL.items = {}; }
  RP.step = function (n, dt) { for (var s = 0; s < n; s++) { if (autotap) autoTap(dt); UI.update(dt); G.update(dt); } };
  if (skip > 0) RP.step(Math.round(skip * 30), 1 / 30);

  /* 描く物の順番：奥 → 機械の列（カメラから x がはなれている物から）→ 手前 */
  var objs = P.objects().concat(DL.objects());
  function dist(o) { return cam.x < o.x0 ? o.x0 - cam.x : cam.x > o.x1 ? cam.x - o.x1 : 0; }
  function render() {
    var Wd = V.W, Hd = V.H;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var sk = RP.dbgSkip || {};
    if (!sk.back) H.drawBack(ctx); else { ctx.fillStyle = '#777'; ctx.fillRect(0, 0, Wd, Hd); }
    GL.drawWall(ctx);
    if (!sk.shadow) P.drawShadows(ctx);
    IK.drawPuddles(ctx);
    var xa = cam.unx(-Wd * 0.3, 0), xb = cam.unx(Wd * 1.3, 0);
    var list = [];
    for (var i = 0; i < objs.length; i++) { var o = objs[i]; if (o.x1 < xa - 2 || o.x0 > xb + 2) continue; o.d = dist(o); list.push(o); }
    list.sort(function (a, b) { return b.d - a.d; });
    if (!sk.objs) for (i = 0; i < list.length; i++) list[i].f(ctx);
    if (!sk.front) { DL.drawWaste(ctx); P.drawConsole(ctx); IK.drawCart(ctx); TR.drawFront(ctx); H.drawFront(ctx); }
    IK.drawAir(ctx);
    GL.drawFly(ctx);
    if (!sk.dust) H.drawDust(ctx, G.t);
    /* 夕方の色合いは、壁・床・物の色（RP.light）に直接まぜてある（全面に重ねる塗りは重いので使わない） */
    UI.draw(ctx);
  }

  /* ---------- 入力（指ごとに：さわる・なぞる・押しつづける） ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    RP.audio.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    var p = pos(e);
    UI.down(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) { var p = pos(e); UI.move(e.pointerId, p.x, p.y); });
  function up(e) { RP.audio.unlock(); UI.up(e.pointerId); }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', function (e) { UI.up(e.pointerId); });
  document.addEventListener('touchend', function () { RP.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  document.addEventListener('visibilitychange', function () { RP.audio.pause(document.hidden); last = 0; if (document.hidden) UI.cancelAll(); });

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

  /* 確認用：子どもが適当にさわり続ける（ときどき長押し・なぞる） */
  var atHold = 0;
  function autoTap(dt) {
    if (atHold > 0) { atHold -= dt; if (atHold <= 0) UI.up(99); return; }
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.25 : 1.2;
    var x = Math.random() * V.W, y = Math.random() * V.H;
    UI.down(99, x, y);
    if (Math.random() < 0.15) { UI.move(99, x + (Math.random() - 0.5) * 300, y); }
    if (Math.random() < 0.2) atHold = 0.3 + Math.random() * 1.5; else UI.up(99);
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
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(dt); UI.update(dt); G.update(dt); }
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
