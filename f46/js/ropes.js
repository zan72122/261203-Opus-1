/* 大型フェリーの出港 — ロープ（係留索）と岸壁の作業員
   ゆるむ → 作業員が輪を柱から持ち上げる → 海へ落ちる（しぶき）→ 船に巻き取られる */
(function (g) {
  'use strict';
  var FE = g.FE, U = FE.U, cam = FE.cam, HB = FE.harbor, SH = FE.ship;
  var RP = FE.ropes = { list: [], people: [] };

  /* 船の上の穴（a, b, y）と岸の柱（岸壁にそった位置 t） */
  var DEF = [
    { fa: [84, 5.5, 15.6], t: 104, side: 'bow' },
    { fa: [-93, 10.5, 13.9], t: -108, side: 'stern' },
    { fa: [87, 3.0, 15.8], t: 117, side: 'bow' },
    { fa: [-95, 7.0, 13.9], t: -122, side: 'stern' }
  ];
  var T_SLACK = 0.7, T_LIFT = 1.0, T_DROP = 0.75;

  RP.init = function () { RP.reset(); };
  RP.reset = function () {
    RP.list.length = 0; RP.people.length = 0;
    for (var i = 0; i < DEF.length; i++) {
      var d = DEF[i], q = HB.Q(d.t, 0.9);
      RP.list.push({ d: d, bx: q[0], bz: q[1], state: 'tight', st: 0, ex: q[0], ey: HB.QH + 0.7, ez: q[1], len: 1, haul: 0, splashed: false });
    }
    /* 作業員：柱のそば（少し後ろ） */
    var spots = [[104, 3.2, 0], [-108, 3.4, 1], [117, 3.0, 2], [-122, 3.2, 3]];
    for (i = 0; i < spots.length; i++) {
      var p = HB.Q(spots[i][0] + 2.2, spots[i][1]);
      RP.people.push({ x: p[0], z: p[1], hx: p[0], hz: p[1], rope: spots[i][2], act: 'stand', at: 0, wave: 0, ph: i * 1.3, vest: i % 2 ? [250, 200, 40] : [255, 120, 30] });
    }
    /* 見送りの人（ターミナルの前。はじめは船のかげ） */
    var r = U.rng(5);
    for (i = 0; i < 14; i++) {
      var pp = HB.Q(-30 + i * 3.1 + r() * 1.5, 4 + r() * 3);
      RP.people.push({ x: pp[0], z: pp[1], hx: pp[0], hz: pp[1], rope: -1, act: 'crowd', at: 0, wave: 0, ph: r() * 6,
        vest: [[230, 80, 80], [80, 120, 200], [240, 240, 230], [250, 200, 60], [120, 180, 120], [200, 120, 200]][(r() * 6) | 0] });
    }
  };
  RP.remaining = function () { var n = 0; for (var i = 0; i < RP.list.length; i++) if (RP.list[i].state === 'tight') n++; return n; };
  RP.allClear = function () { for (var i = 0; i < RP.list.length; i++) { var s = RP.list[i].state; if (s !== 'stowed' && !(s === 'haul' && RP.list[i].haul > 0.55)) return false; } return true; };
  /* 次のロープをはずす */
  RP.releaseNext = function () {
    for (var i = 0; i < RP.list.length; i++) {
      var R = RP.list[i];
      if (R.state === 'tight') { R.state = 'slack'; R.st = 0; return R; }
    }
    return null;
  };

  var F = {}, W = {};
  function fair(R, o) { return SH.local(R.d.fa[0], R.d.fa[1], R.d.fa[2], o); }

  RP.update = function (dt) {
    for (var i = 0; i < RP.list.length; i++) {
      var R = RP.list[i];
      R.st += dt;
      var per = RP.people[i];
      switch (R.state) {
        case 'slack':
          if (R.st > T_SLACK) { R.state = 'lift'; R.st = 0; per.act = 'lift'; per.at = 0; }
          break;
        case 'lift': {
          var k = U.smooth(0, T_LIFT, R.st);
          R.ex = R.bx; R.ez = R.bz; R.ey = HB.QH + 0.7 + k * 1.1;
          if (R.st > T_LIFT) {
            R.state = 'drop'; R.st = 0; per.act = 'throw'; per.at = 0;
            /* 岸の外へ放る */
            R.vx = -HB.SX * 2.6; R.vz = -HB.SZ * 2.6; R.vy = 1.8; R.x0 = R.bx; R.z0 = R.bz; R.y0 = R.ey;
          }
          break;
        }
        case 'drop': {
          var t = R.st;
          R.ex = R.x0 + R.vx * t; R.ez = R.z0 + R.vz * t; R.ey = R.y0 + R.vy * t - 4.9 * t * t;
          if (R.ey <= 0.05) {
            R.ey = 0.05; R.state = 'haul'; R.st = 0; R.haul = 0;
            R.hx = R.ex; R.hz = R.ez;
            FE.fx.splash(R.ex, R.ez, 1);
            FE.audio.play('splash', Math.hypot(R.ex - cam.ex, R.ez - cam.ez));
            FE.audio.play('winch');
          }
          break;
        }
        case 'haul': {
          /* 水の上をたぐり寄せられ、船の横をのぼっていく */
          R.haul = Math.min(1, R.haul + dt / 4.2);
          fair(R, F);
          var h = R.haul;
          var k1 = U.smooth(0, 0.6, h), k2 = U.smooth(0.55, 1, h);
          /* 船の水ぎわ（穴の真下） */
          var wx = F.x, wz = F.z;
          R.ex = U.lerp(R.hx, wx, k1); R.ez = U.lerp(R.hz, wz, k1); R.ey = U.lerp(0.05, F.y, k2);
          if (h > 0.6 && !R.sp2) { R.sp2 = true; FE.fx.drip(R.ex, R.ez); }
          if (h >= 1) { R.state = 'stowed'; }
          break;
        }
      }
    }
    /* 人 */
    for (var j = 0; j < RP.people.length; j++) {
      var p = RP.people[j];
      p.at += dt;
      if (p.act === 'throw' && p.at > 0.8) { p.act = 'back'; p.at = 0; }
      if (p.act === 'back') {
        p.x = U.damp(p.x, p.hx + HB.SX * 2.5, 2, dt); p.z = U.damp(p.z, p.hz + HB.SZ * 2.5, 2, dt);
        if (p.at > 1.5) { p.act = 'wave'; p.at = 0; }
      }
      if (p.act === 'crowd' && RP.waveAll) { p.act = 'wave'; p.at = p.ph; }
    }
  };

  /* ロープの形：穴 → (たるみ) → 端。水より下は水面にそわせる */
  var A = {}, B = {}, PT = {};
  function drawRope(ctx, R) {
    if (R.state === 'stowed') return;
    fair(R, F);
    var ex = R.ex, ey = R.ey, ez = R.ez;
    var dx = ex - F.x, dz = ez - F.z, L = Math.hypot(dx, ez - F.z, ey - F.y);
    var sag;
    if (R.state === 'tight') sag = L * 0.035;
    else if (R.state === 'slack') sag = L * U.lerp(0.035, 0.16, U.smooth(0, T_SLACK, R.st));
    else if (R.state === 'lift') sag = L * 0.16;
    else sag = L * 0.2;
    var n = 18, started = false, wet = [];
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var s = i / n;
      var x = F.x + dx * s, z = F.z + dz * s, y = U.lerp(F.y, ey, s) - sag * 4 * s * (1 - s);
      if (y < 0.05) { y = 0.05; wet.push(x, z); }
      cam.proj(x, y, z, PT);
      if (PT.z < 2) continue;
      if (!started) { ctx.moveTo(PT.x, PT.y); started = true; } else ctx.lineTo(PT.x, PT.y);
    }
    var sc = cam.F / Math.max(40, Math.hypot(F.x - cam.ex, F.z - cam.ez));
    var e = FE.sky.env, c = [0, 0, 0];
    FE.shade([236, 226, 196], 0, 0.6, -0.6, c);
    /* 暗いふちどり＋明るい芯（遠くても見えるように少し太め） */
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2.6, 0.3 * sc); ctx.strokeStyle = 'rgba(30,34,40,0.35)'; ctx.stroke();
    ctx.lineWidth = Math.max(1.5, 0.17 * sc); ctx.strokeStyle = U.rgb(c); ctx.stroke();
    ctx.lineCap = 'butt';
    /* 輪（端） */
    if (R.state !== 'haul' || R.haul < 0.95) {
      cam.proj(ex, ey, ez, PT);
      ctx.beginPath(); ctx.ellipse(PT.x, PT.y, Math.max(1.2, 0.6 * PT.s), Math.max(0.8, 0.3 * PT.s), 0, 0, U.TAU);
      ctx.lineWidth = Math.max(0.9, 0.1 * sc); ctx.stroke();
    }
  }

  /* 柱（係留柱）：黒くて低い */
  function bollard(ctx, t) {
    var q = HB.Q(t, 0.9);
    cam.proj(q[0], HB.QH, q[1], A); if (A.z < 2) return;
    cam.proj(q[0], HB.QH + 0.8, q[1], B);
    var w = Math.max(1.2, 0.7 * A.s);
    ctx.fillRect(A.x - w / 2, B.y, w, A.y - B.y);
    ctx.fillRect(A.x - w * 0.75, B.y - Math.max(0.6, 0.15 * A.s), w * 1.5, Math.max(0.8, 0.2 * A.s));
  }

  /* 人（ヘルメット・ベスト） */
  var H0 = {}, H1 = {};
  function person(ctx, p, t) {
    cam.proj(p.x, HB.QH, p.z, H0); if (H0.z < 2) return;
    var s = H0.s, h = 1.72 * s;
    if (h < 2) return;
    var x = H0.x, y = H0.y, e = FE.sky.env;
    var dark = U.mix([40, 44, 56], [20, 20, 30], e.dusk);
    var bend = p.act === 'lift' ? U.smooth(0, 0.5, p.at) * (1 - U.smooth(0.7, 1.0, p.at)) : 0;
    var lw = Math.max(0.8, 0.16 * s);
    ctx.lineCap = 'round';
    /* 足 */
    ctx.strokeStyle = U.rgb(dark); ctx.lineWidth = lw * 1.3;
    ctx.beginPath(); ctx.moveTo(x - 0.12 * s, y); ctx.lineTo(x - 0.08 * s, y - 0.85 * s); ctx.moveTo(x + 0.12 * s, y); ctx.lineTo(x + 0.08 * s, y - 0.85 * s); ctx.stroke();
    /* 体（ベスト） */
    var bx = x + bend * 0.3 * s, by = y - 0.85 * s, top = y - (1.45 - bend * 0.35) * s;
    var vc = [0, 0, 0]; FE.shade(p.vest, 0, 0.3, -0.9, vc);
    ctx.strokeStyle = U.rgb(vc); ctx.lineWidth = lw * 2.6;
    ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(bx, top); ctx.stroke();
    /* 腕 */
    ctx.strokeStyle = U.rgb(vc); ctx.lineWidth = lw * 1.1;
    ctx.beginPath();
    var sh = top + 0.1 * s;
    if (p.act === 'wave') {
      var wv = Math.sin(t * 7 + p.ph) * 0.35;
      ctx.moveTo(bx + 0.12 * s, sh); ctx.lineTo(bx + (0.3 + wv) * s, sh - 0.55 * s);
      ctx.moveTo(bx - 0.12 * s, sh); ctx.lineTo(bx - 0.18 * s, sh + 0.5 * s);
    } else if (p.act === 'lift') {
      var up = U.smooth(0.3, 1.0, p.at);
      ctx.moveTo(bx, sh); ctx.lineTo(bx + 0.35 * s, sh + (0.5 - up * 0.6) * s);
      ctx.moveTo(bx, sh); ctx.lineTo(bx + 0.25 * s, sh + (0.5 - up * 0.6) * s);
    } else if (p.act === 'throw') {
      var sw = U.smooth(0, 0.35, p.at);
      ctx.moveTo(bx, sh); ctx.lineTo(bx + (0.2 - sw * 0.1) * s, sh - (0.1 + sw * 0.5) * s);
      ctx.moveTo(bx, sh); ctx.lineTo(bx - 0.1 * s, sh + 0.45 * s);
    } else {
      ctx.moveTo(bx + 0.14 * s, sh); ctx.lineTo(bx + 0.18 * s, sh + 0.55 * s);
      ctx.moveTo(bx - 0.14 * s, sh); ctx.lineTo(bx - 0.18 * s, sh + 0.55 * s);
    }
    ctx.stroke();
    /* 頭（白いヘルメット） */
    var hc = [0, 0, 0]; FE.shade(p.rope >= 0 ? [250, 250, 250] : [70, 50, 40], 0, 0.6, -0.6, hc);
    ctx.fillStyle = U.rgb(hc);
    ctx.beginPath(); ctx.arc(bx, top - 0.14 * s, Math.max(0.9, 0.13 * s), 0, U.TAU); ctx.fill();
    ctx.lineCap = 'butt';
  }

  RP.draw = function (ctx) {
    var t = FE.game ? FE.game.t : 0;
    /* 柱 */
    var c = [0, 0, 0]; FE.shade([40, 42, 46], 0, 0.5, -0.8, c);
    ctx.fillStyle = U.rgb(c);
    for (var i = 0; i < RP.list.length; i++) bollard(ctx, RP.list[i].d.t);
    for (i = 0; i < RP.people.length; i++) person(ctx, RP.people[i], t);
    for (i = 0; i < RP.list.length; i++) drawRope(ctx, RP.list[i]);
  };
  /* 映り込み用（ロープだけ） */
  RP.drawMirror = function (ctx) { for (var i = 0; i < RP.list.length; i++) drawRope(ctx, RP.list[i]); };
})(window);
