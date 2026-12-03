/* 天文台の望遠鏡 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam, SKY = OB.sky, LD = OB.land, D = OB.dome, SAT = OB.saturn, G = OB.game, FX = OB.fx, EY = OB.eye, SH = OB.shelf;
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
  function step(dt) { G.update(dt); SH.update(dt); pal = SKY.pal(G.S); }
  if (skip > 0) {
    D.bakeAll(); SAT.step(1e9);
    for (var s = 0; s < skip * 30; s++) { if (autotap) autoTap(1 / 30); step(1 / 30); }
  }

  function renderOutside() {
    var t = G.t;
    SKY.drawSky(ctx, pal);
    SKY.drawMilkyWay(ctx, pal);
    SKY.drawStars(ctx, pal, t);
    SKY.drawMoon(ctx, pal);
    SKY.drawSaturn(ctx, pal, t, G.mode === 'zoom' && G.view && G.view.key === 'saturn' ? G.eyeK : 0);
    SKY.drawSun(ctx, pal);
    SKY.drawClouds(ctx, pal, t);
    SKY.drawMeteors(ctx);
    LD.drawFar(ctx, pal, t);
    LD.drawHill(ctx, pal, t);
    D.draw(ctx, pal, t);
    FX.drawWorld(ctx, pal, t);
    LD.drawFore(ctx, pal, t);
    FX.drawFore(ctx, pal);
    SKY.dither(ctx);
    FX.drawScreen(ctx, pal, t);
  }

  function render() {
    var W = V.W, H = V.H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    var ek = G.eyeK;
    if (ek < 0.999) renderOutside();
    if (ek > 0.001 && G.view) {
      /* 望遠鏡の視界：まわりが黒くなり、まるい視野の中に、向けた先のもの */
      var e1 = U.sstep(0, 0.6, ek);
      var Rf = SAT.fieldR(), diag = Math.sqrt(W * W + H * H);
      var cx = cam.ecx, cy = cam.ecy, hr = U.lerp(diag * 1.1, Rf, U.easeOut(e1));
      ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.rect(-10, -10, W + 20, H + 20); ctx.arc(cx, cy, hr, 0, U.TAU, true);
      ctx.globalAlpha = Math.min(1, e1 * 1.6);
      ctx.fill('evenodd');
      ctx.globalAlpha = 1;
      if (ek >= 0.999) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
      EY.draw(ctx, G.view, ek, cx, cy, G.t, G);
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
    if (G.mode === 'out' && !G.touched && G.P < 0.3 && t > 2.5) {
      var a = U.sstep(2.5, 3.5, t) * (1 - U.sat(G.P * 6));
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
    /* 止まったモーター：ドームのてっぺんがゆっくり光って「トントンしてね」 */
    if (G.mode === 'out' && G.jam) {
      var top = D.slitTop();
      glow(cam.tx(top.x, 1), cam.ty(top.y, 1), L.rW * cam.m(1) * 0.7, 0.18 + 0.12 * Math.sin(t * 3));
    }
    /* 指のあと：やわらかな光の粒 */
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < G.trail.length; i++) {
      var p = G.trail[i];
      glow(p.x, p.y, 14 + 10 * (1 - p.a), p.a * 0.45);
    }
    ctx.globalCompositeOperation = 'source-over';
    /* 見つけたもの棚 */
    SH.draw(ctx, G.mode === 'eye' ? 0.3 : 0.5);
    /* 次の夕方へ：やさしくつなぐ（夜明けはあたたかい色、夜は紺色） */
    if (G.fade > 0.003) { ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); ctx.fillStyle = 'rgba(' + G.fadeCol + ',' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  var activeId = null;
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    OB.audio.unlock();
    if (activeId !== null) return;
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

  /* 確認用：子どもが適当にさわる（1）／ドームを速くこする（fast）／なぞる（drag）／いろいろ試す（play） */
  var atT = 0, atDrag = null, atR = U.rng(9);
  function autoTap(dt) {
    if (atDrag) {
      atDrag.t += dt;
      if (atDrag.kind === 'dome') {
        var uu = atDrag.fast ? (atDrag.t * 2.5) % 1 : U.sat(atDrag.t / 0.8);
        var q = D.outline(atDrag.fast ? Math.abs(1 - 2 * uu) : uu, 1.05);
        G.move(cam.tx(q.x, 1) + (Math.random() - 0.5) * 20, cam.ty(q.y, 1) + (Math.random() - 0.5) * 20);
      } else if (atDrag.kind === 'focus') {
        G.move(V.W / 2, V.H / 2 + Math.sin(atDrag.t * 6) * 60 * atDrag.amp);
      } else if (atDrag.kind === 'hold') { /* 長押し */ }
      if (atDrag.t > atDrag.d) { atDrag = null; G.release(); }
      return;
    }
    atT -= dt; if (atT > 0) return;
    if (autotap === 'fast') {
      atT = 0.05; var q0 = D.outline(0, 1.05);
      G.press(cam.tx(q0.x, 1), cam.ty(q0.y, 1)); atDrag = { t: 0, d: 1.6, kind: 'dome', fast: true };
      return;
    }
    if (autotap === 'drag') { atT = 1.4; var q1 = D.outline(0, 1.05); G.press(cam.tx(q1.x, 1), cam.ty(q1.y, 1)); atDrag = { t: 0, d: 0.8, kind: 'dome' }; return; }
    if (autotap === 'play') { playStep(); return; }
    atT = 1.4;
    G.press(Math.random() * V.W, Math.random() * V.H); G.release();
  }
  /* いろいろ試す子ども：ドームをなぞる・空や地面をタップ・視界でピント・外へもどる・ネジを拾う */
  function playStep() {
    var r = atR();
    atT = 0.6 + atR() * 1.6;
    if (G.mode === 'eye') {
      if (r < 0.35) { G.press(V.W / 2, V.H / 2); atDrag = { t: 0, d: 0.4 + atR() * 0.8, kind: 'focus', amp: atR() < 0.5 ? 0.3 : 1 }; }
      else if (r < 0.65) { G.press(V.W / 2 + (atR() - 0.5) * 200, V.H / 2 + (atR() - 0.5) * 200); G.release(); }
      else { G.press(V.W * 0.04, V.H * 0.5); G.release(); }
      return;
    }
    if (G.mode !== 'out') return;
    for (var i = 0; i < FX.bolts.length; i++) if (FX.bolts[i].st === 'rest' && atR() < 0.5) { G.press(cam.tx(FX.bolts[i].x, 1), cam.ty(FX.bolts[i].y, 1)); G.release(); return; }
    var q;
    if (r < 0.3 && G.P < 1) { q = D.outline(0, 1.05); G.press(cam.tx(q.x, 1), cam.ty(q.y, 1)); atDrag = { t: 0, d: 0.8, kind: 'dome', fast: atR() < 0.25 }; }
    else if (r < 0.36) { var c0 = D.outline(0.5, 0.5); G.press(cam.tx(c0.x, 1), cam.ty(c0.y, 1)); atDrag = { t: 0, d: 0.6 + atR() * 1.5, kind: 'hold' }; }
    else if (r < 0.42) { var c1 = D.outline(0.5, 0.5); G.press(cam.tx(c1.x, 1), cam.ty(c1.y, 1)); G.release(); }
    else {
      var tg = ['sun', 'moon', 'saturn', 'tree', 'path', 'meadow', 'sky', 'town', 'lamp', 'susuki'][Math.floor(atR() * 10)], x, y;
      if (tg === 'sun') { var sp = SKY.sunPos(pal); x = sp.x; y = sp.y; }
      else if (tg === 'moon') { var mp = SKY.moonPos(pal); x = mp.x; y = mp.y; }
      else if (tg === 'saturn') { x = L.satX; y = L.satY; }
      else if (tg === 'tree') { var T0 = LD.trees()[Math.floor(atR() * 4)]; x = cam.tx(T0.x, 1); y = cam.ty(T0.by - T0.h * 0.6, 1); }
      else if (tg === 'path') { x = cam.tx(L.X0 - L.rW * 0.9, 1); y = cam.ty(L.groundY + L.rW * 0.5, 1); }
      else if (tg === 'meadow') { x = cam.tx(L.X0 - L.rW * 3.4, 1); y = cam.ty(LD.hillY(L.X0 - L.rW * 3.4) + L.rW * 0.7, 1); }
      else if (tg === 'town') { x = V.W * 0.19; y = cam.ty(L.horizon + V.H * 0.025, 0.15); }
      else if (tg === 'lamp') { var lp = D.lampPos(); x = cam.tx(lp.x, 1); y = cam.ty(lp.y, 1); }
      else if (tg === 'susuki') { x = V.W * 0.04; y = V.H * 0.85; }
      else { x = V.W * (0.1 + atR() * 0.8); y = V.H * (0.05 + atR() * 0.3); }
      G.press(x, y); G.release();
    }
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
  /* 確認用：時間を一気に進める */
  OB.run = function (sec, auto) { D.bakeAll(); SAT.step(1e9); for (var i = 0; i < sec * 30; i++) { if (auto) autoTap(1 / 30); step(1 / 30); } };
})(window);
