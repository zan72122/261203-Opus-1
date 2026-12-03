/* モノレール — 車両：跨座式（軌道桁にまたがる）4両編成。丸い先頭・窓・扉・帯・夜の室内灯 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam, light = MR.light, R = MR.route, F = MR.face;
  var P = MR.pal, H = U.hex;
  var TR = MR.train = {};

  /* 断面（片側、下から上へ）：w=横（m）、h=軌道桁の上面からの高さ（m） */
  var PROF = [[0.52, -1.05], [1.38, -1.05], [1.48, -0.55], [1.50, 0.30], [1.50, 1.30], [1.47, 2.65], [1.36, 3.20], [1.05, 3.50], [0, 3.60]];
  var NR = 17;  /* 断面の点の数（右 0..8、左 9..16） */
  var RW = new Float64Array(NR), RH = new Float64Array(NR), i;
  for (i = 0; i <= 8; i++) { RW[i] = PROF[i][0]; RH[i] = PROF[i][1]; }
  for (i = 9; i < NR; i++) { RW[i] = -PROF[16 - i][0]; RH[i] = PROF[16 - i][1]; }
  /* 辺の種類（0 底, 1 すそ, 2 下, 3 帯, 4 窓, 5 肩, 6 屋根のふち, 7 屋根）と外向きの法線 */
  var ET = [], ENW = [], ENH = [];
  for (i = 0; i < NR - 1; i++) {
    ET.push(i < 8 ? i : 15 - i);
    var dw = RW[i + 1] - RW[i], dh = RH[i + 1] - RH[i], l = Math.sqrt(dw * dw + dh * dh) || 1;
    var nw = dh / l, nh = -dw / l, mw = (RW[i] + RW[i + 1]) / 2, mh = (RH[i] + RH[i + 1]) / 2 - 1.3;
    if (nw * mw + nh * mh < 0) { nw = -nw; nh = -nh; }
    ENW.push(nw); ENH.push(nh);
  }
  /* 先頭の形：高さごとに前へ出る量（下ほど前、窓は後ろへ傾く） */
  var NOSE_PF = [0.84, 0.86, 0.97, 1.0, 0.93, 0.4, 0.17, 0.07, 0.03];
  var NPF = new Float64Array(NR);
  for (i = 0; i <= 8; i++) NPF[i] = NOSE_PF[i];
  for (i = 9; i < NR; i++) NPF[i] = NOSE_PF[16 - i];
  var NK = [0, 0.46, 0.8, 1.0], NC = [1, 0.985, 0.9, 0.64], NOSE = 1.9;

  /* 色 */
  var COL = {
    body: H('#f3f4f1'), roof: H('#c9ccce'), skirt: H('#dfe1e0'), under: H('#4a4d52'),
    accent: H('#1f5fae'), accent2: H('#38b3c9'), glass: H('#22303c'), door: H('#eceeed'),
    inner: [1, 0.96, 0.86], frame: H('#9aa0a6')
  };
  /* 塗りかえの色（0 はふだんの白に青い帯）。1〜6 は虹の順（あか・だいだい・きいろ・みどり・あお・むらさき）、7 ピンク */
  var PALC = [
    ['#f3f4f1', '#1f5fae', '#38b3c9', '#1f5fae'],
    ['#e5544c', '#fff6ee', '#ffc4b8', '#b8352e'],
    ['#f39a34', '#fff6ee', '#ffdcae', '#c46d17'],
    ['#f4d03a', '#3a6fb8', '#fff8d8', '#c9a316'],
    ['#55b45a', '#fff6ee', '#cdeec4', '#33843a'],
    ['#3b8ddf', '#fff6ee', '#c6e2ff', '#225fa8'],
    ['#9466d2', '#fff6ee', '#e2d2ff', '#6a43a4'],
    ['#f39ac2', '#fff6ee', '#ffe2ef', '#cf6b98']
  ];
  TR.NPAL = PALC.length;
  TR.PALHEX = PALC.map(function (p) { return p[0]; });
  /* 色ごとの材質：[底, すそ, すそ, 帯, 窓, 肩, 屋根のふち, 屋根]・帯・細い帯・扉・先頭の下 */
  var MATS = PALC.map(function (p, i) {
    var body = H(p[0]), gray = [0.62, 0.64, 0.66];
    var skirt = i ? U.mix3(body, gray, 0.18) : COL.skirt;
    var roof = i ? U.mix3(body, [0.8, 0.81, 0.82], 0.55) : COL.roof;
    return { m: [COL.under, skirt, skirt, body, body, body, roof, roof], body: body, acc: H(p[1]), acc2: H(p[2]),
      door: i ? U.mix3(body, [1, 1, 1], 0.12) : COL.door, nose: H(p[3]) };
  });
  var CM = MATS[0];

  /* 編成の形（前から）：先頭車・中間車・最後尾。lb：車体（先頭のふくらみを除く）の長さ。2〜8両 */
  var GAP = 0.5;
  function buildForm(n) {
    var cars = [], k, off = NOSE;
    for (k = 0; k < n; k++) cars.push(k === 0 ? { lb: 14.2, front: true } : k === n - 1 ? { lb: 14.2, rear: true } : { lb: 15.0 });
    for (k = 0; k < n; k++) {
      cars[k].off = off; off += cars[k].lb + GAP;
      /* 扉（車体の後ろから測った中心）と窓 */
      var lb = cars[k].lb, doors = cars[k].front ? [lb * 0.3, lb * 0.72] : cars[k].rear ? [lb * 0.28, lb * 0.7] : [lb * 0.27, lb * 0.73];
      cars[k].doors = doors;
      var win = [], a = cars[k].rear ? 2.0 : 0.6, e = cars[k].front ? lb - 2.0 : lb - 0.6;
      var cuts = [a, doors[0] - 0.85, doors[0] + 0.85, doors[1] - 0.85, doors[1] + 0.85, e];
      for (var c = 0; c < cuts.length; c += 2) {
        var u0 = cuts[c], u1 = cuts[c + 1], len = u1 - u0;
        var m = Math.max(1, Math.round(len / 2.1));
        for (var j = 0; j < m; j++) win.push([u0 + len * j / m + (j ? 0.12 : 0), u0 + len * (j + 1) / m - (j < m - 1 ? 0.12 : 0)]);
      }
      cars[k].win = win;
    }
    cars.len = cars[n - 1].off + cars[n - 1].lb + NOSE;
    return cars;
  }
  TR.MINC = 2; TR.MAXC = 8;
  var FORMS = {};
  for (i = TR.MINC; i <= TR.MAXC; i++) FORMS[i] = buildForm(i);
  var CARS = FORMS[4];
  TR.LEN = CARS.len;
  TR.CARS = CARS;
  TR.NOSE = NOSE;
  TR.form = function (n) { return FORMS[n]; };
  /* 駅に止まったときの扉の位置（先頭から何 m うしろか）：ホーム柵の開口に使う */
  TR.doorOffsets = function (tr) {
    var cars = tr ? tr.cars : CARS, out = [];
    for (var k = 0; k < cars.length; k++) for (var j = 0; j < 2; j++) out.push(cars[k].off + cars[k].lb - cars[k].doors[j]);
    return out;
  };

  /* 列車を1本つくる。n：横の位置、dir：向き、nc：両数、col：車両ごとの色 */
  TR.make = function (n, dir, nc, col) {
    nc = nc || 4;
    var tr = { s: 0, n: n, dir: dir, v: 0, doors: 0, lamp: 1, cabin: 1, pass: [],
      nc: nc, cars: FORMS[nc], len: FORMS[nc].len, col: [0, 0, 0, 0, 0, 0, 0, 0],
      roll: 0, wob: 0, tailOff: 0, doorOff: null, packed: 0, lurch: 0, beacon: 0, gulls: [], glow: 0 };
    if (col) for (var k = 0; k < 8; k++) tr.col[k] = col[k] | 0;
    return tr;
  };
  /* 両数を変える（連結・切りはなし） */
  TR.setCars = function (tr, nc) {
    nc = U.clamp(nc | 0, TR.MINC, TR.MAXC);
    tr.nc = nc; tr.cars = FORMS[nc]; tr.len = tr.cars.len;
  };
  /* 車両 k のゆれ・傾き（ラジアン） */
  var tNow = 0;
  function rollOf(tr, k) { return tr.roll + (tr.wob > 0.001 ? tr.wob * Math.sin(tNow * 9 + k * 1.1) : 0); }

  /* ---------- 車両の座標 ---------- */
  var pa = {}, pb = {};
  /* 車両 k の後ろの点 O と前向き F、横 Nl（+w） */
  function carFrame(tr, k, out) {
    var c = tr.cars[k], sb, sa, off = c.off + (k === tr.cars.length - 1 ? tr.tailOff : 0);
    if (tr.dir > 0) { sb = tr.s - off; sa = sb - c.lb; } else { sb = tr.s + off; sa = sb + c.lb; }
    R.at(sa, tr.n, pa); R.at(sb, tr.n, pb);
    var fx = pb.x - pa.x, fz = pb.z - pa.z, l = Math.sqrt(fx * fx + fz * fz) || 1;
    fx /= l; fz /= l;
    out.ox = pa.x; out.oz = pa.z; out.fx = fx; out.fz = fz; out.nx = -fz; out.nz = fx; out.len = l;
    out.cx = (pa.x + pb.x) / 2; out.cz = (pa.z + pb.z) / 2;
    return out;
  }
  TR.carFrame = carFrame;

  /* 断面の点を世界座標へ（s：車体の後ろからの距離、w、h） */
  var BT = R.BT;
  function wx(fr, s, w) { return fr.ox + fr.fx * s + fr.nx * w; }
  function wz(fr, s, w) { return fr.oz + fr.fz * s + fr.nz * w; }

  var A0 = new Float64Array(NR * 3), A1 = new Float64Array(NR * 3);
  var RINGS = [new Float64Array(NR * 3), new Float64Array(NR * 3), new Float64Array(NR * 3), new Float64Array(NR * 3)];
  var Q = new Float64Array(12), CAP = new Float64Array(NR * 3);
  var tmpc = [0, 0, 0];

  /* 傾き：軌道桁の上（h=HP）を軸にまわす */
  var HP = -0.4, CR = 1, SR = 0;
  function setRoll(a) { CR = Math.cos(a); SR = Math.sin(a); }
  function ring(fr, s, out, k, sign) {
    for (var j = 0; j < NR; j++) {
      var ss = s, w = RW[j], h = RH[j];
      if (k) { ss = s + sign * NOSE * NK[k] * NPF[j]; w *= NC[k]; if (k === 3 && h > 3) h -= 0.12; }
      if (SR !== 0) { var w2 = w * CR - (h - HP) * SR; h = HP + w * SR + (h - HP) * CR; w = w2; }
      out[j * 3] = wx(fr, ss, w); out[j * 3 + 1] = BT + h; out[j * 3 + 2] = wz(fr, ss, w);
    }
  }
  /* 傾いた車体の上の点（w, h）→ 世界座標 RP */
  var RP = [0, 0, 0];
  function rpt(fr, s, w, h) {
    var w2 = w * CR - (h - HP) * SR, h2 = HP + w * SR + (h - HP) * CR;
    RP[0] = wx(fr, s, w2); RP[1] = BT + h2; RP[2] = wz(fr, s, w2);
    return RP;
  }
  function q4(ctx, a, ia, b, ib, c, ic, d, id) {
    Q[0] = a[ia]; Q[1] = a[ia + 1]; Q[2] = a[ia + 2];
    Q[3] = b[ib]; Q[4] = b[ib + 1]; Q[5] = b[ib + 2];
    Q[6] = c[ic]; Q[7] = c[ic + 1]; Q[8] = c[ic + 2];
    Q[9] = d[id]; Q[10] = d[id + 1]; Q[11] = d[id + 2];
    return MR.poly(ctx, Q, 4);
  }
  /* 4点の面の法線と、カメラから見えるか */
  var NV = [0, 0, 0];
  function quadNormal(a, ia, b, ib, c, ic, d, id, fr) {
    var ux = c[ic] - a[ia], uy = c[ic + 1] - a[ia + 1], uz = c[ic + 2] - a[ia + 2];
    var vx = d[id] - b[ib], vy = d[id + 1] - b[ib + 1], vz = d[id + 2] - b[ib + 2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= l; ny /= l; nz /= l;
    /* 車体の軸から外向きに */
    var mx = (a[ia] + c[ic]) / 2, my = (a[ia + 1] + c[ic + 1]) / 2, mz = (a[ia + 2] + c[ic + 2]) / 2;
    var ax = mx - fr.cx, ay = my - (BT + 1.3), az = mz - fr.cz;
    var al = ax * fr.fx + az * fr.fz;
    ax -= fr.fx * al * 0.6; az -= fr.fz * al * 0.6;
    if (nx * ax + ny * ay + nz * az < 0) { nx = -nx; ny = -ny; nz = -nz; }
    NV[0] = nx; NV[1] = ny; NV[2] = nz;
    return (cam.x - mx) * nx + (cam.y - my) * ny + (cam.z - mz) * nz > 0;
  }

  function matCol(type, nw, nh, fr, d, nose) {
    var base = CM.m[type];
    if (nose && type === 3) base = CM.nose;
    if (type === 4 && nose) base = COL.glass;
    var nx = fr.nx * nw, nz = fr.nz * nw;
    var c = light.shade(base, nx, nh, nz, d, tmpc);
    /* 白い車体はつやがある：空の明るさを少し映す */
    if (type >= 3 && type <= 6 && !(type === 4 && nose)) {
      var k = 0.1 + 0.08 * Math.max(0, nh);
      c[0] += P.hor[0] * k * (1 - P.night); c[1] += P.hor[1] * k * (1 - P.night); c[2] += P.hor[2] * k * (1 - P.night);
    }
    if (type === 4 && nose) {
      /* 前面ガラスは空を映す */
      var sk = U.mix3(P.hor, P.mid, 0.5, [0, 0, 0]), kk = 0.25 + 0.35 * Math.max(0, nh);
      c[0] = c[0] * (1 - kk) + sk[0] * kk; c[1] = c[1] * (1 - kk) + sk[1] * kk; c[2] = c[2] * (1 - kk) + sk[2] * kk;
    }
    return U.css(c);
  }

  /* ---------- 1両を描く ---------- */
  var FR = {};
  function drawCar(ctx, tr, k, t, d) {
    var c = tr.cars[k], fr = carFrame(tr, k, FR), lb = c.lb, e, j;
    CM = MATS[tr.col[k] | 0] || MATS[0];
    var ro = rollOf(tr, k);
    if (Math.abs(ro) > 0.0005) setRoll(ro * (tr.dir > 0 ? 1 : -1)); else setRoll(0);
    ring(fr, 0, A0, 0, 1); ring(fr, lb, A1, 0, 1);
    /* 胴体の面 */
    for (e = 0; e < NR - 1; e++) {
      var i0 = e * 3, i1 = (e + 1) * 3;
      if (!quadNormal(A0, i0, A1, i0, A1, i1, A0, i1, fr)) continue;
      ctx.fillStyle = matCol(ET[e], ENW[e], ENH[e], fr, d, false);
      ctx.beginPath(); q4(ctx, A0, i0, A1, i0, A1, i1, A0, i1); ctx.fill();
    }
    /* 先頭のふくらみ（前：s=lb から前へ、後ろ：s=0 から後ろへ） */
    if (c.front) drawNose(ctx, fr, lb, 1, d, tr, t, true);
    else endCap(ctx, fr, A1, 1, d);
    if (c.rear) drawNose(ctx, fr, 0, -1, d, tr, t, false);
    else endCap(ctx, fr, A0, -1, d);
    /* 横の模様（見える側） */
    var side = ((cam.x - fr.cx) * fr.nx + (cam.z - fr.cz) * fr.nz) > 0 ? 1 : -1;
    decals(ctx, tr, c, fr, side, d, t, k);
    /* 屋根の上の冷房装置 */
    if (cam.y > BT + 3.7) {
      var m = lb / 2;
      roofBox(ctx, fr, m - 1.8, m + 1.8, 0.8, BT + 3.58, BT + 3.92, d);
    }
    /* 安全装置の黄色いランプ（先頭車の屋根） */
    if (c.front && tr.beacon > 0.01) beacon(ctx, tr, fr, lb, d, t);
    /* 屋根にとまったカモメ */
    if (tr.gulls.length) roofGulls(ctx, tr, k, fr, d, t);
    /* 光る（塗りかえ・できた！のとき） */
    if (tr.glow > 0.01 && cam.p(fr.cx, BT + 1.6, fr.cz)) MR.glowAt(ctx, cam.sx, cam.sy, Math.min(200, 9 * cam.f / Math.max(1, cam.sz)), '#fff4c0', 0.5 * tr.glow);
    setRoll(0);
  }

  /* 黄色い回転灯（ゆっくり、こわくない色） */
  function beacon(ctx, tr, fr, lb, d, t) {
    var p = rpt(fr, lb - 1.2, 0, 3.75);
    if (!cam.p(p[0], p[1], p[2])) return;
    var k = cam.f / Math.max(1, cam.sz), r = Math.max(2, 0.28 * k);
    var x = cam.sx, y = cam.sy, on = 0.5 + 0.5 * Math.sin(t * 7);
    ctx.fillStyle = 'rgba(90,90,90,' + tr.beacon.toFixed(3) + ')';
    ctx.fillRect(x - r * 1.1, y, r * 2.2, r * 0.5);
    ctx.fillStyle = 'rgba(255,' + (170 + 60 * on | 0) + ',40,' + tr.beacon.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI, U.TAU); ctx.fill();
    MR.glowAt(ctx, x, y - r * 0.4, r * (3 + 5 * on), '#ffb030', 0.8 * tr.beacon * (0.4 + 0.6 * on));
  }
  /* 屋根のカモメ：g = {k: 車両, u: 位置, land: 0..1（とまるまで）, ph, ox, oy} */
  function roofGulls(ctx, tr, k, fr, d, t) {
    var dark = P.night;
    for (var i = 0; i < tr.gulls.length; i++) {
      var gl = tr.gulls[i];
      if (gl.k !== k || gl.land <= 0) continue;
      var a = 1 - gl.land;
      var p = rpt(fr, gl.u, gl.w || 0, 3.62);
      var x = p[0] + gl.ox * a * 30, y = p[1] + a * 14, z = p[2] + gl.oz * a * 30;
      if (!cam.p(x, y, z)) continue;
      var kk = cam.f / Math.max(1, cam.sz), sz = 1.0 * kk;
      if (sz < 1.2) continue;
      var sx = cam.sx, sy = cam.sy, face = gl.face || 1;
      var body = U.css(U.mix3([0.97, 0.97, 0.96], [0.25, 0.27, 0.34], dark * 0.7));
      if (gl.land < 0.98) {
        /* 飛んでくる：はばたき */
        var fl = Math.sin(t * 12 + gl.ph) * 0.5 * sz;
        ctx.strokeStyle = body; ctx.lineWidth = Math.max(1, sz * 0.16); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx - sz * 1.2, sy - fl); ctx.quadraticCurveTo(sx - sz * 0.5, sy - fl - sz * 0.3, sx, sy);
        ctx.quadraticCurveTo(sx + sz * 0.5, sy - fl - sz * 0.3, sx + sz * 1.2, sy - fl); ctx.stroke(); ctx.lineCap = 'butt';
        continue;
      }
      var bob = Math.sin(t * 2.2 + gl.ph) * 0.04 * sz, hop = gl.hop > 0 ? Math.sin(gl.hop * Math.PI) * sz * 0.8 : 0;
      sy -= hop;
      /* あし */
      ctx.strokeStyle = '#e0903a'; ctx.lineWidth = Math.max(0.8, sz * 0.07);
      ctx.beginPath(); ctx.moveTo(sx - sz * 0.08, sy - sz * 0.25); ctx.lineTo(sx - sz * 0.08, sy + hop * 0);
      ctx.moveTo(sx + sz * 0.08, sy - sz * 0.25); ctx.lineTo(sx + sz * 0.08, sy); ctx.stroke();
      /* からだ・しっぽ・はね（うすいふちどりで空や海から浮かせる） */
      ctx.fillStyle = body; ctx.strokeStyle = 'rgba(60,70,90,0.55)'; ctx.lineWidth = Math.max(1, sz * 0.05);
      ctx.beginPath(); ctx.ellipse(sx, sy - sz * 0.45 + bob, sz * 0.42, sz * 0.24, 0, 0, U.TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(sx + face * sz * 0.36, sy - sz * 0.72 + bob, sz * 0.17, 0, U.TAU); ctx.stroke();
      ctx.fillStyle = U.css(U.mix3([0.55, 0.6, 0.66], [0.2, 0.22, 0.3], dark * 0.7));
      ctx.beginPath(); ctx.ellipse(sx - face * sz * 0.08, sy - sz * 0.5 + bob, sz * 0.3, sz * 0.13, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.arc(sx + face * sz * 0.36, sy - sz * 0.72 + bob, sz * 0.17, 0, U.TAU); ctx.fill();
      ctx.fillStyle = '#f0b030';
      ctx.beginPath(); ctx.moveTo(sx + face * sz * 0.5, sy - sz * 0.74 + bob); ctx.lineTo(sx + face * sz * 0.72, sy - sz * 0.7 + bob); ctx.lineTo(sx + face * sz * 0.5, sy - sz * 0.66 + bob); ctx.fill();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.arc(sx + face * sz * 0.4, sy - sz * 0.76 + bob, Math.max(0.6, sz * 0.035), 0, U.TAU); ctx.fill();
    }
  }

  function endCap(ctx, fr, A, sign, d) {
    var px = A[24], pz = A[26];
    if ((cam.x - px) * fr.fx * sign + (cam.z - pz) * fr.fz * sign <= 0) return;
    for (var j = 0; j < NR; j++) { CAP[j * 3] = A[j * 3]; CAP[j * 3 + 1] = A[j * 3 + 1]; CAP[j * 3 + 2] = A[j * 3 + 2]; }
    ctx.fillStyle = light.css([0.55, 0.57, 0.6], fr.fx * sign, 0, fr.fz * sign, d);
    ctx.beginPath(); MR.poly(ctx, CAP, NR); ctx.fill();
  }

  function drawNose(ctx, fr, s0, sign, d, tr, t, isLead) {
    for (var k = 0; k < 4; k++) ring(fr, s0, RINGS[k], k, sign);
    for (k = 0; k < 3; k++) {
      var A = RINGS[k], B = RINGS[k + 1];
      for (var e = 0; e < NR - 1; e++) {
        var i0 = e * 3, i1 = (e + 1) * 3;
        if (!quadNormal(A, i0, B, i0, B, i1, A, i1, fr)) continue;
        /* 面の傾き（上向き成分）で色を */
        ctx.fillStyle = matCol(ET[e], ENW[e] * (1 - 0.3 * k), Math.max(ENH[e], NV[1]), fr, d, k >= 0);
        ctx.beginPath(); q4(ctx, A, i0, B, i0, B, i1, A, i1); ctx.fill();
      }
    }
    /* 前の面（3つに分ける：屋根・窓・下） */
    var T = RINGS[3], tx = T[8 * 3], tz = T[8 * 3 + 2];
    var fx = fr.fx * sign, fz = fr.fz * sign;
    if ((cam.x - tx) * fx + (cam.y - (BT + 1.5)) * 0.25 + (cam.z - tz) * fz <= 0) return;
    capPoly(ctx, T, [5, 6, 7, 8, 9, 10, 11], light.css(CM.body, fx, 0.6, fz, d));
    var glassC = U.mix3(light.shade(COL.glass, fx, 0.4, fz, d, [0, 0, 0]), U.mix3(P.hor, P.mid, 0.5, tmpc), 0.42, [0, 0, 0]);
    capPoly(ctx, T, [4, 5, 11, 12], U.css(glassC));
    capPoly(ctx, T, [12, 13, 14, 15, 16, 0, 1, 2, 3, 4], light.css(CM.nose, fx, -0.1, fz, d));
    /* 前照灯（先頭）・尾灯（うしろ） */
    var lead = (sign > 0) === (tr.dir > 0);
    var lx = s0 + sign * NOSE * 0.985, k2 = cam.f / Math.max(1, d);
    for (var sd = -1; sd <= 1; sd += 2) {
      var x = wx(fr, lx, sd * 0.68), z = wz(fr, lx, sd * 0.68);
      if (!cam.p(x, BT + 0.55, z)) continue;
      var r = Math.max(1.2, 0.16 * k2);
      ctx.fillStyle = lead ? '#fffbe8' : (tr.lamp ? '#ff4030' : '#7a2a26');
      ctx.beginPath(); ctx.ellipse(cam.sx, cam.sy, r * 1.4, r * 0.8, 0, 0, U.TAU); ctx.fill();
      var on = lead ? tr.lamp : tr.lamp * 0.8;
      if (on > 0) {
        var gk = lead ? 0.35 + 0.65 * Math.max(P.night, 1 - light.amb[1] * 1.5) : 0.25 + 0.75 * P.night;
        MR.glowAt(ctx, cam.sx, cam.sy, (lead ? 7 : 4) + (lead ? 60 : 22) * gk * Math.min(1.5, k2 * 0.06 + 0.3), lead ? '#fff2cc' : '#ff3020', 0.9 * gk);
      }
    }
    /* 行き先表示（文字なし：小さな光る帯） */
    var dx0 = wx(fr, s0 + sign * NOSE * 0.62, -0.5), dz0 = wz(fr, s0 + sign * NOSE * 0.62, -0.5);
    var dx1 = wx(fr, s0 + sign * NOSE * 0.62, 0.5), dz1 = wz(fr, s0 + sign * NOSE * 0.62, 0.5);
    ctx.fillStyle = 'rgba(255,170,60,' + (0.55 + 0.4 * P.night).toFixed(3) + ')';
    ctx.beginPath(); MR.quad(ctx, dx0, BT + 2.5, dz0, dx1, BT + 2.5, dz1, dx1, BT + 2.36, dz1, dx0, BT + 2.36, dz0); ctx.fill();
  }
  function capPoly(ctx, T, idx, style) {
    for (var j = 0; j < idx.length; j++) { var a = idx[j] * 3; CAP[j * 3] = T[a]; CAP[j * 3 + 1] = T[a + 1]; CAP[j * 3 + 2] = T[a + 2]; }
    ctx.fillStyle = style; ctx.beginPath(); MR.poly(ctx, CAP, idx.length); ctx.fill();
  }

  function roofBox(ctx, fr, s0, s1, hw, y0, y1, d) {
    var col = [0.8, 0.82, 0.83];
    var ax = wx(fr, s0, -hw), az = wz(fr, s0, -hw), bx = wx(fr, s1, -hw), bz = wz(fr, s1, -hw);
    var cx = wx(fr, s1, hw), cz = wz(fr, s1, hw), dx = wx(fr, s0, hw), dz = wz(fr, s0, hw);
    var side = ((cam.x - fr.cx) * fr.nx + (cam.z - fr.cz) * fr.nz) > 0 ? 1 : -1;
    ctx.fillStyle = light.css(col, fr.nx * side, 0, fr.nz * side, d);
    ctx.beginPath();
    if (side < 0) MR.quad(ctx, ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
    else MR.quad(ctx, dx, y0, dz, cx, y0, cz, cx, y1, cz, dx, y1, dz);
    ctx.fill();
    ctx.fillStyle = light.css(col, 0, 1, 0, d);
    ctx.beginPath(); MR.quad(ctx, ax, y1, az, bx, y1, bz, cx, y1, cz, dx, y1, dz); ctx.fill();
  }

  /* ---------- 横の模様：帯・窓・扉 ---------- */
  var WIN = [], LIT = [];
  function decals(ctx, tr, c, fr, side, d, t, k) {
    var w = side * 1.503, lb = c.lb;
    var nx = fr.nx * side, nz = fr.nz * side;
    var w0 = w * CR + HP * SR, h0 = HP + w * SR - HP * CR;
    if (!F.set(wx(fr, 0, w0), BT + h0, wz(fr, 0, w0), fr.fx, 0, fr.fz, -SR * fr.nx, CR, -SR * fr.nz, -0.7, lb + 0.7, -1.1, 2.8)) return;
    var sc = F.scale();
    /* 帯（青と水色） */
    ctx.fillStyle = light.css(CM.acc, nx, 0, nz, d);
    ctx.beginPath(); F.rect(ctx, c.rear ? 0 : 0, 0.92, lb, 1.18); ctx.fill();
    if (sc > 1.2) {
      ctx.fillStyle = light.css(CM.acc2, nx, 0, nz, d);
      ctx.beginPath(); F.rect(ctx, 0, 0.7, lb, 0.79); ctx.fill();
      /* すその下のかげ */
      ctx.fillStyle = light.css([0.55, 0.57, 0.6], nx, -0.3, nz, d);
      ctx.beginPath(); F.rect(ctx, 0.2, -1.05, lb - 0.2, -0.9); ctx.fill();
    }
    var night = Math.max(P.night, tr.cabin * 0.15);
    var lit = tr.cabin > 0 && P.night > 0.12;
    /* 窓 */
    var glass = light.shade(COL.glass, nx, 0.1, nz, d, [0, 0, 0]);
    var sky = U.mix3(P.hor, P.mid, 0.4, [0, 0, 0]);
    var gcol = U.mix3(glass, sky, 0.22 * (1 - P.night), [0, 0, 0]);
    ctx.fillStyle = lit ? light.emit(COL.inner, d, 0.6 + 0.4 * P.night, 1) : U.css(gcol);
    ctx.beginPath();
    var wins = c.win, j;
    for (j = 0; j < wins.length; j++) F.rect(ctx, wins[j][0], 1.32, wins[j][1], 2.55);
    ctx.fill();
    if (!lit && sc > 2) {
      /* 昼：反対側の窓から見える空（明るい部分）と、つり革のかげ */
      ctx.fillStyle = U.css(sky, 0.28);
      ctx.beginPath();
      for (j = 0; j < wins.length; j++) F.rect(ctx, wins[j][0] + 0.25, 1.75, wins[j][1] - 0.15, 2.45);
      ctx.fill();
    }
    var crowd = tr.packed;
    if ((lit || crowd > 0.05) && sc > 2.5) {
      /* 中の人の影（座っている頭と肩）。混んでいると立っている人も。急ブレーキで前へよろける */
      ctx.fillStyle = lit ? 'rgba(70,60,60,0.55)' : 'rgba(40,36,40,0.5)';
      ctx.beginPath();
      var thr = lit ? 0.55 + 0.45 * crowd : 0.95 * crowd, lean = tr.lurch * 0.5 * (side > 0 ? 1 : -1) * (tr.dir > 0 ? 1 : -1);
      for (j = 0; j < wins.length; j++) {
        var a = wins[j][0], b = wins[j][1];
        for (var p = 0; p < 3; p++) {
          var hsh = U.hash(k * 31 + j, p, tr.n > 0 ? 3 : 7);
          if (hsh > thr || (p === 2 && crowd < 0.3)) continue;
          var u = a + 0.3 + (b - a - 0.6) * U.hash(k, j * 3 + p, 5), hb = p === 2 ? 1.62 : 1.32;
          F.pt(u, hb); var x0 = F.sx, y0 = F.sy; F.pt(u + lean, hb + 0.58); var hy = F.sy, hx = F.sx;
          x0 = (x0 + hx) / 2;
          var rr = Math.max(1, (y0 - hy) * 0.28);
          ctx.moveTo(x0 + rr * 1.5, y0);
          ctx.ellipse(x0, y0, rr * 1.5, (y0 - hy) * 0.42, 0, Math.PI, U.TAU);
          ctx.moveTo(hx + rr, hy + rr * 0.3);
          ctx.arc(hx, hy + rr * 0.3, rr, 0, U.TAU);
        }
      }
      ctx.fill();
    }
    /* 窓のまわりの黒い縁どり（窓の帯） */
    if (sc > 1.5) {
      ctx.strokeStyle = U.css(light.shade([0.3, 0.32, 0.35], nx, 0, nz, d, tmpc), 0.55);
      ctx.lineWidth = Math.max(0.6, 0.05 * sc);
      ctx.beginPath();
      for (j = 0; j < wins.length; j++) F.rect(ctx, wins[j][0], 1.32, wins[j][1], 2.55);
      ctx.stroke();
    }
    /* 扉（両開き。開くと中の明かりが見える） */
    var op = tr.doors;
    var dsInner = COL.inner;
    for (j = 0; j < 2; j++) {
      var uc = c.doors[j], u0 = uc - 0.65, u1 = uc + 0.65, v0 = 0.62, v1 = 2.66;
      var o = op * 0.62;
      if (op > 0.01) {
        ctx.fillStyle = light.emit(dsInner, d, 0.85 + 0.15 * P.night, 1);
        ctx.beginPath(); F.rect(ctx, uc - o, v0, uc + o, v1); ctx.fill();
        /* 床 */
        ctx.fillStyle = 'rgba(120,110,100,0.8)';
        ctx.beginPath(); F.rect(ctx, uc - o, v0, uc + o, v0 + 0.12); ctx.fill();
      }
      /* 扉の板（外れた扉は、ななめにずれる） */
      var off = tr.doorOff && tr.doorOff.k === k && tr.doorOff.j === j ? tr.doorOff.a : 0;
      if (off > 0.01) {
        var sh = Math.sin(tNow * 18) * 0.03 * (tr.doorOff.shake || 0);
        ctx.fillStyle = 'rgba(40,40,40,0.75)';
        ctx.beginPath(); F.rect(ctx, u0, v0, u1, v1); ctx.fill();
        ctx.fillStyle = light.css(CM.door, nx, 0, nz, d);
        ctx.beginPath();
        F.pt(u0 - 0.1 * off + sh, v0 - 0.32 * off); ctx.moveTo(F.sx, F.sy);
        F.pt(uc + 0.05 * off + sh, v0 - 0.12 * off); ctx.lineTo(F.sx, F.sy);
        F.pt(uc + 0.32 * off + sh, v1 - 0.05 * off); ctx.lineTo(F.sx, F.sy);
        F.pt(u0 + 0.18 * off + sh, v1 - 0.25 * off); ctx.lineTo(F.sx, F.sy); ctx.closePath();
        F.pt(uc + 0.1 * off - sh, v0 + 0.05 * off); ctx.moveTo(F.sx, F.sy);
        F.pt(u1 + 0.18 * off - sh, v0 - 0.2 * off); ctx.lineTo(F.sx, F.sy);
        F.pt(u1 + 0.02 * off - sh, v1 - 0.3 * off); ctx.lineTo(F.sx, F.sy);
        F.pt(uc - 0.12 * off - sh, v1 + 0.02 * off); ctx.lineTo(F.sx, F.sy); ctx.closePath();
        ctx.fill();
        continue;
      }
      ctx.fillStyle = light.css(CM.door, nx, 0, nz, d);
      ctx.beginPath(); F.rect(ctx, u0 - o, v0, uc - o, v1); F.rect(ctx, uc + o, v0, u1 + o, v1); ctx.fill();
      ctx.fillStyle = light.css(CM.acc, nx, 0, nz, d);
      ctx.beginPath(); F.rect(ctx, u0 - o, 0.92, uc - o, 1.18); F.rect(ctx, uc + o, 0.92, u1 + o, 1.18); ctx.fill();
      ctx.fillStyle = lit ? light.emit(COL.inner, d, 0.7 + 0.3 * P.night, 1) : U.css(gcol);
      ctx.beginPath(); F.rect(ctx, u0 - o + 0.16, 1.5, uc - o - 0.12, 2.45); F.rect(ctx, uc + o + 0.12, 1.5, u1 + o - 0.16, 2.45); ctx.fill();
      if (sc > 1.5) {
        ctx.strokeStyle = U.css(light.shade([0.35, 0.37, 0.4], nx, 0, nz, d, tmpc), 0.8);
        ctx.lineWidth = Math.max(0.6, 0.035 * sc);
        ctx.beginPath(); F.rect(ctx, u0 - o, v0, uc - o, v1); F.rect(ctx, uc + o, v0, u1 + o, v1);
        F.rect(ctx, u0 - 0.04, v0, u1 + 0.04, v1 + 0.04); ctx.stroke();
      }
    }
    /* 運転台の横の窓（先頭車） */
    if (c.front || c.rear) {
      var cu0 = c.front ? lb - 1.6 : 0.4, cu1 = c.front ? lb - 0.35 : 1.6;
      ctx.fillStyle = U.css(gcol);
      ctx.beginPath(); F.rect(ctx, cu0, 1.32, cu1, 2.55); ctx.fill();
    }
  }

  /* ---------- 列車を描く（奥の車両から） ---------- */
  var order = [], dep = [], GF = {}, GB = {};
  function byDep(a, b) { return dep[b] - dep[a]; }
  TR.draw = function (ctx, tr, t) {
    var k, n = tr.cars.length;
    tNow = t;
    order.length = 0;
    for (k = 0; k < n; k++) { carFrame(tr, k, GF); dep[k] = cam.depth(GF.cx, BT + 1.3, GF.cz); order.push(k); }
    order.sort(byDep);
    /* 連結部（ほろ）：車両のあいだの黒い部分（つなぐ途中・はなす途中の最後の車両はつながない） */
    ctx.fillStyle = light.css([0.2, 0.21, 0.23], 0, 0, 0, Math.abs(dep[Math.min(1, n - 1)]));
    ctx.beginPath();
    for (k = 0; k < n - 1; k++) {
      if (k === n - 2 && tr.tailOff > 0.4) continue;
      carFrame(tr, k, GF); carFrame(tr, k + 1, GB);
      for (var sd = -1; sd <= 1; sd += 2) {
        var w = sd * 1.25;
        var ax = GF.ox + GF.nx * w, az = GF.oz + GF.nz * w;
        var bx = GB.ox + GB.fx * GB.len + GB.nx * w, bz = GB.oz + GB.fz * GB.len + GB.nz * w;
        MR.quad(ctx, ax, BT - 0.4, az, bx, BT - 0.4, bz, bx, BT + 3.2, bz, ax, BT + 3.2, az);
      }
    }
    ctx.fill();
    /* 夜の駅では、ホームの明かりが車体を照らす */
    var amb0 = light.amb, stK = 0;
    if (P.night > 0.05) {
      TR.center(tr, GC);
      stK = P.night * (1 - U.sstep(40, 75, Math.abs(GC.x - R.near(R.ST_X, GC.x))));
      if (stK > 0.01) light.amb = [amb0[0] + 0.26 * stK, amb0[1] + 0.25 * stK, amb0[2] + 0.2 * stK];
    }
    for (var i = 0; i < n; i++) {
      k = order[i];
      if (dep[k] < -20) continue;
      carFrame(tr, k, GF);
      if (!cam.vis(GF.cx, BT + 1.3, GF.cz, 9)) continue;
      drawCar(ctx, tr, k, t, Math.max(1, cam.dist(GF.cx, BT + 1.3, GF.cz)));
    }
    light.amb = amb0;
  };
  var GC = {};
  /* 列車の中心（カメラが追いかける点） */
  TR.center = function (tr, out) {
    var sc = tr.s - tr.dir * tr.len * 0.5;
    return R.at(sc, tr.n, out);
  };

  /* ---------- さわった場所 → どの車両か ---------- */
  var HA = {}, HB = {};
  /* 車両 k の画面の上の線分（後ろ → 前）と太さ。見えなければ false */
  TR.carScreen = function (tr, k, out) {
    var fr = carFrame(tr, k, GF), c = tr.cars[k];
    var s0 = c.rear ? -NOSE * 0.6 : 0, s1 = c.lb + (c.front ? NOSE * 0.6 : 0);
    if (!cam.p(wx(fr, s0, 0), BT + 1.3, wz(fr, s0, 0))) return false;
    out.ax = cam.sx; out.ay = cam.sy; var za = cam.sz;
    if (!cam.p(wx(fr, s1, 0), BT + 1.3, wz(fr, s1, 0))) return false;
    out.bx = cam.sx; out.by = cam.sy; var zb = cam.sz;
    out.r = 2.4 * cam.f / Math.min(za, zb);
    cam.p(fr.cx, BT + 1.3, fr.cz); out.cx = cam.sx; out.cy = cam.sy;
    return true;
  };
  /* 画面の点 (x, y) にいちばん近い車両（slack px のゆとり）。なければ -1 */
  TR.hitCar = function (tr, x, y, slack) {
    var best = -1, bd = 1e9;
    for (var k = 0; k < tr.cars.length; k++) {
      if (!TR.carScreen(tr, k, HA)) continue;
      var dx = HA.bx - HA.ax, dy = HA.by - HA.ay, l2 = dx * dx + dy * dy || 1;
      var u = U.clamp(((x - HA.ax) * dx + (y - HA.ay) * dy) / l2, 0, 1);
      var px = HA.ax + dx * u - x, py = HA.ay + dy * u - y, dd = Math.sqrt(px * px + py * py) - HA.r;
      if (dd < (slack || 20) && dd < bd) { bd = dd; best = k; }
    }
    return best;
  };
  /* 車両 k の扉 j の、カメラから見える側の画面の位置 → out {x, y, r} */
  TR.doorScreen = function (tr, k, j, out) {
    var fr = carFrame(tr, k, GF), c = tr.cars[k];
    var side = ((cam.x - fr.cx) * fr.nx + (cam.z - fr.cz) * fr.nz) > 0 ? 1 : -1;
    var u = c.doors[j];
    if (!cam.p(wx(fr, u, side * 1.5), BT + 1.6, wz(fr, u, side * 1.5))) return false;
    out.x = cam.sx; out.y = cam.sy; out.r = 1.5 * cam.f / cam.sz;
    return true;
  };
  /* 屋根の上の点（カモメ用）→ 世界座標 */
  TR.roofPoint = function (tr, k, u, out) {
    var fr = carFrame(tr, k, GF);
    out.x = wx(fr, u, 0); out.y = BT + 3.62; out.z = wz(fr, u, 0);
    return out;
  };
  /* 車両 k の床下の点（煙用） */
  TR.underPoint = function (tr, k, out) {
    var fr = carFrame(tr, k, GF), c = tr.cars[k];
    out.x = wx(fr, c.lb * 0.5, 0); out.y = BT - 0.6; out.z = wz(fr, c.lb * 0.5, 0);
    out.nx = fr.nx; out.nz = fr.nz; out.fx = fr.fx; out.fz = fr.fz;
    return out;
  };

  /* ---------- 水面への映りこみ（大まかな形だけ） ---------- */
  TR.drawReflect = function (ctx, tr, alpha) {
    var my = 2 * R.WY, cars = tr.cars;
    for (var k = 0; k < cars.length; k++) {
      var fr = carFrame(tr, k, GF), lb = cars[k].lb + (cars[k].front ? NOSE * 0.8 : 0) + (cars[k].rear ? NOSE * 0.8 : 0);
      var s0 = cars[k].rear ? -NOSE * 0.8 : 0;
      var side = ((cam.x - fr.cx) * fr.nx + (cam.z - fr.cz) * fr.nz) > 0 ? 1 : -1, w = side * 1.4;
      var ax = wx(fr, s0, w), az = wz(fr, s0, w), bx = wx(fr, s0 + lb, w), bz = wz(fr, s0 + lb, w);
      var body = light.shade((MATS[tr.col[k] | 0] || MATS[0]).body, fr.nx * side, 0, fr.nz * side, 200, [0, 0, 0]);
      ctx.fillStyle = U.css(U.mix3(body, P.deep, 0.45, tmpc), alpha);
      ctx.beginPath(); MR.quad(ctx, ax, my - (BT - 1.0), az, bx, my - (BT - 1.0), bz, bx, my - (BT + 3.5), bz, ax, my - (BT + 3.5), az); ctx.fill();
      ctx.fillStyle = P.night > 0.15 ? 'rgba(255,230,170,' + (alpha * 0.9 * P.night).toFixed(3) + ')' : U.css(U.mix3(COL.glass, P.deep, 0.4, tmpc), alpha);
      ctx.beginPath(); MR.quad(ctx, ax, my - (BT + 1.35), az, bx, my - (BT + 1.35), bz, bx, my - (BT + 2.5), bz, ax, my - (BT + 2.5), az); ctx.fill();
    }
  };
})(window);
