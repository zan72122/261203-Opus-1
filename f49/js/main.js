/* からくり時計台 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, V = KT.view, L = KT.L, cam = KT.cam, SC = KT.scene, T = KT.tower;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var GM = KT.game, F = KT.figs;
  var Sfix = parseFloat(KT.param('S', '-1'));
  var lampFix = parseFloat(KT.param('lamp', '-1'));
  var skip = parseFloat(KT.param('t', '0')) || 0;

  function bakeAll() {
    var t0 = g.performance.now();
    SC.bake();
    var s = Math.min(110, L.k * V.dpr0 * 1.6);
    T.bakeAll(s);
    KT.bakeMs = g.performance.now() - t0;
  }
  bakeAll();
  GM.init();
  GM.camY = L.H / 2;
  if (KT.birds) KT.birds.init();
  if (skip > 0) GM.skip(skip);

  var DOLLK = 1.42;
  var t = 0;
  function setCam() {
    cam.zoom = GM.camZ; cam.x = L.W / 2; cam.y = GM.camY;
    cam.clamp();
  }
  function render(dt) {
    var S = Sfix >= 0 ? Sfix : GM.S;
    var P = SC.pal(S);
    var lamps = lampFix >= 0 ? lampFix : (Sfix >= 0 ? U.sstep(1.45, 1.9, S) : GM.lamps);
    var st = GM.st, i;
    setCam();
    cam.apply(ctx);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SC.drawSky(ctx, P);
    SC.drawClouds(ctx, P, t, dt);
    SC.drawGround(ctx, P);
    SC.drawBuildings(ctx, P, lamps);
    T.drawBody(ctx, P, lamps);
    /* 時計台の動く部分 */
    T.apply(ctx);
    F.setLight(P, lamps);
    F.drawGears(ctx, GM.gearA, GM.esc, lamps);
    F.drawHands(ctx, GM.minutes);
    F.drawDoorsBack(ctx, st);
    if (st.trumpZ > -0.58) {
      ctx.save(); ctx.beginPath(); T.archPath(ctx, 0, T.G.stage.floor, T.G.ctr.spring, T.G.ctr.hw); ctx.clip();
      F.useTint('s');
      F.drawDoll(ctx, 'trumpet', -0.34, st.trumpZ, 0.12, { t: GM.t, raise: st.trumpRaise, side: -1, col: [0.75, 0.12, 0.12], flag: [0.12, 0.2, 0.55], ph: st.beat }, DOLLK);
      F.drawDoll(ctx, 'trumpet', 0.34, st.trumpZ, -0.12, { t: GM.t, raise: st.trumpRaise, side: 1, col: [0.14, 0.24, 0.58], flag: [0.75, 0.12, 0.12], ph: st.beat }, DOLLK);
      ctx.restore();
    }
    F.drawDoorsCenter(ctx, st);
    if (GM.phase === 'show') {
      var ds = st.dolls.slice().sort(function (a, b) { return a.z - b.z; });
      for (i = 0; i < ds.length; i++) {
        var d = ds[i];
        F.useTint('s');
        if (d.z < 0.3) {
          ctx.save(); ctx.beginPath();
          T.archPath(ctx, d.side * T.G.side.x, T.G.stage.floor, T.G.side.spring, T.G.side.hw);
          ctx.rect(-6, -14.0 - 3, 12, 3 - (T.G.stage.floor - 12.85));
          ctx.clip();
        }
        F.drawDoll(ctx, d.type, d.x, d.z, d.psi, { t: d.t, ph: st.beat, spin: d.spin }, DOLLK);
        if (d.z < 0.3) ctx.restore();
      }
    }
    F.drawBalcony(ctx, lamps);
    F.drawBells(ctx, st, lamps);
    if (KT.birds) KT.birds.drawTower(ctx, P);
    drawHint();
    cam.apply(ctx);
    SC.drawTrees(ctx, P, t);
    SC.drawLamps(ctx, P, lamps);
    SC.drawLampGlow(ctx, lamps);
    if (KT.birds) KT.birds.drawFree(ctx, P);
    drawVignette(P);
    drawRipples();
  }
  /* 写真のような周辺のかげり */
  var vig = null, vigW = 0, vigH = 0;
  function drawVignette(P) {
    ctx.save(); ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    if (!vig || vigW !== L.W || vigH !== L.H) {
      vigW = L.W; vigH = L.H;
      var r = Math.sqrt(L.W * L.W + L.H * L.H) * 0.5;
      vig = ctx.createRadialGradient(L.W / 2, L.H * 0.45, r * 0.45, L.W / 2, L.H * 0.45, r * 1.05);
      vig.addColorStop(0, 'rgba(20,20,40,0)'); vig.addColorStop(1, 'rgba(20,20,40,0.22)');
    }
    ctx.fillStyle = vig; ctx.fillRect(0, 0, L.W, L.H);
    ctx.restore();
  }

  /* さわる合図：文字盤のまわりに、やさしく広がる輪（文字は使わない） */
  function drawHint() {
    var a = GM.hintA;
    if (a < 0.01) return;
    var R = T.G.clock.rb, cy = -T.G.clock.h;
    for (var i = 0; i < 2; i++) {
      var u = (GM.t * 0.55 + i * 0.5) % 1;
      ctx.strokeStyle = 'rgba(255,250,235,' + (0.55 * a * (1 - u)).toFixed(3) + ')';
      ctx.lineWidth = 0.09;
      ctx.beginPath(); ctx.arc(0, cy, R * (1.04 + u * 0.4), 0, Math.PI * 2); ctx.stroke();
    }
  }
  function drawRipples() {
    ctx.save();
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    for (var i = 0; i < GM.ripples.length; i++) {
      var q = GM.ripples[i], k = q.t / 1.0;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(q.x, q.y, 12 + 50 * U.easeOut(k), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (KT.audio) KT.audio.unlock();
    var p = pos(e);
    GM.tap(p.x, p.y);
  }, { passive: false });
  document.addEventListener('touchend', function () { if (KT.audio) KT.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function () { if (KT.audio) KT.audio.unlock(); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });
  document.addEventListener('visibilitychange', function () { if (KT.audio) KT.audio.pause(document.hidden); last = 0; });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  function doResize() {
    var oy = (GM.camY - L.H / 2) / L.H;
    V.resize(); bakeAll();
    GM.camY = L.H / 2 + oy * L.H;
    if (KT.birds) KT.birds.relayout();
  }

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  var qFix = parseFloat(KT.param('q', '0')) || 0;
  if (qFix > 0) { V.quality = qFix; V.resize(); }
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); }
  function adapt(ms, now) {
    if (document.hidden || qFix > 0) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.84); }
    else if (avg < 17.5 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }
  var autotap = KT.param('autotap', '');
  var speed = Math.max(1, Math.round(parseFloat(KT.param('speed', '1')) || 1));
  var atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.3 : 1.2;
    GM.tap(Math.random() * V.W, Math.random() * V.H);
  }

  var last = 0;
  KT.stats = { ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    for (var sp = 0; sp < speed; sp++) {
      if (autotap) autoTap(dt);
      GM.update(dt);
      if (KT.birds) KT.birds.update(dt);
    }
    if (KT.audio) KT.audio.update(dt, GM);
    var t1 = g.performance.now();
    render(dt);
    var t2 = g.performance.now();
    KT.stats.upd = (KT.stats.upd || 0) + t1 - t0;
    KT.stats.ren += t2 - t1; KT.stats.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  KT.render = render;
})(window);
