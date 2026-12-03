/* はしご車の放水 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, V = HS.view, cam = HS.cam, SK = HS.sky, CT = HS.city, GR = HS.ground, T = HS.truck, W = HS.water, G = HS.game, PR = HS.props, PN = HS.panel;
  var canvas = document.getElementById('c');
  V.onResize = function () { PN.layout(); };
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(HS.param('speed', '1')) || 1;

  SK.set(47);
  SK.initClouds(20261203);
  CT.init(52);
  GR.init();
  T.initHoses();
  W.initMist();
  W.hit = PR.hit; W.onLand = PR.land;
  G.init();

  /* 映りこみ用の面（画面の半分の解像度） */
  var refl = U.canvas(4, 4), rctx = refl.getContext('2d'), RS = 0.5;
  function sizeRefl() {
    var w = Math.max(8, Math.round(V.W * V.dpr * RS)), h = Math.max(8, Math.round(V.H * V.dpr * RS));
    if (refl.width !== w || refl.height !== h) { refl.width = w; refl.height = h; }
  }

  /* 確認用：?skip=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(HS.param('skip', '0')) || 0;
  var autotap = HS.param('autotap', '');
  for (var s = 0; s < skip * 30; s++) G.update(1 / 30);

  var lod = 2;
  /* 映りこみ：ぬれている長方形の中だけ、上下さかさの絵を描いて水たまりの形で切りぬく */
  var rq = { x: 0, y: 0, w: 0, h: 0 };
  function renderReflection(q) {
    sizeRefl();
    var k = V.dpr * RS;
    var x0 = Math.max(0, Math.floor(q.x * k) - 1), y0 = Math.max(0, Math.floor(q.y * k) - 1);
    var x1 = Math.min(refl.width, Math.ceil((q.x + q.w) * k) + 1), y1 = Math.min(refl.height, Math.ceil((q.y + q.h) * k) + 1);
    rq.x = x0; rq.y = y0; rq.w = x1 - x0; rq.h = y1 - y0;
    if (rq.w < 1 || rq.h < 1) return false;
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.clearRect(x0, y0, rq.w, rq.h);
    rctx.save();
    rctx.beginPath(); rctx.rect(x0, y0, rq.w, rq.h); rctx.clip();
    cam.my = -1; cam.k = k; cam.ty = 0;
    SK.drawSky(rctx, Math.max(cam.oy, y0 / k), y1 / k);
    CT.drawFarMirror(rctx);
    CT.drawTrees(rctx);
    T.draw(rctx, 0);
    T.drawCones(rctx);
    PR.draw(rctx, true);
    W.draw(rctx, 0, G.t);
    cam.my = 1; cam.k = V.dpr;
    GR.updateMask();
    GR.maskReflection(rctx, k);
    rctx.restore();
    return true;
  }

  function render() {
    var t = G.t;
    cam.my = 1; cam.k = V.dpr; cam.ty = 0;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SK.drawSky(ctx, 0, V.H);
    SK.drawClouds(ctx, t);
    SK.drawBirds(ctx, t, SK.eve * (1 - SK.night * 0.8));
    CT.drawFar(ctx);
    GR.drawGround(ctx);
    T.drawShadows(ctx);
    PR.drawShadows(ctx);
    var wq = GR.wetRect();
    if (wq) {
      GR.drawWet(ctx, 0.5);
      if (renderReflection(wq)) {
        var sc = 1 / RS;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 0.92;
        ctx.drawImage(refl, rq.x, rq.y, rq.w, rq.h, rq.x * sc, rq.y * sc, rq.w * sc, rq.h * sc);
        ctx.globalAlpha = 1;
      }
    }
    CT.drawTrees(ctx);
    CT.drawLamps(ctx, T.ZT + 1, 1e9);
    T.draw(ctx, lod);
    T.drawCones(ctx);
    T.drawHoses(ctx);
    CT.drawLamps(ctx, 0, T.ZT + 1);
    PR.draw(ctx, false);
    W.draw(ctx, lod, t);
    W.drawMist(ctx, t, G.bowK);
    PR.drawFx(ctx);
    CT.drawLampGlow(ctx);
    T.drawGlow(ctx);
    drawGrade();
    drawUI();
  }

  /* 夕方〜たそがれ：全体を少しだけ暗く・あたたかく */
  function drawGrade() {
    var n = SK.night;
    if (n < 0.01) return;
    cam.screen(ctx);
    ctx.fillStyle = 'rgba(20,24,58,' + (0.22 * n).toFixed(3) + ')';
    ctx.fillRect(0, 0, V.W, V.H);
  }

  /* さわる場所の合図（文字は使わない） */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  function drawUI() {
    var i;
    cam.screen(ctx);
    if (G.phase === 'idle' && G.idleT > 1.6 && G.taps === 0) {
      var b = T.screenBox(), cx = (b.x0 + b.x1) * 0.5, cy = (b.y0 + b.y1) * 0.5, rr = Math.max(50, (b.x1 - b.x0) * 0.42);
      for (i = 0; i < 2; i++) {
        var u = ((G.t * 0.55 + i * 0.5) % 1);
        ring(cx, cy, rr * (0.9 + u * 0.5), 0.42 * (1 - u) * U.sstep(1.6, 2.6, G.idleT), 3);
      }
    }
    for (i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t / 0.9;
      ring(q.x, q.y, 14 + 46 * U.easeOut(k), 0.42 * (1 - k), 2.5);
    }
    /* 直せる所の合図 */
    var hs = G.hotspots();
    for (i = 0; i < hs.length; i++) {
      var h = hs[i], u2 = (G.t * 0.8 + i * 0.3) % 1;
      ring(h.x, h.y, h.r * (0.55 + 0.45 * u2), 0.6 * (1 - u2), 3);
    }
    PN.draw(ctx, G.t);
    PN.drawDay(ctx, G.t);
    PN.drawBook(ctx, G.phase === 'idle' ? U.sat(G.idleT * 2) * (1 - G.fade) : 0);
    cam.screen(ctx);
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(220,234,248,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    HS.audio.unlock();
    var p = pos(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    if (PN.down(e.pointerId, p.x, p.y)) return;
    G.tap(p.x, p.y, e.pointerId);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    var p = pos(e);
    G.drag(p.x, p.y, e.pointerId);
  });
  function upP(e) { HS.audio.unlock(); PN.up(e.pointerId); G.release(e.pointerId); }
  document.addEventListener('touchend', function () { HS.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', upP);
  canvas.addEventListener('pointercancel', upP);
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  document.addEventListener('visibilitychange', function () { HS.audio.pause(document.hidden); last = 0; });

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
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    else if (avg > 24 && lod > 1) { lod--; lastAdapt = now; ft.length = 0; }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  /* 確認用：子どもが適当にさわり続ける（パネルのボタンも、場面も） */
  var atT = 0, atPid = 900, atUp = [];
  function autoTap(dt) {
    for (var i = atUp.length - 1; i >= 0; i--) { atUp[i].t -= dt; if (atUp[i].t <= 0) { PN.up(atUp[i].id); G.release(atUp[i].id); atUp.splice(i, 1); } }
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.3 : 1.3;
    var id = atPid++, x, y;
    if (Math.random() < 0.45) {
      var ks = Object.keys(PN.btns), b = PN.btns[ks[Math.floor(Math.random() * ks.length)]];
      x = b.x; y = b.y;
    } else { x = Math.random() * V.W; y = Math.random() * V.H; }
    if (!PN.down(id, x, y)) G.tap(x, y, id);
    atUp.push({ id: id, t: Math.random() < 0.2 ? 1.5 : 0.08 });
  }

  var last = 0;
  HS.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) V.resize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(dt); G.update(dt); }
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = HS.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  HS.render = render;
  HS.lod = function (l) { if (l !== undefined) lod = l; return lod; };
})(window);
