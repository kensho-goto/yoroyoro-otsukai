// できたリールをインスタに投稿する（インスタ公式の「Instagram API with Instagram Login」）
//   使い方: IG_USER_ID=... IG_TOKEN=... node tools/reel-post.js <日目> <動画の公開URL>
//   その日にもう投稿していたら、なにもしない（やり直しで2回出さないため）
const fs = require('fs');
const path = require('path');

const V = 'v27.0';
const HOST = 'https://graph.instagram.com';
const { IG_USER_ID: UID, IG_TOKEN: TOKEN } = process.env;
const DAY = +process.argv[2];
const URL = process.argv[3];
if (!UID || !TOKEN) { console.log('インスタの鍵がまだないので、投稿はしません'); process.exit(0); }
const plan = JSON.parse(fs.readFileSync(path.join(__dirname, '../reels/plan.json'), 'utf8'));
const R = plan.find((p) => p.day === DAY);
if (!R || !URL) throw new Error('日目か動画のURLがない');

async function api(method, p, body) {
  const u = new globalThis.URL(`${HOST}/${V}/${p}`);
  const init = { method, headers: { Authorization: `Bearer ${TOKEN}` } };
  if (body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  const res = await fetch(u, init);
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(`インスタ ${p}: ${res.status} ${j.error ? j.error.message : ''}`);
  return j;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jstDay = (d) => new Date(new Date(d).getTime() + 9 * 3600e3).toISOString().slice(0, 10);

(async () => {
  const recent = await api('GET', `${UID}/media?fields=id,timestamp,media_product_type&limit=5`);
  if ((recent.data || []).some((m) => m.media_product_type === 'REELS' && jstDay(m.timestamp) === R.date)) {
    console.log(`${R.date} はもう投稿ずみ。なにもしません`); return;
  }
  const c = await api('POST', `${UID}/media`, { media_type: 'REELS', video_url: URL, caption: R.post, share_to_feed: true });
  let st = '';
  for (let i = 0; i < 20; i++) { // 動画の受け取りを待つ（最大10分）
    await sleep(30000);
    st = (await api('GET', `${c.id}?fields=status_code,status`)).status_code;
    console.log('受け取り:', st);
    if (st === 'FINISHED') break;
    if (st === 'ERROR' || st === 'EXPIRED') throw new Error('インスタが動画を受け取れませんでした: ' + st);
  }
  if (st !== 'FINISHED') throw new Error('時間内に受け取りが終わりませんでした');
  const m = await api('POST', `${UID}/media_publish`, { creation_id: c.id });
  const info = await api('GET', `${m.id}?fields=permalink,timestamp`);
  console.log(`投稿しました: ${info.permalink}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${R.date}（${R.day}日目）${R.type}「${R.neta}」: ${info.permalink}\n`);
})().catch((e) => { console.error(e.message); process.exit(1); });
