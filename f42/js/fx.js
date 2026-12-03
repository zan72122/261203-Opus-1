/* ジェットコースター — ちょっとした演出（やわらかい煙・きらきら・ぽよん・紙ふぶき・にじ・小鳥・押したときの風）
   と、巻き上げのてっぺんにあるモーター小屋（熱くなりすぎると止まって、ぷすっと白い煙。コンコンたたくと直る）。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam, TR = JC.track, TN = JC.trainCfg, D = JC.draw;
  var X = JC.fx = { parts: [], flock: [], whooshes: [], rainbow: 0, rainbowT: 0 };
  var pa = { x: 0, y: 0, d: 0 }, pb = { x: 0, y: 0, d: 0 };
  var F = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] };
  var MAXP = 260;

  function add(p) { if (X.parts.length < MAXP) X.parts.push(p); }
  function trainPos(tr, ci, up) { var o = TR.at(tr.carS(ci), F); return [o.p[0] + o.u[0] * up, o.p[1] + o.u[1] * up, o.p[2] + o.u[2] * up]; }

  /* やわらかい白い煙（こわくない色） */
  X.puff = function (p, size, tr) {
    if (!p && tr) p = trainPos(tr, 0, 0.2);
    if (!p) return;
    var n = Math.round(6 + 8 * size);
    for (var i = 0; i < n; i++) add({ k: 'puff', p: [p[0] + (Math.random() - 0.5) * size, p[1] + 1 + Math.random() * 0.5, p[2] + (Math.random() - 0.5) * size], v: [(Math.random() - 0.5) * 1.2, 1.2 + Math.random() * 1.4, (Math.random() - 0.5) * 1.2], r: 0.4 + 0.5 * size * Math.random() + 0.3, t: 0, life: 1.6 + Math.random() * 1.4 });
  };
  X.sparkle = function (p, size) {
    for (var i = 0; i < 12; i++) { var a = Math.random() * U.TAU, b = Math.random() * 2 - 1; add({ k: 'twinkle', p: [p[0], p[1] + 0.6, p[2]], v: [Math.cos(a) * 2.5 * size, 1.5 + b * 1.5, Math.sin(a) * 2.5 * size], r: 0.25 * size + 0.1, t: 0, life: 0.9 + Math.random() * 0.4 }); }
  };
  X.spark = function (p) {
    for (var i = 0; i < 7; i++) { var a = Math.random() * U.TAU; add({ k: 'spark', p: [p[0] + 1.6, p[1] + 1, p[2] - 1.2], v: [Math.cos(a) * 3, 2 + Math.random() * 2, Math.sin(a) * 3], r: 0.12, t: 0, life: 0.45 }); }
  };
  X.pop = function (p, size) {
    add({ k: 'ring', p: [p[0], p[1] + 1.2, p[2]], v: [0, 0, 0], r: 1.2 * size, t: 0, life: 0.6 });
    for (var i = 0; i < 6; i++) { var a = i / 6 * U.TAU; add({ k: 'twinkle', p: [p[0], p[1] + 1.4, p[2]], v: [Math.cos(a) * 2.2, Math.sin(a) * 2.2 + 1, (Math.random() - 0.5) * 2], r: 0.3, t: 0, life: 0.7 }); }
  };
  X.confetti = function (tr) {
    var p = trainPos(tr, 2, 1.5), cols = ['#e8423c', '#f2c230', '#2f8fd8', '#45b86a', '#f08fb8', '#8a5ad8', '#ffffff', '#ff8a3c'];
    for (var i = 0; i < 90; i++) {
      var a = Math.random() * U.TAU, sp = 2 + Math.random() * 5;
      add({ k: 'conf', p: [p[0] + (Math.random() - 0.5) * 8, p[1] + 2 + Math.random() * 2, p[2] + (Math.random() - 0.5) * 3], v: [Math.cos(a) * sp, 5 + Math.random() * 6, Math.sin(a) * sp * 0.6], r: 0.16, t: Math.random() * -0.6, life: 4.5, col: cols[i % cols.length], ph: Math.random() * 6 });
    }
  };
  X.rainbow = function () { X.rainbowT = 9; };
  X.whoosh = function (tr, dir) { X.whooshes.push({ tr: tr, dir: dir, t: 0 }); if (X.whooshes.length > 6) X.whooshes.shift(); };
  /* 小鳥のむれ：止まって景色を見ている前を横切る */
  X.birds = function (p) {
    var G = JC.game, base = [cam.x, cam.y, cam.z];
    for (var i = 0; i < 6; i++) {
      var side = i % 2 ? 1 : -1, d = 16 + i * 5;
      X.flock.push({ p: [p[0] + 30 + i * 3, p[1] + 2 + Math.random() * 6, p[2] + d], v: [-5 - Math.random() * 2, 0.3 * side, -1.2], t: 0, ph: Math.random() * 6, life: 16 });
    }
  };

  X.update = function (dt) {
    var i, P;
    for (i = X.parts.length - 1; i >= 0; i--) {
      P = X.parts[i]; P.t += dt;
      if (P.t > P.life) { X.parts.splice(i, 1); continue; }
      if (P.t < 0) continue;
      if (P.k === 'puff') { P.v[1] *= Math.exp(-0.6 * dt); P.r += dt * 0.7; }
      else if (P.k === 'conf') { P.v[1] -= 6 * dt; P.v[1] = Math.max(P.v[1], -1.8); P.v[0] *= Math.exp(-1.5 * dt); P.v[2] *= Math.exp(-1.5 * dt); P.v[0] += Math.sin(P.t * 4 + P.ph) * 2 * dt; if (P.p[1] < 0.05) { P.p[1] = 0.05; P.v = [0, 0, 0]; } }
      else if (P.k === 'twinkle' || P.k === 'spark') { P.v[1] -= 4 * dt; }
      P.p[0] += P.v[0] * dt; P.p[1] += P.v[1] * dt; P.p[2] += P.v[2] * dt;
    }
    for (i = X.flock.length - 1; i >= 0; i--) {
      P = X.flock[i]; P.t += dt;
      if (P.t > P.life) { X.flock.splice(i, 1); continue; }
      P.p[0] += P.v[0] * dt; P.p[1] += (P.v[1] + Math.sin(P.t * 1.5 + P.ph) * 0.4) * dt; P.p[2] += P.v[2] * dt;
    }
    for (i = X.whooshes.length - 1; i >= 0; i--) { X.whooshes[i].t += dt; if (X.whooshes[i].t > 0.7) X.whooshes.splice(i, 1); }
    X.rainbowT = Math.max(0, X.rainbowT - dt);
    /* モーター：熱いと湯気、止まっている間は白い煙がぽわぽわ */
    var m = JC.game.motor;
    X.steamT = (X.steamT || 0) - dt;
    if (X.steamT <= 0) {
      if (m.broken) { X.puff([m.p[0] + 1.0, m.p[1] + 1.6, m.p[2]], 0.35); X.steamT = 0.45; }
      else if (m.heat > 0.55) { X.puff([m.p[0] + 1.0, m.p[1] + 1.4, m.p[2]], 0.12); X.steamT = 0.9 - 0.6 * m.heat; }
      else X.steamT = 0.3;
    }
  };

  /* ---------- 空：にじ ---------- */
  X.drawSky = function (ctx) {
    var a = U.sat(X.rainbowT / 1.5) * U.sat((9 - X.rainbowT) / 1.5);
    if (a < 0.01) return;
    cam.projDir(Math.sin(0.25), 0, Math.cos(0.25), pa);
    if (pa.d <= 0.05) return;
    var R = cam.f * 0.55, cols = ['#ff6a6a', '#ffb05a', '#ffe66a', '#7ad87a', '#6ab0ff', '#a88ae8'];
    ctx.save(); ctx.globalAlpha = 0.38 * a;
    ctx.lineWidth = R * 0.035;
    for (var i = 0; i < cols.length; i++) { ctx.strokeStyle = cols[i]; ctx.beginPath(); ctx.arc(pa.x, pa.y + R * 0.15, R * (1 - i * 0.034), Math.PI, 0); ctx.stroke(); }
    ctx.restore();
  };

  /* ---------- モーター小屋（線路のとなり。奥行きで並べて描く） ---------- */
  X.push = function (D) {
    var m = JC.game.motor;
    cam.proj(m.p[0], m.p[1], m.p[2], pa);
    if (pa.d > 2 && pa.x > -200 && pa.x < cam.W + 200) D.push(pa.d - 0.5, 'motor', m, null, null);
    cam.proj(m.p[0], m.p[1] * 0.5, m.p[2], pa);
    if (pa.d > 2) D.push(pa.d, 'motorPole', m, null, null);
  };
  var corners = [];
  D.kinds.motorPole = function (ctx, m) {
    var top = cam.proj(m.p[0] + 0.3, m.p[1] - 0.2, m.p[2] + 0.2, { x: 0, y: 0, d: 0 }), bot = cam.proj(m.p[0] + 0.3, 0, m.p[2] + 0.2, { x: 0, y: 0, d: 0 });
    var w = Math.max(0.8, 0.5 * cam.f / ((top.d + bot.d) / 2)), fp = D.fogT(top.d);
    ctx.lineCap = 'butt'; ctx.strokeStyle = JC.scene.shade('#c9ced2', 1, fp); ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bot.x, bot.y); ctx.stroke();
  };
  D.kinds.motor = function (ctx, m) {
    var G = JC.game, t = G.t, SC = JC.scene;
    var tilt = m.broken ? 0.05 : 0, sh = m.shake > 0 ? Math.sin(t * 50) * 0.08 * m.shake : 0;
    var x0 = m.p[0] - 1.6, x1 = m.p[0] + 1.6, y0 = m.p[1] - 0.2, y1 = m.p[1] + 1.8, z0 = m.p[2] - 1.1, z1 = m.p[2] + 1.1;
    x0 += sh; x1 += sh;
    var dfog = cam.proj(m.p[0], m.p[1], m.p[2], pa).d, fogT = D.fogT(dfog);
    var hot = U.sat((m.heat - 0.3) / 0.7), front = U.css(U.mix3(U.hex('#7f93a8'), U.hex('#f0a070'), hot * 0.7));
    function P(x, y, z) { return [x, y + (x - m.p[0]) * tilt, z]; }
    var faces = [
      { pts: [P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0)], n: [0, 1, 0], col: '#5a6a7a' },
      { pts: [P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0)], n: [0, 0, -1], col: null },
      { pts: [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], n: [-1, 0, 0], col: '#6a7e92' },
      { pts: [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], n: [1, 0, 0], col: '#6a7e92' }
    ];
    for (var i = 0; i < faces.length; i++) {
      var f = faces[i], c = f.pts[0];
      if ((cam.x - c[0]) * f.n[0] + (cam.y - c[1]) * f.n[1] + (cam.z - c[2]) * f.n[2] <= 0) continue;
      SC.polyWorld(ctx, f.pts, f.col ? SC.shade(f.col, 1, fogT) : front);
    }
    /* 歯車（チェーンが動くと回る） */
    var gc = P(m.p[0] - 0.4, m.p[1] + 0.8, z0 - 0.05);
    cam.proj(gc[0], gc[1], gc[2], pb);
    var R = 0.65 * cam.f / pb.d;
    if (R > 2) {
      var ang = D.chainPhase * 1.4;
      ctx.fillStyle = SC.shade('#ffd23c', 1, fogT); ctx.beginPath();
      for (i = 0; i < 16; i++) { var a = ang + i / 16 * U.TAU, rr = i % 2 ? R : R * 0.78; if (i) ctx.lineTo(pb.x + Math.cos(a) * rr, pb.y + Math.sin(a) * rr); else ctx.moveTo(pb.x + Math.cos(a) * rr, pb.y + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = SC.shade('#8a6a1a', 1, fogT); ctx.beginPath(); ctx.arc(pb.x, pb.y, R * 0.25, 0, U.TAU); ctx.fill();
    }
    /* 熱さのランプ（3つ） */
    for (i = 0; i < 3; i++) {
      var lp = P(m.p[0] + 0.55 + i * 0.32, m.p[1] + 1.25, z0 - 0.05); cam.proj(lp[0], lp[1], lp[2], pb);
      var on = m.broken ? (Math.sin(t * 6) > 0) : m.heat > (i + 0.5) / 3.5;
      ctx.fillStyle = on ? (i === 2 ? '#ff7a5a' : '#ffd23c') : '#3a4450';
      ctx.beginPath(); ctx.arc(pb.x, pb.y, Math.max(1, 0.11 * cam.f / pb.d), 0, U.TAU); ctx.fill();
    }
    /* えんとつ */
    var ch = P(m.p[0] + 1.0, y1, m.p[2]), ct = P(m.p[0] + 1.0, y1 + 0.6, m.p[2]);
    cam.proj(ch[0], ch[1], ch[2], pa); cam.proj(ct[0], ct[1], ct[2], pb);
    ctx.strokeStyle = SC.shade('#4a5560', 1, fogT); ctx.lineWidth = Math.max(1, 0.35 * cam.f / pa.d); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  };

  /* ---------- 前に重ねて描く物 ---------- */
  X.drawOverlay = function (ctx) {
    var i, P, G = JC.game, t = G.t;
    /* 押したときの風（列車のうしろに白い線） */
    for (i = 0; i < X.whooshes.length; i++) {
      var w = X.whooshes[i], tr = w.tr, a = 1 - w.t / 0.7, base = w.dir > 0 ? tr.tailS() : TR.wrap(tr.s + 1.5);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.75 * a).toFixed(3) + ')'; ctx.lineCap = 'round';
      for (var k = 0; k < 3; k++) {
        var o = TR.at(TR.wrap(base - w.dir * (1 + w.t * 6)), F), off = (k - 1) * 0.55;
        var p0 = U.comb(o.p, 0, o.t, off, o.s, 0.9 + k * 0.25, o.u), p1 = U.comb(o.p, -w.dir * (2.5 + k * 0.8), o.t, off, o.s, 0.9 + k * 0.25, o.u);
        cam.proj(p0[0], p0[1], p0[2], pa); cam.proj(p1[0], p1[1], p1[2], pb);
        if (pa.d < 1 || pb.d < 1) continue;
        ctx.lineWidth = Math.max(1.5, 0.12 * cam.f / pa.d); ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      }
    }
    for (i = 0; i < X.parts.length; i++) {
      P = X.parts[i]; if (P.t < 0) continue;
      cam.proj(P.p[0], P.p[1], P.p[2], pa); if (pa.d < 0.8) continue;
      var r = P.r * cam.f / pa.d, life = P.t / P.life;
      if (pa.x < -r - 20 || pa.x > cam.W + r + 20 || pa.y < -r - 20 || pa.y > cam.H + r + 20) continue;
      if (P.k === 'puff') {
        ctx.fillStyle = 'rgba(245,245,240,' + (0.55 * (1 - life) * U.sat(P.t * 4)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(pa.x, pa.y, Math.max(1.5, r), 0, U.TAU); ctx.fill();
      } else if (P.k === 'twinkle' || P.k === 'spark') {
        var rs = Math.max(3, r) * (1 - life * 0.6);
        JC.ui.star(ctx, pa.x, pa.y, rs, P.k === 'spark' ? 'rgba(255,230,120,' + (1 - life).toFixed(3) + ')' : 'rgba(255,250,190,' + (1 - life).toFixed(3) + ')');
      } else if (P.k === 'ring') {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * (1 - life)).toFixed(3) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(pa.x, pa.y, Math.max(6, r * (0.5 + life)), 0, U.TAU); ctx.stroke();
      } else if (P.k === 'conf') {
        var s = Math.max(2, r * 1.4), ang = P.t * 7 + P.ph;
        ctx.save(); ctx.translate(pa.x, pa.y); ctx.rotate(ang); ctx.scale(1, Math.abs(Math.cos(P.t * 5 + P.ph)) + 0.15);
        ctx.globalAlpha = U.sat((P.life - P.t) / 0.8); ctx.fillStyle = P.col; ctx.fillRect(-s, -s * 0.6, s * 2, s * 1.2); ctx.restore();
      }
    }
    /* 小鳥 */
    ctx.strokeStyle = '#3a3f4a'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (i = 0; i < X.flock.length; i++) {
      P = X.flock[i]; cam.proj(P.p[0], P.p[1], P.p[2], pa); if (pa.d < 1) continue;
      var bs = Math.max(4, 0.5 * cam.f / pa.d), fl = Math.sin(P.t * 10 + P.ph) * 0.6;
      ctx.lineWidth = Math.max(1.2, bs * 0.16);
      ctx.beginPath(); ctx.moveTo(pa.x - bs, pa.y - bs * fl * 0.6); ctx.quadraticCurveTo(pa.x - bs * 0.4, pa.y - bs * (0.3 + fl * 0.3), pa.x, pa.y);
      ctx.quadraticCurveTo(pa.x + bs * 0.4, pa.y - bs * (0.3 + fl * 0.3), pa.x + bs, pa.y - bs * fl * 0.6); ctx.stroke();
    }
    /* モーターが止まっている：「ここをたたいて」の輪と、スパナ */
    var m = G.motor;
    if (m.broken) {
      var sp = G.motorScreen();
      if (sp.d > 1) {
        var u = (t * 0.8) % 1, R = Math.max(40, 3 * cam.f / sp.d);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, R * (0.8 + 0.6 * u), 0, U.TAU); ctx.stroke();
        var sw = m.knockT > 0 ? Math.sin((0.35 - m.knockT) / 0.35 * Math.PI) : 0.2 * Math.sin(t * 3);
        ctx.save(); ctx.translate(sp.x + R * 0.9, sp.y - R * 0.6); ctx.rotate(-0.6 + sw * 0.9);
        JC.ui.wrench(ctx, 0, 14, 26, '#e4e8ec');
        ctx.restore();
        /* なおった数（4つで直る） */
        for (i = 0; i < 4; i++) { ctx.fillStyle = i < m.fix ? '#ffd23c' : 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(sp.x - 24 + i * 16, sp.y + R * 0.9 + 10, 5, 0, U.TAU); ctx.fill(); }
      }
    }
  };
})(window);
