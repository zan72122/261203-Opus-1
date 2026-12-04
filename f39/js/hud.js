/* ロープウェイ — 画面の上の遊び（文字なし）
   ・なかみ窓：ゴンドラの中を横から切って見せる大きな絵（荷物・乗っている人・重さのばね・はかり）
   ・台車：ふもとの駅で 荷物をのせる
   ・操作ボタン：みどり＝すすむ（長押しで いそぐ）／あか＝とまる（長く止めると けしき）／きいろ＝もどる
   ・シール（見つけた結果）・星（山頂での できばえ）・小さな効果（葉っぱ・鳥・虹の輪・紙ふぶき・湯気）
   座標は CSS px。 */
(function (g) {
  'use strict';
  var RW = g.RW, U = RW.U, V = RW.view, W = RW.world, R = RW.rope, S = RW.sky, P = RW.cargo;
  var H = RW.hud = { lay: null, waitK: 1, ptrs: {}, parts: [], pops: [], doodles: [], stars: null, starT: 0, btnA: { go: 0, stop: 0, back: 0 } };
  var G = null;
  var PG = P.PG;                        /* ゴンドラのゆれ → 絵のかたむき（大きめに見せる） */
  var PEOPLE = P.PEOPLE;
  var people = [];                      /* 乗っている人の状態 */
  for (var pi = 0; pi < 3; pi++) people.push({ x: PEOPLE[pi], jump: 0, vy: 0, wave: 0, look: 0, wow: 0, col: [[70, 120, 200], [236, 170, 40], [90, 170, 110]][pi], hair: [[60, 40, 30], [30, 26, 24], [120, 70, 40]][pi], kid: pi === 1 });

  H.init = function () { G = RW.game; };

  /* ---------- 置き場所 ---------- */
  function layout() {
    var Wd = V.W, Hh = V.H, u = Math.min(Wd / 1194, Hh / 834);
    var portrait = Hh > Wd * 1.1;
    var k = U.smooth(H.waitK);
    /* 駅：大きく（左より）。のりもの中：左下に小さく */
    var cwA = Math.min(470 * u, Wd * (portrait ? 0.62 : 0.42)), cwB = Math.min(380 * u, Wd * (portrait ? 0.56 : 0.33));
    var cw = U.lerp(cwB, cwA, k);
    var pxA = portrait ? Wd * 0.38 : Wd * 0.33, pyA = Hh * (portrait ? 0.46 : 0.30);
    var pxB = 24 * u + cwB * 0.6, pyB = Hh - 30 * u - cwB * 0.72;
    var L = {
      u: u, k: k, cw: cw, ch: cw * 0.46, s: cw * 0.47,
      px: U.lerp(pxB, pxA, k), py: U.lerp(pyB, pyA, k),
      br: 44 * u, by: Hh - 74 * u
    };
    L.hang = cw * 0.15 + cw * 0.008 * U.clamp(P.weight(), -2, 12);
    L.top = L.hang; L.fy = L.hang + L.ch * 0.86; L.bot = L.hang + L.ch;
    /* ボタン（右下に横ならび：もどる・とまる・すすむ） */
    L.btn = {
      go: { x: Wd - 78 * u, y: L.by, r: L.br * 1.05 },
      stop: { x: Wd - 196 * u, y: L.by, r: L.br * 1.12 },
      back: { x: Wd - 306 * u, y: L.by + 6 * u, r: L.br * 0.86 }
    };
    /* 台車（駅のときだけ） */
    var cartX0 = L.px + cw * 0.56 + 24 * u, cartX1 = Math.min(Wd - 30 * u, cartX0 + 380 * u);
    if (portrait) { cartX0 = Wd * 0.1; cartX1 = Wd * 0.9; }
    L.cart = { x0: cartX0, x1: cartX1, y: portrait ? L.py + L.bot + 150 * u : L.py + L.fy + 4 * u, s: Math.min(L.s * 1.0, (cartX1 - cartX0) * 0.42) };
    H.lay = L;
    return L;
  }
  H.layout = layout;

  /* ゴンドラの中の座標 ⇄ 画面 */
  function tilt() { return (G.cabA.phi || 0) * PG; }
  H.tilt = tilt;
  function toLocal(x, y, o) {
    var L = H.lay, t = tilt(), dx = x - L.px, dy = y - L.py, c = Math.cos(t), s = Math.sin(t);
    /* 画面 = 支点 + 回転(-t)・ローカル  →  ローカル = 回転(t)・(画面-支点) */
    o.x = dx * c - dy * s; o.y = dx * s + dy * c;
    return o;
  }
  function toScreen(lx, ly, o) {
    var L = H.lay, t = -tilt(), c = Math.cos(t), s = Math.sin(t);
    o.x = L.px + lx * c - ly * s; o.y = L.py + lx * s + ly * c;
    return o;
  }
  H.toScreen = toScreen;
  /* 床の上の位置（単位）→ ローカル px */
  function itemLocal(it) {
    var L = H.lay, s = L.s, up = Math.abs(Math.sin(it.a || 0)), hh = it.T.h * (1 - up) + it.T.w * 2 * up;
    return { x: it.x * s, y: L.fy - (it.y + hh * 0.5) * s, hw: (it.T.w * (1 - up) + it.T.h * 0.5 * up) * s, hh: hh * 0.5 * s };
  }
  function cartPos(it) {
    var L = H.lay, C = L.cart, n = Math.max(1, P.cart.length + P.cab.length), slot = it.slot;
    var perRow = Math.ceil(n / 2), row = slot < perRow ? 0 : 1, col = row ? slot - perRow : slot;
    var nRow = row ? n - perRow : perRow;
    var span = C.x1 - C.x0, gap = span / Math.max(1, perRow);
    var x = C.x0 + gap * (col + 0.5) + (row ? gap * 0.5 * (perRow - nRow) : 0);
    var y = C.y + row * (C.s * 0.42 + 14 * L.u);
    return { x: x, y: y, s: C.s };
  }

  /* 確かめ用：台車の物・ゴンドラの中の物の 画面の位置 */
  H.cartXY = function (it) { var p = cartPos(it); return { x: p.x, y: p.y - it.T.h * 0.5 * p.s - (it.T.float ? it.T.h * 0.4 * p.s : 0) }; };
  H.cabXY = function (it) { var q = itemLocal(it); return toScreen(q.x, q.y, {}); };

  /* ---------- 入力 ---------- */
  var tmpo = {}, o3 = {};
  function hitButtons(x, y) {
    var L = H.lay;
    for (var k in L.btn) {
      if (H.btnA[k] < 0.3) continue;
      var b = L.btn[k];
      if (Math.hypot(x - b.x, y - b.y) < b.r * 1.25) return k;
    }
    return null;
  }
  function hitCart(x, y) {
    if (H.waitK < 0.6 || G.phase !== 'wait') return null;
    var best = null, bd = 1e9;
    for (var i = 0; i < P.cart.length; i++) {
      var it = P.cart[i], p = cartPos(it), s = p.s;
      var cx = p.x, cy = p.y - it.T.h * 0.5 * s - (it.T.float ? it.T.h * 0.4 * s : 0);
      var rx = Math.max(it.T.w * s, 26 * H.lay.u) + 8 * H.lay.u, ry = Math.max(it.T.h * 0.5 * s, 26 * H.lay.u) + 10 * H.lay.u;
      var d = Math.abs(x - cx) / rx + Math.abs(y - cy) / ry;
      if (d < 1.2 && d < bd) { bd = d; best = it; }
    }
    return best;
  }
  /* ゴンドラの中：荷物・りんご・人・窓・かべ */
  function hitCab(x, y) {
    var L = H.lay;
    toLocal(x, y, tmpo);
    var lx = tmpo.x, ly = tmpo.y, half = L.cw * 0.5;
    if (lx < -half - 10 * L.u || lx > half + 10 * L.u || ly < L.top - 16 * L.u || ly > L.bot + 12 * L.u) {
      /* つり金具・ばねのあたり */
      if (Math.abs(lx) < 30 * L.u && ly > -20 * L.u && ly < L.top) return { kind: 'body', side: 0 };
      return null;
    }
    var best = null, bd = 1e9, i, it, q, d, pad = 12 * L.u;
    for (i = 0; i < P.loose.length; i++) {
      it = P.loose[i]; q = itemLocal(it);
      d = Math.hypot(lx - q.x, ly - q.y);
      if (d < Math.max(q.hw, 18 * L.u) + pad && d < bd) { bd = d; best = { kind: 'apple', it: it }; }
    }
    for (i = 0; i < P.cab.length; i++) {
      it = P.cab[i];
      if (it.T.float) {
        var bx = it.x * L.s, byy = L.top + L.ch * 0.2;
        d = Math.hypot(lx - bx, ly - byy) * 0.8;
      } else if (it.perch >= 0) {
        q = { x: it.x * L.s, y: L.fy - 0.66 * L.s }; d = Math.hypot(lx - q.x, ly - q.y);
      } else {
        q = itemLocal(it);
        if (Math.abs(lx - q.x) > q.hw + pad || Math.abs(ly - q.y) > q.hh + pad) continue;
        d = Math.hypot((lx - q.x) / Math.max(q.hw, 1), (ly - q.y) / Math.max(q.hh, 1)) * 20;
      }
      if (d < Math.max(40 * L.u, 0) && d < bd) { bd = d; best = { kind: 'item', it: it }; }
    }
    if (best) return best;
    /* 人 */
    for (i = 0; i < people.length; i++) {
      var hx = people[i].x * L.s, hy = L.fy - 0.5 * L.s;
      if (Math.abs(lx - hx) < 0.14 * L.s && ly > hy - 0.12 * L.s && ly < L.fy) return { kind: 'person', i: i };
    }
    /* 窓（くもっている時は絵をかく） */
    /* side：押す向き（左をさわると右へ） */
    if (ly > L.top + L.ch * 0.18 && ly < L.top + L.ch * 0.56) return { kind: 'window', lx: lx, ly: ly, side: lx < 0 ? 1 : -1 };
    return { kind: 'body', side: lx < 0 ? 1 : -1 };
  }
  /* 3D のゴンドラ */
  function hit3D(x, y) {
    var best = null;
    [['red', G.cabA], ['blue', G.cabB]].forEach(function (e) {
      var cab = e[1], p = R.pose(cab.s);
      if (!V.proj(p.x, p.y - R.HANG - R.BODY * 0.5 - 0.6, cab.z, o3)) return;
      var r = Math.max(34, 5.5 * o3.k);
      if (Math.hypot(x - o3.x, y - o3.y) < r && (!best || o3.d < best.d)) best = { kind: e[0], d: o3.d, side: x < o3.x ? 1 : -1 };
    });
    return best;
  }

  H.down = function (id, x, y) {
    if (!H.lay) layout();
    var b = hitButtons(x, y), h = null;
    if (b) h = { kind: 'btn', b: b };
    else {
      var ci = hitCart(x, y);
      if (ci) h = { kind: 'cart', it: ci };
      else h = hitCab(x, y) || hit3D(x, y);
    }
    if (!h) return false;
    h.x0 = x; h.y0 = y; h.x = x; h.y = y; h.t = 0; h.moved = false; h.drag = false; h.long = false;
    H.ptrs[id] = h;
    G.touch();
    if (h.kind === 'btn') {
      H.btnPress = { b: h.b, t: 0 };
      if (h.b === 'go') G.go(true);
      else if (h.b === 'stop') G.stopReq();
      else if (h.b === 'back') G.reverse();
    } else if (h.kind === 'body' || h.kind === 'red') {
      G.push(h.side || 0);
    } else if (h.kind === 'blue') {
      G.greet();
    } else if (h.kind === 'person') {
      var p = people[h.i]; p.vy = 1.8; p.wave = 2.5; G.emit('wave');
      /* 乗りもの中は ゴンドラもゆれる（さわった側から押す） */
      if (G.phase !== 'wait') G.push(people[h.i].x < 0 ? 1 : -1);
    } else if (h.kind === 'item' && G.phase !== 'wait' && !h.it.T.float) {
      G.push(h.it.x < 0 ? 0.6 : -0.6);
    } else if (h.kind === 'window') {
      if (G.phase === 'scenic' && G.scenic && G.scenic.zone === 'fog') addDoodle(h.lx, h.ly, true);
      else { G.push(h.side); }
    }
    return true;
  };
  H.move = function (id, x, y) {
    var h = H.ptrs[id];
    if (!h) return;
    h.x = x; h.y = y;
    if (!h.moved && Math.hypot(x - h.x0, y - h.y0) > 14 * H.lay.u) h.moved = true;
    if (h.moved && !h.drag && (h.kind === 'cart' || h.kind === 'item') && canDrag(h.it)) {
      h.drag = true; h.it.held = true; h.it.vx = 0; h.it.vy = 0;
      if (h.kind === 'item' && h.it.perch >= 0) h.it.perch = -1;
    }
  };
  function canDrag(it) { return it && !it.cracked && !(G.phase === 'arrive' || G.phase === 'view'); }
  H.up = function (id, x, y) {
    var h = H.ptrs[id];
    if (!h) return false;
    delete H.ptrs[id];
    if (h.kind === 'btn') {
      if (h.b === 'go') G.fastOff();
      if (h.b === 'stop') G.redUp();
      H.btnPress = null;
      return true;
    }
    if (h.kind === 'body' || h.kind === 'red' || h.kind === 'window') { G.calmOff(); return true; }
    if (h.kind === 'cart' || h.kind === 'item') {
      var it = h.it;
      if (h.drag) { dropItem(it, h, x, y); return true; }
      if (h.kind === 'cart') { if (G.phase === 'wait' && P.cart.indexOf(it) >= 0) P.load(it); }
      else if (P.cab.indexOf(it) >= 0) {
        if (it.down) P.rightUp(it);
        else if (G.phase === 'wait' && !it.cracked) P.unload(it);
        else P.poke(it);
      }
      G.afterCargo();
      return true;
    }
    if (h.kind === 'apple') { P.collect(h.it); return true; }
    return true;
  };
  /* 指をはなした所に置く */
  function dropItem(it, h, x, y) {
    var L = H.lay;
    it.held = false;
    toLocal(x, y, tmpo);
    var inside = Math.abs(tmpo.x) < L.cw * 0.52 && tmpo.y > L.top - 40 * L.u && tmpo.y < L.bot + 30 * L.u;
    var ux = U.clamp(tmpo.x / L.s, -0.95, 0.95);
    if (P.cart.indexOf(it) >= 0) {
      if (inside && G.phase === 'wait') P.load(it, ux);
    } else if (P.cab.indexOf(it) >= 0) {
      if (inside) {
        if (it.T.float) it.x = U.clamp(ux, -0.86, 0.86);
        else { it.x = U.clamp(ux, -1 + P.halfW(it), 1 - P.halfW(it)); it.y = Math.max(0.05, (L.fy - tmpo.y) / L.s - it.T.h * 0.5); it.vy = 0; it.vx = 0; }
        G.emit('hop', it.type);
      } else if (G.phase === 'wait') P.unload(it);
      else { it.y = 0.3; it.vy = 0; }
    }
    G.afterCargo();
  }
  H.cancelAll = function () {
    for (var id in H.ptrs) { var h = H.ptrs[id]; if (h.it) h.it.held = false; }
    H.ptrs = {}; G.fastOff(); G.redUp(); G.calmOff();
  };

  /* 長押しの見はり */
  function updatePtrs(dt) {
    for (var id in H.ptrs) {
      var h = H.ptrs[id];
      h.t += dt;
      if (h.kind === 'btn') {
        if (h.b === 'go' && h.t > 0.35) G.fastOn();
        if (h.b === 'stop') G.redHeld(h.t);
      }
      if ((h.kind === 'body' || h.kind === 'red' || h.kind === 'window') && !h.moved && h.t > 0.45) G.calmOn();
      if (h.drag && h.it) {
        var L = H.lay;
        toLocal(h.x, h.y, tmpo);
        h.it.dragX = h.x; h.it.dragY = h.y;
        if (P.cab.indexOf(h.it) >= 0) {
          if (h.it.T.float) h.it.x = U.clamp(tmpo.x / L.s, -0.86, 0.86);
          else { h.it.x = U.clamp(tmpo.x / L.s, -1 + P.halfW(h.it), 1 - P.halfW(h.it)); h.it.y = U.clamp((L.fy - tmpo.y) / L.s - h.it.T.h * 0.5, 0, 0.5); }
        }
      }
    }
  }

  /* ---------- 毎フレーム ---------- */
  H.update = function (dt) {
    if (!G) return;
    var wantWait = G.phase === 'wait' ? 1 : 0;
    H.waitK = U.approach(H.waitK, wantWait, 2.6, dt);
    if (Math.abs(H.waitK - wantWait) < 0.002) H.waitK = wantWait;
    layout();
    updatePtrs(dt);
    /* ボタンの出る・消える */
    var ph = G.phase, mv = G.moving();
    var want = {
      go: (ph === 'wait' || ph === 'stop' || ph === 'scenic' || ph === 'view' || ph === 'back' || (ph === 'arrive' && G.pt > 3) || mv) ? 1 : 0,
      stop: (mv && G.canStop()) || ph === 'stop' ? 1 : 0,
      back: (ph === 'up' || (ph === 'stop' && G.trip > 0)) && G.canStop() ? 1 : 0
    };
    for (var k in want) H.btnA[k] = U.approach(H.btnA[k], want[k], 6, dt);
    /* 乗っている人 */
    var t = tilt(), at = Math.abs(t);
    for (var i = 0; i < people.length; i++) {
      var p = people[i];
      if (p.jump > 0 || p.vy > 0) { p.vy -= 9 * dt; p.jump = Math.max(0, p.jump + p.vy * dt); if (p.jump === 0) p.vy = 0; }
      p.wave = Math.max(0, p.wave - dt);
      p.wow = U.approach(p.wow, at > 0.22 || G.phase === 'safety' ? 1 : 0, 4, dt);
      p.look = U.approach(p.look, G.phase === 'scenic' ? 1 : 0, 2, dt);
      p.lean = U.approach(p.lean || 0, -t * 0.6, 5, dt);
    }
    /* 効果の粒 */
    for (i = H.parts.length - 1; i >= 0; i--) {
      var q = H.parts[i];
      q.t += dt; q.vy += (q.gy || 0) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += (q.vr || 0) * dt;
      if (q.t > q.L) H.parts.splice(i, 1);
    }
    for (i = H.pops.length - 1; i >= 0; i--) { H.pops[i].t += dt; if (H.pops[i].t > 3.2) H.pops.splice(i, 1); }
    if (H.stars) H.starT += dt;
    if (H.starT > 7.5) H.stars = null;
    /* けしきの効果 */
    updateScenic(dt);
    /* 重すぎて止まった時の湯気 */
    if (G.phase === 'stall' || (G.strain > 0.4 && G.phase === 'up')) {
      steamT -= dt;
      if (steamT <= 0) { steamT = 0.22; spawnSteam(); }
    }
  };
  var steamT = 0;
  function spawnSteam() {
    var p = R.pose(G.cabA.s);
    if (V.proj(p.x, p.y + 0.6, G.cabA.z, o3) && o3.x > -50 && o3.x < V.W + 50) {
      var r = Math.max(4, 1.4 * o3.k);
      H.parts.push({ kind: 'steam', x: o3.x + (Math.random() - 0.5) * r, y: o3.y, vx: (Math.random() - 0.5) * r * 0.6 + 6, vy: -r * 1.4, r: r, t: 0, L: 1.6, rot: 0 });
    }
    /* なかみ窓の ばね からも */
    var L = H.lay;
    toScreen(0, L.top * 0.4, tmpo);
    H.parts.push({ kind: 'steam', x: tmpo.x + (Math.random() - 0.5) * 20 * L.u, y: tmpo.y, vx: (Math.random() - 0.5) * 20 * L.u, vy: -50 * L.u, r: 12 * L.u, t: 0, L: 1.4, rot: 0 });
  }

  /* ---------- 小さな出来事（G から呼ばれる） ---------- */
  H.burst = function (x, y, n, cols, sp) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.4 + Math.random() * 0.8) * (sp || 220) * H.lay.u;
      H.parts.push({ kind: 'spark', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * H.lay.u, gy: 260 * H.lay.u, r: (4 + Math.random() * 5) * H.lay.u, t: 0, L: 1.0 + Math.random() * 0.6, rot: Math.random() * 6, vr: 6, col: cols[i % cols.length] });
    }
  };
  H.confetti = function (n) {
    var cols = [[255, 90, 90], [255, 200, 60], [90, 190, 255], [120, 210, 120], [240, 140, 230], [255, 255, 255]];
    for (var i = 0; i < n; i++) {
      H.parts.push({ kind: 'conf', x: Math.random() * V.W, y: -20 - Math.random() * V.H * 0.4, vx: (Math.random() - 0.5) * 60, vy: 80 + Math.random() * 90, r: (5 + Math.random() * 5) * H.lay.u, t: 0, L: 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, col: cols[i % cols.length] });
    }
  };
  /* ゴンドラのなかみ窓の位置から何かを出す */
  H.cabPoint = function (ux, uy) { var L = H.lay; return toScreen(ux * L.s, L.fy - uy * L.s, {}); };
  H.releaseBalloons = function () {
    var p = H.cabPoint(0, 0.6);
    var cols = [[240, 70, 80], [250, 200, 60], [80, 150, 240]];
    for (var i = 0; i < 3; i++) H.parts.push({ kind: 'balloon', x: p.x + (i - 1) * 24 * H.lay.u, y: p.y, vx: 14 + i * 8, vy: -60 - i * 12, r: 20 * H.lay.u, t: 0, L: 9, rot: i, col: cols[i] });
  };
  H.cheer = function (n) {
    for (var i = 0; i < people.length; i++) { people[i].vy = 1.6 + Math.random() * 0.6 + n * 0.2; people[i].wave = 3; }
  };
  H.wavePeople = function () { for (var i = 0; i < people.length; i++) people[i].wave = 2.5; };
  H.showStars = function (n) { H.stars = { n: n }; H.starT = 0; };
  H.pop = function (id, first) {
    H.pops.push({ id: id, t: 0, first: first });
  };

  /* ---------- けしきモードの効果 ---------- */
  var leaves = [], birds = [], scenicK = 0;
  function updateScenic(dt) {
    var sc = G.phase === 'scenic' && G.scenic ? G.scenic : null;
    scenicK = U.approach(scenicK, sc ? 1 : 0, 1.5, dt);
    var zone = sc ? sc.zone : H.lastZone;
    if (sc) H.lastZone = sc.zone;
    if (sc && zone === 'leaves' && leaves.length < 46) {
      leaves.push({ x: Math.random() * V.W * 1.2, y: -20, vx: -30 - Math.random() * 40, vy: 40 + Math.random() * 50, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 4, s: (7 + Math.random() * 7) * H.lay.u, col: [[214, 60, 40], [236, 130, 40], [240, 190, 60], [190, 40, 50]][(Math.random() * 4) | 0], ph: Math.random() * 6 });
    }
    for (var i = leaves.length - 1; i >= 0; i--) {
      var l = leaves[i];
      l.ph += dt * 2; l.x += (l.vx + Math.sin(l.ph) * 40) * dt; l.y += l.vy * dt; l.rot += l.vr * dt;
      if (l.y > V.H + 20 || l.x < -40) leaves.splice(i, 1);
    }
    if (sc && zone === 'leaves' && birds.length === 0) {
      for (var b = 0; b < 6; b++) birds.push({ a: b * 0.4, r: 0.18 + b * 0.02, ph: Math.random() * 6, off: (Math.random() - 0.5) * 0.06 });
    }
    if (!sc && scenicK < 0.02) birds.length = 0;
    for (var j = 0; j < birds.length; j++) { birds[j].a += dt * 0.25; birds[j].ph += dt * 9; }
    /* くもった窓にみんなが絵をかく */
    if (sc && zone === 'fog') {
      doodleT -= dt;
      if (doodleT <= 0 && H.doodles.length < 9) {
        doodleT = 2.2;
        var L = H.lay;
        addDoodle((Math.random() * 1.6 - 0.8) * L.s, L.top + L.ch * (0.26 + Math.random() * 0.22), false);
      }
    }
    for (var d = 0; d < H.doodles.length; d++) H.doodles[d].p = Math.min(1, H.doodles[d].p + dt / 1.2);
    if (!sc || zone !== 'fog') { fogK = U.approach(fogK, 0, 1.2, dt); if (fogK < 0.02) H.doodles.length = 0; }
    else fogK = U.approach(fogK, 1, 1.0, dt);
  }
  var doodleT = 1, fogK = 0;
  function addDoodle(lx, ly, byTap) {
    var kinds = ['heart', 'star', 'smile', 'sun', 'gondola', 'flower'];
    var L = H.lay;
    H.doodles.push({ k: kinds[(Math.random() * kinds.length) | 0], x: lx / L.s, y: (L.fy - ly) / L.s, p: 0, s: 0.08 + Math.random() * 0.05 });
    if (H.doodles.length > 12) H.doodles.shift();
    G.emit('draw');
    if (byTap) H.wavePeople();
  }

  /* ========================================================================
     描く
     ======================================================================== */
  function rgb(c, a) { return U.rgb(c, a); }
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r);
    else { c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  }

  /* 地形の上・物の下（虹の輪など） */
  H.drawUnder = function (c) {
    if (!G) return;
    if (scenicK > 0.01 && H.lastZone === 'glory') drawGlory(c, scenicK);
  };
  /* ブロッケン：太陽を背にすると、雲にうつった自分たちの影のまわりに虹の輪 */
  function drawGlory(c, a) {
    var s = S.sun, ad = { x: 0, y: 0 };
    /* カメラから見て太陽の反対の方向 */
    var dx = -s[0], dy = -s[1], dz = -s[2];
    var d = dx * V.fx + dz * V.fz;
    if (d < 0.05) return;
    var r = dx * V.rx + dz * V.rz;
    ad.x = V.ox + V.f * r / d; ad.y = V.oy - V.f * dy / d;
    var R0 = V.f * 0.09;
    c.save();
    c.globalAlpha = a;
    /* 虹の輪（内がわ 青 → 外がわ 赤） */
    var cols = [[120, 90, 220], [60, 130, 240], [60, 190, 120], [240, 210, 40], [250, 140, 40], [230, 60, 70]];
    for (var ring = 0; ring < 2; ring++) {
      for (var i = 0; i < cols.length; i++) {
        var rad = R0 * (0.8 + ring * 0.8) + i * R0 * 0.085 * (1 + ring * 0.4);
        c.strokeStyle = rgb(cols[i], (ring ? 0.25 : 0.5) * (0.8 + 0.2 * Math.sin(G.t * 1.5 + i)));
        c.lineWidth = R0 * 0.09;
        c.beginPath(); c.arc(ad.x, ad.y, rad, 0, Math.PI * 2); c.stroke();
      }
    }
    /* まん中：雲にうつった ゴンドラの影 */
    var sw = R0 * 0.32;
    c.fillStyle = 'rgba(70,80,120,0.55)';
    if (c.roundRect) { c.beginPath(); c.roundRect(ad.x - sw, ad.y - sw * 0.25, sw * 2, sw * 0.7, sw * 0.2); c.fill(); } else c.fillRect(ad.x - sw, ad.y - sw * 0.25, sw * 2, sw * 0.7);
    c.fillRect(ad.x - 1.5, ad.y - sw * 1.0, 3, sw * 0.8);
    c.fillRect(ad.x - sw * 3, ad.y - sw * 1.05, sw * 6, 2);
    var gg = c.createRadialGradient(ad.x, ad.y, 0, ad.x, ad.y, R0 * 0.9);
    gg.addColorStop(0, 'rgba(255,255,240,0.25)'); gg.addColorStop(1, 'rgba(255,255,240,0)');
    c.fillStyle = gg; c.beginPath(); c.arc(ad.x, ad.y, R0 * 0.9, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  H.draw = function (c) {
    if (!G || !H.lay) return;
    var L = H.lay;
    drawScenicFront(c);
    drawBack3D(c);
    if (L.k > 0.02) drawPlatform(c, L);
    drawPanel(c, L);
    if (L.k > 0.02) drawCart(c, L);
    drawDragged(c);
    drawButtons(c, L);
    drawParts(c);
    drawStars(c, L);
    drawStickers(c, L);
  };

  /* 景色：葉っぱ・鳥 */
  function drawScenicFront(c) {
    if (leaves.length) {
      for (var i = 0; i < leaves.length; i++) {
        var l = leaves[i];
        c.save(); c.translate(l.x, l.y); c.rotate(l.rot); c.scale(1, 0.6 + 0.4 * Math.abs(Math.sin(l.ph)));
        c.fillStyle = rgb(l.col, 0.95);
        leafPath(c, l.s); c.fill();
        c.restore();
      }
    }
    if (birds.length && scenicK > 0.01) {
      var L = H.lay;
      c.strokeStyle = 'rgba(40,40,50,' + (0.8 * scenicK).toFixed(3) + ')';
      c.lineWidth = 2.2 * L.u; c.lineCap = 'round';
      for (var j = 0; j < birds.length; j++) {
        var b = birds[j], bx = V.W * (0.55 + Math.cos(b.a) * (0.3 + b.off)), by = V.H * (0.22 + Math.sin(b.a) * b.r);
        var fl = Math.sin(b.ph) * 6 * L.u, w = 11 * L.u;
        c.beginPath(); c.moveTo(bx - w, by - fl); c.quadraticCurveTo(bx - w * 0.4, by - 3 * L.u, bx, by); c.quadraticCurveTo(bx + w * 0.4, by - 3 * L.u, bx + w, by - fl); c.stroke();
      }
    }
  }
  function leafPath(c, s) {
    /* もみじ（5つの とがった葉先と 軸） */
    var R = [1, 0.86, 0.62, 0.62, 0.86];
    c.beginPath();
    for (var i = 0; i < 5; i++) {
      var a = -Math.PI / 2 + i * Math.PI * 2 / 5, a2 = a + Math.PI / 5;
      var r = s * R[i];
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      c.quadraticCurveTo(Math.cos(a + 0.3) * r * 0.75, Math.sin(a + 0.3) * r * 0.75, Math.cos(a2) * s * 0.3, Math.sin(a2) * s * 0.3);
      var a3 = a + Math.PI * 2 / 5, r3 = s * R[(i + 1) % 5];
      c.quadraticCurveTo(Math.cos(a3 - 0.3) * r3 * 0.75, Math.sin(a3 - 0.3) * r3 * 0.75, Math.cos(a3) * r3, Math.sin(a3) * r3);
    }
    c.closePath();
    c.moveTo(0, s * 0.2); c.lineTo(s * 0.06, s * 0.95); c.lineTo(-s * 0.04, s * 0.95); c.closePath();
  }
  /* 3D の上：すれちがいの合図・ゴンドラを押した時の小さな光 */
  function drawBack3D(c) { /* いまは何もしない（粒は drawParts） */ }

  /* ---------- 駅のホーム（荷物の台車がのる） ---------- */
  function drawPlatform(c, L) {
    var a = L.k, u = L.u;
    c.save(); c.globalAlpha = a;
    var y = L.cart.y + L.cart.s * 0.42 + 40 * u, x0 = L.px + L.cw * 0.42, x1 = V.W + 10;
    if (V.H > V.W * 1.1) { x0 = -10; y = L.cart.y + L.cart.s * 0.42 + 40 * u; }
    var gr = c.createLinearGradient(0, y, 0, y + 60 * u);
    gr.addColorStop(0, 'rgb(196,192,184)'); gr.addColorStop(1, 'rgb(150,146,140)');
    c.fillStyle = gr;
    c.fillRect(x0, y, x1 - x0, 60 * u);
    c.fillStyle = 'rgb(236,200,60)';
    c.fillRect(x0, y, x1 - x0, 5 * u);
    c.restore();
  }

  /* ---------- 台車 ---------- */
  function drawCart(c, L) {
    var u = L.u, C = L.cart, a = L.k;
    if (a < 0.02) return;
    c.save(); c.globalAlpha = a;
    var n = P.cart.length + P.cab.length, perRow = Math.ceil(Math.max(1, n) / 2);
    var y0 = C.y, y1 = C.y + C.s * 0.42 + 14 * u;
    var x0 = C.x0 - 10 * u, x1 = C.x1 + 10 * u;
    /* 台車の板（2だん） */
    c.fillStyle = 'rgb(150,96,52)';
    rr(c, x0, y0, x1 - x0, 9 * u, 3 * u); c.fill();
    rr(c, x0, y1, x1 - x0, 9 * u, 3 * u); c.fill();
    c.fillStyle = 'rgb(120,120,126)';
    c.fillRect(x0 + 4 * u, y0, 6 * u, y1 - y0 + 9 * u); c.fillRect(x1 - 10 * u, y0, 6 * u, y1 - y0 + 9 * u);
    /* 取っ手 */
    c.strokeStyle = 'rgb(110,110,116)'; c.lineWidth = 5 * u; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x1 - 7 * u, y1); c.lineTo(x1 + 16 * u, y0 - 26 * u); c.stroke();
    /* 車輪 */
    c.fillStyle = 'rgb(50,50,54)';
    [x0 + 20 * u, x1 - 20 * u].forEach(function (wx) { c.beginPath(); c.arc(wx, y1 + 22 * u, 12 * u, 0, Math.PI * 2); c.fill(); });
    c.fillStyle = 'rgb(180,180,186)';
    [x0 + 20 * u, x1 - 20 * u].forEach(function (wx) { c.beginPath(); c.arc(wx, y1 + 22 * u, 4 * u, 0, Math.PI * 2); c.fill(); });
    /* 荷物（さわってほしい物が順に ぴょんと はねる） */
    for (var i = 0; i < P.cart.length; i++) {
      var it = P.cart[i];
      if (it.held) continue;
      var p = cartPos(it);
      var hop = 0;
      var inv = G.invite !== undefined && G.t - G.invite < 1.6;
      if (G.phase === 'wait' && (G.idle > 2.5 || inv)) {
        var ph = inv ? (G.t - G.invite) * 2 - i * 0.18 : (G.t * 0.7 - i * 0.35) % (P.cart.length * 0.35 + 1.2);
        if (ph > 0 && ph < 0.35) hop = Math.sin(ph / 0.35 * Math.PI) * 10 * u;
      }
      drawItemAt(c, it, p.x, p.y - hop, p.s, 0, true);
    }
    c.restore();
  }
  /* 指で運んでいる物（台車から） */
  function drawDragged(c) {
    for (var id in H.ptrs) {
      var h = H.ptrs[id];
      if (!h.drag || !h.it) continue;
      if (P.cart.indexOf(h.it) >= 0) {
        var s = H.lay.s;
        drawItemAt(c, h.it, h.x, h.y + h.it.T.h * 0.5 * s, s, 0, true);
      }
    }
  }

  /* ---------- なかみ窓（ゴンドラの切り絵） ---------- */
  function zoneOf() {
    var y = R.pose(G.cabA.s).y - 6;
    if (y > W.CLOUD_TOP + 5) return 'above';
    if (y > W.CLOUD_BASE - 15) return 'cloud';
    return 'below';
  }
  H.zoneOf = zoneOf;
  function drawPanel(c, L) {
    var u = L.u, cw = L.cw, ch = L.ch, s = L.s, t = tilt();
    var half = cw * 0.5;
    /* うしろの札（乗りもの中だけ） */
    var cardA = 1 - L.k;
    if (cardA > 0.02) {
      c.save(); c.globalAlpha = cardA;
      var cx0 = L.px - cw * 0.62, cy0 = L.py - cw * 0.1, cw2 = cw * 1.24, chh = L.bot + cw * 0.12 + cw * 0.1;
      rr(c, cx0, cy0, cw2, chh, 18 * u);
      c.fillStyle = 'rgba(255,255,255,0.20)'; c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2 * u; c.stroke();
      c.restore();
    }
    /* ロープ（坂のかたむき） */
    var x = R.xAt(G.cabA.s), slope = Math.atan(R.dy(x)) * 0.55;
    var rl = cw * 0.62;
    c.strokeStyle = 'rgb(70,70,76)'; c.lineWidth = 3.2 * u; c.lineCap = 'round';
    c.beginPath(); c.moveTo(L.px - rl * Math.cos(slope), L.py + rl * Math.sin(slope)); c.lineTo(L.px + rl * Math.cos(slope), L.py - rl * Math.sin(slope)); c.stroke();
    c.strokeStyle = 'rgba(70,70,76,0.6)'; c.lineWidth = 2 * u;
    var off = 9 * u;
    c.beginPath(); c.moveTo(L.px - rl * Math.cos(slope), L.py + rl * Math.sin(slope) - off); c.lineTo(L.px + rl * Math.cos(slope), L.py - rl * Math.sin(slope) - off); c.stroke();
    /* 車輪の台 */
    c.save(); c.translate(L.px, L.py); c.rotate(-slope);
    c.fillStyle = 'rgb(84,86,92)';
    rr(c, -cw * 0.13, -off - 6 * u, cw * 0.26, 16 * u, 5 * u); c.fill();
    c.fillStyle = 'rgb(40,40,44)';
    for (var wi = 0; wi < 4; wi++) { c.beginPath(); c.arc(-cw * 0.1 + wi * cw * 0.066, -off - 4 * u, 5.5 * u, 0, Math.PI * 2); c.fill(); }
    c.restore();
    /* ここから ゴンドラといっしょに かたむく */
    c.save();
    c.translate(L.px, L.py); c.rotate(-t);
    /* つり金具とばね（重いと のびる） */
    var springTop = 8 * u, springBot = L.top * 0.62;
    c.strokeStyle = 'rgb(110,114,120)'; c.lineWidth = 6 * u; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, springTop); c.stroke();
    var over = P.over(), wgt = P.weight();
    var coils = 7, amp = 9 * u;
    c.strokeStyle = over ? 'rgb(236,150,60)' : 'rgb(150,154,160)'; c.lineWidth = 3.4 * u;
    c.beginPath(); c.moveTo(0, springTop);
    for (var ci = 0; ci <= coils * 2; ci++) {
      var yy = springTop + (springBot - springTop) * ci / (coils * 2);
      c.lineTo(ci === coils * 2 ? 0 : (ci % 2 ? amp : -amp), yy);
    }
    c.lineTo(0, springBot); c.stroke();
    c.strokeStyle = 'rgb(110,114,120)'; c.lineWidth = 6 * u;
    c.beginPath(); c.moveTo(0, springBot); c.lineTo(0, L.top - ch * 0.02);
    c.moveTo(-cw * 0.26, L.top + 2 * u); c.quadraticCurveTo(-cw * 0.05, L.top - 6 * u, 0, L.top - ch * 0.08);
    c.moveTo(cw * 0.26, L.top + 2 * u); c.quadraticCurveTo(cw * 0.05, L.top - 6 * u, 0, L.top - ch * 0.08);
    c.stroke();

    /* 箱 */
    var top = L.top, bot = L.bot, fy = L.fy, rad = ch * 0.16;
    var col = G.cabA.col;
    /* 外がわ（赤） */
    rr(c, -half, top, cw, ch, rad);
    c.fillStyle = rgb(col); c.fill();
    /* 中（切って見せる）：かべと窓 */
    var ix0 = -half + cw * 0.035, ix1 = half - cw * 0.035, iy0 = top + ch * 0.13, iy1 = fy;
    c.save();
    rr(c, ix0, iy0, ix1 - ix0, iy1 - iy0, rad * 0.5); c.clip();
    c.fillStyle = 'rgb(246,238,220)'; c.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);
    /* 窓（外の景色：高さで変わる） */
    var wy0 = top + ch * 0.2, wy1 = top + ch * 0.55;
    drawWindowView(c, ix0 + cw * 0.02, wy0, ix1 - ix0 - cw * 0.04, wy1 - wy0, x);
    /* 窓わく */
    c.fillStyle = 'rgb(226,226,222)';
    for (var m = 0; m <= 4; m++) {
      var mx = ix0 + cw * 0.02 + (ix1 - ix0 - cw * 0.04) * m / 4;
      c.fillRect(mx - cw * 0.008, wy0, cw * 0.016, wy1 - wy0);
    }
    c.fillRect(ix0, wy1, ix1 - ix0, ch * 0.03);
    /* 手すり */
    c.strokeStyle = 'rgb(190,190,196)'; c.lineWidth = 3 * u;
    c.beginPath(); c.moveTo(ix0 + 6 * u, wy1 + ch * 0.1); c.lineTo(ix1 - 6 * u, wy1 + ch * 0.1); c.stroke();
    /* 天井のあかり（夜） */
    var lamp = U.sstep(1.0, 1.3, S.k);
    if (lamp > 0.01) {
      var lg = c.createRadialGradient(0, iy0, 0, 0, iy0, cw * 0.5);
      lg.addColorStop(0, 'rgba(255,220,150,' + (0.35 * lamp).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,220,150,0)');
      c.fillStyle = lg; c.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);
    }
    /* 乗っている人 */
    for (var pi = 0; pi < people.length; pi++) drawPerson(c, people[pi], L, pi);
    /* ふうせん（天井から） */
    for (var bi = 0; bi < P.cab.length; bi++) if (P.cab[bi].T.float && !P.cab[bi].held) drawBalloonsIn(c, P.cab[bi], L);
    /* 床 */
    c.restore();
    c.fillStyle = 'rgb(176,128,80)';
    c.fillRect(ix0, fy - 2 * u, ix1 - ix0, ch * 0.035);
    c.strokeStyle = 'rgba(120,80,40,0.6)'; c.lineWidth = 1 * u;
    for (var fl = 1; fl < 8; fl++) { var fx = ix0 + (ix1 - ix0) * fl / 8; c.beginPath(); c.moveTo(fx, fy - 2 * u); c.lineTo(fx, fy + ch * 0.03); c.stroke(); }
    /* 白い帯（下のかべ） */
    c.fillStyle = 'rgb(240,240,236)';
    c.fillRect(-half + 2 * u, fy + ch * 0.055, cw - 4 * u, ch * 0.03);
    /* 屋根 */
    c.fillStyle = 'rgb(232,232,228)';
    c.beginPath();
    if (c.roundRect) c.roundRect(-half, top, cw, ch * 0.1, [rad, rad, 0, 0]); else c.rect(-half, top, cw, ch * 0.1);
    c.fill();
    /* 荷物（床の上） */
    for (var ii = 0; ii < P.cab.length; ii++) {
      var it = P.cab[ii];
      if (it.T.float || it.held && P.cab.indexOf(it) < 0) continue;
      if (it.perch >= 0) { drawItemAt(c, it, it.x * s, fy - 0.64 * s, s * 0.95, 0, false); continue; }
      var q = itemLocal(it);
      drawItemAt(c, it, q.x, q.y + q.hh, s, it.a || 0, false);
    }
    for (var li = 0; li < P.loose.length; li++) {
      var ap = P.loose[li], aq = itemLocal(ap);
      drawApple(c, aq.x, aq.y, 0.034 * s, ap.rot);
    }
    /* 小さな効果（床の上） */
    for (var fi = 0; fi < P.fx.length; fi++) drawCabFx(c, P.fx[fi], L);
    /* 前のはしの柱（切り口） */
    c.fillStyle = rgb(U.mul(col, 0.85));
    c.fillRect(-half, top + ch * 0.1, cw * 0.035, fy - top - ch * 0.1);
    c.fillRect(half - cw * 0.035, top + ch * 0.1, cw * 0.035, fy - top - ch * 0.1);
    /* ふち */
    rr(c, -half, top, cw, ch, rad);
    c.strokeStyle = rgb(U.mul(col, 0.7)); c.lineWidth = 2.5 * u; c.stroke();
    /* じっと おさえている（ゆれが しずまる） */
    if (G.calm) {
      c.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.2 * Math.sin(G.t * 6)).toFixed(3) + ')'; c.lineWidth = 7 * u;
      rr(c, -half - 6 * u, top - 6 * u, cw + 12 * u, ch + 12 * u, rad + 6 * u); c.stroke();
    }
    /* 安全停止の黄色いランプ（やさしく点めつ） */
    if (G.phase === 'safety') {
      var on = (G.t * 2.2) % 1 < 0.55;
      var lg2 = c.createRadialGradient(0, top - 4 * u, 0, 0, top - 4 * u, 26 * u);
      lg2.addColorStop(0, on ? 'rgba(255,220,80,0.95)' : 'rgba(255,220,80,0.3)'); lg2.addColorStop(1, 'rgba(255,220,80,0)');
      c.fillStyle = lg2; c.beginPath(); c.arc(-cw * 0.3, top - 2 * u, 26 * u, 0, Math.PI * 2); c.fill();
      c.fillStyle = on ? 'rgb(255,214,60)' : 'rgb(200,170,60)';
      c.beginPath(); c.arc(-cw * 0.3, top - 2 * u, 8 * u, Math.PI, 0); c.fill();
    }
    c.restore();
    /* はかり（重さの針） */
    drawDial(c, L, wgt, over);
  }

  /* 窓の外（高さで：森と山・雲の中・雲海） */
  function drawWindowView(c, x0, y0, w, h, wx) {
    var zone = zoneOf(), k = S.k;
    var gr = c.createLinearGradient(0, y0, 0, y0 + h);
    gr.addColorStop(0, rgb(S.mid)); gr.addColorStop(1, rgb(S.hor));
    c.fillStyle = gr; c.fillRect(x0, y0, w, h);
    var dark = U.sstep(1.15, 1.6, k);
    var sc = (wx * 0.6) % w;
    if (zone === 'below') {
      /* 雲の天井 */
      c.fillStyle = rgb(U.mix([200, 204, 212], [70, 70, 96], dark), 0.9);
      c.fillRect(x0, y0, w, h * 0.22);
      /* 山（紅葉） */
      for (var lay = 0; lay < 2; lay++) {
        var colM = lay ? U.mix([70, 96, 58], [30, 34, 48], dark) : U.mix([120, 120, 90], [50, 50, 70], dark);
        c.fillStyle = rgb(colM);
        c.beginPath(); c.moveTo(x0, y0 + h);
        for (var i = 0; i <= 24; i++) {
          var xx = x0 + w * i / 24, ph = (xx - x0 + sc * (lay ? 1 : 0.5)) / w;
          var yy = y0 + h * (lay ? 0.62 : 0.42) + Math.sin(ph * 9.4 + lay * 2) * h * 0.1 + Math.sin(ph * 23 + lay) * h * 0.05;
          c.lineTo(xx, yy);
        }
        c.lineTo(x0 + w, y0 + h); c.closePath(); c.fill();
      }
      /* 紅葉の点 */
      if (dark < 0.5) {
        for (var j = 0; j < 22; j++) {
          var lx = x0 + ((j * 53.7 + sc) % w), ly = y0 + h * (0.72 + (j * 0.37 % 0.25));
          c.fillStyle = ['rgb(210,80,50)', 'rgb(230,160,60)', 'rgb(200,60,60)'][j % 3];
          c.beginPath(); c.arc(lx, ly, h * 0.035, 0, Math.PI * 2); c.fill();
        }
      } else {
        /* 町の灯り */
        for (var jj = 0; jj < 18; jj++) { c.fillStyle = 'rgba(255,200,120,' + (0.9 * dark).toFixed(2) + ')'; c.fillRect(x0 + ((jj * 41.3 + sc) % w), y0 + h * (0.85 + (jj * 0.13 % 0.12)), 2, 2); }
      }
    } else if (zone === 'cloud') {
      c.fillStyle = rgb(U.mix([236, 238, 242], [90, 90, 110], dark)); c.fillRect(x0, y0, w, h);
      for (var b = 0; b < 6; b++) {
        var bx = x0 + ((b * 97 + G.t * 30 + sc) % (w + 80)) - 40, by = y0 + h * (0.2 + (b * 0.31 % 0.7));
        var g2 = c.createRadialGradient(bx, by, 0, bx, by, h * 0.5);
        g2.addColorStop(0, 'rgba(255,255,255,0.8)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g2; c.fillRect(bx - h * 0.5, by - h * 0.5, h, h);
      }
    } else {
      /* 雲海と遠くの雪山 */
      c.fillStyle = rgb(U.mix([236, 240, 248], [255, 190, 150], U.sstep(0.6, 1.1, k) * (1 - dark)));
      c.beginPath(); c.moveTo(x0, y0 + h);
      for (var i2 = 0; i2 <= 20; i2++) { var x2 = x0 + w * i2 / 20; c.lineTo(x2, y0 + h * 0.66 + Math.sin(i2 * 1.7 + sc * 0.01) * h * 0.04); }
      c.lineTo(x0 + w, y0 + h); c.closePath(); c.fill();
      c.fillStyle = rgb(U.mix([250, 250, 255], [120, 110, 140], dark), 0.9);
      c.beginPath(); c.moveTo(x0, y0 + h * 0.67);
      for (var i3 = 0; i3 <= 12; i3++) { var x3 = x0 + w * i3 / 12; c.lineTo(x3, y0 + h * (0.6 - (i3 % 3 === 1 ? 0.18 : 0.04))); }
      c.lineTo(x0 + w, y0 + h * 0.67); c.closePath(); c.fill();
    }
    /* くもった窓と らくがき（けしきモード・雲の中） */
    if (fogK > 0.01) {
      c.fillStyle = 'rgba(250,252,255,' + (0.7 * fogK).toFixed(3) + ')';
      c.fillRect(x0, y0, w, h);
      var L = H.lay;
      c.strokeStyle = 'rgba(120,150,190,' + (0.9 * fogK).toFixed(3) + ')';
      c.lineWidth = 3 * L.u; c.lineCap = 'round'; c.lineJoin = 'round';
      for (var d = 0; d < H.doodles.length; d++) drawDoodle(c, H.doodles[d], L);
    }
    /* ガラスの光 */
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.beginPath(); c.moveTo(x0 + w * 0.1, y0); c.lineTo(x0 + w * 0.2, y0); c.lineTo(x0 + w * 0.12, y0 + h); c.lineTo(x0 + w * 0.02, y0 + h); c.closePath(); c.fill();
  }
  function drawDoodle(c, d, L) {
    var x = d.x * L.s, y = L.fy - d.y * L.s, r = d.s * L.s, p = d.p;
    c.beginPath();
    if (d.k === 'heart') {
      var n = Math.floor(40 * p);
      for (var i = 0; i <= n; i++) {
        var t = i / 40 * Math.PI * 2, hx = 16 * Math.pow(Math.sin(t), 3), hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        if (i === 0) c.moveTo(x + hx * r / 16, y - hy * r / 16); else c.lineTo(x + hx * r / 16, y - hy * r / 16);
      }
    } else if (d.k === 'star') {
      var m = Math.floor(11 * p);
      for (var j = 0; j <= m && j <= 10; j++) { var a = -Math.PI / 2 + j * Math.PI * 4 / 5; if (j === 0) c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    } else if (d.k === 'smile') {
      c.arc(x, y, r, 0, Math.PI * 2 * p);
      if (p > 0.6) { c.moveTo(x - r * 0.35 + 1, y - r * 0.25); c.arc(x - r * 0.35, y - r * 0.25, 1, 0, 6.3); c.moveTo(x + r * 0.35 + 1, y - r * 0.25); c.arc(x + r * 0.35, y - r * 0.25, 1, 0, 6.3); }
      if (p > 0.85) { c.moveTo(x - r * 0.5, y + r * 0.15); c.quadraticCurveTo(x, y + r * 0.7, x + r * 0.5, y + r * 0.15); }
    } else if (d.k === 'sun') {
      c.arc(x, y, r * 0.5, 0, Math.PI * 2 * Math.min(1, p * 2));
      if (p > 0.5) for (var k = 0; k < 8 * (p - 0.5) * 2; k++) { var a2 = k * Math.PI / 4; c.moveTo(x + Math.cos(a2) * r * 0.7, y + Math.sin(a2) * r * 0.7); c.lineTo(x + Math.cos(a2) * r, y + Math.sin(a2) * r); }
    } else if (d.k === 'gondola') {
      c.moveTo(x - r * 1.3, y - r * 1.1); c.lineTo(x - r * 1.3 + r * 2.6 * Math.min(1, p * 2), y - r * 1.1 - r * 0.6 * Math.min(1, p * 2));
      if (p > 0.5) { c.moveTo(x, y - r * 1.4); c.lineTo(x, y - r * 0.6); c.rect(x - r * 0.8, y - r * 0.6, r * 1.6, r * 1.1); }
    } else {
      var pe = Math.floor(5 * p);
      for (var f = 0; f < pe; f++) { var a3 = f * Math.PI * 2 / 5; c.moveTo(x + Math.cos(a3) * r * 0.9 + r * 0.35, y + Math.sin(a3) * r * 0.9); c.arc(x + Math.cos(a3) * r * 0.9, y + Math.sin(a3) * r * 0.9, r * 0.35, 0, 6.3); }
      if (p > 0.9) { c.moveTo(x, y + r * 1.2); c.lineTo(x, y + r * 2.2); }
    }
    c.stroke();
  }

  /* 乗っている人（顔はいつもにこにこ。大きくゆれると「わぁ」の口） */
  function drawPerson(c, p, L, idx) {
    var s = L.s, u = L.u;
    var x = p.x * s + (p.lean || 0) * s * 0.08, base = L.fy - p.jump * s * 0.3;
    var ht = p.kid ? 0.42 : 0.54;
    var hy = base - ht * s, hr = (p.kid ? 0.07 : 0.075) * s;
    /* けしきを見る時は 窓の方へ少しのびあがる */
    hy -= p.look * 0.03 * s;
    /* からだ */
    c.fillStyle = rgb(p.col);
    rr(c, x - hr * 1.25, hy + hr * 0.9, hr * 2.5, base - hy - hr * 0.9, hr * 0.8); c.fill();
    /* うで */
    c.strokeStyle = rgb(U.mul(p.col, 0.85)); c.lineWidth = hr * 0.5; c.lineCap = 'round';
    var up = Math.max(p.wow, p.wave > 0 ? 1 : 0, p.look * 0.6);
    var sw = p.wave > 0 ? Math.sin(G.t * 10 + idx) * 0.4 : 0;
    for (var sd = -1; sd <= 1; sd += 2) {
      var ax = x + sd * hr * 1.1, ay = hy + hr * 1.4;
      var ang = U.lerp(0.25, 2.6, up) * sd + (sd > 0 ? sw : 0);
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + Math.sin(ang) * hr * 1.6, ay + Math.cos(ang) * hr * 1.6); c.stroke();
    }
    /* 頭 */
    c.fillStyle = 'rgb(250,214,180)';
    c.beginPath(); c.arc(x, hy, hr, 0, Math.PI * 2); c.fill();
    c.fillStyle = rgb(p.hair);
    c.beginPath(); c.arc(x, hy - hr * 0.15, hr * 1.02, Math.PI * 1.05, Math.PI * 1.95); c.fill();
    if (p.kid) { c.beginPath(); c.arc(x + hr * 0.9, hy - hr * 0.5, hr * 0.35, 0, Math.PI * 2); c.fill(); }
    /* 顔 */
    var look = p.look > 0.5 ? -hr * 0.25 : 0;
    c.fillStyle = 'rgb(40,34,30)';
    c.beginPath(); c.arc(x - hr * 0.35 + look, hy + hr * 0.05, hr * 0.11, 0, Math.PI * 2); c.arc(x + hr * 0.35 + look, hy + hr * 0.05, hr * 0.11, 0, Math.PI * 2); c.fill();
    if (p.wow > 0.4) {
      c.beginPath(); c.ellipse(x + look, hy + hr * 0.48, hr * 0.18, hr * 0.22, 0, 0, Math.PI * 2); c.fill();
    } else {
      c.strokeStyle = 'rgb(40,34,30)'; c.lineWidth = Math.max(1, hr * 0.12);
      c.beginPath(); c.arc(x + look, hy + hr * 0.3, hr * 0.3, 0.2, Math.PI - 0.2); c.stroke();
    }
    c.fillStyle = 'rgba(250,130,120,0.45)';
    c.beginPath(); c.arc(x - hr * 0.6, hy + hr * 0.35, hr * 0.17, 0, Math.PI * 2); c.arc(x + hr * 0.6, hy + hr * 0.35, hr * 0.17, 0, Math.PI * 2); c.fill();
  }

  /* はかり：半円の目もり（みどり→きいろ→だいだい）と針 */
  function drawDial(c, L, w, over) {
    var u = L.u, r = (30 + 16 * L.k) * u;
    var cx = L.px - L.cw * 0.5 + r * 0.6 + (V.H > V.W * 1.1 ? r * 1.4 : 0), cy = L.py - r * 0.35;
    if (cx - r < 4 * u) cx = r + 6 * u;
    c.save();
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.beginPath(); c.arc(cx, cy, r * 1.08, Math.PI, 0); c.closePath(); c.fill();
    var zones = [[0, 0.55, 'rgb(110,200,110)'], [0.55, 0.82, 'rgb(250,210,70)'], [0.82, 1, 'rgb(246,150,60)']];
    c.lineWidth = r * 0.28;
    for (var i = 0; i < zones.length; i++) {
      c.strokeStyle = zones[i][2];
      c.beginPath(); c.arc(cx, cy, r * 0.78, Math.PI + Math.PI * zones[i][0], Math.PI + Math.PI * zones[i][1]); c.stroke();
    }
    var f = U.clamp(w / (P.CAP * 1.2), -0.08, 1.05);
    if (over) f = Math.min(1.05, f + Math.sin(G.t * 18) * 0.02);
    if (w < 0) f = -0.08 + Math.sin(G.t * 6) * 0.03;
    var a = Math.PI + Math.PI * f;
    c.strokeStyle = 'rgb(50,50,56)'; c.lineWidth = 3.2 * u; c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86); c.stroke();
    c.fillStyle = 'rgb(50,50,56)'; c.beginPath(); c.arc(cx, cy, 4 * u, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  /* ---------- 荷物の絵 ---------- */
  /* (x, y) は 置いた物の底のまん中（倒れている時も床の位置）。a：倒れ角 */
  function drawItemAt(c, it, x, y, s, a, onCart) {
    var T = it.T, w = T.w * s, h = T.h * s;
    c.save();
    c.translate(x, y);
    if (it.land && !onCart) c.scale(1 + it.land * 0.12, 1 - it.land * 0.12);
    if (it.glow > 0 || (G.restow && G.phase === 'wait' && P.over() && P.kgOf(it) >= 2.4 && !onCart)) {
      var gl = it.glow > 0 ? it.glow : 0.6 + 0.4 * Math.sin(G.t * 5);
      c.fillStyle = 'rgba(255,240,160,' + (0.45 * gl).toFixed(3) + ')';
      c.beginPath(); c.ellipse(0, -h * 0.5, w * 1.5 + 8, h * 0.8 + 8, 0, 0, Math.PI * 2); c.fill();
    }
    if (a) {
      /* 倒れている：底のはしを軸に回る見た目 → 中心を床の上へ */
      var up = Math.abs(Math.sin(a));
      c.translate(0, -(h * 0.5 * (1 - up) + w * up));
      c.rotate(a);
      c.translate(0, h * 0.5);
    }
    switch (it.type) {
      case 'crate': drawCrate(c, w, h); break;
      case 'milk': drawMilk(c, w, h); break;
      case 'apples': drawAppleBox(c, w, h, it.apples, s); break;
      case 'melon': if (it.cracked) drawMelonHalves(c, w, h, it.eat); else drawMelon(c, w, h, it.rot, it.crack); break;
      case 'ball': drawBall(c, w, it.rot); break;
      case 'bear': drawBear(c, w, h); break;
      case 'cat': drawCat(c, w, h, it); break;
      case 'balloon': drawBalloonsCart(c, w, h, s); break;
    }
    c.restore();
  }
  function drawCrate(c, w, h) {
    c.fillStyle = 'rgb(168,112,58)';
    c.fillRect(-w, -h * 0.78, w * 2, h * 0.78);
    c.strokeStyle = 'rgb(120,74,36)'; c.lineWidth = Math.max(1, w * 0.06);
    c.strokeRect(-w, -h * 0.78, w * 2, h * 0.78);
    c.beginPath(); c.moveTo(-w, -h * 0.39); c.lineTo(w, -h * 0.39); c.stroke();
    /* まきの切り口 */
    var r = h * 0.13;
    for (var i = 0; i < 4; i++) {
      var lx = -w + r * 1.1 + i * (w * 2 - r * 2.2) / 3, ly = -h * 0.78 - r * 0.6 - (i % 2) * r * 0.4;
      c.fillStyle = 'rgb(222,184,130)'; c.beginPath(); c.arc(lx, ly, r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgb(150,100,50)'; c.lineWidth = Math.max(1, r * 0.16); c.stroke();
      c.beginPath(); c.arc(lx, ly, r * 0.45, 0, Math.PI * 2); c.stroke();
    }
  }
  function drawMilk(c, w, h) {
    var gr = c.createLinearGradient(-w, 0, w, 0);
    gr.addColorStop(0, 'rgb(150,156,164)'); gr.addColorStop(0.4, 'rgb(236,240,244)'); gr.addColorStop(1, 'rgb(130,136,146)');
    c.fillStyle = gr;
    c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w, -h * 0.62); c.quadraticCurveTo(-w, -h * 0.78, -w * 0.5, -h * 0.82); c.lineTo(-w * 0.5, -h * 0.94); c.lineTo(w * 0.5, -h * 0.94); c.lineTo(w * 0.5, -h * 0.82); c.quadraticCurveTo(w, -h * 0.78, w, -h * 0.62); c.lineTo(w, 0); c.closePath(); c.fill();
    c.fillStyle = 'rgb(110,116,126)'; c.fillRect(-w * 0.62, -h, w * 1.24, h * 0.08);
    c.fillStyle = 'rgb(70,130,210)'; c.fillRect(-w, -h * 0.4, w * 2, h * 0.08);
    c.strokeStyle = 'rgb(120,126,134)'; c.lineWidth = Math.max(1, w * 0.14);
    c.beginPath(); c.arc(-w, -h * 0.7, w * 0.3, Math.PI * 0.5, Math.PI * 1.5); c.stroke();
    c.beginPath(); c.arc(w, -h * 0.7, w * 0.3, -Math.PI * 0.5, Math.PI * 0.5); c.stroke();
  }
  function drawApple(c, x, y, r, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0);
    c.fillStyle = 'rgb(220,40,48)';
    c.beginPath(); c.arc(-r * 0.25, 0, r * 0.85, 0, Math.PI * 2); c.arc(r * 0.25, 0, r * 0.85, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.arc(-r * 0.35, -r * 0.3, r * 0.25, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgb(90,60,30)'; c.lineWidth = Math.max(1, r * 0.15);
    c.beginPath(); c.moveTo(0, -r * 0.7); c.lineTo(r * 0.1, -r * 1.15); c.stroke();
    c.fillStyle = 'rgb(80,160,60)'; c.beginPath(); c.ellipse(r * 0.35, -r * 1.0, r * 0.3, r * 0.14, -0.4, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function drawAppleBox(c, w, h, n, s) {
    var r = 0.034 * s;
    var pos = [[-0.55, 0], [0, 0], [0.55, 0], [-0.28, -1], [0.28, -1]];
    for (var i = 0; i < Math.min(n, 5); i++) drawApple(c, pos[i][0] * w, -h * 0.62 - r * 0.4 + pos[i][1] * r * 1.4, r, 0);
    c.fillStyle = 'rgb(214,170,110)';
    c.fillRect(-w, -h * 0.62, w * 2, h * 0.62);
    c.strokeStyle = 'rgb(160,116,64)'; c.lineWidth = Math.max(1, w * 0.05);
    c.strokeRect(-w, -h * 0.62, w * 2, h * 0.62);
    c.beginPath(); c.moveTo(-w, -h * 0.31); c.lineTo(w, -h * 0.31); c.stroke();
    /* りんごの絵の札 */
    drawApple(c, 0, -h * 0.2, r * 0.6, 0);
  }
  function drawMelon(c, w, h, rot, crack) {
    c.save(); c.translate(0, -h * 0.5); c.rotate(rot || 0);
    c.fillStyle = 'rgb(60,140,60)';
    c.beginPath(); c.ellipse(0, 0, w, h * 0.5, 0, 0, Math.PI * 2); c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgb(28,80,34)'; c.lineWidth = w * 0.13;
    for (var i = -2; i <= 2; i++) {
      c.beginPath();
      for (var j = 0; j <= 8; j++) { var yy = -h * 0.5 + h * j / 8, xx = i * w * 0.42 + (j % 2 ? w * 0.08 : -w * 0.08); if (j === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy); }
      c.stroke();
    }
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(-w * 0.35, -h * 0.2, w * 0.25, h * 0.12, -0.5, 0, Math.PI * 2); c.fill();
    /* ひび */
    if (crack > 0) {
      c.strokeStyle = 'rgb(240,230,200)'; c.lineWidth = Math.max(1, w * 0.05);
      c.beginPath(); c.moveTo(-w * 0.1, -h * 0.48); c.lineTo(w * 0.05, -h * 0.25); c.lineTo(-w * 0.08, 0);
      if (crack > 1) { c.lineTo(w * 0.1, h * 0.2); c.lineTo(-w * 0.02, h * 0.45); }
      c.stroke();
    }
    c.restore();
  }
  function drawMelonHalves(c, w, h, eat) {
    var k = 1 - eat * 0.85;
    for (var sd = -1; sd <= 1; sd += 2) {
      c.save(); c.translate(sd * w * 0.62, 0); c.scale(k, k);
      c.fillStyle = 'rgb(60,140,60)';
      c.beginPath(); c.moveTo(-w * 0.62, -h * 0.02); c.arc(0, -h * 0.02, w * 0.62, Math.PI, 0, true); c.closePath(); c.fill();
      c.fillStyle = 'rgb(236,70,70)';
      c.beginPath(); c.moveTo(-w * 0.52, -h * 0.05); c.arc(0, -h * 0.05, w * 0.52, Math.PI, 0, false); c.closePath(); c.fill();
      c.fillStyle = 'rgb(30,30,30)';
      for (var i = 0; i < 4; i++) { c.beginPath(); c.ellipse(-w * 0.3 + i * w * 0.2, -h * 0.05 - w * 0.22 - (i % 2) * w * 0.08, w * 0.035, w * 0.055, 0, 0, Math.PI * 2); c.fill(); }
      c.restore();
    }
  }
  function drawBall(c, r, rot) {
    c.save(); c.translate(0, -r); c.rotate(rot || 0);
    var cols = ['rgb(240,70,70)', 'rgb(255,214,60)', 'rgb(70,140,240)', 'rgb(250,250,250)'];
    for (var i = 0; i < 4; i++) { c.fillStyle = cols[i]; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, i * Math.PI / 2, (i + 1) * Math.PI / 2); c.closePath(); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.arc(-r * 0.35, -r * 0.35, r * 0.25, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function drawBear(c, w, h) {
    var br = 'rgb(176,120,70)', lt = 'rgb(226,190,140)';
    c.fillStyle = br;
    c.beginPath(); c.ellipse(0, -h * 0.28, w * 0.95, h * 0.28, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(-w * 0.75, -h * 0.05, w * 0.32, 0, Math.PI * 2); c.arc(w * 0.75, -h * 0.05, w * 0.32, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(0, -h * 0.74, w * 0.78, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(-w * 0.62, -h * 0.98, w * 0.28, 0, Math.PI * 2); c.arc(w * 0.62, -h * 0.98, w * 0.28, 0, Math.PI * 2); c.fill();
    c.fillStyle = lt;
    c.beginPath(); c.ellipse(0, -h * 0.66, w * 0.36, w * 0.26, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(0, -h * 0.26, w * 0.5, h * 0.16, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgb(40,30,24)';
    c.beginPath(); c.arc(-w * 0.3, -h * 0.8, w * 0.09, 0, Math.PI * 2); c.arc(w * 0.3, -h * 0.8, w * 0.09, 0, Math.PI * 2); c.arc(0, -h * 0.7, w * 0.11, 0, Math.PI * 2); c.fill();
  }
  function drawCat(c, w, h, it) {
    var col = 'rgb(236,150,60)', dk = 'rgb(200,110,40)';
    var walk = Math.abs(it.vx || 0) > 0.05 ? Math.sin(G.t * 14) * h * 0.06 : 0;
    var face = (it.goal || 0) - it.x < 0 ? -1 : 1;
    c.save(); c.scale(face, 1);
    /* しっぽ */
    c.strokeStyle = col; c.lineWidth = w * 0.18; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-w * 0.8, -h * 0.4); c.quadraticCurveTo(-w * 1.3, -h * 0.9, -w * 1.0, -h * 1.2 + Math.sin(G.t * 3) * h * 0.1); c.stroke();
    c.fillStyle = col;
    c.beginPath(); c.ellipse(-w * 0.1, -h * 0.38, w * 0.8, h * 0.33, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = dk;
    c.fillRect(-w * 0.6, -h * 0.12 + walk, w * 0.18, h * 0.12); c.fillRect(w * 0.35, -h * 0.12 - walk, w * 0.18, h * 0.12);
    c.fillStyle = col;
    c.beginPath(); c.arc(w * 0.62, -h * 0.72, w * 0.42, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(w * 0.3, -h * 0.92); c.lineTo(w * 0.36, -h * 1.28); c.lineTo(w * 0.6, -h * 1.06); c.fill();
    c.beginPath(); c.moveTo(w * 0.66, -h * 1.08); c.lineTo(w * 0.92, -h * 1.26); c.lineTo(w * 0.94, -h * 0.88); c.fill();
    c.strokeStyle = 'rgb(60,40,30)'; c.lineWidth = Math.max(1, w * 0.06);
    c.beginPath(); c.arc(w * 0.5, -h * 0.74, w * 0.08, 0.2, Math.PI - 0.2); c.moveTo(w * 0.86, -h * 0.74); c.arc(w * 0.78, -h * 0.74, w * 0.08, 0.2, Math.PI - 0.2); c.stroke();
    c.fillStyle = 'rgb(250,150,150)'; c.beginPath(); c.arc(w * 0.68, -h * 0.62, w * 0.05, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function balloon3(c, cx, cy, r, bob, strLen) {
    var cols = ['rgb(240,70,80)', 'rgb(250,200,60)', 'rgb(80,150,240)'];
    var offs = [[-0.9, 0.1], [0, -0.35], [0.9, 0.05]];
    c.strokeStyle = 'rgba(80,80,80,0.8)'; c.lineWidth = 1;
    for (var i = 0; i < 3; i++) {
      var bx = cx + offs[i][0] * r + Math.sin(bob + i) * r * 0.08, by = cy + offs[i][1] * r;
      c.beginPath(); c.moveTo(bx, by + r * 0.95); c.quadraticCurveTo(bx * 0.5 + cx * 0.5 + r * 0.1, by + strLen * 0.5, cx, cy + strLen); c.stroke();
    }
    for (var j = 0; j < 3; j++) {
      var bx2 = cx + offs[j][0] * r + Math.sin(bob + j) * r * 0.08, by2 = cy + offs[j][1] * r;
      c.fillStyle = cols[j]; c.beginPath(); c.ellipse(bx2, by2, r * 0.8, r * 0.95, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.ellipse(bx2 - r * 0.25, by2 - r * 0.3, r * 0.18, r * 0.28, -0.4, 0, Math.PI * 2); c.fill();
    }
  }
  function drawBalloonsCart(c, w, h, s) {
    /* 台車では 重りの袋にむすんで 浮いている */
    c.fillStyle = 'rgb(120,100,80)';
    rr(c, -w * 0.5, -w * 0.6, w, w * 0.6, w * 0.2); c.fill();
    balloon3(c, 0, -h * 1.15, w * 0.75, G.t * 1.6, h * 1.15 - w * 0.6);
  }
  function drawBalloonsIn(c, it, L) {
    var s = L.s, x = it.x * s, r = it.T.w * s * 0.75;
    var cy = L.top + L.ch * 0.13 + r * 1.0 + Math.sin(it.bob) * 2 * L.u;
    balloon3(c, x, cy, r, it.bob, L.ch * 0.36);
  }

  function drawCabFx(c, f, L) {
    var s = L.s, x = f.x * s, y = L.fy - f.y * s, a = 1 - f.t / 1.4;
    if (f.k === 'star') {
      c.fillStyle = 'rgba(255,220,80,' + a.toFixed(3) + ')';
      for (var i = 0; i < 3; i++) starPath(c, x + (i - 1) * 16 * L.u, y - f.t * 50 * L.u - (i % 2) * 10 * L.u, 7 * L.u, 0);
    } else if (f.k === 'puff') {
      c.fillStyle = 'rgba(230,230,230,' + (0.7 * a).toFixed(3) + ')';
      for (var j = 0; j < 4; j++) { c.beginPath(); c.arc(x + (j - 1.5) * 14 * L.u * (1 + f.t), y - f.t * 12 * L.u, (8 + f.t * 10) * L.u, 0, Math.PI * 2); c.fill(); }
    } else if (f.k === 'crack') {
      c.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; c.lineWidth = 2 * L.u;
      for (var k = 0; k < 5; k++) { var an = k * 1.26; c.beginPath(); c.moveTo(x + Math.cos(an) * 14 * L.u, y + Math.sin(an) * 14 * L.u); c.lineTo(x + Math.cos(an) * (22 + f.t * 20) * L.u, y + Math.sin(an) * (22 + f.t * 20) * L.u); c.stroke(); }
    } else if (f.k === 'apple') {
      /* 箱へとびこむ */
      var bx = f.e * s, tt = Math.min(1, f.t / 0.5);
      var ax = U.lerp(x, bx, tt), ay = U.lerp(y, L.fy - 0.25 * s, tt) - Math.sin(tt * Math.PI) * 40 * L.u;
      if (tt < 1) drawApple(c, ax, ay, 0.034 * s, f.t * 8);
    } else if (f.k === 'heart' || f.k === 'yum') {
      c.fillStyle = 'rgba(255,120,150,' + a.toFixed(3) + ')';
      heartPath(c, x, y - f.t * 40 * L.u, 9 * L.u); c.fill();
    }
  }
  function starPath(c, x, y, r, rot) {
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + rot + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; if (i === 0) c.moveTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); else c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
    c.closePath(); c.fill();
  }
  H.starPath = starPath;
  function heartPath(c, x, y, r) {
    c.beginPath(); c.moveTo(x, y + r * 0.9);
    c.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4);
    c.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
    c.closePath();
  }

  /* ---------- ボタン ---------- */
  function drawButtons(c, L) {
    var u = L.u;
    var ha = Math.max(H.btnA.go, H.btnA.stop, H.btnA.back);
    if (ha < 0.02) return;
    var pressed = H.btnPress ? H.btnPress.b : null;
    /* 台（操作盤） */
    var bx0 = Infinity, bx1 = -Infinity;
    for (var k in L.btn) if (H.btnA[k] > 0.05) { bx0 = Math.min(bx0, L.btn[k].x - L.btn[k].r); bx1 = Math.max(bx1, L.btn[k].x + L.btn[k].r); }
    if (bx0 < bx1) {
      c.save(); c.globalAlpha = 0.8 * ha;
      rr(c, bx0 - 16 * u, L.by - L.br * 1.35, bx1 - bx0 + 32 * u, L.br * 2.7, 24 * u);
      c.fillStyle = 'rgba(60,64,72,0.55)'; c.fill();
      c.restore();
    }
    btn(c, L.btn.go, H.btnA.go, [70, 190, 90], 'go', pressed === 'go', u);
    btn(c, L.btn.stop, H.btnA.stop, [226, 60, 60], 'stop', pressed === 'stop', u);
    btn(c, L.btn.back, H.btnA.back, [246, 196, 50], 'back', pressed === 'back', u);
  }
  function btn(c, b, a, col, kind, down, u) {
    if (a < 0.02) return;
    var r = b.r * (0.7 + 0.3 * a) * (down ? 0.92 : 1);
    var pulse = 0;
    if (kind === 'go' && (G.phase === 'wait' && G.idle > 3 || G.phase === 'view' && G.pt > 6 || G.phase === 'stop')) pulse = 0.5 + 0.5 * Math.sin(G.t * 4);
    c.save(); c.globalAlpha = a;
    if (kind === 'stop') {
      /* 黄色い輪（押してはいけなさそう） */
      c.fillStyle = 'rgb(250,210,40)';
      c.beginPath(); c.arc(b.x, b.y, r * 1.16, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgb(40,40,40)'; c.lineWidth = 3 * u; c.setLineDash([7 * u, 7 * u]);
      c.beginPath(); c.arc(b.x, b.y, r * 1.1, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    }
    if (pulse > 0) {
      c.strokeStyle = 'rgba(255,255,220,' + (0.7 * pulse).toFixed(3) + ')'; c.lineWidth = 5 * u;
      c.beginPath(); c.arc(b.x, b.y, r * (1.15 + 0.12 * pulse), 0, Math.PI * 2); c.stroke();
    }
    c.fillStyle = rgb(U.mul(col, 0.7));
    c.beginPath(); c.arc(b.x, b.y + 5 * u, r, 0, Math.PI * 2); c.fill();
    var gr = c.createRadialGradient(b.x - r * 0.3, b.y - r * 0.4 + (down ? 4 * u : 0), r * 0.1, b.x, b.y + (down ? 4 * u : 0), r);
    gr.addColorStop(0, rgb(U.mix(col, [255, 255, 255], 0.45))); gr.addColorStop(1, rgb(col));
    c.fillStyle = gr;
    c.beginPath(); c.arc(b.x, b.y + (down ? 4 * u : 0), r, 0, Math.PI * 2); c.fill();
    /* しるし */
    var y = b.y + (down ? 4 * u : 0);
    c.fillStyle = 'rgba(255,255,255,0.95)';
    if (kind === 'go') {
      c.beginPath(); c.moveTo(b.x - r * 0.25, y - r * 0.42); c.lineTo(b.x + r * 0.45, y); c.lineTo(b.x - r * 0.25, y + r * 0.42); c.closePath(); c.fill();
      if (G.fast) { c.beginPath(); c.moveTo(b.x - r * 0.62, y - r * 0.32); c.lineTo(b.x - r * 0.1, y); c.lineTo(b.x - r * 0.62, y + r * 0.32); c.closePath(); c.fill(); }
    } else if (kind === 'stop') {
      rr(c, b.x - r * 0.34, y - r * 0.34, r * 0.68, r * 0.68, r * 0.1); c.fill();
      /* 長押しの進み具合（けしきモードまで） */
      if (G.redHold > 0.05 && G.phase !== 'scenic') {
        c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 5 * u;
        c.beginPath(); c.arc(b.x, y, r * 0.82, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * U.sat(G.redHold / G.SCENIC_HOLD)); c.stroke();
      }
    } else {
      c.beginPath(); c.moveTo(b.x + r * 0.3, y - r * 0.4); c.lineTo(b.x - r * 0.4, y); c.lineTo(b.x + r * 0.3, y + r * 0.4); c.closePath(); c.fill();
    }
    c.restore();
  }

  /* ---------- 粒 ---------- */
  function drawParts(c) {
    for (var i = 0; i < H.parts.length; i++) {
      var q = H.parts[i], a = 1 - q.t / q.L;
      if (q.kind === 'steam') {
        var rr3 = q.r * (1 + q.t * 1.6);
        c.fillStyle = 'rgba(245,245,245,' + (0.55 * a).toFixed(3) + ')';
        c.beginPath(); c.arc(q.x, q.y, rr3, 0, Math.PI * 2); c.fill();
      } else if (q.kind === 'spark') {
        c.fillStyle = rgb(q.col, a);
        starPath(c, q.x, q.y, q.r, q.rot);
      } else if (q.kind === 'conf') {
        c.save(); c.translate(q.x + Math.sin(q.t * 3 + q.rot) * 20, q.y); c.rotate(q.rot);
        c.fillStyle = rgb(q.col, Math.min(1, a * 3));
        c.fillRect(-q.r, -q.r * 0.4, q.r * 2, q.r * 0.8);
        c.restore();
      } else if (q.kind === 'balloon') {
        var bx = q.x + Math.sin(q.t * 1.3 + q.rot) * 12;
        c.strokeStyle = 'rgba(80,80,80,0.7)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(bx, q.y + q.r); c.quadraticCurveTo(bx + 6, q.y + q.r * 2, bx - 2, q.y + q.r * 3); c.stroke();
        c.fillStyle = rgb(q.col, Math.min(1, a * 2));
        c.beginPath(); c.ellipse(bx, q.y, q.r * 0.8, q.r, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(bx - q.r * 0.25, q.y - q.r * 0.3, q.r * 0.18, q.r * 0.28, -0.4, 0, Math.PI * 2); c.fill();
      }
    }
  }

  /* ---------- 星（山頂でのできばえ） ---------- */
  function drawStars(c, L) {
    if (!H.stars) return;
    var u = L.u, t = H.starT, n = H.stars.n;
    var a = Math.min(1, t * 3) * (1 - U.sstep(6.2, 7.5, t));
    var cx = V.W * 0.5, cy = V.H * 0.2, r = 40 * u;
    c.save(); c.globalAlpha = a;
    for (var i = 0; i < 3; i++) {
      var x = cx + (i - 1) * r * 2.4, y = cy + (i === 1 ? -r * 0.4 : 0);
      var on = i < n && t > 0.5 + i * 0.5;
      var sp = on ? U.sstep(0.5 + i * 0.5, 0.8 + i * 0.5, t) : 0;
      c.fillStyle = 'rgba(255,255,255,0.5)';
      starPath(c, x, y, r * 1.08, 0);
      c.fillStyle = on ? 'rgb(255,204,40)' : 'rgba(180,180,190,0.8)';
      starPath(c, x, y, r * (on ? 0.9 + 0.25 * Math.sin(sp * Math.PI) : 0.9), 0);
    }
    c.restore();
  }

  /* ---------- シール（見つけた結果。保存される） ---------- */
  function drawStickers(c, L) {
    var u = L.u, list = P.STICKERS;
    var show = (G.phase === 'wait' || G.phase === 'home' || G.phase === 'view') ? 1 : 0;
    H.stA = U.approach(H.stA || 0, show, 3, 1 / 60);
    var r = 15 * u, gap = 36 * u, x0 = 22 * u + r, y0 = 22 * u + r;
    var popping = H.pops.length ? H.pops[0] : null;
    if (H.stA > 0.02) {
      c.save(); c.globalAlpha = H.stA * 0.95;
      for (var i = 0; i < list.length; i++) {
        var col = i % 8, row = (i / 8) | 0, x = x0 + col * gap, y = y0 + row * gap;
        var got = P.save.st[list[i]];
        if (popping && popping.id === list[i] && popping.t < 1.6) got = 0;
        c.fillStyle = got ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.22)';
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        if (got) icon(c, list[i], x, y, r * 0.78);
        else { c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.5 * u; c.setLineDash([3 * u, 3 * u]); c.beginPath(); c.arc(x, y, r * 0.7, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); }
      }
      c.restore();
    }
    /* 新しいシール：まん中に大きく出て、上の場所へ */
    if (popping) {
      var idx = list.indexOf(popping.id), tt = popping.t;
      var tx = x0 + (idx % 8) * gap, ty = y0 + ((idx / 8) | 0) * gap;
      var k = U.sstep(1.6, 2.6, tt), big = 46 * u;
      var x2 = U.lerp(V.W * 0.5, tx, k), y2 = U.lerp(V.H * 0.38, ty, k), rr4 = U.lerp(big, r, k) * (1 + 0.15 * Math.sin(Math.min(1, tt * 2) * Math.PI));
      var a2 = Math.min(1, tt * 4) * (1 - U.sstep(2.7, 3.2, tt));
      c.save(); c.globalAlpha = a2;
      if (popping.first && tt < 1.6) {
        c.fillStyle = 'rgba(255,240,170,0.5)';
        for (var ray = 0; ray < 12; ray++) { var an = ray * Math.PI / 6 + tt; c.beginPath(); c.moveTo(x2, y2); c.arc(x2, y2, rr4 * 1.9, an, an + 0.18); c.closePath(); c.fill(); }
      }
      c.fillStyle = 'rgb(255,255,255)'; c.beginPath(); c.arc(x2, y2, rr4, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgb(255,204,60)'; c.lineWidth = 4 * u; c.stroke();
      icon(c, popping.id, x2, y2, rr4 * 0.78);
      c.restore();
    }
  }
  /* シールの絵 */
  function icon(c, id, x, y, r) {
    c.save(); c.translate(x, y);
    var i;
    switch (id) {
      case 'great': c.fillStyle = 'rgb(255,196,30)'; for (i = 0; i < 3; i++) starPath(c, (i - 1) * r * 0.62, i === 1 ? -r * 0.25 : r * 0.15, r * 0.42, 0); break;
      case 'ok': c.fillStyle = 'rgb(255,196,30)'; for (i = 0; i < 2; i++) starPath(c, (i - 0.5) * r * 0.8, 0, r * 0.45, 0); break;
      case 'meh': c.fillStyle = 'rgb(255,196,30)'; starPath(c, 0, 0, r * 0.6, 0); break;
      case 'empty':
        c.fillStyle = 'rgb(250,214,180)'; c.beginPath(); c.arc(0, -r * 0.15, r * 0.42, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgb(70,120,200)'; c.fillRect(-r * 0.5, r * 0.3, r, r * 0.5);
        c.fillStyle = '#333'; c.beginPath(); c.arc(-r * 0.15, -r * 0.18, r * 0.06, 0, 6.3); c.arc(r * 0.15, -r * 0.18, r * 0.06, 0, 6.3); c.fill(); break;
      case 'stall':
        c.strokeStyle = 'rgb(236,150,60)'; c.lineWidth = r * 0.14; c.beginPath(); c.moveTo(0, -r * 0.9);
        for (i = 0; i <= 8; i++) c.lineTo(i === 8 ? 0 : (i % 2 ? r * 0.35 : -r * 0.35), -r * 0.9 + r * 1.4 * i / 8);
        c.stroke(); c.fillStyle = 'rgb(168,112,58)'; c.fillRect(-r * 0.45, r * 0.45, r * 0.9, r * 0.45); break;
      case 'safety':
        c.fillStyle = 'rgb(255,214,60)'; c.beginPath(); c.arc(0, r * 0.2, r * 0.55, Math.PI, 0); c.fill(); c.fillRect(-r * 0.7, r * 0.2, r * 1.4, r * 0.2);
        c.strokeStyle = 'rgb(255,190,40)'; c.lineWidth = r * 0.1;
        for (i = 0; i < 3; i++) { var a = -Math.PI / 2 + (i - 1) * 0.7; c.beginPath(); c.moveTo(Math.cos(a) * r * 0.7, r * 0.1 + Math.sin(a) * r * 0.7); c.lineTo(Math.cos(a) * r * 0.95, r * 0.1 + Math.sin(a) * r * 0.95); c.stroke(); } break;
      case 'apples': drawApple(c, 0, r * 0.1, r * 0.55, 0); break;
      case 'melon':
        c.fillStyle = 'rgb(60,140,60)'; c.beginPath(); c.moveTo(-r * 0.8, -r * 0.1); c.arc(0, -r * 0.1, r * 0.8, Math.PI, 0, true); c.closePath(); c.fill();
        c.fillStyle = 'rgb(236,70,70)'; c.beginPath(); c.moveTo(-r * 0.65, -r * 0.1); c.arc(0, -r * 0.1, r * 0.65, Math.PI, 0, true); c.closePath(); c.fill();
        c.fillStyle = '#222'; for (i = 0; i < 3; i++) { c.beginPath(); c.arc((i - 1) * r * 0.28, r * 0.15, r * 0.06, 0, 6.3); c.fill(); } break;
      case 'leaves': c.fillStyle = 'rgb(220,70,40)'; leafPath(c, r * 0.8); c.fill(); break;
      case 'fog':
        c.fillStyle = 'rgb(210,220,236)'; c.beginPath(); c.arc(-r * 0.35, 0, r * 0.4, 0, 6.3); c.arc(r * 0.3, -r * 0.1, r * 0.48, 0, 6.3); c.arc(0, r * 0.2, r * 0.4, 0, 6.3); c.fill();
        c.fillStyle = 'rgb(255,120,150)'; heartPath(c, 0, 0, r * 0.3); c.fill(); break;
      case 'glory':
        var cols = ['rgb(230,70,70)', 'rgb(250,170,60)', 'rgb(250,230,80)', 'rgb(80,200,120)', 'rgb(70,120,240)'];
        c.lineWidth = r * 0.12;
        for (i = 0; i < 5; i++) { c.strokeStyle = cols[i]; c.beginPath(); c.arc(0, 0, r * (0.85 - i * 0.12), 0, 6.3); c.stroke(); }
        c.fillStyle = 'rgb(70,80,110)'; c.beginPath(); c.ellipse(0, r * 0.05, r * 0.22, r * 0.12, 0, 0, 6.3); c.fill(); break;
      case 'sunset':
        c.fillStyle = 'rgb(255,150,70)'; c.beginPath(); c.arc(0, r * 0.2, r * 0.5, Math.PI, 0); c.fill();
        c.fillStyle = 'rgb(140,110,170)'; c.fillRect(-r * 0.85, r * 0.2, r * 1.7, r * 0.14);
        c.fillStyle = 'rgb(255,240,180)'; starPath(c, r * 0.5, -r * 0.55, r * 0.2, 0); break;
      case 'reverse':
        c.fillStyle = 'rgb(246,196,50)'; c.beginPath(); c.moveTo(r * 0.5, -r * 0.55); c.lineTo(-r * 0.6, 0); c.lineTo(r * 0.5, r * 0.55); c.closePath(); c.fill(); break;
      case 'balloon':
        c.strokeStyle = '#666'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, r * 0.4); c.lineTo(0, r * 0.95); c.stroke();
        c.fillStyle = 'rgb(240,70,80)'; c.beginPath(); c.ellipse(0, -r * 0.15, r * 0.45, r * 0.58, 0, 0, 6.3); c.fill(); break;
      case 'cat':
        c.fillStyle = 'rgb(236,150,60)'; c.beginPath(); c.arc(0, r * 0.1, r * 0.55, 0, 6.3); c.fill();
        c.beginPath(); c.moveTo(-r * 0.5, -r * 0.1); c.lineTo(-r * 0.4, -r * 0.75); c.lineTo(-r * 0.05, -r * 0.4); c.fill();
        c.beginPath(); c.moveTo(r * 0.5, -r * 0.1); c.lineTo(r * 0.4, -r * 0.75); c.lineTo(r * 0.05, -r * 0.4); c.fill();
        c.strokeStyle = '#3c281e'; c.lineWidth = r * 0.08; c.beginPath(); c.arc(-r * 0.2, r * 0.05, r * 0.1, 0.2, 2.9); c.moveTo(r * 0.3, r * 0.05); c.arc(r * 0.2, r * 0.05, r * 0.1, 0.2, 2.9); c.stroke(); break;
      case 'pass':
        c.fillStyle = 'rgb(200,32,38)'; rr(c, -r * 0.85, -r * 0.1, r * 0.75, r * 0.5, r * 0.12); c.fill();
        c.fillStyle = 'rgb(24,78,168)'; rr(c, r * 0.1, -r * 0.45, r * 0.75, r * 0.5, r * 0.12); c.fill();
        c.fillStyle = 'rgb(255,204,40)'; starPath(c, 0, -r * 0.55, r * 0.3, 0); break;
    }
    c.restore();
  }
  H.icon = icon;
})(window);
