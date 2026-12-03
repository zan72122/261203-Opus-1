/* ロープウェイ — 進み方（場面・ゴンドラの動き・カメラ）と 遊びの分かれ道
   wait  : ふもとの駅。台車の荷物をゴンドラに積む（さわらずにいると 8秒で出発）
   up    : のぼり（赤いゴンドラにカメラが並んで飛ぶ。途中で青いゴンドラとすれちがう）
   back  : のぼりの途中で もどる（きいろのボタン／重すぎて止まった あと）→ ふもとへ
   stop  : 途中でとまる（あかのボタン）。長く止まると けしきモード
   scenic: けしきモード（止まった高さ・時刻で 見える物が変わる：紅葉の森／雲の中／虹の輪／夕日）
   safety: ゆらしすぎて 安全のために止まる（ゆれがおさまると また動く）
   stall : 重すぎて 急な坂で のぼれない（湯気）→ ふもとへもどって 積み直し
   arrive: 山頂駅に着く → できばえ（星）→ 荷物をおろす → 雲の上の景色
   view  : 景色。だんだん夕方に
   down  : 夕日にむかって ふもとへ下っていく
   dusk  : 雲海にしずみ、雲をぬけると たそがれのふもと（町の灯り）。駅へ帰る
   home  : ふもとの駅に着く → 朝にもどる（次の日：台車の荷物が入れかわる） */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, R = RW.rope, S = RW.sky, P = RW.cargo;
  var G = RW.game = {
    t: 0, phase: 'wait', pt: 0, k: 0,
    cabA: null, cabB: null,
    sA: 0, vA: 0, dir: 1,
    hint: 0, taps: 0, autoT: 8,
    cam: { x: 0, y: 0, z: 0, yaw: 0, zoom: 1, oyK: 0.4 },
    camV: null, fade: 0, events: [],
    /* 遊び */
    trip: 1, idle: 0, touched: false, fast: false, calm: false, brake: false,
    redHold: 0, SCENIC_HOLD: 1.0, strain: 0, restow: false, stalledBack: false,
    prev: null, scenic: null, camRet: null, phi0: 0, accK: 0.09,
    result: null, gradeT: -1, unloadT: -1, arrSpeed: 0, lastPush: -9, pushN: 0, safeT: 0,
    popT: {}
  };
  var TOWER_S = 0;
  var BRAKE = 15;

  function makeCab(z, col, seed) {
    var r = U.rng(seed), people = [];
    for (var j = 0; j < 9; j++) people.push({ u: -4.0 + j * 1.0 + r.range(-0.2, 0.2), w: r() < 0.5 ? -1.25 : 1.25, h: r.range(1.38, 1.66), s: r.range(0.8, 1.15), wave: 0, wt: r() * 10, jump: 0 });
    return { s: 0, z: z, col: col, phi: 0, dphi: 0, roll: 0, droll: 0, people: people, vis: 1, v: 0 };
  }

  G.init = function () {
    G.cabA = makeCab(-W.GAUGE, [200, 32, 38], 11);
    G.cabB = makeCab(W.GAUGE, [24, 78, 168], 12);
    /* 鉄塔の位置（道のり） */
    for (var s = 0; s < R.L; s += 1) if (R.xAt(s) >= W.TOWER.x) { TOWER_S = s; break; }
    G.TOWER_S = TOWER_S;
    G.reset();
  };
  G.reset = function () {
    G.phase = 'wait'; G.pt = 0; G.k = 0; G.sA = 0; G.vA = 0; G.dir = 1; G.hint = 0;
    G.trip = 1; G.idle = 0; G.touched = false; G.fast = false; G.calm = false; G.brake = false;
    G.redHold = 0; G.strain = 0; G.restow = false; G.stalledBack = false; G.prev = null; G.scenic = null; G.camRet = null;
    G.result = null; G.gradeT = -1; G.unloadT = -1;
    G.cabA.s = 0; G.cabB.s = R.L; G.cabA.phi = G.cabB.phi = 0; G.cabA.dphi = G.cabB.dphi = 0;
    P.newDay();
    P.save.days = (P.save.days || 0) + 1;
    setCam(G.cam, camWait(0), true);
    G.camV = null;
  };
  G.emit = function (name, a) {
    G.events.push({ n: name, a: a });
    if (name === 'sticker') G.sticker(a);
  };
  /* シール（見つけた結果）：保存して 画面にぽんと出す */
  G.sticker = function (id) {
    var first = P.award(id);
    if (first || !(G.popT[id] > G.t - 20)) { if (RW.hud) RW.hud.pop(id, first); G.events.push({ n: 'pop', a: first }); }
    G.popT[id] = G.t;
  };

  /* ---------- 速さ ---------- */
  var VMAX = 64, ACC = 6.5, DEC = 5.2, VTOWER = 30, VDOCK = 1.4;
  function targetV(s, L, vmax, fast) {
    var v = vmax, vtw = VTOWER * vmax / VMAX;
    var dT = Math.abs(s - TOWER_S);
    if (dT < 120) v = Math.min(v, vtw + (vmax - vtw) * U.sstep(30, 120, dT));
    var rem = L - s;
    /* いそいでいると 駅の手前で 止まりきれない（ドスン） */
    v = Math.min(v, Math.sqrt(2 * DEC * Math.max(0, rem - 3)) + (fast ? 13 : VDOCK));
    return v;
  }
  /* 進める：sA は のぼりで 0→L、くだりで L→0 */
  function move(dt) {
    var L = R.L, along = G.dir > 0 ? G.sA : L - G.sA;
    var fast = G.fast && (G.phase === 'up' || G.phase === 'down' || G.phase === 'dusk' || G.phase === 'back');
    /* 荷物の重さ（のぼるときだけ効く） */
    var mul = G.trip > 0 && G.dir > 0 ? P.speedMul() : 1;
    if (G.trip > 0 && G.dir > 0 && P.over()) mul = Math.max(mul, 0.7);
    if (G.phase === 'back' && G.trip > 0) mul = 1.0;
    var vmax = VMAX * mul * (fast ? 1.6 : 1);
    var vt = targetV(along, L, vmax, fast);
    /* くだりの鉄塔は反対側 */
    if (G.dir < 0) {
      var dT = Math.abs(G.sA - TOWER_S), vtw = VTOWER * vmax / VMAX;
      if (dT < 120) vt = Math.min(vt, vtw + (vmax - vtw) * U.sstep(30, 120, dT));
    }
    /* 重すぎ：鉄塔の手前の坂で だんだん のぼれなくなる（鉄塔をこえられない） */
    G.strain = 0;
    if (G.trip > 0 && G.dir > 0 && P.over() && !G.brake) {
      var steep = U.sstep(TOWER_S - 280, TOWER_S - 120, along);
      G.strain = steep;
      vt = Math.min(vt, vmax * (1 - steep));
    }
    if (G.brake) vt = 0;
    var v = G.vA, dmax = G.brake ? BRAKE : DEC * 1.6;
    var a = vt > v ? Math.min(ACC * (fast ? 1.5 : 1), (vt - v) / dt) : Math.max(-dmax, (vt - v) / dt);
    v += a * dt;
    if (v < 0) v = 0;
    G.vA = v;
    G.acc = a * G.dir;
    G.sA += v * dt * G.dir;
    var done = false;
    if (G.sA >= L) { G.sA = L; done = true; }
    if (G.sA <= 0) { G.sA = 0; done = true; }
    G.cabA.s = G.sA; G.cabB.s = L - G.sA;
    return done;
  }

  /* ゴンドラのゆれ（ふりこ）。赤いゴンドラは 荷物のかたよりで かたむき、押すと ゆれる */
  function swing(cab, accX, dt, isA) {
    var Lh = 6.2, gr = 9.8;
    var phi0 = isA ? G.phi0 : 0;
    var damp = 0.5 + (isA && G.calm ? 3.2 : 0) + (isA && G.phase === 'safety' ? 0.5 : 0);
    /* 時間をちぢめて走っているので、加速の効き目は実物ていどに弱める */
    var a = -(gr / Lh) * Math.sin(cab.phi - phi0) - (accX * G.accK / Lh) * Math.cos(cab.phi) - damp * cab.dphi;
    cab.dphi += a * dt; cab.phi += cab.dphi * dt;
    if (cab.phi > 0.27) { cab.phi = 0.27; cab.dphi = Math.min(0, cab.dphi) * 0.5; }
    if (cab.phi < -0.27) { cab.phi = -0.27; cab.dphi = Math.max(0, cab.dphi) * 0.5; }
    /* 横風のゆれ（ごく小さく） */
    var ra = -(gr / Lh) * cab.roll - 0.6 * cab.droll + 0.012 * Math.sin(G.t * 0.7 + cab.z) * (cab === G.cabA ? 1 : 0.8);
    cab.droll += ra * dt; cab.roll += cab.droll * dt;
  }
  var lastXA = 0, lastXB = 0;

  /* ---------- カメラの場所 ---------- */
  function setCam(c, t, snap) {
    c.x = t.x; c.y = t.y; c.z = t.z; c.yaw = t.yaw; c.zoom = t.zoom; c.oyK = t.oyK;
  }
  function camCopy() { var c = G.cam; return { x: c.x, y: c.y, z: c.z, yaw: c.yaw, zoom: c.zoom, oyK: c.oyK }; }
  function camRet(dur) { G.camRet = { from: camCopy(), t: 0, dur: dur || 3 }; }
  /* 駅でまっているとき：駅の南西の空から。駅・ゴンドラ・谷・鉄塔の丘が一度に見える */
  function camWait(tt) {
    /* 止めておく（止まっている間は細かく描き直されて くっきりする） */
    return { x: -60, y: 45, z: -75, yaw: 56 * U.DEG, zoom: 1.0, oyK: 0.40 };
  }
  /* のぼり：ゴンドラの左うしろ・少し上 */
  function camFollow(p, prog) {
    var dz = -58 - 14 * U.sstep(0.1, 0.5, prog);
    var dy = 16 + 20 * U.sstep(0.05, 0.4, prog) - 8 * U.sstep(0.8, 1, prog);
    return { x: p.x - 26 + 10 * U.sstep(0.7, 1, prog), y: p.y - 7 + dy, z: -W.GAUGE + dz, yaw: (14 - 6 * U.sstep(0.6, 1, prog)) * U.DEG, zoom: 1.0, oyK: 0.22 + 0.06 * U.sstep(0.85, 1, prog) };
  }
  /* 山頂駅の前の空から：北の雲海と山なみを見わたし、ゆっくり西（夕日の方）へ */
  function camView(tt) {
    var pan = U.easeInOut(U.sat(tt / 20));
    return { x: 1452 - 10 * pan, y: W.SUMMIT.y + 48, z: -96 + 20 * pan, yaw: (-6 - 52 * pan) * U.DEG, zoom: 1.0, oyK: 0.36 };
  }
  /* くだり：ゴンドラのうしろ上から、夕日にむかって下っていくのを追う。雲の上でとまって見送る */
  function camDown(p) {
    var x = Math.max(1105, Math.min(1446, p.x + 58));
    var y = Math.max(W.CLOUD_TOP + 78, Math.min(W.SUMMIT.y + 40, p.y + 24));
    return { x: x, y: y, z: -40, yaw: -74 * U.DEG, zoom: 1.0, oyK: 0.3 };
  }
  /* 帰り道（雲の下）：ゴンドラの右うしろから、ふもとの駅へ向かうのを追う */
  function camHome(p) {
    return { x: Math.max(66, p.x + 44), y: Math.max(34, p.y + 13), z: -66, yaw: -50 * U.DEG, zoom: 1.0, oyK: 0.38 };
  }
  /* のぼりの途中で もどる：前の方から ゴンドラが下がっていくのを見る */
  function camBack(p) {
    return { x: Math.max(70, p.x + 52), y: Math.max(40, p.y + 12), z: -70, yaw: -42 * U.DEG, zoom: 1.0, oyK: 0.34 };
  }
  function camFor(ph) {
    var p = R.pose(G.cabA.s);
    if (ph === 'up') return camFollow(p, G.sA / R.L);
    if (ph === 'back') return camBack(p);
    if (ph === 'down') return camDown(p);
    if (ph === 'dusk') return camHome(p);
    return camWait(0);
  }
  /* けしきモード：止まった場所で 見えるものが ちがう */
  function camScenic(sc) {
    var p = R.pose(G.cabA.s), cx = p.x, cy = p.y - 6, cz = G.cabA.z, f = V.baseF(), Hh = V.H;
    var t = sc.t, sun = S.sun, hl = Math.hypot(sun[0], sun[2]);
    var yaw, Rr, h, oyK;
    if (sc.zone === 'glory') {
      /* 太陽を背に、雲海にうつる影と虹の輪を見下ろす */
      yaw = Math.atan2(-sun[0] / hl, -sun[2] / hl) - 0.3 + 0.05 * Math.sin(t * 0.3);
      Rr = 34; h = 22;
      var dep = Math.atan2(sun[1], hl);
      oyK = 0.56 - f * Math.tan(dep) / Hh;
    } else if (sc.zone === 'sunset') {
      yaw = Math.atan2(sun[0] / hl, sun[2] / hl) - 0.25 + 0.04 * t / 16;
      Rr = 34; h = 4; oyK = 0.5 - h * f / (Rr * Hh);
    } else if (sc.zone === 'fog') {
      yaw = sc.th0 + t * 0.05; Rr = 22; h = 3; oyK = 0.45 - h * f / (Rr * Hh);
    } else {
      yaw = sc.th0 + t * 0.06; Rr = 46; h = 10; oyK = 0.42 - h * f / (Rr * Hh);
    }
    var x = cx - Math.sin(yaw) * Rr, z = cz - Math.cos(yaw) * Rr, y = cy + h;
    if (W.hAny) y = Math.max(y, W.hAny(x, z) + 14);
    return { x: x, y: y, z: z, yaw: yaw, zoom: 1.0, oyK: oyK };
  }
  function blendCam(a, b, t) {
    return { x: U.lerp(a.x, b.x, t), y: U.lerp(a.y, b.y, t), z: U.lerp(a.z, b.z, t), yaw: U.lerp(a.yaw, b.yaw, t), zoom: U.lerp(a.zoom, b.zoom, t), oyK: U.lerp(a.oyK, b.oyK, t) };
  }

  /* ---------- 入力（HUD から） ---------- */
  G.touch = function () { G.idle = 0; G.touched = true; };
  G.moving = function () { return G.phase === 'up' || G.phase === 'down' || G.phase === 'dusk' || G.phase === 'back'; };
  G.canStop = function () { return G.sA > 50 && G.sA < R.L - 50; };
  /* 景色をさわった（HUD の外） */
  G.tap = function (x, y) {
    G.taps++;
    /* 駅：景色をさわっても出発しない（荷物が ぴょんと はねて さそう）。さわらずにいると 8秒で出発 */
    if (G.phase === 'wait') { waveA(); G.emit('wave'); G.invite = G.t; return; }
    G.touch();
    if (G.phase === 'view' && G.pt > 6) { G.k = Math.max(G.k, 0.7); depart(-1); return; }
    /* それ以外：乗っている人が手をふる */
    waveA();
    G.emit('wave');
  };
  function waveA() {
    var cab = G.cabA;
    for (var i = 0; i < cab.people.length; i++) { var p = cab.people[i]; p.wave = 1; p.wt = 0; }
    if (RW.hud) RW.hud.wavePeople();
  }
  /* みどり：すすむ */
  G.go = function () {
    switch (G.phase) {
      case 'wait': if (G.t > 0.6) depart(1); break;
      case 'stop':
        /* もどる途中（向きをかえて止まっている所）なら、もどるのをやめて のぼる */
        if (G.prev && G.prev.auto) { if (G.prev.phase === 'back') G.prev = { phase: 'up', pt: 99, dir: 1, auto: true }; }
        else G.resume();
        break;
      case 'scenic': G.resume(); break;
      case 'back': turnTo('up', 1); break;
      case 'arrive': if (G.pt > 3) { G.k = Math.max(G.k, 0.7); depart(-1); } break;
      case 'view': G.k = Math.max(G.k, 0.7); depart(-1); break;
    }
  };
  G.fastOn = function () { if (G.moving()) { if (!G.fast) G.emit('whoosh'); G.fast = true; } };
  G.fastOff = function () { G.fast = false; };
  /* あか：とまる。長くおすと けしきモード */
  G.stopReq = function () {
    if (G.moving() && G.canStop()) enterStop(false);
  };
  G.redHeld = function (t) {
    G.redHold = t;
    if (t >= G.SCENIC_HOLD && (G.phase === 'stop' || (G.moving() && G.canStop()))) enterScenic();
  };
  G.redUp = function () { G.redHold = 0; };
  /* きいろ：もどる（のぼりの途中だけ） */
  G.reverse = function () {
    if (G.trip > 0 && G.canStop() && (G.phase === 'up' || (G.phase === 'stop' && G.prev && G.prev.phase === 'up'))) turnTo('back', -1);
  };
  /* ゴンドラを押す：左をさわると右へ。ゆれに合わせると大きく。連打すると 荷物が ぽんぽん はねる */
  G.push = function (dir) {
    var dtp = G.t - G.lastPush; G.lastPush = G.t;
    if (!dir) dir = Math.random() < 0.5 ? -1 : 1;
    var cab = G.cabA, imp = 0.06;
    if (cab.dphi * dir > 0.02) imp *= 1.7;
    if (G.phase === 'wait' || G.phase === 'arrive' || G.phase === 'view' || G.phase === 'home') imp *= 0.55;
    cab.dphi += imp * dir;
    if (dtp < 0.33) { G.pushN++; P.jiggle(0.8 + Math.min(1.2, G.pushN * 0.12)); }
    else G.pushN = 0;
    G.emit('push', dir);
  };
  G.calmOn = function () { if (!G.calm) G.emit('calm'); G.calm = true; };
  G.calmOff = function () { G.calm = false; };
  /* 青いゴンドラにあいさつ。すれちがう時なら ハイタッチ */
  G.greet = function () {
    var cb = G.cabB;
    for (var i = 0; i < cb.people.length; i++) { cb.people[i].wave = 1; cb.people[i].wt = 0; }
    waveA();
    var near = Math.abs(G.sA - (R.L - G.sA)) < 150;
    if (near && G.trip !== 0) {
      G.emit('sparkle');
      G.emit('sticker', 'pass');
      var a = R.pose(G.cabA.s), b = R.pose(G.cabB.s), o1 = {}, o2 = {};
      if (RW.hud && V.proj(a.x, a.y - 6, G.cabA.z, o1) && V.proj(b.x, b.y - 6, G.cabB.z, o2)) RW.hud.burst((o1.x + o2.x) / 2, (o1.y + o2.y) / 2, 18, [[255, 220, 80], [255, 255, 255], [120, 200, 255]], 260);
    } else G.emit('wave');
  };
  /* 荷物を積んだ・おろした あと */
  G.afterCargo = function () {
    if (G.restow && !P.over()) {
      G.restow = false;
      G.emit('light');
      G.emit('sticker', 'stall');
      if (RW.hud) { var p = RW.hud.cabPoint(0, 0.5); RW.hud.burst(p.x, p.y, 14, [[255, 220, 80], [255, 255, 255]], 200); }
    }
  };

  function depart(dir) {
    G.phase = dir > 0 ? 'up' : 'down'; G.pt = 0; G.dir = dir; G.vA = 0; G.trip = dir;
    G.brake = false; G.prev = null; G.scenic = null;
    G.camFrom = camCopy();
    if (dir > 0) { P.resetStats(); G.stalledBack = false; }
    G.emit('bell');
    G.emit('depart', dir);
  }
  /* 止まって 向きをかえる（もどる・また のぼる） */
  function turnTo(ph, dir) {
    enterStop(true);
    G.prev = { phase: ph, pt: 99, dir: dir, auto: true };
    G.emit(dir < 0 ? 'reverse' : 'bell');
  }
  function enterStop(auto) {
    if (G.phase !== 'stop') G.prev = { phase: G.phase, pt: G.pt, dir: G.dir, auto: auto };
    G.phase = 'stop'; G.pt = 0; G.brake = true; G.accK = 0.13;
    camRet(1.6);
    if (!auto) G.emit('brake');
  }
  function enterScenic() {
    if (G.phase !== 'stop') { G.prev = { phase: G.phase, pt: G.pt, dir: G.dir }; }
    G.prev.auto = false;
    var y = R.pose(G.cabA.s).y - 6, zone;
    if (y > W.CLOUD_TOP + 5) zone = G.k < 0.75 ? 'glory' : 'sunset';
    else if (y > W.CLOUD_BASE - 15) zone = 'fog';
    else zone = G.k < 1.05 ? 'leaves' : 'sunset';
    G.phase = 'scenic'; G.pt = 0; G.brake = true; G.redHold = 0;
    G.scenic = { zone: zone, t: 0, th0: G.cam.yaw, from: camCopy() };
    G.emit('scenic', zone);
    G.emit('sticker', zone);
  }
  function enterSafety() {
    G.prev = { phase: G.phase, pt: G.pt, dir: G.dir };
    G.phase = 'safety'; G.pt = 0; G.brake = true; G.safeT = 0;
    if (P.stats) P.stats.safety++;
    camRet(1.6);
    G.emit('ding');
    G.emit('sticker', 'safety');
  }
  G.resume = function () {
    if (!G.prev) return;
    G.phase = G.prev.phase; G.pt = G.prev.pt; G.dir = G.prev.dir;
    G.brake = false; G.accK = 0.09; G.scenic = null; G.prev = null;
    camRet(G.phase === 'up' || G.phase === 'back' ? 3 : 2.5);
    G.emit('bell');
  };

  /* ---------- 山頂：できばえ ---------- */
  function doGrade() {
    var res = P.grade(G.arrSpeed);
    G.result = res;
    var H = RW.hud;
    if (H) H.showStars(res.stars);
    G.emit('sticker', res.kind);
    G.emit(res.stars === 3 ? 'fanfare' : res.stars === 2 ? 'jingle' : 'pom');
    if (P.has('cat')) G.emit('sticker', 'cat');
    var bl = P.has('balloon');
    if (bl) {
      P.cab.splice(P.cab.indexOf(bl), 1);
      if (H) H.releaseBalloons();
      G.emit('sticker', 'balloon');
    }
    if (H) { H.cheer(res.stars); if (res.stars === 3) H.confetti(70); }
    P.save.stars = (P.save.stars || 0) + res.stars;
    P.writeSave();
    G.unloadT = 1.6;
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.pt += dt; G.idle += dt;
    var cam = G.cam, tgt;
    var pA = R.pose(G.cabA.s);
    switch (G.phase) {
      case 'wait':
        G.hint = 0;
        tgt = camWait(G.pt);
        /* さわらずにいると出発（積んでいる時は 長めに待つ。重すぎる間は出ない） */
        if (!G.touched && G.pt > G.autoT) depart(1);
        else if (G.touched && G.idle > 15 && !P.over()) depart(1);
        break;
      case 'up': {
        var doneU = move(dt);
        var prog = G.sA / R.L;
        var f = camFollow(R.pose(G.cabA.s), prog);
        var bl = U.smooth(G.pt / 7);
        tgt = blendCam(G.camFrom, f, bl);
        if (doneU) {
          G.arrSpeed = G.vA;
          G.phase = 'arrive'; G.pt = 0; G.emit('arrive'); G.camFrom = { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, zoom: cam.zoom, oyK: cam.oyK };
          G.gradeT = 1.4; G.fast = false;
          if (G.arrSpeed > 9) { G.cabA.dphi += 0.22; P.jiggle(1.6); G.emit('thud'); }
          G.vA = 0;
        } else if (G.strain > 0.8 && G.vA < 1.2) {
          /* 重すぎて とまった */
          G.phase = 'stall'; G.pt = 0; G.restow = true; G.emit('stall');
          camRet(1.5);
        }
        G.hint = 0;
        break;
      }
      case 'back': {
        var doneB = move(dt);
        tgt = camBack(R.pose(G.cabA.s));
        if (doneB) {
          G.phase = 'wait'; G.pt = 0; G.dir = 1; G.trip = 1; G.vA = 0; G.idle = 0; G.touched = true;
          G.emit('arrive');
          if (!G.stalledBack) G.emit('sticker', 'reverse');
          G.stalledBack = false;
          camRet(3);
        }
        break;
      }
      case 'stop': {
        move(dt);
        tgt = camFor(G.prev ? G.prev.phase : 'up');
        if (G.prev && G.prev.auto && G.vA < 0.3) { G.dir = G.prev.dir; G.resume(); }
        else if (G.vA < 0.3 && G.pt > 5.5) enterScenic();   /* 長く止まると けしきモード */
        stopDusk(dt);
        break;
      }
      case 'scenic': {
        move(dt);
        G.scenic.t += dt;
        var sc = camScenic(G.scenic);
        tgt = blendCam(G.scenic.from, sc, U.easeInOut(U.sat(G.scenic.t / 3.5)));
        if (G.scenic.t > 17) G.resume();
        stopDusk(dt);
        break;
      }
      case 'safety': {
        move(dt);
        tgt = camFor(G.prev ? G.prev.phase : 'up');
        if (G.vA < 0.3 && Math.abs(G.cabA.phi - G.phi0) < 0.05 && Math.abs(G.cabA.dphi) < 0.06) G.safeT += dt; else G.safeT = 0;
        if (G.safeT > 1.2) { G.emit('ding2'); G.resume(); }
        stopDusk(dt);
        break;
      }
      case 'stall': {
        G.brake = true; move(dt);
        tgt = camFollow(R.pose(G.cabA.s), G.sA / R.L);
        if (G.pt > 3.2) {
          G.brake = false; G.phase = 'back'; G.pt = 0; G.dir = -1; G.vA = 0; G.stalledBack = true;
          camRet(4);
          G.emit('rollback');
        }
        break;
      }
      case 'arrive':
        tgt = blendCam(G.camFrom, camView(0), U.easeInOut(G.pt / 5));
        if (G.gradeT > 0) { G.gradeT -= dt; if (G.gradeT <= 0) doGrade(); }
        if (G.pt > 5) { G.phase = 'view'; G.pt = 0; }
        break;
      case 'view':
        tgt = camView(G.pt);
        /* だんだん夕方に */
        G.k = Math.min(0.84, G.k + dt / 28);
        if (G.pt > 24) depart(-1);
        G.hint = U.sstep(8, 10, G.pt) * 0.6;
        break;
      case 'down': {
        move(dt);
        /* 夕日が沈んでいく（雲に入るころに沈む） */
        G.k = Math.min(1.34, G.k + dt / 36);
        var cd = camDown(R.pose(G.cabA.s));
        tgt = G.pt < 6 ? blendCam(G.camFrom, cd, U.easeInOut(G.pt / 6)) : cd;
        /* 雲に入って見えなくなったら、たそがれへ */
        if (R.pose(G.cabA.s).y < W.CLOUD_TOP - 60) { G.phase = 'dusk'; G.pt = 0; G.camFrom = tgt; }
        G.hint = 0;
        break;
      }
      case 'dusk': {
        var doneD = move(dt);
        G.k = Math.min(1.5, G.k + dt / 40);
        /* カメラも雲の中へ。ぬけるとふもと */
        tgt = blendCam(G.camFrom, camHome(R.pose(G.cabA.s)), U.easeInOut(U.sat(G.pt / 6)));
        if (doneD) { G.phase = 'home'; G.pt = 0; G.emit('arrive'); G.camFrom = tgt; G.fast = false; }
        break;
      }
      case 'home':
        tgt = G.camFrom;
        G.k = Math.min(1.55, G.k + dt / 40);
        if (G.pt > 1.5 && G.pt < 1.6) { var cb2 = G.cabA; for (var q = 0; q < cb2.people.length; q++) { cb2.people[q].wave = 1; cb2.people[q].wt = 0; } }
        if (G.pt > 5) G.fade = Math.min(1, (G.pt - 5) / 2.5);
        if (G.pt > 8) { G.reset(); G.t = 0; }
        break;
    }
    /* 山頂で 荷物をおろす（ひとつずつ ぴょんと） */
    if (G.unloadT > 0) {
      G.unloadT -= dt;
      if (G.unloadT <= 0) {
        if (P.loose.length) { P.loose.length = 0; }
        if (P.cab.length) {
          var it = P.cab.shift();
          if (RW.hud) { var pp = RW.hud.cabPoint(it.x, 0.2); RW.hud.burst(pp.x, pp.y, 5, [[255, 220, 80]], 120); }
          G.emit('unload', it.type);
          G.unloadT = 0.45;
        } else G.unloadT = -1;
      }
    }
    /* 朝の明るくなる途中で出発しても、暗いまま残らないように */
    if (G.phase !== 'home' && G.fade > 0) G.fade = Math.max(0, G.fade - dt / 1.5);
    /* カメラを 前の場所から なめらかに */
    if (G.camRet) {
      G.camRet.t += dt;
      tgt = blendCam(G.camRet.from, tgt, U.easeInOut(U.sat(G.camRet.t / G.camRet.dur)));
      if (G.camRet.t >= G.camRet.dur) G.camRet = null;
    }
    if (G.camOverride) tgt = G.camOverride;   /* 確かめ用 */
    setCam(cam, tgt);
    /* 安全のための停止（ゆらしすぎ） */
    if (G.moving() && G.canStop() && Math.abs(G.cabA.phi) > 0.2) enterSafety();
    /* ゆれ */
    G.phi0 = -0.14 * P.balance();
    var xA = R.xAt(G.cabA.s), xB = R.xAt(G.cabB.s);
    var vxA = (xA - lastXA) / Math.max(dt, 1e-3), vxB = (xB - lastXB) / Math.max(dt, 1e-3);
    var axA = (vxA - (G.vxA || 0)) / Math.max(dt, 1e-3), axB = (vxB - (G.vxB || 0)) / Math.max(dt, 1e-3);
    G.vxA = vxA; G.vxB = vxB;
    /* 鉄塔をこえる瞬間に少しゆれる（いそいでいると大きく） */
    var tk = 1 + Math.max(0, G.vA - 32) / 28;
    if ((lastXA - W.TOWER.x) * (xA - W.TOWER.x) < 0) { G.cabA.dphi += 0.05 * tk * Math.sign(vxA); G.emit('tower', 'A'); if (tk > 1.3) P.jiggle(0.9); }
    if ((lastXB - W.TOWER.x) * (xB - W.TOWER.x) < 0) { G.cabB.dphi += 0.05 * Math.sign(vxB); G.emit('tower', 'B'); }
    lastXA = xA; lastXB = xB;
    swing(G.cabA, U.clamp(axA, -8, 8), dt, true);
    swing(G.cabB, U.clamp(axB, -8, 8), dt, false);
    /* 荷物（床のかたむき） */
    P.step(dt, G.cabA.phi * P.PG, P.PEOPLE, G.moving());
    /* 手をふる */
    [G.cabA, G.cabB].forEach(function (cb) {
      for (var i = 0; i < cb.people.length; i++) { var p = cb.people[i]; if (p.wave > 0) { p.wt += dt; p.wave = Math.max(0, p.wave - dt / 3.5); } }
    });
    S.set(G.k);
  };
  /* くだりの途中で止まっている間も 日はしずむ */
  function stopDusk(dt) {
    if (!G.prev) return;
    if (G.prev.phase === 'down') G.k = Math.min(1.34, G.k + dt / 36);
    else if (G.prev.phase === 'dusk') G.k = Math.min(1.5, G.k + dt / 40);
  }
})(window);
