/* ヘリコプター — 自由に飛ぶ：指の方へ飛ぶ・ロープの先の荷物・突風・目が回る・着陸・結果 */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, cam = HL.cam, DEG = U.DEG, TAU = U.TAU;
  var PZ = HL.PAD_Z;
  var H, W, FX, AU, G, SV;
  var ROPE = 4.2, BELLY = 0.76;
  var WDIR = { x: 0.96, z: 0.28 };
  var PROF = {
    careful: { v: 3.2, a: 1.8, vy: 1.3, j: 4 },
    cruise: { v: 7, a: 4.2, vy: 2.6, j: 10 },
    dash: { v: 13, a: 8, vy: 4.2, j: 25 }
  };

  var P = HL.play = {
    vx: 0, vy: 0, vz: 0, ax: 0, az: 0, ay: 0,
    intent: null, queue: [], mode: 'cruise',
    rope: 0, hk: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, load: null,
    swing: 0, slack: false, grounded: false, slackT: 0, touchV: 0,
    ground: false, dizzy: 0, spin: 0, blown: 0, recover: 0, boost: 0, brace: false,
    pour: null, overPond: 0, fishT: 0, rel: 0, relT: 0,
    gust: { st: 'none', t: 0, str: 0, next: 12, blew: false, max: 0 },
    taps: [], wobble: 0, wobT: 9
  };
  P.WDIR = WDIR; P.ROPE = ROPE; P.PROF = PROF;
  /* 荷物のゆれのおさまりやすさ（そっと＞ふつう＞いそぎ） */
  P.DRAGK = { careful: 7, cruise: 3.5, dash: 0.8 };

  P.init = function () {
    H = HL.heli; W = HL.world; FX = HL.fx; AU = HL.audio; G = HL.game; SV = HL.save;
    W.onApple = function (crate) { AU.play('apple', crate.apples); };
  };

  /* ---------- 始める（浮いた直後・帰ってきた時） ---------- */
  P.begin = function (vx, vy, vz) {
    this.vx = vx || 0; this.vy = vy || 0; this.vz = vz || 0; this.ax = this.az = this.ay = 0;
    this.ground = false; this.dizzy = 0; this.blown = 0; this.recover = 0; this.pour = null;
    this.queue.length = 0;
    this.hover(H.x, Math.max(H.y, 3.2), H.z);
    this.rel = relOf(H.h);
    if (this.rope < 0.1) { this.rope = 0.05; resetHook(); }
  };
  P.resetDay = function () {
    this.load = null; this.rope = 0; this.intent = null; this.queue.length = 0; this.ground = false;
    this.dizzy = 0; this.blown = 0; this.recover = 0; this.boost = 0; this.pour = null; this.swing = 0;
    this.gust.st = 'none'; this.gust.next = 10 + Math.random() * 6; this.gust.str = 0;
    H.dizzy = 0; H.over = 0; H.door = 0;
  };
  function resetHook() {
    var o = {}; H.localToWorld(0, BELLY, 0, o);
    var k = P.hk; k.x = o.x; k.y = o.y - P.rope; k.z = o.z; k.vx = P.vx; k.vy = 0; k.vz = P.vz;
  }

  /* ---------- 向き：見る人から見て 右向き 0 / 手前を通って / 左向き -π ---------- */
  function azOf(x, z) { return Math.atan2(x - cam.ex, z - cam.ez); }
  function relOf(h) {
    var r = h + azOf(H.x, H.z);
    while (r > Math.PI * 0.5) r -= TAU; while (r <= -Math.PI * 1.5) r += TAU;
    return r;
  }

  /* ---------- 行き先 ---------- */
  function setIntent(o) { o.stage = 0; o.t = 0; P.intent = o; }
  P.hover = function (x, y, z) { setIntent({ type: 'hover', x: x, y: y, z: z }); };
  P.order = function (list, mode) {
    this.queue = list.slice(1); this.mode = mode || 'cruise';
    setIntent(list[0]);
  };
  function next() {
    if (P.queue.length) setIntent(P.queue.shift());
    else P.hover(H.x, Math.max(H.y, P.ground ? 0 : 2.5), H.z);
  }
  P.next = next;

  function clampArea(o) {
    var d = Math.hypot(o.x, o.z), az = Math.atan2(o.x, o.z);
    d = U.clamp(d, 16, 80); az = U.clamp(az, -40 * DEG, 42 * DEG);
    o.x = Math.sin(az) * d; o.z = Math.cos(az) * d;
    return o;
  }
  P.clampArea = clampArea;

  /* 荷物の下までの長さ */
  function loadDrop() { return BELLY - P.rope - (P.load ? P.load.hang : 0.3); }   /* ヘリの y に足すと荷物の底 */
  P.loadBottomY = function () { return H.y + loadDrop(); };
  function carryY(x, z) {
    var need = W.heliFloor(x, z) + 2.5;
    if (P.load) need = Math.max(need, W.floorLoad(x, z) + 1.6 - loadDrop());
    else if (P.rope > 0.5) need = Math.max(need, W.floorLoad(x, z) + 0.8 - loadDrop());
    return need;
  }

  /* ---------- 飛ぶ ---------- */
  var TG = { x: 0, y: 0, z: 0 };
  function steer(dt, tx, ty, tz, k) {
    var pr = PROF[P.mode] || PROF.cruise;
    k = k === undefined ? 1 : k;
    var dx = tx - H.x, dz = tz - H.z, dh = Math.sqrt(dx * dx + dz * dz);
    var vh = Math.min(pr.v, Math.sqrt(2 * pr.a * 0.55 * dh));
    var wx = dh > 0.02 ? dx / dh * vh : 0, wz = dh > 0.02 ? dz / dh * vh : 0;
    var wy = U.clamp((ty - H.y) * 1.4, -pr.vy, pr.vy);
    /* 加速もなめらかに変える（そっと飛ぶと荷物が揺れにくい） */
    var dax = U.clamp((wx - P.vx) / 0.45, -pr.a, pr.a), daz = U.clamp((wz - P.vz) / 0.45, -pr.a, pr.a);
    var al = Math.hypot(dax, daz); if (al > pr.a) { dax *= pr.a / al; daz *= pr.a / al; }
    var j = pr.j * dt;
    P.ax += U.clamp(dax * k - P.ax, -j, j); P.az += U.clamp(daz * k - P.az, -j, j);
    P.vx += P.ax * dt; P.vz += P.az * dt;
    var day = U.clamp((wy - P.vy) / 0.35, -pr.a * 1.2, pr.a * 1.2) * k;
    P.ay = day; P.vy += day * dt;
    return dh;
  }

  /* 近くでは高く上がりすぎない（画面からはみ出さない） */
  function maxAlt(x, z) { return Math.min(22, 3 + Math.hypot(x, z) * 0.25); }
  P.maxAlt = maxAlt;

  /* ---------- 毎フレーム ---------- */
  var HK = {}, tmp = {};
  P.update = function (dt) {
    var it = this.intent, i;
    /* タップの記録（古いものは消す） */
    for (i = this.taps.length - 1; i >= 0; i--) if (HL.time - this.taps[i] > 2.6) this.taps.splice(i, 1);
    this.boost = Math.max(0, this.boost - dt * 0.35);
    H.over = U.damp(H.over, this.boost > 0.6 ? (this.boost - 0.6) * 2.5 : 0, 4, dt);

    if (this.ground) { this.updateGround(dt); return; }

    /* ---- 行き先ごとの動き ---- */
    var tx = H.x, ty = H.y, tz = H.z, ctrl = 1;
    if (it) {
      it.t += dt;
      switch (it.type) {
        case 'hover': case 'goto':
          tx = it.x; ty = it.y; tz = it.z; break;
        case 'pick': ctrlPick(it, TG, dt); tx = TG.x; ty = TG.y; tz = TG.z; break;
        case 'put': ctrlPut(it, TG, dt); tx = TG.x; ty = TG.y; tz = TG.z; break;
        case 'dip': ctrlDip(it, TG, dt); tx = TG.x; ty = TG.y; tz = TG.z; break;
        case 'pour': ctrlPour(it, TG, dt); tx = TG.x; ty = TG.y; tz = TG.z; break;
        case 'land': ctrlLand(it, TG, dt); tx = TG.x; ty = TG.y; tz = TG.z; break;
        case 'depart':
          tx = 0; ty = 2.9; tz = PZ;
          if (Math.hypot(H.x - tx, H.y - ty, H.z - tz) < 0.7 && Math.hypot(this.vx, this.vy, this.vz) < 0.6 && Math.abs(H.h) < 0.12) { it.done = true; G.depart(); return; }
          break;
      }
    }
    TG.x = tx; TG.y = ty; TG.z = tz; clampArea(TG); tx = TG.x; tz = TG.z;
    /* 地面・屋根・山をよける（荷物の分も） */
    var lowering = it && it.lower;
    var la = 1.1, fx = H.x + this.vx * la, fz = H.z + this.vz * la;
    var need = lowering ? Math.max(W.heliFloor(H.x, H.z), W.heliFloor(fx, fz)) - (it.type === 'land' ? 3 : 0) : Math.max(carryY(H.x, H.z), carryY(fx, fz), carryY((H.x + fx) / 2, (H.z + fz) / 2)) - (it && it.type === 'land' ? 2.5 : 0);
    if (it && (it.type === 'hover' || it.type === 'goto')) need = Math.max(W.heliFloor(H.x, H.z) + 1.4, W.heliFloor(fx, fz) + 1.4, this.load ? Math.max(carryY(H.x, H.z), carryY(fx, fz)) - 0.9 : 0);
    ty = U.clamp(Math.max(Math.min(ty, maxAlt(H.x, H.z)), need), lowering ? -3 : 0, 24);

    if (this.dizzy > 0) {
      /* 目が回る：その場でくるくる、少し下がる */
      this.dizzy -= dt;
      var env = U.smooth(0, 0.6, 3.6 - this.dizzy) * U.smooth(0, 1.2, this.dizzy);
      this.spin = 5.2 * env;
      H.h += this.spin * dt;
      H.dizzy = Math.min(1, U.smooth(0, 0.4, 3.6 - this.dizzy) * (0.4 + 0.6 * U.smooth(0, 1.5, this.dizzy)) * 1.2);
      steer(dt, H.x, Math.max(need, H.y - 0.6), H.z, 0.5);
      if (this.dizzy <= 0) { this.rel = relOf(H.h); H.dizzy = 0; }
    } else if (this.blown > 0) {
      /* 突風で流される */
      this.blown -= dt;
      var bk = U.smooth(0, 0.8, this.blown);
      this.vx += WDIR.x * 7.5 * bk * dt; this.vz += WDIR.z * 7.5 * bk * dt;
      this.vx *= Math.exp(-0.35 * dt); this.vz *= Math.exp(-0.35 * dt);
      this.vy += (-0.5 - this.vy) * dt;
      H.h += 0.8 * bk * dt;
      if (this.blown <= 0) { this.recover = 1.8; this.rel = relOf(H.h); }
    } else {
      var k = this.recover > 0 ? 0.45 : 1;
      if (this.recover > 0) this.recover -= dt;
      steer(dt, tx, ty, tz, k);
    }
    /* 風（いつもの風・突風） */
    var gs = this.gustForce();
    this.vx += WDIR.x * gs * dt; this.vz += WDIR.z * gs * dt;

    H.x += this.vx * dt; H.y += this.vy * dt; H.z += this.vz * dt;
    /* はみ出さない */
    TG.x = H.x; TG.z = H.z; clampArea(TG);
    if (Math.abs(TG.x - H.x) + Math.abs(TG.z - H.z) > 1e-4) { this.vx *= 0.9; this.vz *= 0.9; H.x = TG.x; H.z = TG.z; }
    var ma = Math.max(maxAlt(H.x, H.z), W.heliFloor(H.x, H.z) + 6) + 1;
    if (H.y > ma) { H.y = ma; this.vy = Math.min(0, this.vy); }
    var hf = W.heliFloor(H.x, H.z);
    if (H.y < hf) {
      if (it && it.type === 'land' && W.canLand(H.x, H.z)) { this.touchDown(it); return; }
      H.y = hf; if (this.vy < 0) this.vy = 0;
    }
    this.attitude(dt);
    this.sling(dt);
    this.items(dt);
    this.water(dt);
    this.gustStep(dt);
  };

  /* ---------- 向き・傾き ---------- */
  P.attitude = function (dt) {
    var az = azOf(H.x, H.z);
    if (this.dizzy <= 0 && this.blown <= 0) {
      var tnx = Math.cos(az), tnz = -Math.sin(az), vt = this.vx * tnx + this.vz * tnz;
      var it = this.intent;
      if (it && it.type === 'depart') this.relT = az;
      else if (vt > 1.1) this.relT = 0; else if (vt < -1.1) this.relT = -Math.PI;
      this.rel += U.clamp(this.relT - this.rel, -2.2 * dt, 2.2 * dt);
      H.h = this.rel - az;
    }
    var ch = Math.cos(H.h), shh = Math.sin(H.h);
    var af = this.ax * ch + this.az * shh, ar = this.ax * shh - this.az * ch;
    var vf = this.vx * ch + this.vz * shh;
    var pT = U.clamp(-af * 0.045 - vf * 0.012, -0.32, 0.22);
    var rT = U.clamp(ar * 0.05, -0.35, 0.35);
    if (this.blown > 0) { pT *= 0.5; rT = rT * 0.5 + 0.17 * Math.sin(HL.time * 3.1); pT += 0.07 * Math.sin(HL.time * 2.3); }
    if (this.dizzy > 0) { pT *= 0.35; rT = rT * 0.35 + 0.1 * Math.sin(HL.time * 6) * H.dizzy; }
    H.p = U.damp(H.p, pT, 3, dt);
    H.r = U.damp(H.r, rT, 3, dt);
    /* 手をふる */
    this.wobT += dt;
    H.r += 0.22 * Math.sin(this.wobT * 7) * Math.exp(-this.wobT * 1.3) * this.wobble;
  };

  /* ---------- ロープと荷物 ---------- */
  P.sling = function (dt) {
    var target = this.ground ? 0 : ROPE;
    this.rope = U.clamp(this.rope + (target > this.rope ? 2.8 : -3.5) * dt, 0, ROPE);
    if (this.rope < 0.02) { this.swing = 0; return; }
    H.localToWorld(0, BELLY, 0, HK);
    var o = this.load || this.hk, ld = this.load;
    var hang = ld ? ld.hang : 0.3, drag = ld ? (ld.kind === 'crate' ? 0.2 : 0.28) * (P.DRAGK[P.mode] || 1) : 1.6;
    var n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, wnd = this.windAt() * (ld ? 0.12 : 0.05);
    var grounded = false, impact = 0;
    for (var s = 0; s < n; s++) {
      o.vy -= 9.8 * h;
      o.vx += (wnd * WDIR.x - 0) * h; o.vz += wnd * WDIR.z * h;
      var dk = Math.exp(-drag * h);
      o.vx = this.vx + (o.vx - this.vx) * dk; o.vz = this.vz + (o.vz - this.vz) * dk; o.vy *= Math.exp(-0.1 * h);
      if (this.dizzy > 0 && ld) {
        /* くるくる回るとふり回される */
        var cx = o.x - HK.x, cz = o.z - HK.z, cl = Math.hypot(cx, cz) + 0.3;
        o.vx += (-cz / cl) * 4.5 * H.dizzy * h + cx / cl * 2 * H.dizzy * h; o.vz += (cx / cl) * 4.5 * H.dizzy * h + cz / cl * 2 * H.dizzy * h;
      }
      o.x += o.vx * h; o.y += o.vy * h; o.z += o.vz * h;
      var fl = W.floorLoad(o.x, o.z);
      if (o.y - hang < fl) {
        if (!grounded) impact = Math.max(impact, -o.vy + 0.5 * Math.hypot(o.vx, o.vz));
        o.y = fl + hang; if (o.vy < 0) o.vy = 0;
        var fr = Math.exp(-9 * h); o.vx *= fr; o.vz *= fr;
        grounded = true;
      }
      var dx = o.x - HK.x, dy = o.y - HK.y, dz = o.z - HK.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > this.rope) {
        var nx = dx / d, ny = dy / d, nz = dz / d;
        o.x = HK.x + nx * this.rope; o.y = HK.y + ny * this.rope; o.z = HK.z + nz * this.rope;
        var rv = (o.vx - this.vx) * nx + (o.vy - this.vy) * ny + (o.vz - this.vz) * nz;
        if (rv > 0) { o.vx -= nx * rv; o.vy -= ny * rv; o.vz -= nz * rv; }
      }
    }
    dx = o.x - HK.x; dy = o.y - HK.y; dz = o.z - HK.z; d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    this.slack = d < this.rope - 0.3;
    this.swing = this.slack || grounded ? 0 : Math.acos(U.clamp(-dy / Math.max(0.01, d), -1, 1));
    this.grounded = grounded;
    if (grounded && !this.wasGrounded) this.touchV = impact;
    this.wasGrounded = grounded;
    if (!ld) return;
    ld.slack = this.slack;
    /* 荷物の向き：ロープの向き（地面では立つ） */
    if (!grounded && !this.slack) { ld.ux = U.damp(ld.ux, -dx / d, 12, dt); ld.uy = U.damp(ld.uy, -dy / d, 12, dt); ld.uz = U.damp(ld.uz, -dz / d, 12, dt); }
    else { ld.ux = U.damp(ld.ux, 0, 6, dt); ld.uy = U.damp(ld.uy, 1, 6, dt); ld.uz = U.damp(ld.uz, 0, 6, dt); }
    var yawT = H.h + (ld.kind === 'crate' ? 0 : 0);
    var dyw = yawT - ld.yaw; while (dyw > Math.PI) dyw -= TAU; while (dyw < -Math.PI) dyw += TAU;
    ld.yaw += dyw * (1 - Math.exp(-(grounded ? 0.3 : 1.2) * dt));
    if (!grounded) ld.lifted += dt;
    /* 揺れすぎ */
    if (ld.kind === 'crate' && !grounded) {
      if (this.swing > 0.44) { ld.rattle = 1; if (!this.creak) { this.creak = true; AU.play('creak'); } } else this.creak = false;
      if (this.swing > 0.62) ld.tug += dt; else ld.tug = Math.max(0, ld.tug - dt);
      if (this.swing > 0.74 || ld.tug > 0.45) { this.drop(); return; }
      if (ld.wet > 0 && Math.random() < dt * 6 * ld.wet) FX.drip(ld.x, ld.y - ld.hang, ld.z);
    }
    if (ld.kind === 'bucket' && !grounded && ld.water > 0) {
      var sp = this.swing > 0.36 ? (this.swing - 0.36) * 1.3 : 0;
      if (this.dizzy > 0) sp += 0.45 * H.dizzy;
      if (sp > 0) {
        var lost = Math.min(ld.water, sp * dt);
        ld.water -= lost;
        /* こぼれた水は下に水たまり（池なら波・山ならしめる） */
        ld.spill = (ld.spill || 0) + lost;
        if (ld.spill > 0.18) {
          ld.spill = 0;
          if (W.inPond(ld.x, ld.z, 0.5)) W.ripple(ld.x, ld.z, 2, 1.2);
          else if (W.hillH(ld.x, ld.z) > 0.3) W.wetHill = Math.max(W.wetHill, 0.5);
          else W.puddle(ld.x + ld.vx * 0.3, ld.z + ld.vz * 0.3, 0.7);
        }
        for (var q = 0; q < 3; q++) if (Math.random() < sp * 3) FX.add(FX.K.DROP, ld.x, ld.y - 0.8, ld.z, ld.vx + (Math.random() - 0.5) * 3, 1, ld.vz + (Math.random() - 0.5) * 3, 1.2, 0.06);
      } else if (Math.random() < dt * 3 * ld.water) FX.drip(ld.x, ld.y - ld.hang, ld.z);
    }
    /* そっと置いた（ゆるんで少したった） */
    var it = this.intent;
    if (grounded && this.slack && ld.lifted > 0.8 && !(it && it.noRelease)) {
      this.slackT += dt;
      if (this.slackT > 0.35) this.release();
    } else this.slackT = 0;
  };

  P.attach = function (it) {
    this.load = it; it.st = 'hook'; it.lifted = 0; it.tug = 0; it.slack = true;
    it.vx = this.vx; it.vy = 0; it.vz = this.vz;
    AU.play('hook'); FX.sparkle(it.x, it.y - 0.5, it.z, 5, 0.6, 1);
    G.noteDone('hook');
  };
  P.release = function () {
    var ld = this.load; if (!ld) return;
    this.load = null; this.slackT = 0;
    ld.st = W.inPond(ld.x, ld.z, -0.3) ? 'float' : 'ground'; ld.cool = 1; ld.vx = ld.vy = ld.vz = 0;
    ld.y = W.floorLoad(ld.x, ld.z) + ld.hang;
    var k = this.hk; k.x = ld.x; k.y = ld.y + 0.2; k.z = ld.z; k.vx = this.vx; k.vy = 0; k.vz = this.vz;
    AU.play('put');
    G.onPut(ld, this.touchV);
  };
  /* 揺らしすぎて落ちる */
  P.drop = function () {
    var ld = this.load; if (!ld) return;
    this.load = null;
    ld.st = 'fall'; ld.chute = 0; ld.chuteT = 0; ld.tug = 0;
    ld.dropH = ld.y - ld.hang - W.floorLoad(ld.x, ld.z);
    var k = this.hk; k.x = ld.x; k.y = ld.y; k.z = ld.z; k.vx = ld.vx; k.vy = ld.vy; k.vz = ld.vz;
    AU.play('drop');
    G.onDrop(ld);
  };

  /* ---------- 地面の物：フックがさわるとつかむ・落ちる箱 ---------- */
  P.items = function (dt) {
    var L = W.items, k = this.hk;
    for (var i = 0; i < L.length; i++) {
      var it = L[i];
      if (it.st === 'hook' || it.st === 'gone' || it.st === 'deliv') continue;
      var hd = Math.hypot(k.x - it.x, k.y - it.y, k.z - it.z);
      if (it.cool > 0 && hd > 2.6) it.cool = 0;
      if (it.st === 'fall') { this.fall(it, dt); continue; }
      if (it.st === 'float') { it.y = W.floorLoad(it.x, it.z) + it.hang + 0.12 + 0.06 * Math.sin(HL.time * 2 + i); }
      if (!this.load && this.rope > ROPE * 0.8 && !it.cool && it.pop <= 0 && hd < 0.95 && !this.ground) this.attach(it);
    }
  };
  P.fall = function (it, dt) {
    it.vy -= 9.8 * dt;
    if (it.dropH > 2.6 && it.chute < 1 && it.dropT === undefined) it.dropT = 0;
    if (it.dropT !== undefined) { it.dropT += dt; if (it.dropT > 0.25) { if (it.chute === 0) AU.play('chute'); it.chute = Math.min(1, it.chute + dt * 3); } }
    if (it.chute > 0.3) {
      it.vy = Math.max(it.vy, -1.6 - 2 * (1 - it.chute));
      var wv = this.windAt() * 0.5 + 0.6;
      it.vx += (WDIR.x * wv - it.vx) * 0.8 * dt; it.vz += (WDIR.z * wv - it.vz) * 0.8 * dt;
      it.ux = 0.12 * Math.sin(HL.time * 2.2); it.uy = 1; it.uz = 0.08 * Math.cos(HL.time * 1.7);
    } else { it.vx *= Math.exp(-0.3 * dt); it.vz *= Math.exp(-0.3 * dt); }
    it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
    var c = { x: it.x, z: it.z }; clampArea(c); it.x = c.x; it.z = c.z;
    var fl = W.floorLoad(it.x, it.z);
    if (it.y - it.hang < fl) {
      var imp = -it.vy;
      it.y = fl + it.hang; it.vx = it.vy = it.vz = 0; it.ux = 0; it.uy = 1; it.uz = 0;
      it.st = W.inPond(it.x, it.z, -0.3) ? 'float' : 'ground'; it.cool = 0; it.dropT = undefined; it.chuteT = 0;
      if (it.chute > 0) it.chuteT = 0.001;
      G.onLanded(it, imp);
    }
  };

  /* ---------- 水：くむ・まく・池のしぶき ---------- */
  P.water = function (dt) {
    var ld = this.load;
    /* 池の上を低く飛ぶと、水面がさざなみ・しぶき */
    var hgt = H.y + H.HUB;
    if (W.inPond(H.x, H.z, 2) && hgt < 9) {
      this.overPond += dt; this.rippleT = (this.rippleT || 0) - dt;
      if (this.rippleT <= 0) {
        this.rippleT = 0.18;
        var a = Math.random() * TAU, r = 1 + Math.random() * 3.5;
        var rx = H.x + Math.cos(a) * r, rz = H.z + Math.sin(a) * r;
        if (W.inPond(rx, rz)) W.ripple(rx, rz, 2 + Math.random() * 2, 1.4);
        if (Math.random() < 0.6) FX.mist(H.x, 0.3, H.z, 2, 4 * (1 - hgt / 10));
      }
      this.fishT -= dt;
      if (this.overPond > 2.2 && this.fishT <= 0 && !W.fish) {
        this.fishT = 9;
        var fa = Math.random() * TAU;
        W.fish = { x: POND_X() + Math.cos(fa) * 2.5, z: W.POND.z + Math.sin(fa) * 1.6, t: 0 };
        W.ripple(W.fish.x - 0.8, W.fish.z, 1.5, 1.2);
        AU.play('fish');
        G.result('fish', W.fish.x, 1, W.fish.z, 0);
      }
    } else this.overPond = 0;
    if (W.fish && W.fish.t > 1.0 && !W.fish.sp) { W.fish.sp = true; W.ripple(W.fish.x + 0.8, W.fish.z, 1.8, 1.4); FX.splash(W.fish.x + 0.8, 0.05, W.fish.z, 6, 1.2); }
    /* 荷物が池に入った */
    if (ld && W.inPond(ld.x, ld.z, -0.2) && ld.y - ld.hang < 0.15) {
      if (!ld.inWater) { ld.inWater = true; FX.splash(ld.x, 0.05, ld.z, 14, 2.5); W.ripple(ld.x, ld.z, 3, 1.6); AU.play('splash'); }
      if (ld.kind === 'bucket') {
        var was = ld.water;
        ld.water = Math.min(1, ld.water + dt / 1.1);
        if (Math.random() < dt * 10) FX.splash(ld.x, 0.05, ld.z, 2, 1.2);
        if (was < 1 && ld.water >= 1) { AU.play('full'); FX.sparkle(ld.x, ld.y - 0.9, ld.z, 6, 0.7, 2); }
        if (was >= 1 && ld.water >= 1 && !ld.overfill) { ld.overfill = true; }
      } else {
        ld.wet = 1;
        if (!ld.shiny && ld.apples > 0) { ld.shiny = true; ld.washT = 0; }
        if (Math.random() < dt * 10) FX.splash(ld.x, 0.05, ld.z, 2, 1.2);
      }
    } else if (ld && ld.inWater) {
      ld.inWater = false;
      if (ld.kind === 'crate' && ld.shiny) { FX.sparkle(ld.x, ld.y - 1.2, ld.z, 8, 0.8, 0); AU.play('shine'); }
    }
    if (ld && ld.kind === 'crate' && ld.wet > 0) ld.wet = Math.max(0, ld.wet - dt / 25);
    /* まいている */
    var pr = this.pour;
    if (pr) {
      var b = pr.it;
      pr.t += dt;
      var rate = 1 / 1.8, w0 = b.water;
      b.water = Math.max(0, b.water - rate * dt);
      pr.amt += w0 - b.water;
      var bx = b.x, by = b.y - b.hang, bz = b.z;
      for (var q = 0; q < 7; q++) if (Math.random() < (w0 > 0 ? 1 : 0.1)) {
        var dr = FX.add(FX.K.DROP, bx + (Math.random() - 0.5) * 0.5, by, bz + (Math.random() - 0.5) * 0.5, b.vx + (Math.random() - 0.5) * 1.6, -1 - Math.random(), b.vz + (Math.random() - 0.5) * 1.6, 2.5, 0.07);
        if (dr) dr.gy = W.floorLoad(dr.x, dr.z) > 0 ? W.floorLoad(dr.x, dr.z) : 0;
      }
      if (Math.random() < dt * 8) FX.mist(bx, by - 1, bz, 1, 1);
      if (b.water <= 0 || pr.t > 2.6) { this.pour = null; G.onPoured(b, pr.amt, bx, bz); }
    }
  };
  function POND_X() { return W.POND.x; }
  P.startPour = function (b) {
    if (this.pour || !b || b.water < 0.02) {
      if (b && b.water < 0.02) { FX.drip(b.x, b.y - b.hang, b.z); FX.drip(b.x, b.y - b.hang, b.z); AU.play('empty'); G.noteDone('emptyPour'); }
      return false;
    }
    this.pour = { it: b, t: 0, amt: 0 }; AU.play('pour');
    return true;
  };

  /* ---------- 行き先ごとの細かい動き ---------- */
  function hookReachY(item) { return item.y + P.rope + 0.15 - BELLY; }
  function ctrlPick(o, out, dt) {
    var it = o.item;
    if (P.load === it) { o.lower = false; out.x = H.x; out.z = H.z; out.y = carryY(H.x, H.z) + 0.5; if (P.load && P.load.lifted > 0.6) { o.done = true; next(); } return; }
    if (P.load && P.load !== it) { o.lower = false; out.x = H.x; out.y = H.y; out.z = H.z; next(); return; }
    if (it.st === 'gone' || it.st === 'hook' || it.st === 'deliv') { next(); out.x = H.x; out.y = H.y; out.z = H.z; return; }
    var dh = Math.hypot(H.x - it.x, H.z - it.z);
    var py = hookReachY(it);
    out.x = it.x; out.z = it.z;
    if (o.stage === 0) {
      out.y = Math.max(py + 1.8, carryY(it.x, it.z) - 1);
      o.lower = false;
      if (dh < 0.9 && Math.hypot(P.vx, P.vz) < 1.2) o.stage = 1;
    } else {
      o.lower = true;
      out.y = py - 0.6;
      if (dh > 2.5) o.stage = 0;
      if (o.t > 14) { o.done = true; next(); }
    }
  }
  function ctrlPut(o, out, dt) {
    if (!P.load) { o.lower = false; out.x = H.x; out.z = H.z; out.y = H.y + 2; if (!o.up) { o.up = H.y + 2.5; } if (H.y > o.up - 0.6 || o.t > 6) { o.done = true; next(); } return; }
    var dh = Math.hypot(H.x - o.x, H.z - o.z);
    out.x = o.x; out.z = o.z;
    if (o.stage === 0) {
      o.lower = false;
      out.y = carryY(o.x, o.z) + 0.4;
      if (dh < 0.9 && Math.hypot(P.vx, P.vz) < 1.0) { o.stage = 1; o.t = 0; }
    } else {
      o.lower = true;
      var floor = W.floorLoad(o.x, o.z) - loadDrop();   /* 荷物が地面につくヘリの高さ */
      out.y = floor - 0.9;
      /* 下ろす速さ：そっと／ふつう／いそぐ */
      var rate = P.mode === 'careful' ? (H.y < floor + 1.2 ? 0.32 : 0.55) : P.mode === 'dash' ? 2.6 : 1.1;
      if (H.y > floor + 1.5) rate = Math.max(rate, 1.3);
      P.vy = Math.max(P.vy, -rate);
      if (dh > 2.6) o.stage = 0;
      if (o.t > 14) { o.done = true; next(); }
    }
  }
  function ctrlDip(o, out, dt) {
    var ld = P.load;
    if (!ld) { o.done = true; next(); out.x = H.x; out.y = H.y; out.z = H.z; return; }
    var dh = Math.hypot(H.x - o.x, H.z - o.z);
    out.x = o.x; out.z = o.z; o.noRelease = true;
    if (o.stage === 0) {
      out.y = carryY(o.x, o.z) + 0.5; o.lower = false;
      if (dh < 1 && Math.hypot(P.vx, P.vz) < 1.2) { o.stage = 1; o.t = 0; }
    } else if (o.stage === 1) {
      o.lower = true;
      out.y = 0.0 - loadDrop() - 0.45;
      if (ld.inWater) { o.wet = (o.wet || 0) + dt; if (o.wet > (ld.kind === 'bucket' ? 1.4 : 1.2)) { o.stage = 2; o.t = 0; } }
      if (o.t > 10) { o.stage = 2; o.t = 0; }
    } else {
      o.lower = false;
      out.y = carryY(o.x, o.z) + 1;
      if (o.t > 1.6) { o.done = true; next(); }
    }
  }
  function ctrlPour(o, out, dt) {
    var ld = P.load;
    if (!ld || ld.kind !== 'bucket') { o.done = true; next(); out.x = H.x; out.y = H.y; out.z = H.z; return; }
    var dh = Math.hypot(H.x - o.x, H.z - o.z);
    out.x = o.x; out.z = o.z; o.lower = false;
    /* バケツの底が地面の 2.5m 上 */
    out.y = Math.max(W.floorLoad(o.x, o.z) + 2.5 - loadDrop(), W.heliFloor(o.x, o.z) + 2);
    if (o.stage === 0 && dh < 2.2 && Math.hypot(P.vx, P.vz) < 2.2) {
      o.stage = 1; o.t = 0;
      if (!P.startPour(ld)) { o.done = true; next(); return; }
    }
    if (o.stage === 1 && !P.pour && o.t > 0.3) { o.done = true; next(); }
  }
  function ctrlLand(o, out, dt) {
    var dh = Math.hypot(H.x - o.x, H.z - o.z);
    out.x = o.x; out.z = o.z;
    if (o.stage === 0) {
      o.lower = false;
      out.y = Math.max(W.heliFloor(o.x, o.z) + 3, Math.min(H.y, 6));
      if (dh < 0.7 && Math.hypot(P.vx, P.vz) < 0.8) { o.stage = 1; o.t = 0; }
    } else {
      o.lower = true;
      out.y = -2;
      var hgt = H.y - W.heliFloor(H.x, H.z);
      var rate = P.mode === 'careful' ? 0.42 + 0.5 * U.smooth(0.6, 3, hgt) : P.mode === 'dash' ? 3.4 : 1.05 + 0.3 * U.smooth(1, 3, hgt);
      P.vy = Math.max(P.vy, -rate);
      if (P.vy < -rate * 0.98) P.vy = -rate;
    }
  }

  /* ---------- 着地 ---------- */
  P.touchDown = function (o) {
    var vy = -this.vy, hf = W.heliFloor(H.x, H.z);
    H.y = hf; this.vx = this.vy = this.vz = 0; this.ax = this.az = 0;
    this.ground = true; this.intent = null; this.queue.length = 0;
    var onPad = W.onPad(H.x, H.z), off = Math.hypot(H.x, H.z - PZ);
    var q;
    if (vy > 2.2) q = 0; else if (vy < 0.75 && (!onPad || off < 2.2)) q = 2; else q = 1;
    G.lastLand = { q: q, vy: vy, off: off, mode: this.mode };
    G.onTouchDown(q, onPad, off, vy);
  };
  P.liftOff = function (ty) {
    this.ground = false; this.vy = 1.5;
    this.hover(H.x, ty || Math.max(4, H.y + 3.5), H.z);
  };
  P.updateGround = function (dt) {
    H.p = U.damp(H.p, 0, 4, dt);
    if (!G.broken) H.r = U.damp(H.r, 0, 4, dt);
    this.wobT += dt;
    H.r += 0.1 * Math.sin(this.wobT * 7) * Math.exp(-this.wobT * 1.3) * this.wobble;
    this.vx = this.vy = this.vz = 0;
    this.sling(dt); this.items(dt); this.water(dt); this.gustStep(dt);
  };

  /* ---------- 風 ---------- */
  P.windAt = function () {
    var w = G.weather, gu = this.gust;
    var gk = gu.st === 'blow' ? gu.str * U.smooth(0, 0.6, gu.t) * U.smooth(0, 0.8, gu.dur - gu.t) : gu.st === 'warn' ? gu.str * 0.25 * U.smooth(0, gu.warn, gu.t) : 0;
    return w.base + gk * 9;
  };
  P.gustK = function () {
    var gu = this.gust;
    return gu.st === 'blow' ? gu.str * U.smooth(0, 0.6, gu.t) * U.smooth(0, 0.8, gu.dur - gu.t) : 0;
  };
  P.gustForce = function () {
    var w = G.weather, gk = this.gustK();
    if (this.ground) return 0;
    var expo = this.exposure();
    return (w.base * 0.12 + gk * 5.5) * expo;
  };
  P.exposure = function () {
    var hgt = H.y - W.heliFloor(H.x, H.z);
    return (0.25 + 0.75 * U.smooth(3, 10, hgt)) * (this.brace ? 0.15 : 1) * (this.mode === 'dash' ? 1.35 : 1) + (this.load ? 0.1 : 0);
  };
  P.callGust = function (str) {
    var gu = this.gust;
    if (gu.st !== 'none') return false;
    gu.st = 'warn'; gu.t = 0; gu.warn = 1.6; gu.str = str; gu.dur = 2.6 + str * 2.2; gu.blew = false; gu.max = 0;
    AU.play('gust', str);
    return true;
  };
  P.gustStep = function (dt) {
    var gu = this.gust, w = G.weather;
    gu.t += dt;
    if (gu.st === 'none') {
      if (w.every && G.phase === 'play') { gu.next -= dt; if (gu.next <= 0) { gu.next = w.every[0] + Math.random() * (w.every[1] - w.every[0]); this.callGust(w.str * (0.8 + Math.random() * 0.35)); } }
      return;
    }
    if (gu.st === 'warn' && gu.t >= gu.warn) { gu.st = 'blow'; gu.t = 0; }
    if (gu.st === 'blow') {
      var gk = this.gustK();
      /* 葉っぱが飛ぶ */
      if (Math.random() < dt * 14 * gk) FX.leaves(cam.ex + Math.sin(cam.yaw) * 25 - 14, 2, cam.ez + Math.cos(cam.yaw) * 25, 1, 7 * gk + 2);
      if (!this.ground && H.y > 0.5) {
        var e = gk * this.exposure();
        gu.max = Math.max(gu.max, e);
        if (e > 0.62 && !gu.blew && this.dizzy <= 0) {
          gu.blew = true; this.blown = 2.8 + gk; AU.play('whoa');
          G.result('wind', H.x, H.y + 3, H.z, 0);
        }
      }
      if (this.brace) gu.braced = (gu.braced || 0) + dt;
      if (gu.t >= gu.dur) {
        /* ふんばって（ヘリを押さえて）しのいだ＝シール。低く飛んでしのいだ＝小さなきらきら */
        if (!gu.blew && gu.str > 0.6 && !this.ground && H.y > 0.8) {
          if (gu.braced > gu.dur * 0.5) G.result('brace', H.x, H.y + 3, H.z, 2);
          else { FX.sparkle(H.x, H.y + 1.5, H.z, 5, 1.6, 1); AU.play('soft'); }
        }
        gu.st = 'none'; gu.braced = 0;
      }
    }
  };

  /* ---------- 操作から ---------- */
  P.tapHeli = function () {
    var now = HL.time;
    this.taps.push(now);
    var n = 0;
    for (var i = 0; i < this.taps.length; i++) if (now - this.taps[i] < 2.6) n++;
    if (this.dizzy > 0) return;
    if (n >= 7) {
      this.dizzy = 3.6; this.taps.length = 0; this.boost = 1;
      AU.play('dizzy');
      G.result('dizzy', H.x, H.y + 4, H.z, 1);
      return;
    }
    this.wobble = 1; this.wobT = 0;
    if (this.ground) { AU.play('tap'); return; }
    if (n >= 2) {
      /* 回転が上がって、ぐいっと上へ */
      this.boost = Math.min(1, this.boost + 0.2);
      var it = this.intent;
      if (it && (it.type === 'hover' || it.type === 'goto')) it.y = Math.min(22, Math.max(it.y, H.y) + 1.3);
      else this.hover(H.x, Math.min(22, H.y + 1.3), H.z);
      this.vy += 1.2;
      AU.play('boost');
    } else AU.play('tap');
  };
  /* 荷物をつついた */
  P.pokeLoad = function () {
    var ld = this.load; if (!ld) return;
    if (ld.kind === 'bucket') { if (!this.startPour(ld)) {} return; }
    var a = Math.random() * TAU;
    ld.vx += Math.cos(a) * 2.6; ld.vz += Math.sin(a) * 1.4; ld.rattle = 1;
    AU.play('knock');
  };
})(window);
