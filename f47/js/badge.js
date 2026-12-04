/* 潜水艦の浮上 — 見つけたもの（できごとのしるし）。画面の左上に小さな丸がならぶ。
   はじめは うすい丸だけ。新しいできごとが起きると、絵が「ぽん」と出てキラン。
   見つけたものと回数は localStorage に保存（次に開いたときも残る）。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, V = SB.view;
  var TAU = Math.PI * 2;
  var KEY = 'f47-sensuikan-found-v1';
  var IDS = ['great', 'normal', 'pop', 'rush', 'jump', 'deep', 'peek', 'ring', 'gull', 'duck', 'boatlift', 'waves', 'fixed', 'chorus', 'sunset'];
  var B = SB.badge = { ids: IDS, found: {}, anim: {}, anim0: {}, last: '', lastT: 0, total: 0 };

  B.load = function () {
    try { var s = g.localStorage && g.localStorage.getItem(KEY); if (s) { var o = JSON.parse(s); if (o && typeof o === 'object') B.found = o; } } catch (e) { /* 保存できなくても遊べる */ }
  };
  B.save = function () { try { if (g.localStorage) g.localStorage.setItem(KEY, JSON.stringify(B.found)); } catch (e) { } };
  B.count = function () { var n = 0; for (var k = 0; k < IDS.length; k++) if (B.found[IDS[k]]) n++; return n; };
  /* できごとを記録（はじめてなら、ぽん＋キラン） */
  B.got = function (id) {
    if (IDS.indexOf(id) < 0) return false;
    var first = !B.found[id];
    B.found[id] = (B.found[id] || 0) + 1;
    B.last = id; B.lastT = 0;
    B.anim[id] = B.anim0[id] = first ? 2.2 : 0.9;
    B.save();
    if (first) SB.audio.chime();
    return first;
  };
  B.update = function (dt) {
    B.lastT += dt;
    for (var k in B.anim) { B.anim[k] -= dt; if (B.anim[k] <= 0) delete B.anim[k]; }
  };

  /* ---------- 絵（半径1の丸の中） ---------- */
  function sub(c, x, y, s, a) {
    c.save(); c.translate(x, y); c.rotate(a || 0); c.scale(s, s);
    c.fillStyle = '#2a2f36';
    c.beginPath(); c.ellipse(0, 0, 1, 0.2, 0, 0, TAU); c.fill();
    c.fillRect(-0.55, -0.48, 0.32, 0.4);
    c.fillRect(0.82, -0.32, 0.12, 0.2);
    c.restore();
  }
  function sea(c, y) {
    c.fillStyle = '#4f8fc0'; c.fillRect(-1.2, y, 2.4, 1.4);
    c.strokeStyle = '#d8f0ff'; c.lineWidth = 0.07; c.beginPath(); c.moveTo(-1.1, y); c.quadraticCurveTo(-0.55, y - 0.1, 0, y); c.quadraticCurveTo(0.55, y + 0.1, 1.1, y); c.stroke();
  }
  function boat(c, x, y, s, a) {
    c.save(); c.translate(x, y); c.rotate(a || 0); c.scale(s, s);
    c.fillStyle = '#f4f4f0'; c.beginPath(); c.moveTo(-1, -0.25); c.lineTo(1.05, -0.35); c.lineTo(0.75, 0.25); c.lineTo(-0.85, 0.25); c.closePath(); c.fill();
    c.fillStyle = '#d83a30'; c.fillRect(-1, -0.27, 2, 0.12);
    c.fillStyle = '#e6e8ea'; c.fillRect(-0.4, -0.75, 0.6, 0.48);
    c.fillStyle = '#2f5fae'; c.fillRect(-0.45, -0.8, 0.7, 0.08);
    c.restore();
  }
  function duck(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#ffd52a'; c.beginPath(); c.ellipse(0.1, 0.15, 0.75, 0.42, 0, 0, TAU); c.fill();
    c.beginPath(); c.arc(-0.35, -0.42, 0.36, 0, TAU); c.fill();
    c.fillStyle = '#ff8a1a'; c.beginPath(); c.ellipse(-0.78, -0.36, 0.22, 0.09, 0, 0, TAU); c.fill();
    c.fillStyle = '#222'; c.beginPath(); c.arc(-0.48, -0.5, 0.06, 0, TAU); c.fill();
    c.restore();
  }
  function ring(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.lineWidth = 0.42;
    for (var k = 0; k < 8; k++) { c.strokeStyle = k % 2 ? '#ffffff' : '#ff7a1a'; c.beginPath(); c.arc(0, 0, 0.55, k * TAU / 8, (k + 1) * TAU / 8 + 0.02); c.stroke(); }
    c.restore();
  }
  function gull(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.16; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-0.8, -0.15); c.quadraticCurveTo(-0.4, -0.45, 0, 0); c.quadraticCurveTo(0.4, -0.45, 0.8, -0.15); c.stroke();
    c.strokeStyle = '#7a828c'; c.lineWidth = 0.12; c.beginPath(); c.moveTo(-0.8, -0.15); c.lineTo(-0.62, -0.25); c.moveTo(0.8, -0.15); c.lineTo(0.62, -0.25); c.stroke();
    c.restore();
  }
  function note(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#ffffff'; c.strokeStyle = '#ffffff'; c.lineWidth = 0.12;
    c.beginPath(); c.ellipse(-0.35, 0.35, 0.22, 0.16, -0.4, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(0.4, 0.2, 0.22, 0.16, -0.4, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-0.15, 0.3); c.lineTo(-0.15, -0.6); c.lineTo(0.6, -0.75); c.lineTo(0.6, 0.15); c.stroke();
    c.lineWidth = 0.18; c.beginPath(); c.moveTo(-0.15, -0.52); c.lineTo(0.6, -0.67); c.stroke();
    c.restore();
  }
  function star(c, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4 - Math.PI / 2, rr = k % 2 ? r * 0.35 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  }
  var ICON = {
    great: function (c) {
      var cols = ['#ff5a4a', '#ffb23a', '#ffe14a', '#5ccf6a', '#4a9bff', '#8a62d8'];
      c.lineWidth = 0.12;
      for (var k = 0; k < cols.length; k++) { c.strokeStyle = cols[k]; c.beginPath(); c.arc(0, 0.45, 0.85 - k * 0.11, Math.PI, TAU); c.stroke(); }
      sea(c, 0.45); sub(c, 0, 0.38, 0.45, -0.15);
    },
    normal: function (c) { sea(c, 0.25); sub(c, 0, 0.18, 0.75, 0); },
    pop: function (c) {
      sea(c, 0.3); sub(c, 0, 0.27, 0.6, 0);
      c.strokeStyle = '#ffffff'; c.lineWidth = 0.07;
      [[-0.5, -0.35, 0.14], [-0.2, -0.6, 0.1], [0.15, -0.42, 0.08]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], b[2], 0, TAU); c.stroke(); });
    },
    rush: function (c) {
      sea(c, 0.3);
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(-0.7, 0.3);
      for (var k = 0; k <= 8; k++) { var x = -0.7 + k * 0.175, y = k % 2 ? -0.1 : -0.7 + Math.abs(k - 4) * 0.08; c.lineTo(x, y); }
      c.lineTo(0.7, 0.3); c.closePath(); c.fill();
      boat(c, 0.55, 0.12, 0.28, 0.5);
    },
    jump: function (c) {
      sea(c, 0.45); sub(c, 0.05, -0.05, 0.7, -0.6);
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.06; c.beginPath(); c.arc(0.6, 0.6, 0.6, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
    },
    deep: function (c) {
      c.fillStyle = '#132447'; c.fillRect(-1.2, -1.2, 2.4, 2.4);
      [[-0.4, -0.3, '#7fffe0'], [0.35, -0.5, '#9fd0ff'], [0.1, 0.35, '#7fffe0'], [-0.5, 0.45, '#ffe69a'], [0.55, 0.2, '#7fffe0']].forEach(function (p) {
        var gg = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], 0.22); gg.addColorStop(0, p[2]); gg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gg; c.fillRect(p[0] - 0.25, p[1] - 0.25, 0.5, 0.5);
      });
    },
    peek: function (c) {
      sea(c, 0.35);
      c.fillStyle = '#2a2f36'; c.fillRect(-0.5, -0.45, 0.13, 0.85); c.fillRect(-0.5, -0.5, 0.32, 0.14);
      boat(c, 0.35, 0.22, 0.42, 0);
      c.fillStyle = '#ffd52a'; c.beginPath(); c.arc(0.42, -0.45, 0.12, Math.PI, TAU); c.fill();
    },
    ring: function (c) { sea(c, 0.4); ring(c, 0, 0.05, 1); },
    gull: function (c) { sea(c, 0.55); c.fillStyle = '#2a2f36'; c.fillRect(-0.06, -0.1, 0.13, 0.7); gull(c, 0, -0.35, 0.85); },
    duck: function (c) { sea(c, 0.45); duck(c, 0.05, 0.15, 0.9); },
    boatlift: function (c) { sea(c, 0.4); sub(c, 0, 0.32, 0.8, 0); boat(c, 0.25, -0.05, 0.3, 0); },
    waves: function (c) {
      c.fillStyle = '#4f8fc0'; c.beginPath(); c.moveTo(-1.2, 1.2); c.lineTo(-1.2, 0.2); c.quadraticCurveTo(-0.6, -0.9, 0.2, -0.55); c.quadraticCurveTo(0.65, -0.35, 0.45, -0.05);
      c.quadraticCurveTo(0.1, -0.3, -0.1, 0.0); c.quadraticCurveTo(0.4, 0.4, 1.2, 0.2); c.lineTo(1.2, 1.2); c.closePath(); c.fill();
      c.strokeStyle = '#e8f6ff'; c.lineWidth = 0.08; c.beginPath(); c.moveTo(-1.1, 0.15); c.quadraticCurveTo(-0.6, -0.85, 0.2, -0.53); c.quadraticCurveTo(0.6, -0.35, 0.45, -0.07); c.stroke();
    },
    fixed: function (c) { sea(c, 0.35); boat(c, 0, 0.18, 0.6, 0); star(c, 0.55, -0.45, 0.28, '#fff3a0'); star(c, -0.5, -0.55, 0.18, '#fff3a0'); },
    chorus: function (c) { c.fillStyle = '#6fa6d8'; c.fillRect(-1.2, -1.2, 2.4, 2.4); note(c, 0, 0, 0.85); },
    sunset: function (c) {
      var gg = c.createLinearGradient(0, -1, 0, 0.3); gg.addColorStop(0, '#f6a77a'); gg.addColorStop(1, '#ffd69a');
      c.fillStyle = gg; c.fillRect(-1.2, -1.2, 2.4, 1.5);
      c.fillStyle = '#ffef9a'; c.beginPath(); c.arc(0, 0.3, 0.45, Math.PI, TAU); c.fill();
      c.fillStyle = '#5a5f86'; c.fillRect(-1.2, 0.3, 2.4, 1);
      c.fillStyle = '#ffcf7a'; c.fillRect(-0.12, 0.45, 0.24, 0.08); c.fillRect(-0.2, 0.65, 0.4, 0.08);
    }
  };

  /* ---------- 置き方 ---------- */
  var lay = { r: 12, gap: 6, x0: 16, y0: 16, per: 15 };
  function layout() {
    lay.r = U.clamp(Math.min(cam.W, cam.H) * 0.016, 10, 17);
    lay.gap = lay.r * 0.55; lay.x0 = 14 + lay.r; lay.y0 = 14 + lay.r;
    var maxW = cam.W * 0.62 - lay.x0;
    lay.per = Math.max(5, Math.min(IDS.length, Math.floor(maxW / (2 * lay.r + lay.gap)) + 1));
  }
  function pos(i) {
    var row = Math.floor(i / lay.per), col = i % lay.per;
    return { x: lay.x0 + col * (2 * lay.r + lay.gap), y: lay.y0 + row * (2 * lay.r + lay.gap) };
  }
  B.draw = function (ctx) {
    layout();
    var r = lay.r;
    ctx.save();
    for (var i = 0; i < IDS.length; i++) {
      var id = IDS[i], p = pos(i), got = !!B.found[id], an = B.anim[id] || 0;
      if (!got) {
        ctx.globalAlpha = 0.28; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.82, 0, TAU); ctx.stroke();
        continue;
      }
      var pop = 1, a0 = B.anim0[id] || 0, u = a0 - an;
      if (an > 0) pop = a0 > 1 ? 1 + 0.8 * Math.exp(-u * 2.4) * Math.cos(u * 8) : 1 + 0.25 * Math.sin(u / a0 * Math.PI);
      var rr = r * pop;
      ctx.globalAlpha = 0.86;
      if (an > 0) {
        var gl = ctx.createRadialGradient(p.x, p.y, rr * 0.6, p.x, p.y, rr * 2.2);
        gl.addColorStop(0, 'rgba(255,250,210,' + (0.5 * Math.min(1, an)).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,250,210,0)');
        ctx.fillStyle = gl; ctx.fillRect(p.x - rr * 2.2, p.y - rr * 2.2, rr * 4.4, rr * 4.4);
      }
      ctx.fillStyle = 'rgba(10,30,50,0.25)'; ctx.beginPath(); ctx.arc(p.x + 1, p.y + 1.5, rr, 0, TAU); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.clip();
      ctx.fillStyle = '#8fbfe6'; ctx.fillRect(p.x - rr, p.y - rr, 2 * rr, 2 * rr);
      ctx.translate(p.x, p.y); ctx.scale(rr * 0.92, rr * 0.92);
      ICON[id](ctx);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  };
  B.load();
})(window);
