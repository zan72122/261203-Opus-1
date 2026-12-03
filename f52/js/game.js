/* はしご車の放水 — 進行と遊びのルール
   はじめ（止まっている）→ さわる（または5秒）→ 訓練（パネルで操作）→ 夕方（スタンプ・終わり方）→ はしごをしまう → 次の日。
   さわらないときは、隊員が順番どおりに進める（ジャッキ → はしご → 水）。放水はおよそ 32 秒で始まる（60 秒以内）。
   順番：ジャッキの前にはしごを上げる → 車が傾いて安全装置で止まる。はしごの前に水 → 車に水がかかって洗車になる。
   回数：水ボタン 1 回＝弱い、2 回＝ちょうど、3 回＝強い、4 回＝強すぎ（ホースが外れる）。
   間隔：ゆっくり押す＝1 つずつ上がる、すばやく連打＝水がおだんごになる、長押し＝上がりつづける。はしごを連打 → 油圧が熱くなって湯気。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, cam = HS.cam, V = HS.view, SK = HS.sky, T = HS.truck, W = HS.water, GR = HS.ground, A = HS.audio, PR = HS.props, PN = HS.panel, SV = HS.save;
  var G = HS.game = {};
  var D = U.D2R;

  G.AUTO_START = 5;
  var DAY_LEN = 150;                 /* 訓練の時間（この間に太陽が 47° → 26° に下がる） */
  var ANG_UP = 70 * D;
  var POW = [0.62, 0.62, 1.0, 1.28, 1.55];
  function powAt(l) { if (l <= 1) return POW[1]; var i = Math.min(3, Math.floor(l)), f = Math.min(1, l - i); return U.lerp(POW[i], POW[i + 1], f); }
  /* 夕方の時刻表（夕方になってからの秒） */
  var EV = { eve1: 26, retract0: 44 };
  G.EV = EV; G.DAY_LEN = DAY_LEN;

  /* ---------- カメラの切り抜き ---------- */
  var FR_IDLE = { u0: -0.90, u1: -0.13, v0: -0.16, v1: 0.36, ay: 0.42 };
  var cur = null;
  function targetRect() {
    var r = { u0: FR_IDLE.u0, u1: FR_IDLE.u1, v0: FR_IDLE.v0, v1: FR_IDLE.v1, ay: FR_IDLE.ay }, ph = G.phase;
    if (ph !== 'idle' && ph !== 'end') {
      var b = T.basket(), tp = T.tip(), z = T.ZL;
      r.u0 = Math.min(r.u0, (tp.x - 2.5 - cam.ex) / z);
      r.u1 = Math.max(r.u1, (b.x1 + 2.2 - cam.ex) / z);
      r.v1 = Math.max(r.v1, (b.y + (G.ladT > T.lad + 0.05 ? 7 : 3.4) - cam.ey) / z);
      /* 空へ向けた水の頂上も入れる */
      G.topK = U.lerp(G.topK || 0, W.pressure > 0.2 ? W.topY : 0, 0.05);
      r.v1 = Math.max(r.v1, (Math.min(60, G.topK) + 2.5 - cam.ey) / 27);
      /* 広場（的・看板・植木）も入れる */
      var k = G.plazaK;
      var lu = Math.max((PR.sign.x + 2.4) / PR.sign.z, W.land.n > 0 ? (W.land.x + 3) / W.land.z : 0);
      r.u1 = U.lerp(r.u1, Math.max(r.u1, 1.06, Math.min(1.6, lu)), k);
      r.v0 = U.lerp(r.v0, -0.40, k);
      if (ph === 'evening' || ph === 'retract') r.v0 = U.lerp(r.v0, -0.52, G.eveK);
    }
    var wide = U.sat((r.u1 - r.u0 - 0.69) / 1.0);
    var land = U.sstep(0.85, 1.3, V.W / V.H);
    r.slack = U.lerp(1, U.lerp(1.04, 1.3, land), wide); r.ax = U.lerp(0.5, 0.42, wide); r.ay = U.lerp(r.ay, 0.5, wide);
    return r;
  }
  function frameCam(dt) {
    var tg = targetRect();
    if (!cur || dt <= 0) cur = tg;
    else for (var key in tg) cur[key] = U.approach(cur[key], tg[key], 3.0, dt);
    cam.set(cam.fit(cur));
  }

  /* ---------- 一日のはじめ ---------- */
  G.dayN = 0;
  G.init = function () {
    G.t = 0; G.phase = 'idle'; G.taps = 0; G.rings = []; G.fade = G.fade || 0;
    G.idleT = 0; G.dayT = 0; G.eveT = 0; G.eveK = 0; G.eveK2 = 0; cur = null;
    G.dayN++;
    var seed = 9001 + G.dayN * 131 + Math.floor(Math.random() * 1000), r = U.rng(seed);
    T.reset(); W.reset(); GR.clearWet(); PR.newDay(seed);
    T.dust = r.range(0.55, 0.95);
    /* 風は日によってちがう（霧の流れ・水の落ちる所が少し変わる） */
    W.wind = { x: r.range(-0.4, 1.5), y: 0, z: r.range(-1.4, 0.1) };
    W.dbl = false;
    G.jackOn = false; G.ladT = 0; G.ladLock = null; G.lockT = 0; G.ladTaps = [];
    G.valve = 0; G.lvl = 0; G.needle = 0; G.redT = 0; G.lastWTap = -9; G.rapidW = 0;
    G.hoseOff = false; G.hoseFixN = 0; G.smokeFan = 0;
    G.aim = null; G.aimHold = 0; G.aimTgt = -1; G.dragPid = null;
    G.lastInput = 0; G.autoChain = false; G.autoNext = 0;
    G.hint = null; G.plazaK = 0; G.umbT = 0; G.washT = 0; G.shortT = 0; G.bowT = 0; G.bow2T = 0; G.tiltV = 0;
    G.day = { got: {}, list: [], ending: null };
    G.flags = {}; G.tidyT = 0; G.bowK = 0;
    G.sun = 47; SK.set(G.sun);
    frameCam(0);
    G.firstSprayAt = -1; G.bowSeen = -1;
    G.prevLad = 0; G.prevBeam = 0;
  };

  G.start = function () {
    if (G.phase !== 'idle') return;
    G.phase = 'work'; G.dayT = 0; G.lastInput = G.t; G.autoNext = 0;
  };
  function once(name) { if (G.flags[name]) return false; G.flags[name] = true; return true; }
  function input() { G.lastInput = G.t; G.autoChain = false; }

  /* ---------- 結果の記録（スタンプ） ---------- */
  G.rec = function (id, grade, wx, wy, wz) {
    var d = G.day, prev = d.got[id];
    if (prev !== undefined && prev >= grade) return;
    var isNew = SV.got(id, grade);
    d.got[id] = grade;
    var sx = V.W * 0.5, sy = V.H * 0.4;
    if (wx !== undefined) { var p = T.screenOf(wx, wy, wz); sx = U.clamp(p.x, 30, V.W - 30); sy = U.clamp(p.y, 30, V.H - 30); }
    if (prev === undefined) { d.list.push({ id: id, grade: grade, isNew: isNew }); PN.fly(id, grade, sx, sy, isNew); }
    else for (var i = 0; i < d.list.length; i++) if (d.list[i].id === id) d.list[i].grade = grade;
    A.stamp(isNew);
  };

  /* ---------- パネルのボタン ---------- */
  G.disabled = function (id) {
    if (id === 'up') return !!G.ladLock;
    if (id === 'down') return G.ladLock === 'smoke';
    if (id === 'water') return G.hoseOff;
    if (id === 'stop') return !G.valve;
    return false;
  };
  G.cmd = function (id, ev, v) {
    if (G.phase !== 'work') return;
    if (ev === 'down') input();
    if (ev === 'hold') G.lastInput = G.t;
    if (id === 'jack') { if (ev === 'down') doJack(false); }
    else if (id === 'up' || id === 'down') ladderCmd(id, ev, v);
    else if (id === 'water') waterCmd(ev, v);
    else if (id === 'stop') stopCmd(ev, v);
    else if (id === 'mode') { if (ev === 'down') toggleMode(); }
  };
  function doJack(auto) {
    if (!G.jackOn) { G.jackOn = true; A.pip(true); return; }
    /* はしごが上がっているときは、ジャッキはしまえない */
    if (T.lad > 0.04 || G.ladT > 0) { PN.refuse('jack'); A.nope(); return; }
    G.jackOn = false; A.pip(false);
  }
  function ladderCmd(dir, ev, v) {
    var up = dir === 'up';
    if (ev === 'down') {
      if (G.ladLock === 'smoke' || (G.ladLock === 'tilt' && up)) { PN.refuse(dir); A.nope(); return; }
      /* すばやい連打：3 回目からは効かない、5 回で油圧が熱くなる */
      var ts = G.ladTaps;
      ts.push(G.t);
      while (ts.length && G.t - ts[0] > 1.7) ts.shift();
      if (ts.length >= 5) { overheat(); return; }
      if (ts.length >= 3) { A.pip(up); return; }
      if (up) G.ladT = Math.min(4, Math.floor(G.ladT + 1e-3) + 1);
      else G.ladT = Math.max(0, Math.ceil(G.ladT - 1e-3) - 1);
      A.pip(up);
    } else if (ev === 'hold') {
      if (G.ladLock === 'smoke' || (G.ladLock === 'tilt' && up)) return;
      G.ladT = up ? Math.min(4, T.lad + 0.45) : Math.max(0, T.lad - 0.45);
      G.ladHold = true;
    } else if (ev === 'up') {
      /* 長押しをはなしたら、そこで止まる（途中で止める） */
      if (G.ladHold) { G.ladT = U.clamp(T.lad, 0, 4); G.ladHold = false; }
    }
  }
  function overheat() {
    if (G.ladLock === 'smoke') return;
    G.ladLock = 'smoke'; G.lockT = 0; G.smokeFan = 0; G.ladT = T.lad; G.ladTaps.length = 0;
    A.hiss(1);
    var sp = T.smokePos();
    G.rec('smoke', 0, sp.x, sp.y, sp.z);
  }
  function coolDown() {
    G.ladLock = null; G.smokeFan = 0;
    A.pop(1);
    var sp = T.smokePos();
    G.rec('fix', 1, sp.x, sp.y, sp.z);
  }
  function waterCmd(ev, v) {
    if (ev === 'down') {
      if (G.hoseOff) { PN.refuse('water'); A.nope(); return; }
      var gap = G.t - G.lastWTap;
      G.lastWTap = G.t;
      if (!G.valve) { openValve(1); return; }
      if (gap < 0.33) {
        G.rapidW++;
        if (G.rapidW >= 2) {
          /* 連打：水がおだんごになって「ドッ、ドッ」と出る */
          if (W.pulse <= 0) { var nz = T.nozzle(); G.rec('balls', 1, nz.x + 3, nz.y - 2, nz.z); }
          W.pulse = 4.5;
        }
        /* すばやい 2 回目以降は、強さは変えない（連打で強すぎにならないように） */
        return;
      } else G.rapidW = 0;
      if (G.lvl >= 3.85) { popHose(); return; }
      G.lvl = Math.min(4, Math.floor(G.lvl + 0.01) + 1);
      A.pump(G.lvl);
    } else if (ev === 'hold') {
      if (!G.valve || G.hoseOff) return;
      G.lvl = Math.min(4.15, G.lvl + v * 0.85);
    }
  }
  function openValve(lvl) {
    G.valve = 1; G.lvl = lvl; G.rapidW = 0;
    A.pump(lvl);
    if (once('hose')) A.hoseFill();
  }
  function stopCmd(ev, v) {
    if (ev === 'down') {
      if (!G.valve) { PN.refuse('stop'); return; }
      G.lvl = Math.floor(G.lvl - 0.01);
      W.pulse = 0;
      if (G.lvl < 1) closeValve(); else A.pump(G.lvl);
    } else if (ev === 'hold') {
      if (G.valve && PN.btns.stop.held > 0.8) closeValve();
    }
  }
  function closeValve() { if (!G.valve) return; G.valve = 0; G.lvl = 0; W.pulse = 0; A.squeak(); }
  function toggleMode() { W.fog = W.fog ? 0 : 1; A.snap(); }
  /* 強すぎ：送水口のホースが「ポン」と外れて、くねくね水をまく */
  function popHose() {
    if (G.hoseOff) return;
    G.hoseOff = true; G.hoseFixN = 0; G.lvl = 1.4; G.redT = 0;
    A.hiss(0.7); A.thud(0.5);
    var e = T.hoseEnd();
    G.rec('hose', 0, e.x, 1, e.z);
  }
  function reconnect() {
    G.hoseOff = false; G.hoseFixN = 0; G.valve = 0; G.lvl = 0; W.leak = null;
    A.snap();
    var e = T.hoseEnd();
    G.rec('fix', 1, e.x, 1, e.z);
  }

  /* ---------- 水が当たった ---------- */
  G.washHit = function (x, y, z, pw, fog) {
    T.wet = Math.min(1, T.wet + 0.025);
    G.washT = 0.4;
    var floor = fog ? 0.22 : pw < 0.85 ? 0.38 : 0;
    if (T.dust > floor) T.dust = Math.max(floor, T.dust - 0.0026 * pw);
    T.gloss = Math.max(T.gloss, U.sat((1 - T.dust) * 1.2) * 0.7);
    if (T.wet > 0.3) G.rec('wash', pw < 0.85 || fog ? 0 : 1, x, Math.min(y, 2.5), z);
    if (T.dust <= 0.01 && !('shiny' in G.day.got)) {
      G.rec('shiny', 2, x, 2.5, z);
      T.shine = 1; T.gloss = 1;
      PR.sparkle(T.X(5), 2.6, T.ZT - 0.3, 18, true);
      A.chime(2);
    }
    /* 強い水は車ではねて、うしろの隊員にもかかる */
    if (pw >= 1.25 && Math.random() < 0.05) G.opHit(pw, fog);
  };
  G.opHit = function (pw, fog) {
    if (T.umb < 0.3 && G.umbT <= 0) A.umb();
    G.umbT = 4;
    G.rec('umb', 1, T.OP.x, 2.4, T.OP.z);
  };

  /* ---------- さわったとき ---------- */
  function spraying() { return G.valve && !G.hoseOff; }
  var hsList = [];
  G.hotspots = function () {
    hsList.length = 0;
    if (G.phase !== 'work' && G.phase !== 'evening') return hsList;
    PR.hotspots(hsList);
    var p;
    if (G.hoseOff && T.hosePop > 0.7) { var e = T.hoseEnd(); p = T.screenOf(e.x, e.y + 0.1, e.z); hsList.push({ x: p.x, y: p.y, r: Math.max(46, 1.2 * p.s), kind: 'hose' }); }
    if (G.ladLock === 'smoke') { var sp = T.smokePos(); p = T.screenOf(sp.x, sp.y, sp.z); hsList.push({ x: p.x, y: p.y, r: Math.max(46, 1.4 * p.s), kind: 'smoke' }); }
    return hsList;
  };
  function hotspotAt(x, y) {
    var hs = G.hotspots(), best = null, bd = 1e9;
    for (var i = 0; i < hs.length; i++) {
      var dx = x - hs[i].x, dy = y - hs[i].y, d = dx * dx + dy * dy;
      if (d < hs[i].r * hs[i].r && d < bd) { bd = d; best = hs[i]; }
    }
    return best;
  }
  function doFix(h) {
    if (h.kind === 'hose') {
      G.hoseFixN++; A.lift(G.hoseFixN);
      if (G.hoseFixN >= 2) reconnect();
      return;
    }
    if (h.kind === 'smoke') {
      G.smokeFan++; A.fan();
      PR.puff(T.smokePos().x, T.ZT - 0.2, 2);
      if (G.smokeFan >= 3) coolDown();
      return;
    }
    var done = PR.fix(h);
    if (done) {
      var p = h.kind === 'drain' ? PR.MAN : h.kind === 'sign' ? PR.sign : h.kind === 'target' ? PR.targets[h.i] : h.kind === 'cone' ? { x: T.cones[h.i][0], z: T.cones[h.i][1] } : PR.pots[h.i];
      G.rec('fix', 1, p.x, 1, p.z);
    }
  }
  /* 画面の点 → ねらう所 */
  function aimFromScreen(x, y) {
    var u = cam.sx2u(x), v = cam.sy2v(y), i;
    /* 地上の隊員 */
    var op = T.screenOf(T.OP.x, 1.0, T.OP.z);
    if (Math.abs(x - op.x) < Math.max(30, 0.8 * op.s) && Math.abs(y - op.y) < Math.max(44, 1.2 * op.s)) return { kind: 'ground', x: T.OP.x, z: T.OP.z };
    /* 消防車（洗車） */
    var sb = T.screenBox();
    if (x > sb.x0 && x < sb.x1 && y > sb.y0 - 10 && y < sb.y1) return { kind: 'truck' };
    /* 的・看板・植木鉢（絵をさわったら、その物をねらう） */
    var pk = PR.pickAt(x, y);
    if (pk) return { kind: 'ground', x: pk.x, z: pk.z, obj: pk.kind };
    /* 空の高い所 → 空へ向けて */
    if (v > 0.36) return { kind: 'sky', u: u, v: v };
    var z;
    if (v < -0.012) z = cam.ey / -v; else z = 34 + v * 30;
    return { kind: 'ground', x: cam.ex + u * z, z: z };
  }
  function setAim(x, y) {
    G.aim = aimFromScreen(x, y);
    G.aimHold = 9;
    G.aimTgt = -1;
    if (G.aim.kind === 'ground') {
      var bd = 2.6;
      for (var i = 0; i < PR.targets.length; i++) { var tg = PR.targets[i], d = Math.hypot(tg.x - G.aim.x, tg.z - G.aim.z); if (d < bd) { bd = d; G.aimTgt = i; } }
    }
  }
  G.tap = function (x, y, pid) {
    G.taps++;
    G.rings.push({ x: x, y: y, t: 0 });
    var ph = G.phase;
    if (ph === 'idle') { G.start(); A.pip(true); return; }
    if (ph === 'end') { G.wantNext = true; return; }
    var h = hotspotAt(x, y);
    if (h && (ph === 'work' || ph === 'evening')) { if (ph === 'work') input(); doFix(h); return; }
    if (ph !== 'work') { A.pip(true); return; }
    input();
    /* バスケット：ノズルの切りかえ */
    var bs = T.basketScreen();
    if (Math.hypot(x - bs.x, y - bs.y) < Math.max(40, 1.3 * bs.s)) { toggleMode(); return; }
    if (spraying()) { setAim(x, y); G.dragPid = pid; return; }
    /* 水が出ていないとき：隊員は手をふる、キャブはクラクション */
    var op = T.screenOf(T.OP.x, 1.0, T.OP.z);
    if (Math.abs(x - op.x) < Math.max(30, 0.8 * op.s) && Math.abs(y - op.y) < Math.max(44, 1.2 * op.s)) { T.wave = 1.8; A.hello(); return; }
    var c0 = T.screenOf(T.XF, 0.5, T.ZT), c1 = T.screenOf(T.XF - 2.62, 3.0, T.ZT);
    if (x > c1.x && x < c0.x && y > c1.y && y < c0.y) { A.horn(); return; }
    A.pip(true);
  };
  G.drag = function (x, y, pid) { if (pid === G.dragPid && G.phase === 'work' && spraying()) { G.aim = aimFromScreen(x, y); G.aimHold = 9; G.lastInput = G.t; } };
  G.release = function (pid) { if (pid === G.dragPid) G.dragPid = null; };

  /* ---------- 太陽 ---------- */
  function sunAt() {
    if (G.phase === 'idle') return 47;
    if (G.phase === 'work') return 47 - 21 * U.sat(G.dayT / DAY_LEN);
    var e = G.eveT;
    if (e < EV.eve1) return U.lerp(26, 3.2, U.smooth(e / EV.eve1));
    if (e < EV.retract0) return U.lerp(3.2, 1.2, (e - EV.eve1) / (EV.retract0 - EV.eve1));
    return U.lerp(1.2, -2.6, U.smooth((e - EV.retract0) / 19));
  }

  /* ---------- 隊員が代わりに進める ---------- */
  function autoStep() {
    var idle = G.t - G.lastInput;
    if (G.phase !== 'work' || G.t < G.autoNext || G.dragPid !== null) return;
    if (idle < (G.autoChain ? 0.9 : 7)) return;
    /* 水が出ている間は、見て楽しんでいるところなので、しばらくは何も変えない */
    if (G.valve && !G.hoseOff && G.ladLock !== 'smoke' && idle < 30) return;
    var did = true;
    if (G.ladLock === 'smoke') { if (idle > 10) { G.smokeFan = 3; coolDown(); } else did = false; }
    else if (G.hoseOff) { if (idle > 10) reconnect(); else did = false; }
    else if (G.ladLock === 'tilt') { doJack(true); }
    else if (!G.jackOn) doJack(true);
    else if (T.jack < 0.98) did = false;
    else if (G.ladT < 4) { G.ladT = 4; A.pip(true); }
    else if (T.lad < 3.95) did = false;
    else if (!G.valve) openValve(2);
    else if (Math.round(G.lvl) !== 2) { G.lvl = 2; A.pump(2); }
    else did = false;
    if (did) { G.autoChain = true; G.autoNext = G.t + 1.2; }
  }
  /* つぎにおすとよいボタン（やさしい合図） */
  function hintNow() {
    if (G.phase !== 'work') return null;
    if (G.ladLock === 'tilt') return 'jack';
    if (G.ladLock === 'smoke' || G.hoseOff) return null;
    if (G.valve && G.lvl > 3.5) return 'stop';
    if (G.t - G.lastInput < 2.5) return null;
    if (!G.jackOn) return 'jack';
    if (T.jack < 0.95) return null;
    if (G.ladT < 4 && T.lad < 3.9) return 'up';
    if (!G.valve) return 'water';
    if (G.lvl < 1.5) return 'water';
    return null;
  }

  /* ---------- 夕方 ---------- */
  function chooseEnding() {
    var g2 = G.day.got;
    if ('all' in g2) return 'e_all';
    if ('bow2' in g2 || ('bow' in g2 && g2.bow >= 1)) return 'e_bow';
    if ('shiny' in g2) return 'e_shiny';
    if ('bloom' in g2) return 'e_bloom';
    if ('flood' in g2) return 'e_flood';
    return 'e_calm';
  }
  function startEvening() {
    G.phase = 'evening'; G.eveT = 0; G.tidyT = 1.2;
    PN.cancelAll();
    closeValve(); A.whistle();
    if (G.hoseOff) reconnect();
    if (G.ladLock === 'smoke') { G.ladLock = null; }
    if (G.ladLock === 'tilt' || !G.jackOn) { G.jackOn = true; }
    G.ladT = Math.max(G.ladT, Math.round(T.lad));
    var e = G.day.ending = chooseEnding();
    SV.data.ends[e] = (SV.data.ends[e] || 0) + 1; SV.data.days++; SV.store();
    if (e === 'e_flood') PR.ducksStay = true;
    if (e === 'e_bow') W.dbl = 'bow2' in G.day.got;
  }
  /* 終わり方ごとの夕方の見せ場 */
  function endingFx(dt) {
    var e = G.day.ending, et = G.eveT;
    if (e === 'e_all') {
      T.flag = et > 3 && et < EV.retract0 ? 1 : 0;
      if (et > 3.5 && once('fanfare')) A.fanfare();
    } else if (e === 'e_bow' && et < 30 && SK.sunI > 0.1) {
      /* 夕日と反対がわの 42° のところに、霧をのこす（夕方の虹） */
      G.veilT = (G.veilT || 0) - dt;
      if (G.veilT <= 0) {
        G.veilT = 0.22;
        var el = (42 - SK.elDeg) * D * (0.55 + Math.random() * 0.5), az = SK.az + (Math.random() - 0.5) * 0.9, d = 32 + Math.random() * 10;
        W.puff(cam.ex + Math.sin(az) * Math.cos(el) * d, cam.ey + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d, 4.5, 0.07, 9);
      }
    } else if (e === 'e_shiny') {
      T.shine = Math.max(T.shine, et > 3 && et < EV.retract0 ? 1 : 0); T.gloss = 1;
    } else if (e === 'e_bloom') {
      for (var i = 0; i < PR.pots.length; i++) { var p = PR.pots[i]; if (!p.fallen && et > 3 + i) p.bloom = Math.min(1, p.bloom + dt * 0.4); }
    }
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; T.t += dt;
    var i;
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
    if (G.fade > 0 && G.phase !== 'end') G.fade = Math.max(0, G.fade - dt * 0.6);
    var ph = G.phase;

    if (ph === 'idle') {
      G.idleT += dt;
      if (G.idleT > G.AUTO_START) G.start();
    } else if (ph === 'work') {
      var idle = G.t - G.lastInput;
      G.dayT += dt * (idle > 25 ? 1.6 : 1);
      autoStep();
      if (G.dayT >= DAY_LEN) startEvening();
    } else if (ph === 'evening' || ph === 'retract') {
      G.eveT += dt;
      /* 片づけ：倒れた物を、つぎつぎに起こす */
      G.tidyT -= dt;
      if (G.tidyT <= 0) { G.tidyT = 0.8; if (PR.tidyOne(G.day.ending === 'e_flood')) A.pop(0); }
      endingFx(dt);
      if (ph === 'evening' && G.eveT >= EV.retract0) { G.phase = 'retract'; G.ladT = 0; }
      if (G.phase === 'retract') {
        if (T.lad < 0.02) G.jackOn = false;
        if (T.lad < 0.02 && T.beam < 0.01) { G.phase = 'end'; G.endT = 0; }
      }
    } else if (ph === 'end') {
      G.endT += dt;
      if (G.endT > 4 || G.wantNext) G.fade = Math.min(1, G.fade + dt * 0.9);
      if (G.fade >= 1) { G.wantNext = false; var f = G.fade; G.init(); G.fade = f; return; }
    }
    ph = G.phase;
    G.eveK = ph === 'evening' || ph === 'retract' ? U.sat((G.eveT - 4) / (EV.eve1 - 4)) * (1 - U.sat((G.eveT - EV.retract0) / 8)) : 0;
    G.eveK2 = U.approach(G.eveK2, (ph === 'evening' || ph === 'retract' || ph === 'end') && G.eveT > 2 ? 1 : 0, 2.5, dt);

    machine(dt, ph);
    water(dt, ph);
    PR.update(dt);
    PN.update(dt);
    G.hint = hintNow();

    /* 太陽とカメラ */
    G.sun = sunAt();
    SK.set(G.sun);
    G.plazaK = U.approach(G.plazaK, (T.lad > 1.6 || (spraying() && T.lad > 0.5) || ph === 'evening' || ph === 'retract') ? 1 : 0, 1.2, dt);
    frameCam(dt);

    /* 虹：霧が 42° のところにあるほど強い */
    var sunOk = U.sstep(-1, 6, G.sun);
    G.bowK = U.sat(0.3 + W.bowAmt * 0.55) * sunOk * U.sstep(0.02, 0.25, W.mist);
    if (ph === 'work') {
      /* 虹：うすい（2 以上）・くっきり（4.5 以上）。霧のノズルで 4 以上が 2 秒 → 二重の虹 */
      var ba = spraying() ? W.bowAmt : 0;
      if (ba > 2 && SK.sunI > 0.3) G.bowT += dt; else G.bowT = Math.max(0, G.bowT - dt * 0.5);
      if (G.bowT > 1.5) { G.bowHi = ba > 4.5 ? (G.bowHi || 0) + dt : 0; G.rec('bow', G.bowHi > 1 ? 1 : 0, bowPt().x, bowPt().y, bowPt().z); }
      if (W.fog && ba > 4 && SK.sunI > 0.3) G.bow2T += dt; else G.bow2T = Math.max(0, G.bow2T - dt * 0.5);
      if (G.bow2T > 2) { G.rec('bow2', 2, bowPt().x, bowPt().y, bowPt().z); W.dbl = true; }
    }
    if (G.bowSeen < 0 && G.bowK > 0.3 && W.mist > 0.5) G.bowSeen = G.t;

    sound(dt, ph);
  };
  function bowPt() { var el = Math.max(5, 42 - SK.elDeg) * D, az = SK.az, d = 30; return { x: Math.sin(az) * Math.cos(el) * d, y: cam.ey + Math.sin(el) * d * 0.7, z: Math.cos(az) * Math.cos(el) * d }; }

  /* 機械：ジャッキ・はしご・傾き・湯気・ホース */
  function machine(dt, ph) {
    var on = ph !== 'idle' && ph !== 'end';
    T.beaconOn = U.approach(T.beaconOn, on ? 1 : 0, on ? 4 : 3, dt);
    T.beacon += dt * 3.2;
    T.op = U.approach(T.op, on && !(ph === 'retract' && T.lad < 0.3) ? 1 : 0, 2.5, dt);
    T.work = U.approach(T.work, ph !== 'idle' && SK.elDeg < 6 ? 1 : 0, 1.5, dt);
    if (T.work > 0.5 && once('work')) A.click();
    /* ジャッキ：はりが出てから、足が下りる（しまうときは逆） */
    if (G.jackOn) {
      T.beam = Math.min(1, T.beam + dt / 2.4);
      if (T.beam >= 1) T.jack = Math.min(1, T.jack + dt / 1.4);
    } else {
      T.jack = Math.max(0, T.jack - dt / 1.4);
      if (T.jack <= 0) T.beam = Math.max(0, T.beam - dt / 2.2);
    }
    if (T.jack > 0.97 && !G.jackWasDown) { A.clunk(true); G.jackWasDown = true; }
    if (T.jack < 0.5) G.jackWasDown = false;
    var jacksDown = T.jack > 0.95;
    /* はしご */
    var lad0 = T.lad;
    if (G.ladLock !== 'smoke') {
      var dl = G.ladT - T.lad, vmax = (dl > 0 ? T.lad < 1 : T.lad <= 1) ? (G.ladLock === 'tilt' ? 0.1 : 0.2) : 0.38;
      var v = Math.min(vmax, Math.abs(dl) * 2.2 + 0.02) * dt;
      T.lad = Math.abs(dl) <= v ? G.ladT : T.lad + Math.sign(dl) * v;
    }
    T.ang = U.lerp(T.REST, ANG_UP, U.ramp(U.sat(T.lad)));
    T.ext = U.sat((T.lad - 1) / 3);
    G.ladMoving = Math.abs(T.lad - lad0) > 1e-4;
    if (!G.ladMoving && G.wasMoving && Math.abs(T.lad - G.moveFrom) > 0.15) A.clunk(false);
    if (G.ladMoving && !G.wasMoving) G.moveFrom = lad0;
    G.wasMoving = G.ladMoving;
    /* ジャッキなしではしごを上げると、車が前へ傾く → 安全装置で止まって、はしごが下りる */
    var tiltTg = 0;
    if (!jacksDown && T.lad > 0.05) {
      tiltTg = -0.09 * U.sat((T.lad - 0.05) / 0.38);
      if (T.lad > 0.43 && G.ladLock !== 'tilt' && ph === 'work') {
        G.ladLock = 'tilt'; G.ladT = 0; G.ladHold = false;
        A.warn();
        if (T.coneFall[3] === 0) T.coneFall[3] = 0.001;
        G.rec('tilt', 0, T.X(5), 3.5, T.ZT);
      }
    }
    G.tiltV += ((tiltTg - T.tilt) * 38 - G.tiltV * 3.2) * dt;
    T.tilt += G.tiltV * dt;
    if (G.ladLock === 'tilt' && jacksDown && T.lad < 0.05) { G.ladLock = null; G.rec('fix', 1, T.X(3), 1.5, T.ZT); }
    for (var i = 0; i < T.coneFall.length; i++) if (T.coneFall[i] > 0 && T.coneFall[i] < 1) T.coneFall[i] = Math.min(1, T.coneFall[i] + dt * 2.2);
    /* 油圧の湯気 */
    if (G.ladLock === 'smoke') {
      G.lockT += dt;
      T.smoke = U.approach(T.smoke, 1 - G.smokeFan / 3.2, 4, dt);
      if (G.lockT > 14) coolDown();
    } else T.smoke = U.approach(T.smoke, 0, 1.5, dt);
    /* ホース */
    T.hosePop = U.approach(T.hosePop, G.hoseOff ? 1 : 0, G.hoseOff ? 6 : 3, dt);
    if (!G.hoseOff && T.hosePop < 0.01) T.hosePop = 0;
    T.hose = U.approach(T.hose, G.valve && !G.hoseOff ? 1 : on ? 0.45 : 0.4, 0.9, dt);
    /* 隊員の傘・手ふり */
    G.umbT -= dt;
    T.umb = U.approach(T.umb, G.umbT > 0 ? 1 : 0, G.umbT > 0 ? 7 : 1.6, dt);
    T.wave = Math.max(0, T.wave - dt);
    /* 車がかわく・ピカピカはだんだん消える */
    G.washT -= dt;
    if (G.washT <= 0) T.wet = Math.max(0, T.wet - dt * 0.03);
    if (ph === 'work') T.shine = Math.max(0, T.shine - dt * 0.06);
    if (ph !== 'evening' && ph !== 'retract') T.flag = 0;
  }

  /* 水：圧・向き・おだんご・外れたホース */
  function water(dt, ph) {
    var sp = spraying();
    W.open = sp ? 1 : 0;
    W.power = U.approach(W.power, powAt(G.lvl), 2.2, dt);
    G.needle = U.approach(G.needle, G.valve ? G.lvl : 0, 6, dt);
    /* 赤（強すぎ）が続くと、ホースが外れる */
    if (sp && G.lvl >= 3.85) { G.redT += dt; if (G.redT > 2.6) popHose(); } else G.redT = Math.max(0, G.redT - dt);
    T.shake = U.approach(T.shake, sp ? U.sat((G.lvl - 3.3) * 1.5) : 0, 4, dt);
    W.leak = G.hoseOff && G.valve ? T.hoseEnd() : null;
    var nz = T.nozzle();
    if (sp) {
      if (G.firstSprayAt < 0) G.firstSprayAt = G.t;
      aim(dt, nz);
    } else if (ph === 'evening' || ph === 'retract' || (ph === 'work' && T.lad > 0.35)) {
      /* 止まると、ノズルは少し上を向いて休む */
      T.aimPitch = U.approach(T.aimPitch, 10 * D, 0.8, dt);
      T.aimYaw = U.approach(T.aimYaw, 0, 0.8, dt);
    } else if (ph === 'work') {
      T.aimPitch = U.approach(T.aimPitch, 12 * D, 1.2, dt);
      T.aimYaw = U.approach(T.aimYaw, 0, 1.2, dt);
    }
    if ((W.balls || 0) !== G.ballsHeard) { G.ballsHeard = W.balls || 0; A.thump(); }
    W.update(dt, W.pressure > 0 || W.open > 0 ? nz : null);
    /* 弱すぎて的に届かない */
    if (sp && G.aim && G.aimTgt >= 0 && G.aimHold > 0 && W.power < 0.8 && W.land.n > 0) {
      var tg = PR.targets[G.aimTgt];
      if (tg.st === 'up') {
        var dl = Math.hypot(W.land.x - nz.x, W.land.z - nz.z), dtg = Math.hypot(tg.x - nz.x, tg.z - nz.z);
        if (dl < dtg - 1.5) G.shortT += dt; else G.shortT = 0;
        if (G.shortT > 1.6) G.rec('short', 0, W.land.x, 0.4, W.land.z);
      }
    } else G.shortT = 0;
  }

  /* ねらい：さわったところへ。さわらないときはゆっくり左右に振る */
  function defaultTarget() {
    var td = G.t;
    var uR = cam.sx2u(V.W), uL = cam.sx2u(V.W * 0.5);
    var z = 18.5 + 2.2 * Math.sin(td * 0.21);
    var u = U.clamp(U.lerp(uL, uR, 0.55), 0.3, 0.86) + 0.08 * Math.sin(td * 0.33 + 1);
    return { kind: 'ground', x: cam.ex + u * z, z: z };
  }
  function turn(dt, yaw, pitch, rate) {
    var step = rate * D * dt;
    var dy = Math.atan2(Math.sin(yaw - T.aimYaw), Math.cos(yaw - T.aimYaw));
    T.aimYaw += U.clamp(dy, -step, step);
    if (T.aimYaw > Math.PI) T.aimYaw -= U.TAU; else if (T.aimYaw < -Math.PI) T.aimYaw += U.TAU;
    T.aimPitch += U.clamp(pitch - T.aimPitch, -step, step);
  }
  function aim(dt, nz) {
    /* はしごがしまってあるとき：放水銃はうしろ向き（車の上）→ 自分に水がかかる */
    if (T.lad < 0.35) { turn(dt, Math.PI, -24 * D, 120); return; }
    G.aimHold -= dt;
    var tg = G.aim && G.aimHold > 0 ? G.aim : defaultTarget(), a;
    if (tg.kind === 'truck') {
      var tx = T.X(1.0 + 8.2 * (0.5 + 0.5 * Math.sin(G.t * 0.9)));
      a = W.aimAt(nz, tx, T.ZT + T.WID * 0.5, 2.4);
    } else if (tg.kind === 'sky') {
      var zr = 30, gx = cam.ex + tg.u * zr;
      a = { yaw: Math.atan2(-(zr - nz.z), gx - nz.x), pitch: U.lerp(18, 48, U.sat((tg.v - 0.36) / 0.55)) * D };
    } else {
      /* 風で流されるぶんは、隊員が少しずらしてねらってくれる */
      var wr = (W.fog ? 0.1 : 0.065) * Math.hypot(tg.x - nz.x, tg.z - nz.z);
      a = W.aimAt(nz, tg.x - W.wind.x * wr, U.clamp(tg.z - W.wind.z * wr, 5, 56));
    }
    turn(dt, a.yaw, a.pitch, 32);
  }

  /* 音 */
  function sound(dt, ph) {
    var jackMove = Math.abs(T.beam - G.prevBeam) > 1e-4 || (T.jack > 0.01 && T.jack < 0.99 && Math.abs(T.jack - (G.prevJack || 0)) > 1e-4);
    G.prevBeam = T.beam; G.prevJack = T.jack;
    var hydOn = G.ladMoving || jackMove ? 1 : 0;
    var hp = G.ladMoving ? (T.lad < 1 ? Math.sin(Math.PI * U.sat(T.lad)) * 0.6 + 0.4 : 0.8) : 0.4;
    var on = ph !== 'idle' && ph !== 'end';
    A.update(dt, {
      engine: on ? 1 : 0.55, rpm: on && (G.valve || hydOn || ph !== 'retract') ? 1 : 0,
      hyd: hydOn, hydPitch: hp, buzz: jackMove ? 1 : 0, jet: W.flow * (1 + 0.3 * U.sat(G.lvl - 3)), rain: U.sat(W.hitRate / 260),
      day: 1 - SK.eve, eve: SK.eve * 1.2 * (1 - SK.night)
    });
  }

  /* 確認用 */
  G.debug = function () {
    return { phase: G.phase, dayT: +G.dayT.toFixed(1), lad: +T.lad.toFixed(2), jack: +T.jack.toFixed(2), valve: G.valve, lvl: +G.lvl.toFixed(2), pw: +W.power.toFixed(2), fog: W.fog,
      lock: G.ladLock, hose: G.hoseOff, tilt: +T.tilt.toFixed(3), dust: +T.dust.toFixed(2), wet: +T.wet.toFixed(2), bowAmt: +W.bowAmt.toFixed(2), sun: +G.sun.toFixed(1),
      got: G.day.got, ending: G.day.ending, props: PR.stats() };
  };
})(window);
