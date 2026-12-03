/* 新幹線 — 進行
   ホーム：待つ → 呼ぶ → 近づく → 通過 → 見送る（はじめの60秒の仕掛け。従来どおり）
   通過のあと：運転士の帽子 → 運転台（cab.js）→ ホームにもどると自分の列車（ピカピカ／あわ）→ 発車を見送る
   夜の運転のあと：結果に応じた終わり方 → 朝 */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, S = SK.sky, ST = SK.station, TN = SK.train, R = SK.route, CB = SK.cab, UI = SK.ui, F = SK.fx, D = U.DEG;
  var G = SK.game = {
    t: 0, mode: 'platform', phase: 'wait', tod: 0, todT: 0, train: null, passes: 0, rides: 0, dayRides: 0, idle: 0, taps: 0,
    yaw: -22 * D, yawV: 0, zoom: 1, zoomV: 0, base: -22 * D, pitch: -1.2 * D, pitchT: -1.2 * D, shake: 0, rumble: 0,
    phaseT: 0, lookBack: 0, events: [], hornT: 0, callT: -1, passT: -1, firstCallAt: -1,
    fade: null, capA: 0, last: null, ending: null, hornTaps: [], pantoTaps: [], rideNight: false, departWant: 0, nextFx: 0
  };
  var VMAX = 79.2;            /* 285 km/h */
  var AUTO_FIRST = 10, AUTO_NEXT = 24;
  var TODS = [1.05, 1.4, 1.7, 1.86];
  var LOC_CAM = [2.6, 1.5, -14], HOME_CAM = [1.7, 1.5, 0];   /* 自分の列車を見るときは、ホームの少し奥から */
  if (SK.param('lc', '')) { var lcv = SK.param('lc', '').split(',').map(parseFloat); LOC_CAM = [lcv[0], 1.5, lcv[1]]; }
  var LOC_LOOK = parseFloat(SK.param('ll', '40')), LOC_ZOOM = parseFloat(SK.param('lz', '1')), LOC_PITCH = parseFloat(SK.param('lp', '5')) * D;
  var LOCAL_TIP = -9;         /* 停車した自分の列車の鼻先（運転台が z=0） */

  G.init = function () {
    G.tod = parseFloat(SK.param('tod', '0')) || 0; G.todT = G.tod;
    S.setTod(G.tod);
    G.yaw = G.base; cam.yaw = G.yaw; cam.pitch = G.pitch; cam.update();
  };

  function emit(name, data) { G.events.push([name, data || null]); }
  G.emit = emit;

  /* ---------- 明るくふわっと切りかえる（暗転はしない） ---------- */
  function fadeTo(cb) { G.fade = { a: 0, dir: 1, cb: cb }; emit('whoosh'); }

  /* ---------- さわった（ホーム） ---------- */
  G.tap = function (x, y) {
    G.taps++; G.idle = 0;
    F.tapRing(x, y);
    if (G.fade) return;
    var ph = G.phase;
    if (ph === 'wait') {
      if (G.capA > 0.4 && hitCap(x, y)) { startRide(); return; }
      call(); return;
    }
    /* 近づいている・通過中なら、警笛（くり返しすぎない） */
    if ((ph === 'approach' || ph === 'pass') && G.t - G.hornT > 1.6 && G.train) {
      var dz = G.train.z - cam.z;
      if (dz > -60 && dz < 1200) { G.hornT = G.t; emit('horn', { z: G.train.z }); }
      return;
    }
    if (ph === 'local') { localTap(x, y); return; }
    if (ph === 'ending') { endingTap(x, y); return; }
  };
  function hitCap(x, y) { var c = UI.capPos(); var dx = x - c.x, dy = y - c.y; return dx * dx + dy * dy < c.r * c.r * 2.2; }

  function call() {
    G.phase = 'approach'; G.phaseT = 0; G.callT = G.t;
    if (G.firstCallAt < 0) G.firstCallAt = G.t;
    ST.warn = 1;
    emit('chime');
    if (!G.train || G.train.ncar !== 16) {
      G.train = TN.make({ z: 1380, v: VMAX });
      G.train.light = 0; G.train.lightT = 1;
    }
    G.train.vT = VMAX;
  }
  G.call = call;

  /* 次の列車：遠くに明かりが見えて、ゆっくり待っている */
  function spawnNext() {
    G.train = TN.make({ z: 1650, v: 2.5 });
    G.train.light = 0; G.train.lightT = 1;
    G.train.vT = 2.5;
  }

  function angTo(x, z) { return Math.atan2(x - cam.x, z - cam.z); }

  /* ---------- 運転台へ ---------- */
  function startRide() {
    G.capA = 0; emit('chime2');
    fadeTo(function () {
      G.mode = 'cab'; G.train = null; ST.zMax = R.Z_JOIN; ST.warn = 0;
      var rain = SK.param('rain', '') ? SK.param('rain', '') === '1' : (G.dayRides > 0 && Math.random() < 0.4);
      G.rideNight = G.tod >= 1.55;
      /* 駅の手前で、となりの線路を通過列車が追いこしていく回（1回目は必ず） */
      G.rideExp = SK.param('exp', '') ? SK.param('exp', '') === '1' : (G.rides === 0 || Math.random() < 0.6);
      G.cabExp = null;
      UI.newList = [];
      CB.start({ rain: rain, shine: UI.data.shine, onFinish: rideDone, onResult: giveStickers });
    });
  }
  G.startRide = startRide;
  G.rideDone = function (r) { rideDone(r); };

  var LOG2STK = {
    wash_shiny: 'wash_shiny', wash_ok: 'wash_ok', wash_foam: 'wash_foam', wash_bubbles: 'bubbles', wash_double: 'wash_double',
    curve_smooth: 'curve_smooth', curve_sway: 'curve_sway', curve_big: 'curve_big',
    stop_perfect: 'stop_perfect', stop_good: 'stop_good', stop_over: 'stop_over', stop_short: 'stop_short',
    jolt: 'jolt', tea: 'tea', teaFix: 'teaFix', spark: 'spark', sparkShow: 'sparkShow', breaker: 'breaker', melody: 'melody',
    bump: 'bump', charmSpin: 'charmSpin', slip: 'slip', soapMax: 'soapMax', bubbles: 'bubbles', hornBack: 'hornBack'
  };
  /* 運転が終わった：シール・列車の状態を保存して、ホームへもどる */
  /* 止まってドアをあけた：シールをわたす（結果の画面にならぶ） */
  function giveStickers(res) {
    if (res.given) return; res.given = 1;
    for (var i = 0; i < res.log.length; i++) if (LOG2STK[res.log[i]]) UI.add(LOG2STK[res.log[i]]);
    if (res.smoothStop) UI.add('stop_smooth');
    if (res.rain) UI.add('rain');
    if (G.rideNight) UI.add('night');
  }
  function rideDone(res) {
    giveStickers(res);
    var sh = UI.data.shine, foam = 0;
    switch (res.wash) {
      case 'shiny': sh = Math.max(1, sh * 0.5 + 0.9); break;
      case 'double': sh = 1.35; break;
      case 'ok': sh = Math.max(0.6, sh); foam = 0.25; break;
      case 'foam': sh = 0.25; foam = 0.9; break;
      case 'bubbles': sh = 0.3; foam = 1; break;
      default: sh = sh * (res.rain ? 0.4 : 0.7);
    }
    if (res.foam > 10) foam = Math.max(foam, 0.5);
    UI.data.shine = +sh.toFixed(3); UI.data.rides++; UI.save();
    G.last = res; G.rides++; G.dayRides++;
    fadeTo(function () {
      CB.stop(); G.mode = 'platform'; ST.zMax = 3200; G.cabExp = null;
      cam.x = LOC_CAM[0]; cam.y = LOC_CAM[1]; cam.z = LOC_CAM[2]; cam.shx = cam.shy = 0; cam.horizonFrac = cam.horizonFrac0;
      var tr = TN.make({ x: ST.TR[0], z: LOCAL_TIP, v: 0, ncar: 8, shine: sh, foam: foam });
      tr.vT = 0; tr.light = 1; tr.doorsT = 1; tr.doors = 0.6; tr.pantoT = 1;
      G.train = tr;
      G.phase = 'local'; G.phaseT = 0; G.idle = 0; G.departWant = 0; G.pantoTw = 1.5; G.pantoTouched = 0;
      G.yaw = angTo(tr.x, tr.z + LOC_LOOK); G.yawV = 0; G.zoom = LOC_ZOOM; G.zoomV = 0; G.pitchT = G.pitch = LOC_PITCH;
      G.todT = Math.min(1.86, G.todT + 0.28);
      emit('doorOpen');
      if (res.stop === 'perfect') { F.stars2(cam.W * 0.4, cam.H * 0.45, 40, cam.W * 0.6); emit('perfect'); }
    });
  }

  /* ---------- 自分の列車（ホームに停車中）をさわる ---------- */
  var PQ = { x: 0, y: 0, d: 0, s: 0 };
  function localTap(x, y) {
    var tr = G.train; if (!tr) return;
    /* パンタグラフ（屋根の上）：上げ下げで小さな火花 */
    var pt = tr.pantoTop || [];
    for (var i = 0; i < pt.length; i++) {
      var q = cam.proj(pt[i][0], pt[i][1], pt[i][2], PQ);
      if (!q) continue;
      var rr = Math.max(70, 2.5 * q.s), dx = x - q.x, dy = y - (q.y + 0.6 * q.s);
      if (dx * dx + dy * dy < rr * rr) { tapPanto(pt); return; }
    }
    /* 車体：警笛（3回すばやくでメロディ） */
    if (hitTrain(tr, x, y)) {
      var t = G.t;
      G.hornTaps.push(t); while (G.hornTaps.length && t - G.hornTaps[0] > 1.4) G.hornTaps.shift();
      if (G.hornTaps.length >= 3) { G.hornTaps.length = 0; emit('melody'); UI.add('melody'); }
      else if (t - G.hornT > 0.4) { G.hornT = t; emit('horn2'); }
      return;
    }
    /* それ以外：発車（パンタが下がっていると動けない） */
    tryDepart();
  }
  function tapPanto(pt) {
    var tr = G.train, t = G.t;
    G.pantoTaps.push(t); while (G.pantoTaps.length && t - G.pantoTaps[0] > 4) G.pantoTaps.shift();
    tr.pantoT = tr.pantoT > 0.5 ? 0 : 1; G.pantoTouched = 1;
    for (var i = 0; i < pt.length; i++) F.emit3('spark', pt[i][0], ST.YR + 5.0, pt[i][2], tr.pantoT ? 7 : 3, { sp: 1.6, vy: 0.6, max: 0.7, s: 0.12 });
    emit('spark', { big: 0 }); UI.add('spark');
    if (G.pantoTaps.length >= 5) {
      G.pantoTaps.length = 0; tr.pantoT = 1;
      for (var k = 0; k < pt.length; k++) F.emit3('spark', pt[k][0], ST.YR + 5.0, pt[k][2], 26, { sp: 3, vy: 1.2, max: 1.1, s: 0.16 });
      emit('spark', { big: 1 }); UI.add('sparkShow');
    }
  }
  function hitTrain(tr, x, y) {
    var best = 1e9, top = 0, bot = 0;
    for (var d = 0; d <= tr.len; d += 6) {
      var a = cam.proj(tr.x + 1.7, ST.YR + 3.6, tr.z + d, PQ); if (!a) continue;
      var ax = a.x, ay = a.y;
      var b = cam.proj(tr.x + 1.7, ST.YR + 0.4, tr.z + d, PQ); if (!b) continue;
      var dd = Math.abs(ax - x);
      if (dd < best) { best = dd; top = ay; bot = b.y; }
    }
    return best < 60 && y > top - 30 && y < bot + 30;
  }
  function tryDepart() {
    var tr = G.train;
    if (tr.pantoT < 0.5 || tr.panto < 0.9) { emit('buzz'); G.pantoHint = 1.5; return; }
    if (G.departWant) return;
    G.departWant = 1; G.departT = G.t; tr.doorsT = 0; emit('bell');
  }

  /* ---------- 夜の終わり方 ---------- */
  function startEnding() {
    var res = G.last || {}, kind = 'end_normal';
    if (res.stop === 'perfect') kind = 'end_perfect';
    else if (res.wash === 'bubbles' || res.wash === 'foam') kind = 'end_bubble';
    else if (res.wash === 'shiny' || res.wash === 'double' || UI.data.shine > 0.9) kind = 'end_shiny';
    else if ((res.big || 0) >= 2) kind = 'end_sway';
    if (SK.param('ending', '')) kind = 'end_' + SK.param('ending', '');
    G.ending = kind; G.phase = 'ending'; G.phaseT = 0; G.nextFx = 0.5;
    UI.add(kind); UI.data.endings[kind] = (UI.data.endings[kind] || 0) + 1; UI.save();
    emit('ending', { kind: kind });
  }
  G.startEnding = startEnding;
  function endingFx(x, y, strong) {
    var k = G.ending, W = cam.W, H = cam.H;
    if (k === 'end_perfect') { F.burst2(x, y, strong ? 48 : 30, Math.random() * 360, strong ? 200 : 150); emit('firework'); }
    else if (k === 'end_bubble') { for (var i = 0; i < (strong ? 14 : 8); i++) F.emit3('bubble', ST.TR[0] + (Math.random() - 0.5) * 3, ST.YR + 1 + Math.random() * 2, 6 + Math.random() * 40, 1, { sp: 0.6, vy: 0.8, max: 7, s: 0.35 }); emit('bubbles'); }
    else if (k === 'end_shiny') { F.meteor(x + W * 0.2, y - H * 0.15); F.stars2(x, y, strong ? 16 : 8, 120); emit('twinkle'); }
    else { F.stars2(x, y, strong ? 14 : 6, 160); emit('twinkle'); }
  }
  function endingTap(x, y) { endingFx(x, y, true); }

  /* ---------- 1フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.phaseT += dt; G.idle += dt;
    var tr = G.train, i;
    /* 切りかえ */
    if (G.fade) {
      var fd = G.fade;
      if (fd.dir > 0) { fd.a += dt * 2.4; if (fd.a >= 1) { fd.a = 1; fd.dir = -1; if (fd.cb) fd.cb(); } }
      else { fd.a -= dt * 1.5; if (fd.a <= 0) G.fade = null; }
    }
    UI.update(dt);
    F.update2(dt); F.update3(dt);
    if (G.mode === 'cab') {
      if (SK.autoDrive) SK.autoDrive(CB.state(), dt);
      CB.update(dt);
      cabExpress(dt);
      todStep(dt);
      return;
    }
    tr = G.train;

    /* 列車を動かす */
    if (tr) {
      tr.v += (tr.vT - tr.v) * (1 - Math.exp(-dt * (tr.vT > tr.v ? 0.55 : 0.8)));
      tr.z -= tr.v * dt;
      if (tr.lightT !== undefined) tr.light += (tr.lightT - tr.light) * (1 - Math.exp(-dt * 1.2));
      if (tr.doorsT !== undefined) tr.doors += (tr.doorsT - tr.doors) * (1 - Math.exp(-dt * 3));
      if (tr.pantoT !== undefined) tr.panto += (tr.pantoT - tr.panto) * (1 - Math.exp(-dt * 4));
    }

    var tailZ = tr ? tr.z + tr.len : 0;
    var yawT = G.base, rate = 2.2, zoomT = 1, pitchT = -1.2 * D;
    /* 帽子のしるし（1回目の通過のあと、待っている間） */
    var capWant = G.phase === 'wait' && G.passes > 0 && !G.fade ? 1 : 0;
    G.capA += (capWant - G.capA) * (1 - Math.exp(-dt * 2.5));
    switch (G.phase) {
      case 'wait':
        /* 自動で呼ぶ（さわらなくても 60 秒以内に通過する） */
        if (G.passes === 0 && G.t > AUTO_FIRST && G.taps === 0) call();
        else if (G.passes > 0 && G.idle > AUTO_NEXT) call();
        break;
      case 'approach':
        /* 遠くの明かりをじっと見る（少し寄って、線路の先へ顔を向ける） */
        if (tr.z > 230) { yawT = -13 * D; zoomT = 1.32; rate = 1.1; }
        if (tr.z < 70) yawT = U.clamp(angTo(tr.x, tr.z + 2), -80 * D, G.base);
        if (tr.z < cam.z + 1.5) { G.phase = 'pass'; G.phaseT = 0; G.passT = G.t; G.shake = 1; emit('nose'); }
        break;
      case 'pass':
        yawT = -80 * D; rate = 2.6;
        if (tailZ - cam.z < 30) { yawT = U.clamp(angTo(tr.x, tailZ), -156 * D, -80 * D); rate = 3.8; }
        G.rumble = 1;
        if (tailZ < cam.z - 1) {
          G.phase = 'after'; G.phaseT = 0; emit('tail'); G.passes++; UI.add('pass');
          G.todT = G.passes === 1 && G.rides === 0 ? TODS[0] : Math.min(1.86, Math.max(G.todT, G.tod) + 0.25);
        }
        break;
      case 'after':
        G.rumble = Math.max(0, 1 - G.phaseT / 2.5);
        if (G.phaseT < 3.2) { yawT = U.clamp(angTo(tr.x, tailZ), -156 * D, -80 * D); rate = 3.4; }
        else { yawT = G.base; rate = 0.75; }
        if (G.phaseT > 4) ST.warn = 0;
        if (tr && tailZ < cam.z - 2500) { G.train = null; tr = null; }
        if (G.phaseT > 9.5) {
          if (G.train) G.train = null;
          spawnNext();
          G.phase = 'wait'; G.phaseT = 0; G.idle = 0;
        }
        break;
      case 'local':
        /* 自分の列車：ドアがあいて、ピカピカ／あわ。さわる場所で、警笛・パンタ・発車 */
        yawT = angTo(tr.x, tr.z + LOC_LOOK); rate = 1.4; zoomT = LOC_ZOOM; pitchT = LOC_PITCH;
        if (tr.foam > 0.3 && Math.random() < dt * 3 * tr.foam) F.emit3('bubble', tr.x + 1.8, ST.YR + 1 + Math.random() * 2.5, tr.z + 10 + Math.random() * 120, 1, { sp: 0.3, vy: 0.4, max: 5, s: 0.25 });
        if (!G.departWant && G.idle > 14) tryDepart();
        if (G.departWant && G.t - G.departT > 1.8) {
          if (tr.panto > 0.9) { G.phase = 'depart'; G.phaseT = 0; tr.vT = 46; tr.light = 1; emit('depart'); }
        }
        if (G.pantoHint > 0) G.pantoHint -= dt;
        /* 屋根のパンタグラフが、ときどき小さくキラッ（まださわっていなければ）＝さわれる合図 */
        G.pantoTw -= dt;
        if (G.pantoTw <= 0 && !G.pantoTouched && tr.pantoTop && tr.pantoTop.length) {
          G.pantoTw = 3.2;
          var pq = tr.pantoTop[tr.pantoTop.length - 1];
          F.emit3('spark', pq[0], pq[1] + 0.1, pq[2], 3, { sp: 0.7, vy: 0.5, max: 0.6, s: 0.14 });
        }
        break;
      case 'depart':
        G.rumble = 0.4;
        yawT = U.clamp(angTo(tr.x, tailZ), -160 * D, -4 * D); rate = 2.6;
        if (tr.foam > 0.05 && Math.random() < dt * 12 * tr.foam) F.emit3('bubble', tr.x + 1.8, ST.YR + 1.5 + Math.random() * 2, tr.z + Math.random() * tr.len, 1, { sp: 0.6, vy: 0.6, vz: tr.v * 0.15, max: 4, s: 0.3 });
        if (tailZ < cam.z - 60 && G.phaseT > 3) { yawT = G.base; rate = 0.9; }
        if (G.phaseT > 9) {
          G.train = null; G.rumble = 0;
          if (G.rideNight) startEnding();
          else { spawnNext(); G.phase = 'wait'; G.phaseT = 0; G.idle = 0; }
        }
        break;
      case 'ending':
        /* 夜の終わり方：空を見上げる */
        yawT = G.ending === 'end_bubble' ? -40 * D : -50 * D; pitchT = (G.ending === 'end_bubble' ? 6 : 11) * D; rate = 0.8;
        G.nextFx -= dt;
        if (G.nextFx <= 0) {
          G.nextFx = G.ending === 'end_perfect' ? 0.9 + Math.random() * 0.6 : 1.1 + Math.random() * 0.8;
          var ex = cam.W * (0.15 + Math.random() * 0.5), ey = cam.H * (0.12 + Math.random() * 0.22);
          if (G.ending === 'end_sway' || G.ending === 'end_normal') { ex = cam.W * (0.3 + Math.random() * 0.5); }
          endingFx(ex, ey, false);
        }
        if (G.phaseT > 16) { G.phase = 'morning'; G.phaseT = 0; G.todT = 0; emit('morning'); }
        break;
      case 'morning':
        pitchT = 4 * D; rate = 0.8;
        if (G.phaseT > 2 && G.tod < 0.05) {
          G.ending = null; G.rideNight = false; G.dayRides = 0; spawnNext(); G.phase = 'wait'; G.phaseT = 0; G.idle = 0;
        }
        break;
    }
    if (G.phase !== 'pass' && G.phase !== 'after' && G.phase !== 'depart') G.rumble = 0;
    /* 立つ場所：自分の列車のときだけホームの奥へ。発車したら、ゆっくり歩いてもどる */
    var cp = G.phase === 'local' || (G.phase === 'depart' && G.phaseT < 4.5) ? LOC_CAM : HOME_CAM;
    var ck = 1 - Math.exp(-dt * 0.7);
    cam.x += (cp[0] - cam.x) * ck; cam.y += (cp[1] - cam.y) * ck; cam.z += (cp[2] - cam.z) * ck;

    /* カメラ：ばねでなめらかに */
    var k = rate, dy = yawT - G.yaw;
    G.yawV += (dy * k * k - 2 * k * G.yawV) * dt;
    G.yaw += G.yawV * dt;
    G.shake *= Math.exp(-dt * 3.2);
    var amp = (G.shake * 5 + G.rumble * 1.3);
    cam.shx = amp * (U.n1(G.t * 31, 1) - 0.5) * 2;
    cam.shy = amp * (U.n1(G.t * 27, 2) - 0.5) * 2;
    var zk = 1.6;
    G.zoomV += ((zoomT - G.zoom) * zk * zk - 2 * zk * G.zoomV) * dt;
    G.zoom += G.zoomV * dt;
    G.pitch += (pitchT - G.pitch) * (1 - Math.exp(-dt * 1.2));
    cam.yaw = G.yaw; cam.pitch = G.pitch; cam.zoom = G.zoom;
    todStep(dt);
  };

  /* 運転中：となりの線路の通過列車（警笛を鳴らすと、むこうも鳴らしてお返事） */
  function cabExpress(dt) {
    var cs = CB.state(); if (!cs) return;
    var toStop = R.STOP_S - cs.s, e = G.cabExp;
    if (!e && G.rideExp && !cs.expDone && toStop < 235 && toStop > 50 && cs.v > 2) {
      cs.expDone = 1;
      e = G.cabExp = TN.make({ z: cam.z + 430, v: 60 });
      e.vT = 60; e.light = 1; e.bornT = cs.t; e.answered = 0; e.answerT = 0;
      emit('chime');
    }
    if (!e) return;
    e.z -= e.v * dt; e.shutter = 1 / 60;
    var rel = cam.z - e.z;
    if (rel > -30 && rel < e.len + 10) cs.extShake = Math.max(cs.extShake || 0, 0.7);
    if (!e.answered && cs.hornT > e.bornT && rel > -160 && rel < e.len + 60) { e.answered = 1; e.answerT = G.t + 0.7; }
    if (e.answerT && G.t > e.answerT) { e.answerT = 0; emit('horn', { z: e.z }); if (cs.log.indexOf('hornBack') < 0) cs.log.push('hornBack'); }
    if (e.z + e.len < cam.z - 500) G.cabExp = null;
  }
  G.cabAudio = function () { return { t: G.t, train: G.cabExp, muffle: 0.45 }; };

  /* 時間帯（ゆっくり夕方へ。朝はさかのぼる＝夜明け） */
  function todStep(dt) {
    if (G.tod < G.todT) G.tod = Math.min(G.todT, G.tod + dt * (G.phase === 'after' || G.phase === 'local' ? 0.055 : 0.035));
    else if (G.phase === 'morning' && G.tod > G.todT) G.tod = Math.max(G.todT, G.tod - dt * 0.2);
    S.setTod(G.tod);
    ST.clockMin = 15 * 60 + 40 + U.keyv([[0, 0], [1.05, 85], [1.4, 112], [1.7, 140], [1.86, 155]], G.tod);
  }

  SK.stateInfo = function () {
    var tr = G.train, cs = CB.state();
    var o = { t: +G.t.toFixed(2), mode: G.mode, phase: G.phase, tod: +G.tod.toFixed(3), passes: G.passes, rides: G.rides, yaw: +(G.yaw / D).toFixed(1), z: tr ? +tr.z.toFixed(1) : null, v: tr ? +tr.v.toFixed(1) : null, firstPassT: G.passT, callT: G.callT, ending: G.ending, stickers: UI.count() };
    if (G.mode === 'cab' && cs) { o.s = +cs.s.toFixed(1); o.cv = +cs.v.toFixed(2); o.lever = +cs.lever.toFixed(2); o.stop = cs.stop.state; o.wash = cs.wash.result; o.curves = cs.curves.join(','); o.log = cs.log.join(','); o.toStop = +(R.STOP_S - cs.s).toFixed(1); }
    return o;
  };
})(window);
