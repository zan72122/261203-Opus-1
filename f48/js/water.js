/* 閘門 — 水（下の運河・閘室・上の運河）
   水面の色（近くは深い緑、遠くは空の色）・映り込み・さざ波・あわ・わき上がり・上の門からの噴き出し・もれ水・航跡・船の影 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam, D = LK.D, C = LK.colors;
  var Wt = LK.water = {};
  var tmp = {}, tmp2 = {};
  var rnd = U.rng(4242);
  var T = 0;

  /* ---------- 水面の多角形 ---------- */
  Wt.bodies = function (lv) {
    var Wc = D.Wc, Lc = D.Lc, a = D.apex, h = D.half;
    var low = [-2400, lv[0], 0, 0, lv[0], 0, a, lv[0], h, 0, lv[0], Wc, -2400, lv[0], Wc];
    var ch = lv[1] >= D.upBot ?
      [0, lv[1], 0, Lc, lv[1], 0, Lc + a, lv[1], h, Lc, lv[1], Wc, 0, lv[1], Wc, a, lv[1], h] :
      [0, lv[1], 0, Lc, lv[1], 0, Lc, lv[1], Wc, 0, lv[1], Wc, a, lv[1], h];
    var up = [Lc, lv[2], 0, 2400, lv[2], 0, 2400, lv[2], Wc, Lc, lv[2], Wc, Lc + a, lv[2], h];
    return [{ p: up, n: 5, y: lv[2], id: 2 }, { p: ch, n: ch.length / 3, y: lv[1], id: 1 }, { p: low, n: 5, y: lv[0], id: 0 }];
  };
  /* 場所 x の水位 */
  function levelAt(x, lv) { return x < D.apex * 0.5 ? lv[0] : x > D.Lc + D.apex * 0.5 ? lv[2] : lv[1]; }
  Wt.levelAt = levelAt;

  /* ---------- 絵の素（あわ・しぶき） ---------- */
  var foamSp = [], dropSp, ringSp;
  Wt.init = function () {
    var r = U.rng(77);
    for (var v = 0; v < 4; v++) {
      var c = U.mk(96, 96), x = c.getContext('2d');
      for (var k = 0; k < 26; k++) {
        var a = r() * U.TAU, d = Math.pow(r(), 0.7) * 34, rr = 6 + r() * 14;
        var cx = 48 + Math.cos(a) * d, cy = 48 + Math.sin(a) * d;
        var gr = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
      foamSp.push(c);
    }
    dropSp = U.mk(32, 32);
    var dx = dropSp.getContext('2d'), dg = dx.createRadialGradient(16, 16, 0, 16, 16, 16);
    dg.addColorStop(0, 'rgba(255,255,255,0.95)'); dg.addColorStop(0.45, 'rgba(250,252,255,0.6)'); dg.addColorStop(1, 'rgba(255,255,255,0)');
    dx.fillStyle = dg; dx.fillRect(0, 0, 32, 32);
    /* わき上がりの輪 */
    ringSp = U.mk(96, 96);
    var rx = ringSp.getContext('2d'), rg = rx.createRadialGradient(48, 48, 8, 48, 48, 48);
    rg.addColorStop(0, 'rgba(190,225,222,0.55)'); rg.addColorStop(0.55, 'rgba(210,235,232,0.35)');
    rg.addColorStop(0.8, 'rgba(255,255,255,0.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    rx.fillStyle = rg; rx.fillRect(0, 0, 96, 96);
    makeRipples();
  };

  /* ---------- さざ波（水面にちらばる短い線） ---------- */
  var rip = [];
  function makeRipples() {
    var i, x, z;
    for (i = 0; i < 260; i++) { x = 1 + rnd() * (D.Lc - 1); z = 0.6 + rnd() * (D.Wc - 1.2); rip.push([x, z, 0.8 + rnd() * 2.2, rnd() * 9, 0.6 + rnd()]); }
    for (i = 0; i < 160; i++) { x = -2 - 380 * Math.pow(rnd(), 1.5); z = 0.6 + rnd() * (D.Wc - 1.2); rip.push([x, z, 0.8 + rnd() * 2.4, rnd() * 9, 0.6 + rnd()]); }
    for (i = 0; i < 220; i++) { x = D.Lc + D.apex + 1 + 900 * Math.pow(rnd(), 1.8); z = 0.6 + rnd() * (D.Wc - 1.2); rip.push([x, z, 1 + rnd() * 3, rnd() * 9, 0.6 + rnd()]); }
  }

  /* ---------- あわ（水面に浮かぶ白いもの） ---------- */
  var foam = [];
  function addFoam(x, z, r, vx, vz, life, a, grow) {
    if (foam.length > 260) return;
    foam.push({ x: x, z: z, r: r, vx: vx, vz: vz, t: 0, life: life, a: a, grow: grow || 0.6, sp: foamSp[Math.floor(rnd() * 4)], rot: rnd() < 0.5 });
  }
  Wt.addFoam = addFoam;
  /* しぶき（飛ぶ水の粒） */
  var drops = [];
  function addDrop(x, y, z, vx, vy, vz, r, life) {
    if (drops.length > 260) return;
    drops.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, r: r, t: 0, life: life });
  }
  Wt.addDrop = addDrop;
  /* わき上がり（底から水がふき上がる） */
  var boils = [];
  /* 水をさわったときの波の輪 */
  var wrings = [];
  Wt.addRing = function (x, z) {
    for (var k = 0; k < 3; k++) wrings.push({ x: x, z: z, t: -k * 0.28 });
    if (wrings.length > 30) wrings.splice(0, wrings.length - 30);
    for (k = 0; k < 6; k++) addDrop(x, levelAt(x, Wt.lv || [0, 0, 0]) + 0.1, z, (rnd() - 0.5) * 2.5, 2 + rnd() * 2.5, (rnd() - 0.5) * 2.5, 0.25 + rnd() * 0.2, 1);
  };

  /* ---------- 上の門の、水を入れる口（扉の下のほう） ---------- */
  Wt.JET_Y = 8.4;
  function jetMouths() {
    var out = [], Lc = D.Lc, L = D.leaf, sa = Math.sin(D.alpha), ca = Math.cos(D.alpha);
    var fr = [0.34, 0.74];
    for (var s = 0; s < 2; s++) for (var k = 0; k < 2; k++) {
      var f = fr[k] * L, zz = s ? D.Wc - ca * f : ca * f;
      out.push({ x: Lc + sa * f - 0.05, z: zz, dx: -ca, dz: s ? -sa : sa });
    }
    return out;
  }
  var MOUTHS = null;

  /* ---------- うごき ---------- */
  Wt.update = function (dt, st) {
    T += dt;
    var lv = st.lv, i, p;
    Wt.lv = lv;
    for (i = wrings.length - 1; i >= 0; i--) { wrings[i].t += dt; if (wrings[i].t > 2.6) wrings.splice(i, 1); }
    if (!MOUTHS) MOUTHS = jetMouths();
    /* 噴き出しの強さ（弁の開き × 水位差） */
    var Q = st.q || { F: 0, U: 0, D: 0, L: 0 };
    var head = Math.max(0, lv[2] - lv[1]);
    Wt.flow = U.sat(Math.max(0, Q.F) / 1.35);
    Wt.jet = Math.min(2, st.fillValve) * U.sstep(0, 0.6, lv[2] - Wt.JET_Y - 0.2) * Math.min(1, Math.sqrt(head / 3));
    Wt.big = U.sat((Math.abs(Q.U) + Math.abs(Q.L)) / 5);
    var under = lv[1] > Wt.JET_Y - 0.25;  /* 口が水の中 */
    /* 噴き出しが水に落ちるところ：あわとしぶき */
    if (Wt.flow > 0.02) {
      for (i = 0; i < MOUTHS.length; i++) {
        var m = MOUTHS[i];
        var v0 = jetV(lv[1]);
        var tHit = under ? 0 : Math.sqrt(2 * Math.max(0, Wt.JET_Y - lv[1]) / 9.8);
        var hx = m.x + m.dx * v0 * tHit, hz = m.z + m.dz * v0 * tHit;
        if (rnd() < dt * 9 * Wt.flow) addFoam(hx + (rnd() - 0.5) * 2, hz + (rnd() - 0.5) * 2, 1.6 + rnd() * 1.4, m.dx * (2 + rnd() * 3), m.dz * 2 + (rnd() - 0.5) * 2.5, 6 + rnd() * 5, 0.9, 0.9);
        if (!under && rnd() < dt * 30 * Wt.flow) addDrop(hx + (rnd() - 0.5) * 1.5, lv[1] + 0.2, hz + (rnd() - 0.5) * 1.5, (rnd() - 0.5) * 3 + m.dx * 1.5, 2.5 + rnd() * 4.5 * Wt.flow, (rnd() - 0.5) * 3, 0.5 + rnd() * 0.7, 1.2);
        if (under && rnd() < dt * 3 * Wt.flow) boils.push({ x: hx - 3 - rnd() * 4, z: hz + (rnd() - 0.5) * 3, t: 0, life: 2.2 + rnd(), r: 3 + rnd() * 3 });
      }
      /* 底の穴からのわき上がり（閘室のあちこち） */
      if (rnd() < dt * 2.2 * Wt.flow) {
        boils.push({ x: 4 + rnd() * (D.Lc - 10), z: (rnd() < 0.5 ? 5 : 19) + (rnd() - 0.5) * 4, t: 0, life: 2.4 + rnd() * 1.5, r: 2.5 + rnd() * 3 });
      }
    }
    /* 上の門のすき間から、どっと流れこむ（水位差があるうちに開けたとき） */
    var GU = D.gates.up, GL = D.gates.low;
    if (Q.U > 0.3 && lv[2] > lv[1] + 0.25) {
      var fw = Wt.fallWidth(), fall = Wt.fallHit(lv);
      var nU = Math.min(1, Q.U / 4);
      for (var kq = 0; kq < 3; kq++) {
        if (rnd() < dt * 30 * nU) addFoam(fall + (rnd() - 0.5) * 3, D.half + (rnd() - 0.5) * 2 * fw, 1.8 + rnd() * 2, -3 - rnd() * 5 * nU, (rnd() - 0.5) * 3, 5 + rnd() * 4, 0.95, 1.1);
        if (rnd() < dt * 40 * nU) addDrop(fall + (rnd() - 0.5) * 2, lv[1] + 0.3, D.half + (rnd() - 0.5) * 2 * fw, -1 - rnd() * 3, 3 + rnd() * 6 * nU, (rnd() - 0.5) * 3, 0.6 + rnd() * 0.8, 1.5);
      }
      if (rnd() < dt * 6 * nU) boils.push({ x: fall - 4 - rnd() * 20, z: 3 + rnd() * (D.Wc - 6), t: 0, life: 2 + rnd(), r: 3 + rnd() * 4 });
    } else if (Math.abs(Q.U) > 0.15) {
      /* 水位がほぼ同じでも、水が動くところはざわざわ */
      var sgU = Q.U > 0 ? -1 : 1;
      if (rnd() < dt * 8 * Math.min(1, Math.abs(Q.U) / 2)) addFoam(D.Lc + sgU * (3 + rnd() * 8), 3 + rnd() * (D.Wc - 6), 1.5 + rnd(), sgU * (2 + rnd() * 3), (rnd() - 0.5), 5, 0.6, 0.8);
    }
    /* 閘室から下の運河へ、どっと流れ出る */
    if (Q.L > 0.3) {
      var nL = Math.min(1, Q.L / 4);
      if (rnd() < dt * 12 * nL) boils.push({ x: -3 - rnd() * 30, z: 3 + rnd() * (D.Wc - 6), t: 0, life: 2.2 + rnd(), r: 3 + rnd() * 4 });
      for (var kl = 0; kl < 2; kl++) if (rnd() < dt * 18 * nL) addFoam(-2 - rnd() * 14, 2 + rnd() * (D.Wc - 4), 1.8 + rnd() * 2, -3 - rnd() * 6 * nL, (rnd() - 0.5) * 2.5, 6 + rnd() * 4, 0.85, 1.0);
      if (rnd() < dt * 10 * nL) addFoam(4 + rnd() * 30, 3 + rnd() * (D.Wc - 6), 1.2 + rnd(), -2 - rnd() * 3, (rnd() - 0.5), 4, 0.5, 0.6);
    }
    /* 素通り：閘室の中を、下の門へむかって白い流れ */
    if ((st.through || 0) > 0.3) {
      var nt = Math.min(1, st.through / 3);
      if (rnd() < dt * 14 * nt) addFoam(6 + rnd() * (D.Lc - 12), 2 + rnd() * (D.Wc - 4), 1 + rnd() * 1.2, -2 - 5 * nt, (rnd() - 0.5) * 0.8, 5 + rnd() * 3, 0.55, 0.5);
    }
    /* 水がぬけるとき：下の運河の門のそばにわき上がり */
    if (st.drainValve > 0.02) {
      var df = Math.min(2, st.drainValve) * Math.sqrt(Math.max(0, lv[1] - lv[0]) / (D.yU - D.yL));
      if (rnd() < dt * 5 * df) boils.push({ x: -6 - rnd() * 30, z: 3 + rnd() * (D.Wc - 6), t: 0, life: 2.5 + rnd(), r: 3 + rnd() * 3.5 });
      if (rnd() < dt * 6 * df) addFoam(-4 - rnd() * 20, 2 + rnd() * (D.Wc - 4), 2 + rnd() * 2, -1.5 - rnd() * 2, (rnd() - 0.5), 7 + rnd() * 4, 0.7, 0.8);
    }
    /* 船の航跡 */
    var S = LK.ship;
    if (Math.abs(S.v) > 0.25 && !LK.game.sh.grounded) {
      var sv = Math.min(1, Math.abs(S.v) / 6), mv = S.v > 0 ? 1 : -1;
      /* うしろ（進む向きと反対のはし）に航跡、前のはしに白い波 */
      var tail = mv > 0 ? S.x : S.x + S.L, nose = mv > 0 ? S.x + S.L : S.x;
      if (rnd() < dt * 12 * sv) addFoam(tail - mv * (1 + rnd() * 3), S.z + (rnd() - 0.5) * 6, 0.8 + rnd() * 1.0, -S.v * 0.25, (rnd() - 0.5) * 1.0, 3.5 + rnd() * 3, 0.42, 0.32);
      if (rnd() < dt * 10 * sv) { var sd = rnd() < 0.5 ? -1 : 1; addFoam(nose - mv * (6 - rnd() * 4), S.z + sd * (2.5 + rnd() * 4), 0.9 + rnd(), S.v * 0.2, sd * (1.2 + rnd()), 3 + rnd() * 3, 0.65, 0.9); }
    }
    /* あわ */
    for (i = foam.length - 1; i >= 0; i--) {
      p = foam[i]; p.t += dt;
      if (p.t > p.life) { foam.splice(i, 1); continue; }
      var dmp = Math.exp(-0.45 * dt);
      p.vx *= dmp; p.vz *= dmp;
      p.vx += (LK.game.currentAt(p.x) * 1.5 - p.vx) * 0.25 * dt;
      p.x += p.vx * dt; p.z += p.vz * dt; p.r += p.grow * dt;
      if (p.z < 0.6) { p.z = 0.6; p.vz = Math.abs(p.vz) * 0.4; }
      if (p.z > D.Wc - 0.6) { p.z = D.Wc - 0.6; p.vz = -Math.abs(p.vz) * 0.4; }
      /* 閉まった門の向こうへは行かない */
      if (D.gates.low.open < 0.3 && p.x < 1 && p.x > -0.5) p.x = p.vx < 0 ? 1 : -0.5;
      if (D.gates.up.open < 0.3 && p.x > D.Lc - 1 && p.x < D.Lc + D.apex + 1) p.x = p.vx < 0 ? D.Lc + D.apex + 1 : D.Lc - 1;
    }
    for (i = drops.length - 1; i >= 0; i--) {
      p = drops[i]; p.t += dt;
      p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.t > p.life || p.y < levelAt(p.x, lv) - 0.2) drops.splice(i, 1);
    }
    for (i = boils.length - 1; i >= 0; i--) { boils[i].t += dt; if (boils[i].t > boils[i].life) boils.splice(i, 1); }
    /* 噴き出しの水の粒 */
    if (Wt.jet > 0.02 && !under) {
      for (i = 0; i < MOUTHS.length; i++) {
        var mm = MOUTHS[i], vj = jetV(lv[1]);
        if (rnd() < dt * 26 * Wt.jet) addDrop(mm.x + mm.dx * 0.3, Wt.JET_Y + (rnd() - 0.5) * 0.8, mm.z + (rnd() - 0.5) * 1.2, mm.dx * vj * (0.85 + rnd() * 0.3), (rnd() - 0.3) * 1.5, mm.dz * vj + (rnd() - 0.5) * 1.2, 0.45 + rnd() * 0.5, 3);
      }
    }
  };
  /* 上の門の開いたすき間の半はば（z）と、落ちた水が当たる x */
  Wt.fallWidth = function () { return D.half * Math.min(0.92, 0.12 + D.gates.up.open * 1.6); };
  Wt.fallHit = function (lv) {
    var drop = Math.max(0.05, Math.max(lv[2], D.upBot) - lv[1]), v = 2 + 3 * Math.sqrt(Math.max(0, lv[2] - Math.max(lv[1], D.upBot)));
    return D.Lc - v * Math.sqrt(2 * drop / 9.8);
  };
  /* 上の門から、閘室へ落ちる水のかたまり（どっと流れる） */
  Wt.drawFall = function (ctx, lv) {
    var Q = LK.game.q;
    if (!Q || Q.U < 0.3 || lv[2] < lv[1] + 0.25) return;
    var k = Math.min(1, Q.U / 4), top = Math.max(lv[2], D.upBot) - 0.1, drop = Math.max(0.05, top - lv[1]);
    var v = 2 + 3 * Math.sqrt(Math.max(0, lv[2] - Math.max(lv[1], D.upBot))), tH = Math.sqrt(2 * drop / 9.8);
    var hw = Wt.fallWidth(), N = 8, rows = [], i, j;
    for (i = 0; i <= N; i++) {
      var t = tH * i / N, x = D.Lc + 0.3 - v * t, y = top - 4.9 * t * t, row = [];
      for (j = 0; j <= 4; j++) {
        cam.proj(x, y, D.half + (j / 4 * 2 - 1) * hw, tmp);
        if (tmp.z < 2) return;
        row.push(tmp.sx, tmp.sy);
      }
      rows.push(row);
    }
    ctx.beginPath();
    ctx.moveTo(rows[0][0], rows[0][1]);
    for (i = 1; i <= N; i++) ctx.lineTo(rows[i][0], rows[i][1]);
    for (i = N; i >= 0; i--) ctx.lineTo(rows[i][8], rows[i][9]);
    ctx.closePath();
    ctx.fillStyle = 'rgba(232,244,244,' + (0.55 + 0.35 * k).toFixed(3) + ')';
    ctx.fill();
    ctx.save(); ctx.clip();
    ctx.beginPath();
    for (j = 0; j <= 4; j++) for (i = 0; i <= N; i++) { if (i) ctx.lineTo(rows[i][j * 2], rows[i][j * 2 + 1]); else ctx.moveTo(rows[i][j * 2], rows[i][j * 2 + 1]); }
    ctx.setLineDash([10, 14]); ctx.lineDashOffset = -T * 120;
    ctx.strokeStyle = 'rgba(150,195,200,0.6)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
  };

  /* 噴き出しの速さ（√(2g×水位差) を見やすく少しおさえる） */
  function jetV(h) { return 2.6 + 4.2 * Wt.jet; }

  /* ---------- 描く ---------- */
  function waterGrad(ctx, darkK, alpha) {
    var hy = cam.horizonY();
    var gr = ctx.createLinearGradient(0, hy, 0, cam.H);
    var far = C.waterFar, near = U.mix3(C.water, [0.12, 0.2, 0.2], darkK * 0.55);
    gr.addColorStop(0, U.css(far, alpha));
    gr.addColorStop(0.12, U.css(U.mix3(far, near, 0.55), alpha));
    gr.addColorStop(0.45, U.css(near, alpha));
    gr.addColorStop(1, U.css(U.mul3(near, 0.82), alpha));
    return gr;
  }

  /* 水面と映り込み。reflect(ctx, 水位, 水の番号) で、うつるものを描く */
  Wt.draw = function (ctx, lv, reflect) {
    var b = Wt.bodies(lv), i;
    for (i = 0; i < b.length; i++) {
      var B = b[i];
      ctx.beginPath();
      if (!R.path(ctx, B.p, B.n)) continue;
      ctx.save();
      ctx.clip();
      var deep = B.id === 1 ? (D.yTop - lv[1]) / (D.yTop - D.yL) : (B.id === 0 ? 0.55 : 0);
      /* 上の運河の水がへると、川底がすけて見える */
      var reveal = B.id === 2 ? U.sstep(D.upBot + 3.4, D.upBot + 0.25, lv[2]) : 0;
      if (reveal > 0.003) { Wt.reveal = reveal; LK.props.drawBed(ctx, reveal); }
      else if (B.id === 2) Wt.reveal = 0;
      ctx.fillStyle = waterGrad(ctx, deep + reveal * 0.4, 1 - 0.88 * reveal);
      ctx.fillRect(0, 0, cam.W, cam.H);
      /* 映り込み（さかさまの景色）を描いて、水の色を重ねる */
      if (reveal < 0.5) {
        ctx.globalAlpha = 1 - reveal * 2;
        R.mirror = B.y;
        reflect(ctx, B.y, B.id);
        R.mirror = null;
        ctx.globalAlpha = 1;
      }
      var turb = B.id === 1 ? Math.min(1, ((Wt.flow || 0) + (Wt.big || 0)) * 1.6) : B.id === 0 ? Math.min(1, (Wt.big || 0) * 1.2) : 0;
      ctx.fillStyle = waterGrad(ctx, deep, (0.5 + 0.25 * turb) * (1 - 0.8 * reveal));
      ctx.fillRect(0, 0, cam.W, cam.H);
      ctx.restore();
    }
  };

  /* 水面の上のもの：さざ波・わき上がり・あわ・船の影 */
  Wt.drawSurface = function (ctx, lv) {
    var i, p, s, lw;
    var turb = Math.min(1, ((Wt.flow || 0) + (Wt.big || 0)) * 1.4);
    /* さざ波 */
    ctx.lineCap = 'round';
    for (var pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      for (i = 0; i < rip.length; i++) {
        var r = rip[i], y = levelAt(r[0], lv), inCh = r[0] > 0 && r[0] < D.Lc;
        if (r[0] > D.Lc && Wt.reveal > 0.6) continue;
        var k = 0.5 + 0.5 * Math.sin(T * r[4] * 1.3 + r[3] + pass * 2.1);
        if (k < 0.25) continue;
        var dz = inCh ? (turb * 1.2 * Math.sin(T * 1.7 + r[3])) : 0.25 * Math.sin(T * 0.3 + r[3]);
        cam.proj(r[0] + (pass ? 0.6 : 0), y, r[1] + dz, tmp);
        if (tmp.z < 2) continue;
        var len = Math.min(70, r[2] * tmp.s * (inCh ? 1 + turb : 1));
        if (len < 1.5) continue;
        ctx.moveTo(tmp.sx - len * 0.5, tmp.sy + pass * Math.max(0.6, tmp.s * 0.08));
        ctx.lineTo(tmp.sx + len * 0.5, tmp.sy + pass * Math.max(0.6, tmp.s * 0.08));
      }
      ctx.strokeStyle = pass ? 'rgba(18,42,46,0.22)' : 'rgba(225,240,245,0.26)';
      ctx.lineWidth = pass ? 1.2 : 1.1;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    /* わき上がり */
    for (i = 0; i < boils.length; i++) {
      p = boils[i];
      var u = p.t / p.life, rr = p.r * (0.4 + 0.9 * U.easeOut(u)), al = Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.9;
      sprite(ctx, ringSp, p.x, levelAt(p.x, lv), p.z, rr, al);
    }
    /* さわった波の輪 */
    for (i = 0; i < wrings.length; i++) {
      p = wrings[i];
      if (p.t < 0) continue;
      var wy = levelAt(p.x, lv), rr2 = 0.6 + p.t * 3.2;
      cam.proj(p.x, wy, p.z, tmp);
      if (tmp.z < 2) continue;
      var dyy = cam.y - wy, kk = Math.max(0.12, dyy / Math.sqrt(dyy * dyy + tmp.z * tmp.z));
      ctx.strokeStyle = 'rgba(235,248,250,' + (0.75 * (1 - p.t / 2.6)).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, 0.18 * tmp.s);
      ctx.beginPath(); ctx.ellipse(tmp.sx, tmp.sy, rr2 * tmp.s, rr2 * tmp.s * kk, 0, 0, U.TAU); ctx.stroke();
    }
    /* あわ */
    for (i = 0; i < foam.length; i++) {
      p = foam[i];
      var fa = p.a * Math.min(1, p.t * 3) * (1 - U.sstep(0.5, 1, p.t / p.life));
      sprite(ctx, p.sp, p.x, levelAt(p.x, lv), p.z, p.r, fa);
    }
    ctx.globalAlpha = 1;
  };

  /* 水平な面にねた丸い絵（遠近でつぶれる） */
  function sprite(ctx, sp, x, y, z, r, a) {
    if (a < 0.02) return;
    cam.proj(x, y, z, tmp);
    if (tmp.z < 2) return;
    var s = r * tmp.s, dy = cam.y - y, dist = Math.sqrt(dy * dy + tmp.z * tmp.z), k = Math.max(0.12, dy / dist);
    if (s < 0.8) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(sp, tmp.sx - s, tmp.sy - s * k, s * 2, s * 2 * k);
  }

  /* 上の門から噴き出す水（閘室に水を入れる）。船より先に描く */
  Wt.drawJets = function (ctx, lv) {
    if (!MOUTHS || Wt.jet < 0.02) return;
    var under = lv[1] > Wt.JET_Y - 0.25;
    if (under) return;
    var i, k, v0 = jetV(lv[1]), N = 12;
    for (i = 0; i < MOUTHS.length; i++) {
      var m = MOUTHS[i], tHit = Math.sqrt(2 * Math.max(0.01, Wt.JET_Y - lv[1]) / 9.8);
      var L = [], Rr = [], ok = true;
      for (k = 0; k <= N; k++) {
        var t = tHit * k / N, x = m.x + m.dx * v0 * t, z = m.z + m.dz * v0 * t, y = Wt.JET_Y - 4.9 * t * t;
        cam.proj(x, y, z, tmp);
        cam.proj(x + m.dx * v0 * 0.02, y - 9.8 * t * 0.02, z + m.dz * v0 * 0.02, tmp2);
        if (tmp.z < 2) { ok = false; break; }
        var tx = tmp2.sx - tmp.sx, ty = tmp2.sy - tmp.sy, tl = Math.sqrt(tx * tx + ty * ty) || 1;
        var w = (1.0 + 1.8 * k / N) * tmp.s * (0.5 + 0.5 * Wt.jet);
        L.push([tmp.sx - ty / tl * w, tmp.sy + tx / tl * w]); Rr.push([tmp.sx + ty / tl * w, tmp.sy - tx / tl * w]);
      }
      if (!ok) continue;
      ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
      for (k = 1; k < L.length; k++) ctx.lineTo(L[k][0], L[k][1]);
      for (k = Rr.length - 1; k >= 0; k--) ctx.lineTo(Rr[k][0], Rr[k][1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(236,246,246,' + (0.78 * Math.min(1, Wt.jet * 1.4)).toFixed(3) + ')';
      ctx.fill();
      /* 流れる筋 */
      ctx.save(); ctx.clip();
      ctx.beginPath();
      for (k = 0; k < L.length; k++) { var cx = (L[k][0] + Rr[k][0]) / 2, cy = (L[k][1] + Rr[k][1]) / 2; if (k) ctx.lineTo(cx, cy); else ctx.moveTo(cx, cy); }
      ctx.setLineDash([9, 13]); ctx.lineDashOffset = -T * 90;
      ctx.strokeStyle = 'rgba(160,200,205,0.55)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.setLineDash([]); ctx.restore();
    }
  };

  /* 噴き出しが落ちたところの白いしぶきの雲 */
  Wt.drawSplash = function (ctx, lv) {
    if (!MOUTHS || Wt.jet < 0.02 || lv[1] > Wt.JET_Y - 0.25) return;
    var v0 = jetV(lv[1]), tHit = Math.sqrt(2 * Math.max(0.01, Wt.JET_Y - lv[1]) / 9.8);
    for (var i = 0; i < MOUTHS.length; i++) {
      var m = MOUTHS[i], x = m.x + m.dx * v0 * tHit, z = m.z + m.dz * v0 * tHit;
      for (var k = 0; k < 3; k++) {
        var ph = T * 2.3 + i * 1.7 + k * 2.1, r = (1.6 + 0.9 * Math.sin(ph)) * (0.6 + 0.6 * Wt.jet);
        cam.proj(x + Math.sin(ph * 0.7) * 0.6, lv[1] + 0.6 + k * 0.7, z + Math.cos(ph) * 0.6, tmp);
        if (tmp.z < 2) continue;
        var s = r * tmp.s;
        ctx.globalAlpha = Math.min(1, 0.55 * Wt.jet * (1 - k * 0.25));
        ctx.drawImage(dropSp, tmp.sx - s, tmp.sy - s, s * 2, s * 2);
      }
    }
    ctx.globalAlpha = 1;
  };

  /* しぶき（飛んでいる水の粒） */
  Wt.drawDrops = function (ctx) {
    for (var i = 0; i < drops.length; i++) {
      var p = drops[i];
      cam.proj(p.x, p.y, p.z, tmp);
      if (tmp.z < 2) continue;
      var s = p.r * tmp.s;
      if (s < 0.6) continue;
      ctx.globalAlpha = 0.8 * (1 - p.t / p.life);
      ctx.drawImage(dropSp, tmp.sx - s, tmp.sy - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
  };

  /* 門のすきまからのもれ水（細い白い筋）。gate = 'up' | 'low'。水位差があるときだけ */
  Wt.drawLeaks = function (ctx, lv, which) {
    var hiL, loL, xg, yb, i, s;
    if (which === 'up') { hiL = lv[2]; loL = lv[1]; xg = D.Lc; yb = D.upBot; }
    else { hiL = lv[1]; loL = lv[0]; xg = 0; yb = D.lowBot; }
    var gate = which === 'up' ? D.gates.up : D.gates.low;
    var dh = hiL - loL;
    if (dh < 0.4 || gate.open > 0.02) return;
    var k = Math.min(1, dh / 4) * (1 + 1.5 * (gate.bent || 0));
    ctx.beginPath();
    var sa = Math.sin(D.alpha), ca = Math.cos(D.alpha), L = D.leaf;
    /* 合わせ目（まんなか）と、扉の下のはしから */
    var pts = [[1.0, hiL - 1.2], [1.0, hiL - 3.5], [0.97, Math.max(yb + 0.5, loL + 0.3)], [0.55, Math.max(yb + 0.3, loL + 0.2)], [0.2, Math.max(yb + 0.3, loL + 0.2)]];
    for (s = 0; s < 2; s++) for (i = 0; i < pts.length; i++) {
      var f = pts[i][0] * L, y0 = pts[i][1];
      if (y0 <= loL + 0.1) continue;
      var x0 = xg + sa * f, z0 = s ? D.Wc - ca * f : ca * f;
      var dx = -ca * 0.9, dz = (s ? -sa : sa) * 0.9;
      var tH = Math.sqrt(2 * (y0 - Math.max(loL, which === 'up' && loL < yb ? yb : loL)) / 9.8);
      var v = 0.8 + 1.4 * k;
      for (var j = 0; j <= 5; j++) {
        var t = tH * j / 5;
        cam.proj(x0 + dx * v * t, y0 - 4.9 * t * t, z0 + dz * v * t, tmp);
        if (j) ctx.lineTo(tmp.sx, tmp.sy); else ctx.moveTo(tmp.sx, tmp.sy);
      }
      /* 敷居の壁をつたって落ちる */
      if (which === 'up' && loL < yb) {
        var xe = x0 + dx * v * tH;
        cam.proj(Math.min(xe, D.Lc - 0.05), yb, z0 + dz * v * tH, tmp); ctx.lineTo(tmp.sx, tmp.sy);
        cam.proj(D.Lc - 0.05, loL, z0 + dz * v * tH, tmp); ctx.lineTo(tmp.sx, tmp.sy);
      }
    }
    ctx.strokeStyle = 'rgba(240,248,250,' + Math.min(0.9, 0.55 * k).toFixed(3) + ')';
    ctx.lineWidth = Math.max(1, cam.f / 700) * (1 + 2 * (gate.bent || 0));
    ctx.stroke();
    ctx.lineWidth = 0.8;
  };

  /* 船の影（水面と、向こうの壁に落ちる）。太陽は見学台の左うしろ */
  Wt.drawShipShadow = function (ctx, lv, onWall) {
    var S = LK.ship, L = R.sun, lvS = S.wl;
    var Wc = D.Wc;
    /* 影をつくる形：船体の甲板のふち＋上部構造＋コンテナの山 */
    var shapes = S.shadowShapes();
    ctx.save();
    ctx.beginPath();
    if (onWall) {
      if (!R.path(ctx, [-2400, lvS, Wc, 2400, lvS, Wc, 2400, D.yTop, Wc, -2400, D.yTop, Wc], 4)) { ctx.restore(); return; }
    } else {
      var b = Wt.bodies(lv), id = S.x + S.L * 0.5 < 0 ? 2 : S.x > D.Lc ? 0 : 1;
      if (!R.path(ctx, b[id].p, b[id].n)) { ctx.restore(); return; }
    }
    ctx.clip();
    ctx.beginPath();
    var buf = [];
    for (var i = 0; i < shapes.length; i++) {
      var sh = shapes[i], n = sh.length / 3;
      buf.length = 0;
      for (var k = 0; k < n; k++) {
        var x = sh[k * 3], y = sh[k * 3 + 1], z = sh[k * 3 + 2], t;
        if (onWall) { t = (Wc - z) / -L[2]; buf.push(x - L[0] * t, y - L[1] * t, Wc); }
        else { t = (y - lvS) / L[1]; buf.push(x - L[0] * t, lvS, z - L[2] * t); }
      }
      R.path(ctx, buf, n);
    }
    ctx.fillStyle = onWall ? 'rgba(30,36,46,0.32)' : 'rgba(10,22,26,0.30)';
    ctx.fill('nonzero');
    ctx.restore();
  };
})(window);
