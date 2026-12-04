/* からくり時計台 — 正時ではないときの、小さなできごと（イタズラの結果）。
   扉を2回たたく → だれかがのぞく（夜はナイトキャップでねむそう）／3回以上 → 犬がとび出して走りまわる
   鐘を連打 → 人形たちが慌てる：5〜7回 のぞく／8〜12回 とび出してまた戻る／13回〜 ぶつかって山になる
   真夜中に鐘を鳴らす → 星空のからくり（人形が星を持って夜空にうかぶ） */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, FX = KT.fx;
  var MN = KT.mini = {};
  var PI = Math.PI, TAU = PI * 2;
  var cur = null;
  var R = 2.4, Z0 = 0.12, BULGE = 1.0;

  function A() { return KT.audio; }
  function sfx(n, v) { if (A() && !KT.game.silent) A().sfx(n, v); }
  function award(id, x, h) { var o = KT.scr(x || 0, h === undefined ? 14 : h, 0.5); FX.found(id, o.x, o.y); }
  function D(type, x, z, psi, o) {
    var d = { id: type, type: type, x: x, z: z, psi: psi, side: x < 0 ? -1 : 1, t: KT.game.t, ph: KT.game.t * 3, spin: 0, up: 0, rot: 0 };
    if (o) for (var k in o) d[k] = o[k];
    return d;
  }
  /* 弧の上の位置：v < 0 は扉の中（左の扉から出る向き） */
  function arc(v, out) {
    if (v < 0) { var u = U.sat(1 + v / 0.12); out.x = -R; out.z = -0.7 + (Z0 + 0.7) * U.smooth(u); out.th = PI; }
    else { var th = PI * (1 - Math.min(1, v)); out.x = R * Math.cos(th); out.z = Z0 + BULGE * Math.sin(th); out.th = th; }
    return out;
  }

  MN.start = function (kind, opt) {
    cur = { k: kind, t: 0, o: opt || {}, fired: {}, dolls: [] };
    var r = Math.random;
    if (kind === 'peek') {
      var types = ['drum', 'dancer', 'flag', 'flower', 'trumpet'];
      cur.type = types[Math.floor(r() * types.length)];
      cur.dur = 5.2;
    } else if (kind === 'dog') cur.dur = 7.2;
    else if (kind === 'peekall') cur.dur = 5.6;
    else if (kind === 'rush') cur.dur = 8.6;
    else if (kind === 'pile') {
      cur.dur = 11.5;
      cur.pile = [[-0.42, 0, -0.35], [0.0, 0, 0.1], [0.42, 0, 0.3], [-0.22, 0.62, -0.5], [0.24, 0.6, 0.45], [0.0, 1.2, 0.2]];
    } else if (kind === 'starry') {
      cur.dur = 24.5;
      cur.fig = ['drum', 'dancer', 'trumpet', 'flag', 'flower', 'trumpet', 'dog'];
      cur.shoot = [];
      cur.notes = [];
      /* 星空の曲（高い鐘でアルペジオ） */
      var seq = [0, 2, 4, 5, 4, 2, 3, 5, 1, 3, 4, 5, 2, 4, 5, 3];
      for (var i = 0; i < seq.length; i++) cur.notes.push({ t: 1.2 + i * 0.42, n: seq[i] });
      for (i = 0; i < 12; i++) cur.notes.push({ t: 9.6 + i * 0.5, n: [5, 4, 3, 2, 3, 4, 5, 3, 4, 2, 1, 0][i], hi: 1 });
      for (i = 0; i < 6; i++) cur.notes.push({ t: 16.2 + i * 0.6, n: [5, 3, 4, 2, 1, 0][i] });
    }
  };
  MN.kind = function () { return cur && cur.k; };

  function once(key, at) { if (cur.t >= at && !cur.fired[key]) { cur.fired[key] = 1; return true; } return false; }

  MN.update = function (dt, st) {
    if (!cur) return false;
    cur.t += dt;
    var t = cur.t, GM = KT.game, G = KT.tower.G, i, d, q = {};
    var tr = GM.trumpDefault(st);
    st.trump.length = 2;
    tr[0].z = tr[1].z = -0.6;
    st.dolls.length = 0;
    st.beat = t * 2.4;
    switch (cur.k) {
      case 'peek': {
        st.doorC = 0.62 * U.sstep(0.2, 0.8, t) * (1 - U.sstep(4.0, 4.6, t));
        if (once('o', 0.2)) sfx('creak');
        var come = U.sstep(0.8, 1.4, t) * (1 - U.sstep(3.5, 4.0, t));
        var look = Math.sin((t - 1.2) * 2.2) * 0.75 * U.sstep(1.2, 1.6, t);
        var sleepy = cur.o.sleepy;
        d = D(cur.type, 0.18, -0.65 + 0.5 * come, look * (sleepy ? 0.4 : 1), { clip: 'c', cap: sleepy, rot: sleepy ? 0.12 * Math.sin(t * 1.8) : 0, layer: 'c' });
        if (cur.type === 'trumpet') { d.side = 1; d.raise = 0; }
        st.trump.push(d);
        if (once('b', 1.3)) { sfx(sleepy ? 'yawn' : 'boop', 'peek'); award('peek', -1.6, 15.2); }
        if (sleepy && come > 0.5 && Math.floor(t / 0.7) !== Math.floor((t - dt) / 0.7)) FX.bubble(0.35, 14.3);
        break;
      }
      case 'dog': {
        st.doorC = 0.85 * U.sstep(0.3, 1.0, t) * (1 - U.sstep(6.3, 7.0, t));
        if (once('o', 0.3)) sfx('creak');
        var x, z, psi;
        if (t < 1.6) { var u = U.sstep(1.0, 1.6, t); x = 0; z = -0.6 + 1.1 * u; psi = 0.0; }
        else if (t < 3.0) { var u2 = U.smooth((t - 1.6) / 1.4); x = -2.8 * u2; z = 0.5 - 0.2 * Math.sin(u2 * PI); psi = 1.2; }
        else if (t < 5.0) { var u3 = U.smooth((t - 3.0) / 2.0); x = -2.8 + 5.6 * u3; z = 0.3 + 0.55 * Math.sin(u3 * PI); psi = -1.2; }
        else if (t < 5.8) { var u4 = U.smooth((t - 5.0) / 0.8); x = 2.8 - 2.8 * u4; z = 0.3 + 0.2 * u4; psi = 1.2; }
        else { var u5 = U.sstep(5.8, 6.4, t); x = 0; z = 0.5 - 1.1 * u5; psi = 0; }
        d = D('dog', x, z, psi, { clip: z < 0.3 ? 'c' : null });
        st.dolls.push(d);
        if (once('a', 1.6)) { sfx('bark'); award('dog', 0, 13.5); }
        if (once('b', 3.0) || once('c', 4.1) || once('d', 5.0)) sfx('bark');
        /* びっくりしたラッパ吹きが顔を出す */
        var pk = U.sstep(2.2, 2.6, t) * (1 - U.sstep(4.6, 5.0, t));
        tr[0].z = -0.6 + 0.45 * pk; tr[0].psi = Math.sin(t * 3) * 0.6; tr[0].raise = 0;
        break;
      }
      case 'peekall': {
        var op = U.sstep(0.1, 0.45, t) * (1 - U.sstep(4.2, 5.0, t));
        st.doorC = 0.8 * op; st.doorL = 0.9 * op; st.doorR = 0.9 * op;
        if (once('o', 0.12)) { sfx('pop'); sfx('creak'); }
        var app = U.sstep(0.5, 0.8, t) * (1 - U.sstep(3.6, 4.1, t));
        var hop = Math.max(0, Math.sin(U.sat((t - 0.5) / 0.35) * PI)) * 0.25;
        for (i = 0; i < 2; i++) { tr[i].z = -0.6 + 0.55 * app; tr[i].up = hop; tr[i].psi = Math.sin(t * 2.6 + i * 2) * 0.8; tr[i].raise = 0; tr[i].sweat = true; }
        st.dolls.push(D('dancer', -2.4, -0.6 + 0.55 * app, Math.sin(t * 2.2) * 0.8, { up: hop, clip: 'l', side: -1, sweat: true }));
        st.dolls.push(D('flag', 2.4, -0.6 + 0.55 * app, Math.sin(t * 2.4 + 1) * 0.8, { up: hop, clip: 'r', side: 1, sweat: true }));
        if (once('q', 1.2)) { sfx('question'); award('peekall', 0, 14); }
        if (once('c', 4.2)) sfx('creak');
        break;
      }
      case 'rush': {
        var op2 = U.sstep(0.05, 0.3, t) * (1 - U.sstep(7.2, 7.9, t));
        st.doorC = 0.9 * op2; st.doorL = op2; st.doorR = 0.6 * op2;
        if (once('o', 0.05)) { sfx('pop'); sfx('creak'); }
        var who = ['drum', 'dancer', 'flag', 'flower', 'dog'];
        for (i = 0; i < 5; i++) {
          var tgt = 0.12 + (4 - i) * 0.11, v;
          var t0 = 0.35 + i * 0.22;
          if (t < 4.3) v = Math.min(tgt, (t - t0) * 0.42) - (t < t0 ? 0.13 : 0);
          else v = tgt - (t - 4.3 - (4 - i) * 0.12) * 0.5;
          v = Math.max(-0.13, Math.min(tgt, v));
          arc(v, q);
          var going = t < 4.3, stop = t > t0 + tgt / 0.42 && t < 4.3;
          var ps = stop ? Math.sin(t * 3 + i) * 0.5 : going ? q.th - PI / 2 : -(q.th - PI / 2) + PI * 0;
          if (!going) ps = PI / 2 - (PI - q.th) * 0.3;
          d = D(who[i], q.x, q.z, ps, { sweat: true, clip: q.z < 0.3 ? 'l' : null, side: -1 });
          if (stop) d.up = Math.abs(Math.sin(t * 9 + i)) * 0.05;
          else if (v > -0.12 && v < tgt) d.up = Math.abs(Math.sin(t * 14 + i)) * 0.09;
          st.dolls.push(d);
          if (v > 0 && Math.random() < dt * 2.5) FX.drop(q.x + 0.1, 13.9, i & 1 ? 1 : -1);
        }
        var tp = U.sstep(0.6, 1.0, t) * (1 - U.sstep(3.8, 4.3, t));
        for (i = 0; i < 2; i++) { tr[i].z = -0.6 + 0.9 * tp; tr[i].raise = U.sstep(1.0, 1.2, t) * (1 - U.sstep(1.8, 2.0, t)); tr[i].psi = (i ? -0.12 : 0.12); tr[i].sweat = true; }
        if (once('tr', 1.05)) sfx('oops-tr');
        if (once('q', 3.0)) { sfx('question'); award('rush', 0, 14); }
        if (once('r', 4.3)) sfx('scurry');
        break;
      }
      case 'pile': {
        var op3 = U.sstep(0.05, 0.3, t) * (1 - U.sstep(10.2, 11.0, t));
        st.doorC = 0.9 * op3; st.doorL = op3; st.doorR = op3;
        if (once('o', 0.05)) { sfx('pop'); sfx('creak'); }
        var grp = [['drum', -1], ['dancer', -1], ['flower', -1], ['flag', 1], ['trumpet', 1], ['dog', 1]];
        var hitT = 1.8, popT = 6.4;
        for (i = 0; i < 6; i++) {
          var sd = grp[i][1], P = cur.pile[i], x0 = sd * R, xr, zr, up = 0, rot = 0, ps2;
          if (t < hitT) {
            var uu = U.sat((t - 0.25 - (i % 3) * 0.18) / (hitT - 0.25 - (i % 3) * 0.18));
            xr = U.lerp(x0, sd * (0.5 + (i % 3) * 0.3), uu); zr = uu < 0.15 ? -0.7 + 1.2 * (uu / 0.15) : 0.5 + 0.3 * Math.sin(uu * PI);
            ps2 = -sd * 1.2; up = Math.abs(Math.sin(t * 15 + i)) * 0.08;
          } else if (t < popT) {
            var w = U.easeOutBack(U.sat((t - hitT) / 0.45), 1.8);
            xr = U.lerp(sd * (0.5 + (i % 3) * 0.3), P[0], w); zr = U.lerp(0.5, 0.7 + (P[1] > 0 ? 0.12 : 0), w); up = P[1] * w; rot = P[2] * w;
            ps2 = Math.sin(t * 1.5 + i) * 0.4;
            if (t > 3.6) rot += Math.sin(t * 2 + i) * 0.05;
          } else {
            var u6 = U.sat((t - popT - (i % 3) * 0.25) / 3.2);
            var fall = U.sat((t - popT) / 0.4);
            xr = U.lerp(P[0], x0, U.smooth(u6)); zr = u6 < 0.85 ? 0.6 : 0.6 - (u6 - 0.85) / 0.15 * 1.3;
            up = P[1] * (1 - fall) + Math.max(0, Math.sin(fall * PI)) * 0.3; rot = P[2] * (1 - fall);
            ps2 = sd * 1.1; up += Math.abs(Math.sin(t * 6 + i)) * 0.03;
          }
          d = D(grp[i][0], xr, zr, ps2, { up: up, rot: rot, clip: zr < 0.3 ? (sd < 0 ? 'l' : 'r') : null, side: sd, hatOff: t > hitT + 0.1, sweat: t < hitT });
          if (grp[i][0] === 'trumpet') { d.raise = 0; d.col = [0.14, 0.24, 0.58]; d.flag = [0.75, 0.12, 0.12]; }
          st.dolls.push(d);
        }
        if (once('bonk', hitT)) {
          sfx('bonk');
          var hc = [[0.08, 0.08, 0.1], [0.95, 0.3, 0.4], [0.2, 0.45, 0.8], [0.12, 0.3, 0.2], [0.14, 0.24, 0.58]];
          for (i = 0; i < 5; i++) FX.hat((i - 2) * 0.3, 14.6 + (i & 1) * 0.3, hc[i], i < 2 ? -1 : i > 2 ? 1 : (Math.random() < 0.5 ? -1 : 1));
          FX.dizzy(0, 15.9, 0.9, 4.2, 5);
          award('pile', 0, 14.5);
        }
        if (once('pop', popT)) sfx('pop');
        if (once('s', popT + 0.5)) sfx('scurry');
        break;
      }
      case 'starry': starry(dt, st, tr); break;
    }
    if (cur.t >= cur.dur) { cur = null; KT.scene.extraStars = 0; return false; }
    return true;
  };

  /* ---------- 星空のからくり ---------- */
  /* 星座の形（とんがり屋根の真上はよける） */
  var SKY = [[-7.2, 19.4], [-5.1, 21.5], [-2.7, 22.9], [1.45, 23.4], [3.7, 22.3], [5.6, 20.7], [7.4, 21.9]];
  function skyPos(i, n, t) {
    var L = KT.L, wide = Math.min(1, (L.W / 2 / L.k) * 0.8 / 7.4);
    var p = SKY[i % SKY.length], top = L.portrait ? 0.6 : -0.9;
    var dr = Math.sin(t * 0.8 + i * 1.3) * 0.12;
    var x = p[0] * wide; if (i === 3) x = Math.max(1.25, x);
    return { x: x + dr, h: p[1] + top * (L.portrait ? 1 - Math.abs(p[0]) / 8 : 1) + Math.cos(t * 0.9 + i) * 0.15 };
  }
  function starry(dt, st, tr) {
    var c = cur, t = c.t, G = KT.tower.G, n = c.fig.length, i;
    KT.scene.extraStars = U.sstep(0.3, 2.0, t) * (1 - U.sstep(21.5, 24, t));
    var op = U.sstep(0.6, 1.6, t) * (1 - U.sstep(22.0, 23.2, t));
    st.doorC = op; st.doorL = 0.7 * op; st.doorR = 0.7 * op;
    if (once('o', 0.1)) { sfx('twinkle'); st.glowAge = 0; }
    if (once('dc', 0.6)) sfx('creak');
    /* 曲 */
    for (i = 0; i < c.notes.length; i++) {
      var nt = c.notes[i];
      if (!nt.done && t >= nt.t) { nt.done = 1; st.bellAge[nt.n] = 0; if (A() && !KT.game.silent) A().chime(nt.n, nt.hi ? 0.9 : 0.7, 2); }
    }
    c.pos = c.pos || [];
    for (i = 0; i < n; i++) {
      var tOut = 1.6 + i * 0.75, tBack = 16.0 + (n - 1 - i) * 0.55;
      var ty = c.fig[i], p, d;
      var sky = skyPos(i, n, t);
      var u, x, z, up;
      if (t < tOut) continue;
      if (t < tOut + 0.8) { u = U.smooth((t - tOut) / 0.8); x = (i & 1 ? 0.25 : -0.25); z = -0.6 + 1.0 * u; up = 0; }
      else if (t < tBack) {
        u = U.easeInOut(U.sat((t - tOut - 0.8) / 3.2));
        x = U.lerp(i & 1 ? 0.25 : -0.25, sky.x, u); z = U.lerp(0.4, 1.2, u);
        up = U.lerp(0, sky.h - G.stage.floor, u) + Math.sin(u * PI) * 0.8;
      } else {
        u = U.easeInOut(U.sat((t - tBack) / 3.0));
        var w2 = U.sat((t - tBack - 3.0) / 0.8);
        x = U.lerp(sky.x, i & 1 ? 0.25 : -0.25, u); z = U.lerp(1.2, 0.4, u) - 1.0 * U.smooth(w2);
        up = U.lerp(sky.h - G.stage.floor, 0, u);
        if (w2 >= 1) continue;
      }
      d = D(ty, x, z, Math.sin(t * 1.2 + i) * 0.35, { up: up, star: up > 0.4, clip: z < 0.3 ? 'c' : null, cap: true, late: up > 0.3, spin: ty === 'dancer' ? t * 1.5 : 0 });
      if (ty === 'trumpet') { d.raise = 0.6 + 0.4 * Math.sin(t * 2 + i); d.side = i < 3 ? -1 : 1; d.col = i < 3 ? [0.75, 0.12, 0.12] : [0.14, 0.24, 0.58]; d.flag = i < 3 ? [0.12, 0.2, 0.55] : [0.75, 0.12, 0.12]; }
      if (c.spinT && c.spinT[i] !== undefined) { var su = (KT.game.t - c.spinT[i]) / 0.8; if (su < 1) d.rot = Math.sin(su * TAU) * 0.6; }
      st.dolls.push(d);
      c.pos[i] = { x: x, h: G.stage.floor + 0.08 + up + 1.85, z: z, on: up > 0.4 };
    }
    /* 星座の線 */
    c.lineA = U.sstep(9.2, 10.4, t) * (1 - U.sstep(15.5, 16.4, t));
    if (once('aw', 9.6)) { award('star', 0, 22); sfx('sparkle'); }
    /* 流れ星 */
    if (t > 2 && t < 21 && Math.random() < dt * (t > 9 && t < 16 ? 1.8 : 0.6)) shoot();
    for (i = c.shoot.length - 1; i >= 0; i--) { c.shoot[i].t += dt; if (c.shoot[i].t > c.shoot[i].d) c.shoot.splice(i, 1); }
  }
  function shoot(x, y) {
    var L = KT.L;
    cur.shoot.push({ x: x === undefined ? Math.random() * L.W : x, y: y === undefined ? Math.random() * L.hy * 0.5 : y, a: PI * (0.15 + Math.random() * 0.15) * (Math.random() < 0.5 ? 1 : -1) + (Math.random() < 0.5 ? 0 : PI) * 0, t: 0, d: 0.9 + Math.random() * 0.4, len: 60 + Math.random() * 80, v: 380 + Math.random() * 200, dir: Math.random() < 0.5 ? -1 : 1 });
  }

  /* さわったとき（ミニの最中） */
  MN.tap = function (h, px, py) {
    if (!cur) return;
    if (cur.k === 'starry') {
      /* 浮かんでいる人形 → くるっと回ってきらきら、空 → 流れ星 */
      var o = {}, best = -1, bd = 1e9;
      for (var i = 0; i < (cur.pos || []).length; i++) {
        var p = cur.pos[i]; if (!p || !p.on) continue;
        KT.scr(p.x, p.h - 0.6, p.z, o);
        var dd = Math.hypot(px - o.x, py - o.y);
        if (dd < Math.max(50, o.s * 1.2) && dd < bd) { bd = dd; best = i; }
      }
      if (best >= 0) {
        cur.spinT = cur.spinT || {}; cur.spinT[best] = KT.game.t;
        var q = cur.pos[best]; FX.spark(q.x, q.h, 8, 1.4);
        if (A()) A().chime(Math.floor(Math.random() * 6), 0.9, 2);
      } else {
        var b = KT.cam.unproj(px, py);
        shoot(b.x, b.y);
        if (A()) A().sfx('sparkle');
      }
    }
  };

  /* カメラ */
  MN.cam = function (zs) {
    if (!cur) return { z: 1, h: null };
    if (cur.k === 'starry') return { z: 1, h: null, r: 0.7 };
    return { z: Math.min(1.85, zs), h: 14.2, r: 1.0 };
  };

  /* 空に描く（雲より奥）：流れ星（基準の座標） */
  MN.drawSky = function (ctx) {
    if (!cur || cur.k !== 'starry') return;
    for (var i = 0; i < cur.shoot.length; i++) {
      var s = cur.shoot[i], u = s.t / s.d, a = Math.sin(u * PI);
      var dx = s.dir * Math.cos(0.45), dy = Math.sin(0.45);
      var hx = s.x + dx * s.v * s.t, hy = s.y + dy * s.v * s.t;
      var gr = ctx.createLinearGradient(hx, hy, hx - dx * s.len, hy - dy * s.len);
      gr.addColorStop(0, 'rgba(255,255,235,' + (0.95 * a).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,255,235,0)');
      ctx.strokeStyle = gr; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - dx * s.len, hy - dy * s.len); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,240,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(hx, hy, 2.2, 0, TAU); ctx.fill();
    }
  };
  /* 時計台の座標で、最後に描く：星座の線 */
  MN.drawLate = function (ctx) {
    if (!cur || cur.k !== 'starry' || !cur.pos || !(cur.lineA > 0.01)) return;
    var F = KT.figs, pts = [];
    for (var i = 0; i < cur.pos.length; i++) { var p = cur.pos[i]; if (p && p.on) { var o = F.P3(p.x, p.h, p.z); pts.push([o.x, o.y]); } }
    if (pts.length < 2) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(190,215,255,' + (0.55 * cur.lineA).toFixed(3) + ')'; ctx.lineWidth = 0.06; ctx.setLineDash([0.25, 0.18]);
    ctx.beginPath(); for (i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  };
})(window);
