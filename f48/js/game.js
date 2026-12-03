/* 閘門 — あそびのしくみ
   3つの水面（下の運河・閘室・上の運河）の高さは、弁と門のすき間を通る水の流れで決まる。
   門・弁（ハンドル）・船・浮き輪・空などをさわると、それぞれが動く。どこを・何回・どんな間隔で・どの順番で
   さわったかで、結果（ぴったり／どっと流れる／船が揺れて荷が落ちる／ごつん／煙／川底が見える …）が変わる。
   しばらく誰もさわらないと、係の人（自動）が次の正しい手順を進める。さわらなければ 60 秒以内に船が上の水面に届く。 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, D = LK.D, S = LK.ship;
  var G = LK.game = {};
  var GL = D.gates.low, GU = D.gates.up;
  GL.name = 'L'; GU.name = 'U';

  G.WAIT = 6;              /* はじめに係の人が動くまでの秒数 */
  G.GATE_T = 4.6;          /* 門が開く・閉まる秒数 */
  G.FILL_K = 0.39;         /* 弁を通る水（流量 ∝ 開き × √水位差） */
  G.GATE_K = 2.2;          /* 門のすき間を通る水（ずっと多い） */
  G.XIN = D.recess + 2.5;  /* 閘室の中で船が止まる位置（船の下流がわのはし） */
  G.WAIT_DOWN = -20;       /* 上りの船が待つ位置（船首） */
  G.WAIT_UP = D.Lc + D.leaf + 8; /* 下りの船が待つ位置（船首） */
  G.KEEPER_IDLE = 9;       /* 遊んだあと、係の人が手伝いはじめるまでの秒数 */
  var SPD = [0, 4.5, 10, 13, 16.5];     /* さわった回数ごとの船の速さ */
  var EXTRA = [0, 0, 0, 16, 64];         /* 速すぎると止まりきれずに行きすぎる距離 */
  var NOTCH = [0, 0.5, 1.0, 1.7];        /* 弁のハンドルの段（回した回数）ごとの開き */
  var OVER = 3.2;                        /* ハンドルが外れて全開のまま */

  var seed = parseInt(LK.param('seed', '0'), 10) || (Date.now() & 0xffffff);
  var rnd = G.rnd = U.rng(seed);

  /* ---------- 保存（見つけた結果・集めた宝物・船の数） ---------- */
  var KEY = 'f48-lock-v1', noSave = !!LK.param('nosave', '');
  G.save = { found: {}, shelf: [], ships: 1 };
  G.loadSave = function () {
    if (noSave) return;
    try {
      if (LK.param('reset', '')) g.localStorage.removeItem(KEY);
      var s = JSON.parse(g.localStorage.getItem(KEY) || 'null');
      if (s && typeof s === 'object') {
        G.save.found = s.found || {}; G.save.shelf = s.shelf || []; G.save.ships = s.ships || 1;
      }
    } catch (e) { /* 保存できなくても遊べる */ }
  };
  G.persist = function () { if (noSave) return; try { g.localStorage.setItem(KEY, JSON.stringify(G.save)); } catch (e) { } };

  /* ---------- 結果の種類（見つけると向こう岸に小旗が1枚ふえる） ---------- */
  G.OUT = {
    great: '#ffd23a', ok: '#7cc6ff', meh: '#b9a7d8', perfect: '#fff27a',
    rushUp: '#3a7bd5', rushLow: '#2bb3a3', smallWave: '#9fd8e8', boxFall: '#e8433a',
    bonk: '#f07a1e', squeeze: '#f2a2c0', wallBump: '#c9a27a', overheat: '#8c9094',
    wheelPop: '#2f7fd8', passThrough: '#5fc3e4', riverbed: '#b49a6c', grounded: '#7d5a3a',
    rain: '#a9b8c8', treasure: '#f6c945', ringPass: '#ff6a4d', backOut: '#3fb35a',
    halfGate: '#6d7f8f', overshoot: '#d0e85a', goDown: '#1d5a74', halfStop: '#9ad06a'
  };
  G.OUT_IDS = Object.keys(G.OUT);
  G.log = [];
  G.found = function (id) {
    /* 番人さんのしごと（止める・閉める）は、子どもの見つけたものに数えない */
    if (G.byKeeper && (id === 'halfStop' || id === 'halfGate')) return;
    G.log.push([id, +G.t.toFixed(2)]);
    G.counts[id] = (G.counts[id] || 0) + 1;
    var first = !G.save.found[id];
    G.save.found[id] = (G.save.found[id] || 0) + 1;
    if (first) { G.newFlag = id; G.newFlagT = 3; if (G.onNewFlag) G.onNewFlag(id); }
    G.persist();
  };
  G.counts = {};

  /* ---------- 弁（ハンドル） ---------- */
  function Valve(name, x) {
    this.name = name; this.x = x; this.notch = 0; this.open = 0; this.over = false; this.popped = false;
    this.ang = 0; this.angT = 0; this.taps = []; this.still = 0; this.spin = 0;
  }
  var VF = G.vf = new Valve('F', 98);   /* 水を入れる（上の運河 → 閘室）：青いハンドル */
  var VD = G.vd = new Valve('D', 50);          /* 水を出す（閘室 → 下の運河）：だいだい色のハンドル */

  /* ---------- 船の動き ---------- */
  var sh = G.sh = { mode: 'idle', thr: 0, T: 0, hold: 0, vz: 0, rollV: 0, pitchV: 0, yawV: 0, heave: 0, heaveV: 0,
    grounded: false, nz: 0, back: null, ext: 0, lungeT: 0, wob: 0, dropT: 0, present: true };

  G.init = function () {
    G.loadSave();
    G.t = 0; G.matchT = -99; G.idle = 0; G.touched = false; G.kT = 0; G.taps = 0;
    G.lv = [D.yL, D.yL, D.yU];
    G.q = { F: 0, U: 0, D: 0, L: 0 };
    G.rain = 0; G.rush = null; G.pas = null; G.result = null; G.topT = 0;
    [GL, GU].forEach(function (gt) { gt.pos = 0; gt.open = 0; gt.motor = 0; gt.lastDir = -1; gt.bent = 0; gt.hot = 0; gt.cmds = []; gt.wob = 0; gt.crack = false; });
    S.dir = 1; S.build(1); S.setBow(G.WAIT_DOWN); S.v = 0; S.y = D.yL; S.z = 12.6;
    sh.mode = 'idle'; sh.hold = S.x; sh.present = true;
  };

  /* ---------- 小道具 ---------- */
  function sq(x) { return x < 0 ? -Math.sqrt(-x) : Math.sqrt(x); }
  function eff(gt) { return U.sstep(0.0, 0.42, gt.open) + 0.035 * gt.bent; }
  G.levelAt = function (x) { return x < D.apex * 0.5 ? G.lv[0] : x > D.Lc + D.apex * 0.5 ? G.lv[2] : G.lv[1]; };
  G.bedAt = function (x) { return x > D.Lc + 1 ? D.upBot : D.lowBot; };
  G.passable = function (gt) {
    if (gt.open < 0.85) return false;
    if (gt === GU && Math.max(G.lv[1], G.lv[2]) < D.upBot + 1.5) return false;  /* 敷居に船底がつかえる */
    return true;
  };
  /* 門のあたりの点（ヒントや効果の場所） */
  G.gatePos = function (gt) { return [gt.xh + D.apex * 0.5, D.gateTop + 1, D.half]; };
  function head(gt) { return gt === GL ? G.lv[1] - G.lv[0] : Math.max(G.lv[2], D.upBot) - Math.max(G.lv[1], D.upBot); }
  G.head = head;

  /* 船のいる場所 */
  function zone() {
    var x0 = S.x, x1 = S.x + S.L;
    if (x1 <= 1) return 'down';
    if (x0 >= D.Lc + D.apex) return 'up';
    if (x0 >= D.apex && x1 <= D.Lc) return 'ch';
    return 'gate';
  }
  G.zone = zone;

  /* ---------- 水の高さ ---------- */
  function levels(dt) {
    var n = 4, h = dt / n, Q = G.q, lv = G.lv;
    for (var i = 0; i < n; i++) {
      var l0 = lv[0], l1 = lv[1], l2 = lv[2];
      var qF = G.FILL_K * VF.open * sq(l2 - l1);
      var qU = G.GATE_K * eff(GU) * sq(Math.max(l2, D.upBot) - Math.max(l1, D.upBot));
      var qD = G.FILL_K * 1.15 * VD.open * sq(l1 - l0);
      var qL = G.GATE_K * eff(GL) * sq(l1 - l0);
      lv[1] = l1 + (qF + qU - qD - qL) * h;
      /* 上の運河：川から少しずつ水が来る。底のほうは狭いので、減りはじめると早い */
      var pound = 0.05 + 0.14 * U.sat((10.5 - l2) / 3.5);
      var inflow = 0.12 * U.sat((D.yU - l2) / 0.4) + (G.rain > 0 ? 0.55 : 0);
      lv[2] = Math.min(D.yU, l2 - (qF + qU) * pound * h + inflow * h);
      lv[2] = Math.max(D.upBot + 0.06, lv[2]);
      Q.F = qF; Q.U = qU; Q.D = qD; Q.L = qL;
    }
    lv[0] = D.yL;
    /* ハンドルで水がたくさん動いた時刻（「ぴったり」は、水をあわせたあとだけ） */
    if (Q.F + Q.D > 0.25) G.matchT = G.t;
  }

  /* ---------- 門 ---------- */
  G.cmdGate = function (gt) {
    var A = LK.audio;
    if (gt.hot > 0) { G.cool(gt); return 'cool'; }
    if (gt.bent > 0.04) {
      /* 曲がった扉をトントンなおす */
      gt.bent = Math.max(0, gt.bent - 0.34); gt.wob = 0.6;
      A.hammer(); G.fx('hammer', gt);
      if (gt.bent <= 0.04) { gt.bent = 0; A.fixed(); G.fx('sparkle', G.gatePos(gt)); }
      return 'repair';
    }
    G.lastGate = gt; G.lastGateT = G.t;
    gt.cmds.push(G.t);
    while (gt.cmds.length && G.t - gt.cmds[0] > 6) gt.cmds.shift();
    if (gt.cmds.length >= 6) {
      /* ガチャガチャしすぎ：モーターが熱くなって止まり、機械室から少し煙 */
      gt.hot = 9; gt.motor = 0; gt.cmds.length = 0;
      G.found('overheat'); A.overheat(); return 'overheat';
    }
    if (gt.motor !== 0) {
      /* 動いているときにさわると、そこで止まる */
      gt.motor = 0; A.clunk();
      if (gt.pos > 0.06 && gt.pos < 0.94) G.found('halfGate');
      return 'stop';
    }
    var dir = gt.pos <= 0.01 ? 1 : gt.pos >= 0.99 ? -1 : -gt.lastDir;
    gt.motor = dir; gt.lastDir = dir;
    A.bell();
    return dir > 0 ? 'open' : 'close';
  };

  function gateUpdate(gt, dt) {
    var A = LK.audio;
    if (gt.hot > 0) { gt.hot -= dt; if (gt.hot <= 0) { gt.hot = 0; A.fixed(); } }
    var prev = gt.open;
    if (gt.motor !== 0 && gt.hot <= 0) {
      gt.pos = U.clamp(gt.pos + gt.motor * dt / G.GATE_T, 0, 1);
      if (gt.pos <= 0 || gt.pos >= 1) { gt.motor = 0; }
      /* 閉まるとき、扉の回るところに船がいると、こつんと当たって開きなおす */
      if (gt.motor < 0 && sh.present && S.x < gt.xh + D.leaf + 0.8 && S.x + S.L > gt.xh - 0.5) {
        gt.motor = 1; gt.lastDir = 1; gt.wob = 1;
        A.boing(); G.found('squeeze');
        sh.rollV += 0.02 * (rnd() < 0.5 ? -1 : 1); sh.pitchV += 0.004;
        if (G.pas) G.pas.bumps += 0.75;
      }
    }
    gt.open = U.smooth(gt.pos);
    /* 門が開きはじめた瞬間の水位差で、ぴったり／小さな波／どっと流れる */
    if (prev <= 0.015 && gt.open > 0.015) onCrack(gt);
    gt.wob = U.approach(gt.wob, 0, 2.5, dt);
  }

  function onCrack(gt) {
    var A = LK.audio, hd = head(gt), ah = Math.abs(hd);
    if (ah > 0.6) {
      var k = Math.min(1, ah / 10);
      G.rush = { gate: gt, t: 0, k: Math.max(0.25, k), dir: hd > 0 ? -1 : 1 };
      G.found(gt === GU ? 'rushUp' : 'rushLow');
      A.rush(k);
      /* 水がどっと流れて、船が大きく揺れて押される */
      var inBody = shipNearGate(gt);
      if (inBody) {
        var s = 0.6 + 0.4 * k;
        sh.rollV += (0.05 + 0.11 * k) * (rnd() < 0.5 ? -1 : 1);
        sh.pitchV += 0.012 * s * (hd > 0 ? 1 : -1) * S.dir;
        sh.vz += (rnd() - 0.5) * 3 * s;
        S.v += (hd > 0 ? -1 : 1) * (1.2 + 3.5 * k);
        if (G.pas) G.pas.rush++;
      }
      LK.props.rushRings(gt, k);
    } else if (ah > 0.06) {
      G.found('smallWave');
      A.splashSmall();
      if (shipNearGate(gt)) { sh.rollV += 0.02 * (rnd() < 0.5 ? -1 : 1); S.v += (hd > 0 ? -1 : 1) * 0.5; if (G.pas) G.pas.small++; }
      G.rush = { gate: gt, t: 0, k: 0.12, dir: hd > 0 ? -1 : 1 };
    } else {
      /* ぴったり */
      if ((shipNearGate(gt) || G.pas) && G.t - G.matchT < 25) {
        G.found('perfect'); A.perfect(); G.fx('sparkle', G.gatePos(gt));
        if (G.pas) G.pas.perfect = true;
      }
    }
  }
  function shipNearGate(gt) {
    if (!sh.present) return false;
    var x0 = S.x, x1 = S.x + S.L;
    return x1 > gt.xh - 140 && x0 < gt.xh + 140;
  }

  /* ---------- 弁 ---------- */
  G.cmdValve = function (v, kind) {
    var A = LK.audio;
    if (v.popped) { A.fizz(); return 'popped'; }
    if (kind === 'hold') {
      /* 長くおさえる：ハンドルをもどして弁を閉める（とちゅうで止める） */
      if (v.notch > 0) {
        var flowing = Math.abs(v === VF ? G.q.F : G.q.D) > 0.05;
        v.notch = 0; v.angT = 0; A.squeak();
        if (flowing) G.found('halfStop');
        return 'close';
      }
      return 'none';
    }
    v.taps.push(G.t);
    while (v.taps.length && G.t - v.taps[0] > 1.0) v.taps.shift();
    if (v.notch >= 3 || (v.taps.length >= 3 && v.notch >= 1)) {
      /* 回しすぎ／急いで回しすぎ：ハンドルがぽーんと外れて、弁が全開のまま */
      v.popped = true; v.over = true; v.notch = 3; v.spin = 14;
      G.found('wheelPop'); A.pop();
      LK.props.popWheel(v);
      if (G.pas && sh.present && zone() === 'ch') G.pas.over = true;
      return 'pop';
    }
    v.notch++; v.angT = v.notch * U.TAU / 3; A.clank(v.notch);
    return 'notch';
  };
  /* 外れたハンドルをもとにもどす */
  G.fixWheel = function (v) {
    if (!v.popped) return;
    v.popped = false; v.over = false; v.notch = 0; v.angT = 0; v.ang = 0;
    LK.audio.fixed(); LK.props.fixWheel(v);
  };

  function valveUpdate(v, dt, flow) {
    var tgt = v.over ? OVER : NOTCH[v.notch];
    v.open = U.approach(v.open, tgt, tgt > v.open ? 1.4 : 2.5, dt);
    if (v.open < 0.003 && tgt === 0) v.open = 0;
    v.ang = U.approach(v.ang, v.angT, 4, dt);
    /* 水が流れなくなったら、ハンドルは自然にもどる（上の運河がまだ満ちているとちゅうは待つ） */
    var done = Math.abs(flow) < 0.012 && v.open > tgt * 0.7 && (v !== VF || G.lv[2] > D.yU - 0.03);
    if (!v.over && v.notch > 0 && done) { v.still += dt; if (v.still > 1.3) { v.notch = 0; v.angT = 0; v.still = 0; LK.audio.hiss(); } }
    else v.still = 0;
  }

  /* ---------- 船 ---------- */
  /* 次にめざす場所と、通る門。dir = 1 は上り、-1 は下り */
  function leg() {
    var x0 = S.x, x1 = S.x + S.L, L = S.L;
    if (S.dir > 0) {
      if (x0 < D.apex + D.gateT + 0.3) return { gate: GL, T: G.XIN, creep: -4 - L, lunge: 6 - L, back: G.WAIT_DOWN - L, from: 'down' };
      if (x0 < D.Lc + D.apex + D.gateT + 0.3) return { gate: GU, T: D.Lc + 2400, creep: D.Lc - 4 - L, lunge: D.Lc + 6 - L, back: G.XIN, from: 'ch' };
      return { gate: null, T: D.Lc + 2400 };
    }
    if (x1 > D.Lc - 0.3) return { gate: GU, T: G.XIN, creep: D.Lc + D.leaf + 1, lunge: D.Lc - 4, back: G.WAIT_UP, from: 'up' };
    if (x1 > -0.3) return { gate: GL, T: -2400 - L, creep: D.leaf + 1.7, lunge: -4, back: G.XIN, from: 'ch' };
    return { gate: null, T: -2400 - L };
  }
  G.leg = leg;
  /* いまの位置が、門の手前（ゆっくり近づける線）か */
  function atCreep(lg) { return Math.abs(S.x - lg.creep) < 1.5; }

  function sail(T, thr, mode, ext) {
    sh.mode = mode; sh.T = T; sh.thr = thr; sh.ext = ext || 0;
  }
  /* さわった：前へ（さわるたびに速く） */
  G.cmdShip = function (kind) {
    var A = LK.audio;
    if (!sh.present) return 'none';
    if (kind === 'hold') {
      A.horn(2.2); S.puff(12, true);
      if (Math.abs(S.v) > 0.6 && sh.mode !== 'idle') { sh.mode = 'idle'; sh.hold = S.x + S.v * 1.5; return 'brake'; }
      /* 止まっているとき：うしろの門が開いていれば、来た方へもどる（やっぱりやめた） */
      var lb = leg();
      var behind = lb.from === 'ch' ? lb.gate === GU ? GL : GU : null;
      if (lb.from === 'ch' && behind && G.passable(behind) && zone() === 'ch' && sh.mode === 'idle') {
        var bk = S.dir > 0 ? G.WAIT_DOWN - S.L : G.WAIT_UP;
        sail(bk, 1, 'back'); sh.backOut = true; A.beeps(3);
        return 'back';
      }
      return 'horn';
    }
    if (sh.mode === 'arrive') { A.horn(0.6); S.puff(5, true); return 'horn'; }
    if (sh.grounded) { A.toot2(); S.puff(4, true); return 'stuck'; }
    var lg = leg();
    A.horn(0.7 + Math.min(4, sh.thr) * 0.08); S.puff(8, true);
    if (sh.mode === 'go' && Math.sign(sh.T - S.x) === S.dir) {
      sh.thr = Math.min(4, sh.thr + 1); sh.ext = EXTRA[sh.thr] * S.dir;
      return 'faster';
    }
    if (!lg.gate) { sail(lg.T, Math.max(1, sh.thr), 'go'); return 'go'; }
    if (G.passable(lg.gate)) {
      sail(lg.T, 1, 'go', 0);
      return 'go';
    }
    /* 門が閉まっている：まず門の手前まで。そこでまたさわると、がまんできずにごつん */
    if (!atCreep(lg) && (lg.creep - S.x) * S.dir > 0.5) { sail(lg.creep, 1, 'creep'); return 'creep'; }
    sail(lg.lunge, 2, 'lunge'); return 'lunge';
  };

  /* 門・壁にぶつかる位置の限り（船の下流がわのはし S.x の範囲） */
  function limits() {
    var lo = -1e9, hi = 1e9, glo = null, ghi = null, x0 = S.x, x1 = S.x + S.L;
    if (!G.passable(GL)) {
      if (x1 <= 1.0) { if (-0.3 - S.L < hi) { hi = -0.3 - S.L; ghi = GL; } }
      else if (x0 >= 2) { if (D.apex + D.gateT + 0.3 > lo) { lo = D.apex + D.gateT + 0.3; glo = GL; } }
    }
    if (!G.passable(GU)) {
      if (x1 <= D.Lc + 1.0) { if (D.Lc - 0.3 - S.L < hi) { hi = D.Lc - 0.3 - S.L; ghi = GU; } }
      else if (x0 >= D.Lc + 2) { if (D.Lc + D.apex + D.gateT + 0.3 > lo) { lo = D.Lc + D.apex + D.gateT + 0.3; glo = GU; } }
    }
    return { lo: lo, hi: hi, glo: glo, ghi: ghi };
  }

  /* 船のまわりの流れ（x の速さ）と、波立ち */
  function currentAt(x) {
    var Q = G.q, c = 0;
    if (x > 0 && x < D.Lc) c = -0.22 * (Q.F + Q.U + Q.L + Q.D) * 0.5;
    else if (x <= 0) c = -0.12 * (Q.L + Q.D) * U.sat(1 + x / 120);
    else c = -0.12 * (Q.F + Q.U) * U.sat(1 - (x - D.Lc) / 120);
    return c;
  }
  function turbAt(x) {
    var Q = G.q, t = 0;
    if (x > 0 && x < D.Lc) t = Math.abs(Q.F) * (VF.over ? 0.7 : 0.38) + Math.abs(Q.U) * 0.55 + Math.abs(Q.L) * 0.45 + Math.abs(Q.D) * (VD.over ? 0.3 : 0.12);
    else if (x <= 0) t = (Math.abs(Q.L) * 0.35 + Math.abs(Q.D) * 0.2) * U.sat(1 + x / 150);
    else t = (Math.abs(Q.U) * 0.4 + Math.abs(Q.F) * 0.1) * U.sat(1 - (x - D.Lc) / 150);
    return t;
  }
  G.turbAt = turbAt; G.currentAt = currentAt;

  function bonk(sp, gt, side) {
    var A = LK.audio;
    A.bonk(Math.min(1, sp / 8));
    G.found('bonk');
    sh.pitchV -= side * S.dir * Math.min(0.03, sp * 0.004);
    sh.rollV += (rnd() - 0.5) * Math.min(0.06, sp * 0.008);
    if (gt) {
      gt.wob = 1;
      if (sp > 1.8) gt.bent = Math.min(1, gt.bent + Math.min(0.7, (sp - 1.2) * 0.2));
      G.fx('bonk', [side > 0 ? S.x + S.L : S.x, S.y + 4, S.z]);
    }
    if (sp > 9) { dropBox(1); dropBox(-1); }
    if (G.pas) G.pas.bumps += 1;
  }

  function dropBox(side) {
    var b = S.dropTop(side);
    if (!b) return;
    LK.props.fallBox(b, side * S.dir);
    LK.audio.splashBig(0.5);
    if (G.counts.boxFall === undefined || sh.dropT <= 0) G.found('boxFall');
    sh.dropT = 2;
    if (G.pas) G.pas.falls++;
  }

  function shipUpdate(dt) {
    var A = LK.audio;
    if (!sh.present) return;
    var m = sh.mode, cx = S.cx(), lv = G.levelAt(cx), bed = G.bedAt(cx);
    /* 川底につく */
    var draft = 1.2;
    if (lv < bed + draft) {
      if (!sh.grounded) { sh.grounded = true; A.creak(); G.found('grounded'); sh.rollV += 0.02; }
    } else if (sh.grounded && lv > bed + draft + 0.15) { sh.grounded = false; A.floatUp(); sh.heaveV += 0.4; }
    var cur = currentAt(cx);
    if (sh.grounded) {
      S.v *= Math.exp(-6 * dt);
    } else if (m === 'idle') {
      S.v += ((sh.hold - S.x) * 0.12 - S.v * 0.55) * dt;
      S.v += (cur - S.v) * 0.35 * dt;
    } else {
      var T = sh.T + (m === 'go' ? sh.ext : 0), dist = T - S.x, sg = dist > 0 ? 1 : -1;
      var vmax = m === 'arrive' ? 8 : m === 'creep' ? 2.2 : m === 'back' ? (sh.backOut ? 5 : 2.4) : SPD[Math.max(1, sh.thr)];
      var vWant = sg * Math.min(vmax, Math.sqrt(2 * 1.7 * Math.abs(dist)));
      var speeding = Math.abs(vWant) > Math.abs(S.v) && S.v * sg >= 0;
      var acc = speeding ? 1.8 : 2.6;
      S.v += U.clamp(vWant - S.v, -acc * dt, acc * dt);
      S.v += (cur - S.v) * 0.12 * dt;
      if (Math.abs(dist) < 0.08 && Math.abs(S.v) < 0.1) arrived();
    }
    S.x += S.v * dt;
    /* 門にぶつかる */
    var lim = limits();
    if (S.x > lim.hi) { var sp = S.v; S.x = lim.hi; if (sp > 0.7) bonk(sp, lim.ghi, 1); S.v = -Math.max(0, sp) * 0.25; afterHit(); }
    else if (S.x < lim.lo) { var sp2 = -S.v; S.x = lim.lo; if (sp2 > 0.7) bonk(sp2, lim.glo, -1); S.v = Math.max(0, sp2) * 0.25; afterHit(); }

    /* 横ゆれ：壁にこつん */
    sh.vz += ((12.6 - S.z) * 0.25 - sh.vz * 0.7) * dt;
    S.z += sh.vz * dt;
    if (S.z < 8.0 || S.z > 17.2) {
      var vz = Math.abs(sh.vz);
      S.z = U.clamp(S.z, 8.0, 17.2);
      if (vz > 0.5) { A.boing(0.6); G.found('wallBump'); G.fx('bump', [cx, lv + 3, S.z < 10 ? 0.5 : D.Wc - 0.5]); if (G.pas) G.pas.bumps += 0.5; sh.rollV += (S.z < 10 ? 1 : -1) * 0.012; }
      sh.vz = -sh.vz * 0.3;
    }

    /* ゆれ（ばね）。流れが強いと、ゆさゆさ揺れる */
    var tb = turbAt(cx);
    sh.nz = U.approach(sh.nz, rnd() - 0.5, 2.5, dt);
    sh.rollV += (-2.4 * S.roll - 0.32 * sh.rollV + sh.nz * tb * 0.09) * dt;
    sh.pitchV += (-3.4 * S.pitch - 0.55 * sh.pitchV + sh.nz * tb * 0.006) * dt;
    sh.yawV += (-1.6 * S.yaw - 0.8 * sh.yawV + sh.vz * 0.002) * dt;
    sh.heaveV += (-2.0 * sh.heave - 0.6 * sh.heaveV + sh.nz * tb * 0.12) * dt;
    if (sh.wob > 0) { sh.wob -= dt; sh.rollV += Math.sin(G.t * 3.1) * 0.03 * dt; }
    S.roll += sh.rollV * dt; S.pitch += sh.pitchV * dt; S.yaw += sh.yawV * dt; sh.heave += sh.heaveV * dt;
    if (sh.grounded) { S.roll = U.approach(S.roll, 0.035, 1.2, dt); S.pitch = U.approach(S.pitch, -0.006 * S.dir, 1.2, dt); }
    S.roll = U.clamp(S.roll, -0.14, 0.14); S.pitch = U.clamp(S.pitch, -0.04, 0.04);
    if (G.pas) G.pas.maxRoll = Math.max(G.pas.maxRoll, Math.abs(S.roll));
    /* 大きく傾くと、上のコンテナが水にぽちゃん */
    sh.dropT -= dt;
    if (Math.abs(S.roll) > 0.058 && sh.dropT <= 0) dropBox(S.roll > 0 ? 1 : -1);

    S.y = sh.grounded ? bed + draft : lv;
    S.wl = sh.grounded ? lv : lv;
    S.bob = 0.06 * Math.sin(G.t * 0.9) + 0.03 * Math.sin(G.t * 2.3 + 1) + sh.heave;
    if (sh.grounded) S.bob = 0;
    S.acc = 0;
    passage();
  }

  function afterHit() {
    var lg = leg();
    if (sh.mode === 'go' || sh.mode === 'lunge' || sh.mode === 'creep') {
      /* ぶつかったら、門の手前までさがる */
      if (lg.gate && !G.passable(lg.gate)) sail(lg.creep, 1, 'back');
      else { sh.mode = 'idle'; sh.hold = S.x; }
    }
  }

  function arrived() {
    var m = sh.mode, A = LK.audio;
    S.v = 0;
    if (m === 'go' && sh.ext) {
      /* 行きすぎた：おっとっと、さがってもどる */
      G.found('overshoot'); A.beeps(2);
      if (G.pas) G.pas.bumps += 0.5;
      sail(sh.T, 1, 'back'); return;
    }
    if (m === 'lunge') { var lg = leg(); sail(lg.creep, 1, 'back'); return; }
    sh.mode = 'idle'; sh.hold = S.x; sh.thr = 0;
    if (m === 'arrive') { A.horn(1.0); S.puff(8, true); }
    if (m === 'back' && sh.backOut) {
      sh.backOut = false;
      if (zone() === (S.dir > 0 ? 'down' : 'up')) { G.found('backOut'); A.toot3(); G.pas = null; }
    }
  }

  /* ---------- ひとつの船が閘門を通りぬける（評価） ---------- */
  function passage() {
    var z = zone(), d = S.dir;
    if (!G.pas && ((d > 0 && S.x + S.L > 1 && S.x < D.apex) || (d < 0 && S.x < D.Lc - 1 && S.x + S.L > D.Lc))) {
      if (!sh.passed) G.pas = { dir: d, bumps: 0, rush: 0, small: 0, falls: 0, maxRoll: 0, over: false, perfect: false, t0: G.t };
    }
    if (!G.pas) return;
    if ((d > 0 && S.x > D.Lc + D.leaf + 2) || (d < 0 && S.x + S.L < -2)) finishPassage();
    else if ((d > 0 && z === 'down') || (d < 0 && z === 'up')) G.pas = null;   /* もどってしまった */
  }

  function finishPassage() {
    var p = G.pas, A = LK.audio;
    G.pas = null; sh.passed = true;
    var s = 3;
    s -= Math.min(2, p.rush * 1.5);
    s -= Math.min(1, p.small * 0.5);
    s -= Math.min(2, p.bumps * 0.75);
    if (p.falls > 0 || S.missing > 0) s -= 1;
    if (p.over) s -= 1;
    if (p.maxRoll > 0.05) s -= 1; else if (p.maxRoll > 0.028) s -= 0.5;
    if (p.perfect) s += 0.25;
    var gr = s >= 2.75 && S.missing === 0 ? 'great' : s >= 1.5 ? 'ok' : 'meh';
    G.result = { grade: gr, t: 0, score: s, p: p };
    G.found(gr);
    if (p.dir < 0) G.found('goDown');
    if (gr === 'great') { A.fanfare(); LK.props.balloons(); G.flagsT = 1; }
    else if (gr === 'ok') { A.chime(); A.horn(1.2); }
    else { A.meh(); sh.wob = 6; S.puff(6, false, true); G.mehT = 6; }
    /* 出ていった船はゆっくり進む */
    if (sh.mode === 'go') sh.thr = Math.min(sh.thr, 2);
  }

  /* ---------- 次の船 ---------- */
  function shipGone() {
    if (!sh.present) return true;
    var far = S.dir > 0 ? S.x > D.Lc + 260 : S.x + S.L < -260;
    if (!far) return false;
    var b = S.screenBox();
    var off = b.x1 < -40 || b.x0 > LK.cam.W + 40 || b.y1 < -40 || b.y0 > LK.cam.H + 40;
    return off || (S.dir > 0 ? S.x > D.Lc + 1500 : S.x + S.L < -1500);
  }
  function spawnShip() {
    G.save.ships = (G.save.ships || 1) + 1; G.persist();
    var dn = G.lv[1] > (D.yL + D.yU) * 0.5 ? -1 : 1;
    if (G.forceDir) dn = G.forceDir;
    S.dir = dn; S.build(G.save.ships);
    if (dn > 0) { S.setBow(G.WAIT_DOWN - 230); sh.T = G.WAIT_DOWN - S.L; }
    else { S.setBow(G.WAIT_UP + 230); sh.T = G.WAIT_UP; }
    S.v = dn * 7; S.z = 12.6; S.roll = 0; S.pitch = 0; S.yaw = 0;
    sh.mode = 'arrive'; sh.thr = 2; sh.ext = 0; sh.passed = false; sh.grounded = false; sh.wob = 0;
    sh.rollV = sh.pitchV = sh.yawV = sh.vz = 0;
    G.flagsT = 0; G.result = null;
  }

  /* ---------- 雨（空をさわると、上の運河が減っているときは雨がふる） ---------- */
  G.makeRain = function () {
    if (G.rain <= 0) { G.found('rain'); }
    G.rain = Math.min(14, Math.max(G.rain, 0) + 5);
    LK.audio.rainStart();
  };
  G.needRain = function () { return G.lv[2] < D.yU - 0.5; };

  /* ---------- 係の人（しばらく誰もさわらないとき、次の正しい手順） ---------- */
  function tapsN(fn, n) { return function () { for (var i = 0; i < n; i++) fn(); }; }
  function act(tgt, fn, n) { return { tgt: tgt, act: n ? tapsN(fn, n) : fn }; }
  function plan() {
    var lv = G.lv, i;
    /* 1) なおす */
    if (VF.popped) return act('wheelF', function () { G.fixWheel(VF); });
    if (VD.popped) return act('wheelD', function () { G.fixWheel(VD); });
    var gts = [GL, GU];
    for (i = 0; i < 2; i++) if (gts[i].hot > 0) return act('house' + gts[i].name, (function (gt) { return function () { G.cool(gt); }; })(gts[i]));
    for (i = 0; i < 2; i++) if (gts[i].bent > 0.04) return act('gate' + gts[i].name, (function (gt) { return function () { G.cmdGate(gt); }; })(gts[i]));
    var bx = LK.props.floatingBox();
    if (bx && sh.present) return act(bx, function () { LK.props.tapBox(bx); });
    if (GL.motor || GU.motor) return { busy: true };
    /* 2) 両方の門が開いている／水が素通り */
    if (GL.open > 0.03 && GU.open > 0.03) {
      var z0 = zone();
      var closeL = !(z0 === 'gate' && S.x < D.leaf + 2) && !(sh.present && S.x < D.leaf + 0.8 && S.x + S.L > -0.5);
      return act(closeL ? 'gateL' : 'gateU', function () { G.cmdGate(closeL ? GL : GU); });
    }
    if (VF.notch > 0 && GL.open > 0.03) return act('valveF', function () { G.cmdValve(VF, 'hold'); });
    if (VD.notch > 0 && GU.open > 0.03) return act('valveD', function () { G.cmdValve(VD, 'hold'); });
    if (VF.notch > 0 && VD.notch > 0) return act('valveD', function () { G.cmdValve(VD, 'hold'); });
    /* 3) 上の運河が減っている：雨をよぶ */
    if (lv[2] < D.yU - 0.6) {
      if (G.rain <= 0.5) return act('sky', G.makeRain);
      return { busy: true };
    }
    if (!sh.present) return null;
    if (sh.grounded) return { busy: true };
    if (sh.mode !== 'idle') return { busy: true };
    var z = zone(), d = S.dir;
    var ship = function (n) { return act('ship', function () { G.cmdShip('tap'); }, n); };
    var gate = function (gt) { return act('gate' + gt.name, function () { G.cmdGate(gt); }); };
    var valve = function (v) { return act('valve' + v.name, function () { G.cmdValve(v, 'tap'); }, 2); };
    var lower = lv[1] - lv[0], upper = lv[2] - lv[1];
    if (z === 'gate') return ship(1);
    if (d > 0) {
      if (z === 'down') {
        if (GU.open > 0.01) return gate(GU);
        if (lower > 0.06) return VD.notch ? { busy: true, tgt: 'valveD' } : valve(VD);
        if (GL.open < 0.99) return gate(GL);
        return ship(2);
      }
      if (z === 'ch') {
        if (GL.open > 0.01) return S.x < D.leaf + 1 ? ship(1) : gate(GL);
        if (upper > 0.06 || lv[2] < D.yU - 0.04) return VF.notch ? { busy: true, tgt: 'valveF' } : valve(VF);
        if (GU.open < 0.99) return gate(GU);
        return ship(1);
      }
      if (z === 'up') { if (GU.open > 0.01 && S.x > D.Lc + D.leaf + 4) return gate(GU); return null; }
    } else {
      if (z === 'up') {
        if (GL.open > 0.01) return gate(GL);
        if (upper > 0.06 || lv[2] < D.yU - 0.04) return VF.notch ? { busy: true, tgt: 'valveF' } : valve(VF);
        if (GU.open < 0.99) return gate(GU);
        return ship(2);
      }
      if (z === 'ch') {
        if (GU.open > 0.01) return gate(GU);
        if (lower > 0.06) return VD.notch ? { busy: true, tgt: 'valveD' } : valve(VD);
        if (GL.open < 0.99) return gate(GL);
        return ship(1);
      }
      if (z === 'down') { if (GL.open > 0.01 && S.x + S.L < -4) return gate(GL); return null; }
    }
    return null;
  }
  G.plan = plan;

  G.cool = function (gt) {
    if (gt.hot <= 0) return;
    gt.hot = Math.max(0, gt.hot - 3.2);
    LK.audio.cool(); G.fx('steam', gt);
    if (gt.hot <= 0) { gt.hot = 0; LK.audio.fixed(); }
  };

  /* 効果（props が描く） */
  G.fx = function (kind, a) { if (LK.props && LK.props.fx) LK.props.fx(kind, a); };

  /* ---------- まいフレーム ---------- */
  G.update = function (dt) {
    G.t += dt; G.idle += dt;
    var lv = G.lv, A = LK.audio;
    gateUpdate(GL, dt); gateUpdate(GU, dt);
    valveUpdate(VF, dt, G.q.F); valveUpdate(VD, dt, G.q.D);
    var prevHead = lv[2] - lv[1], prevLow = lv[1] - lv[0];
    levels(dt);
    if (G.rain > 0) G.rain -= dt;
    /* 水が上まで届いた／下までぬけた */
    G.topT -= dt;
    if (VF.open > 0.1 && prevHead >= 0.03 && lv[2] - lv[1] < 0.03 && lv[2] > D.yU - 0.3 && G.topT <= 0) { A.chime(); G.topT = 6; G.topAt = G.t; }
    if (VD.open > 0.1 && prevLow >= 0.03 && lv[1] - lv[0] < 0.03 && G.topT <= 0) { A.chimeDown(); G.topT = 6; }
    /* 水の素通り（下の門が開いたまま水を入れる） */
    var through = Math.min(Math.max(0, G.q.F + G.q.U), Math.max(0, G.q.L + G.q.D));
    G.through = U.approach(G.through || 0, through, 2, dt);
    if (G.through > 0.6) { G.throughT = (G.throughT || 0) + dt; if (G.throughT > 2 && !G.passFlag) { G.passFlag = true; G.found('passThrough'); } }
    else { G.throughT = 0; if (G.through < 0.1) G.passFlag = false; }
    /* 川底が見えてきた */
    if (lv[2] < D.upBot + 1.6 && !G.bedFlag) { G.bedFlag = true; G.found('riverbed'); A.bedReveal(); LK.props.makeBed(); }
    if (lv[2] > D.yU - 0.3) G.bedFlag = false;
    if (G.rush) { G.rush.t += dt; if (G.rush.t > 5) G.rush = null; }
    if (G.result) { G.result.t += dt; }
    if (G.mehT > 0) { G.mehT -= dt; if (Math.random() < dt * 1.2) S.puff(1, false, true); }
    G.flagsT = G.flagsT || 0;
    S.flags = U.approach(S.flags, G.flagsT, 0.8, dt);
    shipUpdate(dt);
    S.update(dt);
    if (shipGone()) spawnShip();
    LK.props.update(dt);
    /* 係の人 */
    G.kT -= dt;
    var delay = G.touched ? G.KEEPER_IDLE : 0.3;
    G.hint = null;
    var p = plan();
    if (p) G.hint = p.tgt || null;
    if (G.t > G.WAIT && G.idle > delay && G.kT <= 0 && p && p.act && !LK.param('nokeeper', '')) { G.byKeeper = true; p.act(); G.byKeeper = false; G.kT = G.touched ? 1.6 : 0.4; }
    /* 信号・音 */
    G.gateMoving = (GL.motor !== 0 && GL.hot <= 0) || (GU.motor !== 0 && GU.hot <= 0);
    G.fillValve = VF.open; G.drainValve = VD.open;
    var SC = LK.scene;
    SC.signal.low = G.passable(GL) ? 'go' : 'stop';
    SC.signal.up = G.passable(GU) ? 'go' : 'stop';
    if (!LK.world.wetHold) LK.world.wetA = Math.max(0, LK.world.wetA - dt / 25);
    if (G.q.D + G.q.L > 0.3) LK.world.wetA = 1;
  };

  /* さわった（どこでも）：遊んでいるあいだは、係の人は待つ */
  G.touch = function () { G.taps++; G.idle = 0; G.touched = true; };
})(window);
