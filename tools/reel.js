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
// 動画の作り：game＝ゲーム画面そのまま（字幕なし・指のあと・ドンと寄る→まきもどし→本編→失敗の画面）／ cap＝字幕つき（前からの作り）
const GAME = R.style === 'game';
// 冒頭の作り：ask＝最初の1秒から大きな問いを出し、オチは最後（12/20〜）／ peak＝いちばん笑える瞬間を先に見せる（〜12/19）
const ASK = (R.open || 'ask') === 'ask';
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
#reelCap .ask { font-size: 44px; display: block; color: #ffd23a; margin-top: 4px; }
#reelCap .who { font-size: 24px; display: block; }
#reelCap .sub { font-size: 18px; display: block; margin-top: 10px; -webkit-text-stroke: 5px #3b2a1e; }
#sndBtn, .finger, #hint, #mis, .meters { display: none !important; } /* ゲームの案内は字幕と重なるので隠す */
`;
// ゲーム画面の作り：ゲームの表示は残す（ぐらぐらメーターも）。指が押しているところに丸を出す
const GAME_CSS = `
#reelCap { position: fixed; left: 0; right: 0; top: 23%; z-index: 50; text-align: center; pointer-events: none; padding: 0 18px;
  font-family: 'Dela Gothic One', 'Hiragino Sans', sans-serif; color: #fff; line-height: 1.25;
  -webkit-text-stroke: 7px #3b2a1e; paint-order: stroke fill; word-break: keep-all; overflow-wrap: anywhere; }
#reelCap .l1 { font-size: 26px; display: block; }
#reelCap .big { font-size: 46px; display: block; color: #ffd23a; }
#reelCap .ask { font-size: 44px; display: block; color: #ffd23a; margin-top: 4px; }
#reelCap .who { font-size: 24px; display: block; }
#reelCap .sub { font-size: 18px; display: block; margin-top: 10px; -webkit-text-stroke: 5px #3b2a1e; }
#sndBtn, .finger, #hint, #mis { display: none !important; }
.rtouch { position: fixed; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; z-index: 60; pointer-events: none;
  background: rgba(255,255,255,.45); border: 3px solid rgba(255,255,255,.9); box-shadow: 0 0 0 2px rgba(0,0,0,.15); display: none; }
