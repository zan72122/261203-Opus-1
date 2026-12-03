/* 観覧車 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  const KR = g.KR, U = KR.U, V = KR.view, cam = KR.cam, SK = KR.sky, WH = KR.wheel, PK = KR.park, WT = KR.water, A = KR.audio, G = KR.game, FX = KR.fx, ST = KR.stamps;
  if (KR.param('stamps', '') === 'reset') ST.reset();
  const canvas = document.getElementById('c');
  const qFix = parseFloat(KR.param('q', '0')) || 0;
  if (qFix) V.quality = qFix;
  V.init(canvas);
  const ctx = V.ctx;
  const speed = Math.max(1, parseFloat(KR.param('speed', '1')) || 1);
  const auto = KR.param('auto', '');

  /* 光のにじみ用の小さなキャンバス（1/4） */
  const GS = 0.25;
  let glow = null, gctx = null;
  function makeGlow() {
    glow = U.canvas(Math.ceil(V.W * GS) + 2, Math.ceil(V.H * GS) + 2);
    gctx = glow.getContext('2d');
  }
  function layout() {
    SK.resize(); PK.resize(); WT.resize(); makeGlow();
    SK.update(G.S, G.t, true, G.wt);
    PK.updateLayers(G.S, SK.pal, 2);
  }
  layout();

  function step(dt) {
    G.update(dt);
    FX.update(dt);
    PK.update(dt, G.t, G.flow);
    const hk = G.fail && G.fail.type === 'heat' ? Math.max(0.25, G.heat) : U.clamp((G.heat - 0.45) * 1.4, 0, 0.6);
    WH.heatK += (hk - WH.heatK) * Math.min(1, dt * 3);
    holdCheck();
  }

  /* 確認用：?off=sky,far,back,wheel,front,glow,water で描かない（重さの切り分け） */
  const OFF = (KR.param('off', '') || '').split(',');
  const on = (k) => OFF.indexOf(k) < 0;
  let frameN = 0;
  function render() {
    const t = G.t, S = G.S, W = V.W, H = V.H;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    SK.update(S, t, false, G.wt);
    const pal = SK.pal;
    if (on('sky')) SK.draw(ctx, WT.yW + 2); else { ctx.fillStyle = '#334'; ctx.fillRect(0, 0, W, H); }
    SK.drawMoon(ctx, S);
    SK.drawStars(ctx, S, t, G.lightsT >= 0 ? 1 - WH.lights.offK : 0);
    SK.drawBirds(ctx, S, t, G.wt);
    /* 虹・光の筋・流れ星・花火（遠くの山と街より奥） */
    if (on('fx')) FX.drawSky(ctx, S);
    SK.updateFar(S, pal);
    if (on('far')) SK.drawFar(ctx, S, t);
    PK.updateLayers(S, pal, frameN & 1);
    if (on('back')) PK.drawBack(ctx, S, t);
    /* にじみ */
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.globalCompositeOperation = 'source-over';
    gctx.clearRect(0, 0, glow.width, glow.height);
    gctx.globalCompositeOperation = 'lighter';
    const lightsK = G.lightsT >= 0 ? U.clamp((t - G.lightsT) / 2.5, 0, 1) : 0;
    if (on('wheel')) WH.draw(ctx, gctx, GS, S, t, pal, lightsK);
    if (on('front')) PK.drawFront(ctx, gctx, GS, S, t, G.parkK);
    ctx.globalCompositeOperation = 'lighter';
    if (on('glow')) {
      /* にじみは光のある所だけ重ねる：遊園地の帯と、夜の観覧車 */
      const y0 = Math.max(0, Math.floor((PK.bandY0 - 4) * GS)), y1 = Math.min(glow.height, Math.ceil((PK.shoreY + 14) * GS));
      ctx.drawImage(glow, 0, y0, glow.width, y1 - y0, 0, y0 / GS, glow.width / GS, (y1 - y0) / GS);
      if (lightsK > 0) {
        const b = WH.bbox, m = (b.x1 - b.x0) * 0.2 + 24;
        const bx0 = Math.max(0, Math.floor((b.x0 - m) * GS)), bx1 = Math.min(glow.width, Math.ceil((b.x1 + m) * GS));
        const by0 = Math.max(0, Math.floor((b.y0 - m) * GS));
        if (y0 > by0 && bx1 > bx0) ctx.drawImage(glow, bx0, by0, bx1 - bx0, y0 - by0, bx0 / GS, by0 / GS, (bx1 - bx0) / GS, (y0 - by0) / GS);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    if (on('fx')) FX.drawMid(ctx);
    if (on('water')) WT.draw(ctx, canvas, S, t, pal);
    if (on('fg')) PK.drawForeground(ctx, S, t);
    if (on('fx')) FX.drawTop(ctx);
    if (on('stamps')) ST.draw(ctx);
    drawUI();
    frameN++;
  }

  /* 合図（文字は使わない） */
  function ring(x, y, r, a, lw, col) {
    ctx.strokeStyle = 'rgba(' + (col || '255,255,255') + ',' + a.toFixed(3) + ')'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.stroke();
  }
  function drawUI() {
    const t = G.t;
    /* はじめ：観覧車のまんなかから、やさしい光の輪 */
    if (G.phase === 'still' && t > 1.6) {
      const k = U.sstep(1.6, 2.6, t);
      for (let i = 0; i < 2; i++) {
        const u = (t * 0.5 + i * 0.5) % 1, fr = 0.1 + u * 0.92, a = Math.sin(u * Math.PI) * k;
        WH.hintRing(ctx, fr, 0.2 * a, 9, '120,90,140');
        WH.hintRing(ctx, fr, 0.75 * a, 4, '255,248,228');
      }
    }
    for (const q of G.rings) {
      const k = q.t;
      ring(q.x, q.y, 10 + 40 * U.easeOut(k), 0.45 * (1 - k), 2.5);
    }
  }

  /* ---------- 入力：さわる（すぐ反応）・長押し（ブレーキ）・なぞる（回す向き） ---------- */
  function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  const ptrs = new Map();
  const HOLD_MS = 380, MOVE_PX = 14;
  function hubAng(x, y) { const hb = WH.hub(); return Math.atan2(y - hb.y, x - hb.x); }
  function down(id, x, y) {
    const z = G.tap(x, y);
    if (ptrs.size > 10) ptrs.clear();
    ptrs.set(id, { x0: x, y0: y, x: x, y: y, t0: g.performance.now(), zone: z, held: false, moved: false, acc: 0, ang: hubAng(x, y) });
  }
  function move(id, x, y) {
    const q = ptrs.get(id); if (!q) return;
    q.x = x; q.y = y;
    if (!q.moved && Math.hypot(x - q.x0, y - q.y0) > MOVE_PX) q.moved = true;
    if ((q.zone === 'wheel' || q.zone === 'hub') && !q.held) {
      const a = hubAng(x, y), d = U.adiff(a, q.ang);
      q.ang = a;
      if (q.moved) q.acc = G.swipe(d, q.acc + d);
    }
  }
  function up(id) {
    const q = ptrs.get(id); if (!q) return;
    if (q.held) G.holdEnd(id);
    ptrs.delete(id);
  }
  /* 動かさずに押したままなら長押し（観覧車の上だけ） */
  function holdCheck() {
    const tn = g.performance.now();
    ptrs.forEach(function (q, id) {
      if (q.held || q.moved || (q.zone !== 'wheel' && q.zone !== 'hub')) return;
      if (tn - q.t0 > HOLD_MS) { q.held = true; G.holdStart(q.x, q.y, id); }
    });
  }
  KR.input = { down: down, move: move, up: up };
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    A.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* なにもしない */ }
    const p = pos(e);
    down(e.pointerId, p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('pointermove', function (e) { if (!ptrs.has(e.pointerId)) return; const p = pos(e); move(e.pointerId, p.x, p.y); });
  canvas.addEventListener('pointerup', function (e) { A.unlock(); up(e.pointerId); });
  canvas.addEventListener('pointercancel', function (e) { up(e.pointerId); });
  canvas.addEventListener('lostpointercapture', function (e) { up(e.pointerId); });
  document.addEventListener('touchend', function () { A.unlock(); }, { passive: true });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });

  /* ---------- 画面サイズ ---------- */
  let resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });
  function doResize() { V.resize(); layout(); }
  document.addEventListener('visibilitychange', function () { A.pause(document.hidden); last = 0; });

  /* ---------- 重いときは解像度を下げる ---------- */
  const ft = []; let lastAdapt = 0, ceil = 1;
  function setQuality(q) { V.quality = q; lastAdapt = g.performance.now(); ft.length = 0; V.resize(); layout(); }
  function adapt(ms, now) {
    if (document.hidden || qFix) return;
    ft.push(ms); if (ft.length > 90) ft.shift();
    if (now - lastAdapt < 2500 || ft.length < 75) return;
    const a = ft.slice().sort((x, y) => x - y), n = a.length - 6;
    let avg = 0; for (let i = 0; i < n; i++) avg += a[i]; avg /= n;
    /* とても重いときは大きく、少し重いときは少しずつ下げる */
    if (avg > 30 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(Math.max(0.5, V.quality * 0.72)); }
    else if (avg > 21 && V.quality > 0.5) { ceil = V.quality * 0.95; setQuality(Math.max(0.5, V.quality * 0.86)); }
    else if (avg < 17.2 && V.quality < ceil - 0.01) setQuality(Math.min(ceil, V.quality * 1.1));
    else lastAdapt = now;
  }

  /* 確認用：でたらめにさわる（タップ・長押し・なぞる・いろいろな場所） */
  let atT = 0, aHold = null, aSwipe = null;
  function autoTap(dt) {
    if (aHold) { aHold.t -= dt; if (aHold.t <= 0) { G.holdEnd(aHold.id); aHold = null; } }
    if (aSwipe) { const d = aSwipe.d * dt * 3; aSwipe.acc = G.swipe(d, aSwipe.acc + d); aSwipe.t -= dt; if (aSwipe.t <= 0) aSwipe = null; }
    atT -= dt; if (atT > 0) return;
    atT = auto === 'fast' ? 0.25 : 1.1;
    const r = Math.random(), hb = WH.hub();
    if (r < 0.1 && !aHold) {
      const x = hb.x + (Math.random() - 0.5) * hb.r, y = hb.y + (Math.random() - 0.5) * hb.r;
      G.tap(x, y); aHold = { id: 'auto', t: 0.5 + Math.random() * 6 }; G.holdStart(x, y, 'auto');
    } else if (r < 0.18 && !aSwipe) aSwipe = { d: Math.random() < 0.5 ? -1 : 1, acc: 0, t: 0.4 + Math.random() };
    else if (r < 0.24) G.tap(WH.lamp.x, WH.lamp.y);
    else if (r < 0.3) G.tap(hb.x, hb.y);
    else G.tap(Math.random() * V.W, Math.random() * V.H);
  }

  /* 確認用：?t=秒 で先に進めておく */
  const skip = parseFloat(KR.param('t', '0')) || 0;
  if (skip > 0) {
    for (let s = 0; s < skip * 30; s++) { if (auto) autoTap(1 / 30); step(1 / 30); }
    SK.update(G.S, G.t, true, G.wt);
    PK.updateLayers(G.S, SK.pal, 2);
  }

  let last = 0;
  KR.stats = { upd: 0, ren: 0, n: 0, max: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) doResize(); }
    const t0 = g.performance.now();
    for (let s = 0; s < speed; s++) { if (auto) autoTap(dt); step(dt); }
    A.update(dt, { turn: G.fail && G.fail.type === 'heat' ? 0 : G.turn, night: U.sstep(0.6, 1, G.S), coasterFast: PK.coaster.fast, coasterLift: PK.coaster.lift && PK.coaster.wait <= 0 });
    const t1 = g.performance.now();
    render();
    const t2 = g.performance.now();
    const st = KR.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++; st.max = Math.max(st.max, t2 - t1);
    adapt(dt * 1000, now);
  }
  g.requestAnimationFrame(frame);
  KR.render = render;
})(window);
