/* 新幹線 — 進行（待つ → 呼ぶ → 近づく → 通過 → 見送る → 夕方）とカメラ */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, S = SK.sky, ST = SK.station, TN = SK.train, D = U.DEG;
  var G = SK.game = {
    t: 0, phase: 'wait', tod: 0, todT: 0, train: null, passes: 0, idle: 0, taps: 0,
    yaw: -22 * D, yawV: 0, zoom: 1, zoomV: 0, base: -22 * D, pitch: -1.2 * D, shake: 0, rumble: 0,
    phaseT: 0, lookBack: 0, events: [], hornT: 0, callT: -1, passT: -1, firstCallAt: -1
  };
  var VMAX = 79.2;            /* 285 km/h */
  var AUTO_FIRST = 10, AUTO_NEXT = 24;
  var TODS = [1.05, 1.4, 1.7, 1.86];

  G.init = function () {
    G.tod = parseFloat(SK.param('tod', '0')) || 0; G.todT = G.tod;
    S.setTod(G.tod);
    G.yaw = G.base; cam.yaw = G.yaw; cam.pitch = G.pitch; cam.update();
  };

  function emit(name, data) { G.events.push([name, data || null]); }

  /* ---------- さわった ---------- */
  G.tap = function (x, y) {
    G.taps++; G.idle = 0;
    SK.fx.tapRing(x, y);
    if (G.phase === 'wait') { call(); return; }
    /* 近づいている・通過中なら、警笛（くり返しすぎない） */
    if ((G.phase === 'approach' || G.phase === 'pass') && G.t - G.hornT > 1.6 && G.train) {
      var dz = G.train.z - cam.z;
      if (dz > -60 && dz < 1200) { G.hornT = G.t; emit('horn', { z: G.train.z }); }
    }
  };

  function call() {
    G.phase = 'approach'; G.phaseT = 0; G.callT = G.t;
    if (G.firstCallAt < 0) G.firstCallAt = G.t;
    ST.warn = 1;
    emit('chime');
    if (!G.train) {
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

  G.update = function (dt) {
    G.t += dt; G.phaseT += dt; G.idle += dt;
    var tr = G.train, i;

    /* 列車を動かす */
    if (tr) {
      tr.v += (tr.vT - tr.v) * (1 - Math.exp(-dt * (tr.vT > tr.v ? 0.55 : 0.8)));
      tr.z -= tr.v * dt;
      if (tr.lightT !== undefined) tr.light += (tr.lightT - tr.light) * (1 - Math.exp(-dt * 1.2));
    }

    var tailZ = tr ? tr.z + TN.LEN : 0;
    var yawT = G.base, rate = 2.2, zoomT = 1;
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
        if (tailZ < cam.z - 1) { G.phase = 'after'; G.phaseT = 0; emit('tail'); G.passes++; G.todT = TODS[Math.min(TODS.length - 1, G.passes - 1)]; }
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
    }
    if (G.phase !== 'pass' && G.phase !== 'after') G.rumble = 0;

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
    cam.yaw = G.yaw; cam.pitch = G.pitch; cam.zoom = G.zoom;

    /* 時間帯（ゆっくり夕方へ） */
    if (G.tod < G.todT) G.tod = Math.min(G.todT, G.tod + dt * (G.phase === 'after' ? 0.055 : 0.035));
    S.setTod(G.tod);
    ST.clockMin = 15 * 60 + 40 + U.keyv([[0, 0], [1.05, 85], [1.4, 112], [1.7, 140], [1.86, 155]], G.tod);
  };

  SK.stateInfo = function () {
    var tr = G.train;
    return { t: +G.t.toFixed(2), phase: G.phase, tod: +G.tod.toFixed(3), passes: G.passes, yaw: +(G.yaw / D).toFixed(1), z: tr ? +tr.z.toFixed(1) : null, v: tr ? +tr.v.toFixed(1) : null, firstPassT: G.passT, callT: G.callT };
  };
})(window);
