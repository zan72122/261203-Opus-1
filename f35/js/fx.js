/* ガントリークレーン — 遊びの描画：こぼれた中身・ちり・ほし・けむり・放水・カモメ・着地の目じるし・スタンプ帳 */
(function (g) {
  'use strict';
  const GC = g.GC, U = GC.U, cam = GC.cam, L = GC.light, V = GC.view, S = GC.ship, CR = GC.crane, P = GC.play;
  const FX = GC.fx = {};
  const TIER = S.TIER;

  /* ---------- こぼれた中身 ---------- */
  const BALL = [[235, 70, 60], [60, 130, 230], [250, 200, 40], [70, 190, 90], [240, 120, 190]];
  const tmp = [0, 0, 0];
  function lit(c, dist) { return L.col(c, 0.3, 0.8, -0.5, dist); }
  FX.drawItems = function (ctx) {
    const t = GC.game.t;
    for (const it of P.items) {
      if (!cam.p(it.x, it.y, it.z)) continue;
      const k = cam.k(cam.sz), d = cam.dist(it.x, it.y, it.z);
      const sx = cam.sx, sy = cam.sy;
      const pulse = P.itemPulse > 0 ? 1 + 0.25 * Math.abs(Math.sin(t * 9)) : 1;
      const r = Math.max(3.5, k * it.r) * pulse * (it.st === 'back' ? 1 - 0.6 * it.bt : 1);
      ctx.save();
      ctx.translate(sx, sy);
      if (it.kind === 0) {
        /* ボール */
        ctx.fillStyle = lit(BALL[Math.floor(it.hue * BALL.length)], d);
        ctx.beginPath(); ctx.arc(0, 0, r, 0, U.TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, r * 0.22);
        ctx.beginPath(); ctx.arc(0, 0, r * 0.98, it.rot, it.rot + 1.3); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.38, r * 0.28, 0, U.TAU); ctx.fill();
      } else if (it.kind === 1) {
        /* りんご */
        ctx.fillStyle = lit(it.hue < 0.6 ? [215, 45, 40] : [240, 150, 30], d);
        ctx.beginPath(); ctx.ellipse(-r * 0.22, 0, r * 0.62, r * 0.78, 0, 0, U.TAU); ctx.ellipse(r * 0.22, 0, r * 0.62, r * 0.78, 0, 0, U.TAU); ctx.fill();
        ctx.strokeStyle = lit([100, 70, 40], d); ctx.lineWidth = Math.max(1, r * 0.14);
        ctx.beginPath(); ctx.moveTo(0, -r * 0.6); ctx.lineTo(r * 0.12, -r * 1.05); ctx.stroke();
        ctx.fillStyle = lit([80, 170, 70], d);
        ctx.beginPath(); ctx.ellipse(r * 0.38, -r * 0.92, r * 0.3, r * 0.14, -0.5, 0, U.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath(); ctx.arc(-r * 0.4, -r * 0.25, r * 0.18, 0, U.TAU); ctx.fill();
      } else if (it.kind === 2) {
        /* おさら（割れると2つに。さわるとくっつく） */
        const w = r * 1.1, h = r * 0.5;
        const gap = it.broken ? r * 0.35 : 0;
        ctx.fillStyle = lit([248, 246, 238], d); ctx.strokeStyle = lit([70, 120, 200], d); ctx.lineWidth = Math.max(1, r * 0.12);
        if (!it.broken) {
          ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, U.TAU); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(0, 0, w * 0.55, h * 0.55, 0, 0, U.TAU); ctx.stroke();
        } else {
          for (const sg of [-1, 1]) {
            ctx.save(); ctx.translate(sg * gap, sg * gap * 0.2); ctx.rotate(sg * 0.18);
            ctx.beginPath();
            ctx.ellipse(0, 0, w, h, 0, sg > 0 ? -Math.PI / 2 : Math.PI / 2, sg > 0 ? Math.PI / 2 : Math.PI * 1.5);
            /* ぎざぎざの割れ目 */
            ctx.lineTo(0, sg * -h * 0.3); ctx.lineTo(sg * -w * 0.08, 0); ctx.lineTo(0, sg * h * 0.3);
            ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
        }
        if (it.mend > 0) {
          ctx.globalAlpha = it.mend;
          ctx.fillStyle = 'rgba(255,240,160,0.9)';
          star(ctx, 0, -h * 1.6, r * 0.7, 0);
          ctx.globalAlpha = 1;
        }
      } else {
        /* アヒル */
        const fl = it.st === 'float' ? Math.sin(t * 3 + it.hue * 5) * 0.12 : 0;
        ctx.rotate(fl);
        ctx.fillStyle = lit([250, 214, 50], d);
        ctx.beginPath(); ctx.ellipse(0, r * 0.15, r, r * 0.62, 0, 0, U.TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(r * 0.5, -r * 0.45, r * 0.45, 0, U.TAU); ctx.fill();
        ctx.fillStyle = lit([245, 130, 40], d);
        ctx.beginPath(); ctx.ellipse(r * 1.0, -r * 0.38, r * 0.3, r * 0.14, 0, 0, U.TAU); ctx.fill();
        ctx.fillStyle = 'rgba(30,30,40,0.9)';
        ctx.beginPath(); ctx.arc(r * 0.62, -r * 0.55, Math.max(0.8, r * 0.08), 0, U.TAU); ctx.fill();
      }
      ctx.restore();
      /* 水に浮いているときは、まわりに小さな輪 */
      if (it.st === 'float') {
        ctx.strokeStyle = 'rgba(230,240,255,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(sx, sy + r * 0.5, r * (1.4 + 0.3 * Math.sin(t * 2 + it.hue * 9)), r * 0.35, 0, 0, U.TAU); ctx.stroke();
      }
    }
  };
  function star(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }
  FX.star = star;

  /* ---------- 落ちている途中のコンテナ ---------- */
  FX.drawFalling = function (ctx) {
    for (const f of P.falling) {
      const d = cam.dist(P.HX, f.y, f.z);
      S.cont(ctx, P.HX, f.y, f.z, f.box.col, 1 | 2 | (cam.y < f.y ? 4 : 8), d);
      S.contDetail(ctx, P.HX, f.y, f.z, 3, d);
      if (f.box.door > 0.02) S.contDoors(ctx, P.HX, f.y, f.z, f.box.col, f.box.door, d);
    }
  };

  /* ---------- 岸壁に置いたコンテナ ---------- */
  FX.groundDrawables = function (out) {
    for (const gs of P.ground) if (gs.boxes.length) out.push({ d: cam.dist(P.HX, 3, gs.z), draw: (c) => GC.port.drawStack(c, P.HX, gs.z, gs.boxes) });
    return out;
  };

  /* ---------- ちり・ほし・けむり・ひやす・カモメ・放水 ---------- */
  FX.drawFx = function (ctx) {
    const t = GC.game.t;
    for (const f of P.fx) {
      if (!cam.p(f.x, f.y, f.z)) continue;
      const k = cam.k(cam.sz), u = f.t / f.life, sx = cam.sx, sy = cam.sy;
      if (f.type === 'dust') {
        const r = Math.max(3, k * f.s * (0.8 + u * 2.2));
        ctx.fillStyle = 'rgba(225,212,195,' + (0.42 * (1 - u)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, U.TAU); ctx.fill();
      } else if (f.type === 'star') {
        const r = Math.max(5, k * f.s * 1.1) * (1 - u * 0.4);
        ctx.fillStyle = 'rgba(255,244,170,' + (0.95 * (1 - u * u)).toFixed(3) + ')';
        star(ctx, sx, sy, r, t * 2 + f.a);
      } else if (f.type === 'smoke') {
        const r = Math.max(4, k * f.s * (0.7 + u * 2.4));
        ctx.fillStyle = 'rgba(200,198,205,' + (0.38 * (1 - u)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, U.TAU); ctx.fill();
      } else if (f.type === 'cool') {
        const r = Math.max(4, k * f.s) * (1 - u * 0.5);
        ctx.strokeStyle = 'rgba(170,225,255,' + (0.9 * (1 - u)).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.5, r * 0.25);
        ctx.beginPath(); ctx.moveTo(sx - r, sy); ctx.lineTo(sx + r, sy); ctx.moveTo(sx, sy - r); ctx.lineTo(sx, sy + r); ctx.stroke();
      } else if (f.type === 'gull') {
        drawGullFly(ctx, sx, sy, Math.max(6, k * 1.0), t * 9 + f.a, 1 - U.sat((u - 0.6) / 0.4));
      } else if (f.type === 'spray') {
        const r = Math.max(1.5, k * f.s * 0.5);
        ctx.fillStyle = 'rgba(225,240,255,' + (0.7 * (1 - u)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, U.TAU); ctx.fill();
      }
    }
  };
  function drawGullFly(ctx, x, y, sp, ph, a) {
    const fl = Math.sin(ph);
    ctx.strokeStyle = 'rgba(250,248,240,' + (0.95 * a).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.2, sp * 0.16); ctx.lineCap = 'round';
    const wy = sp * (0.25 + 0.4 * fl);
    ctx.beginPath();
    ctx.moveTo(x - sp, y - wy * 0.4); ctx.quadraticCurveTo(x - sp * 0.45, y - wy, x, y);
    ctx.quadraticCurveTo(x + sp * 0.45, y - wy, x + sp, y - wy * 0.4);
    ctx.stroke(); ctx.lineCap = 'butt';
  }

  /* ---------- 吊り荷にとまったカモメ ---------- */
  FX.drawGull = function (ctx) {
    const c = P.c;
    if (!c || !c.gull || !c.box) return;
    const p = CR.hangPos(c), t = GC.game.t;
    const u = U.easeOut(U.sat(c.gull.t / 1.3));
    const x = P.HX + 5.0 + (1 - u) * 6, y = p.y + 1.0 + (1 - u) * 9, z = p.z + (1 - u) * 10;
    if (!cam.p(x, y, z)) return;
    const k = Math.max(7, cam.k(cam.sz) * 1.1), sx = cam.sx, sy = cam.sy;
    if (u < 0.98) { drawGullFly(ctx, sx, sy, k, t * 10, 1); return; }
    const bob = Math.sin(t * 2.2) > 0.85 ? -k * 0.08 : 0;
    ctx.fillStyle = 'rgb(245,244,238)';
    ctx.beginPath(); ctx.ellipse(sx, sy - k * 0.35, k * 0.55, k * 0.3, -0.15, 0, U.TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + k * 0.45, sy - k * 0.72 + bob, k * 0.2, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgb(150,155,165)';
    ctx.beginPath(); ctx.ellipse(sx - k * 0.12, sy - k * 0.42, k * 0.38, k * 0.14, -0.2, 0, U.TAU); ctx.fill();
    ctx.fillStyle = 'rgb(250,180,40)';
    ctx.beginPath(); ctx.moveTo(sx + k * 0.6, sy - k * 0.74 + bob); ctx.lineTo(sx + k * 0.86, sy - k * 0.7 + bob); ctx.lineTo(sx + k * 0.6, sy - k * 0.64 + bob); ctx.fill();
    ctx.strokeStyle = 'rgb(250,180,40)'; ctx.lineWidth = Math.max(1, k * 0.06);
    ctx.beginPath(); ctx.moveTo(sx - k * 0.05, sy - k * 0.1); ctx.lineTo(sx - k * 0.05, sy); ctx.moveTo(sx + k * 0.12, sy - k * 0.1); ctx.lineTo(sx + k * 0.12, sy); ctx.stroke();
    ctx.fillStyle = 'rgb(30,30,40)';
    ctx.beginPath(); ctx.arc(sx + k * 0.5, sy - k * 0.76 + bob, Math.max(0.8, k * 0.04), 0, U.TAU); ctx.fill();
  };

  /* ---------- 着地の目じるし（どこに・まっすぐ下りるか） ---------- */
  FX.drawGuide = function (ctx) {
    const c = P.c, Gm = GC.game;
    if (!c || !c.box || Gm.phase !== 'work' || c.stuck) return;
    let tg = null;
    if ((c.st === 'over' || c.st === 'move') && c.goal && !c.goal.pick && c.goal.k !== 'hover') tg = c.goal;
    else if (c.st === 'carry' || c.st === 'move') tg = P.placeTarget(c.goal && c.goal.k === 'hover' ? c.goal.z : c.zt, false);
    if (!tg) return;
    const p = CR.hangPos(c);
    const y0 = P.surf(tg), z0 = P.tZ(tg), off = p.z - c.zt;
    const near = c.st === 'over' || (c.st === 'move' && Math.abs(c.zt - z0) < 2);
    const bad = Math.abs(off) > P.OFF_BAD, ok = Math.abs(off) < P.OFF_OK;
    const col = ok ? '150,255,170' : bad ? '255,170,90' : '255,226,110';
    const a = (near ? 0.85 : 0.45) * (0.75 + 0.25 * Math.sin(Gm.t * 6));
    const xf = P.HX + S.CL * 0.5 + 0.05;
    /* 着く場所（扉の面の四角） */
    ctx.strokeStyle = 'rgba(' + col + ',' + a.toFixed(3) + ')';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const pts = [[y0, z0 - S.CW / 2], [y0, z0 + S.CW / 2], [y0 + TIER, z0 + S.CW / 2], [y0 + TIER, z0 - S.CW / 2]];
    let ok2 = true;
    for (let i = 0; i < 4; i++) { if (!cam.p(xf, pts[i][0], pts[i][1])) { ok2 = false; break; } if (i === 0) ctx.moveTo(cam.sx, cam.sy); else ctx.lineTo(cam.sx, cam.sy); }
    if (ok2) { ctx.closePath(); ctx.stroke(); }
    /* 底の線（奥へのびる） */
    ctx.beginPath(); GC.line(ctx, xf, y0 + 0.02, z0 - S.CW / 2, P.HX - S.CL * 0.5, y0 + 0.02, z0 - S.CW / 2); ctx.stroke();
    /* 吊り荷の下から、まっすぐ下への点線 */
    if (near && p.y - TIER > y0 + 0.3) {
      ctx.setLineDash([5, 6]); ctx.lineDashOffset = -Gm.t * 20;
      ctx.beginPath(); GC.line(ctx, xf, p.y - TIER, p.z, xf, y0 + TIER * 0.5, p.z); ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  /* ---------- スタンプ帳（文字なし。見つけた結果に色がつく） ---------- */
  const CC = ['#c8463a', '#3a72b8', '#3f8f55', '#e0912e', '#7a5aa0'];
  function box(c, x, y, w, h, col, ang) {
    c.save(); c.translate(x, y); c.rotate(ang || 0);
    c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, w * 0.06);
    c.beginPath();
    for (let i = 1; i < 4; i++) { c.moveTo(-w / 2 + w * i / 4, -h / 2 + 1); c.lineTo(-w / 2 + w * i / 4, h / 2 - 1); }
    c.stroke();
    c.restore();
  }
  function truck(c, s, n, flat) {
    c.fillStyle = '#444a52'; c.fillRect(-0.62 * s, 0.32 * s, 1.1 * s, 0.1 * s);
    c.fillStyle = '#e0a92a'; c.fillRect(0.38 * s, 0.08 * s, 0.26 * s, 0.26 * s);
    c.fillStyle = '#2a2a30';
    for (const wx of [-0.45, 0.1, 0.5]) { c.beginPath(); c.ellipse(wx * s, 0.47 * s, 0.1 * s, (flat ? 0.05 : 0.1) * s, 0, 0, U.TAU); c.fill(); }
    for (let i = 0; i < n; i++) box(c, -0.12 * s + (i ? Math.sin(i) * 0.05 * s : 0), (0.2 - 0.24 * i) * s, 0.86 * s, 0.22 * s, CC[i % 5], i ? (i % 2 ? 0.08 : -0.08) : 0);
  }
  function ship(c, s, lift, tiltBox) {
    c.fillStyle = '#2a3a5a';
    c.beginPath(); c.moveTo(-0.72 * s, (0.12 - lift) * s); c.lineTo(0.72 * s, (0.12 - lift) * s); c.lineTo(0.56 * s, (0.4 - lift) * s); c.lineTo(-0.6 * s, (0.4 - lift) * s); c.closePath(); c.fill();
    if (lift > 0) { c.fillStyle = '#a03a30'; c.fillRect(-0.58 * s, (0.4 - lift) * s, 1.12 * s, lift * s); }
    c.fillStyle = '#f2f0e8'; c.fillRect(-0.62 * s, -0.22 * s - lift * s, 0.2 * s, 0.34 * s);
    for (let i = 0; i < 4; i++) box(c, (-0.26 + i * 0.22) * s, (0.02 - lift) * s, 0.2 * s, 0.18 * s, CC[i % 5], 0);
    if (tiltBox) box(c, 0.3 * s, (-0.2 - lift) * s, 0.2 * s, 0.18 * s, CC[3], 0.5);
    c.strokeStyle = 'rgba(80,140,220,0.9)'; c.lineWidth = Math.max(1, s * 0.06);
    c.beginPath(); c.moveTo(-0.9 * s, 0.46 * s); c.quadraticCurveTo(-0.6 * s, 0.36 * s, -0.3 * s, 0.46 * s); c.quadraticCurveTo(0, 0.56 * s, 0.3 * s, 0.46 * s); c.quadraticCurveTo(0.6 * s, 0.36 * s, 0.9 * s, 0.46 * s); c.stroke();
  }
  function pict(c, id, s) {
    c.lineCap = 'round';
    const yel = '#f2c230';
    switch (id) {
      case 'soft': box(c, 0, 0.18 * s, 0.9 * s, 0.32 * s, CC[1]); c.fillStyle = yel; star(c, 0, -0.32 * s, 0.24 * s, 0); break;
      case 'normal': box(c, 0, 0.12 * s, 0.9 * s, 0.32 * s, CC[2]); c.fillStyle = '#777'; c.fillRect(-0.6 * s, 0.3 * s, 1.2 * s, 0.07 * s); break;
      case 'hard':
        box(c, 0, 0.12 * s, 0.8 * s, 0.32 * s, CC[3]); c.strokeStyle = '#555'; c.lineWidth = s * 0.07;
        c.beginPath(); for (const sg of [-1, 1]) { c.moveTo(sg * 0.5 * s, 0); c.lineTo(sg * 0.72 * s, -0.16 * s); c.moveTo(sg * 0.52 * s, 0.22 * s); c.lineTo(sg * 0.78 * s, 0.24 * s); } c.stroke(); break;
      case 'crash':
        box(c, -0.12 * s, 0.1 * s, 0.7 * s, 0.32 * s, CC[0]);
        for (let i = 0; i < 3; i++) { c.fillStyle = CC[(i + 1) % 5]; c.beginPath(); c.arc((0.34 + i * 0.16) * s, (0.3 - i * 0.18) * s, 0.09 * s, 0, U.TAU); c.fill(); } break;
      case 'bounce':
        box(c, 0, -0.2 * s, 0.8 * s, 0.3 * s, CC[4]); c.strokeStyle = '#888'; c.lineWidth = s * 0.07;
        c.beginPath(); c.arc(0, 0.46 * s, 0.32 * s, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); break;
      case 'crooked': box(c, 0, 0.08 * s, 0.86 * s, 0.32 * s, CC[0], 0.35); c.fillStyle = '#777'; c.fillRect(-0.6 * s, 0.34 * s, 1.2 * s, 0.07 * s); break;
      case 'wobble':
        c.strokeStyle = CC[1]; c.lineWidth = s * 0.08; c.strokeRect(-0.4 * s, 0.1 * s, 0.8 * s, 0.28 * s);
        box(c, 0.05 * s, -0.2 * s, 0.8 * s, 0.28 * s, CC[0], 0.1);
        c.strokeStyle = '#888'; c.lineWidth = s * 0.05; c.beginPath(); c.moveTo(-0.7 * s, -0.4 * s); c.quadraticCurveTo(-0.6 * s, -0.2 * s, -0.7 * s, 0); c.moveTo(0.7 * s, -0.4 * s); c.quadraticCurveTo(0.6 * s, -0.2 * s, 0.7 * s, 0); c.stroke(); break;
      case 'topple': box(c, -0.1 * s, 0.24 * s, 0.7 * s, 0.26 * s, CC[2]); box(c, 0.2 * s, -0.12 * s, 0.7 * s, 0.26 * s, CC[3], 0.55); break;
      case 'tall': for (let i = 0; i < 4; i++) box(c, (i % 2 ? 0.04 : -0.04) * s, (0.42 - i * 0.26) * s, 0.7 * s, 0.24 * s, CC[i]); break;
      case 'truck1': truck(c, s, 1, false); break;
      case 'truck2': truck(c, s, 2, false); break;
      case 'truck3': truck(c, s, 3, true); break;
      case 'block':
        box(c, 0.35 * s, 0.2 * s, 0.55 * s, 0.28 * s, CC[3]);
        c.fillStyle = '#e0a92a'; c.fillRect(-0.62 * s, 0.05 * s, 0.32 * s, 0.3 * s);
        c.strokeStyle = '#999'; c.lineWidth = s * 0.06; c.beginPath(); c.arc(-0.46 * s, 0.05 * s, 0.3 * s, -2.3, -0.8); c.arc(-0.46 * s, 0.05 * s, 0.45 * s, -0.8, -2.3, true); c.stroke(); break;
      case 'drop':
        box(c, 0, 0.0, 0.8 * s, 0.3 * s, CC[1]); c.strokeStyle = '#999'; c.lineWidth = s * 0.06;
        c.beginPath(); for (const xx of [-0.25, 0, 0.25]) { c.moveTo(xx * s, -0.55 * s); c.lineTo(xx * s, -0.25 * s); } c.stroke();
        c.fillStyle = yel; c.fillRect(-0.5 * s, -0.66 * s, 1.0 * s, 0.1 * s); break;
      case 'swing':
        c.strokeStyle = '#666'; c.lineWidth = s * 0.05; c.beginPath(); c.moveTo(0, -0.7 * s); c.lineTo(0.25 * s, 0.05 * s); c.stroke();
        box(c, 0.28 * s, 0.22 * s, 0.7 * s, 0.26 * s, CC[2], -0.3);
        c.strokeStyle = '#aaa'; c.beginPath(); c.arc(0, -0.7 * s, 0.95 * s, 1.1, 2.0); c.stroke(); break;
      case 'gull':
        box(c, 0, 0.25 * s, 0.9 * s, 0.3 * s, CC[3]);
        c.fillStyle = '#fff'; c.strokeStyle = '#999'; c.lineWidth = s * 0.03;
        c.beginPath(); c.ellipse(0, -0.08 * s, 0.24 * s, 0.14 * s, 0, 0, U.TAU); c.fill(); c.stroke();
        c.beginPath(); c.arc(0.2 * s, -0.24 * s, 0.1 * s, 0, U.TAU); c.fill(); c.stroke();
        c.fillStyle = '#f0a030'; c.beginPath(); c.moveTo(0.29 * s, -0.25 * s); c.lineTo(0.42 * s, -0.22 * s); c.lineTo(0.29 * s, -0.19 * s); c.fill(); break;
      case 'smoke':
        c.fillStyle = '#5a8ac0'; c.fillRect(-0.7 * s, 0.25 * s, 1.4 * s, 0.14 * s); c.fillStyle = '#e8e6e0'; c.fillRect(-0.25 * s, 0.05 * s, 0.5 * s, 0.22 * s);
        c.fillStyle = 'rgba(150,150,160,0.9)'; for (const q of [[0, -0.2, 0.18], [0.15, -0.42, 0.22], [-0.05, -0.62, 0.16]]) { c.beginPath(); c.arc(q[0] * s, q[1] * s, q[2] * s, 0, U.TAU); c.fill(); } break;
      case 'fix':
        c.fillStyle = yel; star(c, 0, 0, 0.5 * s, 0); c.fillStyle = '#fff6c0'; star(c, -0.45 * s, -0.4 * s, 0.18 * s, 0.3); star(c, 0.48 * s, 0.38 * s, 0.16 * s, 0.6); break;
      case 'endStar': ship(c, s, 0, false); c.fillStyle = yel; star(c, 0.35 * s, -0.5 * s, 0.22 * s, 0); star(c, -0.2 * s, -0.62 * s, 0.14 * s, 0.4); break;
      case 'endNormal': ship(c, s, 0, false); break;
      case 'endTilt': c.save(); c.rotate(0.12); ship(c, s, 0, true); c.restore(); break;
      case 'endLight': ship(c, s, 0.16, false); break;
      case 'endNight':
        ship(c, s, 0, false); c.fillStyle = '#f6e7a0'; c.beginPath(); c.arc(0.42 * s, -0.5 * s, 0.2 * s, 0, U.TAU); c.fill();
        c.fillStyle = '#2b3550'; c.beginPath(); c.arc(0.5 * s, -0.56 * s, 0.17 * s, 0, U.TAU); c.fill(); break;
    }
  }
  /* 丸いバッジ1つ */
  function badge(c, id, x, y, r, on, glow) {
    c.save();
    c.translate(x, y);
    c.fillStyle = on ? 'rgba(255,252,244,0.93)' : 'rgba(255,255,255,0.14)';
    c.beginPath(); c.arc(0, 0, r, 0, U.TAU); c.fill();
    c.strokeStyle = on ? 'rgba(230,170,60,0.9)' : 'rgba(255,255,255,0.3)'; c.lineWidth = Math.max(1.5, r * 0.08);
    c.stroke();
    if (glow > 0) { c.strokeStyle = 'rgba(255,230,120,' + (0.8 * glow).toFixed(3) + ')'; c.lineWidth = r * 0.18; c.beginPath(); c.arc(0, 0, r * (1.15 + 0.2 * (1 - glow)), 0, U.TAU); c.stroke(); }
    c.beginPath(); c.arc(0, 0, r * 0.92, 0, U.TAU); c.clip();
    c.globalAlpha *= on ? 1 : 0.22;
    pict(c, id, r * 0.78);
    c.restore();
  }
  FX.badge = badge;
  /* 新しく見つけたスタンプ：左上にぽんと出る */
  FX.drawNewStamps = function (c) {
    const list = P.newStamps;
    const r = Math.max(26, Math.min(V.W, V.H) * 0.045);
    for (let i = 0; i < list.length; i++) {
      const s = list[i], u = s.t;
      const pop = U.easeOutBack(U.sat(u / 0.45));
      const a = 1 - U.sat((u - 2.6) / 0.6);
      c.save(); c.globalAlpha = a;
      const x = 18 + r + i * (r * 2.3), y = 18 + r;
      c.translate(x, y); c.scale(pop, pop);
      badge(c, s.id, 0, 0, r, true, U.sat(1 - u / 1.2));
      c.restore();
      /* きらきら */
      if (u < 1.2) {
        c.fillStyle = 'rgba(255,240,170,' + (1 - u / 1.2).toFixed(3) + ')';
        for (let k = 0; k < 5; k++) { const an = k * 1.26 + u * 2; star(c, x + Math.cos(an) * r * (1.3 + u), y + Math.sin(an) * r * (1.3 + u), r * 0.22, an); }
      }
    }
  };
  /* 夕暮れ（余韻）に出す、スタンプ帳ぜんぶ */
  FX.drawBoard = function (c, a) {
    if (a < 0.01) return;
    const ids = P.STAMPS, n = ids.length, cols = 12;
    const r = Math.max(12, Math.min(V.W * 0.019, V.H * 0.026));
    const gap = r * 2.35;
    c.save(); c.globalAlpha = a;
    const w = cols * gap + r * 0.6, h = Math.ceil(n / cols) * gap + r * 0.6;
    c.fillStyle = 'rgba(30,34,60,0.35)';
    c.beginPath(); U.rrect(c, 10, 10, w, h, r * 0.8); c.fill();
    for (let i = 0; i < n; i++) {
      const x = 10 + r * 0.3 + gap * (i % cols) + gap / 2, y = 10 + r * 0.3 + gap * Math.floor(i / cols) + gap / 2;
      const id = ids[i], now = (P.cnt[id] || 0) > 0;
      badge(c, id, x, y, r, !!P.have[id], now ? 0.4 + 0.3 * Math.sin(GC.game.t * 3 + i) : 0);
    }
    c.restore();
  };
  void tmp;
})(window);
