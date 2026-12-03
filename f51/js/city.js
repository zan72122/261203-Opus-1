/* モノレール — 街：ビル（窓・ベランダ・看板・夜の明かり）・街路樹・街灯・車 */
(function (g) {
  'use strict';
  var MR = g.MR, U = MR.U, cam = MR.cam, light = MR.light, R = MR.route, GR = MR.ground, F = MR.face;
  var P = MR.pal, quad = MR.quad, H = U.hex;
  var CITY = MR.city = { bld: [], trees: [], lamps: [], cars: [] };

  /* ---------- ビルをつくる ---------- */
  var PAL = {
    small: ['#cbb89c', '#b9b8b1', '#9c8470', '#dad7cf', '#c6aba0', '#a9a49a', '#d3c3a3'].map(H),
    glass: ['#4d6f8c', '#5b7682', '#3f566c', '#6a8496', '#4b6478'].map(H),
    panel: ['#8f9aa3', '#a7adb0', '#6f7a84', '#b5b2aa'].map(H),
    mansion: ['#e2dfd6', '#d8ccb6', '#c4b39a', '#e8e4da', '#cfc8bc'].map(H),
    punched: ['#aaa9a4', '#d5cdb9', '#bfbab0', '#9fa4a8', '#c9bda8'].map(H),
    ware: ['#c8c5bd', '#a3b6c4', '#b9b4a6', '#d2cfc6'].map(H),
    sign: ['#d8402e', '#2d6fd0', '#f0b928', '#2f9a55', '#e86b2a', '#7b49b8', '#e94a86'].map(H)
  };
  var rng = U.rng(2026);

  function inPark(x0, x1, z0, z1) {
    for (var i = 0; i < GR.parks.length; i++) {
      var p = GR.parks[i];
      if (x1 > p[0] - 3 && x0 < p[1] + 3 && z1 > p[2] - 3 && z0 < p[3] + 3) return true;
    }
    return false;
  }
  function onLandBox(x0, x1, z0, z1) {
    return R.onLand(x0 - 6, z0) && R.onLand(x1 + 6, z0) && R.onLand(x0 - 6, z1) && R.onLand(x1 + 6, z1) &&
      R.onLand(x0 - 30, z1 + 30) && R.onLand(x1 + 30, z1 + 30);
  }

  function makeBuilding(x0, x1, z0, z1, row, side) {
    var r = rng, w = x1 - x0, cx = (x0 + x1) / 2;
    /* 街のまんなか（駅のまわり）ほど高く、海の近くは低い */
    var center = Math.exp(-Math.pow((cx - 330) / 210, 2));
    var coast = U.sstep(560, 660, cx) + (1 - U.sstep(25, 90, cx));
    var hmax, hmin, style;
    if (side > 0) {
      if (row === 0) { hmin = 12; hmax = 30 + 34 * center; }
      else if (row < 3) { hmin = 18; hmax = 40 + 70 * center; }
      else { hmin = 16; hmax = 34 + 90 * center * (r() < 0.35 ? 1 : 0.5); }
    } else {
      /* 手前側（カメラの下）は低く。遠い列だけ少し高く */
      if (row <= 1) { hmin = 6; hmax = 13; }
      else if (row <= 3) { hmin = 8; hmax = 18; }
      else { hmin = 10; hmax = 26 + 30 * center; }
    }
    hmax *= (1 - 0.55 * coast); hmin = Math.min(hmin, hmax * 0.8);
    var h = hmin + (hmax - hmin) * Math.pow(r(), 1.3);
    if (side > 0 && row >= 1 && center > 0.6 && r() < 0.12) h = 90 + r() * 70;
    var q = r();
    if (coast > 0.6 && r() < 0.7) style = 'ware';
    else if (row === 0 && w < 18) style = q < 0.75 ? 'small' : 'punched';
    else if (h > 60) style = q < 0.7 ? 'curtain' : 'punched';
    else style = q < 0.32 ? 'curtain' : q < 0.6 ? 'mansion' : q < 0.82 ? 'punched' : 'small';
    if (style === 'ware') h = 8 + r() * 8;
    var b = {
      x0: x0, x1: x1, z0: z0, z1: z1, h: h, style: style, side: side, row: row,
      seed: (r() * 1e9) | 0,
      fh: style === 'curtain' ? 3.9 : style === 'mansion' ? 3.0 : style === 'ware' ? 4 : 3.4,
      cw: style === 'curtain' ? 1.6 + r() * 0.6 : style === 'mansion' ? 3.2 : style === 'ware' ? 6 : 2.0 + r() * 1.2,
      gh: style === 'small' || (row === 0 && side > 0 && style !== 'mansion') ? 4.4 : 0,
      lit: 0.2 + r() * 0.42,
      warm: style === 'mansion' ? 0.9 : style === 'curtain' ? 0.15 : 0.5,
      roof: []
    };
    if (style === 'curtain') { b.c = PAL.glass[(r() * PAL.glass.length) | 0]; b.c2 = PAL.panel[(r() * PAL.panel.length) | 0]; }
    else if (style === 'mansion') { b.c = PAL.mansion[(r() * PAL.mansion.length) | 0]; b.c2 = [0.36, 0.37, 0.4]; }
    else if (style === 'ware') { b.c = PAL.ware[(r() * PAL.ware.length) | 0]; b.c2 = [0.5, 0.52, 0.55]; }
    else if (style === 'small') { b.c = PAL.small[(r() * PAL.small.length) | 0]; b.c2 = [0.22, 0.27, 0.32]; b.sign = PAL.sign[(r() * PAL.sign.length) | 0]; b.signU = r() < 0.5 ? 0 : 1; }
    else { b.c = PAL.punched[(r() * PAL.punched.length) | 0]; b.c2 = [0.24, 0.29, 0.34]; }
    /* 屋上の機械室・室外機 */
    var nr = style === 'ware' ? 0 : 1 + (r() * 3 | 0);
    for (var k = 0; k < nr; k++) {
      var rw = k === 0 ? Math.min(w * 0.4, 4 + r() * 4) : 1.2 + r() * 1.5, rd = k === 0 ? Math.min((z1 - z0) * 0.4, 4 + r() * 3) : 1 + r();
      var rx = x0 + 1 + r() * Math.max(0.1, w - rw - 2), rz = z0 + 1 + r() * Math.max(0.1, z1 - z0 - rd - 2);
      b.roof.push([rx, rx + rw, rz, rz + rd, k === 0 ? 2.6 + r() : 0.9 + r() * 0.5]);
    }
    b.av = h > 58;
    b.cx = cx; b.cz = (z0 + z1) / 2; b.rad = Math.sqrt(w * w + (z1 - z0) * (z1 - z0) + h * h) * 0.5;
    return b;
  }

  (function build() {
    var XS = GR.XS, hw = GR.XW / 2 + 3, i, side;
    var blocks = [[4, XS[0] - hw]];
    for (i = 0; i < XS.length - 1; i++) blocks.push([XS[i] + hw, XS[i + 1] - hw]);
    blocks.push([XS[XS.length - 1] + hw, 696]);
    for (side = -1; side <= 1; side += 2) {
      for (var bi = 0; bi < blocks.length; bi++) {
        var bx0 = blocks[bi][0], bx1 = blocks[bi][1];
        var z = GR.WALK + 2, row = 0;
        while (z < (side > 0 ? 640 : 420)) {
          var depth = row === 0 ? 14 + rng() * 14 : 16 + rng() * 22;
          var x = bx0 + rng() * 2;
          while (x < bx1 - 6) {
            var w = row === 0 ? 9 + rng() * 16 : 14 + rng() * 22;
            if (rng() < 0.15 && row === 0) w = 22 + rng() * 14;
            var xe = Math.min(bx1, x + w);
            if (xe - x < 7) break;
            var zz0 = z + rng() * (row === 0 ? 1.5 : 5), zz1 = z + depth - rng() * 3;
            var a0 = side > 0 ? zz0 : -zz1, a1 = side > 0 ? zz1 : -zz0;
            /* 駅前（手前側）はひらけた広場にする */
            var plaza = side < 0 && Math.abs((x + xe) / 2 - R.ST_X) < 62 && a1 > -95;
            if (!plaza && !inPark(x, xe, a0, a1) && onLandBox(x, xe, a0, a1) && !(side < 0 && row === 0 && rng() < 0.12))
              CITY.bld.push(makeBuilding(x, xe, a0, a1, row, side));
            x = xe + 1 + rng() * 3.5;
          }
          z += depth + (row === 0 ? 8 : 6 + rng() * 10);
          row++;
        }
      }
    }
  })();

  /* ---------- 街路樹・公園の木・街灯 ---------- */
  (function () {
    var r = U.rng(77), x, i;
    for (var side = -1; side <= 1; side += 2) {
      for (x = 6; x < 694; x += 8.5 + r() * 1.5) {
        if (GR.nearCross(x, 4)) continue;
        if (side < 0 && Math.abs(x - R.ST_X) < 26) continue;  /* 駅の階段のところ */
        CITY.trees.push({ x: x, z: side * (GR.CURB + 2.2), s: 0.85 + r() * 0.3, v: r() * 3 | 0 });
      }
      for (x = 15; x < 690; x += 32) {
        if (GR.nearCross(x, 3)) continue;
        CITY.lamps.push({ x: x, z: side * (GR.CURB + 0.6), side: side });
      }
    }
    /* 海ぞいの公園の遊歩道の街灯 */
    [[GR.parks[4], 0], [GR.parks[5], 1]].forEach(function (q) {
      for (var zz = q[0][2] + 8; zz < q[0][3] - 4; zz += 19) CITY.lamps.push({ x: q[1] ? q[0][1] - 4 : q[0][0] + 4, z: zz, side: -1, arm: 0, top: 5 });
    });
    for (i = 0; i < GR.parks.length; i++) {
      var p = GR.parks[i], n = Math.round((p[1] - p[0]) * (p[3] - p[2]) / (p[4] || 90));
      for (var k = 0; k < n; k++) CITY.trees.push({ x: p[0] + 3 + r() * (p[1] - p[0] - 6), z: p[2] + 3 + r() * (p[3] - p[2] - 6), s: 0.9 + r() * 0.6, v: r() * 3 | 0 });
    }
  })();

  /* 木の絵（3種類 × 昼・夜） */
  var treeImg = [], treeDark = [], treeTint = [];
  function treeAt(v, dk) {
    var lv = Math.min(16, Math.round(dk * 16)), c = treeTint[v][lv];
    if (c) return c;
    c = U.canvas(96, 128); var x = c.getContext('2d');
    x.drawImage(treeImg[v], 0, 0); x.globalAlpha = lv / 16; x.drawImage(treeDark[v], 0, 0);
    return (treeTint[v][lv] = c);
  }
  (function () {
    for (var v = 0; v < 3; v++) {
      var r = U.rng(300 + v), W = 96, Hh = 128, c = U.canvas(W, Hh), x = c.getContext('2d');
      x.fillStyle = '#5a4634'; x.fillRect(W / 2 - 3, Hh * 0.62, 6, Hh * 0.38);
      x.strokeStyle = '#5a4634'; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(W / 2, Hh * 0.7); x.lineTo(W / 2 - 14, Hh * 0.45); x.moveTo(W / 2, Hh * 0.68); x.lineTo(W / 2 + 12, Hh * 0.42); x.stroke();
      var greens = v === 2 ? ['#3f6b35', '#4f7d3f', '#5f8f48', '#76a65a'] : ['#355f33', '#46753d', '#5a8a47', '#6f9f55'];
      for (var k = 0; k < 70; k++) {
        var a = r() * U.TAU, rr = Math.sqrt(r());
        var cx = W / 2 + Math.cos(a) * rr * (W * 0.4), cy = Hh * 0.36 + Math.sin(a) * rr * (Hh * 0.28) * (v === 1 ? 1.15 : 1);
        var lightK = U.clamp(0.5 - (cx - W / 2) / W * 0.8 - (cy - Hh * 0.36) / Hh * 1.2, 0, 1);
        x.fillStyle = greens[Math.min(3, (lightK * 3.6 + r() * 0.8) | 0)];
        x.beginPath(); x.arc(cx, cy, 6 + r() * 7, 0, U.TAU); x.fill();
      }
      treeImg.push(c);
      var d = U.canvas(W, Hh), y = d.getContext('2d');
      y.drawImage(c, 0, 0); y.globalCompositeOperation = 'source-atop'; y.fillStyle = 'rgba(14,20,34,0.86)'; y.fillRect(0, 0, W, Hh);
      treeDark.push(d);
      treeTint.push([]);
    }
  })();

  /* ---------- 車 ---------- */
  var CARC = ['#f2f2f0', '#c8cacc', '#26292e', '#f2f2f0', '#8e9399', '#b8322c', '#2c4f8a', '#f2f2f0', '#d9cfb8', '#3b4a3c'].map(H);
  (function () {
    var r = U.rng(9);
    for (var side = -1; side <= 1; side += 2) {
      for (var ln = 0; ln < 3; ln++) {
        var n = 5 + (r() * 3 | 0);
        for (var k = 0; k < n; k++) {
          var q = r(), type = q < 0.08 ? 'bus' : q < 0.18 ? 'truck' : q < 0.3 ? 'taxi' : 'car';
          if (ln === 2 && type === 'bus') type = 'car';
          CITY.cars.push({
            x: r() * 690 + 5, z: side * GR.lanes[ln], dir: side > 0 ? 1 : -1,
            v: (ln === 0 ? 13 : ln === 1 ? 11 : 9) + r() * 2.5, type: type,
            c: type === 'taxi' ? H(r() < 0.5 ? '#f2c230' : '#2f8a5a') : type === 'bus' ? H('#e9ebe6') : type === 'truck' ? H('#eceae4') : CARC[(r() * CARC.length) | 0],
            L: type === 'bus' ? 11 : type === 'truck' ? 7.5 : 4.5, Wd: type === 'bus' || type === 'truck' ? 2.4 : 1.75,
            Hh: type === 'bus' ? 3.1 : type === 'truck' ? 3.0 : 1.5, seed: r()
          });
        }
      }
    }
  })();
  /* 駅前：止まっているタクシーとバス */
  (function () {
    var SX = R.ST_X, ro = GR.rotary;
    for (var k = 0; k < 4; k++) CITY.cars.push({ x: SX - 36 + k * 6.2, z: ro[2] + 3.5, dir: 1, v: 0, type: 'taxi', c: H(k % 2 ? '#2f8a5a' : '#f2c230'), L: 4.5, Wd: 1.75, Hh: 1.5, park: 1 });
    CITY.cars.push({ x: SX + 14, z: ro[3] - 3.2, dir: -1, v: 0, type: 'bus', c: H('#e9ebe6'), L: 11, Wd: 2.4, Hh: 3.1, park: 1 });
    CITY.cars.push({ x: SX + 30, z: ro[3] - 3.2, dir: -1, v: 0, type: 'bus', c: H('#e9ebe6'), L: 11, Wd: 2.4, Hh: 3.1, park: 1 });
  })();
  CITY.update = function (dt) {
    var cs = CITY.cars;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      if (c.park) continue;
      c.x += c.v * c.dir * dt;
      if (c.x > 697) c.x -= 692; else if (c.x < 5) c.x += 692;
    }
  };

  /* ---------- 描くもののリストに入れる ---------- */
  var DRAW_FAR = 1250;
  MR.sepPx = 8;  /* これより1階の高さが大きく見える面は、帯・明かりを1本ずつ塗る */
  /* ---------- 手前のビルに完全にかくれるビルは描かない（地平線バッファ） ----------
     地面に立つ箱は、遠いほど足もとが画面の上に来る。だから、手前の面がおおう範囲
     「その面の上のふち〜下」の中に、より遠い箱の上のふちがおさまっていれば、全部かくれている。 */
  var BIN = 4, hz = new Float32Array(1024), cands = [], occs = [];
  function byMin(a, b) { return a.dmin - b.dmin; }
  function byMax(a, b) { return a.dmax - b.dmax; }
  function prep(b, o, it) {
    var x0 = b.x0 + o, x1 = b.x1 + o, z0 = b.z0, z1 = b.z1, h = b.h;
    var dmin = 1e9, dmax = -1e9, minx = 1e9, maxx = -1e9, miny = 1e9;
    for (var c = 0; c < 8; c++) {
      var x = c & 1 ? x1 : x0, y = c & 2 ? h : 0, z = c & 4 ? z1 : z0;
      if (!cam.p(x, y, z)) return false;
      if (cam.sz < dmin) dmin = cam.sz; if (cam.sz > dmax) dmax = cam.sz;
      if (cam.sx < minx) minx = cam.sx; if (cam.sx > maxx) maxx = cam.sx;
      if (cam.sy < miny) miny = cam.sy;
    }
    it.dmin = dmin; it.dmax = dmax; it.minx = minx; it.maxx = maxx; it.miny = miny;
    /* かくす側：カメラを向いた z の面（四隅がすべて前にあるとき） */
    var fz = cam.z < z0 ? z0 : cam.z > z1 ? z1 : null;
    it.occ = false;
    if (fz !== null) {
      if (!cam.p(x0, 0, fz)) return true; var bl = cam.sx;
      if (!cam.p(x1, 0, fz)) return true; var br = cam.sx;
      if (!cam.p(x0, h, fz)) return true; var tl = cam.sx, tly = cam.sy;
      if (!cam.p(x1, h, fz)) return true; var tr = cam.sx, try_ = cam.sy;
      var l = Math.max(Math.min(bl, br), Math.min(tl, tr)), r = Math.min(Math.max(bl, br), Math.max(tl, tr));
      if (r - l > BIN * 2) { it.occ = true; it.ol = l; it.or = r; it.ot = Math.max(tly, try_) + 0.5; }
    }
    return true;
  }
  function cull(list) {
    var nb = Math.min(hz.length, Math.ceil(cam.W / BIN) + 1), i, j;
    for (i = 0; i < nb; i++) hz[i] = 1e9;
    cands.sort(byMin);
    occs.length = 0;
    for (i = 0; i < cands.length; i++) if (cands[i].occ) occs.push(cands[i]);
    occs.sort(byMax);
    var oi = 0;
    for (i = 0; i < cands.length; i++) {
      var c = cands[i];
      while (oi < occs.length && occs[oi].dmax < c.dmin) {
        var q = occs[oi++], b0 = Math.max(0, Math.ceil(q.ol / BIN)), b1 = Math.min(nb - 1, Math.floor(q.or / BIN) - 1);
        for (j = b0; j <= b1; j++) if (q.ot < hz[j]) hz[j] = q.ot;
      }
      if (c.dmin > 0) {
        var a0 = Math.max(0, Math.floor(c.minx / BIN)), a1 = Math.min(nb - 1, Math.floor(c.maxx / BIN)), hid = a0 <= a1;
        for (j = a0; j <= a1 && hid; j++) if (c.miny < hz[j]) hid = false;
        if (hid && !CITY._nocull) { CITY.culled++; continue; }
      }
      list.push(c);
    }
    cands.length = 0;
  }
  CITY.culled = 0;
  CITY.collect = function (list) {
    var i, b, base = GR.copies();
    CITY.culled = 0;
    for (var k = 0; k < base.length; k++) {
      var o = base[k];
      for (i = 0; i < CITY.bld.length; i++) {
        b = CITY.bld[i];
        var cx = b.cx + o, cy = b.h * 0.5;
        var dx = cx - cam.x, dz = b.cz - cam.z;
        var dd = Math.sqrt(dx * dx + dz * dz);
        if (dd > DRAW_FAR + b.h) continue;
        if (!cam.vis(cx, cy, b.cz, b.rad)) continue;
        var it = { d: cam.depth(cx, cy, b.cz), side: b.side, n: b.cz, fn: drawBuilding, o: b, ox: o, dist: dd, dmin: -1 };
        if (!prep(b, o, it)) { it.dmin = -1; it.occ = false; }
        cands.push(it);
      }
      for (i = 0; i < CITY.cars.length; i++) {
        var c = CITY.cars[i], x = c.x + o;
        if (Math.abs(x - cam.x) > 600) continue;
        if (!cam.vis(x, 1, c.z, c.L)) continue;
        /* 駅の下をくぐる車は、上から見るときは駅より先に描く */
        var under = cam.y > 9 && Math.abs(c.z) < 12 && Math.abs(x - R.near(R.ST_X, x)) < 25 + c.L / 2;
        list.push({ d: cam.depth(x, 1, c.z), side: under ? 0 : c.z > 0 ? 1 : -1, n: c.z, fn: drawCar, o: c, ox: o, ground: true });
      }
    }
    cull(list);
  };
  /* 木と街灯は数が多いので、まとめて（奥から順に）描く */
  CITY.collectTrees = function (list) {
    var base = GR.copies(), i, k;
    for (k = 0; k < base.length; k++) {
      var o = base[k];
      for (i = 0; i < CITY.trees.length; i++) {
        var t = CITY.trees[i], x = t.x + o;
        if (Math.abs(x - cam.x) > 700) continue;
        if (!cam.vis(x, 4, t.z, 6)) continue;
        list.push({ d: cam.depth(x, 4, t.z), side: t.z > 0 ? 1 : -1, n: t.z, fn: drawTree, o: t, ox: o });
      }
      for (i = 0; i < CITY.lamps.length; i++) {
        var l = CITY.lamps[i]; x = l.x + o;
        if (Math.abs(x - cam.x) > 500) continue;
        if (!cam.vis(x, 5, l.z, 6)) continue;
        list.push({ d: cam.depth(x, 5, l.z), side: l.side, n: l.z, fn: drawLamp, o: l, ox: o });
      }
    }
  };

  /* ---------- ビルを描く ---------- */
  var tmpc = [0, 0, 0], tmp2 = [0, 0, 0];
  var NRM = { mz: [0, 0, -1], pz: [0, 0, 1], mx: [-1, 0, 0], px: [1, 0, 0] };

  function drawBuilding(ctx, it, t) {
    var b = it.o, o = it.ox, d = it.dist;
    var x0 = b.x0 + o, x1 = b.x1 + o, z0 = b.z0, z1 = b.z1, h = b.h;
    /* 側面（見える面だけ） */
    if (cam.z < z0) face(ctx, b, x0, z0, 1, 0, x1 - x0, h, 0, 0, -1, d, t, b.side > 0 ? 0 : 1, o);
    else if (cam.z > z1) face(ctx, b, x1, z1, -1, 0, x1 - x0, h, 0, 0, 1, d, t, b.side < 0 ? 0 : 1, o);
    if (cam.x < x0) face(ctx, b, x0, z1, 0, -1, z1 - z0, h, -1, 0, 0, d, t, 2, o);
    else if (cam.x > x1) face(ctx, b, x1, z0, 0, 1, z1 - z0, h, 1, 0, 0, d, t, 2, o);
    /* 屋上 */
    if (cam.y > h) {
      ctx.fillStyle = light.css(b.style === 'curtain' ? [0.52, 0.54, 0.56] : [0.56, 0.555, 0.53], 0, 1, 0, d);
      ctx.beginPath(); quad(ctx, x0, h, z0, x1, h, z0, x1, h, z1, x0, h, z1); ctx.fill();
      /* 屋上のふち（パラペット）の内側の影 */
      if (d < 500) {
        var k = cam.f / Math.max(1, cam.depth((x0 + x1) / 2, h, (z0 + z1) / 2));
        if (k > 1.2) {
          ctx.strokeStyle = light.css([0.82, 0.81, 0.78], 0, 1, 0, d); ctx.lineWidth = Math.max(0.7, 0.35 * k);
          ctx.beginPath(); quad(ctx, x0 + 0.2, h, z0 + 0.2, x1 - 0.2, h, z0 + 0.2, x1 - 0.2, h, z1 - 0.2, x0 + 0.2, h, z1 - 0.2); ctx.stroke();
        }
        if (d < 380) for (var i = 0; i < b.roof.length; i++) {
          var rb = b.roof[i];
          abox(ctx, rb[0] + o, rb[1] + o, h, h + rb[4], rb[2], rb[3], i === 0 ? b.c : [0.8, 0.8, 0.78], d);
        }
      }
    }
    /* 航空障害灯（高いビルのてっぺんの赤い光） */
    if (b.av) {
      var on = ((t + (b.seed % 7) * 0.3) % 1.6) < 0.8;
      if (P.night > 0.08 && cam.p((x0 + x1) / 2, h + 1.5, (z0 + z1) / 2)) {
        var a = P.night * (on ? 1 : 0.2);
        MR.glowAt(ctx, cam.sx, cam.sy, 4 + 14 * P.night, '#ff3a2a', a);
      }
    }
  }

  /* 軸にそろった小さな箱（屋上の機械など） */
  function abox(ctx, x0, x1, y0, y1, z0, z1, col, d) {
    if (cam.z < z0) { ctx.fillStyle = light.css(col, 0, 0, -1, d); ctx.beginPath(); quad(ctx, x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0); ctx.fill(); }
    else if (cam.z > z1) { ctx.fillStyle = light.css(col, 0, 0, 1, d); ctx.beginPath(); quad(ctx, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1); ctx.fill(); }
    if (cam.x < x0) { ctx.fillStyle = light.css(col, -1, 0, 0, d); ctx.beginPath(); quad(ctx, x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0); ctx.fill(); }
    else if (cam.x > x1) { ctx.fillStyle = light.css(col, 1, 0, 0, d); ctx.beginPath(); quad(ctx, x1, y0, z0, x1, y0, z1, x1, y1, z1, x1, y1, z0); ctx.fill(); }
    if (cam.y > y1) { ctx.fillStyle = light.css(col, 0, 1, 0, d); ctx.beginPath(); quad(ctx, x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1); ctx.fill(); }
  }
  CITY.abox = abox;

  /* ガラスの色：空の映りこみと、夕日の照り返し */
  function glassColor(b, nx, nz, d, out, o) {
    var base = b.style === 'curtain' ? b.c : [0.2, 0.25, 0.3];
    var vx = (b.cx + o) - cam.x, vz = b.cz - cam.z, vl = Math.sqrt(vx * vx + vz * vz) || 1;
    vx /= vl; vz /= vl;
    var dot = vx * nx + vz * nz;
    var rx = vx - 2 * dot * nx, rz = vz - 2 * dot * nz;
    var S = light.L, sd = MR.pal.sunDir;
    var spec = Math.max(0, rx * sd[0] + rz * sd[2]) * (1 - Math.max(0, sd[1]) * 1.2);
    spec = Math.pow(Math.max(0, spec), 6) * (sd[1] > -0.05 ? 1 : 0);
    var sky = U.mix3(P.hor, P.mid, 0.45, tmp2);
    var fr = 0.35 + 0.35 * (1 - Math.abs(dot));
    out[0] = base[0] * (1 - fr) * (light.amb[0] + 0.3) + sky[0] * fr + P.glow[0] * spec * 0.9;
    out[1] = base[1] * (1 - fr) * (light.amb[1] + 0.3) + sky[1] * fr + P.glow[1] * spec * 0.75;
    out[2] = base[2] * (1 - fr) * (light.amb[2] + 0.3) + sky[2] * fr + P.glow[2] * spec * 0.6;
    return light.fog(out, d, out);
  }

  var WARM = [1, 0.84, 0.56], WARM2 = [1, 0.72, 0.42], COOL = [0.9, 0.95, 1], COOL2 = [0.82, 0.92, 0.96], SHOP = [1, 0.93, 0.78];

  /* 壁の面（原点 (ox,oz)、横向き (ux,uz)、幅 w、高さ h、法線 n）。kind: 0 正面 1 裏 2 横 */
  function face(ctx, b, ox, oz, ux, uz, w, h, nx, ny, nz, d, t, kind, off) {
    var style = b.style, night = P.night;
    var wall = b.style === 'curtain' ? null : light.shade(b.c, nx, ny, nz, d, [0, 0, 0]);
    var base;
    if (style === 'curtain') base = glassColor(b, nx, nz, d, [0, 0, 0], off);
    else if (style === 'mansion' && kind === 0) base = light.shade([0.42, 0.42, 0.43], nx, ny, nz, d, [0, 0, 0]);
    else base = wall;
    var okF = F.set(ox, 0, oz, ux, 0, uz, 0, 1, 0, 0, w, 0, h), k = okF ? F.scale() : 0;
    var fh = b.fh, gh = b.gh, nf = Math.max(1, Math.floor((h - gh - 0.6) / fh)), nc = Math.max(1, Math.round(w / b.cw)), cw = w / nc;
    var fpx = fh * k, cpx = cw * k;
    var flat = !okF || fpx < 3.4 || d > 680;
    /* 窓の格子で面をうめるとき（壁にあいた窓）は、面の下ぬりをしない（重ねぬりを減らす） */
    var grid = !flat && style !== 'curtain' && style !== 'ware' && !(style === 'mansion' && kind === 0) && nc * nf > 8;
    if (!grid) {
      ctx.fillStyle = U.css(base);
      ctx.beginPath(); quad(ctx, ox, 0, oz, ox + ux * w, 0, oz + uz * w, ox + ux * w, h, oz + uz * w, ox, h, oz); ctx.fill();
    }
    if (!okF) return;
    var i, j, mc = 1, mf = 1;
    if (flat) {
      /* 遠い：窓の粒は描かず、夜は明かりの色をうすく重ねる */
      if (night > 0.02) {
        ctx.fillStyle = light.emit(style === 'mansion' ? WARM : U.mix3(COOL, WARM, b.warm, tmpc), d, 1, night * b.lit * 0.42);
        ctx.beginPath(); quad(ctx, ox, gh, oz, ox + ux * w, gh, oz + uz * w, ox + ux * w, h - 1, oz + uz * w, ox, h - 1, oz); ctx.fill();
      }
      return;
    }
    while (cpx * mc < 8 && mc < nc) mc *= 2;
    /* 中くらいの遠さ：縦の区切りは描かず、階の帯だけ */
    var cols = fpx >= 6 && cpx >= 8;
    var mc0 = mc;
    if (!cols) mc = nc;
    while (fpx * mf < 5.5 && mf < nf) mf *= 2;
    var seed = b.seed + kind * 131;
    var glass = style === 'curtain' ? null : glassColor(b, nx, nz, d, [0, 0, 0], off);

    if (style === 'curtain') {
      /* 階ごとの腰壁（不透明な帯）と縦の方立 */
      ctx.fillStyle = U.css(light.shade(b.c2, nx, ny, nz, d, tmpc));
      ctx.beginPath();
      var sepC = fpx > MR.sepPx;
      for (j = 0; j < nf; j += mf) { var v = gh + j * fh; band(ctx, 0, v + fh - 0.95, w, v + fh - 0.1, sepC); }
      if (cols && cpx > 10) for (i = 1; i < nc; i++) band(ctx, i * cw - 0.07, gh, i * cw + 0.07, gh + nf * fh, sepC);
      if (!sepC) ctx.fill();
      if (gh > 0) { ctx.fillStyle = U.css(U.mix3(base, [0.15, 0.17, 0.2], 0.4, tmpc)); ctx.beginPath(); F.rect(ctx, 0.3, 0, w - 0.3, gh - 0.4); ctx.fill(); }
    } else if (style === 'mansion' && kind === 0) {
      /* ベランダ：白い手すり壁の帯と、住戸の仕切り */
      ctx.fillStyle = U.css(light.shade(b.c, nx, 0.25, nz, d, tmpc));
      ctx.beginPath();
      for (j = 0; j < nf; j += mf) { v = j * fh; F.rect(ctx, 0, v + 0.05, w, v + 1.15); }
      if (cols) for (i = 0; i <= nc; i += 1) F.rect(ctx, Math.max(0, i * cw - 0.18), 0, Math.min(w, i * cw + 0.18), nf * fh);
      F.rect(ctx, 0, nf * fh, w, h);
      ctx.fill();
    } else {
      /* 壁にあいた窓 */
      ctx.fillStyle = U.css(glass);
      ctx.beginPath();
      var wi = style === 'ware' ? 0.35 : 0.24, wt = style === 'ware' ? 0.55 : 0.32;
      if (grid) {
        /* 窓の格子：ガラスを1枚しいて、そのまわりと間に壁の帯（縦・横）を重ねる。四角の数が 列+階 ですむ。
           近くて大きい面は、帯を1本ずつ塗る（1つの複雑な形より速い） */
        var gu0 = cw * wi, gu1 = w - cw * wi, gv0 = gh + fh * wt, gv1 = gh + nf * fh - fh * 0.18;
        F.rect(ctx, gu0, gv0, gu1, gv1); ctx.fill();
        var sep = fpx > MR.sepPx;
        ctx.fillStyle = U.css(wall);
        ctx.beginPath();
        band(ctx, 0, 0, gu0, h, sep); band(ctx, gu1, 0, w, h, sep);
        band(ctx, gu0, 0, gu1, gv0, sep); band(ctx, gu0, gv1, gu1, h, sep);
        for (i = mc; i < nc; i += mc) band(ctx, i * cw - cw * wi, gv0, i * cw + cw * wi, gv1, sep);
        for (j = mf; j < nf; j += mf) { v = gh + j * fh; band(ctx, gu0, v - fh * 0.18, gu1, v + fh * wt, sep); }
        if (!sep) ctx.fill();
      } else {
        for (j = 0; j < nf; j += mf) {
          v = gh + j * fh;
          if (style === 'ware' && j > 0 && j < nf - 1) continue;
          for (i = 0; i < nc; i += mc) F.rect(ctx, i * cw + cw * wi, v + fh * wt, Math.min(w, (i + mc) * cw) - cw * wi, v + Math.min(mf, nf - j) * fh - fh * 0.18);
        }
        ctx.fill();
      }
      if (gh > 0 && kind !== 2) {
        /* 1階の店：ガラスと日よけ */
        ctx.fillStyle = U.css(U.mix3(glass, [0.5, 0.48, 0.44], 0.3, tmpc));
        ctx.beginPath(); F.rect(ctx, 0.5, 0.1, w - 0.5, gh - 1.1); ctx.fill();
        if (b.sign) { ctx.fillStyle = U.css(light.shade(b.sign, nx, 0.3, nz, d, tmpc)); ctx.beginPath(); F.rect(ctx, 0.3, gh - 1.1, w - 0.3, gh - 0.4); ctx.fill(); }
      }
      if (style === 'ware' && kind !== 2) {
        /* 倉庫のシャッター */
        ctx.fillStyle = U.css(light.shade([0.62, 0.64, 0.66], nx, ny, nz, d, tmpc));
        ctx.beginPath();
        for (i = 0; i < nc; i += 2) F.rect(ctx, i * cw + 1, 0, i * cw + Math.min(cw * 0.75, 5), Math.min(4.5, h * 0.55));
        ctx.fill();
      }
    }
    /* 縦の看板（雑居ビル） */
    if (b.sign && kind === 0 && nf > 2) {
      var su = b.signU ? w - 1.5 : 0.5, sv0 = gh + 0.6, sv1 = Math.min(h - 0.8, gh + Math.min(nf, 6) * fh);
      ctx.fillStyle = night > 0.3 ? light.emit(b.sign, d, 1.15, 1) : U.css(light.shade(b.sign, nx, ny, nz, d, tmpc));
      ctx.beginPath(); F.rect(ctx, su, sv0, su + 1.0, sv1); ctx.fill();
      ctx.fillStyle = night > 0.3 ? 'rgba(255,255,245,0.85)' : U.css(light.shade([0.95, 0.95, 0.92], nx, ny, nz, d, tmpc));
      ctx.beginPath();
      for (v = sv0 + 0.35; v < sv1 - 1.0; v += 1.6) F.rect(ctx, su + 0.22, v, su + 0.78, v + 1.0);
      ctx.fill();
      if (night > 0.3 && cam.p(ox + ux * (su + 0.5), (sv0 + sv1) / 2, oz + uz * (su + 0.5)))
        MR.glowAt(ctx, cam.sx, cam.sy, (sv1 - sv0) * k * 0.7, '#ffffff', 0.12 * night);
    }
    /* 夜の窓の明かり */
    if (night > 0.02) {
      var lit = b.lit * (0.35 + 0.65 * night);
      var pw = [], pc = [], pw2 = [], pc2 = [];
      var top = style === 'mansion' && kind === 0 ? 2.75 : fh - fh * 0.18, bot = style === 'mansion' && kind === 0 ? 1.15 : (style === 'curtain' ? 0.1 : fh * 0.32);
      var in0 = style === 'curtain' ? 0.08 : style === 'mansion' && kind === 0 ? 0.25 : cw * 0.24;
      var step = mc0, bk = [pw, pw2, pc, pc2];
      /* 小さく見えるときは、となりあう同じ色の明かりを1つの四角にまとめる */
      var merge = style === 'curtain' || cpx * step < 9, litSep = fpx > MR.sepPx;
      for (j = 0; j < nf; j += mf) {
        v = (style === 'mansion' && kind === 0 ? 0 : gh) + j * fh;
        var runB = -1;
        for (i = 0; i < nc; i += step) {
          var hsh = U.hash(seed + i, j, 7);
          /* 夕方になるにつれて、1つずつ明かりがつく */
          if (hsh > lit) { runB = -1; continue; }
          var tOn = U.hash(seed + i, j, 3);
          if (tOn > night * 1.25) { runB = -1; continue; }
          var bi = (U.hash(seed + i, j, 11) < b.warm ? 0 : 2) + (U.hash(seed + i, j, 13) < 0.38 ? 1 : 0), arr = bk[bi];
          var u1 = Math.min(w, (i + step) * cw) - in0;
          if (merge && runB === bi) arr[arr.length - 2] = u1;
          else arr.push(i * cw + in0, v + bot, u1, v + Math.min(mf, nf - j) * fh - (fh - top));
          runB = bi;
        }
        /* 近くて大きい面は、1階ずつ塗る（1つの複雑な形より速い） */
        if (litSep) litFlush(ctx, bk, d, night);
      }
      litFlush(ctx, bk, d, night);
      if (gh > 0 && kind !== 2) { ctx.fillStyle = light.emit(SHOP, d, 1, night * 0.95); ctx.beginPath(); F.rect(ctx, 0.5, 0.1, w - 0.5, gh - 1.1); ctx.fill(); }
    }
  }
  /* 明るい部屋・カーテンごしの部屋、電球色・蛍光灯色で4通り */
  var LITC = [[WARM, 0.98], [WARM2, 0.72], [COOL, 0.84], [COOL2, 0.6]];
  function litFlush(ctx, bk, d, night) {
    var a = 0.85 + 0.15 * night;
    for (var q = 0; q < 4; q++) {
      var arr = bk[q]; if (!arr.length) continue;
      ctx.fillStyle = light.emit(LITC[q][0], d, LITC[q][1], a); ctx.beginPath(); rects(ctx, arr); ctx.fill();
      arr.length = 0;
    }
  }
  function band(ctx, u0, v0, u1, v1, sep) {
    if (sep) { ctx.beginPath(); F.rect(ctx, u0, v0, u1, v1); ctx.fill(); }
    else F.rect(ctx, u0, v0, u1, v1);
  }
  function rects(ctx, a) { for (var i = 0; i < a.length; i += 4) F.rect(ctx, a[i], a[i + 1], a[i + 2], a[i + 3]); }

  /* ---------- 木 ---------- */
  function drawTree(ctx, it) {
    var tr = it.o, x = tr.x + it.ox;
    if (!cam.p(x, 0, tr.z)) return;
    var k = cam.f / cam.sz, hh = 8.5 * tr.s * k, ww = hh * 0.75;
    if (hh < 2) return;
    var bx = cam.sx, by = cam.sy;
    var n = P.night, dk = U.clamp(n * 0.9 + (1 - light.amb[1] * 1.6) * 0.3, 0, 0.95);
    var hz = light.hk(cam.sz);
    ctx.globalAlpha = 1 - hz * 0.6;
    /* 暗さは段階ごとに焼いておいた絵を使う（1本につき1回だけ描く） */
    ctx.drawImage(dk > 0.02 ? treeAt(tr.v, dk) : treeImg[tr.v], bx - ww / 2, by - hh, ww, hh);
    if (hz > 0.05) { ctx.globalAlpha = hz * 0.5; ctx.fillStyle = U.css(light.haze); ctx.beginPath(); ctx.ellipse(bx, by - hh * 0.62, ww * 0.38, hh * 0.3, 0, 0, U.TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
  }

  /* ---------- 街灯 ---------- */
  function drawLamp(ctx, it) {
    var l = it.o, x = l.x + it.ox, z = l.z, top = l.top || 9.5, arm = l.arm !== undefined ? l.arm : -l.side * 1.6;
    if (!cam.p(x, 0, z)) return;
    var bx = cam.sx, by = cam.sy, k = cam.f / cam.sz;
    if (!cam.p(x, top, z)) return;
    var tx = cam.sx, ty = cam.sy;
    var w = Math.max(0.8, 0.2 * k);
    ctx.strokeStyle = light.css([0.55, 0.57, 0.6], 0, 0.3, 0, cam.sz);
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty);
    if (cam.p(x, top + 0.3, z + arm)) { ctx.lineTo(cam.sx, cam.sy); }
    ctx.stroke();
    var lx = cam.sx, ly = cam.sy;
    ctx.fillStyle = P.night > 0.25 ? '#fff4d8' : light.css([0.75, 0.76, 0.78], 0, -0.5, 0, cam.sz);
    ctx.fillRect(lx - w * 1.6, ly - w * 0.3, w * 3.2, w * 1.1);
    if (P.night > 0.2) {
      /* 遠くの街灯ほど、にじみは小さく・うすく（重なって白くとばないように） */
      var fd = 1 / (1 + it.d / 90);
      MR.glowAt(ctx, lx, ly + w, 3 + Math.min(11 * k, 80), '#ffe2a8', 0.7 * P.night * fd);
      /* 道の上の明かりのたまり */
      if (fd > 0.3 && cam.p(x, 0.08, z + arm * 2.2)) MR.later.push(['pool', cam.sx, cam.sy, Math.min(7 * cam.f / cam.sz, 240), (cam.y) / Math.max(1, cam.sz), 0.5 * P.night * (fd - 0.3) / 0.7]);
    }
  }

  /* ---------- 車 ---------- */
  function drawCar(ctx, it) {
    var c = it.o, x = c.x + it.ox, z = c.z, d = Math.abs(cam.depth(x, 1, z));
    var hl = c.L / 2, hw = c.Wd / 2, dir = c.dir;
    var body = c.c;
    var y0 = 0.3, y1 = c.type === 'car' || c.type === 'taxi' ? 0.95 : c.Hh;
    var far = d > 220;
    if (c.type === 'truck') {
      /* トラック：前に運転席、うしろに白い荷台の箱 */
      var fr = x + dir * hl, cabB = fr - dir * 1.9, q0 = Math.min(fr, cabB), q1 = Math.max(fr, cabB);
      var bx0 = Math.min(x - dir * hl, cabB - dir * 0.15), bx1 = Math.max(x - dir * hl, cabB - dir * 0.15);
      var cabC = c.seed < 0.5 ? [0.24, 0.42, 0.7] : [0.88, 0.88, 0.86];
      /* カメラから遠いほうを先に */
      var cabFirst = Math.abs(cam.x - (q0 + q1) / 2) > Math.abs(cam.x - (bx0 + bx1) / 2);
      if (cabFirst) { abox(ctx, q0, q1, y0, 2.45, z - hw * 0.95, z + hw * 0.95, cabC, d); abox(ctx, bx0, bx1, 0.75, c.Hh, z - hw, z + hw, body, d); }
      else { abox(ctx, bx0, bx1, 0.75, c.Hh, z - hw, z + hw, body, d); abox(ctx, q0, q1, y0, 2.45, z - hw * 0.95, z + hw * 0.95, cabC, d); }
      if (!far) {
        /* 運転席の窓（前と横） */
        ctx.fillStyle = light.css([0.14, 0.17, 0.21], 0, 0, 0, d);
        ctx.beginPath();
        var sz2 = cam.z < z ? z - hw * 0.95 - 0.01 : z + hw * 0.95 + 0.01;
        quad(ctx, q0 + 0.25, 1.45, sz2, q1 - 0.25, 1.45, sz2, q1 - 0.25, 2.2, sz2, q0 + 0.25, 2.2, sz2);
        if ((cam.x - fr) * dir > 0) { var fx2 = fr + dir * 0.01; quad(ctx, fx2, 1.4, z - hw * 0.8, fx2, 1.4, z + hw * 0.8, fx2, 2.2, z + hw * 0.8, fx2, 2.2, z - hw * 0.8); }
        ctx.fill();
      }
    } else abox(ctx, x - hl, x + hl, y0, y1, z - hw, z + hw, body, d);
    if (c.type === 'car' || c.type === 'taxi') {
      /* 屋根と窓（客室） */
      var cx0 = x - hl * 0.55 * dir + (dir > 0 ? -0.2 : 0.2), cx1 = cx0 + dir * c.L * 0.5;
      var a0 = Math.min(cx0, cx1), a1 = Math.max(cx0, cx1);
      if (!far) abox(ctx, a0, a1, y1, 1.5, z - hw * 0.9, z + hw * 0.9, [0.16, 0.19, 0.23], d);
      if (!far && cam.y > 1.5) {
        ctx.fillStyle = light.css(body, 0, 1, 0, d);
        ctx.beginPath(); quad(ctx, a0 + 0.15, 1.5, z - hw * 0.8, a1 - 0.15, 1.5, z - hw * 0.8, a1 - 0.15, 1.5, z + hw * 0.8, a0 + 0.15, 1.5, z + hw * 0.8); ctx.fill();
      }
    } else if (!far && c.type === 'bus') {
      /* バスの窓の帯 */
      var sz = cam.z < z ? z - hw - 0.01 : z + hw + 0.01;
      ctx.fillStyle = P.night > 0.3 ? light.emit(SHOP, d, 0.95, 1) : light.css([0.15, 0.2, 0.26], 0, 0, cam.z < z ? -1 : 1, d);
      ctx.beginPath(); quad(ctx, x - hl + 0.8, 1.4, sz, x + hl - 1.2, 1.4, sz, x + hl - 1.2, 2.5, sz, x - hl + 0.8, 2.5, sz); ctx.fill();
      ctx.fillStyle = light.css([0.25, 0.6, 0.4], 0, 0, cam.z < z ? -1 : 1, d);
      ctx.beginPath(); quad(ctx, x - hl, 0.75, sz, x + hl, 0.75, sz, x + hl, 1.05, sz, x - hl, 1.05, sz); ctx.fill();
    }
    /* 夜：前の白い光と、うしろの赤い光 */
    if (P.night > 0.15 && !c.park) {
      var fx = x + dir * hl, bx = x - dir * hl, k = cam.f / Math.max(1, d), s = 2.5 + 1.5 * k, fa = P.night / (1 + d / 160);
      if (cam.p(fx, 0.75, z)) MR.glowAt(ctx, cam.sx, cam.sy, s * 1.3, '#fff2d0', 0.8 * fa);
      if (cam.p(bx, 0.85, z)) MR.glowAt(ctx, cam.sx, cam.sy, s, '#ff3020', 0.7 * fa);
    }
  }
})(window);
