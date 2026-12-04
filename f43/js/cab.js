/* 新幹線 — 運転台：レバー（進む／ブレーキ）・速度計・ボタン（警笛・パンタグラフ・ワイパー・前後・ドア）
   揺れ（カーブの速さで3段階）・お守り人形・お茶・洗車機・駅でとまる（ぴったり／行き過ぎ→バック） */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, V = SK.view, cam = SK.cam, S = SK.sky, ST = SK.station, R = SK.route, D = U.DEG;
  var CB = SK.cab = { on: false };
  var VMAX = 75, YR = ST.YR, EYE = 3.0, TIP = 9;
  var st = null;
  CB.state = function () { return st; };

  function emit(n, d) { SK.game.events.push([n, d || null]); }
  function rnd() { return Math.random(); }

  /* ---------- 始める ---------- */
  CB.start = function (o) {
    o = o || {};
    st = {
      t: 0, s: 0, v: 0, lever: 0, leverT: 0, leverPrev: 0, slamT: -9, rev: 1, revA: 1,
      panto: 1, pantoA: 1, breaker: 0, tired: 0, pantoTaps: [], doors: 0, doorA: 0,
      roll: 0, rollV: 0, sway: 0, kick: 0, pitchK: 0, pitchV: 0, yawJ: 0, alat: 0, alon: 0, aBrake: 0,
      charm: { a: 0, av: 0, b: 0, bv: 0, pokes: [] },
      tea: { lvl: 0.95, tilt: 0, tiltV: 0, down: 0, downA: 0, puddle: 0, drops: [], wipeT: 0, spilled: 0 },
      foam: [], drops: [], bubbles: [], sparks: [], stars: [], flash: 0,
      wiper: { on: 0, ang: 0, dir: 1, sweeps: 0 },
      wash: { inside: 0, tIn: 0, dist: 0, stopT: 0, passes: 0, result: null, rinse: 0, taps: [] },
      curve: -1, curveMax: 0, curves: [], bigT: 0,
      stop: { state: 'run', e: 0, tries: 0, still: 0, jolt: 0, smooth: 0 },
      atc: 0, wet: o.rain ? 1 : 0, rain: !!o.rain, slip: 0, horn: [], hornT: -9, melodyT: -9, buzzT: -9,
      bumped: 0, pantoUpSpark: 1, result: null, doneT: -1, hintLever: 1, hintWash: 1, wiggle: {}, shine0: o.shine || 0, finish: o.onFinish || null, onResult: o.onResult || null,
      log: []
    };
    R.wash.on = 0; R.wash.spin = 0; R.wash.brushIn = 0; R.wash.soap = 1;
    CB.on = true;
    if (st.rain) for (var i = 0; i < 40; i++) addDrop(rnd(), rnd() * 0.9);
  };
  CB.stop = function () { CB.on = false; };

  function addLog(k) { if (st.log.indexOf(k) < 0) st.log.push(k); }

  /* ---------- 画面の割りつけ ---------- */
  var L = {};
  function layout() {
    var W = V.W, H = V.H, port = H > W * 1.05, m = Math.min(W, H);
    L.W = W; L.H = H; L.port = port;
    L.dashTop = H * (port ? 0.76 : 0.73); L.dh = H - L.dashTop;
    L.br = Math.max(34, Math.min(56, m * 0.062));
    var by = L.dashTop + L.dh * 0.52;
    if (!port) {
      var bx0 = Math.max(L.br + 14, W * 0.055), sp = L.br * 2.45;
      L.btn = { horn: [bx0, by], panto: [bx0 + sp, by], wiper: [bx0 + sp * 2, by], rev: [bx0 + sp * 3, by] };
      L.sp = [W * 0.5, L.dashTop + L.dh * 0.56, Math.min(L.dh * 0.42, W * 0.085)];
      L.btn.door = [W * 0.5 + L.sp[2] + L.br * 1.9, by];
      L.tea = [W * 0.5 + L.sp[2] + L.br * 4.3, L.dashTop + 2];
    } else {
      var c0 = L.br + 16, c1 = c0 + L.br * 2.3, r0 = L.dashTop + L.dh * 0.3, r1 = L.dashTop + L.dh * 0.72;
      L.btn = { horn: [c0, r0], panto: [c1, r0], wiper: [c0, r1], rev: [c1, r1] };
      L.sp = [W * 0.5, L.dashTop + L.dh * 0.5, Math.min(L.dh * 0.36, W * 0.13)];
      L.btn.door = [W * 0.5 + L.sp[2] + L.br * 1.6, L.dashTop + L.dh * 0.25];
      L.tea = [W * 0.5 + L.sp[2] + L.br * 1.6, L.dashTop + L.dh * 0.5];
    }
    /* レバー（右）：窓の下の方からダッシュボードまで、長く */
    L.lx = W - Math.max(58, m * 0.085);
    L.ly0 = H * (port ? 0.56 : 0.47); L.ly1 = H - Math.max(26, L.dh * 0.12);
    L.lw = Math.max(40, m * 0.06);
    L.charm = [W * (port ? 0.3 : 0.33), H * 0.055];
    L.gauge = [W * 0.3, W * 0.7, L.dashTop - Math.max(28, H * 0.04)];
    return L;
  }
  CB.layout = layout;
  function leverY(v) { var mid = (L.ly0 + L.ly1) * 0.5, half = (L.ly1 - L.ly0) * 0.5 - L.lw * 0.3; return mid - v * half; }
  function leverFromY(y) {
    var mid = (L.ly0 + L.ly1) * 0.5, half = (L.ly1 - L.ly0) * 0.5 - L.lw * 0.3, v = U.clamp((mid - y) / half, -1, 1);
    if (Math.abs(v) < 0.12) v = 0;
    return v;
  }

  /* ---------- 入力 ---------- */
  var ptr = {};
  function near(x, y, c, r) { var dx = x - c[0], dy = y - c[1]; return dx * dx + dy * dy < r * r; }
  CB.down = function (id, x, y) {
    if (!st) return;
    layout();
    if (st.doneT >= 0 && st.t - st.doneT > 1.2) { if (st.finish && !st.finished) { st.finished = 1; st.finish(st.result); } return; }
    /* レバー（横に広めに：指が少しずれてもよい） */
    if (x > L.lx - L.lw * 1.6 && y > L.ly0 - L.lw && y < L.H) {
      ptr[id] = 'lever'; st.leverT = leverFromY(y); st.hintLever = 0; return;
    }
    var r = L.br * 1.35, b;
    for (b in L.btn) {
      if (near(x, y, L.btn[b], r)) { press(b); ptr[id] = 'btn'; return; }
    }
    /* お茶・こぼれたお茶 */
    if (near(x, y, [L.tea[0], L.tea[1] + L.dh * 0.24], L.br * 1.7)) { tapTea(); ptr[id] = 'tea'; return; }
    /* お守り人形 */
    var cp = charmPos();
    if (near(x, y, cp, L.br * 1.4)) { pokeCharm(); ptr[id] = 'charm'; return; }
    /* 洗車機（窓の向こう） */
    if (y < L.dashTop) {
      var ws = R.washScreen();
      if (ws && ws.d < 160 && near(x, y, [ws.x, ws.y], ws.r * 1.3)) { tapWash(); ptr[id] = 'wash'; return; }
    }
    ptr[id] = 'none';
  };
  CB.move = function (id, x, y) {
    if (!st || ptr[id] !== 'lever') return;
    st.leverT = leverFromY(y);
  };
  CB.up = function (id) { delete ptr[id]; };

  function wiggle(b) { st.wiggle[b] = 1; if (st.t - st.buzzT > 0.5) { st.buzzT = st.t; emit('buzz'); } }

  function press(b) {
    var t = st.t;
    if (b === 'horn') {
      st.horn.push(t); while (st.horn.length && t - st.horn[0] > 1.4) st.horn.shift();
      if (st.horn.length >= 3 && t - st.melodyT > 4) { st.melodyT = t; st.horn.length = 0; emit('melody'); addLog('melody'); st.charm.av += 3; }
      else if (t - st.hornT > 0.35) { st.hornT = t; emit('horn2'); }
    } else if (b === 'panto') {
      if (st.tired > 0) { wiggle('panto'); return; }
      st.pantoTaps.push(t); while (st.pantoTaps.length && t - st.pantoTaps[0] > 4) st.pantoTaps.shift();
      if (st.breaker) { st.breaker = 0; st.panto = 1; emit('pantoUp'); return; }
      st.panto = st.panto ? 0 : 1;
      emit(st.panto ? 'pantoUp' : 'pantoDown');
      if (st.pantoTaps.length >= 6) { st.tired = 3.5; st.panto = 1; st.pantoTaps.length = 0; addLog('sparkShow'); sparkBurst(26, 1); }
    } else if (b === 'wiper') {
      st.wiper.on = st.wiper.on ? 0 : 1; emit('click');
    } else if (b === 'rev') {
      if (Math.abs(st.v) > 0.4) { wiggle('rev'); return; }
      st.rev = -st.rev; emit('click');
    } else if (b === 'door') {
      if (st.stop.state === 'arrived' && Math.abs(st.v) < 0.05) {
        if (!st.doors) { st.doors = 1; emit('doorOpen'); finishRide(); }
      } else wiggle('door');
    }
  }

  function tapTea() {
    var te = st.tea;
    if (te.puddle > 0.02 || te.down) {
      te.wipeT = 0.6; te.puddle = Math.max(0, te.puddle - 0.38); emit('wipe');
      if (te.puddle <= 0.02 && te.down) { te.down = 0; te.lvl = 0.7; addLog('teaFix'); emit('clink'); }
    } else {
      /* ひとくち飲む（へる） */
      te.lvl = Math.max(0.15, te.lvl - 0.2); te.tiltV += 2; emit('clink');
    }
  }
  function pokeCharm() {
    var c = st.charm, t = st.t;
    c.pokes.push(t); while (c.pokes.length && t - c.pokes[0] > 2.5) c.pokes.shift();
    c.av += (rnd() < 0.5 ? -1 : 1) * (2.5 + c.pokes.length * 1.2);
    emit('jingle');
    if (c.pokes.length >= 5) { addLog('charmSpin'); c.av += 14; c.pokes.length = 0; }
  }
  function tapWash() {
    var w = R.wash, t = st.t;
    st.wash.taps.push(t); while (st.wash.taps.length && t - st.wash.taps[0] > 2.5) st.wash.taps.shift();
    w.on = w.on ? 0 : 1; st.hintWash = 0;
    if (st.wash.taps.length >= 4) { w.on = 1; w.soap = 2.2; addLog('soapMax'); st.wash.taps.length = 0; }
    emit(w.on ? 'washOn' : 'click');
  }

  /* ---------- 窓のしずく・あわ・シャボン玉・火花 ---------- */
  function addDrop(x, y) { if (st.drops.length < 90) st.drops.push({ x: x, y: y, r: 0.004 + rnd() * 0.01, vy: 0, life: 0 }); }
  function addFoam(x, y, r) { if (st.foam.length < 70) st.foam.push({ x: x, y: y, r: r, a: 0, k: rnd() }); }
  function addBubble(x, y, big) { if (st.bubbles.length < 60) st.bubbles.push({ x: x, y: y, r: (big ? 0.03 : 0.012) + rnd() * 0.025, vx: (rnd() - 0.5) * 0.06, vy: -0.05 - rnd() * 0.08, life: 0, max: 3 + rnd() * 3, hue: rnd() * 360 }); }
  function sparkBurst(n, big) {
    st.flash = Math.max(st.flash, big ? 0.6 : 0.35);
    for (var i = 0; i < n; i++) st.sparks.push({ x: 0.3 + rnd() * 0.4, y: 0.02 + rnd() * 0.05, vx: (rnd() - 0.5) * 0.5, vy: rnd() * 0.25, life: 0, max: 0.4 + rnd() * 0.5 });
    emit('spark', { big: big ? 1 : 0 });
    st.sparkN = (st.sparkN || 0) + 1; addLog('spark');
  }
  function addStars(n) { for (var i = 0; i < n; i++) st.stars.push({ x: rnd(), y: rnd() * 0.7, life: 0, max: 0.8 + rnd() * 1.2, s: 0.6 + rnd() }); }

  /* ---------- 1フレーム ---------- */
  CB.update = function (dt) {
    if (!st) return;
    var t = (st.t += dt), i;
    var p = R.at(st.s), k = p.k;
    /* レバーは指の位置へなめらかに */
    var lv0 = st.lever;
    st.lever += (st.leverT - st.lever) * (1 - Math.exp(-dt * 14));
    if (st.lever < -0.85 && st.leverPrev > -0.2 && st.v > 6) { st.slamT = t; }
    if (t - (st.levT0 || 0) > 0.25) { st.leverPrev = st.lever; st.levT0 = t; }
    var pw = Math.max(0, st.lever), bk = Math.max(0, -st.lever);
    /* パンタグラフの上げ下げ */
    st.pantoA += ((st.panto && !st.breaker ? 1 : 0) - st.pantoA) * (1 - Math.exp(-dt * 5));
    if (st.panto && !st.breaker && st.pantoA > 0.9 && !st.pantoUpSpark) { st.pantoUpSpark = 1; sparkBurst(6, 0); }
    if (!(st.panto && !st.breaker)) st.pantoUpSpark = 0;
    if (st.tired > 0) st.tired -= dt;
    /* ブレーカー：パンタのボタンで直せる（光って知らせる）。気づかなくても、しばらくすると自分でもどる */
    if (st.breaker) {
      st.breakerT = (st.breakerT || 0) + dt;
      if (st.breakerT > 9) { st.breaker = 0; st.breakerT = 0; emit('pantoUp'); }
    } else st.breakerT = 0;
    var powerOK = st.pantoA > 0.95 && !st.doors && st.contactOK !== 0;
    /* 力 */
    var a = 0, wetK = st.wet ? 0.68 : 1;
    if (pw > 0) {
      if (!powerOK) {
        if (pw > 0.3 && t - st.buzzT > 1.2) { st.buzzT = t; emit('buzz'); st.wiggle[st.doors ? 'door' : 'panto'] = 1; }
      } else {
        var ap = pw * 2.7 * (1 - 0.62 * Math.min(1, Math.abs(st.v) / VMAX));
        if (st.rev < 0) ap = Math.abs(st.v) < 8 || st.v > 0 ? pw * 1.4 : 0;
        /* ぬれたレールで強く進むと空転 */
        st.slip = 0;
        if (st.wet && pw > 0.62 && Math.abs(st.v) < 30) { st.slip = 1; ap *= 0.45; if (rnd() < dt * 3) addLog('slip'); }
        a += ap * st.rev;
      }
    }
    var brk = bk * 3.5 * wetK;
    /* ATC：駅に近いのに速すぎると自動でブレーキ */
    st.atc = 0;
    var toStop = R.STOP_S - st.s;
    if (toStop < 1000 && st.v > 0) {
      var vAllow = Math.sqrt(2 * 2.4 * Math.max(0, toStop + 55)) + 2;
      if (st.v > vAllow) { st.atc = 1; brk = Math.max(brk, 3.0); if (!st.atcOn) { st.atcOn = 1; emit('atc'); addLog('atc'); } }
    }
    if (!st.atc) st.atcOn = 0;
    var drag = 0.05 + 0.000022 * st.v * st.v;
    var dec = brk + drag;
    var v0 = st.v;
    st.v += a * dt;
    if (st.v > 0) st.v = Math.max(0, st.v - dec * dt); else if (st.v < 0) st.v = Math.min(0, st.v + dec * dt);
    if (st.v > VMAX) st.v = VMAX;
    st.s += st.v * dt;
    st.alon = (st.v - v0) / Math.max(1e-3, dt);
    st.aBrake = U.approach(st.aBrake, -st.alon * (st.v >= 0 ? 1 : -1), 8, dt);
    /* 車止め（車庫でバックしすぎ） */
    if (st.s < -3.5) {
      st.s = -3.5; if (st.v < -0.4) { st.kick += Math.min(1, -st.v * 0.5); st.pitchV += 1.2; st.charm.bv += 6; emit('bump'); addLog('bump'); st.bumped = 1; }
      st.v = Math.abs(st.v) * 0.25;
    }
    /* 横の加速度と揺れ */
    st.alat = st.v * st.v * k;
    var ex = Math.max(0, Math.abs(st.alat) - 1.6), sgn = st.alat > 0 ? 1 : -1;
    var rollT = k * 4 - sgn * ex * 0.011;
    var vib = Math.min(1, Math.abs(st.v) / VMAX);
    st.sway = U.approach(st.sway, ex, 3, dt);
    var force = (rollT - st.roll) * 30 - st.rollV * 3.2;
    if (ex > 1.6) force += (rnd() - 0.5) * (ex - 1.2) * 1.6 + Math.sin(t * 7.3) * (ex - 1.6) * 0.9;
    st.rollV += force * dt; st.roll += st.rollV * dt;
    st.kick *= Math.exp(-dt * 4);
    /* 止まったまま何もしていない：レバーの合図をもう一度 */
    if (Math.abs(st.v) < 0.3 && Math.abs(st.leverT) < 0.1 && st.stop.state !== 'arrived' && st.doneT < 0) st.stillT = (st.stillT || 0) + dt; else st.stillT = 0;
    if (st.extShake) st.extShake *= Math.exp(-dt * 2.2);
    /* カーブの結果（出るときに） */
    var ci = -1;
    for (i = 0; i < R.curves.length; i++) if (st.s >= R.curves[i].s0 && st.s <= R.curves[i].s1) { ci = i; break; }
    if (ci !== st.curve) {
      if (st.curve >= 0 && st.curveMax > 0.2) {
        var tier = st.curveMax < 1.7 ? 'smooth' : st.curveMax < 3.3 ? 'sway' : 'big';
        st.curves.push(tier); addLog('curve_' + tier);
      }
      st.curve = ci; st.curveMax = 0; st.bigT = 0;
    }
    if (ci >= 0) st.curveMax = Math.max(st.curveMax, Math.abs(st.alat));
    /* 大きく揺れるとパンタグラフが架線からはなれて小さな火花・ブレーカーが落ちる */
    if (ex > 1.6 && st.pantoA > 0.9) {
      st.bigT += dt;
      if (rnd() < dt * (ex - 1.2) * 1.2) { sparkBurst(4, 0); st.contactOK = 0; st.contactT = 0.25; }
      if (st.bigT > 1.6 && !st.breaker) { st.breaker = 1; sparkBurst(14, 1); addLog('breaker'); emit('breaker'); }
    }
    if (st.contactT > 0) { st.contactT -= dt; if (st.contactT <= 0) st.contactOK = 1; }
    /* 前後のゆれ（急ブレーキ・止まるときのガックン） */
    var pf = -st.pitchK * 40 - st.pitchV * 6;
    st.pitchV += pf * dt; st.pitchK += st.pitchV * dt;
    /* 止まった瞬間 */
    if (Math.abs(v0) > 0.05 && Math.abs(st.v) <= 0.05) {
      var hard = st.aBrake > 2.3 || t - st.slamT < 1.5;
      if (hard) { st.pitchV += 1.6; st.charm.bv += 9; st.tea.tiltV += 6; st.stop.jolt = 1; emit('jolt'); addLog('jolt'); }
      else st.stop.smooth = 1;
    }
    if (t - st.slamT < 0.05) { st.charm.bv += 4; st.tea.tiltV += 3; }

    /* お守り人形（ふりこ） */
    var c = st.charm, gL = 30;
    c.av += (-gL * Math.sin(c.a) - 1.1 * c.av - (st.alat * 1.4 + st.rollV * 3) * Math.cos(c.a)) * dt;
    c.a += c.av * dt;
    c.bv += (-gL * Math.sin(c.b) - 1.4 * c.bv + (-st.alon * 1.6) * Math.cos(c.b)) * dt;
    c.b += c.bv * dt; c.b = U.clamp(c.b, -1.3, 1.3);
    if (Math.abs(c.a) > Math.PI) addLog('charmSpin');
    /* お茶 */
    var te = st.tea;
    var tf = (-st.alat * 0.06 - st.alon * 0.03) - te.tilt;
    te.tiltV += (tf * 40 - te.tiltV * 5) * dt + (ex > 1.6 ? (rnd() - 0.5) * ex * 0.4 : 0);
    te.tilt += te.tiltV * dt;
    if (!te.down) {
      var thr = 0.2 + 0.3 * (1 - te.lvl);
      if (Math.abs(te.tilt) > thr && te.lvl > 0.1) {
        var spill = (Math.abs(te.tilt) - thr) * dt * 2.2;
        te.lvl = Math.max(0.05, te.lvl - spill); te.puddle = Math.min(1, te.puddle + spill * 1.6);
        if (rnd() < 0.5) te.drops.push({ x: (te.tilt > 0 ? 1 : -1) * 0.4, y: -0.9, vx: (te.tilt > 0 ? 1 : -1) * (0.6 + rnd()), vy: -1 - rnd(), life: 0 });
        if (!te.spilled) { te.spilled = 1; addLog('tea'); emit('splash'); }
      }
      if ((Math.abs(st.alat) > 5.2 || (ex > 2.4 && Math.abs(te.tilt) > 0.55)) && te.lvl > 0.1) {
        te.down = 1; te.puddle = Math.min(1, te.puddle + te.lvl * 0.9); te.lvl = 0; addLog('tea'); addLog('teaDown'); emit('splash');
      }
    }
    te.downA += ((te.down ? 1 : 0) - te.downA) * (1 - Math.exp(-dt * 8));
    if (te.wipeT > 0) te.wipeT -= dt;
    for (i = te.drops.length - 1; i >= 0; i--) { var dr = te.drops[i]; dr.life += dt; dr.vy += 6 * dt; dr.x += dr.vx * dt; dr.y += dr.vy * dt; if (dr.life > 0.7) te.drops.splice(i, 1); }

    /* 洗車機 */
    updateWash(dt);
    /* 雨・しずく・ワイパー */
    if (st.rain) { if (rnd() < dt * (8 + Math.abs(st.v) * 0.3)) addDrop(rnd(), rnd() * 0.95); }
    for (i = st.drops.length - 1; i >= 0; i--) {
      var d = st.drops[i]; d.life += dt;
      /* 速いと風で上へ・外へ流れる */
      var sp = Math.abs(st.v) / VMAX;
      d.y += (0.02 - sp * 0.5) * dt; d.x += (d.x - 0.5) * sp * 0.6 * dt;
      if (d.y < -0.05 || d.x < -0.05 || d.x > 1.05 || d.life > 14) st.drops.splice(i, 1);
    }
    var wp = st.wiper;
    if (wp.on || wp.ang > 0.01) {
      wp.ang += wp.dir * dt * 2.6;
      if (wp.ang >= 1) { wp.ang = 1; wp.dir = -1; wipeSweep(); }
      if (wp.ang <= 0) { wp.ang = 0; wp.dir = 1; if (!wp.on) wp.ang = 0; else wipeSweep(); }
    }
    for (i = 0; i < st.foam.length; i++) st.foam[i].a = Math.min(1, st.foam[i].a + dt * 3);
    /* 走っていると、あわは風で少しずつ飛んでいく（ワイパーならすぐ） */
    if (st.v > 12 && !st.wash.inside) {
      for (i = st.foam.length - 1; i >= 0; i--) {
        var fo = st.foam[i]; fo.r -= dt * 0.0045 * (st.v / 40); fo.y -= dt * 0.012 * (st.v / 40); fo.x += (fo.x - 0.5) * dt * 0.02;
        if (fo.r < 0.012) st.foam.splice(i, 1);
      }
      if (st.foam.length === 0 && st.hadFoam) { st.hadFoam = 0; addLog('wiped'); }
    }
    for (i = st.bubbles.length - 1; i >= 0; i--) {
      var bb = st.bubbles[i]; bb.life += dt; bb.x += bb.vx * dt; bb.y += bb.vy * dt; bb.vx += (rnd() - 0.5) * 0.1 * dt;
      if (bb.life > bb.max || bb.y < -0.1) st.bubbles.splice(i, 1);
    }
    for (i = st.sparks.length - 1; i >= 0; i--) { var sk = st.sparks[i]; sk.life += dt; sk.vy += 0.6 * dt; sk.x += sk.vx * dt; sk.y += sk.vy * dt; if (sk.life > sk.max) st.sparks.splice(i, 1); }
    for (i = st.stars.length - 1; i >= 0; i--) { st.stars[i].life += dt; if (st.stars[i].life > st.stars[i].max) st.stars.splice(i, 1); }
    st.flash *= Math.exp(-dt * 6);
    for (var wb in st.wiggle) { st.wiggle[wb] -= dt * 2.5; if (st.wiggle[wb] <= 0) delete st.wiggle[wb]; }
    st.doorA += ((st.doors ? 1 : 0) - st.doorA) * (1 - Math.exp(-dt * 5));

    /* 駅でとまる */
    updateStop(dt);
    if (st.doneT >= 0 && t - st.doneT > 4.2 && !st.finished) { st.finished = 1; if (st.finish) st.finish(st.result); }
  };

  function wipeSweep() {
    var wp = st.wiper; wp.sweeps++;
    emit('wiper');
    st.drops.length = Math.floor(st.drops.length * 0.15);
    for (var i = st.foam.length - 1; i >= 0; i--) { st.foam[i].r *= 0.62; if (st.foam[i].r < 0.012) st.foam.splice(i, 1); }
    if (st.foam.length === 0 && st.hadFoam) { st.hadFoam = 0; addLog('wiped'); }
  }

  function updateWash(dt) {
    var w = R.wash, ws = st.wash, a = R.WASH[0], b = R.WASH[1];
    w.spin += dt * (w.on ? 1.6 : 0);
    var cabIn = st.s > a - 2 && st.s < b + 2;
    w.brushIn = U.approach(w.brushIn || 0, w.on && st.s > a - 30 && st.s < b + 40 ? 1 : 0, 3, dt);
    if (cabIn && w.on) {
      if (!ws.inside) { ws.inside = 1; ws.tIn = 0; ws.dist = 0; emit('washIn'); }
      ws.tIn += dt; ws.dist += Math.abs(st.v) * dt;
      var rate = 18 * w.soap;
      if (rnd() < dt * 25) addDrop(rnd(), rnd() * 0.9);
      if (rnd() < dt * rate * 0.35) addFoam(0.1 + rnd() * 0.8, 0.05 + rnd() * 0.75, 0.03 + rnd() * 0.06 * w.soap);
      if (Math.abs(st.v) < 0.3) {
        ws.stopT += dt;
        if (ws.stopT > 1.5) {
          if (!ws.overflow) { ws.overflow = 1; addLog('bubbles'); emit('bubbles'); }
          if (rnd() < dt * 14 * w.soap) addBubble(0.1 + rnd() * 0.8, 0.5 + rnd() * 0.4, 1);
          if (rnd() < dt * 10) addFoam(0.05 + rnd() * 0.9, rnd() * 0.85, 0.05 + rnd() * 0.08);
        }
      } else ws.stopT = 0;
      if (rnd() < dt * 5 * w.soap) addBubble(rnd(), 0.6 + rnd() * 0.3, 0);
      st.hadFoam = 1;
    } else if (ws.inside) {
      ws.inside = 0;
      if (st.v > 0 && st.s >= b) {
        var avg = ws.dist / Math.max(0.2, ws.tIn);
        ws.passes++;
        var res;
        if (ws.overflow) res = 'bubbles';
        else if (ws.passes >= 2 && avg < 9) res = 'double';
        else if (avg < 4.2) res = 'shiny';
        else if (avg < 9) res = 'ok';
        else res = 'foam';
        ws.result = res; addLog('wash_' + res);
        emit('washOut', { res: res });
        if (res === 'shiny' || res === 'double') { ws.rinse = 1; addStars(res === 'double' ? 40 : 24); }
        else if (res === 'ok') { ws.rinse = 0.5; addStars(8); }
        else if (res === 'foam') { for (var i = 0; i < 26; i++) addFoam(rnd(), rnd() * 0.85, 0.05 + rnd() * 0.08); }
      }
    }
    /* すすぎ（ゆっくり通ると、出口で水が泡を流す） */
    if (ws.rinse > 0) {
      ws.rinse -= dt * 0.6;
      for (var j = st.foam.length - 1; j >= 0; j--) { st.foam[j].r -= dt * 0.05 * (1 + ws.rinse); if (st.foam[j].r < 0.01) st.foam.splice(j, 1); }
      if (rnd() < dt * 6) addStars(1);
    }
  }

  function updateStop(dt) {
    var sp = st.stop, e = st.s - R.STOP_S;
    if (sp.state === 'done') return;
    var still = Math.abs(st.v) < 0.05 && st.lever <= 0.05;
    if (still) sp.still += dt; else sp.still = 0;
    if (st.s < R.STOP_S - 320) return;
    if (sp.still > 0.35 && sp.lastE !== Math.round(e * 10)) {
      sp.lastE = Math.round(e * 10);
      sp.e = e;
      if (Math.abs(e) <= 4.2) {
        if (sp.state !== 'arrived') {
          sp.state = 'arrived';
          var q = Math.abs(e) <= 1.2 ? (sp.tries ? 'fixed' : 'perfect') : (sp.tries ? 'fixed' : 'good');
          sp.res = q; addLog('stop_' + q); if (sp.tries) addLog(sp.wasOver ? 'stop_over' : 'stop_short');
          emit(q === 'perfect' ? 'perfect' : 'arrive');
          if (q === 'perfect') addStars(36);
        }
      } else if (e > 4.2) {
        if (sp.state !== 'over') { sp.state = 'over'; sp.tries++; sp.wasOver = 1; emit('oops'); addLog('over'); }
      } else {
        if (sp.state !== 'short') { sp.state = 'short'; sp.tries++; emit('oops2'); addLog('short'); }
      }
    }
    if (!still && sp.state === 'arrived' && Math.abs(e) > 4.2) sp.state = 'run';
  }

  function finishRide() {
    var ws = st.wash, sp = st.stop;
    var big = st.curves.filter(function (x) { return x === 'big'; }).length;
    var smooth = st.curves.filter(function (x) { return x === 'smooth'; }).length;
    st.result = {
      wash: ws.result, curves: st.curves.slice(), big: big, smooth: smooth, stop: sp.res, jolt: sp.jolt, smoothStop: sp.smooth && !sp.jolt,
      e: +sp.e.toFixed(2), tea: st.tea.spilled, sparks: st.sparkN || 0, breaker: st.log.indexOf('breaker') >= 0,
      rain: st.rain, log: st.log.slice(), foam: st.foam.length
    };
    /* 星の数（大成功3・普通2・いまいち1） */
    var stars = 1;
    if (sp.res === 'perfect' && !sp.jolt) stars = 3;
    else if (sp.res === 'perfect' || (sp.res === 'good' && !sp.jolt)) stars = 2;
    st.result.stars = stars;
    st.doneT = st.t;
    if (st.onResult) st.onResult(st.result);
  }

  /* ---------- カメラ ---------- */
  var PA = { x: 0, z: 0, h: 0, k: 0 }, PB = { x: 0, z: 0, h: 0, k: 0 };
  CB.setCamera = function () {
    var p = R.at(st.s, PA), q = R.at(st.s + 45, PB);
    var dh = q.h - p.h;
    cam.x = p.x; cam.z = p.z;
    var vib = Math.min(1, Math.abs(st.v) / VMAX), t = st.t;
    var bounce = (U.n1(t * 9, 3) - 0.5) * 0.02 * vib + (U.n1(t * 3.1, 4) - 0.5) * 0.015 * vib + st.kick * 0.05 * Math.sin(t * 30);
    cam.y = YR + EYE + bounce + st.pitchK * 0.15;
    cam.yaw = p.h + dh * 0.45 + (U.n1(t * 2.3, 5) - 0.5) * 0.004 * vib + st.sway * 0.004 * Math.sin(t * 6.1);
    cam.pitch = -1.6 * D - st.pitchK * 0.06;
    cam.zoom = 0.9;
    cam.horizonFrac = L.port ? 0.42 : 0.4;
    cam.shx = st.sway * 2.2 * Math.sin(t * 6.7) + st.kick * 4 * Math.sin(t * 40) + (st.extShake || 0) * 2.5 * Math.sin(t * 17);
    cam.shy = st.sway * 1.4 * Math.sin(t * 9.1);
    cam.update();
  };
  CB.s = function () { return st ? st.s : 0; };

  /* ---------- 描く ---------- */
  CB.render = function (ctx, drawWorld) {
    layout();
    CB.setCamera();
    var W = L.W, H = L.H, p = S.pal;
    ctx.fillStyle = U.rgb(p.hor); ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(cam.cx, cam.cy); ctx.rotate(st.roll); ctx.translate(-cam.cx, -cam.cy);
    drawWorld(st.s);
    drawHeadlight(ctx);
    ctx.restore();
    if (st.rain) drawRainVeil(ctx);
    drawWashHint(ctx);
    drawGlass(ctx);
    drawNose(ctx);
    drawFrame(ctx);
    drawCharm(ctx);
    drawDash(ctx);
    drawGauge(ctx);
    drawResult(ctx);
  };

  /* 夜は前照灯が線路を照らす */
  function drawHeadlight(ctx) {
    var p = S.pal; if (p.lights < 0.15) return;
    var q = cam.proj(cam.x + Math.sin(cam.yaw) * 60, YR, cam.z + Math.cos(cam.yaw) * 60); if (!q) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.translate(q.x, q.y); ctx.scale(2.6, 1);
    var R2 = L.H * 0.25, gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R2);
    gr.addColorStop(0, U.rgb([255, 240, 200], 0.22 * p.lights)); gr.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = gr; ctx.fillRect(-R2, -R2, R2 * 2, R2 * 2);
    ctx.restore();
  }
  /* 洗車機の合図：近づくと看板のまわりがふんわり光る（まださわっていなければ） */
  function drawWashHint(ctx) {
    if (!st.hintWash || R.wash.on || st.s > R.WASH[0] - 2) return;
    var ws = R.washScreen(); if (!ws || ws.d > 150 || ws.d < 12) return;
    var t = st.t, k = 0.5 + 0.5 * Math.sin(t * 5);
    ctx.strokeStyle = 'rgba(255,236,150,' + (0.35 + 0.45 * k).toFixed(3) + ')'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(ws.x, ws.y, ws.r * (1.05 + 0.12 * k), 0, U.TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.25 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ws.x, ws.y, ws.r * (1.3 + 0.3 * (1 - k)), 0, U.TAU); ctx.stroke();
  }
  function drawRainVeil(ctx) {
    /* くもり空：上ほど灰色に（こわくない、やわらかい灰色） */
    var hy = L.H * (cam.horizonFrac || 0.4);
    var gr = ctx.createLinearGradient(0, 0, 0, L.dashTop);
    gr.addColorStop(0, 'rgba(128,138,152,0.62)'); gr.addColorStop(hy / L.dashTop, 'rgba(150,160,174,0.38)'); gr.addColorStop(1, 'rgba(140,150,165,0.2)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, L.W, L.dashTop);
    ctx.strokeStyle = 'rgba(225,232,242,0.45)'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    var n = 64, t = st.t, sp = Math.abs(st.v) / VMAX;
    for (var i = 0; i < n; i++) {
      var x = ((i * 97.3 + t * 210 * (0.4 + (i % 5) * 0.1)) % L.W), y = ((i * 53.1 + t * 900) % L.dashTop);
      var dx = (x - L.W / 2) * sp * 0.15;
      ctx.moveTo(x, y); ctx.lineTo(x + dx - 2, y + 18 + sp * 10);
    }
    ctx.stroke();
  }

  /* 窓ガラスの上のもの：しずく・あわ・シャボン玉・星・ワイパー */
  function drawGlass(ctx) {
    var W = L.W, Hh = L.dashTop, i;
    /* しずく */
    for (i = 0; i < st.drops.length; i++) {
      var d = st.drops[i], x = d.x * W, y = d.y * Hh, r = d.r * W;
      ctx.fillStyle = 'rgba(210,225,240,0.28)'; ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, U.TAU); ctx.fill();
    }
    /* あわ */
    for (i = 0; i < st.foam.length; i++) {
      var f = st.foam[i], fx = f.x * W, fy = f.y * Hh, fr = f.r * W * f.a;
      if (fr < 1) continue;
      ctx.fillStyle = 'rgba(250,252,255,0.9)'; ctx.beginPath(); ctx.arc(fx, fy, fr, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(200,215,235,0.7)';
      ctx.beginPath(); ctx.arc(fx + fr * 0.35, fy + fr * 0.3, fr * 0.45, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.beginPath(); ctx.arc(fx - fr * 0.4, fy - fr * 0.1, fr * 0.55, 0, U.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(180,200,230,0.6)'; ctx.lineWidth = Math.max(1, fr * 0.05);
      ctx.beginPath(); ctx.arc(fx + fr * 0.6, fy - fr * 0.5, fr * 0.28, 0, U.TAU); ctx.stroke();
    }
    /* シャボン玉（虹色のふち） */
    for (i = 0; i < st.bubbles.length; i++) {
      var b = st.bubbles[i], bx = b.x * W, by = b.y * Hh, br = b.r * W, al = Math.min(1, (b.max - b.life) * 1.5) * Math.min(1, b.life * 3);
      ctx.strokeStyle = 'hsla(' + ((b.hue + b.life * 60) % 360).toFixed(0) + ',80%,70%,' + (0.7 * al).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.2, br * 0.08);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.12 * al).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, U.TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.7 * al).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(bx - br * 0.4, by - br * 0.4, br * 0.18, 0, U.TAU); ctx.fill();
    }
    /* キラキラ（ピカピカ・ぴったり） */
    for (i = 0; i < st.stars.length; i++) {
      var s = st.stars[i], k = s.life / s.max, a = Math.sin(Math.PI * k);
      drawSparkle(ctx, s.x * W, s.y * Hh, (8 + 10 * s.s) * a * (L.br / 46), 'rgba(255,255,230,' + (0.9 * a).toFixed(3) + ')');
    }
    /* 洗車機の中：上のブラシが窓をなでる */
    var a0 = R.WASH[0], a1 = R.WASH[1];
    if (R.wash.on && st.s > a0 + 3 && st.s < a1 - 2) {
      var u = (st.s - (a0 + 3)) / (a1 - a0 - 5), yb = (u * 1.3 - 0.15) * Hh;
      ctx.save();
      ctx.fillStyle = 'rgba(80,150,230,0.85)';
      ctx.fillRect(0, yb - Hh * 0.06, W, Hh * 0.12);
      ctx.strokeStyle = 'rgba(255,170,210,0.8)'; ctx.lineWidth = 6;
      ctx.beginPath();
      for (var xx = -40 + ((R.wash.spin * 120) % 40); xx < W; xx += 40) { ctx.moveTo(xx, yb - Hh * 0.06); ctx.lineTo(xx + 24, yb + Hh * 0.06); }
      ctx.stroke(); ctx.restore();
    }
    /* ワイパー */
    var wp = st.wiper;
    if (wp.on || wp.ang > 0.01) {
      for (var k2 = 0; k2 < 2; k2++) {
        var px = W * (k2 ? 0.62 : 0.3), py = Hh + 6, len = Hh * 0.7;
        var ang = (-160 + 140 * wp.ang) * D;
        ctx.strokeStyle = 'rgba(30,32,36,0.9)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len); ctx.stroke();
      }
    }
    /* 火花の光（窓の上） */
    if (st.flash > 0.02) {
      var gr = ctx.createLinearGradient(0, 0, 0, Hh * 0.5);
      gr.addColorStop(0, 'rgba(170,200,255,' + (0.45 * st.flash).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(170,200,255,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh * 0.5);
    }
    for (i = 0; i < st.sparks.length; i++) {
      var sk = st.sparks[i], ka = 1 - sk.life / sk.max;
      drawSparkle(ctx, sk.x * W, sk.y * Hh + H_TOP(), 5 + 6 * ka, 'rgba(200,225,255,' + ka.toFixed(3) + ')');
    }
  }
  function H_TOP() { return L.H * 0.06; }
  function drawSparkle(ctx, x, y, r, c) {
    if (r < 0.5) return;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }
  CB.drawSparkle = drawSparkle;

  /* 運転台から見える長い鼻（白いまるい背中） */
  function drawNose(ctx) {
    var W = L.W, y0 = L.dashTop, p = S.pal;
    var tipY = y0 - L.H * (L.port ? 0.11 : 0.16), nw = W * (L.port ? 0.5 : 0.36);
    var lt = S.light([236, 238, 238], 0, 1, -0.3, 1, [0, 0, 0], 0.1);
    var top = U.mix(lt, U.mix(p.hor, p.zen, 0.5), 0.35), bot = U.mul(lt, 0.8);
    if (st.shine0 > 0.5 || (st.wash.result && /shiny|double/.test(st.wash.result))) top = U.mix(top, [255, 255, 255], 0.25);
    var gr = ctx.createLinearGradient(0, tipY, 0, y0);
    gr.addColorStop(0, U.rgb(top)); gr.addColorStop(1, U.rgb(bot));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - nw, y0 + 2);
    ctx.bezierCurveTo(W * 0.5 - nw * 0.7, y0 - (y0 - tipY) * 0.7, W * 0.5 - nw * 0.25, tipY, W * 0.5, tipY);
    ctx.bezierCurveTo(W * 0.5 + nw * 0.25, tipY, W * 0.5 + nw * 0.7, y0 - (y0 - tipY) * 0.7, W * 0.5 + nw, y0 + 2);
    ctx.closePath(); ctx.fill();
    /* 映りこみの光の帯 */
    ctx.strokeStyle = U.rgb([255, 255, 255], 0.25 + 0.2 * p.sunI); ctx.lineWidth = Math.max(2, L.H * 0.006);
    ctx.beginPath(); ctx.moveTo(W * 0.5 - nw * 0.55, y0 - (y0 - tipY) * 0.45); ctx.quadraticCurveTo(W * 0.5, tipY + (y0 - tipY) * 0.12, W * 0.5 + nw * 0.55, y0 - (y0 - tipY) * 0.45); ctx.stroke();
    /* あわが鼻にのる */
    if (st.wash.result === 'foam' || st.wash.result === 'bubbles') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (var i = 0; i < 9; i++) {
        var u = (i / 8) * 2 - 1, x = W * 0.5 + u * nw * 0.6, y = tipY + (y0 - tipY) * (0.25 + 0.45 * u * u);
        ctx.beginPath(); ctx.arc(x, y, L.H * (0.012 + 0.01 * ((i * 7) % 3)), 0, U.TAU); ctx.fill();
      }
    }
  }

  /* 窓わく（上・左右の柱） */
  function drawFrame(ctx) {
    var W = L.W, H = L.H, y0 = L.dashTop, p = S.pal;
    var fc = U.mix([58, 66, 82], [26, 30, 40], p.night * 0.5);
    ctx.fillStyle = U.rgb(fc);
    var tH = H * 0.06;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, tH * 1.5);
    ctx.quadraticCurveTo(W * 0.5, tH * 0.55, 0, tH * 1.5); ctx.closePath(); ctx.fill();
    var pw = W * (L.port ? 0.05 : 0.045);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(pw * 1.3, 0); ctx.lineTo(pw * 0.7, y0); ctx.lineTo(0, y0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - pw * 1.3, 0); ctx.lineTo(W - pw * 0.7, y0); ctx.lineTo(W, y0); ctx.closePath(); ctx.fill();
    /* ガラスのふちの細い明るい線 */
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pw * 1.3, tH * 1.2); ctx.quadraticCurveTo(W * 0.5, tH * 0.55, W - pw * 1.3, tH * 1.2); ctx.stroke();
  }

  /* お守り人形：ひもでつるした丸い新幹線のぬいぐるみ */
  function charmPos() {
    layout();
    var c = st.charm, len = L.H * 0.11 * Math.cos(c.b * 0.6);
    return [L.charm[0] + Math.sin(c.a) * len, L.charm[1] + Math.cos(c.a) * len];
  }
  function drawCharm(ctx) {
    var c = st.charm, p = charmPos(), r = L.br * 0.62 * (1 - 0.25 * Math.sin(c.b));
    ctx.strokeStyle = 'rgba(240,220,200,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(L.charm[0], L.charm[1]); ctx.lineTo(p[0], p[1] - r * 0.8); ctx.stroke();
    ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(c.a * 0.8);
    /* 体（白いたまご形）・青い帯・まるい窓・ほっぺ・にこにこ */
    ctx.fillStyle = '#f6f7f8'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.85, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#2d5fb4'; ctx.fillRect(-r * 0.95, r * 0.15, r * 1.9, r * 0.18);
    ctx.fillStyle = '#26303c'; ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 0.62, r * 0.28, 0, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.33, r * 0.09, 0, U.TAU); ctx.arc(r * 0.22, -r * 0.33, r * 0.09, 0, U.TAU); ctx.fill();
    var dizzy = Math.abs(c.av) > 9;
    ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = Math.max(1.5, r * 0.07); ctx.lineCap = 'round';
    ctx.beginPath();
    if (dizzy) { ctx.arc(0, r * 0.48, r * 0.12, 0, U.TAU); }
    else ctx.arc(0, r * 0.4, r * 0.18, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,140,150,0.55)';
    ctx.beginPath(); ctx.arc(-r * 0.55, r * 0.35, r * 0.13, 0, U.TAU); ctx.arc(r * 0.55, r * 0.35, r * 0.13, 0, U.TAU); ctx.fill();
    ctx.restore();
  }

  /* ---------- ダッシュボード ---------- */
  function drawDash(ctx) {
    var W = L.W, H = L.H, y0 = L.dashTop, p = S.pal, t = st.t;
    var night = p.night;
    var g1 = ctx.createLinearGradient(0, y0, 0, H);
    g1.addColorStop(0, U.rgb(U.mix([84, 96, 118], [46, 52, 68], night * 0.6)));
    g1.addColorStop(1, U.rgb(U.mix([50, 58, 74], [30, 34, 46], night * 0.6)));
    ctx.fillStyle = g1;
    ctx.beginPath(); ctx.moveTo(0, y0 + 10); ctx.quadraticCurveTo(W * 0.5, y0 - 8, W, y0 + 10); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, y0 + 10); ctx.quadraticCurveTo(W * 0.5, y0 - 8, W, y0 + 10); ctx.stroke();
    /* こぼれたお茶（ダッシュボードの上） */
    drawTea(ctx);
    /* ボタン */
    var bt = L.btn, b;
    var dim = st.pantoA < 0.5 ? 0.55 : 1;
    for (b in bt) drawButton(ctx, b, bt[b][0], bt[b][1], L.br, dim);
    drawSpeedo(ctx);
    drawLever(ctx);
  }

  function btnState(b) {
    if (b === 'panto') return st.breaker ? 'warn' : st.tired > 0 ? 'tired' : st.panto ? 'on' : 'off';
    if (b === 'wiper') return st.wiper.on ? 'on' : 'off';
    if (b === 'rev') return st.rev > 0 ? 'on' : 'back';
    if (b === 'door') return st.doors ? 'on' : st.stop.state === 'arrived' && Math.abs(st.v) < 0.05 ? 'ready' : 'off';
    return 'on';
  }
  function drawButton(ctx, b, x, y, r, dim) {
    var s = btnState(b), t = st.t;
    var wg = st.wiggle[b] || 0;
    x += Math.sin(t * 50) * 6 * wg;
    var base = { horn: [246, 196, 50], panto: [80, 170, 240], wiper: [130, 200, 150], rev: [240, 240, 240], door: [250, 150, 70] }[b];
    if (s === 'off') base = U.mix(base, [120, 124, 132], 0.6);
    if (s === 'warn') base = (Math.floor(t * 4) % 2) ? [255, 150, 40] : [255, 220, 120];
    if (s === 'tired') base = [170, 170, 190];
    if (s === 'back') base = [255, 180, 80];
    /* 光る合図：押せる・押してほしい */
    var glow = 0;
    if (b === 'door' && s === 'ready') glow = 1;
    if (b === 'rev' && st.stop.state === 'over' && st.rev > 0) glow = 1;
    if (b === 'panto' && (s === 'warn' || (s === 'off' && st.leverT > 0.2))) glow = 1;
    if (b === 'wiper' && (st.foam.length > 6 || st.drops.length > 30) && !st.wiper.on) glow = 1;
    if (glow) {
      var gk = 0.5 + 0.5 * Math.sin(t * 6);
      ctx.fillStyle = U.rgb([255, 240, 160], 0.14 + 0.3 * gk); ctx.beginPath(); ctx.arc(x, y, r * (1.35 + 0.15 * gk), 0, U.TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(x, y + r * 0.12, r * 1.04, 0, U.TAU); ctx.fill();
    var gr = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    gr.addColorStop(0, U.rgb(U.mix(base, [255, 255, 255], 0.45 * dim))); gr.addColorStop(1, U.rgb(U.mul(base, 0.78 * dim)));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = '#26303c'; ctx.fillStyle = '#26303c'; ctx.lineWidth = Math.max(2, r * 0.1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var k = r;
    if (b === 'horn') {
      /* ラッパ */
      ctx.beginPath(); ctx.moveTo(-k * 0.55, -k * 0.12); ctx.lineTo(k * 0.05, -k * 0.12); ctx.lineTo(k * 0.5, -k * 0.42); ctx.lineTo(k * 0.5, k * 0.42); ctx.lineTo(k * 0.05, k * 0.12); ctx.lineTo(-k * 0.55, k * 0.12); ctx.closePath(); ctx.fill();
      if (t - st.hornT < 0.6 || t - st.melodyT < 1.5) { ctx.beginPath(); ctx.arc(k * 0.55, 0, k * 0.25, -0.8, 0.8); ctx.stroke(); ctx.beginPath(); ctx.arc(k * 0.55, 0, k * 0.42, -0.7, 0.7); ctx.stroke(); }
    } else if (b === 'panto') {
      /* パンタグラフ（くの字）と上の線 */
      var up = st.pantoA;
      ctx.beginPath(); ctx.moveTo(-k * 0.5, k * 0.45); ctx.lineTo(k * 0.5, k * 0.45); ctx.stroke();
      var ty = k * 0.45 - k * (0.25 + 0.55 * up);
      ctx.beginPath(); ctx.moveTo(-k * 0.2, k * 0.45); ctx.lineTo(k * 0.15, (k * 0.45 + ty) / 2); ctx.lineTo(-k * 0.05, ty); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-k * 0.35, ty); ctx.lineTo(k * 0.3, ty); ctx.stroke();
      ctx.strokeStyle = 'rgba(38,48,60,0.5)'; ctx.beginPath(); ctx.moveTo(-k * 0.6, -k * 0.42); ctx.lineTo(k * 0.6, -k * 0.42); ctx.stroke();
      if (s === 'tired') { ctx.fillStyle = '#26303c'; ctx.font = 'bold ' + (k * 0.4 | 0) + 'px sans-serif'; }
    } else if (b === 'wiper') {
      ctx.beginPath(); ctx.arc(0, k * 0.45, k * 0.7, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      var wa = (-160 + 140 * st.wiper.ang) * D;
      ctx.beginPath(); ctx.moveTo(0, k * 0.45); ctx.lineTo(Math.cos(wa) * k * 0.75, k * 0.45 + Math.sin(wa) * k * 0.75); ctx.stroke();
    } else if (b === 'rev') {
      var dir = st.rev > 0 ? 1 : -1;
      ctx.beginPath(); ctx.moveTo(0, -dir * k * 0.55); ctx.lineTo(k * 0.45, -dir * k * 0.05); ctx.lineTo(k * 0.18, -dir * k * 0.05); ctx.lineTo(k * 0.18, dir * k * 0.5); ctx.lineTo(-k * 0.18, dir * k * 0.5); ctx.lineTo(-k * 0.18, -dir * k * 0.05); ctx.lineTo(-k * 0.45, -dir * k * 0.05); ctx.closePath(); ctx.fill();
    } else if (b === 'door') {
      var o = st.doorA * k * 0.25;
      ctx.strokeRect(-k * 0.5 - o, -k * 0.5, k * 0.45, k); ctx.strokeRect(k * 0.05 + o, -k * 0.5, k * 0.45, k);
      if (s === 'ready') {
        ctx.beginPath(); ctx.moveTo(-k * 0.12, 0); ctx.lineTo(-k * 0.3, -k * 0.12); ctx.lineTo(-k * 0.3, k * 0.12); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(k * 0.12, 0); ctx.lineTo(k * 0.3, -k * 0.12); ctx.lineTo(k * 0.3, k * 0.12); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
    /* ランプ（上は緑、下げると灰色） */
    if (b === 'panto' || b === 'wiper') {
      var on = b === 'panto' ? (st.pantoA > 0.9 && !st.breaker) : st.wiper.on;
      ctx.fillStyle = on ? 'rgb(120,240,140)' : 'rgb(90,96,104)';
      ctx.beginPath(); ctx.arc(x + r * 0.78, y - r * 0.78, r * 0.17, 0, U.TAU); ctx.fill();
    }
  }

  /* 速度計（数字なし）：針と色の帯。緑の三角＝ちょうどいい速さ */
  function targetSpeed() {
    var s = st.s, i;
    var toStop = R.STOP_S - s;
    if (toStop < 700 && toStop > -50) return Math.max(0, Math.min(VMAX, Math.sqrt(2 * 1.6 * Math.max(0, toStop))));
    for (i = 0; i < R.curves.length; i++) {
      var c = R.curves[i];
      if (s < c.s1 && s > c.s0 - 420) return c.vOk;
    }
    return VMAX;
  }
  CB.targetSpeed = function () { return st ? targetSpeed() : 0; };
  function drawSpeedo(ctx) {
    var x = L.sp[0], y = L.sp[1], r = L.sp[2], t = st.t;
    var A0 = 140 * D, A1 = 400 * D;
    function ang(v) { return A0 + (A1 - A0) * U.clamp(v / VMAX, 0, 1); }
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(x, y + 4, r * 1.06, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#20262f'; ctx.beginPath(); ctx.arc(x, y, r * 1.04, 0, U.TAU); ctx.fill();
    ctx.fillStyle = S.pal.night > 0.3 ? '#dfe8f2' : '#f4f6f8'; ctx.beginPath(); ctx.arc(x, y, r * 0.95, 0, U.TAU); ctx.fill();
    /* 色の帯 */
    var vt = Math.max(targetSpeed(), VMAX * 0.07);   /* 止まる直前でも、はじっこは みどり */
    var bands = [[0, Math.min(vt, VMAX), '#6fd17a'], [Math.min(vt, VMAX), Math.min(VMAX, vt * 1.42 + VMAX * 0.03), '#f6c94a'], [Math.min(VMAX, vt * 1.42 + VMAX * 0.03), VMAX, '#f28a6a']];
    ctx.lineWidth = r * 0.16;
    for (var i = 0; i < 3; i++) {
      if (bands[i][1] <= bands[i][0] + 0.1) continue;
      ctx.strokeStyle = bands[i][2]; ctx.beginPath(); ctx.arc(x, y, r * 0.78, ang(bands[i][0]), ang(bands[i][1])); ctx.stroke();
    }
    /* 目もり */
    ctx.strokeStyle = '#3a4250'; ctx.lineWidth = Math.max(1.5, r * 0.03);
    ctx.beginPath();
    for (var v = 0; v <= VMAX + 0.1; v += VMAX / 10) { var a = ang(v); ctx.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); ctx.lineTo(x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68); }
    ctx.stroke();
    /* ちょうどいい速さの三角 */
    if (vt < VMAX - 0.5) {
      var at2 = ang(vt);
      ctx.fillStyle = '#2a9a3a';
      ctx.beginPath(); ctx.moveTo(x + Math.cos(at2) * r * 0.97, y + Math.sin(at2) * r * 0.97);
      ctx.lineTo(x + Math.cos(at2 - 0.1) * r * 1.16, y + Math.sin(at2 - 0.1) * r * 1.16); ctx.lineTo(x + Math.cos(at2 + 0.1) * r * 1.16, y + Math.sin(at2 + 0.1) * r * 1.16); ctx.closePath(); ctx.fill();
    }
    /* 針（空転のときはふるえる） */
    var vv = Math.abs(st.v) + (st.slip ? 3 + 2 * Math.sin(t * 40) : 0);
    var an = ang(vv);
    ctx.strokeStyle = '#e2442f'; ctx.lineWidth = Math.max(3, r * 0.07); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - Math.cos(an) * r * 0.12, y - Math.sin(an) * r * 0.12); ctx.lineTo(x + Math.cos(an) * r * 0.74, y + Math.sin(an) * r * 0.74); ctx.stroke();
    ctx.fillStyle = '#26303c'; ctx.beginPath(); ctx.arc(x, y, r * 0.11, 0, U.TAU); ctx.fill();
    /* ATC のランプ（自動でブレーキ中） */
    if (st.atc) {
      ctx.fillStyle = (Math.floor(t * 5) % 2) ? '#ffb040' : '#ffe0a0';
      ctx.beginPath(); ctx.arc(x, y + r * 0.45, r * 0.12, 0, U.TAU); ctx.fill();
    }
    /* 雨：しずくのマーク */
    if (st.rain) {
      ctx.fillStyle = '#5a9ad8'; ctx.beginPath(); ctx.moveTo(x - r * 0.42, y + r * 0.3); ctx.quadraticCurveTo(x - r * 0.3, y + r * 0.5, x - r * 0.42, y + r * 0.55); ctx.quadraticCurveTo(x - r * 0.54, y + r * 0.5, x - r * 0.42, y + r * 0.3); ctx.fill();
    }
  }

  /* レバー：上＝進む（緑）・まん中・下＝ブレーキ（赤） */
  function drawLever(ctx) {
    var x = L.lx, y0 = L.ly0, y1 = L.ly1, w = L.lw, t = st.t;
    var mid = (y0 + y1) * 0.5;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(ctx, x - w * 0.62, y0 - w * 0.1, w * 1.34, y1 - y0 + w * 0.3, w * 0.5); ctx.fill();
    ctx.fillStyle = '#2a313d'; roundRect(ctx, x - w * 0.6, y0 - w * 0.15, w * 1.2, y1 - y0 + w * 0.3, w * 0.5); ctx.fill();
    var gp = ctx.createLinearGradient(0, y0, 0, mid);
    gp.addColorStop(0, 'rgba(110,220,120,0.95)'); gp.addColorStop(1, 'rgba(110,220,120,0.15)');
    ctx.fillStyle = gp; roundRect(ctx, x - w * 0.28, y0, w * 0.56, mid - y0 - w * 0.2, w * 0.25); ctx.fill();
    var gb = ctx.createLinearGradient(0, mid, 0, y1);
    gb.addColorStop(0, 'rgba(250,110,90,0.15)'); gb.addColorStop(1, 'rgba(250,110,90,0.95)');
    ctx.fillStyle = gb; roundRect(ctx, x - w * 0.28, mid + w * 0.2, w * 0.56, y1 - mid - w * 0.2, w * 0.25); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(x - w * 0.45, mid - 2, w * 0.9, 4);
    /* 目もり */
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (var k = 1; k <= 4; k++) { var dy = (k / 4) * ((y1 - y0) * 0.5 - w * 0.3); ctx.fillRect(x + w * 0.32, mid - dy - 1, w * 0.18, 2); ctx.fillRect(x + w * 0.32, mid + dy - 1, w * 0.18, 2); }
    /* 取っ手 */
    var ky = leverY(st.lever), kr = w * 0.62;
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; roundRect(ctx, x - kr * 1.5, ky - kr * 0.5 + 5, kr * 3, kr, kr * 0.5); ctx.fill();
    var gk = ctx.createLinearGradient(0, ky - kr * 0.5, 0, ky + kr * 0.5);
    gk.addColorStop(0, '#5a6472'); gk.addColorStop(0.5, '#323944'); gk.addColorStop(1, '#1c2128');
    ctx.fillStyle = gk; roundRect(ctx, x - kr * 1.5, ky - kr * 0.5, kr * 3, kr, kr * 0.5); ctx.fill();
    ctx.fillStyle = st.lever > 0.05 ? '#7fe08a' : st.lever < -0.05 ? '#ff8a72' : '#e8ecf0';
    ctx.beginPath(); ctx.arc(x, ky, kr * 0.32, 0, U.TAU); ctx.fill();
    /* はじめの合図：上へ動かす矢印 */
    if ((st.hintLever && st.t > 1.2) || st.stillT > 7) {
      var a = 0.5 + 0.5 * Math.sin(t * 4), oy = (t * 40) % 40;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.4 + 0.5 * a).toFixed(3) + ')'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x - kr * 2.4, ky - 30 - oy + 20); ctx.lineTo(x - kr * 2.4 + 16, ky - 50 - oy + 20); ctx.lineTo(x - kr * 2.4 + 32, ky - 30 - oy + 20); ctx.stroke();
    }
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  CB.roundRect = roundRect;

  /* お茶：ゆのみ・水面のかたむき・こぼれたお茶・ふく布 */
  function drawTea(ctx) {
    var te = st.tea, x = L.tea[0], y = L.tea[1] + L.dh * 0.28, r = L.br * 0.5;
    /* こぼれたお茶 */
    if (te.puddle > 0.02) {
      ctx.fillStyle = 'rgba(150,170,70,' + (0.55 * Math.min(1, te.puddle * 2)).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(x + r * 0.6, y + r * 0.95, r * (1 + te.puddle * 1.8), r * (0.25 + te.puddle * 0.3), 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.ellipse(x + r * 0.2, y + r * 0.85, r * 0.4, r * 0.08, 0, 0, U.TAU); ctx.fill();
    }
    ctx.save(); ctx.translate(x, y + r);
    ctx.rotate(te.downA * 1.45 * (te.tilt >= 0 ? 1 : -1));
    /* ゆのみ */
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 1.7); ctx.lineTo(r * 0.8, -r * 1.7); ctx.lineTo(r * 0.62, 0); ctx.lineTo(-r * 0.62, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5b8a5a'; ctx.fillRect(-r * 0.74, -r * 1.2, r * 1.46, r * 0.22);
    /* 水面 */
    if (te.lvl > 0.05 && te.downA < 0.5) {
      var hy = -r * 1.7 * Math.min(0.95, te.lvl), tl = U.clamp(te.tilt, -0.6, 0.6) * r;
      ctx.fillStyle = '#9fb85a';
      ctx.beginPath(); ctx.ellipse(0, hy, r * 0.72, r * 0.16 + Math.abs(tl) * 0.2, U.clamp(te.tilt, -0.5, 0.5), 0, U.TAU); ctx.fill();
      /* 湯気 */
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      var tt = st.t;
      ctx.beginPath(); for (var k = -1; k <= 1; k += 2) { ctx.moveTo(k * r * 0.25, -r * 1.9); ctx.quadraticCurveTo(k * r * 0.25 + Math.sin(tt * 3 + k) * r * 0.3, -r * 2.3, k * r * 0.2, -r * 2.7); } ctx.stroke();
    }
    ctx.restore();
    /* とぶしずく */
    ctx.fillStyle = 'rgba(160,185,80,0.9)';
    for (var i = 0; i < te.drops.length; i++) { var d = te.drops[i]; ctx.beginPath(); ctx.arc(x + d.x * r * 2, y + r + d.y * r * 2, r * 0.12, 0, U.TAU); ctx.fill(); }
    /* ふく布 */
    if (te.wipeT > 0) {
      var u = 1 - te.wipeT / 0.6;
      ctx.fillStyle = '#f0a0b8'; ctx.save(); ctx.translate(x + r * 0.6 + Math.sin(u * 12) * r * 1.2, y + r * 0.8); ctx.rotate(Math.sin(u * 12) * 0.3);
      roundRect(ctx, -r * 0.6, -r * 0.35, r * 1.2, r * 0.7, r * 0.2); ctx.fill(); ctx.restore();
    }
    /* さわってほしい合図（こぼれたとき） */
    if (te.puddle > 0.1 || te.down) {
      var a = 0.5 + 0.5 * Math.sin(st.t * 5);
      ctx.strokeStyle = 'rgba(255,240,160,' + (0.5 * a).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x + r * 0.4, y + r * 0.5, r * 2.1, 0, U.TAU); ctx.stroke();
    }
  }

  /* 駅が近いと：止まる位置までのものさし（列車の絵が星へ近づく） */
  function drawGauge(ctx) {
    var toStop = R.STOP_S - st.s;
    var vis = toStop < 420 && toStop > -120;
    if (!vis) return;
    var x0 = L.gauge[0], x1 = L.gauge[1], y = L.gauge[2], cx = (x0 + x1) * 0.5;
    var a = U.sat((420 - toStop) / 60);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(20,24,32,0.55)'; roundRect(ctx, x0 - 20, y - 22, x1 - x0 + 40, 44, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    /* ぴったりの範囲 */
    var k = (x1 - x0) * 0.5;
    function gx(d) { var s = d < 0 ? -1 : 1, u = Math.sqrt(Math.min(1, Math.abs(d) / 400)); return cx - s * u * k; }
    ctx.fillStyle = 'rgba(120,230,130,0.6)'; ctx.fillRect(gx(4.2), y - 9, gx(-4.2) - gx(4.2), 18);
    drawSparkle(ctx, cx, y, 18 + 3 * Math.sin(st.t * 5), 'rgba(255,230,90,1)');
    /* 列車の絵 */
    var tx = gx(toStop);
    ctx.fillStyle = '#f4f6f8';
    ctx.beginPath(); ctx.moveTo(tx - 26, y - 9); ctx.lineTo(tx + 6, y - 9); ctx.quadraticCurveTo(tx + 22, y - 8, tx + 26, y + 8); ctx.lineTo(tx - 26, y + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2d5fb4'; ctx.fillRect(tx - 26, y + 1, 44, 3);
    ctx.globalAlpha = 1;
  }

  /* 着いたら：星（3つまで）と、今回のシール */
  function drawResult(ctx) {
    if (st.doneT < 0 || !st.result) return;
    var k = U.sat((st.t - st.doneT) / 0.5), W = L.W, y = L.H * 0.3, n = st.result.stars;
    ctx.globalAlpha = k;
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; roundRect(ctx, W * 0.5 - 180, y - 60, 360, 120, 50); ctx.fill();
    for (var i = 0; i < 3; i++) {
      var x = W * 0.5 + (i - 1) * 100, on = i < n, sc = on ? 1 + 0.12 * Math.sin(st.t * 5 + i) : 0.8;
      SK.ui.star(ctx, x, y, 38 * sc * k, on ? '#ffd23c' : 'rgba(120,130,150,0.6)');
    }
    ctx.globalAlpha = 1;
    if (SK.ui.drawNewStickers) SK.ui.drawNewStickers(ctx, W * 0.5, y + 100, st.t - st.doneT);
  }
})(window);
