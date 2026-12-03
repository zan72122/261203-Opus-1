/* ジェットコースター — 進行（2編成を交互に走らせる）と、カメラ（見物人の目）の動き
   はじめ：駅で列車が待つ。さわる（または 7 秒たつ）と発車。巻き上げをカタカタ登り、頂上から落ちてループ。
   戻ってきてブレーキで止まると、駅で待っていた次の列車が発車して登りはじめる。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam, TR = JC.track;
  var G = JC.game = {};
  G.AUTO = 7;

  var F = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] };

  G.init = function () {
    var M = TR.mark;
    G.trains = [new JC.Train(0, M.stationStop, 'load'), new JC.Train(1, M.brakeStop, 'hold')];
    G.feature = 0; G.t = 0; G.started = false; G.taps = 0; G.rings = []; G.cheerT = 0; G.readyT = 0;
    G.events = []; G.passed = {}; G.waveT = 0;
    buildKeys();
    var k = camKey(0);
    G.cam = { x: k.p[0], y: k.p[1], z: k.p[2], vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, wy: 0, wp: 0, fov: k.fov };
    var tg = lookTarget(G.trains[0], k);
    var dir = aim(tg);
    G.cam.yaw = dir[0]; G.cam.pitch = dir[1];
    applyCam();
  };

  /* ---------- カメラの台本（駅を出てからの距離 q ごと） ---------- */
  var KEYS;
  function buildKeys() {
    var M = TR.mark, s0 = M.stationStop, q = function (s) { return TR.ahead(s0, s); };
    var at = function (s, up) { var o = TR.at(s); return [o.p[0], o.p[1] + (up || 0), o.p[2]]; };
    var loopC = [-100, 13.5, 38], crest = at(M.crest), stn = at(M.stationStop - 6, 1), end = TR.ahead(s0, M.brakeStop);
    var dropB = at(M.dropBottom);
    /* 見物人はほぼ同じ場所に立って、首を振り、ズームする */
    var home = [-24, 1.7, -46];
    KEYS = [
      { q: 0, p: home, fov: 70, a: crest, k: 0.4 },
      { q: 8, p: home, fov: 46, a: crest, k: 0.2 },
      { q: q(M.turnR) + 20, p: [-28, 1.7, -45], fov: 40, a: [30, 6, 30], k: 0.15 },
      { q: q(M.liftStart) + 6, p: [-36, 1.7, -43], fov: 30, a: crest, k: 0.16 },
      { q: q(M.crest) - 20, p: [-46, 1.7, -42], fov: 25, a: crest, k: 0.04 },
      { q: q(M.crest) - 2, p: [-52, 1.7, -41], fov: 38, a: dropB, k: 0.12 },
      { q: q(M.dropBottom0), p: [-56, 1.7, -40], fov: 50, a: loopC, k: 0.32 },
      { q: q(M.loopIn), p: [-60, 1.7, -38], fov: 45, a: loopC, k: 0.5 },
      { q: q(M.loopOut), p: [-62, 1.7, -38], fov: 47, a: loopC, k: 0.4 },
      { q: q(M.turnTop), p: [-62, 1.7, -40], fov: 44, a: [-130, 5, 10], k: 0.12 },
      { q: q(M.hop), p: [-54, 1.7, -41], fov: 46, a: [-60, 4, 0], k: 0.1 },
      { q: q(M.brakeStart), p: [-42, 1.7, -42], fov: 50, a: stn, k: 0.3 },
      { q: end, p: home, fov: 70, a: crest, k: 0.4 }
    ];
  }
  function camKey(q) {
    for (var i = 1; i < KEYS.length; i++) {
      if (q <= KEYS[i].q) {
        var A = KEYS[i - 1], B = KEYS[i], t = U.smooth((q - A.q) / Math.max(1e-6, B.q - A.q));
        return { p: [U.lerp(A.p[0], B.p[0], t), U.lerp(A.p[1], B.p[1], t), U.lerp(A.p[2], B.p[2], t)], fov: U.lerp(A.fov, B.fov, t),
          a: [U.lerp(A.a[0], B.a[0], t), U.lerp(A.a[1], B.a[1], t), U.lerp(A.a[2], B.a[2], t)], k: U.lerp(A.k, B.k, t) };
      }
    }
    var L = KEYS[KEYS.length - 1];
    return { p: L.p.slice(), fov: L.fov, a: L.a.slice(), k: L.k };
  }
  /* 列車のまんなか（＋少し先）と、見せたい場所をまぜた点を見る */
  function lookTarget(tr, key) {
    var o = TR.at(tr.carS(2) + tr.v * 0.35, F);
    var p = U.comb(o.p, 0, o.t, 0, o.s, 1.0, o.u);
    return [U.lerp(p[0], key.a[0], key.k), U.lerp(p[1], key.a[1], key.k), U.lerp(p[2], key.a[2], key.k)];
  }
  function aim(tg) {
    var dx = tg[0] - G.cam.x, dy = tg[1] - G.cam.y, dz = tg[2] - G.cam.z;
    return [Math.atan2(dx, dz), Math.atan2(dy, Math.sqrt(dx * dx + dz * dz))];
  }
  var dbgCam = (JC.param('cam', '') || '').split(',').map(parseFloat);
  function applyCam() {
    var c = G.cam;
    if (dbgCam.length >= 4) { c.x = dbgCam[0]; c.y = dbgCam[1]; c.z = dbgCam[2]; c.fov = dbgCam[3]; }
    cam.x = c.x; cam.y = c.y; cam.z = c.z; cam.yaw = c.yaw; cam.pitch = U.clamp(c.pitch, -0.3, 0.9); cam.fov = c.fov;
    /* ほんの少しの手ぶれ（人が見ている感じ） */
    cam.yaw += 0.0016 * Math.sin(G.t * 0.7) + 0.0008 * Math.sin(G.t * 1.9 + 1);
    cam.pitch += 0.0012 * Math.sin(G.t * 0.9 + 2);
    /* 縦長の画面：芝生ばかりにならないよう、見る所を画面のまんなかより少し下に */
    if (cam.H > cam.W) cam.pitch += Math.atan(0.07 * cam.H / (0.5 * Math.max(cam.W, cam.H * 0.78) / Math.tan(cam.fov * Math.PI / 360)));
    cam.update();
  }
  /* ばねで目標へ（位置はゆっくり、向きは速めに） */
  function spring(x, v, target, w, dt) {
    var a = w * w * (target - x) - 2 * w * v;
    v += a * dt; x += v * dt;
    return [x, v];
  }
  function updateCam(dt) {
    var tr = G.trains[G.feature], q = tr.state === 'load' ? 0 : tr.q;
    var key = camKey(q), c = G.cam, r;
    /* 縦長の画面：列車に寄せて、少し広く */
    if (cam.W < cam.H) { key.k *= 0.6; key.fov = Math.min(80, key.fov * 1.04); }
    r = spring(c.x, c.vx, key.p[0], 0.6, dt); c.x = r[0]; c.vx = r[1];
    r = spring(c.y, c.vy, key.p[1], 0.6, dt); c.y = r[0]; c.vy = r[1];
    r = spring(c.z, c.vz, key.p[2], 0.6, dt); c.z = r[0]; c.vz = r[1];
    c.fov = U.approach(c.fov, key.fov, 1.4, dt);
    var tg = lookTarget(tr, key), dir = aim(tg);
    /* 速いときほど、向きの追いかけを速く */
    var w = 2.2 + 3.2 * U.sstep(4, 22, tr.v);
    var dy = U.angDiff(c.yaw, dir[0]);
    r = spring(0, c.wy, dy, w, dt); c.yaw += r[0]; c.wy = r[1];
    r = spring(c.pitch, c.wp, dir[1], w, dt); c.pitch = r[0]; c.wp = r[1];
    applyCam();
  }

  /* ---------- 進行 ---------- */
  function dispatch(i) {
    var tr = G.trains[i];
    if (!tr.dispatch()) return;
    G.feature = i; G.started = true; G.readyT = 0; G.waveT = 4;
    G.passed = {};
    G.events.push({ t: G.t, e: 'dispatch', train: i });
    if (JC.audio) JC.audio.bell();
  }
  G.update = function (dt) {
    G.t += dt;
    var A = G.trains[0], B = G.trains[1];
    var sa = A.state, sb = B.state;
    A.update(dt, B); B.update(dt, A);
    for (var i = 0; i < 2; i++) {
      var tr = G.trains[i], ot = G.trains[1 - i];
      if (tr.state !== 'load') continue;
      if (!G.started) { if (G.t >= G.AUTO) dispatch(i); }
      else if (ot.state === 'hold' || (ot.state === 'brake' && TR.ahead(ot.s, TR.mark.brakeStop) < 6)) {
        G.readyT += dt;
        if (G.readyT > 2.2) dispatch(i);
      }
    }
    if (sa !== A.state) G.events.push({ t: G.t, e: A.state, train: 0 });
    if (sb !== B.state) G.events.push({ t: G.t, e: B.state, train: 1 });
    G.cheerT = Math.max(0, G.cheerT - dt); G.waveT = Math.max(0, (G.waveT || 0) - dt);
    /* 見どころを通った時刻（確認用） */
    var ft = G.trains[G.feature], M = TR.mark, s0 = M.stationStop;
    if (G.started && ft.state === 'run') {
      [['crest', M.crest], ['drop', M.liftEnd + 6], ['loopIn', M.loopIn], ['loopTop', M.loopTop], ['loopOut', M.loopOut]].forEach(function (m) {
        if (!G.passed[m[0]] && ft.q >= TR.ahead(s0, m[1])) { G.passed[m[0]] = 1; G.events.push({ t: G.t, e: m[0], train: G.feature }); }
      });
    }
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 1) G.rings.splice(i, 1); }
    updateCam(dt);
  };

  /* さわったとき：はじめは発車。走っている間は、乗っている人が手をあげる */
  G.tap = function (x, y) {
    G.taps++;
    G.rings.push({ x: x, y: y, t: 0 });
    if (G.rings.length > 8) G.rings.shift();
    if (!G.started) { dispatch(G.feature); return; }
    var tr = G.trains[G.feature];
    tr.cheer = 2.5; G.cheerT = 2.5;
    if (JC.audio) JC.audio.chime();
  };

  /* 見せたい列車の画面上の位置（合図の輪に使う） */
  G.featureScreen = function () {
    var tr = G.trains[G.feature], o = TR.at(tr.carS(2), F);
    return cam.proj(o.p[0] + o.u[0], o.p[1] + o.u[1], o.p[2] + o.u[2], { x: 0, y: 0, d: 0 });
  };
})(window);
