/* 天文台の望遠鏡 — 進行
   dusk（夕方・ドームはとじている）→ open（なぞると回って開き、望遠鏡が空へ）→ night（夜になる）
   → zoom（望遠鏡の視界へ）→ eye（土星）→ back（外へもどる）→ after（星空とドームの明かり）
   さわらなくても進み、60秒以内に土星が見える。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view, L = OB.layout, cam = OB.cam, SKY = OB.sky, D = OB.dome, SAT = OB.saturn;
  var G = OB.game = {};

  G.AUTO_START = 8;      /* さわらなくても、この秒数で開きはじめる */
  G.AUTO_RATE = 1 / 21;  /* ひとりでに開く速さ */
  G.MAX_RATE = 1 / 13;   /* いちばん速く開くとき（13秒） */
  G.GAMMA0 = 75 * U.D2R; /* はじめのスリットの向き（右がわ） */

  G.init = function () {
    G.t = 0; G.phase = 'dusk'; G.P = 0; G.Pt = 0; G.S = 0; G.k = 0; G.eyeK = 0; G.eyeT = 0; G.afterT = 0;
    G.touched = false; G.idle = 0; G.trail = []; G.taps = 0; G.nextMeteor = 6; G.fadeDir = 0;
    G.fade = G.fade || 0; G.phaseT = 0; G.zoomFrom = 'night'; G.lastTrace = -9;
    G.rate = { rot: 0, beta: 0, alt: 0 };
    var st = D.state;
    st.gamma = G.GAMMA0; st.beta = 0; st.alt = 0; st.red = 0; st.lamp = 0; st.win = 0;
    SKY.meteors.length = 0;
    cam.set(0); cam.ez = 1;
  };

  function setPhase(p) { G.phase = p; G.phaseT = 0; if (OB.audio) OB.audio.phase(p); }

  /* ドームの開きぐあい P から、回転・シャッター・望遠鏡の高さへ */
  function applyP(dt) {
    var st = D.state, P = G.P;
    var g0 = st.gamma, b0 = st.beta, a0 = st.alt;
    st.gamma = U.lerp(G.GAMMA0, D.aimGamma, U.smooth(P / 0.2));
    st.beta = D.SLIT_END * 0.97 * U.smooth((P - 0.17) / 0.47);
    st.alt = D.aimAlt * U.smooth((P - 0.6) / 0.4);
    if (dt > 0) {
      G.rate.rot = Math.abs(st.gamma - g0) / dt; G.rate.beta = Math.abs(st.beta - b0) / dt; G.rate.alt = Math.abs(st.alt - a0) / dt;
    }
  }

  G.update = function (dt) {
    G.t += dt; G.idle += dt; G.phaseT += dt;
    var st = D.state;
    /* 指のあと */
    for (var i = G.trail.length - 1; i >= 0; i--) { G.trail[i].a -= dt / 0.7; if (G.trail[i].a <= 0) G.trail.splice(i, 1); }
    SKY.updateMeteors(dt);

    if (G.phase === 'dusk' || G.phase === 'open') {
      /* さわらないとき：ひとりでに開く。さわったあとも、しばらく休むと続きを開く */
      if ((!G.touched && G.t > G.AUTO_START) || (G.touched && G.idle > 5)) G.Pt = Math.min(1, G.Pt + dt * G.AUTO_RATE);
      if (G.Pt < G.P) G.Pt = G.P;
      G.P = U.toward(G.P, Math.min(1, G.Pt), dt * G.MAX_RATE);
      if (G.P > 0 && G.phase === 'dusk') setPhase('open');
      applyP(dt);
      /* 日が沈んでいく：時間でも、ドームが開くのでも進む */
      var sT = Math.max(Math.min(0.26, G.t * 0.0105), G.P > 0 ? 0.06 + 0.7 * G.P : 0);
      G.S = U.approach(G.S, Math.max(G.S, sT), 1.5, dt);
      G.k = U.approach(G.k, G.P > 0.02 ? 1 : 0, 0.55, dt);
      if (G.P >= 1) setPhase('night');
    } else if (G.phase === 'night') {
      applyP(dt);
      G.S = Math.min(1, G.S + dt / 3.6);
      G.k = U.approach(G.k, 1, 0.8, dt);
      if (G.phaseT > 3.9 && SAT.done) { G.zoomFrom = 'night'; setPhase('zoom'); }
    } else if (G.phase === 'zoom') {
      G.rate.rot = G.rate.beta = G.rate.alt = 0;
      G.S = Math.min(1, G.S + dt / 2);
      G.eyeK = Math.min(1, G.eyeK + dt / 3.8);
      if (G.eyeK >= 1) setPhase('eye');
    } else if (G.phase === 'eye') {
      G.eyeT = G.phaseT;
      if (G.phaseT > 17) setPhase('back');
      G.k = 1;
    } else if (G.phase === 'back') {
      G.eyeK = Math.max(0, G.eyeK - dt / 3.4);
      if (G.eyeK <= 0) { setPhase('after'); G.afterT = 0; G.idle = 0; }
    } else if (G.phase === 'after') {
      G.afterT += dt;
      /* ゆっくり引いて、星空を広く */
      G.k = U.approach(G.k, 0, 0.16, dt);
      G.nextMeteor -= dt;
      if (G.nextMeteor <= 0) { SKY.meteor(); G.nextMeteor = 7 + Math.random() * 9; }
      /* 長くさわらないと、次の夕方へ */
      if (G.idle > 75 && !G.fadeDir) G.fadeDir = 1;
    }
    /* 夜の明かり */
    st.red = U.approach(st.red, (G.P > 0.45 && G.S > 0.35) || G.phase === 'after' || G.phase === 'eye' ? 1 : 0, 1.2, dt);
    var lampOn = G.S > 0.5 ? 1 : 0;
    if (lampOn && st.lamp < 0.02 && OB.audio) OB.audio.click();
    st.lamp = U.approach(st.lamp, lampOn, 9, dt);
    st.win = U.approach(st.win, G.S > 0.58 ? 1 : 0, 5, dt);
    cam.set(G.k);
    /* 望遠鏡の視界へのズーム：土星の点を大きくしながら画面のまんなかへ */
    var e1 = U.sstep(0, 0.6, G.eyeK);
    cam.ez = 1 + 5 * e1 * e1;
    cam.ex = L.satX; cam.ey = L.satY;
    cam.ecx = U.lerp(L.satX, V.W / 2, e1); cam.ecy = U.lerp(L.satY, V.H / 2, e1);

    if (G.fadeDir) {
      G.fade = U.clamp(G.fade + G.fadeDir * dt / 2.2, 0, 1);
      if (G.fadeDir > 0 && G.fade >= 1) { G.init(); G.fade = 1; G.fadeDir = -1; }
      else if (G.fadeDir < 0 && G.fade <= 0) G.fadeDir = 0;
    }
  };

  /* ---------- さわる ---------- */
  var down = null;
  G.press = function (x, y) {
    G.touched = true; G.idle = 0; G.taps++;
    down = { x: x, y: y, moved: 0 };
    G.trail.push({ x: x, y: y, a: 1 });
    if (G.phase === 'dusk' || G.phase === 'open') {
      /* 1回さわるだけでも少し開く */
      G.Pt = Math.min(1.2, Math.max(G.Pt, G.P) + (D.near(x, y) ? 0.06 : 0.035));
      if (OB.audio) OB.audio.touch(D.near(x, y) ? 1 : 0.6);
    } else if (G.phase === 'eye') {
      if (G.phaseT > 5) setPhase('back');
    } else if (G.phase === 'after') {
      if (G.afterT > 1.5 && D.near(x, y, 1.6)) { G.zoomFrom = 'after'; setPhase('zoom'); if (OB.audio) OB.audio.touch(1); }
      else {
        /* 空をさわると、星がきらり／ときどき流れ星 */
        if (OB.audio) OB.audio.twinkle();
        if (y < L.horizon * 0.9 && Math.random() < 0.55) SKY.meteor(x, y);
      }
      if (G.fadeDir > 0) G.fadeDir = -1;
    }
  };
  G.move = function (x, y) {
    if (!down) return;
    var dx = x - down.x, dy = y - down.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 2) return;
    G.idle = 0;
    down.x = x; down.y = y; down.moved += d;
    var last = G.trail[G.trail.length - 1];
    if (!last || Math.abs(last.x - x) + Math.abs(last.y - y) > 6) G.trail.push({ x: x, y: y, a: 1 });
    if (G.trail.length > 60) G.trail.shift();
    if (G.phase === 'dusk' || G.phase === 'open') {
      /* なぞった長さのぶん開く（ドームの近くほどよく効く） */
      var r = L.rW * cam.m(1) * cam.ez, near = D.near(x, y, 2.2);
      G.Pt = Math.min(1.2, Math.max(G.Pt, G.P) + d / (r * 15) * (near ? 1 : 0.5));
      G.lastTrace = G.t;
      if (OB.audio) OB.audio.trace(Math.min(1, d / 20));
    }
  };
  G.release = function () { down = null; };
})(window);
