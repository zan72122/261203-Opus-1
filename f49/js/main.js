/* からくり時計台 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, V = KT.view, L = KT.L, cam = KT.cam, SC = KT.scene, T = KT.tower;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var GM = KT.game, F = KT.figs, M = KT.mech, FX = KT.fx;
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
  if (KT.param('reset', '')) KT.fx.reset();
  if (skip > 0) GM.skip(skip);

  var DOLLK = 1.42;
  var t = 0;
  var TRC = [[0.75, 0.12, 0.12], [0.14, 0.24, 0.58]];
  /* 人形1体（pose はその人形のもの） */
  function doll(d, st) {
    if (d.ph === undefined || d.useBeat !== false) d.ph = st.beat;
    if (d.t === undefined) d.t = GM.t;
    var type = d.type || 'trumpet';
    if (type === 'trumpet') {
      var k = (d.side || (d.x < 0 ? -1 : 1)) < 0 ? 0 : 1;
      if (!d.col) d.col = TRC[k];
      if (!d.flag) d.flag = TRC[1 - k];
      if (d.raise === undefined) d.raise = 0;
      if (!d.side) d.side = k ? 1 : -1;
    }
    F.drawDoll(ctx, type, d.x + (st.slide || 0) + (st.shiver ? Math.sin(GM.t * 47 + d.x * 9) * 0.006 : 0), d.z, d.psi, d, DOLLK);
  }
  function clipArch(which, side) {
    var G = T.G;
    ctx.beginPath();
    if (which === 'c') T.archPath(ctx, 0, G.stage.floor, G.ctr.spring, G.ctr.hw);
    else T.archPath(ctx, side * G.side.x, G.stage.floor, G.side.spring, G.side.hw);
    ctx.rect(-6, -14.0 - 3, 12, 3 - (G.stage.floor - 12.85));
    ctx.clip();
  }
  function tiltOn(st) {
    if (!st.tilt) return;
    var fl = T.G.stage.floor;
    ctx.translate(0, -fl); ctx.rotate(st.tilt); ctx.translate(0, fl);
  }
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
    SC.t = t;
    SC.drawSky(ctx, P);
    if (KT.mini) KT.mini.drawSky(ctx);
    SC.drawClouds(ctx, P, t, dt);
    SC.drawGround(ctx, P);
    SC.drawBuildings(ctx, P, lamps);
    T.drawBody(ctx, P, lamps);
    /* 時計台の動く部分 */
    T.apply(ctx);
    F.setLight(P, lamps);
    var sh = GM.sh || {};
    M.drawWindow(ctx, GM.gearA, GM.esc, lamps, { stall: st.stallK || 0, shake: GM.heat > 0 ? 0.012 : 0, wobble: GM.phase === 'show' ? 1 : 0.4 }, GM.t);
    var hm = GM.minutes;
    if (GM.dizzy > 0) hm += Math.sin(GM.t * 13) * 4 * U.sat(GM.dizzy);
    if (GM.heat > 0) hm += Math.sin(GM.t * 40) * 0.4;
    F.drawHands(ctx, hm);
    F.drawDoorsBack(ctx, st);
    /* まんなかの扉の中（ラッパ吹き・のぞく人形） */
    var tr = st.trump, any = false;
    for (i = 0; i < tr.length; i++) if (tr[i].z > -0.58) any = true;
    if (any) {
      ctx.save(); clipArch('c'); tiltOn(st);
      F.useTint('s');
      for (i = 0; i < tr.length; i++) if (tr[i].z > -0.58) doll(tr[i], st);
      ctx.restore();
    }
    F.drawDoorsCenter(ctx, st);
    var late = [];
    if (st.dolls.length) {
      var ds = st.dolls.slice().sort(function (a, b) { return a.z - b.z; });
      for (i = 0; i < ds.length; i++) {
        var d = ds[i];
        if (d.late) { late.push(d); continue; }
        F.useTint('s');
        var clip = d.z < 0.3 && d.clip !== undefined ? d.clip : d.z < 0.3 ? 's' : null;
        ctx.save();
        if (clip) clipArch(clip === 'c' ? 'c' : 's', clip === 'l' ? -1 : clip === 'r' ? 1 : d.side);
        tiltOn(st);
        doll(d, st);
        ctx.restore();
      }
    }
    F.drawBalcony(ctx, lamps);
    F.drawBells(ctx, st, lamps);
    if (KT.birds) KT.birds.drawTower(ctx, P);
    for (i = 0; i < late.length; i++) { F.useTint('s'); doll(late[i], st); }
    M.drawWorld(ctx, GM.t);
    if (KT.mini) KT.mini.drawLate(ctx);
    drawHint();
    FX.draw(ctx, lamps);
    cam.apply(ctx);
    SC.drawTrees(ctx, P, t);
    SC.drawLamps(ctx, P, lamps);
    SC.drawLampGlow(ctx, lamps);
    if (KT.birds) KT.birds.drawFree(ctx, P);
    drawVignette(P);
    ctx.save(); ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    M.drawTray(ctx, GM.t, GM.hint === 'tray' && GM.hintA > 0.3, P.n > 0.3 || P.a2 > 0.8);
    if (GM.hint === 'drop' && GM.hintA > 0.05) {
      var id = M.dropped();
      if (id) {
        var o = M.dropScr(id);
        for (var k = 0; k < 2; k++) {
          var u = (GM.t * 0.7 + k * 0.5) % 1;
          ctx.strokeStyle = 'rgba(255,250,220,' + (0.7 * GM.hintA * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(o.x, o.y, 30 + u * 40, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    FX.drawMedals(ctx, dt);
    ctx.restore();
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
    if (a < 0.01 || (GM.hint !== 'clock' && GM.hint !== 'win')) return;
    var R = GM.hint === 'win' ? T.G.gearWin.rf : T.G.clock.rb, cy = GM.hint === 'win' ? -T.G.gearWin.h : -T.G.clock.h;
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
    try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    GM.down(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (!GM.ptr) return;
    var p = pos(e);
    GM.move(e.pointerId, p.x, p.y);
  });
  document.addEventListener('touchend', function () { if (KT.audio) KT.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function (e) { if (KT.audio) KT.audio.unlock(); GM.up(e.pointerId); });
  canvas.addEventListener('pointercancel', function (e) { GM.up(e.pointerId); });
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
    var x = Math.random() * V.W, y = Math.random() * V.H;
    GM.down(999, x, y); GM.up(999);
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
