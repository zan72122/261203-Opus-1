/* 大型フェリーの出港 — 港にいるほかの船（タグボート・漁船・ヨット・遠くの貨物船）
   さわると汽笛で返事。フェリーが何度も汽笛を鳴らすと、みんなで一斉に返事（合唱）。
   さらに鳴らし続けると、船たちが歌を吹く。大成功の出港ではタグボートが放水で見送る */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, cam = FE.cam, SH = FE.ship, DEG = U.DEG;
  var BO = FE.boats = { list: [] };

  var DEF = [
    { kind: 'tug', x: -46, z: 150, psi: 80 * DEG, L: 26, pm: 1.55, pan: -0.6 },
    { kind: 'fish', x: 40, z: 100, psi: -95 * DEG, L: 16, pm: 2.3, pan: 0.6 },
    { kind: 'yacht', x: -150, z: 330, psi: 100 * DEG, L: 11, pm: 0, pan: -0.8 },
    { kind: 'cargo', x: -640, z: 330, psi: -100 * DEG, L: 120, pm: 0.62, pan: -0.9 }
  ];
  BO.init = function () { BO.reset(); };
  BO.reset = function () {
    BO.list.length = 0;
    for (var i = 0; i < DEF.length; i++) {
      var d = DEF[i];
      BO.list.push({ d: d, kind: d.kind, x: d.x, z: d.z, psi: d.psi, L: d.L, ph: i * 1.7, bob: 0, q: [], esc: false, sal: false, v: 0, puffT: 0 });
    }
    BO.escorting = false;
  };
  /* 汽笛（ヨットは鐘） */
  function sound(b, pm, len, vol) {
    var dd = Math.hypot(b.x - cam.ex, b.z - cam.ez);
    if (b.kind === 'yacht') { FE.audio.bell(pm ? 523 * pm / 1.5 : 1320, 0.07, 0, b.d.pan); FE.audio.bell(pm ? 523 * pm / 1.5 * 1.5 : 1760, 0.05, 0.18, b.d.pan); }
    else FE.audio.boatHorn(pm || b.d.pm, len || (b.kind === 'cargo' ? 1.4 : 0.7), (vol || 0.45) * (dd > 500 ? 0.8 : 1), b.d.pan);
    b.bob = 1;
    var T = {};
    top(b, T);
    for (var i = 0; i < 4; i++) FE.fx.puff(T.x, T.y, T.z, b.kind === 'cargo' ? 2.5 : 0.8);
  }
  function top(b, o) {
    var fx = Math.sin(b.psi), fz = Math.cos(b.psi);
    var u = b.kind === 'tug' ? -4 : b.kind === 'fish' ? 1 : b.kind === 'cargo' ? -50 : 0, v = b.kind === 'tug' ? 8.6 : b.kind === 'fish' ? 5 : b.kind === 'cargo' ? 30 : 6;
    o.x = b.x + fx * u; o.y = v; o.z = b.z + fz * u; return o;
  }
  BO.toot = function (b) { sound(b); FE.game.log('boat-' + b.kind); };
  /* 合唱：順に返事 → みんなで */
  BO.chorus = function (soft) {
    for (var i = 0; i < BO.list.length; i++) {
      var b = BO.list[i];
      b.q.push({ t: 0.35 + i * 0.42, pm: 0, len: 0.6, vol: soft ? 0.3 : 0.45 });
      b.q.push({ t: 2.4 + i * 0.05, pm: 0, len: 1.2, vol: soft ? 0.25 : 0.4 });
    }
  };
  /* 歌：ド・レ・ミ・ソ・ミ・ソ・ド（船の汽笛の高さで） */
  BO.song = function () {
    var notes = [1.0, 1.122, 1.26, 1.498, 1.26, 1.498, 2.0], who = [0, 1, 0, 3, 1, 2, 0];
    for (var i = 0; i < notes.length; i++) {
      var b = BO.list[who[i]];
      b.q.push({ t: 1.2 + i * 0.45, pm: b.kind === 'cargo' ? notes[i] * 0.62 : b.kind === 'yacht' ? notes[i] * 1.5 : notes[i] * 1.55, len: i === notes.length - 1 ? 1.2 : 0.32, vol: 0.4 });
    }
    for (i = 0; i < BO.list.length; i++) BO.list[i].q.push({ t: 1.2 + notes.length * 0.45 + 0.3, pm: [1.55, 1.95, 2.25, 0.62][i], len: 1.4, vol: 0.32 });
  };
  /* タグボートの見送り（大成功のとき） */
  BO.escort = function (salute) { var b = BO.list[0]; b.esc = true; b.sal = salute; BO.escorting = true; };

  var T = {};
  BO.update = function (dt) {
    var G = FE.game;
    for (var i = 0; i < BO.list.length; i++) {
      var b = BO.list[i];
      b.ph += dt; b.bob = Math.max(0, b.bob - dt * 0.6);
      for (var k = b.q.length - 1; k >= 0; k--) {
        b.q[k].t -= dt;
        if (b.q[k].t <= 0) { var e = b.q[k]; b.q.splice(k, 1); sound(b, e.pm, e.len, e.vol); }
      }
      if (b.esc) {
        /* フェリーの左舷（見る人の側）を一緒に走る */
        if (G.phase === 'depart' && G.pt > 28) b.esc = false;
        var side = SH.visSide();
        SH.local(-20, side * 62, 0, T);
        var dx = T.x - b.x, dz = T.z - b.z, d = Math.hypot(dx, dz);
        var sp = Math.min(14, SH.v + d * 0.25);
        b.v = U.damp(b.v, sp, 1.2, dt);
        if (d > 1) { b.x += dx / d * Math.min(d, b.v * dt); b.z += dz / d * Math.min(d, b.v * dt); }
        b.psi = b.psi + U.adiff(d > 15 ? Math.atan2(dx, dz) : SH.psi, b.psi) * (1 - Math.exp(-dt * 1.2));
        if (b.sal) {
          top(b, T);
          FE.fx.salute(T.x, T.y + 1.5, T.z, Math.cos(b.psi) * side, -Math.sin(b.psi) * side, dt);
          FE.fx.salute(T.x, T.y + 1.5, T.z, -Math.cos(b.psi) * side * 0.3, Math.sin(b.psi) * side * 0.3, dt);
        }
        if (Math.random() < dt * 3) FE.wake.boil(b.x - Math.sin(b.psi) * 12, b.z - Math.cos(b.psi) * 12, 4, 3, 0.8);
      } else if (b.v > 0.1) {
        b.v = U.damp(b.v, 0, 0.3, dt);
        b.x += Math.sin(b.psi) * b.v * dt; b.z += Math.cos(b.psi) * b.v * dt;
      }
    }
  };

  /* ---------- 描く：横から見た形を、船の向きの縦の面に ---------- */
  var FRB = {}, P = {}, Q = {};
  function pt(b, u, v, o) {
    var bob = Math.sin(b.ph * 1.3) * (0.15 + b.bob * 0.6), pit = Math.sin(b.ph * 0.9) * (0.012 + b.bob * 0.05) * (b.kind === 'cargo' ? 0.1 : 1);
    var fx = Math.sin(b.psi), fz = Math.cos(b.psi);
    return cam.proj(b.x + fx * u, v + bob + u * pit, b.z + fz * u, o);
  }
  function poly(ctx, b, pts) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i += 2) { pt(b, pts[i], pts[i + 1], P); if (i) ctx.lineTo(P.x, P.y); else ctx.moveTo(P.x, P.y); }
    ctx.closePath();
  }
  var C = [0, 0, 0], GL = [0, 0, 0];
  function col(c, b) {
    var n = -Math.cos(b.psi), m = Math.sin(b.psi);
    if ((cam.ex - b.x) * n + (cam.ez - b.z) * m < 0) { n = -n; m = -m; }
    FE.shade(c, n, 0.2, m, C);
    var hz = FE.harbor.hazeAmt(Math.hypot(b.x - cam.ex, b.z - cam.ez));
    if (hz > 0) U.mix(C, FE.land.hazeCol([0, 0, 0]), hz, C);
    return U.rgb(C);
  }
  function glass(b) { FE.sky.colAt(10, GL); U.mix(GL, [30, 46, 66], 0.55, GL); var n = SH.lightsOn; if (n > 0) U.mix(GL, [255, 214, 150], n * 0.7, GL); return U.rgb(GL); }
  function drawBoat(ctx, b) {
    pt(b, 0, 0, Q); if (Q.z < 3) return;
    var s = Q.s, h = b.L / 2;
    if (b.L * s < 3) return;
    ctx.lineJoin = 'round';
    switch (b.kind) {
      case 'tug':
        ctx.fillStyle = col([40, 40, 46], b); poly(ctx, b, [-h, -0.6, h - 1, -0.6, h + 0.6, 2.9, -h + 0.3, 2.5]); ctx.fill();
        ctx.fillStyle = col([190, 44, 40], b); poly(ctx, b, [-h + 0.2, 0.6, h - 0.4, 0.6, h + 0.3, 2.3, -h + 0.3, 2.0]); ctx.fill();
        ctx.fillStyle = col([30, 30, 34], b); poly(ctx, b, [-h + 0.2, 2.0, h + 0.3, 2.3, h + 0.6, 2.9, -h + 0.3, 2.6]); ctx.fill();
        ctx.fillStyle = col([240, 240, 236], b); poly(ctx, b, [-7, 2.6, 5, 2.8, 5, 5.4, -7, 5.4]); ctx.fill();
        poly(ctx, b, [-2, 5.4, 4, 5.4, 4.6, 7.6, -2, 7.6]); ctx.fill();
        ctx.fillStyle = glass(b); poly(ctx, b, [-1.4, 6.0, 4.1, 6.0, 4.4, 7.1, -1.4, 7.1]); ctx.fill();
        ctx.fillStyle = col([250, 200, 40], b); poly(ctx, b, [-5.4, 5.4, -3, 5.4, -3.2, 8.6, -5.2, 8.6]); ctx.fill();
        ctx.fillStyle = col([30, 30, 34], b); poly(ctx, b, [-5.2, 8.0, -3.2, 8.0, -3.2, 8.7, -5.2, 8.7]); ctx.fill();
        ctx.strokeStyle = col([60, 60, 66], b); ctx.lineWidth = Math.max(0.8, 0.25 * s);
        ctx.beginPath(); pt(b, 1.5, 7.6, P); ctx.moveTo(P.x, P.y); pt(b, 1.5, 12, P); ctx.lineTo(P.x, P.y); pt(b, 0.3, 10.8, P); ctx.moveTo(P.x, P.y); pt(b, 2.7, 10.8, P); ctx.lineTo(P.x, P.y); ctx.stroke();
        /* 放水ノズル */
        ctx.fillStyle = col([200, 50, 40], b); poly(ctx, b, [-4.6, 8.7, -3.8, 8.7, -3.6, 9.6, -4.6, 9.6]); ctx.fill();
        /* タイヤの防げん材 */
        ctx.fillStyle = '#1c1c20';
        for (var k = -3; k <= 3; k++) { pt(b, k * 3.3, 1.6, P); ctx.beginPath(); ctx.arc(P.x, P.y, Math.max(0.8, 0.55 * s), 0, U.TAU); ctx.fill(); }
        break;
      case 'fish':
        ctx.fillStyle = col([246, 246, 242], b); poly(ctx, b, [-h, -0.5, h - 1.5, -0.5, h + 0.8, 2.8, -h, 1.8]); ctx.fill();
        ctx.fillStyle = col([40, 110, 200], b); poly(ctx, b, [-h, 0.9, h - 0.4, 1.2, h + 0.1, 1.7, -h, 1.4]); ctx.fill();
        ctx.fillStyle = col([246, 246, 242], b); poly(ctx, b, [-1.2, 1.9, 3.2, 2.2, 3.2, 4.6, -1.2, 4.6]); ctx.fill();
        ctx.fillStyle = glass(b); poly(ctx, b, [-0.6, 3.4, 2.8, 3.4, 2.8, 4.2, -0.6, 4.2]); ctx.fill();
        ctx.strokeStyle = col([80, 80, 86], b); ctx.lineWidth = Math.max(0.7, 0.18 * s);
        ctx.beginPath(); pt(b, 4.5, 2.4, P); ctx.moveTo(P.x, P.y); pt(b, 4.5, 8.5, P); ctx.lineTo(P.x, P.y); pt(b, -6, 1.8, P); ctx.moveTo(P.x, P.y); pt(b, -6, 6.5, P); ctx.lineTo(P.x, P.y); ctx.stroke();
        /* 大漁旗（ゆれる） */
        var wv = Math.sin(b.ph * 4) * 0.4;
        ctx.fillStyle = col([240, 60, 60], b); poly(ctx, b, [4.5, 8.4, 4.5, 6.8, 1.8 + wv, 7.4, 1.8 - wv, 8.6]); ctx.fill();
        ctx.fillStyle = col([250, 210, 50], b); poly(ctx, b, [-6, 6.4, -6, 5.2, -8 + wv, 5.6, -8, 6.6]); ctx.fill();
        break;
      case 'yacht':
        ctx.fillStyle = col([250, 250, 250], b); poly(ctx, b, [-h, -0.3, h - 1, -0.3, h + 0.6, 1.2, -h, 1.0]); ctx.fill();
        ctx.fillStyle = col([30, 60, 120], b); poly(ctx, b, [-h, 0.6, h, 0.75, h + 0.2, 0.95, -h, 0.85]); ctx.fill();
        ctx.fillStyle = col([235, 235, 232], b); poly(ctx, b, [-2.5, 1.0, 1.5, 1.05, 1.0, 2.0, -2.5, 2.0]); ctx.fill();
        ctx.fillStyle = col([255, 255, 255], b); poly(ctx, b, [-0.4, 2.0, -0.4, 13, -4.6, 2.3]); ctx.fill();
        ctx.fillStyle = col([255, 240, 220], b); poly(ctx, b, [0.2, 3.0, 0.2, 12, 4.8, 1.3]); ctx.fill();
        ctx.strokeStyle = col([90, 90, 96], b); ctx.lineWidth = Math.max(0.6, 0.14 * s);
        ctx.beginPath(); pt(b, -0.1, 1.0, P); ctx.moveTo(P.x, P.y); pt(b, -0.1, 13.4, P); ctx.lineTo(P.x, P.y); ctx.stroke();
        break;
      case 'cargo':
        ctx.fillStyle = col([40, 70, 110], b); poly(ctx, b, [-h, -0.5, h - 5, -0.5, h + 2, 10, -h, 10]); ctx.fill();
        ctx.fillStyle = col([170, 50, 46], b); poly(ctx, b, [-h, -0.5, h - 5, -0.5, h - 4, 1.6, -h, 1.6]); ctx.fill();
        var cc = [[200, 70, 60], [60, 130, 190], [230, 180, 60], [70, 160, 110], [220, 220, 214], [200, 110, 60]];
        for (var j = 0; j < 12; j++) for (var r = 0; r < 3; r++) {
          ctx.fillStyle = col(cc[(j * 7 + r * 3) % cc.length], b);
          var u0 = -40 + j * 7.2;
          poly(ctx, b, [u0, 10 + r * 2.7, u0 + 6.8, 10 + r * 2.7, u0 + 6.8, 12.6 + r * 2.7, u0, 12.6 + r * 2.7]); ctx.fill();
        }
        ctx.fillStyle = col([240, 240, 236], b); poly(ctx, b, [-56, 10, -45, 10, -45, 26, -56, 26]); ctx.fill();
        ctx.fillStyle = glass(b); poly(ctx, b, [-56, 23.5, -45, 23.5, -45, 25, -56, 25]); ctx.fill();
        ctx.fillStyle = col([200, 60, 50], b); poly(ctx, b, [-53, 26, -48, 26, -48.5, 30, -52.5, 30]); ctx.fill();
        break;
    }
  }
  BO.draw = function (ctx, near) {
    var sd = Math.hypot(SH.x - cam.ex, SH.z - cam.ez);
    for (var i = BO.list.length - 1; i >= 0; i--) {
      var b = BO.list[i], d = Math.hypot(b.x - cam.ex, b.z - cam.ez);
      if ((d < sd) === !!near) drawBoat(ctx, b);
    }
  };
  BO.drawMirror = function (ctx) { for (var i = BO.list.length - 1; i >= 0; i--) drawBoat(ctx, BO.list[i]); };
  BO.pick = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < BO.list.length; i++) {
      var b = BO.list[i];
      pt(b, 0, b.kind === 'cargo' ? 8 : 2.5, Q); if (Q.z < 3) continue;
      var rx = Math.max(30, b.L * 0.5 * Q.s), ry = Math.max(22, (b.kind === 'cargo' ? 12 : 3.5) * Q.s);
      var dx = (Q.x - x) / rx, dy = (Q.y - y) / ry, d = dx * dx + dy * dy;
      if (d < 1 && d < bd) { bd = d; best = b; }
    }
    return best;
  };
})(window);
