// ヨロヨロおつかい — オチ（転んだあと、運んでいた物が飛んで落ちて、そのあと毎回ちがう できごとが起きる）
// 落ち方は運ぶ物ごと（スイカは割れる・金魚ははねる・ケーキはさかさま…）× できごと × 毎回の小さなちがい（向き・速さ・大きさ・ことば）
// o はゲーム側（main.js）が渡す道具箱。o.t＝オチが始まってからの秒（マイナスのあいだは待つ）、o.s＝1mの大きさ（画面の点）
// o.base()＝主人公の足もと（画面）、o.hero()＝主人公の頭（画面）、o.item(x, y, k, rot)＝運んでいた物をかく、o.itemId
(function () {
  const INK = '#3b2a1e', TAU = Math.PI * 2, LAND = 0.7;
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => cl((t - a) / (b - a));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (p) => p * p * (3 - 2 * p);
  const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // --- 小さな絵 ---
  const P = (c, fn, fill, lw) => { c.beginPath(); fn(); if (fill) { c.fillStyle = fill; c.fill(); } c.lineWidth = lw || 3; c.strokeStyle = INK; c.stroke(); };
  const circ = (c, x, y, r, fill, lw) => P(c, () => c.arc(x, y, r, 0, TAU), fill, lw);
  const ell = (c, x, y, rx, ry, rot, fill, lw) => P(c, () => c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU), fill, lw);
  function cloud(c, x, y, r, col, n = 6, seed = 1) {
    const lw = Math.max(2.5, r * 0.08);
    for (const [rr, k] of [[r + lw, INK], [r, col]]) { c.fillStyle = k; c.beginPath(); for (let i = 0; i < n; i++) { const an = (i / n) * TAU + seed, px = x + Math.cos(an) * r * 0.7, py = y + Math.sin(an) * r * 0.45; c.moveTo(px + rr * 0.45, py); c.arc(px, py, rr * 0.45, 0, TAU); } c.fill(); }
  }
  function crow(c, x, y, s, t, dir, holding) {
    c.save(); c.translate(x, y); c.scale(dir, 1);
    const f = Math.sin(t * 22) * 0.9;
    P(c, () => { c.moveTo(-s * 0.05, -s * 0.02); c.lineTo(-s * 0.3, -s * 0.05 - f * s * 0.2); c.lineTo(-s * 0.12, s * 0.05); c.closePath(); }, '#2b2b35');
    ell(c, 0, 0, s * 0.2, s * 0.11, 0, '#2b2b35');
    circ(c, s * 0.17, -s * 0.07, s * 0.08, '#2b2b35');
    P(c, () => { c.moveTo(s * 0.23, -s * 0.09); c.lineTo(s * 0.36, -s * 0.05); c.lineTo(s * 0.23, -s * 0.03); c.closePath(); }, '#ffb020', 2);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 0.19, -s * 0.09, s * 0.02, 0, TAU); c.fill();
    P(c, () => { c.moveTo(s * 0.05, -s * 0.04); c.lineTo(-s * 0.15, -s * 0.18 + f * s * 0.2); c.lineTo(-s * 0.02, s * 0.04); c.closePath(); }, '#3a3a48');
    c.restore();
  }
  function cat(c, x, y, s, t, dir, col, lick) {
    c.save(); c.translate(x, y); c.scale(dir, 1);
    P(c, () => { c.moveTo(-s * 0.22, -s * 0.15); c.quadraticCurveTo(-s * 0.42, -s * (0.35 + Math.sin(t * 4) * 0.08), -s * 0.36, -s * 0.5); }, null, s * 0.06);
    c.save(); c.strokeStyle = col; c.lineWidth = s * 0.035; c.lineCap = 'round'; c.beginPath(); c.moveTo(-s * 0.22, -s * 0.15); c.quadraticCurveTo(-s * 0.42, -s * (0.35 + Math.sin(t * 4) * 0.08), -s * 0.36, -s * 0.5); c.stroke(); c.restore();
    ell(c, 0, -s * 0.14, s * 0.25, s * 0.14, 0, col);
    for (const dx of [-0.15, 0.12]) P(c, () => c.rect(dx * s - s * 0.03, -s * 0.06, s * 0.06, s * 0.06), col, 2);
    circ(c, s * 0.24, -s * 0.28, s * 0.13, col);
    for (const d of [-1, 1]) P(c, () => { c.moveTo(s * (0.24 + d * 0.1), -s * 0.36); c.lineTo(s * (0.24 + d * 0.11), -s * 0.47); c.lineTo(s * (0.24 + d * 0.02), -s * 0.4); c.closePath(); }, col, 2);
    c.fillStyle = INK; for (const d of [-1, 1]) { c.beginPath(); c.arc(s * (0.27 + d * 0.05), -s * 0.3, s * 0.014, 0, TAU); c.fill(); }
    if (lick) { const k = Math.abs(Math.sin(t * 14)); ell(c, s * 0.33, -s * 0.22 + k * s * 0.03, s * 0.03, s * (0.02 + k * 0.03), 0, '#ff7a9a', 1.5); }
    c.restore();
  }
  function dog(c, x, y, s, t, dir, holding) {
    c.save(); c.translate(x, y); c.scale(dir, 1);
    const run = Math.sin(t * 24) * 0.5;
    for (const [dx, k] of [[-0.18, 1], [-0.1, -1], [0.12, -1], [0.2, 1]]) { c.save(); c.translate(dx * s, -s * 0.16); c.rotate(run * k); P(c, () => c.rect(-s * 0.025, 0, s * 0.05, s * 0.16), '#c98b4a', 2); c.restore(); }
    ell(c, 0, -s * 0.2, s * 0.26, s * 0.12, 0, '#c98b4a');
    P(c, () => { c.moveTo(-s * 0.24, -s * 0.25); c.lineTo(-s * 0.36, -s * (0.36 + run * 0.1)); }, null, 3);
    circ(c, s * 0.27, -s * 0.33, s * 0.12, '#c98b4a');
    ell(c, s * 0.21, -s * 0.33, s * 0.05, s * 0.1, 0.3, '#8a5a35', 2);
    ell(c, s * 0.38, -s * 0.31, s * 0.05, s * 0.035, 0, '#c98b4a', 2);
    c.fillStyle = INK; c.beginPath(); c.arc(s * 0.42, -s * 0.32, s * 0.018, 0, TAU); c.arc(s * 0.3, -s * 0.36, s * 0.016, 0, TAU); c.fill();
    c.restore();
  }
  function ant(c, x, y, s, t, k) {
    c.save(); c.translate(x, y); const b = Math.sin(t * 30 + k) * s * 0.01;
    c.strokeStyle = INK; c.lineWidth = 1.5; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * s * 0.025, -s * 0.03); c.lineTo(i * s * 0.035 + b, 0); c.stroke(); }
    c.fillStyle = INK; for (const [dx, r] of [[-0.04, 0.022], [0, 0.016], [0.035, 0.018]]) { c.beginPath(); c.arc(dx * s, -s * 0.035, r * s, 0, TAU); c.fill(); }
    c.restore();
  }
  function pigeon(c, x, y, s, t, dir, peck) {
    c.save(); c.translate(x, y); c.scale(dir, 1);
    const hb = peck ? Math.max(0, Math.sin(t * 12)) * s * 0.08 : 0;
    P(c, () => { c.moveTo(-s * 0.02, -s * 0.03); c.lineTo(-s * 0.02, 0); c.moveTo(s * 0.04, -s * 0.03); c.lineTo(s * 0.04, 0); }, null, 2);
    ell(c, 0, -s * 0.1, s * 0.13, s * 0.08, -0.1, '#a7adbd');
    circ(c, s * 0.11, -s * 0.18 + hb, s * 0.055, '#8f96a8');
    P(c, () => { c.moveTo(s * 0.16, -s * 0.18 + hb); c.lineTo(s * 0.21, -s * 0.16 + hb); c.lineTo(s * 0.16, -s * 0.15 + hb); }, '#ffb020', 1.5);
    c.fillStyle = INK; c.beginPath(); c.arc(s * 0.125, -s * 0.19 + hb, s * 0.012, 0, TAU); c.fill();
    c.restore();
  }
  function chick(c, x, y, s, t) {
    ell(c, x, y - s * 0.07, s * 0.08, s * 0.07, 0, '#ffd84d', 2);
    P(c, () => { c.moveTo(x + s * 0.07, y - s * 0.09); c.lineTo(x + s * 0.12, y - s * 0.075); c.lineTo(x + s * 0.07, y - s * 0.06); }, '#ff9a2a', 1.5);
    c.fillStyle = INK; c.beginPath(); c.arc(x + s * 0.035, y - s * 0.1, s * 0.012, 0, TAU); c.fill();
    P(c, () => { c.moveTo(x - s * 0.04, y - s * 0.07); c.lineTo(x - s * 0.1, y - s * (0.11 + Math.sin(t * 20) * 0.03)); c.lineTo(x - s * 0.03, y - s * 0.04); }, '#ffcf3d', 1.5);
  }
  function snail(c, x, y, s, t) {
    P(c, () => { c.moveTo(x - s * 0.12, y); c.quadraticCurveTo(x + s * 0.05, y + s * 0.01, x + s * 0.12, y - s * 0.03); c.lineTo(x + s * 0.13, y - s * 0.09); c.lineTo(x - s * 0.12, y); }, '#d9c39a', 2);
    for (const d of [0, 0.03]) P(c, () => { c.moveTo(x + s * (0.11 + d), y - s * 0.07); c.lineTo(x + s * (0.13 + d * 2), y - s * 0.14); }, null, 1.5);
    circ(c, x - s * 0.02, y - s * 0.08, s * 0.08, '#c07a3a');
    c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); for (let a = 0; a < 10; a += 0.3) c.lineTo(x - s * 0.02 + Math.cos(a) * s * 0.007 * a, y - s * 0.08 + Math.sin(a) * s * 0.007 * a); c.stroke();
  }
  function frog(c, x, y, s, t) {
    const j = Math.max(0, Math.sin(t * 3)) ** 8 * s * 0.05;
    ell(c, x, y - s * 0.07 - j, s * 0.12, s * 0.08, 0, '#5fc35a');
    for (const d of [-1, 1]) { circ(c, x + d * s * 0.06, y - s * 0.15 - j, s * 0.04, '#5fc35a', 2); c.fillStyle = INK; c.beginPath(); c.arc(x + d * s * 0.06, y - s * 0.155 - j, s * 0.015, 0, TAU); c.fill(); }
    P(c, () => c.arc(x, y - s * 0.08 - j, s * 0.05, 0.3, Math.PI - 0.3), null, 2);
  }
  function fly(c, x, y, s, t, k) {
    c.save(); c.globalAlpha = 0.8; c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 1;
    const f = Math.sin(t * 60 + k) * s * 0.01;
    c.beginPath(); c.ellipse(x - s * 0.015, y - s * 0.02 - f, s * 0.02, s * 0.012, -0.5, 0, TAU); c.ellipse(x + s * 0.015, y - s * 0.02 - f, s * 0.02, s * 0.012, 0.5, 0, TAU); c.fill(); c.stroke();
    c.globalAlpha = 1; c.fillStyle = INK; c.beginPath(); c.arc(x, y, s * 0.015, 0, TAU); c.fill(); c.restore();
  }
  function butterfly(c, x, y, s, t, col) {
    const f = Math.abs(Math.sin(t * 9));
    for (const d of [-1, 1]) { ell(c, x + d * s * 0.04 * f, y - s * 0.02, s * 0.05 * f, s * 0.04, d * 0.4, col, 1.5); ell(c, x + d * s * 0.03 * f, y + s * 0.025, s * 0.035 * f, s * 0.028, -d * 0.4, col, 1.5); }
    c.fillStyle = INK; c.fillRect(x - s * 0.007, y - s * 0.05, s * 0.014, s * 0.1);
  }
  function mole(c, x, y, s, up) {
    c.save(); c.beginPath(); c.rect(x - s, y - s * 2, s * 2, s * 2); c.clip();
    const h = up * s * 0.25;
    ell(c, x, y - h + s * 0.12, s * 0.14, s * 0.2, 0, '#6b4a3a');
    ell(c, x, y - h - s * 0.02, s * 0.045, s * 0.03, 0, '#ff9aa8', 2);
    c.fillStyle = INK; for (const d of [-1, 1]) { c.beginPath(); c.arc(x + d * s * 0.05, y - h + s * 0.03, s * 0.012, 0, TAU); c.fill(); }
    for (const d of [-1, 1]) ell(c, x + d * s * 0.13, y - h + s * 0.1, s * 0.05, s * 0.035, d * 0.5, '#ffc7b8', 2);
    c.restore();
    ell(c, x, y, s * 0.2, s * 0.05, 0, '#8a5a35', 2);
  }
  function acorn(c, x, y, s, rot) {
    c.save(); c.translate(x, y); c.rotate(rot);
    ell(c, 0, s * 0.02, s * 0.045, s * 0.06, 0, '#c9873f', 2);
    P(c, () => { c.arc(0, -s * 0.02, s * 0.05, Math.PI, 0); c.closePath(); }, '#7a5230', 2);
    c.restore();
  }
  function leaf(c, x, y, s, rot, col) {
    c.save(); c.translate(x, y); c.rotate(rot);
    P(c, () => { c.moveTo(-s * 0.1, 0); c.quadraticCurveTo(0, -s * 0.08, s * 0.1, 0); c.quadraticCurveTo(0, s * 0.08, -s * 0.1, 0); }, col, 2);
    P(c, () => { c.moveTo(-s * 0.1, 0); c.lineTo(s * 0.08, 0); }, null, 1.5);
    c.restore();
  }
  function phone(c, x, y, s, rot) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.fillStyle = '#ffd9b8'; c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.ellipse(-s * 0.05, s * 0.25, s * 0.12, s * 0.2, 0.2, 0, TAU); c.fill(); c.stroke();
    P(c, () => c.roundRect ? c.roundRect(-s * 0.15, -s * 0.28, s * 0.3, s * 0.52, s * 0.05) : c.rect(-s * 0.15, -s * 0.28, s * 0.3, s * 0.52), '#33333d');
    circ(c, -s * 0.07, -s * 0.2, s * 0.035, '#6b8cff', 2);
    c.restore();
  }
  function balloon(c, x, y, s, col, ix, iy) {
    P(c, () => { c.moveTo(ix, iy); c.quadraticCurveTo(x - s * 0.1, (y + iy) / 2, x, y + s * 0.17); }, null, 1.5);
    P(c, () => { c.ellipse(x, y, s * 0.14, s * 0.17, 0, 0, TAU); }, col);
    c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(x - s * 0.05, y - s * 0.06, s * 0.03, s * 0.05, -0.4, 0, TAU); c.fill();
  }
  function ufo(c, x, y, s, beam, by) {
    if (beam > 0) { c.save(); c.globalAlpha = 0.35 * beam; c.fillStyle = '#fff36b'; c.beginPath(); c.moveTo(x - s * 0.08, y); c.lineTo(x + s * 0.08, y); c.lineTo(x + s * 0.25, by); c.lineTo(x - s * 0.25, by); c.closePath(); c.fill(); c.restore(); }
    ell(c, x, y - s * 0.05, s * 0.09, s * 0.07, 0, '#bfe6ff');
    ell(c, x, y, s * 0.25, s * 0.06, 0, '#9aa3b5');
  }

  const WORDS = {
    pudding: [jaen('ぷるん', 'JIGGLE'), jaen('ぷるるん', 'WOBBLE'), jaen('ぺちゃ', 'SPLAT')],
    goldpudding: [jaen('キラーン', 'SHINE'), jaen('ピカッ', 'GLINT')],
    cake: [jaen('べちゃ', 'SPLAT'), jaen('ぐしゃ', 'SQUISH'), jaen('ぺしゃ', 'SPLOT')],
    egg: [jaen('ペタッ', 'PLAP'), jaen('ぺちょ', 'PLOP')],
    suika: [jaen('パカッ', 'CRACK'), jaen('パッカーン', 'KRAK'), jaen('ぱかっ', 'SPLIT')],
    goldfish: [jaen('ピチピチ', 'FLIP FLOP'), jaen('ぴちっ', 'FLAP')],
    dango: [jaen('コロコロ', 'ROLL ROLL'), jaen('ころりん', 'ROLLIN')],
    thrown: [jaen('ポーン', 'BOING'), jaen('ひゅるる', 'WHEEE'), jaen('あっ', 'OOPS')],
  };
  const W = (o, key, list, x, y, from, opt = {}) => {
    const str = o.st.w[key] || (o.st.w[key] = pick(o.r, list)), op = Object.assign({ scr: true, size: o.s * 0.28, dur: 1.2 }, opt);
    const half = Math.min(o.W * 0.45, str.length * op.size * (/^[ -~]+$/.test(str) ? 0.33 : 0.52)) + 6;
    o.word(str, cl(x, half, o.W - half), cl(y, op.size, o.H), from + LAND + (o.st.off || 0), op);
  };
  const AT = (o, t, key, fn) => o.at(t + LAND + (o.st.off || 0), key, fn);

  // --- 物ごとの落ち方（地面についた形） ---
  function drawLanded(o, x, y, k, extra = {}) {
    const c = o.c, s = o.s, id = o.itemId, st = o.st;
    if (st.gone) return;
    const sy = extra.sy ?? 1, rot = extra.rot || 0;
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(1, sy); c.translate(-x, -y);
    if (id === 'suika') { // 2つに割れる
      const g = (extra.split ?? 1) * s * 0.07;
      for (const d of [-1, 1]) { c.save(); c.beginPath(); c.rect(d < 0 ? x - s : x, y - s, s, s * 1.2); c.clip(); c.translate(x + d * g, y); c.rotate(d * 0.35 * (extra.split ?? 1)); o.item(0, -s * 0.15 * k, k * 1.6, 0); c.restore(); }
    } else if (id === 'cake') { // さかさまに べちゃ
      ell(c, x, y - s * 0.01, s * 0.24 * k, s * 0.04, 0, '#fff6e8', 2); o.item(x, y - s * 0.15 * k, k * 1.6, Math.PI);
    } else if (id === 'goldfish') { // 金魚ばちがたおれて、金魚がはねる
      o.item(x, y - s * 0.13 * k, k * 1.6, 1.2);
      ell(c, x + s * 0.12, y - s * 0.01, s * 0.12, s * 0.03, 0, 'rgba(150,210,255,.8)', 2);
      if (!st.fishGone) { const fx = x + s * (0.26 + (st.fishX || 0)), fy = y - s * 0.04 - Math.abs(Math.sin(o.t * 9)) * s * 0.15; c.save(); c.translate(fx, fy); c.rotate(Math.sin(o.t * 18) * 0.8); ell(c, 0, 0, s * 0.06, s * 0.035, 0, '#ff7a2f', 2); P(c, () => { c.moveTo(-s * 0.05, 0); c.lineTo(-s * 0.1, -s * 0.035); c.lineTo(-s * 0.1, s * 0.035); c.closePath(); }, '#ff7a2f', 2); c.restore(); }
    } else if (id === 'dango') { // くしからはずれて ころがる
      o.item(x - s * 0.05, y - s * 0.03, k * 1.6, Math.PI / 2);
      const rl = (st.roll ?? 1) * s * 0.35;
      [['#ff9ec7', 0.1], ['#fff', 0.2], ['#8fd36b', 0.3]].forEach(([col, d], i) => { const px = x + s * d + rl * (0.4 + i * 0.3); circ(c, px, y - s * 0.055, s * 0.055, col, 2); });
    } else if (id === 'pudding' && st.flat) { // ぺしゃんこ
      ell(c, x, y - s * 0.02, s * 0.2 * k, s * 0.04, 0, '#ffd84d', 2); ell(c, x, y - s * 0.045, s * 0.1 * k, s * 0.02, 0, '#8a4b1f', 2);
    } else {
      const j = id === 'pudding' || id === 'goldpudding' ? Math.sin(o.t * 20) * Math.exp(-Math.max(0, o.t - LAND) * 2.5) * 0.25 : 0;
      c.save(); c.translate(x, y); c.scale(1 + j, 1 - j); c.translate(-x, -y); o.item(x, y - s * 0.18 * k, k * 1.6, 0); c.restore();
      if (id === 'goldpudding') { const kk = (Math.sin(o.t * 6) + 1) / 2; c.fillStyle = `rgba(255,255,255,${0.4 + kk * 0.6})`; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.02 : s * 0.07, an = (i * Math.PI) / 4; c.lineTo(x + s * 0.18 + Math.cos(an) * r, y - s * 0.3 + Math.sin(an) * r); } c.closePath(); c.fill(); }
    }
    c.restore();
  }

  // --- できごと（落ちたあと）。q＝できごとが始まってからの秒 ---
  // under＝物の前にかく（物の後ろの絵）、over＝物のあとにかく。物を動かすときは st.ox / st.oy（1m 単位）、消すときは st.gone
  const EVENTS = [
    { id: 'crow', name: jaen('カラスが持っていく', 'A crow steals it'), over(o, q) {
      const { s, st } = o, d = st.dir, [ix, iy] = o.ipos(), sp = st.sp;
      const a = seg(q, 0.2, 0.2 + 0.8 / sp), b = seg(q, 0.3 + 0.8 / sp, 0.3 + 2.0 / sp);
      const sx = ix + d * o.W * 0.7, sy = iy - o.H * 0.35, ex = ix - d * o.W * 0.8, ey = iy - o.H * 0.45;
      const x = b > 0 ? lerp(ix, ex, ease(b)) : lerp(sx, ix, a), y = b > 0 ? lerp(iy - s * 0.25, ey, b) : lerp(sy, iy - s * 0.25, ease(a));
      if (b > 0) { st.gone = true; o.item(x, y + s * 0.22, 1.1, Math.sin(q * 8) * 0.3); }
      crow(o.c, x, y, s * 1.1 * st.k, q, -d);
      AT(o, 0.2, 'kaa', () => o.sfx('kaa')); W(o, 'crow', [jaen('カァー', 'CAW'), jaen('カァカァ', 'CAW CAW'), jaen('いただき', 'MINE')], x, y - s * 0.4, 0.3, { dur: 1.5 });
    } },
    { id: 'cat', name: jaen('ねこがなめる', 'A cat licks it'), over(o, q) {
      const { s, st } = o, [ix, iy] = o.ipos(), a = ease(seg(q, 0, 1 / st.sp));
      const x = lerp(-s * 0.6, ix - s * 0.33 * st.k, a);
      st.isy = 1 - seg(q, 1.4, 3.2) * 0.85; if (st.isy < 0.2) st.gone = true;
      cat(o.c, x, iy, s * 1.0 * st.k, q, 1, st.col2, q > 1.1 && !st.gone);
      AT(o, 1.1, 'meow', () => o.sfx('meow'));
      W(o, 'cat', [jaen('ペロペロ', 'LICK LICK'), jaen('ぺろり', 'SLURP')], ix, iy - s * 0.48, 1.2, { dur: 2.2 });
      if (st.gone) W(o, 'cat2', [jaen('ごちそうさま', 'YUM'), jaen('けぷっ', 'BURP')], ix - s * 0.4, iy - s * 0.9, 3.0, { dur: 99, size: s * 0.26 });
    } },
    { id: 'ants', name: jaen('アリが運ぶ', 'Ants carry it off'), over(o, q) {
      const { s, st } = o, [, iy] = o.ipos(), n = 8;
      st.ox = -seg(q, 1.2, 6) * 4.5 / st.sp;
      const [ix] = o.ipos();
      for (let i = 0; i < n; i++) { const x = q < 1.2 ? lerp(-s * 0.5 - i * s * 0.12, ix - s * 0.15 + (i % 4) * s * 0.1, seg(q, 0, 1.2)) : ix - s * 0.15 + (i % 4) * s * 0.1 - (i > 3 ? s * 0.05 : 0); ant(o.c, x, iy + (i > 3 ? s * 0.01 : 0), s * 1.2, q, i); }
      W(o, 'ants', [jaen('えっさ ほいさ', 'HEAVE HO'), jaen('わっせ わっせ', 'HUP HUP')], ix, iy - s * 0.48, 1.2, { dur: 99, size: s * 0.26 });
    } },
    { id: 'pigeon', name: jaen('ハトがつつく', 'Pigeons peck at it'), over(o, q) {
      const { s, st } = o, [ix, iy] = o.ipos();
      st.isy = 1 - seg(q, 1, 3.5) * 0.7;
      for (let i = 0; i < 1 + st.n % 3; i++) { const d = i % 2 ? 1 : -1, x = lerp(ix + d * o.W * 0.6, ix + d * s * (0.25 + i * 0.1), ease(seg(q, i * 0.2, 0.8 + i * 0.2))); pigeon(o.c, x, iy, s * 1.1 * st.k, q + i, -d, q > 0.9); }
      AT(o, 0.9, 'peck', () => o.sfx('squeak'));
      W(o, 'pigeon', [jaen('ツンツン', 'PECK PECK'), jaen('クルックー', 'COO COO')], ix, iy - s * 0.48, 1.0, { dur: 99, size: s * 0.28 });
    } },
    { id: 'dog', name: jaen('犬がくわえて走る', 'A dog runs off with it'), over(o, q) {
      const { s, st } = o, [ix, iy] = o.ipos(), d = st.dir;
      const a = seg(q, 0, 0.7 / st.sp), b = seg(q, 0.9, 0.9 + 1.2 / st.sp);
      const x = b > 0 ? lerp(ix, ix - d * o.W, b) : lerp(ix + d * o.W * 0.7, ix, ease(a));
      if (b > 0) { st.gone = true; o.item(x - d * s * 0.5, iy - s * 0.42, 0.9, 0); }
      dog(o.c, x + d * s * 0.25, iy, s * 1.0 * st.k, q, -d);
      AT(o, 0.75, 'wan', () => o.sfx('boing')); W(o, 'dog', [jaen('ワン！', 'WOOF!'), jaen('ワンワン', 'BARK BARK')], ix, iy - s * 0.48, 0.75, { dur: 1.6 });
    } },
    { id: 'photo', name: jaen('通りすがりに写真をとられる', 'A passerby snaps a photo'), over(o, q) {
      const { s, st } = o, up = ease(seg(q, 0, 0.5)) * (1 - ease(seg(q, 2.6, 3.2)));
      const x = o.W - s * 0.45, y = o.base()[1] + s * 0.6 - up * s * 0.95;
      phone(o.c, x, y, s * 0.9, -0.25);
      for (let i = 0; i < 1 + (st.n % 3); i++) { const t0 = 0.7 + i * 0.45; if (q > t0 && q < t0 + 0.12) { o.c.save(); o.c.fillStyle = 'rgba(255,255,255,.85)'; o.c.fillRect(0, 0, o.W, o.H); o.c.restore(); } AT(o, t0, 'snap' + i, () => o.sfx('pop')); }
      W(o, 'photo', [jaen('カシャッ', 'SNAP'), jaen('パシャ', 'CLICK'), jaen('映え〜', 'SO CUTE')], x - s * 0.4, y - s * 0.6, 0.7, { dur: 1.6 });
    } },
    { id: 'rain', name: jaen('主人公にだけ雨', 'Rain on just you'), over(o, q) {
      const { s } = o, [hx, hy] = o.hero(), cx = hx, cy = Math.max(s * 0.6, hy - s * 1.0), a = ease(seg(q, 0, 0.5));
      cloud(o.c, cx, cy - (1 - a) * s, s * 0.45, '#8d97a6', 6, 1);
      if (q > 0.5) { o.c.save(); o.c.strokeStyle = '#4fa3e0'; o.c.lineWidth = 3; for (let i = 0; i < 10; i++) { const k = ((q * 2 + i * 0.37) % 1), x = cx + (i - 4.5) * s * 0.07; o.c.beginPath(); o.c.moveTo(x, cy + s * 0.2 + k * s * 1.2); o.c.lineTo(x - 3, cy + s * 0.32 + k * s * 1.2); o.c.stroke(); } o.c.restore(); }
      W(o, 'rain', [jaen('ザー', 'POUR'), jaen('しとしと', 'drip drip'), jaen('なんで ぼくだけ', 'WHY ME')], cx + s * 0.5, cy - s * 0.4, 0.6, { dur: 99, size: s * 0.28 });
    } },
    { id: 'leaf', name: jaen('葉っぱが頭にのる', 'A leaf lands on your head'), over(o, q) {
      const { s, st } = o, [hx, hy] = o.hero(), p = seg(q, 0, 2.2 / st.sp);
      const x = hx + Math.sin(p * 9) * s * 0.4 * (1 - p), y = lerp(-s * 0.2, hy - s * 0.2, p);
      leaf(o.c, x, y, s * 1.3, Math.sin(p * 9) * 0.8, st.col3);
      W(o, 'leaf', [jaen('ひらり', 'flutter'), jaen('ぽとっ', 'plop')], hx + s * 0.5, hy - s * 0.6, 2.2 / st.sp, { dur: 99, size: s * 0.26 });
    } },
    { id: 'chick', name: jaen('小鳥が頭にとまる', 'A bird perches on you'), over(o, q) {
      const { s, st } = o, [hx, hy] = o.hero(), p = ease(seg(q, 0, 1.3 / st.sp));
      const x = lerp(hx + st.dir * o.W * 0.5, hx, p), y = lerp(hy - s * 1.5, hy - s * 0.18, p) - (p < 1 ? Math.sin(q * 25) * s * 0.03 : 0);
      chick(o.c, x, y, s * 1.4, q);
      W(o, 'chick', [jaen('ピヨ', 'TWEET'), jaen('ピヨピヨ', 'CHIRP CHIRP'), jaen('チュン', 'PEEP')], hx + s * 0.4, hy - s * 0.7, 1.4 / st.sp, { dur: 99, size: s * 0.26 });
    } },
    { id: 'snail', name: jaen('カタツムリがのぼる', 'A snail climbs on it'), over(o, q) {
      const { s } = o, [ix, iy] = o.ipos(), p = seg(q, 0, 4);
      const x = lerp(ix - s * 0.9, ix, Math.min(1, p * 1.3)), y = iy - (p > 0.75 ? seg(p, 0.75, 1) * s * 0.25 : 0);
      snail(o.c, x, y, s * 1.2, q);
      W(o, 'snail', [jaen('のそのそ', 'sloooow'), jaen('…', '...')], ix - s * 0.4, iy - s * 0.48, 0.5, { dur: 99, size: s * 0.26 });
    } },
    { id: 'wind', name: jaen('風で ころがっていく', 'The wind blows it away'), over(o, q) {
      const { s, st } = o, p = seg(q, 0.5, 2.5 / st.sp);
      st.ox = -st.dir * p * p * 6; st.irot = -st.dir * p * 14;
      if (q > 0.3 && q < 2.4) { o.c.save(); o.c.strokeStyle = 'rgba(255,255,255,.9)'; o.c.lineWidth = 4; o.c.lineCap = 'round'; for (let i = 0; i < 4; i++) { const k = ((q * 1.5 + i * 0.25) % 1), y = o.ipos()[1] - s * (0.2 + i * 0.3), x = st.dir > 0 ? o.W * (1 - k) : o.W * k; o.c.beginPath(); o.c.moveTo(x, y); o.c.lineTo(x + st.dir * s * 0.6, y); o.c.stroke(); } o.c.restore(); }
      AT(o, 0.4, 'whoosh', () => o.sfx('whoosh'));
      W(o, 'wind', [jaen('ヒュー', 'WHOOSH'), jaen('ビュオオ', 'FWOOO'), jaen('まってー', 'WAIT!')], o.W / 2, o.ipos()[1] - s * 1.1, 0.5, { dur: 1.8 });
    } },
    { id: 'melt', name: jaen('お日さまで とける', 'The sun melts it'), under(o, q) {
      const { s, st } = o, a = ease(seg(q, 0, 0.6)), x = s * 0.7, y = s * 0.7 + (1 - a) * -s * 1.2;
      o.c.save(); o.c.strokeStyle = '#ffb020'; o.c.lineWidth = 4; for (let i = 0; i < 10; i++) { const an = i * TAU / 10 + q; o.c.beginPath(); o.c.moveTo(x + Math.cos(an) * s * 0.32, y + Math.sin(an) * s * 0.32); o.c.lineTo(x + Math.cos(an) * s * 0.45, y + Math.sin(an) * s * 0.45); o.c.stroke(); } o.c.restore();
      circ(o.c, x, y, s * 0.26, '#ffd23a');
      o.c.fillStyle = INK; for (const d of [-1, 1]) { o.c.beginPath(); o.c.arc(x + d * s * 0.08, y - s * 0.03, s * 0.02, 0, TAU); o.c.fill(); }
      const [ix, iy] = o.ipos(), m = seg(q, 0.8, 3.5);
      st.isy = 1 - m * 0.8; if (m > 0) ell(o.c, ix, iy, s * (0.15 + m * 0.3), s * (0.02 + m * 0.03), 0, o.itemId === 'suika' ? '#ff7a7a' : o.itemId === 'goldfish' ? '#9fd6ff' : '#ffe08a', 2);
      W(o, 'melt', [jaen('とろ〜', 'MELT~'), jaen('じゅわ〜', 'SIZZLE'), jaen('あっつ', 'HOT')], ix, iy - s * 0.48, 1.0, { dur: 99, size: s * 0.28 });
    } },
    { id: 'acorn', name: jaen('どんぐりが頭に コツン', 'An acorn bonks you'), over(o, q) {
      const { s, st } = o, [hx, hy] = o.hero(), n = 1 + (st.n % 4);
      for (let i = 0; i < n; i++) { const t0 = 0.3 + i * 0.35, p = seg(q, t0, t0 + 0.4); if (q < t0) continue; const b = Math.max(0, q - t0 - 0.4); acorn(o.c, hx + (i - n / 2) * s * 0.08 + b * s * (i % 2 ? 0.8 : -0.8), p < 1 ? lerp(-s * 0.2, hy - s * 0.25, p * p) : hy - s * 0.25 - s * (b * 2.5 - b * b * 6), s * 1.3, q * 6); AT(o, t0 + 0.4, 'kotsu' + i, () => { o.sfx('bonk'); o.shake(3); }); }
      W(o, 'acorn', [jaen('コツン', 'BONK'), jaen('ポコッ', 'POK'), jaen('いてっ', 'OUCH')], hx + s * 0.4, hy - s * 0.6, 0.7, { dur: 1.2 + n * 0.35 });
    } },
    { id: 'ufo', name: jaen('小さなUFOが すいこむ', 'A tiny UFO beams it up'), over(o, q) {
      const { s, st } = o, [ix, iy] = o.ipos(), a = ease(seg(q, 0, 0.8)), up = seg(q, 1.1, 2.6), go = seg(q, 2.8, 3.6);
      const ux = ix + go * o.W * st.dir, uy = lerp(-s * 0.3, iy - s * 1.4, a) - go * s * 1.5;
      st.oy = up * 1.25; if (up >= 1) st.gone = true;
      ufo(o.c, ux, uy, s * 1.2, q > 0.9 && q < 2.7 ? 1 : 0, iy);
      AT(o, 0.9, 'ufo', () => o.sfx('ufo'));
      W(o, 'ufo', [jaen('ピロピロ', 'BLEEP BLOOP'), jaen('ミョンミョン', 'WUB WUB')], ix + s * 0.5, iy - s * 1.9, 0.9, { dur: 1.8, size: s * 0.28 });
    } },
    { id: 'flies', name: jaen('ハエがたかる', 'Flies swarm it'), over(o, q) {
      const { s } = o, [ix, iy] = o.ipos(), n = 3 + (o.st.n % 3), a = ease(seg(q, 0, 1));
      for (let i = 0; i < n; i++) { const an = q * (3 + i * 0.7) + i * 2, r = s * (0.15 + (i % 3) * 0.07); fly(o.c, lerp(o.W, ix + Math.cos(an) * r, a), lerp(-s, iy - s * 0.2 + Math.sin(an * 1.3) * r * 0.6, a), s * 1.3, q, i); }
      W(o, 'flies', [jaen('ブーン', 'BZZZ'), jaen('ぶんぶん', 'BUZZ BUZZ')], ix, iy - s * 0.48, 0.8, { dur: 99, size: s * 0.28 });
    } },
    { id: 'soul', name: jaen('物のたましいが ぬける', "The food's soul floats away"), over(o, q) {
      const { s, c } = o, [ix, iy] = o.ipos(), p = seg(q, 0.3, 3.5);
      if (q > 0.3) { c.save(); c.globalAlpha = 0.55 * (1 - seg(p, 0.7, 1)); const x = ix + Math.sin(q * 3) * s * 0.15, y = iy - s * 0.2 - p * s * 2; o.item(x, y, 1.1, Math.sin(q * 2) * 0.2); c.restore(); }
      AT(o, 0.3, 'soul', () => o.sfx('soul'));
      W(o, 'soul', [jaen('さようなら…', 'farewell...'), jaen('ふわ〜', 'floooat'), jaen('ありがとう…', 'thank you...')], ix + s * 0.5, iy - s * 1.6, 0.8, { dur: 99, size: s * 0.26 });
    } },
    { id: 'spot', name: jaen('スポットライト', 'Spotlight'), over(o, q) {
      const { s, c } = o, [bx, by] = o.base(), a = ease(seg(q, 0, 0.4));
      c.save(); c.fillStyle = `rgba(10,8,20,${0.72 * a})`; c.beginPath(); c.rect(0, 0, o.W, o.H); c.ellipse(bx, by - s * 0.5, s * 1.0, s * 1.2, 0, 0, TAU, true); c.fill('evenodd'); c.restore();
      AT(o, 0.05, 'spot', () => o.sfx('shut'));
      W(o, 'spot', [jaen('…', '...'), jaen('おしまい', 'THE END'), jaen('ちゃんちゃん', 'TA-DUM')], bx, by - s * 1.9, 0.6, { dur: 99, size: s * 0.3 });
    } },
    { id: 'balloon', name: jaen('ふうせんで とんでいく', 'It floats off on a balloon'), over(o, q) {
      const { s, st } = o, [ix, iy] = o.ipos(), p = seg(q, 0.8, 4);
      st.oy = p * p * 6; st.ox = Math.sin(q * 2) * 0.15 * p; st.irot = Math.sin(q * 3) * 0.2;
      const a = ease(seg(q, 0, 0.6)), [jx, jy] = o.ipos();
      balloon(o.c, jx + s * 0.05, jy - s * (0.15 + 0.9 * a), s * 1.3, st.col2 === '#f0a85a' ? '#e8303a' : '#4fb8ff', jx, jy - s * 0.15);
      W(o, 'balloon', [jaen('ふわ〜', 'floaty~'), jaen('あれれ', 'uh-oh'), jaen('いってらっしゃい', 'bye bye')], ix + s * 0.6, iy - s * 1.0, 0.9, { dur: 2.0, size: s * 0.28 });
    } },
    { id: 'mole', name: jaen('モグラが地面にひきこむ', 'A mole drags it under'), under(o, q) {
      const { s, st } = o, [ix, iy] = o.ipos(), up = seg(q, 0.2, 0.5) * (1 - seg(q, 1.4, 1.7));
      st.clip = q > 1.3; st.oy = -seg(q, 1.35, 1.8) * 0.5; if (q > 1.8) st.gone = true;
      mole(o.c, ix + s * 0.3, iy, s * 1.2, up);
      AT(o, 0.25, 'mole', () => o.sfx('pop')); AT(o, 1.4, 'moleg', () => o.sfx('trap'));
      W(o, 'mole', [jaen('モグッ', 'NOM'), jaen('ズボッ', 'SHLOOP')], ix, iy - s * 0.48, 1.4, { dur: 1.4 });
    } },
    { id: 'frog', name: jaen('カエルがすわる', 'A frog sits on it'), over(o, q) {
      const { s, st } = o, [ix, iy] = o.ipos(), p = seg(q, 0, 1.1);
      const x = lerp(ix - s * 1.4, ix, p), y = iy - s * 0.24 * Math.min(1, p * 3) - Math.abs(Math.sin(p * Math.PI * 3)) * s * 0.4 * (1 - p);
      frog(o.c, x, y, s * 1.1 * st.k, q);
      AT(o, 1.1, 'frog', () => o.sfx('boing'));
      W(o, 'frog', [jaen('ケロッ', 'RIBBIT'), jaen('ケロケロ', 'CROAK')], ix + s * 0.4, iy - s * 0.48, 1.1, { dur: 99, size: s * 0.28 });
    } },
    { id: 'butterfly', name: jaen('チョウがとまる', 'A butterfly lands on it'), over(o, q) {
      const { s, st } = o, [ix, iy] = o.ipos(), p = ease(seg(q, 0, 2));
      const x = lerp(o.W * 0.1, ix + s * 0.02, p) + Math.sin(q * 4) * s * 0.2 * (1 - p), y = lerp(o.H * 0.15, iy - s * 0.34, p) + Math.sin(q * 6) * s * 0.15 * (1 - p);
      butterfly(o.c, x, y, s * 1.4, q, st.col3 === '#8bd17c' ? '#ffd23a' : '#ff9ad0');
      W(o, 'butterfly', [jaen('ひらひら', 'flutter'), jaen('きれい', 'pretty')], ix + s * 0.5, iy - s * 0.8, 2.0, { dur: 99, size: s * 0.26 });
    } },
  ];

  const recent = [];
  function make(itemId, force = {}) {
    const seed = (Math.random() * 1e9) | 0, r = rng(seed);
    let list = EVENTS;
    const ws = list.map((e) => (recent.includes(e.id) ? (recent[recent.length - 1] === e.id ? 0 : 0.05) : 1));
    let k = r() * ws.reduce((a, b) => a + b, 0), ev = list[0];
    for (let i = 0; i < list.length; i++) { k -= ws[i]; if (k <= 0) { ev = list[i]; break; } }
    if (force.ochi) ev = EVENTS.find((e) => e.id === force.ochi) || ev;
    recent.push(ev.id); if (recent.length > 6) recent.shift();
    return { ev, r, seed, itemId, st: { w: {}, dir: r() < 0.5 ? 1 : -1, sp: 0.8 + r() * 0.5, k: 0.85 + r() * 0.35, n: Math.floor(r() * 12), col2: pick(r, ['#f0a85a', '#9a9aa6', '#3b3b44', '#fff6e8']), col3: pick(r, ['#8bd17c', '#ffb020', '#e8603a']), flat: r() < 0.35, spot: r() } };
  }

  function draw(o) {
    if (o.t < 0) return;
    const st = o.st, s = o.s, c = o.c, [bx, by] = o.base();
    // 物の落ちる場所：主人公の左（待っている人は右）
    const wx = o.waiterX ? o.waiterX() : o.W, lx = cl(Math.min(bx - s * (0.5 + (st.n % 3) * 0.08), wx - s * 0.85), s * 0.35, o.W - s * 0.4);
    st.ox = st.ox || 0; st.oy = st.oy || 0;
    o.ipos = () => [lx + st.ox * s, by - st.oy * s];
    const [hx, hy] = o.hero();
    c.save();
    if (o.t < LAND) { // 主人公から飛んで落ちる
      const p = o.t / LAND, x = lerp(hx, lx, p), y = lerp(hy, by, p) - Math.sin(p * Math.PI) * s * 1.1;
      o.item(x, y - s * 0.12, 1.2, p * TAU * (1 + (st.n % 2)) * (st.dir > 0 ? 1 : -1));
      W(o, 'thrown', WORDS.thrown, hx, hy - s * 0.5, -LAND, { dur: LAND, size: s * 0.28 });
      c.restore(); return;
    }
    const q = o.t - LAND;
    o.at(LAND, 'land', () => { o.sfx(o.itemId === 'suika' ? 'crack' : o.itemId === 'cake' || (o.itemId === 'pudding' && st.flat) ? 'splat' : 'thud'); o.dust(lx, by, 6); if (o.itemId === 'cake' || o.itemId === 'suika' || o.itemId === 'egg') o.splatS(lx, by - s * 0.1, o.itemId === 'suika' ? '#ff5a5a' : o.itemId === 'egg' ? '#ffb020' : '#fff6e8'); });
    if (st.isy === undefined) st.isy = 1; st.irot = st.irot || 0;
    if (o.ev.under) o.ev.under(o, q);
    const [ix, iy] = o.ipos();
    if (st.clip) { c.save(); c.beginPath(); c.rect(0, 0, o.W, by); c.clip(); }
    st.roll = Math.min(1, q * 2); st.fishX = Math.sin(q * 1.3) * 0.1;
    drawLanded(o, ix, iy, 1, { sy: st.isy, rot: st.irot, split: Math.min(1, q * 6) });
    if (st.clip) c.restore();
    W(o, 'land', WORDS[o.itemId] || WORDS.pudding, lx, by - s * 0.45, 0, { dur: 0.9 });
    st.off = 0.4; // できごとは、落ちて少したってから
    if (q > 0.4 && o.ev.over) o.ev.over(o, q - 0.4);
    st.off = 0;
    c.restore();
  }

  window.YoroOchi = { EVENTS, make, draw, ids: () => EVENTS.map((e) => e.id) };
})();
