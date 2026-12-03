/* 飛行機の離陸 — 大きな双発の旅客機（3次元の形を面で作り、向き・光・空の映り込みで色をつけて描く）
   機体の座標：u 前、v 上、w 右。原点は主脚の接地点の真下（機首上げはここを中心に回る）。全長約63m・翼幅約60m。 */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, V = AP.view, cam = AP.cam, SK = AP.sky;
  var D = U.DEG, PI = Math.PI;
  var PL = AP.plane = {};

  var FC = 5.9;          /* 胴体の中心の高さ */
  var FR = 2.9;          /* 胴体の半径 */
  PL.FC = FC; PL.FR = FR;

  /* 色（いろどり）：白い胴体、灰色のおなか、紺の尾翼とエンジン */
  var C = {
    white: [0.92, 0.92, 0.91], belly: [0.70, 0.72, 0.75], wing: [0.66, 0.68, 0.71], wingTop: [0.62, 0.64, 0.66],
    navy: [0.10, 0.19, 0.42], sky: [0.30, 0.62, 0.86], lip: [0.80, 0.81, 0.83], dark: [0.12, 0.12, 0.13],
    core: [0.42, 0.42, 0.43], gear: [0.55, 0.56, 0.58], tire: [0.07, 0.07, 0.075], glass: [0.06, 0.08, 0.11]
  };
  PL.liveries = [
    { tail: [0.10, 0.19, 0.42], band: [0.26, 0.50, 0.80], eng: [0.10, 0.19, 0.42] },
    { tail: [0.55, 0.10, 0.16], band: [0.95, 0.62, 0.25], eng: [0.92, 0.92, 0.91] },
    { tail: [0.08, 0.36, 0.34], band: [0.55, 0.85, 0.55], eng: [0.08, 0.36, 0.34] }
  ];

  /* ---------- 形を作る ---------- */
  function Mesh() { this.V = []; this.F = []; this.flex = []; }
  Mesh.prototype.v = function (u, v, w, fl) { this.V.push([u, v, w]); this.flex.push(fl || 0); return this.V.length - 1; };
  /* inside：面の内側の点（外向きの法線を決める） */
  Mesh.prototype.f = function (idx, part, col, gloss, inside, tag) {
    var V3 = this.V, n = [0, 0, 0], cx = 0, cy = 0, cz = 0;
    for (var i = 0; i < idx.length; i++) {
      var a = V3[idx[i]], b = V3[idx[(i + 1) % idx.length]];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
      cx += a[0]; cy += a[1]; cz += a[2];
    }
    cx /= idx.length; cy /= idx.length; cz /= idx.length;
    n = U.norm(n);
    if (inside && inside.o) { if (n[0] * inside.o[0] + n[1] * inside.o[1] + n[2] * inside.o[2] < 0) n = [-n[0], -n[1], -n[2]]; }
    else if (inside && (n[0] * (cx - inside[0]) + n[1] * (cy - inside[1]) + n[2] * (cz - inside[2])) < 0) n = [-n[0], -n[1], -n[2]];
    this.F.push({ i: idx, part: part, col: col, gloss: gloss, n: n, c: [cx, cy, cz], tag: tag || 0 });
  };

  /* 胴体の断面：u での半径と中心の高さ */
  function fus(u) {
    var r, cv;
    if (u > 24) {
      var t = U.sat((33 - u) / 9);
      r = FR * Math.pow(1 - Math.pow(1 - t, 2.3), 1 / 2.3);
      cv = -0.85 * Math.pow(1 - t, 1.6);
    } else if (u < -12) {
      var s = U.sat((-12 - u) / 18.3);
      var bot = -FR + (FR + 0.85) * Math.pow(s, 1.35), top = FR - (FR - 1.55) * Math.pow(s, 2.3);
      r = (top - bot) / 2; cv = (top + bot) / 2;
    } else { r = FR; cv = 0; }
    return [Math.max(r, 0.02), cv];
  }
  PL.fus = fus;

  var OUP = { o: [0, 1, 0] }, ODN = { o: [0, -1, 0] };
  function build(lod, liv) {
    var M = new Mesh(), i, j;
    var NS = lod ? 20 : 10;
    /* 胴体 */
    var us = lod ? [33.05, 32.85, 32.4, 31.7, 30.8, 29.6, 28.1, 26.4, 24.2, 18, 10, 2, -6, -12, -14.6, -17.2, -19.8, -22.3, -24.7, -26.9, -28.7, -30.3]
      : [33.05, 32.3, 30.6, 28, 24, 10, -4, -12, -17, -22, -26.5, -30.3];
    var rings = [];
    for (j = 0; j < us.length; j++) {
      var fr = fus(us[j]), ring = [];
      for (i = 0; i < NS; i++) {
        var ph = i / NS * 2 * PI;
        ring.push(M.v(us[j], FC + fr[1] + fr[0] * Math.cos(ph), fr[0] * Math.sin(ph)));
      }
      rings.push(ring);
    }
    for (j = 0; j < us.length - 1; j++) {
      var uc = (us[j] + us[j + 1]) / 2, fc = fus(uc);
      for (i = 0; i < NS; i++) {
        var i2 = (i + 1) % NS, phc = (i + 0.5) / NS * 2 * PI;
        /* 下のほうは灰色 */
        var col = Math.cos(phc) < -0.62 ? C.belly : C.white;
        M.f([rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]], 'fus', col, 0.55, [uc, FC + fc[1], 0], Math.cos(phc) < -0.62 ? 1 : 0);
      }
    }
    /* 尾のはし（APU の出口） */
    var tail = M.v(-30.45, FC + fus(-30.3)[1], 0);
    var last = rings[rings.length - 1];
    for (i = 0; i < NS; i++) M.f([last[i], last[(i + 1) % NS], tail], 'fus', C.belly, 0.4, [-29, FC + 1.2, 0]);

    /* 主翼：付け根・折れ目・外側・先（少し後ろへ流した先端） */
    var WS = [
      [2.6, 8.4, -5.2, 1.55],
      [9.8, 3.9, -5.9, 1.0],
      [25.5, -6.0, -9.9, 0.42],
      [30.1, -10.6, -12.4, 0.16]
    ];
    var wv0 = FC - 1.95, dih = Math.tan(5.5 * D);
    function wingV(w) { return wv0 + (w - 2.6) * dih; }
    /* 翼型：前縁・25%・70%（フラップの付け根）・後縁 */
    var AF = [[0, 0, 0], [0.25, 0.62, -0.38], [0.7, 0.36, -0.22], [1, 0.04, -0.04]];
    for (var side = -1; side <= 1; side += 2) {
      var part = side > 0 ? 'wingR' : 'wingL';
      var top = [], bot = [];
      for (j = 0; j < WS.length; j++) {
        var st = WS[j], w = st[0] * side, vv = wingV(st[0]), ch = st[1] - st[2], th = st[3], fl = U.sat((st[0] - 2.6) / 27.5);
        var tr = [], br = [];
        for (var k = 0; k < AF.length; k++) {
          var a = AF[k], u = st[1] - ch * a[0];
          var vt = vv + a[1] * th, vb = vv + a[2] * th;
          /* フラップは少し下がっている（離陸の形） */
          if (k === 3 && j < 3) { var fd = 0.55 * (1 - j * 0.25); vt -= fd; vb -= fd; }
          tr.push(M.v(u, vt, w, fl)); br.push(k === 0 ? tr[0] : M.v(u, vb, w, fl));
        }
        top.push(tr); bot.push(br);
      }
      for (j = 0; j < WS.length - 1; j++) {
        var inside = [(WS[j][1] + WS[j][2]) / 2 - 1, wingV((WS[j][0] + WS[j + 1][0]) / 2) + 0.02, side * (WS[j][0] + WS[j + 1][0]) / 2];
        for (k = 0; k < AF.length - 1; k++) {
          M.f([top[j][k], top[j][k + 1], top[j + 1][k + 1], top[j + 1][k]], part, k === 2 ? C.wing : C.wingTop, 0.35, OUP, 2);
          M.f([bot[j][k], bot[j][k + 1], bot[j + 1][k + 1], bot[j + 1][k]], part, C.belly, 0.3, ODN, 3);
        }
      }
      /* 翼の先のふた */
      var e = WS.length - 1;
      M.f([top[e][0], top[e][1], top[e][2], top[e][3], bot[e][3], bot[e][2], bot[e][1]], part, C.wing, 0.3, { o: [0, 0, side] });

      /* エンジン（大きなファンのカバー）と、つなぐ柱 */
      var ep = side > 0 ? 'engR' : 'engL', ew = 9.7 * side, ev = 2.75;
      var prof = [[12.7, 1.5], [12.45, 1.74], [11.6, 1.86], [10, 1.88], [8.2, 1.76], [6.6, 1.42], [6.6, 0.98], [5.0, 0.86], [3.9, 0.62], [3.9, 0.42], [2.7, 0.06]];
      var NE = lod ? 14 : 8, er = [];
      for (j = 0; j < prof.length; j++) {
        var rr2 = [];
        for (i = 0; i < NE; i++) { var a2 = i / NE * 2 * PI; rr2.push(M.v(prof[j][0], ev + prof[j][1] * Math.cos(a2), ew + prof[j][1] * Math.sin(a2))); }
        er.push(rr2);
      }
      for (j = 0; j < prof.length - 1; j++) {
        if (prof[j][0] === prof[j + 1][0] && j !== 5 && j !== 8) continue;
        var ecol = j < 1 ? C.lip : j < 5 ? liv.eng : j === 5 ? C.dark : j < 8 ? C.core : C.core;
        if (j === 5 || j === 8) ecol = C.dark;
        for (i = 0; i < NE; i++) M.f([er[j][i], er[j][(i + 1) % NE], er[j + 1][(i + 1) % NE], er[j + 1][i]], ep, ecol, j < 5 ? 0.5 : 0.25, [prof[j][0] - 0.3, ev, ew]);
      }
      /* 柱（パイロン） */
      var pv0 = ev + 1.6, pv1 = wingV(9.7) - 0.15, pw = 0.32;
      var p1 = M.v(10.8, pv0, ew - pw), p2 = M.v(4.0, pv0 - 0.6, ew - pw), p3 = M.v(1.5, pv1, ew - pw), p4 = M.v(8.8, pv1 + 0.2, ew - pw);
      var q1 = M.v(10.8, pv0, ew + pw), q2 = M.v(4.0, pv0 - 0.6, ew + pw), q3 = M.v(1.5, pv1, ew + pw), q4 = M.v(8.8, pv1 + 0.2, ew + pw);
      M.f([p1, p2, p3, p4], ep, C.white, 0.4, { o: [0, 0, -1] });
      M.f([q1, q2, q3, q4], ep, C.white, 0.4, { o: [0, 0, 1] });
      M.f([p1, q1, q2, p2], ep, C.white, 0.3, { o: [0.5, -1, 0] });

      /* 水平尾翼 */
      var hp = side > 0 ? 'hstR' : 'hstL';
      var HS = [[1.5, -21.4, -28.2, 0.62], [10.6, -28.2, -30.6, 0.16]];
      var hv0 = FC + 0.75, hd = Math.tan(7 * D), ht = [], hb = [];
      for (j = 0; j < 2; j++) {
        var hs = HS[j], hw = hs[0] * side, hvv = hv0 + (hs[0] - 1.5) * hd, hch = hs[1] - hs[2];
        var a3 = M.v(hs[1], hvv, hw), b3 = M.v(hs[1] - hch * 0.3, hvv + hs[3] * 0.5, hw), c3 = M.v(hs[2], hvv, hw), d3 = M.v(hs[1] - hch * 0.3, hvv - hs[3] * 0.4, hw);
        ht.push([a3, b3, c3]); hb.push([a3, d3, c3]);
      }
      var hin = [-26, hv0 + 0.3, side * 5];
      M.f([ht[0][0], ht[0][1], ht[1][1], ht[1][0]], hp, C.white, 0.4, OUP);
      M.f([ht[0][1], ht[0][2], ht[1][2], ht[1][1]], hp, C.white, 0.4, OUP);
      M.f([hb[0][0], hb[0][1], hb[1][1], hb[1][0]], hp, C.belly, 0.3, ODN);
      M.f([hb[0][1], hb[0][2], hb[1][2], hb[1][1]], hp, C.belly, 0.3, ODN);
    }

    /* 垂直尾翼（色つき） */
    var FS = [[-17.6, -29.6, 0.36], [-25.4, -29.95, 0.12]];
    var fvRoot = function (u) { var f = fus(u); return FC + f[1] + f[0] * 0.92; };
    var ftop = 17.6;
    var fin = [[], []];
    for (var sd = 0; sd < 2; sd++) {
      var ws = sd === 0 ? 1 : -1;
      var r0 = M.v(FS[0][0], fvRoot(FS[0][0]), ws * FS[0][2]), r1 = M.v(FS[0][1], fvRoot(FS[0][1]), ws * 0.1);
      var t0 = M.v(FS[1][0], ftop, ws * FS[1][2]), t1 = M.v(FS[1][1], ftop - 0.3, ws * 0.05);
      var m0 = M.v(-21.2, fvRoot(-17.6) + 3.2, ws * 0.3);
      fin[sd] = [r0, r1, t1, t0, m0];
      M.f([r0, r1, t1, t0], 'fin', liv.tail, 0.5, { o: [0, 0, ws] }, 4);
    }
    /* 前縁（ふくらみ）と上のふた */
    M.f([fin[0][0], fin[0][3], fin[1][3], fin[1][0]], 'fin', liv.tail, 0.5, { o: [1, 0.6, 0] }, 4);
    M.f([fin[0][3], fin[0][2], fin[1][2], fin[1][3]], 'fin', liv.tail, 0.4, OUP, 4);
    /* 背びれ（胴体と尾翼のつなぎ目） */
    var df0 = M.v(-12.5, fvRoot(-12.5) + 0.05, 0), df1 = M.v(-17.8, fvRoot(-17.8) + 0.9, 0.25), df2 = M.v(-17.8, fvRoot(-17.8) + 0.9, -0.25), df3 = M.v(-17.6, fvRoot(-17.6) - 0.05, 0.36), df4 = M.v(-17.6, fvRoot(-17.6) - 0.05, -0.36);
    M.f([df0, df1, df3], 'fin', C.white, 0.5, { o: [0, 0.3, 1] });
    M.f([df0, df2, df4], 'fin', C.white, 0.5, { o: [0, 0.3, -1] });
    return M;
  }

  /* ---------- 状態 ---------- */
  /* 色ごとの形（一度だけ作って取っておく） */
  var cache = {};
  function meshes(li) {
    li = li % PL.liveries.length;
    if (!cache[li]) { var liv = PL.liveries[li]; cache[li] = { liv: liv, hi: prep(build(true, liv)), lo: prep(build(false, liv)) }; }
    return cache[li];
  }
  PL.init = function (liveryIndex) {
    var m = meshes(liveryIndex);
    PL.liv = m.liv; PL.hi = m.hi; PL.lo = m.lo;
    /* 状態：位置（主脚の真下）・向き・機首の上げ・かたむき */
    PL.x = 0; PL.y = 0; PL.z = 0; PL.hdg = 0; PL.pitch = 0; PL.roll = 0;
    PL.gear = 0;          /* 0：出ている → 1：しまった */
    PL.flex = -0.25;      /* 翼のしなり（m） */
    PL.lights = { beacon: 1, nav: 1, strobe: 0, land: 0, taxi: 1, logo: 1, cabin: 1 };
    PL.flash = 0;          /* さわったときのストロボ */
    PL.sink = 0;           /* 荷物の重さで、機体が沈む（m） */
    PL.door = 0;           /* 貨物室の扉 0：しまっている → 1：あいている */
    PL.tintK = 0;          /* 夕やけ雲をくぐったあとの、もも色のかがやき */
    PL.hitBB = null;       /* 画面の上で機体がしめる四角（さわった所の判定） */
    makeShadow();
  };
  function prep(M) {
    var n = M.V.length;
    M.wp = new Float32Array(n * 3); M.sx = new Float32Array(n); M.sy = new Float32Array(n); M.sd = new Float32Array(n);
    M.parts = {};
    for (var i = 0; i < M.F.length; i++) { var f = M.F[i]; (M.parts[f.part] = M.parts[f.part] || []).push(f); }
    return M;
  }

  /* 機体の向きの軸（世界）：F 前・Up 上・R 右 */
  var F = [0, 0, 1], UP = [0, 1, 0], R = [1, 0, 0];
  function axes() {
    var sh = Math.sin(PL.hdg), ch = Math.cos(PL.hdg), cp = Math.cos(PL.pitch), sp = Math.sin(PL.pitch), cr = Math.cos(PL.roll), sr = Math.sin(PL.roll);
    var F0 = [sh, 0, ch], R0 = [ch, 0, -sh];
    var F1 = [F0[0] * cp, sp, F0[2] * cp], U1 = [-F0[0] * sp, cp, -F0[2] * sp];
    F[0] = F1[0]; F[1] = F1[1]; F[2] = F1[2];
    R[0] = R0[0] * cr - U1[0] * sr; R[1] = -U1[1] * sr; R[2] = R0[2] * cr - U1[2] * sr;
    UP[0] = U1[0] * cr + R0[0] * sr; UP[1] = U1[1] * cr; UP[2] = U1[2] * cr + R0[2] * sr;
  }
  PL.axes = function () { axes(); return { F: F, UP: UP, R: R }; };
  /* 機体の点 → 世界 */
  PL.toWorld = function (u, v, w, out) {
    out[0] = PL.x + u * F[0] + v * UP[0] + w * R[0];
    out[1] = PL.y + u * F[1] + v * UP[1] + w * R[1];
    out[2] = PL.z + u * F[2] + v * UP[2] + w * R[2];
    return out;
  };

  /* ---------- 光と色 ---------- */
  var env = [0, 0, 0], col = [0, 0, 0];
  var camB = [0, 0, 0];
  /* n：世界の法線、base：色、gloss：つや、vd：目から面への向き */
  function shade(n, base, gloss, vd, emis) {
    var P = SK.pal, L = SK.dir;
    var nl = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
    var sun = nl > 0 ? nl : 0;
    /* 空の明かり：上は空の色、下は地面、横は太陽の側があたたかい */
    var up = n[1] * 0.5 + 0.5;
    var hl = Math.sqrt(n[0] * n[0] + n[2] * n[2]) || 1;
    var warm = Math.max(0, (n[0] * SK.hx + n[2] * SK.hz) / hl) * (1 - Math.abs(n[1]));
    var ar = P.ambGround[0] + (P.ambTop[0] - P.ambGround[0]) * up + P.glow[0] * warm * 0.32;
    var ag = P.ambGround[1] + (P.ambTop[1] - P.ambGround[1]) * up + P.glow[1] * warm * 0.32;
    var ab = P.ambGround[2] + (P.ambTop[2] - P.ambGround[2]) * up + P.glow[2] * warm * 0.32;
    var dr = base[0] * (ar * 0.95 + P.sun[0] * sun * 1.05), dg = base[1] * (ag * 0.95 + P.sun[1] * sun * 1.05), db = base[2] * (ab * 0.95 + P.sun[2] * sun * 1.05);
    /* 映り込み：視線を面ではね返した向きの空の色（フレネル） */
    var vn = vd[0] * n[0] + vd[1] * n[1] + vd[2] * n[2];
    var rx = vd[0] - 2 * vn * n[0], ry = vd[1] - 2 * vn * n[1], rz = vd[2] - 2 * vn * n[2];
    SK.color(rx, ry, rz, env);
    var cosv = Math.min(1, Math.max(0, -vn)), fr = 0.04 + 0.96 * Math.pow(1 - cosv, 5);
    var k = gloss * (0.18 + 0.82 * fr);
    /* 太陽のてかり */
    var rl = rx * L[0] + ry * L[1] + rz * L[2];
    var hi = rl > 0.9 ? Math.pow((rl - 0.9) * 10, 6) * 2.5 * gloss : 0;
    col[0] = dr * (1 - k * 0.6) + env[0] * k + P.sun[0] * hi;
    col[1] = dg * (1 - k * 0.6) + env[1] * k + P.sun[1] * hi;
    col[2] = db * (1 - k * 0.6) + env[2] * k + P.sun[2] * hi;
    if (emis) { col[0] += emis[0]; col[1] += emis[1]; col[2] += emis[2]; }
    return U.tone(col);
  }
  PL.shade = shade;

  /* ---------- 描く ---------- */
  var nw = [0, 0, 0], vd = [0, 0, 0], tp = [0, 0, 0], tp2 = [0, 0, 0], pr = {}, pr2 = {};
  var bbx0, bby0, bbx1, bby1;
  function transform(M) {
    var n = M.V.length, wp = M.wp, fx = PL.flex;
    bbx0 = bby0 = 1e9; bbx1 = bby1 = -1e9;
    for (var i = 0; i < n; i++) {
      var p = M.V[i], vv = p[1] + (M.flex[i] ? fx * M.flex[i] * M.flex[i] : 0);
      var x = PL.x + p[0] * F[0] + vv * UP[0] + p[2] * R[0], y = PL.y + p[0] * F[1] + vv * UP[1] + p[2] * R[1], z = PL.z + p[0] * F[2] + vv * UP[2] + p[2] * R[2];
      wp[i * 3] = x; wp[i * 3 + 1] = y; wp[i * 3 + 2] = z;
      cam.proj(x, y, z, pr);
      M.sx[i] = pr.x; M.sy[i] = pr.y; M.sd[i] = pr.d;
      if (pr.s > 0) {
        if (pr.x < bbx0) bbx0 = pr.x; if (pr.x > bbx1) bbx1 = pr.x;
        if (pr.y < bby0) bby0 = pr.y; if (pr.y > bby1) bby1 = pr.y;
      }
    }
  }
  var emisFin = [0, 0, 0], emisFinT = [0, 0, 0], emisT = null, emisTB = [0, 0, 0];
  function drawPart(ctx, M, name, alpha) {
    var fl = M.parts[name]; if (!fl) return;
    var list = [], i, j;
    for (i = 0; i < fl.length; i++) {
      var f = fl[i], bn = f.n, c = f.c;
      nw[0] = bn[0] * F[0] + bn[1] * UP[0] + bn[2] * R[0];
      nw[1] = bn[0] * F[1] + bn[1] * UP[1] + bn[2] * R[1];
      nw[2] = bn[0] * F[2] + bn[1] * UP[2] + bn[2] * R[2];
      PL.toWorld(c[0], c[1], c[2], tp);
      var ex = tp[0] - cam.x, ey = tp[1] - cam.y, ez = tp[2] - cam.z;
      if (nw[0] * ex + nw[1] * ey + nw[2] * ez >= 0) continue;
      var near = false, dsum = 0;
      for (j = 0; j < f.i.length; j++) { var d = M.sd[f.i[j]]; if (d < cam.near) near = true; dsum += d; }
      if (near) continue;
      var l = Math.sqrt(ex * ex + ey * ey + ez * ez);
      vd[0] = ex / l; vd[1] = ey / l; vd[2] = ez / l;
      list.push({ f: f, d: dsum / f.i.length, col: U.css(shade(nw, f.col, f.gloss, vd, f.tag === 4 ? emisFinT : emisT)) });
    }
    list.sort(function (a, b) { return b.d - a.d; });
    var ex2 = 0.45;
    for (i = 0; i < list.length; i++) {
      var q = list[i], idx = q.f.i, cx = 0, cy = 0, m = idx.length;
      for (j = 0; j < m; j++) { cx += M.sx[idx[j]]; cy += M.sy[idx[j]]; }
      cx /= m; cy /= m;
      ctx.beginPath();
      for (j = 0; j < m; j++) {
        var x = M.sx[idx[j]], y = M.sy[idx[j]], dx = x - cx, dy = y - cy, dl = Math.sqrt(dx * dx + dy * dy) || 1;
        x += dx / dl * ex2; y += dy / dl * ex2;
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = q.col;
      ctx.fill();
    }
  }

  /* 胴体の表面の点（u と、まわりの角 ph：0 上、+π/2 右） */
  function fusPt(u, ph, out, lift) {
    var fr = fus(u), r = fr[0] + (lift || 0.03);
    return PL.toWorld(u, FC + fr[1] + r * Math.cos(ph), r * Math.sin(ph), out);
  }
  function fusN(u, ph, out) {
    var b = [0, Math.cos(ph), Math.sin(ph)];
    out[0] = b[1] * UP[0] + b[2] * R[0]; out[1] = b[1] * UP[1] + b[2] * R[1]; out[2] = b[1] * UP[2] + b[2] * R[2];
    return out;
  }
  /* 胴体のこちら側（右か左）。見えている側だけに窓や線を描く */
  function nearSide() { return camB[2] >= 0 ? 1 : -1; }

  var dp = [], dpw = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  /* 胴体にはりつけた帯（u0..u1、角 a0..a1 を細かく区切る） */
  function band(ctx, u0, u1, ph0, ph1, colBase, segs, gloss, tilt) {
    var n = segs || 8, i;
    var pts = [];
    for (i = 0; i <= n; i++) {
      var u = u0 + (u1 - u0) * i / n, t = tilt ? tilt(u) : 0;
      fusPt(u, ph0 + t, tp); cam.proj(tp[0], tp[1], tp[2], pr); pts.push(pr.x, pr.y);
    }
    for (i = n; i >= 0; i--) {
      var u2 = u0 + (u1 - u0) * i / n, t2 = tilt ? tilt(u2) : 0;
      fusPt(u2, ph1 + t2, tp); cam.proj(tp[0], tp[1], tp[2], pr); pts.push(pr.x, pr.y);
    }
    var um = (u0 + u1) / 2, phm = (ph0 + ph1) / 2;
    fusN(um, phm, nw); fusPt(um, phm, tp);
    var ex = tp[0] - cam.x, ey = tp[1] - cam.y, ez = tp[2] - cam.z, l = Math.sqrt(ex * ex + ey * ey + ez * ez);
    vd[0] = ex / l; vd[1] = ey / l; vd[2] = ez / l;
    ctx.fillStyle = U.css(shade(nw, colBase, gloss || 0.5, vd, emisT));
    V.path(ctx, pts); ctx.fill();
  }

  /* 貨物室の扉（見えている側＝左の、前のほう）。あくと、中の暗いところと、はね上がった扉 */
  function drawCargoDoor(ctx, s, size) {
    var u0 = 10.9, u1 = 13.6, a0 = -(PI / 2 + 0.34), a1 = -(PI / 2 + 1.02);
    fusN(12.2, (a0 + a1) / 2, nw); fusPt(12.2, (a0 + a1) / 2, tp);
    var ex = tp[0] - cam.x, ey = tp[1] - cam.y, ez = tp[2] - cam.z, l = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (nw[0] * ex + nw[1] * ey + nw[2] * ez > -0.02 * l) return;
    var op = PL.door, pts = [], i;
    var c = [[u0, a0], [u1, a0], [u1, a1], [u0, a1]];
    for (i = 0; i < 4; i++) { fusPt(c[i][0], c[i][1], tp, 0.05); cam.proj(tp[0], tp[1], tp[2], pr); pts.push(pr.x, pr.y); }
    if (op < 0.02) {
      ctx.strokeStyle = 'rgba(40,45,55,0.32)'; ctx.lineWidth = Math.max(0.6, size / 900);
      V.path(ctx, pts); ctx.stroke();
      return;
    }
    /* 中：暗い。夜は中の明かりがもれる */
    var night = SK.pal.night;
    ctx.fillStyle = U.css(U.tone(U.mix3([0.08, 0.08, 0.09], [0.9, 0.72, 0.45], 0.15 + 0.5 * night)), Math.min(1, op * 1.5));
    V.path(ctx, pts); ctx.fill();
    /* 扉の板：上のふちで外へはね上がる */
    var up = [], ang = op * 1.25;
    for (i = 0; i < 2; i++) {
      var uu = i ? u1 : u0;
      fusPt(uu, a0, tp, 0.05); var bx = tp[0], by = tp[1], bz = tp[2];
      fusPt(uu, a1, tp2, 0.05);
      /* 板の先：ふちから、下（閉じた位置）→ 外 → 上へ回す */
      fusN(uu, a0, nw);
      var dx = tp2[0] - bx, dy = tp2[1] - by, dz = tp2[2] - bz, ca = Math.cos(ang), sa = Math.sin(ang), hl = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var px = bx + dx * ca + nw[0] * hl * sa, py = by + dy * ca + nw[1] * hl * sa, pz = bz + dz * ca + nw[2] * hl * sa;
      cam.proj(bx, by, bz, pr); up.push([pr.x, pr.y]);
      cam.proj(px, py, pz, pr2); up.push([pr2.x, pr2.y]);
    }
    fusN(12.2, a0, nw); vd[0] = ex / l; vd[1] = ey / l; vd[2] = ez / l;
    ctx.fillStyle = U.css(shade(nw, C.white, 0.4, vd, emisT));
    ctx.beginPath(); ctx.moveTo(up[0][0], up[0][1]); ctx.lineTo(up[1][0], up[1][1]); ctx.lineTo(up[3][0], up[3][1]); ctx.lineTo(up[2][0], up[2][1]); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,45,55,0.35)'; ctx.lineWidth = Math.max(0.6, size / 900); ctx.stroke();
  }

  function drawFusDecals(ctx, M, size) {
    var s = nearSide(), liv = PL.liv, P = SK.pal;
    var night = P.night;
    /* 窓の下の色の帯（後ろで少し上がる） */
    var ph0 = s * (PI / 2 + 0.42), ph1 = s * (PI / 2 + 0.6);
    band(ctx, -10, 27.5, ph0, ph1, liv.band, 10, 0.5, function (u) { return u < -2 ? -s * U.sat((-2 - u) / 9) * 0.5 : 0; });
    band(ctx, -10, 27.5, s * (PI / 2 + 0.6), s * (PI / 2 + 0.74), liv.tail, 10, 0.5, function (u) { return u < -2 ? -s * U.sat((-2 - u) / 9) * 0.5 : 0; });
    if (s < 0 && size > 40) drawCargoDoor(ctx, s, size);
    if (size < 70) return;
    /* 操縦席の窓 */
    var cwin = [];
    var cw = [[28.55, 1.1], [30.95, 1.02], [31.45, 0.62], [30.8, 0.36], [29.3, 0.47], [28.6, 0.76]];
    for (var i = 0; i < cw.length; i++) { fusPt(cw[i][0], s * cw[i][1], tp, 0.04); cam.proj(tp[0], tp[1], tp[2], pr); cwin.push(pr.x, pr.y); }
    fusN(30, s * 0.7, nw); fusPt(30, s * 0.7, tp);
    var ex = tp[0] - cam.x, ey = tp[1] - cam.y, ez = tp[2] - cam.z, l = Math.sqrt(ex * ex + ey * ey + ez * ez);
    vd[0] = ex / l; vd[1] = ey / l; vd[2] = ez / l;
    if (nw[0] * vd[0] + nw[1] * vd[1] + nw[2] * vd[2] < 0.1) {
      ctx.fillStyle = U.css(shade(nw, C.glass, 1, vd, [0.02 + 0.06 * night, 0.03 + 0.05 * night, 0.04]));
      V.path(ctx, cwin); ctx.fill();
      /* 窓わく */
      ctx.strokeStyle = U.css(shade(nw, C.white, 0.5, vd), 0.8); ctx.lineWidth = Math.max(0.6, 0.06 * size / 62 * 6);
      ctx.beginPath();
      var fr2 = [[29.6, 1.08, 29.9, 0.42], [30.55, 1.04, 30.95, 0.42]];
      for (var q2 = 0; q2 < fr2.length; q2++) {
        fusPt(fr2[q2][0], s * fr2[q2][1], tp, 0.05); cam.proj(tp[0], tp[1], tp[2], pr); ctx.moveTo(pr.x, pr.y);
        fusPt(fr2[q2][2], s * fr2[q2][3], tp, 0.05); cam.proj(tp[0], tp[1], tp[2], pr); ctx.lineTo(pr.x, pr.y);
      }
      ctx.stroke();
    }
    /* 客室の窓：夕方は暗いガラス、暗くなると中の明かり */
    var wph = s * (PI / 2 - 0.2);
    fusN(5, wph, nw); fusPt(5, wph, tp);
    ex = tp[0] - cam.x; ey = tp[1] - cam.y; ez = tp[2] - cam.z; l = Math.sqrt(ex * ex + ey * ey + ez * ez);
    vd[0] = ex / l; vd[1] = ey / l; vd[2] = ez / l;
    var facing = -(nw[0] * vd[0] + nw[1] * vd[1] + nw[2] * vd[2]);
    if (facing < 0.05) return;
    var glass = shade(nw, C.glass, 1, vd);
    var lit = 0.28 + 0.62 * U.sstep(0.0, 0.7, night);
    var wc = U.css(U.tone(U.mix3(glass, [1.0, 0.86, 0.62], lit * PL.lights.cabin)));
    var doors = [25.8, 15.0, -1.2, -13.2];
    fusPt(0, wph, tp); cam.proj(tp[0], tp[1], tp[2], pr);
    fusPt(1, wph, tp2); cam.proj(tp2[0], tp2[1], tp2[2], pr2);
    var step = Math.sqrt((pr2.x - pr.x) * (pr2.x - pr.x) + (pr2.y - pr.y) * (pr2.y - pr.y));
    ctx.fillStyle = wc;
    if (step < 2.2) {
      /* 小さいときは線にする */
      band(ctx, -12, 24, wph - s * 0.035, wph + s * 0.035, U.mix3(C.glass, [1, 0.86, 0.62], lit), 6, 0.3);
      return;
    }
    var hh = Math.max(0.8, 0.44 * pr.s * facing), ww = Math.max(0.7, 0.3 * pr.s);
    for (var u = 23.4; u > -12.4; u -= 0.96) {
      var skip = false;
      for (var dI = 0; dI < doors.length; dI++) if (Math.abs(u - doors[dI]) < 1.3) skip = true;
      if (skip) continue;
      fusPt(u, wph, tp, 0.04); cam.proj(tp[0], tp[1], tp[2], pr);
      ctx.fillRect(pr.x - ww * 0.5, pr.y - hh * 0.5, ww, hh);
    }
    /* 扉のふち（うすい線） */
    ctx.strokeStyle = 'rgba(40,45,55,0.35)';
    ctx.lineWidth = Math.max(0.6, pr.s * 0.05);
    for (dI = 0; dI < doors.length; dI++) {
      var u0 = doors[dI] - 0.55, u1 = doors[dI] + 0.55;
      ctx.beginPath();
      fusPt(u0, s * (PI / 2 - 0.62), tp); cam.proj(tp[0], tp[1], tp[2], pr); ctx.moveTo(pr.x, pr.y);
      fusPt(u1, s * (PI / 2 - 0.62), tp); cam.proj(tp[0], tp[1], tp[2], pr); ctx.lineTo(pr.x, pr.y);
      fusPt(u1, s * (PI / 2 + 0.2), tp); cam.proj(tp[0], tp[1], tp[2], pr); ctx.lineTo(pr.x, pr.y);
      fusPt(u0, s * (PI / 2 + 0.2), tp); cam.proj(tp[0], tp[1], tp[2], pr); ctx.lineTo(pr.x, pr.y);
      ctx.closePath(); ctx.stroke();
    }
  }

  /* 尾翼の模様（ななめの帯）。fin の側面にはる */
  function drawFinDecal(ctx) {
    var s = nearSide();
    var pts = [[-19.6, 9.6], [-23.2, 9.6], [-27.6, 16.6], [-25.9, 17.2]];
    var w = s * 0.4, out = [];
    for (var i = 0; i < pts.length; i++) {
      var u = pts[i][0], v = pts[i][1];
      /* 尾翼の厚みに合わせて少し外へ */
      PL.toWorld(u, v, w * (1 - (v - 9) / 12), tp); cam.proj(tp[0], tp[1], tp[2], pr); out.push(pr.x, pr.y);
    }
    nw[0] = s * R[0]; nw[1] = s * R[1]; nw[2] = s * R[2];
    PL.toWorld(-23, 13, w, tp);
    var ex = tp[0] - cam.x, ey = tp[1] - cam.y, ez = tp[2] - cam.z, l = Math.sqrt(ex * ex + ey * ey + ez * ez);
    vd[0] = ex / l; vd[1] = ey / l; vd[2] = ez / l;
    ctx.fillStyle = U.css(shade(nw, PL.liv.band, 0.5, vd, emisFinT));
    V.path(ctx, out); ctx.fill();
  }

  /* エンジンの吸い込み口（正面から見えるとき） */
  function drawIntake(ctx, side) {
    var ew = 9.7 * side, ev = 2.75;
    PL.toWorld(12.72, ev, ew, tp);
    var ex = tp[0] - cam.x, ey = tp[1] - cam.y, ez = tp[2] - cam.z;
    if (F[0] * ex + F[1] * ey + F[2] * ez > 0) return;
    cam.proj(tp[0], tp[1], tp[2], pr);
    var c = { x: pr.x, y: pr.y };
    PL.toWorld(12.72, ev + 1.5, ew, tp2); var a = cam.proj(tp2[0], tp2[1], tp2[2], {});
    PL.toWorld(12.72, ev, ew + 1.5, tp2); var b = cam.proj(tp2[0], tp2[1], tp2[2], {});
    ctx.save();
    ctx.setTransform(V.dpr * (b.x - c.x), V.dpr * (b.y - c.y), V.dpr * (a.x - c.x), V.dpr * (a.y - c.y), V.dpr * c.x, V.dpr * c.y);
    ctx.fillStyle = '#16181c';
    ctx.beginPath(); ctx.arc(0, 0, 0.97, 0, 2 * PI); ctx.fill();
    /* ファンの羽根の円と、まんなかの円すい */
    ctx.fillStyle = 'rgba(120,125,135,0.5)';
    ctx.beginPath(); ctx.arc(0, 0, 0.85, 0, 2 * PI); ctx.arc(0, 0, 0.3, 0, 2 * PI, true); ctx.fill('evenodd');
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath(); ctx.arc(0, 0, 0.28, 0, 2 * PI); ctx.fill();
    ctx.restore();
  }

  /* 脚（車輪）：gear=0 で出ている。しまうときは内側へたたむ */
  function drawGear(ctx, which) {
    var g0 = PL.gear, sk = PL.sink * (1 - g0), sq = Math.min(0.32, PL.sink * 0.33) * (1 - g0);
    if (g0 >= 0.98) return;
    var P = SK.pal;
    var lit = U.add3(U.scale3(P.ambTop, 0.7), U.scale3(P.sun, 0.3));
    var gc = U.css(U.tone(U.mul3(C.gear, lit))), tc = U.css(U.tone(U.mul3([0.09, 0.09, 0.1], lit)));
    ctx.lineCap = 'round';
    if (which === 'nose') {
      var a = g0 * PI * 0.5;
      /* 前脚：前へたたむ */
      var top = [27.6, FC - FR * 0.85], len = top[1] - 0.6;
      var bu = top[0] + Math.sin(a) * len, bv = top[1] - Math.cos(a) * len + sk * 0.8;
      leg(ctx, top[0], top[1], 0, bu, bv, 0, 0.22, gc);
      wheel(ctx, bu, bv, 0.42, 0.58, tc, sq * 0.6);
      wheel(ctx, bu, bv, -0.42, 0.58, tc, sq * 0.6);
      return;
    }
    var s = which === 'R' ? 1 : -1;
    var a2 = g0 * PI * 0.5;
    var pv = FC - 1.6, pw = 4.9 * s, ln = pv - 0.65;
    /* 内側へたたむ（足の先が胴体の中心へ） */
    var bv2 = pv - Math.cos(a2) * ln + sk, bw = pw - s * Math.sin(a2) * ln;
    leg(ctx, 0.2, pv, pw, 0.2, bv2 + 0.4, bw, 0.32, gc);
    /* 4つの車輪の台車（重いと、タイヤが少しつぶれる） */
    for (var ax = -1; ax <= 1; ax += 2) {
      for (var sd = -1; sd <= 1; sd += 2) wheel(ctx, 0.2 + ax * 0.85, bv2 - 0.64 * sq, bw + sd * 0.72 * Math.cos(a2), 0.64, tc, sq);
    }
    leg(ctx, -0.8, bv2, bw, 1.2, bv2, bw, 0.18, gc);
  }
  function leg(ctx, u0, v0, w0, u1, v1, w1, r, c) {
    PL.toWorld(u0, v0, w0, tp); cam.proj(tp[0], tp[1], tp[2], pr);
    PL.toWorld(u1, v1, w1, tp2); cam.proj(tp2[0], tp2[1], tp2[2], pr2);
    if (pr.s <= 0 || pr2.s <= 0) return;
    ctx.strokeStyle = c; ctx.lineWidth = Math.max(0.8, r * 2 * pr.s);
    ctx.beginPath(); ctx.moveTo(pr.x, pr.y); ctx.lineTo(pr2.x, pr2.y); ctx.stroke();
  }
  function wheel(ctx, u, v, w, r, c, sq) {
    PL.toWorld(u, v, w, tp); var p0 = cam.proj(tp[0], tp[1], tp[2], {});
    if (p0.s <= 0) return;
    PL.toWorld(u + r * (1 + (sq || 0) * 0.5), v, w, tp); var pa = cam.proj(tp[0], tp[1], tp[2], {});
    PL.toWorld(u, v + r * (1 - (sq || 0)), w, tp); var pb = cam.proj(tp[0], tp[1], tp[2], {});
    ctx.save();
    ctx.setTransform(V.dpr * (pa.x - p0.x), V.dpr * (pa.y - p0.y), V.dpr * (pb.x - p0.x), V.dpr * (pb.y - p0.y), V.dpr * p0.x, V.dpr * p0.y);
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, 2 * PI); ctx.fill();
    ctx.fillStyle = 'rgba(150,155,160,0.55)';
    ctx.beginPath(); ctx.arc(0, 0, 0.5, 0, 2 * PI); ctx.fill();
    ctx.restore();
  }

  /* 地面のかげ（機体の真下にやわらかく） */
  var shadowCv = null;
  function makeShadow() {
    if (shadowCv) return;
    var n = 192, c = document.createElement('canvas'); c.width = c.height = n;
    var x = c.getContext('2d');
    /* 上から見た形：u -32..34 → 横、w -33..33 → 縦 */
    function m(u, w) { return [(34 - u) / 66 * n, (w + 33) / 66 * n]; }
    x.filter = 'blur(6px)';
    x.fillStyle = 'rgba(0,0,0,1)';
    x.beginPath();
    var pts = [m(33, 0), m(28, 3), m(10, 3), m(8.4, 2.6), m(-10.6, 30), m(-12.4, 30), m(-5.2, 3), m(-21.4, 2.5), m(-30.6, 10.6), m(-30.6, -10.6), m(-21.4, -2.5), m(-5.2, -3), m(-12.4, -30), m(-10.6, -30), m(8.4, -2.6), m(10, -3), m(28, -3)];
    x.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
    x.closePath(); x.fill();
    if (x.filter === 'none' || !('filter' in x)) {
      /* ぼかしが使えないとき：何回か重ねてぼかす */
    }
    shadowCv = c;
  }
  function drawShadow(ctx) {
    var a = (1 - U.sat(PL.y / 14)) * 0.5;
    if (a < 0.01) return;
    var sh = Math.sin(PL.hdg), ch = Math.cos(PL.hdg);
    /* かげの中心は機体の真下 */
    var o = cam.proj(PL.x + sh * 1, 0.02, PL.z + ch * 1, {});
    var pu = cam.proj(PL.x + sh * 2, 0.02, PL.z + ch * 2, {});
    var pw = cam.proj(PL.x + sh * 1 + ch * 1, 0.02, PL.z + ch * 1 - sh * 1, {});
    if (o.s <= 0) return;
    /* スプライトの1画素 → 機体の向きの何m か */
    var k = 66 / 192;
    var ax = (pu.x - o.x), ay = (pu.y - o.y), bx = (pw.x - o.x), by = (pw.y - o.y);
    ctx.save();
    ctx.globalAlpha = a;
    /* 画素 (px,py) → u = 34 - px*k、w = -33 + py*k → 画面 */
    ctx.setTransform(V.dpr * (-ax * k), V.dpr * (-ay * k), V.dpr * (bx * k), V.dpr * (by * k),
      V.dpr * (o.x + ax * 33 + bx * -33), V.dpr * (o.y + ay * 33 + by * -33));
    ctx.drawImage(shadowCv, 0, 0);
    ctx.restore();
  }

  /* 着陸灯の光の池（滑走路を照らす） */
  function drawLightPool(ctx, glowSpr) {
    var on = PL.lights.land * (1 - U.sat(PL.y / 30));
    if (on < 0.02) return;
    var sh = Math.sin(PL.hdg), ch = Math.cos(PL.hdg);
    var cx = PL.x + sh * 75, cz = PL.z + ch * 75;
    var o = cam.proj(cx, 0.05, cz, {});
    if (o.s <= 0) return;
    var pu = cam.proj(cx + sh * 60, 0.05, cz + ch * 60, {}), pw = cam.proj(cx + ch * 22, 0.05, cz - sh * 22, {});
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = on * (0.22 + 0.4 * SK.pal.night);
    ctx.setTransform(V.dpr * (pu.x - o.x) / 32, V.dpr * (pu.y - o.y) / 32, V.dpr * (pw.x - o.x) / 32, V.dpr * (pw.y - o.y) / 32, V.dpr * o.x, V.dpr * o.y);
    ctx.drawImage(glowSpr, -32, -32, 64, 64);
    ctx.restore();
  }

  /* 機体の灯火（赤い衝突防止灯・翼端の赤と緑・白いストロボ・着陸灯） */
  var lp = {};
  function lamp(ctx, u, v, w, spr, size, a) {
    if (a <= 0.01) return;
    PL.toWorld(u, v, w, tp); cam.proj(tp[0], tp[1], tp[2], lp);
    if (lp.s <= 0) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(spr, lp.x - size, lp.y - size, size * 2, size * 2);
    if (a > 1) { ctx.globalAlpha = Math.min(1, a - 1); ctx.drawImage(spr, lp.x - size * 2.2, lp.y - size * 2.2, size * 4.4, size * 4.4); }
  }
  function drawLamps(ctx, t, W) {
    var Lg = PL.lights, P = SK.pal, night = P.night;
    var k = 0.55 + 0.45 * night;
    var dist = Math.sqrt((PL.x - cam.x) * (PL.x - cam.x) + (PL.y - cam.y) * (PL.y - cam.y) + (PL.z - cam.z) * (PL.z - cam.z));
    var base = Math.max(3.2, Math.min(9, cam.f / dist * 1.2));
    var big = Math.max(4.6, base * 1.6);
    ctx.globalCompositeOperation = 'lighter';
    var fx = 30.1 + PL.flex * 0.5;
    /* 翼の先の赤（左）と緑（右）、尾の白 */
    if (Lg.nav) {
      lamp(ctx, -10.9, FC - 1.95 + 27.5 * Math.tan(5.5 * D) + PL.flex + 0.2, -fx, W.tint.red, base, 0.9 * k);
      lamp(ctx, -10.9, FC - 1.95 + 27.5 * Math.tan(5.5 * D) + PL.flex + 0.2, fx, W.tint.thr, base, 0.9 * k);
      lamp(ctx, -30.5, FC + 1.3, 0, W.tint.white, base * 0.8, 0.6 * k);
    }
    /* 赤い衝突防止灯：上と下が交互に光る */
    if (Lg.beacon) {
      var ph = (t * 1.1) % 1;
      var bt = ph < 0.12 ? 1 - ph / 0.12 : 0, bb = Math.abs(ph - 0.5) < 0.06 ? 1 - Math.abs(ph - 0.5) / 0.06 : 0;
      if (camB[1] > FC - 1) lamp(ctx, 3.5, FC + FR + 0.15, 0, W.tint.red, big * 1.2, bt * 1.6 * k);
      if (camB[1] < FC + 2) lamp(ctx, -3, FC - FR - 0.15, 0, W.tint.red, big * 1.2, bb * 1.6 * k);
    }
    /* 白いストロボ：2回ずつ光る */
    var sp2 = (t * 0.85) % 1, st = (sp2 < 0.04 || (sp2 > 0.1 && sp2 < 0.14)) ? 1 : 0;
    var sv = Math.max(st * Lg.strobe, PL.flash > 0 ? Math.min(1, PL.flash * 3) : 0);
    if (sv > 0) {
      var wy = FC - 1.95 + 27.5 * Math.tan(5.5 * D) + PL.flex;
      lamp(ctx, -11.6, wy, -fx, W.glow, big * 1.6, sv * 2);
      lamp(ctx, -11.6, wy, fx, W.glow, big * 1.6, sv * 2);
      lamp(ctx, -30.6, FC + 1.25, 0, W.glow, big * 1.3, sv * 1.6);
    }
    /* 着陸灯：機首の向きから見ると、まぶしい */
    var tc = [cam.x - PL.x, cam.y - PL.y, cam.z - PL.z], tl = U.len(tc);
    var fwd = (F[0] * tc[0] + F[1] * tc[1] + F[2] * tc[2]) / tl;
    var beam = Math.pow(Math.max(0, fwd), 6);
    if (Lg.land > 0.01) {
      var la = Lg.land * (0.35 + 2.6 * beam) * (0.6 + 0.4 * night);
      lamp(ctx, 7.6, FC - 1.75, -3.7, W.tint.white, big * (1 + beam), la);
      lamp(ctx, 7.6, FC - 1.75, 3.7, W.tint.white, big * (1 + beam), la);
    }
    if (Lg.taxi > 0.01 && PL.gear < 0.3) lamp(ctx, 27.4, 1.9, 0, W.tint.white, base * (1 + beam), Lg.taxi * (0.3 + 1.6 * beam) * (1 - PL.gear * 3));
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* 雲の中で光るストロボ：雲がぼうっと明るくなる */
  PL.cloudGlow = function (ctx, t, W, cover) {
    if (cover < 0.05) return;
    var sp2 = (t * 0.85) % 1, st = (sp2 < 0.05 || (sp2 > 0.1 && sp2 < 0.15)) ? 1 : 0;
    var a = Math.max(st * PL.lights.strobe, PL.flash > 0 ? 1 : 0) * cover;
    var ph = (t * 1.1) % 1, bc = ph < 0.15 ? 1 - ph / 0.15 : 0;
    axes();
    PL.toWorld(0, FC, 0, tp);
    var p = cam.proj(tp[0], tp[1], tp[2], {});
    if (p.s <= 0) return;
    var r = Math.max(18, 160 * p.s);
    ctx.globalCompositeOperation = 'lighter';
    if (a > 0) { ctx.globalAlpha = 0.45 * a; ctx.drawImage(W.glow, p.x - r, p.y - r, r * 2, r * 2); }
    if (bc > 0) { ctx.globalAlpha = 0.3 * bc * cover; ctx.drawImage(W.tint.red, p.x - r * 0.6, p.y - r * 0.6, r * 1.2, r * 1.2); }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  /* エンジンのうしろの熱のゆらぎ：うしろの景色を横に少しずらして写しなおす */
  var hzc = null, hzx = null, ha = {}, hb = {};
  PL.drawHaze = function (ctx, t, k) {
    /* 重い端末で解像度を下げたときは、やめる */
    if (k < 0.03 || V.quality < 0.95) return;
    axes();
    var dpr = V.dpr, cv = ctx.canvas;
    for (var side = -1; side <= 1; side += 2) {
      PL.toWorld(2.4, 2.75, 9.7 * side, tp); cam.proj(tp[0], tp[1], tp[2], ha);
      PL.toWorld(-75, 4.6, 9.7 * side * 1.15, tp2); cam.proj(tp2[0], tp2[1], tp2[2], hb);
      if (ha.s <= 0 || hb.s <= 0) continue;
      var ra = 1.3 * ha.s, rb = 7 * hb.s;
      var dx = hb.x - ha.x, dy = hb.y - ha.y, dl = Math.sqrt(dx * dx + dy * dy);
      var nx = dl > 0.5 ? -dy / dl : 0, ny = dl > 0.5 ? dx / dl : 1, rr = Math.max(ra, rb);
      var bx = Math.floor(Math.max(0, Math.min(ha.x, hb.x) - rr - 3)), by = Math.floor(Math.max(0, Math.min(ha.y, hb.y) - rr - 3));
      var bx2 = Math.ceil(Math.min(cam.W, Math.max(ha.x, hb.x) + rr + 3)), by2 = Math.ceil(Math.min(cam.H, Math.max(ha.y, hb.y) + rr + 3));
      var bw = bx2 - bx, bh = by2 - by;
      if (bw < 4 || bh < 3 || bw * bh > cam.W * cam.H * 0.12) continue;
      if (!hzc) { hzc = document.createElement('canvas'); hzx = hzc.getContext('2d'); }
      var pw = Math.ceil(bw * dpr), ph = Math.ceil(bh * dpr);
      if (hzc.width < pw || hzc.height < ph) { hzc.width = Math.max(hzc.width, pw); hzc.height = Math.max(hzc.height, ph); }
      hzx.clearRect(0, 0, pw, ph);
      hzx.drawImage(cv, bx * dpr, by * dpr, pw, ph, 0, 0, pw, ph);
      ctx.save();
      ctx.beginPath();
      if (dl > rr) {
        ctx.moveTo(ha.x + nx * ra, ha.y + ny * ra); ctx.lineTo(hb.x + nx * rb, hb.y + ny * rb);
        ctx.lineTo(hb.x - nx * rb, hb.y - ny * rb); ctx.lineTo(ha.x - nx * ra, ha.y - ny * ra);
      } else ctx.arc((ha.x + hb.x) / 2, (ha.y + hb.y) / 2, rr, 0, PI * 2);
      ctx.clip();
      var amp = (0.5 + 1.1 * k) * Math.min(1.6, 0.4 + ha.s * 0.6), rh = 2;
      ctx.globalAlpha = 0.9;
      for (var y = 0; y < bh; y += rh) {
        var o = Math.sin(t * 21 + (by + y) * 0.85 + side) * amp + Math.sin(t * 13.7 - (by + y) * 0.37) * amp * 0.5;
        ctx.drawImage(hzc, 0, y * dpr, pw, rh * dpr, bx + o, by + y, bw, rh);
      }
      ctx.restore();
    }
  };

  /* 機体の大きさ（画面の px）と、目からの距離 */
  PL.screenSize = function () {
    var dx = PL.x - cam.x, dy = PL.y + FC - cam.y, dz = PL.z - cam.z;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    return { size: 62 * cam.f / d, dist: d };
  };
  PL.depth = function () { var p = cam.proj(PL.x, PL.y + FC, PL.z, {}); return p.d; };
  PL.center = function (out) { axes(); PL.toWorld(1, FC, 0, out); return out; };

  /* とまっている飛行機（ゲートの前）：状態を入れかえて同じように描く */
  var KEYS = ['x', 'y', 'z', 'hdg', 'pitch', 'roll', 'gear', 'flex', 'lights', 'liv', 'hi', 'lo', 'flash', 'sink', 'door', 'tintK'];
  var saved = {};
  PL.drawOther = function (ctx, t, W, st) {
    var m = meshes(st.livery), k;
    for (k = 0; k < KEYS.length; k++) saved[KEYS[k]] = PL[KEYS[k]];
    PL.x = st.x; PL.y = 0; PL.z = st.z; PL.hdg = st.hdg; PL.pitch = 0; PL.roll = 0; PL.gear = 0; PL.flex = -0.25;
    PL.lights = st.lights; PL.liv = m.liv; PL.hi = m.hi; PL.lo = m.lo; PL.flash = 0; PL.sink = 0; PL.door = 0; PL.tintK = 0;
    PL.draw(ctx, t + st.ph, W, 1, true);
    for (k = 0; k < KEYS.length; k++) PL[KEYS[k]] = saved[KEYS[k]];
  };

  /* 全体：alpha は雲の中に入ったときのうすさ */
  PL.draw = function (ctx, t, W, alpha, parked) {
    var y0 = PL.y;
    PL.y -= PL.sink * (1 - PL.gear);
    drawBody(ctx, t, W, alpha, parked);
    PL.y = y0;
  };
  function drawBody(ctx, t, W, alpha, parked) {
    axes();
    /* もも色のかがやき（夕やけ雲をくぐったあと） */
    var tk = PL.tintK;
    if (tk > 0.005) { emisTB[0] = 0.42 * tk; emisTB[1] = 0.16 * tk; emisTB[2] = 0.22 * tk; emisT = emisTB; } else emisT = null;
    /* 目の位置（機体の座標） */
    var dx = cam.x - PL.x, dy = cam.y - PL.y, dz = cam.z - PL.z;
    camB[0] = dx * F[0] + dy * F[1] + dz * F[2]; camB[1] = dx * UP[0] + dy * UP[1] + dz * UP[2]; camB[2] = dx * R[0] + dy * R[1] + dz * R[2];
    var ss = PL.screenSize();
    var P = SK.pal;
    /* 尾翼を照らすライト */
    var lg = PL.lights.logo * (0.08 + 0.3 * P.night);
    emisFin[0] = lg * 0.9; emisFin[1] = lg * 0.85; emisFin[2] = lg * 0.75;
    emisFinT[0] = emisFin[0] + (emisT ? emisT[0] : 0); emisFinT[1] = emisFin[1] + (emisT ? emisT[1] : 0); emisFinT[2] = emisFin[2] + (emisT ? emisT[2] : 0);
    if (PL.y < 20) { drawShadow(ctx); if (!parked) drawLightPool(ctx, W.glow); }
    if (alpha === undefined) alpha = 1;
    if (ss.size < 4) {
      /* とても小さいとき：灯火だけ */
      ctx.globalAlpha = alpha * 0.8;
      var c = cam.proj(PL.x, PL.y + FC, PL.z, {});
      ctx.fillStyle = U.css(U.tone(U.mix3(P.ambTop, P.sun, 0.4)));
      ctx.fillRect(c.x - 1, c.y - 0.5, 2, 1);
      ctx.globalAlpha = 1;
      drawLamps(ctx, t, W);
      if (!parked) PL.hitBB = { x0: c.x - 6, y0: c.y - 6, x1: c.x + 6, y1: c.y + 6 };
      return;
    }
    var M = ss.size > 70 ? PL.hi : PL.lo;
    transform(M);
    if (!parked) PL.hitBB = { x0: bbx0, y0: bby0, x1: bbx1, y1: bby1 };
    if (alpha < 1) ctx.globalAlpha = alpha;
    var near = camB[2] >= 0 ? 'R' : 'L', far = near === 'R' ? 'L' : 'R';
    var above = camB[1] > FC - 1.6;
    var big = ss.size > 30;
    /* 遠い側の主翼・エンジン */
    if (above) { drawPart(ctx, M, 'eng' + far, 1); if (big) drawIntake(ctx, far === 'R' ? 1 : -1); drawPart(ctx, M, 'wing' + far, 1); }
    else { drawPart(ctx, M, 'wing' + far, 1); drawPart(ctx, M, 'eng' + far, 1); if (big) drawIntake(ctx, far === 'R' ? 1 : -1); }
    drawPart(ctx, M, 'hst' + far, 1);
    if (big) { drawGear(ctx, far); drawGear(ctx, 'nose'); }
    var finFirst = camB[1] < FC + 2.2;
    if (finFirst) { drawPart(ctx, M, 'fin', 1); if (big) drawFinDecal(ctx); }
    drawPart(ctx, M, 'fus', 1);
    if (big) drawFusDecals(ctx, M, ss.size);
    if (!finFirst) { drawPart(ctx, M, 'fin', 1); if (big) drawFinDecal(ctx); }
    drawPart(ctx, M, 'hst' + near, 1);
    if (above) {
      if (big) drawGear(ctx, near);
      drawPart(ctx, M, 'eng' + near, 1); if (big) drawIntake(ctx, near === 'R' ? 1 : -1); drawPart(ctx, M, 'wing' + near, 1);
    } else {
      drawPart(ctx, M, 'wing' + near, 1); drawPart(ctx, M, 'eng' + near, 1); if (big) drawIntake(ctx, near === 'R' ? 1 : -1);
      if (big) drawGear(ctx, near);
    }
    ctx.globalAlpha = 1;
    drawLamps(ctx, t, W);
  }
})(window);
