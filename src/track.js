// 遊んだ人を数える（Google アナリティクス）。名前・メールなど、だれかが分かる情報は送らない
//   数えるのは公開版だけ（手元の確かめ・ゲームサイト用の箱では数えない）
//   どの投稿から来たかは、リンクの目印（utm_…）からアナリティクスが自動で読む
//   「データの扱いについて」（privacy.html）で「数えない」にした人は数えない
(function () {
  const ID = 'G-81RW20204E';
  const host = location.hostname;
  const live = window.BUILD && window.BUILD !== 'dev' && window.BUILD !== 'portal' && /(\.workers\.dev|\.github\.io)$/.test(host);
  let off = false;
  try { off = localStorage.getItem('yoro.noTrack') === '1'; } catch (e) { /* 保存できない環境でも遊べる */ }
  const on = live && !off;
  window.yoroTrack = function (name, params) {
    if (!on || !window.gtag) return;
    try { window.gtag('event', name, params || {}); } catch (e) { /* 数えられなくても遊べる */ }
  };
  if (!on) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  // 広告のための ひも付け（Google シグナル・広告のパーソナライズ）はしない
  window.gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
  document.head.appendChild(s);
})();
