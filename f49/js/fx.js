/* からくり時計台 — 小さな効果（けむり・きらきら・紙ふぶき・帽子・汗・ねむりの泡・目がまわる星）と、
   見つけた「できごと」のメダル（端末に保存）。文字は使わず、絵の記号だけ。 */
(function (g) {
  'use strict';
  var KT = g.KT, U = KT.U, L = KT.L;
  var FX = KT.fx = {};
  var PI = Math.PI, TAU = PI * 2;

  /* ================= 粒（時計台の座標：x 右、y = -高さ、メートル） ================= */
  var P = [], MAXP = 180;
  FX.parts = P;
  function add(o) { if (P.length >= MAXP) P.shift(); o.age = 0; P.push(o); return o; }
  /* やさしいけむり（灰色がかった白。ふわっと上へ） */
  FX.smoke = function (x, h, n, k) {
    k = k || 1;
    for (var i = 0; i < (n || 3); i++) {
      add({ k: 'smoke', x: x + (Math.random() - 0.5) * 0.3 * k, y: -h - Math.random() * 0.1, vx: (Math.random() - 0.5) * 0.3, vy: -0.45 - Math.random() * 0.35,
        r: (0.16 + Math.random() * 0.14) * k, life: 2.2 + Math.random() * 1.2, delay: i * 0.18 });
    }
  };
  FX.spark = function (x, h, n, spread, col) {
    for (var i = 0; i < (n || 6); i++) {
      var a = Math.random() * TAU, v = (0.5 + Math.random()) * (spread || 1.2);
      add({ k: 'spark', x: x, y: -h, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, r: 0.07 + Math.random() * 0.07, life: 0.7 + Math.random() * 0.6, col: col || [1, 0.9, 0.5], rot: Math.random() * TAU });
    }
  };
  var CONF = [[0.95, 0.3, 0.35], [1, 0.8, 0.25], [0.35, 0.7, 0.95], [0.5, 0.85, 0.45], [0.9, 0.5, 0.9], [1, 1, 1]];
  FX.confetti = function (x, h, n, up) {
    for (var i = 0; i < n; i++) {
      var a = -PI / 2 + (Math.random() - 0.5) * 2.2, v = (2 + Math.random() * 3) * (up || 1);
      add({ k: 'conf', x: x + (Math.random() - 0.5) * 2, y: -h, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.06 + Math.random() * 0.05, life: 3.5 + Math.random() * 1.5,
        col: CONF[i % CONF.length], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, ph: Math.random() * TAU });
    }
  };
  /* 帽子が飛ぶ（色だけの、まるい帽子） */
  FX.hat = function (x, h, col, dir) {
    add({ k: 'hat', x: x, y: -h, vx: dir * (0.6 + Math.random() * 0.8), vy: -2.6 - Math.random(), r: 0.14, life: 2.4, col: col, rot: 0, vr: dir * (4 + Math.random() * 4), g: 5 });
  };
  FX.drop = function (x, h, dir) {
    add({ k: 'drop', x: x, y: -h, vx: dir * (0.5 + Math.random() * 0.5), vy: -1.2, r: 0.05, life: 0.7, g: 6 });
  };
  FX.bubble = function (x, h) {
    add({ k: 'bub', x: x, y: -h, vx: 0.15 + Math.random() * 0.1, vy: -0.35, r: 0.04, life: 2.2, grow: 0.06 });
  };
  /* 音符（♪の形の絵） */
  FX.note = function (x, h, col) {
    add({ k: 'note', x: x, y: -h, vx: (Math.random() - 0.5) * 0.6, vy: -0.9 - Math.random() * 0.3, r: 0.16, life: 1.5, col: col || [1, 0.9, 0.6], rot: (Math.random() - 0.5) * 0.5 });
  };
  FX.clear = function () { P.length = 0; };

  FX.update = function (dt) {
    for (var i = P.length - 1; i >= 0; i--) {
      var p = P[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      if (p.age >= p.life) { P.splice(i, 1); continue; }
      if (p.k === 'smoke') { p.vx *= Math.exp(-dt * 0.8); p.vy *= Math.exp(-dt * 0.4); p.r += dt * 0.22; }
      else if (p.k === 'spark') { p.vx *= Math.exp(-dt * 3); p.vy *= Math.exp(-dt * 3); }
      else if (p.k === 'conf') { p.vy += dt * 3.2; p.vx *= Math.exp(-dt * 1.6); p.vy *= Math.exp(-dt * 1.4); p.vx += Math.sin(p.age * 4 + p.ph) * dt * 1.5; p.rot += p.vr * dt; }
      else if (p.g) { p.vy += dt * p.g; if (p.rot !== undefined && p.vr) p.rot += p.vr * dt; }
      if (p.grow) p.r += p.grow * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (i = orbit.length - 1; i >= 0; i--) { orbit[i].t += dt; if (orbit[i].t > orbit[i].dur) orbit.splice(i, 1); }
  };

  function star(ctx, r, n, k) {
    ctx.beginPath();
    for (var i = 0; i < n * 2; i++) { var rr = i & 1 ? r * (k || 0.45) : r, a = i / (n * 2) * TAU - PI / 2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath();
  }
  FX.starPath = star;
  /* 時計台の座標で描く（T.apply のあと） */
  FX.draw = function (ctx, lamps) {
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      if (p.delay > 0) continue;
      var u = p.age / p.life, a;
      ctx.save(); ctx.translate(p.x, p.y);
      switch (p.k) {
        case 'smoke':
          a = 0.42 * U.sstep(0, 0.12, u) * (1 - U.sstep(0.35, 1, u));
          var c0 = lamps > 0.5 ? '215,205,200' : '236,236,240';
          var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r);
          gr.addColorStop(0, 'rgba(' + c0 + ',' + a.toFixed(3) + ')'); gr.addColorStop(0.6, 'rgba(' + c0 + ',' + (a * 0.6).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + c0 + ',0)');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, TAU); ctx.fill();
          break;
        case 'spark':
          a = 1 - u;
          ctx.globalCompositeOperation = 'lighter';
          ctx.rotate(p.rot + u * 2); star(ctx, p.r * (1 + u * 0.5), 4, 0.3);
          ctx.fillStyle = U.css(p.col, a); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          break;
        case 'conf':
          a = 1 - U.sstep(0.75, 1, u);
          ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.age * 9 + p.ph));
          ctx.fillStyle = U.css(p.col, a); ctx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
          break;
        case 'hat':
          a = 1 - U.sstep(0.8, 1, u);
          ctx.rotate(p.rot);
          ctx.fillStyle = U.css(p.col, a);
          ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.2, p.r * 0.3, 0, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.ellipse(0, -p.r * 0.2, p.r * 0.7, p.r * 0.7, 0, PI, TAU); ctx.fill();
          break;
        case 'drop':
          a = 1 - u;
          ctx.fillStyle = 'rgba(140,200,255,' + a.toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(0, -p.r * 1.8); ctx.quadraticCurveTo(p.r, 0, 0, p.r); ctx.quadraticCurveTo(-p.r, 0, 0, -p.r * 1.8); ctx.fill();
          break;
        case 'bub':
          a = 0.8 * (1 - U.sstep(0.6, 1, u));
          ctx.strokeStyle = 'rgba(220,235,255,' + a.toFixed(3) + ')'; ctx.lineWidth = 0.018;
          ctx.beginPath(); ctx.arc(0, 0, p.r, 0, TAU); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,' + (a * 0.5).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(-p.r * 0.35, -p.r * 0.35, p.r * 0.25, 0, TAU); ctx.fill();
          break;
        case 'note':
          a = 1 - U.sstep(0.6, 1, u);
          ctx.rotate(p.rot); ctx.fillStyle = U.css(p.col, a);
          ctx.beginPath(); ctx.ellipse(0, 0, p.r * 0.42, p.r * 0.3, -0.4, 0, TAU); ctx.fill();
          ctx.fillRect(p.r * 0.3, -p.r * 1.25, p.r * 0.12, p.r * 1.25);
          ctx.beginPath(); ctx.moveTo(p.r * 0.42, -p.r * 1.25); ctx.quadraticCurveTo(p.r * 0.9, -p.r * 0.9, p.r * 0.8, -p.r * 0.5); ctx.lineTo(p.r * 0.42, -p.r * 0.9); ctx.fill();
          break;
      }
      ctx.restore();
    }
    drawOrbits(ctx);
  };

  /* 目がまわる星（中心のまわりをくるくる） */
  var orbit = [];
  FX.dizzy = function (x, h, R, dur, n) { orbit.push({ x: x, h: h, R: R, dur: dur || 3, t: 0, n: n || 4 }); };
  function drawOrbits(ctx) {
    for (var i = 0; i < orbit.length; i++) {
      var o = orbit[i], a = U.sstep(0, 0.3, o.t) * (1 - U.sstep(o.dur - 0.5, o.dur, o.t));
      for (var k = 0; k < o.n; k++) {
        var an = o.t * 4 + k / o.n * TAU, x = o.x + Math.cos(an) * o.R, y = -o.h + Math.sin(an) * o.R * 0.35;
        ctx.save(); ctx.translate(x, y); ctx.rotate(o.t * 5 + k);
        star(ctx, o.R * 0.16, 5, 0.45); ctx.fillStyle = 'rgba(255,225,90,' + a.toFixed(3) + ')'; ctx.fill();
        ctx.restore();
      }
    }
  }

  /* ================= メダル（見つけたできごと） ================= */
  var IDS = ['good', 'great', 'meh', 'fast', 'night', 'midnight', 'stall', 'back', 'mirror', 'run', 'tilt', 'pop',
    'rewind', 'heat', 'dizzy', 'peek', 'dog', 'peekall', 'rush', 'pile', 'star'];
  var COL = {
    good: [0.28, 0.62, 0.38], great: [0.92, 0.66, 0.12], meh: [0.5, 0.55, 0.66], fast: [0.95, 0.5, 0.2], night: [0.2, 0.28, 0.6], midnight: [0.35, 0.22, 0.55],
    stall: [0.55, 0.4, 0.28], back: [0.62, 0.35, 0.7], mirror: [0.2, 0.62, 0.62], run: [0.25, 0.45, 0.85], tilt: [0.55, 0.6, 0.25], pop: [0.9, 0.42, 0.62],
    rewind: [0.35, 0.35, 0.75], heat: [0.85, 0.35, 0.25], dizzy: [0.8, 0.3, 0.65], peek: [0.7, 0.3, 0.25], dog: [0.75, 0.55, 0.32], peekall: [0.85, 0.25, 0.3],
    rush: [0.3, 0.65, 0.9], pile: [0.7, 0.55, 0.2], star: [0.12, 0.16, 0.42]
  };
  FX.IDS = IDS;
  var found = {}, KEY = 'kt49-karakuri-v1', fly = [];
  FX.stats = { shows: 0 };
  try {
    var sv = JSON.parse(g.localStorage.getItem(KEY) || '{}');
    (sv.found || []).forEach(function (id) { if (COL[id]) found[id] = 1; });
    if (sv.shows) FX.stats.shows = sv.shows | 0;
  } catch (e) { }
  function save() {
    try { g.localStorage.setItem(KEY, JSON.stringify({ found: Object.keys(found), shows: FX.stats.shows })); } catch (e) { }
  }
  FX.save = save;
  FX.has = function (id) { return !!found[id]; };
  FX.count = function () { return Object.keys(found).length; };
  FX.log = [];                   /* 確認用：この回で起きたできごと */
  /* できごとを記録。sx,sy は画面の位置（新しいメダルがそこから飛んでいく） */
  FX.found = function (id, sx, sy) {
    FX.log.push(id);
    if (!COL[id]) return;
    if (found[id]) {
      fly.push({ id: id, x: sx, y: sy, t: 0, again: true });
      return;
    }
    found[id] = 1; save();
    fly.push({ id: id, x: sx === undefined ? L.W / 2 : sx, y: sy === undefined ? L.H / 2 : sy, t: 0 });
    if (KT.audio) KT.audio.sfx('medal');
  };
  FX.reset = function () { found = {}; save(); };

  function slot(i, s) {
    var per = Math.max(7, Math.floor((L.W * 0.5) / (s * 1.3)));
    var r = Math.floor(i / per), c = i % per;
    return { x: s * 0.9 + c * s * 1.3, y: s * 0.9 + r * s * 1.3 };
  }
  /* メダルの絵（半径1の中に白い記号） */
  function glyph(ctx, id) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 0.14; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var i;
    function bell(x, y, s) {
      ctx.beginPath(); ctx.moveTo(x - 0.28 * s, y + 0.3 * s); ctx.quadraticCurveTo(x - 0.3 * s, y - 0.45 * s, x, y - 0.45 * s); ctx.quadraticCurveTo(x + 0.3 * s, y - 0.45 * s, x + 0.28 * s, y + 0.3 * s);
      ctx.lineTo(x + 0.42 * s, y + 0.42 * s); ctx.lineTo(x - 0.42 * s, y + 0.42 * s); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y + 0.52 * s, 0.1 * s, 0, TAU); ctx.fill();
    }
    function gearG(x, y, r, n) {
      ctx.beginPath();
      for (i = 0; i < n * 2; i++) { var a = i / (n * 2) * TAU, rr = i & 1 ? r * 0.75 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, TAU); ctx.fill(); ctx.restore();
    }
    switch (id) {
      case 'good': bell(0, 0, 1); break;
      case 'great': star(ctx, 0.62, 8, 0.5); ctx.fill(); break;
      case 'meh': ctx.save(); ctx.rotate(0.35); bell(0, -0.05, 0.85); ctx.restore();
        ctx.beginPath(); ctx.moveTo(-0.55, 0.62); ctx.quadraticCurveTo(-0.3, 0.45, 0, 0.62); ctx.quadraticCurveTo(0.3, 0.78, 0.55, 0.6); ctx.stroke(); break;
      case 'fast': bell(0.15, 0, 0.85); ctx.beginPath(); ctx.moveTo(-0.7, -0.2); ctx.lineTo(-0.35, -0.2); ctx.moveTo(-0.75, 0.1); ctx.lineTo(-0.35, 0.1); ctx.moveTo(-0.7, 0.4); ctx.lineTo(-0.38, 0.4); ctx.stroke(); break;
      case 'night': ctx.fillRect(-0.28, -0.35, 0.56, 0.62); ctx.beginPath(); ctx.moveTo(-0.38, -0.35); ctx.lineTo(0, -0.62); ctx.lineTo(0.38, -0.35); ctx.fill();
        ctx.fillRect(-0.36, 0.27, 0.72, 0.12); ctx.save(); ctx.fillStyle = 'rgba(255,200,90,1)'; ctx.fillRect(-0.16, -0.22, 0.32, 0.38); ctx.restore(); break;
      case 'midnight': ctx.beginPath(); ctx.arc(-0.12, -0.12, 0.42, 0, TAU); ctx.fill(); ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(0.08, -0.25, 0.38, 0, TAU); ctx.fill(); ctx.restore();
        bell(0.3, 0.25, 0.55); break;
      case 'stall': gearG(-0.12, 0.12, 0.45, 8); ctx.beginPath(); ctx.arc(0.38, -0.42, 0.2, 0, TAU); ctx.arc(0.55, -0.62, 0.15, 0, TAU); ctx.fill(); break;
      case 'back': ctx.beginPath(); ctx.arc(0, -0.25, 0.32, 0, TAU); ctx.fill(); ctx.fillRect(-0.3, 0.1, 0.6, 0.5);
        ctx.save(); ctx.strokeStyle = 'rgba(120,60,140,1)'; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(0, 0.35); ctx.lineTo(0.45, 0.35); ctx.stroke();
        ctx.beginPath(); ctx.arc(0.55, 0.25, 0.1, 0, TAU); ctx.arc(0.55, 0.45, 0.1, 0, TAU); ctx.stroke(); ctx.restore(); break;
      case 'mirror': ctx.beginPath(); ctx.moveTo(-0.6, -0.2); ctx.lineTo(0.5, -0.2); ctx.moveTo(0.25, -0.42); ctx.lineTo(0.55, -0.2); ctx.lineTo(0.25, 0.02);
        ctx.moveTo(0.6, 0.3); ctx.lineTo(-0.5, 0.3); ctx.moveTo(-0.25, 0.08); ctx.lineTo(-0.55, 0.3); ctx.lineTo(-0.25, 0.52); ctx.stroke(); break;
      case 'run': ctx.beginPath(); ctx.arc(-0.3, -0.15, 0.25, 0, TAU); ctx.moveTo(0.55, -0.15); ctx.arc(0.3, -0.15, 0.25, 0, TAU); ctx.stroke(); ctx.fillRect(-0.08, -0.1, 0.16, 0.7); break;
      case 'tilt': ctx.save(); ctx.rotate(0.4); gearG(0, -0.12, 0.42, 8); ctx.restore(); ctx.beginPath(); ctx.moveTo(-0.65, 0.55); ctx.lineTo(0.65, 0.55); ctx.stroke(); break;
      case 'pop': ctx.beginPath(); ctx.moveTo(-0.1, 0.6); for (i = 0; i < 6; i++) ctx.lineTo(i & 1 ? -0.3 : 0.2, 0.45 - i * 0.18); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -0.55, 0.3, PI * 1.1, PI * 1.9); ctx.stroke(); break;
      case 'rewind': ctx.beginPath(); ctx.moveTo(-0.02, -0.4); ctx.lineTo(-0.55, 0); ctx.lineTo(-0.02, 0.4); ctx.closePath(); ctx.moveTo(0.55, -0.4); ctx.lineTo(0.02, 0); ctx.lineTo(0.55, 0.4); ctx.closePath(); ctx.fill(); break;
      case 'heat': ctx.beginPath(); ctx.arc(0, 0.15, 0.42, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 0.15); ctx.lineTo(0, -0.12); ctx.moveTo(0, 0.15); ctx.lineTo(0.2, 0.2); ctx.stroke();
        ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(-0.25, -0.4); ctx.quadraticCurveTo(-0.4, -0.55, -0.25, -0.72); ctx.moveTo(0.25, -0.4); ctx.quadraticCurveTo(0.1, -0.55, 0.25, -0.72); ctx.stroke(); break;
      case 'dizzy': ctx.beginPath(); for (i = 0; i < 40; i++) { var a2 = i * 0.42, r2 = 0.05 + i * 0.014; ctx.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2); } ctx.stroke(); break;
      case 'peek': ctx.beginPath(); ctx.moveTo(-0.45, 0.6); ctx.lineTo(-0.45, -0.15); ctx.arc(0, -0.15, 0.45, PI, 0); ctx.lineTo(0.45, 0.6); ctx.stroke();
        ctx.beginPath(); ctx.arc(0.12, 0.0, 0.2, 0, TAU); ctx.fill(); break;
      case 'dog': ctx.beginPath(); ctx.ellipse(0, 0.25, 0.32, 0.26, 0, 0, TAU); ctx.fill();
        for (i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-0.42 + i * 0.28, -0.22 - (i === 1 || i === 2 ? 0.16 : 0), 0.12, 0, TAU); ctx.fill(); } break;
      case 'peekall': for (i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(i * 0.45, 0.05, 0.17, 0, TAU); ctx.fill(); } ctx.beginPath(); ctx.moveTo(-0.7, 0.45); ctx.lineTo(0.7, 0.45); ctx.stroke(); break;
      case 'rush': ctx.beginPath(); ctx.moveTo(0, -0.6); ctx.quadraticCurveTo(0.45, 0.05, 0, 0.45); ctx.quadraticCurveTo(-0.45, 0.05, 0, -0.6); ctx.fill(); break;
      case 'pile': ctx.beginPath(); ctx.arc(-0.25, 0.32, 0.24, 0, TAU); ctx.arc(0.25, 0.32, 0.24, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(0, -0.12, 0.24, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(0.05, -0.55, 0.14, 0, TAU); ctx.fill(); break;
      case 'star': star(ctx, 0.42, 5, 0.45); ctx.save(); ctx.translate(-0.12, 0.05); ctx.fill(); ctx.restore();
        ctx.beginPath(); ctx.arc(0.55, -0.5, 0.06, 0, TAU); ctx.arc(-0.55, 0.55, 0.05, 0, TAU); ctx.fill(); break;
    }
  }
  function medal(ctx, id, x, y, s, a) {
    var c = COL[id];
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha = a === undefined ? 1 : a;
    ctx.beginPath(); ctx.arc(0, 0.08, 1.04, 0, TAU); ctx.fillStyle = 'rgba(20,15,30,0.3)'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 1.04, 0, TAU);
    var gr = ctx.createLinearGradient(-1, -1, 1, 1); gr.addColorStop(0, '#fff0b8'); gr.addColorStop(0.5, '#d9a23b'); gr.addColorStop(1, '#8a5a12');
    ctx.fillStyle = gr; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 0.86, 0, TAU); ctx.fillStyle = U.css(c); ctx.fill();
    ctx.beginPath(); ctx.arc(-0.2, -0.3, 0.55, PI, PI * 1.6); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 0.1; ctx.stroke();
    glyph(ctx, id);
    ctx.restore();
  }
  /* 画面の座標で描く */
  FX.drawMedals = function (ctx, dt) {
    var s = Math.max(10, Math.min(L.W, L.H) * 0.019), i, sl;
    for (i = 0; i < IDS.length; i++) {
      sl = slot(i, s);
      var flying = false;
      for (var f = 0; f < fly.length; f++) if (fly[f].id === IDS[i] && !fly[f].again) flying = true;
      if (found[IDS[i]] && !flying) medal(ctx, IDS[i], sl.x, sl.y, s, 0.92);
      else { ctx.beginPath(); ctx.arc(sl.x, sl.y, s * 0.8, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    for (i = fly.length - 1; i >= 0; i--) {
      var o = fly[i]; o.t += dt;
      var idx = IDS.indexOf(o.id); sl = slot(idx, s);
      if (o.again) {
        /* 前にも見つけたもの：自分のメダルが少しはねる */
        var b = Math.sin(U.sat(o.t / 0.6) * PI);
        medal(ctx, o.id, sl.x, sl.y - b * s * 0.5, s * (1 + b * 0.4), 1);
        if (o.t > 0.6) fly.splice(i, 1);
        continue;
      }
      var T1 = 1.1, T2 = 2.0, x, y, sc;
      if (o.t < T1) {
        var u = U.easeOutBack(o.t / 0.5, 1.6);
        x = o.x; y = o.y - s * 2.5 * U.easeOut(o.t / T1); sc = s * 2.6 * u;
        /* まわりのきらきら */
        ctx.save(); ctx.translate(x, y); ctx.rotate(o.t * 2);
        for (var k = 0; k < 8; k++) {
          ctx.rotate(TAU / 8);
          ctx.fillStyle = 'rgba(255,235,150,' + (0.7 * (1 - o.t / T1)).toFixed(3) + ')';
          ctx.beginPath(); ctx.moveTo(sc * 1.15, 0); ctx.lineTo(sc * 1.7, -sc * 0.08); ctx.lineTo(sc * 1.7, sc * 0.08); ctx.fill();
        }
        ctx.restore();
      } else {
        var v = U.easeInOut((o.t - T1) / (T2 - T1));
        var x0 = o.x, y0 = o.y - s * 2.5;
        x = U.lerp(x0, sl.x, v); y = U.lerp(y0, sl.y, v) - Math.sin(v * PI) * s * 3; sc = U.lerp(s * 2.6, s, v);
      }
      medal(ctx, o.id, x, y, sc, 1);
      if (o.t > T2) fly.splice(i, 1);
    }
  };
})(window);
