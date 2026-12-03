/* 飛行機の離陸 — シール帳（見つけた結果を、絵のシールで残す。文字は使わない）
   localStorage 'f44.v1' に、見つけた結果ごとの回数を保存する。 */
(function (g) {
  'use strict';
  var AP = g.AP, U = AP.U, cam = AP.cam;
  var PI = Math.PI, TAU = U.TAU;
  var LG = AP.log = {};
  var KEY = 'f44.v1';
  /* 並び：飛び方（大成功・ふつう・いまいち と そのなかま）→ 失敗とイタズラ → 天気と空 */
  LG.KEYS = ['great', 'ok', 'meh', 'light', 'barely', 'scrape', 'heavy', 'east', 'grass', 'spill',
    'abort', 'tail', 'gust', 'night', 'rain', 'rainbow', 'double', 'pop', 'pink'];
  /* 大成功・普通・いまいち（金・銀・銅のふち） */
  LG.TIER = { great: 3, light: 3, ok: 2, east: 2, meh: 1, barely: 1, scrape: 1 };
  var BG = {
    great: '#ffd75e', ok: '#9fd3ff', meh: '#c9b8ff', light: '#bdf2d0', barely: '#ffc9a0', scrape: '#ffb3a8',
    heavy: '#e9c9a0', east: '#ffcf8a', grass: '#b9e59a', spill: '#ffd1e0', abort: '#a9e4e8', tail: '#d6d0ff',
    gust: '#c8ecff', night: '#2f3a78', rain: '#b8c4d8', rainbow: '#dff4ff', double: '#fff1c2', pop: '#cfe8ff', pink: '#ffd0e6'
  };

  var data = { found: {}, rounds: 0 };
  var fresh = AP.param('fresh', '') === '1';
  try { if (!fresh) { var raw = g.localStorage.getItem(KEY); if (raw) { var d = JSON.parse(raw); if (d && d.found) data = d; } } } catch (e) { /* 保存できない環境でも遊べる */ }
  function save() { if (fresh) return; try { g.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 何もしない */ } }
  LG.data = data;
  LG.now = {};                     /* この回に出たもの（シール帳で少し光る） */
  var pops = [];

  LG.award = function (k) {
    if (LG.KEYS.indexOf(k) < 0) return;
    var isNew = !data.found[k];
    data.found[k] = (data.found[k] || 0) + 1;
    LG.now[k] = 1;
    save();
    pops.push({ k: k, t: 0, isNew: isNew, started: false });
  };
  LG.newRound = function () { LG.now = {}; data.rounds = (data.rounds || 0) + 1; save(); };
  LG.count = function () { var n = 0; for (var i = 0; i < LG.KEYS.length; i++) if (data.found[LG.KEYS[i]]) n++; return n; };
  LG.busy = function () { return pops.length > 0; };

  /* ---------- 絵の部品（半径 1 の中に描く） ---------- */
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  /* 横から見た飛行機（右向き） */
  function plane(c, x, y, s, ang, col) {
    c.save(); c.translate(x, y); c.rotate(ang || 0); c.scale(s, s);
    c.fillStyle = col || '#ffffff';
    c.beginPath();
    c.moveTo(-0.95, -0.02); c.lineTo(0.72, -0.1); c.quadraticCurveTo(1.02, -0.06, 1.0, 0.04); c.quadraticCurveTo(0.95, 0.12, 0.72, 0.13);
    c.lineTo(-0.7, 0.13); c.quadraticCurveTo(-0.9, 0.1, -0.95, -0.02); c.closePath(); c.fill();
    /* しっぽ */
    c.beginPath(); c.moveTo(-0.92, 0); c.lineTo(-0.98, -0.48); c.lineTo(-0.82, -0.48); c.lineTo(-0.55, -0.04); c.closePath(); c.fill();
    /* 翼 */
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.beginPath(); c.moveTo(0.18, 0.04); c.lineTo(-0.3, 0.42); c.lineTo(-0.44, 0.42); c.lineTo(-0.16, 0.04); c.closePath(); c.fill();
    /* 窓 */
    c.fillStyle = 'rgba(40,70,120,0.55)';
    for (var i = 0; i < 5; i++) circle(c, 0.5 - i * 0.22, -0.01, 0.035);
    c.restore();
  }
  function star(c, x, y, r, col, n) {
    n = n || 5; c.fillStyle = col; c.beginPath();
    for (var i = 0; i < n * 2; i++) { var a = -PI / 2 + i * PI / n, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.closePath(); c.fill();
  }
  function twinkle(c, x, y, r, col) {
    c.strokeStyle = col; c.lineWidth = r * 0.28; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke();
  }
  function cloud(c, x, y, s, col) {
    c.fillStyle = col;
    circle(c, x - 0.42 * s, y + 0.05 * s, 0.32 * s); circle(c, x, y - 0.12 * s, 0.42 * s); circle(c, x + 0.42 * s, y + 0.04 * s, 0.3 * s);
    rr(c, x - 0.72 * s, y + 0.02 * s, 1.44 * s, 0.34 * s, 0.17 * s); c.fill();
  }
  function suitcase(c, x, y, w, h, ang, col) {
    c.save(); c.translate(x, y); c.rotate(ang || 0);
    c.fillStyle = col; rr(c, -w / 2, -h / 2, w, h, Math.min(w, h) * 0.2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(-w / 2, -h * 0.08, w, h * 0.16);
    c.strokeStyle = col; c.lineWidth = w * 0.09;
    c.beginPath(); c.moveTo(-w * 0.18, -h / 2); c.lineTo(-w * 0.18, -h * 0.72); c.lineTo(w * 0.18, -h * 0.72); c.lineTo(w * 0.18, -h / 2); c.stroke();
    c.restore();
  }
  function sock(c, x, y, ang, k, col) {
    c.strokeStyle = '#6b7280'; c.lineWidth = 0.07; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y + 0.75); c.lineTo(x, y); c.stroke();
    c.save(); c.translate(x, y); c.rotate(ang);
    for (var i = 0; i < 4; i++) {
      var u0 = i * 0.18, u1 = u0 + 0.18, w0 = 0.2 - u0 * 0.18, w1 = 0.2 - u1 * 0.18;
      c.fillStyle = i % 2 ? '#ffffff' : (col || '#ff6a1f');
      c.beginPath(); c.moveTo(u0 * k * 1.6, -w0); c.lineTo(u1 * k * 1.6, -w1); c.lineTo(u1 * k * 1.6, w1); c.lineTo(u0 * k * 1.6, w0); c.closePath(); c.fill();
    }
    c.restore();
  }
  function arcs(c, x, y, r, w, cols) {
    c.lineCap = 'butt';
    for (var i = 0; i < cols.length; i++) { c.strokeStyle = cols[i]; c.lineWidth = w; c.beginPath(); c.arc(x, y, r - i * w, PI, TAU); c.stroke(); }
  }
  var RB = ['#ff5a5a', '#ff9f3a', '#ffe14a', '#5fd36a', '#4aa8ff', '#8a6cff'];

  /* ---------- 19まいのシール（半径1の円の中） ---------- */
  var ICON = {
    great: function (c, t) {
      star(c, 0, 0.02, 0.86, '#fff4b8');
      plane(c, 0.02, 0.06, 0.62, -0.42, '#ffffff');
      twinkle(c, -0.55, -0.5, 0.14, '#ffffff'); twinkle(c, 0.58, 0.48, 0.1, '#ffffff');
    },
    ok: function (c) {
      c.fillStyle = '#6f7d93'; c.fillRect(-0.85, 0.48, 1.7, 0.1);
      plane(c, 0.05, -0.02, 0.66, -0.3, '#ffffff');
    },
    meh: function (c) {
      c.fillStyle = '#6f7d93'; c.fillRect(-0.85, 0.46, 1.7, 0.1);
      plane(c, 0.08, 0.12, 0.62, -0.08, '#ffffff');
      c.strokeStyle = '#7b5cff'; c.lineWidth = 0.09; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0.42, 0.38); c.quadraticCurveTo(0.52, 0.12, 0.62, 0.36); c.quadraticCurveTo(0.7, 0.18, 0.78, 0.36); c.stroke();
    },
    light: function (c) {
      c.fillStyle = '#6f7d93'; c.fillRect(-0.85, 0.58, 0.7, 0.09);
      plane(c, 0.18, -0.12, 0.6, -0.62, '#ffffff');
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 0.07; c.lineCap = 'round';
      for (var i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-0.68 + i * 0.12, 0.05 + i * 0.16); c.lineTo(-0.3 + i * 0.12, -0.15 + i * 0.16); c.stroke(); }
    },
    barely: function (c) {
      c.fillStyle = '#6f7d93'; c.fillRect(-0.92, 0.42, 1.55, 0.1);
      c.fillStyle = '#ff5a5a'; c.fillRect(0.6, 0.36, 0.08, 0.22);
      plane(c, 0.3, 0.12, 0.55, -0.12, '#ffffff');
      c.fillStyle = 'rgba(255,255,255,0.75)'; circle(c, -0.55, 0.32, 0.1); circle(c, -0.3, 0.34, 0.08);
    },
    scrape: function (c) {
      c.fillStyle = '#6f7d93'; c.fillRect(-0.9, 0.5, 1.8, 0.1);
      plane(c, 0.18, 0.02, 0.66, -0.36, '#ffffff');
      star(c, -0.48, 0.42, 0.2, '#ff8a3a', 6);
    },
    heavy: function (c) {
      var cols = ['#e2463c', '#2f78e0', '#f2b81c', '#3fae5a'];
      for (var i = 0; i < 4; i++) suitcase(c, (i % 2 ? 0.05 : -0.05), 0.55 - i * 0.36, 0.86 - i * 0.08, 0.3, 0, cols[i]);
    },
    east: function (c) {
      c.strokeStyle = '#ff8a2a'; c.lineWidth = 0.14; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 0.06, 0.52, PI * 0.15, PI * 1.05); c.stroke();
      c.fillStyle = '#ff8a2a'; c.beginPath(); c.moveTo(-0.72, -0.12); c.lineTo(-0.36, -0.08); c.lineTo(-0.58, 0.22); c.closePath(); c.fill();
      plane(c, 0.18, -0.45, 0.44, -0.12, '#ffffff');
    },
    grass: function (c) {
      c.fillStyle = '#3c9a3e';
      for (var i = 0; i < 7; i++) { var x = -0.8 + i * 0.27; c.beginPath(); c.moveTo(x - 0.1, 0.62); c.lineTo(x, 0.2 + (i % 2) * 0.12); c.lineTo(x + 0.1, 0.62); c.closePath(); c.fill(); }
      c.fillStyle = '#2b2d33'; circle(c, 0.05, 0.25, 0.26);
      c.fillStyle = '#9aa1ad'; circle(c, 0.05, 0.25, 0.1);
      c.fillStyle = '#8a6a44'; circle(c, -0.42, -0.2, 0.09); circle(c, 0.5, -0.3, 0.07); circle(c, 0.32, -0.55, 0.06);
    },
    spill: function (c) {
      suitcase(c, -0.38, 0.35, 0.62, 0.36, -0.5, '#e2463c');
      suitcase(c, 0.36, 0.42, 0.58, 0.34, 0.35, '#2f78e0');
      suitcase(c, 0.02, -0.28, 0.6, 0.34, 1.1, '#f2b81c');
    },
    abort: function (c) {
      c.fillStyle = '#6f7d93'; c.fillRect(-0.9, 0.42, 1.8, 0.1);
      plane(c, 0.22, 0.12, 0.56, 0, '#ffffff');
      c.strokeStyle = '#1f9aa6'; c.lineWidth = 0.13; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-0.35, -0.55); c.lineTo(-0.7, -0.35); c.lineTo(-0.35, -0.15); c.stroke();
      c.beginPath(); c.moveTo(0.05, -0.55); c.lineTo(-0.3, -0.35); c.lineTo(0.05, -0.15); c.stroke();
    },
    tail: function (c) {
      sock(c, 0.45, -0.38, PI - 0.15, 1, '#7b5cff');
      c.strokeStyle = '#7b5cff'; c.lineWidth = 0.08; c.lineCap = 'round';
      c.beginPath(); c.arc(-0.35, 0.32, 0.22, 0, PI * 1.6); c.stroke();
    },
    gust: function (c) {
      sock(c, -0.55, -0.4, 0.05, 1, '#ff6a1f');
      c.strokeStyle = '#4aa8ff'; c.lineWidth = 0.08; c.lineCap = 'round';
      for (var i = 0; i < 3; i++) { var y = 0.08 + i * 0.22; c.beginPath(); c.moveTo(-0.3, y); c.quadraticCurveTo(0.1, y - 0.14, 0.35, y); c.quadraticCurveTo(0.55, y + 0.12, 0.75, y - 0.02); c.stroke(); }
    },
    night: function (c) {
      c.fillStyle = '#fff2b0'; circle(c, -0.1, -0.05, 0.52);
      c.fillStyle = BG.night; circle(c, 0.12, -0.18, 0.46);
      star(c, 0.5, 0.36, 0.16, '#ffffff'); star(c, 0.38, -0.55, 0.1, '#ffffff'); star(c, -0.55, 0.52, 0.09, '#ffffff');
    },
    rain: function (c) {
      cloud(c, 0, -0.2, 0.78, '#7e8aa0');
      c.strokeStyle = '#3f8cff'; c.lineWidth = 0.09; c.lineCap = 'round';
      for (var i = 0; i < 4; i++) { var x = -0.42 + i * 0.28; c.beginPath(); c.moveTo(x, 0.3 + (i % 2) * 0.1); c.lineTo(x - 0.08, 0.55 + (i % 2) * 0.1); c.stroke(); }
    },
    rainbow: function (c) {
      arcs(c, 0, 0.38, 0.78, 0.11, RB);
      cloud(c, 0.55, 0.36, 0.42, '#ffffff'); cloud(c, -0.58, 0.4, 0.36, '#ffffff');
    },
    double: function (c) {
      arcs(c, 0, 0.42, 0.88, 0.065, RB);
      arcs(c, 0, 0.42, 0.42, 0.065, RB);
      twinkle(c, 0, -0.62, 0.1, '#ffffff');
    },
    pop: function (c) {
      cloud(c, -0.36, 0.2, 0.42, '#ffffff'); cloud(c, 0.38, 0.26, 0.38, '#ffffff'); cloud(c, 0.02, -0.38, 0.4, '#ffffff');
      twinkle(c, 0.5, -0.45, 0.12, '#ffe066'); twinkle(c, -0.6, -0.3, 0.1, '#ffe066');
    },
    pink: function (c) {
      cloud(c, 0, 0.05, 0.8, '#ff8fc2');
      twinkle(c, 0.55, -0.5, 0.14, '#ffffff'); twinkle(c, -0.5, -0.45, 0.1, '#ffffff'); twinkle(c, 0.1, 0.55, 0.08, '#ffffff');
    }
  };
  var TIERC = ['', '#d08a4a', '#c9d2de', '#ffcc33'];
  /* シール1まい（x, y が中心、r が半径） */
  function badge(c, k, x, y, r, a, t) {
    c.save();
    c.globalAlpha = a;
    c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,0.18)'; circle(c, r * 0.06, r * 0.1, r);
    c.fillStyle = BG[k]; circle(c, 0, 0, r);
    var tr = LG.TIER[k];
    c.lineWidth = Math.max(1.5, r * (tr ? 0.12 : 0.07));
    c.strokeStyle = tr ? TIERC[tr] : '#ffffff';
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.beginPath(); c.arc(0, 0, r * 0.94, 0, TAU); c.clip();
    c.scale(r * 0.84, r * 0.84);
    c.lineWidth = 0.1;
    ICON[k](c, t || 0);
    c.restore();
  }
  LG.badge = badge;

  /* ---------- シール帳（右上） ---------- */
  var slot = { x: 0, y: 0, r: 10 };
  function slotPos(i) {
    var S = Math.min(cam.W, cam.H), r = U.clamp(S * 0.019, 10, 17), gap = r * 2.35;
    var per = 10, row = Math.floor(i / per), col = i % per;
    var n = row === 0 ? per : LG.KEYS.length - per;
    slot.r = r;
    slot.x = cam.W - r * 1.6 - (n - 1 - col) * gap - (row ? gap * 0.5 : 0);
    slot.y = r * 1.6 + row * gap * 0.92;
    return slot;
  }
  var flyP = { x: 0, y: 0 };
  LG.draw = function (ctx, t, dt) {
    var i, k, j;
    var active = -1;
    for (j = 0; j < pops.length; j++) { if (j === 0 || pops[j - 1].t > 0.9) { pops[j].t += dt; active = j; } else break; }
    for (i = 0; i < LG.KEYS.length; i++) {
      k = LG.KEYS[i];
      var p = slotPos(i), have = data.found[k], flying = false;
      for (j = 0; j < pops.length; j++) if (pops[j].k === k && pops[j].isNew) flying = true;
      if (!have || flying) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.42, 0, TAU); ctx.fill();
        continue;
      }
      var glow = LG.now[k] ? 0.5 + 0.5 * Math.sin(t * 3 + i) : 0;
      if (glow > 0) { ctx.fillStyle = 'rgba(255,240,180,' + (0.3 * glow).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.35, 0, TAU); ctx.fill(); }
      badge(ctx, k, p.x, p.y, p.r, 0.92, t);
    }
    /* 新しく出たシール：まん中の上に大きく出て、シール帳へ飛んでいく */
    for (j = 0; j < pops.length; j++) {
      var q = pops[j];
      if (q.t <= 0) continue;
      var S = Math.min(cam.W, cam.H), big = S * (q.isNew ? 0.085 : 0.06), dur = q.isNew ? 2.3 : 1.6;
      var u = q.t, sp = slotPos(LG.KEYS.indexOf(q.k));
      var cx = cam.W * 0.5, cy = cam.H * 0.2, x, y, r, a = 1;
      var tIn = 0.35, tOut = dur - 0.6;
      if (u < tIn) { var e = U.easeOut(u / tIn); r = big * (0.3 + 0.85 * e - 0.15 * U.sstep(0.7, 1, u / tIn)); x = cx; y = cy + (1 - e) * 20; }
      else if (u < tOut) { r = big; x = cx; y = cy + Math.sin((u - tIn) * 3) * 4; }
      else {
        var f = U.easeInOut((u - tOut) / 0.6);
        x = U.lerp(cx, sp.x, f); y = U.lerp(cy, sp.y, f) - Math.sin(PI * f) * S * 0.06; r = U.lerp(big, sp.r, f);
      }
      /* 光の輪（新しいときだけ） */
      if (q.isNew && u < tOut) {
        var ra = U.sat(u / 0.3) * (1 - U.sstep(tOut - 0.4, tOut, u));
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.6);
        ctx.fillStyle = 'rgba(255,236,150,' + (0.35 * ra).toFixed(3) + ')';
        for (i = 0; i < 10; i++) { ctx.rotate(TAU / 10); ctx.beginPath(); ctx.moveTo(r * 1.05, -r * 0.12); ctx.lineTo(r * 1.75, 0); ctx.lineTo(r * 1.05, r * 0.12); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      badge(ctx, q.k, x, y, r, a, t);
      if (u >= dur) {
        pops.splice(j, 1); j--;
        if (q.isNew && AP.audio && AP.audio.sfx) AP.audio.sfx('star');
      }
    }
  };
})(window);
