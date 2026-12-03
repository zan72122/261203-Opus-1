/* ジェットコースター — 車両と乗っている人を描く（線路の向きにそった 3D の板を組み合わせる） */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, cam = JC.cam, TR = JC.track, TN = JC.trainCfg, D = JC.draw;
  var HL = 1.0, HW = 0.8, C0 = 0.26, C1 = 0.98;

  var F = { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] };
  var pool = [], pi = 0;
  function pt() { var o = pool[pi]; if (!o) o = pool[pi] = { x: 0, y: 0, d: 0 }; pi++; return o; }
  /* 車両の中の座標 (a 前, b 横, c 上) → 画面 */
  var o;
  function P(a, b, c) {
    var q = pt();
    return cam.proj(o.p[0] + a * o.t[0] + b * o.s[0] + c * o.u[0], o.p[1] + a * o.t[1] + b * o.s[1] + c * o.u[1], o.p[2] + a * o.t[2] + b * o.s[2] + c * o.u[2], q);
  }
  function poly(ctx, pts, fill) {
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function line(ctx, a, b, w, col) {
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineWidth = Math.max(0.6, w); ctx.strokeStyle = col; ctx.stroke();
  }
  function disc(ctx, p, r, col) { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.6, r), 0, U.TAU); ctx.fillStyle = col; ctx.fill(); }

  /* 色の明るさを変える（キャッシュ） */
  var shadeCache = {};
  function shade(hex, k, fogT) {
    var key = hex + '|' + Math.round(k * 20) + '|' + Math.round(fogT * 10);
    var v = shadeCache[key];
    if (!v) { v = shadeCache[key] = U.css(U.mix3(U.mul3(U.hex(hex), Math.round(k * 20) / 20), D.HAZE, Math.round(fogT * 10) / 10)); }
    return v;
  }
  function lightK(nx, ny, nz) { var d = nx * D.SUN[0] + ny * D.SUN[1] + nz * D.SUN[2]; return 0.62 + 0.42 * Math.max(0, d) + 0.08 * Math.max(0, ny); }

  /* 列車の車両をリストへ */
  D.pushTrain = function (tr) {
    for (var i = 0; i < TN.cars; i++) {
      var f = TR.at(tr.carS(i), F);
      var q = cam.proj(f.p[0] + f.u[0] * 0.8, f.p[1] + f.u[1] * 0.8, f.p[2] + f.u[2] * 0.8, { x: 0, y: 0, d: 0 });
      if (q.d < 2) continue;
      var mg = 3 * cam.f / q.d;
      if (q.x < -mg || q.x > cam.W + mg || q.y < -mg || q.y > cam.H + mg) continue;
      /* 見る人が線路の上側にいるなら、車両は線路より手前 */
      var up = (cam.x - f.p[0]) * f.u[0] + (cam.y - f.p[1]) * f.u[1] + (cam.z - f.p[2]) * f.u[2];
      D.push(q.d + (up > 0 ? -0.9 : 0.9), 'car', tr, i, null);
    }
  };

  D.kinds.car = function (ctx, tr, ci) {
    pi = 0;
    o = TR.at(tr.carS(ci), F);
    /* ぽよん（バンパーでぶつかった）・こぶで浮く */
    var bz = tr.bounce * 0.35 * Math.abs(Math.sin(tr.bounce * 14 + ci * 0.7)) + tr.float * 0.06;
    if (bz) { o.p[0] += o.u[0] * bz; o.p[1] += o.u[1] * bz; o.p[2] += o.u[2] * bz; }
    var cx = cam.x - o.p[0], cy = cam.y - o.p[1], cz = cam.z - o.p[2];
    var la = cx * o.t[0] + cy * o.t[1] + cz * o.t[2], lb = cx * o.s[0] + cy * o.s[1] + cz * o.s[2], lc = cx * o.u[0] + cy * o.u[1] + cz * o.u[2];
    var near = lb > 0 ? 1 : -1, lead = ci === 0, pal = tr.pal;
    var c0 = P(0, 0, 0.6), d = c0.d, k = cam.f / d, fogT = D.fogT(d);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var sideK = lightK(o.s[0] * near, o.s[1] * near, o.s[2] * near);
    var topK = lightK(o.u[0], o.u[1], o.u[2]);
    var bodyNear = shade(pal.body, sideK, fogT), bodyFar = shade(pal.body, 0.42, fogT), dark = shade(pal.seat, 1, fogT);
    var nose = lead ? 0.62 : 0;
    var lenPx = 2 * HL * k;
    var below = lc < C0 * 0.5;

    if (lenPx < 14) {
      /* 遠いとき：かんたんに */
      poly(ctx, [P(-HL, near * HW, C0), P(HL + nose, near * HW, C0), P(HL, near * HW, C1), P(-HL, near * HW, C1)], bodyNear);
      for (var r0 = 0; r0 < 2; r0++) disc(ctx, P(r0 ? -0.45 : 0.45, 0, 1.45), 0.2 * k, shade('#c9a080', 1, fogT));
      if (tr.cargo.length && JC.items) JC.items.drawOnCar(ctx, tr, ci, P, Math.max(k, 9));
      return;
    }

    if (!below) chassis(ctx, near, k, fogT, lead);
    /* 奥の側面（内側が見える） */
    var bf = -near * HW;
    poly(ctx, [P(-HL, bf, C0), P(HL, bf, C0), P(HL, bf, C1), P(-HL, bf, C1)], bodyFar);
    /* 奥の端の板 */
    var farEnd = la > 0 ? -HL : HL;
    if (!(lead && farEnd > 0)) poly(ctx, [P(farEnd, -HW, C0), P(farEnd, HW, C0), P(farEnd, HW, C1), P(farEnd, -HW, C1)], shade(pal.body, 0.55, fogT));
    /* 上から見えるときの中（座席の床） */
    if (lc > C1 - 0.1) poly(ctx, [P(-HL + 0.05, -HW + 0.05, C1 - 0.05), P(HL - 0.05, -HW + 0.05, C1 - 0.05), P(HL - 0.05, HW - 0.05, C1 - 0.05), P(-HL + 0.05, HW - 0.05, C1 - 0.05)], dark);
    /* 列：奥の列から */
    var rows = la > 0 ? [-0.45, 0.45] : [0.45, -0.45];
    for (var ri = 0; ri < 2; ri++) {
      var ra = rows[ri], row = ra > 0 ? 0 : 1, seats = tr.riders[ci];
      var behind = la < ra; /* 見る人が列のうしろ */
      if (!behind) seatBack(ctx, ra, k, dark, fogT);
      var bs = lb > 0 ? [-0.38, 0.38] : [0.38, -0.38];
      for (var bi = 0; bi < 2; bi++) {
        var rd = seats[row * 2 + (bs[bi] > 0 ? 1 : 0)];
        if (rd.on) rider(ctx, rd, ra, bs[bi], k, la, fogT, tr);
      }
      if (behind) seatBack(ctx, ra, k, dark, fogT);
    }
    /* 手前の端 */
    var nearEnd = -farEnd;
    if (!(lead && nearEnd > 0)) poly(ctx, [P(nearEnd, -HW, C0), P(nearEnd, HW, C0), P(nearEnd, HW, C1), P(nearEnd, -HW, C1)], shade(pal.body, lightK(o.t[0] * Math.sign(nearEnd), o.t[1] * Math.sign(nearEnd), o.t[2] * Math.sign(nearEnd)), fogT));
    if (lead) noseDraw(ctx, near, la, lc, pal, fogT, k);
    /* 手前の側面と線 */
    var bn = near * HW;
    poly(ctx, [P(-HL, bn, C0), P(HL, bn, C0), P(HL, bn, C1), P(-HL, bn, C1)], bodyNear);
    poly(ctx, [P(-HL, bn * 1.005, 0.5), P(HL + (lead ? 0.5 : 0), bn * 1.005, 0.5), P(HL + (lead ? 0.42 : 0), bn * 1.005, 0.62), P(-HL, bn * 1.005, 0.62)], shade(pal.stripe, sideK, fogT));
    /* ふちのつや */
    line(ctx, P(-HL, bn, C1), P(HL, bn, C1), 0.06 * k, shade(pal.body, Math.min(1.5, sideK * 1.35), fogT));
    if (below) chassis(ctx, near, k, fogT, lead);
    if (tr.cargo.length && JC.items) JC.items.drawOnCar(ctx, tr, ci, P, k);
  };

  function chassis(ctx, near, k, fogT, lead) {
    var c = shade('#34373c', 1, fogT);
    poly(ctx, [P(-HL + 0.1, -0.62, 0.08), P(HL - 0.1, -0.62, 0.08), P(HL - 0.1, 0.62, 0.08), P(-HL + 0.1, 0.62, 0.08)], shade('#2a2c30', 1, fogT));
    line(ctx, P(-0.95, near * 0.66, 0.2), P(0.95 + (lead ? 0.3 : 0), near * 0.66, 0.2), 0.2 * k, c);
    /* 車輪の台車（レールをはさむ箱と、のぞく車輪） */
    for (var s = -1; s <= 1; s += 2) {
      disc(ctx, P(s * 0.72, near * 0.6, 0.02), 0.09 * k, shade('#1a1b1e', 1, fogT));
      disc(ctx, P(s * 0.72, near * 0.6, 0.02), 0.035 * k, shade('#7a7f86', 1, fogT));
      poly(ctx, [P(s * 0.72 - 0.26, near * 0.64, 0.05), P(s * 0.72 + 0.26, near * 0.64, 0.05), P(s * 0.72 + 0.22, near * 0.64, 0.26), P(s * 0.72 - 0.22, near * 0.64, 0.26)], shade('#3c3f45', 1, fogT));
    }
    /* となりの車両とのつなぎ */
    line(ctx, P(-HL, 0, 0.25), P(-HL - 0.45, 0, 0.25), 0.1 * k, c);
  }

  function seatBack(ctx, ra, k, dark, fogT) {
    var a = ra - 0.3;
    poly(ctx, [P(a, -HW + 0.08, C1 - 0.05), P(a, HW - 0.08, C1 - 0.05), P(a - 0.02, HW - 0.12, 1.1), P(a - 0.02, -HW + 0.12, 1.1)], dark);
    /* 一人ずつの頭あて */
    for (var sd = -1; sd <= 1; sd += 2) {
      var b = sd * 0.38;
      poly(ctx, [P(a - 0.02, b - 0.14, 1.08), P(a - 0.02, b + 0.14, 1.08), P(a - 0.05, b + 0.12, 1.52), P(a - 0.05, b - 0.12, 1.52)], dark);
    }
  }

  function noseDraw(ctx, near, la, lc, pal, fogT, k) {
    var h = HL, n1 = [h + 0.36, C1 - 0.16], n2 = [h + 0.62, C0 + 0.3], n3 = [h + 0.55, C0];
    var bn = near * HW, bfa = -near * HW;
    var sideK = lightK(o.s[0] * near, o.s[1] * near, o.s[2] * near);
    /* 上の斜めの面 */
    if (lc > 0.4) poly(ctx, [P(h, -HW, C1), P(h, HW, C1), P(n1[0], HW * 0.92, n1[1]), P(n1[0], -HW * 0.92, n1[1])], shade(pal.body, 1.08, fogT));
    poly(ctx, [P(n1[0], -HW * 0.92, n1[1]), P(n1[0], HW * 0.92, n1[1]), P(n2[0], HW * 0.85, n2[1]), P(n2[0], -HW * 0.85, n2[1])], shade(pal.body, 0.92, fogT));
    if (la > h) poly(ctx, [P(n2[0], -HW * 0.85, n2[1]), P(n2[0], HW * 0.85, n2[1]), P(n3[0], HW * 0.85, n3[1]), P(n3[0], -HW * 0.85, n3[1])], shade(pal.body, 0.75, fogT));
    /* 手前の横 */
    poly(ctx, [P(h, bn, C0), P(n3[0], bn * 0.86, n3[1]), P(n2[0], bn * 0.86, n2[1]), P(n1[0], bn * 0.93, n1[1]), P(h, bn, C1)], shade(pal.body, sideK, fogT));
    /* ライト（丸い反射板） */
    if (la > h) disc(ctx, P(n2[0] + 0.01, near * 0.45, C0 + 0.2), 0.07 * k, shade('#fff3c0', 1, fogT));
  }

  function rider(ctx, rd, a, b, k, la, fogT, tr) {
    var kid = rd.kid, sh = (kid ? 1.12 : 1.3) + tr.float * 0.12, hr = kid ? 0.1 : 0.115;
    var shirt = shade(rd.shirt, 1, fogT), skin = shade(rd.skin, 1, fogT), hair = shade(rd.cap || rd.hair, 1, fogT);
    var t = tr.rideT || 0, gt = JC.game ? JC.game.t : 0;
    /* 胴 */
    line(ctx, P(a, b, 0.92), P(a, b, sh - 0.08), (kid ? 0.3 : 0.38) * k, shirt);
    /* 腕：手をあげる */
    var arm = rd.arm;
    if (arm > 0.04) {
      var wv = Math.sin(t * 9 + rd.ph) * 0.04 * arm;
      for (var sd = -1; sd <= 1; sd += 2) {
        var s0 = P(a, b + sd * (kid ? 0.13 : 0.17), sh - 0.04);
        var hand = P(a + 0.1 - 0.05 * arm, b + sd * (0.2 + 0.14 * arm), sh + 0.05 + (kid ? 0.42 : 0.55) * arm + wv * sd);
        line(ctx, s0, hand, 0.075 * k, skin);
        disc(ctx, hand, 0.05 * k, skin);
      }
    }
    /* 安全バー（肩の上から） */
    line(ctx, P(a - 0.1, b, sh + 0.1 - tr.float * 0.1), P(a + 0.12, b, 0.96), 0.13 * k, shade('#1c1e22', 1, fogT));
    /* 頭：うしろへ走るときは、うしろを向く。急ブレーキで前へ、ねむいと横へ、ぐるぐるで回る */
    var dir = tr.look > 0.5 ? -1 : 1;
    var ha = a + tr.lean * 0.12 + tr.dizzy * 0.04 * Math.cos(gt * 6 + rd.ph);
    var hb = b + tr.sleepy * 0.06 * (b > 0 ? 1 : -1) + tr.dizzy * 0.04 * Math.sin(gt * 6 + rd.ph);
    var hz = sh + (kid ? 0.17 : 0.2) - tr.sleepy * 0.04;
    var hp = P(ha - 0.025 * dir, hb, hz + 0.015), fc = P(ha + 0.035 * dir, hb, hz - 0.01);
    var front = (la - a) * dir > 0;
    if (front) { disc(ctx, hp, hr * k, hair); disc(ctx, fc, hr * 0.9 * k, skin); if (rd.longHair) disc(ctx, P(ha - 0.07 * dir, hb, hz - 0.08), hr * 0.75 * k, hair); }
    else { disc(ctx, fc, hr * 0.9 * k, skin); if (rd.longHair) disc(ctx, P(ha - 0.07 * dir, hb, hz - 0.08), hr * 0.75 * k, hair); disc(ctx, hp, hr * k, hair); }
    /* ものすごく速く走ったあと：髪がつんつん */
    if (tr.hair > 0.3 && !rd.cap && hr * k > 3) {
      var hcol = shade(rd.hair, 1, fogT);
      for (var j = -1; j <= 1; j++) line(ctx, P(ha - 0.02 * dir, hb + j * 0.05, hz + 0.08), P(ha - 0.1 * dir * tr.hair, hb + j * 0.09, hz + 0.08 + 0.13 * tr.hair), 0.035 * k, hcol);
    }
  }
})(window);