.rtouch.on { display: block; }
canvas { transform-origin: 40% 76%; }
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
  await page.addStyleTag({ content: GAME ? GAME_CSS : CAPTION_CSS });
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
    // 指のあと（押している間だけ、足のボタンの上に丸）
    const dots = ['l', 'r'].map((k) => { const d = document.createElement('div'); d.className = 'rtouch'; document.body.appendChild(d); return d; });
    const place = (d, el, k) => { if (!el) return; const b = el.getBoundingClientRect(); d.style.left = (b.left + b.width * (k ? 0.46 : 0.54)) + 'px'; d.style.top = (b.top + b.height * 0.48) + 'px'; };
    window.__touch = (l, r) => {
      place(dots[0], document.querySelector('.pad.l'), 0); place(dots[1], document.querySelector('.pad.r'), 1);
      dots[0].classList.toggle('on', !!l && window.__showTouch); dots[1].classList.toggle('on', !!r && window.__showTouch);
    };
    window.__botStep = () => {
      const g = window.__yoro.game, S = g.state;
      if (!g.__wrapped) { const o = g.setInput.bind(g); g.setInput = (l, r) => { o(l, r); window.__touch(l, r); }; g.__wrapped = true; }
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
  const capStart = async (html) => { if (GAME || ASK) return cap(html); pendingCap = html; await cap(`<span class="pre">そのすこし前…</span>${html}`); };
  const say = GAME && !ASK && R.type !== '作り方' ? async () => {} : cap; // ゲーム画面の作りは字幕を出さない（作り方だけは話を出す）
  const sayStart = GAME && !ASK && R.type !== '作り方' ? async () => {} : capStart;
  await page.evaluate((v) => { window.__showTouch = v; }, GAME);
  let n = 0, t0 = null;
  async function shoot() {
    if (pendingCap && n === 24) { await cap(pendingCap); pendingCap = null; }
    const { vt, fv } = await page.evaluate(() => ({ vt: window.__vt(), fv: window.__bot.fallVt || 0 }));
    if (t0 == null) t0 = vt;
    await page.screenshot({ path: path.join(tmp, `f${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    const pk = fv + PEAK * 1000;
    if (!ASK && fv && (altCap || GAME) && vt >= pk - 450 && vt <= pk + 1050) {
      if (firstAlt < 0) firstAlt = n - 1;
      if (GAME) { // ドンと寄って、ゆれながら もどる
        const q = (vt - (pk - 450)) / 1500, z = 1 + 0.32 * (1 - q) * (1 - q), sh = q < 0.25 ? (1 - q / 0.25) * 7 : 0;
        const dx = (Math.random() * 2 - 1) * sh, dy = (Math.random() * 2 - 1) * sh;
        await page.evaluate(({ z, dx, dy }) => { const c = document.querySelector('canvas'); c.style.transform = `translate(${dx}px,${dy}px) scale(${z})`; const rc = document.getElementById('reelCap'); rc.dataset.k = rc.innerHTML; rc.innerHTML = ''; }, { z, dx, dy });
      } else await setCap(altCap);
      await page.screenshot({ path: path.join(tmp, `a${String(na++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
      if (GAME) await page.evaluate(() => { document.querySelector('canvas').style.transform = ''; const rc = document.getElementById('reelCap'); rc.innerHTML = rc.dataset.k || ''; });
      else await setCap(curCap);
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
    let hold = -1;
    for (let i = 0; i < Math.round(60 * maxSec) + 90; i++) {
      await tick();
      if (i % 2 === 1) {
        if (hold < 0 && (await card())) { if (!GAME) return; hold = 40; } // ゲーム画面の作りは、失敗の画面も1.3秒見せる
        if (hold === 0) return;
        if (hold > 0) hold--;
        else if (i > 60 * maxSec) return;
        await shoot();
      }
    }
  }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  // 最初の1秒の問い（見る人に向けた一言＋大きな問い）。予定に ask があればそれを使う
  const ASKS = {
    'ころび芸': ['プリンを 届けるだけの ゲーム', 'さいご どうなる？'],
    '落ちてくる物': ['プリンを 届けるだけの ゲーム', '空から 何か くる…'],
    'あと少し': ['プリンを 届けるだけ なのに', 'おうちまで 届く？'],
    '今日のコース': ['今日のコース', '1回で いけたら 天才'],
    '作り方': ['ひとりで 作った', 'すぐころぶ ゲーム'],
  };
  const askCap = () => {
    const [w, q] = R.ask || ASKS[R.how && R.how.startsWith('落ちて') ? '落ちてくる物' : R.type] || ASKS['ころび芸'];
    return `<span class="who">${esc(w)}</span><span class="ask">${esc(q)}</span>`;
  };

  // ---- 型ごとの撮り方 ----
  // 最初の1秒から動いているように、はじめの1秒は撮らずに歩かせる
  await run(60, { rec: false });
  if (R.type === 'ころび芸') {
    altCap = R.how.startsWith('図鑑') ? `<span class="l1">${esc(R.hook)}</span><span class="l2">どうして こうなった？</span>`
      : R.how.startsWith('落ちて') ? `<span class="l1">なにが 落ちてきた？</span>` : `<span class="l1">どうして こうなった？</span>`;
    await sayStart(ASK ? askCap() : `<span class="l1">${esc(R.hook)}</span>`);
    await run(Math.round(60 * (R.walk || 3.2)));
    await page.evaluate(() => { window.__bot.stop = true; });
    await run(60 * 6, { until: async () => (await info()).status === 'fallen' });
    // 芸が始まったら答え
    await run(28);
    await say(`<span class="big">${esc(R.reveal || R.neta)}</span>`);
    await toCard(4);
  } else if (R.type === 'あと少し') {
    // 撮らずにゴールの手前まで歩く
    for (let i = 0; i < 60 * 80; i++) {
      await tick();
      if (i % 10 === 0) { const s = await info(); if (s.status !== 'play' || s.goal - s.x < 11) break; }
    }
    await sayStart(ASK ? askCap() : `<span class="l1">おうちまで…</span>`);
    let s = await info();
    for (let i = 0; i < 60 * 8 && s.status === 'play' && s.goal - s.x > (R.stopAt || 1.1); i++) { await run(2); s = await info(); }
    await page.evaluate(() => { window.__bot.stop = true; });
    await run(60 * 6, { until: async () => (await info()).status === 'fallen' });
    s = await info();
    if (s.status !== 'fallen') throw new Error(`あと少しなのに ころばなかった（${s.status}）。予定の stopAt を大きくしてやり直す`);
    altCap = `<span class="l1">おうちまで あと</span><span class="big">${Math.max(0.1, s.goal - s.x).toFixed(1)}m</span>`;
    await say(`<span class="l1">おうちまで あと</span><span class="big">${Math.max(0.1, s.goal - s.x).toFixed(1)}m</span>`);
    await run(60 * 1.6, { until: card });
    await say(`<span class="l1">おうちまで あと</span><span class="big">${Math.max(0.1, s.goal - s.x).toFixed(1)}m</span><span class="sub">あなたなら いける？</span>`);
    await toCard(3);
  } else if (R.type === '今日のコース') {
    altCap = `<span class="l1">今日のコース</span><span class="l2">1回目で こうなった</span>`;
    await sayStart(ASK ? askCap() : `<span class="l1">今日のコース</span><span class="l2">1回で クリアできる？</span>`);
    let s = await info();
    for (let i = 0; i < 60 * 12 && s.status === 'play' && s.goal - s.x > (R.stopAt || 2.2); i++) { await run(2); s = await info(); }
    await page.evaluate(() => { window.__bot.stop = true; });
    await run(60 * 6, { until: async () => (await info()).status === 'fallen' });
    await run(30);
    await say(`<span class="l1">…むりでした</span><span class="sub">あなたは いける？ プロフィールのリンクから</span>`);
    await toCard(3);
  } else {
    // 作り方・そのほか：字幕を順番に出しながら遊ぶ様子
    const lines = R.lines && R.lines.length ? R.lines : [R.hook];
    altCap = `<span class="l1">どうして こうなった？</span>`;
    for (const [i, l] of lines.entries()) { await (i ? say : sayStart)(ASK && !i ? askCap() : `<span class="l1">${esc(l)}</span>`); await run(60 * 2.6); }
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
  // まきもどしの間にかさねる絵（すけた地に ◀◀ と横じま）
  const rwPng = path.join(tmp, 'rw.png');
  if (GAME) {
    const p2 = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 });
    await p2.setContent(`<html><body style="margin:0;background:transparent"><div style="position:fixed;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.10) 0 2px,transparent 2px 6px)"></div>
      <div style="position:fixed;left:0;right:0;top:190px;text-align:center;font:900 78px/1 'Hiragino Sans',sans-serif;color:#fff;letter-spacing:-12px;opacity:.92;text-shadow:0 0 8px rgba(0,0,0,.5),4px 4px 0 rgba(0,0,0,.3)">◀◀</div></body></html>`);
    await p2.screenshot({ path: rwPng, omitBackground: true });
  }
  await browser.close();

  const name = `${R.date}_d${String(DAY).padStart(2, '0')}`;
  const mp4 = path.join(OUT, name + '.mp4');
  // コマを「冒頭（いちばん笑える瞬間）→ 本編」の順にならべる
  const seq = path.join(tmp, 'seq'); fs.mkdirSync(seq);
  let k = 0;
  const put = (f) => fs.linkSync(path.join(tmp, f), path.join(seq, `s${String(k++).padStart(4, '0')}.jpg`));
  for (let i = 0; i < na; i++) put(`a${String(i).padStart(4, '0')}.jpg`);
  // ゲーム画面の作り：冒頭のあと、本編のころぶ所から はじめまで すばやく まきもどす
  const NR = GAME && na > 0 ? 14 : 0;
  const rwFrom = Math.max(1, firstAlt);
  for (let i = 0; i < NR; i++) put(`f${String(Math.round(rwFrom * (1 - i / (NR - 1)))).padStart(4, '0')}.jpg`);
  for (let i = 0; i < n; i++) put(`f${String(i).padStart(4, '0')}.jpg`);
  const ff = ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(seq, 's%04d.jpg')];
  if (wavB64) { fs.writeFileSync(path.join(tmp, 'a.wav'), Buffer.from(wavB64, 'base64')); ff.push('-i', path.join(tmp, 'a.wav')); }
  if (NR) ff.push('-i', rwPng);
  const r0 = (na / FPS).toFixed(4), r1 = ((na + NR) / FPS).toFixed(4);
  const vf = 'scale=1080:1920:flags=lanczos';
  if (wavB64 && na > 0) { // 音も同じ順に：冒頭の場面の音 →（まきもどしの音）→ 本編の音
    const a0 = (firstAlt / FPS).toFixed(4), a1 = ((firstAlt + na) / FPS).toFixed(4);
    let fc = `[1:a]atrim=start=${a0}:end=${a1},asetpts=PTS-STARTPTS[c];[1:a]asetpts=PTS-STARTPTS[m];`;
    if (NR) {
      const tempo = Math.min(100, Math.max(1, rwFrom / NR)).toFixed(3);
      fc += `[1:a]atrim=start=0:end=${(rwFrom / FPS).toFixed(4)},asetpts=PTS-STARTPTS,areverse,atempo=${tempo},volume=0.55,atrim=end=${(NR / FPS).toFixed(4)}[r];[c][r][m]concat=n=3:v=0:a=1[a];`;
      fc += `[0:v]${vf}[v0];[v0][2:v]overlay=0:0:enable='between(t,${r0},${r1})',format=yuv420p[v]`;
      ff.push('-filter_complex', fc, '-map', '[v]', '-map', '[a]');
    } else {
      fc += `[c][m]concat=n=2:v=0:a=1[a]`;
      ff.push('-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-vf', vf + ',format=yuv420p');
    }
  } else ff.push('-vf', vf + ',format=yuv420p');
  ff.push('-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '20', '-r', String(FPS), '-movflags', '+faststart');
  if (wavB64) ff.push('-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-shortest');
  ff.push(mp4);
  execFileSync('ffmpeg', ff, { stdio: 'inherit' });
  fs.writeFileSync(path.join(OUT, name + '.txt'), R.post + '\n');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`できた: ${mp4}（${(GAME ? 'ゲーム画面' : '字幕つき')}・${((n + na + NR) / FPS).toFixed(1)}秒・冒頭${(na / FPS).toFixed(1)}秒・${R.type}「${R.neta}」）`);
})().catch((e) => { console.error(e); process.exit(1); });
