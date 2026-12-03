/* 製氷 — 進み方とさわったときの反応
 * はじめ → 冷やす・凍る → はがす・持ち上げる → できた物 → 運び出す → わくをおろす → 水を入れる → また はじめ
 * さわる所・回数・はやさ・順番で、できる物が変わる（透明・白い・色・色の輪・アヒル・花・ボール・うすい板・からっぽ・
 * おけ・シャーベット・水浸し・雪・かき氷・霜で止まる・スケートリンク・ひび・こなごな）。
 */
(function (g) {
  'use strict';
  var SEI = g.SEI, U = SEI.U, Wd = SEI.world;
  var G = SEI.game = {};
  var B = Wd.block, BOT = Wd.BOT, LV = Wd.LV, RIM = Wd.RIM, AREA = Wd.area;
  var AUTO_START = 6.5;      /* さわらなくても、この秒で冷やしはじめる */
  var BASE_TIME = 27;        /* さわらないときの凍る時間（秒） */
  var NB = 24;               /* 凍る前線の色を記録するます */
  /* 色水：赤・黄・青（混ぜると絵の具のように、かけ算で混ざる） */
  var DYES = G.DYES = [[0.93, 0.16, 0.22], [1.0, 0.82, 0.1], [0.12, 0.42, 0.96]];
  /* 発見の棚にならぶ結果の種類（順番は棚の並び） */
  G.KINDS = ['clear', 'cloudy', 'color', 'mix', 'rings', 'duck', 'flower', 'ball', 'snow', 'kakigori',
    'thin', 'shatter', 'crack', 'tub', 'empty', 'slush', 'flood', 'rink', 'frost'];
  var rnd = U.rng(4242);

  /* ---------- 保存 ---------- */
  var KEY = 'f50-seihyo-v2';
  function load() {
    try { var s = JSON.parse(g.localStorage.getItem(KEY) || 'null'); if (s && s.found) return s; } catch (e) {}
    return { found: {}, rounds: 0 };
  }
  function save() {
    try { g.localStorage.setItem(KEY, JSON.stringify({ found: G.found, rounds: G.rounds })); } catch (e) {}
  }

  function emit(type, x, y, o) { var e = o || {}; e.type = type; e.x = x; e.y = y; e.t = G.t; G.ev.push(e); return e; }
  G.emit = emit;

  /* ---------- はじめ ---------- */
  G.init = function () {
    var sv = SEI.param('fresh', '') ? { found: {}, rounds: 0 } : load();
    G.found = sv.found; G.rounds = sv.rounds || 0;
    G.t = 0; G.phase = 'idle'; G.pt = 0;        /* pt：いまの段階に入ってからの秒 */
    G.cold = 0.12;           /* 冷気の強さ（霧の濃さ・ファン） */
    G.fan = 1.2; G.fanAng = 0;
    G.frost = 0;             /* 型の外側の霜 */
    G.boost = 0;
    G.tube = 0;              /* 泡立て管を引き上げた割合 */
    G.lift = 0; G.liftY = 0; G.steam = 0;
    G.reveal = 0; G.clear = 0; G.sun = 0.32;
    G.taps = 0; G.lastTap = -9; G.lastTouch = 0;
    G.ev = []; G.rings = []; G.turnAt = -1;
    G.holds = {};
    /* 冷凍機 */
    G.frostC = 0; G.running = true; G.stalls = 0;
    /* 床：型のまわりの水たまり（main）と、排水コックの前の水たまり（front） */
    G.pud = { main: { area: 0, frozen: 0 }, front: { area: 0, frozen: 0 } };
    G.snowOn = false; G.snowT = 0; G.snowFloor = 0;
    /* おもちゃ */
    G.items = [mkItem('duck'), mkItem('flower'), mkItem('ball')];
    G.stamps = [];           /* 棚へとぶスタンプ（見た目） */
    G.round = 0; G.spillT = 0;
    newRound(true);
  };
  function mkItem(kind) { return { kind: kind, st: 'basket', x: 0, y: 0, z: 0, hop: null, taps: 0, wob: 0, spin: 0, bob: rnd() * 9 }; }

  function newRound(first) {
    G.round++;
    G.level = first ? LV : BOT;
    G.iceTop = G.level;
    B.y1 = G.level;
    G.P = 0; G.pSum = 0; G.bSum = 0; G.cloud = 0; G.stirs = [];
    G.dyeAmt = [0, 0, 0]; G.wcol = [1, 1, 1]; G.wconc = 0; G.blobs = [];
    G.bins = []; for (var i = 0; i < NB; i++) G.bins.push(null);
    G.binDone = 0; G.hollowT = 0; G.kakigori = false; G.snowStamped = false; G.dentItem = null;
    G.stains = []; G.snowIn = 0; G.snowCap = 0;
    G.hollowP = 0; G.tubWater = false;
    G.mode = 'block'; G.result = null; G.grade = 0;
    G.cracks = []; G.blockTaps = []; G.shattered = false; G.thinTaps = 0;
    G.slush = []; G.dent = 0;
    G.autoAt = AUTO_START; G.away = 0;
    G.stalledThisRound = false; G.overflowed = 0; G.pourOnIce = 0;
    G.tube = 0; G.reveal = 0; G.clear = 0; G.turnAt = -1; G.steam = 0;
    G.flow = 0; G.flowMin = 0; G.drainFlow = 0; G.drainMin = 0;
    G.fillAuto = !first;
  }

  /* ---------- 色水 ---------- */
  function waterVol() { return Math.max(0.02, (G.level - BOT)) * AREA; }
  function recolor() {
    var tot = G.dyeAmt[0] + G.dyeAmt[1] + G.dyeAmt[2];
    if (tot <= 1e-6) { G.wconc = 0; return; }
    var c = [0, 0, 0];
    for (var k = 0; k < 3; k++) {
      var w = G.dyeAmt[k] / tot;
      for (var j = 0; j < 3; j++) c[j] += w * Math.log(Math.max(0.03, DYES[k][j]));
    }
    var col = [Math.exp(c[0]), Math.exp(c[1]), Math.exp(c[2])];
    /* 混ぜると暗くなりすぎるので、明るさを少しもどす */
    var mx = Math.max(col[0], col[1], col[2]), lift = 0.55 + 0.45 * mx;
    G.wcol = [col[0] / mx * lift, col[1] / mx * lift, col[2] / mx * lift];
    G.wconc = 1 - Math.exp(-tot / (waterVol() * 8.2));
  }
  G.dyeKinds = function () { var n = 0; for (var k = 0; k < 3; k++) if (G.dyeAmt[k] > 0.01) n++; return n; };
  function addDye(k, amt, x, z) {
    G.dyeAmt[k] += amt;
    recolor();
    G.blobs.push({ x: x, z: z, k: k, t: 0 });
    if (G.blobs.length > 10) G.blobs.shift();
  }

  /* ---------- 水位 ---------- */
  function openAt(x, z, P) {
    /* 開いている水面（凍っていない所）の中か */
    var sh = SEI.mold.openShape(P, 0);
    if (sh.hx < 0.003 || sh.hz < 0.003 || P >= 0.999) return false;
    var a = Math.pow(Math.abs(x) / sh.hx, sh.n) + Math.pow(Math.abs(z) / sh.hz, sh.n);
    return a < 0.92;
  }
  G.openAt = openAt;
  function addPuddle(which, area) {
    var p = G.pud[which];
    p.area = Math.min(which === 'main' ? 7 : 4, p.area + area);
    if (p.frozen > 0.2) p.frozen = Math.max(0, p.frozen - area * 0.2);
  }
  /* 水を足す（m）。ふちをこえたら床へ */
  function addWater(dl) {
    var lock = G.P >= 0.25 || G.phase !== 'idle' && G.phase !== 'freeze' && G.phase !== 'fill';
    if (G.hollowP > 0 && (G.phase === 'freeze' || G.phase === 'frozen')) {
      /* 空っぽのまんなかに水をもどした：また凍りはじめる */
      G.hollowP = 0; G.tubWater = false; G.hollowT = 0;
      if (G.phase === 'frozen') { G.phase = 'freeze'; G.pt = 0; }
      return;
    }
    if (G.phase === 'after' && G.mode === 'tub') {
      if (!G.tubWater) { G.tubWater = true; emit('tubFill'); return; }
    }
    if (lock) {
      /* 凍った上に注いだ水は、上を流れてあふれる */
      G.pourOnIce += dl;
      G.spillT = Math.max(G.spillT, 0.8);
      addPuddle('main', dl * AREA * 26);
      G.overflowed += dl;
      return;
    }
    var vol0 = waterVol();
    G.level += dl;
    if (G.level > RIM - 0.008) {
      var ex = G.level - (RIM - 0.008);
      G.level = RIM - 0.008;
      addPuddle('main', ex * AREA * 26);
      G.spillT = Math.max(G.spillT, 0.9);
      if (G.overflowed <= 0) emit('overflow');
      G.overflowed += ex;
    }
    /* 水が増えると色はうすまる */
    if (G.wconc > 0) recolor();
    void vol0;
  }
  function removeWater(dl) {
    if (G.level <= BOT + 0.0005) return 0;
    var vol0 = waterVol();
    var d = Math.min(dl, G.level - BOT);
    G.level -= d;
    var vol1 = waterVol();
    for (var k = 0; k < 3; k++) G.dyeAmt[k] *= vol1 / vol0;
    recolor();
    addPuddle('front', d * AREA * 22);
    return d;
  }

  /* ---------- 結果のスタンプ ---------- */
  function stamp(kind, grade) {
    grade = grade || 1;
    var old = G.found[kind] || 0, isNew = !old;
    if (grade > old) { G.found[kind] = grade; save(); }
    G.stamps.push({ kind: kind, grade: grade, isNew: isNew, t: 0 });
    emit('stamp', 0, 0, { kind: kind, grade: grade, isNew: isNew });
  }
  G.stamp = stamp;

  /* ---------- 冷やしはじめる ---------- */
  function startFreeze() {
    G.phase = 'freeze'; G.pt = 0;
    G.cold = Math.max(G.cold, 0.75);
    G.iceTop = G.level;
    emit('start');
  }

  /* ---------- わくを持ち上げる（ボタン・自動） ---------- */
  function decideMode() {
    var P = G.P;
    if (G.level < BOT + 0.035 && G.pourOnIce < 0.01) return 'empty';
    if (G.hollowP > 0) return 'tub';
    if (P >= 0.999) return G.iceTop < 0.2 ? 'thin' : 'block';
    if (P < 0.06) return 'dump';
    if (P < 0.3) return 'slush';
    return 'tub';
  }
  function beginLift(manual) {
    var m = decideMode();
    G.mode = m;
    if (m === 'tub' && G.hollowP <= 0) { G.hollowP = G.P; G.tubWater = true; }
    /* 凍った分の色を、最後まで記録 */
    fillBins(m === 'tub' ? G.hollowP : 1);
    if (m === 'block' || m === 'thin' || m === 'tub' || m === 'empty') {
      if (G.phase === 'freeze') { G.P = Math.max(G.P, m === 'tub' ? G.P : 1); }
      G.phase = 'release'; G.pt = 0; emit('release');
    } else {
      G.phase = 'lift'; G.pt = 0; emit('lift');
      emit('gush', 0, 0, { big: m === 'dump' });
      var vol = (G.level - BOT) * AREA;
      addPuddle('main', vol * 9 + 0.8);
      if (m === 'slush') makeSlush();
      G.level = BOT;
      /* 中のおもちゃは外へ */
      for (var i = 0; i < G.items.length; i++) { var it = G.items[i]; if (it.st === 'water' || it.st === 'ice' || it.st === 'top') { if (it.kind !== 'ball') goHome(it, true); } }
    }
    if (manual) emit('button');
  }
  function makeSlush() {
    G.slush.length = 0;
    for (var i = 0; i < 9; i++) {
      var a = rnd() * U.TAU, d = Math.sqrt(rnd());
      G.slush.push({ x: Math.cos(a) * d * 0.5, z: Math.sin(a) * d * 0.3, r: 0.11 + rnd() * 0.08, h: 0.5 + rnd() * 0.5, col: G.wconc > 0.05 ? G.wcol.slice() : null, cc: G.wconc });
    }
  }
  function fillBins(upto) {
    var n = Math.min(NB, Math.ceil(upto * NB - 1e-6));
    for (var i = G.binDone; i < n; i++) G.bins[i] = G.wconc > 0.04 ? { c: G.wcol.slice(), a: G.wconc } : null;
    G.binDone = Math.max(G.binDone, n);
  }

  /* ---------- 結果を決める（氷が見えたとき） ---------- */
  function finishRound() {
    var m = G.mode, kinds = [];
    G.rounds++;
    var avgB = G.pSum > 0 ? G.bSum / G.pSum : 0;
    G.cloud = U.sat(G.cloud + U.sat((avgB - 1.05) / 1.0) + G.snowIn * 0.8);
    var grade = 2;
    if (m === 'block' || m === 'thin' || m === 'tub') {
      var lvOk = G.iceTop > 0.52 && G.iceTop < 0.665;
      if (G.cloud < 0.18 && avgB > 0.25 && lvOk && !G.stalledThisRound && G.overflowed <= 0) grade = 3;
      else if (G.cloud > 0.55 || m === 'thin') grade = 1;
      if (G.wconc > 0.93) grade = Math.max(1, grade - 1);
      /* 色 */
      var cols = [], i;
      for (i = 0; i < NB; i++) if (G.bins[i]) cols.push(G.bins[i].c);
      var distinct = 0, last = null, anyColor = cols.length > 0;
      for (i = 0; i < NB; i++) {
        var b = G.bins[i], c = b ? b.c : null;
        if (!last && c || last && !c || last && c && Math.abs(last[0] - c[0]) + Math.abs(last[1] - c[1]) + Math.abs(last[2] - c[2]) > 0.3) distinct++;
        last = c;
      }
      if (anyColor && distinct >= 2) kinds.push('rings');
      else if (anyColor) kinds.push(G.dyeKinds() >= 2 ? 'mix' : 'color');
      if (G.snowIn > 0.25) kinds.push('snow');
      else if (G.cloud > 0.55) kinds.push('cloudy');
      for (i = 0; i < G.items.length; i++) { var it = G.items[i]; if (it.st === 'ice' || it.st === 'top') kinds.push(it.kind); }
      if (m === 'thin') kinds.push('thin');
      if (m === 'tub') kinds.push('tub');
      if (!kinds.length) kinds.push('clear');
    } else if (m === 'empty') { kinds.push('empty'); grade = 1; }
    else if (m === 'slush') { kinds.push('slush'); grade = 1; }
    else if (m === 'dump') { kinds.push('flood'); grade = 1; }
    G.grade = grade; G.result = kinds;
    for (var k = 0; k < kinds.length; k++) stamp(kinds[k], grade);
    emit('grade', 0, 0, { grade: grade, mode: m });
    save();
  }

  /* ---------- おもちゃ ---------- */
  function hop(it, to, dur, h, then) {
    it.hop = { fx: it.x, fy: it.y, fz: it.z, tx: to[0], ty: to[1], tz: to[2], t: 0, d: dur, h: h, then: then };
  }
  function goHome(it, bounce) {
    var hp = SEI.props ? SEI.props.homeOf(it) : [-1.4, 0.1, 0.3];
    it.st = 'fly'; it.taps = 0;
    hop(it, hp, bounce ? 1.1 : 0.6, bounce ? 0.6 : 0.35, function () { it.st = 'basket'; emit('toyHome', 0, 0, { it: it }); });
  }
  G.goHome = goHome;
  function toyToMold(it) {
    var target, then;
    if (it.kind === 'ball') {
      target = [0.02, RIM + 0.2, -0.02];
      then = function () {
        it.st = 'water'; it.y = RIM + 0.2;
        emit('splash', 0, 0, { x: 0, z: 0, big: true });
        if (G.phase === 'idle' || G.phase === 'fill' || G.phase === 'freeze' && G.P < 0.25) addWater(0.075);
        else { addPuddle('main', 0.6); emit('overflow'); }
      };
    } else {
      var x = 0, z = 0, ok = false;
      for (var k = 0; k < 14 && !ok; k++) {
        x = (rnd() - 0.5) * 0.9; z = (rnd() - 0.5) * 0.5;
        ok = G.P < 0.02 || openAt(x, z, G.P);
      }
      if (!ok) { x = (rnd() - 0.5) * 0.5; z = (rnd() - 0.5) * 0.3; }
      var y = Math.max(BOT, G.phase === 'freeze' || G.phase === 'idle' || G.phase === 'fill' ? G.level : G.iceTop);
      target = [x, y + 0.02, z];
      then = function () {
        var open = G.level > BOT + 0.03 && (G.P < 0.02 || openAt(it.x, it.z, G.P)) && (G.phase === 'idle' || G.phase === 'fill' || G.phase === 'freeze');
        it.st = open ? 'water' : 'top';
        if (G.level < BOT + 0.03) it.st = 'water';
        emit('splash', 0, 0, { x: it.x, z: it.z, big: false, dry: !open });
      };
    }
    it.st = 'fly';
    hop(it, target, 0.65, 0.45, then);
    emit('toyGo', 0, 0, { it: it });
  }

  function updateItems(dt) {
    for (var i = 0; i < G.items.length; i++) {
      var it = G.items[i];
      it.wob = Math.max(0, it.wob - dt * 2.5);
      if (it.hop) {
        var h = it.hop; h.t += dt;
        var u = U.sat(h.t / h.d);
        it.x = U.lerp(h.fx, h.tx, u); it.z = U.lerp(h.fz, h.tz, u);
        it.y = U.lerp(h.fy, h.ty, u) + Math.sin(u * Math.PI) * h.h;
        it.spin += dt * 6;
        if (u >= 1) { it.hop = null; if (h.then) h.then(); }
        continue;
      }
      if (it.st === 'basket') {
        var hp = SEI.props ? SEI.props.homeOf(it) : [-1.4, 0.1, 0.3];
        it.x = hp[0]; it.y = hp[1]; it.z = hp[2];
        continue;
      }
      var inMold = G.phase === 'idle' || G.phase === 'fill' || G.phase === 'freeze' || G.phase === 'frozen';
      if (it.kind === 'ball') {
        if (it.st === 'water' || it.st === 'ice') {
          var base = RIM + 0.2;
          it.y = base + G.liftY * (G.phase === 'lift' || G.phase === 'after' ? 1 : 0) + (it.st === 'water' ? Math.sin(G.t * 1.7 + it.bob) * 0.006 : 0);
          if (it.st === 'water' && G.P >= 0.999 && G.iceTop > 0.45) { it.st = 'ice'; }
          /* わくを持ち上げると、ボールも乗ったまま上がって、ころんと落ちる */
          if (G.phase === 'lift' && G.liftY > 0.55) {
            if (it.st === 'ice' && G.mode !== 'dump' && G.mode !== 'slush') G.dent = 1;
            emit('pop', 0, 0, { it: it });
            it.st = 'fly';
            hop(it, [-1.05, 0.25, -0.35], 0.9, 0.5, function () { emit('bounce', 0, 0, { it: it }); goHome(it, true); });
          }
        }
        continue;
      }
      if (it.st === 'water') {
        if (inMold) {
          /* 水の中：まんなかへゆっくり流れる。前線に追いつかれたら凍る */
          var k = Math.exp(-0.06 * dt);
          it.x *= k; it.z *= k;
          it.x += Math.sin(G.t * 0.4 + it.bob) * 0.004 * dt; it.z += Math.cos(G.t * 0.33 + it.bob) * 0.003 * dt;
          var wl = Math.max(BOT, G.level);
          var ty = it.kind === 'duck' ? wl + Math.sin(G.t * 2.1 + it.bob) * 0.004 : BOT + 0.02 + (wl - BOT) * 0.45;
          if (wl < BOT + 0.03) ty = BOT + 0.01;
          it.y = U.approach(it.y, ty, it.kind === 'duck' ? 8 : 1.2, dt);
          if (G.P > 0.01 && !openAt(it.x, it.z, G.P) && wl > BOT + 0.03) { it.st = 'ice'; emit('toyFreeze', 0, 0, { it: it }); }
          if (G.P >= 0.999) it.st = 'ice';
        } else if (G.mode === 'tub' && G.tubWater) {
          it.y = U.approach(it.y, it.kind === 'duck' ? G.iceTop - 0.02 + Math.sin(G.t * 2.1 + it.bob) * 0.004 : BOT + 0.1, 2, dt);
        }
      }
    }
  }

  /* ---------- さわる ---------- */
  G.press = function (id, x, y) {
    G.taps++; G.lastTap = G.t; G.lastTouch = G.t;
    G.rings.push({ x: x, y: y, t: 0 });
    if (G.rings.length > 8) G.rings.shift();
    var h = SEI.props ? SEI.props.hit(x, y) : { k: 'none' };
    G.holds[id] = { h: h, t: 0, x: x, y: y, acc: 0 };
    tapOn(h, x, y);
    return h;
  };
  G.move = function (id, x, y) { var o = G.holds[id]; if (o) { o.x = x; o.y = y; } };
  G.release = function (id) { delete G.holds[id]; };
  G.releaseAll = function () { G.holds = {}; };

  function prep() {
    /* 準備の操作をしている間は、自動で冷やしはじめるのを少し待つ */
    if (G.phase === 'idle') G.autoAt = Math.max(G.autoAt, G.pt + 6);
  }

  function tapOn(h, x, y) {
    var ph = G.phase, i;
    switch (h.k) {
      case 'faucet':
        G.flowMin = 0.36; prep(); emit('faucet', x, y); break;
      case 'drain':
        G.drainMin = 0.36; prep(); emit('drainTap', x, y); break;
      case 'bottle':
        dropDye(h.i); prep(); break;
      case 'toy': {
        var it = G.items[h.i];
        if (it.st === 'basket') { toyToMold(it); prep(); }
        break;
      }
      case 'item': {
        var it2 = G.items[h.i];
        tapItem(it2, x, y);
        break;
      }
      case 'cooler':
        if (!G.running) knockFrost(x, y);
        else if (ph === 'idle') { startFreeze(); emit('surge', x, y); }
        else { G.boost = Math.min(2.4, G.boost + 0.62); G.cold = Math.min(1.45, G.cold + 0.32); emit('surge', x, y, { cooler: true }); }
        break;
      case 'lever':
        G.snowOn = !G.snowOn; G.snowT = 0; emit(G.snowOn ? 'snowOn' : 'snowOff', x, y); prep(); break;
      case 'button':
        pressButton(); break;
      case 'puddle':
        mop(h.which, x, y, h.w); break;
      case 'slush':
        scoop(h.i, x, y); break;
      case 'block':
        tapBlock(x, y); break;
      case 'mold':
        tapMold(x, y, h.w); break;
      default:
        if (ph === 'idle') { startFreeze(); emit('surge', x, y); }
        else if (ph === 'freeze' && G.running) { G.boost = Math.min(2.4, G.boost + 0.3); G.cold = Math.min(1.45, G.cold + 0.16); emit('puff', x, y); }
        else if (ph === 'after' && G.mode !== 'dump') { emit('sparkle', x, y); emit('puff', x, y); }
        else emit('puff', x, y);
    }
  }

  function dropDye(k) {
    var P = SEI.props;
    var from = P ? P.bottleMouth(k) : [1.2, 0.8, -0.9];
    /* 落ちる所：開いた水面・氷の上・できた氷の上 */
    var x, z, tries = 0;
    do { x = (rnd() - 0.5) * 0.9; z = (rnd() - 0.5) * 0.5; tries++; } while (tries < 10 && G.P > 0.02 && G.P < 0.999 && !openAt(x, z, G.P) && (G.phase === 'freeze' || G.phase === 'idle'));
    var after = G.phase === 'after' || G.phase === 'lift';
    var y = after && (G.mode === 'block' || G.mode === 'thin' || G.mode === 'tub') ? G.iceTop : Math.max(BOT, G.level);
    if (after && (G.mode === 'dump' || G.mode === 'slush' || G.mode === 'empty')) y = BOT;
    G.drops.push({ k: k, fx: from[0], fy: from[1], fz: from[2], x: x, y: y, z: z, t: 0, d: 0.5 });
    emit('drop', 0, 0, { k: k });
  }
  G.drops = [];
  function landDye(d) {
    var ph = G.phase;
    var water = (ph === 'idle' || ph === 'fill' || ph === 'freeze') && G.level > BOT + 0.02 && (G.P < 0.02 || openAt(d.x, d.z, G.P));
    if (water) { addDye(d.k, 1, d.x, d.z); emit('dropIn', 0, 0, { k: d.k, x: d.x, z: d.z }); return; }
    if ((ph === 'lift' || ph === 'after') && G.mode === 'tub' && G.tubWater && openAt(d.x, d.z, G.hollowP)) { addDye(d.k, 1, d.x, d.z); emit('dropIn', 0, 0, { k: d.k, x: d.x, z: d.z }); return; }
    /* 氷や床の上：しみ（シロップ） */
    var st = null;
    for (var i = 0; i < G.stains.length; i++) { var s = G.stains[i]; if (Math.abs(s.x - d.x) < 0.12 && Math.abs(s.z - d.z) < 0.1) { st = s; break; } }
    if (st) { st.r = Math.min(0.24, st.r + 0.02); st.n++; st.c = mixTwo(st.c, DYES[d.k], 1 / st.n); }
    else { G.stains.push({ x: d.x, z: d.z, r: 0.07 + rnd() * 0.03, c: DYES[d.k].slice(), n: 1, drip: rnd() < 0.7 ? rnd() : -1, t: 0 }); if (G.stains.length > 14) G.stains.shift(); }
    emit('dropOn', 0, 0, { k: d.k, x: d.x, z: d.z });
    if (G.snowCap > 0.3 && (ph === 'after') && (G.mode === 'block' || G.mode === 'thin' || G.mode === 'tub') && !G.kakigori) { G.kakigori = true; stamp('kakigori', 3); }
  }
  function mixTwo(a, b, w) {
    var c = [];
    for (var j = 0; j < 3; j++) c.push(Math.exp(Math.log(Math.max(0.03, a[j])) * (1 - w) + Math.log(Math.max(0.03, b[j])) * w));
    var mx = Math.max(c[0], c[1], c[2]);
    return [c[0] / mx, c[1] / mx, c[2] / mx];
  }

  function tapItem(it, x, y) {
    var ph = G.phase;
    if (it.st === 'water' && (ph === 'idle' || ph === 'fill' || ph === 'freeze')) { goHome(it); emit('toyBack', x, y, { it: it }); return; }
    if (it.st === 'top' && ph !== 'after') { goHome(it); emit('toyBack', x, y, { it: it }); return; }
    if (it.st === 'ice' || it.st === 'top' || it.st === 'water') {
      it.taps++; it.wob = 1;
      var canPop = it.st !== 'ice' || it.kind === 'duck' && it.taps >= 3;
      if (ph === 'after' && canPop) {
        emit('pop', x, y, { it: it });
        if (it.st === 'ice') G.dentItem = it.kind;
        goHome(it, true);
      } else emit('squeak', x, y, { it: it });
    }
  }

  function knockFrost(x, y) {
    G.frostC = Math.max(0, G.frostC - 0.13);
    emit('knock', x, y, { n: 3 + ((rnd() * 3) | 0) });
    if (G.frostC < 0.42) {
      G.running = true; G.frostC = Math.min(G.frostC, 0.3);
      emit('restart');
    }
  }

  function pressButton() {
    var ph = G.phase;
    if (ph === 'idle' || ph === 'fill' || ph === 'freeze' || ph === 'frozen') { beginLift(true); return; }
    if (ph === 'after') { goAway(); emit('button'); return; }
    emit('buttonNo');
  }

  function mop(which, x, y, w) {
    var p = G.pud[which];
    if (!p || p.area <= 0.01) return;
    if (p.frozen > 0.25) {
      p.frozen = Math.max(0, p.frozen - 0.34);
      emit('crackRink', x, y, { w: w });
      return;
    }
    p.area = Math.max(0, p.area * 0.62 - 0.12);
    emit('mop', x, y, { w: w, which: which });
  }
  function scoop(i, x, y) {
    if (i < 0 || i >= G.slush.length) return;
    var s = G.slush[i];
    G.slush.splice(i, 1);
    emit('scoop', x, y, { s: s });
  }
  function tapBlock(x, y) {
    var m = G.mode;
    if (m === 'thin' && !G.shattered) {
      G.thinTaps++;
      G.cracks.push({ x: x, y: y, s: rnd() * 9 });
      if (G.thinTaps >= 3) { G.shattered = true; G.shatterAt = G.t; emit('shatter', x, y); stamp('shatter', 2); }
      else emit('crack', x, y, { soft: true });
      return;
    }
    if (G.shattered) { emit('sparkle', x, y); return; }
    /* 速い連打でひびが入る（ゆっくりならキラッ） */
    G.blockTaps.push(G.t);
    while (G.blockTaps.length && G.t - G.blockTaps[0] > 1.6) G.blockTaps.shift();
    if (G.blockTaps.length >= 5 && G.cracks.length < 6) {
      G.blockTaps.length = 0;
      G.cracks.push({ x: x, y: y, s: rnd() * 9 });
      emit('crack', x, y);
      if (G.cracks.length === 2) stamp('crack', 1);
    } else { emit('sparkle', x, y); emit('knockIce', x, y); }
  }
  function tapMold(x, y, w) {
    var ph = G.phase;
    if (ph === 'idle' || ph === 'fill') {
      emit('ripple', x, y, { w: w });
      if (ph === 'idle') { startFreeze(); emit('surge', x, y); }
      return;
    }
    if (ph === 'freeze') {
      if (w && openAt(w[0], w[2], G.P) && G.level > BOT + 0.02) {
        /* 水をかきまぜる：速い連打は凍りかけの氷をくずして、白くにごる */
        emit('ripple', x, y, { w: w });
        G.stirs.push(G.t);
        while (G.stirs.length && G.t - G.stirs[0] > 1.5) G.stirs.shift();
        if (G.stirs.length >= 4) { G.P = Math.max(0, G.P - 0.025); G.cloud = Math.min(1, G.cloud + 0.07); emit('stir', x, y, { w: w }); }
        else G.cloud = Math.min(1, G.cloud + 0.005);
      } else {
        emit('knockIce', x, y);
        if (G.running) { G.boost = Math.min(2.4, G.boost + 0.3); G.cold = Math.min(1.45, G.cold + 0.16); }
        emit('puff', x, y);
      }
      return;
    }
    if (ph === 'after' && G.mode === 'tub' && G.tubWater) { emit('ripple', x, y, { w: w }); return; }
    emit('puff', x, y);
  }

  function goAway() {
    G.phase = 'away'; G.pt = 0; G.away = 0;
    emit('away');
  }

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.pt += dt;
    var i, ph;
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 1.1) G.rings.splice(i, 1); }
    for (i = G.stamps.length - 1; i >= 0; i--) { G.stamps[i].t += dt; if (G.stamps[i].t > 3.2) G.stamps.splice(i, 1); }
    G.boost *= Math.exp(-0.42 * dt);
    G.spillT = Math.max(0, G.spillT - dt);

    /* 長押し */
    var pour = 0, drain = 0, coolHold = 0;
    for (var id in G.holds) {
      var o = G.holds[id]; o.t += dt;
      var k = o.h.k;
      if (k === 'faucet') pour = 1;
      else if (k === 'drain') drain = 1;
      else if (k === 'bottle' && o.t > 0.35) { o.acc += dt; while (o.acc > 0.17) { o.acc -= 0.17; dropDye(o.h.i); } }
      else if (k === 'cooler' && o.t > 0.3 && G.running && G.phase !== 'idle') { coolHold = 1; }
      if (o.t > 0.3) G.lastTouch = G.t;
      if ((k === 'faucet' || k === 'drain' || k === 'bottle') && G.phase === 'idle') G.autoAt = Math.max(G.autoAt, G.pt + 4);
    }
    if (G.flowMin > 0) { G.flowMin -= dt; pour = 1; }
    if (G.drainMin > 0) { G.drainMin -= dt; drain = 1; }
    if (coolHold) { G.boost = Math.min(2.4, G.boost + 1.1 * dt); G.cold = Math.min(1.45, G.cold + 0.5 * dt); }

    ph = G.phase;
    /* 自動で水を入れる（つぎの回のはじめ） */
    if (ph === 'fill') {
      if (G.level < LV - 0.004) pour = Math.max(pour, 1); else if (!pour) { G.phase = 'idle'; G.pt = 0; G.autoAt = AUTO_START; emit('filled'); }
    }
    G.flow = U.approach(G.flow, pour, 10, dt);
    G.drainFlow = U.approach(G.drainFlow, drain, 10, dt);
    if (G.flow > 0.02) addWater(0.06 * G.flow * dt * (ph === 'fill' ? 2.4 : 1));
    if (G.drainFlow > 0.02) {
      if (G.P >= 0.25 && ph === 'freeze' && G.hollowP <= 0 && G.P < 0.999 && G.level > BOT + 0.05) {
        /* 凍りかけで水を抜く：まんなかが空っぽの「おけ」になる */
        G.hollowP = G.P; G.tubWater = false; G.hollowT = 0; G.iceTop = G.level;
        addPuddle('front', (G.level - BOT) * AREA * 22 * (1 - G.P) * 0.8);
        for (var ii = 0; ii < G.items.length; ii++) { var itm = G.items[ii]; if (itm.st === 'water') itm.y = BOT + 0.01; }
        emit('hollow');
      } else if (ph === 'idle' || ph === 'fill' || ph === 'freeze' && G.P < 0.25) removeWater(0.08 * G.drainFlow * dt);
      else if (G.drainMin > 0.3) emit('drainDry');
    }

    /* 冷凍機：冷やしすぎると霜がついて止まる */
    if (G.running) {
      if (G.boost > 1.25) G.frostC = Math.min(1, G.frostC + dt * 0.3 * (G.boost - 1.25));
      else G.frostC = Math.max(0, G.frostC - dt * 0.015);
      if (G.frostC >= 1) {
        G.running = false; G.stalls++; G.boost = 0;
        if (!G.stalledThisRound) { G.stalledThisRound = true; }
        emit('stall');
        stamp('frost', 1);
      }
    } else {
      /* とても長くほうっておくと、自然に霜がとけて動きだす（たたいて落とすほうが早い） */
      G.frostC -= dt * 0.016;
      G.boost = 0;
      if (G.frostC < 0.42) { G.running = true; G.frostC = 0.3; emit('restart'); }
    }

    /* ファン */
    var fanT = !G.running ? 0 : (ph === 'idle' || ph === 'fill' ? 1.4 : ph === 'freeze' ? 9 : ph === 'after' ? 3.2 : 5) + G.boost * 6;
    if (G.snowOn && G.running) fanT = Math.max(fanT, 7);
    G.fan = U.approach(G.fan, fanT, G.running ? 1.2 : 0.7, dt);
    G.fanAng += G.fan * dt;

    /* 雪 */
    if (G.snowOn) {
      G.snowT += dt;
      if (G.snowT > 8) { G.snowOn = false; emit('snowOff'); }
      G.snowFloor = Math.min(1, G.snowFloor + dt * 0.09);
      var mold = ph === 'idle' || ph === 'fill' || ph === 'freeze' || ph === 'frozen';
      if (mold && G.level > BOT + 0.02 && G.P < 0.97) G.snowIn = Math.min(1, G.snowIn + dt * 0.07 * (1 - G.P));
      else if (mold && G.P >= 0.97 || ph === 'after' && (G.mode === 'block' || G.mode === 'thin' || G.mode === 'tub')) {
        G.snowCap = Math.min(1, G.snowCap + dt * 0.13);
        if (ph === 'after' && G.snowCap > 0.45 && !G.snowStamped) { G.snowStamped = true; stamp('snow', 2); }
      }
      if (G.stains.length && G.snowCap > 0.3 && ph === 'after' && !G.kakigori && (G.mode === 'block' || G.mode === 'thin' || G.mode === 'tub')) { G.kakigori = true; stamp('kakigori', 2); }
    } else G.snowFloor = Math.max(0, G.snowFloor - dt * 0.006);

    /* 水たまり：冷たいと凍ってスケートリンクになる。ほうっておくと少しずつ排水みぞへ */
    var coldAir = !G.running ? 0.3 : (ph === 'idle' || ph === 'fill' ? 0.4 : ph === 'freeze' || ph === 'frozen' ? G.cold : 0.55) + G.boost * 0.3;
    ['main', 'front'].forEach(function (w) {
      var p = G.pud[w];
      if (p.area <= 0.005) { p.area = 0; p.frozen = 0; return; }
      if (coldAir > 0.85 || G.snowOn) p.frozen = Math.min(1, p.frozen + dt * 0.1 * (coldAir - 0.6 + (G.snowOn ? 0.5 : 0)));
      else p.frozen = Math.max(0, p.frozen - dt * 0.004);
      if (p.frozen >= 0.98 && !p.rink && p.area > 0.8) { p.rink = true; stamp('rink', 2); emit('rink'); }
      if (p.frozen < 0.5) p.rink = false;
      if (p.frozen < 0.3) p.area = Math.max(0, p.area - dt * 0.012);
    });
    var wet = G.pud.main.area + G.pud.front.area;
    if (wet > 2.6 && !G.floodStamped) { G.floodStamped = true; stamp('flood', 1); }
    if (wet < 0.4) G.floodStamped = false;

    /* 色のしずく（とんでいる） */
    for (i = G.drops.length - 1; i >= 0; i--) {
      var d = G.drops[i]; d.t += dt;
      if (d.t >= d.d) { G.drops.splice(i, 1); landDye(d); }
    }
    for (i = G.blobs.length - 1; i >= 0; i--) { G.blobs[i].t += dt; if (G.blobs[i].t > 3) G.blobs.splice(i, 1); }
    for (i = 0; i < G.stains.length; i++) G.stains[i].t += dt;

    updateItems(dt);
    /* シャーベットは少しずつとける */
    for (i = G.slush.length - 1; i >= 0; i--) { G.slush[i].r -= dt * 0.0025; if (G.slush[i].r < 0.04) G.slush.splice(i, 1); }

    ph = G.phase;
    if (ph === 'idle') {
      G.cold = U.approach(G.cold, 0.16, 0.5, dt);
      if (G.pt >= G.autoAt) startFreeze();
    } else if (ph === 'fill') {
      G.cold = U.approach(G.cold, 0.16, 0.5, dt);
    } else if (ph === 'freeze') {
      var depth = G.iceTop - BOT;
      if (G.P < 0.25) G.iceTop = G.level;
      var empty = G.level < BOT + 0.035;
      var mul = empty ? 6.5 : U.clamp(0.56 / Math.max(0.02, G.level - BOT), 1, 4);
      var rate = G.running ? (1 + 1.55 * G.boost) / BASE_TIME * mul : 0;
      if (G.hollowP > 0) {
        /* まんなかの水を抜いた：もう凍るものはない → すこし待って、はがす */
        rate = 0; G.hollowT += dt;
        if (G.hollowT > 1.4) { G.phase = 'frozen'; G.pt = 0; emit('frozen'); }
      }
      var dP = Math.min(1 - G.P, rate * dt);
      G.P += dP;
      G.pSum += dP; G.bSum += dP * G.boost;
      if (G.hollowP <= 0) fillBins(G.P);
      G.cold = U.approach(G.cold, G.running ? 0.95 : 0.35, 0.35, dt);
      if (G.P > 0.8) G.tube = Math.min(1, G.tube + dt / 2.2);
      if (G.P >= 1) { G.P = 1; G.phase = 'frozen'; G.pt = 0; emit('frozen'); void depth; }
    } else if (ph === 'frozen') {
      G.tube = Math.min(1, G.tube + dt / 1.5);
      G.cold = U.approach(G.cold, 0.8, 0.5, dt);
      if (G.pt > 1.5) beginLift(false);
    } else if (ph === 'release') {
      /* 型をあたためて氷からはがす：すき間から湯気 */
      G.tube = Math.min(1, G.tube + dt / 1.2);
      G.steam = U.sat(G.pt / 0.4) * (1 - U.sstep(1.0, 1.7, G.pt));
      if (G.pt > 1.6) { G.phase = 'lift'; G.pt = 0; emit('lift'); }
    } else if (ph === 'lift') {
      var fast = G.mode === 'dump' || G.mode === 'slush';
      var dur = fast ? 2.6 : 3.6;
      G.tube = Math.min(1, G.tube + dt / 1.0);
      G.lift = U.sat(G.pt / dur);
      G.liftY = U.easeInOut(G.lift) * 2.6;
      G.steam = fast ? 0 : 0.25 * (1 - G.lift);
      if (G.liftY > 0.4) G.reveal = Math.min(1, G.reveal + dt / 3);
      if (G.turnAt < 0 && G.liftY > 0.45) { G.turnAt = G.t; finishRound(); emit('reveal', 0, 0, { mode: G.mode, grade: G.grade }); }
      if (G.lift >= 1) { G.phase = 'after'; G.pt = 0; }
    } else if (ph === 'after') {
      G.reveal = Math.min(1, G.reveal + dt / 3);
      G.steam = 0;
      G.cold = U.approach(G.cold, G.running ? 0.5 : 0.3, 0.25, dt);
      /* ずっとさわらなければ、つぎの回へ */
      var quick = G.mode === 'dump' || G.mode === 'empty';
      if (G.t - G.lastTouch > (quick ? 10 : 26) && G.pt > (quick ? 6 : 18)) goAway();
    } else if (ph === 'away') {
      /* できた物を右へ運び出す */
      G.away = U.sat(G.pt / 2.4);
      G.cold = U.approach(G.cold, 0.4, 0.3, dt);
      if (G.pt > 2.5) {
        for (i = 0; i < G.items.length; i++) { var it = G.items[i]; if (it.st !== 'basket' && it.st !== 'fly') goHome(it, false); }
        G.phase = 'lower'; G.pt = 0;
        newRound(false);
        G.liftY = 2.6;
        emit('lower');
      }
    } else if (ph === 'lower') {
      G.lift = 1 - U.sat(G.pt / 3.2);
      G.liftY = U.easeInOut(G.lift) * 2.6;
      G.reveal = 0; G.clear = 0;
      if (G.pt > 3.25) { G.liftY = 0; G.lift = 0; G.phase = 'fill'; G.pt = 0; emit('fill'); emit('clunk'); }
    }
    if (G.phase === 'release' || G.phase === 'lift' || G.phase === 'after' || G.phase === 'away') { if (G.mode !== 'tub' && G.mode !== 'dump' && G.mode !== 'slush') G.P = Math.max(G.P, 1); }
    B.y1 = G.phase === 'idle' || G.phase === 'fill' || G.phase === 'freeze' ? G.level : G.iceTop;
    var lifted = G.phase === 'release' || G.phase === 'lift' || G.phase === 'after';
    var frostT = U.sstep(0.02, 0.85, G.P) * (lifted ? 0.55 : 1);
    if (G.phase === 'lower' || G.phase === 'fill') frostT = 0;
    G.frost = U.approach(G.frost, frostT, 1.2, dt);
    if (G.reveal > 0) G.clear = Math.min(1, G.clear + dt / 5);
    /* 光：はじめは雲ごしの弱い光、氷ができると雲が切れて強く（出来ばえで強さが変わる） */
    var gk = G.grade === 3 ? 1.08 : G.grade === 1 ? 0.8 : 1;
    var sunT = 0.32 + 0.68 * U.smooth(G.reveal) * (G.mode === 'dump' || G.mode === 'slush' || G.mode === 'empty' ? 0.6 : gk);
    if (G.phase === 'after') sunT *= 0.93 + 0.07 * Math.sin(G.pt * 0.21) * Math.sin(G.pt * 0.13 + 1);
    G.sun = U.approach(G.sun, sunT, 1.5, dt);
  };

  G.front = function () { return U.sat(G.P); };
  /* 氷が見えているか（わくが上がって、残っているのが氷） */
  G.blockShown = function () {
    var ph = G.phase;
    return (ph === 'release' || ph === 'lift' || ph === 'after' || ph === 'away') && G.liftY > 0.001 &&
      (G.mode === 'block' || G.mode === 'thin' || G.mode === 'tub');
  };
})(window);
