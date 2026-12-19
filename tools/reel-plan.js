// 90日のリールの予定を reels/plan.json に書く（スプレッドシートの「90日のリール予定」と同じ並び）
//   使い方: node tools/reel-plan.js [はじめる日 2026-12-03]
const fs = require('fs');
const path = require('path');

const START = process.argv[2] || '2026-12-03';
// 冒頭の場面（いちばんの見どころ）が強い順。お星さま・お花は主人公が画面の外へ出るので最後
const GAGS = [
  ['screen', 'がめんに ベチャッ', 'こっちに とんでくると…'], ['purin', 'プリンに うもれる', '大きな プリンが…'], ['shatter', 'こなごな', 'カチーンと かたまって…'],
  ['stuck', 'さかさまに ささる', 'ポーンと とんで…'], ['freeze', 'カチコチ', 'さむい日は…'], ['cats', 'ねこまみれ', 'ねこが すきな においが…'],
  ['bird', 'とりに さらわれる', '空から 大きなかげが…'], ['balloon', 'ふうせん', 'ぷくーっと…'], ['sleep', 'ねちゃう', 'つかれていると…'],
  ['ufo', 'UFOに さらわれる', '夜空に あやしい光が…'], ['crush', 'ぺしゃんこ', '空から何かが…'], ['tornado', 'たつまき', 'つよい風が…'],
  ['fart', 'おならで ぶっとぶ', 'おなかに 力が入ると…'], ['zap', 'まっくろこげ', 'ゴロゴロ…ピカッ'], ['melt', 'とろける', 'あつい日は…'],
  ['stone', 'いしになる', 'かたまって うごけないと…'], ['soul', 'たましいが ぬける', 'ころんだ ショックで…'], ['bury', 'うまる', '地面が やわらかいと…'],
  ['jelly', 'プリンになる', 'ぷるぷるして…'], ['snowball', 'ゆきだま', 'さむい坂で…'], ['plane', 'かみひこうき', 'ペラペラに なって…'],
  ['bounce', 'スーパーボール', 'はずんで はずんで…'], ['drill', 'ドリルで ちていへ', 'くるくる回って…'], ['trap', 'おとしあな', '地面が パカッと…'],
  ['shrink', 'ちっちゃくなる', 'ちぢんで…'], ['log', 'かわりみの術', 'ドロンと…'], ['roll', 'ころころ ころがる', 'まるくなって…'],
  ['flower', 'お花になる', 'たねみたいに うまると…'], ['star', 'お星さまになる', 'いきおいよく とぶと…'],
];
const OBJS = [['tarai', 'タライ'], ['kinko', '金庫'], ['weight', '10tのおもり'], ['piano', 'ピアノ'], ['suika', 'スイカ'], ['pot', '植木ばち'],
  ['tofu', 'とうふ'], ['daikon', '大根'], ['ramen', 'ラーメン'], ['cake', 'ケーキ'], ['ball', 'ボール']];
