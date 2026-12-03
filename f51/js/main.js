/* モノレール — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, V = MR.view, cam = MR.cam, R = MR.route, G = MR.game;
  var SKY = MR.sky, SEA = MR.sea, GR = MR.ground, CITY = MR.city, TK = MR.track, TR = MR.train, FX = MR.fx, UI = MR.ui;
  var canvas = document.getElementById('c');
  V.init(canvas);
  UI.layout();
  var ctx = V.ctx;
  var speed = parseFloat(MR.param('speed', '1')); if (isNaN(speed)) speed = 1;
  var autotap = MR.param('autotap', '');
  MR.later = [];

  G.init();
  MR.setPal(0);
  SKY.update(0, 99, true);

  function step(dt) {
    G.update(dt);
    SEA.update(dt);
    CITY.update(dt);
    FX.update(dt);
  }
  /* 確認用：?skip=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(MR.param('skip', '0')) || 0;
  step(0);
  if (skip > 0) {
    for (var s = 0; s < skip * 30; s++) step(1 / 30);
    SKY.update(G.S, 99, true);
  }

  var before = [], after = [], items = [];
  var pS = {};
  function byDepth(a, b) { return b.d - a.d; }

  function render() {
    var W = V.W, Hh = V.H, t = G.t;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    MR.later.length = 0;

    SKY.draw(ctx, t);
    FX.drawSky(ctx);
    SKY.drawFar(ctx, t);
    SEA.drawBase(ctx);

    /* カメラは線路のどちら側か */
    R.at(R.sOfX(cam.x), 0, pS);
    var camN = (cam.x - pS.x) * (-pS.sn) + (cam.z - pS.z) * pS.c, camSide = camN < 0 ? -1 : 1;

    TK.collectPillars();
    /* 水面への映りこみ（海の上のときだけ） */
    var xm = U.mod(cam.x, R.LX);
    var seaK = U.sstep(640, 760, xm) * (1 - U.sstep(1640, 1720, xm));
    if (seaK > 0.02) {
      var ra = 0.28 * seaK;
      TK.drawReflect(ctx, ra);
      TR.drawReflect(ctx, G.tr, ra);
      TR.drawReflect(ctx, G.op, ra);
    }
    SEA.drawWaves(ctx, t, 1);
    GR.drawLand(ctx);
    GR.drawRoads(ctx);
    drawPools();

    /* 線路の向こう側のもの → 線路 → 手前のもの */
    items.length = 0; before.length = 0; after.length = 0;
    CITY.collect(items); CITY.collectTrees(items); SEA.collect(items);
    for (var i = 0; i < items.length; i++) (items[i].side === camSide ? after : before).push(items[i]);
    before.sort(byDepth); after.sort(byDepth);
    for (i = 0; i < before.length; i++) before[i].fn(ctx, before[i], t);

    var near = camSide < 0;
    /* 夜の駅のまわりは、駅の明かりで少し明るい */
    var amb0 = MR.light.amb, stB = MR.pal.night * (1 - U.sstep(70, 140, Math.abs(cam.x - R.near(R.ST_X, cam.x))));
    if (stB > 0.01) MR.light.amb = [amb0[0] + 0.14 * stB, amb0[1] + 0.135 * stB, amb0[2] + 0.11 * stB];
    TK.drawStationLow(ctx, t);
    if (near) {
      TK.drawStationFar(ctx, t);
      TK.drawBeam(ctx, R.G);
      TR.draw(ctx, G.op, t);
      TK.drawPillars(ctx);
      TK.drawBeam(ctx, -R.G);
      TR.draw(ctx, G.tr, t);
      TK.drawStationNear(ctx, t, G.people, G.gate);
    } else {
      TK.drawStationNear(ctx, t, G.people, G.gate);
      TK.drawBeam(ctx, -R.G);
      TR.draw(ctx, G.tr, t);
      TK.drawPillars(ctx);
      TK.drawBeam(ctx, R.G);
      TR.draw(ctx, G.op, t);
      TK.drawStationFar(ctx, t);
    }
    TK.drawRoof(ctx, t);
    MR.light.amb = amb0;

    for (i = 0; i < after.length; i++) after[i].fn(ctx, after[i], t);

    drawGlows();
    if (seaK > 0.05) {
      TR.center(G.tr, pS);
      SEA.drawGulls(ctx, t, seaK, pS.x, pS.z - 20, R.BT);
    }
    FX.draw(ctx);
    drawUI();
  }

  /* 光のにじみ（加算） */
  function drawGlows() {
    var L = MR.later, i;
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < L.length; i++) {
      var e = L[i];
      if (e[0] === 'glow') {
        var s = e[3]; if (s < 1) continue;
        ctx.globalAlpha = U.clamp(e[5], 0, 1);
        ctx.drawImage(MR.glow(e[4]), e[1] - s, e[2] - s, s * 2, s * 2);
      } else if (e[0] === 'glowv') {
        var hh = e[3]; if (hh < 2) continue;
        ctx.globalAlpha = U.clamp(e[5], 0, 1);
        ctx.drawImage(MR.glow(e[4].charAt(0) === '#' ? e[4] : '#ffffff'), e[1] - hh * 0.6, e[2] - hh * 0.8, hh * 1.2, hh * 1.6);
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  /* 街灯の下の明かりのたまり（道の上：建物より先に） */
  var poolsPrev = [];
  function drawPools() {
    if (MR.pal.night < 0.2) return;
    /* 前のフレームで集めた位置を使う（1フレームのずれは目立たない） */
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < poolsPrev.length; i++) {
      var e = poolsPrev[i], w = e[3], h = w * U.clamp(e[4], 0.12, 1);
      ctx.globalAlpha = U.clamp(e[5], 0, 1) * 0.6;
      ctx.drawImage(MR.glow('#ffd690'), e[1] - w, e[2] - h, w * 2, h * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  function keepPools() {
    poolsPrev.length = 0;
    for (var i = 0; i < MR.later.length; i++) if (MR.later[i][0] === 'pool') poolsPrev.push(MR.later[i]);
  }

  /* さわる場所の合図（文字は使わない） */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  var uiDt = 0;
  function drawUI() {
    var i;
    for (i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t / 0.9;
      ring(q.x, q.y, 14 + 46 * U.easeOut(k), 0.42 * (1 - k), 2.5);
    }
    if (G.flash > 0.01) { ctx.fillStyle = 'rgba(255,250,220,' + (0.08 * G.flash).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
    UI.draw(ctx, uiDt);
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(214,230,244,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /* 指ごとに、押しているボタンを覚える（長押し・同時押し） */
  var downs = {};
  function press(x, y, pid) {
    var id = UI.hit(x, y);
    if (id === 'bookclose') { UI.toggleBook(false); return; }
    if (id === 'book') { UI.toggleBook(true); G.releaseAll(); return; }
    if (id) { downs[pid] = id; G.press(id); return; }
    G.tap(x, y);
  }
  function release(pid) {
    var id = downs[pid];
    if (id) { delete downs[pid]; G.release(id); }
  }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    MR.audio.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    var p = pos(e);
    press(p.x, p.y, e.pointerId);
  }, { passive: false });
  document.addEventListener('touchend', function () { MR.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function (e) { MR.audio.unlock(); release(e.pointerId); });
  canvas.addEventListener('pointercancel', function (e) { release(e.pointerId); });
  canvas.addEventListener('lostpointercapture', function (e) { release(e.pointerId); });
  MR.input = { press: press, release: release };
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; UI.layout(); });
  document.addEventListener('visibilitychange', function () {
    MR.audio.pause(document.hidden); last = 0;
    if (document.hidden) { for (var k in downs) release(+k); G.releaseAll(); }
  });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 2500 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    /* とても重いときは大きく下げる */
    if (avg > 34 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(Math.max(0.5, V.quality * 0.7)); }
    else if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(Math.max(0.5, V.quality * 0.84)); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  /* 確認用：?autotap=1（ゆっくり）/ fast（速く）/ chaos（ボタンも画面もでたらめに、長押しも） */
  var atT = 0, atHold = null, atHoldT = 0;
  var IDS = ['go', 'go', 'brake', 'door', 'horn', 'back', 'knob', 'add', 'rem', 'car0', 'car1', 'car2', 'car3'];
  function autoTap(dt) {
    if (atHold) { atHoldT -= dt; if (atHoldT <= 0) { G.release(atHold); atHold = null; } }
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.4 : autotap === 'chaos' ? 0.25 + Math.random() * 0.6 : 1.5;
    if (autotap === 'chaos' && Math.random() < 0.6) {
      var id = IDS[(Math.random() * IDS.length) | 0];
      if (atHold) { G.release(atHold); atHold = null; }
      G.press(id);
      if (Math.random() < 0.3) { atHold = id; atHoldT = 0.3 + Math.random() * 1.5; } else G.release(id);
      return;
    }
    G.tap(Math.random() * V.W, Math.random() * V.H);
  }

  var last = 0;
  MR.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) { V.resize(); UI.layout(); } }
    uiDt = dt * (speed > 0 ? 1 : 0);
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : speed > 0 ? 1 : 0;
    for (var s = 0; s < steps; s++) { if (autotap) autoTap(dt); step(dt); }
    SKY.update(G.S, 2, false);
    MR.audio.update(dt, G);
    var t1 = g.performance.now();
    render();
    keepPools();
    var t2 = g.performance.now();
    var st = MR.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  MR.render = function () { render(); keepPools(); };
  MR.step = step;
})(window);
