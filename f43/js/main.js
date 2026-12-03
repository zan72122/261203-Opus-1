/* 新幹線 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, V = SK.view, cam = SK.cam, S = SK.sky, ST = SK.station, TN = SK.train, F = SK.fx, G = SK.game, AU = SK.audio, R = SK.route, CB = SK.cab, UI = SK.ui;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(SK.param('speed', '1')); if (isNaN(speed)) speed = 1;
  if (SK.param('freeze', '')) speed = 0;
  var autotap = SK.param('autotap', '');

  G.init();
  /* 確かめ用：?tz=鼻先の位置 で止まった列車、?yaw=向き（度） */
  if (SK.param('tz', '') !== '') { G.train = TN.make({ z: parseFloat(SK.param('tz', '0')), v: 0 }); G.train.vT = 0; G.phase = 'debug'; }
  if (SK.param('yaw', '') !== '') { G.base = G.yaw = parseFloat(SK.param('yaw', '-22')) * U.DEG; }
  var t0 = U.now();
  S.bakePanorama();
  S.bakeClouds();
  SK.bakeMs = U.now() - t0;
  F.init();
  ST.trainShadowFn = null;

  /* 確かめ用：?cab=1 ではじめから運転台、?cs=位置 */
  if (SK.param('cab', '')) {
    G.passes = Math.max(G.passes, 1);
    G.startRide(); G.fade.a = 0.999;
    G.update(1 / 60);
    var cs0 = parseFloat(SK.param('cs', '')); if (!isNaN(cs0)) { CB.state().s = cs0; CB.state().v = parseFloat(SK.param('cv', '0')) || 0; }
    G.fade = null;
  }
  /* 確かめ用：?local=洗車の結果 で運転後のホームから */
  if (SK.param('local', '')) {
    G.passes = Math.max(G.passes, 1); G.tod = G.todT = parseFloat(SK.param('tod', '0.6')) || 0;
    G.rideNight = G.tod >= 1.55;
    G.rideDone({ wash: SK.param('local', ''), log: [], foam: 0, rain: 0, stop: 'good' });
    G.fade.a = 1; G.fade.cb(); G.fade.cb = null; G.fade.dir = -1; G.fade.a = 0.01;
  }
  function step(dt) {
    G.update(dt);
    F.update(dt, G.mode === 'cab' ? null : G.train, G.t);
    if (G.train) G.train.shutter = 1 / 60;
    var ev = G.events; G.events = [];
    for (var i = 0; i < ev.length; i++) AU.event(ev[i][0], ev[i][1]);
  }
  /* 確かめ用：?t=秒 でその時刻まで進める、?tap=秒 で最初にさわる時刻 */
  var skip = parseFloat(SK.param('t', '0')) || 0, taps = SK.param('tap', '').split(',').filter(function (x) { return x !== ''; }).map(parseFloat);
  if (skip > 0) {
    for (var s = 0; s < skip * 60; s++) {
      if (taps.length && G.t >= taps[0]) { G.tap(-100, -100); taps.shift(); }
      step(1 / 60);
    }
    S.recolor(true);
  }

  var PROF = SK.param('prof', '') ? {} : null, pT = 0;
  function pm(k) { if (!PROF) return; var n = U.now(); PROF[k] = (PROF[k] || 0) + n - pT; pT = n; }
  SK.prof = function () { return PROF; };
  function drawStation(t, tr) {
    ST.drawFar(ctx, t); pm('far');
    ST.drawTracks(ctx); pm('tracks');
    if (tr) { TN.drawShadow(ctx, tr, 0.42 * S.pal.sunI); TN.draw(ctx, tr, t); }
    ST.drawNearPoles(ctx);
    ST.drawWires(ctx); pm('wires');
    ST.drawNear(ctx, t); pm('near');
  }
  function drawCabWorld(s) {
    var W = V.W, H = V.H, t = G.t;
    S.drawSky(ctx, W, H); pm('sky');
    S.drawClouds(ctx, W); pm('clouds');
    S.drawPanorama(ctx, W);
    S.drawHorizonHaze(ctx, W); pm('pano');
    R.drawGround(ctx, s); pm('ground');
    if (s < R.L_B) { drawStation(t); R.draw(ctx, s); pm('route'); }
    else { R.draw(ctx, s); pm('route'); drawStation(t, G.cabExp); }
    R.drawLate(ctx, s);
  }
  function render() {
    var W = V.W, H = V.H, t = G.t, tr = G.train;
    if (PROF) pT = U.now();
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (G.mode === 'cab') {
      CB.render(ctx, drawCabWorld); pm('cab');
      F.drawRings(ctx);
      drawFade();
      return;
    }
    cam.horizonFrac = cam.horizonFrac0;
    cam.update();
    S.drawSky(ctx, W, H); pm('sky');
    S.drawClouds(ctx, W); pm('clouds');
    S.drawPanorama(ctx, W);
    S.drawHorizonHaze(ctx, W); pm('pano');
    ST.drawFar(ctx, t); pm('far');
    ST.drawTracks(ctx); pm('tracks');
    if (tr) TN.drawShadow(ctx, tr, 0.42 * S.pal.sunI);
    F.drawLeaves(ctx, true);
    if (tr) TN.draw(ctx, tr, t); pm('train');
    F.drawDust(ctx);
    ST.drawNearPoles(ctx);
    ST.drawWires(ctx); pm('wires');
    ST.drawNear(ctx, t); pm('near');
    F.drawLeaves(ctx, false);
    if (tr) TN.drawGlare(ctx, tr, t);
    if (tr) TN.drawShine(ctx, tr, t);
    F.draw3(ctx);
    drawUI(t); pm('fx');
  }

  var hintA = 0;
  function drawUI(t) {
    /* はじめ：ホームの床に合図の輪（さわる前だけ） */
    var want = (G.phase === 'wait' && G.idle > 3 && G.taps === 0 && G.passes === 0) ? 1 : 0;
    hintA += (want - hintA) * 0.05;
    F.drawHint(ctx, hintA, t);
    /* パンタが下がっていて発車できない：パンタのまわりを光らせる */
    if (G.pantoHint > 0 && G.train && G.train.pantoTop) {
      for (var i = 0; i < G.train.pantoTop.length; i++) {
        var pp = G.train.pantoTop[i], q = cam.proj(pp[0], pp[1], pp[2]); if (!q) continue;
        var ka = 0.5 + 0.5 * Math.sin(t * 8);
        ctx.strokeStyle = 'rgba(255,230,120,' + (0.7 * ka).toFixed(3) + ')'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(q.x, q.y + 0.5 * q.s, Math.max(36, 2 * q.s), 0, U.TAU); ctx.stroke();
      }
    }
    F.draw2(ctx);
    if (G.ending === 'end_sway') drawSleepyCharm(t);
    F.drawRings(ctx);
    /* 夜は全体を少し落ちつかせる（周辺を暗く） */
    var vg = 0.18 + 0.2 * S.pal.night;
    var gr = ctx.createRadialGradient(V.W / 2, V.H / 2, Math.min(V.W, V.H) * 0.45, V.W / 2, V.H / 2, Math.max(V.W, V.H) * 0.8);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,12,20,' + vg.toFixed(3) + ')');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, V.W, V.H);
    /* 運転士の帽子・シール帳 */
    UI.drawCap(ctx, G.capA, t);
    UI.drawBook(ctx, t, G.phase === 'approach' || G.phase === 'pass' ? 0.35 : 1);
    drawFade();
  }
  /* 切りかえ：明るい色がふわっと広がる */
  function drawFade() {
    var f = G.fade; if (!f || f.a <= 0.001) return;
    var a = U.smooth(f.a);
    ctx.fillStyle = 'rgba(246,249,255,' + a.toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H);
    var n = 14;
    for (var i = 0; i < n; i++) {
      var u = (i * 0.618 + G.t * 0.1) % 1, x = V.W * u, y = V.H * ((i * 0.37) % 1);
      UI.spark(ctx, x, y, 16 * a * (0.6 + 0.4 * Math.sin(G.t * 4 + i)), 'rgba(255,210,90,' + (0.8 * a).toFixed(3) + ')');
    }
  }
  /* 終わり方「ゆらゆら」：お守り人形がねむっている（ねむりのあわが上へ） */
  function drawSleepyCharm(t) {
    var a = U.sat(G.phaseT / 1.5), r = Math.min(V.W, V.H) * 0.09, x = r * 1.8, y = V.H - r * 1.7 + Math.sin(t * 1.2) * 4;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(Math.sin(t * 0.9) * 0.15);
    ctx.fillStyle = '#f6f7f8'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.85, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#2d5fb4'; ctx.fillRect(-r * 0.95, r * 0.15, r * 1.9, r * 0.18);
    ctx.fillStyle = '#26303c'; ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 0.62, r * 0.28, 0, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, r * 0.06); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.33, r * 0.1, 0.2, Math.PI - 0.2); ctx.moveTo(r * 0.32, -r * 0.33); ctx.arc(r * 0.22, -r * 0.33, r * 0.1, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,140,150,0.55)'; ctx.beginPath(); ctx.arc(-r * 0.55, r * 0.35, r * 0.13, 0, U.TAU); ctx.arc(r * 0.55, r * 0.35, r * 0.13, 0, U.TAU); ctx.fill();
    ctx.restore();
    for (var i = 0; i < 3; i++) {
      var k = ((t * 0.35 + i / 3) % 1), bx = x + r * (0.9 + k * 1.2), by = y - r * (0.6 + k * 2.4), br = r * (0.12 + 0.2 * k);
      ctx.strokeStyle = 'rgba(210,225,255,' + (a * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, U.TAU); ctx.stroke();
    }
  }

  /* ---------- 入力（どこをさわってもよい） ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    AU.unlock();
    var p = pos(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    if (G.mode === 'cab') { if (!G.fade) { CB.down(e.pointerId, p.x, p.y); F.tapRing(p.x, p.y); } }
    else G.tap(p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (G.mode !== 'cab') return;
    var p = pos(e); CB.move(e.pointerId, p.x, p.y);
  });
  canvas.addEventListener('pointercancel', function (e) { CB.up(e.pointerId); });
  document.addEventListener('touchend', function () { AU.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function (e) { AU.unlock(); CB.up(e.pointerId); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  document.addEventListener('visibilitychange', function () { AU.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = U.now(); ft.length = 0; V.resize(); }
  var fixq = SK.param('fixq', '');   /* 確かめ用：解像度を固定 */
  function adapt(ms, now) {
    if (document.hidden || fixq) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 21 && V.quality > 0.5) { ceil = V.quality * 0.96; setQuality(V.quality * 0.84); }
    else if (avg < 15 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  var atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.25 : 1.3;
    G.tap(Math.random() * V.W, Math.random() * V.H);
  }

  var last = 0;
  SK.stats = { upd: 0, ren: 0, n: 0, frames: [] };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) V.resize(); }
    var a = U.now();
    var steps = speed > 1 ? Math.round(speed) : speed > 0 ? 1 : 0;
    for (var s = 0; s < steps; s++) { if (autotap && G.mode !== 'cab') autoTap(dt); step(dt); }
    if (G.train) G.train.shutter = Math.min(1 / 45, Math.max(1 / 90, dt));
    S.recolor(false);
    AU.update(dt, G.mode === 'cab' ? G.cabAudio() : G);
    if (AU.updateCab) AU.updateCab(dt, G.mode === 'cab' ? CB.state() : null);
    var b = U.now();
    render();
    var c = U.now();
    var st = SK.stats; st.upd += b - a; st.ren += c - b; st.n++;
    st.frames.push(c - a); if (st.frames.length > 600) st.frames.shift();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  SK.render = render;
  /* 確かめ用：時間を進めて描く */
  SK.advance = function (sec) { for (var i = 0; i < Math.round(sec * 60); i++) step(1 / 60); S.recolor(true); if (G.train) G.train.shutter = 1 / 60; render(); };
})(window);
