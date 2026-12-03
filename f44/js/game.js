/* 飛行機の離陸 — 進行（待つ → ゆっくり滑走路へ → 走りだす → 機首上げ・離陸 → 雲の間へ → 夜の空港）
   さわらなくても時間で進み、60秒以内に飛び立つ。さわると少し早くなり、ストロボが光る。 */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, cam = AP.cam, PL = AP.plane, W = AP.world, SK = AP.sky, CL = AP.clouds;
  var D = U.DEG;
  var G = AP.game = {};

  G.AUTO_START = 5;       /* さわらなくても、この秒数で動きだす */
  G.VR = 68;              /* 機首を上げる速さ（m/s） */
  G.SUN0 = 3.6;           /* はじめの太陽の高さ（度） */
  G.SUN_RATE = 0.05;      /* 1秒に沈む角度（度） */
  G.LOOP_AFTER = 78;      /* 飛び立ってから、次の飛行機まで（秒） */

  var RT = 30;            /* 誘導路から滑走路へ曲がる半径 */
  var livery = 0;

  G.init = function () {
    G.t = 0; G.phase = 'wait'; G.taps = 0; G.rings = []; G.idle = 0;
    G.v = 0; G.s = 0; G.n1 = 0.24; G.boost = 0; G.spool = 0; G.liftAt = -1; G.rotAt = -1; G.startAt = -1;
    G.gamma = 0; G.turn = 0; G.rabbit = -1; G.fade = G.fade || 0; G.fadeDir = G.fadeDir || 0;
    PL.init(livery++);
    /* 停止線の手前で、滑走路の方（北）を向いて待っている */
    G.x0 = W.CX; G.z0 = W.HZ - 4 - 33;
    PL.x = G.x0; PL.z = G.z0; PL.y = 0; PL.hdg = 0; PL.pitch = 0; PL.roll = 0;
    PL.lights.strobe = 0; PL.lights.land = 0; PL.lights.taxi = 1;
    for (var i = 0; i < W.stopBar.length; i++) W.stopBar[i].on = 1;
    G.sunEl = G.SUN0;
    SK.update(G.sunEl);
    /* カメラは飛行機を見ている */
    G.camYaw = Math.atan2(PL.x - cam.x, PL.z - cam.z) - 2 * D; G.camPitch = -1.2 * D;
    var d0 = Math.sqrt((PL.x - cam.x) * (PL.x - cam.x) + (PL.z - cam.z) * (PL.z - cam.z));
    G.camZoom = U.clamp(0.46 * cam.W / (62 * cam.f0 / d0), 1.05, 3.0);
    var tall0 = U.sat((cam.H / cam.W - 1) / 0.5);
    G.camPitch = Math.atan2(PL.y + 4.5 - cam.y, d0) + Math.atan((0.1 + 0.1 * tall0) * cam.H / (cam.f0 * G.camZoom));
    G.sLine = (W.RZ - RT) - G.z0;          /* まっすぐ北へ */
    G.sArc = G.sLine + Math.PI / 2 * RT;   /* 左へ曲がって滑走路の上へ */
  };

  /* 道のり s → 位置と向き（地上） */
  function pathAt(s) {
    if (s <= G.sLine) return [G.x0, G.z0 + s, 0];
    if (s <= G.sArc) {
      var a = (s - G.sLine) / RT, cx = G.x0 - RT, cz = W.RZ - RT;
      return [cx + RT * Math.cos(a), cz + RT * Math.sin(a), -a];
    }
    return [G.x0 - RT - (s - G.sArc), W.RZ, -Math.PI / 2];
  }

  G.start = function () {
    if (G.phase !== 'wait') return;
    G.phase = 'taxi'; G.startAt = G.t;
    /* 「滑走路に入ってよい」：停止線の赤い灯が消える */
    for (var i = 0; i < W.stopBar.length; i++) W.stopBar[i].on = 0;
    if (AP.audio) AP.audio.go();
  };

  G.update = function (dt) {
    G.t += dt; G.idle += dt;
    var i;
    if (G.phase === 'wait' && G.t > G.AUTO_START) G.start();
    /* ---- 地上 ---- */
    if (G.phase === 'taxi') {
      var onArc = G.s > G.sLine - 12;
      var vt = (onArc ? 6 : 7) + G.boost * 2.5;
      G.v += U.clamp(vt - G.v, -1.2 * dt, 1.0 * dt);
      G.n1 = U.approach(G.n1, G.v < vt - 0.5 ? 0.36 : 0.27, 1.5, dt);
      G.s += G.v * dt;
      /* 滑走路に入るとき：着陸灯とストロボをつける */
      if (G.s > G.sLine - 10) { PL.lights.land = Math.min(1, PL.lights.land + dt * 2); PL.lights.strobe = 1; }
      /* 曲がり終わる手前から、止まらずにそのまま離陸（ローリング・テイクオフ） */
      if (G.s >= G.sArc - 4) { G.phase = 'roll'; G.spool = 0; }
    }
    if (G.phase === 'roll' || G.phase === 'rotate') {
      G.spool += dt;
      var tgt = G.spool < 1.6 ? 0.55 : 1.0;
      G.n1 += (tgt - G.n1) * (1 - Math.exp(-dt * 1.6));
      var eff = (G.n1 - 0.25) / 0.75;
      var a = 4.3 * eff * (1 + G.boost * 0.25) - 0.00011 * G.v * G.v - 0.12;
      G.v += a * dt; G.s += G.v * dt;
      PL.lights.land = 1; PL.lights.taxi = 1;
      if (G.phase === 'roll' && G.v >= G.VR) { G.phase = 'rotate'; G.rotAt = G.t; }
    }
    if (G.phase === 'taxi' || G.phase === 'roll' || G.phase === 'rotate') {
      var p = pathAt(G.s);
      PL.x = p[0]; PL.z = p[1]; PL.hdg = p[2];
      PL.y = 0;
      /* 走っているとき、少しだけゆれる */
      PL.roll = Math.sin(G.t * 7.3) * 0.0012 * U.sat(G.v / 40);
    }
    if (G.phase === 'rotate') {
      /* 機首上げ：1秒に約3度。地上では8.5度まで */
      PL.pitch = Math.min(8.6 * D, PL.pitch + 3.0 * D * dt);
      if (PL.pitch >= 7.6 * D && G.v >= G.VR + 3) { G.phase = 'climb'; G.liftAt = G.t; if (AP.audio) AP.audio.lift(); }
    }
    /* ---- 空 ---- */
    if (G.phase === 'climb') {
      G.spool += dt;
      G.n1 = U.approach(G.n1, G.t - G.liftAt > 40 ? 0.88 : 0.98, 0.3, dt);
      var ta = G.t - G.liftAt;
      PL.pitch = U.approach(PL.pitch, (ta < 30 ? 15 : 12) * D, 0.55, dt);
      G.gamma = U.approach(G.gamma, (ta < 30 ? 8.2 : 6.5) * D, 0.45, dt);
      var vmax = ta < 25 ? 86 : 118;
      G.v = U.approach(G.v, vmax, 0.12, dt);
      /* 少しずつ左へ曲がって、夕日の少し南の方へ */
      if (ta > 15 && ta < 36) G.turn = U.approach(G.turn, -1, 0.6, dt); else G.turn = U.approach(G.turn, 0, 0.8, dt);
      var hdgT = -112 * D;
      PL.hdg += G.turn * 1.05 * D * dt * (PL.hdg > hdgT ? 1 : 0);
      PL.roll = U.approach(PL.roll, G.turn * 15 * D * (PL.hdg > hdgT + 1 * D ? 1 : 0), 1.2, dt);
      var vh = G.v * Math.cos(G.gamma), vv = G.v * Math.sin(G.gamma);
      PL.x += Math.sin(PL.hdg) * vh * dt; PL.z += Math.cos(PL.hdg) * vh * dt;
      PL.y += vv * dt * U.sat(ta / 1.5 + 0.2);
      /* 脚をしまう・翼が上にしなる */
      if (ta > 2.5) PL.gear = Math.min(1, PL.gear + dt / 8);
      PL.flex = U.approach(PL.flex, 2.2, 1.2, dt);
      if (ta > 6) PL.lights.taxi = Math.max(0, PL.lights.taxi - dt);
      if (ta > G.LOOP_AFTER && !G.fadeDir) G.fadeDir = 1;
    }
    /* 夕日が沈んでいく（飛び立ったあとは少し早く、空港の明かりが目立ってくる） */
    G.sunEl = G.SUN0 - Math.min(G.t, 50) * G.SUN_RATE - Math.max(0, G.t - 50) * 0.08;
    SK.update(G.sunEl);
    G.boost = U.approach(G.boost, 0, 0.35, dt);
    PL.flash = Math.max(0, PL.flash - dt);
    if (G.rabbit >= 0) { G.rabbit += dt; if (G.rabbit > 0.6) G.rabbit = -1; }
    /* 暗くなったら進入灯の流れる光（1秒に2回） */
    if (SK.pal.night > 0.45 && G.rabbit < 0 && G.phase === 'climb') G.rabbit = 0;

    if (G.fadeDir) {
      G.fade = U.clamp(G.fade + G.fadeDir * dt / 1.8, 0, 1);
      if (G.fadeDir > 0 && G.fade >= 1) { G.init(); G.fade = 1; G.fadeDir = -1; }
      else if (G.fadeDir < 0 && G.fade <= 0) G.fadeDir = 0;
    }
    director(dt);
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
  };

  /* ---------- カメラ：人が目で追うように ---------- */
  var pc = [0, 0, 0];
  function director(dt) {
    PL.center(pc);
    var dx = pc[0] - cam.x, dy = pc[1] - cam.y, dz = pc[2] - cam.z;
    var hd = Math.sqrt(dx * dx + dz * dz), dist = Math.sqrt(hd * hd + dy * dy);
    var az = Math.atan2(dx, dz), el = Math.atan2(dy, hd);
    var ph = G.phase, ta = G.liftAt >= 0 ? G.t - G.liftAt : -1;
    /* 進む方向に少し空けておく */
    var lead = 0, sw = Math.atan(cam.W / cam.f);
    if (ph === 'roll' || ph === 'rotate') lead = -U.sat(G.v / 40) * 0.17 * sw;
    if (ph === 'climb') lead = -0.12 * sw * (1 - U.sstep(10, 30, ta));
    if (ph === 'taxi') lead = -0.06 * sw * U.sat((G.s - G.sLine + 20) / 40);
    var yawT = az + lead;
    /* 飛行機を画面のどの高さに置くか */
    /* 縦長の画面では、空を広く見せるため少し下に置く */
    var tall = U.sat((cam.H / cam.W - 1) / 0.5);
    var fracY = ph === 'climb' ? U.lerp(0.6 + 0.1 * tall, 0.42 + 0.08 * tall, U.sstep(0, 12, ta)) : 0.6 + 0.1 * tall;
    /* 大きさ：画面の横はばのどれくらいに見せるか */
    var want = ph === 'wait' ? 0.46 : ph === 'taxi' ? U.lerp(0.46, 0.36, U.sat((G.s - G.sLine + 10) / 40)) : ph === 'climb' ? U.lerp(0.33, 0.04, U.sstep(4, 40, ta)) : 0.33;
    var zT = want * cam.W / (62 * cam.f0 / dist);
    /* 走って飛び立つところは、ぐっと寄って見せる */
    zT = U.clamp(zT, 1.05, ph === 'climb' ? U.lerp(4.0, 1.35, U.sstep(32, 58, ta)) : ph === 'roll' || ph === 'rotate' ? 4.0 : 3.0);
    /* 余韻：だんだん引いて、空港の明かりと空を見せる */
    var after = U.sstep(30, 52, ta);
    G.camZoom = U.approach(G.camZoom, zT, ph === 'roll' ? 1.2 : 0.7, dt);
    cam.set(G.camYaw, G.camPitch, G.camZoom);
    /* 方向：なめらかに追いかける（速いときは少し遅れる） */
    var yawRate = ph === 'climb' ? 1.1 : 1.7;
    var yT2 = yawT + after * 6 * D;
    G.camYaw += U.adiff(yT2, G.camYaw) * (1 - Math.exp(-yawRate * dt));
    var pitchT = el + Math.atan((fracY - 0.5) * cam.H / cam.f);
    if (ph === 'climb') pitchT = U.lerp(pitchT, Math.max(el - 1.5 * D, Math.atan(0.2 * cam.H / cam.f)), after);
    pitchT = U.clamp(pitchT, -4 * D, 14 * D);
    G.camPitch += (pitchT - G.camPitch) * (1 - Math.exp(-1.4 * dt));
    /* 手で持っているような、わずかなゆれ */
    var sway = 0.05 * D;
    cam.set(G.camYaw + Math.sin(G.t * 0.63) * sway, G.camPitch + Math.sin(G.t * 0.81 + 1) * sway * 0.7, G.camZoom);
  }

  /* ---------- さわる ---------- */
  G.tap = function (x, y) {
    G.idle = 0; G.taps++;
    G.rings.push({ x: x, y: y, t: 0 });
    PL.flash = 0.35;
    if (AP.audio) AP.audio.tap();
    if (G.phase === 'wait') { G.start(); return; }
    if (G.phase === 'taxi' || G.phase === 'roll' || G.phase === 'rotate') G.boost = Math.min(1, G.boost + 0.3);
    if (G.phase === 'climb') G.rabbit = 0;
  };
})(window);
