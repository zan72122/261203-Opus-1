/* メリーゴーラウンド — 回転木馬の本体（床・中心の柱・天井・飾り板・たれ幕・屋根・てっぺん・真ちゅうの柱・木馬・電球）
   実物に近い寸法（メートル）：床の半径 6.0、飾り板の半径 6.3、屋根のてっぺん約 9m。
   15 本の梁（スイープ）、3 列 × 15 = 45 頭。反時計回り（上から見て）に回る。 */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U, V = MG.view, cam = MG.cam, GL = MG.glow, HS = MG.horse;
  var C = MG.carousel = {};

  var RP = 6.0, PY = 0.42, PB = 0.1;
  var CR = 1.5, CT = 3.82;
  var CIY = 4.15, COY = 3.5, COR = 6.15;
  var RB = 6.3, RB0 = 3.5, RB1 = 4.35, VB = 3.16;
  var RFR = 1.2, RFY = 7.0, DRY = 7.55, DMY = 8.3;
  var NS = 15, NP = 30;
  var ROWS = [{ r: 5.3, s: 1.0, h: 1.06 }, { r: 4.25, s: 0.92, h: 1.0 }, { r: 3.2, s: 0.84, h: 0.95 }];
  C.K_BOB = 4;
  function ceilY(r) { return CIY + (COY - CIY) * (r - CR) / (COR - CR); }

  /* 色（明るさをかける前の、もとの色） */
  var COL = {
    wood: [0.62, 0.42, 0.27], woodLine: [0.3, 0.18, 0.1], skirt: [0.62, 0.1, 0.13],
    gold: [1.0, 0.76, 0.34], cream: [0.98, 0.92, 0.8], red: [0.74, 0.1, 0.14], teal: [0.1, 0.45, 0.47],
    ceilA: [0.98, 0.92, 0.8], ceilB: [0.55, 0.78, 0.78], mirror: [0.72, 0.78, 0.86],
    roofA: [0.78, 0.1, 0.14], roofB: [0.97, 0.93, 0.84], drum: [0.12, 0.42, 0.46], valA: [0.72, 0.1, 0.14], valB: [0.1, 0.38, 0.42]
  };

  var horses = [], items = [];
  var P = { x: 0, y: 0, d: 0, s: 0 }, Q = { x: 0, y: 0, d: 0, s: 0 }, R2 = { x: 0, y: 0, d: 0, s: 0 }, S2 = { x: 0, y: 0, d: 0, s: 0 };
  var pick = { i: 0, ie: 0, flip: false };
  var poleImg = [null, null];

  C.init = function () {
    horses.length = 0;
    var v = 0;
    for (var ri = 0; ri < ROWS.length; ri++) {
      for (var k = 0; k < NS; k++) {
        var row = ROWS[ri];
        horses.push({
          a: (k + 0.5) / NS * U.TAU + ri * 0.0, r: row.r, s: row.s, h: row.h, row: ri,
          v: (k * 3 + ri * 2 + (k >> 2)) % HS.NV, ph: (k % 2) * Math.PI + ri * 2.1, sx: 0, sy: 0, d: 0, hy: 0,
          idx: horses.length, k: k, hop: 0, hopV: 0, spin: 0, spinV: 0, face: 0, faceT: 0, faceD: 0, glow: 0
        });
        v++;
      }
    }
    poleImg[0] = makePole([0.2, 0.17, 0.2], [0.46, 0.39, 0.42], 0.1);
    poleImg[1] = makePole([0.62, 0.42, 0.14], [1.0, 0.92, 0.62], 1);
  };
  /* ねじれた真ちゅうの柱の絵（たて長） */
  function makePole(base, hi, k) {
    var W = 16, H = 512, c = U.canvas(W, H), x = c.getContext('2d');
    var gr = x.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, U.css(U.scale3(base, 0.35)));
    gr.addColorStop(0.3, U.css(hi));
    gr.addColorStop(0.45, U.css(U.mix3(base, hi, 0.5)));
    gr.addColorStop(0.8, U.css(U.scale3(base, 0.7)));
    gr.addColorStop(1, U.css(U.scale3(base, 0.3)));
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    /* ねじれのすじ */
    x.globalAlpha = 0.45 * k + 0.15;
    for (var y = -32; y < H + 32; y += 16) {
      x.strokeStyle = 'rgba(255,245,220,0.9)'; x.lineWidth = 2.2;
      x.beginPath(); x.moveTo(0, y + 10); x.lineTo(W, y); x.stroke();
      x.strokeStyle = 'rgba(40,20,10,0.8)'; x.lineWidth = 1.6;
      x.beginPath(); x.moveTo(0, y + 18); x.lineTo(W, y + 8); x.stroke();
    }
    return c;
  }

  /* ---------- 小道具 ---------- */
  /* かたむき：回転木馬の中心（地面）を軸に、左右へ傾ける（ゆさぶり・こわれたとき） */
  var tc = 1, ts = 0;
  function tproj(x, y, z, o) { return cam.proj(x * tc - y * ts, x * ts + y * tc, z, o); }
  C.tproj = tproj;
  function pw(r, a, y, o) { return tproj(Math.sin(a) * r, y, Math.cos(a) * r, o); }
  /* 4点の面がこちらを向いているか（画面での回り方） */
  function facing(a, b, c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0; }
  /* 面の上の [0,1]x[0,1] に描くための変形（左下 o、右下 u、左上 v） */
  function panelXf(ctx, o, u, v) {
    var d = V.dpr;
    ctx.setTransform((u.x - o.x) * d, (u.y - o.y) * d, (v.x - o.x) * d, (v.y - o.y) * d, o.x * d, o.y * d);
  }
  function resetXf(ctx) { ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); }
  function quad(ctx, a, b, c, d) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); }
  function cp(o) { return { x: o.x, y: o.y, d: o.d, s: o.s }; }

  /* ---------- 電球 ---------- */
  var L = null;  /* 明かりの状態（draw のたびに入る） */
  var bl = [];   /* 今描く電球のまとめ */
  /* 電球の点き方：明かりをつけた瞬間から、ぐるりと波のように点いていく（少しちらつく） */
  function level(grp, a) {
    if (L.onT < 0) return 0;
    var aa = ((a % U.TAU) + U.TAU) % U.TAU;
    var dl = grp * 0.12 + aa / U.TAU * 1.5, t = (L.onT - dl) / 0.16;
    if (t <= 0) return 0;
    if (t >= 1.6) return 1;
    var f = t < 1 ? t * (0.55 + 0.45 * Math.abs(Math.sin(t * 23 + aa * 7))) : 1 - 0.25 * Math.sin((t - 1) * 12) * (1.6 - t);
    return U.clamp(f, 0, 1);
  }
  var glints = [], gIdx = 0;
  function bulbHash(x, y, z) {
    var la = Math.atan2(x, z) - L.rot;
    var h = Math.sin(Math.round(la * 40) * 12.9898 + Math.round(y * 9) * 78.233) * 43758.5453;
    return h - Math.floor(h);
  }
  function addBulb(x, y, z, size, lv, ci) {
    if (lv > 0.001 && (L.outFrac > 0 || L.mode === 2)) {
      var hh = bulbHash(x, y, z);
      /* こわれたとき：いくつかの電球が消えている（直すと、また点く） */
      if (L.outFrac > 0 && hh < L.outFrac) lv *= L.relapse > 0 && hh > L.outFrac - 0.12 ? 0.5 + 0.5 * Math.sin(L.t * 40) : 0.04;
      /* きらきら：電球がひとつずつ、星のようにまたたく */
      if (L.mode === 2) {
        var tw = 0.5 + 0.5 * Math.sin(L.t * (2 + hh * 5) + hh * 60);
        lv *= 0.25 + 0.95 * tw * tw;
        if (tw > 0.985) ci = 0;
      }
    }
    tproj(x, y, z, P);
    var sz = Math.max(2.2, size * P.s);
    bl.push(P.x, P.y, sz, lv, ci);
    /* にぎやかなときに、ときどき星のようにきらめく電球 */
    gIdx++;
    var gk = Math.max(L.party, L.mode === 2 ? 0.7 : 0);
    if (gk > 0.05 && lv > 0.6) {
      var h = Math.sin(gIdx * 12.9898 + Math.floor(L.t * 7) * 78.233) * 43758.5453; h -= Math.floor(h);
      if (h < (L.mode === 2 ? 0.035 : 0.06)) glints.push(P.x, P.y, sz, ci, h / 0.06);
    }
  }
  function flushBulbs(ctx, offOnly) {
    var i, n = bl.length;
    /* 消えている電球（ガラス玉） */
    if (L.lit < 0.999) {
      ctx.globalAlpha = U.clamp(0.9 - 0.4 * L.dusk, 0.3, 0.9);
      for (i = 0; i < n; i += 5) {
        if (bl[i + 3] > 0.9) continue;
        var r = Math.max(1.2, bl[i + 2] * 0.16);
        ctx.drawImage(GL.off, bl[i] - r, bl[i + 1] - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < n; i += 5) {
      var lv = bl[i + 3]; if (lv < 0.02) continue;
      var sz = bl[i + 2];
      ctx.globalAlpha = lv > 1 ? 1 : lv;
      ctx.drawImage(GL.bulbs[bl[i + 4]], bl[i] - sz, bl[i + 1] - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    bl.length = 0;
  }
  /* にぎやかなとき：明るさの波と色 */
  function chase(i, n, grp) {
    var p = L.party; if (p <= 0.001) return 1;
    var ph = (i - L.step * (grp === 1 ? 1 : -1)) % 4; if (ph < 0) ph += 4;
    var on = ph < 2 ? 1.25 : 0.3;
    return 1 + p * (on - 0.78);
  }
  /* 色：にぎやかなときは 赤・こはく・緑・青・もも が並んで流れる */
  function chaseCol(i, grp) {
    var cs = [0, 2, 1, 3, 4, 5];
    if (L.mode === 1) {
      /* にじいろ：色が流れる（逆回りのときは逆に流れる） */
      var q = i + Math.floor(L.t * 5) * (L.w < 0 ? -1 : 1) + grp;
      q %= 5; if (q < 0) q += 5;
      return q + 1;
    }
    if (L.party < 0.3) return 0;
    var k = i + (grp === 3 ? Math.floor(L.step / 2) : grp === 2 ? -L.step : L.step);
    k %= 6; if (k < 0) k += 6;
    return cs[k];
  }

  /* 面の明るさ：dusk（夕方の空の光）と、明かり lit（電球の光）をまぜる */
  /* 毎フレーム同じ色の文字列を作りなおさないように、できた文字列をとっておく */
  var cssCache = new Map(), T0 = 1, T1 = 1, T2 = 1;
  function setTint() {
    /* 夕方は少し赤むらさき、夜は青く */
    T0 = 1.0 - 0.1 * L.dusk * (1 - L.lit); T1 = 0.9 + 0.1 * L.lit - 0.06 * (1 - L.lit); T2 = 0.95 + 0.05 * L.dusk * (1 - L.lit) - 0.12 * L.lit;
  }
  function shade(col, faceK, litK, extra) {
    var dk = (0.3 - 0.2 * L.dusk) * (0.55 + 0.45 * faceK);
    var lk = litK * (0.75 + 0.25 * faceK) * (1 + 0.12 * L.party) + (extra || 0);
    var k = dk + (lk - dk) * L.lit;
    var r = col[0] * k * T0 * 255, gg = col[1] * k * T1 * 255, b = col[2] * k * T2 * 255;
    r = r < 0 ? 0 : r > 255 ? 255 : r | 0; gg = gg < 0 ? 0 : gg > 255 ? 255 : gg | 0; b = b < 0 ? 0 : b > 255 ? 255 : b | 0;
    var key = (r << 16) | (gg << 8) | b, c = cssCache.get(key);
    if (!c) {
      if (cssCache.size > 6000) cssCache.clear();
      c = 'rgb(' + r + ',' + gg + ',' + b + ')'; cssCache.set(key, c);
    }
    return c;
  }

  /* ---------- 更新：木馬の位置 ---------- */
  /* bobPh：上下の位相（ふつうは 4×回転角。オルガンを別の速さにすると音楽にあわせる）、amp：上下のはば、tilt：かたむき */
  C.update = function (rot, bobPh, amp, tilt, dt) {
    if (bobPh === undefined) { bobPh = C.K_BOB * rot; amp = 0.17; tilt = 0; dt = 0; }
    tc = Math.cos(tilt || 0); ts = Math.sin(tilt || 0);
    for (var i = 0; i < horses.length; i++) {
      var h = horses[i], a = h.a + rot;
      h.wa = a;
      h.bob = Math.sin(bobPh + h.ph);
      /* はねる（さわったとき） */
      if (h.hopV || h.hop) {
        h.hopV -= 9.8 * dt; h.hop += h.hopV * dt;
        if (h.hop <= 0) { h.hop = 0; h.hopV = h.hopV < -1.2 ? -h.hopV * 0.3 : 0; }
      }
      /* くるりん（向きを1回転）・うしろ向き */
      if (h.spinV) { h.spin += h.spinV * dt; if (h.spin >= U.TAU) { h.spin = 0; h.spinV = 0; } }
      if (h.faceT !== undefined) {
        if (h.faceD > 0) h.faceD -= dt;
        else h.face = U.approach(h.face, h.faceT, 7, dt);
      }
      var lx = Math.sin(a) * h.r, lz = Math.cos(a) * h.r, ly = PY + h.h + amp * h.s * h.bob + h.hop;
      h.lx = lx; h.ly = ly; h.lz = lz;
      h.wx = lx * tc - ly * ts; h.wy = lx * ts + ly * tc; h.wz = lz;
    }
  };

  /* ---------- 描く ---------- */
  C.draw = function (ctx, state) {
    L = state; setTint();
    var rot = state.rot;
    var pm = MG.profMark || function () {};
    drawCeiling(ctx, rot); pm('ceiling');
    drawValance(ctx, rot, false);
    drawPlatform(ctx, rot); pm('platform');
    if (C.onFloor) C.onFloor(ctx);
    /* 奥から順に：木馬（と柱）と中心の柱 */
    items.length = 0;
    for (var i = 0; i < horses.length; i++) {
      var h = horses[i];
      cam.proj(h.wx, h.wy, h.wz, P);
      h.sx = P.x; h.sy = P.y; h.d = P.d; h.ss = P.s;
      items.push(h);
    }
    items.sort(function (a, b) { return b.d - a.d; });
    var colD = cam.z * cam.cp, colDrawn = false;
    for (i = 0; i < items.length; i++) {
      if (!colDrawn && items[i].d < colD) { drawColumn(ctx, rot); colDrawn = true; }
      drawHorse(ctx, items[i], rot);
    }
    if (!colDrawn) drawColumn(ctx, rot);
    pm('horses');
    drawRoof(ctx, rot); pm('roof');
    drawRounding(ctx, rot); pm('rounding');
    drawValance(ctx, rot, true); pm('valance');
    drawCupola(ctx, rot, state.t); pm('cupola');
    drawBloom(ctx); pm('bloom');
    drawMotes(ctx, rot);
    drawGlints(ctx); pm('glints');
  };
  function drawGlints(ctx) {
    if (!glints.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < glints.length; i += 5) {
      var sz = glints[i + 2] * (1.6 + 1.2 * glints[i + 4]);
      ctx.globalAlpha = U.clamp(Math.max(L.party, L.mode === 2 ? 0.7 : 0) * (0.55 + 0.45 * Math.sin(glints[i + 4] * 9 + L.t * 20)), 0, 1);
      ctx.drawImage(GL.star, glints[i] - sz, glints[i + 1] - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    glints.length = 0; gIdx = 0;
  }
  /* 舞う光のつぶ（にぎやかなとき、回転木馬のまわりをまわりながら昇る） */
  var motes = [], mrnd = U.rng(9);
  C.motes = motes;
  function drawMotes(ctx, rot) {
    var dt = L.dt || 0.016, i;
    if (L.party > 0.2 && motes.length < 90) {
      var n = Math.random() < L.party * 0.9 ? 2 : 0;
      for (i = 0; i < n; i++) motes.push({ r: mrnd.range(3.5, 8.5), a: mrnd() * U.TAU, y: mrnd.range(0.4, 3.0), vy: mrnd.range(0.25, 0.7), t: 0, life: mrnd.range(3.5, 6.5), ci: 1 + Math.floor(mrnd() * 5), ph: mrnd() * 6 });
    }
    if (!motes.length) { gIdx = 0; return; }
    ctx.globalCompositeOperation = 'lighter';
    for (i = motes.length - 1; i >= 0; i--) {
      var m = motes[i];
      m.t += dt; m.y += m.vy * dt; m.a += (L.w || 0) * 0.6 * dt + 0.05 * dt;
      if (m.t > m.life) { motes.splice(i, 1); continue; }
      var x = Math.sin(m.a) * m.r, z = Math.cos(m.a) * m.r;
      cam.proj(x, m.y, z, P);
      var a = Math.sin(Math.PI * m.t / m.life) * (0.6 + 0.4 * Math.sin(m.t * 7 + m.ph));
      var sz = Math.max(2.5, 0.13 * P.s);
      ctx.globalAlpha = U.clamp(a, 0, 1);
      ctx.drawImage(GL.bulbs[m.ci], P.x - sz, P.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* 天井（下から見える）：梁のあいだの板と、梁に並ぶ電球 */
  var ceilOrder = [];
  function drawCeiling(ctx, rot) {
    var n = NP, i, k;
    ceilOrder.length = 0;
    for (i = 0; i < n; i++) {
      var am = (i + 0.5) / n * U.TAU + rot;
      pw((CR + COR) / 2, am, ceilY((CR + COR) / 2), P);
      ceilOrder.push([P.d, i]);
    }
    ceilOrder.sort(function (a, b) { return b[0] - a[0]; });
    var pts = [];
    for (k = 0; k < n; k++) {
      i = ceilOrder[k][1];
      var a0 = i / n * U.TAU + rot, a1 = (i + 1) / n * U.TAU + rot;
      ctx.beginPath();
      for (var j = 0; j <= 3; j++) { pw(COR, a0 + (a1 - a0) * j / 3, COY, P); if (j) ctx.lineTo(P.x, P.y); else ctx.moveTo(P.x, P.y); }
      for (j = 3; j >= 0; j--) { pw(CR, a0 + (a1 - a0) * j / 3, CIY, P); ctx.lineTo(P.x, P.y); }
      ctx.closePath();
      ctx.fillStyle = shade(i % 2 ? COL.ceilB : COL.ceilA, 0.4, 0.95);
      ctx.fill();
      /* 板の中の飾り（金の線で囲んだ内側） */
      var am2 = (a0 + a1) / 2, da = (a1 - a0) * 0.32;
      ctx.beginPath();
      pw(COR - 0.45, am2 - da, ceilY(COR - 0.45), P); ctx.moveTo(P.x, P.y);
      pw(COR - 0.45, am2 + da, ceilY(COR - 0.45), P); ctx.lineTo(P.x, P.y);
      pw(CR + 1.0, am2 + da * 0.45, ceilY(CR + 1.0), P); ctx.lineTo(P.x, P.y);
      pw(CR + 1.0, am2 - da * 0.45, ceilY(CR + 1.0), P); ctx.lineTo(P.x, P.y);
      ctx.closePath();
      ctx.strokeStyle = shade(COL.gold, 0.5, 0.9); ctx.lineWidth = 1.2; ctx.stroke();
    }
    /* 梁（金）と電球 */
    ctx.lineCap = 'round';
    for (i = 0; i < NS; i++) {
      var a = i / NS * U.TAU + rot;
      pw(CR, a, CIY, P); pw(COR, a, COY, Q);
      ctx.strokeStyle = shade(COL.gold, 0.6, 1.0); ctx.lineWidth = Math.max(1.5, 0.1 * Q.s);
      ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); ctx.stroke();
      for (k = 0; k < 6; k++) {
        var r = 2.0 + k * 0.78;
        addBulb(Math.sin(a) * r, ceilY(r) - 0.05, Math.cos(a) * r, 0.24, level(2, a - rot) * L.lit * chase(k + i, 6, 2), (L.party > 0.5 && k % 2) || L.mode === 1 ? chaseCol(k + i, 2) : 0);
      }
    }
    flushBulbs(ctx);
  }

  /* たれ幕（飾り板の下の波形）：front=false は奥の内側、true は手前の外側 */
  function drawValance(ctx, rot, front) {
    var n = NP * 2, i, j;
    for (i = 0; i < n; i++) {
      var a0 = i / n * U.TAU + rot, a1 = (i + 1) / n * U.TAU + rot;
      pw(RB + 0.02, a0, RB0, P); pw(RB + 0.02, a1, RB0, Q); pw(RB + 0.02, a0, VB, R2);
      var f = facing(P, Q, R2);
      if (f !== front) continue;
      var col = i % 2 ? COL.valB : COL.valA, fk = front ? faceK(a0 + (a1 - a0) / 2) : 0.2;
      ctx.beginPath();
      ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y);
      for (j = 0; j <= 6; j++) {
        var u = 1 - j / 6, aa = a0 + (a1 - a0) * u, yy = RB0 - (RB0 - VB) * (0.55 + 0.45 * Math.sin(u * Math.PI));
        pw(RB + 0.02, aa, yy, S2); ctx.lineTo(S2.x, S2.y);
      }
      ctx.closePath();
      ctx.fillStyle = shade(col, fk, front ? 0.85 : 0.5);
      ctx.fill();
      if (front) {
        /* 金のふち */
        ctx.strokeStyle = shade(COL.gold, fk, 1.0); ctx.lineWidth = Math.max(1, 0.035 * P.s);
        ctx.beginPath();
        for (j = 0; j <= 6; j++) {
          var u2 = j / 6, a2 = a0 + (a1 - a0) * u2, y2 = RB0 - (RB0 - VB) * (0.55 + 0.45 * Math.sin(u2 * Math.PI)) + 0.03;
          pw(RB + 0.025, a2, y2, S2); if (j) ctx.lineTo(S2.x, S2.y); else ctx.moveTo(S2.x, S2.y);
        }
        ctx.stroke();
        /* つなぎ目の金の房 */
        pw(RB + 0.035, a0, RB0 - (RB0 - VB) * 0.55 - 0.05, S2);
        ctx.fillStyle = shade(COL.gold, fk, 1.05);
        ctx.beginPath(); ctx.ellipse(S2.x, S2.y, 0.035 * S2.s, 0.06 * S2.s, 0, 0, U.TAU); ctx.fill();
      }
    }
  }
  /* 外向きの面がどれだけこちらを向くか（0..1） */
  function faceK(a) {
    var nx = Math.sin(a), nz = Math.cos(a);
    var px = nx * RB, pz = nz * RB, dx = cam.x - px, dz = cam.z - pz, l = Math.sqrt(dx * dx + dz * dz);
    return U.sat((nx * dx + nz * dz) / l);
  }

  /* 床：板張り・金のふち・すその飾り */
  function drawPlatform(ctx, rot) {
    var n = 60, i;
    /* すそ（側面） */
    for (i = 0; i < n; i++) {
      var a0 = i / n * U.TAU + rot, a1 = (i + 1) / n * U.TAU + rot;
      pw(RP, a0, PB, P); pw(RP, a1, PB, Q); pw(RP, a0, PY, R2); pw(RP, a1, PY, S2);
      if (!facing(P, Q, R2)) continue;
      var fk = faceK((a0 + a1) / 2);
      quad(ctx, P, Q, S2, R2); ctx.fillStyle = shade(i % 2 ? COL.skirt : U.scale3(COL.skirt, 0.85), fk, 0.75); ctx.fill();
      ctx.strokeStyle = shade(COL.gold, fk, 0.9); ctx.lineWidth = Math.max(1, 0.03 * P.s);
      ctx.beginPath(); ctx.moveTo(R2.x, R2.y + 0.04 * P.s); ctx.lineTo(S2.x, S2.y + 0.04 * S2.s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(P.x, P.y - 0.04 * P.s); ctx.lineTo(Q.x, Q.y - 0.04 * Q.s); ctx.stroke();
      if (i % 2 === 0) {
        /* 小さな丸い鏡 */
        var am = (a0 + a1) / 2; pw(RP + 0.01, am, (PB + PY) / 2, P);
        ctx.fillStyle = L.lit > 0.3 ? 'rgba(255,236,200,' + (0.5 + 0.4 * L.lit).toFixed(2) + ')' : shade(COL.mirror, fk, 1);
        ctx.beginPath(); ctx.ellipse(P.x, P.y, 0.07 * P.s * (0.3 + 0.7 * fk), 0.07 * P.s, 0, 0, U.TAU); ctx.fill();
      }
    }
    /* 上面 */
    ctx.beginPath();
    for (i = 0; i <= 72; i++) { pw(RP, i / 72 * U.TAU, PY, P); if (i) ctx.lineTo(P.x, P.y); else ctx.moveTo(P.x, P.y); }
    ctx.closePath();
    ctx.fillStyle = shade(COL.wood, 0.7, 0.62); ctx.fill();
    ctx.save(); ctx.clip();
    /* 板のすじ（放射状）と輪 */
    ctx.strokeStyle = shade(COL.woodLine, 0.7, 0.6); ctx.lineWidth = 1; ctx.globalAlpha = 0.5;
    ctx.beginPath();
    for (i = 0; i < 48; i++) {
      var a = i / 48 * U.TAU + rot;
      pw(CR, a, PY, P); pw(RP, a, PY, Q); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.7;
    var rings = [2.7, 3.75, 4.8];
    for (var k = 0; k < rings.length; k++) {
      ctx.beginPath();
      for (i = 0; i <= 64; i++) { pw(rings[k], i / 64 * U.TAU, PY, P); if (i) ctx.lineTo(P.x, P.y); else ctx.moveTo(P.x, P.y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    /* 木馬の影（真上の電球から） */
    for (i = 0; i < horses.length; i++) {
      var h = horses[i];
      tproj(h.lx, PY, h.lz, P);
      var w = 0.95 * h.s * P.s, hh = w * Math.max(0.06, (cam.y - PY) / P.d) * 1.1;
      ctx.globalAlpha = 0.25 + 0.45 * L.lit;
      ctx.drawImage(GL.shadow, P.x - w, P.y - hh, w * 2, hh * 2);
    }
    ctx.globalAlpha = 1;
    /* 中心の柱のまわりのかげ */
    ctx.restore();
    /* 金のふち */
    ctx.strokeStyle = shade(COL.gold, 0.8, 1.0); ctx.lineWidth = Math.max(1.2, 0.05 * cam.F / 10);
    ctx.beginPath();
    for (i = -18; i <= 18; i++) { pw(RP, i / 36 * Math.PI * 1.15, PY, P); if (i > -18) ctx.lineTo(P.x, P.y); else ctx.moveTo(P.x, P.y); }
    ctx.stroke();
  }

  /* 中心の柱：鏡と絵の板が交互、金のわく、電球 */
  function drawColumn(ctx, rot) {
    var n = NS, i;
    for (i = 0; i < n; i++) {
      var a0 = i / n * U.TAU + rot, a1 = (i + 1) / n * U.TAU + rot;
      pw(CR, a0, PY, P); pw(CR, a1, PY, Q); pw(CR, a0, CIY, R2); pw(CR, a1, CIY, S2);
      if (!facing(P, Q, R2)) continue;
      var am = (a0 + a1) / 2, fk = faceK(am);
      quad(ctx, P, Q, S2, R2); ctx.fillStyle = shade(COL.gold, fk, 0.8); ctx.fill();
      panelXf(ctx, P, Q, R2);
      var t0 = (CT - PY) / (CIY - PY);
      /* 下の台 */
      ctx.fillStyle = shade(COL.red, fk, 0.7); ctx.fillRect(0, 0, 1, 0.07);
      /* 上の帯 */
      ctx.fillStyle = shade(COL.red, fk, 0.85); ctx.fillRect(0, t0, 1, 1 - t0);
      ctx.fillStyle = shade(COL.gold, fk, 1.0); ctx.fillRect(0, t0 - 0.012, 1, 0.012); ctx.fillRect(0, 0.97, 1, 0.03);
      /* 板 */
      if (i % 2 === 0) {
        /* 鏡：まわりの明かりが映る */
        mirror(ctx, 0.14, 0.12, 0.72, t0 - 0.2, am, 0);
      } else {
        ctx.fillStyle = shade(COL.teal, fk, 0.8);
        roundRect(ctx, 0.12, 0.1, 0.76, t0 - 0.16, 0.12); ctx.fill();
        /* 金の楕円の中に景色の絵 */
        ctx.fillStyle = shade(COL.gold, fk, 1.0);
        ctx.beginPath(); ctx.ellipse(0.5, 0.48, 0.3, 0.2, 0, 0, U.TAU); ctx.fill();
        var g2 = ctx.createLinearGradient(0, 0.65, 0, 0.3);
        g2.addColorStop(0, shade([0.55, 0.75, 0.95], fk, 0.9)); g2.addColorStop(0.55, shade([0.85, 0.9, 0.95], fk, 0.95));
        g2.addColorStop(0.56, shade([0.35, 0.6, 0.3], fk, 0.85)); g2.addColorStop(1, shade([0.25, 0.45, 0.22], fk, 0.8));
        ctx.fillStyle = g2;
        ctx.beginPath(); ctx.ellipse(0.5, 0.48, 0.25, 0.165, 0, 0, U.TAU); ctx.fill();
      }
      resetXf(ctx);
      /* 電球：わくのつなぎめに縦に3つ、上の帯に1つ */
      var lv = level(1, a0 - rot) * L.lit;
      var rc = L.mode === 1;
      for (var k2 = 0; k2 < 3; k2++) addBulb(Math.sin(a0) * (CR + 0.03), 1.25 + k2 * 0.95, Math.cos(a0) * (CR + 0.03), 0.2, lv * chase(k2 + i, 3, 1), rc ? chaseCol(k2 + i, 1) : 0);
      addBulb(Math.sin(am) * (CR + 0.03), (CT + CIY) / 2, Math.cos(am) * (CR + 0.03), 0.22, lv * chase(i, 3, 1), rc ? chaseCol(i, 2) : 0);
    }
    flushBulbs(ctx);
  }
  /* 鏡：空や向こう側が暗く映り、明かりがつくと電球が点々と映る（回ると流れる） */
  function mirror(ctx, x, y, w, h, am, oval) {
    var m = COL.mirror, kd = 0.34 - 0.2 * L.dusk;
    var gr = ctx.createLinearGradient(x, y, x + w, y + h);
    var ph = U.clamp(0.5 + U.wrap(am * 3) / Math.PI * 0.45, 0.06, 0.94);
    var dark = U.mix3(U.scale3(m, kd * 0.6), [0.22, 0.16, 0.2], L.lit);
    var hi = U.mix3(U.scale3(m, kd * 1.35), [0.95, 0.8, 0.6], L.lit);
    gr.addColorStop(0, U.css(dark)); gr.addColorStop(ph, U.css(hi)); gr.addColorStop(1, U.css(U.scale3(dark, 0.8)));
    ctx.fillStyle = gr;
    if (oval) { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, U.TAU); } else roundRect(ctx, x, y, w, h, 0.15);
    ctx.fill();
    if (L.lit > 0.05) {
      ctx.save(); ctx.clip();
      ctx.fillStyle = 'rgba(255,226,170,' + (0.6 * L.lit).toFixed(3) + ')';
      var off = (am * 2.2) % 1; if (off < 0) off += 1;
      for (var r = 0; r < 2; r++) for (var c = 0; c < 4; c++) {
        var px = x + w * (((c + off + r * 0.5) % 4) / 4 + 0.06), py = y + h * (0.3 + r * 0.42);
        ctx.beginPath(); ctx.ellipse(px, py, 0.014, 0.014 * (oval ? 1.3 : 0.35), 0, 0, U.TAU); ctx.fill();
      }
      ctx.restore();
    }
  }
  var rbG = null;
  function rbGrad(ctx) {
    if (!rbG) {
      rbG = ctx.createLinearGradient(0, 0, 0, 1);
      rbG.addColorStop(0, 'rgba(60,20,10,0.22)'); rbG.addColorStop(0.55, 'rgba(60,20,10,0.0)');
      rbG.addColorStop(0.78, 'rgba(60,20,10,0.06)'); rbG.addColorStop(0.84, 'rgba(60,20,10,0.4)');
    }
    return rbG;
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  /* 木馬と柱 */
  function drawHorse(ctx, h, rot) {
    var ytop = ceilY(h.r), d = V.dpr;
    pw(h.r, h.wa, PY, P); pw(h.r, h.wa, ytop, Q);
    var w = Math.max(1.5, 0.062 * (P.s + Q.s) * 0.5);
    /* 柱：ねじれの見え方は向きで少しずつ動く */
    var off = ((h.wa * 40) % 32 + 32) % 32;
    ctx.setTransform(w * d, 0, (P.x - Q.x) * d, (P.y - Q.y) * d, (Q.x - w / 2) * d, Q.y * d);
    var len = Math.min(480, 70 + (P.y - Q.y) / w * 16 * 0.5);
    if (L.lit < 0.999) ctx.drawImage(poleImg[0], 0, off, 16, len, 0, 0, 1, 1);
    if (L.lit > 0.001) { ctx.globalAlpha = L.lit; ctx.drawImage(poleImg[1], 0, off, 16, len, 0, 0, 1, 1); ctx.globalAlpha = 1; }
    resetXf(ctx);
    /* 柱の上の金の受け・床の座金 */
    ctx.fillStyle = shade(COL.gold, 0.7, 1.0);
    ctx.beginPath(); ctx.ellipse(Q.x, Q.y + w * 0.6, w * 1.3, w * 0.9, 0, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(P.x, P.y, w * 1.4, w * 0.45, 0, 0, U.TAU); ctx.fill();
    /* 木馬：見る向きにあわせた絵 */
    var vx = h.wx - cam.x, vz = h.wz - cam.z, vl = Math.sqrt(vx * vx + vz * vz); vx /= vl; vz /= vl;
    var fx = Math.cos(h.wa), fz = -Math.sin(h.wa);
    var rx = -vz, rz = vx;
    var rel = Math.atan2(fx * rx + fz * rz, -(fx * vx + fz * vz));
    HS.pick(rel + h.spin + h.face, pick);
    var ai = pick.i;
    var k = h.ss * h.s / HS.ppm;
    var dark0 = !HS.sets[0];
    for (var set = 0; set < 2; set++) {
      var alpha = set ? (dark0 ? 1 : L.lit) : 1;
      if (alpha < 0.002 || (set === 0 && L.lit > 0.998)) continue;
      var arr = HS.sets[set]; if (!arr) continue;
      var sp = arr[set ? ai : pick.ie][h.v];
      ctx.globalAlpha = alpha;
      if (pick.flip) ctx.setTransform(-d, 0, 0, d, h.sx * d, h.sy * d);
      else ctx.setTransform(d, 0, 0, d, h.sx * d, h.sy * d);
      ctx.drawImage(sp.c, -sp.ax * k, -sp.ay * k, sp.w * k, sp.h * k);
    }
    /* 乗っているもの（帽子・荷物など） */
    if (h.rider && C.onRider) { resetXf(ctx); ctx.globalAlpha = 1; C.onRider(ctx, h); }
    /* さわった木馬：ふわっと光る */
    if (h.glow > 0.02) {
      var sp2 = HS.sets[1] ? HS.sets[1][ai][h.v] : null;
      ctx.globalCompositeOperation = 'lighter';
      if (pick.flip) ctx.setTransform(-d, 0, 0, d, h.sx * d, h.sy * d);
      else ctx.setTransform(d, 0, 0, d, h.sx * d, h.sy * d);
      if (sp2) { ctx.globalAlpha = 0.6 * h.glow; ctx.drawImage(sp2.c, -sp2.ax * k, -sp2.ay * k, sp2.w * k, sp2.h * k); }
      resetXf(ctx);
      var gr = 1.25 * h.ss * h.s;
      ctx.globalAlpha = 0.7 * h.glow;
      ctx.drawImage(GL.warm, h.sx - gr, h.sy - gr * 0.85, gr * 2, gr * 1.7);
      ctx.globalCompositeOperation = 'source-over';
      h.glow *= Math.exp(-1.1 * (L.dt || 0.016));
    }
    ctx.globalAlpha = 1;
    resetXf(ctx);
  }

  /* 屋根：赤とクリームのしま、金のあばら、電球 */
  var roofOrder = [];
  function drawRoof(ctx, rot) {
    var n = NP, i, k;
    roofOrder.length = 0;
    for (i = 0; i < n; i++) {
      var a0 = i / n * U.TAU + rot, a1 = (i + 1) / n * U.TAU + rot;
      pw(RB, a0, RB1, P); pw(RB, a1, RB1, Q); pw(RFR, a0, RFY, R2);
      if (!facing(P, Q, R2)) continue;
      roofOrder.push([P.d, i]);
    }
    roofOrder.sort(function (a, b) { return b[0] - a[0]; });
    for (k = 0; k < roofOrder.length; k++) {
      i = roofOrder[k][1];
      var b0 = i / n * U.TAU + rot, b1 = (i + 1) / n * U.TAU + rot, fk = faceK((b0 + b1) / 2);
      ctx.beginPath();
      for (var j = 0; j <= 3; j++) { pw(RB, b0 + (b1 - b0) * j / 3, RB1, P); if (j) ctx.lineTo(P.x, P.y); else ctx.moveTo(P.x, P.y); }
      for (j = 3; j >= 0; j--) { pw(RFR, b0 + (b1 - b0) * j / 3, RFY, P); ctx.lineTo(P.x, P.y); }
      ctx.closePath();
      var rc = i % 2 ? COL.roofB : COL.roofA, bm = (b0 + b1) / 2;
      pw(RB, bm, RB1, R2); pw(RFR, bm, RFY, S2);
      var rg = ctx.createLinearGradient(R2.x, R2.y, S2.x, S2.y);
      rg.addColorStop(0, shade(rc, 0.3 + 0.7 * fk, 0.78)); rg.addColorStop(0.5, shade(rc, 0.3 + 0.7 * fk, 0.6));
      rg.addColorStop(1, shade(rc, 0.3 + 0.7 * fk, 0.5));
      ctx.fillStyle = rg;
      ctx.fill();
    }
    /* あばら（梁の上）と電球 */
    ctx.lineCap = 'round';
    for (i = 0; i < NS; i++) {
      var a = i / NS * U.TAU + rot;
      pw(RB, a, RB1, P); pw(RFR, a, RFY, Q); pw(RB, a + 0.1, RB1, R2);
      if (!facing(P, R2, Q)) continue;
      var fk2 = faceK(a);
      ctx.strokeStyle = shade(COL.gold, fk2, 1.0); ctx.lineWidth = Math.max(1.2, 0.07 * P.s);
      ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); ctx.stroke();
      var lv = level(3, a - rot) * L.lit;
      for (k = 0; k < 6; k++) {
        var u = (k + 0.6) / 6.4, r = U.lerp(RB, RFR, u), y = U.lerp(RB1, RFY, u) + 0.06;
        addBulb(Math.sin(a) * r, y, Math.cos(a) * r, 0.26, lv * chase(k + i * 2, 6, 3), chaseCol(k + i, 3));
      }
    }
    flushBulbs(ctx);
  }

  /* 飾り板：金のわく、鏡（楕円）と絵の板が交互、上下に電球の列、上に飾りの冠 */
  var rbOrder = [];
  function drawRounding(ctx, rot) {
    var n = NP, i, k;
    rbOrder.length = 0;
    for (i = 0; i < n; i++) {
      var a0 = i / n * U.TAU + rot, a1 = (i + 1) / n * U.TAU + rot;
      pw(RB, a0, RB0, P); pw(RB, a1, RB0, Q); pw(RB, a0, RB1, R2);
      if (!facing(P, Q, R2)) continue;
      rbOrder.push([P.d, i]);
    }
    rbOrder.sort(function (a, b) { return b[0] - a[0]; });
    for (k = 0; k < rbOrder.length; k++) {
      i = rbOrder[k][1];
      var b0 = i / n * U.TAU + rot, b1 = (i + 1) / n * U.TAU + rot, am = (b0 + b1) / 2, fk = faceK(am);
      pw(RB, b0, RB0, P); pw(RB, b1, RB0, Q); pw(RB, b0, RB1, R2); pw(RB, b1, RB1, S2);
      var p0 = cp(P), q0 = cp(Q), r0 = cp(R2), s0 = cp(S2);
      quad(ctx, p0, q0, s0, r0); ctx.fillStyle = shade(COL.cream, fk, 0.95); ctx.fill();
      panelXf(ctx, p0, q0, r0);
      /* 下ほど少し暗く、上の縁のかげ */
      ctx.fillStyle = rbGrad(ctx); ctx.fillRect(0, 0.16, 1, 0.68);
      /* 上下の金の縁取り */
      ctx.fillStyle = shade(COL.gold, fk, 1.0);
      ctx.fillRect(0, 0, 1, 0.16); ctx.fillRect(0, 0.84, 1, 0.16);
      ctx.fillRect(0, 0, 0.035, 1); ctx.fillRect(0.965, 0, 0.035, 1);
      ctx.fillStyle = shade(COL.red, fk, 0.9);
      ctx.fillRect(0, 0.14, 1, 0.03); ctx.fillRect(0, 0.83, 1, 0.03);
      if (i % 2 === 0) {
        /* 鏡 */
        ctx.fillStyle = shade(COL.gold, fk, 1.0);
        ctx.beginPath(); ctx.ellipse(0.5, 0.5, 0.36, 0.3, 0, 0, U.TAU); ctx.fill();
        mirror(ctx, 0.2, 0.26, 0.6, 0.48, am, 1);
        /* 鏡の左右の金の巻き飾り */
        ctx.strokeStyle = shade(COL.gold, fk, 1.0); ctx.lineWidth = 0.028;
        ctx.beginPath(); ctx.arc(0.1, 0.42, 0.045, -0.5, 4.2); ctx.moveTo(0.14, 0.58); ctx.arc(0.1, 0.6, 0.04, 0.5, 5.2);
        ctx.moveTo(0.945, 0.42); ctx.arc(0.9, 0.42, 0.045, 3.6, -1.1, true); ctx.moveTo(0.86, 0.58); ctx.arc(0.9, 0.6, 0.04, 2.6, -2.1, true);
        ctx.stroke();
      } else {
        /* 赤い地に金の唐草 */
        ctx.fillStyle = shade(COL.red, fk, 0.9);
        roundRect(ctx, 0.1, 0.24, 0.8, 0.52, 0.12); ctx.fill();
        ctx.strokeStyle = shade(COL.gold, fk, 1.0); ctx.lineWidth = 0.025;
        ctx.beginPath(); ctx.moveTo(0.18, 0.5);
        ctx.bezierCurveTo(0.3, 0.75, 0.42, 0.25, 0.5, 0.5); ctx.bezierCurveTo(0.58, 0.75, 0.7, 0.25, 0.82, 0.5); ctx.stroke();
        ctx.beginPath(); ctx.arc(0.5, 0.5, 0.06, 0, U.TAU); ctx.fillStyle = shade(COL.gold, fk, 1.05); ctx.fill();
      }
      /* 直したしるしの、ばんそうこう */
      if (L.bandage && (i === 3 || i === 18)) bandage(ctx, fk);
      resetXf(ctx);
      /* 電球：上に3つ、下に3つ */
      var lv = level(4, am - rot) * L.lit;
      for (var j = 0; j < 3; j++) {
        var aa = b0 + (b1 - b0) * (j + 0.5) / 3;
        addBulb(Math.sin(aa) * (RB + 0.03), RB1 - 0.07, Math.cos(aa) * (RB + 0.03), 0.28, lv * chase(i * 3 + j, 3, 1), chaseCol(i * 3 + j, 1));
        addBulb(Math.sin(aa) * (RB + 0.03), RB0 + 0.07, Math.cos(aa) * (RB + 0.03), 0.28, lv * chase(i * 3 + j + 2, 3, 1), L.mode === 1 ? chaseCol(i * 3 + j + 3, 2) : 0);
      }
      /* 冠（飾り板の上の金の飾り）と、そのてっぺんの電球 */
      pw(RB, b0, RB1, P); pw(RB, b0, RB1 + 0.36, Q);
      var cw = 0.2 * P.s;
      ctx.fillStyle = shade(COL.gold, fk, 1.0);
      ctx.beginPath(); ctx.moveTo(P.x - cw, P.y); ctx.quadraticCurveTo(P.x - cw * 0.9, Q.y + (P.y - Q.y) * 0.2, Q.x, Q.y);
      ctx.quadraticCurveTo(P.x + cw * 0.9, Q.y + (P.y - Q.y) * 0.2, P.x + cw, P.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(COL.red, fk, 0.9);
      ctx.beginPath(); ctx.arc(P.x, P.y - (P.y - Q.y) * 0.38, cw * 0.32, 0, U.TAU); ctx.fill();
      addBulb(Math.sin(b0) * RB, RB1 + 0.42, Math.cos(b0) * RB, 0.32, lv * chase(i, 2, 3), chaseCol(i, 3));
    }
    flushBulbs(ctx);
  }

  function bandage(ctx, fk) {
    ctx.save(); ctx.translate(0.5, 0.52); ctx.rotate(0.35);
    for (var q = 0; q < 2; q++) {
      if (q) ctx.rotate(-0.75);
      ctx.fillStyle = shade([1.0, 0.78, 0.72], fk, 1.0);
      roundRect(ctx, -0.36, -0.09, 0.72, 0.18, 0.09); ctx.fill();
      ctx.fillStyle = shade([0.98, 0.9, 0.86], fk, 1.0);
      ctx.fillRect(-0.09, -0.075, 0.18, 0.15);
    }
    ctx.fillStyle = shade([0.85, 0.6, 0.55], fk, 0.9);
    for (var y = -1; y <= 1; y++) for (var x = -1; x <= 1; x++) { ctx.beginPath(); ctx.arc(x * 0.04, y * 0.035, 0.008, 0, U.TAU); ctx.fill(); }
    ctx.restore();
  }

  /* てっぺん：小さな塔（明かりの窓）・丸屋根・金の玉・旗 */
  function drawCupola(ctx, rot, t) {
    var n = NS, i;
    for (i = 0; i < n; i++) {
      var a0 = i / n * U.TAU + rot, a1 = (i + 1) / n * U.TAU + rot;
      pw(RFR, a0, RFY, P); pw(RFR, a1, RFY, Q); pw(RFR, a0, DRY, R2); pw(RFR, a1, DRY, S2);
      if (!facing(P, Q, R2)) continue;
      var am = (a0 + a1) / 2, fk = faceK(am);
      quad(ctx, P, Q, S2, R2); ctx.fillStyle = shade(COL.drum, fk, 0.8); ctx.fill();
      panelXf(ctx, P, Q, R2);
      ctx.fillStyle = shade(COL.gold, fk, 1.0); ctx.fillRect(0, 0, 1, 0.12); ctx.fillRect(0, 0.88, 1, 0.12); ctx.fillRect(0, 0, 0.06, 1);
      ctx.fillStyle = L.lit > 0.05 ? U.css(U.mix3([0.3, 0.3, 0.4], [1, 0.85, 0.55], L.lit * level(5, am - rot))) : shade([0.5, 0.55, 0.7], fk, 1);
      roundRect(ctx, 0.25, 0.25, 0.5, 0.5, 0.2); ctx.fill();
      resetXf(ctx);
      addBulb(Math.sin(a0) * (RFR + 0.02), DRY + 0.02, Math.cos(a0) * (RFR + 0.02), 0.25, level(5, a0 - rot) * L.lit * chase(i, 2, 1), chaseCol(i + 1, 3));
    }
    /* 丸屋根 */
    var rings = 5;
    for (var rI = 0; rI < rings; rI++) {
      var u0 = rI / rings, u1 = (rI + 1) / rings;
      var r0 = RFR * Math.cos(u0 * Math.PI / 2), r1 = RFR * Math.cos(u1 * Math.PI / 2);
      var y0 = DRY + (DMY - DRY) * Math.sin(u0 * Math.PI / 2), y1 = DRY + (DMY - DRY) * Math.sin(u1 * Math.PI / 2);
      for (i = 0; i < n; i++) {
        var c0 = i / n * U.TAU + rot, c1 = (i + 1) / n * U.TAU + rot;
        pw(r0, c0, y0, P); pw(r0, c1, y0, Q); pw(r1, c1, y1, S2); pw(r1, c0, y1, R2);
        if (rI < rings - 1 && !facing(P, Q, R2)) continue;
        var fk2 = faceK((c0 + c1) / 2) * (1 - u0 * 0.3) + u0 * 0.3;
        quad(ctx, P, Q, S2, R2); ctx.fillStyle = shade(i % 2 ? COL.roofB : COL.roofA, fk2, 0.55); ctx.fill();
      }
    }
    /* 金の玉と旗ざお・旗 */
    pw(0, 0, DMY + 0.12, P); pw(0, 0, DMY + 1.15, Q);
    ctx.strokeStyle = shade(COL.gold, 0.8, 1.0); ctx.lineWidth = Math.max(1, 0.05 * P.s);
    ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); ctx.stroke();
    ctx.fillStyle = shade(COL.gold, 0.9, 1.1);
    ctx.beginPath(); ctx.arc(P.x, P.y, 0.16 * P.s, 0, U.TAU); ctx.fill();
    /* 旗：速いほどはためく。逆回りでは反対になびく。こわれたときは外れている */
    var fsp = 3.1 + 6 * Math.min(1.5, Math.abs(L.w || 0));
    var fw = 0.9 * Q.s * (L.flagFlip ? -1 : 1), fh = 0.42 * Q.s, wv = Math.sin(t * fsp), wv2 = Math.sin(t * fsp - 1.4);
    if (!L.flagOff) {
      ctx.fillStyle = shade(COL.red, 0.8, 0.9);
      ctx.beginPath(); ctx.moveTo(Q.x, Q.y);
      ctx.quadraticCurveTo(Q.x + fw * 0.5, Q.y + fh * 0.1 * wv, Q.x + fw, Q.y + fh * (0.45 + 0.12 * wv2));
      ctx.quadraticCurveTo(Q.x + fw * 0.5, Q.y + fh * (0.8 + 0.1 * wv), Q.x, Q.y + fh);
      ctx.closePath(); ctx.fill();
    }
    C.topX = P.x; C.topY = P.y; C.topS = P.s; C.flagX = Q.x; C.flagY = Q.y;
    var top = level(6, 0) * L.lit * (L.party > 0.1 ? 0.75 + 0.25 * Math.sin(t * 9) : 1);
    /* さわる前の合図：てっぺんの電球がゆっくり息をするように光る */
    if (L.hint > 0.01) top = Math.max(top, L.hint * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.6), 2)));
    addBulb(0, DMY + 0.12, 0, 0.45, top, 0);
    flushBulbs(ctx);
    if (L.hint > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      pw(0, DMY + 0.12, 0, P);
      var rr = 1.6 * P.s * (1 + 0.15 * Math.sin(t * 2.6));
      ctx.globalAlpha = L.hint * 0.35 * (0.5 + 0.5 * Math.sin(t * 2.6));
      ctx.drawImage(GL.warm, P.x - rr, P.y - rr, rr * 2, rr * 2);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }

  /* 全体の光のにじみ（電球がたくさん集まったところ） */
  function drawBloom(ctx) {
    if (L.hint > 0.01) {
      /* 中のほうが、ふわっと明るくなったり暗くなったり（動き出しそうな気配） */
      var hb = L.hint * (0.5 + 0.5 * Math.sin(L.t * 2.6 - 0.8));
      pw(0, 2.4, 0, P);
      var hr = 4.2 * P.s;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16 * hb;
      ctx.drawImage(GL.warm, P.x - hr * 1.3, P.y - hr, hr * 2.6, hr * 2);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    var a = L.lit * (0.26 + 0.18 * L.party);
    if (a < 0.01) return;
    /* にぎやかなときは拍に合わせて、もも色・むらさきの光がふくらむ */
    if (L.party > 0.05) {
      var bt = L.beat - Math.floor(L.beat), pulse = Math.exp(-bt * 4) * L.party;
      pw(0, 4.2, 0, P);
      var rr = 9.5 * P.s;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = U.clamp(0.10 + 0.16 * pulse, 0, 1) * L.party;
      /* 音楽の出だしでは拍が少しだけマイナスになるので、添字は正の数にそろえる */
      var pi = Math.floor(L.beat / 3) % GL.pinks.length; if (pi < 0) pi += GL.pinks.length;
      ctx.drawImage(GL.pinks[pi], P.x - rr, P.y - rr * 0.6, rr * 2, rr * 1.2);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalCompositeOperation = 'lighter';
    /* 飾り板のまわり */
    pw(0, 0, RB0 + 0.4, P);
    var rx = 7.6 * cam.proj(0, RB0, RB, Q).s, ry = 1.5 * Q.s;
    ctx.globalAlpha = a;
    ctx.drawImage(GL.warm, Q.x - rx, Q.y - ry - 0.2 * Q.s, rx * 2, ry * 2);
    /* 屋根と床 */
    pw(0, 5.6, 1.5, P);
    ctx.globalAlpha = a * 0.6;
    ctx.drawImage(GL.warm, P.x - rx * 0.8, P.y - 2.2 * P.s, rx * 1.6, 4.4 * P.s);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* さわった場所にいちばん近い（手前の）木馬（光らせない） */
  C.hitHorse = function (x, y, slack) {
    var best = null, bd = 1e9;
    for (var i = 0; i < horses.length; i++) {
      var h = horses[i];
      if (!h.ss) continue;
      var r = (slack || 0.95) * h.ss * h.s, dx = x - h.sx, dy = (y - h.sy) * 1.25;
      var dd = dx * dx + dy * dy;
      if (dd > r * r) continue;
      var score = h.d + Math.sqrt(dd) / h.ss;
      if (score < bd) { bd = score; best = h; }
    }
    return best;
  };
  /* さわった場所にいちばん近い（手前の）木馬を光らせる */
  C.touch = function (x, y) {
    var best = null, bd = 1e9;
    for (var i = 0; i < horses.length; i++) {
      var h = horses[i];
      if (!h.ss) continue;
      var r = 0.95 * h.ss * h.s, dx = x - h.sx, dy = (y - h.sy) * 1.25;
      var dd = dx * dx + dy * dy;
      if (dd > r * r) continue;
      /* 手前のものを優先 */
      var score = h.d + Math.sqrt(dd) / h.ss;
      if (score < bd) { bd = score; best = h; }
    }
    if (best) best.glow = 1;
    return best;
  };
  C.horses = horses;
  C.RP = RP; C.PY = PY; C.RB = RB; C.RB0 = RB0; C.RB1 = RB1; C.VB = VB; C.DMY = DMY; C.RFY = RFY; C.ceilY = ceilY;
  C.pw = function (r, a, y, o) { return pw(r, a, y, o); };
})(window);
