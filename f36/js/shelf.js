/* 天文台の望遠鏡 — 見つけたもの棚（保存）
   見たもの・おきたこと（失敗やイタズラもふくむ）・終わり方を、小さな絵のバッジで左上にならべる（文字なし）。
   見つけたバッジは色がつき、大成功は金色の輪。localStorage に保存し、次に開いたときも残る。
   夜の回数も保存し、夜ごとに月の形がかわる（三日月 → 半月 → 満月 → 十三夜）。 */
(function (g) {
  'use strict';
  var OB = g.OB, U = OB.U, V = OB.view;
  var SH = OB.shelf = {};
  var KEY = 'f36_tenmondai_v1', TAU = U.TAU, PI = Math.PI;
  SH.ORDER = ['saturn', 'moon', 'rabbit', 'stars', 'meteor', 'sun', 'glare', 'ants', 'cricket', 'flowers', 'nflowers', 'bird', 'owl',
    'town', 'sky', 'swirl', 'closed', 'half', 'bonk', 'jam', 'fix', 'susuki', 'lampoff', 'dawn', 'shower', 'sleep'];
  var data = { f: {}, n: 0 }, pops = {};
  try { var s = g.localStorage && g.localStorage.getItem(KEY); if (s) { var d = JSON.parse(s); if (d && d.f) data = { f: d.f, n: d.n | 0 }; } } catch (e) { /* 保存できなくても遊べる */ }
  if (OB.param('fresh', '')) data = { f: {}, n: 0 };
  function save() { try { if (g.localStorage) g.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { } }

  SH.data = function () { return data; };
  SH.add = function (key, tier) {
    if (SH.ORDER.indexOf(key) < 0) return;
    var old = data.f[key] || 0;
    if (tier > old) { data.f[key] = tier; pops[key] = 0; save(); }
  };
  SH.count = function () { var n = 0; for (var k in data.f) if (data.f[k]) n++; return n; };
  var PHASES = [0.2, 0.5, 1.0, 0.75];
  SH.moonPhase = function () { return PHASES[data.n % PHASES.length]; };
  SH.endNight = function (endKey) { data.n++; save(); };

  /* ---------- バッジの絵（半径1） ---------- */
  function ell(c, x, y, rx, ry, rot, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fill(); }
  function dot(c, x, y, r, col) { ell(c, x, y, r, r, 0, col); }
  function star4(c, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    for (var i = 0; i < 8; i++) { var a = i * PI / 4, rr = i % 2 ? r * 0.3 : r; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  }
  function strokeL(c, col, w, pts) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); for (var i = 0; i < pts.length; i += 2) c[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]); c.stroke(); }
  var ICON = {
    saturn: function (c) { c.save(); c.rotate(-0.3); ell(c, 0, 0, 0.75, 0.22, 0, '#cdb88f'); ell(c, 0, 0, 0.55, 0.12, 0, '#2a2f3c'); dot(c, 0, 0, 0.36, '#e6cf9a'); c.beginPath(); c.ellipse(0, 0, 0.75, 0.22, 0, 0, PI); c.lineWidth = 0.1; c.strokeStyle = '#cdb88f'; c.stroke(); c.restore(); },
    moon: function (c) { dot(c, 0, 0, 0.55, '#f5ecc8'); dot(c, -0.25, -0.12, 0.5, '#20263a'); },
    rabbit: function (c) { dot(c, 0, 0, 0.62, '#f5ecc8'); ell(c, -0.05, 0.15, 0.26, 0.18, 0, '#9d9380'); dot(c, 0.17, -0.02, 0.12, '#9d9380'); ell(c, 0.16, -0.28, 0.05, 0.16, -0.2, '#9d9380'); ell(c, 0.26, -0.26, 0.05, 0.15, 0.2, '#9d9380'); },
    stars: function (c) { star4(c, -0.3, -0.2, 0.32, '#fff6d8'); star4(c, 0.3, 0.1, 0.22, '#cfe0ff'); star4(c, -0.05, 0.38, 0.16, '#ffd7b0'); },
    meteor: function (c) { strokeL(c, 'rgba(210,225,255,0.8)', 0.1, [-0.55, -0.45, 0.25, 0.25]); dot(c, 0.3, 0.3, 0.14, '#ffffff'); star4(c, -0.35, 0.35, 0.14, '#fff6d8'); },
    sun: function (c) { dot(c, 0, 0, 0.58, '#ffb347'); dot(c, -0.15, -0.1, 0.1, '#5a2a10'); dot(c, 0.2, 0.15, 0.07, '#5a2a10'); },
    glare: function (c) { for (var i = 0; i < 8; i++) { var a = i * PI / 4; strokeL(c, '#fff5c8', 0.1, [Math.cos(a) * 0.45, Math.sin(a) * 0.45, Math.cos(a) * 0.72, Math.sin(a) * 0.72]); } dot(c, 0, 0, 0.38, '#fffbe8'); },
    ants: function (c) { for (var i = 0; i < 3; i++) { var x = -0.45 + i * 0.45, y = Math.sin(i * 2) * 0.12; ell(c, x - 0.1, y, 0.1, 0.07, 0, '#2a1a12'); dot(c, x + 0.04, y, 0.05, '#2a1a12'); dot(c, x + 0.14, y, 0.055, '#2a1a12'); } ell(c, 0.6, 0.0, 0.09, 0.07, 0, '#d9b77e'); },
    cricket: function (c) { ell(c, 0.05, 0.1, 0.42, 0.15, 0, '#4a3420'); dot(c, -0.38, 0.08, 0.13, '#2a1a0e'); strokeL(c, '#6a4a2a', 0.05, [-0.45, 0.0, -0.4, -0.5, 0.3, -0.6]); strokeL(c, '#2a1a0e', 0.08, [0.2, 0.12, 0.45, -0.15, 0.5, 0.35]); },
    flowers: function (c) { for (var i = 0; i < 8; i++) { var a = i * PI / 4; ell(c, Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0.26, 0.12, a, '#f6a6c8'); } dot(c, 0, 0, 0.16, '#f3c623'); },
    nflowers: function (c) { for (var i = 0; i < 8; i++) { var a = i * PI / 4; ell(c, Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.2, 0.1, a, '#8f9fd0'); } dot(c, 0, 0, 0.12, '#a89a5a'); dot(c, 0.42, -0.4, 0.1, '#e8f2ff'); },
    bird: function (c) { ell(c, -0.05, 0.1, 0.42, 0.32, -0.15, '#8a5a34'); ell(c, 0, 0.22, 0.3, 0.18, 0, '#e8dcc4'); dot(c, 0.3, -0.2, 0.22, '#7a4a2a'); dot(c, 0.33, -0.12, 0.12, '#f2ebe0'); dot(c, 0.38, -0.24, 0.05, '#111'); },
    owl: function (c) { ell(c, 0, 0.1, 0.5, 0.58, 0, '#7d6750'); dot(c, -0.2, -0.1, 0.2, '#cdb796'); dot(c, 0.2, -0.1, 0.2, '#cdb796'); dot(c, -0.2, -0.1, 0.13, '#f2b134'); dot(c, 0.2, -0.1, 0.13, '#f2b134'); dot(c, -0.2, -0.1, 0.06, '#140c06'); dot(c, 0.2, -0.1, 0.06, '#140c06'); },
    town: function (c) { c.fillStyle = '#d8cfc0'; c.fillRect(-0.4, -0.05, 0.8, 0.5); c.fillStyle = '#8a3b2e'; c.beginPath(); c.moveTo(-0.52, -0.05); c.lineTo(0, -0.5); c.lineTo(0.52, -0.05); c.fill(); c.fillStyle = '#ffd58a'; c.fillRect(-0.12, 0.08, 0.24, 0.2); },
    sky: function (c) { dot(c, 0, 0, 0.62, '#6f94d8'); ell(c, -0.1, 0.1, 0.4, 0.16, 0, '#ffffff'); dot(c, 0.08, -0.02, 0.18, '#ffffff'); strokeL(c, '#2a2a3a', 0.06, [-0.4, -0.35, -0.3, -0.28, -0.2, -0.35]); },
    swirl: function (c) { c.strokeStyle = '#cfe0ff'; c.lineWidth = 0.09; c.lineCap = 'round'; c.beginPath(); for (var i = 0; i <= 40; i++) { var a = i * 0.45, r = 0.06 + i * 0.014; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); },
    closed: function (c) { c.fillStyle = '#8d8a83'; c.fillRect(-0.55, -0.45, 1.1, 0.9); strokeL(c, '#55524c', 0.05, [-0.55, 0, 0.55, 0]); for (var i = -1; i <= 1; i++) { dot(c, i * 0.35, -0.22, 0.06, '#cfcac0'); dot(c, i * 0.35, 0.22, 0.06, '#cfcac0'); } dot(c, 0.15, 0.25, 0.1, '#d8322a'); },
    half: function (c) { dot(c, 0, 0, 0.6, '#1c2440'); c.save(); c.beginPath(); c.arc(0, 0, 0.6, 0, TAU); c.clip(); c.fillStyle = '#8d8a83'; c.fillRect(-0.7, -0.7, 1.4, 0.62); c.restore(); star4(c, 0.15, 0.3, 0.16, '#fff6d8'); },
    bonk: function (c) { c.save(); c.rotate(-0.6); c.fillStyle = '#e8e8ea'; c.fillRect(-0.5, -0.14, 0.85, 0.28); c.fillStyle = '#3a3d44'; c.fillRect(0.25, -0.15, 0.12, 0.3); c.restore(); star4(c, 0.42, -0.45, 0.24, '#ffe08a'); },
    jam: function (c) { dot(c, -0.15, 0.2, 0.22, '#f4f4f6'); dot(c, 0.12, -0.05, 0.25, '#f4f4f6'); dot(c, -0.05, -0.35, 0.2, '#f4f4f6'); dot(c, 0.3, -0.38, 0.14, '#f4f4f6'); },
    fix: function (c) { c.fillStyle = '#c3c7cf'; c.beginPath(); for (var k = 0; k < 6; k++) { var a = k / 6 * TAU; c[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.5, Math.sin(a) * 0.5); } c.fill(); dot(c, 0, 0, 0.2, '#3d414a'); star4(c, 0.42, -0.42, 0.2, '#fff6d8'); },
    susuki: function (c) { strokeL(c, '#c9b48a', 0.07, [0, 0.6, 0.05, -0.1, 0.25, -0.5]); for (var i = 0; i < 5; i++) strokeL(c, '#f0e2c0', 0.05, [0.08 + i * 0.04, -0.1 - i * 0.08, 0.3 + i * 0.03, 0.05 - i * 0.08]); dot(c, -0.35, -0.3, 0.07, '#fff8e8'); },
    lampoff: function (c) { c.fillStyle = '#3a3d44'; c.fillRect(-0.25, -0.1, 0.5, 0.18); dot(c, 0, 0.18, 0.16, '#5a5d66'); star4(c, -0.42, -0.42, 0.18, '#fff6d8'); star4(c, 0.42, -0.35, 0.14, '#fff6d8'); star4(c, 0.4, 0.42, 0.12, '#fff6d8'); },
    dawn: function (c) { c.fillStyle = '#ffd08a'; c.beginPath(); c.arc(0, 0.2, 0.4, PI, TAU); c.fill(); for (var i = 0; i < 5; i++) { var a = PI + (i + 0.5) * PI / 5; strokeL(c, '#ffe0a8', 0.07, [Math.cos(a) * 0.5, 0.2 + Math.sin(a) * 0.5, Math.cos(a) * 0.68, 0.2 + Math.sin(a) * 0.68]); } c.fillStyle = '#4a5a38'; c.fillRect(-0.62, 0.2, 1.24, 0.3); },
    shower: function (c) { for (var i = 0; i < 4; i++) { var x = -0.4 + i * 0.28, y = -0.45 + (i % 2) * 0.2; strokeL(c, 'rgba(220,230,255,0.85)', 0.07, [x - 0.2, y - 0.2, x + 0.1, y + 0.1]); dot(c, x + 0.12, y + 0.12, 0.07, '#ffffff'); } },
    sleep: function (c) { c.fillStyle = '#d9dde6'; c.beginPath(); c.arc(0, 0.25, 0.42, PI, TAU); c.fill(); c.fillRect(-0.42, 0.25, 0.84, 0.25); dot(c, 0.35, -0.42, 0.18, '#f5ecc8'); dot(c, 0.27, -0.47, 0.15, '#1a2036'); }
  };

  var cache = {};
  function badge(key, tier) {
    var id = key + tier;
    if (cache[id]) return cache[id];
    var S = 64, cv = U.canvas(S, S), x = cv.getContext('2d');
    x.translate(S / 2, S / 2); x.scale(S / 2 - 2, S / 2 - 2);
    if (!tier) {
      x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 0.07; x.setLineDash([0.18, 0.14]);
      x.beginPath(); x.arc(0, 0, 0.88, 0, TAU); x.stroke();
    } else {
      dot(x, 0, 0, 0.95, 'rgba(18,22,38,0.82)');
      x.save(); x.scale(0.85, 0.85); ICON[key](x); x.restore();
      x.strokeStyle = tier >= 2 ? '#ffd36a' : 'rgba(255,255,255,0.55)'; x.lineWidth = tier >= 2 ? 0.14 : 0.07;
      x.beginPath(); x.arc(0, 0, 0.9, 0, TAU); x.stroke();
    }
    cache[id] = cv; return cv;
  }

  SH.update = function (dt) { for (var k in pops) { pops[k] += dt; if (pops[k] > 2.5) delete pops[k]; } };
  /* 左上にならべる（夜の外の画面ではうすく、新しく見つけたときは大きく光る） */
  SH.draw = function (ctx, alpha) {
    var n = SH.ORDER.length, per = Math.ceil(n / 2), r = Math.max(9, Math.min(13, V.W / 75)), gap = r * 2.35;
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    var any = false;
    for (var k in pops) { any = true; break; }
    var base = any ? 0.95 : alpha;
    for (var i = 0; i < n; i++) {
      var key = SH.ORDER[i], tier = data.f[key] || 0, x = 14 + r + (i % per) * gap, y = 14 + r + Math.floor(i / per) * gap;
      var p = pops[key], sc = 1, a = base * (tier ? 1 : 0.55);
      if (p !== undefined) {
        sc = 1 + 0.9 * Math.sin(PI * Math.min(1, p / 0.6)) * Math.exp(-p * 0.8) + 0.25 * Math.exp(-p);
        var gl = Math.sin(PI * Math.min(1, p / 2.5));
        var gr = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        gr.addColorStop(0, 'rgba(255,240,190,' + (0.5 * gl).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = gr; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
        a = 1;
      }
      ctx.globalAlpha = a;
      ctx.drawImage(badge(key, tier), x - r * sc, y - r * sc, r * 2 * sc, r * 2 * sc);
    }
    ctx.globalAlpha = 1;
  };
})(window);
