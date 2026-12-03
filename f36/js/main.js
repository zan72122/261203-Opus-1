/* 天文台の望遠鏡 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam, SKY = OB.sky, LD = OB.land, D = OB.dome, SAT = OB.saturn, G = OB.game;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(OB.param('speed', '1')) || 1;

  SKY.init();
  function sizeAll() {
    V.resize(); SKY.resize(); LD.resize(); D.aim();
    D.build();
    SAT.prepare(SAT.fieldR() * 0.345 * V.dpr);
  }
  sizeAll();
  D.bakeStep(1e9);          /* 最初の1枚（夕方）はすぐに */
  G.init();
  var pal = SKY.pal(0);

  /* 確認用：?skip=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(OB.param('skip', '0')) || 0;
  var autotap = OB.param('autotap', '');
  var fixq = OB.param('fixq', '');
  function step(dt) { G.update(dt); pal = SKY.pal(G.S); }
  if (skip > 0) {
    D.bakeAll(); SAT.step(1e9);
    for (var s = 0; s < skip * 30; s++) step(1 / 30);
  }

  function renderOutside() {
    var t = G.t;
    SKY.drawSky(ctx, pal);
    SKY.drawMilkyWay(ctx, pal);
    SKY.drawStars(ctx, pal, t);
    SKY.drawMoon(ctx, pal);
    SKY.drawSaturn(ctx, pal, t, G.eyeK);
    SKY.drawSun(ctx, pal);
    SKY.drawClouds(ctx, pal, t);
    SKY.drawMeteors(ctx);
    LD.drawFar(ctx, pal, t);
    LD.drawHill(ctx, pal, t);
    D.draw(ctx, pal, t);
    LD.drawFore(ctx, pal, t);
    SKY.dither(ctx);
  }

  function render() {
    var W = V.W, H = V.H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var ek = G.eyeK;
    if (ek < 0.999) renderOutside();
    if (ek > 0.001) {
      /* 望遠鏡の視界：まわりが黒くなり、まるい視野の中に土星 */
      var e1 = U.sstep(0, 0.6, ek), e2 = U.sstep(0.35, 1, ek);
      var Rf = SAT.fieldR(), diag = Math.sqrt(W * W + H * H);
      var cx = cam.ecx, cy = cam.ecy, hr = U.lerp(diag * 1.1, Rf, U.easeOut(e1));
      ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.rect(-10, -10, W + 20, H + 20); ctx.arc(cx, cy, hr, 0, U.TAU, true);
      ctx.globalAlpha = Math.min(1, e1 * 1.6);
      ctx.fill('evenodd');
      ctx.globalAlpha = 1;
      if (ek >= 0.999) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
      var grow = 0.04 + 0.96 * U.easeOut(e2);
      var blur = G.phase === 'eye' ? 0.3 * (1 - U.sstep(0.2, 1.8, G.eyeT)) : 0.3 * (1 - e2 * 0.3);
      if (G.phase === 'back') blur = 0.12 * (1 - e2);
      SAT.draw(ctx, e2, grow, blur, G.t, cx, cy);
    }
    drawUI();
  }

  /* ---------- 合図（文字は使わない） ---------- */
  function glow(x, y, r, a) {
    var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,250,230,' + a.toFixed(3) + ')');
    gr.addColorStop(0.35, 'rgba(255,240,200,' + (a * 0.35).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(255,230,180,0)');
    ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function drawUI() {
    var t = G.t, i;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    /* はじめ：ドームのふちを、光の粒がなぞってみせる */
    if ((G.phase === 'dusk' || (G.phase === 'open' && !G.touched)) && t > 2.5) {
      var a = U.sstep(2.5, 3.5, t) * (G.phase === 'open' ? 1 - U.sat(G.P * 6) : 1);
      if (a > 0.01) {
        var u = (t * 0.42) % 1.25;
        for (var k = 0; k < 10; k++) {
          var uu = u - k * 0.018;
          if (uu < 0 || uu > 1) continue;
          var q = D.outline(uu, 1.1), sx = cam.tx(q.x, 1), sy = cam.ty(q.y, 1);
          glow(sx, sy, 20 - k * 1.2, a * (1 - k / 10) * 0.85 * Math.sin(Math.PI * U.sat(uu)));
          if (k === 0) { ctx.fillStyle = 'rgba(255,255,245,' + (0.9 * a * Math.sin(Math.PI * U.sat(uu))).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, U.TAU); ctx.fill(); }
        }
      }
    }
    /* 余韻：しばらくすると、ドームのスリットがそっと光る（さわると、もう一度のぞける） */
    if (G.phase === 'after' && G.afterT > 10 && G.idle > 6) {
      var pa = 0.25 * (0.5 + 0.5 * Math.sin(t * 2.2)) * U.sstep(6, 8, G.idle);
      var top = D.outline(0.5, 0.75);
      glow(cam.tx(top.x, 1), cam.ty(top.y, 1), L.rW * cam.m(1) * 0.9, pa);
    }
    /* 指のあと：やわらかな光の粒 */
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < G.trail.length; i++) {
      var p = G.trail[i];
      glow(p.x, p.y, 14 + 10 * (1 - p.a), p.a * 0.45);
    }
    ctx.globalCompositeOperation = 'source-over';
    /* 夜から次の夕方へ：やさしく暗くしてつなぐ */
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(8,12,26,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  var activeId = null;
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    OB.audio.unlock();
    activeId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    var p = pos(e); G.press(p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (activeId === null || e.pointerId !== activeId) return;
    var p = pos(e); G.move(p.x, p.y);
  });
  function up(e) { if (e.pointerId === activeId) { activeId = null; G.release(); } OB.audio.unlock(); }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  document.addEventListener('touchend', function () { OB.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0, lastW = V.W, lastH = V.H;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  function doResize() {
    var w = g.innerWidth, h = g.innerHeight;
    if (w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    sizeAll();
  }
  document.addEventListener('visibilitychange', function () { OB.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); SKY.resize(); LD.resize(); }
  function adapt(ms, now) {
    if (fixq || document.hidden || !SAT.done || G.t < 4) { ft.length = 0; return; }
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  /* 確認用：子どもが適当にさわり・なぞり続ける */
  var atT = 0, atDrag = null;
  function autoTap(dt) {
    if (atDrag) {
      atDrag.t += dt;
      var q = D.outline(U.sat(atDrag.t / 0.8), 1.05);
      G.move(cam.tx(q.x, 1) + (Math.random() - 0.5) * 20, cam.ty(q.y, 1) + (Math.random() - 0.5) * 20);
      if (atDrag.t > 0.8) { atDrag = null; G.release(); }
      return;
    }
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.3 : 1.4;
    if (autotap === 'drag' || (autotap === 'fast' && Math.random() < 0.5)) {
      var q0 = D.outline(0, 1.05);
      G.press(cam.tx(q0.x, 1), cam.ty(q0.y, 1)); atDrag = { t: 0 };
    } else { G.press(Math.random() * V.W, Math.random() * V.H); G.release(); }
  }

  var last = 0;
  OB.stats = { upd: 0, ren: 0, n: 0, max: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    /* 焼きこみの続き（1フレーム数ミリ秒まで） */
    if (!D.bakeStep(4)) { } else if (!SAT.done) SAT.step(5);
    var steps = speed > 1 ? Math.round(speed) : 1;
    var gdt = speed < 1 ? dt * speed : dt;
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(gdt); step(gdt); }
    OB.audio.update(dt, G);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = OB.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++; st.max = Math.max(st.max, t2 - t1);
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  OB.render = render;
  OB.step = step;
})(window);
