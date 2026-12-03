/* ヘリコプター — シール帳（見つけた結果を絵で集める）と保存 */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, TAU = U.TAU;
  var KEY = 'f45-heli-v1';
  /* 種類：good 金 / prank 桃 / oops 水色 / end 紫 */
  var LIST = [
    ['lift', 'good'], ['deliver', 'good'], ['shiny', 'prank'], ['land', 'good'], ['brace', 'good'], ['rainbow', 'prank'],
    ['flowers', 'prank'], ['sunflower', 'prank'], ['fish', 'prank'],
    ['dizzy', 'prank'], ['stall', 'oops'], ['drop', 'oops'], ['bump', 'oops'], ['wind', 'oops'], ['flood', 'oops'],
    ['sunset', 'end'], ['sleep', 'end'], ['camp', 'end']
  ];
  var RING = { good: '#f2b632', prank: '#ff7fb5', oops: '#5fb8ee', end: '#9a7bf0' };
  var SV = HL.save = { data: null, fly: [], icons: {}, slots: {} };

  SV.load = function () {
    var d = null;
    try { var s = g.localStorage && g.localStorage.getItem(KEY); if (s) d = JSON.parse(s); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = {};
    d.day = d.day | 0; d.hill = U.clamp(d.hill | 0, 0, 2); d.garden = U.clamp(d.garden | 0, 0, 3); d.stack = Math.max(0, d.stack | 0);
    d.st = d.st && typeof d.st === 'object' ? d.st : {};
    d.log = Array.isArray(d.log) ? d.log.slice(-30) : [];
    this.data = d;
    return d;
  };
  SV.write = function () {
    try { if (g.localStorage) g.localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {}
  };
  SV.reset = function () { try { if (g.localStorage) g.localStorage.removeItem(KEY); } catch (e) {} this.load(); };
  SV.count = function (id) { return this.data.st[id] | 0; };
  SV.found = function () { var n = 0; for (var i = 0; i < LIST.length; i++) if (this.data.st[LIST[i][0]]) n++; return n; };
  SV.total = LIST.length;

  /* 結果を手に入れる（sx, sy はでた場所の画面の位置） */
  SV.earn = function (id, sx, sy) {
    var d = this.data, first = !d.st[id];
    d.st[id] = (d.st[id] | 0) + 1;
    d.log.push([id, d.day]); if (d.log.length > 30) d.log.shift();
    this.write();
    this.fly.push({ id: id, x: sx, y: sy, t: 0, big: first, delay: this.fly.length * 0.5 });
    return first;
  };

  /* ---------- 絵 ---------- */
  function heli(x, c, y, s, col, tilt) {
    x.save(); x.translate(c, y); x.rotate(tilt || 0); x.scale(s, s);
    x.fillStyle = col;
    x.beginPath(); x.ellipse(0, 0, 0.42, 0.24, 0, 0, TAU); x.fill();
    x.fillRect(-0.95, -0.07, 0.6, 0.1);
    x.beginPath(); x.moveTo(-0.95, -0.05); x.lineTo(-1.05, -0.28); x.lineTo(-0.88, -0.05); x.fill();
    x.fillStyle = '#bfe2ff'; x.beginPath(); x.ellipse(0.2, -0.05, 0.17, 0.12, 0, 0, TAU); x.fill();
    x.strokeStyle = '#444'; x.lineWidth = 0.06; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-0.75, -0.38); x.lineTo(0.75, -0.38); x.moveTo(0, -0.24); x.lineTo(0, -0.38);
    x.moveTo(-0.32, 0.36); x.lineTo(0.42, 0.36); x.moveTo(-0.18, 0.22); x.lineTo(-0.2, 0.36); x.moveTo(0.22, 0.22); x.lineTo(0.24, 0.36); x.stroke();
    x.restore();
  }
  function crate(x, c, y, s) {
    x.fillStyle = '#b8823e'; x.fillRect(c - s, y - s * 0.6, s * 2, s * 1.2);
    x.strokeStyle = '#7a5226'; x.lineWidth = s * 0.12; x.strokeRect(c - s, y - s * 0.6, s * 2, s * 1.2);
    x.beginPath(); x.moveTo(c - s, y); x.lineTo(c + s, y); x.stroke();
  }
  function apple(x, c, y, r, shine) {
    x.fillStyle = '#d8323a'; x.beginPath(); x.arc(c, y, r, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,255,255,' + (shine ? 0.85 : 0.4) + ')'; x.beginPath(); x.ellipse(c - r * 0.35, y - r * 0.35, r * 0.3, r * 0.2, -0.6, 0, TAU); x.fill();
    x.fillStyle = '#5aa040'; x.beginPath(); x.ellipse(c + r * 0.4, y - r * 1.05, r * 0.35, r * 0.15, -0.4, 0, TAU); x.fill();
  }
  function star(x, c, y, r, col) {
    x.fillStyle = col || '#ffd23f';
    x.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; x.lineTo(c + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    x.closePath(); x.fill();
  }
  function bow(x, c, y, r, w) {
    var cols = ['#e8463c', '#ff9f3a', '#ffe14d', '#5cc46a', '#4d8ff0', '#9a6cf0'];
    x.lineWidth = w;
    for (var i = 0; i < cols.length; i++) { x.strokeStyle = cols[i]; x.beginPath(); x.arc(c, y, r - i * w, Math.PI, TAU); x.stroke(); }
  }
  var DRAW = {
    lift: function (x) { heli(x, 0, -0.08, 0.55, '#d8323a'); x.strokeStyle = '#9fd0ff'; x.lineWidth = 0.06; x.beginPath(); x.moveTo(-0.3, 0.42); x.lineTo(-0.3, 0.62); x.moveTo(0, 0.42); x.lineTo(0, 0.66); x.moveTo(0.3, 0.42); x.lineTo(0.3, 0.62); x.stroke(); },
    stall: function (x) { heli(x, -0.05, 0.12, 0.5, '#5b8def', -0.12); x.fillStyle = '#b9bcc4'; x.beginPath(); x.arc(0.42, -0.32, 0.16, 0, TAU); x.arc(0.58, -0.45, 0.12, 0, TAU); x.arc(0.3, -0.48, 0.1, 0, TAU); x.fill(); },
    deliver: function (x) { crate(x, 0, 0.2, 0.42); apple(x, -0.2, -0.12, 0.13); apple(x, 0.08, -0.16, 0.13); apple(x, 0.3, -0.1, 0.12); },
    shiny: function (x) { apple(x, 0, 0.05, 0.38, true); star(x, -0.42, -0.38, 0.14, '#fff6b0'); star(x, 0.45, -0.25, 0.1, '#fff6b0'); star(x, 0.35, 0.42, 0.09, '#fff6b0'); },
    land: function (x) { x.fillStyle = '#cfd3d6'; x.fillRect(-0.62, -0.1, 1.24, 0.5); x.strokeStyle = '#f2c230'; x.lineWidth = 0.07; x.beginPath(); x.ellipse(0, 0.15, 0.46, 0.18, 0, 0, TAU); x.stroke(); x.fillStyle = '#fff'; x.fillRect(-0.2, 0.06, 0.06, 0.2); x.fillRect(0.14, 0.06, 0.06, 0.2); x.fillRect(-0.2, 0.13, 0.4, 0.05); star(x, 0, -0.38, 0.2); },
    brace: function (x) { heli(x, 0.1, 0.05, 0.5, '#f2b632'); x.strokeStyle = '#8ec8ff'; x.lineWidth = 0.07; x.lineCap = 'round'; x.beginPath(); x.moveTo(-0.7, -0.3); x.quadraticCurveTo(-0.4, -0.45, -0.25, -0.3); x.moveTo(-0.75, 0.05); x.lineTo(-0.38, 0.05); x.moveTo(-0.7, 0.35); x.quadraticCurveTo(-0.45, 0.45, -0.3, 0.3); x.stroke(); star(x, 0.5, -0.45, 0.13); },
    rainbow: function (x) { bow(x, 0, 0.32, 0.62, 0.09); x.fillStyle = '#7cc062'; x.beginPath(); x.ellipse(0, 0.42, 0.55, 0.2, 0, Math.PI, TAU); x.fill(); },
    flowers: function (x) { x.fillStyle = '#6cb04e'; x.beginPath(); x.ellipse(0, 0.4, 0.65, 0.55, 0, Math.PI, TAU); x.fill(); var c = ['#fff', '#ffe066', '#ff9ec7', '#c9a7ff', '#fff', '#ffe066']; for (var i = 0; i < 6; i++) { x.fillStyle = c[i]; x.beginPath(); x.arc(-0.4 + i * 0.16, 0.2 - Math.sin(i * 0.6 + 0.3) * 0.32, 0.07, 0, TAU); x.fill(); } },
    sunflower: function (x) { x.strokeStyle = '#4e9a3a'; x.lineWidth = 0.08; x.beginPath(); x.moveTo(0, 0.7); x.lineTo(0, -0.05); x.stroke(); x.fillStyle = '#ffce28'; for (var i = 0; i < 10; i++) { var a = i / 10 * TAU; x.beginPath(); x.ellipse(Math.cos(a) * 0.3, -0.18 + Math.sin(a) * 0.3, 0.14, 0.07, a, 0, TAU); x.fill(); } x.fillStyle = '#7a4a20'; x.beginPath(); x.arc(0, -0.18, 0.19, 0, TAU); x.fill(); },
    fish: function (x) { x.strokeStyle = '#5fb8ee'; x.lineWidth = 0.07; x.beginPath(); x.ellipse(-0.42, 0.45, 0.22, 0.07, 0, 0, TAU); x.ellipse(0.42, 0.45, 0.22, 0.07, 0, 0, TAU); x.stroke(); x.save(); x.rotate(-0.5); x.fillStyle = '#f7902e'; x.beginPath(); x.ellipse(0, -0.05, 0.36, 0.15, 0, 0, TAU); x.fill(); x.beginPath(); x.moveTo(-0.3, -0.05); x.lineTo(-0.55, -0.22); x.lineTo(-0.55, 0.12); x.fill(); x.fillStyle = '#222'; x.beginPath(); x.arc(0.2, -0.08, 0.04, 0, TAU); x.fill(); x.restore(); },
    dizzy: function (x) { x.strokeStyle = '#8a6cf0'; x.lineWidth = 0.07; x.beginPath(); for (var i = 0; i <= 40; i++) { var u = i / 40, a = u * TAU * 2.2; x.lineTo(Math.cos(a) * u * 0.42, 0.08 + Math.sin(a) * u * 0.3); } x.stroke(); star(x, -0.45, -0.4, 0.14); star(x, 0.48, -0.3, 0.12); star(x, 0.1, -0.52, 0.1); },
    drop: function (x) { x.fillStyle = '#e8453c'; x.beginPath(); x.ellipse(0, -0.25, 0.48, 0.32, 0, Math.PI, TAU); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-0.16, -0.25); x.lineTo(-0.1, -0.56); x.lineTo(0.1, -0.56); x.lineTo(0.16, -0.25); x.fill(); x.strokeStyle = '#666'; x.lineWidth = 0.035; x.beginPath(); x.moveTo(-0.48, -0.25); x.lineTo(-0.15, 0.2); x.moveTo(0.48, -0.25); x.lineTo(0.15, 0.2); x.stroke(); crate(x, 0, 0.38, 0.22); },
    bump: function (x) { heli(x, 0, 0.1, 0.5, '#5b8def', 0.2); x.fillStyle = '#c4c7cf'; x.beginPath(); x.arc(-0.45, 0.35, 0.13, 0, TAU); x.arc(-0.3, 0.42, 0.1, 0, TAU); x.fill(); x.strokeStyle = '#999'; x.lineWidth = 0.05; x.beginPath(); x.moveTo(-0.62, 0.52); x.lineTo(0.62, 0.52); x.stroke(); },
    wind: function (x) { x.strokeStyle = '#7fbff0'; x.lineWidth = 0.08; x.lineCap = 'round'; x.beginPath(); x.moveTo(-0.6, -0.2); x.lineTo(0.2, -0.2); x.arc(0.2, -0.36, 0.16, Math.PI / 2, -Math.PI / 2 * 1.4, true); x.moveTo(-0.6, 0.1); x.lineTo(0.38, 0.1); x.arc(0.38, 0.28, 0.18, -Math.PI / 2, Math.PI * 0.9); x.stroke(); heli(x, 0.38, -0.5, 0.25, '#f2b632', 0.5); },
    flood: function (x) { x.fillStyle = '#7fc4f4'; x.beginPath(); x.ellipse(0, 0.4, 0.6, 0.16, 0, 0, TAU); x.fill(); for (var i = 0; i < 3; i++) { var cx = -0.3 + i * 0.3, cy = -0.25 + (i % 2) * 0.15; x.beginPath(); x.moveTo(cx, cy - 0.22); x.quadraticCurveTo(cx + 0.14, cy, cx, cy + 0.1); x.quadraticCurveTo(cx - 0.14, cy, cx, cy - 0.22); x.fill(); } },
    sunset: function (x) { x.fillStyle = '#ffb36b'; x.fillRect(-0.7, -0.7, 1.4, 1.0); x.fillStyle = '#ff7a3d'; x.beginPath(); x.arc(0, 0.3, 0.3, Math.PI, TAU); x.fill(); x.fillStyle = '#6f8a5a'; x.fillRect(-0.7, 0.3, 1.4, 0.4); heli(x, 0.35, -0.3, 0.2, '#333'); },
    sleep: function (x) { x.fillStyle = '#2d3a6e'; x.fillRect(-0.7, -0.7, 1.4, 1.4); x.fillStyle = '#ffe9a0'; x.beginPath(); x.arc(-0.3, -0.3, 0.2, 0, TAU); x.fill(); x.fillStyle = '#2d3a6e'; x.beginPath(); x.arc(-0.22, -0.36, 0.17, 0, TAU); x.fill(); star(x, 0.35, -0.4, 0.08, '#fff'); star(x, 0.1, -0.15, 0.05, '#fff'); x.fillStyle = '#888c94'; x.fillRect(-0.55, 0.42, 1.1, 0.14); heli(x, 0.05, 0.22, 0.4, '#d8323a'); },
    camp: function (x) { x.fillStyle = '#25433a'; x.fillRect(-0.7, -0.7, 1.4, 1.4); x.fillStyle = '#3f6b3a'; x.fillRect(-0.7, 0.3, 1.4, 0.4); heli(x, 0, 0.15, 0.42, '#f2b632'); var p = [[-0.45, -0.35], [0.4, -0.45], [0.5, 0.05], [-0.15, -0.5]]; for (var i = 0; i < p.length; i++) { var gr = x.createRadialGradient(p[i][0], p[i][1], 0, p[i][0], p[i][1], 0.14); gr.addColorStop(0, 'rgba(230,255,140,1)'); gr.addColorStop(1, 'rgba(230,255,140,0)'); x.fillStyle = gr; x.beginPath(); x.arc(p[i][0], p[i][1], 0.14, 0, TAU); x.fill(); } }
  };
  function icon(id) {
    if (SV.icons[id]) return SV.icons[id];
    var n = 96, c = U.canvas(n, n), x = c.getContext('2d'), r = n / 2, kind = 'good';
    for (var i = 0; i < LIST.length; i++) if (LIST[i][0] === id) kind = LIST[i][1];
    x.translate(r, r);
    x.fillStyle = '#fffdf6'; x.beginPath(); x.arc(0, 0, r - 4, 0, TAU); x.fill();
    x.save(); x.beginPath(); x.arc(0, 0, r - 9, 0, TAU); x.clip();
    x.scale(r - 12, r - 12);
    if (DRAW[id]) DRAW[id](x);
    x.restore();
    x.strokeStyle = RING[kind]; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, r - 5, 0, TAU); x.stroke();
    SV.icons[id] = c;
    return c;
  }
  SV.icon = icon;

  /* ---------- 画面の左上の棚 ---------- */
  function slotSize() { return U.clamp(Math.min(V.W, V.H) * 0.042, 22, 38); }
  SV.slotPos = function (i, out) {
    var s = slotSize(), per = 9, col = i % per, row = (i / per) | 0;
    out.x = 12 + s * 0.5 + col * (s + 4); out.y = 12 + s * 0.5 + row * (s + 4); out.s = s;
    return out;
  };
  SV.shelfBox = function () { var s = slotSize(); return { x0: 4, y0: 4, x1: 20 + 9 * (s + 4), y1: 20 + 2 * (s + 4) }; };
  var SP = {};
  SV.update = function (dt) {
    for (var i = this.fly.length - 1; i >= 0; i--) {
      var f = this.fly[i];
      if (f.delay > 0) { f.delay -= dt; continue; }
      f.t += dt;
      if (f.t > (f.big ? 2.4 : 1.2)) this.fly.splice(i, 1);
    }
  };
  SV.draw = function (ctx, dim) {
    var i, s, d = this.data, t = HL.time;
    var flying = {};
    for (i = 0; i < this.fly.length; i++) flying[this.fly[i].id] = true;
    ctx.save();
    /* うすい台 */
    var B = this.shelfBox();
    ctx.globalAlpha = 0.5 * dim;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, B.x0, B.y0, B.x1 - B.x0, B.y1 - B.y0, 12); ctx.fill();
    for (i = 0; i < LIST.length; i++) {
      var id = LIST[i][0], n = d.st[id] | 0;
      this.slotPos(i, SP); s = SP.s;
      if (!n || flying[id] && n === 1) {
        ctx.globalAlpha = 0.55 * dim;
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(SP.x, SP.y, s * 0.44, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        continue;
      }
      ctx.globalAlpha = dim;
      ctx.drawImage(icon(id), SP.x - s / 2, SP.y - s / 2, s, s);
      if (n >= 3) {
        ctx.strokeStyle = 'rgba(255,215,80,' + (0.7 + 0.3 * Math.sin(t * 2 + i)).toFixed(3) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(SP.x, SP.y, s * 0.55, 0, TAU); ctx.stroke();
      }
    }
    /* もらったところ */
    for (i = 0; i < this.fly.length; i++) {
      var f = this.fly[i]; if (f.delay > 0) continue;
      var ix = 0; for (var k = 0; k < LIST.length; k++) if (LIST[k][0] === f.id) ix = k;
      this.slotPos(ix, SP);
      var big = f.big, T1 = big ? 1.3 : 0.4, T2 = big ? 2.4 : 1.2, x, y, sz, a = 1;
      var bs = Math.min(V.W, V.H) * (big ? 0.2 : 0.11);
      if (f.t < T1) {
        var u = U.smooth(0, 0.45, f.t), cx = U.clamp(f.x, bs, V.W - bs), cy = U.clamp(f.y, bs, V.H - bs);
        x = cx; y = cy - 20 * u; sz = bs * (0.3 + 0.7 * u + 0.08 * Math.sin(f.t * 9) * (1 - U.smooth(0.4, 1, f.t)));
        if (big) {
          /* 光の輪 */
          ctx.globalAlpha = (1 - U.smooth(0, 1.2, f.t)) * 0.8;
          ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 6 * (1 - U.smooth(0, 1.2, f.t)) + 1;
          ctx.beginPath(); ctx.arc(x, y, sz * (0.6 + f.t * 0.9), 0, TAU); ctx.stroke();
          for (var r = 0; r < 8; r++) {
            var ang = r / 8 * TAU + f.t, rd = sz * (0.7 + f.t * 0.7);
            HL.fx.star(ctx, x + Math.cos(ang) * rd, y + Math.sin(ang) * rd, 7, 1 - U.smooth(0.6, 1.3, f.t), r % 2);
          }
        }
        f.cx = x; f.cy = y;
      } else {
        var v = U.easeInOut((f.t - T1) / (T2 - T1));
        x = U.lerp(f.cx, SP.x, v); y = U.lerp(f.cy, SP.y, v) - Math.sin(v * Math.PI) * 40;
        sz = U.lerp(bs, SP.s, v);
      }
      ctx.globalAlpha = a;
      ctx.drawImage(icon(f.id), x - sz / 2, y - sz / 2, sz, sz);
    }
    ctx.restore();
  };
  function rr(x, a, b, w, h, r) {
    x.beginPath(); x.moveTo(a + r, b); x.lineTo(a + w - r, b); x.quadraticCurveTo(a + w, b, a + w, b + r);
    x.lineTo(a + w, b + h - r); x.quadraticCurveTo(a + w, b + h, a + w - r, b + h); x.lineTo(a + r, b + h);
    x.quadraticCurveTo(a, b + h, a, b + h - r); x.lineTo(a, b + r); x.quadraticCurveTo(a, b, a + r, b); x.closePath();
  }
})(window);
