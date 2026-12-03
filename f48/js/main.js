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
  LK.props.init();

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
  /* 遊ぶときの構え：閘門ぜんたい（両方の門・ハンドル・浮き輪の台）が見えるように、少し高く引いて見る */
  var PLAY_L = [0, 52, -86, 0, 10, 4, 50];        /* x は fx を足す */
  var PLAY_P = [-115, 80, -95, 0, 6, -6, 62];
  /* 閘室の水が低いときは、壁のかげにならないように上から見おろす */
  var PLAY_LO = [0, 84, -66, 0, 1, 9, 50];
  var aspK = 0, lowK = 0;
  var POSE = {}, poseAsp = -1, PLAY = null;
  function mixPose(a, b, k) { return a.map(function (v, i) { return U.lerp(v, b[i], k); }); }
  function setPoses() {
    var a = V.W / Math.max(1, V.H);
    if (a === poseAsp) return;
    poseAsp = a;
    var k = U.sstep(1.08, 0.8, a);
    for (var n in POSE_L) POSE[n] = mixPose(POSE_L[n], POSE_P[n], k);
    aspK = k;
  }
  var camOverride = LK.param('cam', '');
  var cs = null;  /* なめらかに追う今の構え */
  var GLt = D.gates.low, GUt = D.gates.up;
  /* 見る範囲（x）：閘門ぜんたい＋近くにいる船の、閘門がわの半分。川底が見えているときは上の運河も */
  var fx = 75, fk = 1;
  function frameX() {
    var a = -6, b = D.Lc + 6, x0 = S.x0(), x1 = S.x1(), i, rv = U.sstep(D.upBot + 3.4, D.upBot + 0.25, G.lv[2]);
    /* いま押した浮き輪を見る（そのあいだは船よりこちら） */
    var rs = LK.props.rings, ring = false;
    for (i = 0; i < rs.length; i++) if (rs[i].pushT !== undefined && G.t - rs[i].pushT < 7) { ring = true; a = Math.min(a, rs[i].x - 26); b = Math.max(b, rs[i].x + 26); }
    if (!ring && x1 > -260 && x0 < D.Lc + 260) {
      if (x1 < 20 && rv < 0.2) a = Math.min(a, x1 - 72);
      else if (x0 > D.Lc - 20) b = Math.max(b, x0 + 72);
    }
    if (rv > 0.2) { var kr = U.sat(rv * 1.4); b = U.lerp(b, Math.max(b, D.Lc + 95), kr); if (!ring) a = U.lerp(a, Math.min(70, b - 175), kr); }
    /* いまさわった門・どっと流れている門は、かならず見えるように */
    var fg = G.rush ? G.rush.gate : (G.lastGate && G.t - G.lastGateT < 8 ? G.lastGate : null);
    if (fg === GUt) b = Math.max(b, D.Lc + 30); else if (fg === GLt) a = Math.min(a, -30);
    return [(a + b) * 0.5, U.clamp((b - a) / 164, 1, 1.6)];
  }
  function playPose() {
    var p = mixPose(mixPose(PLAY_L, PLAY_LO, lowK), PLAY_P, aspK);
    for (var i = 0; i < 3; i++) p[i] = p[i + 3] + (p[i] - p[i + 3]) * fk;
    p[0] += fx; p[3] += fx;
    return p;
  }
  /* さわらずに見ているときの構え（もとの、場面ごとの見せかた） */
  function cinePose() {
    var z = G.zone(), d = S.dir, lv = G.lv;
    if (d < 0 || U.sstep(D.upBot + 3.4, D.upBot + 0.25, lv[2]) > 0.2) return playPose();
    if (z === 'down') return POSE.wait;
    if (z === 'gate' && S.x < D.Lc * 0.5) return mixPose(POSE.wait, POSE.close, U.sstep(-70, G.XIN, S.x));
    if (z === 'ch' && GUt.open < 0.05) {
      if (GLt.open > 0.05 && S.x < G.XIN + 2) return mixPose(POSE.wait, POSE.close, U.sstep(-70, G.XIN, S.x));
      var f = U.sat((lv[1] - D.yL) / (D.yU - D.yL));
      if (f < 0.9) return mixPose(POSE.close, POSE.fill, U.sstep(0.03, 0.4, f));
      return mixPose(POSE.fill, POSE.top, U.sstep(0.9, 1, f));
    }
    /* 前の門が開いて、船が出ていく */
    var k = U.sstep(G.XIN, G.XIN + 260, S.x), pz = mixPose(POSE.top, POSE.exit, k);
    pz[3] = Math.max(pz[3], Math.min(D.Lc + 300, S.x + S.L + 30));
    if (S.x > D.Lc + 200) pz = mixPose(pz, playPose(), U.sstep(D.Lc + 200, D.Lc + 330, S.x));
    return pz;
  }
  G.camMode = 'cine';
  function poseFor() {
    if (camOverride) return camOverride.split(',').map(parseFloat);
    G.camMode = (!G.touched || G.idle > 16) ? 'cine' : 'play';
    return G.camMode === 'cine' ? cinePose() : playPose();
  }
  function updateCam(dt) {
    setPoses();
    var lk = U.sstep(7.5, 2.5, G.lv[1]);
    lowK = dt > 0 ? U.approach(lowK, lk, 0.6, dt) : lk;
    var fr = frameX();
    if (dt > 0) { fx = U.approach(fx, fr[0], 0.7, dt); fk = U.approach(fk, fr[1], 0.7, dt); } else { fx = fr[0]; fk = fr[1]; }
    var tg = poseFor();
    var rate = G.camMode === 'play' ? 1.3 : 0.9;
    if (!cs || dt <= 0) cs = tg.slice();
    else for (var i = 0; i < 7; i++) cs[i] = U.approach(cs[i], tg[i], rate, dt);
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
    Wt.drawFall(ctx, lv);
    LK.props.drawWater(ctx, true);
    S.draw(ctx);
    S.drawSmoke(ctx);
    LK.props.drawWater(ctx, false);
    for (i = 0; i < after.length; i++) after[i][0].drawLeaf(ctx, after[i][1], after[i][2]);
    if (cam.x < 0) Wt.drawLeaks(ctx, lv, 'low');
    Wt.drawDrops(ctx);
    W.drawList(ctx, W.near);
    SC.drawNear(ctx);
    LK.props.drawFx(ctx);
    LF.draw(ctx);
    LF.drawUI(ctx, G, S);
  }

  /* ---------- 入力 ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  var tmpP = {}, tmpQ = {};
  /* 門：門のまんなかからの近さ（1 より小さいと当たり） */
  function gateScore(gt, x, y) {
    var gp = G.gatePos(gt), lvl = gt === GLt ? Math.max(G.lv[0], G.lv[1]) : Math.max(G.lv[1], G.lv[2]);
    cam.proj(gp[0] + D.leaf * 0.3 * gt.open, (lvl + D.gateTop) * 0.5 + 1, gp[2], tmpP);
    if (tmpP.z < 1) return 9;
    var r = Math.max(56, 13 * tmpP.s), dx = x - tmpP.sx, dy = y - tmpP.sy;
    return Math.sqrt(dx * dx + dy * dy) / r;
  }
  /* 船：船の芯（船尾から船首）の線からの近さ */
  var wa = [0, 0, 0], wb = [0, 0, 0];
  function shipScore(x, y) {
    S.wpos(8, 0, 9, wa); S.wpos(84, 0, 6, wb);
    cam.proj(wa[0], wa[1], wa[2], tmpP); cam.proj(wb[0], wb[1], wb[2], tmpQ);
    if (tmpP.z < 1 || tmpQ.z < 1) {
      var b = S.screenBox();
      return x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 ? 0.5 : 9;
    }
    var ax = tmpQ.sx - tmpP.sx, ay = tmpQ.sy - tmpP.sy, l2 = ax * ax + ay * ay || 1;
    var t = U.clamp(((x - tmpP.sx) * ax + (y - tmpP.sy) * ay) / l2, 0, 1);
    var px = tmpP.sx + ax * t - x, py = tmpP.sy + ay * t - y;
    var r = Math.max(48, 9.5 * (tmpP.s + (tmpQ.s - tmpP.s) * t));
    return Math.sqrt(px * px + py * py) / r;
  }
  var lastWater = 0;
  /* さわった場所で、こたえを変える */
  function tapAt(x, y) {
    var A = LK.audio, PR = LK.props;
    LF.ring(x, y);
    G.touch();
    var p = PR.hit(x, y);
    if (p) {
      if (p.kind === 'valve') { G.cmdValve(p.v, 'tap'); return { k: 'valve', v: p.v }; }
      if (p.kind === 'wheel') { G.fixWheel(p.v); return { k: 'wheel' }; }
      if (p.kind === 'stand') { PR.throwRing(); return { k: 'stand' }; }
      if (p.kind === 'ring') { PR.pushRing(p.r); return { k: 'ring' }; }
      if (p.kind === 'box') { PR.tapBox(p.b); return { k: 'box' }; }
      if (p.kind === 'item') { PR.tapItem(p.it); return { k: 'item' }; }
      if (p.kind === 'cloud') { G.makeRain(); return { k: 'sky' }; }
      if (p.kind === 'house') { if (p.gt.hot > 0) G.cool(p.gt); else A.tick(); return { k: 'house' }; }
    }
    var sL = gateScore(GLt, x, y), sU = gateScore(GUt, x, y), sS = shipScore(x, y) * 0.95;
    var m = Math.min(sL, sU, sS);
    if (m < 1) {
      if (m === sS) { G.cmdShip('tap'); return { k: 'ship' }; }
      G.cmdGate(m === sL ? GLt : GUt);
      return { k: 'gate' };
    }
    if (y < cam.horizonY()) {
      if (G.needRain()) G.makeRain(); else LF.gullAt(x, y);
      return { k: 'sky' };
    }
    var land = cam.unproj(x, y, D.yTop);
    if (land && (land.z < 0 || land.z > D.Wc)) { A.tick(); return { k: 'land' }; }
    var lv = G.lv, tries = [[lv[2], D.Lc, 1e9], [lv[1], 0, D.Lc], [lv[0], -1e9, 0]];
    for (var i = 0; i < 3; i++) {
      var h = cam.unproj(x, y, tries[i][0]);
      if (h && h.z > 0 && h.z < D.Wc && h.x > tries[i][1] && h.x <= tries[i][2]) {
        Wt.addRing(h.x, h.z); A.plop((x / cam.W) * 1.4 - 0.7);
        /* 船のそばの水をたたくと、波で船がゆれる（つづけてたたくと大きく） */
        var quick = G.t - lastWater < 0.6; lastWater = G.t;
        if (h.x > S.x - 30 && h.x < S.x + S.L + 30) G.sh.rollV += (h.z < S.z ? 1 : -1) * (quick ? 0.013 : 0.006);
        return { k: 'water' };
      }
    }
    A.tick();
    return { k: 'wall' };
  }
  LK.tapAt = tapAt;
  /* 長くおさえたとき */
  function holdOn(tg) {
    if (!tg) return;
    if (tg.k === 'ship') G.cmdShip('hold');
    else if (tg.k === 'valve') G.cmdValve(tg.v, 'hold');
  }
  LK.holdOn = holdOn;
  var downs = {};
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (LK.audio) LK.audio.unlock();
    var p = pos(e);
    downs[e.pointerId] = { t: 0, tg: tapAt(p.x, p.y), held: false };
  }, { passive: false });
  function upP(e) { delete downs[e.pointerId]; LK.audio.unlock(); }
  canvas.addEventListener('pointerup', upP);
  canvas.addEventListener('pointercancel', upP);
  canvas.addEventListener('pointerleave', function (e) { delete downs[e.pointerId]; });
  function holds(dt) {
    for (var id in downs) {
      var d = downs[id];
      d.t += dt;
      if (!d.held && d.t > 0.55) { d.held = true; holdOn(d.tg); }
      if (d.t > 0.5) G.idle = 0;
    }
  }
  /* iPad の Safari は指をはなしたときでないと音を出せないことがある */
  document.addEventListener('touchend', function () { LK.audio.unlock(); }, { passive: true });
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
    holds(dt);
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
  /* 確認用：時間を進める（描かない） */
  LK.step = function (dt, n) {
    for (var i = 0; i < (n || 1); i++) { holds(dt); G.update(dt); Wt.update(dt, G); LF.update(dt); updateCam(dt); }
  };
})(window);
