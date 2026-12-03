/* ロープウェイ — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, T = RW.terrain, S = RW.sky, R = RW.rope, G = RW.game;
  var C = RW.cloud, A = RW.audio, HU = RW.hud;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var SPEED = U.qp('speed') || 1;

  /* ---------- 世界づくり（起動時は少しずつ。空を見せながら） ---------- */
  W.make();
  S.set(0);
  G.init();
  if (HU) HU.init();
  var booting = true, bootStart = U.now(), bootMs = 0;
  var lightK = -1, relightRow = 0, relightFast = true;

  /* 光の色をまとめ直す（少しずつ） */
  function relightStep(rows) {
    var gs = W.grids;
    for (var i = 0; i < gs.length; i++) {
      var gr = gs[i], n = Math.ceil(gr.nz * rows);
      var j0 = Math.floor(relightRow * gr.nz), j1 = Math.min(gr.nz, j0 + n);
      gr.relight(S.L, j0, j1);
    }
    relightRow += rows;
    if (relightRow >= 0.999) { relightRow = 0; return true; }
    return false;
  }
  function relightFull() { for (var i = 0; i < W.grids.length; i++) W.grids[i].relight(S.L, 0, 1e9); lightK = S.k; relightRow = 0; }

  /* ---------- 描く ---------- */
  var tm = { terrain: 0, total: 0, objs: 0 };
  var hiA = 0, still = 0, hiCol = 0, lastCam = '';
  function render(dt) {
    var t0 = U.now();
    var cam = G.cam;
    V.set(cam.x, cam.y, cam.z, cam.yaw, cam.zoom, cam.oyK);
    /* 雲の上に出たら雲海を地面として描く */
    T.cloudOn = W.cloudsReady() ? U.sstep(W.CLOUD_TOP + 10, W.CLOUD_TOP + 60, V.y) : 0;
    T.deck = W.cloudsReady() ? 1 - U.sstep(W.CLOUD_BASE - 30, W.CLOUD_BASE - 3, V.y) : 0;
    /* 地形 */
    var camKey = [V.x.toFixed(2), V.y.toFixed(2), V.z.toFixed(2), V.yaw.toFixed(4), V.f.toFixed(2), V.oy.toFixed(1), lightK.toFixed(3), T.cloudOn.toFixed(2), T.deck.toFixed(2), V.W, V.H].join(',');
    var moved = camKey !== lastCam; lastCam = camKey;
    var B = T.ensure('lo', T.rs);
    if (moved || !B.ok) { T.full(B); B.ok = true; still = 0; hiA = 0; hiCol = 0; }
    else still += dt;
    tm.terrain = T.stat.ms;
    /* 止まっている間は細かく描き直す */
    var useHi = false;
    if (still > 0.25 && V.dpr * 0.9 > T.rs * 1.25) {
      var H = T.ensure('hi', Math.min(1.1, V.dpr * 0.75));
      if (hiCol === 0) H.done = false;
      if (!H.done) {
        var n = Math.ceil(H.w / 8);
        T.render(H, hiCol, Math.min(H.w, hiCol + n), { step: 0.008 });
        hiCol += n;
        if (hiCol >= H.w) { H.cx.putImageData(H.img, 0, 0); H.done = true; }
      } else { hiA = Math.min(1, hiA + dt / 0.6); useHi = true; }
    }
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    S.draw(ctx);
    if (C) C.drawHigh(ctx);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(B.cv, 0, 0, V.W, V.H);
    if (useHi && hiA > 0) { ctx.globalAlpha = U.smooth(hiA); ctx.drawImage(T.hi.cv, 0, 0, V.W, V.H); ctx.globalAlpha = 1; }
    S.drawSun(ctx);
    var t1 = U.now();
    if (C) { C.update(dt); C.drawBand(ctx, useHi && hiA > 0.5 ? T.hi : B); }
    if (HU) HU.drawUnder(ctx);
    drawObjects(ctx);
    tm.objs = U.now() - t1;
    drawHint(ctx);
    var t2 = U.now();
    if (HU) HU.draw(ctx);
    tm.hud = U.now() - t2;
    if (G.fade > 0) { ctx.fillStyle = 'rgba(0,0,0,' + U.smooth(G.fade).toFixed(3) + ')'; ctx.fillRect(0, 0, V.W, V.H); }
    tm.total = U.now() - t0;
  }
  function drawObjects(c) {
    /* 奥から：山頂駅・ふもとの駅（奥）→ 奥の線と青 → 鉄塔 → 手前の線と赤 → 駅の手前 */
    R.drawSummitBack(c);
    R.drawTownLights(c);
    R.drawBaseBack(c);
    R.drawTrack(c, W.GAUGE);
    R.drawCabin(c, G.cabB);
    R.drawTower(c);
    if (C) C.fogBack(c);
    R.drawTrack(c, -W.GAUGE);
    R.drawCabin(c, G.cabA);
    R.drawBaseFront(c);
    R.drawSummitFront(c);
    if (C) C.fogFront(c);
  }
  /* さわる合図：ゴンドラのまわりにやわらかい光の輪 */
  var o = {};
  function drawHint(c) {
    var a = G.hint;
    if (a < 0.02) return;
    var p = R.pose(G.cabA.s);
    if (!V.proj(p.x, p.y - R.HANG - R.BODY * 0.5 - 0.9, G.cabA.z, o)) return;
    var r0 = Math.max(40, 6.5 * o.k);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 2; i++) {
      var ph = ((G.t * 0.55 + i * 0.5) % 1);
      var rr = r0 * (0.7 + ph * 0.8);
      c.strokeStyle = 'rgba(255,246,220,' + (a * 0.5 * (1 - ph)).toFixed(3) + ')';
      c.lineWidth = 2 + 3 * (1 - ph);
      c.beginPath(); c.arc(o.x, o.y, rr, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }
  /* 起動中：暗い空に1本のロープ。小さなゴンドラが じゅんびの進み具合だけ進む（文字なし） */
  function drawBoot(c) {
    var cam = G.cam;
    V.set(cam.x, cam.y, cam.z, cam.yaw, cam.zoom, cam.oyK);
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    S.draw(c);
    c.fillStyle = 'rgba(0,0,0,0.88)';
    c.fillRect(0, 0, V.W, V.H);
    var pr = U.sat(W.jobI / Math.max(1, W.dayReady)), sz = Math.min(V.W, V.H) / 40;
    var x0 = V.W * 0.3, x1 = V.W * 0.7, y0 = V.H * 0.56, y1 = V.H * 0.44;
    var t = U.smooth(pr), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    c.strokeStyle = 'rgba(200,200,205,0.35)'; c.lineWidth = Math.max(1, sz * 0.08);
    c.beginPath(); c.moveTo(x0 - sz, y0 + sz * 0.12); c.lineTo(x1 + sz, y1 - sz * 0.12); c.stroke();
    c.strokeStyle = 'rgba(220,220,225,0.6)'; c.lineWidth = Math.max(1, sz * 0.1);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + sz * 1.1); c.stroke();
    c.fillStyle = 'rgba(200,40,44,0.9)';
    c.beginPath();
    if (c.roundRect) c.roundRect(x - sz * 1.1, y + sz * 1.1, sz * 2.2, sz * 1.3, sz * 0.3); else c.rect(x - sz * 1.1, y + sz * 1.1, sz * 2.2, sz * 1.3);
    c.fill();
    c.fillStyle = 'rgba(250,236,200,0.85)';
    c.fillRect(x - sz * 0.85, y + sz * 1.35, sz * 1.7, sz * 0.45);
  }

  /* ---------- 入力 ---------- */
  /* 画面の上の遊び（HUD）が先。HUD の外は 景色をさわった（手をふる・出発） */
  var downs = {};
  function pos(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (A) A.unlock();
    if (booting) return;
    var p = pos(e);
    downs[e.pointerId] = 1;
    try { if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); } catch (er) { /* なにもしない */ }
    if (HU && HU.down(e.pointerId, p[0], p[1])) return;
    G.tap(p[0], p[1]);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) {
    if (!downs[e.pointerId] || !HU) return;
    var p = pos(e);
    HU.move(e.pointerId, p[0], p[1]);
  });
  function up(e) {
    if (A) A.unlock();
    if (!downs[e.pointerId]) return;
    delete downs[e.pointerId];
    var p = pos(e);
    if (HU) HU.up(e.pointerId, p[0], p[1]);
  }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', up);
  document.addEventListener('touchend', function () { if (A) A.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.3; });
  document.addEventListener('visibilitychange', function () { if (A) A.pause(document.hidden); last = 0; if (document.hidden && HU) { HU.cancelAll(); downs = {}; } });

  /* ---------- 重いときは地形の解像度を下げる（行ったり来たりしない） ---------- */
  var ft = [], lastAdapt = 0, rsCeil = 0.5, rsFixed = U.qp('rs');
  if (rsFixed) T.rs = rsFixed;
  function adapt(ms, now) {
    if (document.hidden || rsFixed || booting) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 3000 || ft.length < 90) return;
    var a = ft.slice().sort(function (x, y) { return x - y; }), n = a.length - 6, avg = 0;
    for (var i = 0; i < n; i++) avg += a[i];
    avg /= n;
    if (avg > 24 && T.rs > 0.3) { rsCeil = T.rs * 0.96; T.rs = Math.max(0.3, T.rs * 0.85); lastAdapt = now; ft.length = 0; }
    else if (avg < 17.5 && T.rs < rsCeil - 0.01) { T.rs = Math.min(rsCeil, T.rs * 1.08); lastAdapt = now; ft.length = 0; }
    else lastAdapt = now;
  }

  /* ---------- メインループ ---------- */
  var last = 0, frames = 0;
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (booting) {
      W.step(40);
      if (W.ready()) {
        booting = false; bootMs = U.now() - bootStart;
        /* 鉄塔の足もとを地面にあわせる */
        var tg = 1e9;
        for (var lx = -1; lx <= 1; lx += 2) for (var lz = -1; lz <= 1; lz += 2) tg = Math.min(tg, W.near.gAt(W.TOWER.x + lx * 5.2, lz * 5.2));
        W.TOWER.ground = tg;
        S.under = 1; S.set(G.k); relightFull();
        G.fade = 1;
        doJump();
      } else { drawBoot(ctx); return; }
    }
    /* 遊んでいる間の残りの計算（雲・夕日の影） */
    if (!W.done()) W.step(3);
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) { V.resize(); lastCam = ''; } }
    for (var s = 0; s < SPEED; s++) G.update(dt);
    if (HU) HU.update(dt);
    /* 雲の下か上かで、日ざしの強さを切りかえる（雲の中で切りかえるので目立たない） */
    var und = G.cam.y < W.CLOUD_BASE + 60 ? 1 : 0;
    if (und !== S.under) { S.under = und; S.set(G.k); lightK = -1; }
    if (G.phase !== 'home' && G.fade > 0 && G.t < 3) G.fade = Math.max(0, G.fade - dt / 1.2);
    /* 光が変わったら色をまとめ直す */
    /* 光が変わったら色をまとめ直す（少しずつ：1回で全部の 6%。光の変化はゆっくりなので目立たない） */
    if (Math.abs(S.k - lightK) > 0.008 || relightRow > 0) {
      if (relightRow === 0) { relightFast = lightK < 0; lightK = S.k; }
      relightStep(relightFast ? 0.25 : 0.06);
    }
    render(dt);
    if (A) A.update(dt, G);
    G.events.length = 0;
    frames++;
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);

  /* ---------- 確かめ用（?t=秒 で先へ進める、?k= で夕方の具合） ---------- */
  function doJump() {
    var jump = U.qp('t');
    if (U.qp('k') !== null) { G.k = U.qp('k'); S.set(G.k); relightFull(); }
    if (!jump) return;
    W.step(1e9);
    var steps = Math.round(jump * 30);
    for (var j = 0; j < steps; j++) { G.update(1 / 30); G.events.length = 0; }
    S.under = G.cam.y < W.CLOUD_BASE + 60 ? 1 : 0;
    S.set(G.k);
    relightFull();
    G.fade = 0;
  }

  g.F39 = {
    G: G, V: V, W: W, T: T, S: S, R: R, P: RW.cargo, H: HU, A: A,
    buildMs: function () { return bootMs; },
    stat: function () {
      return {
        t: +G.t.toFixed(2), phase: G.phase, pt: +G.pt.toFixed(2), k: +G.k.toFixed(3), sA: +G.sA.toFixed(1), v: +G.vA.toFixed(1),
        camY: +V.y.toFixed(1), hud: +(tm.hud || 0).toFixed(2), terrain: +tm.terrain.toFixed(2), objs: +tm.objs.toFixed(2), total: +tm.total.toFixed(2),
        samples: T.stat.samples, rs: T.rs, dpr: V.dpr, frames: frames, boot: Math.round(bootMs), worldDone: W.done()
      };
    },
    render: render,
    /* 確かめ用：時間を進める（1/30秒きざみ） */
    step: function (sec) {
      var n = Math.round(sec * 30);
      for (var i = 0; i < n; i++) { G.update(1 / 30); if (HU) HU.update(1 / 30); G.events.length = 0; }
    }
  };
})(window);
