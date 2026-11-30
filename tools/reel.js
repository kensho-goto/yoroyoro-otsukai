// リールの動画を1本つくる（たて 1080×1920・30コマ・音つき）
//   使い方: node tools/reel.js <日目> [--url=http://localhost:8125/] [--out=reels/out]
//   予定は reels/plan.json（node tools/reel-plan.js で作る）
// しくみ：ゲームの時計（performance.now・requestAnimationFrame・setTimeout）と音（AudioContext）を
//   外から進める時計に置きかえ、1/60秒ずつ進めて 2回に1回画面を撮る。音は最後にまとめて書き出す。
//   なので、パソコンが遅くても動画はなめらかで、音もずれない。
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function loadPlaywright() {
  for (const p of ['playwright', process.env.PLAYWRIGHT_PATH].filter(Boolean)) {
    try { return require(p); } catch (e) { /* つぎ */ }
  }
  throw new Error('playwright が見つかりません（npm i -D playwright）');
}
const { chromium } = loadPlaywright();

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const DAY = +process.argv[2];
const URL0 = arg('url', 'http://localhost:8125/');
const OUT = path.resolve(arg('out', 'reels/out'));
const plan = JSON.parse(fs.readFileSync(arg('plan', path.join(__dirname, '../reels/plan.json')), 'utf8'));
const R = plan.find((p) => p.day === DAY);
if (!R) throw new Error('予定がない日: ' + DAY);

const FPS = 30;
const TICK = 1000 / 60;

// ページの中に入れる「外から進める時計」
const CLOCK = `(() => {
  let vt = 0;
  performance.now = () => vt;
  const raf = []; let rid = 1;
  window.requestAnimationFrame = (cb) => { raf.push([rid, cb]); return rid++; };
  window.cancelAnimationFrame = (id) => { const i = raf.findIndex((r) => r[0] === id); if (i >= 0) raf.splice(i, 1); };
  const timers = new Map(); let tid = 1;
  window.setTimeout = (fn, ms, ...a) => { const id = tid++; timers.set(id, { at: vt + Math.max(0, +ms || 0), fn, a, every: 0 }); return id; };
  window.setInterval = (fn, ms, ...a) => { const e = Math.max(1, +ms || 0); const id = tid++; timers.set(id, { at: vt + e, fn, a, every: e }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.__vt = () => vt;
  window.__advance = (ms) => {
    const end = vt + ms;
    for (let guard = 0; guard < 10000; guard++) {
      let pick = null;
      for (const [id, t] of timers) if (t.at <= end && (!pick || t.at < pick[1].at)) pick = [id, t];
      if (!pick) break;
      const [id, t] = pick;
      vt = Math.max(vt, t.at);
      if (t.every) t.at += t.every; else timers.delete(id);
      try { if (typeof t.fn === 'function') t.fn(...t.a); } catch (e) { console.error(e); }
    }
    vt = end;
    for (const [, cb] of raf.splice(0)) { try { cb(vt); } catch (e) { console.error(e); } }
  };
  const SR = 48000, LEN = 120;
  class RecAC extends OfflineAudioContext {
    constructor() { super(2, SR * LEN, SR); window.__ac = this; }
    get currentTime() { return vt / 1000; }
    get state() { return 'running'; }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  window.AudioContext = RecAC; window.webkitAudioContext = RecAC;
  // 同じ日の動画は、何度つくっても同じになるように
  let s = ${(R.seed || DAY) * 7919 % 2147483646 + 1};
  Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647;
})();`;

