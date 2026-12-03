/* 風車 — 入力の振り分け（どこを、何回、どんな速さ・長さで、どの順番で）
   ・操作箱のレバー → 羽根の角度（とじる／ふつう／全開）
   ・落ちたふた → ぴょんと戻す
   ・近い風車の足もとの赤いボタン → 非常停止（止まっているときは修理のトントン）
   ・塔の足もと → コンコン（止まっているときは修理のトントン）
   ・ローター（羽根のまわり）→ 時計回りになでる＝手で回す／反時計回り＝逆回し／長押し＝止める→放すと「ぶるん」／ちょん＝少しおす
     ブレーキ中で煙が出ているときは、なでると冷める
   ・雲 → つかんで動かす（風車にのせる）／トントン3回で雨雲
   ・それ以外（空・丘）→ なぞって風（もとの遊び） */
(function (g) {
  'use strict';
  var WF = g.WF, U = WF.U, cam = WF.cam, TB = WF.turbines, W = WF.wind, G = WF.game, CL = WF.clouds, A = WF.audio, PN = WF.panel, FX = WF.fx;
  var PL = WF.play = { ptrs: {} };
  var tmpH = {}, tmpB = {}, tmpC = {};

  function now() { return g.performance.now() / 1000; }

  /* ---------- どこをさわったか ---------- */
  PL.pick = function (x, y) {
    if (PN.hit(x, y)) return { kind: 'lever' };
    var i, k, t, list;
    /* 落ちたふた（大きめにさわれる） */
    for (i = 0; i < TB.list.length; i++) {
      t = TB.list[i];
      if (t.capP && t.capP.rest && t.capBack < 0) {
        var q = TB.capScreen(t, tmpC);
        if (Math.hypot(x - q.x, y - q.y) < Math.max(34, 4 * cam.f / t.z)) return { kind: 'cap', t: t };
      }
    }
    /* 風車：手前の層から */
    for (k = 4; k >= 1; k--) {
      list = TB.byLayer[k] || [];
      var best = null, bd = 1e9;
      for (i = 0; i < list.length; i++) {
        t = list[i];
        var h = TB.hubScreen(t, tmpH), s = cam.f / t.z, Rpx = TB.R * s, b = TB.baseScreen(t, tmpB);
        if (Rpx > 30) {
          var B = TB.boxScreen(t, {});
          if (x > B.bx - 16 && x < B.bx + B.bw + 12 && y > B.by - 16 && y < b.y + 14) return { kind: 'button', t: t };
          if (Math.abs(x - b.x) < Math.max(24, 7 * s) && y > h.y + Rpx * 0.95 && y < b.y + 16) return { kind: 'base', t: t };
          var dd = Math.hypot(x - h.x, y - h.y);
          if (dd < Rpx * 1.1 && dd < bd) { best = t; bd = dd; }
        } else {
          /* 遠い風車は小さいので、ローターと塔をまとめて大きめに */
          var rr = Math.max(Rpx * 1.25, 26);
          var d1 = Math.hypot(x - h.x, y - h.y);
          var d2 = (y > h.y && y < b.y + 8) ? Math.abs(x - b.x) : 1e9;
          var dm = Math.min(d1 / rr, d2 / 18);
          if (dm < 1 && dm * 100 < bd) { best = t; bd = dm * 100; }
        }
      }
      if (best) return { kind: 'rotor', t: best };
    }
    var c = CL.pick(x, y);
    if (c) return { kind: 'cloud', c: c };
    return { kind: 'wind' };
  };

  function pan(x) { return U.clamp(x / cam.W * 2 - 1, -1, 1); }
  function angAt(t, x, y) { var h = TB.hubScreen(t, tmpH); return { a: Math.atan2(-(y - h.y), x - h.x), d: Math.hypot(x - h.x, y - h.y) }; }

  /* ---------- 指をおいた ---------- */
  PL.down = function (id, x, y) {
    A.unlock();
    G.touch();
    var q = PL.pick(x, y);
    q.x0 = x; q.y0 = y; q.x = x; q.y = y; q.t0 = now(); q.moved = 0; q.held = false; q.pushed = 0;
    if (q.kind === 'wind') q.tr = W.down(x, y);
    else if (q.kind === 'lever') PN.grab(x, y);
    else if (q.kind === 'rotor') { var r = angAt(q.t, x, y); q.a = r.a; PL.lastRotor = G.t; }
    else if (q.kind === 'cloud') { q.c.held = true; }
    q.tm = now();
    PL.ptrs[id] = q;
    return q;
  };

  /* ---------- 動かした ---------- */
  PL.move = function (id, x, y) {
    var q = PL.ptrs[id];
    if (!q) return;
    var n = now(), dt = Math.max(0.008, n - q.tm), dx = x - q.x, dy = y - q.y, len = Math.hypot(dx, dy);
    q.tm = n;
    if (len < 0.5) return;
    q.moved += len; q.x = x; q.y = y;
    switch (q.kind) {
      case 'wind': {
        var v = W.move(q.tr, x, y, dt);
        if (v > 0) { G.touch(); if (v > 300) A.whoosh(U.sat(v / 2500), pan(x)); }
        break;
      }
      case 'lever': PN.drag(x, y); break;
      case 'rotor': {
        var t = q.t, r = angAt(t, x, y), Rpx = TB.R * cam.f / t.z;
        var da = U.wrapA(r.a - q.a); q.a = r.a;
        if (q.held) {
          /* 長押しのまま大きく動かしたら、放したのと同じ */
          if (q.moved > 40) { TB.hold(t, false); q.held = false; }
          else break;
        }
        if (t.mode !== 'ok' && t.hot > 0) { TB.cool(t, len * 0.014); break; }
        if (r.d < Rpx * 0.12) break;          /* まん中すぎると向きが分からない */
        var res = TB.push(t, -da);
        q.pushed += Math.abs(da);
        if (res === 'locked') { if (q.moved > 30 && !q.lockSnd) { q.lockSnd = true; A.thud(pan(x)); } }
        else if (q.pushed > 0.9) { q.pushed = 0; A.thud(pan(x)); }
        /* 羽根をなでた風も、少しだけ */
        if (len > 6) W.push(x, y, dx * 0.2, dy * 0.2, len * 0.15, len / dt * 0.3);
        break;
      }
      case 'cloud': {
        CL.drag(q.c, dx, dy);
        if (len > 4) W.push(x, y, dx * 0.5, dy * 0.5, len * 0.4, len / dt * 0.5);
        break;
      }
      case 'base': case 'button':
        /* 足もとからなぞりだしたら、ふつうの風に */
        if (q.moved > 26) { q.kind = 'wind'; q.tr = W.down(x, y); }
        break;
    }
  };

  /* ---------- 指をはなした ---------- */
  PL.up = function (id) {
    var q = PL.ptrs[id];
    if (!q) return;
    delete PL.ptrs[id];
    var dur = now() - q.t0, tap = q.moved < 14 && dur < 0.42, t = q.t;
    switch (q.kind) {
      case 'wind': W.up(q.tr); break;
      case 'lever': PN.release(); break;
      case 'cap': TB.capReturn(t); FX.ring(q.x, q.y, 255, 250, 220, 36); break;
      case 'button':
        if (t.mode === 'ok') { TB.estop(t); FX.ring(q.x, q.y, 255, 120, 100, 30); }
        else { TB.repairTap(t, true); FX.ring(q.x, q.y, 255, 230, 160, 30); }
        break;
      case 'base':
        if (t.mode === 'ok') { A.tonk(0, pan(q.x)); FX.ring(q.x, q.y, 255, 255, 255, 26); }
        else { TB.repairTap(t); FX.ring(q.x, q.y, 255, 230, 160, 30); }
        break;
      case 'rotor':
        if (q.held) { TB.hold(t, false); break; }
        if (tap) {
          if (t.mode !== 'ok') TB.repairTap(t);
          else TB.nudge(t);
          FX.ring(q.x, q.y, 255, 255, 255, Math.max(24, TB.R * cam.f / t.z * 0.5));
        }
        break;
      case 'cloud': {
        var c = q.c;
        c.held = false;
        if (tap) {
          /* トントン：3回で雨雲 */
          c.taps = (c.taps || 0) + 1;
          c.dark = Math.min(1, c.taps / 3);
          A.puffTap(pan(q.x));
          FX.ring(q.x, q.y, 220, 226, 240, 40);
          if (c.dark >= 1 && !c.rainRec) { c.rainRec = true; WF.rec.hit('raincloud', q.x, q.y); G.onRaincloud(); }
        } else dropCloud(c);
        break;
      }
    }
  };

  /* 雲を風車の上で放した */
  function dropCloud(c) {
    var r = CL.rect(c);
    if (!r) return;
    var best = null, bs = 0;
    for (var i = 0; i < TB.list.length; i++) {
      var t = TB.list[i], h = TB.hubScreen(t, tmpH), Rpx = TB.R * cam.f / t.z;
      var d = Math.hypot(h.x - r.cx, h.y - r.cy);
      if (d < Rpx * 0.9 + Math.min(r.w, r.h) * 0.32 && Rpx > bs) { best = t; bs = Rpx; }
    }
    if (!best) return;
    var hh = TB.hubScreen(best, {}), res = TB.cloudOn(best);
    if (res === 'cotton') { c.hide = 22; FX.cotton(best, hh); A.fluff(pan(hh.x)); TB.hitRec('cotton', best); }
    else if (res === 'hat') { c.hide = 22; FX.ring(hh.x, hh.y, 255, 255, 255, 50); A.fluff(pan(hh.x)); }
    else if (res === 'blow') { c.vx = -W.dir * 1400; c.alt = Math.min(2600, c.alt + 300); FX.ring(hh.x, hh.y, 255, 255, 255, 60); A.fluff(pan(hh.x)); }
  }

  /* 長押しの判定（毎フレーム） */
  PL.update = function () {
    var n = now();
    for (var id in PL.ptrs) {
      var q = PL.ptrs[id];
      if (q.kind === 'rotor' && !q.held && q.moved < 14 && n - q.t0 > 0.4 && q.t.mode === 'ok') {
        q.held = true; TB.hold(q.t, true);
        FX.ring(q.x, q.y, 255, 255, 255, 30);
      }
    }
  };
  /* ローターの合図：しばらくローターにさわっていないと、光の点が羽根のまわりを時計回りに一周する */
  PL.lastRotor = 0;
  function rotorHint(ctx, t) {
    if (!G.touched || G.phase === 'gale' || G.S > 0.9 || G.fade > 0) return;
    var idle = G.t - Math.max(PL.lastRotor, G.lastTouch > G.t - 3 ? G.t - 15 : 0);
    if (G.t < 18 || idle < 18) return;
    var per = 11, u = (G.t % per) / 2.6;
    if (u > 1) return;
    var T = (TB.byLayer[4] || [])[0];
    if (!T || T.mode !== 'ok') return;
    var h = TB.hubScreen(T, tmpH), R = TB.R * cam.f / T.z * 0.72, a0 = 2.2;
    var fade = Math.sin(Math.PI * u);
    ctx.lineCap = 'round';
    for (var i = 0; i < 14; i++) {
      var k = u - i * 0.018;
      if (k < 0) break;
      var a = a0 - k * U.TAU;
      var x = h.x + Math.cos(a) * R, y = h.y - Math.sin(a) * R, w = 1 - i / 14;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.55 * fade * w).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(x, y, 3 + 6 * w, 0, U.TAU); ctx.fill();
    }
  }
  /* 長押し中の指の光 */
  PL.draw = function (ctx, t) {
    rotorHint(ctx, t);
    for (var id in PL.ptrs) {
      var q = PL.ptrs[id];
      if (!q.held) continue;
      var r = 22 + 4 * Math.sin(t * 8);
      var gr = ctx.createRadialGradient(q.x, q.y, 4, q.x, q.y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr; ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
    }
  };

  /* ---------- つなぐ ---------- */
  PL.attach = function (canvas) {
    function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var p = pos(e);
      PL.down(e.pointerId, p.x, p.y);
      try { canvas.setPointerCapture(e.pointerId); } catch (er) { }
    }, { passive: false });
    canvas.addEventListener('pointermove', function (e) {
      if (!PL.ptrs[e.pointerId]) return;
      e.preventDefault();
      var p = pos(e);
      PL.move(e.pointerId, p.x, p.y);
    }, { passive: false });
    function up(e) { PL.up(e.pointerId); A.unlock(); }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  };
})(window);
