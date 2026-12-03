/* ヘリコプター — 起動・描く順番・入力・ループ */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, TAU = U.TAU, DEG = U.DEG;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  HL.time = 0;
  var params = (g.location && g.location.search) || '';
  function num(name, def) { var m = new RegExp(name + '=(-?\\d+(\\.\\d+)?)').exec(params); return m ? parseFloat(m[1]) : def; }
  var speed = num('speed', 1);

  if (num('reset', 0)) { try { g.localStorage.removeItem('f45-heli-v1'); } catch (e) {} }
  HL.save.load();
  if (params.indexOf('round=') >= 0) HL.save.data.day = num('round', 0);
  HL.sky.init(); HL.land.init(); HL.grass.init(); HL.heli.init(); HL.model.build(); HL.dust.init();
  HL.fx.init(); HL.world.init(); HL.play.init();
  var G = HL.game, H = HL.heli, S = HL.sky, D = HL.dust, W = HL.world, P = HL.play, FX = HL.fx, SV = HL.save;
  G.layout();
  G.init();
  var glows = { red: U.blob(64, [255, 60, 50], 0.18, 1), green: U.blob(64, [80, 255, 120], 0.2, 1),
    white: U.blob(64, [255, 255, 250], 0.15, 1), pad: U.blob(64, [120, 255, 150], 0.12, 0.9), fly: U.blob(48, [220, 255, 130], 0.15, 1) };
  var skip = num('skip', 0); if (skip > 0) G.skip(skip);
  G.updateCam(0); G.snap = true; G.updateCam(0);

  /* ---------- 止まっている背景はとっておく（カメラと時間帯が変わらない間） ---------- */
  var bg = U.canvas(4, 4), bgx = bg.getContext('2d'), bgKey = '', misses = 0;
  function bgKeyNow() {
    return [cam.yaw.toFixed(4), cam.pitch.toFixed(4), cam.F.toFixed(1), V.W, V.H, V.dpr, S.env.tod.toFixed(2)].join('|');
  }
  function drawBackground() {
    var key = bgKeyNow();
    if (key === bgKey) { misses = 0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0); return; }
    misses++;
    if (misses > 3) {
      /* 動いている間は直接描く */
      HL.land.drawStatic(ctx); bgKey = ''; return;
    }
    if (bg.width !== canvas.width || bg.height !== canvas.height) { bg.width = canvas.width; bg.height = canvas.height; }
    bgx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    HL.land.drawStatic(bgx);
    bgKey = key;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
  }

  /* ---------- 夜の星・ほたる ---------- */
  var STARS = [], r0 = U.rng(321);
  for (var i = 0; i < 70; i++) STARS.push([(-80 + r0() * 170) * DEG, (6 + Math.pow(r0(), 0.7) * 50) * DEG, 0.5 + r0() * 1.3, r0() * TAU]);
  var SP = {};
  function drawStars() {
    var k = U.smooth(1.18, 1.42, S.env.tod);
    if (k < 0.01) return;
    ctx.fillStyle = '#fffbe8';
    for (var i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      cam.projDir(s[0], s[1], SP);
      if (SP.z < 0.1 || SP.x < 0 || SP.x > V.W || SP.y < 0 || SP.y > V.H) continue;
      ctx.globalAlpha = k * (0.55 + 0.45 * Math.sin(HL.time * 1.7 + s[3]));
      ctx.beginPath(); ctx.arc(SP.x, SP.y, s[2], 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawFireflies() {
    if (G.ending !== 'camp' || G.phase !== 'night' && G.phase !== 'fade') return;
    var k = U.smooth(2, 6, G.endT) * (1 - G.fade);
    if (k < 0.01) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 16; i++) {
      var t = HL.time * 0.35 + i * 1.7;
      var x = H.x + Math.sin(t * 1.3 + i) * (3 + i % 5), z = H.z - 2 + Math.cos(t * 0.9 + i * 2) * (2 + i % 4), y = 0.6 + 1.4 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 0.7));
      cam.proj(x, y, z, SP);
      if (SP.z < 1) continue;
      var bl = 0.5 + 0.5 * Math.sin(HL.time * (2 + i % 3) + i);
      var r = Math.max(4, 0.35 * SP.s);
      ctx.globalAlpha = k * bl;
      ctx.drawImage(glows.fly, SP.x - r, SP.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- ロープ ---------- */
  var RP = {}, RQ = {};
  function drawRope() {
    if (P.rope < 0.05 || G.phase !== 'play' && G.phase !== 'lift') return;
    var o = P.load || P.hk;
    H.localToScreen(0, 0.76, 0, RP);
    cam.proj(o.x, o.y, o.z, RQ);
    if (RQ.z < 1) return;
    var s = H.ss;
    ctx.strokeStyle = U.rgb(HL.land.lit([52, 50, 48], 30));
    ctx.lineWidth = Math.max(1, 0.045 * s);
    ctx.beginPath(); ctx.moveTo(RP.x, RP.y);
    if (P.slack) ctx.quadraticCurveTo((RP.x + RQ.x) / 2 + 0.3 * s, Math.max(RP.y, RQ.y) + 0.5 * s, RQ.x, RQ.y);
    else ctx.lineTo(RQ.x, RQ.y);
    ctx.stroke();
    if (!P.load) {
      /* フック（重りと、かぎ） */
      var r = Math.max(2.5, 0.16 * RQ.s);
      ctx.fillStyle = U.rgb(HL.land.lit([236, 180, 40], 30));
      ctx.beginPath(); ctx.arc(RQ.x, RQ.y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = U.rgb(HL.land.lit([70, 72, 78], 30)); ctx.lineWidth = Math.max(1.2, 0.05 * RQ.s);
      ctx.beginPath(); ctx.moveTo(RQ.x, RQ.y + r); ctx.lineTo(RQ.x, RQ.y + r * 2); ctx.arc(RQ.x + r * 0.6, RQ.y + r * 2, r * 0.6, Math.PI, 0.3, true); ctx.stroke();
    }
  }

  /* ---------- 世界の物を、ヘリより奥と手前に分けて描く ---------- */
  var ORD = [];
  function drawWorldObjs(far, hd) {
    ORD.length = 0;
    var hdist = Math.hypot(W.HOUSE.x, W.HOUSE.z);
    if ((hdist > hd) === far) ORD.push({ d: hdist, f: 0 });
    for (var i = 0; i < W.items.length; i++) {
      var it = W.items[i];
      if (it === P.load || it.st === 'gone') continue;
      var d = Math.hypot(it.x, it.z);
      if ((d > hd) === far) ORD.push({ d: d, f: 1, it: it });
    }
    ORD.sort(function (a, b) { return b.d - a.d; });
    for (i = 0; i < ORD.length; i++) {
      var o = ORD[i];
      if (o.f === 0) W.drawHouse(ctx); else W.drawItem(ctx, o.it);
    }
    if (far) W.drawLooseApples(ctx, hd, 1e9); else W.drawLooseApples(ctx, 0, hd);
  }

  function render() {
    var d = V.dpr, Wd = V.W, Hh = V.H;
    cam.begin();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    drawBackground();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    drawStars();
    S.drawClouds(ctx);
    W.drawRainbow(ctx);
    W.drawHill(ctx);
    W.drawWater(ctx);
    HL.land.drawLights(ctx, U.smooth(0.75, 1.05, S.env.tod), glows.pad);
    HL.land.drawSock(ctx);
    W.drawHint(ctx);
    /* ヘリの絵の明るさ */
    var e = S.env;
    if (H.cacheIx !== H.paintIx || Math.abs(H.cacheL - e.light) > 0.04 || Math.abs(H.cacheTod - e.tod) > 0.06 || H.cacheV !== V.ver) {
      H.buildCache(G.F0 / HL.PAD_Z * d * 1.05); H.cacheV = V.ver;
    }
    H.screen();
    var dist = Math.hypot(H.x - cam.ex, H.y - cam.ey, H.z - cam.ez);
    var hd = Math.hypot(H.x, H.z);
    var alpha = 1 - U.smooth(2800, 4300, dist);
    H.drawShadow(ctx, { az: e.sunAz, el: e.sunEl }, 1 - e.dusk * 0.8);
    for (var i = 0; i < W.items.length; i++) W.drawItemShadow(ctx, W.items[i]);
    var wash = { x: H.x, z: H.z, d: hd, wash: G.gwash, R: H.R, breeze: (1 - 0.65 * e.dusk) * (0.75 + 0.2 * G.weather.base), gust: P.gustK() + (P.gust.st === 'warn' ? 0.3 * P.gust.str : 0) };
    HL.grass.draw(ctx, wash, 'back');
    D.draw(ctx, false, hd);
    drawWorldObjs(true, hd);
    if (P.load) { var ld = P.load; W.drawItem(ctx, ld); }
    drawRope();
    if (alpha > 0.005 && H.sz > 0.5) {
      H.drawBody(ctx, alpha);
      H.drawDoor(ctx, alpha);
      H.drawRotor(ctx, alpha);
    }
    drawWorldObjs(false, hd);
    HL.grass.draw(ctx, wash, 'front');
    D.draw(ctx, true, hd);
    D.drawBits(ctx);
    FX.draw(ctx);
    if (alpha > 0.005) { H.drawLights(ctx, glows, alpha); H.drawDizzy(ctx, alpha); }
    drawFireflies();
    drawHint();
    drawRipples();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    SV.draw(ctx, G.phase === 'night' || G.phase === 'fade' ? 0.6 : 1);
    /* 日のかわりめ：朝の光でふわっと白く（暗くしない） */
    var f = Math.max(G.fade, G.fadeIn);
    if (f > 0.001) { ctx.fillStyle = 'rgba(252,246,232,' + f.toFixed(3) + ')'; ctx.fillRect(0, 0, Wd, Hh); }
  }

  /* さわってね の合図（文字なし）：ヘリのまわりに白い輪が広がる */
  var HP = {};
  function drawHint() {
    if (G.hint < 0.01) return;
    if (G.phase === 'stall' && G.broken && H.door > 0.3) H.localToScreen(-0.5, 1.6, H.nearSide() * 1.2, HP);
    else H.toScreen(-1.2, 1.7, HP);
    var s = H.ss, t = HL.time, small = G.phase === 'stall' && G.broken && H.door > 0.3;
    for (var k = 0; k < 2; k++) {
      var ph = ((t * 0.55 + k * 0.5) % 1);
      var r = s * (small ? 0.8 + ph * 1.6 : 2.2 + ph * 4.5);
      ctx.strokeStyle = 'rgba(255,255,255,' + (G.hint * 0.55 * (1 - ph)).toFixed(3) + ')';
      ctx.lineWidth = 3 + 4 * (1 - ph);
      ctx.beginPath(); ctx.ellipse(HP.x, HP.y, r * (small ? 1 : 1.35), r * (small ? 1 : 0.62), 0, 0, TAU); ctx.stroke();
    }
  }
  function drawRipples() {
    var rp = G.ripples;
    for (var i = 0; i < rp.length; i++) {
      var q = rp[i], u = q.t / 0.8;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - u)).toFixed(3) + ')';
      ctx.lineWidth = 3 * (1 - u) + 1;
      ctx.beginPath(); ctx.arc(q.x, q.y, 14 + 46 * u, 0, TAU); ctx.stroke();
    }
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    HL.audio.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    var p = pos(e);
    G.down(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) { var p = pos(e); G.move(e.pointerId, p.x, p.y); }, { passive: true });
  function upH(e) { G.up(e.pointerId); }
  canvas.addEventListener('pointerup', upH); canvas.addEventListener('pointercancel', upH); canvas.addEventListener('lostpointercapture', upH);
  document.addEventListener('touchend', function () { HL.audio.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面の大きさ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.2; });
  function doResize() { V.resize(); D.resize(); G.layout(); bgKey = ''; }
  document.addEventListener('visibilitychange', function () { HL.audio.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる（行ったり来たりしない） ---------- */
  var ft = [], lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; doResize(); }
  function adapt(ms, now) {
    if (document.hidden) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 21 && V.quality > 0.4) { ceil = V.quality * 0.95; setQuality(V.quality * 0.8); }
    else if (avg < 17.4 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  var last = 0, paused = false;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (paused) { render(); return; }
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var s = 0; s < steps; s++) G.update(dt);
    render();
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  HL.render = render;
  HL.adaptInfo = function () { return { q: V.quality, dpr: V.dpr, ceil: ceil }; };
  /* 確かめ用：時間を止めて自分で進める・世界の点を画面の点に */
  HL.test = {
    pause: function (v) { paused = v; },
    step: function (sec, n) { n = n || Math.round(sec * 30); for (var i = 0; i < n; i++) G.update(1 / 30); },
    scr: function (x, y, z) { cam.begin(); var o = {}; cam.proj(x, y, z, o); return { x: o.x, y: o.y }; },
    heliScr: function () { cam.begin(); H.screen(); var o = {}; H.localToScreen(-0.5, 1.6, 0, o); return { x: o.x, y: o.y }; }
  };
})(window);