// 字幕（ふち文字。箱で囲まない）
const CAPTION_CSS = `
#reelCap { position: fixed; left: 0; right: 0; top: 23%; z-index: 50; text-align: center; pointer-events: none; padding: 0 18px;
  font-family: 'Dela Gothic One', 'Hiragino Sans', sans-serif; color: #fff; line-height: 1.25; letter-spacing: .02em;
  -webkit-text-stroke: 7px #3b2a1e; paint-order: stroke fill; text-shadow: 0 4px 0 rgba(59,42,30,.35); word-break: keep-all; overflow-wrap: anywhere; }
#reelCap .l1 { font-size: 28px; display: block; }
#reelCap .l2 { font-size: 24px; display: block; margin-top: 6px; color: #ffd23a; }
#reelCap .big { font-size: 46px; display: block; color: #ffd23a; }
#reelCap .pre { font-size: 20px; display: block; margin-bottom: 8px; color: #ffd23a; -webkit-text-stroke: 5px #3b2a1e; }
#reelCap .sub { font-size: 18px; display: block; margin-top: 10px; -webkit-text-stroke: 5px #3b2a1e; }
#sndBtn, .finger, #hint, #mis, .meters { display: none !important; } /* ゲームの案内は字幕と重なるので隠す */
`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(OUT, `.d${DAY}-`));
  const browser = await chromium.launch({ channel: process.env.REEL_CHROME || 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  page.on('pageerror', (e) => console.error('ページのエラー:', e.message));
  await page.addInitScript(CLOCK);
  await page.addInitScript(({ stage }) => {
    try {
      localStorage.setItem('yoro.stage', String(stage)); localStorage.setItem('yoro.tut', '1');
      localStorage.setItem('yoro.lang', 'ja'); localStorage.setItem('yoro.noTrack', '1');
    } catch (e) { /* なくてよい */ }
  }, { stage: R.stage });
  await page.goto(URL0 + '?lang=ja', { waitUntil: 'load' });
  await page.addStyleTag({ content: CAPTION_CSS });
  await page.evaluate(() => document.fonts.ready);
  // ゲームの準備ができるまで待つ（パソコンが混んでいると読みこみが遅れる）
  for (let i = 0; i < 300 && !(await page.evaluate(() => !!(window.__yoro && window.__yoro.game))); i++) {
    await page.evaluate(() => window.__advance(50)); await page.waitForTimeout(50);
  }
  if (!(await page.evaluate(() => !!(window.__yoro && window.__yoro.game)))) throw new Error('ゲームが読みこめませんでした');
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'reelCap'; document.body.appendChild(d); window.__advance(500); });

  // 予定どおりに準備する
  await page.evaluate((r) => {
    const f = window.__yoro.force;
    if (r.gag) { f.gag = r.gag; if (r.gagv) f.gagv = r.gagv; }
    if (r.who) f.who = r.who;
    f.gold = false;
    f.quiet = true; // 「ミッション しっぱい」などのひとことが字幕とかさなるので出さない
  }, R);
  // 始める（Space は「あるく」と同じ。音もここで使えるようになる）
  await page.evaluate((mode) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
    if (mode === 'daily') window.__yoro.restart('daily');
  }, R.type === '今日のコース' ? 'daily' : 'free');

  // 歩く係（tools/levels.js と同じ考え方：交互に押す・障害物の前で しゃがんで跳ぶ）
  await page.evaluate(() => {
    const B = { side: 0, next: 0, crouch: 0, gap: 0, done: new Set(), f: 0, stop: false };
    window.__bot = B;
    window.__botStep = () => {
      const g = window.__yoro.game, S = g.state;
      B.f++;
      if (S.status === 'fallen' && !B.fallVt) B.fallVt = performance.now(); // ころんだ時刻（いちばん笑える瞬間を出すのに使う）
      if (S.status !== 'play') return;
      if (B.stop) { g.setInput(false, false); return; }
      const x = g.charX(), J = S.jump;
      const obs = g.stage.hazards.map((h) => h.x);
      if (B.crouch === 0 && B.gap === 0 && J.phase === 'none') {
        const i = obs.findIndex((ox, k) => !B.done.has(k) && ox - x > 0.4 && ox - x < 0.95);
        if (i >= 0) { B.done.add(i); B.gap = 3; B.crouch = 18; }
      }
      if (B.gap > 0) { g.setInput(false, false); B.gap--; }
      else if (B.crouch > 0) { g.setInput(true, true); B.crouch--; if (B.crouch === 0) B.next = B.f + 40; }
      else if (J.phase !== 'none') g.setInput(false, false);
      else { if (B.f >= B.next) { B.side = 1 - B.side; B.next = B.f + 20; } g.setInput(B.side === 0, B.side === 1); }
    };
  });

  const info = () => page.evaluate(() => {
    const g = window.__yoro.game, S = g.state;
    return { x: g.charX(), goal: g.stage.goal, status: S.status, vt: window.__vt() };
  });
  const tick = () => page.evaluate((t) => { window.__botStep(); window.__advance(t); }, TICK);
  // 冒頭（最初の1.5秒）：いちばん笑える瞬間を先に見せる。その間は「冒頭用の字幕」でもう1枚撮る
  const PEAK = await page.evaluate((id) => { const d = ((window.YoroGags || {}).LIST || []).find((x) => x.id === id); return d ? d.peak || 1 : 1; }, R.gag);
  let curCap = '', altCap = null, pendingCap = null, firstAlt = -1, na = 0;
  const setCap = (html) => page.evaluate((h) => { document.getElementById('reelCap').innerHTML = h; }, html);
  const cap = async (html) => { curCap = html; await setCap(html); };
  // 本編のはじめ：「そのすこし前…」をつけ、0.8秒たったら ふつうの字幕に
  const capStart = async (html) => { pendingCap = html; await cap(`<span class="pre">そのすこし前…</span>${html}`); };
  let n = 0, t0 = null;
  async function shoot() {
    if (pendingCap && n === 24) { await cap(pendingCap); pendingCap = null; }
    const { vt, fv } = await page.evaluate(() => ({ vt: window.__vt(), fv: window.__bot.fallVt || 0 }));
    if (t0 == null) t0 = vt;
    await page.screenshot({ path: path.join(tmp, `f${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    const pk = fv + PEAK * 1000;
    if (fv && altCap && vt >= pk - 450 && vt <= pk + 1050) {
      if (firstAlt < 0) firstAlt = n - 1;
      await setCap(altCap);
      await page.screenshot({ path: path.join(tmp, `a${String(na++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
      await setCap(curCap);
    }
  }
  async function run(ticks, { rec = true, until } = {}) {
    for (let i = 0; i < ticks; i++) {
      await tick();
      if (rec && i % 2 === 1) await shoot();
      if (until && i % 6 === 5 && (await until())) return true;
    }
    return false;
  }
  const card = () => page.evaluate(() => !!document.querySelector('#fail.show, #goal.show'));
  // カード（結果の画面）が出たら、そのコマは撮らずに終わる（最後は ころんだ場面で止まり、くり返し見られる）
  async function toCard(maxSec) {
    for (let i = 0; i < Math.round(60 * maxSec); i++) {
      await tick();
      if (i % 2 === 1) { if (await card()) return; await shoot(); }
    }
  }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  // ---- 型ごとの撮り方 ----
  // 最初の1秒から動いているように、はじめの1秒は撮らずに歩かせる
  await run(60, { rec: false });
  if (R.type === 'ころび芸') {
    altCap = R.how.startsWith('図鑑') ? `<span class="l1">${esc(R.hook)}</span><span class="l2">どうして こうなった？</span>`
      : R.how.startsWith('落ちて') ? `<span class="l1">なにが 落ちてきた？</span>` : `<span class="l1">どうして こうなった？</span>`;
    await capStart(`<span class="l1">${esc(R.hook)}</span>`);
    await run(Math.round(60 * (R.walk || 3.2)));
    await page.evaluate(() => { window.__bot.stop = true; });
    await run(60 * 6, { until: async () => (await info()).status === 'fallen' });
    // 芸が始まったら答え
    await run(28);
    await cap(`<span class="big">${esc(R.reveal || R.neta)}</span>`);
    await toCard(4);
  } else if (R.type === 'あと少し') {
    // 撮らずにゴールの手前まで歩く
    for (let i = 0; i < 60 * 80; i++) {
      await tick();
      if (i % 10 === 0) { const s = await info(); if (s.status !== 'play' || s.goal - s.x < 11) break; }
    }
    await capStart(`<span class="l1">おうちまで…</span>`);
    let s = await info();
    for (let i = 0; i < 60 * 8 && s.status === 'play' && s.goal - s.x > (R.stopAt || 1.1); i++) { await run(2); s = await info(); }
    await page.evaluate(() => { window.__bot.stop = true; });
    await run(60 * 6, { until: async () => (await info()).status === 'fallen' });
    s = await info();
    altCap = `<span class="l1">おうちまで あと</span><span class="big">${Math.max(0.1, s.goal - s.x).toFixed(1)}m</span>`;
    await cap(`<span class="l1">おうちまで あと</span><span class="big">${Math.max(0.1, s.goal - s.x).toFixed(1)}m</span>`);
    await run(60 * 1.6, { until: card });
    await cap(`<span class="l1">おうちまで あと</span><span class="big">${Math.max(0.1, s.goal - s.x).toFixed(1)}m</span><span class="sub">あなたなら いける？</span>`);
    await toCard(3);
  } else if (R.type === '今日のコース') {
    altCap = `<span class="l1">今日のコース</span><span class="l2">1回目で こうなった</span>`;
    await capStart(`<span class="l1">今日のコース</span><span class="l2">1回で クリアできる？</span>`);
    let s = await info();
    for (let i = 0; i < 60 * 12 && s.status === 'play' && s.goal - s.x > (R.stopAt || 2.2); i++) { await run(2); s = await info(); }
    await page.evaluate(() => { window.__bot.stop = true; });
    await run(60 * 6, { until: async () => (await info()).status === 'fallen' });
    await run(30);
    await cap(`<span class="l1">…むりでした</span><span class="sub">あなたは いける？ プロフィールのリンクから</span>`);
    await toCard(3);
  } else {
    // 作り方・そのほか：字幕を順番に出しながら遊ぶ様子
    const lines = R.lines && R.lines.length ? R.lines : [R.hook];
    altCap = `<span class="l1">どうして こうなった？</span>`;
    for (const [i, l] of lines.entries()) { await (i ? cap : capStart)(`<span class="l1">${esc(l)}</span>`); await run(60 * 2.6); }
    await page.evaluate(() => { window.__bot.stop = true; });
    await run(60 * 4, { until: async () => (await info()).status === 'fallen' });
    await toCard(3.5);
  }
  const t1 = await page.evaluate(() => window.__vt());

  // 音を書き出す（撮った間だけ切り出す）
  const wavB64 = await page.evaluate(async ({ a, b }) => {
    const ac = window.__ac;
    if (!ac) return null;
    const buf = await OfflineAudioContext.prototype.startRendering.call(ac);
    const sr = buf.sampleRate, s0 = Math.floor(a / 1000 * sr), s1 = Math.min(buf.length, Math.floor(b / 1000 * sr)), len = Math.max(0, s1 - s0);
    const L = buf.getChannelData(0), Rr = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
    const out = new DataView(new ArrayBuffer(44 + len * 4));
    const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); out.setUint32(4, 36 + len * 4, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true);
    out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true);
    out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, len * 4, true);
    for (let i = 0; i < len; i++) {
      const cl = (v) => Math.max(-1, Math.min(1, v)) * 32767;
      out.setInt16(44 + i * 4, cl(L[s0 + i]), true); out.setInt16(46 + i * 4, cl(Rr[s0 + i]), true);
    }
    const u8 = new Uint8Array(out.buffer); let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(bin);
  }, { a: t0, b: t1 });
  await browser.close();

  const name = `${R.date}_d${String(DAY).padStart(2, '0')}`;
  const mp4 = path.join(OUT, name + '.mp4');
  // コマを「冒頭（いちばん笑える瞬間）→ 本編」の順にならべる
  const seq = path.join(tmp, 'seq'); fs.mkdirSync(seq);
  let k = 0;
  const put = (f) => fs.linkSync(path.join(tmp, f), path.join(seq, `s${String(k++).padStart(4, '0')}.jpg`));
  for (let i = 0; i < na; i++) put(`a${String(i).padStart(4, '0')}.jpg`);
  for (let i = 0; i < n; i++) put(`f${String(i).padStart(4, '0')}.jpg`);
  const ff = ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(seq, 's%04d.jpg')];
  if (wavB64) { fs.writeFileSync(path.join(tmp, 'a.wav'), Buffer.from(wavB64, 'base64')); ff.push('-i', path.join(tmp, 'a.wav')); }
  if (wavB64 && na > 0) { // 音も同じ順に：冒頭の場面の音 → 本編の音
    const a0 = (firstAlt / FPS).toFixed(4), a1 = ((firstAlt + na) / FPS).toFixed(4);
    ff.push('-filter_complex', `[1:a]atrim=start=${a0}:end=${a1},asetpts=PTS-STARTPTS[c];[1:a]asetpts=PTS-STARTPTS[m];[c][m]concat=n=2:v=0:a=1[a]`, '-map', '0:v', '-map', '[a]');
  }
  ff.push('-vf', 'scale=1080:1920:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '20', '-r', String(FPS), '-movflags', '+faststart');
  if (wavB64) ff.push('-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-shortest');
  ff.push(mp4);
  execFileSync('ffmpeg', ff, { stdio: 'inherit' });
  fs.writeFileSync(path.join(OUT, name + '.txt'), R.post + '\n');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`できた: ${mp4}（${((n + na) / FPS).toFixed(1)}秒・冒頭${(na / FPS).toFixed(1)}秒・${R.type}「${R.neta}」）`);
})().catch((e) => { console.error(e); process.exit(1); });
