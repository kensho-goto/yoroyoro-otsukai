// ヨロヨロおつかい — 怒り芸（転んだあと、待っている人が画面に出てきて、体で怒る・泣く・すねる）
// 出てき方 × 怒り方 × 強さ（続けて失敗した回数）× 毎回の小さなちがい の組み合わせで、毎回ちがう場面にする
// a はゲーム側（main.js）が渡す道具箱（ころび芸と同じ GAPI）。a.t＝出てからの秒、a.s＝1mの大きさ
// a.stand()＝立つ所（画面の x,y）、a.hero()＝主人公の画面の位置、a.body(x, y, face, pose)＝待っている人をかく
(function () {
  const INK = '#3b2a1e';
  const TAU = Math.PI * 2;
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => cl((t - a) / (b - a));
  const out3 = (p) => 1 - (1 - p) ** 3;
  const back = (p) => { const c = 1.9; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; };
  const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
  // 毎回ちがう、でも 1回の中ではかわらない乱数
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // --- 小さな絵 ---
  function cloud(c, x, y, r, col, n = 6, seed = 1) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < n; i++) { const an = (i / n) * TAU + seed; const px = x + Math.cos(an) * r * 0.7, py = y + Math.sin(an) * r * 0.45; c.moveTo(px + r * 0.45, py); c.arc(px, py, r * 0.45, 0, TAU); }
    c.fill();
  }
  function cloudInk(c, x, y, r, col, n = 6, seed = 1) { // ふちどりの雲（すけさせない。消すときは小さくする）
    if (r <= 1) return;
    c.save(); const lw = Math.max(2.5, r * 0.08);
    cloud(c, x, y, r + lw, INK, n, seed); cloud(c, x, y, r, col, n, seed); c.restore();
  }
  function bolt(c, x, y, h, w, col) {
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * 0.5, y + h * 0.42); c.lineTo(x + w * 0.1, y + h * 0.45); c.lineTo(x + w * 0.7, y + h);
    c.lineTo(x - w * 0.15, y + h * 0.52); c.lineTo(x + w * 0.22, y + h * 0.5); c.lineTo(x - w * 0.3, y); c.closePath();
    c.fillStyle = col; c.fill(); c.lineWidth = Math.max(2, w * 0.08); c.strokeStyle = INK; c.stroke();
  }
  function flame(c, x, y, r, t, k) {
    const f = 1 + Math.sin(t * 13 + k) * 0.12;
    for (const [col, m] of [['#ff5a2a', 1], ['#ffb02e', 0.66], ['#fff07a', 0.36]]) {
      c.beginPath(); c.moveTo(x - r * m, y); c.quadraticCurveTo(x - r * m * 1.05, y - r * m * 1.3 * f, x + Math.sin(t * 9 + k) * r * 0.2, y - r * m * 2.4 * f);
      c.quadraticCurveTo(x + r * m * 1.05, y - r * m * 1.3 * f, x + r * m, y); c.closePath(); c.fillStyle = col; c.fill();
      if (m === 1) { c.lineWidth = Math.max(2, r * 0.12); c.strokeStyle = INK; c.stroke(); }
    }
  }
  function slipper(c, x, y, s, rot, col) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.beginPath(); c.ellipse(0, 0, s * 0.2, s * 0.085, 0, 0, TAU); c.fillStyle = col; c.fill(); c.lineWidth = Math.max(2, s * 0.03); c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.ellipse(-s * 0.06, -s * 0.03, s * 0.09, s * 0.06, 0, Math.PI, TAU); c.fillStyle = '#fff'; c.fill(); c.stroke();
    c.restore();
  }
  function fan(c, x, y, s, rot) { // ハリセン
    c.save(); c.translate(x, y); c.rotate(rot);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(s * 0.62, -s * 0.2); c.lineTo(s * 0.66, s * 0.12); c.closePath(); c.fillStyle = '#fffbe8'; c.fill(); c.lineWidth = Math.max(2, s * 0.03); c.strokeStyle = INK; c.stroke();
    c.beginPath(); for (let i = 1; i < 5; i++) { c.moveTo(0, 0); c.lineTo(s * (0.62 + i * 0.01), -s * 0.2 + i * s * 0.064); } c.stroke();
    c.fillStyle = '#e8303a'; c.fillRect(-s * 0.02, -s * 0.03, s * 0.14, s * 0.06); c.strokeRect(-s * 0.02, -s * 0.03, s * 0.14, s * 0.06);
    c.restore();
  }
  function hand(c, x, y, s, col, rot) { // 手のひら＋4本の指（顔をおおう）
    c.save(); c.translate(x, y); c.rotate(rot); c.lineCap = 'round';
    for (const [w, k] of [[s * 0.075, INK], [s * 0.05, col]]) {
      c.strokeStyle = k; c.lineWidth = w;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-s * 0.06 + i * s * 0.045, 0); c.lineTo(-s * 0.08 + i * s * 0.05, -s * (0.17 - Math.abs(i - 1.5) * 0.02)); c.stroke(); }
    }
    c.beginPath(); c.ellipse(0, s * 0.02, s * 0.1, s * 0.075, 0, 0, TAU); c.fillStyle = col; c.fill(); c.lineWidth = Math.max(2, s * 0.025); c.strokeStyle = INK; c.stroke();
    c.restore();
  }
  function horns(c, x, y, s, col) {
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * s * 0.2, y + s * 0.03); c.quadraticCurveTo(x + d * s * 0.24, y - s * 0.08, x + d * s * 0.17, y - s * 0.17); c.quadraticCurveTo(x + d * s * 0.13, y - s * 0.05, x + d * s * 0.06, y); c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = Math.max(2, s * 0.025); c.strokeStyle = INK; c.stroke(); }
  }
  function drop(c, x, y, r, col = '#6cc5ff') { c.beginPath(); c.moveTo(x, y - r * 1.6); c.quadraticCurveTo(x + r, y - r * 0.2, x, y + r); c.quadraticCurveTo(x - r, y - r * 0.2, x, y - r * 1.6); c.fillStyle = col; c.fill(); c.lineWidth = Math.max(1.5, r * 0.3); c.strokeStyle = INK; c.stroke(); }
  function star(c, x, y, r, col = '#ffd23a') { c.beginPath(); for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = Math.max(1.5, r * 0.18); c.strokeStyle = INK; c.stroke(); }
  // 音のことば（画面の位置に）。words はいくつかの中から毎回ちがうものを出す
  const AT = (a, t, key, fn) => a.at(t + (a.st.off || 0), key, fn);
  const W = (a, list, x, y, from, o = {}) => {
    const str = a.st.words[list] || (a.st.words[list] = pick(a.r, WORDS[list])), op = Object.assign({ scr: true, size: a.s * 0.42 * a.k }, o);
    const half = Math.min(a.W * 0.45, str.length * op.size * (/^[ -~]+$/.test(str) ? 0.33 : 0.52)) + 6;
    const bx = a.st.bx || x; // はみ出すときは、人の反対がわへ
    if (x > bx && x + half > a.W) x = Math.max(half, bx - (x - bx) - a.s * 0.2);
    else if (x < bx && x - half < 0) x = Math.min(a.W - half, bx + (bx - x) + a.s * 0.2);
    a.word(str, cl(x, half, a.W - half), cl(y, op.size, a.H), from + (a.st.off || 0), op);
  };
  const WORDS = {
    stomp: [jaen('ドスッ', 'STOMP'), jaen('ドシン', 'THUD'), jaen('ダンッ', 'BAM'), jaen('ドスドス', 'STOMP STOMP')],
    steam: [jaen('プシューッ', 'PSSSHH'), jaen('ポッポー', 'TOOT TOOT'), jaen('シュボッ', 'FWOOSH'), jaen('ムキーッ', 'GRRR')],
    boom: [jaen('ボンッ', 'BOOM'), jaen('ドカーン', 'KABOOM'), jaen('バクハツ', 'BLOWUP')],
    hit: [jaen('スパーン', 'THWACK'), jaen('パコーン', 'BONK'), jaen('ペシッ', 'SMACK'), jaen('ポコッ', 'POK')],
    fan: [jaen('バシーン', 'WHAP'), jaen('スパコーン', 'SMAAACK'), jaen('ハリセン!', 'PAPER FAN!')],
    rumble: [jaen('ゴゴゴゴ', 'RUMBLE'), jaen('ゴゴゴ…', 'RRRMBL…'), jaen('ズゴゴゴ', 'DOOOOM')],
    thunder: [jaen('ピシャーン', 'KRAKOOM'), jaen('ゴロゴロ', 'RUMBLE'), jaen('ドンガラ', 'CRASH')],
    fire: [jaen('メラメラ', 'BLAZE'), jaen('ゴォォ', 'ROAR'), jaen('カッ', 'FLARE')],
    cry: [jaen('うわーん', 'WAAAH'), jaen('びえーん', 'BWAAAH'), jaen('えーん', 'WAH WAH'), jaen('ぐすっ', 'sniff')],
    sad: [jaen('しくしく', 'sob sob'), jaen('しょんぼり', 'mope'), jaen('ずーん', 'gloom')],
    down: [jaen('ガックリ', 'SLUMP'), jaen('ずーん', 'GLOOM'), jaen('がーん', 'DOOM')],
    sigh: [jaen('はぁ〜〜', 'SIIIGH'), jaen('ふぅ〜', 'phew~'), jaen('やれやれ', 'oh brother')],
    sulk: [jaen('いじいじ', 'pout pout'), jaen('ふんっ', 'HMPH'), jaen('ぷいっ', 'huff'), jaen('つーん', 'snub')],
    shock: [jaen('ガーン', 'GAAAH'), jaen('ええっ', 'WHAT'), jaen('ピシッ', 'CRACK'), jaen('ギョッ', 'GASP')],
    faint: [jaen('バタン', 'THUD'), jaen('きゅう', 'ugh'), jaen('パタッ', 'FLOP')],
    enter: [jaen('ドドド', 'DUN DUN'), jaen('ダダダ', 'RUN RUN'), jaen('ズザーッ', 'SKRRT')],
    poof: [jaen('ドロン', 'POOF'), jaen('ボワン', 'POOF'), jaen('ポンッ', 'POP')],
    land: [jaen('ドーン', 'BOOM'), jaen('スタッ', 'TAP'), jaen('ズシーン', 'THOOM')],
    pop: [jaen('ニュッ', 'BOING'), jaen('ひょっこり', 'peek'), jaen('ジャーン', 'TA-DA')],
  };

  // --- 出てき方（はじめの 0.55 秒）。立つ所への ずれ・体のかたち・出てくるときの絵を返す ---
  const ENTS = {
    run(a, p) { // 右から走ってくる
      const k = out3(p); a.st.dx = (1 - k) * a.W * 0.6; a.st.legs = p < 1 ? Math.sin(a.t * 30) * 0.6 : 0; a.st.lean = p < 1 ? 0.25 : 0;
      if (p < 1 && Math.random() < 0.5) a.dust(a.st.bx + a.st.dx + a.s * 0.2, a.st.by);
      if (p < 1) W(a, 'enter', a.st.bx + a.st.dx + a.s * 0.6, a.st.by - a.s * 1.5, 0, { size: a.s * 0.3 });
    },
    drop(a, p) { // 空から落ちてくる
      a.st.dy = -(1 - p * p) * a.H * 0.7; if (p >= 1) { const q = a.t - 0.55; a.st.sy = 1 - 0.25 * Math.exp(-q * 10) * Math.cos(q * 30); }
      a.at(0.55, 'land', () => { a.shake(9); a.sfx('thud'); a.dust(a.st.bx, a.st.by, 10); });
      W(a, 'land', a.st.bx, a.st.by - a.s * 0.3, 0.55, { size: a.s * 0.4 });
    },
    pop(a, p) { // 地面から ひょっこり
      const k = back(p); a.st.clip = true; a.st.dy = (1 - k) * a.s * 1.6;
      a.at(0.2, 'pop', () => a.sfx('pop'));
      W(a, 'pop', a.st.bx + a.s * 0.5, a.st.by - a.s * 1.6, 0.3, { size: a.s * 0.3 });
    },
    poof(a, p) { // けむりと いっしょに出る
      a.st.alpha = p < 0.5 ? 0 : 1;
      if (p < 1) { const r = a.s * (0.4 + Math.sin(p * Math.PI) * 0.7); cloudInk(a.c, a.st.bx, a.st.by - a.s * 0.7, r, '#f4f1ea', 7, a.t * 3); }
      a.at(0.05, 'poof', () => a.sfx('pop'));
      W(a, 'poof', a.st.bx, a.st.by - a.s * 1.8, 0.1, { size: a.s * 0.36 });
    },
    slide(a, p) { // 横から すべりこむ
      const k = out3(p); a.st.dx = (1 - k) * a.W * 0.5; a.st.lean = p < 1 ? -0.35 : 0;
      if (p < 1) for (let i = 0; i < 3; i++) { a.c.save(); a.c.strokeStyle = 'rgba(59,42,30,.5)'; a.c.lineWidth = 3; a.c.beginPath(); const y = a.st.by - a.s * (0.4 + i * 0.35), x = a.st.bx + a.st.dx + a.s * 0.4; a.c.moveTo(x, y); a.c.lineTo(x + a.s * (0.8 + i * 0.2), y); a.c.stroke(); a.c.restore(); }
      a.at(0.5, 'stop', () => a.dust(a.st.bx + a.s * 0.3, a.st.by, 8));
    },
  };

  // --- 怒り方（気持ちごと）。back＝後ろの絵、pose＝体、front＝前の絵。arms＝手を使う（ねこ・犬は使わない） ---
  const ACTS = [
    { id: 'stomp', moods: ['angry', 'sulk'], face: 'angry',
      pose(a, q) { const k = Math.floor(q / 0.22) % 2; return { bob: Math.abs(Math.sin(q * 14)) * -0.06, legs: k ? 0.35 : -0.35, arm: [0.9, 0.9] }; },
      front(a, q) {
        const n = Math.floor(q / 0.22); if (n !== a.st.n) { a.st.n = n; if (n < 8 + a.lvl * 2) { a.shake(2 + a.lvl * 1.2); a.dust(a.st.bx + (n % 2 ? 0.1 : -0.1) * a.s, a.st.by, 4); if (n < 4) a.sfx('thud'); } }
        W(a, 'stomp', a.st.bx - a.s * 0.7, a.st.by - a.s * 0.25, 0, { dur: 99, rot: -0.15 });
        if (a.lvl >= 3) for (let i = 0; i < 3; i++) { const x = a.st.bx + (i - 1) * a.s * 0.5; a.c.save(); a.c.strokeStyle = INK; a.c.lineWidth = 3; a.c.beginPath(); a.c.moveTo(x - a.s * 0.1, a.st.by + 3); a.c.lineTo(x, a.st.by + a.s * 0.08); a.c.lineTo(x + a.s * 0.12, a.st.by + 3); a.c.stroke(); a.c.restore(); }
      } },
    { id: 'steam', moods: ['angry'], face: 'angry',
      pose(a, q) { return { sx: 1 + Math.sin(q * 30) * 0.02 * a.k, arm: [0.5, 0.5], red: cl(q / 1.2) }; },
      front(a, q) {
        const [hx, hy] = a.st.headAt, n = 2 + a.lvl;
        for (let i = 0; i < n; i++) { const k = ((q * 0.9 + i / n) % 1), x = hx + (i % 2 ? 1 : -1) * a.s * (0.15 + k * 0.25), y = hy - a.s * (0.3 + k * 1.1); cloudInk(a.c, x, y, a.s * (0.12 + k * 0.22) * a.k * (k > 0.7 ? (1 - k) / 0.3 : 1), '#ffffff', 5, i); }
        AT(a, 0.9, 'boom', () => { a.shake(6 + a.lvl * 2); a.sfx('pfff'); });
        if (q > 0.9 && q < 1.3) { const p = seg(q, 0.9, 1.3); cloudInk(a.c, hx, hy - a.s * 0.5, a.s * (0.3 + Math.sin(p * Math.PI) * 0.7) * a.k, '#ffe3d6', 8, 2); }
        W(a, 'steam', hx + a.s * 0.7, hy - a.s * 0.9, 0.3, { dur: 99 });
        W(a, 'boom', hx - a.s * 0.4, hy - a.s * 1.3, 0.9, { dur: 0.9, col: '#ffd23a' });
      } },
    { id: 'slipper', moods: ['angry', 'sigh'], face: 'angry', arms: true,
      pose(a, q) { const c = q % 1.6; return { arm: [c < 0.45 ? 2.9 : c < 0.6 ? 2.9 - seg(c, 0.45, 0.6) * 2.4 : 0.5, 0.3], lean: c < 0.45 ? 0.08 : -0.06 }; },
      front(a, q) {
        const c = q % 1.6, round = Math.floor(q / 1.6), n = Math.min(3, 1 + Math.floor(a.lvl / 2));
        const [hx, hy] = a.hero(), sx = a.st.bx - a.s * 0.25, sy = a.st.by - a.s * 1.3;
        for (let i = 0; i < n; i++) {
          const t0 = 0.5 + i * 0.12, p = seg(c, t0, t0 + 0.32);
          if (c < t0) continue;
          const tx = hx + i * a.s * 0.15, ty = hy - a.s * 0.15;
          if (p < 1) slipper(a.c, sx + (tx - sx) * p, sy + (ty - sy) * p - Math.sin(p * Math.PI) * a.s * 0.9, a.s, p * 14, a.st.col);
          else { const b = c - t0 - 0.32; slipper(a.c, tx - b * a.s * 1.2, ty - a.s * (b * 2.5 - b * b * 6), a.s, 3 + b * 9, a.st.col); if (round < 3) AT(a, round * 1.6 + t0 + 0.32, 'hit' + round + i, () => { a.shake(5); a.sfx('bonk'); }); }
        }
        if (c > 0.82 && c < 1.5) { const [hx2, hy2] = a.hero(); W(a, 'hit', hx2 + a.s * 0.2, hy2 - a.s * 0.7, 0.82 + round * 1.6, { dur: 0.7, col: '#ffd23a' }); for (let i = 0; i < 3; i++) star(a.c, hx2 + Math.cos(q * 6 + i * 2.1) * a.s * 0.35, hy2 - a.s * 0.35 + Math.sin(q * 6 + i * 2.1) * a.s * 0.1, a.s * 0.07); }
      } },
    { id: 'fan', moods: ['angry', 'sigh'], face: 'angry', arms: true, near: true,
      pose(a, q) { const c = q % 1.3; return { arm: [c < 0.4 ? 3.1 : c < 0.5 ? 3.1 - seg(c, 0.4, 0.5) * 2 : 1.1, 0.3], lean: c > 0.4 && c < 0.7 ? -0.18 : 0 }; },
      front(a, q) {
        const c = q % 1.3, round = Math.floor(q / 1.3), rot = c < 0.4 ? -2.4 : c < 0.5 ? -2.4 + seg(c, 0.4, 0.5) * 2.6 : 0.2;
        fan(a.c, a.st.bx - a.s * 0.25, a.st.by - a.s * 1.05, a.s * 1.1 * a.k, Math.PI + rot);
        if (round < 3) AT(a, round * 1.3 + 0.5, 'fan' + round, () => { a.shake(8); a.sfx('bonk'); });
        if (c > 0.5 && c < 1.1) { const [hx, hy] = a.hero(); W(a, 'fan', hx, hy - a.s * 0.8, 0.5 + round * 1.3, { dur: 0.6, col: '#ffd23a', rot: 0.12 }); }
      } },
    { id: 'oni', moods: ['angry'], face: 'angry', min: 3,
      pose(a, q) { const g = 1 + out3(seg(q, 0, 0.6)) * 0.35 * a.k; return { sx: g, sy: g, arm: [1.4, 1.4], red: 1, bob: Math.sin(q * 3) * 0.02 }; },
      back(a, q) { const r = a.s * (1.1 + Math.sin(q * 6) * 0.05) * a.k; a.c.save(); a.c.globalAlpha = 0.55; for (let i = 0; i < 7; i++) flame(a.c, a.st.bx + (i - 3) * a.s * 0.32, a.st.by, r * 0.35, q, i * 1.7); a.c.restore(); },
      front(a, q) {
        const [hx, hy] = a.st.headAt; horns(a.c, hx, hy - a.s * 0.22 * a.st.g, a.s * 1.2 * a.st.g, '#ffd23a');
        AT(a, 0.1, 'rumble', () => { a.sfx('thud'); });
        for (let i = 0; i < 3; i++) W(a, 'rumble', a.st.bx + a.s * (0.9 + i * 0.05), a.st.by - a.s * (0.6 + i * 0.55), 0.2 + i * 0.15, { dur: 99, size: a.s * 0.34, col: '#ffcf3d' });
        a.shake(1.2);
      } },
    { id: 'thunder', moods: ['angry', 'shock'], face: 'angry',
      pose(a, q) { return { arm: [2.7, 2.7], bob: q % 1.4 < 0.15 ? -0.05 : 0 }; },
      back(a, q) {
        const c = q % 1.4;
        if (c < 0.12) { a.c.save(); a.c.fillStyle = 'rgba(255,255,230,.65)'; a.c.fillRect(0, 0, a.W, a.H); a.c.restore(); }
        if (c < 0.45) bolt(a.c, a.st.bx - a.s * 0.2 + (a.st.side || 0), 0, a.st.by - a.s * 1.4, a.s * 0.6, '#fff36b');
        if (c < 0.02 || !a.st.side) a.st.side = (a.r() - 0.5) * a.s * 1.2;
      },
      front(a, q) { const round = Math.floor(q / 1.4); if (round < 3) AT(a, round * 1.4 + 0.01, 'zap' + round, () => { a.shake(10); a.sfx('zap'); }); W(a, 'thunder', a.st.bx + a.s * 0.9, a.s * 1.2, 0.05, { dur: 99, col: '#fff36b' }); } },
    { id: 'fire', moods: ['angry'], face: 'angry', min: 2,
      pose(a, q) { return { arm: [0.9, 0.9], red: 1, sx: 1 + Math.sin(q * 20) * 0.015 }; },
      back(a, q) { for (let i = 0; i < 5; i++) flame(a.c, a.st.bx + (i - 2) * a.s * 0.3, a.st.by, a.s * (0.28 + (i % 2) * 0.08) * a.k, q, i * 2.3); },
      front(a, q) { AT(a, 0.05, 'fire', () => a.sfx('whoosh')); W(a, 'fire', a.st.bx - a.s * 0.8, a.st.by - a.s * 1.7, 0.1, { dur: 99, col: '#ff8a3d' }); } },
    { id: 'tears', moods: ['cry'], face: 'cry',
      pose(a, q) { return { arm: [0.15, 0.15], bob: Math.sin(q * 18) * 0.015 }; },
      back(a, q) { const w = a.s * (0.5 + cl(q / 3) * (0.8 + a.lvl * 0.25)) * a.k; a.c.save(); a.c.beginPath(); a.c.ellipse(a.st.bx, a.st.by + 2, w, a.s * 0.1, 0, 0, TAU); a.c.fillStyle = '#8fd6ff'; a.c.fill(); a.c.lineWidth = 2.5; a.c.strokeStyle = INK; a.c.stroke(); a.c.restore(); },
      front(a, q) {
        const [hx, hy] = a.st.headAt, n = 6 + a.lvl * 2;
        for (const d of [-1, 1]) for (let i = 0; i < n; i++) { const k = ((q * 1.6 + i / n) % 1), x = hx + d * a.s * (0.1 + k * 0.9 * a.k), y = hy + a.s * 0.02 - a.s * 0.5 * a.k * (k - k * k * 1.6) * 2; drop(a.c, x, y, a.s * 0.045); }
        W(a, 'cry', hx + a.s * 0.75, hy - a.s * 0.55, 0.2, { dur: 99, col: '#bfe6ff' });
      } },
    { id: 'rain', moods: ['sad', 'cry'], face: 'sad',
      pose(a, q) { return { arm: [0.08, 0.08], lean: 0.06, sy: 0.97 }; },
      front(a, q) {
        const [hx, hy] = a.st.headAt, cy = hy - a.s * 0.95; cloudInk(a.c, hx, cy, a.s * 0.42, '#8d97a6', 6, 1);
        for (let i = 0; i < 9; i++) { const k = ((q * 1.8 + i * 0.37) % 1), x = hx + (i - 4) * a.s * 0.08; a.c.save(); a.c.strokeStyle = '#4fa3e0'; a.c.lineWidth = 3; a.c.beginPath(); a.c.moveTo(x, cy + a.s * 0.2 + k * a.s * 0.9); a.c.lineTo(x - 3, cy + a.s * 0.32 + k * a.s * 0.9); a.c.stroke(); a.c.restore(); }
        W(a, 'sad', hx - a.s * 0.85, hy - a.s * 0.2, 0.3, { dur: 99, col: '#cfe3ff' });
      } },
    { id: 'orz', moods: ['sad', 'sigh', 'shock'], face: 'sad',
      pose(a, q) { const p = out3(seg(q, 0, 0.35)); return { lean: p * 0.9, sy: 1 - p * 0.3, arm: [p * 1.2, p * 1.2], legs: p * 0.5 }; },
      front(a, q) { AT(a, 0.3, 'down', () => { a.sfx('thud'); a.dust(a.st.bx, a.st.by, 5); }); for (let i = 0; i < 5; i++) { const x = a.st.bx - a.s * 0.5 + i * a.s * 0.25; a.c.save(); a.c.strokeStyle = 'rgba(80,80,110,.65)'; a.c.lineWidth = 3; a.c.beginPath(); a.c.moveTo(x, a.st.by - a.s * 2.1); a.c.lineTo(x, a.st.by - a.s * (1.6 - (i % 2) * 0.2)); a.c.stroke(); a.c.restore(); } W(a, 'down', a.st.bx + a.s * 0.8, a.st.by - a.s * 1.4, 0.35, { dur: 99, col: '#cfd3e8' }); } },
    { id: 'bigsigh', moods: ['sigh'], face: 'sigh',
      pose(a, q) { const c = q % 2.2; return { sy: 1 + (c < 0.8 ? c / 0.8 * 0.06 : 0.06 - seg(c, 0.8, 1.6) * 0.1), arm: [0.25, 0.25] }; },
      front(a, q) {
        const c = q % 2.2, [hx, hy] = a.st.headAt;
        if (c > 0.8 && c < 2) { const p = seg(c, 0.8, 2); for (let i = 0; i < 4; i++) { const k = cl(p * 1.4 - i * 0.12); cloudInk(a.c, hx - a.s * (0.4 + k * 2.2 * a.k), hy + a.s * (0.1 + Math.sin(k * 5 + i) * 0.15), a.s * (0.15 + k * 0.3) * (k > 0.75 ? (1 - k) / 0.25 : 1), '#e6f1ff', 5, i); } a.st.blow = p; }
        if (Math.floor(q / 2.2) < 2) AT(a, Math.floor(q / 2.2) * 2.2 + 0.85, 'sigh' + Math.floor(q / 2.2), () => a.sfx('puha'));
        W(a, 'sigh', hx - a.s * 1.3, hy - a.s * 0.6, 0.85, { dur: 99 });
      } },
    { id: 'facepalm', moods: ['sigh', 'shock'], face: 'sigh', arms: true,
      pose(a, q) { return { arm: [2.25, 0.2], head: 0.12, bob: Math.sin(q * 2) * 0.01 }; },
      front(a, q) { const [hx, hy] = a.st.headAt; hand(a.c, hx - a.s * 0.04, hy - a.s * 0.02, a.s, a.st.skin, -0.5 + Math.sin(q * 3) * 0.05); W(a, 'sigh', hx + a.s * 0.8, hy - a.s * 0.45, 0.2, { dur: 99 }); } },
    { id: 'sulk', moods: ['sulk'], face: 'sulk',
      pose(a, q) { return { back: true, sy: 0.72, lean: 0.1, arm: [0.9, 0.5 + Math.sin(q * 6) * 0.3] }; },
      front(a, q) {
        const x = a.st.bx - a.s * 0.45, y = a.st.by - 2; a.c.save(); a.c.strokeStyle = 'rgba(59,42,30,.55)'; a.c.lineWidth = 2.5; a.c.beginPath(); a.c.ellipse(x, y, a.s * 0.2, a.s * 0.05, 0, 0, Math.min(TAU, q * 4)); a.c.stroke(); a.c.restore();
        cloudInk(a.c, a.st.bx + a.s * 0.1, a.st.by - a.s * 1.75, a.s * 0.18, '#c9c9d6', 5, q);
        W(a, 'sulk', a.st.bx + a.s * 0.75, a.st.by - a.s * 1.1, 0.25, { dur: 99 });
      } },
    { id: 'puffcheek', moods: ['sulk', 'angry'], face: 'sulk',
      pose(a, q) { const c = q % 1.8; return { faceSx: 1.18 + Math.sin(q * 5) * 0.03, mirror: c > 0.9, arm: [0.5, 0.5] }; },
      front(a, q) { const [hx, hy] = a.st.headAt; for (const d of [-1, 1]) { a.c.save(); a.c.fillStyle = 'rgba(255,110,110,.55)'; a.c.beginPath(); a.c.arc(hx + d * a.s * 0.2, hy + a.s * 0.05, a.s * 0.07, 0, TAU); a.c.fill(); a.c.restore(); } W(a, 'sulk', hx + a.s * 0.75, hy - a.s * 0.5, 0.2, { dur: 99 }); } },
    { id: 'faint', moods: ['shock', 'sad'], face: 'shock',
      pose(a, q) { const p = seg(q, 0.55, 0.95); return { lean: -p * p * 1.5, arm: [p * 1.4, p * 1.4], white: q > 0.3 }; },
      front(a, q) {
        AT(a, 0.95, 'faint', () => { a.shake(6); a.sfx('thud'); a.dust(a.st.bx - a.s * 1.1, a.st.by, 8); });
        W(a, 'shock', a.st.bx + a.s * 0.6, a.st.by - a.s * 1.8, 0.1, { dur: 0.8, col: '#fff' });
        if (q > 0.95) { const hx = a.st.bx - a.s * 1.2, hy = a.st.by - a.s * 0.35; for (let i = 0; i < 3; i++) star(a.c, hx + Math.cos(q * 5 + i * 2.1) * a.s * 0.3, hy - a.s * 0.3 + Math.sin(q * 5 + i * 2.1) * a.s * 0.08, a.s * 0.07); W(a, 'faint', hx + a.s * 0.2, hy - a.s * 0.7, 1.0, { dur: 99 }); }
      } },
    { id: 'jawdrop', moods: ['shock'], face: 'shock',
      pose(a, q) { const p = seg(q, 0, 0.3); return { bob: -Math.sin(p * Math.PI) * 0.25, arm: [2.2, 2.2], hair: 1 }; },
      back(a, q) { a.c.save(); a.c.strokeStyle = 'rgba(70,70,110,.45)'; a.c.lineWidth = 3; for (let i = 0; i < 9; i++) { const x = a.st.bx - a.s * 1.1 + i * a.s * 0.28; a.c.beginPath(); a.c.moveTo(x, a.st.by - a.s * 2.6); a.c.lineTo(x, a.st.by - a.s * (1.5 + (i % 3) * 0.25)); a.c.stroke(); } a.c.restore(); },
      front(a, q) { AT(a, 0.05, 'gaan', () => a.sfx('crash')); const [hx, hy] = a.st.headAt; for (let i = 0; i < 5; i++) { a.c.save(); a.c.strokeStyle = INK; a.c.lineWidth = 3; a.c.beginPath(); const an = -Math.PI / 2 + (i - 2) * 0.35; a.c.moveTo(hx + Math.cos(an) * a.s * 0.35, hy + Math.sin(an) * a.s * 0.35); a.c.lineTo(hx + Math.cos(an) * a.s * 0.55, hy + Math.sin(an) * a.s * 0.55); a.c.stroke(); a.c.restore(); } W(a, 'shock', hx + a.s * 0.8, hy - a.s * 0.5, 0.05, { dur: 99, size: a.s * 0.55 }); } },
  ];
  const ENT_IDS = Object.keys(ENTS);
  const COLS = ['#ff7aa2', '#7bb7e8', '#ffd23a', '#8bd17c', '#c58cf2', '#ff9a4a'];

  // 選ぶ（気持ち・強さ・待っている人から）。lvl＝続けて失敗した回数
  const recent = [];
  function pick2(mood, lvl, who, force = {}) {
    const seed = (Math.random() * 1e9) | 0, r = rng(seed);
    let list = ACTS.filter((x) => x.moods.includes(mood) && (!x.min || lvl >= x.min) && !(x.arms && who.animal));
    if (!list.length) list = ACTS.filter((x) => x.id === 'stomp');
    const ws = list.map((x) => (recent.includes(x.id) ? (recent[recent.length - 1] === x.id ? 0 : 0.05) : 1) * (x.min ? 1 + lvl * 0.3 : 1));
    let k = r() * ws.reduce((s, w) => s + w, 0), act = list[0];
    for (let i = 0; i < list.length; i++) { k -= ws[i]; if (k <= 0) { act = list[i]; break; } }
    if (force.act) act = ACTS.find((x) => x.id === force.act) || act;
    recent.push(act.id); if (recent.length > 4) recent.shift();
    const ent = force.ent && ENTS[force.ent] ? force.ent : pick(r, ENT_IDS);
    return { act, ent, seed, r, lvl: Math.min(6, lvl), k: 1 + Math.min(5, lvl - 1) * 0.1, side: r() < 0.5 ? 1 : 1, col: pick(r, COLS) };
  }

  // 1こま分をかく。a.st に bx,by（立つ所）・headAt（頭の画面の位置）を入れてから a.body をよぶ
  function draw(a) {
    const st = a.st; st.words = st.words || {};
    const [bx, by] = a.stand(); st.bx = bx; st.by = by; st.dx = 0; st.dy = 0; st.lean = 0; st.legs = 0; st.sy = 1; st.alpha = 1; st.clip = false; st.col = st.col || a.col;
    const p = cl(a.t / 0.55);
    a.c.save();
    st.off = 0; ENTS[a.ent](a, p); st.off = 0.55;
    const q = Math.max(0, a.t - 0.55), act = a.act;
    const pose = p >= 1 && act.pose ? act.pose(a, q) : { arm: [0.3, 0.3] };
    const g = pose.sy && pose.sx ? pose.sy : 1; st.g = g; st.skin = a.who.skin || '#ffd9b8'; const HH = a.who.animal ? 0.72 : 1.26;
    const x = bx + st.dx, y = by + st.dy + (pose.bob || 0) * a.s;
    st.headAt = [x + Math.sin(st.lean + (pose.lean || 0)) * a.s * HH * g, y - a.s * HH * g * (st.sy * (pose.sy || 1) / g) * Math.cos(st.lean + (pose.lean || 0))];
    if (p >= 1 && act.back) act.back(a, q);
    if (st.clip) { a.c.save(); a.c.beginPath(); a.c.rect(0, 0, a.W, by); a.c.clip(); }
    a.c.globalAlpha = st.alpha;
    a.body(x, y, pose.white ? 'shock' : act.face && p >= 1 ? (a.faceOf ? a.faceOf(act.face) : act.face) : 'shock', Object.assign({}, pose, { lean: st.lean + (pose.lean || 0), legs: st.legs + (pose.legs || 0), sy: st.sy * (pose.sy || 1), sx: pose.sx || 1 }));
    a.c.globalAlpha = 1;
    if (st.clip) a.c.restore();
    if (p >= 1 && act.front) act.front(a, q);
    a.c.restore();
  }

  window.YoroAngry = { ACTS, ENTS, pick: pick2, draw, ids: () => ACTS.map((x) => x.id) };
})();
