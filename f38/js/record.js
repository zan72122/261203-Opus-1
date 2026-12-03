/* 風車 — 見つけた結果（分岐）の記録。左上の小さな棚に絵で集まる。localStorage に保存（文字は出さない）
   ほかのモジュールから WF.rec.hit('trip', x, y) のように呼ぶ。 */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U;
  var KEY = 'f38_windfarm_v2';

  /* 結果の一覧：[id, 種類]。種類で丸の色が変わる */
  var LIST = [
    ['breeze', 'wind'], ['gale', 'wind'], ['kite', 'great'], ['slowgale', 'low'], ['hand', 'mis'],
    ['trip', 'fail'], ['cap', 'fail'], ['hotpuff', 'fail'], ['save', 'fix'], ['repair', 'fix'], ['capback', 'fix'], ['wobble', 'low'],
    ['estop', 'mis'], ['reverse', 'mis'], ['allrev', 'mis'], ['spring', 'mis'], ['cotton', 'mis'], ['hat', 'mis'], ['raincloud', 'mis'],
    ['storm', 'wind'], ['rainbow', 'great'], ['nightgreat', 'great'], ['nightok', 'wind'], ['nightlow', 'low'], ['lantern', 'fail'], ['rewind', 'mis']
  ];
  var BG = { wind: [0.50, 0.71, 0.91], great: [0.95, 0.76, 0.31], low: [0.70, 0.74, 0.78], fail: [0.94, 0.63, 0.44], fix: [0.47, 0.78, 0.47], mis: [0.71, 0.56, 0.88] };

  var R = WF.rec = { found: {}, pops: [], day: 0, last: [], LIST: LIST, dirty: true, count: 0 };
  var idx = {};
  for (var i = 0; i < LIST.length; i++) idx[LIST[i][0]] = i;

  R.load = function () {
    if (WF.param('reset', '') !== '') { try { g.localStorage.removeItem(KEY); } catch (e) { } }
    try {
      var s = JSON.parse(g.localStorage.getItem(KEY) || 'null');
      if (s && s.found) { for (var k in s.found) if (idx[k] !== undefined) R.found[k] = s.found[k]; R.day = s.day | 0; R.last = s.last || []; }
    } catch (e) { /* 保存できなくても遊べる */ }
    R.count = 0; for (var k2 in R.found) R.count++;
    R.dirty = true;
  };
  R.save = function () {
    try { g.localStorage.setItem(KEY, JSON.stringify({ found: R.found, day: R.day, last: R.last.slice(-12) })); } catch (e) { }
  };

  /* 結果が起きた（x, y は画面の位置。新しく見つけたときは、そこから棚へ飛んでいく） */
  R.hit = function (id, x, y) {
    if (idx[id] === undefined) return false;
    R.last.push(id); if (R.last.length > 40) R.last.shift();
    R.recent = R.recent || {};
    R.recent[id] = (WF.game ? WF.game.t : 0);
    if (R.found[id]) { R.found[id]++; R.saveSoon = 1; return false; }
    R.found[id] = 1; R.count++;
    R.pops.push({ id: id, x: x === undefined ? WF.cam.W * 0.5 : x, y: y === undefined ? WF.cam.H * 0.4 : y, t: 0 });
    R.dirty = true;
    R.save();
    if (WF.audio) WF.audio.chime();
    return true;
  };

  R.update = function (dt) {
    for (var i = R.pops.length - 1; i >= 0; i--) { R.pops[i].t += dt; if (R.pops[i].t > 2.6) { R.pops.splice(i, 1); R.dirty = true; } }
    if (R.saveSoon) { R.saveSoon += dt; if (R.saveSoon > 3) { R.saveSoon = 0; R.save(); } }
  };

  /* ---------- 棚（左上） ---------- */
  var shelf = null, shelfS = 0;
  function layout() {
    var s = U.clamp(Math.min(WF.cam.W, WF.cam.H) / 834, 0.75, 1.25);
    var r = 9.5 * s, gap = r * 2.35, cols = Math.ceil(LIST.length / 2);
    return { s: s, r: r, gap: gap, cols: cols, x0: 14 * s + r, y0: 14 * s + r };
  }
  R.slot = function (id) {
    var L = layout(), i = idx[id], c = i % L.cols, rr = Math.floor(i / L.cols);
    return { x: L.x0 + c * L.gap, y: L.y0 + rr * L.gap, r: L.r };
  };
  function buildShelf() {
    var L = layout(), dpr = WF.view.dpr;
    var w = L.x0 + L.cols * L.gap + 6, h = L.y0 + 2 * L.gap + 6;
    if (!shelf) shelf = U.canvas(4, 4);
    shelf.width = Math.ceil(w * dpr); shelf.height = Math.ceil(h * dpr);
    var c = shelf.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    for (var i = 0; i < LIST.length; i++) {
      var id = LIST[i][0], p = R.slot(id);
      var popping = false;
      for (var j = 0; j < R.pops.length; j++) if (R.pops[j].id === id) popping = true;
      if (R.found[id] && !popping) {
        c.save(); c.translate(p.x, p.y); R.icon(c, id, p.r, 0.9); c.restore();
      } else {
        c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 1.2;
        c.beginPath(); c.arc(p.x, p.y, p.r * 0.62, 0, U.TAU); c.stroke();
      }
    }
    shelfS = dpr; shelf.cssW = w; shelf.cssH = h;
    R.dirty = false;
  }
  R.draw = function (ctx, t, fade) {
    if (R.dirty || shelfS !== WF.view.dpr) buildShelf();
    ctx.globalAlpha = 0.92 * (1 - fade);
    ctx.drawImage(shelf, 0, 0, shelf.cssW, shelf.cssH);
    ctx.globalAlpha = 1;
    /* 新しく見つけた結果：その場で大きく光ってから、棚へ飛んでいく */
    for (var i = 0; i < R.pops.length; i++) {
      var P = R.pops[i], dst = R.slot(P.id), k, x, y, sc;
      if (P.t < 1.1) { k = U.easeOut(P.t / 0.35); x = P.x; y = P.y - 30 * k; sc = 1 + 1.6 * k; }
      else { k = U.smooth((P.t - 1.1) / 1.3); x = U.lerp(P.x, dst.x, k); y = U.lerp(P.y - 30, dst.y, k) - Math.sin(k * Math.PI) * 60; sc = U.lerp(2.6, 1, k); }
      var rr = dst.r * sc;
      /* 光の輪 */
      var gl = rr * 2.2, ga = P.t < 1.1 ? 0.55 : 0.55 * (1 - k);
      var rg = ctx.createRadialGradient(x, y, rr * 0.5, x, y, gl);
      rg.addColorStop(0, 'rgba(255,250,220,' + ga.toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = rg; ctx.fillRect(x - gl, y - gl, gl * 2, gl * 2);
      /* きらきら */
      for (var s = 0; s < 6; s++) {
        var a = s / 6 * U.TAU + P.t * 1.4, d = rr * (1.35 + 0.25 * Math.sin(P.t * 6 + s));
        var sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d, ss = rr * 0.18 * (P.t < 1.1 ? 1 : 1 - k);
        if (ss > 0.3) star(ctx, sx, sy, ss, 'rgba(255,255,240,0.9)');
      }
      ctx.save(); ctx.translate(x, y); R.icon(ctx, P.id, rr, 1); ctx.restore();
    }
  };
  function star(c, x, y, s, col) {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x, y - s * 2); c.quadraticCurveTo(x, y, x + s * 2, y); c.quadraticCurveTo(x, y, x, y + s * 2); c.quadraticCurveTo(x, y, x - s * 2, y); c.quadraticCurveTo(x, y, x, y - s * 2);
    c.fill();
  }
  R.star = star;

  /* ---------- 絵（原点に半径 r で描く） ---------- */
  function mini(c, x, y, s, rot, thin, col) {
    /* 小さな風車：塔と3枚の羽根 */
    c.strokeStyle = col || '#fff'; c.lineCap = 'round';
    c.lineWidth = s * 0.16;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + s * 1.25); c.stroke();
    c.lineWidth = thin ? s * 0.09 : s * 0.2;
    for (var b = 0; b < 3; b++) {
      var a = rot + b * U.TAU / 3;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); c.stroke();
    }
    c.fillStyle = col || '#fff'; c.beginPath(); c.arc(x, y, s * 0.16, 0, U.TAU); c.fill();
  }
  function arrow(c, r, ccw) {
    c.lineWidth = r * 0.16; c.strokeStyle = '#fff'; c.lineCap = 'round';
    var a0 = ccw ? 0.3 : -0.3, a1 = ccw ? -4.2 : 4.2;
    c.beginPath(); c.arc(0, 0, r * 0.5, a0, a0 + (a1 - a0) * 0.9, ccw); c.stroke();
    var ae = a0 + (a1 - a0) * 0.9, ex = Math.cos(ae) * r * 0.5, ey = Math.sin(ae) * r * 0.5;
    var tx = -Math.sin(ae) * (ccw ? -1 : 1), ty = Math.cos(ae) * (ccw ? -1 : 1);
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(ex + tx * r * 0.3, ey + ty * r * 0.3); c.lineTo(ex - ty * r * 0.2 - tx * 0.05, ey + tx * r * 0.2); c.lineTo(ex + ty * r * 0.2, ey - tx * r * 0.2); c.closePath(); c.fill();
  }
  function puff(c, x, y, s, col) {
    c.fillStyle = col;
    c.beginPath(); c.arc(x - s * 0.5, y, s * 0.55, 0, U.TAU); c.arc(x + s * 0.1, y - s * 0.35, s * 0.62, 0, U.TAU); c.arc(x + s * 0.6, y + s * 0.05, s * 0.5, 0, U.TAU); c.arc(x, y + s * 0.15, s * 0.55, 0, U.TAU); c.fill();
  }
  function cone(c, x, y, s) {
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(x - s * 0.6, y + s * 0.5); c.quadraticCurveTo(x - s * 0.5, y - s * 0.6, x + s * 0.7, y - s * 0.1); c.quadraticCurveTo(x + s * 0.1, y + s * 0.4, x - s * 0.6, y + s * 0.5); c.fill();
  }
  R.icon = function (c, id, r, alpha) {
    var cat = LIST[idx[id]][1], bg = BG[cat];
    c.globalAlpha = alpha;
    var gr = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
    gr.addColorStop(0, U.css(U.mix3(bg, [1, 1, 1], 0.35))); gr.addColorStop(1, U.css(bg));
    c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, U.TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(1, r * 0.1); c.stroke();
    var s = r * 0.5, i;
    switch (id) {
      case 'breeze': mini(c, -r * 0.15, -r * 0.2, s, 0.4); wind(c, r, 1); break;
      case 'gale': mini(c, -r * 0.2, -r * 0.2, s, 1.1); wind(c, r, 3); break;
      case 'slowgale': mini(c, 0, -r * 0.2, s * 1.1, 0.2, true); break;
      case 'kite':
        c.fillStyle = '#e8504a'; c.beginPath(); c.moveTo(0, -r * 0.7); c.lineTo(r * 0.42, -r * 0.1); c.lineTo(0, r * 0.3); c.lineTo(-r * 0.42, -r * 0.1); c.closePath(); c.fill();
        c.strokeStyle = '#fff'; c.lineWidth = r * 0.08; c.beginPath(); c.moveTo(0, r * 0.3); c.quadraticCurveTo(r * 0.3, r * 0.5, 0, r * 0.75); c.stroke(); break;
      case 'hand': mini(c, 0, -r * 0.15, s, 0.9); c.fillStyle = '#fff'; c.beginPath(); c.arc(r * 0.45, r * 0.4, r * 0.17, 0, U.TAU); c.fill(); break;
      case 'trip': mini(c, -r * 0.15, -r * 0.1, s, -1.57, true); puff(c, r * 0.35, -r * 0.35, r * 0.28, 'rgba(255,255,255,0.95)'); break;
      case 'cap': cone(c, 0, 0, r * 0.7); break;
      case 'hotpuff': puff(c, 0, 0, r * 0.38, '#fff'); c.fillStyle = bg2(bg); c.beginPath(); c.arc(r * 0.05, -r * 0.05, r * 0.12, 0, U.TAU); c.fill(); break;
      case 'save': c.strokeStyle = '#fff'; c.lineWidth = r * 0.2; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-r * 0.45, 0); c.lineTo(-r * 0.1, r * 0.35); c.lineTo(r * 0.5, -r * 0.35); c.stroke(); break;
      case 'repair': for (i = 0; i < 3; i++) { c.fillStyle = i < 3 ? '#e9ffe0' : '#fff'; c.beginPath(); c.arc((i - 1) * r * 0.48, 0, r * 0.2, 0, U.TAU); c.fill(); } break;
      case 'capback': cone(c, 0, r * 0.15, r * 0.55); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -r * 0.75); c.lineTo(r * 0.25, -r * 0.4); c.lineTo(-r * 0.25, -r * 0.4); c.closePath(); c.fill(); break;
      case 'wobble': c.save(); c.rotate(0.3); mini(c, 0, -r * 0.2, s, 0.5); c.restore(); break;
      case 'estop': c.fillStyle = '#e84a3a'; c.beginPath(); c.arc(0, 0, r * 0.45, 0, U.TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = r * 0.1; c.stroke(); break;
      case 'reverse': arrow(c, r, true); break;
      case 'allrev': arrow(c, r * 0.8, true); c.save(); c.scale(0.55, 0.55); c.translate(r * 0.9, r * 0.9); arrow(c, r, true); c.restore(); break;
      case 'spring':
        c.strokeStyle = '#fff'; c.lineWidth = r * 0.12; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-r * 0.5, r * 0.4);
        for (i = 0; i < 5; i++) c.lineTo((i % 2 ? r * 0.35 : -r * 0.35), r * 0.4 - (i + 1) * r * 0.17);
        c.stroke(); break;
      case 'cotton': puff(c, 0, -r * 0.2, r * 0.36, '#ffe6f2'); c.strokeStyle = '#fff'; c.lineWidth = r * 0.1; c.beginPath(); c.moveTo(0, r * 0.1); c.lineTo(0, r * 0.7); c.stroke(); break;
      case 'hat': mini(c, 0, r * 0.05, s * 0.9, 0.5); puff(c, 0, -r * 0.38, r * 0.3, '#fff'); break;
      case 'raincloud':
        puff(c, 0, -r * 0.2, r * 0.36, '#59606e'); c.strokeStyle = '#d8ecff'; c.lineWidth = r * 0.08;
        for (i = 0; i < 3; i++) { c.beginPath(); c.moveTo((i - 1) * r * 0.3, r * 0.2); c.lineTo((i - 1) * r * 0.3 - r * 0.08, r * 0.55); c.stroke(); } break;
      case 'storm':
        puff(c, 0, -r * 0.25, r * 0.36, '#e8eef6'); c.strokeStyle = '#fff'; c.lineWidth = r * 0.08;
        for (i = 0; i < 4; i++) { c.beginPath(); c.moveTo((i - 1.5) * r * 0.28 + r * 0.1, r * 0.15); c.lineTo((i - 1.5) * r * 0.28 - r * 0.12, r * 0.62); c.stroke(); } break;
      case 'rainbow':
        var rc = ['#e8504a', '#f2a03a', '#f2e05a', '#6cc46a', '#5aa0e0'];
        for (i = 0; i < 5; i++) { c.strokeStyle = rc[i]; c.lineWidth = r * 0.1; c.beginPath(); c.arc(0, r * 0.35, r * (0.68 - i * 0.1), Math.PI, 0); c.stroke(); } break;
      case 'nightgreat':
        var fc = ['#ffe080', '#ff9ab0', '#9ad8ff', '#b8ff9a'];
        for (i = 0; i < 8; i++) { var a = i / 8 * U.TAU; c.fillStyle = fc[i % 4]; c.beginPath(); c.arc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.11, 0, U.TAU); c.fill(); } break;
      case 'nightok':
        c.fillStyle = '#fff'; c.fillRect(-r * 0.4, -r * 0.1, r * 0.8, r * 0.5);
        c.beginPath(); c.moveTo(-r * 0.5, -r * 0.1); c.lineTo(0, -r * 0.55); c.lineTo(r * 0.5, -r * 0.1); c.closePath(); c.fill();
        c.fillStyle = '#ffcf5a'; c.fillRect(-r * 0.12, r * 0.02, r * 0.24, r * 0.2); break;
      case 'nightlow':
        star(c, -r * 0.2, -r * 0.1, r * 0.14, '#fff');
        c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(r * 0.3, r * 0.2, r * 0.3, 0, U.TAU); c.fill();
        c.fillStyle = U.css(bg); c.beginPath(); c.arc(r * 0.42, r * 0.1, r * 0.26, 0, U.TAU); c.fill(); break;
      case 'lantern':
        c.fillStyle = '#ffcf7a'; c.beginPath(); c.ellipse(0, r * 0.05, r * 0.32, r * 0.42, 0, 0, U.TAU); c.fill();
        c.fillStyle = '#fff'; c.fillRect(-r * 0.2, -r * 0.5, r * 0.4, r * 0.1); c.fillRect(-r * 0.2, r * 0.42, r * 0.4, r * 0.1); break;
      case 'rewind':
        c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(0, 0, r * 0.26, 0, U.TAU); c.fill(); arrow(c, r * 1.2, true); break;
    }
    c.globalAlpha = 1;
  };
  function bg2(bg) { return U.css(U.scale3(bg, 0.8)); }
  function wind(c, r, n) {
    c.strokeStyle = '#fff'; c.lineWidth = r * 0.09; c.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var y = r * (0.15 + i * 0.2);
      c.beginPath(); c.moveTo(r * 0.05, y); c.quadraticCurveTo(r * 0.45, y - r * 0.12, r * 0.65, y); c.stroke();
    }
  }
})(window);
