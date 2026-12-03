/* モノレール — 進行（駅で待つ → 出発 → 街 → 海 → 夕日 → 夕暮れの街 → 駅に着く → 夜 → 次の朝）とカメラ */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam, R = MR.route, TR = MR.train, TK = MR.track;
  var G = MR.game = {};

  var ACC = 0.95, DEC = 1.0;
  var STOP_OFF = 34;         /* 止まるとき：先頭が駅の中心からこれだけ先 */

  G.init = function () {
    G.t = 0; G.cycle = (G.cycle || 0) + 1;
    G.tr = TR.make(-R.G, 1);
    G.lap = G.lap || 0;
    G.sDep = R.ST_S + STOP_OFF + G.lap * R.LS;
    G.tr.s = G.sDep; G.tr.v = 0; G.tr.doors = 1; G.tr.lamp = 1; G.tr.cabin = 1;
    G.op = TR.make(R.G, -1);
    G.gap = 760; G.meet = 0;
    G.op.s = G.tr.s + G.gap; G.op.v = 17;
    G.phase = 'wait'; G.pt = 0;
    G.d = 0; G.S = 0; G.Sx = 0;
    G.gate = 1;
    G.taps = 0; G.rings = [];
    G.fade = G.cycle > 1 ? 1 : 0;
    G.flash = 0; G.boost = 0;
    G.people = TK.makePeople(6, 100 + G.cycle * 17);
    /* 待っている人は扉の前に */
    var offs = TR.doorOffsets(), stopX = R.xOfS(G.sDep) - G.lap * R.LX;
    TK.setGates(stopX, offs);
    for (var i = 0; i < G.people.length; i++) {
      var p = G.people[i], door = stopX - offs[(i * 3 + 1) % offs.length] - R.ST_X;
      p.x = door + (i % 2 ? 1.2 : -1.3) + (Math.random() - 0.5) * 0.6; p.z = -5.4 - Math.random() * 1.6;
      p.tx = door; p.tz = -3.4; p.delay = 1.2 + i * 0.9 + Math.random() * 0.6; p.a = 1; p.state = 'wait';
    }
    G.shots = null; G.stage = 0;
    setShot(shotStation, 0);
    MR.sea && MR.sea.objs && 0;
  };

  /* ---------- カメラのショット ---------- */
  var pc = {}, pf = {};
  function trainCenter() { return TR.center(G.tr, pc); }
  /* 線路の向きから見たカメラの向き（線路を横から見る＝ +n 向き） */
  function sideYaw(p) { return -p.th; }
  function pose(x, y, z, yaw, pitch, fov) { return { x: x, y: y, z: z, yaw: yaw, pitch: pitch, fov: fov }; }

  /* 駅：ホームの先のななめ前から。顔をこちらに向けて待つモノレール、駅、街へのびる軌道桁 */
  function shotStation() {
    var X = R.near(R.ST_X, R.xOfS(G.tr.s));
    var night = G.phase === 'arrive' || G.phase === 'rest' || G.phase === 'fade' || G.stage === 7;
    if (night) return pose(X + 53, 16.7, -10.5, -1.31, -0.03, 1.1);
    var push = U.easeInOut(U.clamp(G.t / 10, 0, 1));
    return pose(X + 64 - push * 4, 17.4 - push * 0.4, -23.5 + push * 1.2, -1.0, -0.045, 1.12);
  }
  /* 出発：駅のカメラのまま、近づいてくる列車の顔を目で追う */
  function shotDepart() {
    var p = shotStation();
    R.at(G.tr.s - 8, -R.G, pc);
    var want = Math.atan2(pc.x - p.x, pc.z - p.z);
    p.yaw = p.yaw + U.wrapAng(want - p.yaw) * 0.75;
    return p;
  }
  /* 横から追いかける（街の上） */
  function shotFollow() {
    var c = trainCenter(), nx = -c.sn, nz = c.c;
    var along = 3, lat = -43, y = R.BT + 8.5;
    return pose(c.x + c.c * along + nx * lat, y + Math.sin(G.t * 0.21) * 0.6, c.z + c.sn * along + nz * lat, sideYaw(c) + 0.2 + Math.sin(G.t * 0.13) * 0.02, -0.12, 1.1);
  }
  /* 海の上：低く、遠くから。水面と空が広く見える */
  function shotSea() {
    var c = trainCenter(), nx = -c.sn, nz = c.c;
    var along = 16, lat = -82, y = R.WY + 9;
    return pose(c.x + c.c * along + nx * lat, y + Math.sin(G.t * 0.25) * 0.4, c.z + c.sn * along + nz * lat, sideYaw(c) + 0.27, 0.02, 1.15);
  }
  /* 先回りして、夕日を背にやってくる列車をふりかえる */
  var LB = null;
  function shotLookBack() {
    if (!LB) {
      var s = G.tr.s + 230, p = R.at(s, -36, {});
      LB = { x: p.x, z: p.z, y: R.WY + 8 };
    }
    TR.center(G.tr, pc);
    R.at(G.tr.s - 6, -R.G, pf);
    var tx = U.lerp(pc.x, pf.x, 0.6), tz = U.lerp(pc.z, pf.z, 0.6);
    var yaw = Math.atan2(tx - LB.x, tz - LB.z);
    var dist = Math.sqrt((tx - LB.x) * (tx - LB.x) + (tz - LB.z) * (tz - LB.z));
    var pitch = Math.atan2(R.BT + 1.5 - LB.y, dist) * 0.8;
    /* 列車が遠いうちは、少し夕日のほうへ向けて、日の入りと列車をいっしょに見せる */
    var kb = U.clamp((dist - 50) / 110, 0, 1);
    yaw += U.clamp(U.wrapAng(MR.pal.sunAz - yaw), -0.5, 0.5) * 0.5 * kb;
    return pose(LB.x, LB.y, LB.z, yaw, pitch, 1.1);
  }
  /* 夕暮れの街へ：少し高く、街の明かりが見えるように */
  function shotDusk() {
    var c = trainCenter(), nx = -c.sn, nz = c.c;
    var along = -6, lat = -40, y = R.BT + 10;
    return pose(c.x + c.c * along + nx * lat, y, c.z + c.sn * along + nz * lat, sideYaw(c) + 0.12, -0.13, 1.12);
  }

  function evalShot(sh) {
    if (sh.fn) return sh.fn();
    var a = evalShot(sh.a), b = evalShot(sh.b), k = U.easeInOut(U.clamp((G.t - sh.t0) / sh.dur, 0, 1));
    if (k >= 1) return b;
    return pose(U.lerp(a.x, b.x, k), U.lerp(a.y, b.y, k), U.lerp(a.z, b.z, k), a.yaw + U.wrapAng(b.yaw - a.yaw) * k, U.lerp(a.pitch, b.pitch, k), U.lerp(a.fov, b.fov, k));
  }
  function setShot(fn, dur) {
    var nu = { fn: fn, name: fn.name };
    if (!G.shots || dur <= 0) { G.shots = nu; return; }
    /* 前のショットのまざりが終わっていれば、それを1つのショットとして扱う */
    var prev = G.shots;
    if (prev.b && G.t - prev.t0 >= prev.dur) prev = prev.b;
    G.shots = { a: prev, b: nu, t0: G.t, dur: dur, name: fn.name };
  }
  function curName() { var s = G.shots; return s.fn ? s.name : s.b.name; }

  /* ---------- 更新 ---------- */
  G.update = function (dt) {
    G.t += dt; G.pt += dt;
    var tr = G.tr, i, p;
    if (G.fade > 0 && G.phase !== 'fade') G.fade = Math.max(0, G.fade - dt / 1.6);
    G.flash = Math.max(0, G.flash - dt * 1.5);
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }

    if (G.phase === 'wait') {
      /* 乗る人が扉へ向かう */
      if (G.pt > 7.5) startClose();
    } else if (G.phase === 'close') {
      /* 発車の合図 → 扉がしまる → ホーム柵がしまる → 動き出す */
      tr.doors = 1 - U.smooth((G.pt - 1.3) / 1.5);
      G.gate = 1 - U.smooth((G.pt - 1.9) / 1.4);
      if (G.pt > 3.8) { G.phase = 'run'; G.pt = 0; MR.audio.depart(); }
    } else if (G.phase === 'run') {
      var dStop = R.LS;
      var lim = G.d < 400 ? 17 : G.d < 1390 ? 21 : 14;
      var vb = Math.sqrt(2 * 0.9 * Math.max(0, dStop - G.d)) + 0.15;
      var target = Math.min(lim, vb);
      if (tr.v < target) tr.v = Math.min(target, tr.v + ACC * dt * U.clamp(0.35 + G.pt * 0.5, 0, 1));
      else tr.v = Math.max(target, tr.v - DEC * dt);
      tr.s += tr.v * dt; G.d = tr.s - G.sDep;
      if (G.d >= dStop - 0.02 && tr.v < 0.6) {
        tr.s = G.sDep + dStop; G.d = dStop; tr.v = 0;
        G.phase = 'arrive'; G.pt = 0; G.lap++;
        var offs = TR.doorOffsets(), stopX = R.xOfS(tr.s) - G.lap * R.LX;
        TK.setGates(stopX, offs);
        G.people = TK.makePeople(4, 300 + G.cycle * 13);
        for (i = 0; i < G.people.length; i++) {
          p = G.people[i]; var door = stopX - offs[(i * 2 + 1) % offs.length] - R.ST_X;
          p.x = door; p.z = -3.5; p.a = 0; p.tx = door + (i % 2 ? 6 : -6) + (Math.random() - 0.5) * 3; p.tz = -6 - Math.random() * 1.5;
          p.delay = 2.6 + i * 0.7; p.state = 'out';
        }
        MR.audio.stop();
      }
      /* 時間帯：走った距離で */
      G.S = U.keyed(SK, G.d, false);
    } else if (G.phase === 'arrive') {
      tr.doors = U.smooth((G.pt - 1.6) / 1.4);
      G.gate = U.smooth((G.pt - 1.2) / 1.4);
      if (G.pt > 1.6 && G.pt - dt <= 1.6) MR.audio.chime();
      G.S = Math.min(1.86, G.S + dt * 0.01);
      if (G.pt > 9) { G.phase = 'rest'; G.pt = 0; }
    } else if (G.phase === 'rest') {
      G.S = Math.min(1.86, G.S + dt * 0.01);
      if (G.pt > 9) { G.phase = 'fade'; G.pt = 0; }
    } else if (G.phase === 'fade') {
      G.fade = U.smooth(G.pt / 2.2);
      if (G.pt > 2.4) { G.init(); return; }
    }

    /* 人の動き */
    for (i = 0; i < G.people.length; i++) {
      p = G.people[i];
      if (p.state === 'wait') {
        if (G.phase === 'wait' && G.t < p.delay) { p.walk = 0; continue; }
        walkTo(p, p.tx, p.tz, dt, 1.0);
        if (p.z > -4.05) { p.a = Math.max(0, p.a - dt * 3); }
      } else if (p.state === 'out') {
        if (G.pt < p.delay || G.phase === 'run') { p.walk = 0; continue; }
        p.a = Math.min(1, p.a + dt * 3);
        if (p.z > -5.4) walkTo(p, p.x, -5.6, dt, 1.0);
        else walkTo(p, p.tx + (p.tx > p.x ? 30 : -30), p.tz, dt, 1.0);
        if (Math.abs(p.x - p.tx) > 22) p.a = Math.max(0, p.a - dt * 0.8);
      }
    }

    /* 向かいの列車：何度かすれちがう */
    var op = G.op;
    var vop = 17;
    if (G.phase === 'run' || G.phase === 'close') {
      G.gap -= (tr.v + vop) * dt;
      if (G.meet === 0 && G.d > 600) { G.meet = 1; G.gap = 980; }
      if (G.meet === 1 && G.d > 1260) { G.meet = 2; G.gap = 640; }
    }
    op.s = tr.s + G.gap; op.v = vop;
    op.cabin = 1; op.lamp = 1; op.doors = 0;
    tr.lamp = 1;

    /* カメラ */
    director();
    var ps = evalShot(G.shots);
    /* 手持ちのような、ごく小さなゆれ */
    var sw = 0.12 + 0.18 * Math.min(1, tr.v / 15);
    cam.set(ps.x + Math.sin(G.t * 0.71) * sw * 0.6, ps.y + Math.sin(G.t * 0.93 + 1) * sw * 0.4, ps.z + Math.sin(G.t * 0.53 + 2) * sw * 0.4,
      ps.yaw + Math.sin(G.t * 0.37) * 0.0025, ps.pitch + Math.sin(G.t * 0.43 + 1) * 0.002, ps.fov);
    MR.setPal(G.S);
  };

  /* 走った距離 → 時間帯 */
  var SK = [[0, 0], [430, 0.03], [700, 0.3], [1000, 0.78], [1180, 1.0], [1380, 1.28], [1560, 1.58], [1720, 1.74]];

  function walkTo(p, tx, tz, dt, sp) {
    var dx = tx - p.x, dz = tz - p.z, l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.05) { p.walk = Math.max(0, p.walk - dt * 4); return; }
    var st = Math.min(l, sp * dt);
    p.x += dx / l * st; p.z += dz / l * st; p.walk = Math.min(1, (p.walk || 0) + dt * 4);
  }

  function startClose() {
    if (G.phase !== 'wait') return;
    G.phase = 'close'; G.pt = 0;
    MR.audio.chime();
    MR.audio.melody();
    setTimeout(function () { MR.audio.doorClose(); }, 1300);
    /* まだ乗っていない人も急いで乗る */
    for (var i = 0; i < G.people.length; i++) G.people[i].delay = Math.min(G.people[i].delay, G.t);
  }

  /* ショットの順番（1周に1回ずつ） */
  function director() {
    var d = G.d, ph = G.phase, st = G.stage;
    if (ph !== 'run') return;
    if (st === 0 && d > 1) { G.stage = 1; setShot(shotDepart, 3); }
    else if (st === 1 && d > 48) { G.stage = 2; setShot(shotFollow, 6.5); }
    else if (st === 2 && d > 345) { G.stage = 3; setShot(shotSea, 8); }
    else if (st === 3 && d > 860) { G.stage = 4; LB = null; setShot(shotLookBack, 5.5); }
    else if (st === 4 && (passed() || d > 1330)) { G.stage = 5; setShot(shotSea, 7); }
    else if (st === 5 && d > 1340) { G.stage = 6; setShot(shotDusk, 7); }
    else if (st === 6 && R.LS - d < 150) { G.stage = 7; setShot(shotStation, 9); }
  }
  /* 列車がカメラの前を通りすぎたか */
  function passed() {
    if (!LB) return false;
    R.at(G.tr.s - TR.LEN, 0, pf);
    var dx = pf.x - LB.x;
    return dx > 25;
  }

  /* ---------- さわる ---------- */
  G.tap = function (x, y) {
    G.taps++;
    G.rings.push({ x: x, y: y, t: 0 });
    if (G.phase === 'wait') { if (G.t > 0.6) startClose(); return; }
    if (G.phase === 'run' || G.phase === 'close') {
      MR.audio.horn(); G.flash = 1;
      if (G.d > 380 && G.d < 1400) MR.sea.scatter();
      G.boost = Math.min(1, G.boost + 0.25);
      return;
    }
    if (G.phase === 'arrive' && G.pt > 4) { G.phase = 'rest'; G.pt = 7; return; }
    if (G.phase === 'rest' && G.pt > 2) { G.phase = 'fade'; G.pt = 0; }
  };

  /* 確認用：今のショットの名前 */
  G.shotName = function () { return curName(); };
})(window);
