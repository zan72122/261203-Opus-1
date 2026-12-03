/* ジェットコースター — 荷物（くまのぬいぐるみ・ビーチボール・かばん・風船）と、乗っている人の帽子
   かごをさわる：1回目 → 駅の列車に積む、2回目 → ベルトでとめる、3回目 → おろす。
   ベルトなしで急カーブを速く走ったり、こぶで跳ねたり、さかさまで止まると、ぽろっと落ちる（風船は空へ）。
   落ちた物は芝生の上に残るので、さわると、ぴょんとはねて、かごへ戻ってくる。かごの「？」をさわると、さがしに行く。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam, TR = JC.track, TN = JC.trainCfg;
  var I = JC.items = { list: [], caps: [] };
  var KINDS = ['bear', 'ball', 'bag', 'balloon'];
  var SIZE = { bear: 0.75, ball: 0.62, bag: 0.6, balloon: 1.0, cap: 0.32 };
  var F = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] }, F2 = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] };
  var pa = { x: 0, y: 0, d: 0 };
  var foundEpisode = false;

  I.init = function () {
    I.list = KINDS.map(function (k, i) {
      return { k: k, slot: i, state: 'shelf', tr: null, from: null, car: -1, strap: false, p: [0, 0, 0], vel: [0, 0, 0], t: 0, ang: 0, spin: 0, wob: 0, wig: 0, sx: 0, sy: 0, tx: 0, ty: 0, ph: i * 1.7, hover: 0 };
    });
    I.caps = [];
    /* 前に落としたままの物は、芝生の上に残っている */
    var saved = (JC.ui && JC.ui.data.lost) || [];
    saved.forEach(function (sv) {
      var it = I.list[KINDS.indexOf(sv.k)];
      if (!it || !sv.p || sv.p.length !== 3 || !isFinite(sv.p[0])) return;
      it.p = sv.p.slice(); it.state = sv.st === 'float' ? 'float' : 'ground'; it.hover = it.p[1];
      foundEpisode = true;
    });
  };
  I.saveList = function () {
    var out = [];
    I.list.forEach(function (it) { if (it.state === 'ground' || it.state === 'float' || it.state === 'fall') out.push({ k: it.k, p: it.p.map(function (v) { return Math.round(v * 10) / 10; }), st: it.state === 'float' ? 'float' : 'ground' }); });
    return out;
  };

  function stationTrain() { var G = JC.game; for (var i = 0; i < 2; i++) if (G.trains[i].state === 'load') return G.trains[i]; return null; }
  function freeCar(tr) {
    for (var c = TN.cars - 1; c >= 1; c--) { var used = false; for (var j = 0; j < tr.cargo.length; j++) if (tr.cargo[j].car === c) used = true; if (!used) return c; }
    return -1;
  }
  function setLoad(tr) { var m = 0; tr.cargo.forEach(function (it) { m += it.k === 'bag' ? 0.03 : it.k === 'balloon' ? -0.01 : 0.015; }); tr.loadMu = m; }
  function isLost(it) { return it.state === 'fall' || it.state === 'ground' || it.state === 'float'; }
  I.lostCount = function () { var n = 0; I.list.forEach(function (it) { if (isLost(it)) n++; }); I.caps.forEach(function (c) { if (c.state !== 'back') n++; }); return n; };
  I.capsLost = function () { var n = 0; I.caps.forEach(function (c) { if (c.state !== 'back') n++; }); return n; };
  I.lostOf = function (tr) { var n = 0; I.list.forEach(function (it) { if (isLost(it) && it.from === tr) n++; }); I.caps.forEach(function (c) { if (c.state !== 'back' && c.tr === tr) n++; }); return n; };
  I.firstLostKind = function (tr) {
    for (var i = 0; i < I.list.length; i++) if (isLost(I.list[i]) && (!tr || I.list[i].from === tr)) return I.list[i].k;
    for (i = 0; i < I.caps.length; i++) if (I.caps[i].state !== 'back') return 'cap';
    return null;
  };
  I.busy = function () { for (var i = 0; i < I.list.length; i++) if (I.list[i].state === 'flyIn' || I.list[i].state === 'flyOut') return true; return false; };

  /* ---------- かごをさわる ---------- */
  I.slotTap = function (i) {
    var G = JC.game; G.idleT = 0;
    if (i >= 4) { /* 帽子：いちばん近い帽子をさがしに行く */
      for (var c = 0; c < I.caps.length; c++) if (I.caps[c].state === 'ground' || I.caps[c].state === 'fall') { G.look = { p: I.caps[c].p.slice(), t: 7 }; G.snd('hmm'); return; }
      return;
    }
    var it = I.list[i], st = stationTrain();
    if (it.state === 'shelf') {
      if (!st) { it.wig = 0.5; G.snd('nope'); return; }
      var car = freeCar(st);
      if (car < 0) { it.wig = 0.5; G.snd('nope'); return; }
      var sc = JC.ui.slotCenter(i);
      it.state = 'flyIn'; it.tr = st; it.car = car; it.t = 0; it.strap = false; it.sx = sc.x; it.sy = sc.y;
      st.cargo.push(it); setLoad(st);
      G.focusT = 4; G.snd('pop', 1);
      G.events.push({ t: G.t, e: 'load:' + it.k });
    } else if (it.state === 'car') {
      if (it.tr.state === 'load') {
        G.focusT = 4;
        if (!it.strap) { it.strap = true; it.wig = 0.4; G.snd('click'); G.events.push({ t: G.t, e: 'strap:' + it.k }); }
        else unload(it);
      } else { it.wig = 0.5; it.wob = 0.6; G.snd('nope'); }
    } else if (isLost(it)) {
      G.look = { p: it.p.slice(), t: 7 }; G.snd('hmm');
    }
  };
  function unload(it) {
    var tr = it.tr, p = carScreen(it, pa);
    tr.cargo.splice(tr.cargo.indexOf(it), 1); setLoad(tr);
    it.state = 'flyOut'; it.t = 0; it.sx = p.x; it.sy = p.y; it.tr = null; it.car = -1; it.strap = false;
    JC.game.snd('pop', 0.7);
  }
  function carScreen(it, out) {
    var o = TR.at(it.tr.carS(it.car), F2);
    return cam.proj(o.p[0] + o.u[0] * 1.25 - o.t[0] * 0.85, o.p[1] + o.u[1] * 1.25 - o.t[1] * 0.85, o.p[2] + o.u[2] * 1.25 - o.t[2] * 0.85, out);
  }

  /* ---------- 落ちる ---------- */
  function fall(it, tr, kind) {
    var o = TR.at(tr.carS(it.car), F), v = tr.v;
    tr.cargo.splice(tr.cargo.indexOf(it), 1); setLoad(tr);
    it.p = U.comb(o.p, -0.85, o.t, 0, o.s, 1.25, o.u);
    /* 外へ：カーブの外側（進む向きの変わり方の反対） */
    var a = TR.at(tr.carS(it.car) - 2, F2).t.slice(), b = TR.at(tr.carS(it.car) + 2, F2).t;
    var out = U.norm([a[0] - b[0], 0, a[2] - b[2]]);
    if (!isFinite(out[0]) || U.len([a[0] - b[0], 0, a[2] - b[2]]) < 1e-3) out = [o.s[0], 0, o.s[2]];
    var fw = 0.3, side = 3.2, up = 2.6;
    if (kind === 'lurch') { fw = 0.55; side = 0.6; up = 1.8; }
    if (kind === 'upside') { fw = 0.1; side = 0.4; up = 0; }
    if (kind === 'air') { fw = 0.35; side = 1.2; up = 4.2; }
    it.vel = [o.t[0] * v * fw + out[0] * side, o.t[1] * v * fw + up, o.t[2] * v * fw + out[2] * side];
    it.spin = (Math.random() - 0.5) * 8; it.t = 0; it.from = tr; it.tr = null; it.car = -1;
    it.state = it.k === 'balloon' ? 'float' : 'fall';
    it.hover = 17 + Math.random() * 8;
    foundEpisode = true;
    JC.game.itemFell(tr, it);
    JC.game.snd(it.k === 'balloon' ? 'floaty' : 'whee');
    JC.game.events.push({ t: JC.game.t, e: 'fall:' + it.k + ':' + kind });
    JC.ui.save();
  }
  function capFall(tr, c, k, rd, kind) {
    var o = TR.at(tr.carS(c), F), v = tr.v, b = (k % 2 ? 0.38 : -0.38), a = (k < 2 ? 0.45 : -0.45);
    var cap = { col: rd.capCol, rd: rd, tr: tr, p: U.comb(o.p, a, o.t, b, o.s, 1.65, o.u), vel: [o.t[0] * v * 0.25, (kind === 'upside' ? -0.5 : 2.2) + o.t[1] * v * 0.25, o.t[2] * v * 0.25], ang: 0, spin: (Math.random() - 0.5) * 6, state: 'fall', t: 0, ph: Math.random() * 6 };
    rd.cap = null;
    I.caps.push(cap);
    foundEpisode = true;
    JC.game.events.push({ t: JC.game.t, e: 'cap:' + kind });
  }

  I.onDispatch = function (tr) { setLoad(tr); };

  /* ---------- 毎フレーム ---------- */
  I.update = function (dt) {
    var G = JC.game, i, it;
    for (var ti = 0; ti < 2; ti++) {
      var tr = G.trains[ti];
      for (i = tr.cargo.length - 1; i >= 0; i--) {
        it = tr.cargo[i];
        if (it.state !== 'car') continue;
        if (tr.state === 'run' && tr.risk > 0) {
          it.wob = Math.max(it.wob, tr.risk);
          if (!it.strap && tr.risk > 0.3 && Math.random() < dt * (0.8 + 3.5 * tr.risk)) fall(it, tr, tr.riskKind);
        }
      }
      /* 帽子：さかさま・ものすごく速い・こぶで跳ねる */
      if (tr.state === 'run' && tr.risk > 0.45 && (tr.riskKind === 'upside' || tr.riskKind === 'wind' || tr.riskKind === 'air')) {
        for (var c = 0; c < tr.riders.length; c++) for (var k = 0; k < 4; k++) {
          var rd = tr.riders[c][k];
          if (rd.on && rd.cap && Math.random() < dt * 1.1 * tr.risk) capFall(tr, c, k, rd, tr.riskKind);
        }
      }
    }
    var lostBefore = I.lostCount();
    for (i = 0; i < I.list.length; i++) {
      it = I.list[i];
      it.wob = Math.max(0, it.wob - dt * 2); it.wig = Math.max(0, it.wig - dt);
      it.t += dt;
      if (it.state === 'flyIn' && it.t > 0.7) { it.state = 'car'; it.wig = 0.3; G.snd('click', 0.4); }
      else if (it.state === 'flyOut' && it.t > 0.75) { it.state = 'shelf'; it.wig = 0.4; it.from = null; G.snd('pop', 0.5); }
      else if (it.state === 'fall') physics(it, dt, it.k === 'ball' ? 0.72 : 0.3);
      else if (it.state === 'float') {
        if (it.p[1] < it.hover) { it.p[1] += 2.0 * dt; it.vel[0] *= Math.exp(-dt); it.vel[2] *= Math.exp(-dt); it.p[0] += it.vel[0] * dt; it.p[2] += it.vel[2] * dt; }
        else { it.p[0] += 0.4 * dt * Math.sin(G.t * 0.1 + it.ph); it.p[1] = it.hover + 0.6 * Math.sin(G.t * 0.8 + it.ph); }
        it.p[0] = U.clamp(it.p[0], -160, 70); it.p[2] = U.clamp(it.p[2], -20, 70);
      } else if (it.state === 'ground' && it.k === 'ball') { /* ころころ */ }
    }
    for (i = I.caps.length - 1; i >= 0; i--) {
      var cp = I.caps[i]; cp.t += dt;
      if (cp.state === 'fall') {
        /* ひらひら */
        cp.vel[1] -= 3.2 * dt; cp.vel[1] = Math.max(cp.vel[1], -3.2);
        cp.vel[0] *= Math.exp(-1.2 * dt); cp.vel[2] *= Math.exp(-1.2 * dt);
        cp.p[0] += (cp.vel[0] + Math.sin(cp.t * 3 + cp.ph) * 1.2) * dt; cp.p[1] += cp.vel[1] * dt; cp.p[2] += cp.vel[2] * dt;
        cp.ang += cp.spin * dt;
        if (cp.p[1] <= 0.08) { cp.p[1] = 0.08; cp.state = 'ground'; cp.ang = 0; }
        cp.p[2] = Math.max(cp.p[2], -30);
      } else if (cp.state === 'back') {
        if (cp.t > 0.9) { cp.rd.cap = cp.col; I.caps.splice(i, 1); }
        else { cp.p[1] += (3.5 - cp.t * 6) * dt; cp.ang += 9 * dt; }
      }
    }
    /* みんな見つかった */
    var lostNow = I.lostCount();
    if (lostNow === 0 && foundEpisode && !I.busy() && lostBefore === 0) {
      foundEpisode = false;
      if (I.returnedAny) { G.award('found'); for (i = 0; i < 2; i++) { var t2 = G.trains[i]; if (t2.emote && t2.emote.kind === 'search') t2.emote = null; G.emote(t2, 'heart', 3); t2.cheer = 2; } G.snd('found'); }
      I.returnedAny = false;
    }
  };
  function physics(it, dt, bounce) {
    it.vel[1] -= 7.5 * dt;
    var dr = Math.exp(-0.7 * dt);
    it.vel[0] *= dr; it.vel[2] *= dr;
    it.p[0] += it.vel[0] * dt; it.p[1] += it.vel[1] * dt; it.p[2] += it.vel[2] * dt;
    it.ang += it.spin * dt;
    var r = SIZE[it.k] * 0.45;
    if (it.p[2] < -30) { it.p[2] = -30; it.vel[2] = Math.abs(it.vel[2]) * 0.3; }
    if (it.p[1] <= r) {
      it.p[1] = r;
      if (Math.abs(it.vel[1]) > 1.2) { it.vel[1] = -it.vel[1] * bounce; it.vel[0] *= 0.7; it.vel[2] *= 0.7; it.spin *= 0.6; JC.game.snd('thud', Math.min(1, Math.abs(it.vel[1]) / 6)); }
      else { it.vel = [0, 0, 0]; it.state = 'ground'; it.ang = it.k === 'bear' ? 0.25 : 0; JC.ui.save(); }
    }
  }

  /* ---------- 落ちている物をさわる ---------- */
  I.tap = function (x, y) {
    var best = null, bd = 1e9, i, p;
    function test(obj, size, kind) {
      p = cam.proj(obj.p[0], obj.p[1], obj.p[2], pa);
      if (p.d < 0.5) return;
      var r = Math.max(62, size * cam.f / p.d * 0.9), d = Math.hypot(x - p.x, y - p.y);
      if (d < r && d < bd) { bd = d; best = { o: obj, kind: kind, x: p.x, y: p.y }; }
    }
    for (i = 0; i < I.list.length; i++) { var it = I.list[i]; if (isLost(it)) test(it, SIZE[it.k], 'item'); }
    for (i = 0; i < I.caps.length; i++) if (I.caps[i].state !== 'back') test(I.caps[i], 0.5, 'cap');
    if (!best) return false;
    var G = JC.game;
    if (best.kind === 'item') {
      var o = best.o; o.state = 'flyOut'; o.t = 0; o.sx = best.x; o.sy = best.y;
      G.snd('pickup'); G.events.push({ t: G.t, e: 'pickup:' + o.k });
    } else { best.o.state = 'back'; best.o.t = 0; G.snd('pickup'); G.events.push({ t: G.t, e: 'pickup:cap' }); }
    if (JC.fx) JC.fx.sparkle(best.o.p, 0.8);
    I.returnedAny = true;
    if (G.look) G.look.t = Math.min(G.look.t, 1.2);
    JC.ui.save();
    return true;
  };

  /* ---------- 絵 ---------- */
  function circle(ctx, x, y, r, col) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.4, r), 0, U.TAU); ctx.fillStyle = col; ctx.fill(); }
  /* size：だいたいの直径（px） */
  I.drawIcon = function (ctx, k, x, y, size, o) {
    o = o || {};
    var r = size * 0.5, grey = o.grey;
    ctx.save(); ctx.translate(x, y); if (o.ang) ctx.rotate(o.ang);
    if (grey) ctx.globalAlpha *= 0.6;
    if (k === 'bear') {
      var c1 = grey ? '#a8a8a8' : '#b07a48', c2 = grey ? '#d0d0d0' : '#e0b888';
      circle(ctx, 0, r * 0.35, r * 0.55, c1);
      circle(ctx, -r * 0.42, -r * 0.62, r * 0.2, c1); circle(ctx, r * 0.42, -r * 0.62, r * 0.2, c1);
      circle(ctx, 0, -r * 0.3, r * 0.45, c1);
      circle(ctx, 0, -r * 0.18, r * 0.2, c2); circle(ctx, 0, r * 0.4, r * 0.3, c2);
      if (r > 6) { circle(ctx, -r * 0.17, -r * 0.4, r * 0.06, '#2a1a10'); circle(ctx, r * 0.17, -r * 0.4, r * 0.06, '#2a1a10'); circle(ctx, 0, -r * 0.24, r * 0.07, '#2a1a10'); }
    } else if (k === 'ball') {
      var cols = grey ? ['#bbb', '#ddd', '#999', '#eee'] : ['#e8423c', '#ffffff', '#2f8fd8', '#f2c230'];
      for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 0.9, i * Math.PI / 2, (i + 1) * Math.PI / 2); ctx.closePath(); ctx.fillStyle = cols[i]; ctx.fill(); }
      circle(ctx, 0, 0, r * 0.18, '#ffffff');
      ctx.save(); ctx.globalAlpha *= 0.35; circle(ctx, -r * 0.35, -r * 0.35, r * 0.25, '#ffffff'); ctx.restore();
    } else if (k === 'bag') {
      var bc = grey ? '#9aa' : '#2f6fd8';
      ctx.strokeStyle = grey ? '#777' : '#1d3f80'; ctx.lineWidth = Math.max(1, r * 0.14);
      ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.3, Math.PI, 0); ctx.stroke();
      JC.ui.rr(ctx, -r * 0.85, -r * 0.45, r * 0.85, r * 0.7, r * 0.18); ctx.fillStyle = bc; ctx.fill();
      ctx.fillStyle = grey ? '#ccc' : '#ffd23c'; ctx.fillRect(-r * 0.85, r * 0.0, r * 1.7, r * 0.16);
      circle(ctx, 0, r * 0.08, r * 0.12, grey ? '#eee' : '#ffffff');
    } else if (k === 'balloon') {
      var bcol = grey ? ['#bbb', '#ccc', '#aaa'] : ['#e8423c', '#f2c230', '#2f8fd8'], pos = [[-0.38, -0.45], [0.38, -0.5], [0, -0.75]];
      ctx.strokeStyle = grey ? '#999' : '#6a6a6a'; ctx.lineWidth = Math.max(0.6, r * 0.04);
      ctx.beginPath(); for (i = 0; i < 3; i++) { ctx.moveTo(pos[i][0] * r, pos[i][1] * r + r * 0.3); ctx.lineTo(0, r * 0.95); } ctx.stroke();
      for (i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.ellipse(pos[i][0] * r, pos[i][1] * r, r * 0.28, r * 0.34, 0, 0, U.TAU); ctx.fillStyle = bcol[i]; ctx.fill();
        ctx.save(); ctx.globalAlpha *= 0.4; circle(ctx, pos[i][0] * r - r * 0.09, pos[i][1] * r - r * 0.12, r * 0.08, '#fff'); ctx.restore();
      }
    } else if (k === 'cap') {
      var cc = grey ? '#aaa' : (o.col || '#e8423c');
      ctx.beginPath(); ctx.arc(0, r * 0.15, r * 0.7, Math.PI, 0); ctx.closePath(); ctx.fillStyle = cc; ctx.fill();
      ctx.fillRect(0, r * 0.05, r * 1.15, r * 0.22);
      circle(ctx, 0, -r * 0.55, r * 0.12, '#ffffff');
    }
    if (o.strap) {
      ctx.fillStyle = '#3a3a40'; ctx.fillRect(-r * 0.95, -r * 0.05, r * 1.9, r * 0.26);
      ctx.fillStyle = '#d8d8d8'; ctx.fillRect(-r * 0.12, -r * 0.08, r * 0.24, r * 0.32);
    }
    ctx.restore();
  };

  /* 車両の上の荷物（cars.js から呼ぶ。P は車両の中の座標 → 画面） */
  I.drawOnCar = function (ctx, tr, ci, P, k) {
    for (var i = 0; i < tr.cargo.length; i++) {
      var it = tr.cargo[i];
      if (it.car !== ci || it.state !== 'car') continue;
      var lift = it.k === 'balloon' ? 1.3 : 0.4, q = P(-0.82, 0, 1.0 + lift);
      var wob = it.wob > 0 ? Math.sin(JC.game.t * 40 + i) * 0.35 * it.wob : 0;
      var size = SIZE[it.k] * 1.5 * k * (1 + 0.15 * Math.sin(it.wig * 20) * it.wig);
      if (it.k === 'balloon') {
        var base = P(-0.82, 0, 1.0); ctx.strokeStyle = '#6a6a6a'; ctx.lineWidth = Math.max(0.5, 0.02 * k);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(q.x, q.y + size * 0.45); ctx.stroke();
      }
      I.drawIcon(ctx, it.k, q.x, q.y, size, { ang: wob, strap: it.strap });
    }
  };

  /* 3D の中の物（落ちている・落ちていく・空に浮かぶ） */
  I.push = function (D) {
    var i;
    for (i = 0; i < I.list.length; i++) {
      var it = I.list[i]; if (!isLost(it)) continue;
      cam.proj(it.p[0], it.p[1], it.p[2], pa); if (pa.d < 0.6) continue;
      D.push(pa.d, 'item', it, null, null);
    }
    for (i = 0; i < I.caps.length; i++) { var c = I.caps[i]; cam.proj(c.p[0], c.p[1], c.p[2], pa); if (pa.d < 0.6) continue; D.push(pa.d, 'cap', c, null, null); }
  };
  JC.draw.kinds.item = function (ctx, it) {
    var p = cam.proj(it.p[0], it.p[1], it.p[2], pa), k = cam.f / p.d, size = SIZE[it.k] * k, t = JC.game.t;
    if (it.state === 'ground') {
      /* 影と、「ここだよ」のきらきら */
      ctx.fillStyle = 'rgba(28,48,18,0.25)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + size * 0.45, size * 0.5, size * 0.12, 0, 0, U.TAU); ctx.fill();
      var u = (t * 0.6 + it.ph) % 1, rr = Math.max(size * 0.8, 16);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr * (0.8 + u * 0.7), 0, U.TAU); ctx.stroke();
      if (size < 10) { size = 10; }
    }
    if (it.state === 'float') {
      ctx.strokeStyle = 'rgba(90,90,90,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y + size * 0.45); ctx.quadraticCurveTo(p.x + 4 * Math.sin(t * 2 + it.ph), p.y + size * 0.9, p.x, p.y + size * 1.4); ctx.stroke();
      if (size < 14) size = 14;
    }
    I.drawIcon(ctx, it.k, p.x, p.y, size, { ang: it.ang });
  };
  JC.draw.kinds.cap = function (ctx, c) {
    var p = cam.proj(c.p[0], c.p[1], c.p[2], pa), k = cam.f / p.d, size = Math.max(SIZE.cap * k, c.state === 'ground' ? 9 : 4);
    if (c.state === 'ground') {
      var u = (JC.game.t * 0.6 + c.ph) % 1;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(14, size) * (0.9 + u * 0.7), 0, U.TAU); ctx.stroke();
    }
    ctx.save(); if (c.state === 'back') ctx.globalAlpha = U.sat(1 - (c.t - 0.5) / 0.4);
    I.drawIcon(ctx, 'cap', p.x, p.y, size, { ang: c.ang, col: c.col });
    ctx.restore();
  };

  /* 飛んでいく荷物（画面の上で、かご ↔ 列車） */
  I.drawOverlay = function (ctx) {
    var L = JC.ui.L;
    for (var i = 0; i < I.list.length; i++) {
      var it = I.list[i], p, x, y, f, sc = L.slots[i];
      if (it.state === 'flyIn') {
        p = carScreen(it, pa); f = U.smooth(it.t / 0.7);
        x = U.lerp(it.sx, p.x, f); y = U.lerp(it.sy, p.y, f) - Math.sin(f * Math.PI) * 120 * L.s;
        I.drawIcon(ctx, it.k, x, y, U.lerp(sc.r * 1.5, Math.max(14, SIZE[it.k] * cam.f / Math.max(1, p.d)), f), { ang: f * 6 });
      } else if (it.state === 'flyOut') {
        f = U.smooth(it.t / 0.75);
        x = U.lerp(it.sx, sc.x, f); y = U.lerp(it.sy, sc.y, f) - Math.sin(f * Math.PI) * 140 * L.s;
        I.drawIcon(ctx, it.k, x, y, U.lerp(30, sc.r * 1.5, f), { ang: (1 - f) * 8 });
      }
    }
  };

  /* かごの中の段（ui.js から呼ぶ） */
  I.drawSlots = function (ctx, L, t) {
    for (var i = 0; i < 5; i++) {
      var S = L.slots[i];
      if (i === 4) {
        var nc = I.capsLost();
        if (!nc) continue;
        dotted(ctx, S, t);
        I.drawIcon(ctx, 'cap', S.x, S.y, S.r * 1.3, { col: '#e8423c', grey: true });
        for (var d = 0; d < Math.min(5, nc); d++) circle(ctx, S.x - S.r * 0.5 + d * S.r * 0.25, S.y + S.r * 0.8, S.r * 0.08, '#ffffff');
        continue;
      }
      var it = I.list[i], wig = it.wig > 0 ? Math.sin(it.wig * 30) * 0.25 : 0;
      ctx.fillStyle = 'rgba(255,245,225,0.5)'; ctx.beginPath(); ctx.arc(S.x, S.y, S.r, 0, U.TAU); ctx.fill();
      if (it.state === 'shelf') I.drawIcon(ctx, it.k, S.x, S.y, S.r * 1.55, { ang: wig });
      else if (it.state === 'car') {
        ctx.save(); ctx.globalAlpha = 0.5; I.drawIcon(ctx, it.k, S.x, S.y, S.r * 1.35, { ang: wig, strap: it.strap }); ctx.restore();
        /* 列車に乗っているしるし */
        var bx = S.x + S.r * 0.6, by = S.y + S.r * 0.6;
        circle(ctx, bx, by, S.r * 0.33, it.tr.pal.body);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, S.r * 0.08); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(bx - S.r * 0.15, by); ctx.lineTo(bx - S.r * 0.03, by + S.r * 0.13); ctx.lineTo(bx + S.r * 0.17, by - S.r * 0.12); ctx.stroke();
      } else if (isLost(it)) {
        dotted(ctx, S, t);
        I.drawIcon(ctx, it.k, S.x, S.y, S.r * 1.35, { grey: true, ang: wig });
      }
    }
  };
  function dotted(ctx, S, t) {
    ctx.save(); ctx.setLineDash([5, 5]); ctx.lineDashOffset = -t * 12; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(S.x, S.y, S.r * (1.02 + 0.05 * Math.sin(t * 4)), 0, U.TAU); ctx.stroke(); ctx.restore();
  }
})(window);
