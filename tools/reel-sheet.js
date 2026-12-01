// reels/plan.json から、スプレッドシートの「リールの台本」に入れる行をつくる（字幕は tools/reel.js と同じ文）
//   使い方: node tools/reel-sheet.js > 出力.json
const fs = require('fs');
const path = require('path');

const plan = JSON.parse(fs.readFileSync(path.join(__dirname, '../reels/plan.json'), 'utf8'));
// ころび方の日本語の名前は reel-plan.js の GAGS から読む
const src = fs.readFileSync(path.join(__dirname, 'reel-plan.js'), 'utf8');
const NAME = {};
for (const m of src.matchAll(/\['(\w+)', '([^']*)', '[^']*'\]/g)) NAME[m[1]] = m[2];
const OBJ = {};
for (const m of src.matchAll(/\['(\w+)', '([^']*)'\](?=[,\]])/g)) if (!NAME[m[1]]) OBJ[m[1]] = m[2];

const PRE = 'そのすこし前…';
const sceneOf = (r) => (r.gag === 'crush' && r.gagv && OBJ[r.gagv] ? `ぺしゃんこ（${OBJ[r.gagv]}）` : NAME[r.gag] || r.gag || '');
const j = (...a) => a.filter(Boolean).join(' / ');

const rows = plan.map((r) => {
  let open, body, end;
  if (r.type === 'ころび芸') {
    if (r.how.startsWith('図鑑')) open = j(r.hook, 'どうして こうなった？');
    else if (r.how.startsWith('落ちて')) open = 'なにが 落ちてきた？';
    else open = 'どうして こうなった？';
    body = `${PRE} ${r.hook}`;
    end = r.reveal || r.neta;
  } else if (r.type === 'あと少し') {
    open = 'おうちまで あと ○m（撮ったときの きょり）';
    body = `${PRE} おうちまで…`;
    end = j('おうちまで あと ○m', 'あなたなら いける？');
  } else if (r.type === '今日のコース') {
    open = j('今日のコース', '1回目で こうなった');
    body = `${PRE} 今日のコース / 1回で クリアできる？`;
    end = j('…むりでした', 'あなたは いける？ プロフィールのリンクから');
  } else {
    open = 'どうして こうなった？';
    body = (r.lines || [r.hook]).map((l, i) => (i ? l : `${PRE} ${l}`)).join(' → ');
    end = '（さいごの字幕のまま、ころんで終わる）';
  }
  if (r.style === 'game' && r.type !== '作り方') { // ゲーム画面の作りは字幕を出さない
    open = '（字幕なし）ころぶ瞬間に ドンと寄る';
    body = '◀◀ まきもどし → 歩くところから（指で押すあとが見える）';
    end = '（字幕なし）ゲームの失敗の画面で終わる';
  } else if (r.style === 'game') {
    open = '（字幕なし）ころぶ瞬間に ドンと寄る';
    body = body.replace(PRE + ' ', '◀◀ まきもどし → ');
    end = '（字幕は話の最後のまま）ゲームの失敗の画面で終わる';
  }
  const [text, , tags] = r.post.split('\n\n');
  const style = r.style === 'game' ? 'ゲーム画面' : '字幕つき';
  return [r.day, r.date, r.type, r.how, sceneOf(r), open, body, end, text, tags, r.stage, style];
});
process.stdout.write(JSON.stringify(rows));
