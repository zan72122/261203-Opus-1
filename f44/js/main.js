/* 飛行機の離陸 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, V = AP.view, cam = AP.cam, SK = AP.sky, CL = AP.clouds, W = AP.world, PL = AP.plane, G = AP.game, PR = AP.props, LG = AP.log;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(AP.param('speed', '1')) || 1;

  SK.update(3.6);
  W.init();
  CL.init();
  G.init();
  CL.bakeAll();

  /* 確認用：?skip=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(AP.param('skip', '0')) || 0;
  var autotap = AP.param('autotap', '');
  /* 確認用：?manual=1 なら時間は進めない（AP.sim で進める） */
  var manual = AP.param('manual', '') === '1';
  function step(dt) {
    G.update(dt);
    /* さわって急がせると、エンジンの音も少し高くなる */
    if (AP.audio) AP.audio.record(G.t, PL.x, PL.y, PL.z, Math.min(1.04, G.n1 + G.boost * 0.05 + G.hold * 0.03));
  }
  if (skip > 0) {
    for (var s = 0; s < skip * 30; s++) { step(1 / 30); CL.update(1 / 30, 0); }
    CL.bakeAll();
  }

  var pcen = [0, 0, 0], vp = {};
  function depthOf(x, y, z) { cam.proj(x, y, z, vp); return vp.s > 0 ? vp.d : -1; }
  function render() {
    var t = G.t, night = SK.pal.night;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SK.render(ctx);
    SK.drawStars(ctx, t);
    SK.drawVenus(ctx, W.glow);
    var hz = cam.horizonY();
    SK.drawSun(ctx, hz + 1);
    /* 雲：飛行機より遠いものを先に */
    CL.prepare();
    var air = PL.y > 30, pd = air ? PL.depth() : 1e9;
    CL.draw(ctx, air ? pd : -1, 1e12);
    /* 虹（雨のふっている空に、太陽を背にして見える） */
    SK.drawRainbow(ctx, G.rb, G.rbDouble);
    W.drawSkyline(ctx);
    W.drawCity(ctx, t, night);
    W.drawGrass(ctx, night);
    W.drawGround(ctx, night);
    W.drawSlabs(ctx, night);
    W.drawApronLines(ctx);
    W.drawPools(ctx, night);
    /* あめ雲の下の雨 */
    CL.drawRain(ctx, t, G.windV);
    W.drawBuildings(ctx, night, t);
    PR.towerFlash(ctx, G.towerFlash, t);
    W.drawCars(ctx, lastDt, night);
    W.drawSock(ctx, t);
    /* 飛行機（動く1機とゲートの3機）・カート・けん引車と灯火を、遠いものから順に重ねる */
    var pdep = PL.depth();
    PL.center(pcen);
    var cover = air ? CL.cover(pcen[0], pcen[1], pcen[2]) : 0;
    var objs = parkedList(t);
    objs.push([pdep, null]);
    if (G.cart.vis > 0.02) { var dc = depthOf(G.cart.x, 1, G.cart.z); if (dc > 0) objs.push([dc, 'cart']); }
    if (G.tug.vis > 0.02) { var dt2 = depthOf(G.tug.x, 1, G.tug.z); if (dt2 > 0) objs.push([dt2, 'tug']); }
    objs.sort(function (a, b) { return b[0] - a[0]; });
    var prev = 1e9;
    for (var oi = 0; oi < objs.length; oi++) {
      var ob = objs[oi][1];
      W.drawLights(ctx, t, night, objs[oi][0], prev, G);
      if (ob === 'cart') PR.drawCart(ctx, G);
      else if (ob === 'tug') PR.drawTug(ctx, G);
      else if (ob) PL.drawOther(ctx, t, W, ob);
      else {
        /* 地上で力いっぱい回っているときは、うしろの景色がゆらぐ */
        if (PL.y < 40) PL.drawHaze(ctx, t, U.sat((G.n1 - 0.55) / 0.35) * (1 - PL.y / 40));
        /* 雲の中に入ると、うすく見える */
        PL.draw(ctx, t, W, 1 - cover * 0.9);
      }
      prev = objs[oi][0];
    }
    W.drawLights(ctx, t, night, 0, prev, G);
    PR.drawBags(ctx, G);
    PR.drawFx(ctx, G);
    if (air) { CL.draw(ctx, -1, pd); PL.cloudGlow(ctx, t, W, cover); }
    PR.drawDrizzle(ctx, t, G.drizzle, G.windV);
    PR.drawWind(ctx, t, G.windV, G.gust);
    drawUI();
  }

  var pk = {};
  /* 画面に入っているゲートの飛行機と、その奥行き */
  function parkedList(t) {
    var list = W.parked, ds = [];
    for (var i = 0; i < list.length; i++) { cam.proj(list[i].x, 5, list[i].z, pk); if (pk.s > 0 && pk.x > -400 && pk.x < cam.W + 400) ds.push([pk.d, list[i]]); }
    return ds;
  }
  var lastDt = 0.016, uiDt = 0.016;

  /* さわったところの合図（文字は使わない） */
  function ring(x, y, r, a, lw) {
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  var pp = {}, cp = {};
  function planeScreen() { PL.center(pcen); cam.proj(pcen[0], pcen[1], pcen[2], pp); return pp.s > 0; }
  function drawUI() {
    var t = G.t, i, ph = G.phase, S = Math.min(cam.W, cam.H);
    var psz = PL.screenSize().size, pr = Math.max(50, psz * 0.42);
    /* はじめ：荷物のカートと飛行機のまわりに、やさしく広がる輪 */
    if (ph === 'wait') {
      var c = G.cart;
      if (c.mode === 'stay' && G.cartN > 0 && G.userLoad === 0 && G.t > 3) {
        cam.proj(c.x, 1.8, c.z, cp);
        if (cp.s > 0) PR.ring(ctx, cp.x, cp.y, Math.max(46, 5 * cp.s), U.sstep(3, 4, t), t);
      }
      if (G.taps === 0 && G.t > 6.5 && planeScreen()) PR.ring(ctx, pp.x, pp.y, pr * 0.7, 0.6 * U.sstep(6.5, 7.5, t), t + 0.3);
    } else if (ph === 'stuck' && G.tug.mode === 'stay' && G.act > 2) {
      cam.proj(G.tug.x, 1.6, G.tug.z, cp);
      if (cp.s > 0) PR.ring(ctx, cp.x, cp.y, Math.max(44, 4 * cp.s), U.sstep(2, 3, G.act), t);
    } else if ((ph === 'unload' && G.act > 1.5) || ph === 'cool') {
      if (planeScreen()) PR.ring(ctx, pp.x, pp.y, pr * 0.8, ph === 'cool' ? 0.8 : U.sstep(1.5, 2.5, G.act), t);
    } else if (ph === 'climb') {
      /* 遊べる雲：まだくぐっていない雲に、ときどき輪 */
      var ta = G.t - G.liftAt;
      if (ta > 3 && ta < 45 && !G.route.length && G.act > 3) {
        var a = U.sstep(3, 5, ta) * (1 - U.sstep(35, 45, ta)) * 0.6;
        for (var k in CL.play) {
          var pc = CL.play[k];
          if (G.seen[k] || pc.fa < 0.6) continue;
          cam.proj(pc.x, pc.y + pc.hm * 0.5, pc.z, cp);
          if (cp.s <= 0 || cp.x < 0 || cp.x > cam.W || cp.y < 0 || cp.y > cam.H) continue;
          PR.ring(ctx, cp.x, cp.y, Math.max(50, pc.wm * 0.3 * cp.s), a, t + k.length * 0.37);
        }
      }
    }
    /* 選んだ雲：金色の輪が広がる */
    for (i = 0; i < G.picks.length; i++) {
      var q = G.picks[i], pc2 = q.c;
      cam.proj(pc2.x, pc2.y + pc2.hm * 0.5, pc2.z, cp);
      if (cp.s <= 0) continue;
      var u = q.t / 1.2, r0 = Math.max(50, pc2.wm * 0.3 * cp.s);
      ctx.strokeStyle = 'rgba(255,224,120,' + (0.6 * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cp.x, cp.y, r0 * (0.7 + 0.6 * U.easeOut(u)), 0, U.TAU); ctx.stroke();
    }
    /* 「いま！」 */
    if (G.cueT >= 0 && ph === 'roll' && planeScreen()) PR.cue(ctx, pp.x, pp.y, pr * 0.9, t, U.sat((G.t - G.cueT) / 0.2));
    /* デッキの吹き流し（風をかえる） */
    var ts = G.startAt >= 0 ? G.t - G.startAt : -1;
    PR.drawDeckSock(ctx, t, G.windV, G.gust, ph === 'taxi' && !G.windN && ts > 3 && ts < 13 ? 0.6 * U.sstep(3, 4, ts) * (1 - U.sstep(12, 13, ts)) : 0);
    for (i = 0; i < G.rings.length; i++) {
      var rg = G.rings[i], kk = rg.t / 0.9;
      ring(rg.x, rg.y, 14 + 46 * U.easeOut(kk), 0.4 * (1 - kk), 2.5);
    }
    /* シール帳 */
    LG.draw(ctx, t, uiDt);
    /* 次の飛行機へ：やわらかな夕方の色でつなぐ */
    if (G.fade > 0.003) { ctx.fillStyle = 'rgba(46,40,72,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* ---------- 入力（押す・動かす・はなす） ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  var curId = null;
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    AP.audio.unlock();
    var p = pos(e);
    /* 何本の指でも、さわったところは反応する。動かす・長押しは最後の指で */
    if (curId !== null) G.pup();
    curId = e.pointerId;
    G.pdown(p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (e.pointerId !== curId) return;
    var p = pos(e);
    G.pmove(p.x, p.y);
  });
  function up(e) {
    AP.audio.unlock();
    if (e.pointerId !== curId) return;
    curId = null;
    G.pup();
  }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { AP.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  function doResize() { V.resize(); SK.resize(); }
  document.addEventListener('visibilitychange', function () { AP.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); SK.resize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 120) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 120) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 8, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 22 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.82); }
    else if (avg < 17.6 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  /* 確認用：子どもが適当にさわり続ける（ときどき長押し・はらう） */
  var atT = 0, atG = null;
  function autoTap(dt) {
    if (atG) {
      atG.t += dt;
      if (atG.sw) G.pmove(atG.x + atG.dx * Math.min(1, atG.t / 0.15), atG.y + atG.dy * Math.min(1, atG.t / 0.15));
      if (atG.t >= atG.dur) { G.pup(); atG = null; }
      return;
    }
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.25 : 1.1;
    var x = Math.random() * V.W, y = Math.random() * V.H, r = Math.random();
    G.pdown(x, y);
    atG = { t: 0, x: x, y: y, dur: r < 0.15 ? 1.2 : 0.08, sw: r > 0.9, dx: (Math.random() - 0.5) * 400, dy: (Math.random() - 0.5) * 300 };
    if (atG.sw) atG.dur = 0.2;
  }

  var last = 0;
  AP.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now; lastDt = dt;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var t0 = g.performance.now();
    var steps = manual ? 0 : speed > 1 ? Math.round(speed) : 1;
    for (var s2 = 0; s2 < steps; s2++) { if (autotap) autoTap(dt); step(dt); }
    uiDt = dt * steps;
    CL.update(dt * steps, 2);
    AP.audio.update(dt, G.t);
    AP.audio.rain(G.drizzle);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = AP.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  AP.render = render;
  AP.step = step;
  AP.sim = function (sec, each) {
    var n = Math.round(sec * 30);
    for (var i = 0; i < n; i++) { step(1 / 30); CL.update(1 / 30, 0); if (each && each() === false) return i / 30; }
    return sec;
  };
})(window);