const MAKING = [
  ['ひとりでゲームを作っています', ['ひとりで ゲームを作っています', 'プリンを とどけるだけ', 'なのに ぜんぜん とどかない']],
  ['ころび方が毎回ちがう話', ['ころび方は 毎回 ちがいます', 'ぜんぶ 見た人は まだいません', 'あなたは いくつ 見られる？']],
  ['プリンがゆれる仕組み', ['プリンは 本当に ゆれています', '速く歩くほど ぐらぐら', 'ゆれすぎると…']],
  ['ジャンプ連打をつぶした話', ['ジャンプ連打で 進めてしまう', 'ので つかれるように しました', '跳びすぎると ハァハァ…']],
  ['届け先の人の声の作り方', ['届け先の人は しゃべります', 'でも 言葉じゃなくて', 'ごにょごにょ 声です']],
  ['いちばん苦労したころび方', ['いちばん 苦労した ころび方', '作るのに 3日かかりました', 'さて どれでしょう']],
  ['みんなの声で直したところ', ['遊んだ人の声で 直しました', 'むずかしすぎる と言われて', '…少しだけ やさしくしました']],
  ['ボツになったころび方', ['ボツになった ころび方が', 'たくさん あります', 'いつか 出すかも']],
  ['おうちの作り方', ['届け先の おうちは 15軒', 'ぜんぶ 手で描いています', '見たことない おうち ある？']],
  ['つぎに足すもの', ['つぎに 足すものを', 'コメントで 決めます', 'ほしい ころび方は？']],
  ['1か月つづけてわかったこと', ['毎日 投稿して 1か月', 'いちばん 見られたのは', 'やっぱり ころぶ動画でした']],
  ['2か月つづけてわかったこと', ['毎日 投稿して 2か月', 'コメント ありがとうございます', 'ぜんぶ 読んでいます']],
  ['90日つづけてわかったこと', ['毎日 投稿して 90日', 'ここまで 見てくれて ありがとう', 'これからも ころびます']],
];
const WEEK = {
  1: ['quiz', 'near', 'zukan', 'daily', 'drop', 'near', 'making'],
  2: ['quiz', 'zukan', 'near', 'quiz', 'drop', 'daily', 'making'],
  3: ['quiz', 'redo', 'zukan', 'near', 'redo', 'drop', 'making'],
};
const PHASE = { 1: '1か月目：ためす', 2: '2か月目：当たりをふやす', 3: '3か月目：のばす' };
const TAGS = '#ヨロヨロおつかい #インディーゲーム #スマホゲーム #ブラウザゲーム'; // 12/20〜 #個人開発 は外す（作る人向けに見えるため）
// 12/20（18日目）からの冒頭：最初の1秒に見る人へ向けた大きな問いを出し、オチは最後（tools/reel.js の ASKS と同じ）
const ASK_FROM = 18;
const ASKS = { 'ころび芸': 'プリンを 届けるだけの ゲーム／さいご どうなる？', '落ちてくる物': 'プリンを 届けるだけの ゲーム／空から 何か くる…',
  'あと少し': 'プリンを 届けるだけ なのに／おうちまで 届く？', '今日のコース': '今日のコース／1回で いけたら 天才', '作り方': 'ひとりで 作った／すぐころぶ ゲーム' };
// 説明文・字幕に ころび方の数（○種類）は書かない。ころび方は毎回ちがうので、数を出すと少なく見える
const PLAY = '▶ プロフィールのリンクから、無料ですぐ遊べます（登録なし）';
const NEAR_STOP = [2.2, 1.9, 2.6, 1.8, 2.4]; // 12/20 これより近いと勢いでゴールしてしまう
// ころび芸のほかの型でも、ころんだあとの芸を決めておく（冒頭に見せる場面になる）。見た目の派手なものから
const SHOW = [['crush', 'piano'], ['screen'], ['purin'], ['shatter'], ['cats'], ['bird'], ['freeze'], ['balloon'], ['sleep'], ['crush', 'weight'], ['tornado'], ['stuck']];
let sh = 0;
// 7日以内に出したころび方はさける（同じ週に同じ場面が2回出ないように）
const recent = (gag) => plan.slice(-6).some((p) => p.gag === gag);
const show = () => {
  for (let i = 0; i < SHOW.length; i++) {
    const [gag, gagv] = SHOW[sh++ % SHOW.length];
    if (!recent(gag, gagv)) return gagv ? { gag, gagv } : { gag };
  }
  return {};
};

