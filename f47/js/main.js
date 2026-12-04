/* 潜水艦の浮上 — 起動・描く順番・入力・メインループ・重いときの調整 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, V = SB.view, cam = SB.cam, K = SB.sky, I = SB.island, SE = SB.sea, SUB = SB.sub, F = SB.fx, A = SB.audio, G = SB.game;
  var O = SB.obj, P = SB.scope, L = SB.lens, B = SB.badge;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var t00 = g.performance.now();

  SE.init(); F.init();
  /* 確認用：?ms=N で海の大きな面の細かさを固定 */
  var msFix = parseInt(SB.param('ms', '0'), 10) || 0;
  if (msFix) SE.ms = msFix;
  else SE.ms = (g.innerWidth || 1024) > 1100 ? 6 : 5;
  function doResize() {
    V.resize(); K.resize(); I.resize(); SE.resize(); SUB.resize(); O.resize(); P.layout();
    K.update(G.S, 0, true); I.S = -1; I.update(G.S);
  }
  doResize();
  G.init();
  /* 最初に一度、盛り上がり・泡・波の輪のある海を計算しておく（途中で急に重くならないように） */
  (function warm() {
    var d = SE.dome, keep = { A: d.A, boil: d.boil, slick: d.slick };
    d.A = 2; d.boil = 0.6; d.slick = 0.6;
    d.blobs.push({ X: d.X, Z: d.Z, R: 3, vx: 0, vz: 0, age: 0.5, life: 2, a: 0.4 });
    SE.addRing(d.X, d.Z, { r0: 10, v: 3, lam: 6, amp: 0.2, w: 3, life: 5 });
    SE.addRing(0, 40, { r0: 1, v: 1, lam: 0.6, amp: 0.03, w: 0.4, life: 3 });
    var rings = SE.rings.slice(), blobs = d.blobs.slice();
    for (var k = 0; k < 8; k++) {
      /* 盛り上がり・泡・輪を入れたり消したりして、どの道すじも速く走るようにする */
      d.A = k % 3 === 2 ? 0 : k % 3 === 1 ? 0.05 : 2;
      SE.rings.length = 0; if (k % 2 === 0) for (var r = 0; r < rings.length; r++) SE.rings.push(rings[r]);
      d.blobs.length = 0; if (k % 4 < 2) d.blobs.push(blobs[0]);
      SE.drawBase(ctx, k * 0.1);
    }
    d.A = keep.A; d.boil = keep.boil; d.slick = keep.slick; d.blobs.length = 0; SE.rings.length = 0;
  })();
  SB.startMs = g.performance.now() - t00;

  /* 確認用：?t=秒 でその時刻まで一気に進める、?auto=1 でずっとでたらめにさわる、?speed=N */
  var skip = parseFloat(SB.param('t', '0')) || 0, auto = SB.param('auto', ''), speed = parseFloat(SB.param('speed', '1')) || 1;
  var fixS = SB.param('S', '');
  var atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = auto === 'fast' ? 0.15 : 0.9;
    var ax = Math.random() * cam.W, kind = G.down(ax, Math.random() * cam.H);
    G.up(kind, ax);
  }
  function step(dt) {
    if (auto) autoTap(dt);
    G.update(dt);
    if (fixS !== '') G.S = parseFloat(fixS) || 0;
    SE.update(dt, G.t);
    O.update(dt, G.t);
    F.update(dt, G.t);
    P.update(dt, G);
    L.update(dt);
    B.update(dt);
    holdTick(dt);
  }
  if (skip > 0) {
    while (!SUB.bakeStep(1000)) { }
    for (var s = 0; s < skip * 30; s++) step(1 / 30);
    K.update(G.S, 0, true); I.update(G.S);
  }

  /* ---------- 描く ---------- */
  var st = SB.stats = { upd: 0, ren: 0, macro: 0, n: 0, maxRen: 0 };
  function render(dt) {
    var t = G.t, Sd = G.S;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    K.draw(ctx); K.drawSun(ctx); I.draw(ctx, t);
    var a = g.performance.now();
    SE.drawBase(ctx, t);
    st.macro += g.performance.now() - a;
    I.drawReflection(ctx, t, Math.min(1, SE.calm));
    SUB.drawReflection(ctx, t, Sd, Math.min(2.5, SE.calm));
    SUB.drawShadow(ctx, t);
    SE.drawDetail(ctx, dt);
    F.drawSurface(ctx, t);
    SE.drawSparkles(ctx, dt);
    F.drawBack(ctx);
    O.drawBack(ctx, t);
    SUB.draw(ctx, t, Sd);
    O.drawFront(ctx, t);
    F.drawFront(ctx, t);
    F.drawRainbow(ctx);
    F.drawMist(ctx);
    O.drawAir(ctx, t);
    F.drawGlints(ctx);
    P.capture();
    L.draw(ctx);
    P.draw(ctx, t, G);
    B.draw(ctx);
    if (G.fade > 0.002) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(14,20,34,' + U.smooth(G.fade).toFixed(3) + ')';
      ctx.fillRect(0, 0, cam.W, cam.H);
    }
  }

  /* ---------- 入力：さわる（どこを・何回・どの間隔で）／長押し（潜る）／なでる（波をしずめる・水滴をふく） ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  var ptrs = {};
  canvas.addEventListener('pointerdown', function (e) {
    if (e.cancelable) e.preventDefault();
    A.unlock();
    var p = pos(e);
    var kind = G.down(p.x, p.y);
    ptrs[e.pointerId] = { x0: p.x, y0: p.y, x: p.x, y: p.y, t: 0, kind: kind, hold: false, stroke: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    var q = ptrs[e.pointerId];
    if (!q) return;
    var p = pos(e);
    if (!q.hold && (q.stroke || Math.sqrt((p.x - q.x0) * (p.x - q.x0) + (p.y - q.y0) * (p.y - q.y0)) > 26)) {
      q.stroke = true;
      G.stroke(q.x, q.y, p.x, p.y);
    }
    q.x = p.x; q.y = p.y;
  });
  function endPtr(e) {
    var q = ptrs[e.pointerId];
    A.unlock();
    if (!q) return;
    delete ptrs[e.pointerId];
    if (q.hold) G.holdEnd(q.kind);
    else if (!q.stroke) G.up(q.kind, q.x0, q.y0);
  }
  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);
  /* 0.42秒はなさずにいたら長押し */
  function holdTick(dt) {
    for (var id in ptrs) {
      var q = ptrs[id];
      q.t += dt;
      if (!q.hold && !q.stroke && q.t > 0.42 && (q.kind === 'sea' || q.kind === 'sub')) q.hold = G.holdStart(q.kind) ? true : false;
    }
  }
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { A.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  document.addEventListener('visibilitychange', function () { A.pause(document.hidden); last = 0; });

  /* ---------- 重いときは、海の計算を粗く → 解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function adapt(ms, now) {
    if (document.hidden || msFix || SB.param('q', '')) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3500 || ft.length < 90) return;
    var arr = ft.slice().sort(function (x, y) { return x - y; }), n = arr.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += arr[i];
    avg /= n;
    lastAdapt = now; ft.length = 0;
    if (avg > 21) {
      if (SE.ms < 7) { SE.ms++; SE.resize(); }
      else if (V.quality > 0.55) { ceil = V.quality * 0.95; V.quality *= 0.85; doResize(); }
    } else if (avg < 15 && V.quality < ceil - 0.01) { V.quality = Math.min(ceil, V.quality * 1.1); doResize(); }
  }

  var last = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var k = 0; k < steps; k++) step(dt);
    K.update(G.S, dt); I.update(G.S);
    SUB.bakeStep(4);
    A.update(dt, G.t, SE.calm);
    var t1 = g.performance.now();
    render(dt);
    var t2 = g.performance.now();
    st.upd += t1 - t0; st.ren += t2 - t1; st.n++; st.maxRen = Math.max(st.maxRen, t2 - t1);
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  SB.render = render; SB.step = step;
})(window);
