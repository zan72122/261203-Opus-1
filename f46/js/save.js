/* 大型フェリーの出港 — 保存（見つけた結果のスタンプ・乗れなかった車）と、左上のスタンプの列（文字なし） */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U;
  var KEY = 'f46_ferry_v2';
  /* 結果の種類（14） */
  var IDS = ['great', 'normal', 'meh', 'pull', 'tilt', 'bump', 'sputter', 'chorus', 'song', 'empty', 'slide', 'ballast', 'night', 'swing'];
  var COL = {
    great: [244, 186, 40], normal: [60, 130, 210], meh: [130, 150, 120], pull: [196, 150, 96], tilt: [240, 130, 50],
    bump: [220, 70, 70], sputter: [110, 110, 118], chorus: [150, 100, 210], song: [236, 110, 170], empty: [60, 190, 200],
    slide: [150, 110, 80], ballast: [70, 160, 240], night: [60, 64, 140], swing: [50, 160, 140]
  };
  var SV = FE.save = { IDS: IDS, data: { found: {}, rounds: 0, left: [] }, pop: {}, flash: 0 };
  SV.load = function () {
    try {
      var s = g.localStorage && g.localStorage.getItem(KEY);
      if (s) { var d = JSON.parse(s); if (d && d.found) { SV.data.found = d.found; SV.data.rounds = d.rounds | 0; SV.data.left = Array.isArray(d.left) ? d.left.slice(0, 8) : []; } }
    } catch (e) {}
  };
  SV.store = function () { try { if (g.localStorage) g.localStorage.setItem(KEY, JSON.stringify(SV.data)); } catch (e) {} };
  SV.mark = function (id) {
    var f = SV.data.found, isNew = !f[id];
    f[id] = (f[id] || 0) + 1;
    if (isNew) { SV.pop[id] = 1.6; FE.audio.play('stamp'); }
    else SV.pop[id] = Math.max(SV.pop[id] || 0, 0.5);
    SV.store();
    return isNew;
  };
  SV.setLeft = function (left) { SV.data.left = (left || []).slice(0, 8); SV.store(); };
  SV.leftover = function () { return SV.data.left || []; };
  SV.roundDone = function (left) { SV.data.rounds++; SV.data.left = (left || []).slice(0, 8); SV.store(); };
  SV.count = function () { var n = 0; for (var i = 0; i < IDS.length; i++) if (SV.data.found[IDS[i]]) n++; return n; };
  SV.reset = function () { SV.data = { found: {}, rounds: 0, left: [] }; SV.store(); };

  /* ---------- スタンプの絵 ---------- */
  function glyph(ctx, id, r) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.18; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var i, k = r * 0.62;
    switch (id) {
      case 'great':
        ctx.beginPath();
        for (i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? k * 0.45 : k; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill(); break;
      case 'normal': case 'empty':
        ctx.beginPath(); ctx.moveTo(-k, 0); ctx.lineTo(k, 0); ctx.lineTo(k * 0.7, k * 0.45); ctx.lineTo(-k * 0.8, k * 0.45); ctx.closePath(); ctx.fill();
        ctx.fillRect(-k * 0.5, -k * 0.4, k * 0.9, k * 0.4); ctx.fillRect(-k * 0.2, -k * 0.75, k * 0.3, k * 0.35);
        if (id === 'empty') { ctx.beginPath(); ctx.arc(0, -k * 0.95, k * 0.35, Math.PI, 0); ctx.stroke(); }
        break;
      case 'meh':
        ctx.beginPath(); for (i = 0; i <= 12; i++) { var x = -k + i * k / 6; ctx.lineTo(x, Math.sin(i * 1.3) * k * 0.3); } ctx.stroke(); break;
      case 'pull':
        ctx.beginPath(); ctx.arc(-k * 0.3, 0, k * 0.45, 0, U.TAU); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(k * 0.15, 0); ctx.lineTo(k, 0); ctx.stroke(); break;
      case 'tilt':
        ctx.save(); ctx.rotate(-0.4);
        ctx.beginPath(); ctx.moveTo(-k, 0); ctx.lineTo(k, 0); ctx.lineTo(k * 0.7, k * 0.45); ctx.lineTo(-k * 0.8, k * 0.45); ctx.closePath(); ctx.fill();
        ctx.fillRect(-k * 0.5, -k * 0.4, k * 0.9, k * 0.4); ctx.restore(); break;
      case 'bump':
        ctx.fillRect(-k, -k * 0.1, k * 0.85, k * 0.55); ctx.fillRect(k * 0.15, -k * 0.1, k * 0.85, k * 0.55);
        ctx.beginPath(); ctx.moveTo(0, -k * 0.35); ctx.lineTo(0, -k * 0.85); ctx.moveTo(-k * 0.35, -k * 0.3); ctx.lineTo(-k * 0.6, -k * 0.7); ctx.moveTo(k * 0.35, -k * 0.3); ctx.lineTo(k * 0.6, -k * 0.7); ctx.stroke(); break;
      case 'sputter':
        ctx.fillRect(-k * 0.3, k * 0.1, k * 0.6, k * 0.8);
        ctx.beginPath(); ctx.ellipse(0, -k * 0.45, k * 0.6, k * 0.28, 0, 0, U.TAU); ctx.stroke(); break;
      case 'chorus':
        for (i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(-k * 0.6, 0, k * 0.4 * i, -0.7, 0.7); ctx.stroke(); } break;
      case 'song':
        ctx.beginPath(); ctx.ellipse(-k * 0.25, k * 0.5, k * 0.32, k * 0.24, -0.4, 0, U.TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(k * 0.05, k * 0.45); ctx.lineTo(k * 0.05, -k * 0.8); ctx.lineTo(k * 0.6, -k * 0.5); ctx.stroke(); break;
      case 'slide':
        ctx.beginPath(); ctx.moveTo(-k, k * 0.7); ctx.lineTo(k, k * 0.7); ctx.lineTo(k, -k * 0.4); ctx.closePath(); ctx.stroke();
        ctx.save(); ctx.translate(-k * 0.1, k * 0.05); ctx.rotate(-0.5); ctx.fillRect(-k * 0.3, -k * 0.3, k * 0.6, k * 0.35); ctx.restore(); break;
      case 'ballast':
        ctx.beginPath(); ctx.moveTo(0, -k); ctx.quadraticCurveTo(k * 0.75, 0, k * 0.5, k * 0.45); ctx.arc(0, k * 0.35, k * 0.5, 0.2, Math.PI - 0.2); ctx.quadraticCurveTo(-k * 0.75, 0, 0, -k); ctx.fill(); break;
      case 'night':
        ctx.beginPath(); ctx.arc(0, 0, k * 0.8, 0, U.TAU); ctx.fill();
        ctx.fillStyle = U.rgb(COL.night); ctx.beginPath(); ctx.arc(k * 0.35, -k * 0.2, k * 0.65, 0, U.TAU); ctx.fill(); break;
      case 'swing':
        ctx.beginPath(); ctx.arc(0, k * 0.3, k * 0.8, Math.PI * 1.1, Math.PI * 1.85); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(k * 0.55, -k * 0.55); ctx.lineTo(k * 0.75, -k * 0.05); ctx.lineTo(k * 0.2, -k * 0.2); ctx.closePath(); ctx.fill(); break;
    }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }
  SV.draw = function (ctx, dt) {
    var R = 11, gap = 29, x0 = 20, y0 = 20, f = SV.data.found;
    for (var i = 0; i < IDS.length; i++) {
      var id = IDS[i], x = x0 + i * gap, y = y0, p = SV.pop[id] || 0;
      if (p > 0) SV.pop[id] = Math.max(0, p - dt);
      ctx.save(); ctx.translate(x, y);
      if (!f[id]) {
        ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, R * 0.7, 0, U.TAU); ctx.stroke();
        ctx.restore(); continue;
      }
      var sc = 1 + (p > 1 ? (1.6 - p) * 2.2 : p * 0.6);
      ctx.scale(sc, sc);
      if (p > 0.2) { ctx.fillStyle = 'rgba(255,255,220,' + (Math.min(1, p) * 0.5).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(0, 0, R * 1.6, 0, U.TAU); ctx.fill(); }
      ctx.fillStyle = U.rgb(COL[id]); ctx.globalAlpha = 0.92;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, U.TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
      glyph(ctx, id, R);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
  SV.load();
})(window);
