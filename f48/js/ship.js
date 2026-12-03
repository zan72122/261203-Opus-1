/* 閘門 — 大きな船（コンテナを積んだ貨物船）
   船の座標：u = 船尾(0) → 船首(L)、v = 横（+ が左舷＝向こうがわ）、w = 水面からの高さ。
   水面より下は描かない（水が濁っていて見えない）。 */
(function (g) {
  'use strict';
  var LK = g.LK, U = LK.U, R = LK.r3d, cam = LK.cam, D = LK.D;
  var S = LK.ship = { x: -110, y: 0, z: 12.6, L: 90, B: 15, v: 0, bob: 0, roll: 0, pitch: 0, yaw: 0, wl: 0, seed: 1, dir: 1, flags: 0 };
  /* S.x は船の「いちばん下流がわのはし」（dir=1 なら船尾、dir=-1 なら船首）。
     dir = 1：上流（+x）へ向かう。dir = -1：下流（-x）へ向かう（船をくるりと回して描く）。 */
  S.x0 = function () { return S.x; };
  S.x1 = function () { return S.x + S.L; };
  S.cx = function () { return S.x + S.L * 0.5; };
  S.bowX = function () { return S.dir > 0 ? S.x + S.L : S.x; };
  S.sternX = function () { return S.dir > 0 ? S.x : S.x + S.L; };
  S.setBow = function (bx) { S.x = S.dir > 0 ? bx - S.L : bx; };
  /* 船の座標 (u, v, w) → 世界（ゆれ・かたむき・向きも入れる） */
  S.wpos = function (u, v, w, out) {
    var d = S.dir, du = u - S.L * 0.5;
    out = out || [0, 0, 0];
    out[0] = S.x + S.L * 0.5 + d * (du - v * S.yaw);
    out[1] = S.y + S.bob + w + v * S.roll + du * S.pitch;
    out[2] = S.z + d * (v + du * S.yaw);
    return out;
  };

  /* 船体の断面（u, 水線の半幅, 甲板の半幅, 甲板の u, 甲板の高さ） */
  var ST = [
    [0.6, 5.4, 6.9, -0.6, 5.6],
    [3, 6.7, 7.4, 2.6, 5.3],
    [8, 7.35, 7.5, 8, 5.05],
    [14, 7.5, 7.5, 14, 4.9],
    [30, 7.5, 7.5, 30, 4.8],
    [46, 7.5, 7.5, 46, 4.8],
    [58, 7.5, 7.5, 58, 4.85],
    [64, 7.3, 7.5, 64, 5.0],
    [70, 6.5, 7.3, 70, 5.4],
    [75, 5.2, 6.7, 75.3, 6.4],
    [79.5, 3.6, 5.6, 80, 7.6],
    [83.5, 2.0, 4.1, 84.4, 8.2],
    [86.5, 0.7, 2.4, 87.6, 8.5],
    [88, 0.0, 0.0, 90, 8.6]
  ];
  var HULLS = ['#203f6c', '#7d2a26', '#22282e', '#2c5a3b', '#1d5a74'];
  var FUNNEL = [['#e8e2d4', '#c8402c'], ['#2c3e66', '#e8b83a'], ['#c8402c', '#f2f0ea'], ['#e8e2d4', '#2f7a4a'], ['#f0c02c', '#22282e']];
  var BOX = ['#b5402f', '#2f62a8', '#3f8a4c', '#e08a2a', '#d9b83a', '#8f969c', '#e6e2d8', '#2c8c8f', '#a0522d', '#5a7fb8'];

  var col = {};
  var cargo = S.cargo = [];  /* {u0,u1,v0,v1,n, cols:[]} */

  /* 船ごとに色と荷物を変える */
  S.build = function (seed) {
    S.seed = seed;
    var r = U.rng(seed * 7919 + 13);
    var hi = Math.floor(r() * HULLS.length), fi = Math.floor(r() * FUNNEL.length);
    if (seed === 1) { hi = 0; fi = 0; }
    col.hull = U.hex(HULLS[hi]); col.boot = U.hex('#a8322a'); col.stripe = U.hex('#eeeae0');
    col.deck = U.hex('#6d7a5e'); col.hatch = U.hex('#556270');
    col.white = U.hex('#f1efe8'); col.white2 = U.hex('#e2dfd6');
    col.f1 = U.hex(FUNNEL[fi][0]); col.f2 = U.hex(FUNNEL[fi][1]); col.black = U.hex('#25272a');
    col.glass = U.hex('#2c3a48'); col.boat = U.hex('#f07a1e');
    cargo.length = 0;
    var bays = [[21.5, 33.7], [34.5, 46.7], [47.5, 59.7], [60.5, 72.2]];
    for (var b = 0; b < bays.length; b++) {
      for (var row = 0; row < 5; row++) {
        var v0 = -6.1 + row * 2.44;
        var n = 2 + (r() < 0.55 ? 1 : 0) - (b === 3 && (row === 0 || row === 4) ? 1 : 0);
        if (r() < 0.07) n = Math.max(1, n - 1);
        var cs = [];
        for (var k = 0; k < n; k++) cs.push(U.hex(BOX[Math.floor(r() * BOX.length)]));
        cargo.push({ u0: bays[b][0], u1: bays[b][1], v0: v0, v1: v0 + 2.38, n: n, cols: cs, w0: 0, row: row });
      }
    }
    S.flags = 0; S.missing = 0;
  };

  /* 荷の一番上のコンテナを1つ落とす（side = 1 で向こうがわ、-1 で手前がわの列から）。落ちたコンテナの情報を返す */
  S.dropTop = function (side) {
    var best = -1, bn = 0;
    for (var i = 0; i < cargo.length; i++) {
      var c = cargo[i];
      var edge = side * S.dir > 0 ? c.row === 4 : c.row === 0;
      if (!edge || c.n < 1) continue;
      if (c.n > bn) { bn = c.n; best = i; }
    }
    if (best < 0) for (i = 0; i < cargo.length; i++) if (cargo[i].n > bn && (cargo[i].row === 1 || cargo[i].row === 3)) { bn = cargo[i].n; best = i; }
    if (best < 0) return null;
    var cc = cargo[best], k = cc.n - 1;
    cc.n--;
    S.missing++;
    var p = S.wpos((cc.u0 + cc.u1) / 2, (cc.v0 + cc.v1) / 2, 5 + k * 2.6 + 1.3);
    return { i: best, col: cc.cols[k], x: p[0], y: p[1], z: p[2] };
  };
  /* 落ちたコンテナを元の場所へもどす */
  S.restack = function (i, c) {
    var cc = cargo[i];
    if (!cc) return;
    cc.cols[cc.n] = c; cc.n++;
    S.missing = Math.max(0, S.missing - 1);
  };
  /* もどす先（世界の座標） */
  S.slotPos = function (i) {
    var cc = cargo[i];
    return S.wpos((cc.u0 + cc.u1) / 2, (cc.v0 + cc.v1) / 2, 5 + cc.n * 2.6 + 1.3);
  };

  /* 船の座標 → 世界 */
  var buf = new Float64Array(96), pw = [0, 0, 0];
  function put(i, u, v, w) {
    S.wpos(u, v, w, pw);
    buf[i * 3] = pw[0]; buf[i * 3 + 1] = pw[1]; buf[i * 3 + 2] = pw[2];
  }
  function nrm(n) {
    /* buf の多角形の法線（最初の3点から） */
    var ax = buf[3] - buf[0], ay = buf[4] - buf[1], az = buf[5] - buf[2];
    var bx = buf[(n - 1) * 3] - buf[0], by = buf[(n - 1) * 3 + 1] - buf[1], bz = buf[(n - 1) * 3 + 2] - buf[2];
    var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    tn[0] = nx / l; tn[1] = ny / l; tn[2] = nz / l;
    return tn;
  }
  var tn = [0, 0, 0];

  /* 断面 i の、高さ w での点（舷 s = ±1） */
  function hp(i, s, w) {
    var st = ST[i], h = st[4], f = (w + 1.2) / (h + 1.2);
    return [U.lerp(st[0], st[3], f), s * U.lerp(st[1], st[2], f), w];
  }

  function drawPoly(ctx, n, c, outward, clip) {
    var N = nrm(n);
    var nx = N[0], ny = N[1], nz = N[2];
    if (outward) {
      var dx = buf[0] - outward[0], dy = buf[1] - outward[1], dz = buf[2] - outward[2];
      if (nx * dx + ny * dy + nz * dz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    }
    if (!R.facing(nx, ny, nz, buf[0], buf[1], buf[2])) return false;
    R.fillS(ctx, buf, n, R.shade(c, R.lit(nx, ny, nz)), clip);
    return true;
  }

  /* ---------- 船体 ---------- */
  var BANDS = [[-1.2, 0.9], [0.9, -0.55], [-0.55, 0]];  /* 赤い喫水帯・船体・白い線（負の値は甲板からの距離） */
  function drawHull(ctx) {
    var clip = S.wl, i, s, k, ctr = [S.cx(), S.y + 2, S.z];
    var bandCol = [col.boot, col.hull, col.stripe];
    /* 舷側 */
    for (s = -1; s <= 1; s += 2) {
      for (i = 0; i < ST.length - 1; i++) {
        for (k = 0; k < 3; k++) {
          var a0 = BANDS[k][0], a1 = BANDS[k][1];
          var w0i = a0 < 0 && k > 0 ? ST[i][4] + a0 : a0, w1i = a1 <= 0 && k > 0 ? ST[i][4] + a1 : a1;
          var w0j = a0 < 0 && k > 0 ? ST[i + 1][4] + a0 : a0, w1j = a1 <= 0 && k > 0 ? ST[i + 1][4] + a1 : a1;
          var p0 = hp(i, s, w0i), p1 = hp(i + 1, s, w0j), p2 = hp(i + 1, s, w1j), p3 = hp(i, s, w1i);
          put(0, p0[0], p0[1], p0[2]); put(1, p1[0], p1[1], p1[2]); put(2, p2[0], p2[1], p2[2]); put(3, p3[0], p3[1], p3[2]);
          drawPoly(ctx, 4, bandCol[k], ctr, clip);
        }
      }
    }
    /* 船尾（トランサム） */
    for (k = 0; k < 3; k++) {
      var h0 = ST[0][4], b0 = BANDS[k][0], b1 = BANDS[k][1];
      var wa = b0 < 0 && k > 0 ? h0 + b0 : b0, wb = b1 <= 0 && k > 0 ? h0 + b1 : b1;
      var q0 = hp(0, -1, wa), q1 = hp(0, 1, wa), q2 = hp(0, 1, wb), q3 = hp(0, -1, wb);
      put(0, q0[0], q0[1], q0[2]); put(1, q1[0], q1[1], q1[2]); put(2, q2[0], q2[1], q2[2]); put(3, q3[0], q3[1], q3[2]);
      drawPoly(ctx, 4, bandCol[k], ctr, clip);
    }
    /* 甲板 */
    for (i = 0; i < ST.length - 1; i++) {
      var A = ST[i], B = ST[i + 1];
      put(0, A[3], -A[2], A[4]); put(1, B[3], -B[2], B[4]); put(2, B[3], B[2], B[4]); put(3, A[3], A[2], A[4]);
      var dk = i >= 9 ? U.mix3(col.deck, [0.55, 0.56, 0.5], 0.4) : col.deck;
      drawPoly(ctx, 4, dk, [S.cx(), S.y - 20, S.z], clip);
    }
    /* 錨（いかり）と錨鎖の穴 */
    ctx.beginPath();
    var ok = false;
    for (s = -1; s <= 1; s += 2) {
      var p = hp(11, s, 6.0), q = hp(10, s, 5.6);
      put(0, p[0] - 0.9, p[1] + s * 0.05, 6.6); put(1, p[0] + 0.5, p[1] + s * 0.05, 6.9);
      put(2, q[0] + 2.2, q[1] * 0.98 + s * 0.06, 4.9); put(3, q[0] + 1.0, q[1] * 0.98 + s * 0.06, 4.7);
      nrm(4);
      if (R.facing(0, 0, s * S.dir, buf[0], buf[1], buf[2])) ok = R.path(ctx, buf, 4) || ok;
    }
    if (ok) { ctx.fillStyle = 'rgba(20,22,26,0.85)'; ctx.fill(); }
  }

  /* ---------- 箱（上部構造・ハッチ・コンテナ） ---------- */
  var BF = [
    /* 面：4つの角（0..7 のうち）、法線 */
    [[0, 2, 6, 4], -1, 0, 0], [[1, 5, 7, 3], 1, 0, 0], [[0, 1, 5, 4], 0, 0, -1],
    [[2, 3, 7, 6], 0, 0, 1], [[4, 5, 7, 6], 0, 1, 0]
  ];
  function corner(c, u0, u1, v0, v1, w0, w1) {
    return [(c & 1) ? u1 : u0, (c & 2) ? v1 : v0, (c & 4) ? w1 : w0];
  }
  /* 箱を描く。onFace(ctx, face番号, 箱) で窓などを描きこむ */
  function box(ctx, u0, u1, v0, v1, w0, w1, c, onFace, cols) {
    for (var f = 0; f < 5; f++) {
      var F = BF[f];
      var p = corner(F[0][0], u0, u1, v0, v1, w0, w1);
      put(0, p[0], p[1], p[2]);
      var d = S.dir;
      if (!R.facing(d * F[1], F[2], d * F[3], buf[0], buf[1], buf[2])) continue;
      for (var k = 0; k < 4; k++) { var q = corner(F[0][k], u0, u1, v0, v1, w0, w1); put(k, q[0], q[1], q[2]); }
      R.fillS(ctx, buf, 4, R.shade(cols ? cols[f] || c : c, R.lit(d * F[1], F[2], d * F[3])), S.wl);
      if (onFace) onFace(ctx, f, u0, u1, v0, v1, w0, w1);
    }
  }

  /* 窓（暗いガラスに空がうつる） */
  var winPath = [];
  function windows(ctx, f, u0, u1, v0, v1, w0, w1, gap, ww, wh) {
    var mid = (w0 + w1) * 0.5 + 0.1, a, n, i, c;
    if (f === 2 || f === 3) {
      var vv = f === 2 ? v0 - 0.03 : v1 + 0.03;
      n = Math.floor((u1 - u0 - 1) / gap);
      for (i = 0; i < n; i++) {
        c = u0 + (u1 - u0) * (i + 0.5) / n;
        put(0, c - ww / 2, vv, mid - wh / 2); put(1, c + ww / 2, vv, mid - wh / 2); put(2, c + ww / 2, vv, mid + wh / 2); put(3, c - ww / 2, vv, mid + wh / 2);
        R.path(ctx, buf, 4);
      }
    } else if (f === 0 || f === 1) {
      var uu = f === 0 ? u0 - 0.03 : u1 + 0.03;
      n = Math.floor((v1 - v0 - 1) / gap);
      for (i = 0; i < n; i++) {
        c = v0 + (v1 - v0) * (i + 0.5) / n;
        put(0, uu, c - ww / 2, mid - wh / 2); put(1, uu, c + ww / 2, mid - wh / 2); put(2, uu, c + ww / 2, mid + wh / 2); put(3, uu, c - ww / 2, mid + wh / 2);
        R.path(ctx, buf, 4);
      }
    }
  }
  function winFace(ctx, f, u0, u1, v0, v1, w0, w1) {
    if (f === 4 || R.lo) return;
    ctx.beginPath(); windows(ctx, f, u0, u1, v0, v1, w0, w1, 2.1, 0.9, 0.75);
    ctx.fillStyle = U.css(col.glass); ctx.fill();
  }
  function bridgeFace(ctx, f, u0, u1, v0, v1, w0, w1) {
    if (f === 4 || R.lo) return;
    ctx.beginPath(); windows(ctx, f, u0, u1, v0, v1, w0, w1, 1.25, 1.05, 1.35);
    ctx.fillStyle = U.css(col.glass); ctx.fill();
  }

  /* コンテナの縦のひだ（細い線） */
  function ribs(ctx, f, u0, u1, v0, v1, w0, w1) {
    var i, n;
    if (f === 2) { n = 14; for (i = 1; i < n; i++) { var u = u0 + (u1 - u0) * i / n; put(0, u, v0 - 0.02, w0 + 0.15); put(1, u, v0 - 0.02, w1 - 0.15); seg(ctx); } }
    else if (f === 0 || f === 1) { var uu = f ? u1 + 0.02 : u0 - 0.02; n = 4; for (i = 1; i < n; i++) { var v = v0 + (v1 - v0) * i / n; put(0, uu, v, w0 + 0.15); put(1, uu, v, w1 - 0.15); seg(ctx); } }
  }
  function seg(ctx) { R.line(ctx, buf[0], buf[1], buf[2], buf[3], buf[4], buf[5]); }

  /* ---------- 全体 ---------- */
  var parts = [];
  S.draw = function (ctx) {
    drawHull(ctx);
    /* 甲板の上のもの：奥のものから順に */
    parts.length = 0;
    var i, c;
    for (i = 0; i < cargo.length; i++) {
      c = cargo[i];
      S.wpos((c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2, 7, pw);
      parts.push({ d: R.depth(pw[0], pw[1], pw[2]), c: c });
    }
    S.wpos(10, 0, 10, pw);
    parts.push({ d: R.depth(pw[0], pw[1], pw[2]), sup: true });
    parts.sort(function (a, b) { return b.d - a.d; });
    for (i = 0; i < parts.length; i++) {
      if (parts[i].sup) drawSuper(ctx);
      else drawStack(ctx, parts[i].c);
    }
    if (S.flags > 0.01 && !R.lo) drawFlags(ctx);
  };

  /* 満艦飾（大成功のとき）：船首のマスト → 船橋のマスト → 船尾に、色とりどりの小旗 */
  var FLAGC = ['#e8433a', '#f2c21b', '#2f8fe0', '#3fb35a', '#f07a1e', '#ffffff', '#b44fd0'];
  var fa = [0, 0, 0], fb = [0, 0, 0];
  function drawFlags(ctx) {
    var k = S.flags, lines = [[84, 0, 8.5 + 6.5 * k, 11.5, 0, 17 + 5.5 * k], [11.5, 0, 17 + 5.5 * k, 0.5, 0, 6.5]];
    var n = 0;
    ctx.lineWidth = Math.max(0.6, cam.f / 2000);
    for (var L = 0; L < 2; L++) {
      var a = lines[L], cnt = L ? 7 : 24;
      ctx.beginPath();
      S.wpos(a[0], a[1], a[2], fa); S.wpos(a[3], a[4], a[5], fb);
      R.line(ctx, fa[0], fa[1], fa[2], fb[0], fb[1], fb[2]);
      ctx.strokeStyle = 'rgba(60,60,60,0.7)'; ctx.stroke();
      for (var i = 1; i < cnt; i++) {
        var t = i / cnt, sag = Math.sin(Math.PI * t) * 1.4;
        var u = U.lerp(a[0], a[3], t), w = U.lerp(a[2], a[5], t) - sag;
        var flap = 0.25 * Math.sin(S.t * 6 + i);
        put(0, u - 0.55, 0, w); put(1, u + 0.55, 0, w); put(2, u + flap, 0.15, w - 1.2 * k);
        R.fill(ctx, buf, 3, FLAGC[(n++) % FLAGC.length]);
      }
    }
  }

  function drawStack(ctx, c) {
    var w = 5.0;
    /* ハッチの台 */
    box(ctx, c.u0 - 0.3, c.u1 + 0.3, c.v0 - 0.06, c.v1 + 0.06, 4.2, w, col.hatch);
    ctx.beginPath();
    for (var k = 0; k < c.n; k++) {
      var w0 = w + k * 2.6;
      box(ctx, c.u0, c.u1, c.v0, c.v1, w0, w0 + 2.56, c.cols[k], null);
    }
    /* ひだ */
    if (R.lo) return;
    ctx.beginPath();
    for (k = 0; k < c.n; k++) {
      var a = w + k * 2.6;
      for (var f = 0; f < 4; f++) {
        var F = BF[f], p = corner(F[0][0], c.u0, c.u1, c.v0, c.v1, a, a + 2.56);
        put(0, p[0], p[1], p[2]);
        if (R.facing(S.dir * F[1], F[2], S.dir * F[3], buf[0], buf[1], buf[2])) ribs(ctx, f, c.u0, c.u1, c.v0, c.v1, a, a + 2.56);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = Math.max(0.6, cam.f / 2200); ctx.stroke();
    ctx.lineWidth = 0.8;
  }

  /* 上部構造（居住区・船橋）・煙突・マスト・救命艇 */
  function drawSuper(ctx) {
    var tiers = [[2.2, 17.5, 5.3, 8.1], [2.6, 17.2, 8.1, 10.9], [3.0, 16.9, 10.9, 13.7]];
    for (var i = 0; i < tiers.length; i++) {
      var t = tiers[i];
      box(ctx, t[0], t[1], -6.3, 6.3, t[2], t[3], i % 2 ? col.white2 : col.white, winFace);
    }
    /* 船橋（両はしが張りだす） */
    box(ctx, 3.6, 17.6, -7.4, 7.4, 13.7, 16.6, col.white, bridgeFace);
    box(ctx, 3.4, 17.8, -7.6, 7.6, 16.6, 17.0, col.white2);
    /* 救命艇（右舷） */
    box(ctx, 6.5, 13.5, -7.9, -6.4, 9.1, 10.7, col.boat, null, [col.boat, col.boat, col.boat, col.boat, U.hex('#f6efe2')]);
    /* 煙突（船橋のうしろ） */
    box(ctx, 0.2, 4.2, -1.9, 1.9, 13.7, 20.0, col.f1);
    box(ctx, 0.2, 4.2, -1.92, 1.92, 18.0, 19.2, col.f2);
    box(ctx, 0.1, 4.3, -1.95, 1.95, 20.0, 21.0, col.black);
    /* マストとレーダー */
    ctx.beginPath();
    put(0, 11.5, 0, 17.0); put(1, 11.5, 0, 22.5); seg(ctx);
    put(0, 11.5, -2.2, 21.2); put(1, 11.5, 2.2, 21.2); seg(ctx);
    put(0, 15.5, 0, 17.0); put(1, 15.2, 0, 19.0); seg(ctx);
    ctx.strokeStyle = '#3a3d42'; ctx.lineWidth = Math.max(1, cam.f / 900); ctx.stroke();
    ctx.lineWidth = 0.8;
    /* 船首のマスト */
    ctx.beginPath(); put(0, 84, 0, 8.5); put(1, 84, 0, 15); seg(ctx);
    ctx.strokeStyle = '#e8e4da'; ctx.lineWidth = Math.max(1, cam.f / 1000); ctx.stroke(); ctx.lineWidth = 0.8;
  }

  /* 影をつくる形（世界の座標の多角形の並び） */
  function boxShape(out, u0, u1, v0, v1, w0, w1) {
    var F = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [4, 5, 7, 6]];
    for (var f = 0; f < 5; f++) {
      var a = [];
      for (var k = 0; k < 4; k++) {
        var c = corner(F[f][k], u0, u1, v0, v1, w0, w1);
        S.wpos(c[0], c[1], c[2], pw);
        a.push(pw[0], pw[1], pw[2]);
      }
      out.push(a);
    }
  }
  S.shadowShapes = function () {
    var out = [], deck = [], i;
    for (i = 0; i < ST.length; i++) { S.wpos(ST[i][3], -ST[i][2], ST[i][4], pw); deck.push(pw[0], pw[1], pw[2]); }
    for (i = ST.length - 1; i >= 0; i--) { S.wpos(ST[i][3], ST[i][2], ST[i][4], pw); deck.push(pw[0], pw[1], pw[2]); }
    out.push(deck);
    var top = 5;
    for (i = 0; i < cargo.length; i++) top = Math.max(top, 5 + cargo[i].n * 2.6);
    boxShape(out, 21.5, 72.2, -6.1, 6.1, 4.5, top - 0.6);
    boxShape(out, 2.2, 17.6, -6.3, 6.3, 5, 17);
    boxShape(out, 0.2, 4.2, -1.9, 1.9, 13, 21);
    return out;
  };

  /* 煙突の口の位置（世界） */
  S.funnelTop = function () { return S.wpos(2.2, 0, 21.2); };

  /* ---------- けむり（煙突から）と、汽笛の白い湯気 ---------- */
  var smoke = [], smokeSp = null, sr = U.rng(5);
  function makeSmoke() {
    smokeSp = U.mk(64, 64);
    var x = smokeSp.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  }
  /* white：汽笛の白い湯気。gray：調子が悪いときのぷすぷす（うすい灰色の輪） */
  S.puff = function (n, white, gray) {
    var d = S.dir;
    for (var i = 0; i < n; i++) {
      var f = S.funnelTop();
      if (white) smoke.push({ x: f[0] + d * 4.4, y: f[1] - 1.5, z: f[2] - 0.6 + sr() * 1.2, vx: d * (0.6 + sr()), vy: 2.5 + sr() * 1.5, vz: -0.3 + sr() * 0.6, r: 0.4, gr: 1.3, t: 0, life: 1.6 + sr() * 0.6, a: 0.85, c: 1 });
      else if (gray) smoke.push({ x: f[0] + (sr() - 0.5), y: f[1], z: f[2] + (sr() - 0.5), vx: (sr() - 0.5) * 0.6, vy: 3 + sr(), vz: (sr() - 0.5) * 0.6, r: 1.2, gr: 1.6, t: 0, life: 3 + sr(), a: 0.75, c: 2 });
      else smoke.push({ x: f[0] + (sr() - 0.5), y: f[1], z: f[2] + (sr() - 0.5), vx: -0.9 + sr() * 0.4, vy: 2.2 + sr(), vz: 0.7 + sr() * 0.4, r: 0.9, gr: 0.9, t: 0, life: 5 + sr() * 2, a: 0.32, c: 0 });
    }
  };
  var smokeT = 0;
  S.t = 0;
  S.update = function (dt) {
    S.t += dt;
    var load = Math.min(1, Math.abs(S.v) / 4 + Math.abs(S.acc || 0) * 0.6);
    smokeT -= dt * (0.6 + 3.5 * load);
    if (smokeT < 0) { smokeT = 1; S.puff(1); }
    for (var i = smoke.length - 1; i >= 0; i--) {
      var p = smoke[i]; p.t += dt;
      if (p.t > p.life) { smoke.splice(i, 1); continue; }
      p.x += (p.vx + S.v * (p.c === 1 ? 1 : 0.6) * Math.max(0, 1 - p.t)) * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy *= Math.exp(-0.25 * dt); p.r += p.gr * dt;
    }
    if (smoke.length > 120) smoke.splice(0, smoke.length - 120);
  };
  var stmp = {};
  S.drawSmoke = function (ctx) {
    if (!smokeSp) makeSmoke();
    for (var i = 0; i < smoke.length; i++) {
      var p = smoke[i];
      cam.proj(p.x, p.y, p.z, stmp);
      if (stmp.z < 2) continue;
      var r = p.r * stmp.s, u = p.t / p.life;
      if (p.c === 2) {
        /* ぷすぷす：灰色のわっか */
        ctx.globalAlpha = p.a * Math.min(1, p.t * 4) * (1 - u);
        ctx.strokeStyle = '#8c9094'; ctx.lineWidth = Math.max(1.5, r * 0.35);
        ctx.beginPath(); ctx.ellipse(stmp.sx, stmp.sy, r * 0.8, r * 0.5, 0, 0, U.TAU); ctx.stroke();
        continue;
      }
      ctx.globalAlpha = p.a * Math.min(1, p.t * 4) * (1 - u) * (p.c ? 1 : 0.9);
      ctx.drawImage(smokeSp, stmp.sx - r, stmp.sy - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  };

  /* 画面の上で船がしめる四角（さわった判定とヒント用） */
  S.screenBox = function () {
    var b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    for (var c = 0; c < 8; c++) {
      cam.proj(S.x + ((c & 1) ? S.L : 0), S.y + ((c & 2) ? 20 : 0), S.z + ((c & 4) ? 7.5 : -7.5), stmp);
      if (stmp.z < 1) continue;
      b.x0 = Math.min(b.x0, stmp.sx); b.x1 = Math.max(b.x1, stmp.sx); b.y0 = Math.min(b.y0, stmp.sy); b.y1 = Math.max(b.y1, stmp.sy);
    }
    return b;
  };

  S.build(1);
})(window);
