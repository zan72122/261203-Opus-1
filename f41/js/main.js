/* メリーゴーラウンド — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U, V = MG.view, cam = MG.cam, GL = MG.glow, HS = MG.horse, SC = MG.scene, C = MG.carousel, G = MG.game, PL = MG.play, LY = MG.layout;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(MG.param('speed', '1')) || 1;
  var autotap = MG.param('autotap', ''), flush = MG.param('flush', '') === '1';
  /* 確認用：?prof=1 で部分ごとの描画時間（毎回 GPU/CPU の描画を待って測る） */
  if (MG.param('prof', '') === '1') {
    var pt = 0; MG.prof = {};
    MG.profMark = function (name) {
      ctx.getImageData(0, 0, 1, 1);
      var n = g.performance.now();
      if (name) MG.prof[name] = (MG.prof[name] || 0) + (n - pt);
      pt = n;
    };
  }

  GL.init();
  SC.init(); SC.resize();
  var ppm = U.clamp(cam.F * V.dpr / 12.5, 80, 180);
  var tb = g.performance.now();
  HS.init(ppm);
  while (!HS.bakeSome(1)) { }
  MG.bakeMs = g.performance.now() - tb;
  C.init();
  G.init();
  LY.compute();
  PL.init();
  C.update(0);

  var state = { rot: 0, lit: 0, onT: -1, party: 0, dusk: 0, t: 0, step: 0, beat: 0, w: 0, dt: 0.016 }, lastDt = 0.016;
  function step(dt) { G.update(dt); C.update(G.rot, G.bobPh, G.bobAmp, G.tilt, dt); PL.update(dt); }
  /* 確認用：?skip=秒 で、その時間まで先に進めておく。?tapat=秒 でその時にさわる */
  var skip = parseFloat(MG.param('skip', '0')) || 0, tapAt = parseFloat(MG.param('tapat', '-1'));
  for (var s = 0; s < skip * 30; s++) { if (tapAt >= 0 && G.t <= tapAt && G.t + 1 / 30 > tapAt) PL.tapAt(V.W / 2, V.H / 2); step(1 / 30); }

  function render() {
    var t = G.t;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    state.rot = G.rot; state.lit = G.lit * G.litMul; state.onT = G.onT; state.party = G.party; state.dusk = G.dusk; state.t = t;
    state.beat = MG.audio.playing ? MG.audio.beat : t * 2.4;
    state.step = Math.floor(state.beat); state.w = G.w; state.dt = lastDt; state.hint = G.hint;
    PL.fill(state);
    var parkLit = U.sstep(0.25, 0.6, G.dusk) * 0.6 + 0.4 * G.party + (G.rounds > 0 && G.phase !== 'climax' ? 0.25 * U.sat(G.onT / 3) : 0);
    var pm = MG.profMark || function () {};
    pm(null);
    SC.drawBackground(ctx, G.dusk);
    SC.drawStars(ctx, G.dusk, t); pm('sky');
    SC.drawBeams(ctx, G.party, t); pm('beams');
    SC.drawFar(ctx, G.dusk, t, U.sat(parkLit), G.party); pm('far');
    PL.drawSky(ctx);
    SC.drawGroundGlow(ctx, state.lit, G.party, t);
    SC.drawLamps(ctx, G.dusk, 0.85 + 0.15 * state.lit);
    PL.drawLampItems(ctx);
    SC.drawFence(ctx, false, G.dusk, state.lit); pm('ground');
    C.draw(ctx, state);
    PL.drawMid(ctx);
    SC.drawFence(ctx, true, G.dusk, state.lit); pm('fence');
    PL.drawFront(ctx, t);
    drawUI(); pm('ui');
  }

  /* さわる場所の合図とさわった反応（文字は使わない） */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,236,190,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  var P = { x: 0, y: 0, d: 0, s: 0 };
  function drawUI() {
    var t = G.t, i;
    /* さわる前の合図：まんなかから、やわらかな光の輪がひとつずつ広がる */
    if (G.hint > 0.01) {
      cam.proj(0, 2.0, 0, P);
      var rr = 1.6 * P.s, u = (t * 0.42) % 1;
      ctx.globalCompositeOperation = 'lighter';
      ring(P.x, P.y, rr * (0.7 + u * 1.1), 0.22 * Math.sin(Math.PI * u) * G.hint, 7);
      ring(P.x, P.y, rr * (0.7 + u * 1.1), 0.3 * Math.sin(Math.PI * u) * G.hint, 2.5);
      ctx.globalCompositeOperation = 'source-over';
    }
    for (i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t / 0.9;
      ring(q.x, q.y, 14 + 50 * U.easeOut(k), 0.45 * (1 - k), 2.5);
    }
    if (G.sparks.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < G.sparks.length; i++) {
        var s = G.sparks[i], a = 1 - s.t / s.life, sz = s.sz * (0.6 + 0.4 * a);
        ctx.globalAlpha = U.clamp(a * 1.3, 0, 1);
        ctx.drawImage(GL.star, s.x - sz, s.y - sz, sz * 2, sz * 2);
        ctx.globalAlpha = U.clamp(a * 0.7, 0, 1);
        ctx.drawImage(GL.bulbs[s.ci], s.x - sz * 0.5, s.y - sz * 0.5, sz, sz);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    MG.audio.unlock();
    var p = pos(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    PL.down(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) { var p = pos(e); PL.move(e.pointerId, p.x, p.y); });
  document.addEventListener('touchend', function () { MG.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function (e) { MG.audio.unlock(); var p = pos(e); PL.up(e.pointerId, p.x, p.y); });
  canvas.addEventListener('pointercancel', function (e) { PL.cancel(e.pointerId); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  function doResize() { V.resize(); SC.resize(); SC.invalidate(); LY.compute(); }
  document.addEventListener('visibilitychange', function () { MG.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); SC.resize(); SC.invalidate(); LY.compute(); }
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
  /* ?autotap=chaos：運転台・オルガン・長押し・すべらせる も、でたらめに */
  var atT = 0, atHold = null;
  function autoTap(dt) {
    if (atHold) { atHold.t -= dt; if (atHold.t <= 0) { PL.up('a', atHold.x2, atHold.y2); atHold = null; } return; }
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.15 : autotap === 'chaos' ? 0.08 + Math.random() * 0.9 : 1.2;
    var x = Math.random() * V.W, y = Math.random() * V.H;
    if (autotap === 'chaos') {
      var r = Math.random(), S = LY.S;
      if (r < 0.18) { x = LY.pivot.x + (Math.random() - 0.3) * 60 * S; y = LY.pivot.y - 60 * S; }
      else if (r < 0.26) { x = LY.brake.x; y = LY.brake.y; }
      else if (r < 0.32) { x = LY.dir.x; y = LY.dir.y; }
      else if (r < 0.37) { x = LY.bell.x; y = LY.bell.y; }
      else if (r < 0.45) { x = LY.organ.x; y = LY.organ.y - 50 * S; }
      var mode = Math.random();
      PL.down('a', x, y);
      if (mode < 0.2) { atHold = { t: 0.4 + Math.random() * 1.2, x2: x, y2: y }; return; }
      if (mode < 0.35) { var dx = (Math.random() - 0.5) * 500; PL.move('a', x + dx * 0.5, y); atHold = { t: 0.08, x2: x + dx, y2: y }; return; }
      PL.up('a', x, y);
      return;
    }
    PL.tapAt(x, y);
  }

  var last = 0;
  MG.stats = { upd: 0, ren: 0, n: 0, max: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now; lastDt = dt * (speed > 1 ? Math.round(speed) : 1);
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(dt); step(dt); }
    /* 明かりを消すこともあるので、夕方の暗い木馬の絵は捨てずにとっておく */
    /* 残りの向きの絵を、1フレームに1つずつ作る */
    if (!HS.done) HS.bakeSome(1);
    MG.audio.update(dt, G);
    var t1 = g.performance.now();
    render();
    if (flush) ctx.getImageData(0, 0, 1, 1);
    var t2 = g.performance.now();
    var st = MG.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++; if (st.n > 30) st.max = Math.max(st.max, t2 - t1);
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  MG.render = render;
})(window);
