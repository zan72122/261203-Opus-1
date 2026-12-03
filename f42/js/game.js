/* ジェットコースター — 進行（2編成を交互に走らせる）・操作（すすむ／とまる／うしろへ）・できごと・カメラ
   はじめ：駅で列車が待つ。さわる（または 7 秒たつ）と発車。巻き上げをカタカタ登り、頂上から落ちてループ。
   右下のボタンで、押す・止める・うしろへ押すができる。速すぎると荷物が落ち、坂で止まるとゆっくり戻る。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam, TR = JC.track, TN = JC.trainCfg;
  var G = JC.game = {};
  G.AUTO = 7;

  var F = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] }, F2 = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] };

  G.init = function () {
    var M = TR.mark;
    G.motor = { heat: 0, broken: false, fix: 0, slipT: 0, shake: 0, p: [-41.5, 41.9, 34.2], knockT: 0, guard: 0 };
    G.chain = { boost: 0, paused: false, revT: 0 };
    computeVNorm();
    G.trains = [new JC.Train(0, M.stationStop, 'load'), new JC.Train(1, M.brakeStop, 'hold')];
    G.feature = 0; G.t = 0; G.started = false; G.taps = 0; G.rings = []; G.cheerT = 0; G.readyT = 0;
    G.events = []; G.passed = {}; G.waveT = 0;
    G.btn = { go: { down: false, t: 0, held: false }, stop: { down: false, t: 0, held: false }, rev: { down: false, t: 0, held: false } };
    G.idleT = 99; G.lastStopT = -9; G.nopeT = { go: 0, stop: 0, rev: 0 };
    G.view = { on: false, k: 0, t: 0 };
    G.look = null; G.focusT = 0; G.finale = null; G.helpT = 0; G.jumpT = 0;
    G.fcs = { k: 0, p: [0, 0, 0], fov: 30, pos: null };
    buildKeys();
    var k = camKey(0);
    G.cam = { x: k.p[0], y: k.p[1], z: k.p[2], vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, wy: 0, wp: 0, fov: k.fov };
    var tg = lookTarget(G.trains[0], k);
    var dir = aim(tg);
    G.cam.yaw = dir[0]; G.cam.pitch = dir[1];
    applyCam();
  };

  /* ふつうに走らせたときの速さ（場所ごと）：速すぎ・遅すぎを比べるもの */
  var VN;
  function computeVNorm() {
    var N = TR.N, M = TR.mark;
    VN = new Float32Array(N); for (var i = 0; i < N; i++) VN[i] = -1;
    G.sim = true;
    var tr = new JC.Train(7, M.stationStop, 'load'); tr.dispatch();
    for (var k = 0; k < 60 * 110 && tr.state === 'run'; k++) {
      tr.update(1 / 60, null);
      var j = Math.floor(tr.carS(2) / TR.DS) % N;
      VN[j] = Math.max(VN[j], tr.v);
    }
    G.sim = false;
    G.normTime = tr.rideT;
    /* 抜けたところを埋める */
    var last = 2;
    for (var pass = 0; pass < 2; pass++) for (i = 0; i < N; i++) { if (VN[i] > 0) last = VN[i]; else if (pass) VN[i] = last; }
  }
  G.vNormAt = function (s) { return VN[Math.floor(TR.wrap(s) / TR.DS) % TR.N]; };
  /* チェーンの速さ（止まっている・うしろへ・押して速く） */
  G.chainSpeed = function () {
    if (G.motor.broken || G.chain.paused) return 0;
    if (G.chain.revT > 0) return -2;
    return TN.chain + G.chain.boost;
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
    /* 途中で止めて景色を見る：先頭の車両に乗っている人の目 */
    var k = U.smooth(G.view.k);
    if (k > 0.001 && G.trains) {
      var tr = G.trains[G.feature], o = TR.at(tr.carS(0) + 0.15, F2);
      var px = o.p[0] + o.u[0] * 1.75, py = o.p[1] + o.u[1] * 1.75, pz = o.p[2] + o.u[2] * 1.75;
      /* 奥の森と観覧車の方を見て → ゆっくり前（ループの方）へ見わたす */
      var base = Math.atan2(o.t[0], o.t[2]), far = Math.atan2(-o.s[0], -o.s[2]), pan = U.smooth((G.view.t - 2.5) / 6);
      var yawP = base + U.angDiff(base, far) * (0.85 - 0.6 * pan);
      var pitchP = -0.1 - 0.2 * pan;
      cam.x = U.lerp(cam.x, px, k); cam.y = U.lerp(cam.y, py, k); cam.z = U.lerp(cam.z, pz, k);
      cam.yaw = cam.yaw + U.angDiff(cam.yaw, yawP) * k; cam.pitch = U.lerp(cam.pitch, pitchP, k); cam.fov = U.lerp(cam.fov, 64, k);
    }
    cam.update();
  }
  /* ばねで目標へ（位置はゆっくり、向きは速めに） */
  function spring(x, v, target, w, dt) {
    var a = w * w * (target - x) - 2 * w * v;
    v += a * dt; x += v * dt;
    return [x, v];
  }
  function trainMid(tr, out) { var o = TR.at(tr.carS(2), F2); out[0] = o.p[0] + o.u[0]; out[1] = o.p[1] + o.u[1]; out[2] = o.p[2] + o.u[2]; return out; }
  /* いま見せたいもの（おわりの拍手・落とし物さがし・モーター・駅の荷物） */
  function focusWant(tr) {
    var f = G.finale;
    if (f && f.t < 5.5 && (f.tr.state === 'hold' || f.tr.state === 'load' || f.tr.state === 'enter')) return { p: trainMid(f.tr, [0, 0, 0]), fov: 24, w: 1 };
    if (G.look && G.look.t > 0) {
      var lp = G.look.p, home = [-24, 1.7, -46], d = U.norm([home[0] - lp[0], 0, home[2] - lp[2]]), dd = Math.max(15, lp[1] * 1.4);
      return { p: lp.slice(), fov: 38 + Math.min(14, lp[1] * 0.5), pos: [lp[0] + d[0] * dd, 1.7, lp[2] + d[2] * dd], w: 1 };
    }
    if (G.motor.broken && tr.state === 'run' && (tr.chainOn || TR.inRange(tr.s, TR.mark.turnR, TR.mark.liftEnd))) {
      /* 列車とモーターが両方入るように、まんなかを見て広く */
      var m = trainMid(tr, [0, 0, 0]), mo = G.motor.p, c = G.cam;
      var d1 = U.norm([m[0] - c.x, m[1] - c.y, m[2] - c.z]), d2 = U.norm([mo[0] - c.x, mo[1] + 1 - c.y, mo[2] - c.z]);
      var ang = Math.acos(U.clamp(U.dot(d1, d2), -1, 1)) / U.D2R;
      return { p: [(m[0] + mo[0]) / 2, (m[1] + mo[1] + 1) / 2, (m[2] + mo[2]) / 2], fov: U.clamp(ang * 1.5 + 12, 34, 74), w: 1 };
    }
    /* 止めている・坂で戻っている：列車に寄って、乗っている人の顔を見せる */
    if (tr.state === 'run' && !G.view.on && ((tr.held && tr.brakeT > 0.3) || tr.rolling) && !tr.chainOn) return { p: trainMid(tr, [0, 0, 0]), fov: tr.rolling ? 30 : 22, w: 1 };
    if (G.focusT > 0) { for (var i = 0; i < 2; i++) if (G.trains[i].state === 'load') return { p: trainMid(G.trains[i], [0, 0, 0]), fov: 21, w: 1 }; }
    return null;
  }
  function updateCam(dt) {
    var tr = G.trains[G.feature], q = tr.state === 'load' ? 0 : tr.q;
    var key = camKey(q), c = G.cam, r;
    /* 縦長の画面：列車に寄せて、少し広く */
    if (cam.W < cam.H) { key.k *= 0.6; key.fov = Math.min(80, key.fov * 1.04); }
    var fw = focusWant(tr), fc = G.fcs;
    if (fw) { fc.p = fw.p; fc.fov = fw.fov; fc.pos = fw.pos || null; fc.w = fw.w; }
    else if (fc.k < 0.02) fc.pos = null;
    fc.k = U.approach(fc.k, fw ? 1 : 0, fw ? 2.2 : 1.6, dt);
    var fk = U.smooth(fc.k) * (fc.w || 1);
    var pos = key.p, sw = 0.6;
    if (fc.pos) { var pk = U.smooth(fc.k); pos = [U.lerp(pos[0], fc.pos[0], pk), U.lerp(pos[1], fc.pos[1], pk), U.lerp(pos[2], fc.pos[2], pk)]; sw = 0.6 + 0.6 * pk; }
    r = spring(c.x, c.vx, pos[0], sw, dt); c.x = r[0]; c.vx = r[1];
    r = spring(c.y, c.vy, pos[1], sw, dt); c.y = r[0]; c.vy = r[1];
    r = spring(c.z, c.vz, pos[2], sw, dt); c.z = r[0]; c.vz = r[1];
    c.fov = U.approach(c.fov, U.lerp(key.fov, fc.fov, fk), 1.4, dt);
    var tg = lookTarget(tr, key);
    if (fk > 0) tg = [U.lerp(tg[0], fc.p[0], fk), U.lerp(tg[1], fc.p[1], fk), U.lerp(tg[2], fc.p[2], fk)];
    var dir = aim(tg);
    /* 速いときほど、向きの追いかけを速く */
    var w = 2.2 + 3.2 * U.sstep(4, 22, Math.abs(tr.v));
    var dy = U.angDiff(c.yaw, dir[0]);
    r = spring(0, c.wy, dy, w, dt); c.yaw += r[0]; c.wy = r[1];
    r = spring(c.pitch, c.wp, dir[1], w, dt); c.pitch = r[0]; c.wp = r[1];
    applyCam();
  }

  /* ---------- できごとのしるし ---------- */
  function award(k) { if (JC.ui) JC.ui.award(k); }
  G.award = award;
  function emote(tr, kind, dur) { tr.emote = { kind: kind, t: 0, dur: dur || 3 }; }
  G.emote = emote;
  function snd(name, a, b) { var A = JC.audio; if (A && A[name]) A[name](a, b); }
  G.snd = snd;
  function fx(name, a, b, c) { var X = JC.fx; if (X && X[name]) X[name](a, b, c); }

  /* ---------- 進行 ---------- */
  function idx(tr) { return G.trains.indexOf(tr); }
  function other(tr) { return G.trains[1 - idx(tr)]; }
  function dispatch(i, back) {
    var tr = G.trains[i];
    if (!tr.dispatch()) return false;
    G.feature = i; G.started = true; G.readyT = 0; G.waveT = 4; G.finale = null; G.focusT = 0;
    G.passed = {}; G.chain.boost = 0; G.chain.paused = false;
    G.events.push({ t: G.t, e: back ? 'dispatchBack' : 'dispatch', train: i });
    if (back) { tr.revMode = true; tr.imp = -1.8; tr.ride.rev = true; snd('backBell'); }
    else snd('bell');
    if (JC.items) JC.items.onDispatch(tr);
    return true;
  }
  G.dispatch = dispatch;

  /* 操作する列車：走っている列車。いなければ駅で待っている列車 */
  G.ctl = function () {
    var f = G.trains[G.feature];
    if (f.state === 'run') return f;
    for (var i = 0; i < 2; i++) if (G.trains[i].state === 'load') return G.trains[i];
    return null;
  };
  /* ボタンが「いま効く」か（暗くするため） */
  G.canUse = function (b) {
    var tr = G.ctl();
    if (!tr) return false;
    if (tr.state === 'load') return b !== 'stop' && other(tr).state !== 'brake';
    if (b === 'go') return !(tr.chainOn && G.motor.broken);
    return true;
  };
  function nope(b) { G.nopeT[b] = 0.5; snd('nope'); }
  function inStartZone(tr) { var M = TR.mark; return TR.inRange(tr.s, M.stationStart - 1, M.liftStart - 2); }

  G.press = function (b) {
    G.idleT = 0;
    var B = G.btn[b]; B.down = true; B.t = 0; B.held = false;
    var tr = G.ctl();
    if (!tr) { nope(b); return; }
    if (b === 'go') pressGo(tr); else if (b === 'stop') pressStop(tr); else pressRev(tr);
  };
  G.release = function (b) {
    var B = G.btn[b]; B.down = false; B.held = false;
    for (var i = 0; i < 2; i++) { if (b === 'go') G.trains[i].goHold = false; if (b === 'rev') G.trains[i].revHold = false; }
  };
  function releaseBrake(tr) { tr.brake = 0; tr.held = false; G.chain.paused = false; }
  function pressGo(tr) {
    if (tr.state === 'load') {
      if (other(tr).state === 'brake') { nope('go'); return; }
      dispatch(idx(tr)); return;
    }
    if (tr.held || tr.brake) { releaseBrake(tr); if (!tr.chainOn) tr.imp += 1.4; snd('push', 0.6); return; }
    if (tr.chainOn && G.chain.revT > 0) { G.chain.revT = 0; snd('push', 0.5); return; }
    if (tr.chainOn) {
      if (G.motor.broken) { fx('puff', G.motor.p, 0.5); snd('puff', 0.4); return; }
      G.chain.boost = Math.min(3.6, G.chain.boost + 0.9); heatUp(0.27); tr.ride.pushes++;
      snd('crank');
      if (G.motor.heat >= 1) breakMotor();
      return;
    }
    var k = 2.4;
    if (tr.v < -0.2 && !tr.revMode) k = 2.6;  /* 戻りはじめたら「がんばれ」 */
    tr.imp += k; tr.ride.pushes++;
    fx('whoosh', tr, 1);
    snd('push', 1);
  }
  function pressStop(tr) {
    if (tr.state !== 'run') { nope('stop'); return; }
    var hard = tr.brake > 0 || (G.t - G.lastStopT < 0.7);
    G.lastStopT = G.t;
    if (!tr.brake && !tr.held) tr.ride.stops++;
    tr.brake = hard ? 2 : 1; tr.imp = 0; tr.goHold = false; tr.revHold = false;
    if (tr.chainOn) G.chain.paused = true;
    if (hard && Math.abs(tr.v) > 3) { tr.lean = 1; tr.ride.lurch = true; }
    snd('brake', hard ? 1 : 0.6);
  }
  function pressRev(tr) {
    if (tr.state === 'load') {
      if (other(tr).state === 'brake') { nope('rev'); return; }
      dispatch(idx(tr), true); return;
    }
    releaseBrake(tr);
    tr.revMode = true; tr.revT = 0;
    if (tr.chainOn) { G.chain.revT = Math.min(8, G.chain.revT + 3); snd('crank', 0.5); return; }
    tr.imp -= 2.2; tr.ride.rev = true;
    fx('whoosh', tr, -1);
    snd('push', -1);
  }

  /* モーターが熱くなりすぎた → 止まって少し煙 → コンコンたたいて直す */
  /* 直したすぐあとは、しばらく熱くなりすぎない（同じ失敗がつづかないように） */
  function heatUp(x) { var m = G.motor; m.heat = Math.min(m.guard > 0 ? 0.85 : 9, m.heat + x); }
  function breakMotor() {
    var m = G.motor; m.broken = true; m.fix = 0; m.slipT = 0; m.shake = 1; G.chain.boost = 0;
    fx('puff', m.p, 1.6); snd('puff', 1);
    for (var i = 0; i < 2; i++) if (G.trains[i].chainOn) emote(G.trains[i], 'oops', 2.5);
    G.events.push({ t: G.t, e: 'motorBroken' });
  }
  function fixMotor(byHand) {
    var m = G.motor; m.broken = false; m.heat = 0; m.fix = 0; m.shake = 0.6; m.guard = 25;
    fx('sparkle', m.p, 1.4); snd('fixed');
    if (byHand) award('repair');
    for (var i = 0; i < 2; i++) if (G.trains[i].chainOn) emote(G.trains[i], 'yay', 2.5);
    G.events.push({ t: G.t, e: 'motorFixed' });
  }
  var mp = { x: 0, y: 0, d: 0 };
  G.motorScreen = function () { return cam.proj(G.motor.p[0], G.motor.p[1] + 1, G.motor.p[2], mp); };

  /* 列車からの知らせ */
  G.trainEvent = function (tr, name, d) {
    if (name !== 'crest' && name !== 'loopTop') G.events.push({ t: G.t, e: name, train: idx(tr) });
    if (name === 'rollback' || name === 'slip') { emote(tr, 'oops', 2.6); snd('oops'); award('rollback'); }
    else if (name === 'recover') { emote(tr, 'yay', 2.6); snd('yay'); award('recover'); }
    else if (name === 'revLoop') { tr.dizzy = 1; emote(tr, 'dizzy', 3.5); snd('yay'); award('revloop'); }
    else if (name === 'revHill' || name === 'revDrop') { emote(tr, 'yay', 2); award('revhill'); }
    else if (name === 'launch') { emote(tr, d && d.big ? 'star' : 'yay', 2.4); fx('whoosh', tr, 1); fx('sparkle', trainMid(tr, [0, 0.5, 0]), 0.8); snd('launch', d && d.big ? 1 : 0.5); }
  };
  /* 荷物が落ちた（items.js から） */
  G.itemFell = function (tr, it) {
    tr.ride.lost++;
    if (it.k === 'balloon') award('balloon'); else award('fell');
    emote(tr, 'oops', 2.2);
  };

  /* 乗り心地の点（大成功／ふつう／のんびり） */
  function grade(tr) {
    var r = tr.ride, lt = r.loopTopV === null ? 0 : r.loopTopV;
    var calm = r.stops > 0 || r.rollbacks > 0 || lt < 10 || r.t > G.normTime * 1.6;
    var great = !calm && r.lost === 0 && !r.super && lt >= 11.5 && (r.cheerDrop || r.goodPush);
    return great ? 'great' : calm ? 'calm' : 'normal';
  }
  function finale(tr) {
    var r = tr.ride, gr = r.grade;
    G.finale = { tr: tr, grade: gr, t: 0 };
    award(gr);
    if (r.super) { award('super'); tr.hair = 1; fx('puff', null, 0.3, tr); }
    if (gr === 'great') { G.waveT = 7; G.jumpT = 6; tr.cheer = 6; emote(tr, 'star', 5); fx('confetti', tr); fx('rainbow'); snd('fanfare'); }
    else if (gr === 'normal') { G.waveT = 5; tr.cheer = 2.5; emote(tr, 'note', 4); snd('happy'); }
    else { tr.sleepy = 1; G.waveT = 2; emote(tr, 'sleepy', 5); snd('sleepy'); }
    if (r.revLoop) emote(tr, 'dizzy', 5);
    if (JC.items && JC.items.lostOf(tr) > 0) emote(tr, 'search', 6);
  }

  G.update = function (dt) {
    G.t += dt; G.idleT += dt;
    var A = G.trains[0], B = G.trains[1];
    var sa = A.state, sb = B.state, i, tr;
    /* 長押し */
    for (var b in G.btn) { var Bt = G.btn[b]; if (Bt.down) { Bt.t += dt; if (Bt.t > 0.35) Bt.held = true; } G.nopeT[b] = Math.max(0, G.nopeT[b] - dt); }
    var ct = G.ctl();
    if (ct && ct.state === 'run') {
      ct.goHold = G.btn.go.held && !ct.chainOn && !ct.held;
      ct.revHold = G.btn.rev.held && !ct.chainOn;
      if (G.btn.go.held && ct.chainOn && !G.motor.broken) {
        heatUp(0.6 * dt); G.chain.boost = Math.min(3.6, G.chain.boost + 1.2 * dt);
        if (G.motor.heat >= 1) breakMotor();
      }
      if (G.btn.rev.held && ct.chainOn) G.chain.revT = Math.max(G.chain.revT, 0.5);
    }
    /* 長押しで発車したら、そのまま押しつづける（ものすごく速い発車） */
    A.update(dt, B); B.update(dt, A);
    bump();
    /* チェーンとモーター */
    var onChain = (A.chainOn && A.state === 'run') || (B.chainOn && B.state === 'run');
    G.chain.revT = Math.max(0, G.chain.revT - dt);
    if (!onChain) { G.chain.boost = Math.max(0, G.chain.boost - dt); G.chain.paused = false; }
    var m = G.motor;
    m.shake = Math.max(0, m.shake - dt); m.knockT = Math.max(0, m.knockT - dt);
    m.guard = Math.max(0, (m.guard || 0) - dt);
    if (!m.broken) m.heat = Math.max(0, m.heat - 0.07 * dt);
    /* たたかなくても、しばらくすると冷えて自然に直る */
    else { m.slipT += dt; if (G.idleT > 12 || m.slipT > 18) fixMotor(false); }
    /* 発車 */
    for (i = 0; i < 2; i++) {
      tr = G.trains[i]; var ot = G.trains[1 - i];
      if (tr.state !== 'load') continue;
      if (!G.started) { if (G.t >= G.AUTO) dispatch(i); }
      else if (ot.state === 'hold') {
        G.readyT += dt;
        var busy = (G.finale && G.finale.t < 5) || (JC.items && JC.items.busy());
        if (G.readyT > 3 && G.idleT > 7 && !busy) dispatch(i);
      }
    }
    /* 走りおわり：点をつける */
    [[A, sa], [B, sb]].forEach(function (p) {
      var t = p[0];
      if (p[1] === 'run' && t.state === 'brake') { t.ride.grade = grade(t); t.ride.done = true; }
      if (p[1] === 'brake' && (t.state === 'hold' || t.state === 'load') && t.ride.done) { t.ride.done = false; finale(t); }
    });
    if (sa !== A.state) G.events.push({ t: G.t, e: A.state, train: 0 });
    if (sb !== B.state) G.events.push({ t: G.t, e: B.state, train: 1 });
    G.cheerT = Math.max(0, G.cheerT - dt); G.waveT = Math.max(0, (G.waveT || 0) - dt); G.jumpT = Math.max(0, G.jumpT - dt);
    G.focusT = Math.max(0, G.focusT - dt);
    if (G.finale) { G.finale.t += dt; if (G.finale.t > 9) G.finale = null; }
    if (G.look) { G.look.t -= dt; if (G.look.t <= 0) G.look = null; }
    for (i = 0; i < 2; i++) {
      tr = G.trains[i];
      if (tr.emote) { tr.emote.t += dt; if (tr.emote.t > tr.emote.dur) tr.emote = null; }
      if (tr.state === 'load') { tr.sleepy = Math.max(0, tr.sleepy - dt * 0.08); tr.dizzy = Math.max(0, tr.dizzy - dt * 0.1); }
      else tr.dizzy = Math.max(0, tr.dizzy - dt * 0.02);
    }
    /* 走っている列車のようす */
    var ft = G.trains[G.feature], M = TR.mark, s0 = M.stationStop;
    if (ft.state === 'run') {
      var o = TR.at(ft.carS(2), F);
      /* 止めて景色を見る */
      var wantView = ft.held && ft.brakeT > 0.9 && o.p[1] > 12 && o.u[1] > 0.4;
      if (wantView && !G.view.on) { G.view.on = true; G.view.t = 0; ft.ride.viewed = true; award('view'); fx('birds', o.p); snd('birds'); }
      /* ループのてっぺんで止める：さかさま */
      if (ft.held && ft.brakeT > 0.5 && o.u[1] < -0.55 && !ft.ride.upside) { ft.ride.upside = true; award('upside'); emote(ft, 'yay', 3); snd('yay'); }
      if (ft.riskKind === 'air' && ft.risk > 0.4 && !ft.ride.airAward) { ft.ride.airAward = true; award('airtime'); }
      /* 長く止めたままなら、自然にブレーキがゆるむ（坂なら、ゆっくり戻る） */
      if (ft.held && G.idleT > 9 && ft.brakeT > 6) releaseBrake(ft);
      /* 動けなくなったら：すすむボタンを光らせ、しばらくしたら係の人がそっと押す */
      var stuck = Math.abs(ft.v) < 0.25 && !ft.held && !ft.chainOn;
      G.helpT = stuck ? G.helpT + dt : 0;
      if (stuck && G.idleT > 14 && G.helpT > 14) { ft.imp += ft.revMode ? -2 : 2.4; G.helpT = 11; }
      /* 落ちる所での歓声（タイミング） */
      if (G.started) {
        [['crest', M.crest], ['drop', M.liftEnd + 6], ['loopIn', M.loopIn], ['loopTop', M.loopTop], ['loopOut', M.loopOut]].forEach(function (mm) {
          if (!G.passed[mm[0]] && ft.q >= TR.ahead(s0, mm[1]) && ft.q < TR.ahead(s0, mm[1]) + 40) { G.passed[mm[0]] = 1; G.events.push({ t: G.t, e: mm[0], train: G.feature }); }
        });
      }
      if (ft.chainOn && G.chain.boost > 0.5 && !G.motor.broken) ft.ride.goodPush = true;
    }
    if (!(ft.state === 'run' && G.view.on && ft.held)) G.view.on = false;
    G.view.t += dt; G.view.k = U.approach(G.view.k, G.view.on ? 1 : 0, 1.5, dt);
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 1) G.rings.splice(i, 1); }
    if (JC.items) JC.items.update(dt);
    if (JC.fx) JC.fx.update(dt);
    updateCam(dt);
  };

  /* 列車どうしがぶつかりそうになったら、やわらかいバンパーで「ぽよん」 */
  function frontS(t) { return TR.wrap(t.s + 1.45); }
  function bump() {
    for (var i = 0; i < 2; i++) {
      var X = G.trains[i], Y = G.trains[1 - i];
      var gap = TR.ahead(frontS(X), Y.tailS()); /* X の先頭 → Y の最後尾 */
      if (gap > TR.L - 14) gap -= TR.L;          /* 重なった */
      if (gap < 0.25 && X.v - Y.v > 0.02) {
        var rel = X.v - Y.v;
        var moveX = X.state === 'run' || X.state === 'brake' || X.state === 'enter', moveY = Y.state === 'run';
        if (moveX && moveY) { var vx = X.v, vy = Y.v; X.v = vy * 0.6 + vx * 0.1; Y.v = vx * 0.6 + vy * 0.1; }
        else if (moveX) X.v = -Math.max(0.9, rel * 0.45);
        else if (moveY) Y.v = Math.max(0.9, rel * 0.45);
        X.imp = 0; Y.imp = 0; X.revHold = Y.revHold = false;
        if (gap < 0) { if (moveX) X.s = TR.wrap(X.s + gap - 0.05); else if (moveY) Y.s = TR.wrap(Y.s - gap + 0.05); }
        X.bounce = Y.bounce = 1; X.cheer = Y.cheer = 1.5;
        var o = TR.at(Y.tailS(), F);
        fx('pop', o.p, Math.min(1.5, 0.5 + rel * 0.3));
        snd('boing', Math.min(1, 0.4 + rel * 0.2));
        if (rel > 0.4) { award('bump'); emote(X.state === 'run' ? X : Y, 'yay', 2); }
        X.ride.bump = Y.ride.bump = true;
        G.events.push({ t: G.t, e: 'bump' });
      }
    }
  }

  /* さわったとき（ボタン以外）：落とし物 → モーター → 発車／手をあげる */
  G.tap = function (x, y) {
    G.taps++; G.idleT = 0;
    G.rings.push({ x: x, y: y, t: 0 });
    if (G.rings.length > 8) G.rings.shift();
    if (JC.items && JC.items.tap(x, y)) return;
    if (G.motor.broken) {
      var p = G.motorScreen(), r = Math.max(110, 6 * cam.f / Math.max(5, p.d));
      if (p.d > 1 && Math.hypot(x - p.x, y - p.y) < r) {
        G.motor.fix++; G.motor.shake = 0.5; G.motor.knockT = 0.35;
        fx('spark', G.motor.p); snd('knock');
        if (G.motor.fix >= 4) fixMotor(true);
        return;
      }
    }
    if (!G.started) { dispatch(G.feature); return; }
    var tr = G.trains[G.feature];
    if (tr.state === 'run') {
      tr.cheer = 2.5; G.cheerT = 2.5;
      var M = TR.mark, c = tr.carS(2);
      if (tr.v > 0 && TR.inRange(c, M.crest - 14, M.loopIn + 6)) tr.ride.cheerDrop = true;
    } else {
      for (var i = 0; i < 2; i++) { var t = G.trains[i]; if (t.state === 'load' || t.state === 'hold') { t.cheer = 2; if (t.hair > 0) t.hair = Math.max(0, t.hair - 0.5); t.dizzy *= 0.5; } }
      G.cheerT = 1.5;
    }
    snd('chime');
  };

  /* 見せたい列車の画面上の位置（合図の輪に使う） */
  G.featureScreen = function () {
    var tr = G.trains[G.feature], o = TR.at(tr.carS(2), F);
    return cam.proj(o.p[0] + o.u[0], o.p[1] + o.u[1], o.p[2] + o.u[2], { x: 0, y: 0, d: 0 });
  };
  G.trainScreen = function (tr, out) {
    var o = TR.at(tr.carS(2), F);
    return cam.proj(o.p[0] + o.u[0] * 2.4, o.p[1] + o.u[1] * 2.4, o.p[2] + o.u[2] * 2.4, out || { x: 0, y: 0, d: 0 });
  };
})(window);
