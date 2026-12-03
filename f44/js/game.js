/* 飛行機の離陸 — 進行とさわり方
   荷物を積む → 滑走路へ → 走る → 飛び立つ → 雲の間へ。さわらなくても時間で進み、60秒以内に飛び立つ。
   さわり方で展開が変わる：
   ・どこを … 荷物のカート／飛行機／デッキの吹き流し／管制塔／雲／落ちた荷物／けん引車
   ・何回 …… 積む荷物の数（重いと長く走る・積みすぎると浮かずに端で止まる）、風の強さ、くぐる雲
   ・いつ …… 連打（荷物がこぼれる・曲がりきれない・けん引車が空回り）／長押し（がんばれ）／
              「いま！」の合図でさわる（大成功）／早すぎ（ぼよん）／強くはらい上げる（しっぽをこする）
   ・順番 …… 積んでから出発／雲をくぐる順番（あめ雲 → 虹。わた雲 → あめ雲 なら 二重の虹）
   イタズラ：走っているとき反対へはらう・管制塔をさわる（離陸をやめてバックでもどる）、風を逆にする。 */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, cam = AP.cam, PL = AP.plane, W = AP.world, SK = AP.sky, CL = AP.clouds;
  var D = U.DEG, PI = Math.PI;
  var G = AP.game = {};

  G.WINDS = [-8, 0, 5, 11, 17];       /* 風（m/s、西から東へ吹く向きが＋）。windLv -1（逆）・0（なし）・1（弱い）・2（ちょうどいい）・3（強い） */
  G.SUNS = [3.6, 5.6, 1.4, -2.4];     /* 回ごとの太陽の高さ（夕方 → 夕方の前 → 日の入り → 夜） */
  G.LOOP_AFTER = 78;                  /* 飛び立ってから、次の飛行機まで（秒） */
  var RT = 30;                        /* 誘導路から滑走路へ曲がる半径 */
  var livery = 0, seed0 = (Date.now() & 0xffff) >>> 0;
  /* 荷物の色 */
  var BAGC = [[0.86, 0.24, 0.2], [0.98, 0.78, 0.22], [0.24, 0.47, 0.88], [0.27, 0.72, 0.38], [0.96, 0.52, 0.16], [0.62, 0.38, 0.84], [0.96, 0.56, 0.72], [0.2, 0.72, 0.76]];
  var tmp = [0, 0, 0], tmp2 = [0, 0, 0], pp = {};

  function sfx(n, k) { if (AP.audio && AP.audio.sfx) AP.audio.sfx(n, k); }
  /* 少しあとで（ゲームの時間で） */
  var laters = [];
  function later(dt, fn) { laters.push({ t: G.t + dt, fn: fn }); }
  /* 結果（シール）を記録 */
  function award(k) { if (G.res[k]) return; G.res[k] = 1; if (AP.log) AP.log.award(k); }
  G.award = award;

  G.round = 0;
  G.init = function () {
    var r = G.round++, rnd = U.rng((seed0 + r * 7919) >>> 0), i;
    var fr = AP.param('round', ''), sr = fr !== '' ? parseInt(fr, 10) : r;
    G.sun0 = G.SUNS[((sr % 4) + 4) % 4] + (sr > 0 && fr === '' ? (rnd() - 0.5) * 0.6 : 0);
    var fw = AP.param('wind', '');
    G.windLv = fw !== '' ? U.clamp(parseInt(fw, 10), -1, 3) : r === 0 ? 1 : [0, 1, 1, 2, 2, 3][Math.floor(rnd() * 6)];
    G.wind = G.WINDS[G.windLv + 1]; G.windV = G.wind; G.gust = 0; W.windV = G.wind; W.gust = 0;
    var fb = AP.param('bags', '');
    G.cartN = fb !== '' ? U.clamp(parseInt(fb, 10), 0, 12) : r === 0 ? 9 : 7 + Math.floor(rnd() * 4);
    G.cartCols = [];
    for (i = 0; i < G.cartN; i++) G.cartCols.push(BAGC[Math.floor(rnd() * BAGC.length)]);

    G.t = 0; G.phase = 'wait'; G.taps = 0; G.rings = []; G.idle = 0; G.act = 99;
    G.v = 0; G.s = 0; G.n1 = 0.24; G.boost = 0; G.hold = 0; G.spool = 0; G.liftAt = -1; G.rotAt = -1; G.startAt = -1;
    G.gamma = 0; G.turnR = 0; G.rabbit = -1; G.fade = G.fade || 0; G.fadeDir = G.fadeDir || 0;
    G.dir = -1; G.straight = false; G.xE = 0; G.rollS0 = 0; G.rollX0 = 0; G.mdir = 0; G.mdirS = -1; G.tilt = 0;
    G.load = 0; G.loadIn = 0; G.loadCols = []; G.bags = []; G.lastLoad = -9; G.lastUl = -9; G.autoN = 0; G.userLoad = 0; G.spills = 0;
    G.doorOpen = 0; G.strained = 0;
    G.q = ''; G.bounces = 0; G.cueT = -1; G.rotMode = ''; G.bob = -1; G.scraped = 0; G.rev = 0; G.wave = 0;
    G.aborts = 0; G.heat = 0; G.towerFlash = 0;
    G.ex = 0; G.skid = null; G.lastPull = -9; G.pullV = 0; G.spin = 0;
    G.route = []; G.order = []; G.seen = { grey: 0, white: 0, pink: 0 }; G.tgtT = 0; G.freeHdg = null; G.picks = []; G.trail = 0;
    G.res = {}; G.fx = []; G.sparks = [];
    G.rainK = 0; G.rainAt = -1; G.rb = 0; G.rbDouble = false; G.rbAward = 0; G.rbHold = 0; G.look = 0; G.drizzle = 0;
    G.lok = 0; G.gest = null; G.pend = -1; G.windN = 0; G.sunLate = 0; G.rbHoldDone = 0; laters.length = 0;
    if (AP.log) AP.log.newRound();
    PL.init(livery++);
    /* 停止線の手前で、滑走路の方（北）を向いて待っている */
    G.x0 = W.CX; G.z0 = W.HZ - 4 - 33;
    PL.x = G.x0; PL.z = G.z0; PL.y = 0; PL.hdg = 0; PL.pitch = 0; PL.roll = 0;
    PL.lights.strobe = 0; PL.lights.land = 0; PL.lights.taxi = 1;
    for (i = 0; i < W.stopBar.length; i++) W.stopBar[i].on = 1;
    G.sunEl = G.sun0;
    SK.update(G.sunEl);
    /* カメラは飛行機を見ている */
    G.camYaw = Math.atan2(PL.x - cam.x, PL.z - cam.z) - 2 * D; G.camPitch = -1.2 * D;
    var d0 = Math.sqrt((PL.x - cam.x) * (PL.x - cam.x) + (PL.z - cam.z) * (PL.z - cam.z));
    G.camZoom = U.clamp(0.46 * cam.W / (62 * cam.f0 / d0), 1.05, 3.0);
    var tall0 = U.sat((cam.H / cam.W - 1) / 0.5);
    G.camPitch = Math.atan2(PL.y + 4.5 - cam.y, d0) + Math.atan((0.1 + 0.1 * tall0) * cam.H / (cam.f0 * G.camZoom));
    G.sLine = (W.RZ - RT) - G.z0;          /* まっすぐ北へ */
    G.sArc = G.sLine + Math.PI / 2 * RT;   /* 左へ曲がって滑走路の上へ */
    /* 荷物のカート：飛行機の左（こちら側）の前のほうへ、うしろから走ってくる */
    PL.axes();
    G.cart = { x: 0, z: 0, hdg: PL.hdg, vis: 0, mode: 'off', t: 0, dur: 1, p0: [0, 0], p1: [0, 0] };
    PL.toWorld(-34, 0, -20, tmp); G.cart.x = tmp[0]; G.cart.z = tmp[2];
    PL.toWorld(16, 0, -20, tmp); vehTo(G.cart, tmp[0], tmp[2], 2.2, 'in');
    G.tug = { x: 0, z: 0, hdg: 0, vis: 0, mode: 'off', t: 0, dur: 1, p0: [0, 0], p1: [0, 0] };
    CL.placePlay(-1, -330);
    if (r > 0) CL.bakeAll();
  };

  /* ---------- 車（カート・けん引車） ---------- */
  function vehTo(v, x1, z1, dur, mode) { v.p0 = [v.x, v.z]; v.p1 = [x1, z1]; v.t = 0; v.dur = dur; v.mode = mode; }
  function updVeh(v, dt) {
    if (!v || v.mode === 'off' || v.mode === 'stay') return;
    v.t += dt;
    var k = U.easeInOut(v.t / v.dur);
    v.x = U.lerp(v.p0[0], v.p1[0], k); v.z = U.lerp(v.p0[1], v.p1[1], k);
    v.vis = v.mode === 'in' ? Math.min(1, v.t / 0.5) : 1 - U.sstep(0.55, 1, v.t / v.dur);
    v.moving = 1;
    if (v.t >= v.dur) { v.moving = 0; if (v.mode === 'in') { v.mode = 'stay'; v.vis = 1; } else { v.mode = 'off'; v.vis = 0; } }
  }
  /* カートの上の荷物の置き場所（3つずつ2列、6こで1段） */
  G.cartSlot = function (i, out) {
    var c = G.cart, sh = Math.sin(c.hdg), ch = Math.cos(c.hdg);
    var u = -2.7 + (i % 3) * 2.7, w = (Math.floor(i / 3) % 2 ? 0.95 : -0.95), v = 2.25 + Math.floor(i / 6) * 1.75;
    out[0] = c.x + sh * u + ch * w; out[1] = v; out[2] = c.z + ch * u - sh * w;
    return out;
  };
  /* 貨物室の扉（機体の左・前のほう） */
  function doorPos(out) { PL.axes(); PL.toWorld(12.2, 4.1, -2.3, out); out[1] -= PL.sink; return out; }
  G.doorPos = doorPos;

  /* ---------- 荷物 ---------- */
  function bagFly(p0, p1, h, dur, col, end, spin) {
    var b = { s: 'fly', p0: p0.slice(), p1: p1.slice(), h: h, t: 0, dur: dur, col: col, end: end, spin: spin || 0, rot: 0, x: p0[0], y: p0[1], z: p0[2], hop: 0 };
    G.bags.push(b); return b;
  }
  function toCartCount() { var n = 0; for (var i = 0; i < G.bags.length; i++) if (G.bags[i].s === 'fly' && G.bags[i].end === 'cart') n++; return n; }
  function flyingCount(end) { var n = 0; for (var i = 0; i < G.bags.length; i++) if (G.bags[i].s === 'fly' && (!end || G.bags[i].end === end)) n++; return n; }
  function groundAround(x, z, out) {
    var a = Math.random() * PI * 2, r = 4 + Math.random() * 4;
    out[0] = x + Math.cos(a) * r; out[1] = 0.55; out[2] = z - Math.abs(Math.sin(a)) * r - 2;
    return out;
  }
  function updBags(dt) {
    for (var i = G.bags.length - 1; i >= 0; i--) {
      var b = G.bags[i];
      if (b.hop > 0) b.hop = Math.max(0, b.hop - dt);
      if (b.s !== 'fly') continue;
      b.t += dt;
      var k = U.sat(b.t / b.dur);
      b.x = U.lerp(b.p0[0], b.p1[0], k); b.z = U.lerp(b.p0[2], b.p1[2], k);
      b.y = U.lerp(b.p0[1], b.p1[1], k) + b.h * 4 * k * (1 - k);
      b.rot += b.spin * dt;
      if (k >= 1) {
        if (b.end === 'plane') { G.loadIn++; G.bags.splice(i, 1); sfx('in'); }
        else if (b.end === 'cart') { G.cartN++; G.cartCols.push(b.col); G.bags.splice(i, 1); }
        else { b.s = 'ground'; b.y = 0.55; b.rot = (b.spin > 0 ? 1 : -1) * (0.3 + Math.random() * 0.5); puff(b.x, 0.3, b.z, 'dust', 1.2, 1.0, 0, 0.6, 0, 0.5); }
      }
    }
  }
  G.loadBag = function (auto) {
    if (G.phase !== 'wait' || G.cart.mode !== 'stay' || G.cartN <= 0) return false;
    G.cartN--;
    var col = G.cartCols.pop() || BAGC[0];
    G.cartSlot(G.cartN, tmp);
    /* 前の荷物がまだ飛んでいるうちに、もう一つ（連打） → こぼれて散らかる */
    var quick = !auto && G.t - G.lastLoad < 0.32;
    G.lastLoad = G.t;
    if (quick) {
      bagFly(tmp, groundAround(G.cart.x, G.cart.z, tmp2), 2.4, 0.7, col, 'ground', (Math.random() < 0.5 ? -1 : 1) * 8);
      G.spills++; award('spill'); sfx('spill');
    } else {
      bagFly(tmp, doorPos(tmp2), 4.5, 0.7, col, 'plane', 1.2);
      G.load++; G.loadCols.push(col); sfx('load');
      if (G.load >= 8 && !G.strained) { G.strained = 1; later(0.6, function () { sfx('strain'); }); }
    }
    if (!auto) { G.userLoad++; G.act = 0; }
    return true;
  };
  /* 落ちた荷物をさわる → カートへ ぴょん（カートがいないときは、その場で ぴょん） */
  G.pickBag = function (b) {
    if (!b || b.s !== 'ground') return false;
    if (!G.cart || G.cart.mode !== 'stay') { b.hop = 0.45; sfx('pick'); return true; }
    b.s = 'fly'; b.p0 = [b.x, b.y, b.z]; b.p1 = G.cartSlot(G.cartN + toCartCount(), [0, 0, 0]);
    b.t = 0; b.dur = 0.55; b.h = 2.8; b.end = 'cart'; b.spin = 4;
    sfx('pick'); G.act = 0;
    return true;
  };
  /* 地面の荷物を、ぜんぶカートへ（カートが帰るとき） */
  function tidyBags() {
    var n = 0;
    for (var i = 0; i < G.bags.length; i++) {
      var b = G.bags[i];
      if (b.s !== 'ground') continue;
      b.s = 'fly'; b.p0 = [b.x, b.y, b.z]; b.p1 = G.cartSlot(G.cartN + toCartCount() + n, [0, 0, 0]);
      b.t = -0.15 * n; b.dur = 0.6; b.h = 2.8; b.end = 'cart'; b.spin = 4; n++;
    }
  }
  G.unloadBag = function (auto) {
    if (G.phase !== 'unload' || G.cart.mode !== 'stay' || G.load <= G.lok) return false;
    var quick = !auto && G.t - G.lastUl < 0.3;
    G.lastUl = G.t;
    G.load--; G.loadIn = Math.max(0, G.loadIn - 1);
    var col = G.loadCols.pop() || BAGC[2];
    doorPos(tmp);
    if (quick) { bagFly(tmp, groundAround(tmp[0], tmp[2] - 3, tmp2), 2.2, 0.7, col, 'ground', 8); G.spills++; award('spill'); sfx('spill'); }
    else { bagFly(tmp, G.cartSlot(G.cartN + toCartCount(), tmp2), 4, 0.7, col, 'cart', -1.2); sfx('load'); }
    if (!auto) G.act = 0;
    return true;
  };

  /* ---------- 出発 ---------- */
  G.depart = function () {
    if (G.phase !== 'wait') return false;
    G.phase = 'taxi'; G.startAt = G.t;
    /* 「滑走路に入ってよい」：停止線の赤い灯が消える */
    for (var i = 0; i < W.stopBar.length; i++) W.stopBar[i].on = 0;
    if (G.doorOpen) sfx('door');
    G.doorOpen = 0;
    /* カートは帰っていく（落ちた荷物も拾っていく） */
    if (G.cart.mode !== 'off') {
      tidyBags();
      PL.axes(); PL.toWorld(-34, 0, -30, tmp);
      vehTo(G.cart, tmp[0], tmp[2], 4.2, 'out');
    }
    if (AP.audio) AP.audio.go();
    return true;
  };

  /* ---------- 地上の道 ---------- */
  function pathAt(s) {
    if (s <= G.sLine) return [G.x0, G.z0 + s, 0];
    if (s <= G.sArc) {
      var a = (s - G.sLine) / RT, cx = G.x0 - RT, cz = W.RZ - RT;
      return [cx + RT * Math.cos(a), cz + RT * Math.sin(a), -a];
    }
    return [G.x0 - RT - (s - G.sArc), W.RZ, -Math.PI / 2];
  }
  function setGround() {
    if (G.straight) { PL.x = G.xE + G.dir * G.s; PL.z = W.RZ; PL.hdg = G.dir < 0 ? -PI / 2 : PI / 2; }
    else { var p = pathAt(G.s); PL.x = p[0]; PL.z = p[1]; PL.hdg = p[2]; }
    PL.y = 0;
  }
  function engineTo(target, rate, dt) { G.n1 += (target - G.n1) * (1 - Math.exp(-dt * rate)); }
  G.VR = function () { return 58 + 2.6 * G.load; };                   /* 機首を上げる速さ（空気に対して）：重いほど速く走らないといけない */
  function head() { return G.dir < 0 ? G.wind : -G.wind; }            /* 向かい風 */
  G.air = function () { return G.v + head(); };
  G.DEC = 450;                        /* 滑走路の端から このきょりまでに浮けないと、止まる */
  function pastDecision() { return G.dir < 0 ? PL.x < W.RX0 + G.DEC : PL.x > W.RX1 - G.DEC; }
  /* 荷物 L こで、向かい風 hw のときに走るきょり（だいたい） */
  function accel(L) { return 5.2 - 0.18 * L; }                     /* 重いほど、ゆっくり速くなる */
  function distFor(L, hw) { var vr = 57 + 2.6 * L - hw, a = accel(L); return vr * vr / (2 * a) + 40; }

  /* ---------- 地上を走る ---------- */
  function updTaxi(dt) {
    var onArc = G.s > G.sLine - 12;
    var vt = (onArc ? 6 : 7) + G.boost * 3.2;
    if (G.ex >= 2) vt = Math.min(vt, 9);
    G.v += U.clamp(vt - G.v, -1.2 * dt, 1.4 * dt);
    G.n1 = U.approach(G.n1, G.v < vt - 0.5 ? 0.36 : 0.27, 1.5, dt);
    G.s += G.v * dt;
    /* 速すぎると、前のタイヤが きゅっ（気をつけて の合図） */
    if (G.v > 10 && Math.random() < dt * 5) { PL.axes(); PL.toWorld(27.6, 0.4, 0, tmp); puff(tmp[0], 0.4, tmp[2], 'white', 0.8, 0.8, 0, 0.5, 0, 0.45); }
    /* 滑走路に入るとき：着陸灯とストロボをつける */
    if (G.s > G.sLine - 10) { PL.lights.land = Math.min(1, PL.lights.land + dt * 2); PL.lights.strobe = 1; }
    /* 速すぎるまま曲がろうとすると、曲がりきれずに草の上へ */
    if (G.s >= G.sLine && G.s < G.sLine + 3 && G.v > 11.5 && G.ex < 2) { startSkid(); return; }
    if (G.s >= G.sArc - 4) startRoll();
    setGround();
    PL.roll = Math.sin(G.t * 7.3) * 0.0012 * U.sat(G.v / 40);
    PL.pitch = U.approach(PL.pitch, 0, 4, dt);
  }
  function startRoll() {
    G.phase = 'roll'; G.spool = 0; G.cueT = -1; G.bob = -1; G.rollS0 = G.s; G.rollX0 = PL.x; G.cueX = -1;
  }
  function restartRoll() {
    G.phase = 'roll'; G.spool = 0; G.cueT = -1; G.bob = -1; G.boost = 0; G.rev = 0; G.v = 0; G.rotMode = ''; G.cueX = -1;
  }

  /* 曲がりきれない：大きな円を描いて、機首が草の上へ */
  function startSkid() {
    G.phase = 'skid'; G.ex++;
    G.skid = { a: 0, v: G.v, R: 58, cx: G.x0 - 58, cz: W.RZ - RT };
    sfx('scrape');
  }
  function skidPos() { var k = G.skid; PL.x = k.cx + k.R * Math.cos(k.a); PL.z = k.cz + k.R * Math.sin(k.a); PL.hdg = -k.a; PL.y = 0; }
  function noseInGrass() { return PL.z + Math.cos(PL.hdg) * 30 > W.RZ + W.RW / 2 + 8; }
  function updSkid(dt) {
    var k = G.skid;
    k.v = Math.max(0, k.v - 1.7 * dt); k.a += k.v / k.R * dt;
    skidPos();
    G.v = k.v;
    G.n1 = U.approach(G.n1, 0.26, 2, dt);
    PL.axes();
    if (k.v > 3 && Math.random() < dt * 10) { PL.toWorld(0.2, 0.4, Math.random() < 0.5 ? 4.9 : -4.9, tmp); puff(tmp[0], 0.4, tmp[2], 'white', 1.0, 1.0, 0, 0.6, 0, 0.5); }
    var gr = noseInGrass();
    if (gr && k.v > 0.5 && Math.random() < dt * 14) { PL.toWorld(27.6, 0.3, 0, tmp); puff(tmp[0], 0.3, tmp[2], Math.random() < 0.5 ? 'grass' : 'dust', 1.0, 1.1, (Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3, 0.7); }
    G.tilt = U.approach(G.tilt, gr ? 1 : 0, 3, dt);
    tiltPose(dt);
    if (k.v <= 0) {
      G.phase = 'stuck'; award('grass'); sfx('puff');
      /* けん引車が前から来る */
      PL.axes(); PL.toWorld(90, 0, 0, tmp); G.tug.x = tmp[0]; G.tug.z = tmp[2]; G.tug.hdg = PL.hdg + PI;
      PL.toWorld(39, 0, 0, tmp); vehTo(G.tug, tmp[0], tmp[2], 3.2, 'in');
    }
  }
  function tiltPose(dt) {
    PL.pitch = U.approach(PL.pitch, -3.2 * D * G.tilt, 4, dt);
    PL.roll = U.approach(PL.roll, 2.4 * D * G.tilt, 4, dt);
  }
  /* けん引車で引きもどす：ゆっくり・トン、トン、とさわるとよく進む。連打すると空回り */
  G.pull = function () {
    if (G.phase !== 'stuck' || G.tug.mode !== 'stay') return false;
    if (G.t - G.lastPull < 0.3) {
      G.lastPull = G.t; G.spin = 0.7; sfx('spin');
      for (var i = 0; i < 3; i++) { tugWheel(tmp); puff(tmp[0], 0.4, tmp[2], i % 2 ? 'grass' : 'dust', 0.9, 0.9, (Math.random() - 0.5) * 4, 2, (Math.random() - 0.5) * 4, 0.7); }
      return true;
    }
    G.lastPull = G.t; G.pullV = Math.min(16, G.pullV + 12); sfx('pull'); G.act = 0;
    return true;
  };
  function tugWheel(out) { var t = G.tug, sh = Math.sin(t.hdg), ch = Math.cos(t.hdg), w = Math.random() < 0.5 ? 1.4 : -1.4; out[0] = t.x - sh * 1.6 + ch * w; out[1] = 0.4; out[2] = t.z - ch * 1.6 - sh * w; return out; }
  function updStuck(dt) {
    G.n1 = U.approach(G.n1, 0.25, 2, dt);
    if (G.tug.mode === 'stay') {
      if (G.act > 3.5) G.pullV = Math.max(G.pullV, 3.6);
      G.skid.a = Math.max(0, G.skid.a - G.pullV * dt / G.skid.R);
      G.pullV = U.approach(G.pullV, 0, 2.5, dt);
      skidPos();
      PL.axes(); PL.toWorld(39, 0, 0, tmp); G.tug.x = tmp[0]; G.tug.z = tmp[2]; G.tug.hdg = PL.hdg + PI;
      if (G.pullV > 3 && Math.random() < dt * 4) { PL.toWorld(27.6, 0.3, 0, tmp); if (noseInGrass()) puff(tmp[0], 0.3, tmp[2], 'grass', 0.8, 0.8, 0, 1, 0, 0.5); }
      if (G.skid.a <= 0) {
        /* もどった！ けん引車は帰り、もう一度ゆっくり曲がる */
        G.phase = 'taxi'; G.s = G.sLine; G.v = 1.5; G.boost = 0; G.skid = null;
        PL.axes(); PL.toWorld(110, 0, 20, tmp); vehTo(G.tug, tmp[0], tmp[2], 4, 'out');
        sfx('ok');
        for (var i = 0; i < 5; i++) { PL.toWorld(27.6 - i * 0.2, 0.6, (Math.random() - 0.5) * 2, tmp); puff(tmp[0], 0.6, tmp[2], 'grass', 0.6, 1.2, 0, 0.2, 0, 0.6); }
      }
    }
    G.spin = Math.max(0, G.spin - dt);
    G.tilt = U.approach(G.tilt, noseInGrass() ? 1 : 0, 2, dt);
    tiltPose(dt);
  }

  /* ---------- 離陸滑走 ---------- */
  function updRoll(dt) {
    var ph = G.phase;
    G.spool += dt;
    var tgt = G.spool < 1.6 ? 0.55 : 1.0;
    engineTo(Math.min(1.04, tgt + 0.04 * G.hold), 1.6, dt);
    var eff = (G.n1 - 0.25) / 0.75;
    var a = accel(G.load) * eff * (1 + 0.22 * G.boost + 0.2 * G.hold) - 0.00011 * G.v * G.v - 0.12;
    G.v += a * dt; G.s += G.v * dt;
    PL.lights.land = 1; PL.lights.taxi = 1; PL.lights.strobe = 1;
    var VR = G.VR(), air = G.air();
    if (ph === 'roll') {
      if (G.cueT < 0 && air >= VR - 1) { G.cueT = G.t; G.cueX = Math.abs(PL.x - G.rollX0); sfx('cue'); }
      if (G.cueT >= 0) { if (G.t - G.cueT > 2.4 || air > VR + 7) rotate('ok'); }
      else if (pastDecision()) { overrun(); }
      /* 機首：早すぎた「ぼよん」、重いときは上がりかけてもどる */
      var pt = 0;
      if (G.bob >= 0) {
        G.bob += dt; pt = 3.2 * D * Math.sin(PI * Math.min(1, G.bob / 0.9));
        if (G.bob > 0.9) { G.bob = -1; PL.axes(); PL.toWorld(27.6, 0.4, 0, tmp); puff(tmp[0], 0.4, tmp[2], 'white', 1.2, 1.0, 0, 0.6, 0, 0.6); }
      }
      if (G.load >= 7 && air > VR * 0.86) pt = Math.max(pt, 0.9 * D * (0.5 + 0.5 * Math.sin(G.t * 5)));
      PL.pitch = U.approach(PL.pitch, pt, 9, dt);
    } else if (ph === 'rotate') {
      var over = G.rotMode === 'over', rate = over ? 7 : G.rotMode === 'great' ? 3.4 : 3.0, mx = over ? 11.8 : 8.6;
      PL.pitch = Math.min(mx * D, PL.pitch + rate * D * dt);
      if (over && PL.pitch > 10.6 * D && !G.scraped) {
        /* しっぽが地面に ちょっとこすれる（しゅっ） */
        G.scraped = 1; sfx('scrape');
        PL.axes();
        for (var i = 0; i < 6; i++) { PL.toWorld(-26 - i * 0.6, 0.3, (Math.random() - 0.5) * 1.5, tmp); puff(tmp[0], 0.3, tmp[2], 'white', 1.2, 1.3, (Math.random() - 0.5) * 3, 1.2, (Math.random() - 0.5) * 3, 0.65); }
      }
      if (PL.pitch >= (over ? 10.9 : 7.6) * D && air >= VR + 3) { liftoff(); return; }
    }
    setGround();
    /* 走っているとき少しゆれる。強い風だと横にゆれる。重いとがたがた */
    var sway = Math.sin(G.t * 7.3) * 0.0012 * U.sat(G.v / 40);
    if (G.windLv === 3) sway += Math.sin(G.t * 2.7) * 1.3 * D * U.sat(G.v / 30);
    if (G.load >= 8) sway += Math.sin(G.t * 19) * 0.25 * D * U.sat(G.v / 20);
    PL.roll = sway;
  }
  function rotate(mode) {
    if (G.phase !== 'roll') return false;
    G.phase = 'rotate'; G.rotAt = G.t; G.rotMode = mode; G.cueT = -1;
    if (mode === 'great') { sfx('great'); sparkBurst(14); }
    return true;
  }
  G.rotate = rotate;
  /* 「いま！」の前に引いてしまった → 機首が ぼよん と上がってもどる */
  function earlyPull() {
    if (G.phase !== 'roll' || G.cueT >= 0 || G.bob >= 0) return false;
    if (G.air() < G.VR() * 0.72) return false;
    G.bob = 0; G.bounces++; G.v = Math.max(0, G.v - 1.5); sfx('bounce');
    return true;
  }
  G.earlyPull = earlyPull;

  /* イタズラ：離陸をやめる → ブレーキ・逆噴射 → 止まって、バックでもどる */
  G.abortRoll = function () {
    if (G.phase !== 'roll' || G.v < 6) return false;
    /* 3回やめたら、もうやめない（そのまま飛ぶ） */
    if (G.aborts >= 3) { G.boost = Math.min(1.5, G.boost + 0.5); return false; }
    G.phase = 'abort'; G.aborts++; G.heat += 1; G.stopT = 0; G.cueT = -1; G.bob = -1; G.hold = 0;
    award('abort'); sfx('abort');
    PL.axes();
    for (var i = 0; i < 6; i++) { PL.toWorld(0.2, 0.4, i % 2 ? 4.9 : -4.9, tmp); puff(tmp[0], 0.4, tmp[2], 'white', 1.0, 1.2, 0, 0.8, 0, 0.55); }
    return true;
  };
  function revPuffs(dt, k) {
    if (Math.random() > dt * 12 * k) return;
    var ax = PL.axes(), side = Math.random() < 0.5 ? 1 : -1;
    PL.toWorld(11, 2.9, 9.7 * side + side * 2, tmp);
    var sp = 9 + Math.random() * 4;
    puff(tmp[0], tmp[1], tmp[2], 'rev', 1.2, 1.0, ax.F[0] * sp + ax.R[0] * side * 4, 0.6, ax.F[2] * sp + ax.R[2] * side * 4, 0.35);
  }
  function updAbort(dt) {
    G.rev = 1; engineTo(0.72, 2, dt);
    if (G.v > 0) {
      G.v = Math.max(0, G.v - 4.4 * dt); G.s += G.v * dt;
      PL.pitch = U.approach(PL.pitch, -0.9 * D, 5, dt);
    } else {
      G.stopT += dt; PL.pitch = U.approach(PL.pitch, 0, 3, dt);
      if (G.stopT > 0.9) { G.phase = 'back'; G.beep = 0; }
    }
    revPuffs(dt, 1);
    setGround();
  }
  function updBack(dt) {
    var s0 = G.rollS0, rem = G.s - s0;
    var vt = -Math.min(20, Math.max(2, rem * 0.5));
    G.v = U.approach(G.v, vt, 1.6, dt);
    G.s += G.v * dt; engineTo(0.6, 1.5, dt); G.rev = 1;
    revPuffs(dt, 0.8);
    G.beep -= dt; if (G.beep <= 0) { G.beep = 1.1; sfx('back'); }
    if (G.s <= s0 + 0.3) {
      G.s = s0; G.v = 0; G.rev = 0;
      if (G.heat > 1.4) { G.phase = 'cool'; } else restartRoll();
    }
    setGround();
  }
  /* ブレーキが熱くなった：ゆげがでる。ふーふー（さわる）と早くさめる */
  function updCool(dt) {
    G.heat = Math.max(0, G.heat - 0.1 * dt);
    engineTo(0.27, 1.5, dt);
    if (Math.random() < dt * 8 * G.heat) { PL.axes(); PL.toWorld(0.2, 0.8, Math.random() < 0.5 ? 4.9 : -4.9, tmp); puff(tmp[0], 0.8, tmp[2], 'steam', 0.9, 1.6, 0, 1.6, 0, 0.5); }
    if (G.heat < 0.9) restartRoll();
    setGround();
  }
  G.blow = function () {
    if (G.phase !== 'cool') return false;
    G.heat = Math.max(0, G.heat - 0.14); sfx('fuu');
    PL.axes(); PL.toWorld(0.2, 1, -6.5, tmp); puff(tmp[0], 1, tmp[2], 'white', 1.4, 0.8, 0, 0.5, -2, 0.4);
    return true;
  };

  /* 失敗：荷物が重すぎて浮かない → 端の手前でブレーキ → 止まる（ぷしゅー・傾く・扉があいて荷物が1つ落ちる） */
  function overrun() { G.phase = 'overrun'; G.ovT = 0; G.cueT = -1; sfx('strain'); if (G.windLv < 0) award('tail'); }
  function updOverrun(dt) {
    G.ovT += dt;
    var xStop = G.dir < 0 ? W.RX0 + 85 : W.RX1 - 70;
    if (G.ovT < 0.9) {
      engineTo(1, 1.6, dt);
      var eff = (G.n1 - 0.25) / 0.75;
      G.v += (accel(G.load) * eff - 0.00011 * G.v * G.v - 0.12) * dt;
      PL.pitch = 2.2 * D * Math.sin(PI * G.ovT / 0.9);
    } else {
      G.rev = 1; engineTo(0.78, 2, dt);
      var rem = (PL.x - xStop) * -G.dir;
      var dec = rem < 10 ? 8.5 : U.clamp(G.v * G.v / (2 * rem), 2.5, 8.5);
      G.v = Math.max(0, G.v - dec * dt);
      PL.pitch = U.approach(PL.pitch, -1.0 * D, 3, dt);
      revPuffs(dt, 0.7);
      if (G.v > 8 && Math.random() < dt * 4) { PL.axes(); PL.toWorld(0.2, 0.4, Math.random() < 0.5 ? 4.9 : -4.9, tmp); puff(tmp[0], 0.4, tmp[2], 'white', 1, 1, 0, 0.5, 0, 0.45); }
      if (G.v <= 0.05) stopHeavy();
    }
    G.s += G.v * dt; setGround();
  }
  function stopHeavy() {
    G.phase = 'stopped'; G.stT = 0; G.v = 0; G.rev = 0;
    if (G.windLv >= 0 || G.load >= 6) award('heavy');
    sfx('puff');
    PL.axes();
    for (var i = 0; i < 10; i++) { PL.toWorld(0.2 + (Math.random() - 0.5) * 2, 0.6, i % 2 ? 4.9 : -4.9, tmp); puff(tmp[0], 0.6, tmp[2], 'steam', 1.3, 2.2, (Math.random() - 0.5) * 2, 1.4, (Math.random() - 0.5) * 2, 0.6); }
    /* 扉が ぱかっ とあいて、荷物が1つ ころん */
    G.doorOpen = 1;
    if (G.load > 0) {
      G.load--; G.loadIn = Math.max(0, G.loadIn - 1);
      var col = G.loadCols.pop() || BAGC[0];
      var p0 = doorPos([0, 0, 0]), p1 = PL.toWorld(13, 0.55, -7.5, [0, 0, 0]);
      later(0.5, function () { bagFly(p0, p1, 1.6, 0.7, col, 'ground', 6); sfx('spill'); });
      sfx('door');
    }
  }
  function updStopped(dt) {
    G.stT += dt; engineTo(0.26, 1.5, dt);
    PL.pitch = U.approach(PL.pitch, -1.5 * D, 3, dt);
    PL.roll = U.approach(PL.roll, -1.0 * D, 3, dt);
    if (Math.random() < dt * 5 * U.sat(1 - G.stT / 5)) { PL.axes(); PL.toWorld(0.2, 0.7, Math.random() < 0.5 ? 4.9 : -4.9, tmp); puff(tmp[0], 0.7, tmp[2], 'steam', 1, 1.8, 0, 1.4, 0, 0.45); }
    if (G.stT > 1.8) startUnload();
  }
  /* 積み直し：飛行機をさわると、荷物が1つずつカートへ */
  function startUnload() {
    G.phase = 'unload'; G.lastUl = G.t; G.act = 0;
    var hw = -G.dir < 0 ? G.wind : -G.wind, L;
    for (L = G.load - 2; L > 0; L--) if (distFor(L, hw) < 690) break;
    G.lok = Math.max(0, L);
    PL.axes();
    G.cart.hdg = PL.hdg;
    PL.toWorld(-40, 0, -20, tmp); G.cart.x = tmp[0]; G.cart.z = tmp[2];
    PL.toWorld(16, 0, -20, tmp); vehTo(G.cart, tmp[0], tmp[2], 3.2, 'in');
  }
  function updUnload(dt) {
    engineTo(0.26, 1.5, dt);
    PL.pitch = U.approach(PL.pitch, -0.6 * D * U.sat((G.load - G.lok) / 3), 2, dt);
    PL.roll = U.approach(PL.roll, -0.5 * D * U.sat((G.load - G.lok) / 3), 2, dt);
    if (G.cart.mode === 'stay' && G.load > G.lok && G.act > 4 && G.t - G.lastUl > 1.3) G.unloadBag(true);
    if (G.load <= G.lok && G.cart.mode === 'stay' && !flyingCount('cart')) {
      G.phase = 'ready'; G.rdT = 0; G.doorOpen = 0; sfx('ok');
      tidyBags();
    }
  }
  function updReady(dt) {
    G.rdT += dt; engineTo(0.3, 1.5, dt);
    PL.pitch = U.approach(PL.pitch, 0, 3, dt); PL.roll = U.approach(PL.roll, 0, 3, dt);
    if (G.rdT > 0.9 && G.cart.mode === 'stay' && !flyingCount('cart')) { PL.axes(); PL.toWorld(-40, 0, -30, tmp); vehTo(G.cart, tmp[0], tmp[2], 4, 'out'); }
    if (G.rdT > 2.2 && G.cart.mode !== 'stay') startTurn();
  }
  /* 向きを変えて、反対の向きへ飛び立つ */
  function startTurn() {
    G.phase = 'turn'; G.tnT = 0; G.hdg0 = PL.hdg; G.xE = PL.x;
    CL.placePlay(-G.dir, -G.dir > 0 ? -380 : -330, true);
  }
  function updTurn(dt) {
    G.tnT += dt;
    var k = U.easeInOut(G.tnT / 5.5);
    PL.hdg = G.hdg0 - PI * k;
    engineTo(0.42, 1.5, dt);
    PL.pitch = U.approach(PL.pitch, 0, 3, dt); PL.roll = U.approach(PL.roll, 0, 3, dt);
    if (G.tnT >= 5.5) {
      G.dir = -G.dir; G.straight = true; G.s = 0; G.rollS0 = 0; G.rollX0 = G.xE;
      G.bounces = 0; G.scraped = 0; restartRoll(); setGround();
    }
  }

  /* ---------- 飛び立つ ---------- */
  function liftoff() {
    G.phase = 'climb'; G.liftAt = G.t; G.liftX = PL.x;
    if (AP.audio) AP.audio.lift();
    /* 「いま！」が出るまでに走ったきょりで、軽い・ふつう・ぎりぎり */
    var dist = G.cueX >= 0 ? G.cueX : Math.abs(PL.x - G.rollX0), k;
    if (G.load <= 1 && dist < 400) k = 'light';
    else if (G.scraped) k = 'scrape';
    else if (G.bounces > 0) k = 'meh';
    else if (dist > 570) k = 'barely';
    else if (G.rotMode === 'great') k = 'great';
    else k = 'ok';
    G.q = k; award(k);
    if (k !== 'great') sfx(k === 'ok' || k === 'light' ? 'ok' : 'bounce');
    if (G.windLv === 3) award('gust');
    if (G.windLv < 0) award('tail');
    if (G.sunEl < -1.5) award('night');
    if (G.straight) award('east');
  }
  function updClimb(dt) {
    var ta = G.t - G.liftAt;
    G.n1 = U.approach(G.n1, ta > 40 ? 0.88 : 0.98, 0.3, dt);
    PL.pitch = U.approach(PL.pitch, (ta < 30 ? 15 : 12) * D, 0.55, dt);
    var c = G.route.length ? CL.play[G.route[0]] : null;
    var gT = (ta < 30 ? 8.2 : 6.5) * D, hdgDes;
    if (c) {
      var hx = c.x - PL.x, hz = c.z - PL.z, hd = Math.sqrt(hx * hx + hz * hz);
      hdgDes = Math.atan2(hx, hz);
      gT = U.clamp(Math.atan2(c.y + c.hm * 0.45 - PL.y, Math.max(250, hd)) * 1.4, -8 * D, 12 * D);
      G.tgtT += dt;
      if (G.tgtT > 45) { G.route.shift(); G.tgtT = 0; }
    } else if (G.freeHdg !== null) hdgDes = G.freeHdg;
    else hdgDes = G.dir < 0 ? (ta < 15 ? -PI / 2 : -112 * D) : (ta < 15 ? PI / 2 : 100 * D);
    if (ta > 6 && PL.y < 60) gT = Math.max(gT, 3 * D);
    G.gamma = U.approach(G.gamma, gT, 0.45, dt);
    G.v = U.approach(G.v, c ? 85 : ta < 25 ? 90 : 118, 0.12, dt);
    var rmax = (c ? 10 : 1.05) * D;
    var rate = U.clamp(U.adiff(hdgDes, PL.hdg) * 0.7, -rmax, rmax) * U.sat(ta / 3);
    G.turnR = U.approach(G.turnR, rate, 1.5, dt);
    PL.hdg += G.turnR * dt;
    var rollT = U.clamp(G.turnR * 14, -32 * D, 32 * D);
    /* 大成功：翼をふって バイバイ */
    if (G.q === 'great' && ta > 5 && ta < 9.4) rollT += Math.sin((ta - 5) / 2.2 * 2 * PI) * 12 * D;
    /* さわると 翼をふる */
    if (G.wave > 0) { G.wave = Math.max(0, G.wave - dt); rollT += Math.sin((2.2 - G.wave) / 1.1 * 2 * PI) * 9 * D; }
    /* 強い風：ゆらゆら */
    if (G.windLv === 3 && ta < 32) rollT += (Math.sin(G.t * 2.1) * 7 + Math.sin(G.t * 5.3) * 2.5) * D * (1 - ta / 32);
    PL.roll = U.approach(PL.roll, rollT, 1.6, dt);
    var vh = G.v * Math.cos(G.gamma), vv = G.v * Math.sin(G.gamma);
    PL.x += Math.sin(PL.hdg) * vh * dt; PL.z += Math.cos(PL.hdg) * vh * dt;
    PL.y += vv * dt * U.sat(ta / 1.5 + 0.2);
    /* 脚をしまう・翼が上にしなる */
    if (ta > 2.5) PL.gear = Math.min(1, PL.gear + dt / 8);
    PL.flex = U.approach(PL.flex, 2.2, 1.2, dt);
    if (ta > 6) PL.lights.taxi = Math.max(0, PL.lights.taxi - dt);
    PL.tintK = Math.max(0, PL.tintK - dt * 0.02);
    /* 雲を くぐった？ */
    PL.center(tmp);
    for (var k in CL.play) {
      var pc = CL.play[k];
      if (pc.fa < 0.6) continue;
      var cv = CL.coverOne(pc, tmp[0], tmp[1], tmp[2]);
      if (!pc.inP && cv > 0.35 && pc.pop <= 0) { pc.inP = 1; sfx('cloud'); }
      else if (pc.inP && cv < 0.05) { pc.inP = 0; exitCloud(pc); }
    }
    /* 雲をぬけたあとの しぶき・きらきら */
    if (G.trail > 0) {
      G.trail -= dt;
      if (Math.random() < dt * 14) { PL.axes(); PL.toWorld(-20 - Math.random() * 10, 6, (Math.random() - 0.5) * 40, tmp2); puff(tmp2[0], tmp2[1], tmp2[2], G.trailC || 'white', 4, 2.0, 0, 0, 0, 0.35); }
    }
    if (PL.tintK > 0.3 && Math.random() < dt * 6) sparkAt(PL.x, PL.y + 6, PL.z, 30);
    /* おしまい */
    if (!G.fadeDir) {
      var gc = CL.play.grey, after = G.liftAt > 70 ? 50 : G.LOOP_AFTER;
      var waitRain = G.rainAt >= 0 && !G.rbAward && G.t - G.rainAt < 45 && G.sunEl > -0.6 && G.wind >= -2;
      if (G.rbHold > 11 || (ta > after && !waitRain && !G.route.length) || ta > 125) endRound();
    }
  }
  function endRound() {
    if (G.rainAt >= 0 && !G.rbAward) award('rain');
    G.fadeDir = 1;
  }
  function exitCloud(c) {
    var k = c.play;
    G.seen[k]++; G.order.push(k);
    if (G.route[0] === k) { G.route.shift(); G.tgtT = 0; }
    if (!G.route.length) G.freeHdg = PL.hdg;
    if (k === 'grey') {
      /* わた雲のあとに あめ雲（または あめ雲を2回）→ たくさん雨がふる */
      var wi = G.order.indexOf('white');
      var dbl = G.seen.grey > 1 || (wi >= 0 && wi < G.order.length - 1);
      G.rainK = dbl ? 1.7 : 1; G.rbDouble = G.rbDouble || dbl;
      if (G.rainAt < 0) G.rainAt = G.t;
      sfx('rain'); G.trail = 3; G.trailC = 'steam';
    } else if (k === 'white') {
      c.pop = 0.001; award('pop'); sfx('pop'); G.trail = 3; G.trailC = 'white';
    } else if (k === 'pink') {
      PL.tintK = 1; award('pink'); sfx('pink'); sparkBurst(18);
    }
  }
  G.pickCloud = function (c) {
    if (!c || G.route.length > 4) return false;
    if (G.route[G.route.length - 1] !== c.play) G.route.push(c.play);
    G.picks.push({ c: c, t: 0 }); G.freeHdg = null;
    sfx('pick'); G.act = 0;
    return true;
  };
  /* 雨と虹：あめ雲は風に乗って東（空港の上）へ流れる。太陽の反対の空で雨がふり、太陽が出ていれば虹 */
  function updRain(dt) {
    var c = CL.play.grey;
    if (!c) return;
    if (G.rainAt < 0) { c.vx = 0; c.vz = 0; return; }
    /* 風に乗って、空港の上をこえて東の空（夕日の反対）へ。そこで止まって雨をふらせる。逆向きの風なら西へ遠ざかる */
    var ex = 1700 - c.x, ez = 650 - c.z, ed = Math.sqrt(ex * ex + ez * ez) || 1;
    var spd = G.wind < -2 ? 0 : Math.min(190, 120 + 4 * G.wind) * U.sat((ed - 150) / 300);
    c.vx = U.approach(c.vx, G.wind < -2 ? -40 : ex / ed * spd, 0.8, dt);
    c.vz = U.approach(c.vz, G.wind < -2 ? 0 : ez / ed * spd, 0.8, dt);
    var since = G.t - G.rainAt;
    c.rain = U.approach(c.rain, since > 50 && !G.rb ? 0.25 : G.rainK, 0.5, dt);
    var dx = c.x - cam.x, dz = c.z - cam.z, dd = Math.sqrt(dx * dx + dz * dz);
    G.drizzle = U.approach(G.drizzle, dd < 1200 && c.rain > 0.4 ? 1 : 0, 1.5, dt);
    var sunUp = G.sunEl > -0.6, east = c.x > 300;
    var want = east && sunUp && c.rain > 0.4 ? 1 : 0;
    G.rb = U.approach(G.rb, want, want ? 0.55 : 0.35, dt);
    if (G.rb > 0.45 && !G.rbAward) { G.rbAward = 1; award(G.rbDouble ? 'double' : 'rainbow'); sfx('rainbow'); }
    if (G.rbAward) { G.rbHold += dt; if (G.rbHold > 9) G.rbHoldDone = 1; }
    if (!G.rbAward && since > 10 && (!sunUp || G.wind < -2)) award('rain');
    G.look = U.approach(G.look, G.rb > 0.08 ? 1 : 0, 0.7, dt);
  }

  /* ---------- けむり・きらきら ---------- */
  function puff(x, y, z, c, r, life, vx, vy, vz, a) {
    if (G.fx.length > 160) return;
    G.fx.push({ x: x, y: y, z: z, vx: vx || 0, vy: vy || 0, vz: vz || 0, r: r, gr: r * 1.4, t: 0, life: life, c: c, a: a || 0.5 });
  }
  G.puff = puff;
  function sparkAt(x, y, z, spread) {
    if (G.sparks.length > 80) return;
    G.sparks.push({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread * 0.5, z: z + (Math.random() - 0.5) * spread, t: 0, life: 0.9 + Math.random() * 0.6, s: 0.6 + Math.random() * 0.8 });
  }
  function sparkBurst(n) { PL.center(tmp); for (var i = 0; i < n; i++) sparkAt(tmp[0], tmp[1], tmp[2], 70); }
  function updFx(dt) {
    var i, f;
    for (i = G.fx.length - 1; i >= 0; i--) {
      f = G.fx[i]; f.t += dt;
      if (f.t > f.life) { G.fx.splice(i, 1); continue; }
      var dmp = Math.exp(-dt * 1.4);
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vx *= dmp; f.vz *= dmp; f.vy *= Math.exp(-dt * 0.8);
      f.r += f.gr * dt; f.gr *= Math.exp(-dt * 1.2);
    }
    for (i = G.sparks.length - 1; i >= 0; i--) { f = G.sparks[i]; f.t += dt; if (f.t > f.life) G.sparks.splice(i, 1); }
    for (i = G.picks.length - 1; i >= 0; i--) { G.picks[i].t += dt; if (G.picks[i].t > 1.2) G.picks.splice(i, 1); }
  }

  /* ---------- 風 ---------- */
  function setWind(lv) {
    G.windN++; G.windLv = lv; G.wind = G.WINDS[lv + 1]; G.gust = 1; G.act = 0;
    sfx(lv < 0 ? 'tail' : lv === 0 ? 'calm' : 'wind', lv);
  }
  /* 吹き流しをさわる：弱い → ちょうどいい → 強い → なし → 弱い… */
  G.windTap = function () { setWind(G.windLv >= 3 ? 0 : G.windLv < 0 ? 1 : G.windLv + 1); };
  /* 空をはらう：右へ＝向かい風を強く、左へ＝風が逆向きに（イタズラ） */
  G.windSwipe = function (sd) { setWind(sd > 0 ? Math.min(3, Math.max(0, G.windLv) + 1) : -1); };

  /* ---------- 毎フレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.idle += dt; G.act += dt;
    var i, ph = G.phase;
    if (ph === 'wait') updWait(dt);
    else if (ph === 'taxi') updTaxi(dt);
    else if (ph === 'skid') updSkid(dt);
    else if (ph === 'stuck') updStuck(dt);
    else if (ph === 'roll' || ph === 'rotate') updRoll(dt);
    else if (ph === 'abort') updAbort(dt);
    else if (ph === 'back') updBack(dt);
    else if (ph === 'cool') updCool(dt);
    else if (ph === 'overrun') updOverrun(dt);
    else if (ph === 'stopped') updStopped(dt);
    else if (ph === 'unload') updUnload(dt);
    else if (ph === 'ready') updReady(dt);
    else if (ph === 'turn') updTurn(dt);
    else if (ph === 'climb') updClimb(dt);
    if (G.phase !== 'climb') { G.rev = G.phase === 'abort' || G.phase === 'back' || (G.phase === 'overrun' && G.ovT > 1.5) ? 1 : 0; }
    /* 長押し：がんばれ（エンジンを強く） */
    var gs = G.gest;
    if (gs && !gs.swipe && G.t - gs.t0 > 0.3) { var md = Math.abs(gs.x - gs.x0) + Math.abs(gs.y - gs.y0); if (md < 50) gs.hold = true; }
    G.hold = gs && gs.hold && (G.phase === 'roll' || G.phase === 'rotate') ? 1 : 0;
    /* 荷物の重さで沈む。扉 */
    PL.sink = U.approach(PL.sink, 0.11 * G.loadIn, 5, dt);
    PL.door = U.approach(PL.door, G.doorOpen, 4, dt);
    /* 夕日が沈んでいく（飛び立ったあとは少し早く、空港の明かりが目立ってくる） */
    var T1 = Math.min(G.liftAt >= 0 ? G.liftAt : 1e9, 55);
    /* 雨雲が来ているあいだ（虹が見えるかもしれない）は、夕日がゆっくり */
    var slow = ((G.route.length || (G.rainAt >= 0 && !G.rbHoldDone)) && G.sunEl > -0.5) ? 1 : 0;
    G.sunLate = (G.sunLate || 0) + (G.t > T1 ? dt * (slow ? 0.2 : 1) : 0);
    G.sunEl = Math.max(-9, G.sun0 - 0.04 * Math.min(G.t, T1) - 0.07 * G.sunLate);
    SK.update(G.sunEl);
    /* 風 */
    G.windV = U.approach(G.windV, G.wind, 1.5, dt);
    G.gust = U.approach(G.gust, G.windLv === 3 ? 0.6 : 0, 0.8, dt);
    W.windV = G.windV; W.gust = G.gust;
    G.heat = Math.max(0, G.heat - 0.012 * dt);
    G.towerFlash = Math.max(0, G.towerFlash - dt);
    G.boost = U.approach(G.boost, 0, 0.35, dt);
    PL.flash = Math.max(0, PL.flash - dt);
    if (G.rabbit >= 0) { G.rabbit += dt; if (G.rabbit > 0.6) G.rabbit = -1; }
    /* 暗くなったら進入灯の流れる光（1秒に2回） */
    if (SK.pal.night > 0.45 && G.rabbit < 0 && G.phase === 'climb') G.rabbit = 0;
    if (G.pend >= 0 && G.t - G.pend > 0.14) { G.pend = -1; rotate('great'); }
    for (i = laters.length - 1; i >= 0; i--) if (G.t >= laters[i].t) { var fn = laters[i].fn; laters.splice(i, 1); fn(); }
    updVeh(G.cart, dt); updVeh(G.tug, dt);
    updBags(dt);
    updFx(dt);
    updRain(dt);

    if (G.fadeDir) {
      G.fade = U.clamp(G.fade + G.fadeDir * dt / 1.8, 0, 1);
      if (G.fadeDir > 0 && G.fade >= 1) { G.init(); G.fade = 1; G.fadeDir = -1; }
      else if (G.fadeDir < 0 && G.fade <= 0) G.fadeDir = 0;
    }
    director(dt);
    for (i = G.rings.length - 1; i >= 0; i--) { G.rings[i].t += dt; if (G.rings[i].t > 0.9) G.rings.splice(i, 1); }
  };
  function updWait(dt) {
    if (G.cart.mode === 'stay') G.doorOpen = 1;
    /* お手本：まだ自分で積んでいなければ、カートが3つ積んで見せる */
    if (G.userLoad === 0 && G.autoN < 3 && G.cart.mode === 'stay' && PL.door > 0.8 && G.t > 2.6 + G.autoN * 1.25) { G.loadBag(true); G.autoN++; }
    var busy = flyingCount() > 0;
    if (!busy && ((G.t > 10 && G.act > 4.5 && (G.userLoad > 0 || G.autoN >= 3)) || G.t > 40)) G.depart();
    /* 積みすぎ：重そうに ゆれる */
    PL.roll = G.loadIn >= 8 ? Math.sin(G.t * 9) * 0.12 * D : 0;
  }

  /* ---------- カメラ：人が目で追うように ---------- */
  var pc = [0, 0, 0];
  var FAR = { overrun: 1, stopped: 1, unload: 1, ready: 1, turn: 1 };
  var ROLL = { roll: 1, rotate: 1, abort: 1, back: 1, cool: 1, overrun: 1 };
  function director(dt) {
    PL.center(pc);
    var dx = pc[0] - cam.x, dy = pc[1] - cam.y, dz = pc[2] - cam.z;
    var hd = Math.sqrt(dx * dx + dz * dz), dist = Math.sqrt(hd * hd + dy * dy);
    var az = Math.atan2(dx, dz), el = Math.atan2(dy, hd);
    var ph = G.phase, ta = G.liftAt >= 0 ? G.t - G.liftAt : -1, air = ph === 'climb';
    /* 画面の上で、どちらへ動いているか */
    var sp = air ? G.v : G.v, mx = Math.sin(PL.hdg) * sp, mz = Math.cos(PL.hdg) * sp;
    var mv = U.adiff(Math.atan2(dx + mx * 0.5, dz + mz * 0.5), az);
    var md = mv > 0.0004 ? 1 : mv < -0.0004 ? -1 : 0;
    if (md) G.mdirS = md;
    G.mdir = U.approach(G.mdir, md, 2, dt);
    /* 進む方向に少し空けておく */
    var lead = 0, sw = Math.atan(cam.W / cam.f);
    if (ROLL[ph]) lead = G.mdir * U.sat(Math.abs(G.v) / 40) * 0.17 * sw;
    if (air) lead = G.mdir * 0.12 * sw * (1 - U.sstep(10, 30, ta));
    if (ph === 'taxi') lead = G.mdir * 0.06 * sw * U.sat((G.s - G.sLine + 20) / 40);
    /* 飛び立ったあと：遊べる雲も見えるように、少しそちらへ */
    var yawT = az + lead;
    if (air && ta < 45 && G.rainAt < 0) {
      var sx = 0, sn = 0;
      for (var k in CL.play) { var c = CL.play[k]; if (G.seen[k] || c.fa < 0.5) continue; sx += U.adiff(Math.atan2(c.x - cam.x, c.z - cam.z), az); sn++; }
      if (sn) yawT += U.clamp(sx / sn, -14 * D, 14 * D) * 0.45 * U.sstep(2, 8, ta) * (1 - U.sstep(30, 45, ta));
    }
    /* 飛行機を画面のどの高さに置くか（縦長の画面では、空を広く見せるため少し下） */
    var tall = U.sat((cam.H / cam.W - 1) / 0.5);
    var fracY = air ? U.lerp(0.6 + 0.1 * tall, 0.42 + 0.08 * tall, U.sstep(0, 12, ta)) : 0.6 + 0.1 * tall;
    /* 大きさ：画面の横はばのどれくらいに見せるか */
    var want = ph === 'wait' ? 0.46 : ph === 'taxi' ? U.lerp(0.46, 0.36, U.sat((G.s - G.sLine + 10) / 40))
      : air ? Math.max(U.lerp(0.33, 0.04, U.sstep(4, 40, ta)), G.route.length ? 0.1 : 0) : FAR[ph] ? (ph === 'overrun' ? 0.34 : 0.52) : ph === 'skid' || ph === 'stuck' ? 0.4 : 0.33;
    var zT = want * cam.W / (62 * cam.f0 / dist);
    var zmax;
    if (air) {
      zmax = U.lerp(4.0, 1.35, U.sstep(32, 58, ta));
      /* 遊べる雲が残っているあいだは、少し引いて雲も見せる */
      if (ta < 45) zmax = Math.min(zmax, U.lerp(4.0, 1.9, U.sstep(2, 10, ta)));
      if (G.route.length) zmax = Math.max(zmax, 3.2);
    } else zmax = Math.max(ROLL[ph] ? 4.0 : 3.0, dist > 600 ? Math.min(FAR[ph] ? 13 : 9, dist / (FAR[ph] ? 85 : 170)) : 0);
    zT = U.clamp(zT, 1.05, zmax);
    /* 余韻：だんだん引いて、空港の明かりと空を見せる */
    var after = U.sstep(30, 52, ta);
    var yT2 = yawT + after * 6 * D;
    var pitchT = el + Math.atan((fracY - 0.5) * cam.H / cam.f);
    if (air) pitchT = U.lerp(pitchT, Math.max(el - 1.5 * D, Math.atan(0.2 * cam.H / cam.f)), after);
    pitchT = U.clamp(pitchT, -4 * D, (air && dist < 1500 ? 30 : 14) * D);
    /* 虹：うしろ（太陽の反対）の空をふりかえる */
    if (G.look > 0.001) {
      var lk = U.smooth(G.look);
      yT2 += U.adiff(SK.sunAz + PI - 3 * D, yT2) * lk;
      pitchT = U.lerp(pitchT, 17 * D, lk);
      zT = U.lerp(zT, 0.92, lk);
    }
    G.camZoom = U.approach(G.camZoom, zT, ph === 'roll' ? 1.2 : 0.7, dt);
    cam.set(G.camYaw, G.camPitch, G.camZoom);
    /* 方向：なめらかに追いかける（近くを速く飛ぶときは速く） */
    var yawRate = air ? (dist < 900 ? 2.8 : 1.1) : 1.7;
    if (G.look > 0.01) yawRate = 0.9;
    G.camYaw += U.adiff(yT2, G.camYaw) * (1 - Math.exp(-yawRate * dt));
    G.camPitch += (pitchT - G.camPitch) * (1 - Math.exp(-(air && dist < 900 ? 2.6 : 1.4) * dt));
    /* 手で持っているような、わずかなゆれ（がんばれ の長押しでは少しふるえる） */
    var swy = 0.05 * D, shk = G.hold * U.sat(G.v / 30) * 0.03 * D;
    cam.set(G.camYaw + Math.sin(G.t * 0.63) * swy + Math.sin(G.t * 37) * shk, G.camPitch + Math.sin(G.t * 0.81 + 1) * swy * 0.7 + Math.sin(G.t * 43) * shk, G.camZoom);
  }

  /* ---------- さわったところの判定 ---------- */
  function projR(x, y, z, minR, m) { cam.proj(x, y, z, pp); return pp.s > 0 ? { x: pp.x, y: pp.y, r: Math.max(minR, m * pp.s) } : null; }
  function near(h, x, y) { if (!h) return false; var dx = x - h.x, dy = y - h.y; return dx * dx + dy * dy < h.r * h.r; }
  function hitPlane(x, y, pad) { var b = PL.hitBB; if (!b) return false; pad = pad || 20; return x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad; }
  function hitCart(x, y) { var c = G.cart; return c && c.vis > 0.5 && near(projR(c.x, 1.6, c.z, 55, 6), x, y); }
  function hitBag(x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < G.bags.length; i++) {
      var b = G.bags[i]; if (b.s !== 'ground') continue;
      var h = projR(b.x, b.y, b.z, 34, 2); if (!h) continue;
      var d = (x - h.x) * (x - h.x) + (y - h.y) * (y - h.y);
      if (d < h.r * h.r && d < bd) { bd = d; best = b; }
    }
    return best;
  }
  function hitTower(x, y) {
    var T = W.tower, a = {}, b = {};
    cam.proj(T.x, 0, T.z, a); cam.proj(T.x, T.h + 13, T.z, b);
    if (a.s <= 0 || b.s <= 0) return false;
    var hw = Math.max(32, 12 * b.s);
    return Math.abs(x - b.x) < hw && y > b.y - 24 && y < a.y + 10;
  }
  G.hitPlane = hitPlane; G.hitCart = hitCart; G.hitBag = hitBag; G.hitTower = hitTower;

  /* ---------- さわる（押した・動かした・はなした） ---------- */
  G.pdown = function (x, y) {
    G.idle = 0; G.taps++;
    G.rings.push({ x: x, y: y, t: 0 });
    PL.flash = 0.35;
    G.gest = { x0: x, y0: y, x: x, y: y, t0: G.t, done: false, hold: false, swipe: false, sky: y < cam.horizonY() };
    var ph = G.phase, used = false, b, c;
    if (AP.props && AP.props.sockHit(x, y)) { G.windTap(); G.gest.done = true; return; }
    if (ph === 'wait') {
      if ((b = hitBag(x, y))) used = G.pickBag(b);
      else if (hitCart(x, y)) { G.loadBag(false); used = true; }
      else if (hitPlane(x, y, 10)) used = G.depart();
    } else if (ph === 'taxi') { G.boost = Math.min(3, G.boost + 0.45); used = true; }
    else if (ph === 'stuck') { if ((b = hitBag(x, y))) used = G.pickBag(b); else used = G.pull(); }
    else if (ph === 'roll' || ph === 'rotate') {
      if ((c = CL.hitPlay(x, y))) G.pickCloud(c);
      if (ph === 'roll') {
        if (hitTower(x, y) && G.abortRoll()) { G.towerFlash = 1.2; used = true; }
        /* 「いま！」でさわった：はらい上げでないと分かったら（ほんの少しあと）大成功 */
        else if (G.cueT >= 0) { G.pend = G.t; used = true; }
        else { G.boost = Math.min(1.5, G.boost + 0.3); used = !!c; }
      }
    } else if (ph === 'cool') used = G.blow();
    else if (ph === 'unload' || ph === 'stopped' || ph === 'ready') {
      if ((b = hitBag(x, y))) used = G.pickBag(b);
      else if (ph === 'unload' && (hitPlane(x, y, 30) || hitCart(x, y))) used = G.unloadBag(false) || true;
    } else if (ph === 'climb') {
      if ((c = CL.hitPlay(x, y))) used = G.pickCloud(c);
      else if (hitPlane(x, y, 40)) { G.wave = 2.2; sfx('star'); used = true; }
      else G.rabbit = 0;
    }
    if (!used && AP.audio) AP.audio.tap();
  };
  G.pmove = function (x, y) {
    var gs = G.gest;
    if (!gs) return;
    gs.x = x; gs.y = y;
    if (gs.done) return;
    var dx = x - gs.x0, dy = y - gs.y0, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 70) return;
    gs.done = true;
    if (G.t - gs.t0 > 0.8) return;          /* ゆっくり動かしたのは、はらうではない */
    gs.swipe = true;
    var ph = G.phase;
    if (Math.abs(dx) > Math.abs(dy) * 1.2) {
      var sd = dx > 0 ? 1 : -1;
      /* 走っている向きと反対へはらう → 離陸をやめる */
      if (ph === 'roll' && sd === -G.mdirS && G.abortRoll()) return;
      if (gs.sky || ph === 'wait' || ph === 'climb') G.windSwipe(sd);
    } else if (dy < 0) {
      /* 上へ強くはらう：「いま！」のときなら、強く引きすぎ（しっぽをこする） */
      if (ph === 'roll' && G.cueT >= 0) { G.pend = -1; rotate('over'); }
      else if (ph === 'rotate' && G.t - G.rotAt < 0.6) G.rotMode = 'over';
    }
  };
  G.pup = function () {
    var gs = G.gest;
    G.gest = null; G.hold = 0;
    if (!gs || gs.swipe) return;
    if (G.phase === 'roll') {
      /* 長押しをはなした（がんばって、引き起こす） */
      if (G.pend >= 0) { G.pend = -1; rotate('great'); }
      else if (gs.hold && G.cueT >= 0) rotate('great');
      else if (!gs.hold && G.t - gs.t0 < 0.3) earlyPull();
    }
  };
  /* 前のしくみとの互換：1回さわる */
  G.tap = function (x, y) { G.pdown(x, y); G.pup(x, y); };
})(window);
