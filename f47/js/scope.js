/* 潜水艦の浮上 — 丸窓（潜水艦の中から見える景色）。画面の右上。
   潜っているあいだ：深さで水の色が変わる（浅いと光のすじ、まん中は魚のむれ、深すぎると暗い紺色で
   潜水艦のあかりと、ぽわっと光るプランクトンとクラゲだけ）。
   潜望鏡が水の上に出ているあいだ：潜望鏡で見た景色（画面の一部を大きく）と十字の線。 */
(function (g) {
  'use strict';
  var SB = g.SB, U = SB.U, cam = SB.cam, V = SB.view, K = SB.sky;
  var rnd = Math.random, TAU = Math.PI * 2;
  var P = SB.scope = { a: 0, per: 0, zoom: 2.6, lamp: 0, lampOn: false, lx: 0, ly: 0, R: 80, cx: 0, cy: 0, sweep: 0, sweepT: 0, look: null, wash: 0, deep: 0 };
  var snow = [], bubs = [], fish = [], glows = [], jellies = [];
  var crop = null, cctx = null, cropOk = false, wp = {};

  P.reset = function () {
    P.a = 0; P.per = 0; P.lamp = 0; P.lampOn = false; P.userLamp = false; P.userOff = false; P.look = null; P.wash = 0; P.zoom = 2.6;
    bubs.length = 0; fish.length = 0; glows.length = 0; jellies.length = 0; snow.length = 0;
    for (var k = 0; k < 26; k++) snow.push({ x: rnd() * 2 - 1, y: rnd() * 2 - 1, r: 0.008 + rnd() * 0.012, d: 0.4 + rnd() * 0.6 });
  };
  P.layout = function () {
    P.R = U.clamp(Math.min(cam.W, cam.H) * 0.118, 58, 120);
    P.cx = cam.W - P.R * 1.2 - 14; P.cy = P.R * 1.2 + 14;
  };
  P.hit = function (x, y) {
    var dx = x - P.cx, dy = y - P.cy;
    return P.a > 0.3 && dx * dx + dy * dy < P.R * P.R * 1.44;
  };
  /* 空気を吹きこんだ（浮く）：下から泡 */
  P.blow = function (n) {
    for (var k = 0; k < n; k++) bubs.push({ x: (rnd() - 0.5) * 1.4, y: 1.1 + rnd() * 0.5, r: 0.025 + rnd() * 0.06, v: 0.5 + rnd() * 0.6, w: rnd() * 6 });
    if (bubs.length > 70) bubs.splice(0, bubs.length - 70);
  };
  /* 窓をさわる：あかりをつける・消す（潜望鏡のときは、大きく ↔ 小さく） */
  P.tap = function (G) {
    var A = SB.audio;
    if (P.per > 0.5) { P.zoom = P.zoom < 3.5 ? 4.2 : 2.6; P.sweepT = 0; A.lamp(); return 'zoom'; }
    P.lampOn = !P.lampOn; P.userLamp = P.lampOn; P.userOff = !P.lampOn; A.lamp();
    if (P.lampOn) {
      if (P.deep > 0.5) { for (var k = 0; k < 10; k++) glows.push(newGlow(true)); if (!jellies.length) jellies.push(newJelly()); }
      else if (!fish.length) spawnFish(true);
    }
    return P.lampOn ? 'lampOn' : 'lampOff';
  };
  function newGlow(burst) {
    var c = rnd() < 0.6 ? '120,255,220' : rnd() < 0.5 ? '140,200,255' : '255,230,150';
    return { x: (rnd() - 0.5) * 1.8, y: (rnd() - 0.5) * 1.8, r: 0.02 + rnd() * 0.03, ph: rnd() * TAU, sp: 0.8 + rnd() * 2, age: 0, life: burst ? 3 + rnd() * 3 : 6 + rnd() * 8, col: c, vx: (rnd() - 0.5) * 0.05, vy: (rnd() - 0.5) * 0.05 };
  }
  function newJelly() {
    return { x: -1.3, y: (rnd() - 0.5) * 0.8, s: 0.16 + rnd() * 0.08, ph: rnd() * TAU, col: rnd() < 0.5 ? '255,170,220' : '170,210,255' };
  }
  function spawnFish(near) {
    var left = rnd() < 0.5, n = 5 + (rnd() * 4 | 0), y0 = (rnd() - 0.5) * 0.9, sz = near ? 0.11 : 0.07 + rnd() * 0.03;
    for (var k = 0; k < n; k++) fish.push({ x: (left ? -1.4 : 1.4) + (left ? -1 : 1) * rnd() * 0.6, y: y0 + (rnd() - 0.5) * 0.45, d: left ? 1 : -1, s: sz * (0.8 + rnd() * 0.4), v: 0.22 + rnd() * 0.06, ph: rnd() * TAU });
  }

  P.update = function (dt, G) {
    var SUB = SB.sub, show = G.started && (G.phase === 'under' || G.phase === 'calm');
    P.layout();
    P.a = U.approach(P.a, show ? 1 : 0, show ? 2.2 : 3.5, dt);
    SUB.scopeTop(wp);
    var seaY = SB.sea.height(wp.X, SUB.Z, G.t);
    var per = show && SUB.scope > 0.6 && wp.Y > seaY + 0.15;
    P.per = U.approach(P.per, per ? 1 : 0, per ? 3 : 6, dt);
    /* 波が潜望鏡にかかる */
    if (per && wp.Y < seaY + 0.7) P.wash = Math.min(1, P.wash + dt * 3); else P.wash = Math.max(0, P.wash - dt * 2.5);
    var depth = -SUB.Y;
    P.deep = U.approach(P.deep, G.deep ? 1 : 0, 1.5, dt);
    if (G.deep && P.deep > 0.6 && !P.lampOn && !P.userOff && G.deepT > 3.5) { P.lampOn = true; SB.audio.lamp(); }
    if (!G.deep && P.lampOn && P.deep < 0.3 && depth < 40 && !P.userLamp) P.lampOn = false;
    if (!G.deep) P.userOff = false;
    P.lamp = U.approach(P.lamp, P.lampOn ? 1 : 0, 3, dt);
    if (P.a < 0.01) return;
    var vy = G.vy || 0, k, q;
    /* ただよう粒（上下の動きがわかる） */
    for (k = 0; k < snow.length; k++) {
      q = snow[k]; q.y += (vy * 0.05 * q.d + 0.012) * dt; q.x += Math.sin(G.t * 0.3 + k) * 0.004 * dt;
      if (q.y > 1.1) q.y -= 2.2; if (q.y < -1.1) q.y += 2.2;
    }
    for (k = bubs.length - 1; k >= 0; k--) {
      q = bubs[k]; q.y -= (q.v + q.r * 4) * dt; q.x += Math.sin(G.t * 5 + q.w) * 0.12 * dt;
      if (q.y < -1.3) bubs.splice(k, 1);
    }
    if (G.holding && rnd() < dt * 14) P.blow(1);
    /* 魚のむれ（まん中くらいの深さ） */
    if (!fish.length && depth > 17 && depth < 46 && rnd() < dt / 5) spawnFish(false);
    for (k = fish.length - 1; k >= 0; k--) {
      q = fish[k]; q.x += q.d * q.v * dt; q.y += (vy * 0.05 + Math.sin(G.t * 1.5 + q.ph) * 0.03) * dt; q.ph += dt * 9;
      if ((q.d > 0 && q.x > 1.6) || (q.d < 0 && q.x < -1.6)) fish.splice(k, 1);
    }
    /* 深いところ：光るプランクトンとクラゲ */
    if (P.deep > 0.3) {
      while (glows.length < 16) glows.push(newGlow(false));
      if (!jellies.length && rnd() < dt / 4) jellies.push(newJelly());
    }
    for (k = glows.length - 1; k >= 0; k--) {
      q = glows[k]; q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt + vy * 0.04 * dt;
      if (q.age > q.life || P.deep < 0.05) glows.splice(k, 1);
    }
    for (k = jellies.length - 1; k >= 0; k--) {
      q = jellies[k]; q.ph += dt * 2.2; q.x += 0.08 * dt; q.y += (-0.05 * Math.max(0, Math.sin(q.ph)) + 0.015 + vy * 0.04) * dt;
      if (q.x > 1.5 || P.deep < 0.05) jellies.splice(k, 1);
    }
    /* 潜望鏡が見る所：のぞいているもの、なければ近いものを順番に */
    var O = SB.obj, tgt = null, sp = {};
    if (G.sneak) tgt = G.sneak;
    else {
      P.sweepT -= dt;
      if (P.sweepT <= 0 || !P.look) {
        P.sweepT = 4;
        var best = null, bd = 1e9;
        for (k = 0; k < O.list.length; k++) {
          var o = O.list[k], d = Math.abs(o.X - wp.X) + (o === P.look ? 1e3 : 0);
          if (o.kind !== 'sail' && d < bd) { bd = d; best = o; }
        }
        P.look = best;
      }
      tgt = P.look;
    }
    if (tgt) O.screenOf(tgt, sp); else { sp.x = cam.px(wp.X - 20, 170); sp.y = cam.py(1, 170); }
    if (!P.lx) { P.lx = sp.x; P.ly = sp.y; }
    P.lx = U.approach(P.lx, sp.x, 2.2, dt); P.ly = U.approach(P.ly, sp.y, 2.2, dt);
  };

  /* 場面ができあがったところで、潜望鏡で見る部分を写しとる */
  P.capture = function () {
    cropOk = false;
    if (P.a < 0.01 || P.per < 0.01) return;
    var hr = P.R / P.zoom, d = V.dpr;
    var sx0 = U.clamp(P.lx - hr, 0, Math.max(0, cam.W - 2 * hr)), sy0 = U.clamp(P.ly - hr, 0, Math.max(0, cam.H - 2 * hr));
    var sw = Math.max(4, Math.round(2 * hr * d));
    if (!crop || crop.width !== sw) { crop = U.canvas(sw, sw); cctx = crop.getContext('2d'); }
    cctx.drawImage(V.canvas, Math.round(sx0 * d), Math.round(sy0 * d), sw, sw, 0, 0, sw, sw);
    cropOk = true;
  };

  function waterColors(depth) {
    var k1 = U.sstep(13, 30, depth), k2 = U.sstep(30, 50, depth);
    var top = U.mix3(U.mix3([0.5, 0.82, 0.9], [0.22, 0.5, 0.7], k1), [0.08, 0.16, 0.32], k2);
    var bot = U.mix3(U.mix3([0.1, 0.42, 0.56], [0.07, 0.25, 0.43], k1), [0.04, 0.09, 0.2], k2);
    var p = K.pal, s = K.S < 0 ? 0 : K.S;
    if (p) top = U.mix3(top, U.mix3(top, p.hor, 0.45), (1 - k1) * U.sstep(0.3, 1, s));
    return [top, bot, k1, k2];
  }
  function drawWater(ctx, x0, y0, R, t, G) {
    var SUB = SB.sub, depth = -SUB.Y, wc = waterColors(depth), k1 = wc[2], k2 = wc[3], k;
    var gr = ctx.createLinearGradient(0, y0 - R, 0, y0 + R);
    gr.addColorStop(0, U.css(wc[0])); gr.addColorStop(1, U.css(wc[1]));
    ctx.fillStyle = gr; ctx.fillRect(x0 - R, y0 - R, 2 * R, 2 * R);
    /* 光のすじ（浅いところ） */
    if (k1 < 0.97) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (k = 0; k < 4; k++) {
        var a = (1 - k1) * 0.1 * (0.6 + 0.4 * Math.sin(t * 0.7 + k * 1.9)), xx = x0 + (k - 1.5) * R * 0.55 + Math.sin(t * 0.25 + k) * R * 0.15;
        var g2 = ctx.createLinearGradient(0, y0 - R, 0, y0 + R);
        g2.addColorStop(0, 'rgba(255,255,240,' + a.toFixed(3) + ')'); g2.addColorStop(1, 'rgba(255,255,240,0)');
        ctx.fillStyle = g2;
        ctx.beginPath(); ctx.moveTo(xx - R * 0.08, y0 - R); ctx.lineTo(xx + R * 0.1, y0 - R); ctx.lineTo(xx + R * 0.45, y0 + R); ctx.lineTo(xx + R * 0.15, y0 + R); ctx.fill();
      }
      ctx.restore();
    }
    /* ただよう粒 */
    ctx.fillStyle = 'rgba(220,240,255,' + (0.25 + 0.15 * k2).toFixed(3) + ')';
    for (k = 0; k < snow.length; k++) { var q = snow[k]; ctx.beginPath(); ctx.arc(x0 + q.x * R, y0 + q.y * R, q.r * R, 0, TAU); ctx.fill(); }
    /* 魚 */
    for (k = 0; k < fish.length; k++) {
      var f = fish[k], fx = x0 + f.x * R, fy = y0 + f.y * R, s = f.s * R, tw = Math.sin(f.ph) * 0.3;
      ctx.save(); ctx.translate(fx, fy); ctx.scale(f.d * s, s);
      ctx.fillStyle = U.css(U.mix3([0.62, 0.74, 0.82], wc[1], 0.35 + 0.4 * k2));
      ctx.beginPath(); ctx.ellipse(0, 0, 1, 0.42, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-0.8, 0); ctx.lineTo(-1.5, -0.45 + tw); ctx.lineTo(-1.5, 0.45 + tw); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(0.1, 0.12, 0.7, 0.16, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(10,20,30,0.8)'; ctx.beginPath(); ctx.arc(0.55, -0.08, 0.1, 0, TAU); ctx.fill();
      ctx.restore();
    }
    /* 深いところ：あかりの光の帯、光る粒、クラゲ */
    if (P.deep > 0.01 || P.lamp > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (P.lamp > 0.01) {
        var lg = ctx.createRadialGradient(x0 - R * 1.1, y0 + R * 0.2, R * 0.1, x0 - R * 0.6, y0 + R * 0.1, R * 1.9);
        lg.addColorStop(0, 'rgba(255,240,190,' + (0.32 * P.lamp).toFixed(3) + ')'); lg.addColorStop(0.5, 'rgba(180,220,230,' + (0.12 * P.lamp).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(120,180,220,0)');
        ctx.fillStyle = lg; ctx.fillRect(x0 - R, y0 - R, 2 * R, 2 * R);
      }
      for (k = 0; k < glows.length; k++) {
        var q2 = glows[k], tw2 = 0.5 + 0.5 * Math.sin(t * q2.sp + q2.ph), a2 = Math.min(1, q2.age * 2) * Math.min(1, (q2.life - q2.age) * 1.5) * (0.35 + 0.65 * tw2) * (0.6 + 0.4 * P.lamp);
        var gx = x0 + q2.x * R, gy = y0 + q2.y * R, rr = q2.r * R * 3.2;
        var gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, rr);
        gg.addColorStop(0, 'rgba(' + q2.col + ',' + (0.95 * a2).toFixed(3) + ')'); gg.addColorStop(0.3, 'rgba(' + q2.col + ',' + (0.3 * a2).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(' + q2.col + ',0)');
        ctx.fillStyle = gg; ctx.fillRect(gx - rr, gy - rr, rr * 2, rr * 2);
      }
      for (k = 0; k < jellies.length; k++) {
        var j = jellies[k], jx = x0 + j.x * R, jy = y0 + j.y * R, js = j.s * R, pul = 1 + 0.12 * Math.sin(j.ph);
        var jg = ctx.createRadialGradient(jx, jy, 0, jx, jy, js * 2.2);
        jg.addColorStop(0, 'rgba(' + j.col + ',0.35)'); jg.addColorStop(1, 'rgba(' + j.col + ',0)');
        ctx.fillStyle = jg; ctx.fillRect(jx - js * 2.2, jy - js * 2.2, js * 4.4, js * 4.4);
        ctx.fillStyle = 'rgba(' + j.col + ',0.55)';
        ctx.beginPath(); ctx.ellipse(jx, jy, js * pul, js * 0.75 / pul, 0, Math.PI, TAU); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(' + j.col + ',0.45)'; ctx.lineWidth = Math.max(1, js * 0.08);
        ctx.beginPath();
        for (var m = 0; m < 4; m++) {
          var lx = jx + (m - 1.5) * js * 0.45;
          ctx.moveTo(lx, jy); ctx.quadraticCurveTo(lx + Math.sin(j.ph + m) * js * 0.3, jy + js * 0.8, lx + Math.sin(j.ph * 0.7 + m) * js * 0.2, jy + js * 1.6);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    /* 泡 */
    ctx.lineWidth = 1.2;
    for (k = 0; k < bubs.length; k++) {
      var b = bubs[k], bx = x0 + b.x * R, by = y0 + b.y * R, br = b.r * R;
      ctx.strokeStyle = 'rgba(235,250,255,0.7)'; ctx.fillStyle = 'rgba(235,250,255,0.12)';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(bx - br * 0.35, by - br * 0.35, br * 0.22, 0, TAU); ctx.fill();
    }
  }
  function drawPeri(ctx, x0, y0, R, t) {
    if (cropOk) ctx.drawImage(crop, x0 - R, y0 - R, 2 * R, 2 * R);
    /* 波がかぶる */
    if (P.wash > 0.01) {
      var wg = ctx.createLinearGradient(0, y0 + R, 0, y0 - R);
      var h = 0.3 + 0.7 * P.wash;
      wg.addColorStop(0, 'rgba(40,120,130,' + (0.85 * P.wash).toFixed(3) + ')'); wg.addColorStop(h, 'rgba(70,150,160,' + (0.6 * P.wash).toFixed(3) + ')'); wg.addColorStop(Math.min(1, h + 0.12), 'rgba(200,240,240,0)');
      ctx.fillStyle = wg; ctx.fillRect(x0 - R, y0 - R, 2 * R, 2 * R);
    }
    /* 十字の線 */
    ctx.strokeStyle = 'rgba(10,25,25,0.55)'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x0 - R, y0); ctx.lineTo(x0 - R * 0.12, y0); ctx.moveTo(x0 + R * 0.12, y0); ctx.lineTo(x0 + R, y0);
    ctx.moveTo(x0, y0 - R); ctx.lineTo(x0, y0 - R * 0.12); ctx.moveTo(x0, y0 + R * 0.12); ctx.lineTo(x0, y0 + R);
    for (var k = -3; k <= 3; k++) { if (!k) continue; var xx = x0 + k * R * 0.22; ctx.moveTo(xx, y0 - R * 0.04); ctx.lineTo(xx, y0 + R * 0.04); }
    ctx.stroke();
  }

  P.draw = function (ctx, t, G) {
    if (P.a < 0.01) return;
    var R = P.R, x0 = P.cx, y0 = P.cy;
    ctx.save();
    ctx.globalAlpha = P.a;
    /* 影 */
    ctx.fillStyle = 'rgba(0,12,24,0.22)'; ctx.beginPath(); ctx.arc(x0 + 2, y0 + 4, R * 1.2, 0, TAU); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(x0, y0, R, 0, TAU); ctx.clip();
    drawWater(ctx, x0, y0, R, t, G);
    if (P.per > 0.01) { ctx.globalAlpha = P.a * P.per; drawPeri(ctx, x0, y0, R, t); ctx.globalAlpha = P.a; }
    /* ふちの暗さとガラスのてかり */
    var vg = ctx.createRadialGradient(x0, y0, R * 0.55, x0, y0, R);
    vg.addColorStop(0, 'rgba(0,10,20,0)'); vg.addColorStop(1, 'rgba(0,10,20,0.38)');
    ctx.fillStyle = vg; ctx.fillRect(x0 - R, y0 - R, 2 * R, 2 * R);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = R * 0.06; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x0, y0, R * 0.8, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
    ctx.restore();
    /* 真鍮の枠とびょう */
    var rr = R * 1.1, fw = R * 0.2;
    var bg = ctx.createLinearGradient(x0 - rr, y0 - rr, x0 + rr, y0 + rr);
    bg.addColorStop(0, '#f2d79a'); bg.addColorStop(0.35, '#c99a4e'); bg.addColorStop(0.7, '#8a6128'); bg.addColorStop(1, '#5e4018');
    ctx.strokeStyle = bg; ctx.lineWidth = fw;
    ctx.beginPath(); ctx.arc(x0, y0, rr, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,25,5,0.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x0, y0, R + 0.5, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,0.45)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x0, y0, rr + fw * 0.5 - 0.8, Math.PI * 1.0, Math.PI * 1.6); ctx.stroke();
    for (var k = 0; k < 8; k++) {
      var a = k * TAU / 8 + TAU / 16, bx = x0 + Math.cos(a) * rr, by = y0 + Math.sin(a) * rr, br = fw * 0.17;
      ctx.fillStyle = '#6b4a1c'; ctx.beginPath(); ctx.arc(bx + 0.6, by + 0.8, br, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8c884'; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,240,0.8)'; ctx.beginPath(); ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.35, 0, TAU); ctx.fill();
    }
    ctx.restore();
  };
  P.reset();
})(window);
