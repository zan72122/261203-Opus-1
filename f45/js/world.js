/* ヘリコプター — 遊びの世界：池・山・小屋・届けマット・木箱・バケツ・りんご・虹・ひまわり・水たまり */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, DEG = U.DEG, TAU = U.TAU;
  var PZ = HL.PAD_Z;
  var W = HL.world = {
    items: [], apples: [], ripples: [], puddles: [],
    hill: 0, green: 0, flood: 0, wetHill: 0,      /* 山：0 かわいた 1 緑 2 花 / あふれた水 */
    garden: 0, gardenA: 0,                         /* 花だん：ひまわりの大きさ */
    stack: 0, stackA: 0,                           /* 小屋の横に届いた箱 */
    rainbow: { a: 0, k: 1, t: 0, hold: 0 }, door: 0, doorT: 0, fish: null, hint: null, hintA: 0,
    ver: 0
  };
  /* 置き場所（見る人のまわりの弧の上） */
  var POND = W.POND = { x: 18, z: 42, rx: 7.0, rz: 5.0 };
  var HILL = W.HILL = { x: -29, z: 60, R: 12, H: 7 };
  var HOUSE = W.HOUSE = { x: -15, z: 46, w: 6, d: 5, wall: 3.0, ridge: 5.3 };
  var MAT = W.MAT = { x: -10.5, z: 40, s: 1.8 };
  var CRATE_HOME = W.CRATE_HOME = { x: 10, z: 35 };
  var BUCKET_HOME = W.BUCKET_HOME = { x: 12.5, z: 31.5 };
  var SOCK = W.SOCK = { x: 10.5, z: 47 };
  W.CRATE_HANG = 1.8; W.BUCKET_HANG = 1.55;
  /* 山に水をまく所（見る人の側の中腹） */
  (function () { var d = Math.hypot(HILL.x, HILL.z); HILL.px = HILL.x - HILL.x / d * 3; HILL.pz = HILL.z - HILL.z / d * 3; })();

  var lit = function (b, d, o) { return HL.land.lit(b, d, o); };
  var P = {}, Q = {}, R1 = {}, C = [0, 0, 0], C2 = [0, 0, 0];

  /* ---------- 高さ ---------- */
  W.hillH = function (x, z) {
    var dx = x - HILL.x, dz = z - HILL.z, r2 = (dx * dx + dz * dz) / (HILL.R * HILL.R);
    if (r2 >= 1) return 0;
    var q = 1 - r2; return HILL.H * q * q;
  };
  W.inPond = function (x, z, m) {
    m = m || 0;
    var a = (x - POND.x) / (POND.rx + m), b = (z - POND.z) / (POND.rz + m);
    return a * a + b * b < 1;
  };
  W.onPad = function (x, z) { return Math.abs(x) < 7.5 && Math.abs(z - PZ) < 7.5; };
  W.onMat = function (x, z, m) { m = m || 0; return Math.abs(x - MAT.x) < MAT.s + m && Math.abs(z - MAT.z) < MAT.s + m; };
  W.inHouse = function (x, z, m) {
    m = m || 0;
    return Math.abs(x - HOUSE.x) < HOUSE.w / 2 + m && Math.abs(z - HOUSE.z) < HOUSE.d / 2 + m;
  };
  W.roofH = function (x, z) {
    var u = Math.abs(z - HOUSE.z) / (HOUSE.d / 2 + 0.4);
    return HOUSE.wall + (HOUSE.ridge - HOUSE.wall) * U.clamp(1 - u, 0, 1);
  };
  /* 荷物の下の地面（池では少し沈む） */
  W.floorLoad = function (x, z) {
    if (W.inPond(x, z, -0.3)) return -0.5;
    if (W.inHouse(x, z, 0.3)) return W.roofH(x, z) + 0.1;
    var h = W.hillH(x, z);
    if (h > 0) return h;
    return W.onPad(x, z) ? 0.15 : 0;
  };
  /* ヘリのスキッドが下りられる高さ（池・屋根・山の上には下りない） */
  W.heliFloor = function (x, z) {
    if (W.inPond(x, z, 1.5)) return 1.6;
    if (W.inHouse(x, z, 2.5)) return W.roofH(x, z) + 1.4;
    var h = W.hillH(x, z);
    if (h > 0.05) return h + 0.9;
    return 0;
  };
  W.canLand = function (x, z) { return !W.inPond(x, z, 1.5) && !W.inHouse(x, z, 2.5) && W.hillH(x, z) < 0.05 && !W.onMat(x, z, 2.5); };

  /* ---------- はじめ・新しい日 ---------- */
  W.init = function () {
    var r = U.rng(5150), i;
    /* 山の表面の点（草・花） */
    this.hillPts = [];
    for (i = 0; i < 190; i++) {
      var u = Math.sqrt(r()) * 0.97, a = r() * TAU;
      var x = HILL.x + Math.cos(a) * u * HILL.R, z = HILL.z + Math.sin(a) * u * HILL.R, y = this.hillH(x, z);
      this.hillPts.push({ x: x, y: y, z: z, nx: Math.cos(a), nz: Math.sin(a), u: u, c: (r() * 4) | 0, f: r() < 0.45, k: r() });
    }
    /* 池のふち（でこぼこ） */
    this.pondR = [];
    for (i = 0; i < 36; i++) this.pondR.push(1 + 0.07 * (U.noise1(i * 0.7 + 11) - 0.5) * 2);
    this.lily = [];
    for (i = 0; i < 6; i++) {
      var la = r() * TAU, lu = 0.35 + r() * 0.5;
      this.lily.push([POND.x + Math.cos(la) * POND.rx * lu, POND.z + Math.sin(la) * POND.rz * lu, 0.35 + r() * 0.25, r() * TAU, r() < 0.4]);
    }
    this.reeds = [];
    for (i = 0; i < 26; i++) {
      var ra = -Math.PI * 0.05 + r() * Math.PI * 1.1, rr = 1.02 + r() * 0.1;
      this.reeds.push([POND.x + Math.cos(ra) * POND.rx * rr, POND.z + Math.sin(ra) * POND.rz * rr, 0.9 + r() * 0.9, (r() - 0.5) * 0.3, r() < 0.4]);
    }
    /* ひまわりの位置 */
    this.flowers = [];
    for (i = 0; i < 7; i++) this.flowers.push({ x: HOUSE.x - HOUSE.w / 2 + 0.6 + i * 0.8 + (r() - 0.5) * 0.2, z: HOUSE.z - HOUSE.d / 2 - 0.7 - r() * 0.3, h: 0.75 + r() * 0.35, ph: r() * TAU, need: i < 3 ? 1 : i < 5 ? 2 : 3 });
    this.reset();
  };
  W.newItem = function (kind, x, z) {
    var hang = kind === 'crate' ? W.CRATE_HANG : W.BUCKET_HANG;
    return { kind: kind, x: x, y: W.floorLoad(x, z) + hang, z: z, vx: 0, vy: 0, vz: 0, ux: 0, uy: 1, uz: 0,
      yaw: kind === 'crate' ? 0.35 : 0, st: 'ground', apples: 6, wet: 0, shiny: false, water: 0, chute: 0,
      lean: 0, hang: hang, cool: 0, lifted: 0, pop: 0, rattle: 0, home: { x: x, z: z }, tug: 0 };
  };
  W.reset = function () {
    this.items = [this.newItem('crate', CRATE_HOME.x, CRATE_HOME.z), this.newItem('bucket', BUCKET_HOME.x, BUCKET_HOME.z)];
    this.crate = this.items[0]; this.bucket = this.items[1];
    this.apples.length = 0; this.ripples.length = 0; this.puddles.length = 0;
    this.flood = 0; this.wetHill = 0; this.rainbow.a = 0; this.rainbow.hold = 0; this.door = 0; this.doorT = 0;
    this.fish = null; this.respawn = 0; this.delivering = null;
    this.green = this.hill >= 1 ? 1 : 0; this.gardenA = this.garden; this.stackA = this.stack;
    this.ver++;
  };

  /* ---------- 動かす ---------- */
  W.update = function (dt, wind) {
    var i, rb = this.rainbow;
    this.green = U.damp(this.green, this.hill >= 1 ? 1 : 0, 0.7, dt);
    this.gardenA = U.damp(this.gardenA, this.garden, 0.9, dt);
    this.wetHill = Math.max(0, this.wetHill - dt * 0.08);
    if (rb.hold > 0) { rb.hold -= dt; rb.a = Math.min(1, rb.a + dt / 2.5); }
    else rb.a = Math.max(0, rb.a - dt / 6);
    rb.t += dt;
    /* あふれた水はだんだん乾く */
    if (this.flood > 0) this.flood = Math.max(0, this.flood - dt / 70);
    /* 小屋のドア */
    if (this.doorT > 0) { this.doorT -= dt; this.door = Math.min(1, this.door + dt * 1.6); }
    else this.door = Math.max(0, this.door - dt * 0.8);
    /* 波紋 */
    for (i = this.ripples.length - 1; i >= 0; i--) { var q = this.ripples[i]; q.t += dt; if (q.t > q.life) this.ripples.splice(i, 1); }
    for (i = this.puddles.length - 1; i >= 0; i--) { var pd = this.puddles[i]; pd.life -= dt * (pd.dry || 1); if (pd.life <= 0) this.puddles.splice(i, 1); }
    /* 魚 */
    if (this.fish) { this.fish.t += dt; if (this.fish.t > 1.2) this.fish = null; }
    /* ころがるりんご */
    for (i = this.apples.length - 1; i >= 0; i--) {
      var a = this.apples[i];
      a.t += dt;
      if (a.st === 'hop') {
        var tg = a.to, u = Math.min(1, a.t / a.dur);
        var tx = tg.x, ty = tg.y - (tg.hang || 0) + 0.95, tz = tg.z;
        a.x = U.lerp(a.sx, tx, u); a.z = U.lerp(a.sz, tz, u);
        a.y = U.lerp(a.sy, ty, u) + Math.sin(u * Math.PI) * a.hop;
        if (u >= 1) { tg.apples = Math.min(6, tg.apples + 1); this.apples.splice(i, 1); if (W.onApple) W.onApple(tg, a); }
        continue;
      }
      a.vy -= 9.8 * dt;
      a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
      var fl = this.floorLoad(a.x, a.z) + 0.11;
      if (this.inPond(a.x, a.z, -0.3)) fl = 0.02;
      if (a.y < fl) {
        a.y = fl;
        if (a.vy < -1.2) { a.vy = -a.vy * 0.3; } else a.vy = 0;
        var fr = Math.exp(-(this.inPond(a.x, a.z, -0.3) ? 3 : 1.6) * dt);
        a.vx *= fr; a.vz *= fr;
      }
      a.spin += Math.hypot(a.vx, a.vz) * dt / 0.11;
      a.rest = a.t > 2 && Math.abs(a.vy) < 0.01 && Math.hypot(a.vx, a.vz) < 0.15;
    }
    /* 届いた箱を小屋の横へ */
    this.stackA = U.damp(this.stackA, this.stack, 2.5, dt);
    /* ふわっと出てくる箱 */
    for (i = 0; i < this.items.length; i++) { var it = this.items[i]; if (it.pop > 0) it.pop = Math.max(0, it.pop - dt * 1.5); if (it.rattle > 0) it.rattle = Math.max(0, it.rattle - dt * 2); }
    /* えんとつのけむり */
    this.smokeT = (this.smokeT || 0) - dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.55 + Math.random() * 0.4;
      HL.fx.puff(HOUSE.x + 1.4, HOUSE.ridge + 1.3, HOUSE.z + 0.9, 1, 0.35, false);
    }
    /* 合図 */
    this.hintA = U.damp(this.hintA, this.hint ? 1 : 0, 2, dt);
  };

  W.ripple = function (x, z, size, life) {
    this.ripples.push({ x: x, z: z, t: 0, s: size || 3, life: life || 1.6 });
    if (this.ripples.length > 14) this.ripples.shift();
  };
  W.puddle = function (x, z, r) {
    for (var i = 0; i < this.puddles.length; i++) {
      var p = this.puddles[i];
      if (Math.hypot(p.x - x, p.z - z) < p.r) { p.r = Math.min(3.2, p.r + r * 0.4); p.life = Math.min(40, p.life + 12); return; }
    }
    this.puddles.push({ x: x, z: z, r: r, life: 30, max: 30, ph: Math.random() * TAU });
    if (this.puddles.length > 8) this.puddles.shift();
  };
  W.spillApples = function (it, n, sp) {
    n = Math.min(n, it.apples);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, s = (sp || 2) * (0.6 + Math.random() * 0.6);
      this.apples.push({ x: it.x, y: it.y - it.hang + 1.0, z: it.z, vx: Math.cos(a) * s, vy: 1.5 + Math.random() * 2, vz: Math.sin(a) * s * 0.7,
        st: 'roll', t: 0, spin: 0, shiny: it.shiny, home: it });
    }
    it.apples -= n;
    return n;
  };
  W.hopApple = function (a, to) {
    a.st = 'hop'; a.t = 0; a.sx = a.x; a.sy = a.y; a.sz = a.z; a.to = to;
    var d = Math.hypot(to.x - a.x, to.z - a.z);
    a.dur = 0.45 + Math.min(0.5, d * 0.06); a.hop = 1.2 + d * 0.15;
  };

  /* ================= 描く ================= */
  function sunL(out) {
    var e = HL.sky.env, ce = Math.cos(e.sunEl);
    out[0] = Math.sin(e.sunAz) * ce; out[1] = Math.max(0.25, Math.sin(e.sunEl)); out[2] = Math.cos(e.sunAz) * ce;
    var l = Math.hypot(out[0], out[1], out[2]); out[0] /= l; out[1] /= l; out[2] /= l;
    return out;
  }
  var SL = [0, 0, 0];
  function shadeK(nx, ny, nz) { return 0.72 + 0.38 * Math.max(0, nx * SL[0] + ny * SL[1] + nz * SL[2]) + 0.08 * ny; }

  /* ---------- 止まっている絵（池・マット）：land.js の背景といっしょにとっておく ---------- */
  var PT = [];
  function ellipsePts(cx, cz, rx, rz, n, rad, y) {
    PT.length = 0;
    for (var i = 0; i < n; i++) { var a = i / n * TAU, k = rad ? rad[i % rad.length] : 1; PT.push(cx + Math.cos(a) * rx * k, y || 0, cz + Math.sin(a) * rz * k); }
    return PT;
  }
  W.drawStatic = function (ctx) {
    var e = HL.sky.env, d = 40, i;
    /* 池：ふちの土 → 水（空が映る） → 光 */
    HL.fillPoly(ctx, ellipsePts(POND.x, POND.z, POND.rx * 1.16, POND.rz * 1.2, 36, this.pondR), U.rgb(lit([116, 120, 72], d)));
    HL.fillPoly(ctx, ellipsePts(POND.x, POND.z, POND.rx * 1.06, POND.rz * 1.08, 36, this.pondR), U.rgb(lit([92, 96, 66], d)));
    cam.proj(POND.x, 0, POND.z + POND.rz, P); cam.proj(POND.x, 0, POND.z - POND.rz, Q);
    var gr = ctx.createLinearGradient(0, P.y, 0, Q.y);
    U.mix(e.hor, [70, 110, 120], 0.35, C); gr.addColorStop(0, U.rgb(C));
    U.mix(e.mid, [40, 80, 96], 0.45, C); gr.addColorStop(0.6, U.rgb(C));
    U.mix(e.top, [30, 64, 80], 0.55, C); gr.addColorStop(1, U.rgb(C));
    HL.fillPoly(ctx, ellipsePts(POND.x, POND.z, POND.rx, POND.rz, 36, this.pondR, 0.01), gr);
    /* 空の光の帯 */
    ctx.save();
    HL.polyPath(ctx, ellipsePts(POND.x, POND.z, POND.rx, POND.rz, 36, this.pondR, 0.01)); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,' + (0.18 * e.light).toFixed(3) + ')';
    HL.polyPath(ctx, [POND.x - 3.5, 0.01, POND.z + 1.4, POND.x + 4.5, 0.01, POND.z + 2.4, POND.x + 4.5, 0.01, POND.z + 2.8, POND.x - 3.5, 0.01, POND.z + 1.8]); ctx.fill();
    ctx.restore();
    /* はすの葉 */
    for (i = 0; i < this.lily.length; i++) {
      var L = this.lily[i];
      cam.proj(L[0], 0.02, L[1], P);
      var rr = L[2] * P.s, ry = rr * Math.max(0.12, HL.EYE / Math.max(1, P.z));
      ctx.fillStyle = U.rgb(lit([74, 128, 64], d));
      ctx.beginPath(); ctx.ellipse(P.x, P.y, rr, ry, 0, L[3], L[3] + TAU * 0.9); ctx.lineTo(P.x, P.y); ctx.closePath(); ctx.fill();
      if (L[4]) { ctx.fillStyle = U.rgb(lit([250, 210, 226], d)); ctx.beginPath(); ctx.ellipse(P.x + rr * 0.2, P.y - ry * 0.6, rr * 0.28, rr * 0.2, 0, 0, TAU); ctx.fill(); }
    }
    /* あし（奥のふち） */
    ctx.strokeStyle = U.rgb(lit([96, 126, 58], d)); ctx.lineWidth = 1.4;
    ctx.beginPath();
    var heads = [];
    for (i = 0; i < this.reeds.length; i++) {
      var R = this.reeds[i];
      cam.proj(R[0], 0, R[1], P); cam.proj(R[0] + R[3], R[2], R[1], Q);
      ctx.moveTo(P.x, P.y); ctx.quadraticCurveTo(P.x, (P.y + Q.y) / 2, Q.x, Q.y);
      if (R[4]) heads.push(Q.x, Q.y, P.s);
    }
    ctx.stroke();
    ctx.fillStyle = U.rgb(lit([110, 76, 46], d));
    for (i = 0; i < heads.length; i += 3) { ctx.beginPath(); ctx.ellipse(heads[i], heads[i + 1] + 0.1 * heads[i + 2], 0.05 * heads[i + 2] + 1, 0.16 * heads[i + 2], 0, 0, TAU); ctx.fill(); }
    /* 届けマット：緑の四角に白い輪と箱の形 */
    var s = MAT.s;
    HL.fillPoly(ctx, [MAT.x - s, 0.02, MAT.z - s, MAT.x + s, 0.02, MAT.z - s, MAT.x + s, 0.02, MAT.z + s, MAT.x - s, 0.02, MAT.z + s], U.rgb(lit([66, 150, 96], 35)));
    var A = [], B = [];
    for (i = 0; i < 32; i++) { var a = i / 32 * TAU; A.push(MAT.x + Math.cos(a) * s * 0.86, 0.025, MAT.z + Math.sin(a) * s * 0.86); }
    for (i = 31; i >= 0; i--) { var b = i / 32 * TAU; B.push(MAT.x + Math.cos(b) * s * 0.7, 0.025, MAT.z + Math.sin(b) * s * 0.7); }
    ctx.beginPath(); HL.polyPath(ctx, A, true); HL.polyPath(ctx, B, true);
    ctx.fillStyle = U.rgb(lit([240, 244, 236], 35)); ctx.fill();
    var c = 0.42;
    HL.fillPoly(ctx, [MAT.x - c, 0.03, MAT.z - c * 0.8, MAT.x + c, 0.03, MAT.z - c * 0.8, MAT.x + c, 0.03, MAT.z + c * 0.8, MAT.x - c, 0.03, MAT.z + c * 0.8], U.rgb(lit([240, 244, 236], 35)));
  };

  /* ---------- 池の波紋・魚・水たまり ---------- */
  W.drawWater = function (ctx) {
    var i, e = HL.sky.env;
    for (i = 0; i < this.puddles.length; i++) {
      var pd = this.puddles[i], k = Math.min(1, pd.life / 8), r = pd.r * (0.6 + 0.4 * k);
      U.mix(e.mid, [120, 150, 170], 0.3, C);
      HL.fillPoly(ctx, ellipsePts(pd.x, pd.z, r, r * 0.8, 16, null, 0.02), U.rgb(C, 0.55 * k));
      HL.fillPoly(ctx, ellipsePts(pd.x - r * 0.15, pd.z + r * 0.1, r * 0.5, r * 0.2, 12, null, 0.025), 'rgba(255,255,255,' + (0.25 * k).toFixed(3) + ')');
    }
    if (this.ripples.length) {
      ctx.lineWidth = 1.5;
      for (i = 0; i < this.ripples.length; i++) {
        var q = this.ripples[i], u = q.t / q.life, rr = 0.3 + q.s * u;
        ctx.strokeStyle = 'rgba(235,245,255,' + (0.55 * (1 - u)).toFixed(3) + ')';
        HL.polyPath(ctx, ellipsePts(q.x, q.z, rr, rr, 20, null, 0.02)); ctx.stroke();
      }
    }
    if (this.fish) {
      var f = this.fish, t = f.t / 1.2, fx = f.x + (t - 0.5) * 1.6, fy = Math.sin(t * Math.PI) * 1.1;
      cam.proj(fx, fy, f.z, P);
      var ang = Math.atan2(-Math.cos(t * Math.PI) * 1.1 * Math.PI, 1.6) ;
      ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(-ang);
      var s = P.s;
      ctx.fillStyle = U.rgb(lit([250, 140, 50], 30));
      ctx.beginPath(); ctx.ellipse(0, 0, 0.32 * s, 0.12 * s, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-0.28 * s, 0); ctx.lineTo(-0.48 * s, -0.12 * s); ctx.lineTo(-0.48 * s, 0.12 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#20242a'; ctx.beginPath(); ctx.arc(0.18 * s, -0.03 * s, Math.max(1, 0.025 * s), 0, TAU); ctx.fill();
      ctx.restore();
    }
  };

  /* ---------- 合図の輪（地面の上に） ---------- */
  W.drawHint = function (ctx) {
    var h = this.hint, a = this.hintA;
    if (!h || a < 0.02) return;
    var t = HL.time;
    for (var k = 0; k < 2; k++) {
      var ph = (t * 0.6 + k * 0.5) % 1, r = h.r * (0.75 + ph * 0.8);
      ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.6 * (1 - ph)).toFixed(3) + ')';
      ctx.lineWidth = 2 + 3 * (1 - ph);
      HL.polyPath(ctx, ellipsePts(h.x, h.z, r, r, 28, null, (h.y || 0) + 0.05)); ctx.stroke();
    }
    /* 上で小さくはねる黄色い矢じるし（文字なしの「ここ」） */
    cam.proj(h.x, this.hillH(h.x, h.z) + (h.y || 0) + 2.4, h.z, Q);
    if (Q.z < 1) return;
    var sz = U.clamp(0.55 * Q.s, 13, 30), by = Q.y - Math.abs(Math.sin(t * 3.2)) * sz * 0.8;
    ctx.globalAlpha = Math.min(1, a * 1.2);
    ctx.beginPath();
    ctx.moveTo(Q.x - sz * 0.62, by - sz * 0.55); ctx.quadraticCurveTo(Q.x, by - sz * 0.35, Q.x + sz * 0.62, by - sz * 0.55);
    ctx.lineTo(Q.x + sz * 0.1, by + sz * 0.42); ctx.quadraticCurveTo(Q.x, by + sz * 0.55, Q.x - sz * 0.1, by + sz * 0.42); ctx.closePath();
    ctx.fillStyle = '#ffd64a'; ctx.fill();
    ctx.lineWidth = Math.max(2, sz * 0.12); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
    ctx.globalAlpha = 1;
  };

  /* ---------- 虹 ---------- */
  var RB = [[0, 'rgba(150,80,220,0)'], [0.1, 'rgba(150,80,220,1)'], [0.24, 'rgba(70,110,240,1)'], [0.38, 'rgba(60,190,120,1)'],
    [0.52, 'rgba(250,230,70,1)'], [0.67, 'rgba(255,160,50,1)'], [0.82, 'rgba(240,70,60,1)'], [1, 'rgba(240,70,60,0)']];
  function arcBand(ctx, cx, cy, r0, r1, rev) {
    var gr = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
    for (var i = 0; i < RB.length; i++) gr.addColorStop(rev ? 1 - RB[i][0] : RB[i][0], RB[i][1]);
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(cx, cy, r1, Math.PI, TAU); ctx.arc(cx, cy, r0, TAU, Math.PI, true); ctx.closePath(); ctx.fill();
  }
  W.drawRainbow = function (ctx) {
    var rb = this.rainbow;
    if (rb.a < 0.01) return;
    cam.proj(HILL.x, -2, HILL.z + 4, P);
    if (P.z < 5) return;
    var r = HILL.R * 1.55 * P.s, e = HL.sky.env;
    var a = rb.a * (0.5 + 0.12 * Math.sin(rb.t * 0.8)) * (1 - 0.5 * U.smooth(1.0, 1.3, e.tod)) * rb.amp;
    ctx.save();
    ctx.globalAlpha = Math.min(1, a);
    arcBand(ctx, P.x, P.y, r * 0.86, r, false);
    if (rb.k > 1) { ctx.globalAlpha = Math.min(1, a * 0.45); arcBand(ctx, P.x, P.y, r * 1.12, r * 1.24, true); }
    ctx.restore();
  };

  /* ---------- 山 ---------- */
  var HPT = [], HULL = [];
  function hull(pts) {
    var n = pts.length / 2, idx = [], i;
    for (i = 0; i < n; i++) idx.push(i);
    idx.sort(function (a, b) { return pts[a * 2] - pts[b * 2] || pts[a * 2 + 1] - pts[b * 2 + 1]; });
    function cross(o, a, b) { return (pts[a * 2] - pts[o * 2]) * (pts[b * 2 + 1] - pts[o * 2 + 1]) - (pts[a * 2 + 1] - pts[o * 2 + 1]) * (pts[b * 2] - pts[o * 2]); }
    var lo = [], up = [];
    for (i = 0; i < n; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], idx[i]) <= 0) lo.pop(); lo.push(idx[i]); }
    for (i = n - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], idx[i]) <= 0) up.pop(); up.push(idx[i]); }
    lo.pop(); up.pop();
    HULL.length = 0;
    var all = lo.concat(up);
    for (i = 0; i < all.length; i++) HULL.push(pts[all[i] * 2], pts[all[i] * 2 + 1]);
    return HULL;
  }
  var US = [0, 0.18, 0.34, 0.48, 0.6, 0.7, 0.8, 0.88, 0.95, 1];
  W.hillHull = [];
  W.drawHill = function (ctx) {
    var i, j, e = HL.sky.env;
    cam.proj(HILL.x, 0, HILL.z, P);
    if (P.z < 5) { this.hillHull.length = 0; return; }
    var dist = P.z;
    HPT.length = 0;
    for (i = 0; i < US.length; i++) {
      var u = US[i], y = HILL.H * Math.pow(1 - u * u, 2), nn = i === 0 ? 1 : 30;
      for (j = 0; j < nn; j++) {
        var a = j / nn * TAU;
        cam.proj(HILL.x + Math.cos(a) * u * HILL.R, y, HILL.z + Math.sin(a) * u * HILL.R, Q);
        if (Q.z > 1) HPT.push(Q.x, Q.y);
      }
    }
    var hl = hull(HPT);
    this.hillHull = hl.slice();
    var miny = 1e9, maxy = -1e9, minx = 1e9, maxx = -1e9;
    for (i = 0; i < hl.length; i += 2) { miny = Math.min(miny, hl[i + 1]); maxy = Math.max(maxy, hl[i + 1]); minx = Math.min(minx, hl[i]); maxx = Math.max(maxx, hl[i]); }
    /* 色：かわいた土 → 緑 */
    var dry = [176, 164, 104], grn = this.hill >= 2 ? [92, 150, 62] : [104, 154, 66];
    U.mix(dry, grn, this.green, C);
    if (this.wetHill > 0) U.mix(C, U.mul(C, 0.78, C2), Math.min(1, this.wetHill), C);
    var top = lit(U.mul(C, 1.1, C2), dist, [0, 0, 0]), bot = lit(U.mul(C, 0.86, C2), dist, [0, 0, 0]);
    var gr = ctx.createLinearGradient(0, miny, 0, maxy);
    gr.addColorStop(0, U.rgb(top)); gr.addColorStop(1, U.rgb(bot));
    ctx.beginPath(); ctx.moveTo(hl[0], hl[1]);
    for (i = 2; i < hl.length; i += 2) ctx.lineTo(hl[i], hl[i + 1]);
    ctx.closePath();
    ctx.fillStyle = gr; ctx.fill();
    ctx.save(); ctx.clip();
    /* 横から日が当たる */
    var sg = ctx.createLinearGradient(minx, 0, maxx, 0);
    sg.addColorStop(0, 'rgba(255,250,230,' + (0.16 * e.light).toFixed(3) + ')'); sg.addColorStop(0.45, 'rgba(255,255,255,0)');
    sg.addColorStop(1, 'rgba(20,30,20,0.2)');
    ctx.fillStyle = sg; ctx.fillRect(minx, miny, maxx - minx, maxy - miny);
    /* 草・花 */
    var pts = this.hillPts, tuftC = this.green > 0.5 ? lit([70, 120, 48], dist, [0, 0, 0]) : lit([160, 140, 92], dist, [0, 0, 0]);
    var lightC = this.green > 0.5 ? lit([140, 186, 92], dist, [0, 0, 0]) : lit([214, 196, 140], dist, [0, 0, 0]);
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = U.rgb(pass ? lightC : tuftC); ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (i = 0; i < pts.length; i++) {
        var p = pts[i]; if ((p.k < 0.5) !== (pass === 0)) continue;
        cam.proj(p.x, p.y, p.z, Q); if (Q.z < 1) continue;
        var tx = -p.x, tz = -p.z;   /* 見る人の方を向いている面だけ */
        if (p.nx * tx + p.nz * tz < -0.35 * Math.hypot(tx, tz) && p.u > 0.25) continue;
        var hh = 0.35 * Q.s;
        ctx.moveTo(Q.x, Q.y); ctx.lineTo(Q.x - hh * 0.3, Q.y - hh);
        ctx.moveTo(Q.x, Q.y); ctx.lineTo(Q.x + hh * 0.3, Q.y - hh * 0.9);
      }
      ctx.stroke();
    }
    if (this.hill >= 2 && this.green > 0.5) {
      var FC = [[255, 255, 250], [255, 220, 70], [255, 150, 190], [190, 160, 255]];
      for (var c = 0; c < 4; c++) {
        ctx.fillStyle = U.rgb(lit(FC[c], dist));
        ctx.beginPath();
        for (i = 0; i < pts.length; i++) {
          p = pts[i]; if (!p.f || p.c !== c) continue;
          tx = -p.x; tz = -p.z;
          if (p.nx * tx + p.nz * tz < -0.35 * Math.hypot(tx, tz) && p.u > 0.25) continue;
          cam.proj(p.x, p.y + 0.3, p.z, Q);
          var fr = Math.max(1.2, 0.16 * Q.s);
          ctx.moveTo(Q.x + fr, Q.y); ctx.arc(Q.x, Q.y, fr, 0, TAU);
        }
        ctx.fill();
      }
    }
    ctx.restore();
    /* あふれた水：上から流れて、ふもとに水たまり */
    if (this.flood > 0.01) {
      /* 小屋にかくれない右手前へ流す */
      var a0 = Math.atan2(-HILL.z, -HILL.x) - 0.2, fk = U.clamp(this.flood * 1.4, 0, 1);
      ctx.strokeStyle = 'rgba(150,200,240,' + (0.85 * fk).toFixed(3) + ')';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (i = 0; i <= 14; i++) {
        var uu = 0.05 + i / 14 * 0.97, aa = a0 + 0.12 * Math.sin(uu * 9 + 1);
        var fx = HILL.x + Math.cos(aa) * uu * HILL.R, fz = HILL.z + Math.sin(aa) * uu * HILL.R;
        cam.proj(fx, this.hillH(fx, fz) + 0.05, fz, Q);
        if (i === 0) ctx.moveTo(Q.x, Q.y); else ctx.lineTo(Q.x, Q.y);
      }
      ctx.lineWidth = Math.max(2, 0.5 * P.s * fk); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * fk).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 0.15 * P.s); ctx.stroke();
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
      var px = HILL.x + Math.cos(a0) * HILL.R * 1.12, pz = HILL.z + Math.sin(a0) * HILL.R * 1.12;
      U.mix(e.mid, [110, 150, 180], 0.35, C);
      HL.fillPoly(ctx, ellipsePts(px, pz, 4.2 * fk, 2.6 * fk, 20, null, 0.02), U.rgb(C, 0.8));
      HL.fillPoly(ctx, ellipsePts(px - 0.6, pz + 0.4, 2.2 * fk, 0.6 * fk, 12, null, 0.025), 'rgba(255,255,255,' + (0.3 * fk).toFixed(3) + ')');
      this.floodPt = { x: px, z: pz };
    }
  };

  /* ---------- 小屋（届け先） ---------- */
  var HB = [];
  W.houseBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  W.drawHouse = function (ctx) {
    var h = HOUSE, x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, z0 = h.z - h.d / 2, z1 = h.z + h.d / 2, wl = h.wall, rd = h.ridge, d = 45, e = HL.sky.env;
    cam.proj(h.x, 0, h.z, P);
    if (P.z < 5) return;
    sunL(SL);
    var wallC = [236, 222, 196], roofC = [176, 70, 56], woodC = [150, 104, 64];
    /* 左の壁と三角 */
    var sideK = shadeK(-1, 0, 0), frontK = shadeK(0, 0, -1);
    HL.fillPoly(ctx, [x0, 0, z0, x0, 0, z1, x0, wl, z1, x0, rd, h.z, x0, wl, z0], U.rgb(lit(U.mul(wallC, sideK, C2), d)));
    /* 前の壁 */
    HL.fillPoly(ctx, [x0, 0, z0, x1, 0, z0, x1, wl, z0, x0, wl, z0], U.rgb(lit(U.mul(wallC, frontK, C2), d)));
    /* 木の柱 */
    ctx.strokeStyle = U.rgb(lit(woodC, d)); ctx.lineWidth = Math.max(1, 0.12 * P.s);
    ctx.beginPath();
    cam.proj(x0, 0, z0, Q); ctx.moveTo(Q.x, Q.y); cam.proj(x0, wl, z0, Q); ctx.lineTo(Q.x, Q.y);
    cam.proj(x1, 0, z0, Q); ctx.moveTo(Q.x, Q.y); cam.proj(x1, wl, z0, Q); ctx.lineTo(Q.x, Q.y);
    ctx.stroke();
    /* 三角の窓（丸） */
    cam.proj(x0 - 0.01, wl + 0.9, h.z, Q);
    var night = U.smooth(0.8, 1.05, e.tod);
    ctx.fillStyle = night > 0.05 ? U.rgb(U.mix(lit([90, 120, 150], d), [255, 210, 120], night, C)) : U.rgb(lit([90, 120, 150], d));
    ctx.beginPath(); ctx.ellipse(Q.x, Q.y, 0.3 * Q.s * 0.5, 0.3 * Q.s, 0, 0, TAU); ctx.fill();
    /* えんとつ（屋根のうしろ側） */
    var cx = h.x + 1.4, cz = h.z + 0.9, cw = 0.35;
    var cy0 = rd - (rd - wl) * (cz - h.z) / (h.d / 2 + 0.4) - 0.1, cy1 = rd + 1.1;
    HL.fillPoly(ctx, [cx - cw, cy0, cz - cw, cx + cw, cy0, cz - cw, cx + cw, cy1, cz - cw, cx - cw, cy1, cz - cw], U.rgb(lit([168, 88, 70], d)));
    HL.fillPoly(ctx, [cx - cw, cy0, cz - cw, cx - cw, cy0, cz + cw, cx - cw, cy1, cz + cw, cx - cw, cy1, cz - cw], U.rgb(lit([140, 72, 58], d)));
    HL.fillPoly(ctx, [cx - cw - 0.06, cy1, cz - cw - 0.06, cx + cw + 0.06, cy1, cz - cw - 0.06, cx + cw + 0.06, cy1 + 0.15, cz - cw - 0.06, cx - cw - 0.06, cy1 + 0.15, cz - cw - 0.06], U.rgb(lit([110, 60, 50], d)));
    /* 屋根（手前の面）と、左のふち */
    var ov = 0.45;
    HL.fillPoly(ctx, [x0 - ov, wl - 0.1, z0 - ov, x1 + ov, wl - 0.1, z0 - ov, x1 + ov, rd, h.z, x0 - ov, rd, h.z], U.rgb(lit(U.mul(roofC, shadeK(0, 0.7, -0.7), C2), d)));
    ctx.strokeStyle = U.rgb(lit([120, 50, 40], d)); ctx.lineWidth = Math.max(1, 0.06 * P.s);
    ctx.beginPath();
    for (var k = 1; k < 4; k++) {
      var t = k / 4;
      cam.proj(x0 - ov, U.lerp(wl - 0.1, rd, t), U.lerp(z0 - ov, h.z, t), Q); ctx.moveTo(Q.x, Q.y);
      cam.proj(x1 + ov, U.lerp(wl - 0.1, rd, t), U.lerp(z0 - ov, h.z, t), Q); ctx.lineTo(Q.x, Q.y);
    }
    ctx.stroke();
    HL.fillPoly(ctx, [x0 - ov, wl - 0.1, z0 - ov, x0 - ov, rd, h.z, x0 - ov, rd + 0.18, h.z, x0 - ov, wl + 0.08, z0 - ov], U.rgb(lit([110, 46, 38], d)));
    HL.fillPoly(ctx, [x0 - ov, rd, h.z, x0 - ov, wl - 0.1, z1 + ov, x0 - ov, wl + 0.08, z1 + ov, x0 - ov, rd + 0.18, h.z], U.rgb(lit([110, 46, 38], d)));
    /* 窓 */
    var wx = h.x + 1.2, wy0 = 1.1, wy1 = 2.2, ww = 0.65;
    HL.fillPoly(ctx, [wx - ww, wy0, z0 - 0.02, wx + ww, wy0, z0 - 0.02, wx + ww, wy1, z0 - 0.02, wx - ww, wy1, z0 - 0.02], U.rgb(lit(woodC, d)));
    var glass = night > 0.05 ? U.mix(lit([110, 150, 190], d, [0, 0, 0]), [255, 214, 130], night, C) : lit([120, 160, 200], d, C);
    HL.fillPoly(ctx, [wx - ww + 0.1, wy0 + 0.1, z0 - 0.03, wx + ww - 0.1, wy0 + 0.1, z0 - 0.03, wx + ww - 0.1, wy1 - 0.1, z0 - 0.03, wx - ww + 0.1, wy1 - 0.1, z0 - 0.03], U.rgb(glass));
    ctx.strokeStyle = U.rgb(lit(woodC, d)); ctx.lineWidth = Math.max(1, 0.06 * P.s);
    ctx.beginPath(); cam.proj(wx, wy0, z0 - 0.04, Q); ctx.moveTo(Q.x, Q.y); cam.proj(wx, wy1, z0 - 0.04, Q); ctx.lineTo(Q.x, Q.y);
    cam.proj(wx - ww, (wy0 + wy1) / 2, z0 - 0.04, Q); ctx.moveTo(Q.x, Q.y); cam.proj(wx + ww, (wy0 + wy1) / 2, z0 - 0.04, Q); ctx.lineTo(Q.x, Q.y); ctx.stroke();
    /* ドア（届くと開く） */
    var dx0 = h.x - 1.7, dx1 = h.x - 0.6, dy = 2.1, da = this.door * 1.25;
    HL.fillPoly(ctx, [dx0, 0, z0 - 0.02, dx1, 0, z0 - 0.02, dx1, dy, z0 - 0.02, dx0, dy, z0 - 0.02], night > 0.3 ? U.rgb(U.mix([60, 40, 30], [255, 200, 120], night, C)) : U.rgb(lit([60, 44, 34], d)));
    var dw = dx1 - dx0, ex = dx0 + dw * Math.cos(da), ez = z0 - 0.02 - dw * Math.sin(da);
    HL.fillPoly(ctx, [dx0, 0, z0 - 0.03, ex, 0, ez, ex, dy, ez, dx0, dy, z0 - 0.03], U.rgb(lit(U.mul([120, 150, 90], 0.9 + 0.1 * Math.cos(da), C2), d)));
    cam.proj(dx0 + (ex - dx0) * 0.8, 1.05, z0 - 0.03 + (ez - z0) * 0.8, Q);
    ctx.fillStyle = U.rgb(lit([230, 200, 90], d)); ctx.beginPath(); ctx.arc(Q.x, Q.y, Math.max(1, 0.06 * Q.s), 0, TAU); ctx.fill();
    /* 夜の窓あかり */
    if (night > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      cam.proj(wx, (wy0 + wy1) / 2, z0, Q);
      var gr = ctx.createRadialGradient(Q.x, Q.y, 0, Q.x, Q.y, 1.6 * Q.s);
      gr.addColorStop(0, 'rgba(255,190,90,' + (0.35 * night).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = gr; ctx.fillRect(Q.x - 1.6 * Q.s, Q.y - 1.6 * Q.s, 3.2 * Q.s, 3.2 * Q.s);
      ctx.globalCompositeOperation = 'source-over';
    }
    /* 花だん（土）とひまわり */
    HL.fillPoly(ctx, [x0 + 0.2, 0.02, z0 - 1.15, x1 - 0.2, 0.02, z0 - 1.15, x1 - 0.2, 0.02, z0 - 0.35, x0 + 0.2, 0.02, z0 - 0.35], U.rgb(lit([120, 90, 62], d)));
    this.drawFlowers(ctx, d);
    /* 届いた箱（小屋のヘリポート側に積む） */
    var n = Math.min(4, Math.round(this.stackA));
    for (var s = 0; s < n; s++) {
      var bx = h.x < 0 ? x1 + 1.3 + (s % 2) * 1.45 : x0 - 1.3 - (s % 2) * 1.45, by = s >= 2 ? 0.9 : 0, bz = z0 + 1.2 + (s % 2) * 0.3;
      drawCrateBox(ctx, bx, by + 0.9, bz, 0, 1, 0, 0.1 + s * 0.2, 6, false, 0, -1);
    }
    /* さわる所の箱 */
    var B = W.houseBox; B.x0 = 1e9; B.y0 = 1e9; B.x1 = -1e9; B.y1 = -1e9;
    var corners = [x0 - ov, 0, z0 - 1.2, x1 + ov, 0, z0 - 1.2, x0 - ov, rd + 1.2, h.z, x1 + ov, rd + 1.2, h.z, x0, 0, z1];
    for (var ci = 0; ci < corners.length; ci += 3) {
      cam.proj(corners[ci], corners[ci + 1], corners[ci + 2], Q);
      B.x0 = Math.min(B.x0, Q.x); B.y0 = Math.min(B.y0, Q.y); B.x1 = Math.max(B.x1, Q.x); B.y1 = Math.max(B.y1, Q.y);
    }
  };
  W.drawFlowers = function (ctx, d) {
    var t = HL.time, n = this.gardenA, wind = HL.game ? HL.game.windNow || 0 : 0;
    for (var i = 0; i < this.flowers.length; i++) {
      var f = this.flowers[i];
      /* そだち方：0 は小さな芽 */
      var grow = U.clamp(n - f.need + 1, 0, 1);
      var hgt = 0.18 + grow * (f.h + 0.6 * U.clamp(n - 2, 0, 1)) ;
      var sway = Math.sin(t * 1.4 + f.ph) * 0.05 + wind * 0.04;
      cam.proj(f.x, 0, f.z, P); cam.proj(f.x + sway * hgt, hgt, f.z, Q);
      ctx.strokeStyle = U.rgb(lit([70, 130, 50], d)); ctx.lineWidth = Math.max(1, 0.05 * P.s);
      ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.quadraticCurveTo(P.x, (P.y + Q.y) / 2, Q.x, Q.y); ctx.stroke();
      /* 葉 */
      ctx.fillStyle = U.rgb(lit([80, 146, 58], d));
      var my = P.y + (Q.y - P.y) * 0.45, lw = 0.16 * P.s * (0.5 + grow * 0.5);
      ctx.beginPath(); ctx.ellipse(P.x + lw * 0.7, my, lw, lw * 0.4, -0.5, 0, TAU); ctx.ellipse(P.x - lw * 0.7, my + lw * 0.4, lw, lw * 0.4, 0.5, 0, TAU); ctx.fill();
      if (grow > 0.05) {
        var hr = (0.07 + 0.17 * grow) * Q.s;
        ctx.fillStyle = U.rgb(lit([255, 206, 40], d));
        ctx.beginPath();
        for (var k = 0; k < 10; k++) { var a = k / 10 * TAU + f.ph; ctx.moveTo(Q.x + Math.cos(a) * hr * 1.6 + hr * 0.45, Q.y + Math.sin(a) * hr * 1.6); ctx.ellipse(Q.x + Math.cos(a) * hr * 1.1, Q.y + Math.sin(a) * hr * 1.1, hr * 0.55, hr * 0.28, a, 0, TAU); }
        ctx.fill();
        ctx.fillStyle = U.rgb(lit([110, 70, 30], d));
        ctx.beginPath(); ctx.arc(Q.x, Q.y, hr * 0.65, 0, TAU); ctx.fill();
      }
    }
  };

  /* ---------- 木箱 ---------- */
  var BX = [], FW3 = [0, 0, 0], RT3 = [0, 0, 0], UP3 = [0, 0, 0];
  function frame(ux, uy, uz, yaw) {
    var l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    UP3[0] = ux; UP3[1] = uy; UP3[2] = uz;
    var fx = Math.cos(yaw), fz = Math.sin(yaw), dp = fx * ux + fz * uz;
    fx -= ux * dp; var fy = -uy * dp; fz -= uz * dp;
    var fl = Math.hypot(fx, fy, fz) || 1; FW3[0] = fx / fl; FW3[1] = fy / fl; FW3[2] = fz / fl;
    RT3[0] = UP3[1] * FW3[2] - UP3[2] * FW3[1]; RT3[1] = UP3[2] * FW3[0] - UP3[0] * FW3[2]; RT3[2] = UP3[0] * FW3[1] - UP3[1] * FW3[0];
  }
  var CORN = new Float32Array(24), CS = new Float32Array(16);
  var FACES = [[0, 1, 3, 2, 0], [4, 6, 7, 5, 1], [0, 4, 5, 1, 2], [2, 3, 7, 6, 3], [0, 2, 6, 4, 4], [1, 5, 7, 3, 5]];
  /* (x,y,z) はつり輪の位置（箱のふたの真ん中から 0.9 上）。apples は中のりんごの数 */
  function drawCrateBox(ctx, x, y, z, ux, uy, uz, yaw, apples, wet, shiny, slack) {
    var L = 0.65, Dd = 0.5, Hh = 0.9;
    frame(ux, uy, uz, yaw);
    var tx = x - UP3[0] * 0.9, ty = y - UP3[1] * 0.9, tz = z - UP3[2] * 0.9;
    var i, k = 0;
    for (var b = 0; b < 2; b++) for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2) {
      var cx = tx - UP3[0] * Hh * b + FW3[0] * L * sx + RT3[0] * Dd * sz;
      var cy = ty - UP3[1] * Hh * b + FW3[1] * L * sx + RT3[1] * Dd * sz;
      var cz = tz - UP3[2] * Hh * b + FW3[2] * L * sx + RT3[2] * Dd * sz;
      CORN[k * 3] = cx; CORN[k * 3 + 1] = cy; CORN[k * 3 + 2] = cz;
      cam.proj(cx, cy, cz, P); CS[k * 2] = P.x; CS[k * 2 + 1] = P.y; k++;
    }
    cam.proj(tx, ty, tz, P);
    if (P.z < 1) return;
    var s = P.s, dist = P.z;
    sunL(SL);
    var wood = wet ? [150, 104, 62] : [190, 140, 84];
    var ex = cam.ex, ey = cam.ey, ez = cam.ez;
    var topVis = false;
    for (var f = 0; f < 6; f++) {
      var F = FACES[f], ax = 0, ay = 0, az = 0;
      for (i = 0; i < 4; i++) { ax += CORN[F[i] * 3]; ay += CORN[F[i] * 3 + 1]; az += CORN[F[i] * 3 + 2]; }
      ax /= 4; ay /= 4; az /= 4;
      var nx, ny, nz, id = F[4];
      if (id === 0) { nx = UP3[0]; ny = UP3[1]; nz = UP3[2]; } else if (id === 1) { nx = -UP3[0]; ny = -UP3[1]; nz = -UP3[2]; }
      else if (id === 2) { nx = -RT3[0]; ny = -RT3[1]; nz = -RT3[2]; } else if (id === 3) { nx = RT3[0]; ny = RT3[1]; nz = RT3[2]; }
      else if (id === 4) { nx = -FW3[0]; ny = -FW3[1]; nz = -FW3[2]; } else { nx = FW3[0]; ny = FW3[1]; nz = FW3[2]; }
      if (nx * (ex - ax) + ny * (ey - ay) + nz * (ez - az) <= 0) continue;
      ctx.beginPath();
      ctx.moveTo(CS[F[0] * 2], CS[F[0] * 2 + 1]);
      for (i = 1; i < 4; i++) ctx.lineTo(CS[F[i] * 2], CS[F[i] * 2 + 1]);
      ctx.closePath();
      if (id === 0) {
        /* ふたなし：中は暗い */
        ctx.fillStyle = U.rgb(lit([92, 64, 38], dist)); ctx.fill();
        topVis = true;
      } else {
        ctx.fillStyle = U.rgb(lit(U.mul(wood, shadeK(nx, ny, nz), C2), dist)); ctx.fill();
        /* 板のすじ */
        ctx.strokeStyle = U.rgb(lit([110, 76, 44], dist), 0.75); ctx.lineWidth = Math.max(0.7, 0.03 * s);
        ctx.beginPath();
        for (var pl = 1; pl < 3; pl++) {
          var u = pl / 3;
          if (id >= 2) {
            ctx.moveTo(U.lerp(CS[F[0] * 2], CS[F[1] * 2], u), U.lerp(CS[F[0] * 2 + 1], CS[F[1] * 2 + 1], u));
            ctx.lineTo(U.lerp(CS[F[3] * 2], CS[F[2] * 2], u), U.lerp(CS[F[3] * 2 + 1], CS[F[2] * 2 + 1], u));
          }
        }
        ctx.stroke();
      }
      ctx.strokeStyle = U.rgb(lit([96, 64, 36], dist)); ctx.lineWidth = Math.max(0.8, 0.05 * s);
      ctx.beginPath(); ctx.moveTo(CS[F[0] * 2], CS[F[0] * 2 + 1]);
      for (i = 1; i < 4; i++) ctx.lineTo(CS[F[i] * 2], CS[F[i] * 2 + 1]);
      ctx.closePath(); ctx.stroke();
    }
    /* りんご（上から見えるときは中に、横からは頭だけ） */
    var AP = [[-0.38, -0.2], [0, -0.22], [0.38, -0.2], [-0.36, 0.2], [0.02, 0.22], [0.38, 0.2]];
    var red = lit(shiny ? [236, 40, 50] : [206, 40, 40], dist, [0, 0, 0]);
    for (i = 0; i < Math.min(6, apples); i++) {
      var o = AP[i];
      cam.proj(tx + FW3[0] * o[0] + RT3[0] * o[1] + UP3[0] * 0.05, ty + FW3[1] * o[0] + RT3[1] * o[1] + UP3[1] * 0.05,
        tz + FW3[2] * o[0] + RT3[2] * o[1] + UP3[2] * 0.05, Q);
      if (!topVis && Q.z > 0) { /* 横からはふちの上に少しだけ */ }
      appleAt(ctx, Q.x, Q.y, 0.15 * s, red, shiny, i);
    }
    /* つりひも（4本）：ゆるんでいる時はたれる（積んだ箱にはない） */
    if (slack === -1) return;
    ctx.strokeStyle = U.rgb(lit([70, 66, 60], dist)); ctx.lineWidth = Math.max(0.7, 0.025 * s);
    cam.proj(x, y - (slack ? 0.55 : 0), z, Q);
    ctx.beginPath();
    for (i = 0; i < 4; i++) {
      var ci = [0, 1, 2, 3][i];
      if (slack) { ctx.moveTo(CS[ci * 2], CS[ci * 2 + 1]); ctx.quadraticCurveTo((CS[ci * 2] + Q.x) / 2, Math.max(CS[ci * 2 + 1], Q.y) + 0.1 * s, Q.x, Q.y); }
      else { ctx.moveTo(CS[ci * 2], CS[ci * 2 + 1]); ctx.lineTo(Q.x, Q.y); }
    }
    ctx.stroke();
    ctx.fillStyle = U.rgb(lit([200, 170, 60], dist));
    ctx.beginPath(); ctx.arc(Q.x, Q.y, Math.max(1.2, 0.07 * s), 0, TAU); ctx.fill();
  }
  W.drawCrateBox = drawCrateBox;
  function appleAt(ctx, x, y, r, red, shiny, i) {
    r = Math.max(1.5, r);
    ctx.fillStyle = U.rgb(red);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + (shiny ? 0.75 : 0.35) + ')';
    ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.35, r * 0.28, r * 0.2, -0.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = Math.max(0.6, r * 0.14);
    ctx.beginPath(); ctx.moveTo(x, y - r * 0.8); ctx.lineTo(x + r * 0.15, y - r * 1.25); ctx.stroke();
    ctx.fillStyle = '#5aa040';
    ctx.beginPath(); ctx.ellipse(x + r * 0.42, y - r * 1.05, r * 0.32, r * 0.14, -0.4, 0, TAU); ctx.fill();
  }

  /* ---------- バケツ ---------- */
  function drawBucket(ctx, it, slack) {
    frame(it.ux, it.uy, it.uz, it.yaw);
    var rx = it.x - UP3[0] * 0.7, ry = it.y - UP3[1] * 0.7, rz = it.z - UP3[2] * 0.7;
    var bx = rx - UP3[0] * 0.85, by = ry - UP3[1] * 0.85, bz = rz - UP3[2] * 0.85;
    cam.proj(rx, ry, rz, P); var px = P.x, py = P.y, s = P.s, dist = P.z;
    if (P.z < 1) return;
    cam.proj(bx, by, bz, Q); var qx = Q.x, qy = Q.y;
    var ax = qx - px, ay = qy - py, al = Math.hypot(ax, ay) || 1, nx = -ay / al, ny = ax / al;
    var f = it.water, rr = 0.55 * s, br = (0.3 + 0.16 * f) * s, bul = (0.5 + 0.12 * f) * s;
    /* 縁の楕円のつぶれ方：見下ろすほど丸い */
    var vy = (cam.ey - ry) / Math.max(1, dist), flat = U.clamp(Math.abs(vy) * 1.6 + 0.12, 0.12, 0.6);
    var e = HL.sky.env;
    sunL(SL);
    /* 胴 */
    var gr = ctx.createLinearGradient(px - nx * rr, py - ny * rr, px + nx * rr, py + ny * rr);
    gr.addColorStop(0, U.rgb(lit([236, 110, 50], dist))); gr.addColorStop(1, U.rgb(lit([170, 66, 34], dist)));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(px + nx * rr, py + ny * rr);
    ctx.quadraticCurveTo(px + ax * 0.55 + nx * bul * 1.15, py + ay * 0.55 + ny * bul * 1.15, qx + nx * br, qy + ny * br);
    ctx.lineTo(qx - nx * br, qy - ny * br);
    ctx.quadraticCurveTo(px + ax * 0.55 - nx * bul * 1.15, py + ay * 0.55 - ny * bul * 1.15, px - nx * rr, py - ny * rr);
    ctx.closePath(); ctx.fill();
    /* 白い帯 */
    ctx.strokeStyle = U.rgb(lit([245, 245, 240], dist)); ctx.lineWidth = Math.max(1, 0.08 * s);
    ctx.beginPath(); ctx.moveTo(px + ax * 0.3 + nx * rr * 1.03, py + ay * 0.3 + ny * rr * 1.03); ctx.lineTo(px + ax * 0.3 - nx * rr * 1.03, py + ay * 0.3 - ny * rr * 1.03); ctx.stroke();
    /* 縁と中 */
    var ang = Math.atan2(ny, nx);
    ctx.fillStyle = U.rgb(lit([110, 44, 26], dist));
    ctx.beginPath(); ctx.ellipse(px, py, rr, rr * flat, ang, 0, TAU); ctx.fill();
    if (f > 0.05) {
      U.mix(e.mid, [60, 110, 150], 0.4, C);
      ctx.fillStyle = U.rgb(C);
      ctx.beginPath(); ctx.ellipse(px + ax * 0.05 * (1 - f), py + ay * 0.05 * (1 - f), rr * 0.86, rr * flat * 0.8, ang, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(px - nx * rr * 0.25, py - ny * rr * 0.25 - rr * flat * 0.2, rr * 0.3, rr * flat * 0.18, ang, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = U.rgb(lit([60, 60, 64], dist)); ctx.lineWidth = Math.max(0.8, 0.04 * s);
    ctx.beginPath(); ctx.ellipse(px, py, rr, rr * flat, ang, 0, TAU); ctx.stroke();
    /* つりひも */
    cam.proj(it.x, it.y - (slack ? 0.4 : 0), it.z, R1);
    ctx.beginPath();
    ctx.moveTo(px + nx * rr, py + ny * rr); ctx.lineTo(R1.x, R1.y);
    ctx.moveTo(px - nx * rr, py - ny * rr); ctx.lineTo(R1.x, R1.y);
    ctx.moveTo(px, py - rr * flat); ctx.lineTo(R1.x, R1.y);
    ctx.stroke();
    ctx.fillStyle = U.rgb(lit([200, 170, 60], dist)); ctx.beginPath(); ctx.arc(R1.x, R1.y, Math.max(1.2, 0.07 * s), 0, TAU); ctx.fill();
    /* 底の口 */
    ctx.fillStyle = U.rgb(lit([60, 60, 64], dist)); ctx.beginPath(); ctx.arc(qx, qy, Math.max(1, 0.1 * s), 0, TAU); ctx.fill();
  }

  /* ---------- 小さなパラシュート ---------- */
  function drawChute(ctx, it) {
    var k = it.chute; if (k < 0.02) return;
    cam.proj(it.x, it.y + 1.9 * k, it.z, P); cam.proj(it.x, it.y, it.z, Q);
    var s = P.s, rx = 1.25 * s * k, ry = 0.8 * s * k;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.5) * (it.st === 'fall' ? 1 : Math.max(0, 1 - it.chuteT));
    ctx.strokeStyle = 'rgba(80,80,80,0.8)'; ctx.lineWidth = Math.max(0.7, 0.025 * s);
    ctx.beginPath();
    for (var i = -2; i <= 2; i++) { ctx.moveTo(P.x + rx * i / 2, P.y + ry * 0.05 * Math.abs(i)); ctx.lineTo(Q.x, Q.y); }
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(P.x, P.y, rx, ry, 0, Math.PI, TAU); ctx.closePath(); ctx.clip();
    for (i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f6f2ea' : '#e8453c';
      ctx.fillRect(P.x - rx + i * rx / 3, P.y - ry - 2, rx / 3 + 1, ry + 4);
    }
    var gr = ctx.createLinearGradient(0, P.y - ry, 0, P.y);
    gr.addColorStop(0, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0.15)');
    ctx.fillStyle = gr; ctx.fillRect(P.x - rx, P.y - ry, rx * 2, ry);
    ctx.restore();
  }

  /* ---------- 物を描く（ロープは play.js から） ---------- */
  W.drawItem = function (ctx, it) {
    if (it.st === 'gone') return;
    var slack = it.st !== 'hook' || it.slack;
    var popK = it.pop > 0 ? 1 - it.pop : 1;
    if (popK < 0.05) return;
    var ry = it.rattle > 0 ? Math.sin(HL.time * 40) * 0.04 * it.rattle : 0;
    if (it.kind === 'crate') {
      drawChute(ctx, it);
      if (popK < 1) {
        /* ふわっと出てくる */
        ctx.save(); cam.proj(it.x, it.y - it.hang, it.z, P);
        ctx.translate(P.x, P.y); ctx.scale(popK, popK); ctx.translate(-P.x, -P.y);
        drawCrateBox(ctx, it.x, it.y + ry, it.z, it.ux, it.uy, it.uz, it.yaw, it.apples, it.wet > 0.2, it.shiny, slack);
        ctx.restore();
      } else drawCrateBox(ctx, it.x, it.y + ry, it.z, it.ux, it.uy, it.uz, it.yaw, it.apples, it.wet > 0.2, it.shiny, slack);
    } else drawBucket(ctx, it, slack);
  };
  W.drawLooseApples = function (ctx, nearD, farD) {
    for (var i = 0; i < this.apples.length; i++) {
      var a = this.apples[i];
      var d = Math.hypot(a.x, a.z);
      if (d < nearD || d >= farD) continue;
      cam.proj(a.x, a.y, a.z, P); if (P.z < 1) continue;
      var red = lit(a.shiny ? [236, 40, 50] : [206, 40, 40], P.z, [0, 0, 0]);
      /* 遠くても見つけやすい大きさ。地面で待っている間はときどき小さくはねる */
      var r = Math.max(5.5, 0.13 * P.s), by = 0;
      if (a.st !== 'hop' && a.rest) { var ph = (HL.time * 0.9 + i * 0.37) % 2.6; if (ph < 0.5) by = -Math.sin(ph / 0.5 * Math.PI) * r * 0.9; }
      appleAt(ctx, P.x, P.y - r * 0.6 + by, r, red, a.shiny, i);
      a.sx = P.x; a.sy = P.y - r * 0.6; a.sr = r;
    }
  };
  /* 地面の上の影（物の下） */
  W.drawItemShadow = function (ctx, it) {
    if (it.st === 'gone') return;
    var bottom = it.y - it.hang * it.uy, fl = W.floorLoad(it.x, it.z), h = bottom - fl;
    if (h > 12 || fl < 0) return;
    var a = 0.3 * Math.exp(-h / 4);
    var r = it.kind === 'crate' ? 0.85 : 0.5;
    ctx.fillStyle = 'rgba(20,26,30,' + a.toFixed(3) + ')';
    HL.polyPath(ctx, ellipsePts(it.x, it.z, r * (1 + h * 0.05), r * 0.8 * (1 + h * 0.05), 14, null, fl + 0.02)); ctx.fill();
  };
})(window);
