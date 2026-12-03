/* ジェットコースター — 線路の形（メートル単位の 3D）
   上から見ると、手前の直線と奥の直線を半円でつないだ「競技場の形」。
   高さは「坂の角度」をつないで作る（直線とまるい曲がり）。ループは手前の直線の途中に差しこむ。
   0.5m ごとの点にして、進む向き T・上 U・横 S（バンク＝傾き込み）を持つ。 */
(function (g) {
  'use strict';
  var JC = g.JC, U = JC.U, D2R = U.D2R;
  var TR = JC.track = {};
  var DS = TR.DS = 0.5;
  var GROUND = 0;

  /* ---------- 高さの道のり（u：水平の距離、y：高さ） ---------- */
  function Prof(y0) {
    this.u = 0; this.y = y0; this.a = 0; this.pts = [[0, y0]]; this.marks = {};
  }
  Prof.prototype.step = function (len, a0, a1) {
    var n = Math.max(1, Math.ceil(len / 0.1)), d = len / n;
    for (var i = 0; i < n; i++) {
      var am = a0 + (a1 - a0) * (i + 0.5) / n;
      this.u += d * Math.cos(am); this.y += d * Math.sin(am);
      this.pts.push([this.u, this.y]);
    }
    this.a = a1; return this;
  };
  Prof.prototype.line = function (len) { return this.step(len, this.a, this.a); };
  Prof.prototype.arc = function (deg, r) { var a1 = deg * D2R; return this.step(Math.abs(a1 - this.a) * r, this.a, a1); };
  Prof.prototype.toY = function (y) { return this.line((y - this.y) / Math.sin(this.a)); };
  Prof.prototype.toU = function (u) { return this.line((u - this.u) / Math.cos(this.a)); };
  Prof.prototype.mark = function (name) { this.marks[name] = this.pts.length - 1; return this; };
  /* 角度 a0→a1 のまるい曲がりで下がる/上がる高さ */
  function dyArc(aFrom, aTo, r) {
    /* 正確に：∫ sin(a) ds, ds = r da */
    var a0 = aFrom * D2R, a1 = aTo * D2R;
    return r * (Math.cos(a0) - Math.cos(a1)) * (a1 > a0 ? 1 : -1);
  }

  /* ---------- ループ（クロソイドに近い：入口はゆるく、てっぺんは小さな半径） ---------- */
  function loopShape(S, r0, p, sx) {
    var k0 = 1 / r0, k1 = (Math.PI / (S / 2) - k0) * (p + 1) + k0;
    var n = Math.round(S / 0.1), ds = S / n, x = 0, y = 0, th = 0, pts = [];
    for (var i = 0; i < n; i++) {
      var s = (i + 0.5) * ds, t = s < S / 2 ? 2 * s / S : 2 * (S - s) / S;
      var k = k0 + (k1 - k0) * Math.pow(t, p);
      x += Math.cos(th + k * ds / 2) * ds; y += Math.sin(th + k * ds / 2) * ds; th += k * ds;
      pts.push([x, y, (i + 1) / n]);
    }
    var dx = x;
    for (i = 0; i < pts.length; i++) pts[i][0] = (pts[i][0] - dx * pts[i][2]) * sx;
    return pts;
  }

  TR.build = function () {
    var Y0 = 1.2, CREST = 43;
    /* 手前の直線（z=0、右へ進む）：ブレーキ → 駅 → 右の半円（奥へ）
       奥の直線（左へ進む）：巻き上げ → 頂上 → 落下 → ループ → 左の半円（のぼりながら手前へ）→ 手前の直線：小さな丘 → ブレーキ */
    var R = 19, XB = -30;
    var P = new Prof(Y0);
    P.mark('brakeStart').line(21).mark('brakeStop').line(2).mark('stationStart').line(22).mark('stationStop').line(2).mark('stationEnd')
      .line(8).mark('turnR');
    var uTurnR = P.u, X1 = XB + uTurnR;
    /* 右の半円は地面の近く。回りきったら、すぐ巻き上げ */
    P.line(Math.PI * R + 3).mark('liftStart')
      .arc(40, 16).toY(CREST - dyArc(40, 0, 20)).arc(0, 20).mark('crest').line(2.5).mark('liftEnd')
      .arc(-60, 18).toY(Y0 - dyArc(-60, 0, 28)).mark('dropBottom0').arc(0, 28).mark('dropBottom').line(6).mark('loop').line(24).mark('loopEnd');
    var X0 = X1 - (P.u - uTurnR - Math.PI * R) - 3;
    var Uf = X1 - X0, Utot = 2 * Uf + 2 * Math.PI * R, uTurnL = uTurnR + Math.PI * R + Uf;
    /* 左の半円：のぼりながら深く傾いて回る */
    P.toU(uTurnL).mark('turnL')
      .arc(20, 30).toY(9.5 - dyArc(20, 0, 30)).arc(0, 30).mark('turnTop').line(1)
      .arc(-24, 30).toY(Y0 + 0.4 - dyArc(-24, 0, 32)).arc(0, 32).mark('valley1');
    /* 手前の直線：ふわっと浮く丘をひとつ */
    P.line(2).arc(24, 26).toY(9.5 - dyArc(24, 0, 30)).arc(0, 30).mark('hop').arc(-24, 30).toY(Y0 - dyArc(-24, 0, 26)).arc(0, 26).mark('hopEnd');
    if (P.u > Utot - 22) throw new Error('track too long ' + P.u + ' / ' + Utot);
    P.toU(Utot - 22).mark('brakeIn').toU(Utot);
    TR.profileEnd = { u: P.u, y: P.y, Utot: Utot };

    /* 水平の道すじ（u → x,z,向き）：u=0 はブレーキの始まり */
    var pB = XB - X0;
    function stadium(p) {
      p = ((p % Utot) + Utot) % Utot;
      if (p <= Uf) return [X0 + p, 0, 1, 0];
      p -= Uf;
      if (p <= Math.PI * R) { var f = p / R; return [X1 + R * Math.sin(f), R - R * Math.cos(f), Math.cos(f), Math.sin(f)]; }
      p -= Math.PI * R;
      if (p <= Uf) return [X1 - p, 2 * R, -1, 0];
      p -= Uf;
      var f2 = Math.min(Math.PI, p / R);
      return [X0 - R * Math.sin(f2), R + R * Math.cos(f2), -Math.cos(f2), -Math.sin(f2)];
    }
    function path(u) { return stadium(u + pB); }

    /* ループの横ずれ（入口と出口がぶつからないように、少し横へずれながら回る） */
    var W = 3.4, uL = P.pts[P.marks.loop][0];
    function zoff(u) {
      if (u <= uL) return -0.5 * W * U.sstep(uL - 26, uL, u);
      return 0.5 * W * (1 - U.sstep(uL, uL + 24, u));
    }

    /* 3D の点の列をつくる */
    var raw = [], marksS = {}, iLoop = P.marks.loop, loopRange = null;
    var markAt = {}; for (var k in P.marks) markAt[P.marks[k]] = (markAt[P.marks[k]] || []).concat([k]);
    for (var i = 0; i < P.pts.length; i++) {
      var pu = P.pts[i][0], py = P.pts[i][1], pp = path(pu), zo = zoff(pu);
      /* 道すじの横向き n = (-hz, hx) */
      raw.push([pp[0] - pp[3] * zo, py, pp[1] + pp[2] * zo]);
      if (markAt[i]) markAt[i].forEach(function (nm) { marksS[nm] = raw.length - 1; });
      if (i === iLoop) {
        var L = loopShape(86, 25, 1.5, 0.8), e = raw[raw.length - 1], st = raw.length, hx = pp[2], hz = pp[3];
        for (var j = 0; j < L.length; j++) {
          var th = L[j][2] * U.TAU, lat = W * (th - Math.sin(th)) / U.TAU;
          raw.push([e[0] + hx * L[j][0] - hz * lat, e[1] + L[j][1], e[2] + hz * L[j][0] + hx * lat]);
        }
        loopRange = [st, raw.length - 1];
      }
    }

    /* 弧長で 0.5m ごとに並べなおす */
    var acc = [0];
    for (i = 1; i < raw.length; i++) acc.push(acc[i - 1] + U.len(U.sub(raw[i], raw[i - 1])));
    var total = acc[acc.length - 1], N = Math.floor(total / DS);
    TR.L = N * DS;
    var scale = total / TR.L; /* 最後の点が最初の点にぴったり戻るように少しのばす */
    var P3 = TR.P = new Float32Array(N * 3), j0 = 0;
    for (i = 0; i < N; i++) {
      var s = i * DS * scale;
      while (j0 < acc.length - 2 && acc[j0 + 1] < s) j0++;
      var t = (s - acc[j0]) / Math.max(1e-6, acc[j0 + 1] - acc[j0]);
      P3[i * 3] = U.lerp(raw[j0][0], raw[j0 + 1][0], t);
      P3[i * 3 + 1] = U.lerp(raw[j0][1], raw[j0 + 1][1], t);
      P3[i * 3 + 2] = U.lerp(raw[j0][2], raw[j0 + 1][2], t);
    }
    TR.N = N;
    TR.mark = {};
    for (k in marksS) TR.mark[k] = acc[marksS[k]] / scale;
    TR.mark.loopIn = acc[loopRange[0]] / scale; TR.mark.loopOut = acc[loopRange[1]] / scale;
    TR.mark.loopTop = (TR.mark.loopIn + TR.mark.loopOut) / 2;
    TR.X0 = X0; TR.X1 = X1; TR.XB = XB; TR.R = R; TR.Uf = Uf; TR.crestY = CREST;
    TR.stationX = [XB + 23, XB + 47];

    frames();
    supports();
    return TR;
  };

  /* ---------- 向き（T, U, S）とバンク ---------- */
  function frames() {
    var N = TR.N, P = TR.P, i;
    var T = TR.T = new Float32Array(N * 3), Up = TR.U = new Float32Array(N * 3), S = TR.S = new Float32Array(N * 3);
    function pt(i) { i = (i + N) % N; return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; }
    for (i = 0; i < N; i++) {
      var t = U.norm(U.sub(pt(i + 1), pt(i - 1)));
      T[i * 3] = t[0]; T[i * 3 + 1] = t[1]; T[i * 3 + 2] = t[2];
    }
    function tv(i) { i = (i + N) % N; return [T[i * 3], T[i * 3 + 1], T[i * 3 + 2]]; }
    var li = Math.round(TR.mark.loopIn / TR.DS) - 4, lo = Math.round(TR.mark.loopOut / TR.DS) + 4;
    /* ループの外は「空の上」を基準に、ループの中は前の向きを運ぶ（平行移動） */
    var up = [0, 1, 0], ups = [];
    for (i = 0; i < N; i++) {
      var tt = tv(i);
      if (i >= li && i <= lo) {
        up = U.norm(U.sub(up, U.scl(tt, U.dot(up, tt))));
      } else {
        up = U.norm(U.sub([0, 1, 0], U.scl(tt, tt[1])));
      }
      ups.push(up);
    }
    /* ループの出口で「空の上」とのねじれを、ループ全体に少しずつ配る */
    var tEnd = tv(lo), uw = U.norm(U.sub([0, 1, 0], U.scl(tEnd, tEnd[1]))), uc = ups[lo];
    var side = U.cross(tEnd, uw), twist = Math.atan2(U.dot(uc, side), U.dot(uc, uw));
    for (i = li; i <= lo; i++) {
      var f = (i - li) / (lo - li), a = -twist * f, tt2 = tv(i), u0 = ups[i], s0 = U.cross(tt2, u0);
      ups[i] = U.norm(U.add(U.scl(u0, Math.cos(a)), U.scl(s0, Math.sin(a))));
    }
    /* 速さの見積もり（頂上から転がした点の速さ）→ バンクの角度に使う */
    var vs = simSpeed(tv);
    TR.vEst = vs;
    /* バンク：水平に曲がるところは、速さに合わせて内側へ傾ける */
    var bank = new Float32Array(N);
    for (i = 0; i < N; i++) {
      if (i >= li - 10 && i <= lo + 10) { bank[i] = 0; continue; }
      var ta = tv(i - 2), tb = tv(i + 2), dT = U.scl(U.sub(tb, ta), 1 / (4 * TR.DS));
      var sd = U.cross(tv(i), ups[i]);
      var kh = U.dot(dT, sd);
      var v2 = Math.max(9, vs[i] * vs[i]);
      var flat = 1 - U.sstep(0.35, 0.7, Math.abs(tv(i)[1]));
      bank[i] = U.clamp(Math.atan(v2 * kh / 9.81), -1.2, 1.2) * flat;
    }
    /* なめらかに（前後 8m の平均を2回） */
    for (var pass = 0; pass < 2; pass++) {
      var b2 = new Float32Array(N), w = 16;
      for (i = 0; i < N; i++) { var sm = 0; for (var k = -w; k <= w; k++) sm += bank[(i + k + N) % N]; b2[i] = sm / (2 * w + 1); }
      bank = b2;
    }
    TR.bank = bank;
    for (i = 0; i < N; i++) {
      var t3 = tv(i), u3 = ups[i], s3 = U.cross(t3, u3), b = bank[i];
      var u4 = U.norm(U.add(U.scl(u3, Math.cos(b)), U.scl(s3, Math.sin(b)))), s4 = U.cross(t3, u4);
      Up[i * 3] = u4[0]; Up[i * 3 + 1] = u4[1]; Up[i * 3 + 2] = u4[2];
      S[i * 3] = s4[0]; S[i * 3 + 1] = s4[1]; S[i * 3 + 2] = s4[2];
    }
  }

  /* 頂上から点を転がして、だいたいの速さを求める（列車の動きと同じ抵抗） */
  function simSpeed(tv) {
    var N = TR.N, cfg = JC.trainCfg || { mu: 0.16, drag: 0.0009, chain: 3.3 }, out = new Float32Array(N);
    var s = TR.mark.crest, v = cfg.chain, dt = 0.01, end = TR.L - 8;
    for (var i = 0; i < N; i++) out[i] = 2;
    while (s < end) {
      var i0 = Math.floor(s / TR.DS) % N;
      v += (-9.81 * tv(i0)[1] - cfg.mu - cfg.drag * v * v) * dt;
      if (v < 0.5) v = 0.5;
      s += v * dt;
      out[Math.floor(s / TR.DS) % N] = v;
    }
    for (i = 1; i < N; i++) if (out[i] === 2 && out[i - 1] > 2) out[i] = out[i - 1];
    return out;
  }

  /* ---------- s（道のり）での位置と向き ---------- */
  TR.wrap = function (s) { var L = TR.L; s %= L; return s < 0 ? s + L : s; };
  /* a から b まで前へ進む距離 */
  TR.ahead = function (a, b) { return TR.wrap(b - a); };
  TR.at = function (s, o) {
    s = TR.wrap(s);
    var f = s / TR.DS, i = Math.floor(f), t = f - i, j = (i + 1) % TR.N, P = TR.P, T = TR.T, Up = TR.U, S = TR.S;
    i = i % TR.N;
    o = o || { p: [0, 0, 0], t: [0, 0, 0], u: [0, 0, 0], s: [0, 0, 0] };
    for (var k = 0; k < 3; k++) {
      o.p[k] = P[i * 3 + k] + (P[j * 3 + k] - P[i * 3 + k]) * t;
      o.t[k] = T[i * 3 + k] + (T[j * 3 + k] - T[i * 3 + k]) * t;
      o.u[k] = Up[i * 3 + k] + (Up[j * 3 + k] - Up[i * 3 + k]) * t;
    }
    o.t = U.norm(o.t); o.u = U.norm(o.u); o.s = U.cross(o.t, o.u);
    return o;
  };
  TR.slope = function (s) { var i = Math.floor(TR.wrap(s) / TR.DS) % TR.N; return TR.T[i * 3 + 1]; };

  /* 区間の判定 */
  TR.inRange = function (s, a, b) { return TR.ahead(a, s) <= TR.ahead(a, b); };

  /* ---------- 支柱 ---------- */
  function supports() {
    var N = TR.N, P = TR.P, Up = TR.U, S = TR.S, list = TR.sup = [], i, M = TR.mark;
    var liftA = M.liftStart - 6, liftB = M.crest + 1;
    var loopA = M.loopIn - 6, loopB = M.loopOut + 6;
    var stA = M.brakeStart - 2, stB = M.stationEnd + 1;
    function add(top, bot, r, kind, s) { list.push({ top: top, bot: bot, r: r, kind: kind, s: s }); }
    var lastS = -99;
    for (i = 0; i < N; i++) {
      var s = i * TR.DS;
      if (TR.inRange(s, stA, stB)) continue;
      if (s > loopA && s < loopB) continue;
      var inLift = s >= liftA && s <= liftB;
      var gap = inLift ? 9.5 : 8;
      if (s - lastS < gap) continue;
      var p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], up = [Up[i * 3], Up[i * 3 + 1], Up[i * 3 + 2]], sd = [S[i * 3], S[i * 3 + 1], S[i * 3 + 2]];
      if (up[1] < 0.3) continue;
      var spine = U.comb(p, -0.95, up, 0, sd, 0, up);
      if (spine[1] < 1.2) continue;
      lastS = s;
      var h = spine[1], r = 0.24 + 0.004 * h;
      if (inLift) {
        /* 巻き上げ坂：2本の柱を横にならべ、すじかいでつなぐ */
        var hs = U.norm([sd[0], 0, sd[2]]), wv = 1.3 + 0.02 * h;
        var a = [spine[0] + hs[0] * wv, spine[1] - 0.2, spine[2] + hs[2] * wv], b = [spine[0] - hs[0] * wv, spine[1] - 0.2, spine[2] - hs[2] * wv];
        var aB = [a[0] + hs[0] * 0.035 * h, 0, a[2] + hs[2] * 0.035 * h], bB = [b[0] - hs[0] * 0.035 * h, 0, b[2] - hs[2] * 0.035 * h];
        add(a, aB, r * 0.7, 'lift', s); add(b, bB, r * 0.7, 'lift', s);
        list[list.length - 1].pair = list[list.length - 2];
        list[list.length - 1].cross = [spine, a, b];
      } else {
        add(spine, [spine[0], 0, spine[2]], r, 'col', s);
      }
    }
    /* ループの横の支え：外側から地面へ */
    [0.26, 0.74].forEach(function (f) {
      var s = M.loopIn + (M.loopOut - M.loopIn) * f, o = TR.at(s);
      var outer = U.comb(o.p, -1.0, o.u, 0, o.s, 0, o.u);
      add(outer, [outer[0], 0, outer[2]], 0.42, 'col', s);
    });
    /* ループの入口・出口のすぐ下 */
    [M.loopIn + 2, M.loopOut - 2].forEach(function (s) {
      var o = TR.at(s), sp = U.comb(o.p, -0.95, o.u, 0, o.s, 0, o.u);
      if (sp[1] > 0.6) add(sp, [sp[0], 0, sp[2]], 0.34, 'col', s);
    });
  }
})(window);
