/* メリーゴーラウンド — さわって遊ぶところ
   どこを（運転台・オルガン・てっぺん・木馬・屋根・落ちた小物・観覧車・空）、
   何回（レバーの段・オルガンの切りかえ・木馬3回でくるりん・直すときの回数）、
   どのタイミングで（ちょん／長押し／連打、木馬がいちばん上のときにさわると大ジャンプ、横にすべらせて手で回す）、
   どの順番で（明かり→ベル→レバーなら大成功の出発、湯気を払ってから電球を直す）で、結果が変わる。
   乗っている小物は速すぎると飛ぶ（さわると戻る。回っていると乗せられない）。見つけたできごとは左上のメダルに残る（保存）。 */
(function (g) {
  'use strict';
  var MG = g.MG, U = MG.U, V = MG.view, cam = MG.cam, GL = MG.glow, C = MG.carousel, G = MG.game, SC = MG.scene, PR = MG.props, LY = MG.layout, HS = MG.horse;
  var A = MG.audio, TAU = U.TAU;
  var PL = MG.play = {};
  var P = { x: 0, y: 0, d: 0, s: 0 }, Q = { x: 0, y: 0, d: 0, s: 0 };
  var IS = 1.55;  /* 小物は少し大きめに描く（見つけやすく） */
  function sfx(n, a, b) { A.sfx(n, a, b); }

  /* ---------- 見つけたできごと（メダル）と保存 ---------- */
  var IDS = ['perfect', 'rush', 'dark', 'fly', 'balloon', 'lamp', 'back', 'allback', 'broke', 'fixed', 'brake', 'reverse', 'tfast',
    'tslow', 'tstop', 'dance', 'jump', 'spin', 'coat', 'rainbow', 'star', 'wheel', 'great', 'sleep', 'night', 'upside'];
  PL.IDS = IDS;
  var found = {}, coats = {}, flights = [], medalPop = {};
  var KEY = 'f41-merry-go-round-v1', canSave = MG.param('nosave', '') !== '1';
  function load() {
    if (MG.param('reset', '') === '1') { try { g.localStorage.removeItem(KEY); } catch (e) { } }
    if (!canSave) return;
    try {
      var d = JSON.parse(g.localStorage.getItem(KEY) || '{}');
      (d.f || []).forEach(function (id) { if (IDS.indexOf(id) >= 0) found[id] = 1; });
      coats = d.c || {};
      G.bandage = !!d.b;
    } catch (e) { }
  }
  function save() {
    if (!canSave) return;
    try { g.localStorage.setItem(KEY, JSON.stringify({ f: Object.keys(found), c: coats, b: G.bandage ? 1 : 0 })); } catch (e) { }
  }
  PL.found = found;
  PL.find = function (id, x, y) {
    if (found[id]) return false;
    found[id] = 1; save();
    var i = IDS.indexOf(id);
    if (x === undefined) { x = V.W / 2; y = V.H * 0.4; }
    flights.push({ i: i, x0: x, y0: y, t: 0 });
    PL.log.push(id);
    return true;
  };
  PL.log = [];

  /* ---------- 乗っている小物 ---------- */
  /* grip：これより速いと飛ぶ（角速度）、jolt：これより強いガクンで落ちる */
  var DEFS = [
    { k: 'tophat', hi: 1, grip: 1.2, jolt: 0.5 },
    { k: 'teddy', hi: 4, grip: 1.42, jolt: 0.85 },
    { k: 'balloon', hi: 6, grip: 1.3, jolt: 99 },
    { k: 'straw', hi: 9, grip: 1.12, jolt: 0.45 },
    { k: 'bag', hi: 11, grip: 1.55, jolt: 1.0 },
    { k: 'crown', hi: 14, grip: 1.26, jolt: 0.65 }
  ];
  var items = [], flagIt = null, lampHas = [null, null], lostSince = 0;
  PL.items = items;
  function initItems() {
    items.length = 0;
    for (var i = 0; i < DEFS.length; i++) {
      var d = DEFS[i], h = C.horses[d.hi];
      var it = { i: i, k: d.k, h: h, grip: d.grip, jolt: d.jolt, st: 'on', risk: 0, x: 0, y: 0, z: 0, rot: 0, wob: 0, t: 0, ph: i * 1.7, sx: -999, sy: -999, ss: 0, u: 0 };
      h.rider = it; items.push(it);
    }
  }
  function saddle(h, o) { o = o || {}; o.x = h.wx; o.y = h.wy + 0.22 * h.s; o.z = h.wz; return o; }
  function bright(dusk) { return Math.max(0.92 - 0.5 * G.dusk, 0.42 + 0.6 * G.lit * G.litMul); }

  /* 飛ばす：着地点は速さで変わる（広場・さくの上・街灯のてっぺん）。風船は空へ */
  function launch(it, str, from) {
    var h = it.h, p = from || saddle(h, {});
    it.t = 0; it.risk = 0;
    if (it.st === 'on') { lostSince++; G.ride.lost++; }
    if (it.k === 'balloon') {
      it.st = 'rise'; it.x = p.x; it.y = p.y; it.z = p.z;
      var side = p.x < 0 ? -1 : 1;
      cam.proj(0, 7.6, 1.5, P);
      var tsx = V.W * (side < 0 ? 0.13 : 0.87);
      it.tx = (tsx - cam.cx) / P.s; it.ty = 7.2 + Math.random() * 0.8; it.tz = 1.5;
      sfx('balloon'); hereFind('balloon', p);
      return;
    }
    var a = h.wa, sg = G.w >= 0 ? 1 : -1;
    var tx = Math.cos(a) * sg, tz = -Math.sin(a) * sg, ox = Math.sin(a), oz = Math.cos(a);
    var D = 1.0 + 1.5 * str, O = 1.0 + 1.0 * str;
    var lx = p.x + tx * D + ox * O, lz = p.z + tz * D + oz * O;
    var ang = U.clamp(Math.atan2(lx, lz), -1.15, 1.15), r = Math.sqrt(lx * lx + lz * lz), land = 'ground', ly = 0;
    if (str > 1.15 && Math.random() < 0.6) {
      var li = lx < 0 ? 0 : 1, L = SC.LAMPS[li];
      cam.proj(L[0], 4.4, L[1], Q);
      if (!lampHas[li] && Q.x > 30 && Q.x < V.W - 30) { land = 'lamp'; lx = L[0]; ly = 4.42; lz = L[1]; lampHas[li] = it; it.lamp = li; }
    }
    if (land !== 'lamp') {
      if (r > 7.0 && r < 8.1 && Math.random() < 0.45 && Math.abs(ang) < 1.05) { land = 'fence'; r = 7.5; ly = 0.9; }
      else r = U.clamp(r, 6.75, 8.3);
      /* 運転台やオルガンの下に落ちないように、少しまんなかへ寄せる */
      for (var tries = 0; tries < 6; tries++) {
        cam.proj(Math.sin(ang) * r, ly, Math.cos(ang) * r, Q);
        if (!underControls(Q.x, Q.y - 0.2 * Q.s)) break;
        ang *= 0.8; if (land === 'ground') r = Math.max(6.75, r - 0.2);
      }
      lx = Math.sin(ang) * r; lz = Math.cos(ang) * r;
    }
    it.st = 'fly'; it.p0 = { x: p.x, y: p.y, z: p.z }; it.p1 = { x: lx, y: ly, z: lz }; it.u = 0;
    it.T = land === 'lamp' ? 1.3 : 0.7 + 0.18 * str; it.apex = land === 'lamp' ? 2.8 : 1.0 + 0.7 * str;
    it.spinR = (Math.random() - 0.5) * 14; it.land = land;
    sfx('whoosh');
    hereFind('fly', p);
  }
  function underControls(x, y) {
    var S = LY.S, st = LY.stand, o = LY.organ;
    if (x > st.x - 110 * S && x < st.x + 150 * S && y > st.y - 240 * S) return true;
    if (x > o.x - 120 * S && x < o.x + 120 * S && y > o.y - 200 * S) return true;
    return false;
  }
  /* その場でぽとっと床に落ちる（ゆさぶり） */
  function dropFloor(it) {
    var h = it.h;
    if (it.st === 'on') { lostSince++; G.ride.lost++; }
    it.st = 'fall'; it.u = 0; it.T = 0.45; it.t = 0;
    it.p0 = saddle(h, {}); it.la = h.a + (Math.random() - 0.5) * 0.08; it.fr = Math.min(5.8, h.r + 0.45);
    it.rot = 0;
  }
  function floorPos(it, o) { var a = it.la + G.rot; o.x = Math.sin(a) * it.fr; o.y = C.PY; o.z = Math.cos(a) * it.fr; return o; }
  /* ひろう：止まっていればぴたっと戻る、ゆっくりならなんとか、速いと乗せられずにはねかえる */
  function pickUp(it) {
    var aw = Math.abs(G.w);
    it.q = aw < 0.12 ? 'perfect' : aw < 0.75 ? 'ok' : 'miss';
    var from = it.st;
    if (from === 'floor') floorPos(it, it);
    if (from === 'lamp' && it.lamp !== undefined) { lampHas[it.lamp] = null; it.lamp = undefined; }
    it.p0 = { x: it.x, y: it.y, z: it.z }; it.st = 'ret'; it.u = 0;
    it.T = from === 'sky' ? 2.2 : 0.85; it.apex = from === 'sky' ? 0 : 1.4; it.from = from;
    sfx('hop', 2);
  }
  var tmp = {}, tmp2 = {};
  function updItems(dt) {
    var aw = Math.abs(G.w), i, it;
    for (i = 0; i < items.length; i++) {
      it = items[i]; it.t += dt;
      if (it.st === 'on') {
        it.wob = Math.max(0, it.wob - dt * 1.2);
        /* 速すぎると、ためがたまって飛ぶ（手前に来たときに） */
        if (aw > it.grip) it.risk += (aw - it.grip) * 4 * dt; else it.risk = Math.max(0, it.risk - dt);
        if (it.risk >= 1 && (it.h.lz > 2.0 || it.k === 'balloon')) launch(it, 0.5 + (aw - it.grip) / 0.6);
      } else if (it.st === 'fly' || it.st === 'ret') {
        it.u += dt / it.T;
        var u = U.sat(it.u), p0 = it.p0, p1 = it.st === 'ret' ? saddle(it.h, tmp) : it.p1, e = it.st === 'ret' ? U.smooth(u) : u;
        if (it.st === 'ret' && it.from === 'sky') e = U.easeInOut(u);
        it.x = U.lerp(p0.x, p1.x, e); it.z = U.lerp(p0.z, p1.z, e);
        it.y = U.lerp(p0.y, p1.y, e) + it.apex * 4 * u * (1 - u);
        it.rot += (it.st === 'fly' ? it.spinR : -it.rot * 6) * dt;
        if (it.u >= 1) {
          if (it.st === 'fly') {
            it.st = it.land; it.rot = it.land === 'fence' ? 0.35 * (Math.random() < 0.5 ? -1 : 1) : 0; it.t = 0;
            sfx(it.land === 'lamp' || it.land === 'fence' ? 'landSoft' : 'land');
            dust(it.x, it.y, it.z, 5);
            if (it.land === 'lamp') hereFind('lamp', it);
          } else arrive(it);
        }
      } else if (it.st === 'fall') {
        it.u += dt / it.T;
        floorPos(it, tmp2);
        var uu = U.sat(it.u);
        it.x = U.lerp(it.p0.x, tmp2.x, uu); it.z = U.lerp(it.p0.z, tmp2.z, uu); it.y = U.lerp(it.p0.y, tmp2.y, uu * uu);
        if (it.u >= 1) { it.st = 'floor'; sfx('landSoft'); }
      } else if (it.st === 'floor') {
        floorPos(it, it);
        /* 速く回ると床からすべって外へ落ちる */
        if (aw > 0.95 && it.z > 2.5) launch(it, 0.45, { x: it.x, y: it.y, z: it.z });
      } else if (it.st === 'rise') {
        var k = 1 - Math.exp(-1.1 * dt);
        it.x += (it.tx - it.x) * k * 0.7; it.z += (it.tz - it.z) * k * 0.7; it.y += Math.min(1.6 * dt, (it.ty - it.y) * k * 2 + 0.02);
        if (Math.abs(it.y - it.ty) < 0.15) { it.st = 'sky'; it.t = 0; it.bx = it.x; it.by = it.y; }
        it.rot = 0.15 * Math.sin(it.t * 2);
      } else if (it.st === 'sky') {
        it.y = it.by + 0.15 * Math.sin(it.t * 1.3); it.x = it.bx + 0.12 * Math.sin(it.t * 0.7);
        it.rot = 0.12 * Math.sin(it.t * 1.1);
      }
    }
    /* 旗（こわれたときに外れる） */
    if (flagIt) {
      var f = flagIt; f.t += dt;
      if (f.st === 'fly' || f.st === 'ret') {
        f.u += dt / f.T;
        var fu = U.sat(f.u), fe = f.st === 'ret' ? U.smooth(fu) : fu, tp = f.st === 'ret' ? { x: 0, y: C.DMY + 0.12, z: 0 } : f.p1;
        f.x = U.lerp(f.p0.x, tp.x, fe); f.z = U.lerp(f.p0.z, tp.z, fe); f.y = U.lerp(f.p0.y, tp.y, fe) + f.apex * 4 * fu * (1 - fu);
        f.rot += (f.st === 'fly' ? 4 * dt : -f.rot * 6 * dt);
        if (f.u >= 1) {
          if (f.st === 'fly') { f.st = 'ground'; f.rot = -1.2; sfx('land'); dust(f.x, 0, f.z, 5); }
          else { flagIt = null; G.flagBack(); sfx('back', 0); }
        }
      }
    }
  }
  function arrive(it) {
    if (it.q === 'miss') {
      it.st = 'on';
      launch(it, 0.45);
      sfx('miss');
      return;
    }
    it.st = 'on'; it.risk = 0; it.wob = it.q === 'ok' ? 1 : 0;
    var h = it.h; h.glow = 1;
    if (h.ss) {
      G.burst(h.sx, h.sy - 0.3 * h.ss * h.s, it.q === 'perfect' ? 14 : 6);
      sfx(it.q === 'perfect' ? 'back' : 'backOk', (h.sx / V.W - 0.5));
    }
    PL.find('back', h.sx, h.sy);
    var all = true;
    for (var i = 0; i < items.length; i++) if (items[i].st !== 'on') all = false;
    if (all && lostSince >= 2) {
      lostSince = 0;
      PL.find('allback', h.sx, h.sy);
      for (i = 0; i < items.length; i++) items[i].h.glow = 1;
      celebrate(1.6);
      sfx('fixed');
    }
  }
  /* 木馬の上の小物を描く（carousel.js から呼ばれる） */
  C.onRider = function (ctx, h) {
    var it = h.rider;
    if (!it || it.st !== 'on') return;
    var s = h.ss * h.s * IS, aw = Math.abs(G.w), t = G.t;
    var flut = U.sstep(it.grip * 0.74, it.grip, aw) + it.wob;
    var b = bright();
    var x = h.sx, y = h.sy - 0.2 * s / IS;
    if (it.k === 'balloon') {
      var lag = -(Math.cos(h.wa) * (G.w >= 0 ? 1 : -1)) * Math.min(1, aw / 1.3) * 0.55;
      var bs = s / IS * 1.15;
      PR.item(ctx, 'balloon', x, y, bs, lag + 0.08 * Math.sin(t * 2 + it.ph) + flut * 0.15 * Math.sin(t * 13), b);
      it.sx = x; it.sy = y - 0.75 * bs; it.ss = bs;
      return;
    }
    var r = flut * 0.22 * Math.sin(t * 19 + it.ph), lift = flut * 0.03 * s * Math.abs(Math.sin(t * 23 + it.ph));
    PR.item(ctx, it.k, x, y - lift, s, r, b);
    it.sx = x; it.sy = y - 0.15 * s; it.ss = s;
  };
  /* 床に落ちた小物（床といっしょに回る） */
  C.onFloor = function (ctx) {
    var b = bright();
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.st !== 'floor' && it.st !== 'fall') continue;
      C.tproj(it.x, it.y, it.z, P);
      if (it.st === 'floor' && it.z < -0.5) { it.sx = -999; continue; }
      PR.item(ctx, it.k, P.x, P.y, P.s * IS, it.rot, b * 0.95);
      it.sx = P.x; it.sy = P.y - 0.12 * P.s * IS; it.ss = P.s * IS;
    }
  };
  function drawLoose(ctx, it, b) {
    cam.proj(it.x, it.y, it.z, P);
    var s = P.s * IS, al = 1;
    /* 戻るときにうしろへまわったら、うすく消える */
    if (it.st === 'ret' && it.h && it.h.lz < -0.5) al = 1 - U.sstep(0.55, 0.9, it.u);
    if (it.st === 'ground' || it.st === 'lamp') {
      ctx.fillStyle = 'rgba(10,5,15,0.3)';
      ctx.beginPath(); ctx.ellipse(P.x, P.y, 0.2 * s, 0.05 * s, 0, 0, TAU); ctx.fill();
    }
    PR.item(ctx, it.k, P.x, P.y, s, it.rot, b, al);
    it.sx = P.x; it.sy = it.k === 'balloon' ? P.y - 0.75 * s : P.y - 0.14 * s; it.ss = s;
    /* 落ちているものは、ふわっと光って「ひろって」の合図 */
    if ((it.st === 'ground' || it.st === 'lamp' || it.st === 'fence' || it.st === 'sky' || it.st === 'floor') && it.t > 1.2) {
      var pk = 0.5 + 0.5 * Math.sin(G.t * 3 + it.ph);
      PR.glowAt(ctx, GL.warm, it.sx, it.sy, Math.max(34 * LY.S, 0.45 * s), (G.phase === 'rest' ? 0.45 : 0.28) * pk);
    }
  }

  /* ---------- 湯気・ほこり（世界の中のやわらかい粒） ---------- */
  var puffs = [];
  function puff(x, y, z, o) {
    if (puffs.length > 70) puffs.shift();
    puffs.push({ x: x, y: y, z: z, vx: o.vx || 0, vy: o.vy || 0.8, vz: o.vz || 0, r: o.r || 0.3, dr: o.dr || 0.5, t: 0, life: o.life || 2, a: o.a || 0.3, dust: !!o.dust });
  }
  function dust(x, y, z, n) {
    for (var i = 0; i < n; i++) puff(x + (Math.random() - 0.5) * 0.3, y + 0.05, z + (Math.random() - 0.5) * 0.3, { vx: (Math.random() - 0.5) * 0.8, vy: 0.2 + Math.random() * 0.3, r: 0.08, dr: 0.25, life: 0.8, a: 0.35, dust: true });
  }
  var steamAcc = 0;
  function updPuffs(dt) {
    var rate = (G.heat > 0.3 ? (G.heat - 0.3) * 12 : 0) + G.steam * 10;
    steamAcc += rate * dt;
    while (steamAcc > 1) {
      steamAcc -= 1;
      if (Math.random() < 0.6) puff((Math.random() - 0.5) * 0.6, C.DMY + 0.3, (Math.random() - 0.5) * 0.6, { vy: 0.9 + Math.random() * 0.6, vx: (Math.random() - 0.5) * 0.4, r: 0.3, dr: 0.7, life: 2.2, a: 0.32 });
      else {
        var a = (Math.random() - 0.5) * 2.2;
        puff(Math.sin(a) * C.RB, C.RB1 + 0.3, Math.cos(a) * C.RB, { vy: 0.7 + Math.random() * 0.4, vx: Math.sin(a) * 0.3, vz: Math.cos(a) * 0.3, r: 0.25, dr: 0.6, life: 1.8, a: 0.26 });
      }
    }
    for (var i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i]; p.t += dt;
      if (p.t > p.life) { puffs.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.dr * dt; p.vx *= Math.exp(-0.6 * dt);
    }
  }
  function drawPuffs(ctx) {
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      cam.proj(p.x, p.y, p.z, P);
      var sz = p.r * P.s, k = p.t / p.life, a = p.a * Math.sin(Math.PI * Math.min(1, k * 1.4 + 0.05)) * (1 - k * 0.3);
      ctx.globalAlpha = U.clamp(a, 0, 1);
      ctx.drawImage(p.dust ? GL.shadow : GL.white, P.x - sz, P.y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 空のできごと：流れ星・花火・虹 ---------- */
  var shoot = [], fws = [], fwT = 0;
  function shootingStar(x, y) {
    var sg = x < V.W / 2 ? -1 : 1;
    shoot.push({ x: x, y: y, vx: sg * 620 * LY.S, vy: 300 * LY.S, t: 0, life: 1.0 });
    sfx('star');
  }
  function firework() {
    var x = V.W * (0.12 + 0.76 * Math.random()), y = V.H * (0.08 + 0.22 * Math.random()), ci = 1 + Math.floor(Math.random() * 5), n = 26, ps = [];
    for (var i = 0; i < n; i++) { var a = i / n * TAU + Math.random() * 0.2, v = (110 + 40 * Math.random()) * LY.S; ps.push([Math.cos(a) * v, Math.sin(a) * v]); }
    fws.push({ x: x, y: y, ci: ci, ps: ps, t: 0 });
    sfx('firework');
  }
  function celebrate(sec) {
    var cx = V.W / 2;
    C.pw(C.RB, 0, C.RB1, P);
    for (var i = 0; i < 9; i++) G.burst(cx + (i - 4) * P.s * 1.2, P.y + Math.sin(i) * 10, 8);
  }

  /* ---------- 終わり方の演出 ---------- */
  var endFx = null, flies = [], bubbles = [], bubT = 0;
  G.on('ending', function (type) {
    endFx = { type: type, t: 0 };
    C.pw(C.RB, 0, C.RB1, P);
    var ex = V.W / 2, ey = P.y;
    if (type === 'great') { PL.find('great', ex, ey); sfx('fanfare'); fwT = 0.4; }
    else if (type === 'sleep') { PL.find('sleep', ex, ey); sfx('yawn'); }
    else if (type === 'night') {
      PL.find('night', ex, ey); flies.length = 0;
      for (var i = 0; i < 18; i++) flies.push({ a: Math.random() * TAU, r: 6.6 + Math.random() * 2.6, y: 0.3 + Math.random() * 2.4, ph: Math.random() * 6, sp: (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.08) });
    } else if (type === 'upside') {
      PL.find('upside', ex, ey);
      for (i = 0; i < C.horses.length; i++) { var h = C.horses[i]; h.faceT = Math.PI; h.faceD = 0.4 + (h.k + h.row * 0.3) * 0.12; }
    } else if (type === 'rainbow') { PL.find('rainbow', ex, ey); sfx('fixed'); }
    else if (type === 'normal') { celebrate(1); sfx('lights', 0); }
    else if (type === 'meh') sfx('landSoft');
  });
  G.on('endingOff', function () {
    for (var i = 0; i < C.horses.length; i++) { var h = C.horses[i]; h.faceT = 0; h.faceD = (h.k % 5) * 0.05; }
    endFx = null;
  });

  /* ---------- できごとへの反応（音と演出） ---------- */
  var waveQ = [];
  PL.ctl = { leverA: LY.leverAng(0), leverV: 0, bellSw: 0, bellV: 0, bellGlow: 0, dirA: 0, needle: PR.needleFor(0), needleV: 0, pipe: [0, 0, 0, 0, 0, 0, 0], drum: 0, brakeDown: false };
  var CT = PL.ctl;
  function hookEvents() {
    G.on('notch', function (n, was, manual) { sfx('lever', n); });
    G.on('leverDown', function () { sfx('leverDown'); });
    G.on('overpush', function () { sfx('overpush'); puff(0, C.DMY + 0.3, 0, { vy: 1.2, r: 0.25, life: 1.4, a: 0.3 }); });
    G.on('puff', function () { sfx('puff'); });
    G.on('brake', function () { sfx('brakeSoft'); });
    G.on('sudden', function () { sfx('squeak'); C.pw(C.RP, 0, C.PY, P); PL.find('brake', V.W / 2, P.y); });
    G.on('dir', function (d) { sfx('switch', d); });
    G.on('push', function (v) { sfx('push', Math.min(1, Math.abs(v))); });
    G.on('bell', function (manual) {
      A.bell();
      CT.bellV += 9; CT.bellGlow = 1;
      /* 回っているときのベル：木馬がつぎつぎにはねる */
      if (Math.abs(G.w) > 0.1 && manual) {
        for (var i = 0; i < C.horses.length; i++) { var h = C.horses[i]; waveQ.push({ h: h, t: (h.k * 0.07 + h.row * 0.05) }); }
      }
    });
    G.on('lights', function (on) { sfx('lights', on ? 0 : 3); });
    G.on('lightMode', function (m) { if (m !== 0) sfx('lights', m); if (m === 1 && G.everStarted) PL.find('rainbow', C.topX, C.topY); });
    G.on('tempo', function (m, reset) { sfx(reset ? 'tempoReset' : 'tempo', m); });
    G.on('start', function (how) {
      C.pw(C.RB, 0, C.RB1, P);
      if (how === 'perfect') { PL.find('perfect', V.W / 2, P.y); sfx('fanfare'); celebrate(1); for (var i = 0; i < C.horses.length; i++) C.horses[i].glow = 0.8; }
      else if (how === 'rush') PL.find('rush', V.W / 2, P.y);
      else if (how === 'dark') PL.find('dark', V.W / 2, P.y);
    });
    G.on('jolt', function (s, sg) {
      sfx('boing', 300 - 70 * Math.min(1.5, s), 0.09);
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.st !== 'on' || s < it.jolt) continue;
        if (s > it.jolt * 1.3 && it.h.lz > 1.5) launch(it, 0.35 + 0.5 * s);
        else dropFloor(it);
      }
    });
    G.on('broke', function () {
      sfx('broke');
      PL.find('broke', C.topX, C.topY);
      A.stopMusic(true);
      var aw = Math.abs(G.w);
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.st !== 'on') continue;
        if (aw > 1.0 && (it.h.lz > 1.0 || it.k === 'balloon')) launch(it, 1.3); else if (aw > 0.6) dropFloor(it);
      }
      for (i = 0; i < 12; i++) puff((Math.random() - 0.5) * 1.2, C.DMY + 0.2, (Math.random() - 0.5) * 1.2, { vy: 0.8 + Math.random(), vx: (Math.random() - 0.5) * 2, r: 0.4, dr: 0.9, life: 2.5, a: 0.4 });
      var side = Math.random() < 0.5 ? -1 : 1;
      flagIt = { k: 'flag', st: 'fly', p0: { x: 0, y: C.DMY + 1.0, z: 0 }, p1: { x: side * (1.6 + Math.random() * 1.6), y: 0, z: 7.0 }, u: 0, T: 1.6, apex: 1.6, rot: 0, t: 0, x: 0, y: C.DMY, z: 0, sx: -999, sy: -999, ss: 0, ph: 0 };
    });
    G.on('fix', function (what, val, relapse) {
      var sp = spots[what];
      if (what === 'steam') {
        sfx('steam');
        for (var i = 0; i < puffs.length; i++) { puffs[i].vx += (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2); puffs[i].life = Math.min(puffs[i].life, puffs[i].t + 0.6); }
        if (sp) G.burst(sp.x, sp.y, 6);
      } else if (what === 'bulbs') {
        fixCount++;
        sfx('bulb', fixCount, sp ? sp.x / V.W - 0.5 : 0);
        if (sp) G.burst(sp.x, sp.y, 12);
        /* 湯気が残っていると、直した電球がまたいくつか消える */
        if (relapse) relapseQ.push(0.55);
      } else if (what === 'lean') {
        sfx('boing', 200, 0.1);
        if (sp) G.burst(sp.x, sp.y, 6);
        var side = G.lean > 0 ? -1 : 1;
        dust(side * 5, 0.1, 3.5, 6);
      }
    });
    G.on('fixed', function () {
      sfx('fixed'); fixCount = 0;
      PL.find('fixed', C.topX, C.topY + 80);
      celebrate(1.5); save();
      for (var i = 0; i < C.horses.length; i++) C.horses[i].glow = 0.7;
    });
  }
  var fixCount = 0, relapseQ = [];

  /* ---------- 直す場所 ---------- */
  var spots = {};
  function updSpots() {
    spots = {};
    if (!G.broken) return;
    if (G.steam > 0 && C.topX !== undefined) spots.steam = { x: C.topX, y: C.topY + 0.3 * C.topS, r: 46 * LY.S };
    if (G.outFrac > 0) { C.pw(C.RB, 0, (C.RB0 + C.RB1) / 2, P); spots.bulbs = { x: P.x, y: P.y, r: 52 * LY.S }; }
    if (G.lean !== 0) { var a = G.lean > 0 ? -0.4 : 0.4; C.pw(C.RP, a, C.PY + 0.6, P); spots.lean = { x: P.x, y: P.y, r: 50 * LY.S }; }
    if (flagIt && flagIt.st === 'ground') spots.flag = { x: flagIt.sx, y: flagIt.sy, r: 40 * LY.S };
  }
  function nearestSpot(x, y) {
    var best = null, bd = 1e9;
    for (var k in spots) { if (k === 'flag') continue; var s = spots[k], d = Math.hypot(x - s.x, y - s.y); if (d < bd) { bd = d; best = k; } }
    return best;
  }

  /* ---------- 回転木馬の画面の範囲 ---------- */
  var box = { l: 0, r: 0, t: 0, b: 0, e: 0, cx: 0 };
  function updBox() {
    C.pw(C.RB, -Math.PI / 2, C.RB0, P); box.l = P.x;
    C.pw(C.RB, Math.PI / 2, C.RB0, P); box.r = P.x;
    C.pw(C.RB, 0, C.RB1, P); box.e = P.y;
    C.pw(C.RP, 0, 0.1, P); box.b = P.y + 6;
    box.t = (C.topY || box.e - 200) - 30; box.cx = (box.l + box.r) / 2;
  }
  function inCarousel(x, y) {
    if (x < box.l - 10 || x > box.r + 10 || y < box.t || y > box.b) return false;
    if (y < box.e) { var k = (y - box.t) / Math.max(1, box.e - box.t); return Math.abs(x - box.cx) < 40 + k * (box.r - box.l) * 0.5; }
    return true;
  }

  /* ---------- どこをさわったか ---------- */
  var KNB = {};
  function hitTest(x, y) {
    var S = LY.S, i, best = null, bd = 1e9;
    var M = LY.medal;
    if (y < M.y + M.dy * 1.5 && x < M.x + M.dx * (M.per + 0.5)) {
      var mi = -1, md = 1e9, mo = {};
      for (var q = 0; q < IDS.length; q++) { LY.medalPos(q, mo); var dd = Math.hypot(x - mo.x, y - mo.y); if (dd < md) { md = dd; mi = q; } }
      return { type: 'medal', id: mi >= 0 && md < M.dx ? IDS[mi] : null };
    }
    /* こわれているときは、直す場所の合図のまわりを先に */
    if (G.broken) for (var sk in spots) { var sp = spots[sk]; if (sk !== 'flag' && Math.hypot(x - sp.x, y - sp.y) < sp.r * 1.3) return { type: 'repair', what: sk }; }
    /* 落ちている小物（近いもの） */
    var bi = null, bdd = 1e9;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.st === 'on' || it.st === 'ret' || it.st === 'fly' || it.st === 'fall' || it.sx < -900) continue;
      var r = Math.max(40 * S, 0.45 * it.ss), d = Math.hypot(x - it.sx, y - it.sy);
      if (d < r && d < bdd) { bdd = d; bi = it; }
    }
    if (bi) return { type: 'item', it: bi };
    function cand(type, cx, cy, r) { var d = Math.hypot(x - cx, y - cy) / r; if (d < 1 && d < bd) { bd = d; best = { type: type }; } }
    cand('bell', LY.bell.x, LY.bell.y - 12 * S, 44 * S);
    var kn = LY.knob(CT.leverA, KNB);
    cand('lever', kn.x, kn.y, 60 * S);
    /* レバーの動く半円のどこでも */
    var lx = x - LY.pivot.x, ly = y - LY.pivot.y;
    if (ly < 12 * S && lx > -70 * S && Math.hypot(lx, ly) < 125 * S && !best) { best = { type: 'lever' }; bd = 0.99; }
    cand('brake', LY.brake.x, LY.brake.y, 38 * S);
    cand('dir', LY.dir.x, LY.dir.y, 34 * S);
    if (best) return best;
    /* 台のほかの所：近いほうのボタン */
    var st = LY.stand;
    if (x > st.x - 92 * S && x < st.x + 92 * S && y > st.y - 112 * S && y < st.y + 8 * S) return { type: Math.hypot(x - LY.brake.x, y - LY.brake.y) < Math.hypot(x - LY.dir.x, y - LY.dir.y) ? 'brake' : 'dir' };
    var o = LY.organ;
    if (x > o.x - 108 * S && x < o.x + 108 * S && y > o.y - 185 * S && y < o.y + 10 * S) return { type: 'organ' };
    if (flagIt && flagIt.st === 'ground' && Math.hypot(x - flagIt.sx, y - flagIt.sy) < Math.max(50 * S, 0.6 * flagIt.ss)) return { type: 'flag' };
    if (G.broken && inCarousel(x, y)) { var w = nearestSpot(x, y); if (w) return { type: 'repair', what: w }; }
    if (C.topX !== undefined && Math.hypot(x - C.topX, (y - C.topY) * 0.85) < Math.max(64 * S, 1.5 * C.topS)) return { type: 'top' };
    var h = C.hitHorse(x, y, 1.05);
    if (h) return { type: 'horse', h: h };
    if (inCarousel(x, y)) return { type: 'body' };
    if (SC.wheelX !== undefined && Math.hypot((x - SC.wheelX) / 0.86, y - SC.wheelY) < SC.wheelR * 1.08) return { type: 'wheel' };
    if (y < SC.horizonY()) return { type: 'sky' };
    return { type: 'ground' };
  }
  PL.hitTest = hitTest;

  /* ---------- 入力 ---------- */
  var ptrs = {};
  function now() { return g.performance.now() / 1000; }
  PL.down = function (id, x, y) {
    var hit = hitTest(x, y), S = LY.S;
    var p = { id: id, x0: x, y0: y, x: x, y: y, held: 0, moved: false, hit: hit, done: false, hist: [[x, y, now()]], rep: 0 };
    ptrs[id] = p;
    if (hit.type !== 'medal') G.ring(x, y);
    var h;
    switch (hit.type) {
      case 'medal': if (hit.id && found[hit.id]) { medalPop[hit.id] = 1; sfx('found'); } break;
      case 'bell': G.bellTap(); break;
      case 'lever': G.leverTap(); break;
      case 'brake': CT.brakeDown = true; sfx('brakePress'); break;
      case 'dir': G.dirTap(); break;
      case 'organ': sfx('tap'); CT.drum = 1; break;
      case 'item': pickUp(hit.it); break;
      case 'flag':
        if (flagIt) { flagIt.st = 'ret'; flagIt.u = 0; flagIt.T = 1.1; flagIt.apex = 1.5; flagIt.p0 = { x: flagIt.x, y: flagIt.y, z: flagIt.z }; sfx('jump', 0); }
        break;
      case 'repair':
        if (hit.what === 'steam') G.fixSteam(); else if (hit.what === 'bulbs') G.fixBulbs(); else if (hit.what === 'lean') G.fixLean();
        break;
      case 'top': G.topTap(); G.burst(x, y, 8); break;
      case 'horse': horseTap(hit.h, x, y); break;
      case 'body': case 'ground':
        var res = G.rideTap(x, y);
        G.burst(x, y, G.phase === 'climax' ? 16 : 11);
        if (res !== 'start') A.chime(x / Math.max(1, V.W));
        break;
      case 'wheel':
        SC.wheelBoost = 1; sfx('wheel'); G.burst(x, y, 10); PL.find('wheel', x, y);
        break;
      case 'sky': shootingStar(x, y); PL.find('star', x, y); G.burst(x, y, 6); break;
    }
  };
  function horseTap(h, x, y) {
    var res = G.rideTap(x, y);
    h.glow = 1;
    /* タイミング：上下にゆれていて、いちばん上の近くでさわると大ジャンプ */
    var bobbing = Math.abs(bobRate) > 0.5 && G.tempoMode !== 4;
    if (h.hop < 0.03) {
      if (bobbing && h.bob > 0.55) {
        h.hopV = 3.4; sfx('jump', h.sx / V.W - 0.5); PL.find('jump', x, y); G.ride.jumps++;
        G.burst(h.sx, h.sy - 0.4 * h.ss * h.s, 14);
      } else { h.hopV = 1.8; sfx('hop', h.bob); }
    }
    /* 回数：すばやく3回でくるりん */
    h.taps = (h.taps || []).filter(function (t) { return G.t - t < 1.5; });
    h.taps.push(G.t);
    if (h.taps.length >= 3 && !h.spinV) { h.spinV = TAU / 0.8; h.taps.length = 0; sfx('spin'); PL.find('spin', x, y); }
    /* 小物が落ちている木馬：落ちている場所へ光の道しるべ */
    if (h.rider && h.rider.st !== 'on' && h.rider.st !== 'ret' && h.rider.sx > -900) trails.push({ h: h, it: h.rider, t: 0 });
    if (res !== 'start') A.chime(x / Math.max(1, V.W), bobbing && h.bob > 0.55 ? 12 : 0);
    G.burst(x, y, G.phase === 'climax' ? 14 : 9);
  }
  var trails = [];
  PL.move = function (id, x, y) {
    var p = ptrs[id]; if (!p) return;
    p.x = x; p.y = y;
    var t = now();
    p.hist.push([x, y, t]);
    while (p.hist.length > 2 && t - p.hist[0][2] > 0.16) p.hist.shift();
    if (!p.moved && Math.hypot(x - p.x0, y - p.y0) > 26 * LY.S) {
      p.moved = true;
      var ty = p.hit.type;
      p.swipe = ty === 'horse' || ty === 'body' || ty === 'ground' || ty === 'top';
    }
  };
  PL.up = function (id, x, y) {
    var p = ptrs[id]; if (!p) return;
    if (x !== undefined) PL.move(id, x, y);
    delete ptrs[id];
    var ty = p.hit.type;
    if (p.swipe) {
      var h0 = p.hist[0], h1 = p.hist[p.hist.length - 1], dtt = Math.max(0.03, h1[2] - h0[2]);
      var vx = (h1[0] - h0[0]) / dtt;
      if (Math.abs(vx) > 180 * LY.S) {
        C.pw(C.RP, 0, 1, P);
        var om = vx / (P.s * C.RP);
        G.push(U.clamp(om * 0.3, -0.9, 0.9));
      }
      return;
    }
    if (ty === 'brake') { CT.brakeDown = false; if (!p.done) G.brakeTap(); else G.brakeEnd(); }
    else if (ty === 'organ' && !p.done) G.organTap();
  };
  PL.cancel = function (id) { var p = ptrs[id]; if (!p) return; if (p.hit.type === 'brake') CT.brakeDown = false; delete ptrs[id]; };
  /* 確認用：その場所をちょんとさわる */
  PL.tapAt = function (x, y) { PL.down('t', x, y); PL.up('t'); };
  function updHolds(dt) {
    for (var id in ptrs) {
      var p = ptrs[id]; p.held += dt;
      var ty = p.hit.type;
      if (ty === 'lever' && p.held > 0.55) { p.rep -= dt; if (p.rep <= 0) { p.rep = 0.42; G.leverDown(); } }
      else if (ty === 'brake' && !p.done && p.held > 0.3) { p.done = true; G.brakeStart(); }
      else if (ty === 'organ' && !p.done && p.held > 0.6) { p.done = true; G.organHold(); }
      else if (ty === 'horse' && !p.done && !p.moved && p.held > 0.75) {
        /* 長くおさえる：毛色がかわる（保存） */
        p.done = true;
        var h = p.hit.h; h.v = (h.v + 1) % HS.NV; coats[h.idx] = h.v; save();
        h.glow = 1; sfx('coat'); G.burst(h.sx, h.sy, 12); PL.find('coat', h.sx, h.sy);
      }
    }
  }

  /* ---------- 毎フレーム ---------- */
  var lastBob = 0, bobRate = 0, watch = { rev: 0, tf: 0, ts: 0, tp: 0, dn: 0 }, lastBeat = -1, visBeat = 0;
  PL.update = function (dt) {
    if (dt <= 0) return;
    bobRate = (G.bobPh - lastBob) / dt; lastBob = G.bobPh;
    updHolds(dt);
    updItems(dt);
    updPuffs(dt);
    /* 道具の動き（ばね） */
    var ta = LY.leverAng(G.notch);
    CT.leverV += ((ta - CT.leverA) * 90 - CT.leverV * 9) * dt; CT.leverA += CT.leverV * dt;
    CT.bellV += (-CT.bellSw * 70 - CT.bellV * 3.2) * dt; CT.bellSw += CT.bellV * dt; CT.bellGlow = Math.max(0, CT.bellGlow - dt * 1.2);
    CT.dirA = U.approach(CT.dirA, G.dir > 0 ? 0 : Math.PI, 9, dt);
    CT.needleV += ((PR.needleFor(G.tempoMode) - CT.needle) * 80 - CT.needleV * 8) * dt; CT.needle += CT.needleV * dt;
    for (var i = 0; i < 7; i++) CT.pipe[i] = Math.max(0, CT.pipe[i] - dt * 4);
    CT.drum = Math.max(0, CT.drum - dt * 5);
    /* 音楽の拍：パイプがふくらみ、音符が出る（音が出せないときも、見た目は同じ速さで） */
    var aw0 = Math.abs(G.w), md = G.tempoMode;
    var vis = md === 4 ? false : md === 0 ? (G.everStarted && aw0 > 0.05 && !G.broken) : true;
    var vbpm = md === 0 ? U.clamp(108 * Math.pow(Math.max(0.05, aw0) / G.W_SLOW, 0.35), 62, 205) : 108 * G.TEMPO[md];
    if (vis) visBeat += dt * vbpm / 60;
    PL.musicVis = A.playing || vis;
    if (A.playing || vis) {
      var bb = Math.floor(A.playing ? A.beat : visBeat);
      if (bb !== lastBeat && bb >= 0) {
        lastBeat = bb;
        var pi = (bb * 3 + (bb >> 1)) % 7; CT.pipe[pi] = 1;
        if (bb % 3 === 0) CT.drum = 1;
        var px = LY.organ.x + (pi - 3) * 22 * LY.S;
        if (notes.length < 24) notes.push({ x: px, y: LY.organ.y - 150 * LY.S, vx: (Math.random() - 0.6) * 40 * LY.S, vy: -60 * LY.S, t: 0, life: 1.8, m: G.tempoMode });
      }
    } else lastBeat = -1;
    for (i = notes.length - 1; i >= 0; i--) { var n = notes[i]; n.t += dt; n.x += n.vx * dt + Math.sin(n.t * 5 + i) * 18 * LY.S * dt; n.y += n.vy * dt; if (n.t > n.life) notes.splice(i, 1); }
    /* ベルの波 */
    for (i = waveQ.length - 1; i >= 0; i--) { var q = waveQ[i]; q.t -= dt; if (q.t <= 0) { if (q.h.hop < 0.05) q.h.hopV = 1.4; waveQ.splice(i, 1); } }
    /* 電球の直しの「またちょっと消えた」 */
    for (i = relapseQ.length - 1; i >= 0; i--) { relapseQ[i] -= dt; if (relapseQ[i] <= 0) { relapseQ.splice(i, 1); if (G.broken && G.steam > 0.3) { G.outFrac = Math.min(0.55, G.outFrac + 0.07); sfx('fizzle'); } } }
    /* 観覧車 */
    SC.wheelBoost = U.approach(SC.wheelBoost || 0, 0, 0.35, dt);
    SC.wheelA = (SC.wheelA || 0) + dt * (0.035 + 0.55 * SC.wheelBoost);
    /* 続けて見ていると見つかること */
    var aw = Math.abs(G.w), m = G.tempoMode;
    watch.rev = G.w < -0.25 ? watch.rev + dt : 0;
    if (watch.rev > 1.5) PL.find('reverse', V.W / 2, V.H * 0.6);
    watch.tf = (m === 1 || m === 2) && aw > 0.1 ? watch.tf + dt : 0;
    if (watch.tf > 2) PL.find('tfast', LY.organ.x, LY.organ.y - 120 * LY.S);
    watch.ts = m === 3 && aw > 0.1 ? watch.ts + dt : 0;
    if (watch.ts > 2) PL.find('tslow', LY.organ.x, LY.organ.y - 120 * LY.S);
    watch.tp = m === 4 && aw > 0.2 ? watch.tp + dt : 0;
    if (watch.tp > 1.5) PL.find('tstop', LY.organ.x, LY.organ.y - 120 * LY.S);
    watch.dn = m !== 0 && m !== 4 && aw < 0.03 ? watch.dn + dt : 0;
    if (watch.dn > 2) PL.find('dance', V.W / 2, V.H * 0.6);
    /* 空 */
    for (i = shoot.length - 1; i >= 0; i--) { var s = shoot[i]; s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.t > s.life) shoot.splice(i, 1); }
    for (i = fws.length - 1; i >= 0; i--) { fws[i].t += dt; if (fws[i].t > 1.9) fws.splice(i, 1); }
    if (endFx) {
      endFx.t += dt;
      if (endFx.type === 'great') { fwT -= dt; if (fwT <= 0) { firework(); fwT = endFx.t < 14 ? 0.7 + Math.random() * 0.8 : 2.5 + Math.random() * 3; } }
      if (endFx.type === 'sleep') { bubT -= dt; if (bubT <= 0) { bubT = 0.7; sleepBubble(); } }
      if (endFx.type === 'upside') turnPings(dt);
    }
    for (i = bubbles.length - 1; i >= 0; i--) { var b = bubbles[i]; b.t += dt; if (b.t < 0) continue; b.y -= 22 * LY.S * dt; b.x += Math.sin(b.t * 2 + b.ph) * 10 * LY.S * dt; if (b.t > b.life) bubbles.splice(i, 1); }
    for (i = trails.length - 1; i >= 0; i--) { trails[i].t += dt; if (trails[i].t > 1.4) trails.splice(i, 1); }
    for (i = flights.length - 1; i >= 0; i--) { var f = flights[i]; f.t += dt; if (f.t > 1.0 && !f.done) { f.done = true; medalPop[IDS[f.i]] = 1; sfx('found'); } if (f.t > 1.1) flights.splice(i, 1); }
    for (var kk in medalPop) { medalPop[kk] -= dt * 1.5; if (medalPop[kk] <= 0) delete medalPop[kk]; }
    updBox(); updSpots();
  };
  var notes = [], turnI = 0, turnT = 0;
  function turnPings(dt) {
    turnT -= dt;
    if (turnT <= 0 && turnI < 10) { turnT = 0.18; sfx('turn', turnI * 2, (turnI % 2) * 0.6 - 0.3); turnI++; }
  }
  G.on('ending', function () { turnI = 0; turnT = 0.4; });
  function sleepBubble() {
    var best = null;
    for (var tries = 0; tries < 6; tries++) { var h = C.horses[Math.floor(Math.random() * 15)]; if (h.lz > 1.5 && h.ss) { best = h; break; } }
    if (!best) return;
    var bx = best.sx + (Math.random() - 0.5) * 20, by = best.sy - 0.55 * best.ss * best.s;
    for (var q = 0; q < 3; q++) bubbles.push({ x: bx + q * 6 * LY.S, y: by - q * 16 * LY.S, r: (5 + q * 5 + Math.random() * 3) * LY.S, t: -q * 0.35, life: 3.2, ph: Math.random() * 6 });
  }

  /* ---------- 描く ---------- */
  /* 空（回転木馬より奥）：虹・花火・流れ星 */
  PL.drawSky = function (ctx) {
    var i, a;
    var rb = endFx && endFx.type === 'rainbow' ? U.smooth(endFx.t / 3) : 0;
    var fx = G.fixedT >= 0 ? U.sat(1 - (G.t - G.fixedT - 4) / 3) * U.sat((G.t - G.fixedT) / 1.5) : 0;
    var arch = Math.max(rb, fx * 0.7);
    if (arch > 0.01) {
      var cx = box.cx, cy = SC.horizonY() + 40 * LY.S, R = Math.min(V.W * 0.5, (cy - 20) * 0.98);
      var cols = ['255,90,90', '255,170,70', '255,240,110', '110,230,110', '100,170,255', '170,120,255'];
      ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = R * 0.045;
      for (i = 0; i < cols.length; i++) {
        ctx.strokeStyle = 'rgba(' + cols[i] + ',' + (0.22 * arch).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(cx, cy, R * (1 - i * 0.045), Math.PI, TAU); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (fws.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < fws.length; i++) {
        var f = fws[i], k = f.t / 1.9, fa = (1 - k) * (1 - k), sz = (10 + 6 * (1 - k)) * LY.S, gy = 40 * LY.S * f.t * f.t;
        if (f.t < 0.25) { ctx.globalAlpha = 0.6 * (1 - f.t / 0.25); var fl = 70 * LY.S; ctx.drawImage(GL.white, f.x - fl, f.y - fl, fl * 2, fl * 2); }
        ctx.globalAlpha = U.clamp(fa * 1.2, 0, 1);
        var e = 1 - Math.exp(-2.4 * f.t);
        for (var j = 0; j < f.ps.length; j++) {
          var px = f.x + f.ps[j][0] * e * 0.9, py = f.y + f.ps[j][1] * e * 0.9 + gy;
          ctx.drawImage(GL.bulbs[(f.ci + (j % 3 === 0 ? 1 : 0)) % 6], px - sz, py - sz, sz * 2, sz * 2);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    for (i = 0; i < shoot.length; i++) {
      var s = shoot[i], sa = Math.sin(Math.PI * s.t / s.life);
      var tl = 0.22, gr = ctx.createLinearGradient(s.x - s.vx * tl, s.y - s.vy * tl, s.x, s.y);
      gr.addColorStop(0, 'rgba(255,250,220,0)'); gr.addColorStop(1, 'rgba(255,250,220,' + (0.8 * sa).toFixed(3) + ')');
      ctx.strokeStyle = gr; ctx.lineWidth = 3 * LY.S; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x - s.vx * tl, s.y - s.vy * tl); ctx.lineTo(s.x, s.y); ctx.stroke();
      PR.glowAt(ctx, GL.star, s.x, s.y, 22 * LY.S, sa);
    }
  };
  /* 街灯の上の小物 */
  PL.drawLampItems = function (ctx) {
    for (var i = 0; i < items.length; i++) if (items[i].st === 'lamp') drawLoose(ctx, items[i], 0.95);
  };
  /* 回転木馬の手前（さくより奥）：湯気・飛んでいる小物・広場の小物・空の風船 */
  PL.drawMid = function (ctx) {
    var b = bright(), i, it;
    drawPuffs(ctx);
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it.st === 'rise' || it.st === 'sky') { drawLoose(ctx, it, Math.max(0.7, b)); continue; }
      if (it.st === 'ground' && Math.hypot(it.x, it.z) < 7.45) drawLoose(ctx, it, b);
    }
    if (flagIt && flagIt.st === 'ground') drawLoose(ctx, flagIt, b);
  };
  PL.drawFront = function (ctx, t) {
    var b = bright(), i, it, S = LY.S;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it.st === 'fence' || (it.st === 'ground' && Math.hypot(it.x, it.z) >= 7.45)) drawLoose(ctx, it, b);
    }
    for (i = 0; i < items.length; i++) { it = items[i]; if (it.st === 'fly' || it.st === 'ret') drawLoose(ctx, it, b); }
    if (flagIt && (flagIt.st === 'fly' || flagIt.st === 'ret')) drawLoose(ctx, flagIt, b);
    /* 道しるべ（木馬から落ちた小物へ） */
    if (trails.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < trails.length; i++) {
        var tr = trails[i], h = tr.h, it2 = tr.it; if (it2.sx < -900) continue;
        for (var q = 0; q < 10; q++) {
          var u = (q / 10 + tr.t * 0.9) % 1, x = U.lerp(h.sx, it2.sx, u), y = U.lerp(h.sy, it2.sy, u) - Math.sin(Math.PI * u) * 60 * S;
          ctx.globalAlpha = 0.7 * Math.sin(Math.PI * Math.min(1, tr.t / 1.4)) * Math.sin(Math.PI * u);
          ctx.drawImage(GL.star, x - 12 * S, y - 12 * S, 24 * S, 24 * S);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    /* ほたる（明かりを消して終わったとき） */
    if (endFx && endFx.type === 'night') {
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < flies.length; i++) {
        var fl = flies[i]; fl.a += fl.sp * 0.016;
        cam.proj(Math.sin(fl.a) * fl.r, fl.y + 0.3 * Math.sin(t * 0.7 + fl.ph), Math.cos(fl.a) * fl.r, P);
        var fa = U.sat(endFx.t / 2) * (0.15 + 0.85 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.7 + fl.ph * 3), 2));
        ctx.globalAlpha = fa; var fs = Math.max(8, 0.22 * P.s);
        ctx.drawImage(GL.bulbs[3], P.x - fs, P.y - fs, fs * 2, fs * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    /* おやすみのあわ */
    for (i = 0; i < bubbles.length; i++) {
      var bu = bubbles[i]; if (bu.t < 0) continue;
      var ba = Math.sin(Math.PI * bu.t / bu.life) * 0.75, br = bu.r * (0.6 + 0.4 * bu.t / bu.life);
      ctx.strokeStyle = 'rgba(220,230,255,' + ba.toFixed(3) + ')'; ctx.lineWidth = 2 * S;
      ctx.beginPath(); ctx.arc(bu.x, bu.y, br, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,' + (ba * 0.8).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(bu.x - br * 0.35, bu.y - br * 0.35, br * 0.22, 0, TAU); ctx.fill();
    }
    /* 直す場所の合図 */
    for (var k in spots) PR.hintRing(ctx, spots[k].x, spots[k].y, spots[k].r, 1, t + k.length);
    /* 運転台とオルガン */
    var kk = 0.62 + 0.25 * Math.max(G.lit, 1 - G.dusk) + 0.15;
    PR.drawStand(ctx, { k: kk, t: t, notch: G.notch, heat: G.heat, leverA: CT.leverA, leverAnim: G.leverAnim, bellSw: CT.bellSw, bellGlow: CT.bellGlow, brakeDown: CT.brakeDown, dir: G.dir, dirA: CT.dirA });
    PR.drawOrgan(ctx, { k: kk, t: t, pipe: CT.pipe, drum: CT.drum, needle: CT.needle, mode: G.tempoMode });
    for (i = 0; i < notes.length; i++) {
      var n = notes[i], na = Math.sin(Math.PI * n.t / n.life);
      PR.note(ctx, n.x, n.y, 14 * S, U.css(PR.MODE_COL[n.m] || PR.MODE_COL[0]), na * 0.9);
    }
    /* 手順の合図：明かり → ベル → レバー（止まっているとき） */
    var stopped = G.notch === 0 && Math.abs(G.w) < 0.05 && !G.broken;
    if (stopped && G.phase === 'idle' && G.lightOn) {
      if (G.bellT < G.lightT) PR.hintRing(ctx, LY.bell.x, LY.bell.y, 44 * S, 1, t);
      else { LY.knob(CT.leverA, KNB); PR.hintRing(ctx, KNB.x, KNB.y, 46 * S, 1, t); }
    } else if (stopped && G.phase === 'rest' && G.phT > 4) PR.hintRing(ctx, LY.knob(CT.leverA, KNB).x, KNB.y, 42 * S, 0.6, t);
    drawMedals(ctx, t);
  };
  /* メダルは描きおき（見つけたときと画面の大きさが変わったときだけ描きなおす） */
  var medC = null, medKey = '';
  function drawMedals(ctx, t) {
    var M = LY.medal, i, o = {}, popping = false;
    for (var pk in medalPop) popping = true;
    var key = Object.keys(found).length + ':' + V.W + 'x' + V.H + ':' + V.dpr.toFixed(2);
    if (!popping) {
      var cw = Math.ceil((M.x + M.dx * (M.per + 1)) * V.dpr), ch = Math.ceil((M.y + M.dy * 2 + M.r) * V.dpr);
      if (!medC || key !== medKey) {
        medC = medC || U.canvas(cw, ch);
        if (medC.width !== cw || medC.height !== ch) { medC.width = cw; medC.height = ch; }
        var mx = medC.getContext('2d');
        mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, cw, ch);
        mx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
        medalsTo(mx, t);
        medKey = key;
      }
      ctx.drawImage(medC, 0, 0, medC.width / V.dpr, medC.height / V.dpr);
    } else medalsTo(ctx, t);
    drawFlights(ctx);
  }
  function medalsTo(ctx, t) {
    var M = LY.medal, i, o = {};
    for (i = 0; i < IDS.length; i++) {
      LY.medalPos(i, o);
      var id = IDS[i], has = found[id], pop = medalPop[id] || 0, r = M.r * (1 + 0.5 * Math.sin(Math.PI * pop));
      if (!has) {
        ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,210,0.22)'; ctx.lineWidth = 1.2 * LY.S; ctx.stroke();
        continue;
      }
      var c = PR.GLYPH_COL[id] || [1, 1, 1];
      ctx.fillStyle = U.css(U.scale3(c, 0.55)); ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = U.css([1, 0.85, 0.45]); ctx.lineWidth = 1.6 * LY.S; ctx.stroke();
      PR.glyph(ctx, id, o.x, o.y, r * 0.95);
      if (pop > 0) PR.glowAt(ctx, GL.warm, o.x, o.y, r * 4, pop);
    }
  }
  function drawFlights(ctx) {
    var i, o = {};
    /* 見つけたしるしの星がメダルへ飛ぶ */
    for (i = 0; i < flights.length; i++) {
      var f = flights[i], u = U.easeInOut(Math.min(1, f.t / 1.0));
      LY.medalPos(f.i, o);
      var x = U.lerp(f.x0, o.x, u), y = U.lerp(f.y0, o.y, u) - Math.sin(Math.PI * u) * 80 * LY.S;
      PR.glowAt(ctx, GL.star, x, y, 34 * LY.S * (1 - 0.4 * u), 1);
      PR.glowAt(ctx, GL.bulbs[0], x, y, 16 * LY.S, 0.8);
    }
  }
  function hereFind(id, p) {
    cam.proj(p.x, p.y, p.z, Q);
    PL.find(id, Q.x, Q.y);
  }

  /* ---------- 状態（描く側へ渡す） ---------- */
  PL.fill = function (state) {
    state.mode = G.lightOn ? G.lightMode : -1;
    state.outFrac = G.outFrac; state.relapse = G.relapseT || 0;
    state.flagOff = G.flagOff; state.flagFlip = (endFx && endFx.type === 'upside') || G.w < -0.05;
    state.bandage = G.bandage;
  };

  PL.init = function () {
    load();
    for (var k in coats) { var h = C.horses[+k]; if (h) h.v = coats[k] % HS.NV; }
    initItems();
    hookEvents();
  };
  PL.spotsGet = function () { return spots; };
  PL.flagGet = function () { return flagIt; };
  PL.debug = function () {
    return { items: items.map(function (i) { return i.k + ':' + i.st; }), found: Object.keys(found), broken: G.broken, notch: G.notch, w: G.w, phase: G.phase, ending: G.ending, tempo: G.tempoMode, heat: G.heat };
  };
})(window);
