'use strict';
/* ================= scenes ================= */
/* 场景图由图像模型生成，放在 src/img/scene-*.jpg；build.sh 把它们以 base64 内联进 <style>，
   这里只负责选场景、状态栏配色和兜底底色。画布 390×844，底部约四分之一留给剧情面板。
   dark 决定状态栏文字颜色：图顶部暗就用白字，亮就用黑字。 */
const SCENES = {
  store:          { label: '商场 · 菠萝授权店',   dark: true,  bg: '#c9ced8' },
  pay:            { label: '商场 · 收银台',       dark: false, bg: '#dfe4ea' },
  dormnight:      { label: '宿舍 · 熄灯前',       dark: true,  bg: '#2a3350' },
  dormlate:       { label: '宿舍 · 深夜',         dark: true,  bg: '#0e1626' },
  dormmorning:    { label: '宿舍 · 清晨',         dark: true,  bg: '#b9c4d6' },
  dormafternoon:  { label: '宿舍 · 下午',         dark: false, bg: '#d9cdb8' },
  office:         { label: '学院 302 · 谈话',     dark: true,  bg: '#c6d3cf' },
  review:         { label: '学院 302 · 评议会',   dark: true,  bg: '#8c9c96' },
  police:         { label: '派出所 · 值班室',     dark: true,  bg: '#7f93b4' },
  studio:         { label: '阿树的工作室',        dark: true,  bg: '#4a4f5c' }
};
function sceneEl(key) {
  const k = SCENES[key] ? key : 'dormnight', s = SCENES[k];
  const el = h('<div class="scene kenburns" data-k="' + k + '" data-sb="' + (s.dark ? '#fff' : '#14161a') + '" style="background-color:' + s.bg + '"></div>');
  if (typeof G !== 'undefined' && G) G.loc = s.label;
  return el;
}
const artCache = new Map();
let artRules = null;
function artSources() {
  if (artRules) return artRules;
  artRules = new Map();
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch (e) { continue; }
    for (const rule of rules) {
      const bg = rule.style && rule.style.backgroundImage;
      const match = bg && bg.match(/url\(["']?(data:image\/[^"')]+)["']?\)/);
      if (match) artRules.set(rule.selectorText, match[1]);
    }
  }
  return artRules;
}
function decodeArt(url) {
  if (artCache.has(url)) return artCache.get(url).ready;
  const image = new Image();
  const ready = new Promise((resolve, reject) => {
    image.onload = () => {
      const decoded = image.decode ? image.decode() : Promise.resolve();
      decoded.then(() => resolve(image), reject);
    };
    image.onerror = () => reject(new Error('图片加载失败'));
    image.src = url;
  });
  artCache.set(url, { image, ready });
  return ready;
}
async function artReady(selector) {
  const url = artSources().get(selector);
  if (!url) throw new Error('缺少图片：' + selector);
  return decodeArt(url);
}
/* 首屏后预解码全部内联美术：场景、证据图、视频帧、每日过场和图标。
   第一次切场景/开帖时就不会现场解压 base64 图片而卡顿。 */
function preloadArt() {
  const urls = [...new Set(artSources().values())];
  /* 空闲时逐张解码：一次性并发解码几十张图会和首屏动画抢主线程，反而更卡 */
  let i = 0;
  const next = () => {
    if (i >= urls.length) return;
    decodeArt(urls[i++]).then(schedule, error => { console.error(error); schedule(); });
  };
  const schedule = () => {
    if (i >= urls.length) return;
    if ('requestIdleCallback' in window) requestIdleCallback(next, { timeout: 1500 });
    else setTimeout(next, 120);
  };
  schedule();
}
