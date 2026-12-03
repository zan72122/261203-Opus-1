/* はしご車の放水 — はしご車（30m級。キャブ・車体・シャッター・車輪・アウトリガー・ターンテーブル・
   5段のはしご・起伏シリンダー・バスケット・放水銃・隊員・赤色灯・ホース・カラーコーン）
   車は横向き（運転席が右）。手前の側面は奥行き ZT の縦の面。はしごは車のまんなかの面にある。 */
(function (g) {
  'use strict';
  var HS = g.HS, U = HS.U, cam = HS.cam, V = HS.view, SK = HS.sky, GR = HS.ground;
  var T = HS.truck = {};
  var D = U.D2R;
  var o = {}, o2 = {}, o3 = {}, o4 = {};

  /* ---- 寸法（m） ---- */
  var XF = T.XF = -5.5;          /* キャブの前の面 */
  var LEN = 10.2;                 /* 全長 */
  var ZT = T.ZT = 24;             /* 手前の側面の奥行き */
  var WID = 2.49;                 /* 車幅 */
  var ZL = T.ZL = ZT + 0.72;      /* はしごの手前の側桁の奥行き */
  var LS = 9.25;                  /* はしご1段の長さ */
  var NSEC = 5;
  var EXT_MAX = 5.25;             /* 1段あたりの最大の伸び（全長 ≒ 30m） */
  var PIVOT = { lx: 9.15, y: 3.18 };  /* 起伏の支点（前からの距離、高さ） */
  var REST = -1.6 * D;            /* 格納のときの角度 */
  var JACK = [3.05, 9.55];        /* アウトリガーの位置（前からの距離） */
  var JACK_OUT = 1.35;            /* 横への張り出し */
  var WHEEL = [{ lx: 1.4, r: 0.49 }, { lx: 6.3, r: 0.49 }];

  /* 色（もとの色） */
  var RED = [0.80, 0.07, 0.08], RED_D = [0.58, 0.05, 0.06], WHITE = [0.94, 0.94, 0.92], SILVER = [0.74, 0.76, 0.78],
    ALU = [0.80, 0.81, 0.82], DARK = [0.10, 0.10, 0.11], TIRE = [0.09, 0.09, 0.10], GLASS = [0.16, 0.20, 0.26],
    CHROME = [0.86, 0.88, 0.90], NAVY = [0.13, 0.16, 0.26], SKIN = [0.86, 0.66, 0.52];

  /* ---- 動きの状態 ---- */
  T.reset = function () {
    T.beam = 0;        /* アウトリガーの張り出し 0..1 */
    T.jack = 0;        /* ジャッキの接地・持ち上げ 0..1 */
    T.ang = REST;      /* はしごの角度 */
    T.ext = 0;         /* 伸び 0..1 */
    T.hose = 0;        /* ホースのふくらみ 0..1 */
    T.beacon = 0;      /* 赤色灯の回転 */
    T.beaconOn = 0;
    T.work = 0;        /* 作業灯 0..1 */
    T.op = 0;          /* 隊員が操作台に立つ 0..1 */
    T.aimYaw = 0; T.aimPitch = 12 * D;   /* 放水銃の向き */
    T.nozzleOpen = 0;
    T.t = 0;
    /* 遊びのための状態 */
    T.lad = 0;         /* はしごの段階 0（しまう）..1（起きる）..4（いちばん伸びる） */
    T.tilt = 0;        /* 車の傾き（ジャッキなしではしごを上げたとき）rad */
    T.dust = 0;        /* 車のよごれ 0..1 */
    T.wet = 0;         /* 車のぬれ 0..1 */
    T.shine = 0;       /* ピカピカの光 0..1 */
    T.gloss = 0;       /* 洗ったあとのつや 0..1 */
    T.smoke = 0;       /* 油圧が熱くなって出る湯気 0..1 */
    T.umb = 0;         /* 地上の隊員の傘 0..1 */
    T.wave = 0;        /* 地上の隊員が手をふる残り時間 */
    T.shake = 0;       /* 放水銃のふるえ */
    T.hosePop = 0;     /* 送水口のホースが外れている 0..1 */
    T.coneFall = [0, 0, 0, 0];
    T.flag = 0;        /* バスケットの隊員が旗をふる */
  };
  T.reset();

  T.lift = function () { return 0.07 * U.smooth(T.jack * 1.4 - 0.4); };
  /* 前からの距離 lx → 世界の x */
  function X(lx) { return XF - lx; }
  T.X = X;
  /* はしごの支点（世界） */
  T.pivot = function () { return { x: X(PIVOT.lx), y: PIVOT.y + T.lift() }; };
  T.len = function () { return LS + (NSEC - 1) * EXT_MAX * T.ext; };
  /* はしごの先（いちばん上の段の先）と、バスケットの床の位置 */
  T.tip = function () {
    var p = T.pivot(), L = T.len() - 0.35, c = Math.cos(T.ang), s = Math.sin(T.ang);
    return { x: p.x + c * L, y: p.y + s * L };
  };
  T.basket = function () {
    var tp = T.tip();
    return { x0: tp.x + 0.05, x1: tp.x + 1.35, y: tp.y - 0.62 };
  };
  /* 放水銃の口（世界の座標）と向き */
  T.nozzle = function () {
    var b = T.basket(), cy = Math.cos(T.aimYaw), sy = Math.sin(T.aimYaw), cp = Math.cos(T.aimPitch), sp = Math.sin(T.aimPitch);
    var L = 0.75, bx = b.x1 + 0.05, by = b.y + 1.12;
    var n = { x: bx + L * cp * cy, y: by + L * sp, z: ZT + WID * 0.5 - 0.35 - L * cp * sy, dx: cp * cy, dy: sp, dz: -cp * sy, bx: bx, by: by };
    /* 車が傾いているときは、口の位置と向きも回す */
    if (Math.abs(T.tilt) > 1e-4) {
      var c = Math.cos(T.tilt), s = Math.sin(T.tilt), px = TILT_P.x, qx = n.x - px, qy = n.y, dx = n.dx, dy = n.dy;
      n.x = px + c * qx - s * qy; n.y = s * qx + c * qy;
      n.dx = c * dx - s * dy; n.dy = s * dx + c * dy;
    }
    return n;
  };
  /* 傾くときの支点：前輪が地面につくところ */
  var TILT_P = { x: XF - 1.4, y: 0 };
  T.TILT_P = TILT_P;

  /* ========== 描画 ========== */
  /* lx（前からの距離、後ろへ +）と y で描く面：奥行き z */
  function body(ctx, z) {
    cam.plane(ctx, z);
    ctx.translate(XF, T.lift());
    ctx.scale(-1, 1);
  }
  function rect(ctx, x, y, w, h) { ctx.fillRect(x, y, w, h); }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  /* 側面（カメラ向き）の色、上が空の映りこみで少し明るいグラデーション */
  function sideGrad(ctx, base, y0, y1, gloss) {
    var c = SK.lit(base, 0, 0, -1), hi = U.mix3(c, SK.cols[2], gloss || 0.22), lo = U.mul3(c, [0.86, 0.86, 0.88]);
    var gr = ctx.createLinearGradient(0, y1, 0, y0);
    gr.addColorStop(0, U.css(hi)); gr.addColorStop(0.35, U.css(c)); gr.addColorStop(1, U.css(lo));
    return gr;
  }
  function F(base, occ) { return SK.front(base, occ); }

  /* --- 車輪 --- */
  function wheel(ctx, w, front) {
    var lx = w.lx, r = w.r, cy = r - 0.015;
    ctx.save(); ctx.translate(lx, cy);
    ctx.fillStyle = F(TIRE, 0.9);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, U.TAU); ctx.fill();
    ctx.strokeStyle = U.css(SK.lit([0.2, 0.2, 0.21], 0, 0.6, -0.8)); ctx.lineWidth = 0.025;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.92, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    /* ホイール（銀色、穴が8つ） */
    var wr = r * 0.6;
    ctx.fillStyle = F(front ? SILVER : [0.62, 0.64, 0.66]);
    ctx.beginPath(); ctx.arc(0, 0, wr, 0, U.TAU); ctx.fill();
    ctx.fillStyle = F([0.30, 0.31, 0.33]);
    for (var i = 0; i < 8; i++) {
      var a = i * U.TAU / 8 + 0.2;
      ctx.beginPath(); ctx.ellipse(Math.cos(a) * wr * 0.66, Math.sin(a) * wr * 0.66, wr * 0.15, wr * 0.09, a, 0, U.TAU); ctx.fill();
    }
    ctx.fillStyle = F(front ? CHROME : [0.5, 0.52, 0.54]);
    ctx.beginPath(); ctx.arc(0, 0, wr * (front ? 0.38 : 0.3), 0, U.TAU); ctx.fill();
    ctx.fillStyle = F([0.35, 0.36, 0.38]);
    for (var k = 0; k < 8; k++) { var b = k * U.TAU / 8; ctx.beginPath(); ctx.arc(Math.cos(b) * wr * 0.27, Math.sin(b) * wr * 0.27, 0.017, 0, U.TAU); ctx.fill(); }
    ctx.restore();
  }

  /* --- アウトリガー（手前のものは前に張り出す。奥のものは向こうへ） --- */
  function outrigger(ctx, lx, near) {
    var ext = T.beam * JACK_OUT, lift = T.lift();
    var zIn = near ? ZT + 0.2 : ZT + WID - 0.2, zOut = near ? ZT - ext : ZT + WID + ext;
    var x0 = X(lx) - 0.16, x1 = X(lx) + 0.16, y0 = 0.72 + lift, y1 = 0.98 + lift;
    if (ext > 0.02) {
      /* 箱型のはり：見える面（手前・上・右） */
      var zf = near ? zOut : zIn, zb = near ? zIn : zOut;
      var cRed = RED, cTop = SK.litCss(cRed, 0, 1, 0), cFront = F(cRed), cSide = SK.litCss(cRed, 1, 0, 0, 0.8);
      cam.P(x0, y1, zf, o); cam.P(x1, y1, zf, o2); cam.P(x1, y1, zb, o3); cam.P(x0, y1, zb, o4);
      cam.screen(ctx);
      ctx.fillStyle = cTop;
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o2.x, o2.y); ctx.lineTo(o3.x, o3.y); ctx.lineTo(o4.x, o4.y); ctx.fill();
      cam.P(x1, y0, zf, o); cam.P(x1, y1, zf, o2); cam.P(x1, y1, zb, o3); cam.P(x1, y0, zb, o4);
      ctx.fillStyle = cSide;
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o2.x, o2.y); ctx.lineTo(o3.x, o3.y); ctx.lineTo(o4.x, o4.y); ctx.fill();
      /* 白黒のしま（張り出しの注意） */
      cam.plane(ctx, zf);
      ctx.fillStyle = cFront; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    /* ジャッキ：外の筒（赤）と、下へ伸びる中の筒（銀）、足の皿 */
    var zj = near ? zOut + 0.18 : zOut - 0.18;
    cam.plane(ctx, zj);
    var jx = X(lx), padY = 0.02, top = y1 + 0.18;
    var rodLen = U.lerp(0.25, top - 0.62 - padY - 0.05, T.jack);
    ctx.fillStyle = F([0.85, 0.12, 0.10]);
    ctx.fillRect(jx - 0.12, top - 0.62, 0.24, 0.62);
    ctx.fillStyle = F([0.95, 0.95, 0.93]);
    ctx.fillRect(jx - 0.12, top - 0.18, 0.24, 0.06);
    ctx.fillStyle = F(CHROME);
    ctx.fillRect(jx - 0.065, top - 0.62 - rodLen, 0.13, rodLen);
    var py = top - 0.62 - rodLen;
    ctx.fillStyle = F([0.22, 0.22, 0.24]);
    ctx.fillRect(jx - 0.24, py - 0.05, 0.48, 0.07);
  }
  /* 敷板の影 */
  function jackShadows(ctx) {
    if (T.beam < 0.05) return;
    cam.screen(ctx);
    for (var i = 0; i < 2; i++) {
      var lx = JACK[i], zj = ZT - T.beam * JACK_OUT + 0.18;
      GR.contact(ctx, X(lx), zj, 0.42, 0.42, 0.45 * T.jack);
    }
  }

  /* --- キャブの正面（少しだけ見える） --- */
  function cabFront(ctx) {
    var lift = T.lift(), x = XF, z0 = ZT, z1 = ZT + WID;
    if (cam.ex <= x) return;
    cam.screen(ctx);
    function quad(y0, y1, za, zb, css) {
      cam.P(x, y0 + lift, za, o); cam.P(x, y1 + lift, za, o2); cam.P(x, y1 + lift, zb, o3); cam.P(x, y0 + lift, zb, o4);
      ctx.fillStyle = css; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o2.x, o2.y); ctx.lineTo(o3.x, o3.y); ctx.lineTo(o4.x, o4.y); ctx.fill();
    }
    var nf = [1, 0, 0];
    quad(0.55, 2.98, z0, z1, SK.litCss(RED, nf[0], nf[1], nf[2]));
    quad(1.82, 2.72, z0 + 0.12, z1 - 0.12, U.css(U.mix3(SK.lit(GLASS, 1, 0, 0), SK.cols[2], 0.3)));
    quad(0.42, 0.78, z0 - 0.02, z1 + 0.02, SK.litCss(SILVER, 1, 0, 0));
    quad(0.9, 1.55, z0 + 0.5, z1 - 0.5, SK.litCss(DARK, 1, 0, 0));
    quad(1.05, 1.25, z0 + 0.1, z0 + 0.42, SK.litCss([0.95, 0.95, 0.9], 1, 0, 0));
    quad(1.05, 1.25, z1 - 0.42, z1 - 0.1, SK.litCss([0.95, 0.95, 0.9], 1, 0, 0));
  }

  /* --- キャブと車体の側面 --- */
  function drawBody(ctx, lod) {
    body(ctx, ZT);
    var i;
    /* 車体の下（シャシー、暗い） */
    ctx.fillStyle = F(DARK, 0.6);
    ctx.fillRect(0.6, 0.42, 9.2, 0.42);
    /* 燃料タンク */
    ctx.fillStyle = F([0.62, 0.63, 0.64], 0.8);
    rr(ctx, 2.35, 0.36, 0.62, 0.4, 0.08); ctx.fill();

    /* ===== 後ろの車体（装備の箱） ===== */
    var by0 = 0.78, by1 = 2.42;
    ctx.fillStyle = sideGrad(ctx, RED, by0, by1);
    ctx.fillRect(2.62, by0, LEN - 2.62, by1 - by0);
    /* 車輪のアーチ（後ろ） */
    ctx.fillStyle = F(DARK, 0.4);
    ctx.beginPath(); ctx.arc(WHEEL[1].lx, 0.5, 0.74, Math.PI, 0, true); ctx.lineTo(WHEEL[1].lx + 0.74, by0); ctx.lineTo(WHEEL[1].lx - 0.74, by0); ctx.fill();
    ctx.fillStyle = F([0.10, 0.10, 0.11], 0.5);
    ctx.beginPath(); ctx.arc(WHEEL[1].lx, 0.5, 0.74, Math.PI, 0, false); ctx.lineTo(WHEEL[1].lx + 0.74, by0 - 0.01); ctx.closePath(); ctx.fill();
    /* シャッター（アルミのすじ） */
    var shutters = [[3.45, 5.45], [7.2, 9.1]];
    for (i = 0; i < shutters.length; i++) {
      var s0 = shutters[i][0], s1 = shutters[i][1], sy0 = 0.92, sy1 = 2.28;
      ctx.fillStyle = sideGrad(ctx, ALU, sy0, sy1, 0.35);
      ctx.fillRect(s0, sy0, s1 - s0, sy1 - sy0);
      if (lod > 0) {
        ctx.fillStyle = F([0.52, 0.54, 0.56]);
        for (var k = sy0 + 0.06; k < sy1; k += 0.065) ctx.fillRect(s0, k, s1 - s0, 0.012);
      }
      ctx.fillStyle = F([0.35, 0.36, 0.38]);
      ctx.fillRect(s0 + (s1 - s0) * 0.5 - 0.16, sy0 + 0.04, 0.32, 0.05);
      ctx.strokeStyle = F(RED_D); ctx.lineWidth = 0.035;
      ctx.strokeRect(s0, sy0, s1 - s0, sy1 - sy0);
    }
    /* 後輪の上の箱 */
    ctx.fillStyle = F(RED_D, 0.95);
    ctx.fillRect(5.6, 1.33, 1.42, 0.03);
    /* 白い線（車体のふち） */
    ctx.fillStyle = F(WHITE);
    ctx.fillRect(2.62, 2.30, LEN - 2.62, 0.07);
    ctx.fillRect(2.62, 0.80, LEN - 2.62, 0.05);
    /* 下のステップ（銀） */
    ctx.fillStyle = F(SILVER);
    ctx.fillRect(7.15, 0.62, 2.05, 0.12);
    ctx.fillRect(9.3, 0.55, 0.9, 0.1);
    /* 送水口は T.drawHoses で（ホースといっしょに） */
    /* 後ろの赤色灯・反射板 */
    ctx.fillStyle = F([0.9, 0.2, 0.1]);
    ctx.fillRect(LEN - 0.06, 0.95, 0.06, 0.32);

    /* ===== キャブ（ダブルキャブ） ===== */
    var c0 = 0, c1 = 2.62, cy0 = 0.55, cy1 = 2.98;
    ctx.fillStyle = sideGrad(ctx, RED, cy0, cy1, 0.28);
    ctx.beginPath();
    ctx.moveTo(c0, cy0); ctx.lineTo(c0, cy1 - 0.15); ctx.quadraticCurveTo(c0 + 0.02, cy1, c0 + 0.18, cy1);
    ctx.lineTo(c1, cy1); ctx.lineTo(c1, cy0); ctx.closePath(); ctx.fill();
    /* 前輪のアーチ */
    ctx.fillStyle = F([0.07, 0.07, 0.08], 0.5);
    ctx.beginPath(); ctx.arc(WHEEL[0].lx, 0.5, 0.66, Math.PI, 0, false); ctx.lineTo(WHEEL[0].lx + 0.66, cy0 - 0.01); ctx.closePath(); ctx.fill();
    ctx.fillStyle = F(RED_D);
    ctx.beginPath(); ctx.arc(WHEEL[0].lx, 0.5, 0.7, Math.PI, 0, true); ctx.arc(WHEEL[0].lx, 0.5, 0.66, 0, Math.PI, false); ctx.fill();
    /* 窓（空が映る）。運転席・後席 */
    var glass = U.mix3(SK.lit(GLASS, 0, 0, -1), SK.cols[3], 0.42);
    var win = [[0.14, 1.12, 1.78, 2.72], [1.28, 2.42, 1.86, 2.72]];
    for (i = 0; i < win.length; i++) {
      var w = win[i], gr = ctx.createLinearGradient(w[0], w[3], w[1], w[2]);
      gr.addColorStop(0, U.css(U.mix3(glass, [1, 1, 1], 0.18))); gr.addColorStop(0.5, U.css(glass)); gr.addColorStop(1, U.css(U.mul3(glass, [0.8, 0.8, 0.85])));
      ctx.fillStyle = gr;
      rr(ctx, w[0], w[2], w[1] - w[0], w[3] - w[2], 0.06); ctx.fill();
      /* 映りこみのななめの光 */
      ctx.fillStyle = 'rgba(255,255,255,' + (0.12 * SK.sunI).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(w[0] + 0.15, w[3]); ctx.lineTo(w[0] + 0.42, w[3]); ctx.lineTo(w[0] + 0.12, w[2]); ctx.lineTo(w[0], w[2] + 0.12); ctx.fill();
    }
    /* 窓の中の隊員の頭（運転席）—うっすら */
    ctx.fillStyle = 'rgba(30,34,44,0.35)';
    ctx.beginPath(); ctx.arc(0.72, 2.18, 0.15, 0, U.TAU); ctx.fill();
    /* ドアのすき間・取っ手 */
    ctx.strokeStyle = F(RED_D); ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.moveTo(0.06, 0.72); ctx.lineTo(1.2, 0.72); ctx.lineTo(1.2, 2.84);
    ctx.moveTo(1.22, 0.72); ctx.lineTo(2.5, 0.72); ctx.lineTo(2.5, 2.84);
    ctx.stroke();
    ctx.fillStyle = F(CHROME);
    ctx.fillRect(0.92, 1.62, 0.16, 0.04); ctx.fillRect(2.22, 1.62, 0.16, 0.04);
    /* 白い線（キャブ） */
    ctx.fillStyle = F(WHITE);
    ctx.fillRect(0, 1.45, c1, 0.08);
    /* 乗るためのステップ */
    ctx.fillStyle = F(SILVER);
    ctx.fillRect(0.25, 0.52, 0.8, 0.09); ctx.fillRect(1.45, 0.52, 0.85, 0.09);
    /* 前のバンパー */
    ctx.fillStyle = F(SILVER);
    ctx.fillRect(-0.06, 0.42, 0.42, 0.36);
    /* サイドミラー（前に張り出す） */
    ctx.strokeStyle = F([0.15, 0.15, 0.16]); ctx.lineWidth = 0.04;
    ctx.beginPath(); ctx.moveTo(0.05, 2.45); ctx.lineTo(-0.32, 2.5); ctx.moveTo(0.05, 1.95); ctx.lineTo(-0.32, 1.95); ctx.stroke();
    ctx.fillStyle = F([0.14, 0.14, 0.15]);
    rr(ctx, -0.42, 1.88, 0.16, 0.66, 0.04); ctx.fill();
    /* 屋根の赤色灯（ライトバー）とサイレン */
    ctx.fillStyle = F([0.2, 0.2, 0.22]);
    ctx.fillRect(0.12, cy1, 1.65, 0.07);
    var on = T.beaconOn, ph = T.beacon;
    for (i = 0; i < 4; i++) {
      var lx0 = 0.18 + i * 0.4, flash = on * Math.pow(Math.max(0, Math.cos(ph * 2 + (i % 2) * Math.PI)), 6);
      ctx.fillStyle = U.css(U.mix3(SK.lit([0.62, 0.06, 0.06], 0, 0, -1), [1, 0.35, 0.3], flash));
      rr(ctx, lx0, cy1 + 0.06, 0.34, 0.17, 0.05); ctx.fill();
    }
    ctx.fillStyle = F([0.30, 0.30, 0.32]);
    ctx.fillRect(1.9, cy1, 0.36, 0.2);
    /* はしご台（キャブの上のはしごの受け） */
    ctx.fillStyle = F([0.25, 0.25, 0.27]);
    ctx.fillRect(2.15, cy1, 0.1, 0.42);
    ctx.fillRect(1.95, cy1 + 0.36, 0.5, 0.07);

    /* ===== 車輪 ===== */
    wheel(ctx, WHEEL[0], true);
    wheel(ctx, WHEEL[1], false);
    /* 泥よけ */
    ctx.fillStyle = F([0.08, 0.08, 0.09]);
    ctx.fillRect(WHEEL[1].lx + 0.62, 0.2, 0.05, 0.6);
    bodyFx(ctx);
  }

  /* よごれ・ぬれ・つや・ピカピカ（車体の側面の上に重ねる） */
  var specks = null, drips = null, stars = null;
  function makeFx() {
    var r = U.rng(5252), i;
    specks = [];
    for (i = 0; i < 220; i++) {
      var y = 0.45 + Math.pow(r(), 2.6) * 2.2, lx = r.range(0.1, LEN - 0.1);
      if (lx < 2.62 && y > 2.9) continue;
      specks.push([lx, y, r.range(0.02, 0.06) * (1.4 - 0.5 * U.sat((y - 0.45) / 2)), r.range(0.4, 1)]);
    }
    drips = [];
    for (i = 0; i < 30; i++) drips.push([r.range(0.2, LEN - 0.2), r(), r.range(0.25, 0.5), r.range(1.4, 2.4)]);
    stars = [];
    for (i = 0; i < 14; i++) stars.push([r.range(0.3, LEN - 0.4), r.range(0.9, 2.7), r(), r.range(0.12, 0.22)]);
  }
  function star4(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y - s);
    ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y + s); ctx.fill();
  }
  T.star4 = star4;
  function bodyFx(ctx) {
    if (!specks) makeFx();
    var i, t = T.t;
    if (T.dust > 0.02) {
      ctx.fillStyle = 'rgba(122,98,66,1)';
      for (i = 0; i < specks.length; i++) {
        var q = specks[i];
        if (q[3] > T.dust * 1.15) continue;
        ctx.globalAlpha = 0.5 * U.sat(T.dust * 1.6) * q[3];
        ctx.beginPath(); ctx.arc(q[0], q[1], q[2], 0, U.TAU); ctx.fill();
      }
      /* 下のほうの、うすい泥のくもり */
      var dg = ctx.createLinearGradient(0, 0.4, 0, 1.6);
      dg.addColorStop(0, 'rgba(120,96,64,' + (0.32 * T.dust).toFixed(3) + ')'); dg.addColorStop(1, 'rgba(120,96,64,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = dg; ctx.fillRect(0, 0.4, LEN, 1.2);
    }
    if (T.gloss > 0.02 || T.wet > 0.02) {
      /* つや：空の光の帯 */
      var gk = Math.max(T.gloss * 0.6, T.wet);
      var gg = ctx.createLinearGradient(0, 2.4, 0, 1.5);
      gg.addColorStop(0, 'rgba(255,255,255,' + (0.28 * gk * (0.4 + 0.6 * SK.sunI)).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = gg; ctx.fillRect(0.05, 1.5, LEN - 0.1, 0.9);
    }
    if (T.wet > 0.02) {
      /* たれていく水のすじ */
      ctx.strokeStyle = 'rgba(235,245,255,1)'; ctx.lineCap = 'round';
      for (i = 0; i < drips.length; i++) {
        var d = drips[i], u = (t * d[2] + d[1]) % 1, y0 = d[3] - u * (d[3] - 0.5);
        ctx.globalAlpha = 0.55 * T.wet * (1 - u);
        ctx.lineWidth = 0.035;
        ctx.beginPath(); ctx.moveTo(d[0], y0 + 0.22); ctx.lineTo(d[0], y0); ctx.stroke();
        ctx.beginPath(); ctx.arc(d[0], y0, 0.035, 0, U.TAU); ctx.fillStyle = 'rgba(240,248,255,1)'; ctx.fill();
      }
    }
    if (T.shine > 0.02) {
      ctx.fillStyle = 'rgba(255,255,250,1)';
      for (i = 0; i < stars.length; i++) {
        var st = stars[i], tw = Math.max(0, Math.sin(t * 2.6 + st[2] * 20));
        ctx.globalAlpha = T.shine * tw;
        star4(ctx, st[0], st[1], st[3] * (0.5 + tw * 0.8));
      }
    }
    ctx.globalAlpha = 1;
  }

  /* --- ターンテーブルと操作台 --- */
  function drawTurntable(ctx) {
    body(ctx, ZT + 0.32);
    var y0 = 2.42;
    ctx.fillStyle = F([0.20, 0.20, 0.22]);
    ctx.fillRect(6.9, y0, 3.2, 0.14);
    ctx.fillStyle = sideGrad(ctx, RED, y0 + 0.14, y0 + 0.62, 0.3);
    ctx.fillRect(7.15, y0 + 0.14, 2.75, 0.48);
    ctx.fillStyle = F(WHITE);
    ctx.fillRect(7.15, y0 + 0.5, 2.75, 0.04);
    /* 操作台（後ろ）と手すり */
    ctx.fillStyle = F([0.30, 0.31, 0.33]);
    ctx.fillRect(9.55, y0 + 0.62, 0.45, 0.62);
    ctx.fillStyle = F([0.12, 0.12, 0.13]);
    ctx.fillRect(9.6, y0 + 1.04, 0.35, 0.16);
    ctx.fillStyle = U.css([0.3, 1.0, 0.4], 0.6 + 0.4 * T.op);
    ctx.fillRect(9.65, y0 + 1.08, 0.06, 0.05);
    ctx.fillStyle = U.css([1.0, 0.75, 0.2], 0.5 + 0.5 * T.op);
    ctx.fillRect(9.78, y0 + 1.08, 0.06, 0.05);
    ctx.strokeStyle = F(SILVER); ctx.lineWidth = 0.045;
    ctx.beginPath(); ctx.moveTo(10.15, y0 + 0.1); ctx.lineTo(10.15, y0 + 1.15); ctx.lineTo(9.45, y0 + 1.15); ctx.stroke();
    /* 黄色の回転灯（作業中） */
    var fl = T.beaconOn * Math.pow(Math.max(0, Math.cos(T.beacon * 1.6 + 1)), 5);
    ctx.fillStyle = U.css(U.mix3(SK.lit([0.7, 0.45, 0.05], 0, 0, -1), [1, 0.85, 0.3], fl));
    rr(ctx, 7.25, y0 + 0.62, 0.16, 0.2, 0.05); ctx.fill();
  }
  /* 油圧が熱くなったときの白い湯気（ふわふわ上がる） */
  function drawSmoke(ctx) {
    if (T.smoke < 0.02) return;
    cam.screen(ctx);
    var lift = T.lift();
    /* もくもく：明るい背景でも見えるように、ふちを少し灰色に */
    for (var i = 0; i < 9; i++) {
      var u = (T.t * 0.32 + i / 9) % 1;
      cam.P(X(8.3) + Math.sin(i * 2.3 + T.t) * 0.35 + u * 0.9, 3.1 + lift + u * 3.0, ZT + 0.3, o);
      var r = (0.35 + u * 0.95) * o.s * (0.6 + 0.4 * T.smoke);
      var a = Math.min(1, 0.95 * T.smoke * (1 - u) * U.sstep(0, 0.12, u));
      var gr = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
      gr.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')');
      gr.addColorStop(0.55, 'rgba(244,246,250,' + (a * 0.85).toFixed(3) + ')');
      gr.addColorStop(0.8, 'rgba(160,168,182,' + (a * 0.35).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(160,168,182,0)');
      ctx.fillStyle = gr; ctx.fillRect(o.x - r, o.y - r, r * 2, r * 2);
    }
  }
  T.smokePos = function () { return { x: X(8.3) + 0.3, y: 3.9 + T.lift(), z: ZT + 0.3 }; };

  /* はしごの根元の台（支点の左右の板）—はしごの面に描く */
  function drawBracket(ctx) {
    body(ctx, ZL - 0.05);
    var py = PIVOT.y, y0 = 2.98;
    ctx.fillStyle = sideGrad(ctx, RED, y0, py + 0.32, 0.3);
    ctx.beginPath();
    ctx.moveTo(8.25, y0); ctx.lineTo(8.55, py + 0.1); ctx.lineTo(PIVOT.lx, py + 0.32); ctx.lineTo(PIVOT.lx + 0.42, py + 0.1); ctx.lineTo(PIVOT.lx + 0.5, y0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = F(DARK);
    ctx.beginPath(); ctx.arc(PIVOT.lx, py, 0.1, 0, U.TAU); ctx.fill();
    ctx.fillStyle = F(CHROME);
    ctx.beginPath(); ctx.arc(PIVOT.lx, py, 0.05, 0, U.TAU); ctx.fill();
  }

  /* --- 起伏シリンダー --- */
  var CYL_B = { lx: 7.95, y: 2.95 };
  var CYL_D = 2.55, CYL_OFF = -0.38;
  function cylinderPts() {
    var p = T.pivot(), c = Math.cos(T.ang), s = Math.sin(T.ang);
    var ax = p.x + c * CYL_D + s * -CYL_OFF * -1, ay = p.y + s * CYL_D - c * -CYL_OFF * -1;
    /* 下へずらす：法線（-s, c）の逆向き */
    ax = p.x + c * CYL_D + s * 0.38; ay = p.y + s * CYL_D - c * 0.38;
    return { bx: X(CYL_B.lx), by: CYL_B.y + T.lift(), ax: ax, ay: ay };
  }
  function drawCylinder(ctx) {
    cam.plane(ctx, ZL - 0.18);
    var q = cylinderPts(), dx = q.ax - q.bx, dy = q.ay - q.by, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    var barrel = 1.5;
    ctx.save(); ctx.translate(q.bx, q.by); ctx.rotate(a);
    /* ロッド（めっき） */
    var gr = ctx.createLinearGradient(0, -0.07, 0, 0.07);
    gr.addColorStop(0, F([0.6, 0.62, 0.65])); gr.addColorStop(0.4, F([1, 1, 1])); gr.addColorStop(1, F([0.5, 0.52, 0.55]));
    ctx.fillStyle = gr; ctx.fillRect(barrel - 0.1, -0.065, L - barrel + 0.1, 0.13);
    /* 筒（赤） */
    var g2 = ctx.createLinearGradient(0, -0.15, 0, 0.15);
    g2.addColorStop(0, F(RED_D)); g2.addColorStop(0.45, SK.litCss(RED, 0, 0.5, -0.8)); g2.addColorStop(1, F(RED_D, 0.7));
    ctx.fillStyle = g2; rr(ctx, -0.12, -0.15, barrel + 0.12, 0.3, 0.06); ctx.fill();
    ctx.fillStyle = F(DARK); ctx.fillRect(barrel - 0.14, -0.155, 0.08, 0.31);
    ctx.restore();
    ctx.fillStyle = F(DARK);
    ctx.beginPath(); ctx.arc(q.bx, q.by, 0.09, 0, U.TAU); ctx.arc(q.ax, q.ay, 0.07, 0, U.TAU); ctx.fill();
  }

  /* --- はしご（5段、内側の段から描く。横から見ると格子のけた） --- */
  function drawLadder(ctx, lod) {
    var p = T.pivot(), c = Math.cos(T.ang), s = Math.sin(T.ang);
    var steps = (NSEC - 1) * EXT_MAX * T.ext / (NSEC - 1);
    for (var i = NSEC - 1; i >= 0; i--) {
      var z = ZL + i * 0.05;
      cam.plane(ctx, z);
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(T.ang);
      var a0 = -0.45 + i * steps + i * 0.02, a1 = a0 + LS - i * 0.06;
      var h = 0.74 - i * 0.075, y0 = -0.08 + i * 0.012;
      var shade = 1 - i * 0.05;
      var nTop = [0, 0.6, -0.8];
      /* 下の桁（手すりより太い） */
      ctx.fillStyle = SK.litCss(U.scale3(ALU, shade), -s * 0.3, c * 0.3, -0.95);
      ctx.fillRect(a0, y0, a1 - a0, 0.13 - i * 0.01);
      ctx.fillStyle = SK.litCss(U.scale3([0.55, 0.56, 0.58], shade), 0, -0.5, -0.8);
      ctx.fillRect(a0, y0, a1 - a0, 0.035);
      /* 上の手すり */
      ctx.fillStyle = SK.litCss(U.scale3(ALU, shade), nTop[0], nTop[1], nTop[2]);
      ctx.fillRect(a0, y0 + h - 0.055, a1 - a0, 0.055);
      /* 縦とななめの格子 */
      ctx.strokeStyle = SK.litCss(U.scale3([0.70, 0.71, 0.73], shade), 0, 0, -1);
      ctx.lineWidth = 0.032;
      ctx.beginPath();
      var n = Math.max(3, Math.round((a1 - a0) / 0.78)), dd = (a1 - a0) / n;
      for (var k = 0; k <= n; k++) {
        var xx = a0 + k * dd;
        ctx.moveTo(xx, y0 + 0.1); ctx.lineTo(xx, y0 + h - 0.04);
        if (k < n && lod > 0) { ctx.moveTo(xx, y0 + 0.1); ctx.lineTo(xx + dd, y0 + h - 0.04); }
      }
      ctx.stroke();
      /* 横木の端（踏みざん、0.3mごと） */
      if (lod > 1) {
        ctx.fillStyle = SK.litCss([0.45, 0.46, 0.48], 0, 0, -1);
        for (var r = a0 + 0.2; r < a1 - 0.1; r += 0.3) ctx.fillRect(r - 0.02, y0 + 0.04, 0.04, 0.05);
      }
      /* 先の赤い帯（段の目印） */
      ctx.fillStyle = F(RED);
      ctx.fillRect(a1 - 0.22, y0, 0.2, 0.13 - i * 0.01);
      ctx.restore();
    }
    /* はしごの先の金具 */
    cam.plane(ctx, ZL);
    var tp = T.tip();
    ctx.fillStyle = F([0.3, 0.31, 0.33]);
    ctx.save(); ctx.translate(tp.x, tp.y); ctx.rotate(T.ang);
    ctx.fillRect(-0.1, -0.08, 0.45, 0.5);
    ctx.restore();
  }

  /* --- バスケット（いつも水平）と放水銃・隊員 --- */
  function drawBasket(ctx, lod) {
    var b = T.basket(), tp = T.tip(), zB = ZL - 0.25;
    cam.plane(ctx, zB + 0.6);
    /* 奥の手すり（暗め） */
    ctx.strokeStyle = SK.litCss([0.55, 0.56, 0.58], 0, 0, -1, 0.8); ctx.lineWidth = 0.04;
    ctx.beginPath(); ctx.moveTo(b.x0, b.y + 1.05); ctx.lineTo(b.x1, b.y + 1.05); ctx.stroke();
    /* はしごの先とバスケットをつなぐ腕 */
    cam.plane(ctx, zB + 0.05);
    ctx.strokeStyle = F([0.35, 0.36, 0.38]); ctx.lineWidth = 0.12;
    ctx.beginPath(); ctx.moveTo(tp.x + 0.12, tp.y + 0.12); ctx.lineTo(b.x0 + 0.05, b.y + 0.15); ctx.stroke();
    /* 隊員（バスケットの中） */
    var nz = T.nozzle();
    var arm = T.flag > 0 ? 1.6 + 0.35 * Math.sin(T.t * 9) : Math.atan2(nz.dy, nz.dx);
    person(ctx, b.x0 + 0.62, b.y + 0.12, 1, arm, true);
    if (T.flag > 0) {
      /* 小さな旗をふる */
      var ax = b.x0 + 0.62 + 0.12 + Math.cos(arm - 0.35) * 0.56, ay = b.y + 0.12 + 1.3 + Math.sin(arm - 0.35) * 0.56;
      ctx.strokeStyle = F([0.3, 0.3, 0.32]); ctx.lineWidth = 0.03;
      ctx.beginPath(); ctx.moveTo(ax, ay - 0.1); ctx.lineTo(ax, ay + 0.7); ctx.stroke();
      var wv = Math.sin(T.t * 9) * 0.08;
      ctx.fillStyle = F([0.98, 0.84, 0.18]);
      ctx.beginPath(); ctx.moveTo(ax, ay + 0.7); ctx.quadraticCurveTo(ax + 0.25, ay + 0.62 + wv, ax + 0.5, ay + 0.66 + wv); ctx.lineTo(ax + 0.48, ay + 0.36 + wv); ctx.quadraticCurveTo(ax + 0.25, ay + 0.34 - wv, ax, ay + 0.4); ctx.fill();
    }
    /* 放水銃 */
    cam.plane(ctx, zB + 0.1);
    var L = 0.75, apc = Math.cos(T.aimPitch) * Math.cos(T.aimYaw);
    ctx.save(); ctx.translate(nz.bx, nz.by);
    ctx.fillStyle = F([0.30, 0.31, 0.33]);
    ctx.fillRect(-0.06, -0.62, 0.12, 0.6);
    if (apc < 0) ctx.scale(-1, 1);
    ctx.rotate(Math.atan2(Math.sin(T.aimPitch), Math.max(0.2, Math.abs(apc))));
    var len = L * Math.max(0.35, Math.hypot(apc, Math.sin(T.aimPitch)));
    ctx.fillStyle = F([0.78, 0.10, 0.10]);
    rr(ctx, -0.12, -0.1, 0.3, 0.2, 0.05); ctx.fill();
    var gn = ctx.createLinearGradient(0, -0.06, 0, 0.06);
    gn.addColorStop(0, F([0.6, 0.6, 0.62])); gn.addColorStop(0.45, F([0.98, 0.98, 0.96])); gn.addColorStop(1, F([0.45, 0.46, 0.48]));
    ctx.fillStyle = gn;
    ctx.beginPath(); ctx.moveTo(0.1, -0.07); ctx.lineTo(len, -0.045); ctx.lineTo(len, 0.045); ctx.lineTo(0.1, 0.07); ctx.fill();
    ctx.fillStyle = F([0.2, 0.2, 0.22]);
    ctx.fillRect(len - 0.05, -0.055, 0.06, 0.11);
    ctx.restore();
    /* 手前の床と手すり・パネル */
    cam.plane(ctx, zB);
    ctx.fillStyle = F([0.25, 0.25, 0.27]);
    ctx.fillRect(b.x0, b.y, b.x1 - b.x0, 0.12);
    var pg = ctx.createLinearGradient(0, b.y + 0.1, 0, b.y + 0.62);
    pg.addColorStop(0, SK.litCss([0.88, 0.88, 0.86], 0, 0, -1)); pg.addColorStop(1, SK.litCss([0.96, 0.96, 0.94], 0, 0.3, -0.9));
    ctx.fillStyle = pg;
    ctx.fillRect(b.x0 + 0.03, b.y + 0.12, b.x1 - b.x0 - 0.06, 0.5);
    ctx.fillStyle = F(RED);
    ctx.fillRect(b.x0 + 0.03, b.y + 0.3, b.x1 - b.x0 - 0.06, 0.1);
    ctx.strokeStyle = F(SILVER); ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.moveTo(b.x0, b.y + 0.1); ctx.lineTo(b.x0, b.y + 1.05); ctx.lineTo(b.x1, b.y + 1.05); ctx.lineTo(b.x1, b.y + 0.1);
    ctx.moveTo(b.x0, b.y + 0.62); ctx.lineTo(b.x1, b.y + 0.62);
    ctx.moveTo((b.x0 + b.x1) * 0.5, b.y + 0.62); ctx.lineTo((b.x0 + b.x1) * 0.5, b.y + 1.05);
    ctx.stroke();
    /* 作業灯（夕方に点く） */
    ctx.fillStyle = F([0.2, 0.2, 0.22]);
    ctx.fillRect(b.x0 + 0.1, b.y + 1.05, 0.22, 0.12);
    ctx.fillStyle = U.css(U.mix3([0.7, 0.72, 0.75], [1, 0.97, 0.85], T.work));
    ctx.fillRect(b.x0 + 0.28, b.y + 1.07, 0.04, 0.08);
  }

  /* --- 隊員（紺の防火衣、反射の帯、銀のヘルメット） --- */
  function person(ctx, x, y, s, armA, inBasket) {
    var suit = SK.front(NAVY), band = SK.front([0.95, 0.92, 0.55]), helm = SK.litCss([0.88, 0.88, 0.86], -0.2, 0.5, -0.8);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (!inBasket) {
      ctx.fillStyle = suit;
      ctx.fillRect(-0.16, 0, 0.13, 0.82); ctx.fillRect(0.03, 0, 0.13, 0.82);
      ctx.fillStyle = F([0.1, 0.1, 0.1]);
      ctx.fillRect(-0.18, 0, 0.17, 0.1); ctx.fillRect(0.01, 0, 0.17, 0.1);
      ctx.fillStyle = band; ctx.fillRect(-0.16, 0.25, 0.32, 0.05);
    }
    /* 胴 */
    ctx.fillStyle = suit;
    rr(ctx, -0.2, 0.78, 0.4, 0.62, 0.08); ctx.fill();
    ctx.fillStyle = band; ctx.fillRect(-0.2, 0.92, 0.4, 0.05); ctx.fillRect(-0.2, 1.15, 0.4, 0.05);
    /* 腕（放水銃のほうへ） */
    ctx.save(); ctx.translate(0.12, 1.3); ctx.rotate(armA - 0.35);
    ctx.fillStyle = suit; rr(ctx, 0, -0.06, 0.52, 0.12, 0.05); ctx.fill();
    ctx.fillStyle = F([0.15, 0.15, 0.15]); ctx.beginPath(); ctx.arc(0.54, 0, 0.06, 0, U.TAU); ctx.fill();
    ctx.restore();
    /* 頭とヘルメット・しころ */
    ctx.fillStyle = F(SKIN);
    ctx.beginPath(); ctx.arc(0.02, 1.53, 0.11, 0, U.TAU); ctx.fill();
    ctx.fillStyle = F([0.85, 0.85, 0.83]);
    ctx.beginPath(); ctx.moveTo(-0.15, 1.56); ctx.lineTo(-0.17, 1.38); ctx.lineTo(-0.02, 1.42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = helm;
    ctx.beginPath(); ctx.arc(0.0, 1.57, 0.15, Math.PI * 1.0, Math.PI * 2.0, true); ctx.lineTo(0.19, 1.56); ctx.lineTo(-0.17, 1.56); ctx.fill();
    ctx.fillStyle = F([0.15, 0.15, 0.17]); ctx.fillRect(0.0, 1.5, 0.16, 0.06);
    ctx.fillStyle = F(RED); ctx.fillRect(-0.15, 1.6, 0.3, 0.03);
    ctx.restore();
  }
  var OPX = X(LEN + 0.55), OPZ = ZT - 0.9;
  T.OP = { x: OPX, z: OPZ };
  function drawOperator(ctx) {
    /* 車の後ろの地面に立って、はしごを見守る隊員（安全の係） */
    var z = OPZ;
    cam.plane(ctx, z);
    var x = OPX, a = U.lerp(-1.25, 0.55, T.op);
    if (T.umb > 0.05) a = U.lerp(a, 1.25, U.sat(T.umb * 2));
    if (T.wave > 0) a = 1.35 + 0.45 * Math.sin(T.t * 11);
    person(ctx, x, 0, 1, a, false);
    if (T.umb > 0.02) umbrella(ctx, x + 0.18, 1.3, U.easeOut(T.umb));
  }
  /* 黄色い傘（ひらくとき、ぽんと広がる） */
  function umbrella(ctx, x, y, k) {
    var top = y + 0.95, w = 0.85 * k, h = 0.42 * (0.3 + 0.7 * k);
    ctx.strokeStyle = F([0.25, 0.25, 0.27]); ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, top + 0.12); ctx.stroke();
    ctx.beginPath(); ctx.arc(x - 0.07, y, 0.07, 0, Math.PI, true); ctx.stroke();
    var c1 = SK.litCss([0.99, 0.80, 0.12], -0.3, 0.7, -0.6), c2 = SK.litCss([0.99, 0.62, 0.10], 0.2, 0.3, -0.9);
    var n = 6;
    for (var i = 0; i < n; i++) {
      var a0 = x - w + (2 * w) * i / n, a1 = x - w + (2 * w) * (i + 1) / n;
      ctx.fillStyle = i % 2 ? c2 : c1;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(a0, top - h * (1 - Math.pow((a0 - x) / Math.max(0.01, w), 2) * 0.15));
      ctx.quadraticCurveTo((a0 + a1) * 0.5, top - h - 0.09 * k, a1, top - h * (1 - Math.pow((a1 - x) / Math.max(0.01, w), 2) * 0.15));
      ctx.closePath(); ctx.fill();
    }
  }

  /* ---- 地面に寝ているホース（ポンプ車から送水口へ）。ふくらむと丸くなる ---- */
  var hoses = [];
  /* 送水口：車体の後ろの側面、高さ 0.95m に 2 口。ホースは口からこちらへ出て、たれ下がって地面へ */
  var INLET_Y = 0.95;
  T.initHoses = function () {
    hoses.length = 0;
    var r = U.rng(9);
    for (var h = 0; h < 2; h++) {
      var pts = [], x0 = -46, z0 = 14 + h * 2.6, xi = X(9.82 + h * 0.2), zi = ZT - 0.02;
      var xg = xi - 0.35 - h * 0.1, zg = zi - 0.95 - h * 0.2;   /* 地面に着くところ */
      for (var i = 0; i <= 40; i++) {
        var t = i / 40;
        var x = U.lerp(x0, xg - 0.9, t), z = U.lerp(z0, zg - 0.25, U.smooth(t));
        z += Math.sin(t * 7 + h * 2) * 0.6 * (1 - t) + r.range(-0.05, 0.05);
        pts.push([x, z]);
      }
      pts.push([xg - 0.4, zg - 0.08]);
      pts.push([xg, zg]);
      /* 口から地面までの、ゆるい S 字（3次ベジェ） */
      var P0 = [xi, INLET_Y, zi - 0.08], P1 = [xi, INLET_Y, zi - 0.5], P2 = [xg + 0.15, 0.02, zg + 0.25], P3 = [xg, 0, zg];
      var rise = [];
      for (i = 0; i <= 14; i++) {
        var u = i / 14, m = 1 - u, c0 = m * m * m, c1 = 3 * m * m * u, c2 = 3 * m * u * u, c3 = u * u * u;
        rise.push([c0 * P0[0] + c1 * P1[0] + c2 * P2[0] + c3 * P3[0], c0 * P0[1] + c1 * P1[1] + c2 * P2[1] + c3 * P3[1], c0 * P0[2] + c1 * P1[2] + c2 * P2[2] + c3 * P3[2], 1 - u]);
      }
      hoses.push({ pts: pts, rise: rise, inlet: [xi, INLET_Y, zi], g: [xg, zg], P: [P0, P1, P2, P3] });
    }
  };
  T.drawHoses = function (ctx) {
    var fill = U.smooth(T.hose), lift = T.lift(), h, i;
    /* 送水口のパネル（車体の側面の、少しくぼんだ銀の板） */
    var xa = X(9.71), xb = X(10.13);
    cam.plane(ctx, ZT - 0.01);
    ctx.fillStyle = F([0.62, 0.63, 0.65], 0.9);
    ctx.fillRect(xb, INLET_Y - 0.2 + lift, xa - xb, 0.4);
    ctx.fillStyle = F([0.40, 0.41, 0.43], 0.8);
    ctx.fillRect(xb, INLET_Y - 0.2 + lift, xa - xb, 0.035);
    cam.screen(ctx);
    for (h = 0; h < hoses.length; h++) {
      var H = hoses[h], pts = H.pts, rad = U.lerp(0.012, 0.034, fill), width = U.lerp(0.105, 0.075, fill);
      /* 影 */
      ctx.strokeStyle = 'rgba(30,28,30,' + (0.35 * (0.4 + 0.6 * fill)).toFixed(3) + ')';
      strokeGround(ctx, pts, width * 1.25, 0.012);
      ctx.strokeStyle = SK.litCss([0.90, 0.89, 0.84], 0, 1, -0.2);
      strokeGround(ctx, pts, width, rad);
      if (fill > 0.2) {
        ctx.strokeStyle = SK.litCss([0.98, 0.98, 0.95], -0.3, 0.9, -0.3, 1, 0.8 * fill);
        strokeGround(ctx, pts, width * 0.35, rad * 1.7);
      }
      /* 外れたホース：口から外れて地面でくねくね（直すときは口へもどっていく） */
      var popped = h === 0 && T.hosePop > 0.001;
      var e = H.inlet;
      if (popped) {
        drawLooseHose(ctx, H, width, rad, lift);
        continue;
      }
      /* 金具（まちの式の結合金具：銀の輪と、つかむための突起） */
      cam.P(e[0], e[1] + lift, e[2] - 0.05, o2);
      var rr = 0.07 * o2.s;
      ctx.fillStyle = F([0.30, 0.30, 0.32]);
      ctx.beginPath(); ctx.arc(o2.x, o2.y, rr * 1.18, 0, U.TAU); ctx.fill();
      ctx.fillStyle = SK.litCss([0.80, 0.81, 0.83], -0.2, 0.5, -0.8);
      ctx.beginPath(); ctx.arc(o2.x, o2.y, rr, 0, U.TAU); ctx.fill();
      ctx.fillStyle = F([0.55, 0.56, 0.58]);
      for (i = 0; i < 3; i++) {
        var an = i * U.TAU / 3 + 0.5;
        ctx.beginPath(); ctx.arc(o2.x + Math.cos(an) * rr * 1.05, o2.y + Math.sin(an) * rr * 1.05, rr * 0.22, 0, U.TAU); ctx.fill();
      }
      /* 口から地面へたれるホース（太さは近いほど太い） */
      var R = H.rise;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? SK.litCss([0.86, 0.85, 0.80], 0, 0, -1) : SK.litCss([0.97, 0.97, 0.94], -0.4, 0.8, -0.4, 1, 0.55);
        for (i = 0; i < R.length - 1; i++) {
          var q0 = R[i], q1 = R[i + 1], ly0 = lift * q0[3], ly1 = lift * q1[3];
          cam.P(q0[0], q0[1] + ly0 + rad * (1 - q0[3]), q0[2], o);
          cam.P(q1[0], q1[1] + ly1 + rad * (1 - q1[3]), q1[2], o3);
          ctx.lineWidth = (pass === 0 ? width : width * 0.3) * (o.s + o3.s) * 0.5;
          ctx.beginPath();
          if (pass === 0) ctx.moveTo(o.x, o.y); else ctx.moveTo(o.x - width * 0.22 * o.s, o.y);
          if (pass === 0) ctx.lineTo(o3.x, o3.y); else ctx.lineTo(o3.x - width * 0.22 * o3.s, o3.y);
          ctx.stroke();
        }
      }
    }
  };
  /* 外れた口の位置（世界） */
  T.hoseEnd = function () {
    var H = hoses[0], k = U.smooth(T.hosePop), wig = Math.sin(T.t * 5.3) * 0.25 * k;
    var ex = H.g[0] + 1.0 + wig, ey = 0.14, ez = H.g[1] - 0.8 + Math.cos(T.t * 4.1) * 0.15 * k;
    var lift = T.lift(), e = H.inlet;
    return { x: U.lerp(e[0], ex, k), y: U.lerp(e[1] + lift, ey, k), z: U.lerp(e[2] - 0.08, ez, k) };
  };
  function drawLooseHose(ctx, H, width, rad, lift) {
    var E = T.hoseEnd(), g0 = H.g, i;
    /* 地面の点から外れた口まで：ゆるい曲線 */
    var P0 = [g0[0], 0, g0[1]], P3 = [E.x, E.y, E.z], P1 = [g0[0] + 0.5, 0.05, g0[1] - 0.1], P2 = [E.x - 0.4, E.y + 0.1, E.z + 0.3];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? SK.litCss([0.86, 0.85, 0.80], 0, 0.6, -0.8) : SK.litCss([0.97, 0.97, 0.94], -0.4, 0.8, -0.4, 1, 0.55);
      var prev = null;
      for (i = 0; i <= 12; i++) {
        var u = i / 12, m = 1 - u, c0 = m * m * m, c1 = 3 * m * m * u, c2 = 3 * m * u * u, c3 = u * u * u;
        cam.P(c0 * P0[0] + c1 * P1[0] + c2 * P2[0] + c3 * P3[0], c0 * P0[1] + c1 * P1[1] + c2 * P2[1] + c3 * P3[1] + rad, c0 * P0[2] + c1 * P1[2] + c2 * P2[2] + c3 * P3[2], o);
        if (prev) {
          ctx.lineWidth = (pass === 0 ? width : width * 0.3) * (o.s + prev.s) * 0.5;
          ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(o.x, o.y); ctx.stroke();
        }
        prev = { x: o.x, y: o.y, s: o.s };
      }
    }
    /* 金具 */
    cam.P(E.x, E.y, E.z, o2);
    var r2 = 0.07 * o2.s;
    ctx.fillStyle = SK.litCss([0.80, 0.81, 0.83], -0.2, 0.5, -0.8);
    ctx.beginPath(); ctx.arc(o2.x, o2.y, r2, 0, U.TAU); ctx.fill();
    ctx.fillStyle = F([0.30, 0.30, 0.32]);
    ctx.beginPath(); ctx.arc(o2.x, o2.y, r2 * 0.55, 0, U.TAU); ctx.fill();
    /* 送水口の空いた口 */
    var e = H.inlet;
    cam.P(e[0], e[1] + lift, e[2] - 0.02, o3);
    ctx.fillStyle = F([0.18, 0.18, 0.2]);
    ctx.beginPath(); ctx.arc(o3.x, o3.y, 0.06 * o3.s, 0, U.TAU); ctx.fill();
  }
  function strokeGround(ctx, pts, w, y) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    /* 遠近で太さが変わるので、いくつかに分けて描く */
    var seg = 8;
    for (var s = 0; s < pts.length - 1; s += seg) {
      var e = Math.min(pts.length - 1, s + seg);
      var zm = (pts[s][1] + pts[e][1]) * 0.5;
      ctx.lineWidth = Math.max(0.6, w * cam.f / zm);
      ctx.beginPath();
      for (var i = s; i <= e; i++) { cam.P(pts[i][0], y, pts[i][1], o); if (i === s) ctx.moveTo(o.x, o.y); else ctx.lineTo(o.x, o.y); }
      ctx.stroke();
    }
  }

  /* カラーコーン（訓練の場所を囲う） */
  var cones = [[-17.6, 21.2], [-12.8, 21.0], [-7.4, 21.0], [-3.2, 21.3]];
  function drawCone(ctx, x, z, fall) {
    cam.plane(ctx, z);
    if (fall > 0.001) { ctx.translate(x + 0.16 * U.sat(fall * 2), 0); ctx.rotate(-1.38 * U.easeOut(fall)); ctx.translate(-x - 0.16 * U.sat(fall * 2), 0); }
    ctx.fillStyle = F([0.15, 0.15, 0.15]);
    ctx.fillRect(x - 0.2, 0, 0.4, 0.04);
    var gr = ctx.createLinearGradient(x - 0.15, 0, x + 0.15, 0);
    gr.addColorStop(0, SK.litCss([0.95, 0.20, 0.10], -0.6, 0.2, -0.7)); gr.addColorStop(0.6, SK.litCss([0.95, 0.22, 0.12], 0.2, 0.2, -0.95)); gr.addColorStop(1, SK.litCss([0.95, 0.2, 0.1], 0.8, 0.2, -0.3));
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(x - 0.16, 0.04); ctx.lineTo(x - 0.03, 0.7); ctx.lineTo(x + 0.03, 0.7); ctx.lineTo(x + 0.16, 0.04); ctx.fill();
    ctx.fillStyle = SK.litCss([0.95, 0.95, 0.93], 0, 0.2, -0.95);
    ctx.beginPath(); ctx.moveTo(x - 0.115, 0.27); ctx.lineTo(x - 0.075, 0.46); ctx.lineTo(x + 0.075, 0.46); ctx.lineTo(x + 0.115, 0.27); ctx.fill();
  }

  /* ========== 影 ========== */
  T.drawShadows = function (ctx) {
    var sd = GR.shadowDir(), lift = T.lift();
    cam.screen(ctx);
    /* 車の下のくらがり（太陽に関係なく） */
    GR.contact(ctx, X(LEN * 0.5), ZT + WID * 0.5, LEN * 0.55, WID * 0.9, 0.55);
    GR.contact(ctx, X(WHEEL[0].lx), ZT + 0.15, 0.62, 0.32, 0.55);
    GR.contact(ctx, X(WHEEL[1].lx), ZT + 0.15, 0.72, 0.32, 0.55);
    jackShadows(ctx);
    for (var i = 0; i < cones.length; i++) GR.contact(ctx, cones[i][0], cones[i][1], 0.26, 0.26, 0.4);
    if (SK.shadowA < 0.01) return;
    ctx.fillStyle = 'rgba(28,30,48,' + SK.shadowA.toFixed(3) + ')';
    ctx.beginPath();
    GR.hullPath(ctx, GR.boxPts(X(LEN), X(2.6), 0.4, 2.45 + lift, ZT, ZT + WID), sd);
    GR.hullPath(ctx, GR.boxPts(X(2.62), XF, 0.4, 2.98 + lift, ZT, ZT + WID), sd);
    GR.hullPath(ctx, GR.boxPts(X(10.0), X(7.0), 2.4, 3.1 + lift, ZT + 0.4, ZT + WID - 0.4), sd);
    /* はしご（格子なので少しうすく → 別に描く） */
    ctx.fill();
    var p = T.pivot(), tp = T.tip(), c = Math.cos(T.ang), s = Math.sin(T.ang);
    ctx.fillStyle = 'rgba(28,30,48,' + (SK.shadowA * 0.72).toFixed(3) + ')';
    ctx.beginPath();
    var hx = p.x - c * 0.45, hy = p.y - s * 0.45;
    GR.hullPath(ctx, [hx, hy, ZL, hx, hy, ZL + 1.0, tp.x, tp.y, ZL, tp.x, tp.y, ZL + 1.0, hx - s * 0.7, hy + c * 0.7, ZL + 0.5, tp.x - s * 0.5, tp.y + c * 0.5, ZL + 0.5], sd);
    var b = T.basket();
    GR.hullPath(ctx, GR.boxPts(b.x0, b.x1, b.y, b.y + 1.05, ZL - 0.4, ZL + 0.8), sd);
    ctx.fill();
    /* 街灯の影 */
    var lamps = HS.city.lamps;
    ctx.fillStyle = 'rgba(28,30,48,' + (SK.shadowA * 0.8).toFixed(3) + ')';
    ctx.beginPath();
    for (var k = 0; k < lamps.length; k++) {
      var L = lamps[k];
      GR.hullPath(ctx, GR.boxPts(L.x - 0.08, L.x + 0.08, 0, 4.6, L.z - 0.08, L.z + 0.08), sd);
    }
    ctx.fill();
  };

  /* ========== まとめて描く ========== */
  /* 奥の物（奥のアウトリガー・ターンテーブル）→ 車体 → はしご → 手前の物 */
  T.draw = function (ctx, lod) {
    var tl = Math.abs(T.tilt) > 1e-4;
    if (tl) cam.setRot(T.tilt, TILT_P.x, TILT_P.y);
    outrigger(ctx, JACK[0], false); outrigger(ctx, JACK[1], false);
    drawTurntable(ctx);
    drawBracket(ctx);
    drawLadder(ctx, lod);
    drawCylinder(ctx);
    drawBasket(ctx, lod);
    drawBody(ctx, lod);
    cabFront(ctx);
    outrigger(ctx, JACK[0], true); outrigger(ctx, JACK[1], true);
    drawSmoke(ctx);
    if (tl) cam.setRot(0);
    drawOperator(ctx);
  };
  T.drawCones = function (ctx) { for (var i = 0; i < cones.length; i++) drawCone(ctx, cones[i][0], cones[i][1], T.coneFall[i]); };
  T.cones = cones;

  /* 作業灯・赤色灯の光（夕方は目立つ） */
  T.drawGlow = function (ctx) {
    cam.screen(ctx);
    ctx.globalCompositeOperation = 'lighter';
    var lift = T.lift(), i;
    if (T.beaconOn > 0.01) {
      for (i = 0; i < 4; i++) {
        var flash = T.beaconOn * Math.pow(Math.max(0, Math.cos(T.beacon * 2 + (i % 2) * Math.PI)), 6);
        if (flash < 0.03) continue;
        cam.P(X(0.35 + i * 0.4), 3.12 + lift, ZT - 0.02, o);
        var r = (0.4 + 0.45 * SK.eve) * o.s, gr = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
        var a = flash * (0.1 + 0.25 * SK.eve);
        gr.addColorStop(0, 'rgba(255,50,70,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,30,60,0)');
        ctx.fillStyle = gr; ctx.fillRect(o.x - r, o.y - r, r * 2, r * 2);
      }
    }
    if (T.work > 0.01) {
      var b = T.basket();
      cam.P(b.x0 + 0.3, b.y + 1.11, ZL - 0.3, o);
      var rr2 = 3.2 * o.s, g2 = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, rr2);
      g2.addColorStop(0, 'rgba(255,250,225,' + (0.7 * T.work).toFixed(3) + ')'); g2.addColorStop(0.2, 'rgba(255,240,200,' + (0.18 * T.work).toFixed(3) + ')'); g2.addColorStop(1, 'rgba(255,230,190,0)');
      ctx.fillStyle = g2; ctx.fillRect(o.x - rr2, o.y - rr2, rr2 * 2, rr2 * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* 画面の上で、はしご車のだいたいの範囲（さわる合図用） */
  T.screenBox = function () {
    var lift = T.lift();
    cam.P(X(LEN), 0, ZT, o); cam.P(XF, 3.4 + lift, ZT, o2);
    return { x0: o.x, y0: o2.y, x1: o2.x, y1: o.y };
  };
  /* 画面の上の位置（さわる場所の判定用） */
  T.screenOf = function (x, y, z) { cam.P(x, y, z, o); return { x: o.x, y: o.y, s: o.s }; };
  T.basketScreen = function () { var b = T.basket(); return T.screenOf((b.x0 + b.x1) * 0.5, b.y + 0.7, ZL - 0.25); };
  /* 車体の箱（世界）：洗車の当たり判定 */
  T.box = function () { return { x0: X(LEN), x1: XF + 0.1, y1: 3.0 + T.lift(), z0: ZT - 0.15, z1: ZT + WID }; };
  T.LEN = LEN; T.LS = LS; T.NSEC = NSEC; T.EXT_MAX = EXT_MAX; T.REST = REST; T.WID = WID;
})(window);
