/* 閘門 — 小道具
   弁のハンドル（青＝水を入れる、だいだい＝水を出す）・浮き輪と浮き輪の台・水に落ちたコンテナ・川底の宝物・宝物の棚・
   風船・きらきら・こつん・トントン・機械室の煙と湯気・雨・見つけた結果の小旗（向こう岸）。
   動き（update）と描きかた（draw…）と、さわった判定（hit）。 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam, D = LK.D;
  var P = LK.props = {};
  var tmp = {}, tmp2 = {}, pw = [0, 0, 0];
  var rnd = U.rng(9177);
  var yT = D.yTop;
  var G = null, S = null;

  P.WHEEL_Z = -40; P.WHEEL_Y = yT + 4.8; P.WHEEL_R = 3.1;
  P.STAND = [70, yT, -37];
  P.HOUSE = { L: [-6.5, yT + 4.4, -4.75], U: [D.Lc + D.recess + 5.5, yT + 4.4, -4.75] };
  P.SHELF = [56, yT, -24];
  P.CLOUD = [D.Lc + 36, 27, 24];  /* 水が減ったときにうかぶ、雨をよぶ雲 */

  /* ---------- 絵の素 ---------- */
  var puffSp, rainCloud;
  function mkPuff() {
    puffSp = U.mk(64, 64);
    var x = puffSp.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    rainCloud = U.mk(256, 128);
    var c = rainCloud.getContext('2d'), r = U.rng(5150);
    for (var i = 0; i < 40; i++) {
      var cx = 30 + r() * 196, cy = 74 - Math.sin(Math.PI * (cx - 30) / 196) * (24 + r() * 22) + r() * 10, rr = 16 + r() * 20;
      var g2 = c.createRadialGradient(cx - rr * 0.2, cy - rr * 0.4, rr * 0.1, cx, cy, rr);
      g2.addColorStop(0, 'rgba(236,240,246,0.98)'); g2.addColorStop(0.6, 'rgba(196,206,220,0.92)'); g2.addColorStop(1, 'rgba(170,182,198,0)');
      c.fillStyle = g2; c.beginPath(); c.arc(cx, cy, rr, 0, U.TAU); c.fill();
    }
  }

  P.init = function () {
    G = LK.game; S = LK.ship;
    mkPuff();
    P.standN = 3;
    /* まわりの景色といっしょに、奥行きの順に描く */
    LK.scene.near.push(new Wheel(G.vf, '#2f7fd8', 1), new Wheel(G.vd, '#f07a1e', -1), new Stand(), new Shelf());
    LK.scene.far.push(new Pennants());
  };

  /* ---------- 3D の小さな箱（世界の軸にそろえた） ---------- */
  var bq = new Float64Array(12);
  function q(a, b, c, d, e, f, gg, h, i, j, k, l) { bq[0] = a; bq[1] = b; bq[2] = c; bq[3] = d; bq[4] = e; bq[5] = f; bq[6] = gg; bq[7] = h; bq[8] = i; bq[9] = j; bq[10] = k; bq[11] = l; return bq; }
  function box3(ctx, x0, x1, y0, y1, z0, z1, col, yMin) {
    if (R.facing(-1, 0, 0, x0, y0, z0)) R.fillS(ctx, q(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0), 4, R.shade(col, R.lit(-1, 0, 0)), yMin);
    if (R.facing(1, 0, 0, x1, y0, z0)) R.fillS(ctx, q(x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1), 4, R.shade(col, R.lit(1, 0, 0)), yMin);
    if (R.facing(0, 0, -1, x0, y0, z0)) R.fillS(ctx, q(x0, y0, z0, x0, y1, z0, x1, y1, z0, x1, y0, z0), 4, R.shade(col, R.lit(0, 0, -1)), yMin);
    if (R.facing(0, 0, 1, x0, y0, z1)) R.fillS(ctx, q(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1), 4, R.shade(col, R.lit(0, 0, 1)), yMin);
    R.fillS(ctx, q(x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1), 4, R.shade(col, R.lit(0, 1, 0)), yMin);
  }
  /* 円（中心 c、半径 r、面の2つの向き a, b）のパス */
  function circPath(ctx, cx, cy, cz, r, ax, ay, az, bx, by, bz, n, a0, a1) {
    var first = true, ok = false;
    a0 = a0 || 0; a1 = a1 === undefined ? U.TAU : a1;
    for (var i = 0; i <= n; i++) {
      var t = a0 + (a1 - a0) * i / n, c = Math.cos(t) * r, s = Math.sin(t) * r;
      cam.proj(cx + ax * c + bx * s, cy + ay * c + by * s, cz + az * c + bz * s, tmp);
      if (tmp.z < 1) { first = true; continue; }
      if (first) { ctx.moveTo(tmp.sx, tmp.sy); first = false; } else ctx.lineTo(tmp.sx, tmp.sy);
      ok = true;
    }
    return ok;
  }

  /* ---------- 弁のハンドル ---------- */
  function Wheel(v, col, sym) { this.v = v; this.col = col; this.sym = sym; this.x = v.x; this.y = yT + 2; this.z = P.WHEEL_Z; this.flat = false; }
  P.popped = {};  /* 外れて地面にころがったハンドル */
  Wheel.prototype.draw = function (ctx) {
    var v = this.v, x = this.x, z = this.z, wy = P.WHEEL_Y;
    /* 台 */
    box3(ctx, x - 0.9, x + 0.9, yT, yT + 3.4, z - 0.9, z + 0.9, [0.55, 0.6, 0.64]);
    /* 台の前の絵：水のしずく（入れる＝上向きの矢じるし、出す＝下向き） */
    cam.proj(x, yT + 1.9, z - 0.95, tmp);
    if (tmp.z > 1) {
      var s = 0.55 * tmp.s;
      ctx.fillStyle = this.col;
      ctx.beginPath(); ctx.moveTo(tmp.sx, tmp.sy - s * 1.25);
      ctx.quadraticCurveTo(tmp.sx + s * 0.85, tmp.sy - s * 0.1, tmp.sx + s * 0.75, tmp.sy + s * 0.35);
      ctx.arc(tmp.sx, tmp.sy + s * 0.3, s * 0.75, 0, Math.PI);
      ctx.quadraticCurveTo(tmp.sx - s * 0.85, tmp.sy - s * 0.1, tmp.sx, tmp.sy - s * 1.25); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, s * 0.22); ctx.lineCap = 'round';
      ctx.beginPath(); var dy = this.sym * s * 0.35;
      ctx.moveTo(tmp.sx - s * 0.4, tmp.sy + s * 0.35 + dy); ctx.lineTo(tmp.sx, tmp.sy + s * 0.35 - dy); ctx.lineTo(tmp.sx + s * 0.4, tmp.sy + s * 0.35 + dy); ctx.stroke();
      ctx.lineCap = 'butt';
    }
    /* 軸 */
    ctx.beginPath(); R.line(ctx, x, yT + 3.4, z, x, wy, z - 0.6);
    ctx.strokeStyle = '#4a5056'; ctx.lineWidth = Math.max(1.5, 0.35 * cam.f / Math.max(5, R.depth(x, wy, z))); ctx.stroke();
    if (v.popped) {
      /* 軸だけがくるくる回って、水がどんどん流れる */
      cam.proj(x, wy, z - 0.7, tmp);
      if (tmp.z > 1) {
        var rr = 0.5 * tmp.s, a = G.t * 14;
        ctx.strokeStyle = '#6b7178'; ctx.lineWidth = Math.max(2, 0.25 * tmp.s);
        ctx.beginPath(); ctx.moveTo(tmp.sx - Math.cos(a) * rr, tmp.sy - Math.sin(a) * rr); ctx.lineTo(tmp.sx + Math.cos(a) * rr, tmp.sy + Math.sin(a) * rr); ctx.stroke();
      }
      return;
    }
    drawWheel(ctx, x, wy, z - 0.7, P.WHEEL_R, v.ang * (this.sym > 0 ? -1 : 1), -0.55, this.col, v.open);
  };
  /* ハンドル（輪・6本のスポーク・持ち手）。tilt = 0 で立つ、π/2 で地面にねる */
  function drawWheel(ctx, x, y, z, r, ang, tilt, col, glow) {
    var ct = Math.cos(tilt), st = Math.sin(tilt);
    /* 面の向き：a = +x、b = 上（tilt で手前へたおれる） */
    var ax = 1, ay = 0, az = 0, bx = 0, by = ct, bz = -st;
    cam.proj(x, y, z, tmp);
    if (tmp.z < 1) return;
    var lw = Math.max(2, 0.42 * tmp.s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var k = 0; k < 3; k++) {
      var t = ang + k * Math.PI / 3, c = Math.cos(t) * r * 0.93, s = Math.sin(t) * r * 0.93;
      cam.proj(x - ax * c - bx * s, y - ay * c - by * s, z - az * c - bz * s, tmp);
      cam.proj(x + ax * c + bx * s, y + ay * c + by * s, z + az * c + bz * s, tmp2);
      ctx.moveTo(tmp.sx, tmp.sy); ctx.lineTo(tmp2.sx, tmp2.sy);
    }
    ctx.strokeStyle = U.css(U.mul3(U.hex(col), 0.75)); ctx.lineWidth = lw * 0.55; ctx.stroke();
    ctx.beginPath(); circPath(ctx, x, y, z, r, ax, ay, az, bx, by, bz, 22);
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
    ctx.beginPath(); circPath(ctx, x, y, z, r, ax, ay, az, bx, by, bz, 22);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = lw * 0.3; ctx.stroke();
    /* 持ち手のこぶ */
    for (k = 0; k < 6; k++) {
      var t2 = ang + k * Math.PI / 3;
      cam.proj(x + (ax * Math.cos(t2) + bx * Math.sin(t2)) * r * 1.08, y + (ay * Math.cos(t2) + by * Math.sin(t2)) * r * 1.08, z + (az * Math.cos(t2) + bz * Math.sin(t2)) * r * 1.08, tmp2);
      ctx.fillStyle = '#f4efe2'; ctx.beginPath(); ctx.arc(tmp2.sx, tmp2.sy, lw * 0.62, 0, U.TAU); ctx.fill();
    }
    cam.proj(x, y, z, tmp);
    ctx.fillStyle = '#3a3f45'; ctx.beginPath(); ctx.arc(tmp.sx, tmp.sy, lw * 0.85, 0, U.TAU); ctx.fill();
    if (glow > 0.05) {
      /* 開いているあいだ、まんなかが光る */
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.8, glow * 0.5).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(tmp.sx, tmp.sy, lw * 0.45, 0, U.TAU); ctx.fill();
    }
    ctx.lineCap = 'butt'; ctx.lineWidth = 0.8;
  }

  /* ハンドルが外れて、ぽーんと飛んで、ころころ転がって、ぱたんとねる */
  P.popWheel = function (v) {
    P.popped[v.name] = { v: v, x: v.x, y: P.WHEEL_Y, z: P.WHEEL_Z - 0.7, vx: (v === G.vf ? -1 : 1) * (2 + rnd() * 2), vy: 7.5, vz: -1.5, ang: v.ang, spin: 12, tilt: 0, st: 'fly', t: 0 };
  };
  P.fixWheel = function (v) {
    var w = P.popped[v.name];
    if (w) { w.st = 'hop'; w.t = 0; w.fx = w.x; w.fy = w.y; w.fz = w.z; w.ft = w.tilt; }
    P.fx('sparkle', [v.x, P.WHEEL_Y, P.WHEEL_Z]);
  };
  function updWheels(dt) {
    for (var k in P.popped) {
      var w = P.popped[k];
      if (!w) continue;
      w.t += dt;
      if (w.st === 'fly') {
        w.vy -= 9.8 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt; w.ang += w.spin * dt;
        if (w.y < yT + P.WHEEL_R && w.vy < 0) { w.y = yT + P.WHEEL_R; w.st = 'roll'; w.t = 0; LK.audio.tick(); }
      } else if (w.st === 'roll') {
        w.x += w.vx * dt; w.vx *= Math.exp(-0.8 * dt); w.ang -= w.vx / P.WHEEL_R * dt;
        w.z = Math.max(-14, w.z - 0.6 * dt);
        if (w.t > 1.6) { w.tilt = Math.min(Math.PI / 2, w.tilt + dt * 3.5 * (1 + w.tilt)); w.y = yT + 0.25 + (P.WHEEL_R - 0.25) * Math.cos(w.tilt); if (w.tilt >= Math.PI / 2) { w.st = 'flat'; LK.audio.tick(); } }
      } else if (w.st === 'flat') {
        w.ang += Math.sin(w.t * 2) * 0.002;
      } else if (w.st === 'hop') {
        var u = Math.min(1, w.t / 0.75), e = U.easeInOut(u);
        w.x = U.lerp(w.fx, w.v.x, e); w.z = U.lerp(w.fz, P.WHEEL_Z - 0.7, e);
        w.y = U.lerp(w.fy, P.WHEEL_Y, e) + Math.sin(Math.PI * u) * 5;
        w.tilt = U.lerp(w.ft, 0, e); w.ang += dt * 9;
        if (u >= 1) P.popped[k] = null;
      }
    }
  }
  function drawPoppedWheels(ctx) {
    for (var k in P.popped) {
      var w = P.popped[k];
      if (!w) continue;
      drawWheel(ctx, w.x, w.y, w.z, P.WHEEL_R, w.ang, w.tilt, k === 'F' ? '#2f7fd8' : '#f07a1e', 0);
    }
  }

  /* ---------- 浮き輪 ---------- */
  P.rings = [];
  function Stand() { this.x = P.STAND[0]; this.y = yT + 1; this.z = P.STAND[2]; }
  Stand.prototype.draw = function (ctx) {
    var x = this.x, z = this.z;
    ctx.beginPath(); R.line(ctx, x, yT, z, x, yT + 5.6, z);
    ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = Math.max(2, 0.5 * cam.f / Math.max(5, R.depth(x, yT + 2, z))); ctx.stroke();
    for (var i = 0; i < P.standN; i++) ringUpright(ctx, x + (i - (P.standN - 1) / 2) * 0.45, yT + 3.7 - i * 0.12, z - 0.4 - i * 0.2, 1.7);
  };
  function ringUpright(ctx, x, y, z, r) {
    cam.proj(x, y, z, tmp);
    if (tmp.z < 1) return;
    var lw = Math.max(2.5, 0.36 * r * tmp.s);
    for (var s = 0; s < 8; s++) {
      ctx.beginPath(); circPath(ctx, x, y, z, r, 1, 0, 0, 0, 1, 0, 3, s * U.TAU / 8, (s + 1) * U.TAU / 8);
      ctx.strokeStyle = s % 2 ? '#f6f3ea' : '#ef4a32'; ctx.lineWidth = lw; ctx.stroke();
    }
  }
  function ringFlat(ctx, x, y, z, r, tilt) {
    cam.proj(x, y, z, tmp);
    if (tmp.z < 1) return;
    var lw = Math.max(2.5, 0.38 * r * tmp.s), ct = Math.cos(tilt || 0), st = Math.sin(tilt || 0);
    /* 影 */
    ctx.beginPath(); circPath(ctx, x, y - 0.12, z, r * 1.05, 1, 0, 0, 0, 0, 1, 14);
    ctx.strokeStyle = 'rgba(10,30,34,0.35)'; ctx.lineWidth = lw * 1.1; ctx.stroke();
    for (var s = 0; s < 8; s++) {
      ctx.beginPath(); circPath(ctx, x, y, z, r, 1, 0, 0, 0, st, ct, 3, s * U.TAU / 8, (s + 1) * U.TAU / 8);
      ctx.strokeStyle = s % 2 ? '#f6f3ea' : '#ef4a32'; ctx.lineWidth = lw; ctx.stroke();
    }
  }
  /* 浮き輪の台をさわった：浮き輪を閘室へ投げる */
  P.throwRing = function () {
    if (P.standN <= 0) { LK.audio.tick(); return false; }
    P.standN--;
    /* 船のいないところへ。閘室の水が低いと手前は壁のかげになるので、まんなかより向こうへ */
    var tx = P.STAND[0] + (rnd() - 0.5) * 8, tz = 14 + rnd() * 5;
    if (S.x < tx + 8 && S.x + S.L > tx - 8 && S.z > 4 && S.z < D.Wc - 4) {
      var r0 = S.x - 4, r1 = S.x + S.L + 4;
      if (r1 + 8 < D.Lc - 6) tx = r1 + 4 + rnd() * 4; else if (r0 - 8 > D.apex + 6) tx = r0 - 4 - rnd() * 4; else tz = 2.6 + rnd() * 0.8;
    }
    P.rings.push({ x: P.STAND[0], y: yT + 3.7, z: P.STAND[2], fx: P.STAND[0], fy: yT + 3.7, fz: P.STAND[2], tx: tx, tz: tz, vx: 0, vz: 0, st: 'fly', t: 0, tilt: 1.2, rider: 0, side: 'ch', hop: 0, refill: 0 });
    LK.audio.whoosh();
    return true;
  };
  function ringSide(x) { return x < 0 ? 'down' : x > D.Lc + 2 ? 'up' : 'ch'; }
  /* 浮き輪をさわった：ぷかっと、すすむ */
  P.pushRing = function (r) {
    var GL = D.gates.low, GU = D.gates.up, d;
    if (r.st !== 'water') return;
    if (r.side === 'down') d = 1;
    else if (r.side === 'up') d = r.rider ? 1 : -1;
    else d = GU.open > 0.35 ? 1 : GL.open > 0.35 ? -1 : (r.x < D.Lc * 0.5 ? 1 : -1);
    r.vx += d * 6.5; r.vz += (rnd() - 0.5) * 1.2; r.hop = 1; r.pushT = G.t;
    LK.audio.boop();
  };
  function ringPassLimit(gt) { return gt.open >= 0.35; }
  function updRings(dt) {
    var GL = D.gates.low, GU = D.gates.up, i;
    for (i = P.rings.length - 1; i >= 0; i--) {
      var r = P.rings[i];
      r.t += dt;
      if (r.st === 'fly') {
        var u = Math.min(1, r.t / 0.8), lvl = G.levelAt(r.tx);
        r.x = U.lerp(r.fx, r.tx, u); r.z = U.lerp(r.fz, r.tz, u);
        r.y = U.lerp(r.fy, lvl + 0.15, u) + Math.sin(Math.PI * u) * 4;
        r.tilt = 1.2 * (1 - u);
        if (u >= 1) { r.st = 'water'; r.t = 0; LK.audio.plop(0); LK.water.addRing(r.x, r.z); }
        continue;
      }
      /* 流れにのって動く */
      var cur = G.currentAt(r.x) * 1.4, tb = G.turbAt(r.x);
      r.vx += (cur - r.vx) * U.sat(Math.abs(cur) * 0.8) * 0.5 * dt + (rnd() - 0.5) * tb * 1.2 * dt;
      r.vz += (rnd() - 0.5) * tb * 1.5 * dt;
      var dmp = Math.exp(-0.35 * dt);
      r.vx *= dmp; r.vz *= dmp;
      if (r.rider) r.vx += (0.9 - r.vx) * 0.3 * dt;
      var nx = r.x + r.vx * dt, nz = r.z + r.vz * dt;
      /* 閉まった門は通れない（浮き輪は小さいので、半分開いていれば通れる） */
      if (!ringPassLimit(GL)) {
        if (r.x < 0 && nx > -1.2) { nx = -1.2; r.vx = -Math.abs(r.vx) * 0.4; }
        if (r.x > 0 && nx < D.apex + D.gateT + 1) { nx = D.apex + D.gateT + 1; r.vx = Math.abs(r.vx) * 0.4; }
      }
      if (!ringPassLimit(GU) || (G.lv[1] < D.upBot - 0.2 && G.lv[2] > G.lv[1] + 0.5)) {
        if (r.x < D.Lc && nx > D.Lc - 1.2) { nx = D.Lc - 1.2; r.vx = -Math.abs(r.vx) * 0.4; }
        if (r.x > D.Lc && nx < D.Lc + D.apex + D.gateT + 1) { nx = D.Lc + D.apex + D.gateT + 1; r.vx = Math.abs(r.vx) * 0.4; }
      }
      /* 船にはよける */
      if (nx > S.x - 1 && nx < S.x + S.L + 1 && Math.abs(nz - S.z) < 8.8) nz = nz < S.z ? Math.min(nz, S.z - 8.8) : Math.max(nz, S.z + 8.8);
      if (nz < 1.3) { nz = 1.3; r.vz = Math.abs(r.vz) * 0.5; }
      if (nz > D.Wc - 1.3) { nz = D.Wc - 1.3; r.vz = -Math.abs(r.vz) * 0.5; }
      r.x = nx; r.z = nz;
      r.hop = Math.max(0, r.hop - dt * 2.5);
      r.y = G.levelAt(r.x) + 0.12 + 0.06 * Math.sin(G.t * 2 + i) + 0.6 * Math.sin(Math.PI * r.hop) + tb * 0.04 * Math.sin(G.t * 7 + i * 2);
      r.tilt = U.approach(r.tilt, tb * 0.08 * Math.sin(G.t * 3 + i), 2, dt);
      /* 門を通りぬけた */
      var side = ringSide(r.x);
      if (side !== r.side) {
        var from = r.side; r.side = side;
        var z = G.zone();
        if (from === 'ch' && side === 'up' && z !== 'ch' && z !== 'gate') {
          /* 船じゃなくて、浮き輪だけが上へ通った！ かもめが乗って、ゆっくり上流へ */
          G.found('ringPass'); r.rider = 1; r.pushT = G.t + 6; LK.audio.gull(0.3); LK.audio.toot3(); P.fx('sparkle', [r.x, r.y + 1, r.z]);
          LK.life.landGull(r);
        } else if (from === 'ch' && side === 'down') { LK.audio.plop(-0.4); }
      }
      if (r.x < -160 || r.x > D.Lc + 230) { P.rings.splice(i, 1); continue; }
    }
    /* 台に浮き輪がもどる */
    if (P.standN + P.rings.length < 3) { P.refillT = (P.refillT || 0) + dt; if (P.refillT > 4) { P.refillT = 0; P.standN++; } }
  }
  P.rushRings = function (gt, k) {
    for (var i = 0; i < P.rings.length; i++) {
      var r = P.rings[i];
      if (Math.abs(r.x - gt.xh) < 90) { r.vx += -(4 + 6 * k) * (0.6 + rnd() * 0.6); r.vz += (rnd() - 0.5) * 6 * k; r.hop = 1; }
    }
    for (i = 0; i < P.boxes.length; i++) {
      var b = P.boxes[i];
      if (b.st === 'float' && Math.abs(b.x - gt.xh) < 90) { b.vx += -(2 + 4 * k); b.vz += (rnd() - 0.5) * 3 * k; }
    }
  };
  function drawRings(ctx, far) {
    for (var i = 0; i < P.rings.length; i++) {
      var r = P.rings[i];
      if ((r.z > S.z) !== far && r.st === 'water') continue;
      if (r.st === 'fly' && far) continue;
      ringFlat(ctx, r.x, r.y, r.z, 1.9, r.tilt);
      if (r.rider) drawSitGull(ctx, r.x, r.y + 0.25, r.z, r.t);
    }
  }
  function drawSitGull(ctx, x, y, z, t) {
    cam.proj(x, y, z, tmp);
    if (tmp.z < 2) return;
    var s = Math.max(4, 1.5 * tmp.s), bob = Math.sin(t * 3) * s * 0.05;
    ctx.fillStyle = '#fbfbf8';
    ctx.beginPath(); ctx.ellipse(tmp.sx, tmp.sy - s * 0.5 + bob, s * 0.75, s * 0.42, 0, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(tmp.sx + s * 0.6, tmp.sy - s * 0.95 + bob, s * 0.3, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#9aa2aa'; ctx.beginPath(); ctx.ellipse(tmp.sx - s * 0.1, tmp.sy - s * 0.6 + bob, s * 0.55, s * 0.22, -0.15, 0, U.TAU); ctx.fill();
    ctx.fillStyle = '#f0a020'; ctx.beginPath(); ctx.moveTo(tmp.sx + s * 0.85, tmp.sy - s * 0.98 + bob); ctx.lineTo(tmp.sx + s * 1.2, tmp.sy - s * 0.9 + bob); ctx.lineTo(tmp.sx + s * 0.85, tmp.sy - s * 0.85 + bob); ctx.fill();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(tmp.sx + s * 0.68, tmp.sy - s * 1.02 + bob, Math.max(0.8, s * 0.06), 0, U.TAU); ctx.fill();
  }

  /* ---------- 水に落ちたコンテナ ---------- */
  P.boxes = [];
  P.fallBox = function (b, side) {
    P.boxes.push({ x: b.x, y: b.y, z: b.z, vx: S.v * 0.6, vy: 2.5, vz: side * (2.6 + rnd()), col: b.col, slot: b.i, st: 'fall', t: 0, ship: S.seed, tilt: 0 });
  };
  P.floatingBox = function () {
    for (var i = 0; i < P.boxes.length; i++) if (P.boxes[i].st === 'float') return P.boxes[i];
    return null;
  };
  P.tapBox = function (b) {
    if (b.st !== 'float') return;
    if (b.ship !== S.seed) { b.st = 'away'; b.t = 0; return; }
    b.st = 'hop'; b.t = 0; b.fx = b.x; b.fy = b.y; b.fz = b.z;
    LK.audio.boop(1.4);
  };
  function updBoxes(dt) {
    for (var i = P.boxes.length - 1; i >= 0; i--) {
      var b = P.boxes[i], lvl = G.levelAt(b.x);
      b.t += dt;
      if (b.st === 'fall') {
        b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        b.z = U.clamp(b.z, 1.4, D.Wc - 1.4);
        b.tilt += dt * 1.5 * (b.vz > 0 ? 1 : -1);
        if (b.y < lvl + 0.4) {
          b.st = 'float'; b.y = lvl + 0.4; b.t = 0; b.vy = 0;
          LK.water.addRing(b.x, b.z); LK.water.addRing(b.x + 4, b.z); LK.water.addRing(b.x - 4, b.z);
          for (var k = 0; k < 14; k++) LK.water.addDrop(b.x + (rnd() - 0.5) * 10, lvl + 0.3, b.z + (rnd() - 0.5) * 2, (rnd() - 0.5) * 3, 3 + rnd() * 4, (rnd() - 0.5) * 3, 0.4 + rnd() * 0.4, 1.4);
          LK.audio.plop(0); LK.audio.splashBig(0.7);
        }
      } else if (b.st === 'float') {
        var cur = G.currentAt(b.x), tb = G.turbAt(b.x);
        b.vx += (cur - b.vx) * 0.3 * dt; b.vz += (rnd() - 0.5) * tb * dt;
        b.vx *= Math.exp(-0.4 * dt); b.vz *= Math.exp(-0.6 * dt);
        /* 船のかげにかくれていたら、すいている方へゆっくりながれて出てくる */
        if (b.x + 7 > S.x && b.x - 7 < S.x + S.L && Math.abs(b.z - S.z) < 11) {
          var room0 = S.x - (b.x > 0 && b.x < D.Lc ? D.apex + 8 : -1e3), room1 = (b.x > 0 && b.x < D.Lc ? D.Lc - 7 : 1e4) - S.x - S.L;
          b.vx += (room1 > room0 ? 1 : -1) * 1.1 * dt;
        }
        var nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
        if (nx + 6 > S.x && nx - 6 < S.x + S.L && Math.abs(nz - S.z) < 8.9) nz = nz < S.z ? Math.min(nz, S.z - 8.9) : Math.max(nz, S.z + 8.9);
        var GL = D.gates.low, GU = D.gates.up;
        if (GL.open < 0.8) { if (b.x < 0 && nx > -7) nx = -7; if (b.x > 0 && nx < D.apex + 8) nx = D.apex + 8; }
        if (GU.open < 0.8) { if (b.x < D.Lc && nx > D.Lc - 7) nx = D.Lc - 7; if (b.x > D.Lc && nx < D.Lc + D.apex + 8) nx = D.Lc + D.apex + 8; }
        b.x = nx; b.z = U.clamp(nz, 1.4, D.Wc - 1.4);
        b.y = lvl + 0.4 + 0.12 * Math.sin(G.t * 1.6 + i) + tb * 0.05 * Math.sin(G.t * 5 + i);
        b.tilt = U.approach(b.tilt, 0.05 * Math.sin(G.t * 1.3 + i), 1.5, dt);
        if (b.ship !== S.seed) { b.st = 'away'; b.t = 0; }
      } else if (b.st === 'hop') {
        var to = S.slotPos(b.slot), u = Math.min(1, b.t / 0.9), e = U.easeInOut(u);
        b.x = U.lerp(b.fx, to[0], e); b.z = U.lerp(b.fz, to[2], e);
        b.y = U.lerp(b.fy, to[1] - 1.3, e) + Math.sin(Math.PI * u) * 9; b.tilt = (1 - u) * 0.4;
        if (u >= 1) { S.restack(b.slot, b.col); P.boxes.splice(i, 1); P.fx('sparkle', [to[0], to[1] + 1.5, to[2]]); LK.audio.pip(); }
      } else if (b.st === 'away') {
        /* べつの船の荷：ゆっくり沈まずに、遠くへながれていく */
        b.x += (S.dir > 0 ? -1 : 1) * 3 * dt; b.y = lvl + 0.4;
        if (b.t > 8) P.boxes.splice(i, 1);
      }
    }
  }
  function drawBoxes(ctx, far) {
    for (var i = 0; i < P.boxes.length; i++) {
      var b = P.boxes[i];
      if ((b.z > S.z) !== far && b.st === 'float') continue;
      if (b.st !== 'float' && far) continue;
      var c = typeof b.col === 'string' ? U.hex(b.col) : b.col, hw = 1.22, hl = 6.1, hh = 1.28, ty = b.tilt * hw;
      var yMin = b.st === 'hop' ? undefined : G.levelAt(b.x);
      box3(ctx, b.x - hl, b.x + hl, b.y - hh, b.y + hh + ty * 0.3, b.z - hw, b.z + hw, c, yMin);
      if (b.st === 'away') continue;
    }
  }

  /* ---------- 川底と宝物 ---------- */
  var KINDS = ['chest', 'boot', 'ball', 'bottle', 'duck', 'tire', 'shell', 'anchor', 'crab', 'star'];
  P.bed = { items: [], made: false, marks: [] };
  P.makeBed = function () {
    var b = P.bed, i;
    b.items.length = 0; b.made = true;
    var pool = KINDS.slice(), n = 5;
    for (i = 0; i < n; i++) {
      var k = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      if (i === 0 && rnd() < 0.5) k = 'chest';
      b.items.push({ kind: k, x: D.Lc + 16 + i * 13 + rnd() * 5, z: 6 + rnd() * 14, st: 'bed', t: 0, ph: rnd() * 9 });
    }
    if (!b.marks.length) {
      var r = U.rng(321);
      for (i = 0; i < 46; i++) b.marks.push({ x: D.Lc + 6 + Math.pow(r(), 1.4) * 260, z: 1 + r() * (D.Wc - 2), r: 0.3 + r() * 1.1, k: r() < 0.55 ? 0 : r() < 0.6 ? 1 : 2 });
    }
  };
  /* 水の中に描く川底（上の運河の水面の多角形で切りぬいた中で、水より先に） */
  P.drawBed = function (ctx, reveal) {
    var y = D.upBot, Lc = D.Lc;
    R.fill(ctx, [Lc, y, 0, 900, y, 0, 900, y, D.Wc, Lc, y, D.Wc], 4, U.css(U.mix3([0.62, 0.54, 0.38], [0.4, 0.37, 0.3], 0.3 * (1 - reveal))));
    var b = P.bed, i, m;
    /* 砂のしま・石・水たまり */
    for (i = 0; i < b.marks.length; i++) {
      m = b.marks[i];
      cam.proj(m.x, y + 0.02, m.z, tmp);
      if (tmp.z < 2) continue;
      var s = m.r * tmp.s, dy = cam.y - y, kk = Math.max(0.15, dy / Math.sqrt(dy * dy + tmp.z * tmp.z));
      if (s < 0.7) continue;
      ctx.fillStyle = m.k === 0 ? 'rgba(120,104,78,0.55)' : m.k === 1 ? 'rgba(128,128,122,0.95)' : 'rgba(60,98,104,0.8)';
      ctx.beginPath(); ctx.ellipse(tmp.sx, tmp.sy, s * (m.k === 2 ? 3 : 1.4), s * kk * (m.k === 2 ? 2.2 : 1.1), 0, 0, U.TAU); ctx.fill();
    }
    ctx.beginPath();
    for (var x = Lc + 8; x < Lc + 220; x += 9) {
      for (var zz = 3; zz < D.Wc - 2; zz += 6) { R.line(ctx, x, y + 0.02, zz, x + 3, y + 0.02, zz + 2.5); }
    }
    ctx.strokeStyle = 'rgba(90,76,52,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    for (i = 0; i < b.items.length; i++) { var it = b.items[i]; if (it.st === 'bed') drawItemAt(ctx, it, it.x, y, it.z); }
  };
  P.bedExposed = function () { return G.lv[2] < D.upBot + 0.9; };
  P.tapItem = function (it) {
    if (it.st !== 'bed') return;
    it.st = 'pop'; it.t = 0;
    var A = LK.audio;
    if (it.kind === 'chest') A.treasure(); else A.boop(1.2);
    G.found('treasure');
    var sh = G.save.shelf;
    it.slot = sh.indexOf(it.kind);
    if (it.slot < 0) { sh.push(it.kind); it.slot = sh.length - 1; it.isNew = true; G.persist(); }
    P.fx('sparkle', [it.x, D.upBot + 1, it.z]);
  };
  function shelfPos(i) { return [P.SHELF[0] + 1.8 + (i % 10) * 4.2, yT + 1.25, P.SHELF[2] - Math.floor(i / 10) * 2.6]; }
  function updBed(dt) {
    var b = P.bed;
    for (var i = b.items.length - 1; i >= 0; i--) {
      var it = b.items[i];
      it.t += dt;
      if (it.kind === 'crab' && it.st === 'bed' && P.bedExposed()) it.z = U.clamp(it.z + Math.sin(G.t * 0.7 + it.ph) * dt * 1.2, 2, D.Wc - 2);
      if (it.st === 'pop') {
        var to = shelfPos(it.slot), u = Math.min(1, Math.max(0, (it.t - 1.0) / 1.2));
        if (it.t < 1.0) { it.py = D.upBot + Math.sin(Math.min(1, it.t / 0.5) * Math.PI * 0.5) * 2.5; it.px = it.x; it.pz = it.z; }
        else {
          var e = U.easeInOut(u);
          if (!it.fx) { it.fx = it.x; it.fz = it.z; }
          it.px = U.lerp(it.fx, to[0], e); it.pz = U.lerp(it.fz, to[2], e); it.py = U.lerp(D.upBot + 2.5, to[1], e) + Math.sin(Math.PI * u) * 14;
        }
        if (u >= 1) { b.items.splice(i, 1); LK.audio.pip(); P.fx('sparkle', to); }
      }
    }
  }

  /* 宝物の絵（画面の上で。s は 1m の大きさ） */
  function drawItem(ctx, kind, x, y, s, t, open) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var i;
    if (kind === 'chest') {
      ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-0.75 * s, -0.7 * s, 1.5 * s, 0.7 * s);
      ctx.fillStyle = '#e8b83a'; ctx.fillRect(-0.75 * s, -0.45 * s, 1.5 * s, 0.12 * s); ctx.fillRect(-0.1 * s, -0.55 * s, 0.2 * s, 0.3 * s);
      if (open) {
        ctx.fillStyle = '#6d4520'; ctx.beginPath(); ctx.ellipse(0, -0.95 * s, 0.75 * s, 0.32 * s, 0, Math.PI, U.TAU); ctx.fill();
        ctx.fillStyle = '#ffd93a';
        for (i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc((i - 2.5) * 0.22 * s, -0.72 * s - (i % 2) * 0.1 * s, 0.14 * s, 0, U.TAU); ctx.fill(); }
      } else {
        ctx.fillStyle = '#9d6a35'; ctx.beginPath(); ctx.ellipse(0, -0.7 * s, 0.75 * s, 0.3 * s, 0, Math.PI, U.TAU); ctx.fill();
        ctx.fillStyle = '#e8b83a'; ctx.fillRect(-0.75 * s, -0.75 * s, 1.5 * s, 0.08 * s);
      }
    } else if (kind === 'boot') {
      ctx.fillStyle = '#6b4a2e'; ctx.fillRect(-0.25 * s, -1.0 * s, 0.45 * s, 0.85 * s);
      ctx.beginPath(); ctx.moveTo(-0.25 * s, -0.25 * s); ctx.lineTo(0.65 * s, -0.25 * s); ctx.quadraticCurveTo(0.8 * s, -0.05 * s, 0.6 * s, 0); ctx.lineTo(-0.25 * s, 0); ctx.fill();
      ctx.fillStyle = '#3a2818'; ctx.fillRect(-0.28 * s, -0.06 * s, 0.95 * s, 0.08 * s);
    } else if (kind === 'ball') {
      var cols = ['#e8433a', '#ffffff', '#2f8fe0', '#f2c21b'];
      for (i = 0; i < 4; i++) { ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.moveTo(0, -0.45 * s); ctx.arc(0, -0.45 * s, 0.45 * s, t * 0.5 + i * Math.PI / 2, t * 0.5 + (i + 1) * Math.PI / 2); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-0.15 * s, -0.6 * s, 0.1 * s, 0, U.TAU); ctx.fill();
    } else if (kind === 'bottle') {
      ctx.rotate(-0.25);
      ctx.fillStyle = 'rgba(70,160,90,0.85)'; ctx.fillRect(-0.55 * s, -0.42 * s, 0.85 * s, 0.38 * s);
      ctx.fillRect(0.28 * s, -0.33 * s, 0.25 * s, 0.2 * s);
      ctx.fillStyle = '#b08850'; ctx.fillRect(0.5 * s, -0.31 * s, 0.1 * s, 0.16 * s);
      ctx.fillStyle = '#f4ecd6'; ctx.fillRect(-0.4 * s, -0.36 * s, 0.45 * s, 0.25 * s);
    } else if (kind === 'duck') {
      ctx.fillStyle = '#f6d22a'; ctx.beginPath(); ctx.ellipse(0, -0.35 * s, 0.5 * s, 0.32 * s, 0, 0, U.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0.32 * s, -0.75 * s, 0.24 * s, 0, U.TAU); ctx.fill();
      ctx.fillStyle = '#f08a24'; ctx.beginPath(); ctx.ellipse(0.6 * s, -0.7 * s, 0.14 * s, 0.07 * s, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(0.38 * s, -0.8 * s, 0.045 * s, 0, U.TAU); ctx.fill();
    } else if (kind === 'tire') {
      ctx.strokeStyle = '#2a2b2e'; ctx.lineWidth = 0.28 * s;
      ctx.beginPath(); ctx.ellipse(0, -0.25 * s, 0.6 * s, 0.25 * s, 0, 0, U.TAU); ctx.stroke();
    } else if (kind === 'shell') {
      ctx.fillStyle = '#f2a2b8';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 0.6 * s, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#d0708a'; ctx.lineWidth = Math.max(1, 0.05 * s);
      for (i = 0; i < 5; i++) { var a = Math.PI * (1.15 + i * 0.175); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 0.58 * s, Math.sin(a) * 0.58 * s); ctx.stroke(); }
    } else if (kind === 'anchor') {
      ctx.strokeStyle = '#5d646b'; ctx.lineWidth = 0.16 * s;
      ctx.beginPath(); ctx.moveTo(0, -1.0 * s); ctx.lineTo(0, -0.1 * s); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -0.45 * s, 0.45 * s, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.3 * s, -0.8 * s); ctx.lineTo(0.3 * s, -0.8 * s); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -1.1 * s, 0.12 * s, 0, U.TAU); ctx.stroke();
    } else if (kind === 'crab') {
      ctx.fillStyle = '#e2502e';
      ctx.beginPath(); ctx.ellipse(0, -0.3 * s, 0.45 * s, 0.28 * s, 0, 0, U.TAU); ctx.fill();
      var cl = Math.sin(t * 6) * 0.08 * s;
      ctx.beginPath(); ctx.arc(-0.6 * s, -0.55 * s + cl, 0.16 * s, 0, U.TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0.6 * s, -0.55 * s - cl, 0.16 * s, 0, U.TAU); ctx.fill();
      ctx.strokeStyle = '#e2502e'; ctx.lineWidth = Math.max(1, 0.06 * s);
      for (i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.moveTo(i * 0.15 * s, -0.5 * s); ctx.lineTo(i * 0.2 * s, -0.72 * s); ctx.stroke(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-0.2 * s, -0.75 * s, 0.09 * s, 0, U.TAU); ctx.arc(0.2 * s, -0.75 * s, 0.09 * s, 0, U.TAU); ctx.fill();
      ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(-0.2 * s, -0.75 * s, 0.045 * s, 0, U.TAU); ctx.arc(0.2 * s, -0.75 * s, 0.045 * s, 0, U.TAU); ctx.fill();
    } else if (kind === 'star') {
      ctx.fillStyle = '#f39a3a'; ctx.beginPath();
      for (i = 0; i < 10; i++) { var rr = (i % 2 ? 0.22 : 0.55) * s, aa = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(aa) * rr, -0.4 * s + Math.sin(aa) * rr * 0.75); }
      ctx.fill();
    }
    ctx.restore();
  }
  function drawItemAt(ctx, it, x, y, z, open, sc, mn) {
    cam.proj(x, y, z, tmp);
    if (tmp.z < 2) return;
    var s = Math.max(mn || 20, (sc || 3.2) * tmp.s);
    drawItem(ctx, it.kind, tmp.sx, tmp.sy, s, G.t + (it.ph || 0), open);
  }

  /* ---------- 宝物の棚（手前の岸。集めたものが残る） ---------- */
  function Shelf() { this.x = P.SHELF[0] + 17; this.y = yT; this.z = P.SHELF[2]; }
  Shelf.prototype.draw = function (ctx) {
    var sh = G.save.shelf;
    if (!sh.length) return;
    var x0 = P.SHELF[0], z0 = P.SHELF[2], rows = Math.ceil(sh.length / 10), w = Math.min(10, sh.length) * 4.2 + 1.2;
    box3(ctx, x0, x0 + w, yT, yT + 0.9, z0 - 1.2 - (rows - 1) * 2.6, z0 + 1.2, [0.62, 0.44, 0.28]);
    for (var i = 0; i < sh.length; i++) {
      var p = shelfPos(i);
      drawItemAt(ctx, { kind: sh[i], ph: i }, p[0], p[1] - 0.35, p[2], sh[i] === 'chest', 1.6, 9);
    }
  };

  /* ---------- 見つけた結果の小旗（向こう岸の街灯のあいだに） ---------- */
  function Pennants() { this.x = 70; this.y = yT + 6; this.z = D.Wc + D.T - 1; }
  Pennants.prototype.draw = function (ctx) {
    var ids = G.OUT_IDS, z = D.Wc + D.T - 1.2, y = yT + 7.2, n = ids.length, x0 = -9, dx = 7.6;
    ctx.beginPath(); R.line(ctx, x0 - 3, y + 0.6, z, x0 + dx * n, y + 0.6, z);
    ctx.strokeStyle = 'rgba(80,80,80,0.6)'; ctx.lineWidth = 1; ctx.stroke();
    for (var i = 0; i < n; i++) {
      var id = ids[i];
      if (!G.save.found[id]) continue;
      var x = x0 + i * dx, isNew = G.newFlag === id && G.newFlagT > 0;
      var k = isNew ? U.easeOut(1 - G.newFlagT / 3) : 1, fl = 0.35 * Math.sin(G.t * 3 + i);
      R.fill(ctx, [x - 1.2, y + 0.6, z, x + 1.2, y + 0.6, z, x + fl, y + 0.6 - 2.6 * k, z], 3, G.OUT[id]);
      if (isNew) {
        cam.proj(x, y - 0.6, z, tmp);
        if (tmp.z > 1) star(ctx, tmp.sx, tmp.sy, Math.max(6, 2.2 * tmp.s) * (1 + 0.3 * Math.sin(G.t * 10)), 0.9, '#fff7c0');
      }
    }
  };

  /* ---------- 効果（きらきら・こつん・トントン・湯気） ---------- */
  var fxs = [], puffs = [], balloons = [], rainDrops = [], rainRings = [];
  P.fx = function (kind, a) {
    if (kind === 'sparkle') fxs.push({ k: 's', x: a[0], y: a[1], z: a[2], t: 0, life: 1.1 });
    else if (kind === 'bonk' || kind === 'bump') {
      fxs.push({ k: 'b', x: a[0], y: a[1], z: a[2], t: 0, life: 0.6 });
      for (var i = 0; i < 8; i++) LK.water.addDrop(a[0] + (rnd() - 0.5) * 3, G.levelAt(a[0]) + 0.3, a[2] + (rnd() - 0.5) * 3, (rnd() - 0.5) * 3, 2 + rnd() * 3, (rnd() - 0.5) * 3, 0.35 + rnd() * 0.3, 1);
    } else if (kind === 'hammer') {
      var gp = G.gatePos(a);
      fxs.push({ k: 'h', x: gp[0], y: gp[1] + 1.5, z: 1.5, t: 0, life: 0.55 });
      fxs.push({ k: 's', x: gp[0], y: gp[1], z: gp[2], t: 0, life: 0.6 });
    } else if (kind === 'steam') {
      var hp = P.HOUSE[a.name];
      for (var j = 0; j < 6; j++) puffs.push({ x: hp[0] + (rnd() - 0.5) * 3, y: hp[1], z: hp[2] + (rnd() - 0.5) * 2, vx: (rnd() - 0.5), vy: 3 + rnd() * 2, r: 0.8, gr: 1.6, t: 0, life: 1.4 + rnd() * 0.5, a: 0.9, gray: false });
    }
    if (fxs.length > 60) fxs.splice(0, fxs.length - 60);
  };
  function star(ctx, x, y, r, a, col) {
    ctx.globalAlpha = a; ctx.fillStyle = col;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) { var rr = i % 2 ? r * 0.28 : r, aa = i * Math.PI / 4; ctx.lineTo(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr); }
    ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  }
  P.balloons = function () {
    var cols = ['#e8433a', '#f2c21b', '#2f8fe0', '#3fb35a', '#f07a1e', '#b44fd0', '#ff7fb0', '#ffffff'];
    for (var i = 0; i < 10; i++) {
      var p = S.wpos(22 + i * 5.5, (rnd() - 0.5) * 10, 10 + rnd() * 3);
      balloons.push({ x: p[0], y: p[1], z: p[2], vy: 2.2 + rnd() * 1.2, ph: rnd() * 9, col: cols[i % cols.length], t: -i * 0.15, life: 11 });
    }
  };
  function updFx(dt) {
    var i, p;
    for (i = fxs.length - 1; i >= 0; i--) { fxs[i].t += dt; if (fxs[i].t > fxs[i].life) fxs.splice(i, 1); }
    /* 機械室が熱いあいだは、屋根から灰色のけむり */
    [D.gates.low, D.gates.up].forEach(function (gt) {
      if (gt.hot > 0 && rnd() < dt * 7) {
        var hp = P.HOUSE[gt.name];
        puffs.push({ x: hp[0] + (rnd() - 0.5) * 2, y: hp[1], z: hp[2] + (rnd() - 0.5), vx: 0.5 + rnd() * 0.6, vy: 2.4 + rnd() * 1.2, r: 1.2, gr: 2.0, t: 0, life: 3.2, a: 0.6, gray: true });
      }
    });
    for (i = puffs.length - 1; i >= 0; i--) {
      p = puffs[i]; p.t += dt;
      if (p.t > p.life) { puffs.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.gr * dt; p.vy *= Math.exp(-0.4 * dt);
    }
    if (puffs.length > 80) puffs.splice(0, puffs.length - 80);
    for (i = balloons.length - 1; i >= 0; i--) {
      p = balloons[i]; p.t += dt;
      if (p.t < 0) { var q2 = S.wpos(30, 0, 10); p.x = q2[0] + (i % 5 - 2) * 6; continue; }
      p.y += p.vy * dt; p.x += (Math.sin(p.t * 0.8 + p.ph) * 0.8 + S.v * 0.3) * dt; p.z += Math.cos(p.t * 0.6 + p.ph) * 0.5 * dt;
      if (p.t > p.life) balloons.splice(i, 1);
    }
    /* 雨 */
    if (G.rain > 0) {
      for (i = 0; i < 6; i++) if (rainDrops.length < 140) rainDrops.push({ x: D.Lc - 30 + rnd() * 260, z: -8 + rnd() * 40, y: 34 + rnd() * 8, vy: -26 - rnd() * 6 });
      if (rnd() < dt * 14) rainRings.push({ x: D.Lc + 5 + rnd() * 200, z: 1 + rnd() * 22, t: 0 });
    }
    for (i = rainDrops.length - 1; i >= 0; i--) {
      p = rainDrops[i]; p.y += p.vy * dt;
      if (p.y < (p.z > 0 && p.z < D.Wc ? G.levelAt(p.x) : yT)) rainDrops.splice(i, 1);
    }
    for (i = rainRings.length - 1; i >= 0; i--) { rainRings[i].t += dt; if (rainRings[i].t > 1) rainRings.splice(i, 1); }
    P.rainA = U.approach(P.rainA || 0, G.rain > 0 ? 1 : 0, 0.8, dt);
    P.cloudA = U.approach(P.cloudA || 0, G.needRain() && G.rain <= 0 ? 1 : 0, 0.7, dt);
  }

  P.update = function (dt) {
    updWheels(dt); updRings(dt); updBoxes(dt); updBed(dt); updFx(dt);
    if (G.newFlagT > 0) G.newFlagT -= dt;
  };

  /* ---------- 描く ---------- */
  /* 水の上のもの（船より奥／手前） */
  P.drawWater = function (ctx, far) { drawBoxes(ctx, far); drawRings(ctx, far); };
  /* 地面の上・空のもの（最後に） */
  P.drawFx = function (ctx) {
    var i, p;
    drawPoppedWheels(ctx);
    /* 川底から飛び出した宝物 */
    var b = P.bed;
    for (i = 0; i < b.items.length; i++) { var it = b.items[i]; if (it.st === 'pop') drawItemAt(ctx, it, it.px, it.py, it.pz, it.kind === 'chest'); }
    /* 湯気・けむり */
    for (i = 0; i < puffs.length; i++) {
      p = puffs[i];
      cam.proj(p.x, p.y, p.z, tmp);
      if (tmp.z < 2) continue;
      var r = p.r * tmp.s, u = p.t / p.life;
      ctx.globalAlpha = p.a * Math.min(1, p.t * 5) * (1 - u);
      if (p.gray) { ctx.fillStyle = '#9a9ea3'; ctx.beginPath(); ctx.arc(tmp.sx, tmp.sy, r * 0.7, 0, U.TAU); ctx.fill(); }
      else ctx.drawImage(puffSp, tmp.sx - r, tmp.sy - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    /* 曲がった門：上でお星さまがくるくる（さわってなおしてね） */
    [D.gates.low, D.gates.up].forEach(function (gt) {
      if (gt.bent <= 0.04) return;
      var gp = G.gatePos(gt);
      cam.proj(gp[0], gp[1] + 2.5, gp[2], tmp);
      if (tmp.z < 2) return;
      var R0 = Math.max(30, 4.5 * tmp.s), n = gt.bent > 0.5 ? 3 : 2;
      for (var k = 0; k < n; k++) {
        var a = G.t * 2.6 + k * U.TAU / n;
        star(ctx, tmp.sx + Math.cos(a) * R0, tmp.sy - R0 * 0.3 + Math.sin(a) * R0 * 0.35, Math.max(10, 1.5 * tmp.s), 0.95, '#ffd84a');
      }
      ctx.globalAlpha = 1;
    });
    /* 熱い機械室のランプ（ゆっくり点滅） */
    [D.gates.low, D.gates.up].forEach(function (gt) {
      if (gt.hot <= 0) return;
      var hp = P.HOUSE[gt.name];
      cam.proj(hp[0], hp[1] + 0.6, hp[2], tmp);
      if (tmp.z < 2) return;
      var on = Math.sin(G.t * 5) > 0, rr = Math.max(6, 0.7 * tmp.s);
      ctx.fillStyle = on ? '#ffb02e' : '#8a5a1a'; ctx.beginPath(); ctx.arc(tmp.sx, tmp.sy, rr, 0, U.TAU); ctx.fill();
      if (on) { ctx.fillStyle = 'rgba(255,190,80,0.3)'; ctx.beginPath(); ctx.arc(tmp.sx, tmp.sy, rr * 2.6, 0, U.TAU); ctx.fill(); }
    });
    /* 風船 */
    for (i = 0; i < balloons.length; i++) {
      p = balloons[i];
      if (p.t < 0) continue;
      cam.proj(p.x, p.y, p.z, tmp);
      if (tmp.z < 2) continue;
      var s = Math.max(3, 1.3 * tmp.s), al = Math.min(1, (p.life - p.t) / 2);
      ctx.globalAlpha = al;
      ctx.strokeStyle = 'rgba(80,80,80,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(tmp.sx, tmp.sy + s); ctx.quadraticCurveTo(tmp.sx + s * 0.4 * Math.sin(p.t * 3), tmp.sy + s * 2, tmp.sx, tmp.sy + s * 3); ctx.stroke();
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.ellipse(tmp.sx, tmp.sy, s * 0.8, s, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(tmp.sx - s * 0.3, tmp.sy - s * 0.35, s * 0.18, s * 0.28, -0.4, 0, U.TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    /* きらきら・こつん・トントン */
    for (i = 0; i < fxs.length; i++) {
      p = fxs[i];
      cam.proj(p.x, p.y, p.z, tmp);
      if (tmp.z < 2) continue;
      var u2 = p.t / p.life, sc = Math.max(0.6, tmp.s);
      if (p.k === 's') {
        for (var k = 0; k < 5; k++) {
          var a = k * U.TAU / 5 + p.t * 2, d = (1.5 + 4 * U.easeOut(u2)) * sc;
          star(ctx, tmp.sx + Math.cos(a) * d, tmp.sy + Math.sin(a) * d * 0.8 - u2 * 2 * sc, Math.max(4, 1.4 * sc) * (1 - u2 * 0.6), 1 - u2, k % 2 ? '#fff6a0' : '#ffffff');
        }
      } else if (p.k === 'b') {
        star(ctx, tmp.sx, tmp.sy, Math.max(10, 3.5 * sc) * (0.6 + u2), 0.9 * (1 - u2), '#fffbe0');
      } else if (p.k === 'h') {
        /* 小さなかなづち */
        var swing = Math.sin(Math.min(1, u2 * 2) * Math.PI) * 0.9, hs = Math.max(12, 2.2 * sc);
        ctx.save(); ctx.translate(tmp.sx, tmp.sy); ctx.rotate(-0.9 + swing);
        ctx.globalAlpha = 1 - u2 * 0.5;
        ctx.fillStyle = '#a87a4a'; ctx.fillRect(-hs * 0.08, -hs, hs * 0.16, hs);
        ctx.fillStyle = '#6d747b'; ctx.fillRect(-hs * 0.35, -hs * 1.15, hs * 0.7, hs * 0.3);
        ctx.restore(); ctx.globalAlpha = 1;
      }
    }
    /* 雨をよぶ雲（まだ白い）：さわると雨 */
    if (P.cloudA > 0.01) {
      var cl = P.CLOUD;
      cam.proj(cl[0], cl[1] + Math.sin(G.t * 1.3) * 0.6, cl[2], tmp);
      if (tmp.z > 2) {
        var cs = Math.max(26, 6 * tmp.s), cx = tmp.sx, cy = tmp.sy;
        ctx.globalAlpha = P.cloudA;
        ctx.fillStyle = 'rgba(150,165,185,0.35)';
        ctx.beginPath(); ctx.ellipse(cx, cy + cs * 0.55, cs * 1.5, cs * 0.25, 0, 0, U.TAU); ctx.fill();
        ctx.fillStyle = '#f4f6fa';
        ctx.beginPath();
        ctx.arc(cx - cs * 0.85, cy + cs * 0.05, cs * 0.5, 0, U.TAU);
        ctx.arc(cx - cs * 0.2, cy - cs * 0.3, cs * 0.68, 0, U.TAU);
        ctx.arc(cx + cs * 0.6, cy - cs * 0.05, cs * 0.55, 0, U.TAU);
        ctx.arc(cx + cs * 1.05, cy + cs * 0.2, cs * 0.36, 0, U.TAU);
        ctx.rect(cx - cs * 0.85, cy + cs * 0.05, cs * 1.9, cs * 0.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(190,200,215,0.6)'; ctx.fillRect(cx - cs * 0.85, cy + cs * 0.4, cs * 1.9, cs * 0.15);
        ctx.globalAlpha = 1;
      }
    }
    /* 雨 */
    if (P.rainA > 0.01) {
      cam.proj(D.Lc + 70, 40, 14, tmp);
      if (tmp.z > 2) {
        var cw = 120 * tmp.s;
        ctx.globalAlpha = 0.95 * P.rainA;
        ctx.drawImage(rainCloud, tmp.sx - cw / 2, tmp.sy - cw * 0.35, cw, cw * 0.5);
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      for (i = 0; i < rainDrops.length; i++) {
        p = rainDrops[i];
        cam.proj(p.x, p.y, p.z, tmp); if (tmp.z < 2) continue;
        cam.proj(p.x + 0.2, p.y + 1.6, p.z, tmp2);
        ctx.moveTo(tmp.sx, tmp.sy); ctx.lineTo(tmp2.sx, tmp2.sy);
      }
      ctx.strokeStyle = 'rgba(200,215,235,' + (0.6 * P.rainA).toFixed(3) + ')'; ctx.lineWidth = 1.2; ctx.stroke();
      for (i = 0; i < rainRings.length; i++) {
        p = rainRings[i];
        var ly = G.levelAt(p.x);
        cam.proj(p.x, ly, p.z, tmp); if (tmp.z < 2) continue;
        var dy = cam.y - ly, kk = Math.max(0.12, dy / Math.sqrt(dy * dy + tmp.z * tmp.z)), rr2 = (0.3 + p.t * 1.2) * tmp.s;
        ctx.strokeStyle = 'rgba(235,245,250,' + (0.6 * (1 - p.t)).toFixed(3) + ')'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(tmp.sx, tmp.sy, rr2, rr2 * kk, 0, 0, U.TAU); ctx.stroke();
      }
    }
  };

  /* ---------- 場所（ヒント用） ---------- */
  P.targetPos = function (tgt) {
    if (!tgt) return null;
    if (typeof tgt === 'object') return tgt.y === undefined ? [tgt.x, D.upBot + 0.5, tgt.z] : [tgt.x, tgt.y + 1.5, tgt.z];
    var D2 = D, v;
    switch (tgt) {
      case 'gateL': return G.gatePos(D2.gates.low);
      case 'gateU': return G.gatePos(D2.gates.up);
      case 'valveF': return [G.vf.x, P.WHEEL_Y, P.WHEEL_Z];
      case 'valveD': return [G.vd.x, P.WHEEL_Y, P.WHEEL_Z];
      case 'wheelF': case 'wheelD':
        v = P.popped[tgt === 'wheelF' ? 'F' : 'D'];
        return v ? [v.x, v.y, v.z] : null;
      case 'houseL': return P.HOUSE.L;
      case 'houseU': return P.HOUSE.U;
      case 'sky': return P.CLOUD;
      case 'ship': return S.wpos(S.L * 0.55, 0, 9);
    }
    return null;
  };

  /* ---------- さわった判定（画面の点 → いちばん近い小道具） ---------- */
  function cand(best, sx, sy, x, y, z, rw, minPx, obj) {
    cam.proj(x, y, z, tmp);
    if (tmp.z < 1) return best;
    var r = Math.max(minPx, rw * tmp.s), dx = sx - tmp.sx, dy = sy - tmp.sy, d = Math.sqrt(dx * dx + dy * dy) / r;
    if (d < 1 && (!best || d < best.d)) return { d: d, obj: obj };
    return best;
  }
  P.hit = function (sx, sy) {
    var best = null, i;
    if (!G.vf.popped) best = cand(best, sx, sy, G.vf.x, P.WHEEL_Y - 0.6, P.WHEEL_Z, 4.2, 48, { kind: 'valve', v: G.vf });
    if (!G.vd.popped) best = cand(best, sx, sy, G.vd.x, P.WHEEL_Y - 0.6, P.WHEEL_Z, 4.2, 48, { kind: 'valve', v: G.vd });
    for (var k in P.popped) { var w = P.popped[k]; if (w && w.st !== 'hop') best = cand(best, sx, sy, w.x, w.y, w.z, 3.2, 46, { kind: 'wheel', v: w.v }); }
    best = cand(best, sx, sy, P.STAND[0], yT + 3.2, P.STAND[2], 3.6, 50, { kind: 'stand' });
    for (i = 0; i < P.rings.length; i++) if (P.rings[i].st === 'water') best = cand(best, sx, sy, P.rings[i].x, P.rings[i].y, P.rings[i].z, 3.2, 44, { kind: 'ring', r: P.rings[i] });
    for (i = 0; i < P.boxes.length; i++) if (P.boxes[i].st === 'float') best = cand(best, sx, sy, P.boxes[i].x, P.boxes[i].y + 1, P.boxes[i].z, 6.5, 40, { kind: 'box', b: P.boxes[i] });
    if (P.cloudA > 0.3) best = cand(best, sx, sy, P.CLOUD[0], P.CLOUD[1], P.CLOUD[2], 11, 64, { kind: 'cloud' });
    if (P.bedExposed()) for (i = 0; i < P.bed.items.length; i++) { var it = P.bed.items[i]; if (it.st === 'bed') best = cand(best, sx, sy, it.x, D.upBot + 1.2, it.z, 3.4, 48, { kind: 'item', it: it }); }
    best = cand(best, sx, sy, P.HOUSE.L[0], P.HOUSE.L[1] - 2, P.HOUSE.L[2], 4.2, 30, { kind: 'house', gt: D.gates.low });
    best = cand(best, sx, sy, P.HOUSE.U[0], P.HOUSE.U[1] - 2, P.HOUSE.U[2], 4.2, 30, { kind: 'house', gt: D.gates.up });
    return best ? best.obj : null;
  };
})(window);
