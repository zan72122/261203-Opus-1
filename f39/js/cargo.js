/* ロープウェイ — 荷物（ゴンドラの中の物・重さ・ゆれで転がる/倒れる・山頂での判定・シールの保存）
   ゴンドラの床は横 1 本の線（x = -1 左のはし 〜 +1 右のはし。右が山頂の方）。
   床のかたむき tilt（正＝右が上がる）で 物がすべる・転がる・倒れる。
   重さ kg の合計が CAP をこえると 急な所で止まってしまう（積み直し）。 */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U;
  var P = RW.cargo = {};

  /* 荷物の種類
     w: 横はば（半分）  h: 高さ  kg: 重さ  mu: すべりにくさ  round: 転がる  tall: 倒れる  topA: 倒れるかたむき */
  var TYPES = P.TYPES = {
    crate:   { w: 0.165, h: 0.27, kg: 5.0, mu: 0.55 },                              /* まきの木箱（いちばん重い） */
    milk:    { w: 0.072, h: 0.30, kg: 3.0, mu: 0.32, tall: true, topA: 0.35 },     /* ミルク缶 */
    apples:  { w: 0.13, h: 0.17, kg: 2.0, mu: 0.34, tall: true, topA: 0.42, spill: true }, /* りんご箱 */
    melon:   { w: 0.115, h: 0.19, kg: 2.5, round: true },                          /* すいか */
    ball:    { w: 0.066, h: 0.132, kg: 0.3, round: true, bouncy: true },           /* ボール */
    bear:    { w: 0.075, h: 0.23, kg: 0.5, mu: 0.36, tall: true, topA: 0.31 },     /* くまのぬいぐるみ */
    cat:     { w: 0.10, h: 0.14, kg: 0.8, mu: 0.6, alive: true },                  /* 駅のねこ */
    balloon: { w: 0.085, h: 0.40, kg: -1.6, float: true }                          /* ふうせん（軽くなる） */
  };
  var ORDER = ['crate', 'milk', 'apples', 'melon', 'ball', 'bear', 'cat', 'balloon'];
  P.CAP = 8.0;            /* これより重いと 急な所でのぼれない */
  P.HEAVY = 5.5;          /* これより重いと ゆっくり */
  P.APPLES = 5;
  var GF = 7.0;           /* 床の上の重力（見た目の単位） */
  P.PG = 2.0;             /* ゴンドラのゆれ → 床のかたむき（大きめに見せる） */
  P.PEOPLE = [-0.64, -0.12, 0.42];   /* 乗っている人の場所（ねこが頭にのる） */

  P.cab = [];             /* ゴンドラの中 */
  P.cart = [];            /* 台車の上（ふもとの駅） */
  P.loose = [];           /* こぼれたりんご */
  P.fx = [];              /* 小さな出来事（HUD が絵にする） */
  P.stats = null;         /* この のぼり の記録 */

  function emit(n, a) { if (RW.game) RW.game.emit(n, a); }
  function fx(kind, x, y, extra) { P.fx.push({ k: kind, x: x, y: y, t: 0, e: extra || 0 }); }

  function make(type, slot) {
    var T = TYPES[type];
    return {
      type: type, T: T, slot: slot, x: 0, vx: 0, y: 0, vy: 0, rot: 0,
      down: 0, a: 0, tipT: 0, held: false, inCab: false,
      apples: type === 'apples' ? P.APPLES : 0, crack: 0, cracked: false, eat: 0,
      perch: -1, calmT: 0, goal: 0, goalT: 0, bob: Math.random() * 6, hop: 0, glow: 0, land: 0
    };
  }

  /* ---------- 1日のはじまり：台車に荷物をならべる（日によって並びと顔ぶれが変わる） ---------- */
  P.newDay = function (seed) {
    var r = U.rng(seed || ((Math.random() * 1e9) | 0));
    var list = ORDER.slice();
    /* 1つ休み（ねこ・ふうせん は いない日もある） */
    var skip = r() < 0.5 ? (r() < 0.5 ? 'cat' : 'balloon') : list[(r() * list.length) | 0];
    list = list.filter(function (t) { return t !== skip; });
    for (var i = list.length - 1; i > 0; i--) { var j = (r() * (i + 1)) | 0, tmp = list[i]; list[i] = list[j]; list[j] = tmp; }
    P.cab.length = 0; P.loose.length = 0; P.cart.length = 0;
    for (var k = 0; k < list.length; k++) P.cart.push(make(list[k], k));
    P.resetStats();
  };
  P.resetStats = function () {
    P.stats = { safety: 0, maxTilt: 0, bumpArr: 0, spilled: false, collected: false };
  };

  /* ---------- 重さ・かたより ---------- */
  function kgOf(it) {
    if (it.type === 'apples') return 0.75 + 0.25 * it.apples;
    if (it.type === 'melon' && it.cracked) return 2.5 * (1 - it.eat);
    return it.T.kg;
  }
  P.kgOf = kgOf;
  P.weight = function () {
    var s = 0, i;
    for (i = 0; i < P.cab.length; i++) s += kgOf(P.cab[i]);
    s += P.loose.length * 0.25;
    return s;
  };
  /* かたむき（右に重いと 右が下がる → 負） */
  P.balance = function () {
    var m = 0, tot = 6, i, it;
    for (i = 0; i < P.cab.length; i++) { it = P.cab[i]; var k = kgOf(it); m += k * it.x; tot += Math.abs(k); }
    for (i = 0; i < P.loose.length; i++) { m += 0.25 * P.loose[i].x; tot += 0.25; }
    return m / tot;
  };
  P.over = function () { return P.weight() > P.CAP; };
  /* 速さの倍率（軽いほど速い、重いと ゆっくり） */
  P.speedMul = function () {
    var w = P.weight();
    if (w < 0) return 1.3;
    if (w <= 2) return 1.08;
    return U.clamp(1.08 - (w - 2) * 0.065, 0.5, 1.08);
  };
  P.count = function () { return P.cab.length; };
  P.has = function (type) { for (var i = 0; i < P.cab.length; i++) if (P.cab[i].type === type) return P.cab[i]; return null; };
  /* ちらかり具合：倒れた物・こぼれたりんご・割れたすいか */
  P.mess = function () {
    var m = 0;
    for (var i = 0; i < P.cab.length; i++) { var it = P.cab[i]; if (it.down) m++; if (it.cracked && it.eat < 1) m++; }
    if (P.loose.length) m += 1 + (P.loose.length > 2 ? 1 : 0);
    return m;
  };

  /* ---------- 積む・おろす ---------- */
  function halfW(it) { return it.down ? it.T.h * 0.5 : it.T.w; }
  P.halfW = halfW;
  /* 空いている所：はじめは まん中、つぎは 左・右・左・右…（重い物を先に積むと つりあう） */
  var SPOTS = [0, -0.42, 0.42, -0.76, 0.76, -0.2, 0.2, -0.6, 0.6, -0.9, 0.9];
  function fits(it, x, floor) {
    var w = halfW(it);
    if (x - w < -1 || x + w > 1) return false;
    for (var i = 0; i < floor.length; i++) if (Math.abs(floor[i].x - x) < halfW(floor[i]) + w + 0.005) return false;
    return true;
  }
  function freeX(it) {
    var floor = P.cab.filter(function (o) { return o !== it && !o.T.float && !o.held; }), w = halfW(it), i, x;
    for (i = 0; i < SPOTS.length; i++) {
      x = U.clamp(SPOTS[i], -1 + w, 1 - w);
      if (fits(it, x, floor)) return x;
    }
    /* すきまをさがす */
    for (x = -1 + w; x <= 1 - w; x += 0.02) if (fits(it, x, floor)) return x;
    return (Math.random() * 2 - 1) * (1 - w);
  }
  P.load = function (it, x) {
    var i = P.cart.indexOf(it);
    if (i >= 0) P.cart.splice(i, 1);
    it.inCab = true; it.held = false;
    it.down = 0; it.a = 0; it.vx = 0;
    if (it.T.float) { it.x = x === undefined ? 0.6 - Math.random() * 1.2 : U.clamp(x, -0.85, 0.85); it.y = 0; }
    else {
      it.x = x === undefined ? freeX(it) : U.clamp(x, -1 + halfW(it), 1 - halfW(it));
      it.y = 0.25; it.vy = 0.5;
    }
    it.land = 1;
    P.cab.push(it);
    emit('load', it.type);
    if (it.type === 'cat') emit('meow');
    return it;
  };
  P.unload = function (it) {
    var i = P.cab.indexOf(it);
    if (i >= 0) P.cab.splice(i, 1);
    it.inCab = false; it.held = false; it.down = 0; it.a = 0; it.vx = 0; it.y = 0; it.vy = 0; it.perch = -1;
    if (it.type === 'apples') { it.apples += P.loose.length; P.loose.length = 0; }
    P.cart.push(it);
    P.cart.sort(function (a, b) { return a.slot - b.slot; });
    emit('unload', it.type);
  };
  /* 空の荷物台にもどす（新しい日にまとめて） */

  /* ---------- さわる ---------- */
  /* 倒れた物を起こす */
  P.rightUp = function (it) {
    if (!it.down) return false;
    it.down = 0; it.vy = 1.4; it.y = Math.max(it.y, 0.02); it.tipT = 0;
    emit('boing');
    fx('star', it.x, it.T.h);
    return true;
  };
  /* ゆられている時にさわる：ぴょんと はねる */
  P.poke = function (it) {
    if (it.down) return P.rightUp(it);
    if (it.type === 'melon' && it.cracked) {
      /* みんなで食べる */
      it.eatGo = true; emit('yum'); return true;
    }
    if (it.type === 'cat') { it.vy = 2.2; it.y = Math.max(it.y, 0.01); it.perch = -1; emit('meow'); return true; }
    if (it.T.float) { it.bobK = 1; emit('squeak'); return true; }
    it.vy = it.type === 'ball' ? 2.6 : 1.5; it.y = Math.max(it.y, 0.01);
    it.vx += (Math.random() - 0.5) * 0.4;
    emit('hop', it.type);
    return true;
  };
  /* こぼれたりんごを箱にもどす（箱が立っていないと はねかえる） */
  P.collect = function (ap) {
    var box = P.has('apples');
    if (box && !box.down) {
      var i = P.loose.indexOf(ap);
      if (i >= 0) P.loose.splice(i, 1);
      box.apples++;
      fx('apple', ap.x, ap.y, box.x);
      emit('apple');
      if (!P.loose.length && P.stats.spilled) { P.stats.collected = true; emit('sticker', 'apples'); }
      return true;
    }
    ap.vy = 1.3; ap.vx = (Math.random() - 0.5) * 0.8;
    if (box) box.glow = 1.5;
    emit('hop', 'apple');
    return false;
  };
  /* ゴンドラ全体のゆさぶり（連打で ぽんぽん はねる） */
  P.jiggle = function (amt) {
    for (var i = 0; i < P.cab.length; i++) {
      var it = P.cab[i];
      if (it.T.float || it.held) continue;
      if (it.y < 0.02) { it.vy = Math.max(it.vy, amt * (0.5 + Math.random() * 0.6) * (it.T.kg > 2.6 ? 0.4 : 1)); it.y = 0.01; }
    }
    for (var j = 0; j < P.loose.length; j++) { var ap = P.loose[j]; if (ap.y < 0.02) { ap.vy = amt * (0.6 + Math.random() * 0.6); ap.y = 0.01; } }
  };

  /* ---------- 毎フレーム：床の上で うごく ---------- */
  var floorL = [];
  /* tilt: 床のかたむき（正＝右が上がる）  people: 乗客の x（ねこが頭に乗る用） */
  P.step = function (dt, tilt, people, moving) {
    var ax = -GF * Math.sin(tilt), ct = Math.cos(tilt), at = Math.abs(tilt);
    if (P.stats) P.stats.maxTilt = Math.max(P.stats.maxTilt, at);
    var i, it;
    floorL.length = 0;
    for (i = 0; i < P.cab.length; i++) {
      it = P.cab[i];
      it.land = Math.max(0, it.land - dt * 3);
      it.glow = Math.max(0, it.glow - dt);
      if (it.held) continue;
      if (it.T.float) {
        /* ふうせんは 高い方へ（空気より軽い） */
        it.vx += (-ax * 0.35 - it.vx * 1.5) * dt;
        it.x = U.clamp(it.x + it.vx * dt, -0.86, 0.86);
        it.bob += dt * (1.6 + (it.bobK || 0) * 6); it.bobK = Math.max(0, (it.bobK || 0) - dt);
        continue;
      }
      /* すいかを食べる */
      if (it.eatGo) { it.eat = Math.min(1, it.eat + dt / 2.2); if (it.eat >= 1) { P.cab.splice(i, 1); i--; fx('yum', it.x, 0.2); continue; } }
      /* ねこ */
      if (it.T.alive) {
        stepCat(it, dt, tilt, people);
        if (it.perch >= 0) continue;
      }
      /* たて */
      if (it.y > 0 || it.vy > 0) {
        it.vy -= 9 * dt; it.y += it.vy * dt;
        if (it.y <= 0) {
          it.y = 0;
          if (it.vy < -0.8) { it.vy = -it.vy * (it.T.bouncy ? 0.7 : 0.3); if (it.T.bouncy) emit('bounce'); }
          else it.vy = 0;
        }
      }
      var air = it.y > 0.015;
      var rollNow = it.T.round || (it.type === 'milk' && it.down);
      if (air) { /* 空中はそのまま */ }
      else if (rollNow) {
        it.vx += (ax - (it.T.kg > 2 ? 0.7 : 0.25) * it.vx) * dt;
      } else if (!it.T.alive) {
        var mu = it.T.mu * (it.down ? 1.3 : 1);
        if (Math.abs(it.vx) < 0.03 && Math.abs(Math.tan(tilt)) < mu) it.vx = 0;
        else {
          var dir = it.vx !== 0 ? Math.sign(it.vx) : Math.sign(ax);
          var nv = it.vx + (ax - dir * mu * 0.8 * GF * ct) * dt;
          if (it.vx !== 0 && Math.sign(nv) !== Math.sign(it.vx) && Math.abs(Math.tan(tilt)) < mu) nv = 0;
          it.vx = nv;
        }
      }
      it.x += it.vx * dt;
      if (rollNow) it.rot += it.vx * dt / Math.max(0.05, it.T.round ? it.T.w : it.T.w);
      /* 倒れる */
      if (it.T.tall && !it.down) {
        if (at > it.T.topA && !air) { it.tipT += dt; if (it.tipT > 0.3) topple(it, ax > 0 ? 1 : -1); }
        else it.tipT = Math.max(0, it.tipT - dt);
      }
      /* 見た目の倒れ具合 */
      var ta = it.down * Math.PI / 2;
      it.a += (ta - it.a) * Math.min(1, dt * 9);
      floorL.push(it);
    }
    /* こぼれたりんご */
    for (i = 0; i < P.loose.length; i++) {
      var ap = P.loose[i];
      if (ap.y > 0 || ap.vy > 0) { ap.vy -= 9 * dt; ap.y += ap.vy * dt; if (ap.y <= 0) { ap.y = 0; ap.vy = ap.vy < -0.8 ? -ap.vy * 0.35 : 0; } }
      ap.vx += (ax - 0.3 * ap.vx) * dt;
      ap.x += ap.vx * dt; ap.rot += ap.vx * dt / 0.035;
      floorL.push(ap);
    }
    /* ぶつかる（左から順に） */
    for (var pass = 0; pass < 2; pass++) {
      floorL.sort(function (a, b) { return a.x - b.x; });
      for (i = 0; i < floorL.length - 1; i++) {
        var a = floorL[i], b = floorL[i + 1];
        var wa = halfW(a), wb = halfW(b), ov = (a.x + wa) - (b.x - wb);
        if (ov <= 0) continue;
        /* 高くはねている物は上を通る */
        if (Math.abs(a.y - b.y) > Math.min(a.T.h, b.T.h) * 0.8) continue;
        var ma = Math.abs(a.T.kg) + 0.3, mb = Math.abs(b.T.kg) + 0.3;
        a.x -= ov * mb / (ma + mb); b.x += ov * ma / (ma + mb);
        var rel = a.vx - b.vx;
        if (rel > 0) {
          var e = 0.3, va = a.vx, vb = b.vx;
          a.vx = (ma * va + mb * vb - mb * e * (va - vb)) / (ma + mb);
          b.vx = (ma * va + mb * vb + ma * e * (va - vb)) / (ma + mb);
          if (rel > 0.55) {
            emit('knock', rel);
            hit(a, rel, ax); hit(b, rel, ax);
          }
        }
      }
    }
    /* かべ */
    for (i = 0; i < floorL.length; i++) {
      it = floorL[i];
      var w = halfW(it), lo = -1 + w, hi = 1 - w;
      if (it.x < lo || it.x > hi) {
        var imp = Math.abs(it.vx);
        it.x = U.clamp(it.x, lo, hi);
        var e2 = it.T.bouncy ? 0.75 : (it.T.round || it.type === 'apple') ? 0.35 : 0.12;
        it.vx = -it.vx * e2;
        if (imp > 0.5) { emit('bump', imp); hit(it, imp, ax); if (it.T.bouncy) { it.vy = Math.max(it.vy, imp * 0.6); it.y = Math.max(it.y, 0.01); } }
      }
    }
    /* 効果の時間 */
    for (i = P.fx.length - 1; i >= 0; i--) { P.fx[i].t += dt; if (P.fx[i].t > 1.4) P.fx.splice(i, 1); }
  };

  function hit(it, imp, ax) {
    if (!it.T) return;
    if (it.type === 'melon' && !it.cracked && imp > 1.1) {
      it.crack++;
      fx('crack', it.x, it.T.h * 0.6, it.crack);
      if (it.crack >= 4) { it.cracked = true; it.vx = 0; emit('crack'); emit('sticker', 'melon'); }
      else emit('thunk');
    }
    if (it.T.tall && !it.down && imp > 1.05) topple(it, it.vx >= 0 ? 1 : -1);
  }
  function topple(it, dir) {
    it.down = dir; it.tipT = 0;
    emit('topple', it.type);
    fx('puff', it.x, 0.05);
    if (it.T.spill && it.apples > 0) {
      /* りんごがこぼれる */
      for (var k = 0; k < it.apples; k++) {
        P.loose.push({ type: 'apple', T: { w: 0.034, h: 0.068, kg: 0.25, round: true }, x: U.clamp(it.x + dir * (0.12 + k * 0.05), -0.95, 0.95), vx: dir * (0.4 + Math.random() * 0.9), y: 0.05 + Math.random() * 0.1, vy: 0.6 + Math.random() * 0.8, rot: Math.random() * 6, down: 0, a: 0 });
      }
      it.apples = 0;
      if (P.stats) P.stats.spilled = true;
      emit('spill');
    }
  }
  P.topple = topple;

  /* ねこ：ふだんは うろうろ。かたむくと 高い方へ。大きくゆれると 乗っている人の頭にのる */
  function stepCat(it, dt, tilt, people) {
    var at = Math.abs(tilt);
    if (it.perch >= 0) {
      if (at < 0.08) it.calmT += dt; else it.calmT = 0;
      if (people && people[it.perch] !== undefined) it.x = people[it.perch];
      if (it.calmT > 1.6) { it.perch = -1; it.vy = 1.2; it.y = 0.3; emit('meow'); }
      return;
    }
    if (at > 0.27 && people && people.length && it.y < 0.02) {
      var best = 0, bd = 9;
      for (var i = 0; i < people.length; i++) { var d = Math.abs(people[i] - it.x); if (d < bd) { bd = d; best = i; } }
      it.perch = best; it.calmT = 0; emit('meow');
      fx('heart', it.x, 0.5);
      return;
    }
    it.goalT -= dt;
    if (at > 0.1) it.goal = tilt > 0 ? 0.8 : -0.8;   /* 高い方へ */
    else if (it.goalT <= 0) { it.goal = Math.random() * 1.6 - 0.8; it.goalT = 2 + Math.random() * 3; }
    var sp = at > 0.1 ? 0.7 : 0.25, dx = it.goal - it.x;
    if (it.y < 0.02) it.vx = Math.abs(dx) > 0.04 ? Math.sign(dx) * sp : it.vx * 0.8;
  }

  /* ---------- 山頂での判定 ---------- */
  /* もどり値：{ stars 1..3, kind: great/ok/meh/empty, n: 運んだ数 } */
  P.grade = function (arrSpeed) {
    var n = 0, i;
    for (i = 0; i < P.cab.length; i++) if (!(P.cab[i].cracked && P.cab[i].eat >= 1)) n++;
    var mess = P.mess();
    var bump = arrSpeed > 9;
    if (P.stats) P.stats.bumpArr = bump ? 1 : 0;
    if (n === 0) return { stars: 1, kind: 'empty', n: 0, mess: mess, bump: bump };
    var s;
    if (mess === 0 && n >= 3 && !bump) s = 3;
    else if (mess <= 1 && !(bump && mess > 0)) s = 2;
    else s = 1;
    if (s === 3 && P.stats && P.stats.safety) s = 2;
    return { stars: s, kind: s === 3 ? 'great' : s === 2 ? 'ok' : 'meh', n: n, mess: mess, bump: bump };
  };

  /* ---------- シール（見つけた結果）の保存 ---------- */
  P.STICKERS = ['great', 'ok', 'meh', 'empty', 'stall', 'safety', 'apples', 'melon', 'leaves', 'fog', 'glory', 'sunset', 'reverse', 'balloon', 'cat', 'pass'];
  var KEY = 'f39-ropeway-v2';
  P.save = { st: {}, days: 0, stars: 0, last: null };
  P.loadSave = function () {
    try {
      var s = g.localStorage && g.localStorage.getItem(KEY);
      if (s) { var o = JSON.parse(s); if (o && typeof o === 'object') { P.save.st = o.st || {}; P.save.days = o.days || 0; P.save.stars = o.stars || 0; P.save.last = o.last || null; } }
    } catch (e) { /* 保存できない時は そのまま */ }
  };
  P.writeSave = function () {
    try { if (g.localStorage) g.localStorage.setItem(KEY, JSON.stringify(P.save)); } catch (e) { /* なにもしない */ }
  };
  /* シールを得る（はじめてなら true） */
  P.award = function (id) {
    var first = !P.save.st[id];
    P.save.st[id] = (P.save.st[id] || 0) + 1;
    P.save.last = id;
    P.writeSave();
    return first;
  };
  P.loadSave();
})(window);
