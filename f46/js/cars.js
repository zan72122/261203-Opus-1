/* 大型フェリーの出港 — 車の積み込み
   岸壁にならんだ車が、船尾の坂（ランプ）をのぼって船に入り、船体の大きな窓（車の甲板）の中を走って止まる。
   船体のどこをさわるかで止める場所が決まり、重い車が片側にかたよると船が前後にかたむく。
   止まっている車をさわると降りていく（全部降ろすと空っぽ）。急いで呼びすぎると、坂で「ごっつん」して止まる */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, cam = FE.cam, HB = FE.harbor, SH = FE.ship;
  var CA = FE.cars = { list: [], ramp: 0, rampTarget: 0, rampHold: 0 };

  /* 車の甲板の止める場所（船の中の a）。左（船首）4つ・右（船尾）4つ */
  var SLOTS = [36, 20, 4, -12, -28, -44, -60, -76];
  CA.SLOTS = SLOTS;
  var PIV = SH.PIV, LANE_P = 12.9, LANE_M = 11.0, ENTER_A = -97;
  var TYPES = {
    car: { L: 6.2, w: 1.0 }, van: { L: 7.0, w: 1.5 }, bus: { L: 12.4, w: 2.5 },
    truck: { L: 12.8, w: 3.0 }, mixer: { L: 12.0, w: 3.5 }
  };
  CA.TYPES = TYPES;
  var CAR_COLS = [[226, 60, 56], [250, 200, 40], [90, 170, 230], [246, 246, 240], [80, 180, 100], [240, 130, 180], [250, 140, 40]];
  var POOL = ['car', 'truck', 'car', 'bus', 'van', 'car', 'mixer', 'car', 'truck', 'van', 'car', 'bus'];

  /* ---------- 道（岸壁 → 坂 → 船）。s は船の入口からの距離 ---------- */
  var PATH = [], SEG = [], S_L = 0, S_P0 = 0, QDIR = [0, 0];
  var HG = {};
  function buildPath() {
    SH.prep();
    SH.local(ENTER_A + 0.5, 5.5, SH.DECK.y0, HG);
    var land = HB.Q(-117, 4), p1 = HB.Q(-131, 8.5), p0 = HB.Q(-160, 9), pe = HB.Q(-340, 9);
    PATH.length = 0;
    PATH.push([HG.x, HG.y, HG.z], [land[0], HB.QH, land[1]], [p1[0], HB.QH, p1[1]], [p0[0], HB.QH, p0[1]], [pe[0], HB.QH, pe[1]]);
    SEG.length = 0;
    var acc = 0;
    for (var i = 0; i < PATH.length - 1; i++) {
      var a = PATH[i], b = PATH[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      SEG.push({ s0: acc, L: L, a: a, b: b });
      acc += L;
    }
    S_L = SEG[0].L; S_P0 = SEG[0].L + SEG[1].L + SEG[2].L;
  }
  CA.rampLen = function () { return S_L; };
  /* 道の上の点と向き（船へ向かう向き） */
  function at(s, o) {
    var k = 0;
    while (k < SEG.length - 1 && s > SEG[k].s0 + SEG[k].L) k++;
    var sg = SEG[k], t = U.clamp((s - sg.s0) / sg.L, 0, 1.5);
    if (k === 0 && CA.ramp > 0.001) {
      /* 坂が上がっていくとき：ちょうつがいを中心に回る */
      var r = rampEnd(); o.x = HG.x + (r.x - HG.x) * t; o.y = HG.y + (r.y - HG.y) * t; o.z = HG.z + (r.z - HG.z) * t;
      o.fx = -(r.x - HG.x) / sg.L; o.fy = -(r.y - HG.y) / sg.L; o.fz = -(r.z - HG.z) / sg.L;
      return o;
    }
    o.x = sg.a[0] + (sg.b[0] - sg.a[0]) * t; o.y = sg.a[1] + (sg.b[1] - sg.a[1]) * t; o.z = sg.a[2] + (sg.b[2] - sg.a[2]) * t;
    o.fx = -(sg.b[0] - sg.a[0]) / sg.L; o.fy = -(sg.b[1] - sg.a[1]) / sg.L; o.fz = -(sg.b[2] - sg.a[2]) / sg.L;
    return o;
  }
  var RE = {};
  function rampEnd() {
    var sg = SEG[0], dx = sg.b[0] - sg.a[0], dz = sg.b[2] - sg.a[2], h = Math.hypot(dx, dz);
    var ph0 = Math.atan2(sg.b[1] - sg.a[1], h), ph = U.lerp(ph0, 78 * U.DEG, U.ease(CA.ramp));
    RE.x = HG.x + dx / h * Math.cos(ph) * sg.L; RE.z = HG.z + dz / h * Math.cos(ph) * sg.L; RE.y = HG.y + Math.sin(ph) * sg.L;
    return RE;
  }
  function queueS(k) { return S_P0 + 2 + k * 15; }

  /* ---------- 一日のはじまり ---------- */
  CA.reset = function (round, leftover) {
    CA.list.length = 0; CA.ramp = 0; CA.rampTarget = 0; CA.serial = 0; CA.lastCall = -9; CA.calls = [];
    buildPath();
    var r = U.rng(900 + round * 37), types = [], i;
    leftover = leftover || [];
    for (i = 0; i < leftover.length && types.length < 6; i++) types.push({ type: leftover[i].type, col: leftover[i].col, back: true });
    var start = (round * 5) % POOL.length;
    for (i = 0; types.length < 6; i++) {
      var ty = POOL[(start + i) % POOL.length];
      types.push({ type: ty, col: CAR_COLS[(r() * CAR_COLS.length) | 0].slice(), back: false });
    }
    for (i = 0; i < types.length; i++) {
      var v = {
        id: i, type: types[i].type, T: TYPES[types[i].type], col: types[i].col, back: types[i].back,
        st: 'q', s: queueS(i), qi: i, a: ENTER_A, slot: -1, tgt: 0, spd: 0, hurry: false, kidOut: false,
        hop: 0, hopV: 0, blink: 0, stallT: 0, face: 1, drum: Math.random() * 6, honkT: 0, shake: 0, lane: LANE_P, slide: 0
      };
      CA.list.push(v);
    }
  };

  function slotFree(k) {
    for (var i = 0; i < CA.list.length; i++) if (CA.list[i].slot === k && CA.list[i].st !== 'q') return false;
    return true;
  }
  CA.slotFree = slotFree;
  function inShip(v) { return v.st === 'ship' || v.st === 'park' || v.st === 'outS'; }
  /* 重さのかたより。settled=true は「止まる予定の場所」で数える（走っている途中は数えない） */
  CA.moment = function (settled) {
    var m = 0;
    for (var i = 0; i < CA.list.length; i++) {
      var v = CA.list[i];
      if (!inShip(v)) continue;
      if (settled) { if (v.st === 'outS') continue; m += v.T.w * ((v.st === 'ship' ? v.tgt : v.a) - PIV); }
      else m += v.T.w * (v.a - PIV);
    }
    return m;
  };
  CA.weight = function () {
    var w = 0;
    for (var i = 0; i < CA.list.length; i++) { var v = CA.list[i]; if (inShip(v) || (v.st === 'in' && v.s < S_L)) w += v.T.w; }
    return w;
  };
  CA.count = function (st) { var n = 0; for (var i = 0; i < CA.list.length; i++) if (CA.list[i].st === st) n++; return n; };
  CA.loaded = function () { var n = 0; for (var i = 0; i < CA.list.length; i++) if (inShip(CA.list[i])) n++; return n; };
  CA.waiting = function () { return CA.count('q'); };
  CA.waitingAuto = function () { var n = 0; for (var i = 0; i < CA.list.length; i++) if (CA.list[i].st === 'q' && !CA.list[i].kidOut) n++; return n; };
  /* 動いている車がいる？ */
  CA.busy = function () {
    for (var i = 0; i < CA.list.length; i++) { var s = CA.list[i].st; if (s === 'in' || s === 'ship' || s === 'outS' || s === 'out' || s === 'stall' || s === 'slide') return true; }
    return false;
  };
  CA.stalled = function () { for (var i = 0; i < CA.list.length; i++) if (CA.list[i].st === 'stall') return CA.list[i]; return null; };
  CA.leftBehind = function () {
    var o = [];
    for (var i = 0; i < CA.list.length; i++) { var v = CA.list[i]; if (!inShip(v)) o.push({ type: v.type, col: v.col }); }
    return o;
  };
  /* 片側（front: 左＝船首側）の車 */
  CA.heavySideCars = function (front) {
    var o = [];
    for (var i = 0; i < CA.list.length; i++) { var v = CA.list[i]; if (v.st === 'park' && (v.a > PIV) === front) o.push(v); }
    return o;
  };

  /* 列の順番をつめなおす */
  function requeue() {
    var q = [];
    for (var i = 0; i < CA.list.length; i++) if (CA.list[i].st === 'q') q.push(CA.list[i]);
    q.sort(function (a, b) { return a.qi - b.qi; });
    for (i = 0; i < q.length; i++) q[i].qk = i;
  }
  function nextQueued(autoOnly) {
    var best = null;
    for (var i = 0; i < CA.list.length; i++) {
      var v = CA.list[i];
      if (v.st !== 'q' || (autoOnly && v.kidOut)) continue;
      if (!best || v.qi < best.qi) best = v;
    }
    return best;
  }
  /* 空いている場所：auto はかたむきが一番小さくなる場所、そうでなければ a に一番近い場所 */
  function pickSlot(v, a) {
    var best = -1, bs = 1e9, m = CA.moment(true);
    for (var k = 0; k < SLOTS.length; k++) {
      if (!slotFree(k)) continue;
      var sc = a === null ? Math.abs(m + v.T.w * (SLOTS[k] - PIV)) + Math.abs(SLOTS[k] - PIV) * 0.05 : Math.abs(SLOTS[k] - a) + Math.abs(SLOTS[k] - PIV) * 0.01;
      if (sc < bs) { bs = sc; best = k; }
    }
    return best;
  }
  /* 呼ぶ：列から坂へ */
  function call(v, k, hurry) {
    v.st = 'in'; v.slot = k; v.hurry = hurry; v.face = 1; v.kidOut = false; v.spd = Math.max(v.spd, 2);
    v.honkT = 0.1;
    requeue();
  }
  CA.canLoad = function () { return CA.ramp < 0.02 && CA.rampTarget === 0; };

  CA.autoCall = function () {
    if (!CA.canLoad() || outgoing()) return null;
    var v = nextQueued(true); if (!v) return null;
    var k = pickSlot(v, null); if (k < 0) return null;
    call(v, k, false);
    return v;
  };
  function outgoing() { for (var i = 0; i < CA.list.length; i++) { var s = CA.list[i].st; if (s === 'out' || (s === 'outS' && CA.list[i].a < -80)) return true; } return false; }

  /* 船体の a の場所をさわった */
  CA.tapHull = function (a, now) {
    /* 止まっている車・走っている車 */
    var hitV = null, hd = 1e9;
    for (var i = 0; i < CA.list.length; i++) {
      var v = CA.list[i];
      if (v.st !== 'park' && v.st !== 'ship') continue;
      var d = Math.abs(v.a - a) - v.T.L / 2;
      if (d < 4.5 && d < hd) { hd = d; hitV = v; }
    }
    if (hitV) { unload(hitV); return 'unload'; }
    if (!CA.canLoad()) return CA.waiting() > 0 ? 'rampUp' : 'none';
    var q = nextQueued(false);
    if (!q) return 'none';
    var k = pickSlot(q, a);
    if (k < 0) return 'full';
    var hurry = now - CA.lastCall < 1.25;
    CA.lastCall = now;
    call(q, k, hurry);
    return 'call';
  };
  function unload(v) {
    v.st = 'outS'; v.slot = -1; v.kidOut = true; v.honkT = 0.05; v.beep = 0;
    FE.audio.play('beep');
  }
  CA.unload = unload;

  /* 画面の点に車がいる？（岸壁・坂の車） */
  var PP = {}, PQ = {};
  CA.pick = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < CA.list.length; i++) {
      var v = CA.list[i];
      if (v.st !== 'q' && v.st !== 'in' && v.st !== 'stall') continue;
      at(v.s, PP); cam.proj(PP.x, PP.y + 1.5, PP.z, PQ); if (PQ.z < 3) continue;
      var r = Math.max(34, v.T.L * 0.55 * PQ.s), d = Math.hypot(PQ.x - x, PQ.y - y);
      if (d < r && d < bd) { bd = d; best = v; }
    }
    CA.pickD = bd;
    return best;
  };
  CA.tapCar = function (v, now) {
    if (v.st === 'stall') {
      v.st = 'in'; v.hurry = false; v.hop = 0; v.hopV = 3.5; v.blink = 0; v.shake = 0.6; v.spd = 0;
      FE.audio.play('vroom');
      return 'restart';
    }
    if (v.st === 'q') {
      FE.audio.play('honk');
      v.hopV = 2.5;
      if (!CA.canLoad()) return 'honk';
      var k = pickSlot(v, null);
      if (k < 0) return 'honk';
      var hurry = now - CA.lastCall < 1.25; CA.lastCall = now;
      call(v, k, hurry);
      return 'call';
    }
    if (v.st === 'in') { v.hopV = 2.5; FE.audio.play('honk'); return 'honk'; }
    return null;
  };
  /* 坂を上げる。坂の上の車はすべって岸へもどる */
  /* leave：出港の合図で上げたとき、もどった車はそのまま置いていかれる（作業員は呼ばない） */
  CA.liftRamp = function (leave) {
    if (CA.rampTarget === 1) return 0;
    CA.rampTarget = 1; CA.rampHold = 0;
    var slid = 0;
    for (var i = 0; i < CA.list.length; i++) {
      var v = CA.list[i];
      if (v.st === 'in' || v.st === 'stall') {
        v.kidOut = !!leave;
        if (v.s < S_L + 6) { v.st = 'slide'; v.slide = 0; v.blink = 2; slid++; v.slot = -1; }
        else { v.st = 'q'; v.slot = -1; v.qi = -1 + i * 0.01; }
      }
    }
    if (slid) { CA.rampHold = 1.1; FE.audio.play('slide'); }
    requeue();
    return slid;
  };
  CA.lowerRamp = function () { CA.rampTarget = 0; };

  /* ---------- 毎フレーム ---------- */
  var VA = {};
  CA.update = function (dt, sim) {
    var i, v;
    /* 坂 */
    if (CA.rampHold > 0) CA.rampHold -= dt;
    else CA.ramp = U.clamp(CA.ramp + (CA.rampTarget ? dt / 2.2 : -dt / 1.6), 0, 1);
    /* 坂の車の並び（入口に近い順） */
    var ins = [];
    for (i = 0; i < CA.list.length; i++) { v = CA.list[i]; if (v.st === 'in' || v.st === 'stall') ins.push(v); }
    ins.sort(function (a, b) { return a.s - b.s; });
    for (i = 0; i < CA.list.length; i++) {
      v = CA.list[i];
      v.blink = Math.max(0, v.blink - dt);
      v.shake = Math.max(0, v.shake - dt);
      v.drum += dt * 2.2;
      /* はねる（ごっつん・クラクション） */
      v.hopV -= 30 * dt; v.hop += v.hopV * dt;
      if (v.hop < 0) { v.hop = 0; v.hopV = v.hopV < -2 ? -v.hopV * 0.35 : 0; }
      if (v.honkT > 0) { v.honkT -= dt; if (v.honkT <= 0) FE.audio.play('honk'); }
      switch (v.st) {
        case 'q': {
          var tgt = queueS(v.qk || 0), d = tgt - v.s;
          if (Math.abs(d) > 0.05) { var sp = Math.min(6, Math.abs(d) * 1.5 + 0.5); v.s += Math.sign(d) * Math.min(Math.abs(d), sp * dt); v.face = d < 0 ? 1 : -1; }
          else v.face = 1;
          break;
        }
        case 'in': {
          var onRamp = v.s < S_L, vmax = (onRamp ? 6 : 11) * (v.hurry ? 1.6 : 1);
          v.spd = Math.min(vmax, v.spd + (v.hurry ? 12 : 7) * dt);
          /* 前の車 */
          var idx = ins.indexOf(v), ahead = idx > 0 ? ins[idx - 1] : null;
          if (ahead) {
            var gap = v.s - ahead.s - (v.T.L + ahead.T.L) / 2;
            var aspd = ahead.st === 'stall' ? 0 : ahead.spd;
            if (gap < 1.6 && v.hurry && v.spd - aspd > 2.2) {
              /* ごっつん */
              v.st = 'stall'; v.stallT = 0; v.blink = 99; v.spd = 0; v.hopV = 3;
              ahead.hopV = 4.5; ahead.blink = Math.max(ahead.blink, 1.5);
              at(v.s - v.T.L / 2, VA);
              FE.fx.puff(VA.x, VA.y + 1.2, VA.z, 0.9);
              FE.audio.play('bump');
              if (sim.onEvent) sim.onEvent('bump', v);
              break;
            }
            /* 急いでいる車はブレーキが遅れる（→ ごっつん） */
            var rush = v.hurry && v.spd - aspd > 2.2;
            if (gap < 6 && !rush) v.spd = Math.min(v.spd, Math.max(0, aspd + (gap - 2) * 1.2));
            if (gap < 1.2) v.spd = Math.min(v.spd, aspd * 0.5);
          }
          v.s -= v.spd * dt;
          if (v.s <= 0) {
            v.s = 0; v.st = 'ship'; v.a = ENTER_A; v.lane = LANE_M; v.spd = Math.max(3, v.spd);
            v.tgt = v.slot >= 0 ? SLOTS[v.slot] : -76;
          }
          break;
        }
        case 'stall':
          v.stallT += dt;
          if (v.stallT > 6.5) { v.st = 'in'; v.hurry = false; v.blink = 0; v.hopV = 3; FE.audio.play('vroom'); if (sim.onEvent) sim.onEvent('restart', v); }
          break;
        case 'ship': {
          var dd = v.tgt - v.a, vm = v.hurry ? 18 : 13;
          v.spd = Math.min(vm, v.spd + 9 * dt, Math.abs(dd) * 1.6 + 0.8);
          v.a += Math.sign(dd) * Math.min(Math.abs(dd), v.spd * dt);
          v.lane = U.damp(v.lane, Math.abs(dd) < 6 ? LANE_P : LANE_M, 3, dt);
          if (Math.abs(dd) < 0.03) { v.a = v.tgt; v.st = 'park'; v.lane = LANE_P; v.spd = 0; v.hurry = false; if (sim.onEvent) sim.onEvent('park', v); }
          break;
        }
        case 'park':
          break;
        case 'outS': {
          /* 船の中をバックで入口へ */
          v.lane = U.damp(v.lane, LANE_M, 3, dt);
          v.spd = Math.min(11, v.spd + 7 * dt);
          v.beep = (v.beep || 0) + dt;
          if (v.beep > 0.9) { v.beep = 0; FE.audio.play('beep'); }
          if (v.a > ENTER_A + 0.01) v.a = Math.max(ENTER_A, v.a - v.spd * dt);
          else if (!anyIncoming()) { v.st = 'out'; v.s = 0; v.spd = 2; v.face = 1; }
          break;
        }
        case 'out': {
          /* 坂を下りて、列のうしろへ */
          v.spd = Math.min(8, v.spd + 5 * dt);
          v.s += v.spd * dt;
          v.beep = (v.beep || 0) + dt;
          if (v.s < S_L + 4 && v.beep > 0.9) { v.beep = 0; FE.audio.play('beep'); }
          if (v.s > S_L + 10) { v.st = 'q'; v.qi = maxQi() + 1; requeue(); v.face = -1; if (sim.onEvent) sim.onEvent('out', v); }
          break;
        }
        case 'slide': {
          /* 坂をするする */
          v.slide += dt;
          v.s += (3 + v.slide * 9) * dt;
          if (v.s > S_L + 3) { v.st = 'q'; v.qi = -1 + v.id * 0.01; v.blink = 1.5; v.hopV = 3; requeue(); if (sim.onEvent) sim.onEvent('slid', v); }
          break;
        }
      }
    }
  };
  function anyIncoming() { for (var i = 0; i < CA.list.length; i++) if (CA.list[i].st === 'in' || CA.list[i].st === 'stall') return true; return false; }
  function maxQi() { var m = 0; for (var i = 0; i < CA.list.length; i++) m = Math.max(m, CA.list[i].qi); return m; }

  /* ---------- 描く ---------- */
  /* 車の横からの形（u：前が＋、v：上）。窓・車輪つき */
  var FR = { mode: 0 }, Pt = {}, Pw = {};
  function ptU(u, v, o) {
    if (FR.mode === 1) {
      SH.local(FR.a + u * FR.dir, FR.b, FR.y0 + v, Pw);
      return cam.proj(Pw.x, Pw.y, Pw.z, o);
    }
    u *= FR.k; v *= FR.k;
    return cam.proj(FR.x + FR.fx * u * FR.dir, FR.y + FR.fy * u * FR.dir + v, FR.z + FR.fz * u * FR.dir, o);
  }
  function poly(ctx, pts) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i += 2) { ptU(pts[i], pts[i + 1], Pt); if (i) ctx.lineTo(Pt.x, Pt.y); else ctx.moveTo(Pt.x, Pt.y); }
    ctx.closePath();
  }
  var C1 = [0, 0, 0], C2 = [0, 0, 0], GLS = [0, 0, 0];
  function wheel(ctx, u, r, sc) {
    ptU(u, r, Pt);
    var rr = Math.max(1, r * sc);
    ctx.fillStyle = '#25272c'; ctx.beginPath(); ctx.arc(Pt.x, Pt.y, rr, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#a9adb5'; ctx.beginPath(); ctx.arc(Pt.x, Pt.y, rr * 0.45, 0, U.TAU); ctx.fill();
  }
  function lit(col, out) { FE.shade(col, FR.nx, 0.15, FR.nz, out); return out; }
  function drawVeh(ctx, v, sc, t) {
    var T = v.T, L = T.L, h = L / 2, e = FE.sky.env;
    var night = U.smooth(1.0, 1.15, e.S);
    FE.sky.colAt(12, GLS); U.mix(GLS, [40, 56, 76], 0.55, GLS);
    if (night > 0) U.mix(GLS, [255, 220, 150], night * 0.5, GLS);
    lit(v.col, C1);
    ctx.lineJoin = 'round';
    switch (v.type) {
      case 'car':
        ctx.fillStyle = U.rgb(C1);
        poly(ctx, [-h, 0.45, h, 0.45, h, 1.2, h - 1.3, 1.42, 0.8, 2.3, -1.5, 2.32, -h + 0.5, 1.5, -h, 1.4]); ctx.fill();
        ctx.fillStyle = U.rgb(GLS);
        poly(ctx, [0.7, 1.52, h - 1.55, 1.5, 0.75, 2.12, 0.05, 2.12, 0.05, 1.52]); ctx.fill();
        poly(ctx, [-0.2, 1.52, -0.2, 2.12, -1.35, 2.12, -2.25, 1.55]); ctx.fill();
        wheel(ctx, -h + 1.25, 0.6, sc); wheel(ctx, h - 1.25, 0.6, sc);
        break;
      case 'van':
        ctx.fillStyle = U.rgb(C1);
        poly(ctx, [-h, 0.45, h, 0.45, h, 1.45, h - 0.8, 2.75, -h, 2.9]); ctx.fill();
        ctx.fillStyle = U.rgb(GLS);
        poly(ctx, [h - 0.95, 1.65, h - 0.15, 1.6, h - 0.85, 2.55, h - 1.95, 2.58, h - 1.95, 1.65]); ctx.fill();
        poly(ctx, [-2.4, 1.75, 1.2, 1.75, 1.2, 2.5, -2.4, 2.55]); ctx.fill();
        wheel(ctx, -h + 1.3, 0.62, sc); wheel(ctx, h - 1.3, 0.62, sc);
        break;
      case 'bus':
        ctx.fillStyle = U.rgb(C1);
        poly(ctx, [-h, 0.45, h, 0.45, h, 2.9, h - 0.4, 3.25, -h + 0.3, 3.25, -h, 3.0]); ctx.fill();
        lit([255, 255, 255], C2); ctx.fillStyle = U.rgb(C2);
        poly(ctx, [-h, 1.0, h, 1.0, h, 1.45, -h, 1.45]); ctx.fill();
        ctx.fillStyle = U.rgb(GLS);
        poly(ctx, [-h + 0.6, 1.8, h - 0.25, 1.8, h - 0.15, 2.95, -h + 0.6, 2.95]); ctx.fill();
        lit(v.col, C1); ctx.strokeStyle = U.rgb(C1); ctx.lineWidth = Math.max(0.6, 0.25 * sc);
        ctx.beginPath();
        for (var k = 1; k < 6; k++) { var uu = -h + 0.6 + (L - 0.85) * k / 6; ptU(uu, 1.8, Pt); ctx.moveTo(Pt.x, Pt.y); ptU(uu, 2.95, Pt); ctx.lineTo(Pt.x, Pt.y); }
        ctx.stroke();
        wheel(ctx, -h + 2.2, 0.7, sc); wheel(ctx, h - 2.4, 0.7, sc);
        break;
      case 'truck':
        lit([238, 238, 232], C2); ctx.fillStyle = U.rgb(C2);
        poly(ctx, [-h, 0.85, 2.9, 0.85, 2.9, 3.3, -h, 3.3]); ctx.fill();
        ctx.fillStyle = U.rgb(C1);
        poly(ctx, [-h, 1.6, 2.9, 1.6, 2.9, 2.2, -h, 2.2]); ctx.fill();
        poly(ctx, [3.15, 0.45, h, 0.45, h, 1.6, h - 0.3, 2.95, 3.15, 3.0]); ctx.fill();
        ctx.fillStyle = U.rgb(GLS);
        poly(ctx, [3.5, 1.75, h - 0.35, 1.75, h - 0.6, 2.7, 3.5, 2.7]); ctx.fill();
        ctx.fillStyle = '#3a3c42'; poly(ctx, [-h, 0.45, h, 0.45, h, 0.85, -h, 0.85]); ctx.fill();
        wheel(ctx, -h + 1.4, 0.65, sc); wheel(ctx, -h + 2.9, 0.65, sc); wheel(ctx, h - 1.5, 0.65, sc);
        break;
      case 'mixer': {
        ctx.fillStyle = '#3a3c42'; poly(ctx, [-h, 0.45, h, 0.45, h, 0.9, -h, 0.9]); ctx.fill();
        ctx.fillStyle = U.rgb(C1);
        poly(ctx, [2.9, 0.45, h, 0.45, h, 1.6, h - 0.3, 2.95, 2.9, 3.0]); ctx.fill();
        ctx.fillStyle = U.rgb(GLS);
        poly(ctx, [3.25, 1.75, h - 0.35, 1.75, h - 0.6, 2.7, 3.25, 2.7]); ctx.fill();
        /* まわるドラム */
        lit([236, 236, 230], C2); ctx.fillStyle = U.rgb(C2);
        var dp = [], n = 14, j;
        for (j = 0; j < n; j++) { var th = j / n * U.TAU; dp.push(-1.6 + Math.cos(th) * 4.3, 2.05 + Math.sin(th) * 1.25 + Math.cos(th) * 0.35); }
        poly(ctx, dp); ctx.fill();
        ctx.strokeStyle = U.rgb(C1); ctx.lineWidth = Math.max(1, 0.45 * sc);
        ctx.beginPath();
        for (j = 0; j < 3; j++) {
          var ph = ((v.drum * 0.35 + j / 3) % 1), uu2 = -5.6 + ph * 8;
          var hh = Math.sqrt(Math.max(0, 1 - Math.pow((uu2 + 1.6) / 4.3, 2))) * 1.15;
          ptU(uu2 - 0.5, 2.05 - hh + (uu2 + 1.6) * 0.08, Pt); ctx.moveTo(Pt.x, Pt.y);
          ptU(uu2 + 0.5, 2.05 + hh + (uu2 + 1.6) * 0.08, Pt); ctx.lineTo(Pt.x, Pt.y);
        }
        ctx.stroke();
        wheel(ctx, -h + 1.3, 0.62, sc); wheel(ctx, -h + 2.7, 0.62, sc); wheel(ctx, h - 1.4, 0.62, sc);
        break;
      }
    }
    /* ハザード（黄色の点滅） */
    if (v.blink > 0 && (t * 2.6) % 1 < 0.55) {
      ctx.fillStyle = 'rgba(255,190,40,0.95)';
      var r = Math.max(1.6, 0.42 * sc);
      ptU(h - 0.1, 1.15, Pt); ctx.beginPath(); ctx.arc(Pt.x, Pt.y, r, 0, U.TAU); ctx.fill();
      ptU(-h + 0.1, 1.15, Pt); ctx.beginPath(); ctx.arc(Pt.x, Pt.y, r, 0, U.TAU); ctx.fill();
    }
    /* 夜のライト */
    if (night > 0.2) {
      ctx.fillStyle = 'rgba(255,240,200,' + (night * 0.9).toFixed(2) + ')';
      ptU(h - 0.1, 1.0, Pt); ctx.beginPath(); ctx.arc(Pt.x, Pt.y, Math.max(1, 0.3 * sc), 0, U.TAU); ctx.fill();
    }
  }

  /* 船の中（ship.js の車の甲板の窓の中から呼ばれる） */
  CA.drawInShip = function (ctx, side) {
    var t = FE.game ? FE.game.t : 0, dk = SH.DECK;
    var tilt = -SH.pitch * 40;   /* かたむくと、少し低い方へずれる */
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < CA.list.length; i++) {
        var v = CA.list[i];
        if (!inShip(v)) continue;
        if ((v.st === 'park') !== (pass === 1)) continue;
        FR.mode = 1; FR.a = v.a + (v.st === 'park' ? U.clamp(-tilt, -1.2, 1.2) : 0) + (v.shake ? Math.sin(t * 60) * 0.15 : 0);
        FR.b = side * (v.lane + 0.3); FR.y0 = dk.y0 + v.hop * 0.5; FR.dir = 1;
        FR.nx = side * Math.cos(SH.psi); FR.nz = -side * Math.sin(SH.psi);
        SH.proj(v.a, side * 13, dk.y0, Pt);
        drawVeh(ctx, v, Pt.s, t);
      }
    }
  };

  /* 坂（ランプ）と岸壁の車（船より先に描く：船のうしろ） */
  var R0 = {}, R1 = {}, R2 = {}, R3 = {}, RC = [0, 0, 0];
  CA.drawQuay = function (ctx) {
    var t = FE.game ? FE.game.t : 0;
    if (!SEG.length) return;
    SH.prep();
    SH.local(ENTER_A + 0.5, 5.5, SH.DECK.y0, HG);
    /* 坂 */
    var re = rampEnd(), sg = SEG[0], dx = sg.b[0] - sg.a[0], dz = sg.b[2] - sg.a[2], hh = Math.hypot(dx, dz);
    var px = -dz / hh * 3.6, pz = dx / hh * 3.6;
    cam.proj(HG.x + px, HG.y, HG.z + pz, R0); cam.proj(HG.x - px, HG.y, HG.z - pz, R1);
    cam.proj(re.x - px, re.y, re.z - pz, R2); cam.proj(re.x + px, re.y, re.z + pz, R3);
    if (R0.z > 3 && R2.z > 3) {
      FE.shade([150, 152, 156], 0, 0.9, 0.3, RC);
      ctx.fillStyle = U.rgb(RC);
      ctx.beginPath(); ctx.moveTo(R0.x, R0.y); ctx.lineTo(R1.x, R1.y); ctx.lineTo(R2.x, R2.y); ctx.lineTo(R3.x, R3.y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(250,200,40,0.9)'; ctx.lineWidth = Math.max(1, 0.25 * R2.s);
      ctx.beginPath(); ctx.moveTo(R1.x, R1.y); ctx.lineTo(R2.x, R2.y); ctx.moveTo(R0.x, R0.y); ctx.lineTo(R3.x, R3.y); ctx.stroke();
    }
    /* 車（遠い順） */
    var L = [];
    for (var i = 0; i < CA.list.length; i++) { var v = CA.list[i]; if (v.st === 'q' || v.st === 'in' || v.st === 'stall' || v.st === 'out' || v.st === 'slide') L.push(v); }
    L.sort(function (a, b) { return b.s - a.s; });
    for (i = 0; i < L.length; i++) {
      v = L[i];
      at(v.s, PP);
      FR.mode = 0; FR.k = 1.35; FR.x = PP.x; FR.y = PP.y + v.hop * 0.6; FR.z = PP.z; FR.fx = PP.fx; FR.fy = PP.fy; FR.fz = PP.fz; FR.dir = v.face;
      if (v.shake) FR.x += Math.sin(t * 60) * 0.12;
      FR.nx = -PP.fz; FR.nz = PP.fx;
      if ((cam.ex - PP.x) * FR.nx + (cam.ez - PP.z) * FR.nz < 0) { FR.nx = -FR.nx; FR.nz = -FR.nz; }
      cam.proj(PP.x, PP.y, PP.z, PQ); if (PQ.z < 3) continue;
      drawVeh(ctx, v, PQ.s * 1.35, t);
    }
  };
  /* 画面のどこに車がいるか（合図用） */
  CA.screenPos = function (v, o) {
    if (inShip(v)) { SH.proj(v.a, SH.visSide() * 13, SH.DECK.y0 + 1.5, o); return o; }
    at(v.s, PP); return cam.proj(PP.x, PP.y + 1.5, PP.z, o);
  };
  CA.slotScreen = function (k, o) { return SH.proj(SLOTS[k], SH.visSide() * 13.5, SH.DECK.y0 + 1.6, o); };
  CA.init = function () { CA.reset(0, []); };
})(window);
