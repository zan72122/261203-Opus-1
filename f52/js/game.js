/* はしご車の放水 — 進行
   はじめ（止まっている）→ さわる（または5秒）→ アウトリガー → はしごを起こす → 伸ばす →
   ホースに水 → 放水（太陽が下がりはじめ、霧の中に虹）→ 止水 → 夕方 → はしごをしまう → 次の日。
   さわらなくても、放水は約23秒で始まる（60秒以内）。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, cam = HS.cam, V = HS.view, SK = HS.sky, T = HS.truck, W = HS.water, GR = HS.ground, A = HS.audio;
  var G = HS.game = {};
  var D = U.D2R, rnd = U.rng(77);

  G.AUTO_START = 5;
  /* 展開の時刻表（展開を始めてからの秒） */
  var TL = {
    beam0: 0.6, beam1: 3.0, jack0: 3.0, jack1: 4.4,
    raise0: 4.8, raise1: 10.0, ext0: 10.4, ext1: 18.4,
    hose0: 16.6, open: 19.2, close: 51,
    eve1: 77, retract0: 96, ext2: 104.5, lower1: 110.5, jackUp1: 112.2, beamIn1: 114.4, end: 116.5
  };
  G.TL = TL;
  var ANG_UP = 70 * D;

  /* カメラの切り抜き（像面の長方形）。はじめは車をアップで。はしごが上がると、
     はしごの先（バスケット）が入るように引いていく。放水の前に、水の落ちる広場も入れる。 */
  var FR_IDLE = { u0: -0.90, u1: -0.13, v0: -0.16, v1: 0.36, ay: 0.42 };
  var cur = null;
  function targetRect(ph, td) {
    var r = { u0: FR_IDLE.u0, u1: FR_IDLE.u1, v0: FR_IDLE.v0, v1: FR_IDLE.v1, ay: FR_IDLE.ay };
    if (ph !== 'idle' && ph !== 'end') {
      var b = T.basket(), tp = T.tip(), z = T.ZL;
      r.u0 = Math.min(r.u0, (tp.x - 2.5 - cam.ex) / z);
      r.u1 = Math.max(r.u1, (b.x1 + 2.2 - cam.ex) / z);
      r.v1 = Math.max(r.v1, (b.y + (ph === 'deploy' && td < TL.ext1 ? 7 : 3.4) - cam.ey) / z);
      /* 水の落ちる広場 */
      var k = ph === 'deploy' ? U.smooth(seg(td, TL.ext1 - 3, TL.open + 1)) : ph === 'retract' ? 1 - U.smooth(seg(td, TL.retract0, TL.ext2)) : 1;
      var lu = W.land.n > 0 ? (W.land.x + 3) / W.land.z : 1.3;
      r.u1 = U.lerp(r.u1, Math.max(r.u1, 1.06, Math.min(1.6, lu)), k);
      r.v0 = U.lerp(r.v0, -0.40, k);
      if (ph === 'evening' || ph === 'retract') r.v0 = U.lerp(r.v0, -0.52, G.eveK);
    }
    var wide = U.sat((r.u1 - r.u0 - 0.69) / 1.0);
    /* 横長の画面では左右を少しはみ出させて大きく見せる。縦長の画面では全部を入れる */
    var land = U.sstep(0.85, 1.3, V.W / V.H);
    r.slack = U.lerp(1, U.lerp(1.04, 1.3, land), wide); r.ax = U.lerp(0.5, 0.42, wide); r.ay = U.lerp(r.ay, 0.5, wide);
    return r;
  }
  function frameCam(dt) {
    var tg = targetRect(G.phase, G.td);
    if (!cur || dt <= 0) cur = tg;
    else for (var key in tg) cur[key] = U.approach(cur[key], tg[key], 3.0, dt);
    cam.set(cam.fit(cur));
  }

  G.init = function () {
    G.t = 0; G.phase = 'idle'; G.td = 0; G.taps = 0; G.rings = []; G.fade = G.fade || 0;
    G.boost = 0; G.aimHold = 0; G.target = null; G.eveK = 0; G.idleT = 0; cur = null;
    G.sun = 47; G.flags = {};
    T.reset(); W.reset(); GR.clearWet();
    SK.set(G.sun);
    frameCam(0);
    G.firstSprayAt = -1; G.bowSeen = -1;
  };


  G.start = function () {
    if (G.phase !== 'idle') return;
    G.phase = 'deploy'; G.td = 0;
  };

  /* 区間 [a,b] での進み 0..1 */
  function seg(t, a, b) { return U.sat((t - a) / (b - a)); }

  function once(name) { if (G.flags[name]) return false; G.flags[name] = true; return true; }

  /* 太陽の高さ（度）：展開のあいだ 47→42、放水中に 41→24、そのあと夕方へ */
  function sunAt(td) {
    if (G.phase === 'idle') return 47;
    if (td < TL.open) return U.lerp(47, 41.5, U.smooth(td / TL.open));
    if (td < TL.close) return U.lerp(41.5, 25, U.smooth((td - TL.open) / (TL.close - TL.open)) * 0.6 + 0.4 * (td - TL.open) / (TL.close - TL.open));
    if (td < TL.eve1) return U.lerp(25, 3.2, U.smooth((td - TL.close) / (TL.eve1 - TL.close)));
    if (td < TL.retract0) return U.lerp(3.2, 1.2, (td - TL.eve1) / (TL.retract0 - TL.eve1));
    return U.lerp(1.2, -2.6, U.smooth((td - TL.retract0) / (TL.end - TL.retract0)));
  }

  G.update = function (dt) {
    G.t += dt;
    for (var i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
    if (G.fade > 0 && G.phase !== 'end') G.fade = Math.max(0, G.fade - dt * 0.6);
    var boost = 1;
    if (G.boost > 0) { G.boost -= dt; boost = 1.7; }

    if (G.phase === 'idle') {
      G.idleT += dt;
      if (G.idleT > G.AUTO_START) G.start();
    } else if (G.phase !== 'end') {
      /* 放水が始まるまでは、さわると少し早く進む */
      G.td += dt * (G.td < TL.open ? boost : 1);
    }
    var td = G.td, ph = G.phase;

    /* --- 機械の動き --- */
    if (ph !== 'idle' && ph !== 'end') {
      T.beaconOn = U.approach(T.beaconOn, 1, 4, dt);
      T.op = U.approach(T.op, td > 0.3 && td < TL.lower1 ? 1 : 0, 2.5, dt);
      if (td < TL.retract0) {
        T.beam = U.ramp(seg(td, TL.beam0, TL.beam1));
        T.jack = U.ramp(seg(td, TL.jack0, TL.jack1));
        T.ang = U.lerp(T.REST, ANG_UP, U.ramp(seg(td, TL.raise0, TL.raise1)));
        T.ext = U.ramp(seg(td, TL.ext0, TL.ext1));
      } else {
        T.ext = 1 - U.ramp(seg(td, TL.retract0, TL.ext2));
        T.ang = U.lerp(ANG_UP, T.REST, U.ramp(seg(td, TL.ext2 + 0.3, TL.lower1)));
        T.jack = 1 - U.ramp(seg(td, TL.lower1 + 0.2, TL.jackUp1));
        T.beam = 1 - U.ramp(seg(td, TL.jackUp1, TL.beamIn1));
      }
      T.hose = td < TL.close + 6 ? U.smooth(seg(td, TL.hose0, TL.hose0 + 2.2)) : 1 - 0.6 * U.smooth(seg(td, TL.close + 6, TL.close + 14));
    } else {
      T.beaconOn = U.approach(T.beaconOn, 0, 3, dt);
    }
    T.beacon += dt * 3.2;
    T.work = U.approach(T.work, ph !== 'idle' && SK.elDeg < 6 ? 1 : 0, 1.5, dt);
    if (T.work > 0.5 && once('work')) A.click();

    /* --- 音のきっかけ --- */
    if (ph === 'deploy') {
      if (td > TL.jack1 - 0.15 && once('jackDown')) A.clunk(true);
      if (td > TL.raise1 && once('raised')) A.clunk(false);
      if (td > TL.ext1 && once('extended')) A.clunk(false);
      if (td > TL.hose0 && once('hose')) A.hoseFill();
    }

    /* --- 放水 --- */
    var nz = T.nozzle();
    if (ph === 'deploy' && td >= TL.open) { G.phase = ph = 'spray'; G.firstSprayAt = G.t; }
    if (ph === 'spray') {
      W.open = 1;
      aim(dt, td, nz);
      if (td >= TL.close) { G.phase = ph = 'evening'; W.open = 0; }
    } else if (ph === 'evening') {
      W.open = 0;
      /* 止まるとノズルは少し上を向いて休む */
      T.aimPitch = U.approach(T.aimPitch, 10 * D, 0.8, dt);
      T.aimYaw = U.approach(T.aimYaw, 0, 0.8, dt);
      if (td >= TL.retract0) G.phase = ph = 'retract';
    } else if (ph === 'retract') {
      if (td > TL.lower1 && once('lowered')) A.clunk(false);
      if (td >= TL.end) { G.phase = ph = 'end'; G.endT = 0; }
    } else if (ph === 'end') {
      G.endT += dt;
      if (G.endT > 4 || G.wantNext) { G.fade = Math.min(1, G.fade + dt * 0.9); }
      if (G.fade >= 1) { G.wantNext = false; var f = G.fade; G.init(); G.fade = f; return; }
    }
    W.update(dt, W.pressure > 0 || W.open > 0 ? nz : null);

    /* --- 太陽とカメラ --- */
    G.sun = sunAt(td);
    SK.set(G.sun);
    G.eveK = ph === 'evening' || ph === 'retract' ? U.sat(seg(td, TL.close + 4, TL.eve1)) * (1 - seg(td, TL.retract0, TL.ext2)) : 0;
    frameCam(dt);

    /* 虹の強さ（霧の量はべつに霧の絵が決める） */
    G.bowK = U.sat(W.mist * 0.6 + 0.3) * U.sstep(40.5, 37, G.sun) * U.sstep(-1, 6, G.sun);
    if (G.bowSeen < 0 && G.bowK > 0.3 && W.mist > 0.5) G.bowSeen = G.t;

    /* 音 */
    var moving = ph === 'deploy' && td < TL.ext1 + 0.2 || ph === 'retract' && td < TL.beamIn1;
    var hydOn = 0, hp = 0;
    if (moving) {
      var r1 = seg(td, TL.raise0, TL.raise1), e1 = seg(td, TL.ext0, TL.ext1), b1 = seg(td, TL.beam0, TL.jack1);
      hydOn = (r1 > 0 && r1 < 1 || e1 > 0 && e1 < 1 || b1 > 0 && b1 < 1 || ph === 'retract') ? 1 : 0;
      hp = r1 > 0 && r1 < 1 ? Math.sin(Math.PI * r1) : e1 > 0 && e1 < 1 ? 0.6 + 0.4 * Math.sin(Math.PI * e1) : 0.4;
    }
    var buzz = (ph === 'deploy' && td > TL.beam0 && td < TL.jack1) || (ph === 'retract' && td > TL.lower1 && td < TL.beamIn1) ? 1 : 0;
    A.update(dt, {
      engine: ph === 'idle' || ph === 'end' ? 0.55 : 1, rpm: ph !== 'idle' && ph !== 'end' && td < TL.beamIn1 ? 1 : 0,
      hyd: hydOn, hydPitch: hp, buzz: buzz, jet: W.flow, rain: U.sat(W.hitRate / 260),
      day: 1 - SK.eve, eve: SK.eve * 1.2 * (1 - SK.night)
    });
  };

  /* ねらい：さわったところへ。さわらないときはゆっくり左右に振る */
  function defaultTarget(td) {
    var uR = cam.sx2u(V.W), uL = cam.sx2u(V.W * 0.5);
    var z = 18.5 + 2.2 * Math.sin(td * 0.21);
    var u = U.clamp(U.lerp(uL, uR, 0.55), 0.3, 0.86) + 0.08 * Math.sin(td * 0.33 + 1);
    return { x: cam.ex + u * z, z: z };
  }
  function aim(dt, td, nz) {
    var tg = G.target && G.aimHold > 0 ? G.target : defaultTarget(td);
    G.aimHold -= dt;
    var x = U.clamp(tg.x, T.XF + 7, 42), z = U.clamp(tg.z, 9, 44);
    var a = W.aimAt(nz, x, z);
    /* 放水銃は速くは回らない（およそ 25°/秒） */
    var maxStep = 25 * D * dt;
    T.aimYaw += U.clamp(a.yaw - T.aimYaw, -maxStep, maxStep);
    T.aimPitch += U.clamp(a.pitch - T.aimPitch, -maxStep, maxStep);
  }

  G.tap = function (x, y) {
    G.taps++;
    G.rings.push({ x: x, y: y, t: 0 });
    var ph = G.phase;
    if (ph === 'idle') { G.start(); A.pip(true); return; }
    if (ph === 'deploy') { G.boost = 1.2; A.pip(false); return; }
    if (ph === 'spray') {
      /* 地面のさわった点（地平線より上なら、その方向の少し先） */
      var u = cam.sx2u(x), v = cam.sy2v(y), z;
      if (v < -0.02) z = cam.ey / -v; else z = 22;
      G.target = { x: cam.ex + u * z, z: z }; G.aimHold = 6;
      return;
    }
    if (ph === 'end') { G.wantNext = true; return; }
    A.pip(true);
  };
})(window);
