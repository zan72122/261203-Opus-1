/* 閘門 — 起動・描く順番・入力・メインループ */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, V = LK.view, cam = LK.cam, R = LK.r3d, D = LK.D, W = LK.world, Wt = LK.water, S = LK.ship, G = LK.game, SK = LK.sky, SC = LK.scene, LF = LK.life;
  var canvas = document.getElementById('c');
  V.init(canvas);
  var ctx = V.ctx;
  var speed = parseFloat(LK.param('speed', '1')) || 1;

  W.build();
  SC.build();
  Wt.init();
  LF.init();
  G.init();

  /* ---------- カメラの構え（見学台の上から。場面ごとに、ゆっくり向きを変える） ---------- */
  function look(px, py, pz, tx, ty, tz, fovDeg) {
    var dx = tx - px, dz = tz - pz;
    return { x: px, y: py, z: pz, yaw: Math.atan2(dx, dz), pitch: Math.atan2(py - ty, Math.sqrt(dx * dx + dz * dz)), fov: fovDeg * U.D2R };
  }
  /* 構え：[位置 x,y,z, 見る点 x,y,z, 画角] */
  /* 横長の画面の構え（横から見る） */
  var POSE_L = {
    wait:  [5, 45, -43, -34, 1, 12, 56],
    close: [-14, 40, -34, 30, 3, 12, 54],
    fill:  [-8, 40, -30, 70, 5, 12, 52],
    top:   [-6, 42, -34, 108, 8, 12, 50],
    exit:  [40, 38, -32, D.Lc + 300, 10, 12, 50]
  };
  /* 縦長の画面の構え（運河にそって、船のうしろから見る） */
  var POSE_P = {
    wait:  [-150, 46, -14, -30, 0, 14, 56],
    close: [-75, 50, -14, 30, 2, 14, 56],
    fill:  [-55, 50, -14, 70, 6, 14, 54],
    top:   [-40, 50, -14, 105, 9, 14, 52],
    exit:  [-10, 46, -12, D.Lc + 300, 9, 14, 52]
  };
  var POSE = {}, poseAsp = -1;
  function mixPose(a, b, k) { return a.map(function (v, i) { return U.lerp(v, b[i], k); }); }
  function setPoses() {
    var a = V.W / Math.max(1, V.H);
    if (a === poseAsp) return;
    poseAsp = a;
    var k = U.sstep(1.08, 0.8, a);
    for (var n in POSE_L) POSE[n] = mixPose(POSE_L[n], POSE_P[n], k);
  }
  var camOverride = LK.param('cam', '');
  var cs = null;  /* なめらかに追う今の構え */
  function poseFor(ph) {
    if (camOverride) return camOverride.split(',').map(parseFloat);
    if (ph === 'wait' || ph === 'openLow' || ph === 'arrive') return POSE.wait;
    /* 船について、見る点を動かす */
    if (ph === 'enter') return mixPose(POSE.wait, POSE.close, U.sstep(-70, G.xIn, S.x));
    if (ph === 'closeLow') return POSE.close;
    if (ph === 'fill') return mixPose(POSE.close, POSE.fill, U.sstep(0.5, 7, G.pt));
    if (ph === 'top' || ph === 'openUp') return POSE.top;
    if (ph === 'exit' || ph === 'closeUp' || ph === 'away') {
      /* 船について見る点を前へ、カメラも少しずつ前へ */
      var k = U.sstep(G.xIn, G.xIn + 260, S.x), pz = mixPose(POSE.top, POSE.exit, k);
      pz[3] = Math.max(pz[3], Math.min(D.Lc + 300, S.x + S.L + 30));
      return pz;
    }
    if (ph === 'drain') return mixPose(POSE.exit, POSE.wait, U.sstep(3, 12, G.pt));
    return POSE.fill;
  }
  function updateCam(dt) {
    setPoses();
    var tg = poseFor(G.phase);
    if (!cs || dt <= 0) cs = tg.slice();
    else for (var i = 0; i < 7; i++) cs[i] = U.approach(cs[i], tg[i], 0.9, dt);
    cam.set(look(cs[0], cs[1], cs[2], cs[3], cs[4], cs[5], cs[6]));
  }

  /* 確認用：?t=秒 で、その時間まで先に進めておく */
  var skip = parseFloat(LK.param('t', '0')) || 0;
  for (var s = 0; s < skip * 30; s++) { G.update(1 / 30); Wt.update(1 / 30, G); LF.update(1 / 30); updateCam(1 / 30); }
  updateCam(0);

  function gateBefore(gate, side) {
    if (gate.open > 0.85) return side === 1;
    var shipMid = S.x + S.L * 0.5;
    return (shipMid > gate.xh) === (cam.x > gate.xh);
  }

  /* 水にうつるもの（R.mirror が入っているあいだに呼ばれる） */
  function reflect(c, y, id) {
    R.lo = true;
    W.drawFarWalls(c, G.lv);
    if (id === 1) W.drawLiftWall(c, G.lv[1]);
    D.gates.low.drawLeaf(c, 1, y); D.gates.low.drawLeaf(c, 0, y);
    D.gates.up.drawLeaf(c, 1, y); D.gates.up.drawLeaf(c, 0, y);
    if (Math.abs(S.wl - y) < 0.01) S.draw(c);
    R.lo = false;
  }

  function render() {
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.lineJoin = 'round'; ctx.lineWidth = 0.8;
    R.count = 0;
    var lv = G.lv;
    SK.draw(ctx, G.t);
    W.drawList(ctx, W.far);
    SC.drawFields(ctx, SC.fields);
    SC.drawFar(ctx);
    Wt.draw(ctx, lv, reflect);
    Wt.drawShipShadow(ctx, lv, false);
    Wt.drawSurface(ctx, lv);
    W.drawFarWalls(ctx, lv);
    Wt.drawShipShadow(ctx, lv, true);
    W.drawLiftWall(ctx, lv[1]);
    var after = [], i, sd;
    var gates = [D.gates.low, D.gates.up];
    for (i = 0; i < 2; i++) for (sd = 1; sd >= 0; sd--) {
      var gt = gates[i];
      /* カメラがわの水面より下は見えない */
      var yc = i === 0 ? (cam.x < gt.xh ? lv[0] : lv[1]) : (cam.x < gt.xh ? lv[1] : lv[2]);
      if (gateBefore(gt, sd)) gt.drawLeaf(ctx, sd, yc); else after.push([gt, sd, yc]);
    }
    Wt.drawLeaks(ctx, lv, 'up');
    Wt.drawJets(ctx, lv);
    Wt.drawSplash(ctx, lv);
    S.draw(ctx);
    S.drawSmoke(ctx);
    for (i = 0; i < after.length; i++) after[i][0].drawLeaf(ctx, after[i][1], after[i][2]);
    if (cam.x < 0) Wt.drawLeaks(ctx, lv, 'low');
    Wt.drawDrops(ctx);
    W.drawList(ctx, W.near);
    SC.drawNear(ctx);
    LF.draw(ctx);
    LF.drawUI(ctx, G, S);
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /* さわった場所で、こたえを変える（どこをさわっても少しずつ先へ進む） */
  function tapAt(x, y) {
    var A = LK.audio;
    LF.ring(x, y);
    G.tap();
    var b = S.screenBox(), pad = 20;
    if (x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad) {
      A.horn(0.9 + Math.random() * 0.5); S.puff(10, true); S.puff(3);
      return 'ship';
    }
    if (y < cam.horizonY()) { LF.gullAt(x, y); return 'sky'; }
    var land = cam.unproj(x, y, D.yTop);
    if (land && (land.z < 0 || land.z > D.Wc)) { A.tick(); return 'land'; }
    var lv = G.lv, tries = [[lv[2], D.Lc, 1e9], [lv[1], 0, D.Lc], [lv[0], -1e9, 0]];
    for (var i = 0; i < 3; i++) {
      var h = cam.unproj(x, y, tries[i][0]);
      if (h && h.z > 0 && h.z < D.Wc && h.x > tries[i][1] && h.x <= tries[i][2]) {
        Wt.addRing(h.x, h.z); A.plop((x / cam.W) * 1.4 - 0.7);
        return 'water';
      }
    }
    A.tick();
    return 'wall';
  }
  LK.tapAt = tapAt;
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (LK.audio) LK.audio.unlock();
    var p = pos(e);
    tapAt(p.x, p.y);
  }, { passive: false });
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { LK.audio.unlock(); }, { passive: true });
  canvas.addEventListener('pointerup', function () { LK.audio.unlock(); });
  ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'].forEach(function (n) {
    document.addEventListener(n, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  });
  document.addEventListener('visibilitychange', function () { LK.audio.pause(document.hidden); last = 0; });

  var resizeT = 0;
  g.addEventListener('resize', function () { resizeT = 0.25; });

  /* 確認用：?autotap=1|fast で、子どもが適当にさわり続ける */
  var autotap = LK.param('autotap', ''), atT = 0;
  function autoTap(dt) {
    atT -= dt; if (atT > 0) return;
    atT = autotap === 'fast' ? 0.15 : 1.2;
    tapAt(Math.random() * cam.W, Math.random() * cam.H);
  }

  var last = 0;
  LK.stats = { upd: 0, ren: 0, n: 0 };
  function frame(now) {
    g.requestAnimationFrame(frame);
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (resizeT > 0) { resizeT -= dt; if (resizeT <= 0) V.resize(); }
    var t0 = g.performance.now();
    var steps = speed > 1 ? Math.round(speed) : 1;
    for (var k = 0; k < steps; k++) { if (autotap) autoTap(dt); G.update(dt); Wt.update(dt, G); LF.update(dt); }
    LK.audio.update(dt, G);
    updateCam(dt);
    var t1 = g.performance.now();
    render();
    var t2 = g.performance.now();
    var st = LK.stats; st.upd += t1 - t0; st.ren += t2 - t1; st.n++;
    adapt(now - (frame.prev || now)); frame.prev = now;
  }

  /* 重いときは画素を少しへらす（iPad でもなめらかに） */
  var aq = { sum: 0, n: 0, good: 0, warm: 1.5, downs: 0 };
  function adapt(ms) {
    if (aq.warm > 0) { aq.warm -= ms / 1000; return; }
    if (ms <= 0 || ms > 60) return;   /* 裏に回ったときなどは数えない */
    aq.sum += ms; aq.n++;
    if (aq.n < 90) return;
    var avg = aq.sum / aq.n; aq.sum = 0; aq.n = 0;
    if (avg > 22 && V.quality > 0.55) {
      V.quality = Math.max(0.55, Math.round((V.quality - 0.15) * 100) / 100); aq.downs++; aq.good = 0; V.resize();
    } else if (avg < 17.5 && V.quality < 1 && aq.downs < 4) {
      if (++aq.good >= 4) { V.quality = Math.min(1, Math.round((V.quality + 0.1) * 100) / 100); aq.good = 0; V.resize(); }
    } else aq.good = 0;
  }
  g.requestAnimationFrame(frame);
  LK.render = render;
})(window);
