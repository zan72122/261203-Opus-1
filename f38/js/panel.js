/* 風車 — 右下の操作箱「ちから レバー」と、電気でともる電球のガーランド（文字なし。色とランプで分かる）
   レバー：左（青）とじる＝羽根を細くして、ゆっくり・安全 / まん中（緑）ふつう / 右（だいだい）全開＝たくさん回すが、強すぎる風ではブレーキ */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam;
  var PN = WF.panel = { lever: 0.5, held: false, used: false, flash: [] };
  var A0 = -55, A1 = 55, NB = 14;
  var glow = null;

  function L() {
    var sc = U.clamp(Math.min(cam.W, cam.H) / 834, 0.8, 1.3);
    var px = cam.W - 100 * sc, py = cam.H - 118 * sc;
    return { sc: sc, px: px, py: py, w: 140 * sc, h: 96 * sc, pvx: px, pvy: py + 32 * sc, R: 54 * sc };
  }
  PN.layout = L;

  function knob(l, lev) {
    var a = (A0 + (A1 - A0) * lev) * Math.PI / 180;
    return { x: l.pvx + Math.sin(a) * l.R, y: l.pvy - Math.cos(a) * l.R, a: a };
  }
  PN.hit = function (x, y) {
    var l = L(), k = knob(l, PN.lever);
    if (Math.hypot(x - k.x, y - k.y) < 48 * l.sc) return true;
    return x > l.px - l.w * 0.5 - 16 && x < l.px + l.w * 0.5 + 16 && y > l.py - l.h * 0.5 - 16 && y < l.py + l.h * 0.5 + 24;
  };
  var grabX = 0, grabY = 0, moved = 0, t0 = 0;
  PN.grab = function (x, y) { PN.held = true; grabX = x; grabY = y; moved = 0; t0 = WF.game.t; PN.used = true; };
  PN.drag = function (x, y) {
    var l = L();
    moved += Math.hypot(x - grabX, y - grabY); grabX = x; grabY = y;
    if (moved < 6) return;
    var a = Math.atan2(x - l.pvx, l.pvy - y) * 180 / Math.PI;
    var lev = U.sat((U.clamp(a, A0, A1) - A0) / (A1 - A0));
    var z0 = zone(PN.lever), z1 = zone(lev);
    PN.lever = lev;
    if (z0 !== z1 && WF.audio) WF.audio.click(0.7);
  };
  function zone(v) { return v < 0.3 ? 0 : v > 0.72 ? 2 : 1; }
  PN.zone = zone;
  PN.release = function () {
    PN.held = false;
    var tap = moved < 8 && WF.game.t - t0 < 0.45;
    /* タップ：ふつう → 全開 → とじる → ふつう。なぞったら近い段に止まる */
    var dst;
    if (tap) { var z = zone(PN.lever); dst = z === 1 ? 1 : z === 2 ? 0 : 0.5; }
    else dst = PN.lever < 0.3 ? 0 : PN.lever > 0.72 ? 1 : 0.5;
    PN.target = dst;
    if (WF.audio) WF.audio.click(0.7);
  };
  PN.reset = function () { PN.lever = 0.5; PN.target = 0.5; PN.held = false; };

  PN.update = function (dt) {
    if (!PN.held && PN.target !== undefined) PN.lever = U.approach(PN.lever, PN.target, 9, dt);
    WF.game.lever = PN.lever;
    for (var i = 0; i < PN.flash.length; i++) PN.flash[i] = Math.max(0, PN.flash[i] - dt);
  };

  /* ---------- 電球のガーランド ---------- */
  function bulbs() {
    var l = L(), sc = l.sc;
    var xa = cam.W * (cam.portrait ? 0.12 : 0.42), ya = cam.H - 170 * sc;
    var xb = l.px - l.w * 0.5 + 4, yb = l.py - 8 * sc;
    var cx = (xa + xb) * 0.5, cy = Math.max(ya, yb) + 58 * sc;
    var out = [];
    for (var i = 0; i < NB; i++) {
      var u = 0.94 - 0.88 * i / (NB - 1);      /* 0 番目は操作箱のそば（電気はここから流れる） */
      var x = (1 - u) * (1 - u) * xa + 2 * (1 - u) * u * cx + u * u * xb, y = (1 - u) * (1 - u) * ya + 2 * (1 - u) * u * cy + u * u * yb;
      out.push({ x: x, y: y + 9 * sc });
    }
    return { pts: out, xa: xa, ya: ya, xb: xb, yb: yb, cx: cx, cy: cy, sc: sc };
  }
  PN.bulbPos = function (i) { return bulbs().pts[U.clamp(i, 0, NB - 1)]; };
  PN.NB = NB;

  function glowSprite() {
    var c = U.canvas(64, 64), x = c.getContext('2d');
    var gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return c;
  }
  var RAIN = [[1, 0.45, 0.4], [1, 0.75, 0.3], [1, 0.95, 0.45], [0.5, 0.95, 0.5], [0.45, 0.75, 1], [0.8, 0.55, 1]];

  PN.draw = function (ctx, p, t) {
    var G = WF.game, l = L(), sc = l.sc, i;
    if (!glow) glow = glowSprite();
    var night = U.sstep(0.9, 1.6, p.S);
    var lt = U.mix3(U.add3(U.scale3(p.amb, 0.5), U.scale3(p.sun, 0.6 * p.sunI)), [1, 1, 1], 0.15);
    /* ---- ガーランド ---- */
    var B = bulbs();
    ctx.strokeStyle = U.css(U.mul3([0.25, 0.22, 0.2], lt)); ctx.lineWidth = 1.6 * sc;
    /* 左の柱 */
    ctx.fillStyle = U.css(U.mul3([0.48, 0.36, 0.24], lt));
    ctx.fillRect(B.xa - 4 * sc, B.ya - 6 * sc, 8 * sc, cam.H - B.ya + 10);
    ctx.beginPath(); ctx.moveTo(B.xa, B.ya); ctx.quadraticCurveTo(B.cx, B.cy, B.xb, B.yb); ctx.stroke();
    var E = G.energy, mode = G.ending;
    var dimK = mode === 'lantern' ? 0.12 : mode === 'low' ? 0.7 : 1;
    for (i = 0; i < NB; i++) {
      var q = B.pts[i], on = U.sat(E - i) * dimK, fl = PN.flash[i] || 0;
      var col = mode === 'great' && night > 0.2 ? RAIN[(i + Math.floor(t * 2)) % RAIN.length] : [1, 0.86, 0.45];
      /* ソケット */
      ctx.fillStyle = U.css(U.mul3([0.2, 0.2, 0.22], lt));
      ctx.fillRect(q.x - 2.5 * sc, q.y - 9 * sc, 5 * sc, 5 * sc);
      if (on > 0.02 || fl > 0) {
        var ga = Math.min(1, on * (0.45 + 0.55 * night) + fl), gr = (18 + 10 * night + fl * 20) * sc;
        ctx.globalAlpha = ga * 0.8;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = U.css(col);
        /* 色つきの光：白い光の絵に色をのせる代わりに、色の円を小さく＋白い光 */
        ctx.drawImage(glow, q.x - gr, q.y - gr, gr * 2, gr * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      var off = U.mul3([0.78, 0.82, 0.86], lt);
      var c = U.mix3(off, U.mix3(col, [1, 1, 1], 0.35), Math.min(1, on + fl));
      ctx.fillStyle = U.css(c);
      ctx.beginPath(); ctx.ellipse(q.x, q.y, 5 * sc, 6.5 * sc, 0, 0, U.TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.4 * on).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(q.x - 1.6 * sc, q.y - 2 * sc, 1.4 * sc, 2 * sc, 0, 0, U.TAU); ctx.fill();
    }
    /* ---- 操作箱 ---- */
    var x0 = l.px - l.w * 0.5, y0 = l.py - l.h * 0.5, w = l.w, h = l.h;
    /* 柱 */
    ctx.fillStyle = U.css(U.mul3([0.48, 0.36, 0.24], lt));
    ctx.fillRect(l.px - 7 * sc, y0 + h - 2, 14 * sc, cam.H - y0 - h + 6);
    /* 箱 */
    var body = U.mul3([0.44, 0.55, 0.52], lt);
    ctx.fillStyle = 'rgba(10,20,20,0.25)';
    rr(ctx, x0 + 4 * sc, y0 + 5 * sc, w, h, 12 * sc); ctx.fill();
    ctx.fillStyle = U.css(body);
    rr(ctx, x0, y0, w, h, 12 * sc); ctx.fill();
    ctx.fillStyle = U.css(U.mix3(body, [1, 1, 1], 0.25));
    rr(ctx, x0 + 3 * sc, y0 + 3 * sc, w - 6 * sc, 10 * sc, 6 * sc); ctx.fill();
    /* 色の弧（青・緑・だいだい） */
    var zs = [[A0, -18, [0.36, 0.62, 0.92]], [-18, 18, [0.42, 0.78, 0.42]], [18, A1, [0.96, 0.6, 0.22]]];
    ctx.lineWidth = 11 * sc; ctx.lineCap = 'butt';
    var z = zone(PN.lever);
    for (i = 0; i < 3; i++) {
      var Z = zs[i], act = z === i;
      ctx.strokeStyle = U.css(U.mul3(U.mix3(Z[2], [0.5, 0.5, 0.5], act ? 0 : 0.45), lt));
      ctx.beginPath(); ctx.arc(l.pvx, l.pvy, l.R * 0.78, (Z[0] - 90) * Math.PI / 180, (Z[1] - 90) * Math.PI / 180); ctx.stroke();
    }
    /* 段ごとのランプ（今の段が光る）。嵐が近いのに全開なら、だいだいがはやく点滅してしらせる */
    var warn = G.frontWarn > 0.05 && z === 2;
    for (i = 0; i < 3; i++) {
      var an = ([-38, 0, 38][i] - 90) * Math.PI / 180, lx = l.pvx + Math.cos(an) * l.R * 1.08, ly = l.pvy + Math.sin(an) * l.R * 1.08;
      var lc = zs[i][2], lit = z === i ? (warn && i === 2 ? 0.4 + 0.6 * (Math.sin(t * 14) > 0 ? 1 : 0) : 1) : 0.15;
      if (lit > 0.3) {
        var gg = ctx.createRadialGradient(lx, ly, 0, lx, ly, 14 * sc);
        gg.addColorStop(0, U.css(lc, 0.6 * lit)); gg.addColorStop(1, U.css(lc, 0));
        ctx.fillStyle = gg; ctx.fillRect(lx - 14 * sc, ly - 14 * sc, 28 * sc, 28 * sc);
      }
      ctx.fillStyle = U.css(U.mix3(U.scale3(lc, 0.45), U.mix3(lc, [1, 1, 1], 0.4), lit));
      ctx.beginPath(); ctx.arc(lx, ly, 5.5 * sc, 0, U.TAU); ctx.fill();
    }
    /* 小さな羽根の絵：とじる＝細い / 全開＝太い */
    bladeGlyph(ctx, l.px - w * 0.38, y0 + h * 0.78, 7 * sc, true, lt);
    bladeGlyph(ctx, l.px + w * 0.38, y0 + h * 0.78, 7 * sc, false, lt);
    /* レバー */
    var k = knob(l, PN.lever);
    ctx.strokeStyle = U.css(U.mul3([0.82, 0.84, 0.86], lt)); ctx.lineWidth = 6 * sc; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(l.pvx, l.pvy); ctx.lineTo(k.x, k.y); ctx.stroke();
    ctx.fillStyle = U.css(U.mul3([0.3, 0.32, 0.34], lt));
    ctx.beginPath(); ctx.arc(l.pvx, l.pvy, 9 * sc, 0, U.TAU); ctx.fill();
    /* つまみ（はじめは、ときどき光ってさそう） */
    var invite = (!PN.used ? 0.5 + 0.5 * Math.sin(t * 2.2) : 0) + (warn ? 0.6 + 0.4 * Math.sin(t * 9) : 0);
    if (invite > 0.05) {
      var ig = ctx.createRadialGradient(k.x, k.y, 6 * sc, k.x, k.y, 34 * sc);
      ig.addColorStop(0, 'rgba(255,240,200,' + (0.5 * Math.min(1, invite)).toFixed(3) + ')'); ig.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = ig; ctx.fillRect(k.x - 34 * sc, k.y - 34 * sc, 68 * sc, 68 * sc);
    }
    var kg = ctx.createRadialGradient(k.x - 4 * sc, k.y - 4 * sc, 1, k.x, k.y, 14 * sc);
    kg.addColorStop(0, U.css(U.mul3([1, 0.62, 0.55], lt))); kg.addColorStop(1, U.css(U.mul3([0.82, 0.2, 0.16], lt)));
    ctx.fillStyle = kg;
    ctx.beginPath(); ctx.arc(k.x, k.y, 13 * sc, 0, U.TAU); ctx.fill();
  };
  function bladeGlyph(ctx, x, y, s, thin, lt) {
    ctx.strokeStyle = U.css(U.mul3([0.95, 0.96, 0.97], lt)); ctx.lineCap = 'round'; ctx.lineWidth = thin ? 1.4 : s * 0.55;
    for (var b = 0; b < 3; b++) {
      var a = -Math.PI / 2 + b * U.TAU / 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); ctx.stroke();
    }
  }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
})(window);
