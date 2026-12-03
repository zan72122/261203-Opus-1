/* 輪転印刷機 — デリバリー：断裁された紙がテープで運ばれ、減速してパイル（パレットの上）に積まれる。
   刷りはじめの紙（インキが回りきっていない）は損紙として手前の箱へ。パイルがいっぱいになると、ローラーコンベヤで横へ送られて並ぶ。
   カッターを止めると、紙は切られずに長い帯のまま流れて、パイルの上にじゃばらに積もる（さわると片づく）。
   パイルは「紙の山」と「じゃばら」の重なり（下から順に）でできている。 */
(function (g) {
  'use strict';
  var RP = g.RP, U = RP.U, cam = RP.cam, D = RP.draw, W = RP.web, A = RP.art, LY = RP.layout;
  var DL = RP.del = {};
  var TOPY = 1.02, PH = 0.14, HS = 0.0095;       /* パイルの上の高さ・パレットの高さ・1枚の厚み（見た目） */
  var XT = 23.25, XP0 = 23.3, XP1 = 24.0;         /* テープの終わり・パイルの位置 */
  var BIN = { x0: 21.95, x1: 22.85, z0: -1.55, z1: -0.85, h: 0.55 };
  var SLOT0 = 24.75, SLOTW = 1.05;
  var FOLD = 0.7, FH = 0.012;                     /* じゃばらの1折りの長さ・厚み */
  var MAXH = TOPY - PH - 0.01;
  DL.FULL = Math.floor(MAXH / HS);

  DL.reset = function () {
    DL.sheets = [];
    DL.lastS = undefined;
    DL.segs = [];            /* いまのパイル（下から）：{t:'s', n, top, g:[0,0,0]} / {t:'h', len, rec} */
    DL.rack = 0; DL.rackTop = null;
    DL.waste = 0;
    DL.good = 0;
    DL.top = null;
    DL.done = [];            /* 送り出したパイル { x, segs, grade } */
    DL.change = 0;
    DL.newPal = 1;
    DL.jog = 0;
    DL.landT = 0; DL.landG = 0;
    DL.knife = 1; DL.knifeA = 1;   /* カッター：1＝切る、0＝切らない */
    DL.rib = null;           /* 流れている紙の帯 { s0, s1 } */
    DL.flyOff = [];          /* 片づけで飛んでいく、じゃばら */
  };

  function segH(sg) { return sg.t === 's' ? sg.n * HS : Math.max(FH, Math.floor(sg.len / FOLD) * FH + FH); }
  function pileH(segs) { var h = 0; for (var i = 0; i < segs.length; i++) h += segH(segs[i]); return h; }
  DL.pileH = function () { return pileH(DL.segs); };
  function topSeg() { return DL.segs[DL.segs.length - 1]; }
  DL.heap = function () { for (var i = DL.segs.length - 1; i >= 0; i--) if (DL.segs[i].t === 'h') return DL.segs[i]; return null; };

  /* カッター：さわると止める／動かす */
  DL.toggleKnife = function () {
    DL.knife = DL.knife ? 0 : 1;
    RP.audio.knife(DL.knife);
    if (DL.knife && DL.rib && DL.rib.s1 === null) DL.rib.s1 = W.feed - W.len;
    return DL.knife;
  };

  var DROP = XP1 - LY.cut.x;           /* カッターから、じゃばらに落ちる所まで */
  /* 紙を切る：カッターを通ったページの切れ目ごとに1枚 */
  DL.cut = function () {
    var L = W.L, s1 = W.feed - W.len, s0 = DL.lastS === undefined ? s1 : DL.lastS;
    DL.lastS = Math.max(s0, s1);
    if (!DL.knife) {
      if (!DL.rib) DL.rib = { s0: Math.floor(s0 / L) * L, s1: null, taken: 0 };
      return;
    }
    var pA = Math.floor(s0 / L) + 1, pB = Math.floor(s1 / L);
    for (var p = pA; p <= pB; p++) {
      var q = p - 1;
      if (DL.rib && q * L < (DL.rib.s1 === null ? s1 : DL.rib.s1)) continue;   /* 帯の一部 */
      var rec = A.copyRec(W.rec(q)), j = A.judge(rec);
      var waste = !rec.hit || rec.ramp;
      var lead = LY.cut.x + L + (s1 - p * L);
      DL.sheets.push({ p: q, rec: rec, kind: j.kind, grade: j.grade, waste: waste, x: lead, y: W.y + 0.004, z: 0, st: 0, t: 0, v: W.v * 1.15 });
      RP.audio.cut();
    }
  };

  /* 帯：カッターからの頭と尾の位置（m） */
  function ribSpan() {
    var r = DL.rib; if (!r) return null;
    var cutS = W.feed - W.len;
    var head = cutS - r.s0;                       /* 頭がカッターからどれだけ進んだか */
    var tail = r.s1 === null ? 0 : cutS - r.s1;
    return { head: head, tail: tail };
  }

  DL.update = function (dt) {
    var v = W.v, i, s;
    DL.jog += dt * (8 + v * 4) * (v > 0.05 ? 1 : 0);
    DL.knifeA = U.toward(DL.knifeA, DL.knife, dt * 4);
    /* 帯がじゃばらに積もる */
    var sp = ribSpan();
    if (sp) {
      var into = Math.max(0, sp.head - DROP) - Math.max(0, sp.tail - DROP);
      var hp = DL.heapNow;
      if (into > 0.001) {
        if (!hp) { hp = { t: 'h', len: 0, rec: null }; DL.segs.push(hp); DL.heapNow = hp; }
        hp.len = Math.max(0, into - DL.rib.taken);
        var pq = Math.floor((W.feed - W.len - DROP) / W.L);
        hp.rec = A.copyRec(W.rec(pq));
        if (hp.len > 4 && !hp.told) { hp.told = 1; RP.game.event && RP.game.event('ribbon', hp.rec); }
        if (hp.len > 18 && DL.knife === 0) DL.toggleKnife();     /* 積もりすぎたら、ひとりでに切りはじめる */
      }
      if (DL.rib.s1 !== null && sp.tail >= DROP) { DL.rib = null; DL.heapNow = null; }
    }
    for (i = DL.sheets.length - 1; i >= 0; i--) {
      s = DL.sheets[i];
      if (s.st === 0) {
        /* テープの上：紙より少し速く、終わりに近づくと減速 */
        var spd = v * 1.15;
        if (s.waste && s.x > 22.75) { s.st = 2; s.t = 0; s.x0 = s.x; continue; }
        if (s.x > 23.45) spd = Math.min(spd, Math.max(0.35, (XP1 - s.x) * 9));
        if (v < 0.02 && s.x < 23.45) spd = 0;
        s.v = spd; s.x += spd * dt;
        var u = U.sat((s.x - (XT + W.L - 0.05)) / (XP1 - (XT + W.L - 0.05)));
        s.y = U.lerp(W.y + 0.004, TOPY + 0.004, u);
        if (s.x >= XP1 - 0.004) { land(s); DL.sheets.splice(i, 1); }
      } else if (s.st === 2) {
        /* 損紙：手前の箱へ落ちる */
        s.t += dt * (0.9 + Math.min(2, v * 0.6));
        var k = U.sat(s.t);
        s.x = U.lerp(s.x0, (BIN.x0 + BIN.x1) / 2 + 0.35, k);
        s.y = U.lerp(W.y, 0.12 + Math.min(0.32, DL.waste * 0.004), k * k);
        s.z = U.lerp(0, (BIN.z0 + BIN.z1) / 2, U.easeInOut(k));
        if (k >= 1) { DL.waste++; DL.sheets.splice(i, 1); }
      }
    }
    /* パイル交換 */
    if (DL.change > 0) {
      DL.change += dt;
      var mv = U.sat((DL.change - 0.6) / 2.4);
      DL.moving.x = U.lerp(XP0 - 0.05, DL.moving.tx, U.easeInOut(mv));
      if (DL.change > 3.0) {
        DL.newPal = U.sat((DL.change - 3.0) / 1.6);
        if (DL.newPal >= 1) { DL.change = 0; DL.segs = DL.rack > 0 ? [{ t: 's', n: DL.rack, top: DL.rackTop, g: [0, 0, 0] }] : []; DL.rack = 0; }
      }
    } else if (pileH(DL.segs) >= MAXH && !DL.rib) startChange();
    for (i = 0; i < DL.done.length; i++) {
      var d = DL.done[i]; if (d === DL.moving && DL.change > 0) continue;
      d.x = U.approach(d.x, SLOT0 + i * SLOTW, 2, dt);
    }
    for (i = DL.flyOff.length - 1; i >= 0; i--) { var f = DL.flyOff[i]; f.t += dt; if (f.t > 0.9) { DL.waste += 3; DL.flyOff.splice(i, 1); } }
    DL.landT = Math.max(0, DL.landT - dt);
  };
  function land(s) {
    DL.good++;
    DL.top = s;
    DL.landT = 0.25; DL.landG = s.grade;
    RP.audio.land(s.grade);
    RP.game.event && RP.game.event('land', s);
    if (DL.change > 0 && DL.newPal < 1) { DL.rack++; DL.rackTop = s; return; }
    var ts = topSeg();
    if (!ts || ts.t !== 's') { ts = { t: 's', n: 0, top: s, g: [0, 0, 0] }; DL.segs.push(ts); }
    ts.n++; ts.top = s; ts.g[s.grade]++;
  }
  /* 今のパイルを送り出す（夕方にも使う） */
  function startChange() {
    if (!DL.segs.length || DL.change > 0) return;
    var g3 = [0, 0, 0];
    DL.segs.forEach(function (sg) { if (sg.t === 's') for (var k = 0; k < 3; k++) g3[k] += sg.g[k]; });
    var tot = g3[0] + g3[1] + g3[2], grade = tot === 0 ? -1 : g3[2] >= tot * 0.6 ? 2 : (g3[2] + g3[1]) >= tot * 0.6 ? 1 : 0;
    var pile = { x: XP0 - 0.05, segs: DL.segs, grade: grade, tx: SLOT0 };
    if (DL.done.length >= 4) DL.done.pop();
    DL.done.unshift(pile);
    DL.moving = pile;
    DL.change = 0.001; DL.newPal = 0; DL.segs = []; DL.rack = 0; DL.heapNow = null;
    RP.audio.roll();
  }
  DL.shipNow = function () { if (!DL.rib) startChange(); };

  /* じゃばらを片づける（さわるたびに少しずつ） */
  DL.tidyHeap = function () {
    var hp = DL.heap(); if (!hp) return false;
    var take = Math.min(hp.len, FOLD * 4);
    hp.len -= take;
    if (hp === DL.heapNow && DL.rib) DL.rib.taken += take;
    DL.flyOff.push({ t: 0, x: XP0 + 0.35, y: TOPY, rec: hp.rec });
    if (hp.len < FOLD * 0.5) { DL.segs.splice(DL.segs.indexOf(hp), 1); if (DL.heapNow === hp) DL.heapNow = null; merge(); RP.game.event && RP.game.event('tidy'); }
    RP.audio.pull();
    return true;
  };
  function merge() {
    for (var i = DL.segs.length - 1; i > 0; i--) {
      var a = DL.segs[i - 1], b = DL.segs[i];
      if (a.t === 's' && b.t === 's') { a.n += b.n; a.top = b.top; for (var k = 0; k < 3; k++) a.g[k] += b.g[k]; DL.segs.splice(i, 1); }
    }
  }
  /* 見本：いちばん上の紙 */
  DL.topSheet = function () {
    var ts = topSeg();
    if (ts && ts.t === 's') return ts.top;
    if (ts && ts.t === 'h') return { rec: ts.rec, kind: 'ribbon', grade: 1 };
    return DL.top;
  };

  /* ---------- さわる所 ---------- */
  DL.hits = function (list) {
    var b, i;
    /* カッター */
    b = D.sbox(21.02, 21.7, 0.6, 2.05, -0.75, 0.78, 6);
    list.push({ pri: 32, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, kind: 'knife', down: function () { DL.toggleKnife(); } });
    /* じゃばら */
    var hp = DL.heap();
    if (hp) {
      var hb = TOPY - pileH(DL.segs), hh = pileH(DL.segs);
      b = D.sbox(XP0 - 0.1, XP1 + 0.25, hb, TOPY + 0.15, -0.6, 0.6, 12);
      list.push({ pri: 45, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, kind: 'heap', down: function () { DL.tidyHeap(); } });
    }
    /* パイル（見本を取る） */
    b = D.sbox(XP0 - 0.15, XP1 + 0.15, 0, TOPY + 0.12, -0.6, 0.6, 10);
    list.push({ pri: 30, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, kind: 'pile', sheet: DL.topSheet() });
    for (i = 0; i < DL.done.length; i++) (function (d) {
      var h = pileH(d.segs);
      var bb = D.sbox(d.x - 0.05, d.x + 0.75, 0.1, 0.1 + PH + h + 0.05, -0.6, 0.6, 6);
      var ts = d.segs[d.segs.length - 1];
      list.push({ pri: 28, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, kind: 'pile', sheet: ts ? (ts.t === 's' ? ts.top : { rec: ts.rec, kind: 'ribbon', grade: 1 }) : null });
    })(DL.done[i]);
  };

  /* ---------- 描く ---------- */
  function sheetImg(s, blur) {
    var set = W.set;
    if (!blur && !s.waste) return A.pageHi(set, s.rec);
    return A.page(set, s.rec, blur);
  }
  function drawSheetFlat(ctx, s, x0, x1, y, z0, z1, blur) {
    var img = sheetImg(s, blur), iw = img.width, ih = img.height;
    D.texFlat(ctx, img, 0, 0, iw, ih, x0, x1, y, z0, z1);
  }
  /* 紙の山の一段（手前の面に紙のはしのしま） */
  function sideFace(ctx, x0, x1, yb, yt) {
    var L = RP.light.c;
    if (cam.x < x0 || cam.x > x1) {
      var xs = cam.x < x0 ? x0 : x1;
      ctx.fillStyle = U.lit([0.9, 0.89, 0.86], 0.78, L);
      ctx.beginPath(); D.side(ctx, xs, yb, yt, -0.5, 0.5); ctx.fill();
    }
  }
  function stackFront(ctx, x0, x1, yb, yt, img) {
    var L = RP.light.c, z0 = -0.5;
    var ax = cam.sx(x0, z0), bx = cam.sx(x1, z0), ay = cam.sy(yt, z0), by = cam.sy(yb, z0);
    if (by - ay < 0.3) return;
    ctx.drawImage(img, 0, img.height - 3, img.width, 2, ax, ay, bx - ax, by - ay);
    ctx.fillStyle = U.lit([0.96, 0.95, 0.93], 1, L, 0.5);
    ctx.fillRect(ax, ay, bx - ax, by - ay);
    if (by - ay > 6) {
      ctx.strokeStyle = 'rgba(80,80,80,0.10)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (var yy = ay + 2; yy < by; yy += 3) { ctx.moveTo(ax, yy); ctx.lineTo(bx, yy); }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(ax, ay, bx - ax, Math.max(1, (by - ay) * 0.04));
  }
  /* じゃばらの一段：手前に折り返しの輪が交互に見える */
  function heapFront(ctx, x0, x1, yb, yt, sg) {
    var L = RP.light.c, z0 = -0.5, n = Math.max(1, Math.floor(sg.len / FOLD) + 1), k = cam.k(z0);
    var img = sg.rec ? A.page(W.set, sg.rec, 0) : null;
    for (var i = 0; i < n; i++) {
      var y0 = yb + (yt - yb) * i / n, y1 = yb + (yt - yb) * (i + 1) / n, right = i % 2 === 0;
      var xa = right ? x0 - 0.02 : x0 + 0.06, xb = right ? x1 + 0.06 : x1 - 0.02;
      ctx.fillStyle = U.lit([0.95, 0.94, 0.92], i % 2 ? 0.9 : 1, L);
      ctx.beginPath(); D.rectZ(ctx, xa, y0, xb, y1, z0); ctx.fill();
      if (img) { ctx.globalAlpha = 0.55; ctx.drawImage(img, 0, (i * 37) % (img.height - 4), img.width, 3, cam.sx(xa, z0), cam.sy(y1, z0), (xb - xa) * k, Math.max(1, (y1 - y0) * k * 0.6)); ctx.globalAlpha = 1; }
      /* 折り返しの輪 */
      var ex = right ? xb : xa, cy = cam.sy((y0 + y1) / 2, z0), r = Math.max(1, (y1 - y0) * k * 0.5);
      ctx.fillStyle = U.lit([0.93, 0.92, 0.9], 0.85, L);
      ctx.beginPath(); ctx.ellipse(cam.sx(ex, z0), cy, r * 0.8, r, 0, right ? -Math.PI / 2 : Math.PI / 2, right ? Math.PI / 2 : Math.PI * 1.5); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cam.sx(xa, z0), cam.sy(y0, z0)); ctx.lineTo(cam.sx(xb, z0), cam.sy(y0, z0)); ctx.stroke();
    }
  }
  /* パイル全体（下から段ごと）。いちばん上の段だけ上の面を描く */
  function drawSegs(ctx, x0, x1, yb, segs, isMain) {
    var y = yb, i;
    for (i = 0; i < segs.length; i++) {
      var sg = segs[i], h = segH(sg);
      if (h > 0.0005) {
        sideFace(ctx, x0, x1, y, y + h);
        if (sg.t === 's') { if (sg.top) stackFront(ctx, x0, x1, y, y + h, A.page(W.set, sg.top.rec, 0)); }
        else heapFront(ctx, x0, x1, y, y + h, sg);
      }
      y += h;
    }
    var ts = segs[segs.length - 1];
    if (!ts) return y;
    if (ts.t === 's' && ts.top) drawSheetFlat(ctx, ts.top, x0, x1, y, -0.5, 0.5, 0);
    else if (ts.t === 'h' && ts.rec) {
      /* じゃばらの上：少しななめの紙 */
      var img = A.page(W.set, ts.rec, 0);
      D.texFlat(ctx, img, 0, 0, img.width, img.height, x0 + 0.03, x1 + 0.03, y, -0.5, 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); D.flat(ctx, x0 + 0.03, x1 + 0.03, y + 0.001, -0.5, 0.5); ctx.fill();
    }
    return y;
  }
  function pallet(ctx, x0, x1, y, z0, z1) {
    var wood = [0.72, 0.56, 0.36];
    D.box(ctx, x0, x1, y + PH - 0.025, y + PH, z0, z1, wood, { kf: 0.85, ks: 0.7 });
    for (var i = 0; i < 3; i++) {
      var bx = x0 + (x1 - x0) * (i / 2) * 0.86, w = (x1 - x0) * 0.14;
      D.box(ctx, bx, bx + w, y + 0.025, y + PH - 0.025, z0, z1, wood, { kf: 0.75, ks: 0.6 });
    }
    D.box(ctx, x0, x1, y, y + 0.025, z0, z1, wood, { kf: 0.8 });
  }
  /* 出来の旗（大成功＝金の星、ふつう＝銀の丸） */
  function flag(ctx, x, y, z, grade) {
    if (grade < 1) return;
    var k = cam.k(z), sx = cam.sx(x, z), sy = cam.sy(y, z), h = 0.32 * k;
    ctx.strokeStyle = '#6b6f73'; ctx.lineWidth = Math.max(1, 0.012 * k);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - h); ctx.stroke();
    var col = grade === 2 ? '#ffc928' : '#d9dde2', r = 0.07 * k;
    ctx.fillStyle = col;
    ctx.beginPath();
    if (grade === 2) { for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(sx + rr * Math.cos(a), sy - h + rr * Math.sin(a)); } ctx.closePath(); }
    else ctx.arc(sx, sy - h, r * 0.75, 0, U.TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  }

  /* テープの台・パイル・リフト・ジョガー */
  DL.drawMain = function (ctx) {
    var L = RP.light.c, i, s;
    D.box(ctx, 23.14, 23.2, 0, 1.5, 0.7, 0.76, [0.36, 0.46, 0.6]);
    D.box(ctx, 24.18, 24.24, 0, 1.5, 0.7, 0.76, [0.36, 0.46, 0.6]);
    D.box(ctx, 23.14, 24.24, 1.44, 1.5, 0.7, 0.76, [0.36, 0.46, 0.6]);
    var tx0 = 21.7, ty = W.y - 0.025;
    D.box(ctx, tx0, XT, ty - 0.09, ty - 0.02, -0.6, 0.6, [0.36, 0.46, 0.6], { kt: 1.0 });
    D.box(ctx, tx0 + 0.3, tx0 + 0.4, 0, ty - 0.09, -0.55, -0.45, FRAMEc());
    D.box(ctx, XT - 0.3, XT - 0.2, 0, ty - 0.09, -0.55, -0.45, FRAMEc());
    ctx.fillStyle = U.lit([0.18, 0.19, 0.2], 1, L);
    var ph = (W.feed * 1.15) % 0.12;
    for (i = 0; i < 6; i++) { var z = -0.48 + i * 0.19; ctx.beginPath(); D.flat(ctx, tx0, XT, ty, z, z + 0.07); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    for (i = 0; i < 6; i++) { var z2 = -0.48 + i * 0.19; for (var xx = tx0 + ph; xx < XT; xx += 0.12) D.flat(ctx, xx, xx + 0.015, ty + 0.001, z2, z2 + 0.07); }
    ctx.fill();
    /* パレットとパイル */
    var h = pileH(DL.segs), palY = TOPY - h - PH;
    if (DL.change > 0) {
      var zIn = U.lerp(-2.4, 0, U.easeInOut(U.sat((DL.change - 1.4) / 1.6)));
      var up = DL.newPal, newY = U.lerp(0, TOPY - PH, U.easeInOut(up));
      pallet(ctx, XP0 - 0.05, XP1 + 0.05, newY, -0.55 + zIn, 0.55 + zIn);
      ctx.fillStyle = U.lit([0.75, 0.77, 0.8], 1, L);
      if (up < 1) for (i = 0; i < 5; i++) { var bz = -0.45 + i * 0.22; ctx.beginPath(); D.flat(ctx, XP0 - 0.1, XP1 + 0.08, TOPY - 0.005, bz, bz + 0.035); ctx.fill(); }
      if (DL.rack > 0 && DL.rackTop) drawSegs(ctx, XP0, XP1, TOPY - DL.rack * HS, [{ t: 's', n: DL.rack, top: DL.rackTop, g: [0, 0, 0] }]);
    } else {
      D.box(ctx, XP0 - 0.1, XP1 + 0.1, palY - 0.05, palY, -0.6, 0.6, [0.4, 0.42, 0.45]);
      pallet(ctx, XP0 - 0.05, XP1 + 0.05, palY, -0.55, 0.55);
      drawSegs(ctx, XP0, XP1, palY + PH, DL.segs, true);
    }
    /* 切られずに流れる帯 */
    var sp = ribSpan();
    if (sp && sp.tail < DROP) {
      var cx = LY.cut.x, a = Math.max(0, sp.tail), b = Math.min(sp.head, XT - cx);
      if (b > a) W.drawPiece(ctx, { x0: cx, y0: W.y + 0.004, ux: 1, uy: 0, l0: W.len, len: 10 }, W.len + a, W.len + b, 0.02);
      if (sp.head > XT - cx) {
        var x0 = XT, y0 = W.y + 0.004, x1 = XP1, y1 = TOPY + 0.01, dx = x1 - x0, dy = y1 - y0, ll = Math.sqrt(dx * dx + dy * dy);
        var a2 = Math.max(a, XT - cx), b2 = Math.min(sp.head, DROP);
        if (b2 > a2) W.drawPiece(ctx, { x0: x0, y0: y0, ux: dx / ll, uy: dy / ll, l0: W.len + (XT - cx), len: ll }, W.len + a2, W.len + b2, 0.04);
      }
    }
    /* 飛んでくる紙（古いものから） */
    for (i = 0; i < DL.sheets.length; i++) {
      s = DL.sheets[i];
      if (s.st !== 0) continue;
      var sb = 0, px = s.v * (1 / 60) * A.TW / W.L;
      for (var bb = 1; bb < A.BLUR.length; bb++) if (A.BLUR[bb] <= px * 0.75 + 0.5) sb = bb;
      if (s.waste) sb = 0;
      drawSheetFlat(ctx, s, s.x - W.L, s.x, s.y, -0.5, 0.5, sb);
    }
    D.box(ctx, XP1 + 0.015, XP1 + 0.035, TOPY - 0.05, TOPY + 0.05, -0.48, 0.48, [0.42, 0.45, 0.5], { kt: 0.9 });
    D.box(ctx, 23.14, 23.2, 0, 0.95, -0.82, -0.76, [0.36, 0.46, 0.6]);
    D.box(ctx, 24.18, 24.24, 0, 1.5, -0.82, -0.76, [0.36, 0.46, 0.6]);
    /* 着地したときの小さな風（紙の粉）、大成功はきらっと */
    if (DL.landT > 0 && W.v > 0.3) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.08 * DL.landT / 0.25).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(cam.sx(XP1, -0.1), cam.sy(TOPY + 0.05, -0.1), 0.35 * cam.k(-0.1), 0.08 * cam.k(-0.1), 0, 0, U.TAU); ctx.fill();
      if (DL.landG === 2) {
        var q = 1 - DL.landT / 0.25, sx = cam.sx(XP0 + 0.5, -0.3), sy = cam.sy(TOPY + 0.08, -0.3), r = (6 + 14 * q);
        ctx.strokeStyle = 'rgba(255,236,150,' + (1 - q).toFixed(3) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx - r, sy); ctx.lineTo(sx + r, sy); ctx.moveTo(sx, sy - r); ctx.lineTo(sx, sy + r); ctx.stroke();
      }
    }
    /* 片づけたじゃばら（箱へ飛ぶ） */
    for (i = 0; i < DL.flyOff.length; i++) {
      var f = DL.flyOff[i], kq = U.easeInOut(f.t / 0.9);
      var fx = U.lerp(f.x, (BIN.x0 + BIN.x1) / 2, kq), fy = U.lerp(f.y, 0.4, kq) + Math.sin(Math.PI * kq) * 0.8, fz = U.lerp(0, (BIN.z0 + BIN.z1) / 2, kq);
      D.box(ctx, fx - 0.25, fx + 0.25, fy, fy + 0.12, fz - 0.3, fz + 0.3, [0.95, 0.94, 0.9], { kf: 0.95, kt: 1.02 });
    }
  };
  function FRAMEc() { return [0.27, 0.29, 0.31]; }

  /* カッターの合図灯（切らないときはだいだい色が点滅） */
  DL.knifeLamp = function () { return DL.knife ? 0 : (0.5 + 0.5 * Math.sin(RP.game.t * 6)); };

  /* 損紙の箱（手前）と、落ちていく紙 */
  DL.drawWaste = function (ctx) {
    var L = RP.light.c, b = BIN, i, s;
    var col = [0.3, 0.5, 0.75];
    D.box(ctx, b.x0, b.x1, 0.06, b.h, b.z1 - 0.03, b.z1, col, { kf: 0.7 });
    ctx.fillStyle = U.lit([0.2, 0.3, 0.42], 1, L); ctx.beginPath(); D.flat(ctx, b.x0, b.x1, 0.08, b.z0, b.z1); ctx.fill();
    var n = Math.min(80, DL.waste), hh = 0.08 + n * 0.004;
    if (n > 0) {
      ctx.fillStyle = U.lit([0.92, 0.9, 0.86], 1, L);
      ctx.beginPath(); D.flat(ctx, b.x0 + 0.04, b.x1 - 0.04, hh, b.z0 + 0.04, b.z1 - 0.04); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
      ctx.beginPath(); for (i = 0; i < Math.min(6, n); i++) { var yy = hh - i * 0.012; D.mv(ctx, b.x0 + 0.05, yy, b.z0 + 0.05 + i * 0.03); D.ln(ctx, b.x1 - 0.06, yy, b.z0 + 0.06 + i * 0.02); } ctx.stroke();
    }
    for (i = 0; i < DL.sheets.length; i++) {
      s = DL.sheets[i];
      if (s.st !== 2) continue;
      var k = U.sat(s.t), w = W.L * (1 - 0.15 * k);
      var img = A.page(W.set, s.rec, 0);
      D.texFlat(ctx, img, 0, 0, img.width, img.height, s.x - w, s.x, s.y + 0.05 * Math.sin(k * 3), s.z - 0.5 * (1 - 0.3 * k), s.z + 0.5 * (1 - 0.3 * k), 2);
    }
    D.box(ctx, b.x0, b.x0 + 0.03, 0.06, b.h, b.z0, b.z1, col);
    D.box(ctx, b.x1 - 0.03, b.x1, 0.06, b.h, b.z0, b.z1, col);
    D.box(ctx, b.x0, b.x1, 0.06, b.h, b.z0, b.z0 + 0.03, col, { kf: 0.95 });
    ctx.fillStyle = U.lit([0.15, 0.15, 0.16], 1, L);
    var wk = cam.k(b.z0);
    [b.x0 + 0.1, b.x1 - 0.1].forEach(function (x) { ctx.beginPath(); ctx.arc(cam.sx(x, b.z0 - 0.01), cam.sy(0.04, b.z0 - 0.01), 0.04 * wk, 0, U.TAU); ctx.fill(); });
  };

  /* できた山（ローラーコンベヤの上） */
  DL.drawDone = function (ctx) {
    var L = RP.light.c;
    D.box(ctx, 24.35, 29.2, 0, 0.1, -0.62, 0.62, [0.36, 0.38, 0.4], { kt: 0.9 });
    ctx.fillStyle = U.lit([0.75, 0.77, 0.8], 1, L);
    ctx.beginPath();
    for (var x = 24.45; x < 29.1; x += 0.16) D.flat(ctx, x, x + 0.06, 0.101, -0.6, 0.6);
    ctx.fill();
    var list = DL.done.slice().sort(function (a, b) { return Math.abs(b.x + 0.35 - cam.x) - Math.abs(a.x + 0.35 - cam.x); });
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (d === DL.moving && DL.change > 0 && DL.change < 0.6) continue;
      var x0 = d.x, x1 = d.x + 0.7, yb = 0.1;
      pallet(ctx, x0 - 0.05, x1 + 0.05, yb, -0.55, 0.55);
      var yt = drawSegs(ctx, x0, x1, yb + PH, d.segs);
      flag(ctx, x1 - 0.06, yt, -0.42, d.grade);
    }
  };
  DL.drawMoving = function (ctx) {
    if (!(DL.change > 0 && DL.change < 0.6) || !DL.moving) return;
    var d = DL.moving;
    pallet(ctx, d.x, d.x + 0.8, 0, -0.55, 0.55);
    drawSegs(ctx, d.x + 0.05, d.x + 0.75, PH, d.segs);
  };

  DL.objects = function () {
    return [
      { x0: 21.7, x1: 24.2, f: function (ctx) { DL.drawMoving(ctx); DL.drawMain(ctx); } },
      { x0: 24.35, x1: 29.2, f: DL.drawDone }
    ];
  };
  DL.TOPY = TOPY; DL.HS = HS; DL.XP0 = XP0; DL.XP1 = XP1; DL.BIN = BIN;
})(window);
