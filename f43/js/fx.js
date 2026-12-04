/* 新幹線 — 風で舞う落ち葉と砂ぼこり・さわった輪・合図 */
(function (g) {
  'use strict';
  var SK = g.SK, U = SK.U, cam = SK.cam, S = SK.sky, ST = SK.station;
  var F = SK.fx = { leaves: [], dust: [], rings: [] };
  var r = U.rng(777);
  var LEAF = [[240, 196, 60], [232, 178, 48], [246, 210, 90], [226, 160, 52], [236, 188, 70]];

  function restSpot(l, zlo, zhi) {
    var k = r();
    if (k < 0.6) { l.x = 0.05 + r() * 0.4; }             /* ホームのふち（柵の外） */
    else if (k < 0.75) { l.x = 0.6 + r() * 0.9; }        /* 柵の内側の床（柵の近く） */
    else { l.x = ST.TR[0] + (r() - 0.5) * 2.2; }         /* 4番線の線路の上 */
    l.z = zlo + r() * (zhi - zlo);
    l.y = l.x < 0 ? ST.YR - 0.16 : 0.004;
    l.vx = l.vy = l.vz = 0; l.rest = 1;
  }
  F.init = function () {
    for (var i = 0; i < 64; i++) {
      var l = { c: LEAF[(r() * LEAF.length) | 0], s: 0.035 + r() * 0.03, a: r() * U.TAU, sp: 0, ph: r() * 10, flip: r() };
      restSpot(l, -14, 40);
      F.leaves.push(l);
    }
  };

  /* 列車のまわりの風（世界座標の速さ m/s） */
  var W = [0, 0, 0];
  function wind(x, y, z, tr, t) {
    W[0] = W[1] = W[2] = 0;
    if (!tr) return W;
    var side = tr.x + 1.69, rr = Math.max(0, x - side), v = tr.v / 79;
    if (v < 0.05) return W;
    var zN = tr.z, zT = tr.z + (tr.len || SK.train.LEN);
    var fall = Math.exp(-rr / 4.6);
    /* 鼻の前：押しのける風 */
    var dn = (z - zN) / 7;
    var push = 7 * v * fall * Math.exp(-dn * dn);
    W[0] += push; W[1] += push * 0.35;
    /* 横：引きずられる風（列車と同じ向き） */
    if (z > zN - 2 && z < zT) { W[2] -= 0.13 * tr.v * fall; }
    /* 最後尾のうしろ：強い巻きこみ */
    if (z < zT + 2) {
      var dt2 = (zT - z);
      var wk = Math.exp(-Math.max(0, dt2) / 45) * Math.exp(-rr / 5.5);
      W[2] -= 0.32 * tr.v * wk;
      W[0] -= 1.6 * v * wk;
      /* うず */
      var tu = 4.5 * v * wk;
      W[0] += tu * (U.n2(z * 0.2 + t * 2.1, x * 0.6) - 0.5) * 2.4;
      W[1] += tu * (U.n2(z * 0.23 + 40, t * 2.7 + y) - 0.45) * 2.2;
    }
    /* 横を通る間もうずを少し */
    if (z > zN && z < zT) {
      var tb = 2.2 * v * fall;
      W[0] += tb * (U.n2(z * 0.3 + t * 3.1, 5) - 0.5) * 2;
      W[1] += tb * (U.n2(z * 0.31 + 70, t * 2.3) - 0.42) * 2;
    }
    return W;
  }
  F.wind = wind;

  F.update = function (dt, tr, t) {
    var i, l;
    for (i = 0; i < F.leaves.length; i++) {
      l = F.leaves[i];
      var w = wind(l.x, l.y, l.z, tr, t);
      var ws = Math.abs(w[0]) + Math.abs(w[1]) + Math.abs(w[2]);
      if (l.rest) {
        if (ws < 1.4) continue;
        l.rest = 0; l.vy = 0.8 + r() * 1.5;
      }
      var k = 2.2;
      l.vx += (w[0] - l.vx) * k * dt; l.vz += (w[2] - l.vz) * k * dt;
      l.vy += ((w[1] - 0.9) - l.vy) * k * dt;
      /* ひらひら */
      l.vx += Math.sin(t * 5 + l.ph) * 0.6 * dt; l.vz += Math.cos(t * 4.3 + l.ph) * 0.4 * dt;
      l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
      l.sp = U.clamp(l.sp + (ws * 0.8 - l.sp) * dt * 2, 0, 14);
      l.a += l.sp * dt * (l.flip < 0.5 ? 1 : -1);
      var fl = l.x < 0 ? (l.x > -3.4 ? ST.YR - 0.16 : ST.YR - 0.16) : 0.004;
      if (l.x > -0.02 && l.x < 0.1 && l.y < 0) l.x = 0.1;
      if (l.y < fl) { l.y = fl; l.vy = 0; if (ws < 1) { l.vx *= 0.3; l.vz *= 0.3; if (Math.abs(l.vx) + Math.abs(l.vz) < 0.2) l.rest = 1; } }
      if (l.x > 8.3) { l.x = 8.3; l.vx = -Math.abs(l.vx) * 0.3; }
      if (l.y > 3.4) { l.y = 3.4; l.vy = -0.3; }
      /* ずっと遠くへ行ったら、見えない所で元の辺りにもどす */
      if (l.rest && (l.z < -30 || l.z > 60 || l.x < -4)) restSpot(l, 6, 40);
    }
    /* 砂ぼこり：通過中、線路のあたりから */
    if (tr && tr.v > 40) {
      var zN = tr.z, zT = tr.z + (tr.len || SK.train.LEN);
      if (zN < cam.z + 30 && zT > cam.z - 20) {
        var n = Math.min(3, Math.round(dt * 90));
        for (i = 0; i < n; i++) {
          if (F.dust.length > 220) break;
          F.dust.push({ x: tr.x + 1.8 + r() * 3.4, y: ST.YR + r() * 1.3, z: cam.z - 6 + r() * 40, vx: 0, vy: 0, vz: -tr.v * 0.2, life: 0, max: 1.4 + r() * 1.8, s: 0.06 + r() * 0.16 });
        }
      }
    }
    for (i = F.dust.length - 1; i >= 0; i--) {
      var d = F.dust[i];
      var w2 = wind(d.x, d.y, d.z, tr, t);
      d.vx += (w2[0] - d.vx) * 3 * dt; d.vy += (w2[1] * 0.6 - d.vy) * 3 * dt; d.vz += (w2[2] - d.vz) * 3 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.life += dt;
      if (d.life > d.max) F.dust.splice(i, 1);
    }
    for (i = F.rings.length - 1; i >= 0; i--) { F.rings[i].t += dt; if (F.rings[i].t > 0.9) F.rings.splice(i, 1); }
  };

  /* 線路側（柵より向こう）のものと、こちら側のものを分けて描く */
  F.drawLeaves = function (ctx, far) {
    var p = S.pal, tmp = [0, 0, 0];
    var list = [];
    for (var i = 0; i < F.leaves.length; i++) {
      var l = F.leaves[i];
      if ((l.x < ST.FENCEX - 0.02) !== far) continue;
      var q = cam.proj(l.x, l.y, l.z); if (!q) continue;
      if (q.x < -40 || q.x > cam.W + 40 || q.y < -40 || q.y > cam.H + 40) continue;
      list.push([q.d, l, q.x, q.y, q.s]);
    }
    list.sort(function (a, b) { return b[0] - a[0]; });
    for (var j = 0; j < list.length; j++) {
      var L = list[j][1], x = list[j][2], y = list[j][3], s = list[j][4];
      var rr = L.s * s; if (rr < 0.5) continue;
      var sh = L.y > 0.05 && L.x > 0 ? (ST.floorShade(L.x, L.z) ? 1 : 0.2) : 0.5;
      S.light(L.c, 0, 1, 0, sh, tmp);
      /* いちょうの葉（おうぎ形）。床では平たく、舞うとくるくる回る */
      var flat = L.rest ? 0.5 : 0.25 + 0.75 * Math.abs(Math.sin(L.a * 1.3));
      ctx.fillStyle = U.rgb(U.add(tmp, [255, 240, 200], 0.25 * p.lights));
      ctx.save(); ctx.translate(x, y); ctx.rotate(L.rest ? L.ph : L.a); ctx.scale(1, Math.max(0.12, flat));
      ctx.beginPath(); ctx.moveTo(0, rr * 0.55); ctx.arc(0, rr * 0.55, rr * 1.15, -2.3, -0.84); ctx.closePath(); ctx.fill();
      if (rr > 2.5) { ctx.strokeStyle = U.rgb(U.mul(tmp, 0.8)); ctx.lineWidth = Math.max(0.6, rr * 0.08); ctx.beginPath(); ctx.moveTo(0, rr * 0.55); ctx.lineTo(0, rr * 1.0); ctx.stroke(); }
      ctx.restore();
    }
  };
  F.drawDust = function (ctx) {
    var p = S.pal;
    var c = U.mix([200, 190, 170], p.amb, 0.3);
    for (var i = 0; i < F.dust.length; i++) {
      var d = F.dust[i];
      var q = cam.proj(d.x, d.y, d.z); if (!q) continue;
      var rr = Math.min(1.6, d.s * q.s * 0.25); if (rr < 0.3) continue;
      var a = 0.35 * Math.sin(Math.PI * d.life / d.max);
      ctx.fillStyle = U.rgb(c, a);
      ctx.fillRect(q.x - rr, q.y - rr * 0.6, rr * 2.6, rr * 1.2);
    }
  };

  /* さわったところの輪 */
  F.tapRing = function (x, y) { F.rings.push({ x: x, y: y, t: 0 }); if (F.rings.length > 8) F.rings.shift(); };
  F.drawRings = function (ctx) {
    for (var i = 0; i < F.rings.length; i++) {
      var q = F.rings[i], k = q.t / 0.9, e = 1 - (1 - k) * (1 - k);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(q.x, q.y, 14 + 50 * e, 0, U.TAU); ctx.stroke();
    }
  };
  /* さわる合図：ホームの床にやさしく広がる輪 */
  F.drawHint = function (ctx, a, t) {
    if (a < 0.01) return;
    for (var k = 0; k < 2; k++) {
      var u = (t * 0.5 + k * 0.5) % 1;
      var R = 0.5 + u * 1.3;
      ctx.beginPath();
      var first = true;
      for (var i = 0; i <= 28; i++) {
        var an = i / 28 * U.TAU, q = cam.proj(1.9 + Math.cos(an) * R, 0.01, 9 + Math.sin(an) * R * 1.0);
        if (!q) { first = true; continue; }
        if (first) { ctx.moveTo(q.x, q.y); first = false; } else ctx.lineTo(q.x, q.y);
      }
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 * a * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.stroke();
    }
  };
  /* ---------- 世界の中の小さな粒：パンタの火花・シャボン玉・あわ ---------- */
  F.p3 = [];
  F.emit3 = function (k, x, y, z, n, o) {
    o = o || {};
    for (var i = 0; i < n; i++) {
      if (F.p3.length > 260) F.p3.shift();
      var q = { k: k, x: x, y: y, z: z, vx: (r() - 0.5) * (o.sp || 1), vy: (o.vy || 0) + (r() - 0.3) * (o.sp || 1), vz: (r() - 0.5) * (o.sp || 1) + (o.vz || 0), life: 0, max: (o.max || 1) * (0.6 + r() * 0.8), s: (o.s || 0.1) * (0.6 + r() * 0.8), hue: r() * 360 };
      F.p3.push(q);
    }
  };
  F.update3 = function (dt) {
    for (var i = F.p3.length - 1; i >= 0; i--) {
      var q = F.p3[i]; q.life += dt;
      if (q.k === 'spark') { q.vy -= 4 * dt; }
      else { q.vy += (0.35 - q.vy) * dt * 0.8; q.vx += (r() - 0.5) * 0.6 * dt; q.vz *= Math.exp(-dt * 0.8); }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.life > q.max) F.p3.splice(i, 1);
    }
  };
  F.draw3 = function (ctx) {
    var list = F.p3;
    for (var i = 0; i < list.length; i++) {
      var q = list[i], p = cam.proj(q.x, q.y, q.z); if (!p) continue;
      var k = q.life / q.max, a = Math.min(1, (1 - k) * 2) * Math.min(1, q.life * 6);
      var R = q.s * p.s;
      if (q.k === 'spark') {
        R = Math.max(2.5, Math.min(14, R)); F.sparkle(ctx, p.x, p.y, R * (1 - k * 0.5), 'rgba(190,220,255,' + a.toFixed(3) + ')');
      } else {
        if (R < 1) continue; R = Math.min(R, 90);
        ctx.strokeStyle = 'hsla(' + ((q.hue + q.life * 50) % 360).toFixed(0) + ',80%,72%,' + (0.75 * a).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, R * 0.08); ctx.fillStyle = 'rgba(255,255,255,' + (0.14 * a).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, U.TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.7 * a).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(p.x - R * 0.35, p.y - R * 0.35, R * 0.2, 0, U.TAU); ctx.fill();
      }
    }
  };
  F.sparkle = function (ctx, x, y, R, c) {
    ctx.fillStyle = c; ctx.beginPath();
    ctx.moveTo(x, y - R); ctx.quadraticCurveTo(x, y, x + R, y); ctx.quadraticCurveTo(x, y, x, y + R); ctx.quadraticCurveTo(x, y, x - R, y); ctx.quadraticCurveTo(x, y, x, y - R); ctx.fill();
  };

  /* ---------- 画面の粒：キラキラ・花火・流れ星（夜の終わり方） ---------- */
  F.p2 = [];
  F.burst2 = function (x, y, n, hue, sp) {
    for (var i = 0; i < n; i++) {
      var a = i / n * U.TAU + r() * 0.2, v = (sp || 160) * (0.6 + r() * 0.5);
      F.p2.push({ k: 'fw', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.4 + r() * 0.6, hue: hue === undefined ? r() * 360 : hue + r() * 40 });
    }
    if (F.p2.length > 500) F.p2.splice(0, F.p2.length - 500);
  };
  F.stars2 = function (x, y, n, rad) {
    for (var i = 0; i < n; i++) F.p2.push({ k: 'st', x: x + (r() - 0.5) * rad, y: y + (r() - 0.5) * rad, vx: 0, vy: -10 - r() * 20, life: 0, max: 0.8 + r() * 1.2, s: 6 + r() * 12 });
  };
  F.meteor = function (x, y) { F.p2.push({ k: 'mt', x: x, y: y, vx: -380 - r() * 200, vy: 140 + r() * 80, life: 0, max: 1.2 }); };
  F.update2 = function (dt) {
    for (var i = F.p2.length - 1; i >= 0; i--) {
      var q = F.p2[i]; q.life += dt;
      if (q.k === 'fw') { q.vx *= Math.exp(-dt * 1.6); q.vy = q.vy * Math.exp(-dt * 1.6) + 30 * dt; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.life > q.max) F.p2.splice(i, 1);
    }
  };
  F.draw2 = function (ctx) {
    if (!F.p2.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < F.p2.length; i++) {
      var q = F.p2[i], k = q.life / q.max, a = 1 - k;
      if (q.k === 'fw') {
        var col = 'hsla(' + q.hue.toFixed(0) + ',95%,70%,' + (a * 0.9).toFixed(3) + ')';
        ctx.strokeStyle = col; ctx.lineWidth = 3.2 * (1 - 0.5 * k) + 1; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.07, q.y - q.vy * 0.07); ctx.stroke();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(q.x, q.y, 4.2 * (1 - 0.5 * k) + 1, 0, U.TAU); ctx.fill();
      } else if (q.k === 'st') {
        F.sparkle(ctx, q.x, q.y, q.s * Math.sin(Math.PI * k), 'rgba(255,250,210,' + (0.9 * Math.sin(Math.PI * k)).toFixed(3) + ')');
      } else {
        ctx.strokeStyle = 'rgba(255,250,230,' + (a * 0.8).toFixed(3) + ')'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.12, q.y - q.vy * 0.12); ctx.stroke();
      }
    }
    ctx.restore();
  };
})(window);