const day0 = new Date(START + 'T00:00:00Z');
const ymd = (d) => d.toISOString().slice(0, 10);
const nextGag = () => { for (let i = 0; i < GAGS.length; i++) { const x = GAGS[g % GAGS.length]; if (!recent(x[0])) { g++; return x; } GAGS.push(GAGS.splice(g % GAGS.length, 1)[0]); } return GAGS[g++ % GAGS.length]; };
let g = 0, o = 0, mk = 0, nr = 0, re = 0, zk = 0;
const plan = [];
const styleN = {};
for (let d = 1; d <= 90; d++) {
  const ph = d <= 30 ? 1 : d <= 60 ? 2 : 3;
  const kind = WEEK[ph][(d - 1) % 7];
  const date = ymd(new Date(day0.getTime() + (d - 1) * 864e5));
  const r = { day: d, date, phase: PHASE[ph], seed: d * 101 + 7, stage: 4 + ((d * 5) % 14) };
  if (kind === 'quiz') {
    const [id, name, hint] = nextGag();
    Object.assign(r, { type: 'ころび芸', how: 'どうしてこうなった？（結果を先に）', neta: name, gag: id, reveal: name, hook: hint,
      text: `どうして こうなった？「${name}」でした。ころび方は毎回ちがいます。どれが好き？ コメントで` });
  } else if (kind === 'zukan') {
    const [id, name] = nextGag(); zk++;
    Object.assign(r, { type: 'ころび芸', how: '図鑑（No.をつけて続ける）', neta: name, gag: id, reveal: name, hook: `ころび方図鑑 No.${zk}`,
      text: `ころび方図鑑 No.${zk}「${name}」。あなたはいくつ見た？ 続きはフォローで` });
  } else if (kind === 'drop') {
    const [v, name] = OBJS[o++ % OBJS.length];
    Object.assign(r, { type: 'ころび芸', how: '落ちてくる物', neta: `${name}が落ちてくる`, gag: 'crush', gagv: v, reveal: `${name}！`, hook: `空から 何かが…`,
      text: `空から${name}が…。つぎは何が落ちてくる？ リクエストをコメントで` });
  } else if (kind === 'near') {
    Object.assign(r, { type: 'あと少し', how: 'くやしい1本', neta: 'おうちの手前でころぶ', stopAt: NEAR_STOP[nr++ % NEAR_STOP.length], stage: 4 + (d % 4), ...show(),
      hook: 'おうちまで…', text: 'これはくやしい…。あなたならクリアできる？' });
  } else if (kind === 'daily') {
    Object.assign(r, { type: '今日のコース', how: '挑戦（1回でクリアできる？）', neta: 'その日の「今日のコース」', ...show(), hook: '今日のコース、1回でクリアできる？',
      text: '毎日コースが変わります。何回でクリアできたかコメントで' });
  } else if (kind === 'making') {
    const [t, lines] = MAKING[mk++ % MAKING.length];
    Object.assign(r, { type: '作り方', how: '開発日記', neta: t, hook: lines[0], lines, ...show(), text: `${t.startsWith('ひとりで') ? '' : 'ひとりで作っているゲームです。'}${t}。感想・ほしいころび方をコメントで` });
  } else {
    re++;
    const [id, name, hint] = nextGag();
    Object.assign(r, { type: 'ころび芸', how: '出し直し（よく見られた型をもう一度）', neta: name, gag: id, reveal: name, hook: hint,
      text: `どうして こうなった？「${name}」でした。どれが好き？ コメントで` });
  }
  // 動画の作り：型ごとに「ゲーム画面」と「字幕つき」をかわりばんこ（どちらが見られるか くらべる）。はじめはゲーム画面
  styleN[r.type] = (styleN[r.type] || 0) + 1;
  r.style = styleN[r.type] % 2 === 1 ? 'game' : 'cap';
  r.open = d >= ASK_FROM ? 'ask' : 'peak';
  if (r.open === 'ask') r.hook = ASKS[r.how.startsWith('落ちて') ? '落ちてくる物' : r.type];
  r.post = `${r.text}\n\n${PLAY}\n\n${d >= ASK_FROM ? TAGS : TAGS.replace('#ヨロヨロおつかい ', '#ヨロヨロおつかい #個人開発 ')}`;
  plan.push(r);
}
const out = path.join(__dirname, '../reels/plan.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(plan, null, 1) + '\n');
console.log(`reels/plan.json に ${plan.length}日分（${plan[0].date}〜${plan[plan.length - 1].date}）`);
