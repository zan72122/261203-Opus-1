/* ヘリコプター — 機体の絵・ローター・ライト・飛び方 */
(function (g) {
  'use strict';
  var HL = g.HL, U = HL.U, V = HL.view, cam = HL.cam, DEG = U.DEG, TAU = U.TAU;
  var PZ = HL.PAD_Z;

  /* 塗り分け（実在の会社のマークや文字は描かない） */
  var PAINTS = [
    { body: [206, 36, 42], stripe: [246, 246, 244], belly: [62, 64, 72], fin: [206, 36, 42], tip: [240, 230, 90] },
    { body: [34, 86, 172], stripe: [250, 250, 250], belly: [232, 234, 238], fin: [34, 86, 172], tip: [250, 250, 250] },
    { body: [246, 192, 34], stripe: [32, 42, 66], belly: [40, 46, 62], fin: [32, 42, 66], tip: [240, 90, 40] },
    { body: [240, 240, 236], stripe: [236, 104, 32], belly: [236, 104, 32], fin: [236, 104, 32], tip: [240, 230, 90] }
  ];

  var H = HL.heli = {
    x: 0, y: 0, z: PZ, h: 0, p: 0, r: 0,
    psi: 0.35, w: 0, tpsi: 1.2, paint: PAINTS[0], paintIx: 0,
    R: 5.2, HUB: 3.18,
    beacon: 0, nav: 0, strobe: 0, land: 0, door: 0, dizzy: 0, over: 0,
    cache: null, cacheS: null, cacheK: -1, cacheTod: -1, cacheIx: -1,
    path: null
  };
  H.PAINTS = PAINTS;

  /* ---------- 色の道具 ---------- */
  var LK = 1, LC = [255, 255, 255];
  function sh(c, f, a) {
    var r = c[0] * f * LK * LC[0] / 255, gg = c[1] * f * LK * LC[1] / 255, b = c[2] * f * LK * LC[2] / 255;
    return U.rgb([r, gg, b], a);
  }

  /* ---------- 横から見た機体（m 単位、x 前、y 上） ---------- */
  function fuselagePath(x) {
    x.beginPath();
    x.moveTo(2.78, 1.28);
    x.bezierCurveTo(2.82, 1.75, 2.55, 2.08, 2.05, 2.22);
    x.bezierCurveTo(1.6, 2.34, 1.2, 2.36, 0.9, 2.36);
    x.lineTo(-1.3, 2.33);
    x.bezierCurveTo(-1.75, 2.32, -2.15, 2.22, -2.5, 2.08);
    x.lineTo(-2.5, 1.56);
    x.bezierCurveTo(-2.0, 1.5, -1.55, 1.0, -1.15, 0.86);
    x.lineTo(1.3, 0.8);
    x.bezierCurveTo(2.0, 0.8, 2.6, 0.92, 2.78, 1.28);
    x.closePath();
  }
  function boomPath(x) {
    x.beginPath();
    x.moveTo(-2.2, 2.1); x.lineTo(-6.78, 2.07);
    x.quadraticCurveTo(-6.86, 1.97, -6.78, 1.86);
    x.lineTo(-2.2, 1.56); x.closePath();
  }
  function finPath(x) {
    x.beginPath();
    x.moveTo(-6.12, 2.05); x.lineTo(-6.8, 3.08); x.quadraticCurveTo(-6.95, 3.15, -7.14, 3.13);
    x.lineTo(-7.34, 3.06); x.lineTo(-7.02, 1.98); x.closePath();
    x.moveTo(-6.42, 1.9); x.lineTo(-6.8, 1.33); x.lineTo(-7.08, 1.3); x.lineTo(-6.96, 1.92); x.closePath();
  }
  function cowlPath(x) {
    x.beginPath();
    x.moveTo(0.98, 2.35);
    x.bezierCurveTo(0.7, 2.62, 0.35, 2.75, -0.1, 2.79);
    x.lineTo(-1.15, 2.81);
    x.bezierCurveTo(-1.62, 2.79, -1.9, 2.62, -2.1, 2.2);
    x.lineTo(-1.3, 2.3); x.closePath();
  }
  function roundRect(x, x0, y0, x1, y1, r) {
    x.moveTo(x0 + r, y0); x.lineTo(x1 - r, y0); x.quadraticCurveTo(x1, y0, x1, y0 + r);
    x.lineTo(x1, y1 - r); x.quadraticCurveTo(x1, y1, x1 - r, y1); x.lineTo(x0 + r, y1);
    x.quadraticCurveTo(x0, y1, x0, y1 - r); x.lineTo(x0, y0 + r); x.quadraticCurveTo(x0, y0, x0 + r, y0); x.closePath();
  }
  /* 丸みの陰：上が明るく下が暗い */
  function roundShade(x, y0, y1, x0, x1, top, bot) {
    var gr = x.createLinearGradient(0, y1, 0, y0);
    gr.addColorStop(0, 'rgba(255,255,255,' + top + ')');
    gr.addColorStop(0.22, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,' + bot + ')');
    x.fillStyle = gr; x.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  function glass(x, pathFn, pilot) {
    x.save();
    pathFn(x); x.clip();
    /* 中は暗い */
    var gi = x.createLinearGradient(0, 0.8, 0, 2.4);
    gi.addColorStop(0, sh([18, 22, 28], 1)); gi.addColorStop(1, sh([36, 44, 56], 1));
    x.fillStyle = gi; x.fillRect(-3, 0.5, 6.5, 2.2);
    if (pilot) pilot(x);
    /* 空と地面の映りこみ */
    var gr = x.createLinearGradient(0, 0.9, 0, 2.35);
    gr.addColorStop(0, sh([120, 120, 100], 1, 0.25)); gr.addColorStop(0.45, sh([60, 80, 100], 1, 0.1));
    gr.addColorStop(0.62, sh([150, 190, 230], 1, 0.35)); gr.addColorStop(1, sh([200, 225, 250], 1, 0.55));
    x.fillStyle = gr; x.fillRect(-3, 0.5, 6.5, 2.2);
    /* ななめの光のすじ */
    x.fillStyle = 'rgba(255,255,255,' + (0.28 * LK).toFixed(3) + ')';
    x.beginPath(); x.moveTo(-3, 1.2); x.lineTo(-2.6, 1.2); x.lineTo(3, 2.9); x.lineTo(2.4, 2.9); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(-3, 1.0); x.lineTo(-2.9, 1.0); x.lineTo(3, 2.65); x.lineTo(2.9, 2.65); x.closePath(); x.fill();
    x.restore();
    /* ふち */
    pathFn(x);
    x.strokeStyle = sh([30, 30, 34], 1, 0.8); x.lineWidth = 0.025; x.stroke();
  }
  function pilot(x) {
    /* 操縦士（ヘルメットとヘッドセット） */
    x.fillStyle = sh([40, 52, 78], 1);
    x.beginPath(); x.moveTo(0.62, 1.45); x.quadraticCurveTo(0.7, 1.78, 1.02, 1.8); x.quadraticCurveTo(1.32, 1.78, 1.38, 1.45); x.closePath(); x.fill();
    x.fillStyle = sh([150, 154, 162], 1);
    x.beginPath(); x.ellipse(1.04, 1.98, 0.13, 0.15, 0, 0, TAU); x.fill();
    x.fillStyle = sh([24, 28, 36], 1);
    x.beginPath(); x.moveTo(1.17, 2.02); x.quadraticCurveTo(1.12, 1.88, 1.02, 1.86); x.lineTo(1.0, 1.95); x.quadraticCurveTo(1.08, 1.97, 1.17, 2.06); x.closePath(); x.fill();
    x.fillStyle = sh([70, 74, 80], 1);
    x.beginPath(); x.ellipse(0.98, 1.96, 0.045, 0.055, 0, 0, TAU); x.fill();
    /* 座席の背 */
    x.fillStyle = sh([50, 54, 60], 1);
    x.beginPath(); roundRect(x, 0.5, 1.3, 0.68, 2.0, 0.05); x.fill();
    x.beginPath(); roundRect(x, -0.75, 1.3, -0.57, 1.98, 0.05); x.fill();
    x.beginPath(); roundRect(x, -0.3, 1.3, -0.12, 1.98, 0.05); x.fill();
  }
  function windscreen(x) {
    x.beginPath();
    x.moveTo(2.74, 1.52);
    x.bezierCurveTo(2.75, 1.84, 2.5, 2.08, 2.02, 2.2);
    x.bezierCurveTo(1.75, 2.27, 1.5, 2.29, 1.34, 2.3);
    x.lineTo(1.56, 1.56);
    x.bezierCurveTo(1.95, 1.52, 2.4, 1.48, 2.74, 1.52);
    x.closePath();
  }
  function chin(x) {
    x.beginPath();
    x.moveTo(2.66, 1.24); x.bezierCurveTo(2.6, 1.06, 2.45, 0.97, 2.22, 0.94);
    x.lineTo(1.98, 0.96); x.lineTo(2.04, 1.3); x.bezierCurveTo(2.3, 1.29, 2.5, 1.27, 2.66, 1.24); x.closePath();
  }
  function doorWin(x) {
    x.beginPath();
    x.moveTo(1.2, 2.22); x.lineTo(1.4, 1.62); x.lineTo(0.42, 1.6); x.quadraticCurveTo(0.36, 1.6, 0.36, 1.66);
    x.lineTo(0.36, 2.16); x.quadraticCurveTo(0.36, 2.22, 0.42, 2.22); x.closePath();
  }
  function rearWin(x) {
    x.beginPath();
    x.moveTo(0.06, 2.18); x.lineTo(0.06, 1.62); x.quadraticCurveTo(0.06, 1.58, 0.0, 1.58);
    x.lineTo(-0.86, 1.6); x.quadraticCurveTo(-0.92, 1.6, -0.95, 1.66); x.lineTo(-1.1, 2.1);
    x.quadraticCurveTo(-1.12, 2.18, -1.04, 2.18); x.closePath();
  }
  function tube(x, pts, w, col, hi) {
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 4) x.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
    x.strokeStyle = col; x.lineWidth = w; x.stroke();
    if (hi) {
      x.save(); x.translate(0, w * 0.22);
      x.strokeStyle = hi; x.lineWidth = w * 0.3; x.stroke(); x.restore();
    }
    x.lineCap = 'butt'; x.lineJoin = 'miter';
  }

  function drawSide(x, pal) {
    var metal = [168, 172, 178], dark = [58, 60, 66];
    /* 向こう側のスキッド */
    tube(x, [-1.95, 0.15, 0.1, 0.15, 2.1, 0.15, 2.38, 0.15, 2.5, 0.46], 0.075, sh(metal, 0.55));
    /* 尾の棒 */
    boomPath(x);
    x.fillStyle = sh(pal.body, 1); x.fill();
    x.save(); boomPath(x); x.clip();
    x.fillStyle = sh(pal.stripe, 1);
    x.beginPath(); x.moveTo(-2.2, 1.86); x.lineTo(-6.8, 1.98); x.lineTo(-6.8, 1.92); x.lineTo(-2.2, 1.74); x.closePath(); x.fill();
    roundShade(x, 1.5, 2.12, -7, -2.1, 0.3, 0.45);
    x.restore();
    /* 尾の棒のアンテナ */
    x.strokeStyle = sh(dark, 1); x.lineWidth = 0.025;
    x.beginPath(); x.moveTo(-3.2, 2.09); x.lineTo(-3.45, 2.5); x.stroke();
    /* 縦の尾翼 */
    finPath(x);
    x.fillStyle = sh(pal.fin, 1); x.fill();
    x.save(); finPath(x); x.clip();
    var fg = x.createLinearGradient(-6.2, 0, -7.4, 0);
    fg.addColorStop(0, 'rgba(255,255,255,0.18)'); fg.addColorStop(1, 'rgba(0,0,0,0.2)');
    x.fillStyle = fg; x.fillRect(-7.5, 1.2, 1.5, 2.1);
    x.restore();
    /* 尾のそり */
    tube(x, [-6.92, 1.34, -7.15, 1.24, -7.38, 1.2], 0.04, sh(metal, 0.8));
    /* 水平の尾翼（手前の板） */
    x.fillStyle = sh(pal.body, 0.7);
    x.beginPath(); x.moveTo(-5.4, 1.96); x.lineTo(-6.25, 1.98); x.lineTo(-6.25, 1.92); x.lineTo(-5.45, 1.9); x.closePath(); x.fill();
    x.fillStyle = sh(pal.fin, 1);
    x.beginPath(); x.moveTo(-5.72, 1.64); x.lineTo(-6.02, 1.62); x.lineTo(-6.32, 2.3); x.lineTo(-6.04, 2.33); x.closePath(); x.fill();
    x.fillStyle = 'rgba(0,0,0,0.18)';
    x.beginPath(); x.moveTo(-5.9, 1.63); x.lineTo(-6.02, 1.62); x.lineTo(-6.32, 2.3); x.lineTo(-6.2, 2.31); x.closePath(); x.fill();
    /* 胴体 */
    fuselagePath(x);
    x.fillStyle = sh(pal.body, 1); x.fill();
    x.save(); fuselagePath(x); x.clip();
    /* 腹の色 */
    x.fillStyle = sh(pal.belly, 1);
    x.beginPath(); x.moveTo(-3, 1.14); x.lineTo(1.6, 1.08); x.quadraticCurveTo(2.4, 1.06, 3, 1.3); x.lineTo(3, 0); x.lineTo(-3, 0); x.closePath(); x.fill();
    /* 帯 */
    x.fillStyle = sh(pal.stripe, 1);
    x.beginPath(); x.moveTo(-3, 1.62); x.lineTo(-1.6, 1.5); x.lineTo(1.6, 1.36); x.quadraticCurveTo(2.4, 1.33, 3, 1.5);
    x.lineTo(3, 1.38); x.quadraticCurveTo(2.4, 1.2, 1.6, 1.22); x.lineTo(-1.6, 1.34); x.lineTo(-3, 1.45); x.closePath(); x.fill();
    /* 丸みの陰（上は明るく、下は暗く、鼻先と後ろも少し暗く） */
    roundShade(x, 0.78, 2.4, -3, 3, 0.32, 0.5);
    var hg = x.createLinearGradient(-2.6, 0, 2.8, 0);
    hg.addColorStop(0, 'rgba(0,0,0,0.22)'); hg.addColorStop(0.18, 'rgba(0,0,0,0)');
    hg.addColorStop(0.86, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(0,0,0,0.2)');
    x.fillStyle = hg; x.fillRect(-3, 0.5, 6, 2.2);
    /* 地面からの照り返し（腹） */
    var bg = x.createLinearGradient(0, 0.78, 0, 1.05);
    bg.addColorStop(0, sh([190, 170, 130], 1, 0.25)); bg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = bg; x.fillRect(-3, 0.7, 6, 0.4);
    x.restore();
    /* つやの光 */
    x.fillStyle = 'rgba(255,255,255,' + (0.4 * LK).toFixed(3) + ')';
    x.beginPath(); x.ellipse(-0.2, 2.25, 1.25, 0.035, -0.01, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,255,255,' + (0.25 * LK).toFixed(3) + ')';
    x.beginPath(); x.ellipse(2.35, 1.95, 0.32, 0.03, -0.75, 0, TAU); x.fill();
    /* エンジンのおおい */
    cowlPath(x);
    x.fillStyle = sh(pal.body, 0.96); x.fill();
    x.save(); cowlPath(x); x.clip();
    roundShade(x, 2.28, 2.84, -2.2, 1.1, 0.35, 0.35);
    x.restore();
    x.strokeStyle = sh(dark, 1, 0.6); x.lineWidth = 0.018;
    cowlPath(x); x.stroke();
    /* 空気の取り入れ口（あみ） */
    x.fillStyle = sh([34, 36, 40], 1);
    x.beginPath(); roundRect(x, 0.05, 2.47, 0.6, 2.66, 0.06); x.fill();
    x.strokeStyle = sh([90, 92, 98], 1); x.lineWidth = 0.012;
    x.beginPath();
    for (var i = 0; i < 6; i++) { var gx = 0.1 + i * 0.09; x.moveTo(gx, 2.49); x.lineTo(gx, 2.64); }
    x.stroke();
    /* 排気管 */
    x.fillStyle = sh([88, 86, 84], 1);
    x.beginPath(); x.moveTo(-1.5, 2.6); x.lineTo(-2.0, 2.74); x.lineTo(-2.1, 2.52); x.lineTo(-1.62, 2.44); x.closePath(); x.fill();
    x.fillStyle = sh([20, 20, 22], 1);
    x.beginPath(); x.ellipse(-2.05, 2.63, 0.05, 0.11, 0.3, 0, TAU); x.fill();
    /* マストと上の部品 */
    x.fillStyle = sh([70, 72, 78], 1); x.fillRect(-0.08, 2.76, 0.16, 0.38);
    x.fillStyle = sh([120, 124, 130], 1); x.fillRect(-0.3, 2.88, 0.6, 0.05);
    x.strokeStyle = sh([90, 94, 100], 1); x.lineWidth = 0.03;
    x.beginPath(); x.moveTo(-0.2, 2.92); x.lineTo(-0.2, 3.1); x.moveTo(0.2, 2.92); x.lineTo(0.2, 3.1); x.stroke();
    /* まど */
    glass(x, rearWin, pilot);
    glass(x, doorWin, pilot);
    glass(x, windscreen, pilot);
    glass(x, chin, null);
    /* とびらの線 */
    x.strokeStyle = sh([20, 20, 24], 1, 0.55); x.lineWidth = 0.02;
    x.beginPath();
    x.moveTo(1.36, 2.33); x.lineTo(1.62, 1.5); x.lineTo(1.6, 0.92); x.lineTo(0.24, 0.87); x.lineTo(0.24, 2.34);
    x.moveTo(0.16, 2.34); x.lineTo(0.16, 0.88); x.lineTo(-1.12, 0.9); x.lineTo(-1.22, 2.25);
    x.stroke();
    /* とびらのレール・取っ手 */
    x.strokeStyle = sh([40, 40, 44], 1, 0.7); x.lineWidth = 0.025;
    x.beginPath(); x.moveTo(-1.4, 2.29); x.lineTo(0.12, 2.3); x.stroke();
    x.fillStyle = sh([40, 40, 44], 1);
    x.fillRect(0.32, 1.42, 0.16, 0.035); x.fillRect(-0.98, 1.42, 0.16, 0.035);
    /* 赤い灯（上と下）・緑の灯・白い灯・着陸灯のガラス */
    x.fillStyle = sh([150, 30, 30], 1);
    x.beginPath(); x.ellipse(-0.55, 2.83, 0.09, 0.06, 0, Math.PI, TAU); x.fill();
    x.beginPath(); x.ellipse(0.3, 0.8, 0.08, 0.05, 0, 0, Math.PI); x.fill();
    x.fillStyle = sh([40, 140, 70], 1);
    x.beginPath(); x.arc(-5.78, 1.95, 0.05, 0, TAU); x.fill();
    x.fillStyle = sh([230, 230, 230], 1);
    x.beginPath(); x.arc(-7.28, 3.07, 0.04, 0, TAU); x.fill();
    x.fillStyle = sh([220, 225, 230], 1);
    x.beginPath(); x.ellipse(2.25, 0.88, 0.1, 0.05, 0.1, 0, TAU); x.fill();
    /* 腹のアンテナ */
    x.fillStyle = sh(dark, 1);
    x.beginPath(); x.moveTo(-0.5, 0.86); x.lineTo(-0.62, 0.66); x.lineTo(-0.56, 0.66); x.lineTo(-0.38, 0.86); x.closePath(); x.fill();
    /* 手前のスキッドと脚 */
    tube(x, [1.08, 0.08, 1.0, 0.5, 0.92, 0.84], 0.085, sh(metal, 0.9), sh([230, 232, 236], 1, 0.5));
    tube(x, [-0.95, 0.08, -0.9, 0.5, -0.82, 0.87], 0.085, sh(metal, 0.9), sh([230, 232, 236], 1, 0.5));
    tube(x, [-2.05, 0.065, 0.1, 0.065, 2.15, 0.065, 2.46, 0.065, 2.6, 0.42], 0.095, sh(metal, 1), sh([240, 242, 246], 1, 0.6));
    x.strokeStyle = sh([70, 70, 72], 1); x.lineWidth = 0.03;
    x.beginPath(); x.moveTo(-1.8, 0.025); x.lineTo(1.9, 0.025); x.stroke();
    /* 足かけ */
    x.fillStyle = sh(metal, 0.75);
    x.fillRect(0.3, 0.11, 0.55, 0.045);
    /* ローターの軸の頭（ハブ） */
    x.fillStyle = sh([64, 66, 72], 1);
    x.beginPath(); roundRect(x, -0.42, 3.08, 0.42, 3.27, 0.06); x.fill();
    x.fillStyle = sh([140, 144, 150], 1, 0.6); x.fillRect(-0.36, 3.21, 0.72, 0.025);
  }

  /* 機体の絵を作る（明るさが変わったら作り直す） */
  var MINX = -7.5, MAXX = 2.9, MINY = -0.05, MAXY = 3.35;
  H.buildCache = function (pxPerM) {
    var e = HL.sky.env;
    LK = e.light; LC = e.lcol;
    var k = Math.max(20, Math.min(170, pxPerM));
    var w = Math.ceil((MAXX - MINX) * k), h = Math.ceil((MAXY - MINY) * k);
    var c = this.cache && this.cache.width === w && this.cache.height === h ? this.cache : U.canvas(w, h);
    var x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h);
    x.setTransform(k, 0, 0, -k, -MINX * k, MAXY * k);
    drawSide(x, this.paint);
    this.cache = c; this.cacheK = k;
    /* 小さく描くとき用（ちらつかないよう縮めておく） */
    var sw = Math.ceil(w / 4), shh = Math.ceil(h / 4);
    var s2 = this.cacheS && this.cacheS.width === sw ? this.cacheS : U.canvas(sw, shh);
    var x2 = s2.getContext('2d');
    var mid = U.canvas(Math.ceil(w / 2), Math.ceil(h / 2)), xm = mid.getContext('2d');
    xm.drawImage(c, 0, 0, mid.width, mid.height);
    x2.clearRect(0, 0, sw, shh); x2.drawImage(mid, 0, 0, sw, shh);
    this.cacheS = s2;
    this.cacheTod = e.tod; this.cacheIx = this.paintIx; this.cacheL = e.light;
  };

  H.setPaint = function (ix) { this.paintIx = ix % PAINTS.length; this.paint = PAINTS[this.paintIx]; this.cacheIx = -1; };

  /* ---------- 飛び方（離陸からの時間で決まる道すじを先に作る） ---------- */
  H.buildPath = function () {
    var dt = 1 / 30, N = Math.ceil(130 / dt), p = { dt: dt, n: N, x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N),
      h: new Float32Array(N), p: new Float32Array(N), r: new Float32Array(N), v: new Float32Array(N) };
    var x = 0, y = 0, z = PZ, h = 0, v = 0, a = 0, hPrev = 0;
    var HMAX = 72 * DEG;
    for (var i = 0; i < N; i++) {
      var t = i * dt;
      if (t < 8) {
        /* ふわりと浮いて、少しその場にとどまる */
        y = 2.9 * U.smooth(0.7, 4.6, t) + 0.1 * Math.sin(t * 1.7) * U.smooth(4.2, 6, t) + 0.035 * Math.sin(t * 9) * U.smooth(0.2, 0.7, t) * (1 - U.smooth(0.7, 1.5, t));
        x = 0.18 * Math.sin(t * 0.9) * U.smooth(1, 5, t);
        z = PZ + 0.1 * Math.sin(t * 0.7 + 1);
        a = 0;
      } else {
        /* 機首を下げて前へ。右へ進みながら上がり、だんだん向こう（夕日の方）へ曲がる */
        a = 2.3 * U.smooth(8, 11, t) * Math.max(0, 1 - v / 46);
        v += a * dt;
        var vy = 4.0 * U.smooth(9.5, 17, t) - 1.2 * U.smooth(40, 65, t);
        h = HMAX * U.smooth(10, 25, t);
        x += v * Math.cos(h) * dt; z += v * Math.sin(h) * dt; y += vy * dt;
      }
      var pitch;
      if (t < 8) pitch = 1.6 * DEG * Math.sin(Math.PI * U.clamp((t - 0.6) / 4.4, 0, 1)) + 0.8 * DEG * Math.sin(t * 1.3) * U.smooth(4.5, 6, t) - 1.5 * DEG * U.smooth(6.6, 8, t);
      else pitch = -Math.min(10 * DEG, a * 2.6 * DEG + v * 0.1 * DEG) - 1.5 * DEG * (1 - U.smooth(8, 10, t));
      var turn = (h - hPrev) / dt; hPrev = h;
      var roll = -Math.atan(turn * Math.max(v, 4) / 9.8) * 0.9 + (t < 8 ? 0.6 * DEG * Math.sin(t * 1.1) * U.smooth(4, 6, t) : 0);
      p.x[i] = x; p.y[i] = y; p.z[i] = z; p.h[i] = h; p.p[i] = pitch; p.r[i] = roll; p.v[i] = v;
    }
    this.path = p;
  };
  H.pose = function (t) {
    var p = this.path, f = U.clamp(t / p.dt, 0, p.n - 1.001), i = f | 0, u = f - i;
    this.x = p.x[i] + (p.x[i + 1] - p.x[i]) * u;
    this.y = p.y[i] + (p.y[i + 1] - p.y[i]) * u;
    this.z = p.z[i] + (p.z[i + 1] - p.z[i]) * u;
    this.h = p.h[i] + (p.h[i + 1] - p.h[i]) * u;
    this.p = p.p[i] + (p.p[i + 1] - p.p[i]) * u;
    this.r = p.r[i] + (p.r[i + 1] - p.r[i]) * u;
    this.v = p.v[i] + (p.v[i + 1] - p.v[i]) * u;
  };
  H.park = function () { this.x = 0; this.y = 0; this.z = PZ; this.h = 0; this.p = 0; this.r = 0; this.v = 0; };

  /* ---------- 向きの軸 ---------- */
  var FW = [0, 0, 0], RT = [0, 0, 0], UP = [0, 0, 0];
  function axes(h, p, r) {
    var ch = Math.cos(h), shh = Math.sin(h), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
    var f0x = ch, f0z = shh, r0x = shh, r0z = -ch;
    /* 機首上げ */
    var f1x = f0x * cp, f1y = sp, f1z = f0z * cp;
    var u1x = -f0x * sp, u1y = cp, u1z = -f0z * sp;
    /* 右へかたむく */
    RT[0] = r0x * cr - u1x * sr; RT[1] = -u1y * sr; RT[2] = r0z * cr - u1z * sr;
    UP[0] = u1x * cr + r0x * sr; UP[1] = u1y * cr; UP[2] = u1z * cr + r0z * sr;
    FW[0] = f1x; FW[1] = f1y; FW[2] = f1z;
  }

  /* ---------- 画面の上での置き方 ---------- */
  var O = {}, A = {}, B = {}, Cc = {};
  H.screen = function () {
    cam.proj(this.x, this.y, this.z, O);
    /* 遠くて小さいときは少し大きめに描く（小さくはなっていくが、点にはならない） */
    this.k = U.clamp(Math.sqrt(36 / Math.max(0.01, O.s * 10.5)), 1, 4);
    var az = Math.atan2(this.x - cam.ex, this.z - cam.ez);
    var f = Math.cos(this.h + az);
    var sideA = Math.sqrt(Math.max(0, 1 - f * f));
    this.sx = O.x; this.sy = O.y; this.ss = O.s; this.sz = O.z; this.f = f;
    this.rot = -this.p * f + this.r * sideA;
    return O;
  };
  /* 機体の絵の座標（m）→ 画面 */
  H.toScreen = function (lx, ly, out) {
    var c = Math.cos(this.rot), s = Math.sin(this.rot), X = lx * this.f * this.ss, Y = -ly * this.ss;
    out.x = this.sx + X * c - Y * s; out.y = this.sy + X * s + Y * c;
    return out;
  };

  /* ---------- 地面の影 ---------- */
  var SPTS = [];
  H.drawShadow = function (ctx, sun, alphaK) {
    var hgt = this.y + 1.4, gy = this.y < 0.6 && Math.abs(this.x) < 7.5 && Math.abs(this.z - PZ) < 7.5 ? 0.16 : 0.02;
    var a = alphaK * 0.5 * Math.exp(-hgt / 40);
    if (a < 0.01) return;
    var tanEl = Math.tan(Math.max(8 * DEG, sun.el)), off = hgt / tanEl;
    var ox = this.x - Math.sin(sun.az) * off, oz = this.z - Math.cos(sun.az) * off;
    var ch = Math.cos(this.h), shh = Math.sin(this.h);
    var blur = 1 + hgt * 0.04;
    function pt(lx, lz) { SPTS.push(ox + lx * ch + lz * shh, gy, oz + lx * shh - lz * ch); }
    ctx.fillStyle = 'rgba(20,26,30,1)';
    for (var pass = 0; pass < 2; pass++) {
      var gw = pass === 0 ? 0.25 * blur : 0;
      ctx.globalAlpha = pass === 0 ? a * 0.45 : a * 0.75;
      ctx.beginPath();
      /* 胴体 */
      SPTS.length = 0;
      for (var i = 0; i < 20; i++) { var an = i / 20 * TAU; pt(0.2 + Math.cos(an) * (2.6 + gw), Math.sin(an) * (0.85 + gw)); }
      HL.polyPath(ctx, SPTS, true);
      /* 尾 */
      SPTS.length = 0; pt(-2.2, -0.2 - gw); pt(-7.0, -0.1 - gw); pt(-7.0, 0.1 + gw); pt(-2.2, 0.2 + gw);
      HL.polyPath(ctx, SPTS, true);
      SPTS.length = 0; pt(-5.6, -1.1 - gw); pt(-6.1, -1.1 - gw); pt(-6.1, 1.1 + gw); pt(-5.6, 1.1 + gw);
      HL.polyPath(ctx, SPTS, true);
      /* スキッド */
      for (var sd = -1; sd <= 1; sd += 2) {
        SPTS.length = 0; pt(-2.0, sd * 1.1 - 0.07 - gw); pt(2.5, sd * 1.1 - 0.07 - gw); pt(2.5, sd * 1.1 + 0.07 + gw); pt(-2.0, sd * 1.1 + 0.07 + gw);
        HL.polyPath(ctx, SPTS, true);
      }
      ctx.fill();
    }
    /* ローターの影 */
    var w = this.w, R = this.R, m = U.smooth(10, 30, w);
    var hubH = this.y + this.HUB, off2 = hubH / tanEl;
    var cx = this.x - Math.sin(sun.az) * off2, cz = this.z - Math.cos(sun.az) * off2;
    if (m > 0.01) {
      SPTS.length = 0;
      for (i = 0; i < 28; i++) { an = i / 28 * TAU; SPTS.push(cx + Math.cos(an) * R, gy, cz + Math.sin(an) * R); }
      ctx.globalAlpha = a * 0.22 * m;
      HL.fillPoly(ctx, SPTS, 'rgba(20,26,30,1)');
    }
    ctx.globalAlpha = a * (0.7 - 0.6 * m);
    ctx.fillStyle = 'rgba(20,26,30,1)';
    ctx.beginPath();
    for (var b = 0; b < 4; b++) {
      var ps = this.psi + b * Math.PI / 2 + this.h, c = Math.cos(ps), sn = Math.sin(ps);
      SPTS.length = 0;
      SPTS.push(cx + c * 0.3 - sn * 0.15, gy, cz + sn * 0.3 + c * 0.15, cx + c * R - sn * 0.15, gy, cz + sn * R + c * 0.15,
        cx + c * R + sn * 0.15, gy, cz + sn * R - c * 0.15, cx + c * 0.3 + sn * 0.15, gy, cz + sn * 0.3 - c * 0.15);
      HL.polyPath(ctx, SPTS, true);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  /* ---------- 機体 ---------- */
  /* 横から近くで見るときは細かい絵、ななめ・遠くでは立体の形 */
  var SUN = [0, 0, 0], LIGHT = { FW: FW, UP: UP, RT: RT, L: SUN };
  H.drawBody = function (ctx, alpha) {
    var s = this.ss, f = this.f, af = Math.abs(f);
    var wSide = U.smooth(0.86, 0.96, af);
    if (s < 4) wSide = 0;
    this.wSide = wSide;
    var e = HL.sky.env;
    axes(this.h, this.p, this.r);
    var ce = Math.cos(e.sunEl);
    SUN[0] = Math.sin(e.sunAz) * ce; SUN[1] = Math.sin(e.sunEl); SUN[2] = Math.cos(e.sunAz) * ce;
    if (wSide < 0.999) {
      HL.model.draw(ctx, this, alpha, LIGHT);
      this.tailXform3D = true;
      this.drawTailRotor(ctx, alpha * (1 - wSide));
    }
    if (wSide > 0.001) {
      var dpr = V.dpr;
      var img = s * dpr * 0.98 < this.cacheK * 0.4 ? this.cacheS : this.cache;
      var k = this.cacheK * img.width / this.cache.width;
      ctx.save();
      ctx.translate(this.sx, this.sy);
      ctx.rotate(this.rot);
      ctx.scale(f * s / k, s / k);
      ctx.globalAlpha = alpha * wSide;
      ctx.drawImage(img, MINX * k, -MAXY * k);
      ctx.restore();
      this.tailXform3D = false;
      this.drawTailRotor(ctx, alpha * wSide);
    }
    ctx.globalAlpha = 1;
  };
  /* 機体の点（m）→ 画面：絵のときは絵に合わせ、立体のときは立体に合わせる */
  var LW = {};
  H.localToScreen = function (lx, ly, lz, out) {
    if ((this.wSide || 0) >= 0.5) return this.toScreen(lx, ly, out);
    axes(this.h, this.p, this.r);
    var k = this.k || 1; lx *= k; ly *= k; lz *= k;
    cam.proj(this.x + FW[0] * lx + UP[0] * ly + RT[0] * lz, this.y + FW[1] * lx + UP[1] * ly + RT[1] * lz,
      this.z + FW[2] * lx + UP[2] * ly + RT[2] * lz, out);
    return out;
  };

  /* 機体の点（m）→ 世界（ロープのフックなど） */
  H.localToWorld = function (lx, ly, lz, out) {
    axes(this.h, this.p, this.r);
    out.x = this.x + FW[0] * lx + UP[0] * ly + RT[0] * lz;
    out.y = this.y + FW[1] * lx + UP[1] * ly + RT[1] * lz;
    out.z = this.z + FW[2] * lx + UP[2] * ly + RT[2] * lz;
    return out;
  };
  /* 見る人の側の横（+1 右 / -1 左） */
  H.nearSide = function () {
    axes(this.h, this.p, this.r);
    return (RT[0] * (cam.ex - this.x) + RT[1] * (cam.ey - this.y) + RT[2] * (cam.ez - this.z)) >= 0 ? 1 : -1;
  };

  /* ---------- 開いたドア（強く着地したとき） ---------- */
  var DP = {}, DOOR = [[0.16, 2.3], [0.16, 0.9], [-1.12, 0.92], [-1.22, 2.25]];
  H.drawDoor = function (ctx, alpha) {
    var k = this.door; if (k < 0.01) return;
    var zs = this.nearSide() * 0.8, a = k * 1.15, hx = 0.16, i;
    ctx.globalAlpha = alpha;
    /* 中（暗い）とすわっている人の影 */
    ctx.fillStyle = sh([34, 38, 46], 1);
    ctx.beginPath();
    for (i = 0; i < 4; i++) { this.localToScreen(DOOR[i][0], DOOR[i][1], zs, DP); if (i) ctx.lineTo(DP.x, DP.y); else ctx.moveTo(DP.x, DP.y); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = sh([70, 76, 90], 1);
    this.localToScreen(-0.55, 1.55, zs, DP);
    ctx.beginPath(); ctx.arc(DP.x, DP.y, Math.max(1, 0.3 * this.ss), 0, TAU); ctx.fill();
    /* ドアの板：前のふちを軸に外へ開く */
    ctx.fillStyle = sh(this.paint.body, 0.95);
    ctx.beginPath();
    for (i = 0; i < 4; i++) {
      var dx = DOOR[i][0] - hx, px = hx + dx * Math.cos(a), pz = zs + Math.sign(zs) * -dx * Math.sin(a);
      this.localToScreen(px, DOOR[i][1], pz, DP);
      if (i) ctx.lineTo(DP.x, DP.y); else ctx.moveTo(DP.x, DP.y);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = sh([30, 30, 34], 1, 0.6); ctx.lineWidth = Math.max(0.7, 0.025 * this.ss); ctx.stroke();
    /* ドアの窓 */
    ctx.fillStyle = sh([60, 84, 110], 1);
    ctx.beginPath();
    var WIN = [[0.06, 2.18], [0.06, 1.62], [-0.86, 1.6], [-1.04, 2.18]];
    for (i = 0; i < 4; i++) {
      var dx2 = WIN[i][0] - hx, px2 = hx + dx2 * Math.cos(a), pz2 = zs + Math.sign(zs) * -dx2 * Math.sin(a);
      this.localToScreen(px2, WIN[i][1], pz2, DP);
      if (i) ctx.lineTo(DP.x, DP.y); else ctx.moveTo(DP.x, DP.y);
    }
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  };

  /* ---------- 目が回る：頭の上をまわる星 ---------- */
  H.drawDizzy = function (ctx, alpha) {
    var k = this.dizzy; if (k < 0.02) return;
    var t = HL.time, s = this.ss;
    this.localToScreen(0.9, 3.0, 0, DP);
    var cx = DP.x, cy = DP.y - 1.4 * s, rx = 1.5 * s, ry = 0.42 * s;
    /* うずまき（うすく） */
    ctx.globalAlpha = alpha * k * 0.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, 0.06 * s);
    ctx.beginPath();
    for (var i = 0; i <= 40; i++) {
      var u = i / 40, an = -t * 5 + u * TAU * 1.6, rr = u;
      var x = cx + Math.cos(an) * rx * 0.55 * rr, y = cy + Math.sin(an) * ry * 0.55 * rr;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    for (var n = 0; n < 4; n++) {
      var an2 = t * 4.2 + n * TAU / 4, sx = cx + Math.cos(an2) * rx, sy = cy + Math.sin(an2) * ry;
      var sz = Math.max(5, 0.26 * s) * (0.8 + 0.25 * Math.sin(an2));
      ctx.globalAlpha = alpha * k * (0.75 + 0.25 * Math.sin(an2));
      if (HL.fx && HL.fx.star) HL.fx.star(ctx, sx, sy, sz, alpha * k, n % 2 ? 1 : 0);
    }
    ctx.globalAlpha = 1;
  };

  var T1 = {}, T2 = {};
  /* 尾のローター（機体の絵の面と同じ向き） */
  H.drawTailRotor = function (ctx, alpha) {
    var s = this.ss, w = this.w * 5.3, R = 0.8, m = U.smooth(5, 16, w);
    if (s * R < 1.5) return;
    ctx.save();
    if (this.tailXform3D) {
      /* 立体：尾の右側、機体と同じ向きの面 */
      var vk = this.k || 1;
      var tx = this.x + (FW[0] * -7.02 + UP[0] * 2.42 + RT[0] * 0.3) * vk, ty = this.y + (FW[1] * -7.02 + UP[1] * 2.42 + RT[1] * 0.3) * vk,
        tz = this.z + (FW[2] * -7.02 + UP[2] * 2.42 + RT[2] * 0.3) * vk;
      cam.proj(tx, ty, tz, T1); var c0x = T1.x, c0y = T1.y;
      cam.proj(tx + FW[0] * vk, ty + FW[1] * vk, tz + FW[2] * vk, T1); var ax = T1.x - c0x, ay = T1.y - c0y;
      cam.proj(tx + UP[0] * vk, ty + UP[1] * vk, tz + UP[2] * vk, T1); var bx = T1.x - c0x, by = T1.y - c0y;
      if (Math.abs(ax * by - ay * bx) < 0.02) {
        /* 真うしろ：細い線 */
        ctx.restore();
        ctx.globalAlpha = alpha * 0.5; ctx.strokeStyle = 'rgba(60,62,66,1)'; ctx.lineWidth = Math.max(0.7, 0.05 * s);
        ctx.beginPath(); ctx.moveTo(c0x - bx * R, c0y - by * R); ctx.lineTo(c0x + bx * R, c0y + by * R); ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      ctx.transform(ax, ay, -bx, -by, c0x, c0y);
      ctx.scale(1, -1);
    } else {
      ctx.translate(this.sx, this.sy); ctx.rotate(this.rot); ctx.scale(this.f * s, -s);
      ctx.translate(-7.02, 2.42);
    }
    ctx.globalAlpha = alpha;
    if (m > 0.01) {
      var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      gr.addColorStop(0, 'rgba(70,72,76,' + (0.08 * m).toFixed(3) + ')');
      gr.addColorStop(0.8, 'rgba(70,72,76,' + (0.14 * m).toFixed(3) + ')');
      gr.addColorStop(0.92, 'rgba(200,190,120,' + (0.3 * m).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(70,72,76,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    }
    var sweep = w / 60, n = sweep < 0.05 ? 1 : Math.min(6, Math.ceil(sweep / 0.12));
    var ba = (1 - m * 0.85) / (n > 1 ? n * 0.6 : 1);
    ctx.fillStyle = sh([50, 52, 56], 1);
    for (var b = 0; b < 2; b++) {
      for (var k = 0; k < n; k++) {
        var a = this.tpsi + b * Math.PI - (n > 1 ? k / (n - 1) * sweep : 0);
        ctx.globalAlpha = alpha * Math.min(1, ba);
        ctx.save(); ctx.rotate(a);
        ctx.fillRect(0.08, -0.055, R - 0.08, 0.11);
        ctx.fillStyle = sh(this.paint.tip, 1); ctx.fillRect(R - 0.14, -0.055, 0.14, 0.11);
        ctx.fillStyle = sh([50, 52, 56], 1);
        ctx.restore();
      }
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = sh([90, 92, 98], 1);
    ctx.beginPath(); ctx.arc(0, 0, 0.1, 0, TAU); ctx.fill();
    ctx.restore();
  };

  /* ---------- 主ローター（立体で計算して、機体の絵の軸の位置に合わせる） ---------- */
  var HP = {}, HS = {};
  H.drawRotor = function (ctx, alpha) {
    var vk = this.k || 1, R = this.R * vk, w = this.w, s = this.ss * vk, hub = this.HUB * vk;
    axes(this.h, this.p, this.r);
    var hx = this.x + UP[0] * hub, hy = this.y + UP[1] * hub, hz = this.z + UP[2] * hub;
    cam.proj(hx, hy, hz, HP);
    var ws = this.wSide || 0;
    this.toScreen(0, this.HUB, HS);
    var offx = (HS.x - HP.x) * ws, offy = (HS.y - HP.y) * ws;
    if (ws < 1) { HS.x = HP.x + offx; HS.y = HP.y + offy; }
    var wf = U.clamp(w / 41, 0, 1);
    var tipDy = 0.2 * wf - 0.26 * (1 - wf);   /* 止まると先が垂れ、回ると少し上がる */
    var m = U.smooth(12, 30, w);
    ctx.globalAlpha = alpha;
    /* 円盤（回っているとき） */
    if (m > 0.01) {
      var cy = tipDy;
      cam.proj(hx + FW[0] * R + UP[0] * cy, hy + FW[1] * R + UP[1] * cy, hz + FW[2] * R + UP[2] * cy, T1);
      cam.proj(hx - FW[0] * R + UP[0] * cy, hy - FW[1] * R + UP[1] * cy, hz - FW[2] * R + UP[2] * cy, T2);
      var cx = (T1.x + T2.x) / 2 + offx, ccy = (T1.y + T2.y) / 2 + offy, ax = (T1.x - T2.x) / 2, ay = (T1.y - T2.y) / 2;
      cam.proj(hx + RT[0] * R + UP[0] * cy, hy + RT[1] * R + UP[1] * cy, hz + RT[2] * R + UP[2] * cy, T1);
      cam.proj(hx - RT[0] * R + UP[0] * cy, hy - RT[1] * R + UP[1] * cy, hz - RT[2] * R + UP[2] * cy, T2);
      var bx = (T1.x - T2.x) / 2, by = (T1.y - T2.y) / 2;
      /* 見る向きと円盤の傾き：横から見るほど濃い */
      var vx = hx - cam.ex, vy = hy - cam.ey, vz = hz - cam.ez, vl = Math.sqrt(vx * vx + vy * vy + vz * vz);
      var sinA = Math.abs((vx * UP[0] + vy * UP[1] + vz * UP[2]) / vl);
      var dens = U.clamp(0.1 / Math.max(0.1, sinA), 0.35, 1);
      var det = ax * by - ay * bx;
      if (Math.abs(det) > 0.5) {
        ctx.save();
        ctx.transform(ax, ay, bx, by, cx, ccy);
        var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        gr.addColorStop(0, 'rgba(40,42,46,' + (0.1 * m * dens).toFixed(3) + ')');
        gr.addColorStop(0.75, 'rgba(40,42,46,' + (0.16 * m * dens).toFixed(3) + ')');
        gr.addColorStop(0.93, 'rgba(40,42,46,' + (0.3 * m * dens).toFixed(3) + ')');
        gr.addColorStop(0.97, sh(this.paint.tip, 0.9, 0.22 * m * dens));
        gr.addColorStop(1, 'rgba(40,42,46,0)');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
        /* 羽根がつくる、かすかなすじ */
        var sw = Math.min(1.2, w / 60 * 1.6);
        ctx.fillStyle = 'rgba(40,42,46,' + (0.12 * m * dens).toFixed(3) + ')';
        ctx.beginPath();
        for (var b = 0; b < 4; b++) {
          var a0 = -(this.psi + b * Math.PI / 2);
          ctx.moveTo(0, 0); ctx.arc(0, 0, 1, a0, a0 + sw, false); ctx.closePath();
        }
        ctx.fill();
        /* 回しすぎ：にじ色にきらきら */
        var ov = Math.max(this.dizzy || 0, this.over || 0);
        if (ov > 0.02) {
          var RC = ['255,90,90', '255,190,60', '250,240,90', '90,220,120', '80,160,255', '190,120,255'];
          for (var c6 = 0; c6 < 6; c6++) {
            var a6 = -(this.psi * 0.5) + c6 * TAU / 6;
            ctx.fillStyle = 'rgba(' + RC[c6] + ',' + (0.3 * ov * dens).toFixed(3) + ')';
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 0.98, a6, a6 + TAU / 6); ctx.closePath(); ctx.fill();
          }
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * ov).toFixed(3) + ')'; ctx.lineWidth = 0.03;
          ctx.beginPath(); ctx.arc(0, 0, 0.97, 0, TAU); ctx.stroke();
        }
        ctx.restore();
      } else {
        /* ほぼ真横：うすい線 */
        ctx.strokeStyle = 'rgba(40,42,46,' + (0.45 * m).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, 0.08 * s);
        ctx.beginPath(); ctx.moveTo(cx - ax, ccy - ay); ctx.lineTo(cx + ax, ccy + ay); ctx.stroke();
      }
    }
    /* 1枚1枚の羽根（ゆっくりのときははっきり、速いとぶれる） */
    var balpha = 1 - m * 0.9;
    if (balpha > 0.02) {
      var sweep = w / 60 * 1.2, n = sweep < 0.04 ? 1 : Math.min(7, Math.ceil(sweep / 0.07));
      var ga = balpha * (n > 1 ? Math.min(1, 1.8 / n) : 1);
      var bodyCol = sh([46, 48, 52], 1), tipCol = sh(this.paint.tip, 1);
      for (var k = 0; k < n; k++) {
        ctx.globalAlpha = alpha * ga * (n > 1 ? (1 - k / n * 0.6) : 1);
        for (var bb = 0; bb < 4; bb++) {
          var ps = this.psi + bb * Math.PI / 2 - (n > 1 ? k / (n - 1) * sweep : 0);
          this.blade(ctx, hx, hy, hz, ps, tipDy * vk, offx, offy, bodyCol, tipCol, s, R);
        }
      }
    }
    ctx.globalAlpha = alpha;
    /* ハブ（回っている頭） */
    var hr = Math.max(1.2, 0.36 * s);
    ctx.fillStyle = sh([58, 60, 66], 1);
    ctx.beginPath(); ctx.ellipse(HS.x, HS.y, hr, hr * 0.32, this.rot, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  };
  var BP = [];
  var SPAN = [0.32, 1.8, 3.5, 4.75, 5.2];
  H.blade = function (ctx, hx, hy, hz, ps, tipDy, offx, offy, bodyCol, tipCol, s, R) {
    var c = Math.cos(ps), sn = Math.sin(ps), kk = R / this.R;
    /* 羽根の向き（上から見て左回り）と、羽根の幅の向き */
    var dx = FW[0] * c - RT[0] * sn, dy = FW[1] * c - RT[1] * sn, dz = FW[2] * c - RT[2] * sn;
    var qx = -FW[0] * sn - RT[0] * c, qy = -FW[1] * sn - RT[1] * c, qz = -FW[2] * sn - RT[2] * c;
    var ch = 0.15 * kk;
    BP.length = 0;
    var i, r, u, zz, P = T1;
    for (i = 0; i < SPAN.length; i++) {
      r = SPAN[i] * kk; u = r / R; zz = tipDy * u * u;
      cam.proj(hx + dx * r + qx * ch + UP[0] * zz, hy + dy * r + qy * ch + UP[1] * zz, hz + dz * r + qz * ch + UP[2] * zz, P);
      BP.push(P.x + offx, P.y + offy);
    }
    for (i = SPAN.length - 1; i >= 0; i--) {
      r = SPAN[i] * kk; u = r / R; zz = tipDy * u * u;
      cam.proj(hx + dx * r - qx * ch + UP[0] * zz, hy + dy * r - qy * ch + UP[1] * zz, hz + dz * r - qz * ch + UP[2] * zz, P);
      BP.push(P.x + offx, P.y + offy);
    }
    var n = SPAN.length;
    ctx.fillStyle = bodyCol; ctx.strokeStyle = bodyCol;
    ctx.lineWidth = Math.max(0.8, 0.05 * s);
    ctx.beginPath(); ctx.moveTo(BP[0], BP[1]);
    for (i = 1; i < n * 2; i++) ctx.lineTo(BP[i * 2], BP[i * 2 + 1]);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    /* 先の色 */
    ctx.fillStyle = tipCol; ctx.strokeStyle = tipCol;
    ctx.beginPath();
    ctx.moveTo(BP[(n - 2) * 2], BP[(n - 2) * 2 + 1]); ctx.lineTo(BP[(n - 1) * 2], BP[(n - 1) * 2 + 1]);
    ctx.lineTo(BP[n * 2], BP[n * 2 + 1]); ctx.lineTo(BP[(n + 1) * 2], BP[(n + 1) * 2 + 1]);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };

  /* ---------- 灯（光の輪を足す） ---------- */
  var LP = {};
  H.drawLights = function (ctx, glows, alpha) {
    var t = HL.time, s = this.ss, dk = HL.sky.env.dusk, gk = 0.3 + 0.7 * dk;
    ctx.globalCompositeOperation = 'lighter';
    var minR = 2.5 + 2 * dk;
    /* 赤い衝突防止灯：1秒ごとに光る */
    if (this.beacon > 0.01) {
      var ph = (t * 1.05) % 1, k1 = ph < 0.14 ? Math.sin(ph / 0.14 * Math.PI) : 0;
      var ph2 = (t * 1.05 + 0.5) % 1, k2 = ph2 < 0.14 ? Math.sin(ph2 / 0.14 * Math.PI) : 0;
      if (k1 > 0) { this.localToScreen(-0.55, 2.86, 0, LP); glowAt(ctx, glows.red, LP, Math.max(minR, 0.75 * gk * s), alpha * k1 * this.beacon); }
      if (k2 > 0) { this.localToScreen(0.3, 0.76, 0, LP); glowAt(ctx, glows.red, LP, Math.max(minR, 0.65 * gk * s), alpha * k2 * this.beacon); }
    }
    if (this.nav > 0.01) {
      this.localToScreen(-5.78, 1.95, 1.12, LP); glowAt(ctx, glows.green, LP, Math.max(2, 0.3 * gk * s), alpha * this.nav * (0.45 + 0.4 * dk));
    }
    if (this.strobe > 0.01) {
      var p3 = (t * 0.75) % 1, k3 = p3 < 0.05 ? 1 : (p3 > 0.12 && p3 < 0.17 ? 1 : 0);
      if (k3) { this.localToScreen(-7.28, 3.07, 0, LP); glowAt(ctx, glows.white, LP, Math.max(minR + 1, 0.9 * gk * s), alpha * this.strobe); }
    }
    if (this.land > 0.01) {
      this.localToScreen(2.3, 0.86, 0, LP); glowAt(ctx, glows.white, LP, Math.max(2, 0.4 * gk * s), alpha * this.land * 0.5);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };
  function glowAt(ctx, img, p, r, a) {
    if (a <= 0.003) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(img, p.x - r, p.y - r, r * 2, r * 2);
  }

  H.init = function () {
    this.buildPath();
    this.park();
  };
})(window);
