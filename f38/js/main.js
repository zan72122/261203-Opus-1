/* 風車 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, V = WF.view, cam = WF.cam, SK = WF.sky, CL = WF.clouds, LD = WF.land,
    TB = WF.turbines, W = WF.wind, G = WF.game, A = WF.audio, FX = WF.fx, PN = WF.panel, PL = WF.play, RC = WF.rec;
  var canvas = document.getElementById('c');
  var t0b = g.performance.now();
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(WF.param('speed', '1')) || 1;

  SK.init();
  LD.init(38);
  LD.build();
  CL.init(3801);
  TB.init(5);
  FX.init();
  RC.load();
  /* 確認用：?weather=fair|storm|calm、?day=N、?lever=0..1 */
  var dayP = WF.param('day', '');
  if (dayP !== '') RC.day = parseInt(dayP, 10) || 0;
  var wP = WF.param('weather', '');
  G.init(/^(fair|storm|calm)$/.test(wP) ? wP : G.weatherFor(RC.day));
  var levP = WF.param('lever', '');
  if (levP !== '') { PN.lever = PN.target = U.clamp(parseFloat(levP) || 0, 0, 1); G.lever = PN.lever; }
  G.onReset = function () { CL.resetPlay(); };
  var pal = SK.pal(0);
  CL.tintAll(pal);
  WF.bootMs = g.performance.now() - t0b;

  /* 確認用：?skip=秒 で、その時間まで先に進めておく。?autoswipe=1 で子どもがなぞり続けるまね */
  var skip = parseFloat(WF.param('skip', '0')) || 0;
  var autoswipe = WF.param('autoswipe', '');
  function step(dt) {
    PN.update(dt);
    PL.update();
    G.update(dt);
    TB.update(dt, W, G.t);
    /* 逆回しの風車は扇風機：雲を逆に吹く。時間のまきもどしでは、雲が大きく逆もどり */
    var cloudK = G.rewinding ? -3 : 1 - Math.min(1.8, TB.revN * 0.6);
    CL.update(dt, W.speed * cloudK, W.dir);
    FX.update(dt, G.t);
    RC.update(dt);
    pal = SK.pal(G.S);
    weatherPal(pal);
  }
  /* 天気で、日ざしと影と星をかえる（色の焼きなおしは要らない） */
  function weatherPal(p) {
    var st = G.storm;
    if (st > 0.01) { p.shadowA *= 1 - st; p.sunI *= 1 - 0.55 * st; }
    if (G.ending === 'low') p.star = Math.min(1.4, p.star * 1.4);
    if (G.ending === 'lantern') p.star = Math.min(1.3, p.star * 1.3);
  }
  if (skip > 0) {
    for (var s = 0; s < skip * 30; s++) { if (autoswipe) autoSwipe(1 / 30); step(1 / 30); }
    CL.tintAll(pal);
    LD.tintAll(pal);
  }

  /* ---------- 描く ---------- */
  function render() {
    var t = G.t, k;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SK.draw(ctx, pal, t);
    SK.drawSun(ctx, pal);
    /* 嵐の日は、空そのものを灰色に */
    if (G.storm > 0.01) { ctx.fillStyle = 'rgba(122,130,142,' + (0.5 * G.storm).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, cam.hy + 8); }
    CL.draw(ctx, pal);
    FX.drawSky(ctx, pal, t);
    for (k = 0; k < LD.layers.length; k++) {
      LD.drawLayer(ctx, k, pal, W.drawSheens);
      LD.drawLights(ctx, k, pal, t);
      TB.drawLayer(ctx, k, pal, t);
      FX.drawLayer(ctx, k);
    }
    LD.drawGrass(ctx, pal, W, t);
    W.drawAir(ctx, pal);
    /* 嵐の日はどんより、なぎの日はほんのりかすむ */
    if (G.storm > 0.01) { ctx.fillStyle = 'rgba(74,84,100,' + (0.44 * G.storm).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
    var hzc = G.calm * 0.08 * (1 - U.sstep(0.8, 1.4, G.S));
    if (hzc > 0.003) { ctx.fillStyle = 'rgba(255,232,196,' + hzc.toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
    FX.drawFront(ctx, pal, t);
    PN.draw(ctx, pal, t);
    PL.draw(ctx, t);
    W.drawHint(ctx, t, G.hintA);
    RC.draw(ctx, t, G.fade);
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(226,236,246,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* 近くの大きな風車の羽根が、塔の前を通るときの音の大きさ */
  function swishAmount() {
    var sum = 0, list = TB.byLayer[4] || [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i], rpm = t.om * 60 / U.TAU;
      if (rpm < 1) continue;
      var a = 0;
      for (var b = 0; b < 3; b++) {
        var d = U.wrapA(t.th + b * U.TAU / 3 + Math.PI / 2);
        a += Math.exp(-d * d / (2 * 0.32 * 0.32));
      }
      sum += a * Math.pow(rpm / 19, 1.6) * 0.6;
    }
    return Math.min(1, sum);
  }

  /* ---------- 入力（どこを・何回・どんな速さで・どの順番で。play.js） ---------- */
  PL.attach(canvas);
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { A.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  function doResize() { V.resize(); LD.build(); LD.tintAll(pal); CL.place(); RC.dirty = true; }
  document.addEventListener('visibilitychange', function () { A.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); LD.build(); LD.tintAll(pal); }
  var noAdapt = WF.param('noadapt', '') !== '';
  function adapt(ms, now) {
    if (document.hidden || noAdapt) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.84); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  /* 確認用：子どもが空を適当になぞり続ける */
  var asT = 0, asTr = null, asP = null, asV = null, asLeft = 0;
  function autoSwipe(dt) {
    if (asTr) {
      asLeft -= dt;
      asP.x += asV.x * dt; asP.y += asV.y * dt;
      W.move(asTr, asP.x, asP.y, dt);
      if (asLeft <= 0) { W.up(asTr); asTr = null; }
      return;
    }
    asT -= dt; if (asT > 0) return;
    asT = autoswipe === 'fast' ? 0.25 : 1.4;
    G.touch();
    asP = { x: Math.random() * V.W * 0.6 + V.W * 0.1, y: Math.random() * cam.hy * 0.8 + 20 };
    var a = (Math.random() - 0.5) * 1.2 + (Math.random() < 0.8 ? 0 : Math.PI);
    var sp = 600 + Math.random() * 900;
    asV = { x: Math.cos(a) * sp, y: Math.sin(a) * sp };
    asLeft = 0.25 + Math.random() * 0.35;
    asTr = W.down(asP.x, asP.y);
  }

  var last = 0;
  WF.stats = { upd: 0, ren: 0, n: 0, max: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s2 = 0; s2 < steps; s2++) { if (autoswipe) autoSwipe(dt); step(dt); }
    CL.tint(pal, 2);
    LD.tint(pal, 2);
    A.update(dt, W.speed, G.S, swishAmount(), G.t);
    A.loops(FX.rain + 0.25 * Math.min(2, CL.darkCount()), TB.revN, TB.warn);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = WF.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++; st.max = Math.max(st.max, t2 - t1);
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  WF.render = render;
  WF.step = step;
})(window);
