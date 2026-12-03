/* 製氷 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U, V = SEI.view, cam = SEI.cam, S = SEI.scene, M = SEI.mold, G = SEI.game;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var mods = function () { return [SEI.fog, SEI.light, SEI.block, SEI.audio]; };

  var Wd = SEI.world, Pp = SEI.props;
  var t0 = g.performance.now();
  S.init(); M.init();
  if (SEI.fog) SEI.fog.init();
  if (SEI.light) SEI.light.init();
  if (SEI.block) SEI.block.init();
  var t1 = g.performance.now();
  function bakeAll() {
    S.bake(); M.resize();
    if (SEI.props) SEI.props.layout();
    if (SEI.light) SEI.light.resize();
    if (SEI.fog) SEI.fog.resize();
    if (SEI.block) SEI.block.resize();
    makeVignette();
  }
  var vig = null;
  function makeVignette() {
    var W = V.W, H = V.H;
    vig = ctx.createRadialGradient(W * 0.5, H * 0.55, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.62);
    vig.addColorStop(0, 'rgba(8,14,22,0)'); vig.addColorStop(0.6, 'rgba(8,14,22,0.16)'); vig.addColorStop(1, 'rgba(8,14,22,0.55)');
  }
  bakeAll();
  G.init();
  var t2 = g.performance.now();
  SEI.timing = { init: Math.round(t1 - t0), bake: Math.round(t2 - t1) };

  /* 確認用：?t=秒 でその時刻まで進める、?auto=秒 でその間隔でさわる */
  var jump = parseFloat(SEI.param('t', '0')) || 0;
  var autoTap = parseFloat(SEI.param('auto', '0')) || 0, autoT = 0;
  var speed = parseFloat(SEI.param('speed', '1')) || 1;
  function step(dt) {
    if (autoTap > 0) { autoT -= dt; if (autoT <= 0) { autoT = autoTap; G.press('auto', V.W * (0.3 + Math.random() * 0.4), V.H * (0.4 + Math.random() * 0.3)); G.release('auto'); } }
    G.update(dt);
    M.updateDrops(dt, G);
    if (SEI.fog) SEI.fog.update(dt, G);
    if (SEI.light) SEI.light.update(dt, G);
    if (SEI.block) SEI.block.update(dt, G);
    if (SEI.props) SEI.props.update(dt, G);
    if (SEI.audio) SEI.audio.update(dt, G);
    G.ev.length = 0;
    levelStable = Math.abs(G.level - lastLevel) < 1e-4 ? levelStable + dt : 0; lastLevel = G.level;
  }
  var levelStable = 0, lastLevel = 0;
  /* 氷の絵を、すきま時間に少しずつ作る（氷の高さが変わったら作りなおす） */
  function blockWork() {
    var Bk = SEI.block;
    if (!Bk) return;
    var ph = G.phase, h;
    if (ph === 'idle' || ph === 'fill' || ph === 'freeze' || ph === 'frozen') h = G.P >= 0.25 || ph === 'frozen' ? G.iceTop : G.level;
    else if (ph === 'release') h = G.iceTop;
    else h = -1;
    if (h > Wd.BOT + 0.03 && Math.abs(h - Bk.h) > 0.004 && (levelStable > 0.6 || ph === 'frozen' || ph === 'release')) Bk.setHeight(h);
    if (Bk.ready) return;
    if (G.blockShown()) Bk.finishNow();
    else Bk.work(ph === 'idle' ? 9 : ph === 'frozen' || ph === 'release' ? 14 : 6);
  }
  if (jump > 0) { for (var s = 0; s < jump * 30; s++) step(1 / 30); }
  if (SEI.param('rt', '') === 'now' && SEI.block) SEI.block.finishNow();

  /* 確認用：?off=fog,air,floor,vig,sparks,block,surf で層を止める */
  var OFF = {}; SEI.param('off', '').split(',').forEach(function (k) { if (k) OFF[k] = 1; });
  function render() {
    var t = G.t, d = V.dpr, Fg = OFF.fog ? null : SEI.fog, Lt = SEI.light, Bk = SEI.block;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(S.bg, 0, 0);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    Pp.begin();
    S.drawFans(ctx, G.fanAng, G.fan);
    Pp.drawCooler(ctx, G, t);
    if (Lt && !OFF.floor) Lt.drawFloor(ctx, G, t);
    Pp.drawFloor(ctx, G, t);
    Pp.drawLever(ctx, G, t, frameDt);
    if (Fg) Fg.draw(ctx, G, 'back');
    Pp.drawBasket(ctx, G, t, 'back');
    Pp.drawItems(ctx, G, t, 'home');
    Pp.drawBasket(ctx, G, t, 'front');
    M.drawRigBack(ctx, G);
    M.drawInner(ctx, G);
    var resPhase = G.phase === 'lift' || G.phase === 'after' || G.phase === 'away';
    if (G.blockShown()) { Bk.draw(ctx, G, t); Pp.drawItems(ctx, G, t, 'block'); }
    else if (!(resPhase && G.liftY > 0.001) && !OFF.surf) { M.drawSurface(ctx, G, t); Pp.drawRipples(ctx, G, t); Pp.drawItems(ctx, G, t, 'mold'); }
    Pp.drawSlush(ctx, G, t);
    registerMold();
    M.drawShell(ctx, G, t);
    Pp.drawDrain(ctx, G, t, frameDt);
    Pp.drawSpill(ctx, G, t);
    M.drawDrops(ctx);
    Pp.drawFaucet(ctx, G, t, frameDt);
    M.drawRig(ctx, G, t);
    Pp.drawCart(ctx, G, t, frameDt);
    Pp.drawPendant(ctx, G, t, frameDt);
    Pp.drawItems(ctx, G, t, 'free');
    Pp.drawParticles(ctx, G, t);
    if (Lt && !OFF.air) Lt.drawAir(ctx, G, t);
    if (Fg) Fg.draw(ctx, G, 'front');
    if (Lt && !OFF.sparks) Lt.drawSparks(ctx, G, t);
    Pp.drawStars(ctx, G, t);
    drawUI(t);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (!OFF.hud) Pp.drawHUD(ctx, G, t);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (!Fg && !OFF.vig) { ctx.fillStyle = vig; ctx.fillRect(0, 0, V.W, V.H); }
  }

  /* 型・氷の当たり判定（小道具より優先は低い） */
  function registerMold() {
    var B = Wd.block, SH = Wd.shell;
    if (G.blockShown() && G.phase !== 'away') Pp.hits.push({ k: 'block', i: 0, pr: 40, poly: Pp.boxHull(B.x0, B.y0, B.z0, B.x1, B.y1, B.z1, 14) });
    else if (G.liftY < 0.05) Pp.hits.push({ k: 'mold', i: 0, pr: 35, poly: Pp.boxHull(SH.x0, 0, SH.z0, SH.x1, SH.y1, SH.z1, 8) });
  }
  /* さわる合図（文字は使わない）：型のまわりに、やさしく広がる輪 */
  function ring(x, y, rx, ry, a, lw) {
    ctx.strokeStyle = 'rgba(235,246,255,' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, U.TAU); ctx.stroke();
  }
  function drawUI(t) {
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    var i;
    if (G.phase === 'idle' && G.t > 2.0 && G.round === 1 && G.taps === 0) {
      var c0 = cam.p(0, SEI.world.block.y1, 0, [0, 0, 0]), e = cam.p(0.62, SEI.world.block.y1, 0, [0, 0, 0]);
      var rx = Math.abs(e[0] - c0[0]) * 1.25 + 20;
      for (i = 0; i < 2; i++) {
        var u = ((t * 0.5 + i * 0.5) % 1);
        ring(c0[0], c0[1], rx * (0.8 + u * 0.5), rx * 0.42 * (0.8 + u * 0.5), 0.42 * (1 - u) * U.sstep(2.0, 3.0, t), 3);
      }
    }
    for (i = 0; i < G.rings.length; i++) {
      var q = G.rings[i], k = q.t / 1.1;
      ring(q.x, q.y, 12 + 50 * U.easeOut(k), 12 + 50 * U.easeOut(k), 0.45 * (1 - k), 2.5);
    }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (SEI.audio) SEI.audio.unlock();
    var p = pos(e);
    G.press(e.pointerId, p.x, p.y);
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) { var p = pos(e); G.move(e.pointerId, p.x, p.y); });
  document.addEventListener('touchend', function () { if (SEI.audio) SEI.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function (e) { G.release(e.pointerId); if (SEI.audio) SEI.audio.unlock(); });
  canvas.addEventListener('pointercancel', function (e) { G.release(e.pointerId); });
  g.addEventListener('blur', function () { G.releaseAll(); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0, lastW = g.innerWidth, lastH = g.innerHeight;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  function doResize() {
    if (g.innerWidth === lastW && g.innerHeight === lastH && !forceResize) return;
    lastW = g.innerWidth; lastH = g.innerHeight; forceResize = false;
    V.resize(); bakeAll();
  }
  var forceResize = false;
  document.addEventListener('visibilitychange', function () { if (SEI.audio) SEI.audio.pause(document.hidden); last = 0; G.releaseAll(); });

  /* ---------- 重いときは解像度を下げる ---------- */
  var qFix = parseFloat(SEI.param('q', '0')) || 0;
  if (qFix) { V.quality = qFix; forceResize = true; doResize(); }
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; forceResize = true; doResize(); }
  function adapt(ms, now) {
    if (qFix || document.hidden) return;
    /* 氷の絵を作っている間と、はじめの3秒は測らない */
    if ((SEI.block && !SEI.block.ready) || G.t < 3) { ft.length = 0; return; }
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 4000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 24 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(V.quality * 0.8); }
    else if (avg < 16.5 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.12));
    else lastAdapt = now;
  }

  var last = 0, frameDt = 1 / 60;
  SEI.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    frameDt = dt;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var ta = g.performance.now();
    for (var k = 0; k < speed; k++) step(dt);
    blockWork();
    var tb = g.performance.now();
    render();
    var tc = g.performance.now();
    var st = SEI.stats; st.upd += tb - ta; st.ren += tc - tb; st.n++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  SEI.render = render;
  /* 確認用：小道具の当たり判定の中心をさわる（k：種類、i：番号、hold：秒） */
  SEI.test = {
    find: function (k, i) {
      if (k === 'puddle') {
        var w = i || (G.pud.main.area > 0.01 ? 'main' : 'front'), sh = Pp.pudGeo(w, G.pud[w].area);
        var dz = w === 'main' ? -sh.R * 0.7 : 0;
        return SEI.cam.p(sh.cx, 0.003, sh.cz + dz);
      }
      var hs = Pp.hits, best = null;
      for (var j = 0; j < hs.length; j++) { var h = hs[j]; if (h.k === k && (i === undefined || h.i === i)) { if (!best || h.pr > best.pr) best = h; } }
      if (!best) return null;
      if (best.poly) { var cx = 0, cy = 0; best.poly.forEach(function (p) { cx += p[0] / best.poly.length; cy += p[1] / best.poly.length; }); return [cx, cy]; }
      return [best.x, best.y];
    },
    tap: function (k, i) { var p = SEI.test.find(k, i); if (!p) return null; var h = G.press('t', p[0], p[1]); G.release('t'); return h.k; },
    press: function (k, i) { var p = SEI.test.find(k, i); if (!p) return null; return G.press('h', p[0], p[1]).k; },
    up: function () { G.release('h'); },
    step: function (sec) { for (var s2 = 0; s2 < sec * 30; s2++) step(1 / 30); blockWork(); render(); }
  };
})(window);
