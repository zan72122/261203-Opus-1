/* ジェットコースター — 3D の物を描く（線路・支柱・車両）と、奥から順に並べて描くしくみ */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam, TR = JC.track, TN = JC.trainCfg;
  var D = JC.draw = { items: [], n: 0 };

  /* 線路の寸法（m） */
  var RAIL_W = 0.56, RAIL_R = 0.075, SPINE_D = 0.74, SPINE_R = 0.3, CHUNK = 4;
  D.RAIL_W = RAIL_W;

  /* 太陽の向き（太陽へ向かう向き）：見物人の左うしろ上 */
  var SUN = D.SUN = U.norm((JC.param('sun', '') ? JC.param('sun').split(',').map(Number) : [-0.55, 0.78, -0.42]));
  D.HAZE = [0.78, 0.85, 0.9];

  /* 色：赤いレール、白い支柱 */
  var COL = {
    rail: ['#7c1218', '#c8262b', '#ff8270'],
    spine: ['#6f1015', '#b9232a', '#f87a6a'],
    tie: '#7a151a',
    sup: ['#8e989f', '#e9edef', '#ffffff'],
    walk: '#6e7378', hand: '#d9dcdc', chain: '#2b2b2e', fin: '#b5793a'
  };
  /* 遠いほど空気の色に（12段） */
  var FOGN = 12, fogPal = [];
  function hexmix(h, t) { return U.css(U.mix3(U.hex(h), D.HAZE, t)); }
  for (var f = 0; f < FOGN; f++) {
    var t = f / (FOGN - 1) * 0.6;
    fogPal.push({
      rail: COL.rail.map(function (c) { return hexmix(c, t); }),
      spine: COL.spine.map(function (c) { return hexmix(c, t); }),
      tie: hexmix(COL.tie, t), sup: COL.sup.map(function (c) { return hexmix(c, t); }),
      walk: hexmix(COL.walk, t), hand: hexmix(COL.hand, t), chain: hexmix(COL.chain, t), fin: hexmix(COL.fin, t)
    });
  }
  function fogIdx(d) { return Math.min(FOGN - 1, Math.round((1 - Math.exp(-d / 650)) / 0.6 * (FOGN - 1))); }
  D.fogIdx = fogIdx; D.fogT = function (d) { return Math.min(0.6, 1 - Math.exp(-d / 650)); };

  /* ---------- 線路の点を前もって計算 ---------- */
  var NP, W3, SX, SY, SD;   /* 点ごと：0 左レール, 1 右レール, 2 背骨, 3 背骨の上, 4 通路, 5 手すり, 6 チェーン */
  var K = 7;
  D.initTrack = function () {
    var N = TR.N, P = TR.P, Up = TR.U, S = TR.S, i;
    NP = N; W3 = new Float32Array(N * K * 3);
    SX = new Float32Array(N * K); SY = new Float32Array(N * K); SD = new Float32Array(N * K);
    function put(i, k, x, y, z) { var o = (i * K + k) * 3; W3[o] = x; W3[o + 1] = y; W3[o + 2] = z; }
    for (i = 0; i < N; i++) {
      var px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
      var ux = Up[i * 3], uy = Up[i * 3 + 1], uz = Up[i * 3 + 2], sx = S[i * 3], sy = S[i * 3 + 1], sz = S[i * 3 + 2];
      put(i, 0, px + sx * RAIL_W, py + sy * RAIL_W, pz + sz * RAIL_W);
      put(i, 1, px - sx * RAIL_W, py - sy * RAIL_W, pz - sz * RAIL_W);
      put(i, 2, px - ux * SPINE_D, py - uy * SPINE_D, pz - uz * SPINE_D);
      var e = SPINE_D - SPINE_R * 0.8;
      put(i, 3, px - ux * e, py - uy * e, pz - uz * e);
      put(i, 4, px + sx * 1.35 - ux * 0.3, py + sy * 1.35 - uy * 0.3, pz + sz * 1.35 - uz * 0.3);
      put(i, 5, px + sx * 1.8 + ux * 0.75, py + sy * 1.8 + uy * 0.75, pz + sz * 1.8 + uz * 0.75);
      put(i, 6, px - ux * 0.1, py - uy * 0.1, pz - uz * 0.1);
    }
    var M = TR.mark;
    D.liftA = Math.floor((M.liftStart - 1) / TR.DS); D.liftB = Math.ceil((M.liftEnd + 1) / TR.DS);
    D.brakeA = Math.floor((TR.L - 9) / TR.DS); D.brakeB = Math.ceil((M.brakeStop + 0.5) / TR.DS);
    D.stA = Math.floor(M.stationStart / TR.DS); D.stB = Math.ceil(M.stationEnd / TR.DS);
    /* 支柱の影（地面の上の線） */
    D.supShadow = TR.sup.map(function (sp) {
      return [sp.bot, groundShadow(sp.top)];
    });
    /* 線路の影：2点ごと */
    var sh = D.trackShadow = new Float32Array(Math.ceil(N / 2) * 3);
    for (i = 0; i < N; i += 2) {
      var q = groundShadow([P[i * 3] - Up[i * 3] * 0.4, P[i * 3 + 1] - Up[i * 3 + 1] * 0.4, P[i * 3 + 2] - Up[i * 3 + 2] * 0.4]);
      sh[(i / 2) * 3] = q[0]; sh[(i / 2) * 3 + 1] = q[1]; sh[(i / 2) * 3 + 2] = q[2];
    }
  };
  function groundShadow(p) { var k = p[1] / SUN[1]; return [p[0] - SUN[0] * k, 0.02, p[2] - SUN[2] * k]; }
  D.groundShadow = groundShadow;

  var tmp = { x: 0, y: 0, d: 0 };
  /* 画面に見える範囲の線路だけ、点を画面へ */
  D.projectTrack = function () {
    var n = NP * K;
    for (var j = 0; j < n; j++) {
      cam.proj(W3[j * 3], W3[j * 3 + 1], W3[j * 3 + 2], tmp);
      SX[j] = tmp.x; SY[j] = tmp.y; SD[j] = tmp.d;
    }
  };

  /* ---------- 描く物のリスト ---------- */
  D.begin = function () { D.n = 0; };
  D.push = function (d, kind, a, b, c) {
    var it = D.items[D.n];
    if (!it) it = D.items[D.n] = { d: 0, kind: 0, a: null, b: null, c: null };
    it.d = d; it.kind = kind; it.a = a; it.b = b; it.c = c;
    D.n++;
  };
  var order = [];
  function cmp(a, b) { return b.d - a.d; }
  D.flush = function (ctx) {
    order.length = 0;
    for (var i = 0; i < D.n; i++) order.push(D.items[i]);
    order.sort(cmp);
    for (i = 0; i < order.length; i++) {
      var it = order[i];
      D.kinds[it.kind](ctx, it.a, it.b, it.c);
    }
  };
  D.kinds = {};

  /* 線路のかたまりをリストへ */
  D.pushTrack = function () {
    var W = cam.W, H = cam.H, mg = 80;
    for (var i0 = 0; i0 < NP; i0 += CHUNK) {
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9, mind = 1e9, sd = 0, cnt = 0;
      for (var i = i0; i <= i0 + CHUNK; i++) {
        var ii = i % NP;
        for (var k = 0; k < 3; k++) {
          var j = ii * K + k, d = SD[j];
          if (d < mind) mind = d;
          var x = SX[j], y = SY[j];
          if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
        }
        sd += SD[ii * K + 2]; cnt++;
      }
      if (mind < 1) continue;
      if (maxx < -mg || minx > W + mg || maxy < -mg || miny > H + mg) continue;
      D.push(sd / cnt, 'chunk', i0, null, null);
    }
  };

  /* 管（チューブ）を線で描く：暗い色 → 明るい色（上へずらす）→ つや */
  function tubePath(ctx, idx, i0, i1, k) {
    ctx.beginPath();
    for (var i = i0; i <= i1; i++) { var j = (i % NP) * K + k; if (i === i0) ctx.moveTo(SX[j], SY[j]); else ctx.lineTo(SX[j], SY[j]); }
  }
  function tube(ctx, i0, i1, k, w, cols, oy) {
    i1 = i1 + 1; /* となりのかたまりと少し重ねる（つなぎ目をなくす） */
    if (w < 1.4) { tubePath(ctx, 0, i0, i1, k); ctx.strokeStyle = cols[1]; ctx.lineWidth = Math.max(0.6, w); ctx.stroke(); return; }
    tubePath(ctx, 0, i0, i1, k);
    ctx.strokeStyle = cols[0]; ctx.lineWidth = w; ctx.stroke();
    ctx.save(); ctx.translate(0, -w * 0.17 * oy);
    ctx.strokeStyle = cols[1]; ctx.lineWidth = w * 0.58; ctx.stroke();
    if (w > 3.2) { ctx.translate(0, -w * 0.16 * oy); ctx.strokeStyle = cols[2]; ctx.lineWidth = Math.max(0.8, w * 0.14); ctx.stroke(); }
    ctx.restore();
  }

  D.chainPhase = 0;
  D.kinds.chunk = function (ctx, i0) {
    var i1 = i0 + CHUNK, mid = ((i0 + 2) % NP), f = cam.f;
    var dmid = SD[mid * K + 2], fp = fogPal[fogIdx(dmid)];
    var wr = 2 * RAIL_R * f / dmid, ws = 2 * SPINE_R * f / dmid, wt = 0.09 * f / dmid;
    /* 上から見ているか（背骨が奥）：背骨と左右レールの奥行き */
    var dS = SD[mid * K + 2], dL = SD[mid * K], dR = SD[mid * K + 1];
    var spineFar = dS > (dL + dR) * 0.5 - 0.05;
    var lift = i0 >= D.liftA && i0 <= D.liftB;
    /* 上下が逆さま（ループのてっぺん）は、つやを下側に */
    var uy = TR.U[mid * 3 + 1], oy = uy > -0.2 ? 1 : -0.6;
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    var leftFar = dL > dR;
    if (lift && dL > dR) walkway(ctx, i0, i1, fp, f, dmid);
    if (spineFar) {
      tube(ctx, i0, i1, 2, ws, fp.spine, oy);
      ties(ctx, i0, i1, fp, wt);
      tube(ctx, i0, i1, leftFar ? 0 : 1, wr, fp.rail, oy);
      if (lift) chain(ctx, i0, i1, fp, f, dmid);
      if (inBrake(i0)) fins(ctx, i0, i1, fp, f, dmid);
      tube(ctx, i0, i1, leftFar ? 1 : 0, wr, fp.rail, oy);
    } else {
      tube(ctx, i0, i1, leftFar ? 0 : 1, wr, fp.rail, oy);
      tube(ctx, i0, i1, leftFar ? 1 : 0, wr, fp.rail, oy);
      ties(ctx, i0, i1, fp, wt);
      tube(ctx, i0, i1, 2, ws, fp.spine, oy);
    }
    if (lift && dL <= dR) walkway(ctx, i0, i1, fp, f, dmid);
  };
  function inBrake(i0) { return i0 >= D.brakeA || i0 <= D.brakeB; }
  function ties(ctx, i0, i1, fp, w) {
    ctx.beginPath();
    for (var i = i0; i < i1; i++) {
      if (i % 3) continue;
      var j = (i % NP) * K;
      ctx.moveTo(SX[j], SY[j]); ctx.lineTo(SX[j + 3], SY[j + 3]); ctx.lineTo(SX[j + 1], SY[j + 1]);
    }
    ctx.strokeStyle = fp.tie; ctx.lineWidth = Math.max(0.6, w); ctx.stroke();
  }
  function walkway(ctx, i0, i1, fp, f, d) {
    /* 点検用の通路（グレーチング）と手すり、柱 */
    ctx.beginPath();
    for (var i = i0; i <= i1; i++) { var j = (i % NP) * K + 4; if (i === i0) ctx.moveTo(SX[j], SY[j]); else ctx.lineTo(SX[j], SY[j]); }
    ctx.strokeStyle = fp.walk; ctx.lineWidth = Math.max(0.7, 0.16 * f / d); ctx.stroke();
    ctx.beginPath();
    for (i = i0; i <= i1; i++) { j = (i % NP) * K + 5; if (i === i0) ctx.moveTo(SX[j], SY[j]); else ctx.lineTo(SX[j], SY[j]); }
    for (i = i0; i <= i1; i++) {
      if (i % 3) continue;
      j = (i % NP) * K; ctx.moveTo(SX[j + 4], SY[j + 4]); ctx.lineTo(SX[j + 5], SY[j + 5]);
    }
    ctx.strokeStyle = fp.hand; ctx.lineWidth = Math.max(0.5, 0.05 * f / d); ctx.stroke();
  }
  function chain(ctx, i0, i1, fp, f, d) {
    var w = Math.max(0.6, 0.07 * f / d), link = Math.max(1.2, 0.16 * f / d);
    tubePath(ctx, 0, i0, i1, 6);
    ctx.strokeStyle = fp.chain; ctx.lineWidth = w;
    ctx.setLineDash([link, link * 0.6]);
    ctx.lineDashOffset = -D.chainPhase * f / d;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function fins(ctx, i0, i1, fp, f, d) {
    var w = Math.max(0.8, 0.14 * f / d);
    tubePath(ctx, 0, i0, i1, 3);
    ctx.strokeStyle = fp.fin; ctx.lineWidth = w; ctx.setLineDash([w * 1.4, w]); ctx.stroke(); ctx.setLineDash([]);
  }

  /* ---------- 支柱 ---------- */
  var pa = { x: 0, y: 0, d: 0 }, pb = { x: 0, y: 0, d: 0 }, pc = { x: 0, y: 0, d: 0 };
  D.pushSupports = function () {
    var W = cam.W, H = cam.H, L = TR.sup;
    for (var i = 0; i < L.length; i++) {
      var s = L[i];
      cam.proj(s.top[0], s.top[1], s.top[2], pa); cam.proj(s.bot[0], s.bot[1], s.bot[2], pb);
      if (pa.d < 1 || pb.d < 1) continue;
      if (Math.max(pa.x, pb.x) < -60 || Math.min(pa.x, pb.x) > W + 60 || Math.max(pa.y, pb.y) < -60 || Math.min(pa.y, pb.y) > H + 60) continue;
      D.push(Math.max(pa.d, pb.d * 0.5 + pa.d * 0.5) + 0.6, 'sup', s, null, null);
    }
  };
  /* 太陽が画面の左右どちらにあるか（支柱の明るい側） */
  D.sunSide = function () {
    var c = [0, 0, 0]; cam.toCam(cam.x + SUN[0], cam.y + SUN[1], cam.z + SUN[2], c);
    return c[0] < 0 ? -1 : 1;
  };
  var sunSide = -1;
  D.frameSetup = function () { sunSide = D.sunSide(); };
  function column(ctx, top, bot, r, fp) {
    cam.proj(top[0], top[1], top[2], pa); cam.proj(bot[0], bot[1], bot[2], pb);
    var dm = (pa.d + pb.d) * 0.5, w = 2 * r * cam.f / dm;
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = fp.sup[0]; ctx.lineWidth = Math.max(0.7, w); ctx.stroke();
    if (w > 1.6) {
      ctx.save(); ctx.translate(sunSide * w * 0.18, 0);
      ctx.strokeStyle = fp.sup[1]; ctx.lineWidth = w * 0.55; ctx.stroke();
      ctx.restore();
    }
    /* 基礎（コンクリート） */
    var fw = w * 1.7;
    if (fw > 1.5) { ctx.fillStyle = '#b9b4a9'; ctx.fillRect(pb.x - fw * 0.5, pb.y - fw * 0.22, fw, fw * 0.3); }
    return w;
  }
  D.kinds.sup = function (ctx, s) {
    var dm = (pa.d + pb.d) * 0.5;
    cam.proj(s.top[0], s.top[1], s.top[2], pa);
    var fp = fogPal[fogIdx(pa.d)];
    column(ctx, s.top, s.bot, s.r, fp);
    if (s.cross) {
      /* 2本の柱をつなぐ梁と、すじかい */
      var A = s.pair, B = s, h = A.top[1];
      ctx.strokeStyle = fp.sup[0]; ctx.lineCap = 'butt';
      var levels = Math.max(1, Math.round(h / 8)), k;
      ctx.beginPath();
      for (k = 0; k <= levels; k++) {
        var y = h * k / levels;
        var fa = 1 - y / h;
        var ax = U.lerp(A.top[0], A.bot[0], fa), az = U.lerp(A.top[2], A.bot[2], fa);
        var bx = U.lerp(B.top[0], B.bot[0], fa), bz = U.lerp(B.top[2], B.bot[2], fa);
        cam.proj(ax, Math.max(0.3, y), az, pa); cam.proj(bx, Math.max(0.3, y), bz, pb);
        if (k > 0) { ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); }
        if (k < levels) {
          var y2 = h * (k + 1) / levels, fb = 1 - y2 / h;
          cam.proj(U.lerp(B.top[0], B.bot[0], fb), y2, U.lerp(B.top[2], B.bot[2], fb), pc);
          ctx.moveTo(pa.x, pa.y); ctx.lineTo(pc.x, pc.y);
        }
      }
      ctx.lineWidth = Math.max(0.6, 0.12 * cam.f / pa.d); ctx.stroke();
      /* 線路の下の受け台 */
      cam.proj(A.top[0], A.top[1], A.top[2], pa); cam.proj(B.top[0], B.top[1], B.top[2], pb);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y);
      ctx.lineWidth = Math.max(0.8, 0.3 * cam.f / pa.d); ctx.strokeStyle = fp.sup[0]; ctx.stroke();
    }
  };

  /* ---------- 影（地面） ---------- */
  D.drawShadows = function (ctx, trains) {
    var W = cam.W, H = cam.H, i, sh = D.trackShadow, n = sh.length / 3;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(28,48,18,0.22)';
    /* 線路の影：奥行きで太さを分けてまとめて描く */
    var bins = [6, 12, 24, 48, 96, 192, 1e9];
    var paths = [];
    for (var b = 0; b < bins.length; b++) paths.push([]);
    var prev = null;
    for (i = 0; i <= n; i++) {
      var ii = i % n;
      cam.proj(sh[ii * 3], sh[ii * 3 + 1], sh[ii * 3 + 2], pa);
      var cur = { x: pa.x, y: pa.y, d: pa.d };
      if (prev && prev.d > 1 && cur.d > 1 && !(Math.max(prev.x, cur.x) < -40 || Math.min(prev.x, cur.x) > W + 40 || Math.max(prev.y, cur.y) < -40 || Math.min(prev.y, cur.y) > H + 40)) {
        var dd = (prev.d + cur.d) * 0.5;
        for (b = 0; b < bins.length; b++) if (dd < bins[b]) break;
        paths[b].push(prev.x, prev.y, cur.x, cur.y);
      }
      prev = cur;
    }
    for (b = 0; b < bins.length; b++) {
      var P = paths[b]; if (!P.length) continue;
      var dref = b === 0 ? 4 : (bins[b - 1] + Math.min(bins[b], bins[b - 1] * 2)) * 0.5;
      ctx.beginPath();
      for (i = 0; i < P.length; i += 4) { ctx.moveTo(P[i], P[i + 1]); ctx.lineTo(P[i + 2], P[i + 3]); }
      ctx.lineWidth = Math.max(0.8, 1.5 * cam.f / dref); ctx.stroke();
    }
    /* 支柱の影 */
    ctx.beginPath();
    var L = D.supShadow, wsum = 0, cnt = 0;
    for (i = 0; i < L.length; i++) {
      var a = L[i][0], c = L[i][1];
      cam.proj(a[0], 0.02, a[2], pa); cam.proj(c[0], c[1], c[2], pb);
      if (pa.d < 1 || pb.d < 1) continue;
      if (Math.max(pa.x, pb.x) < -40 || Math.min(pa.x, pb.x) > W + 40 || Math.max(pa.y, pb.y) < -40 || Math.min(pa.y, pb.y) > H + 40) continue;
      ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); wsum += 0.6 * cam.f / ((pa.d + pb.d) / 2); cnt++;
    }
    if (cnt) { ctx.lineWidth = Math.max(0.7, wsum / cnt); ctx.strokeStyle = 'rgba(28,48,18,0.2)'; ctx.stroke(); }
    /* 列車の影 */
    ctx.fillStyle = 'rgba(28,48,18,0.26)';
    for (var t = 0; t < trains.length; t++) for (var c2 = 0; c2 < TN.cars; c2++) {
      var o = TR.at(trains[t].carS(c2), fr);
      ctx.beginPath();
      var corners = [[1.1, 0.8], [1.1, -0.8], [-1.1, -0.8], [-1.1, 0.8]], ok = true;
      for (var q = 0; q < 4; q++) {
        var p3 = U.comb(o.p, corners[q][0], o.t, corners[q][1], o.s, 0.8, o.u), gp = groundShadow(p3);
        cam.proj(gp[0], 0.02, gp[2], pa); if (pa.d < 1) ok = false;
        if (q === 0) ctx.moveTo(pa.x, pa.y); else ctx.lineTo(pa.x, pa.y);
      }
      if (ok) ctx.fill();
    }
  };
  var fr = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] };
})(window);
