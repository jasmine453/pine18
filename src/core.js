'use strict';
/* ================= utils ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad2 = (n) => String(n).padStart(2, '0');
const hhmm = (m) => pad2(Math.floor(m / 60) % 24) + ':' + pad2(m % 60);
const t2m = (s) => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };
const fmt = (n) => Number(n).toLocaleString('zh-CN');

/* ================= run generation & cancellation ================= */
let runGen = 0;
let _alive = false;
const STALE = { stale: true };
const _timers = new Set();
const _intervals = new Set();
const _cancelers = new Set();

function currentGen() { return runGen; }
function isGen(gen) { return _alive && (gen === undefined || gen === runGen); }
function ck(gen) { if (!_alive || (gen !== undefined && gen !== runGen)) throw STALE; }
function regTimer(fn, ms, gen) {
  const g = gen === undefined ? runGen : gen;
  let remaining = ms, last = performance.now();
  /* 使用 clearRegTimer(id) 统一清理计时器；
     单次计时也只计算可体验的时间，通知和限时选择不会在遮挡期间过期。 */
  const id = setInterval(() => {
    const now = performance.now();
    if (isGen(g) && !experiencePaused()) remaining -= Math.min(now - last, 150);
    last = now;
    if (isGen(g) && remaining > 0) return;
    clearRegTimer(id);
    if (!isGen(g)) return;
    fn();
  }, Math.min(100, Math.max(1, ms)));
  _timers.add(id);
  return id;
}
function clearRegTimer(id) {
  if (id === null || id === undefined) return;
  clearInterval(id);
  _timers.delete(id);
}
function regInterval(fn, ms, gen) {
  const g = gen === undefined ? runGen : gen;
  let id = null;
  id = setInterval(() => {
    if (!isGen(g)) {
      clearInterval(id);
      _intervals.delete(id);
      return;
    }
    if (experiencePaused()) return;
    fn();
  }, ms);
  _intervals.add(id);
  return id;
}
function regCancel(fn) {
  _cancelers.add(fn);
  return () => _cancelers.delete(fn);
}
function wait(ms, gen) {
  const g = gen === undefined ? runGen : gen;
  return new Promise((resolve, reject) => {
    if (!isGen(g)) { reject(STALE); return; }
    let unreg = null, id = null;
    const cancel = () => {
      if (id !== null) { clearRegTimer(id); id = null; }
      if (unreg) { unreg(); unreg = null; }
      reject(STALE);
    };
    unreg = regCancel(cancel);
    id = regTimer(() => {
      id = null;
      if (unreg) { unreg(); unreg = null; }
      resolve();
    }, ms, g);
  });
}
function clearFullscreenLayers() {
  const pressure = $('#pressure');
  if (pressure) { pressure.className = ''; pressure.innerHTML = ''; pressure.onclick = null; }
  const hal = $('#hal');
  if (hal) { hal.className = ''; hal.innerHTML = ''; }
  ['story', 'modal', 'call', 'rec', 'daycard', 'end', 'notif', 'dim'].forEach(id => {
    const e = $('#' + id);
    if (!e) return;
    e.className = '';
    if (id !== 'story' && id !== 'daycard' && id !== 'end' && id !== 'notif' && id !== 'dim') e.innerHTML = '';
    if (id === 'notif' || id === 'call' || id === 'rec' || id === 'daycard') e.onclick = null;
  });
  const endEl = $('#end');
  if (endEl) { endEl.className = ''; endEl.innerHTML = ''; }
}
function cancelRun() {
  runGen += 1;
  _alive = false;
  storyFrame = null;
  if (typeof tick !== 'undefined' && tick && tick.stop) tick.stop();
  for (const id of [..._timers]) clearRegTimer(id);
  _timers.clear();
  for (const id of _intervals) clearInterval(id);
  _intervals.clear();
  const cbs = [..._cancelers];
  _cancelers.clear();
  for (const fn of cbs) {
    try { fn(); } catch (e) {}
  }
  if (typeof clearSlots === 'function') clearSlots();
  if (typeof hush === 'function') hush();
  if (typeof closeIllZoom === 'function') closeIllZoom();
  if (G) G.freeResolve = null;
  clearFullscreenLayers();
  busyN = 0;
}
function startRun() {
  cancelRun();
  runGen += 1;
  _alive = true;
  return runGen;
}
Object.defineProperty(window, 'alive', {
  get: () => _alive,
  set: (v) => { if (v) { _alive = true; } else { cancelRun(); } },
  configurable: true
});

/* ================= state ================= */
const SAVE_KEY = 'pine18_save_v2', META_KEY = 'pine18_meta_v1', CK_KEY = 'pine18_ck_v2';
let G = null;
let meta = { endings: {}, sound: true };
let lastSaveError = '';
let saveFailed = false;
let _lastSaveWarnAt = 0;
try { const m = JSON.parse(localStorage.getItem(META_KEY) || 'null'); if (m) meta = Object.assign(meta, m); } catch (e) {}

function newGame() {
  const fin = typeof FINANCE !== 'undefined' ? FINANCE : { saved: 4760, balance: 461 };
  return {
    v: 2, day: 0, cp: '', clock: 19 * 60 + 40, mental: 74, heat: 0, support: 0, money: fin.balance,
    ap: 0, apMax: 0, shield: false, free: false,
    flags: {}, ev: {}, posts: { wall: [], gua: [] }, dms: {}, unread: {},
    readCmt: {}, sched: [], storyProgress: {}, presentation: null, ended: null, obj: '', todo: '', seq: 0, insults: 0,
    diary: [{ d: '9月28日 18:12', t: '今天把最后一笔兼职的钱记上了。手机款专户 ' + fmt(fin.saved) + '，够买那台菠萝18了。\n你算了很多遍，后面的事，没算到。' }]
  };
}
/* 日记：玩家做的每件事都用第一人称记下来。心理越低，日记越开始说胡话 */
const RAVES = ['……手机又亮了。你不敢看。', '……是不是你真的做错了？', '……他们说的会不会是真的？', '……好吵。别再响了。求你了。', '……你是谁？你现在在哪？'];
function addDiary(text) {
  return storyEffect('diary', text, () => applyDiary(text));
}
function applyDiary(text) {
  if (!G || G.ended) return;
  let t = text;
  if (G.mental <= 20) t += '\n——' + RAVES[Math.floor(Math.random() * RAVES.length)];
  G.diary.push({ d: (DAYS[G.day] || DAYS[0] || '9月28日 周一') + ' ' + hhmm(G.clock), t });
}
/* 存档快照：定时事件只存 key（函数不可序列化），读档时按 key 重新接上 */
function snap() {
  const dms = {};
  Object.keys(G.dms).forEach(k => { dms[k] = Object.assign({}, G.dms[k], { pending: null }); });
  const copy = Object.assign({}, G, { dms, freeResolve: null });
  delete copy._saveErr;
  return copy;
}
function save() {
  ck();
  try {
    const payload = JSON.stringify(snap());
    localStorage.setItem(SAVE_KEY, payload);
    const back = localStorage.getItem(SAVE_KEY);
    if (!back || back !== payload) {
      lastSaveError = '存储校验失败（读取结果与写入不一致）';
      saveFailed = true;
      return false;
    }
    lastSaveError = '';
    saveFailed = false;
    _lastSaveWarnAt = 0;
    if (G) delete G._saveErr;
    return true;
  } catch (e) {
    lastSaveError = (e && (e.name || e.message)) ? String(e.name || e.message) : '写入失败';
    saveFailed = true;
    return false;
  }
}
function exportSaveJson() {
  if (!G) return false;
  const text = JSON.stringify(snap());
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => ui.toast('已复制存档 JSON 到剪贴板'),
      () => fallbackCopy(text)
    );
    return true;
  }
  return fallbackCopy(text);
}
function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    ui.toast(ok ? '已复制存档 JSON 到剪贴板' : '复制失败，请检查浏览器权限');
    return ok;
  } catch (e) {
    ui.toast('复制失败，请检查浏览器权限');
    return false;
  }
}
function renderSaveBanner(root) {
  if (!saveFailed) {
    $$('#save-warn, .save-warn-card').forEach(el => el.remove());
    if (root) {
      const oldRoot = $('#save-warn', root);
      if (oldRoot) oldRoot.remove();
    }
    return;
  }
  const live = view.cur && view.cur.isConnected && !view.cur.classList.contains('view-leaving') ? view.cur : null;
  const host = root || (live && ($('.home-top', live) || $('.app-b', live))) || $('.home-top') || $('.app-b');
  if (!host) return;
  $$('#save-warn').forEach(el => {
    if (!host.contains(el)) el.remove();
  });
  if ($('.save-warn-card', host)) {
    const dup = $('#save-warn', host);
    if (dup) dup.remove();
    return;
  }
  if ($('#save-warn', host)) return;
  const box = h('<div class="todo" id="save-warn" style="background:#fff7e6;border:1px solid #e6c67c;color:#14161a">' +
    '<div style="font-weight:700;margin-bottom:4px">⚠️ 存档写入失败</div>' +
    '<div style="font-size:12.5px;color:#4d535e;line-height:1.5">浏览器存不进去了，可能是空间满了。刷新一下可能会丢进度。</div>' +
    '<div class="acts" style="margin-top:8px"><button class="btn sm pri" id="sw-retry">重试保存</button><button class="btn sm" id="sw-copy">复制存档</button></div>' +
    '</div>');
  host.insertBefore(box, host.firstChild);
  $('#sw-retry', box).onclick = () => {
    if (ui.isBusy()) return;
    sfx.tap();
    if (safeSave({ interactive: false, forceToast: true })) ui.toast('已存档');
  };
  $('#sw-copy', box).onclick = () => {
    sfx.tap();
    exportSaveJson();
  };
}
async function showSaveFailRecovery(opts) {
  if (!G) return 'dismissed';
  opts = opts || {};
  const choices = [
    { t: '重试保存', d: '重新写入浏览器存储' },
    { t: '导出存档备份 (JSON)', d: '复制到剪贴板备份' }
  ];
  if (opts.allowLeave) {
    choices.push({ t: '仍回标题（未保存的进度会丢失）', d: '放弃未写入的近期进度' });
    choices.push({ t: '暂不离开', d: '留在这里重试或先复制备份' });
  } else {
    choices.push({ t: '继续游戏', d: '刷新页面可能会丢进度' });
  }
  let i;
  try {
    i = await ui.choice({
      title: '保存失败',
      desc: '浏览器存不进去了' + (lastSaveError ? '（' + esc(lastSaveError) + '）' : '') + '。<br>可以再试一次，或者把存档导出备份。',
      opts: choices
    });
  } catch (e) {
    if (e === STALE || (e && e.message === 'STALE')) return 'stale';
    throw e;
  }
  if (i === 0) {
    const ok = save();
    renderSaveBanner();
    if (ok) {
      ui.toast('已重新保存');
      return 'saved';
    }
    ui.toast('还是没存进去，建议先导出备份', 3400);
    return 'failed';
  }
  if (i === 1) {
    exportSaveJson();
    return 'exported';
  }
  if (opts.allowLeave && i === 2) return 'leave';
  return 'dismissed';
}
function safeSave(opts) {
  opts = opts || {};
  if (!G || !_alive) return false;
  if (save()) {
    renderSaveBanner();
    return true;
  }
  saveFailed = true;
  G._saveErr = lastSaveError || '写入失败';
  renderSaveBanner();
  queueMicrotask(() => { if (_alive) renderSaveBanner(); });
  if (opts.interactive) {
    showSaveFailRecovery(typeof opts.interactive === 'object' ? opts.interactive : undefined);
    return false;
  }
  const now = Date.now();
  if (opts.forceToast || now - _lastSaveWarnAt >= 4000) {
    _lastSaveWarnAt = now;
    ui.toast('⚠️ 保存失败：浏览器存不进去，先别刷新');
  }
  return false;
}
/* 每天开始时留一个检查点：结局之后可以直接回到某一天重来，不用从头打 */
function saveCk() {
  ck();
  try {
    const m = JSON.parse(localStorage.getItem(CK_KEY) || '{}');
    if (m[G.day] && m[G.day].v === 2) return true;
    m[G.day] = snap();
    Object.keys(m).forEach(d => { if (+d > G.day) delete m[d]; });
    const payload = JSON.stringify(m);
    localStorage.setItem(CK_KEY, payload);
    const back = localStorage.getItem(CK_KEY);
    if (!back || back !== payload) {
      lastSaveError = '检查点校验失败';
      return false;
    }
    return true;
  } catch (e) {
    lastSaveError = (e && (e.name || e.message)) ? String(e.name || e.message) : '检查点写入失败';
    return false;
  }
}
function ckDays() { try { const m = JSON.parse(localStorage.getItem(CK_KEY) || '{}'); return Object.keys(m).map(Number).filter(d => m[d] && m[d].v === 2).sort((a, b) => a - b); } catch (e) { return []; } }
function loadCk(day) { try { const m = JSON.parse(localStorage.getItem(CK_KEY) || '{}'); const s = m[day]; if (s && s.v === 2) return normalizeG(s); } catch (e) {} return null; }
function pruneCk(day) {
  try { const m = JSON.parse(localStorage.getItem(CK_KEY) || '{}'); Object.keys(m).forEach(d => { if (+d > day) delete m[d]; }); localStorage.setItem(CK_KEY, JSON.stringify(m)); } catch (e) {}
}
function clearCk() { try { localStorage.removeItem(CK_KEY); } catch (e) {} }
/* 老存档补齐后加的字段，避免 undefined 直接崩 */
function normalizeG(s) {
  if (!s || s.v !== 2) return null;
  const d = newGame();
  Object.keys(d).forEach(k => { if (s[k] === undefined) s[k] = d[k]; });
  s.flags = s.flags || {}; s.ev = s.ev || {}; s.unread = s.unread || {}; s.readCmt = s.readCmt || {};
  s.posts = Object.assign({ wall: [], gua: [] }, s.posts || {});
  s.posts.wall = Array.isArray(s.posts.wall) ? s.posts.wall : [];
  s.posts.gua = Array.isArray(s.posts.gua) ? s.posts.gua : [];
  s.dms = s.dms || {}; s.sched = Array.isArray(s.sched) ? s.sched : [];
  s.storyProgress = s.storyProgress && typeof s.storyProgress === 'object' ? s.storyProgress : {};
  const aid = s.storyProgress['aid-result'];
  if (aid?.done && !s.flags.legalAid && !Object.keys(aid.steps || {}).length) delete s.storyProgress['aid-result'];
  /* 修复旧版在“开始”时就写成 done 的未完成聊天，保留已经做出的选择。 */
  const unfinished = {
    d4_1100: () => !s.flags.confess && !s.flags.cutoff && s.dms.xw?.msgs?.some(m => m.t === '禾禾'),
    d4_1400: () => !s.flags.media && !s.flags.noMedia && s.dms.tree?.msgs?.some(m => m.t === '同学，我是树洞运营'),
    d4_1600: () => !s.flags.coopKind && !s.flags.wantDoxx && s.dms.anon?.msgs?.some(m => m.t === '我是树洞的兼职编辑')
  };
  s.sched.forEach(event => {
    if (event.done && !s.storyProgress['sched:' + event.key] && unfinished[event.key]?.()) {
      event.done = false; event.running = true;
    }
  });
  s.diary = Array.isArray(s.diary) ? s.diary : d.diary;
  const xw = s.dms.xw;
  if (xw && Array.isArray(xw.msgs)) {
    /* 旧版预置的昨日照片不能抢在“发我看看”之前揭晓。已获得的证据仍保留。 */
    xw.msgs = xw.msgs.filter(m => !(m.k === 0 && (
      (m.first && m.tm === '10-08 18:52' && m.ill === 'canteenPhoto') ||
      (m.me && m.tm === '10-08 18:53' && m.t === '哈哈我好丑')
    )));
    const photo = xw.msgs.find(m => m.quot && m.ill === 'canteenPhoto');
    if (photo) photo.ev = 'E_photo';
    const admission = xw.msgs.find(m => m.t === '那条……是我投的');
    if (admission) admission.ev = 'E_confess';
    if (s.flags.cutoff && admission && !s.ev.E_confess) {
      s.ev.E_confess = { id: 'E_confess', method: 'doc', s: 3, day: 4, note: '' };
      s.flags.confess = 1;
    }
  }
  if (typeof s.seq !== 'number') s.seq = 0;
  if (typeof s.insults !== 'number') s.insults = 0;
  if (typeof s.money !== 'number') s.money = d.money;
  return s;
}
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && s.v === 2) return normalizeG(s); } catch (e) {} return null; }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
function saveMeta() {
  try {
    const payload = JSON.stringify(meta);
    localStorage.setItem(META_KEY, payload);
    const back = localStorage.getItem(META_KEY);
    if (!back || back !== payload) {
      lastSaveError = '设置存储校验失败';
      return false;
    }
    return true;
  } catch (e) {
    lastSaveError = (e && (e.name || e.message)) ? String(e.name || e.message) : '设置写入失败';
    return false;
  }
}

/* 剧情由已读步骤、已选答案和已结算后果组成。刷新只重建未完成步骤，
   数值后果与完成标记在同一个存档快照里落盘；自由操作不参与剧情重放。 */
let storyFrame = null;
function storySlot(kind, signature) {
  const frame = storyFrame;
  const base = JSON.stringify([kind, signature]);
  const n = frame.counts[base] || 0;
  frame.counts[base] = n + 1;
  return base + ':' + n;
}
function storyEffect(kind, signature, apply) {
  if (!storyFrame || !isGen(storyFrame.gen)) return apply();
  const frame = storyFrame, key = storySlot(kind, signature);
  if (Object.prototype.hasOwnProperty.call(frame.record.steps, key)) return frame.record.steps[key].value;
  const value = apply();
  if (value && typeof value.then === 'function') throw new Error('剧情结算必须同步完成');
  frame.record.steps[key] = { value: value === undefined ? null : value };
  safeSave();
  return value;
}
async function storyStep(kind, signature, play) {
  if (!storyFrame || !isGen(storyFrame.gen)) return play();
  const frame = storyFrame, key = storySlot(kind, signature);
  if (Object.prototype.hasOwnProperty.call(frame.record.steps, key)) return frame.record.steps[key].value;
  frame.record.pending = key;
  frame.record.visual = G.presentation;
  safeSave();
  const value = await play();
  ck(frame.gen);
  frame.record.steps[key] = { value: value === undefined ? null : value };
  if (frame.record.pending === key) frame.record.pending = null;
  frame.record.visual = G.presentation;
  safeSave();
  return value;
}
async function restorePresentation(p) {
  if (!p) return;
  const gen = currentGen();
  if (p.kind === 'scene') {
    await artReady('.scene[data-k="' + p.key + '"]');
    ck(gen);
    view.reset(); view.show(sceneEl(p.key));
  } else if (p.kind === 'black') {
    view.reset(); view.show(h('<div style="position:absolute;inset:0;background:#07080d"></div>'));
  } else if (p.kind === 'chat') {
    openChat(p.id);
  } else if (p.kind === 'post' && getPost(p.id)) {
    openApp(p.app);
    openPost(p.id, false);
  }
  G.presentation = p;
}
async function runStory(key, play) {
  const gen = currentGen();
  ck(gen);
  const parent = storyFrame;
  const record = G.storyProgress[key] || (G.storyProgress[key] = { steps: {}, done: false });
  if (record.done) return record.value;
  const frame = { key, record, counts: {}, gen };
  storyFrame = frame;
  try {
    if (!parent && record.visual) await restorePresentation(record.visual);
    const value = await play();
    ck(gen);
    record.done = true;
    record.pending = null;
    record.value = value === undefined ? null : value;
    safeSave();
    return value;
  } finally {
    if (storyFrame === frame) storyFrame = isGen(gen) ? parent : null;
  }
}

function set(k, v) { G.flags[k] = v; }
function F(k) { return G.flags[k]; }
function chg(o) {
  return storyEffect('change', o, () => applyChange(o));
}
function applyChange(o) {
  ck();
  if (o.mental) G.mental = clamp(G.mental + o.mental, 0, 100);
  if (o.heat) G.heat = clamp(G.heat + o.heat, 0, 100);
  if (o.support) G.support = clamp(G.support + o.support, -100, 100);
  if (o.money) G.money = Math.max(0, G.money + o.money);
  renderHud(true);
  if (o.mental && o.mental < 0) { sfx.bad(); if (G.mental <= 0 && !G.flags.broke) { G.flags.broke = 1; onBreak(); } }
  if (o.heat && o.heat > 0) sfx.hot();
  if (o.support && o.support > 0) sfx.good();
}
function onBreak() {
  /* 心理崩溃：先被评论淹没，再进入休学结局 */
  const gen = currentGen();
  regTimer(async () => {
    if (!isGen(gen) || !G || G.ended) return;
    try {
      await pressureScene(2);
      if (isGen(gen) && G && !G.ended) endGame('E5');
    } catch (e) {
      if (e !== STALE) console.error(e);
    }
  }, 600, gen);
}

/* ================= evidence ================= */
const CLAIMS = {
  C1: { name: '「助学金买的手机」', desc: '传言你用助学金买了菠萝18。', target: 11, need: ['E_wall', 'E_ledger', 'E_bank', 'E_parttime', 'E_grant'] },
  C2: { name: '「生活奢靡」', desc: '传言你每天奶茶、打车、用平板。', target: 5, need: ['E_video', 'E_rumor'] },
  C3: { name: '「贫困资格造假」', desc: '传言你的家庭情况不实。', target: 6, need: ['E_cert', 'E_income'] },
  C4: { name: '「开盒与骚扰」', desc: '你的个人信息被公开，母亲被骚扰。', target: 6, need: ['E_doxx', 'E_police'] },
  C5: { name: '「造谣源头」', desc: '谁拍的照片，谁在推波助澜。', target: 8, need: ['E_photo', 'E_confess', 'E_coop'] }
};
const EVD = {
  E_wall: { name: '树洞投稿帖', claim: 'C1', d: '匿名投稿：贫困生用菠萝18。配图是你本人在食堂。' },
  E_video: { name: '营销号视频', claim: 'C2', d: '「江城校园新鲜事」：贫困生用菠萝18？助学金到底助了谁？' },
  E_rumor: { name: '「知情人」评论', claim: 'C2', d: '自称知情者：你每天奶茶、打车、用平板。' },
  E_ledger: { name: '三年记账本', claim: 'C1', s: 2, d: '每一笔收入和支出，精确到角。缺点：自己记的，可以被说成编的。' },
  E_parttime: { name: '勤工俭学记录', claim: 'C1', s: 2, d: '图书馆排班表和工资到账记录。盖章后更硬。' },
  E_grant: { name: '助学金去向', claim: 'C1', s: 3, d: '助学金到账短信 + 缴费记录：全部用于学费和住宿费。' },
  E_bank: { name: '银行流水', claim: 'C1', s: 4, d: '带业务章的流水：手机款来自 14 个月的兼职和奖学金。' },
  E_photo: { name: '食堂照片', claim: 'C5', s: 3, d: '晓雯转发的树洞配图。桌角的橙色保温杯是她的。' },
  E_confess: { name: '晓雯的承认', claim: 'C5', s: 3, d: '林晓雯承认匿名投稿的聊天记录。' },
  E_coop: { name: '树洞与营销号合作', claim: 'C5', s: 3, d: '树洞运营者把争议帖推给营销号，按播放量分成。' },
  E_cert: { name: '困难家庭认定书', claim: 'C3', s: 4, d: '民政部门盖章的认定材料，真实有效。' },
  E_income: { name: '母亲收入证明', claim: 'C3', s: 2, d: '证明上写月收入 2400，实际 3200。少的八百，是全勤奖。' },
  E_doxx: { name: '开盒帖', claim: 'C4', d: '你的学号、身份证号、宿舍号被公开。' },
  E_police: { name: '报警回执', claim: 'C4', s: 4, d: '派出所受案回执。' }
};
const METHODS = {
  shot: { name: '截图', s: 1, ap: 0, cost: 0, d: '容易被人说是 P 的，也看不出上下文' },
  rec: { name: '录屏', s: 2, ap: 1, cost: 0, d: '按住 2.5 秒，把页面和滑动过程一起录下来。比单张截图硬' },
  ts: { name: '时间戳存证', s: 3, ap: 1, cost: 30, d: '第三方平台给你记个时间。原帖删了也还在' },
  notary: { name: '公证', s: 4, ap: 1, cost: 1200, d: '公证处保全。在这个体验里，是最硬的一档' }
};
function addEv(id, method, extra) {
  return storyEffect('evidence', [id, method, extra || null], () => applyEvidence(id, method, extra));
}
function applyEvidence(id, method, extra) {
  ck();
  const def = EVD[id]; if (!def) return;
  const s = method === 'doc' ? (extra && extra.s || def.s || 2) : METHODS[method].s;
  const old = G.ev[id];
  G.lastEvDelta = 0;
  if (old && old.s >= s) { ui.toast('已有同等或更强的存证'); return false; }
  const before = chainAll();
  G.ev[id] = { id, method, s, day: G.day, note: (extra && extra.note) || '' };
  G.lastEvDelta = chainAll() - before;
  sfx.evi();
  renderHud(true);
  return true;
}
/* 存证是这游戏的核心动作，成功时把证据链涨了多少一起告诉玩家 */
function evToast(name, s) {
  const d = G.lastEvDelta || 0;
  return '已存证：' + name + ' ' + '★'.repeat(s) + (d > 0 ? '　证据链 +' + d + '%' : '');
}
function hasEv(id) { return !!G.ev[id]; }
function chain(c) {
  const cl = CLAIMS[c]; let sum = 0;
  cl.need.forEach(id => { if (G.ev[id]) sum += G.ev[id].s; });
  return Math.min(100, Math.round(sum / cl.target * 100));
}
function chainAll() { const ks = Object.keys(CLAIMS); return Math.round(ks.reduce((a, k) => a + chain(k), 0) / ks.length); }
function evCount() { return Object.keys(G.ev).length; }
/* 只公开已经收到的线索和已经能查到的材料，不展示后续剧情的答案。 */
function availableEvidenceIds() {
  const ids = new Set(Object.keys(G.ev));
  G.posts.wall.concat(G.posts.gua).forEach(p => { if (p.ev) ids.add(p.ev); });
  Object.values(G.dms).forEach(d => d.msgs.forEach(m => { if (m.ev) ids.add(m.ev); }));
  if (F('bookOpen')) ['E_ledger', 'E_grant', 'E_parttime', 'E_bank'].forEach(id => ids.add(id));
  if (F('certOpen')) ids.add('E_cert');
  if (ids.has('E_doxx')) ids.add('E_police');
  return ids;
}
/* 空星用 ☆ 而不是同色 ★：实心/空心靠形状区分，不靠颜色深浅，这样两者都能各自满足对比度 */
const stars = (n) => '★'.repeat(n) + '<i>' + '☆'.repeat(4 - n) + '</i>';

/* ================= HUD / status / fx ================= */
function metersHtml() {
  const m = G.mental, hot = Math.round(G.heat), sup = Math.round(G.support), ch = chainAll();
  const half = Math.abs(sup) / 2, left = sup >= 0 ? 50 : 50 - half;
  const tile = (k, v, cls, bar) => '<div class="wt ' + cls + '"><div class="k"><span>' + k + '</span><b>' + v + '</b></div><div class="bar"><i style="' + bar + '"></i></div></div>';
  return tile('心理', m, m < 38 ? 'bad' : '', 'width:' + m + '%') +
    tile('热度', hot, 'heat', 'width:' + hot + '%') +
    tile('路人', (sup > 0 ? '+' : '') + sup, sup < 0 ? 'sup neg' : 'sup', 'left:' + left + '%;width:' + half + '%') +
    tile('证据链', ch + '%', 'ev', 'width:' + ch + '%');
}
function dotsHtml() {
  if (!G.free) return '';
  let s = ''; for (let i = 0; i < G.apMax; i++) s += '<i' + (i < G.ap ? ' class="on"' : '') + '></i>';
  return s;
}
/* App 内的常驻指标条：刷帖子、聊天时也能看到四项指标和今天还剩几件事 */
function hudInner() {
  const m = G.mental, hot = Math.round(G.heat), sup = Math.round(G.support), ch = chainAll();
  const cell = (k, v, cls, w) => '<div class="hm ' + cls + '"><div class="hm-t"><span>' + k + '</span><b>' + v + '</b></div><div class="hm-b"><i style="width:' + w + '%"></i></div></div>';
  let s = cell('心理', m, m < 38 ? 'bad' : '', m) +
    cell('热度', hot, 'heat', hot) +
    cell('路人', (sup > 0 ? '+' : '') + sup, sup < 0 ? 'sup neg' : 'sup', Math.min(100, Math.abs(sup))) +
    cell('证据链', ch + '%', 'ev', ch);
  if (G.free) {
    let d = ''; for (let i = 0; i < G.apMax; i++) d += '<i' + (i < G.ap ? ' class="on"' : '') + '></i>';
    s += '<div class="hm ap"><div class="hm-t"><span>还能做</span><b>' + G.ap + '</b></div><div class="dots">' + d + '</div></div>';
  }
  return s;
}
function hudHtml() { return '<div class="hud-mini">' + hudInner() + '</div>'; }
/* 每个 App 页面顶部挂一条指标条；头部多了一行，标签栏的吸顶位置要跟着下移 */
function hudAttach(el) {
  if (!el || !el.classList || !el.classList.contains('app')) return;
  /* 单聊页和聊天列表都不显示四项指标：只留联系人/会话，内容更干净 */
  if (el.dataset && (el.dataset.chat || el.dataset.nohud)) return;
  const hd = $('.app-h', el); if (!hd) return;
  if (!$('.hud-mini', hd)) hd.insertAdjacentHTML('beforeend', hudHtml());
  el.style.setProperty('--aph', hd.offsetHeight + 'px');
}
function renderHud() {
  if (!G) return;
  const pages = [...new Set([view.cur, ...view.stack, ...$('#view').children])].filter(Boolean);
  const inner = hudInner();
  pages.forEach(page => {
    if (page.id === 'home') renderHomeState(page);
    $$('.hud-mini', page).forEach(x => {
      x.innerHTML = inner;
      const hd = x.closest('.app-h');
      if (hd) page.style.setProperty('--aph', hd.offsetHeight + 'px');
    });
  });
  applyFx();
  renderSaveBanner();
}
function applyFx() {
  const fx = $('#fx'); if (!fx || !G) return;
  const m = G.mental;
  const sat = (0.25 + 0.75 * m / 100).toFixed(2);
  const tint = clamp((45 - m) / 45, 0, 1) * 0.85;
  document.documentElement.style.setProperty('--sat', sat);
  document.documentElement.style.setProperty('--tint', tint.toFixed(2));
  fx.classList.toggle('low', m < 38);
  fx.classList.toggle('glitch', m < 16);
}
/* 状态栏配色只看「此刻压在上面的是什么」，不再逐处手动切换：
   遮罩层、弹窗、整屏深色层一律白字 + 渐变底（.scrim），否则用当前视图自己的配色。
   #end 层级最高且是浅色纸面，压过下面所有层，固定深色字。 */
function sbSync() {
  const sb = $('#statusbar'); if (!sb) return;
  const on = id => { const e = document.getElementById(id); return !!(e && e.classList.contains('on')); };
  let dark = on('dim') || on('modal') || on('call') || on('rec') || on('pressure') || on('daycard') || on('illzoom') ||
    !!(view.cur && view.cur.dataset && view.cur.dataset.sb === '#fff');
  if (on('end')) dark = false;
  sb.classList.toggle('scrim', dark);
  sb.style.setProperty('--sb', dark ? '#fff' : '#14161a');
}
/* 这些层的 class 一变就重算，省得每个进出场都要记得手动调一次 */
function watchStatusTone() {
  ['dim', 'modal', 'call', 'rec', 'pressure', 'daycard', 'illzoom', 'end'].forEach(id => {
    const e = document.getElementById(id); if (!e) return;
    try { new MutationObserver(sbSync).observe(e, { attributes: true, attributeFilter: ['class'] }); } catch (err) {}
  });
}
function renderStatus() {
  const sb = $('#statusbar'); if (!sb || !G) return;
  sbSync();
  const batt = clamp(92 - G.day * 9 - Math.floor((G.clock % 1440) / 1440 * 40), 6, 100);
  sb.innerHTML = '<span>' + hhmm(G.clock) + '</span><span class="r">' +
    '<span style="font-size:12px;letter-spacing:.04em">5G</span>' +
    '<svg width="16" height="11" viewBox="0 0 16 11"><rect x="0" y="7" width="2.6" height="4" rx=".6" fill="currentColor"/><rect x="4" y="5" width="2.6" height="6" rx=".6" fill="currentColor"/><rect x="8" y="2.5" width="2.6" height="8.5" rx=".6" fill="currentColor"/><rect x="12" y="0" width="2.6" height="11" rx=".6" fill="currentColor"/></svg>' +
    '<svg width="25" height="12" viewBox="0 0 25 12"><rect x=".5" y=".5" width="21" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".45"/><rect x="2" y="2" width="' + (batt / 100 * 18).toFixed(1) + '" height="8" rx="1.8" fill="currentColor"/><rect x="22.6" y="4" width="1.8" height="4" rx=".9" fill="currentColor" opacity=".5"/></svg>' +
    '</span>';
}

/* ================= view / home ================= */
const view = {
  stack: [], cur: null,
  show(el) {
    const v = $('#view');
    const old = this.cur && this.cur.parentNode === v ? this.cur : null;
    /* 换页时把旧画面留到新页面进场之后再删。否则新页面还在淡入/缩放，
       底下先露出空白底色，看起来像闪了一下。 */
    if (old && el && old !== el) {
      [...v.querySelectorAll('.scene.out,.view-leaving')].forEach(x => { if (x !== old && x !== el) x.remove(); });
      old.classList.add('view-leaving');
      old.style.pointerEvents = 'none';
      v.appendChild(el);
      /* 新页面是普通 App 时自带缩放动画，旧页多留一会儿；场景图 420ms 淡入即可 */
      const hold = el.classList.contains('scene') ? 460 : 340;
      setTimeout(() => { if (this.cur !== old) old.remove(); }, hold);
    } else {
      v.innerHTML = '';
      if (el) v.appendChild(el);
    }
    this.cur = el;
    if (el && el.classList) { el.classList.remove('view-leaving'); el.style.pointerEvents = ''; }
    hudAttach(el);
    renderHud();
    renderStatus();
    renderSaveBanner();
  },
  push(el) { this.stack.push(this.cur); this.show(el); },
  back() { const p = this.stack.pop(); if (p) this.show(p); else goHome(); },
  reset() { this.stack = []; }
};
/* 换页时旧页面还会在 #view 里多留 300 多毫秒才移除（见 view.show）。
   用全局选择器会先命中正在离场的旧页：消息、输入中提示、回复选项就挂到玩家看不见的地方，
   剧情会永远卡在这一步。下面两个函数只在「当前真正可见的那一页」里找。 */
function curFind(sel) { const c = view.cur; return (c && c.isConnected && !c.classList.contains('view-leaving')) ? c.querySelector(sel) : null; }
function liveChat(id) { const c = view.cur; return (c && c.isConnected && c.dataset && c.dataset.chat === id && !c.classList.contains('view-leaving')) ? c : null; }
function scrollChat(id) {
  const el = liveChat(id), scroller = el && $('.app-b', el);
  if (!scroller) return;
  scroller.scrollTop = scroller.scrollHeight;
  const last = $('.msgs', el)?.lastElementChild;
  /* 消息本身放得下时，不让列表末尾的留白把转发标题顶到页头下面。 */
  if (last && last.offsetHeight <= scroller.clientHeight) {
    const reading = scroller.getBoundingClientRect(), message = last.getBoundingClientRect();
    if (message.top < reading.top) {
      const scale = reading.height / scroller.clientHeight;
      scroller.scrollTop -= (reading.top - message.top) / (scale || 1);
    }
  }
}
const APPS = [
  { id: 'wall', name: '树洞', ic: 'ic-wall' },
  { id: 'gua', name: '瓜田', ic: 'ic-gua' },
  { id: 'chat', name: '叮咚', ic: 'ic-chat' },
  { id: 'box', name: '取证夹', ic: 'ic-box' },
  { id: 'book', name: '账本', ic: 'ic-book' },
  { id: 'diary', name: '日记', ic: 'ic-diary' },
  { id: 'set', name: '设置', ic: 'ic-set' }
];
const DAYS = ['9月28日 周一', '10月9日 周五', '10月10日 周六', '10月11日 周日', '10月12日 周一', '10月13日 周二'];
function unreadOf(id) { return G.unread[id] || 0; }
function goHome() {
  if (ui.isBusy()) return;
  view.reset();
  const el = h('<div id="home"></div>');
  const grid = APPS.slice(0, 7);
  const nx = G.free ? nextSched() : null;
  el.innerHTML =
    '<div class="home-top"><div class="date">' + (DAYS[G.day] || DAYS[0]) + '</div><div class="clock">' + hhmm(G.clock) + '</div>' +
    '<div class="wg" id="meters">' + metersHtml() + '</div>' +
    '<div class="todo">' + (G.free ? '<div class="th"><span class="l">今天还能做 ' + G.ap + ' 件事<span class="dots" id="dots">' + dotsHtml() + '</span></span>' +
      (nx ? '<button class="skip" id="skip">跳到 ' + nx.t + ' ›</button>' : '') + '</div>' : '') +
    '<div id="todotext">' + (G.todo || '') + '</div>' +
    (G.free ? '<div class="acts"><button class="btn sm" id="breathe">深呼吸</button><button class="btn sm pri" id="sleep">今天先到这里</button></div>' : '') + '</div></div>' +
    '<div class="apps">' + grid.map(icHtml).join('') + '</div>';
  renderSaveBanner($('.home-top', el));
  view.show(el);
  /* 剧情播放中（busy）不许跳走：跳走会让正在等的场景永远等不到回应，整局卡死 */
  $$('.app-ic', el).forEach(b => b.onclick = () => { if (ui.isBusy()) return; sfx.tap(); openApp(b.dataset.app); });
  const br = $('#breathe', el); if (br) br.onclick = () => { if (ui.isBusy()) return; breathe(); };
  const sl = $('#sleep', el); if (sl) sl.onclick = () => { if (ui.isBusy()) return; sfx.tap(); endFree(); };
  const sk = $('#skip', el); if (sk) sk.onclick = skipToNext;
  G.presentation = { kind: 'home' };
}
function refreshHome() {
  if (!G || G.ended) return;
  G.todo = todoProgress();
  renderHud();
}
function renderHomeState(home) {
  if (!G || G.ended) return;
  G.todo = todoProgress();
  $('.clock', home).textContent = hhmm(G.clock);
  $('#meters', home).innerHTML = metersHtml();
  $('#todotext', home).innerHTML = G.todo;
  const heading = $('.todo .th', home);
  if (heading) {
    $('.l', heading).innerHTML = '今天还能做 ' + G.ap + ' 件事<span class="dots" id="dots">' + dotsHtml() + '</span>';
    const nx = G.free ? nextSched() : null;
    const old = $('#skip', home);
    if (!nx && old) old.remove();
    else if (nx) {
      const button = old || h('<button class="skip" id="skip"></button>');
      button.textContent = '跳到 ' + nx.t + ' ›';
      button.onclick = skipToNext;
      if (!old) heading.appendChild(button);
    }
  }
  $$('.app-ic', home).forEach(button => {
    button.classList.toggle('hint', button.dataset.app === hintApp());
    const n = unreadOf(button.dataset.app), old = $('.badge', button);
    if (!n && old) old.remove();
    else if (n) {
      const badge = old || h('<div class="badge"></div>');
      badge.textContent = n;
      if (!old) button.appendChild(badge);
    }
  });
}
/* 干等没意思：直接跳到今天下一个定时事件 */
function nextSched() {
  const due = G.sched.filter(s => !s.done && s.day === G.day).sort((a, b) => t2m(a.t) - t2m(b.t));
  return due[0] || null;
}
/* ---------- 撑不住了：紧急自救（借鉴参考作的「紧急自救面板」） ---------- */
function maybeRescue() {
  if (!G || G.ended || !G.free || ui.isBusy()) return;
  const need = G.flags.rescueUsed ? 15 : 25;
  if (G.mental >= need) return;
  G.flags.rescueUsed = (G.flags.rescueUsed || 0) + 1;
  showRescue();
}
async function showRescue() {
  try {
    const gen = currentGen();
    const i = await ui.choice({ title: '撑不住了', desc: '心理只剩 <b>' + G.mental + '</b>。<br>现在最该做的不是刷评论。', opts: [
      { t: '打给妈妈', d: '只此一次 · 心理回到 42', disabled: !!G.flags.rMom },
      { t: '找林晓雯', d: '只此一次 · 心理回到 36', disabled: !!G.flags.rXw },
      { t: '把手机静音，深呼吸', d: '心理回到 28 · 但你会漏掉今晚的动态（热度 +4）' }] });
    ck(gen);
    let toastMsg = '';
    if (i === 0) { G.flags.rMom = true; G.mental = 42; addDiary('你打通了妈妈的电话。听到她声音的那一刻，你哭了出来。她一直没挂。'); toastMsg = '📞 妈妈的声音让你撑住了'; }
    else if (i === 1) { G.flags.rXw = true; G.mental = 36; addDiary('晓雯连夜陪着你，听你说完了一切，没有打断你。'); toastMsg = '💬 朋友的陪伴让你缓了过来'; }
    else if (i === 2) { G.mental = 28; chg({ heat: 4 }); addDiary('你把手机调成静音，做了几个深呼吸。耳朵里终于清净了。'); toastMsg = '🧘 安静了一会儿'; }
    else return;
    sfx.good(); renderHud(true); setTodo(todoProgress());
    if (safeSave({ forceToast: true })) ui.toast(toastMsg);
    else await showSaveFailRecovery();
  } catch (e) { if (e !== STALE) console.error(e); }
}
/* ---------- 幻听：心理很低时，骂人的话会自己浮到屏幕上 ---------- */
const HAL_WORDS = ['装什么清白', '解释就是掩饰', '越洗越脏', '别装了', '心虚了吧', '把你爆出来', '转学吧你', '真恶心', '假惺惺', '还敢狡辩', '人人喊打', '社死了吧', '没脸没皮', '删评论也没用', '卖惨', '这就是下场', '谁信你啊', '装什么无辜', '赶紧道歉', '人品有问题', '离你远点', '别出来丢人', '戏真多', '博眼球', '活该', '报应来了', '看面相就不是好人', '活成笑话', '真会演'];
function showHal() {
  const gen = currentGen();
  if (!isGen(gen)) return;
  const box = $('#hal'); if (!box) return;
  const n = 2 + Math.floor(Math.random() * 2); let html = '';
  for (let k = 0; k < n; k++) {
    const w = HAL_WORDS[Math.floor(Math.random() * HAL_WORDS.length)];
    html += '<div class="hal-word" style="left:' + (4 + Math.random() * 52) + '%;top:' + (6 + Math.random() * 44) + '%;font-size:' + (22 + Math.random() * 20) + 'px;transform:rotate(' + (Math.random() * 40 - 20) + 'deg);animation-delay:' + (k * 0.9) + 's">' + w + '</div>';
  }
  box.innerHTML = html; box.classList.add('on');
  sfx.bad();
  regTimer(() => { if (!isGen(gen)) return; box.classList.remove('on'); box.innerHTML = ''; }, 6400, gen);
}
/* ---------- 高压演出：红屏 → 黑底评论潮水。点一下可跳过 ---------- */
const PRESSURE_WORDS = ['出来回应', '别装死', '助学金到底给谁了', '骗子', '把她信息扒出来', '怎么不说话了', '解释啊', '你妈知道吗', '截图了', '退学吧', '还我助学金', '恶心', '大家别被她骗了', '她怎么还有脸活着', '人肉她', '道歉', '删帖有用吗', '舆论不会忘的', '你活该', '装什么无辜', '一家骗子', '滚出学校', '所有人都在看你', '别想逃'];
function pressureScene(level) {
  const gen = currentGen();
  if (!isGen(gen) || !G || G.ended) return Promise.resolve();
  level = level || 1;
  const p = $('#pressure');
  if (!p) return Promise.resolve();
  if (p.classList.contains('on')) return Promise.resolve();
  closeIllZoom();
  busy(1);
  let phaseRes = null, skipped = false, redSkipped = false, finished = false;
  const off = () => { p.onclick = null; };
  const finish = () => {
    if (finished) return;
    skipped = true; finished = true;
    if (phaseRes) phaseRes();
  };
  p.onclick = () => {
    if (!isGen(gen)) return;
    /* 红屏阶段轻点进入黑底评论；黑屏阶段再点才离开，避免误触错过演出 */
    if (p.classList.contains('black')) { skipped = true; if (phaseRes) phaseRes(); }
    else { redSkipped = true; if (phaseRes) phaseRes(); }
  };
  claim('pressure', finish, off);
  const phase = (ms) => Promise.race([wait(ms, gen), new Promise(res => { phaseRes = res; })]).then(() => { phaseRes = null; });
  return (async () => {
    try {
      p.className = 'on red';
      p.innerHTML = '<div class="ps-vig"></div><div class="ps-count">新消息 99+</div>' +
        '<div class="ps-core">你为什么还不回应</div><div class="ps-sub">所有人都在等你说话。可没几个人真想听你说。</div>' +
        '<div class="ps-words">' + PRESSURE_WORDS.slice(0, 7).map((w, i) => '<i style="--i:' + i + ';--x:' + (4 + i * 13) + '%;--y:' + (56 + (i % 3) * 9) + '%;--r:' + ((i - 3) * 4) + 'deg">' + w + '</i>').join('') + '</div>' +
        '<div class="ps-skip">轻点屏幕，继续下沉</div>';
      const beats = level >= 2 ? 5 : 3;
      for (let i = 0; i < beats && !redSkipped && !skipped; i++) { sfx.heart(); await phase(820); ck(gen); }
      if (skipped) return;
      ck(gen);
      p.className = 'on black';
      const words = PRESSURE_WORDS.concat(POOLS[Math.min(G.day || 1, 5)].bad).slice();
      let html = '<div class="crowd">';
      for (let i = 0; i < 34; i++) {
        const w = words[Math.floor(Math.random() * words.length)];
        html += '<span style="left:' + (Math.random() * 78) + '%;top:' + (Math.random() * 108 - 4) + '%;--d:' + (5 + Math.random() * 7).toFixed(1) + 's;--delay:' + (-Math.random() * 9).toFixed(1) + 's;--fs:' + (12 + Math.random() * 13).toFixed(0) + 'px;--op:' + (.52 + Math.random() * .4).toFixed(2) + '">' + w + '</span>';
      }
      html += '</div><div class="black-line">你说过的每句话，都会变成下一条评论。</div><div class="ps-skip">轻点屏幕离开</div>';
      p.innerHTML = html;
      await phase(level >= 2 ? 6200 : 4600);
      ck(gen);
    } catch (e) { if (e !== STALE) console.error(e); }
    finally {
      release('pressure', finish);
      off();
      if (isGen(gen)) {
        p.className = ''; p.innerHTML = '';
        busy(-1);
      }
    }
  })();
}
/* ---------- 辱骂反噬：玩家自己开骂，累计两次直接黑化 ---------- */
function registerInsult(where) {
  if (!G || G.ended) return;
  G.insults = (G.insults || 0) + 1;
  ui.toast('⚠️ 你也在用网暴的方式还手。这样只会没完没了。');
  addDiary('你在' + (where || '评论区') + '骂了回去。骂完也没觉得好受。');
  if (_alive) safeSave();
  if (G.insults >= 2) { addDiary('你骂完最后一句，突然觉得，自己跟那些人也没什么区别了。'); endGame('E4'); }
}
async function skipToNext() {
  if (ui.isBusy()) return;
  try {
    const gen = currentGen();
    const s = nextSched(); if (!s) { ui.toast('今天没有别的事了'); return; }
    const target = t2m(s.t);
    /* 跳过去会让没存证的帖子被删：先提醒，别让人误删证据 */
    const risk = livePosts().filter(p => p.ev && !G.ev[p.ev] && p.delAt && p.delDay === G.day && t2m(p.delAt) <= target);
    if (risk.length) {
      const i = await ui.choice({ title: '跳到 ' + s.t + '？', desc: '「' + EVD[risk[0].ev].name + '」会在 ' + risk[0].delAt + ' 被删，<br>你还没存证。跳过去就来不及了。', opts: [{ t: '先不跳' }, { t: '还是跳' }] });
      ck(gen);
      if (i !== 1) return;
    }
    sfx.tap();
    G.clock = Math.max(G.clock, target - 1);
    const c = $('#home .clock'); if (c) c.textContent = hhmm(G.clock);
    const sb = $('#statusbar span'); if (sb) sb.textContent = hhmm(G.clock);
    safeSave();
  } catch (e) { if (e !== STALE) console.error(e); }
}
function icHtml(a) {
  const u = unreadOf(a.id);
  const locked = (a.id === 'box' && !F('boxOpen')) || (a.id === 'book' && !F('bookOpen'));
  return '<button class="app-ic' + (locked ? ' locked' : '') + (hintApp() === a.id ? ' hint' : '') + '" data-app="' + a.id + '"><div class="ico ' + a.ic + '"></div>' +
    '<div class="nm">' + a.name + '</div>' + (u ? '<div class="badge">' + u + '</div>' : '') + '</button>';
}
/* 下一步该点哪里：有没存的证据就指向它所在的 App */
function hintApp() {
  if (!G || !G.free) return '';
  const ps = livePosts().filter(p => p.ev && !G.ev[p.ev]);
  if (ps.length) { ps.sort((a, b) => (a.delAt ? 0 : 1) - (b.delAt ? 0 : 1)); return ps[0].app; }
  for (const id of Object.keys(G.dms)) { if (G.dms[id].msgs.some(m => m.ev && !G.ev[m.ev])) return 'chat'; }
  if (F('certOpen') && !G.ev.E_cert) return 'book';
  if (G.ap > 0) {
    if (G.ev.E_doxx && !G.ev.E_police) return 'box';
    if (F('bookOpen') && chain('C1') < 100 && ['E_ledger', 'E_grant', 'E_parttime', 'E_bank'].some(id => !G.ev[id])) return 'book';
  }
  return '';
}
function objectiveText() {
  if (!G.free) return G.obj || '';
  const posts = livePosts().filter(p => p.ev && !G.ev[p.ev]);
  posts.sort((a, b) => (a.delAt ? 0 : 1) - (b.delAt ? 0 : 1));
  if (posts.length) {
    const p = posts[0], deadline = p.delAt && p.delDay === G.day ? '<b>' + p.delAt + '</b> 前' : '';
    return deadline + '存证「' + EVD[p.ev].name + '」。';
  }
  const message = Object.values(G.dms).flatMap(d => d.msgs).find(m => m.ev && !G.ev[m.ev]);
  if (message) return '存证「' + EVD[message.ev].name + '」。';
  if (G.ev.E_doxx && !G.ev.E_police && G.ap > 0) return '取证夹：报警。';
  if (F('certOpen') && !G.ev.E_cert) return '账本：困难家庭认定书。';
  if (F('bookOpen')) {
    const freeDoc = ['E_ledger', 'E_grant'].find(id => !G.ev[id]);
    if (freeDoc) return '账本：' + EVD[freeDoc].name + '。';
    if (G.ap > 0 && chain('C1') < 100 && !G.ev.E_bank) return '账本：银行流水。';
  }
  if (nextSched()) return '今天还有消息。';
  return G.ap > 0 ? '暂无待办。' : '今天的行动用完了。';
}
function todoProgress() {
  return objectiveText();
}
function setTodo(t) { G.todo = t; renderHud(); }
function setObj(t) { G.obj = t; setTodo(todoProgress()); }
async function breathe() {
  if (ui.isBusy()) return;
  if (F('breath' + G.day)) { ui.toast('今天已经做过了'); return; }
  if (G.ap < 1) { ui.toast('今天没时间了'); return; }
  try {
    const gen = currentGen();
    ck(gen);
    G.ap -= 1; set('breath' + G.day, true);
    await breatheScene();
    ck(gen);
    chg({ mental: 12 });
    addDiary('你停下来做了五分钟深呼吸。肩膀终于放下来了。');
    setTodo(todoProgress());
    if (safeSave({ forceToast: true })) ui.toast('心理 +12');
  } catch (e) { if (e !== STALE) console.error(e); }
}
/* 深呼吸：整屏插画 + 跟着圆球吸气/屏住/呼气，三轮。轻点屏幕可提前结束 */
async function breatheScene() {
  const gen = currentGen();
  ck(gen); busy(1);
  const r = $('#rec'); r.className = 'on breathe';
  r.innerHTML = '<div class="rt">深呼吸</div><div class="br">' +
    '<div class="orb"></div><div class="ph" id="brph">吸气</div>' +
    '<div class="rs">跟着圆球：吸气四秒，屏住四秒，呼气六秒。<br>肩膀放下来。</div>' +
    '<div class="bar"><i id="brbar"></i></div><div class="skip2">轻点屏幕可提前结束</div></div>';
  const ph = $('#brph', r), bar = $('#brbar', r);
  const SECS = [['吸气', 4000], ['屏住', 4000], ['呼气', 6000]];
  const ROUNDS = 3, TOTAL = ROUNDS * SECS.reduce((a, s) => a + s[1], 0);
  let done = 0, quit = false;
  const onTap = () => { if (!isGen(gen)) return; quit = true; };
  r.addEventListener('click', onTap);
  try {
    for (let i = 0; i < ROUNDS && !quit; i++) {
      for (const [label, ms] of SECS) {
        if (quit) break;
        ph.textContent = label;
        const step = 50, n = Math.round(ms / step);
        for (let k = 1; k <= n && !quit; k++) {
          while (document.hidden && !quit) await wait(120, gen);
          if (quit) break;
          done += step; bar.style.width = (done / TOTAL * 100).toFixed(1) + '%';
          await wait(step, gen);
          ck(gen);
        }
      }
    }
  } finally {
    /* 存档失效时 wait() 会抛 STALE：这里必须清干净，否则 busyN 卡住、后续剧情点不动 */
    r.removeEventListener('click', onTap);
    if (isGen(gen)) { r.className = ''; r.innerHTML = ''; busy(-1); }
  }
}
function refreshBadges() {
  $$('.app-ic').forEach(b => {
    const u = unreadOf(b.dataset.app); const old = $('.badge', b);
    if (old) old.remove();
    if (u) b.insertAdjacentHTML('beforeend', '<div class="badge">' + u + '</div>');
  });
}

/* ================= busy / tick ================= */
let busyN = 0;
function busy(d) { busyN = Math.max(0, busyN + d); }
/* 时钟流速：每 CLOCK_EVERY * TICK_MS 毫秒走 1 游戏分钟。
   原来 1 分钟/秒太快（分钟数字每秒跳），现在 3 秒一格。 */
const TICK_MS = 1000, CLOCK_EVERY = 3;
const portraitBlock = matchMedia('(pointer:coarse) and (orientation:landscape) and (max-height:480px)');
function experiencePaused() { return document.hidden || portraitBlock.matches; }
const tick = {
  on: false, iv: null, nextCmt: 6, n: 0,
  /* 每 TICK_MS 走一步；时钟每 CLOCK_EVERY 步才 +1 分钟，其余步只跑副作用 */
  start() {
    if (this.on) return;
    this.on = true; this.n = 0; this.nextCmt = 6; this.halT = 0; this.drain = 0; this.pressureT = 0;
    this.iv = regInterval(() => this.step(), TICK_MS, currentGen());
  },
  stop() {
    this.on = false;
    if (this.iv !== null) { clearInterval(this.iv); _intervals.delete(this.iv); this.iv = null; }
  },
  async step() {
    const gen = currentGen();
    if (!isGen(gen) || !G || !this.on || busyN > 0 || G.ended || experiencePaused() || $('#illzoom')?.classList.contains('on')) return;
    try {
      this.n++;
      const adv = this.n % CLOCK_EVERY === 0;
      if (!adv) return;              // 时钟没走，这一步什么都不做
      G.clock += 1;
      if ($('#home .clock')) $('#home .clock').textContent = hhmm(G.clock);
      if ($('#statusbar span')) $('#statusbar span').textContent = hhmm(G.clock);
      if (G.free && G.clock >= t2m('23:30')) { endFree(); return; }
      // 定时事件
      const due = G.sched.filter(s => !s.done && (s.day < G.day || (s.day === G.day && G.clock >= t2m(s.t))));
      if (due.length) {
        busy(1);
        try {
          for (const s of due) {
            await runSched(s);
            ck(gen);
          }
          if (!G.ended) safeSave();
        } finally {
          if (isGen(gen)) { busy(-1); ui.hideStory(); refreshHome(); }
        }
        if (isGen(gen) && G.free && G.clock >= t2m('23:30')) endFree();
        return;
      }
      // 评论流
      this.nextCmt -= 1;
      if (this.nextCmt <= 0) { this.nextCmt = 4 + Math.floor(Math.random() * 4); liveComment(); }
      hotDrift();
      // 慢性崩溃：心理见底时会一点点往下掉，逼你赶紧自救
      if (G.free && G.mental < 12) { this.drain = (this.drain || 0) + 1; if (this.drain % 3 === 0) { chg({ mental: -1 }); addDiary('你好像连刷手机的力气都没有了。'); safeSave(); } }
      // 幻听：心理低时先出现零散骂声；更低时进入完整的红屏/黑屏高压段
      if (G.free && G.mental <= 30 && !this.pressureT) {
        this.halT = (this.halT || 0) + 1;
        if (G.mental <= 16 && this.halT >= 30) {
          this.pressureT = 1;
          pressureScene(1).then(() => { if (isGen(gen) && this.on) { this.halT = 0; this.pressureT = 0; } });
        } else if (this.halT >= 20) { this.halT = 0; showHal(); }
      }
      maybeRescue();
    } catch (e) { if (e !== STALE) console.error(e); }
  }
};
/* 定时事件：只登记 key，函数放在 SCHED 里，存档后才能原样接回 */
const SCHED = {};
function sched(t, key, day) { G.sched.push({ day: day || G.day, t, key, done: false }); }
function advanceClock(time) {
  const target = typeof time === 'number' ? time : t2m(time);
  storyEffect('clock', target, () => { G.clock = Math.max(G.clock, target); });
  renderHud();
  renderStatus();
}
async function runSched(s) {
  const gen = currentGen();
  ck(gen);
  const f = SCHED[s.key];
  if (f) {
    s.running = true;
    advanceClock(s.t);
    safeSave();
    await f();
    ck(gen);
    s.done = true;
    s.running = false;
    refreshHome();
    if (G && !G.ended) safeSave();
  }
}
async function resumeScheduled() {
  const gen = currentGen();
  const pending = G.sched.filter(s => !s.done && s.running);
  if (!pending.length) return;
  busy(1);
  try {
    for (const event of pending) { await runSched(event); ck(gen); }
  } finally {
    if (isGen(gen)) { busy(-1); ui.hideStory(); goHome(); }
  }
}

/* ================= 配音 ================= */
/* build.sh 会把 src/media/voice 里的片段内联成 VOICE = { '说话人|台词原文': 'data:audio/mpeg;base64,…' }。
   查不到就静默，所以没有配音资源的台词不会报错，也不会打断剧情。 */
const VOICE_OF = { '妈妈': 'mom', '周老师': 'fd', '辅导员 周老师': 'fd', '民警': 'police', '阿树': 'tree', '树洞运营 · 阿树': 'tree', '林晓雯': 'xw', '匿名同学': 'anon', '陌生人': 'str', '学工办主任': 'dean', '校法律援助中心': 'aid' };
let voiceEl = null;
let _voiceHidPaused = false;
function speak(spk, text, opts) {
  if (!meta.sound || typeof VOICE === 'undefined' || !VOICE || !text) return;
  if (G && G.shield && opts && opts.bad) return;
  const src = VOICE[(VOICE_OF[spk] || spk) + '|' + text];
  if (!src) return;
  try {
    if (!voiceEl) { voiceEl = new Audio(); voiceEl.preload = 'auto'; voiceEl.volume = 1; }
    _voiceHidPaused = false;
    voiceEl.pause(); voiceEl.src = src; voiceEl.currentTime = 0;
    const p = voiceEl.play(); if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}
function hush() { _voiceHidPaused = false; try { if (voiceEl) voiceEl.pause(); } catch (e) {} }
/* 聊天消息是自动往下走的。不等这一条播完，下一条就会把 src 换掉，前一条只剩开头几个字，
   所以自动推进的地方用 speakHold：等这条播完（或到上限）再走下一步。 */
async function speakHold(spk, text, maxMs, opts) {
  const gen = currentGen();
  if (!meta.sound || typeof VOICE === 'undefined' || !VOICE || !text) return;
  if (G && G.shield && opts && opts.bad) return;
  if (!VOICE[(VOICE_OF[spk] || spk) + '|' + text]) return;
  speak(spk, text, opts);
  const el = voiceEl; if (!el || el.error) return;
  const cap = maxMs || 6000;
  let errored = !!el.error;
  const onErr = () => { errored = true; };
  el.addEventListener('error', onErr, { once: true });
  try {
    await wait(140, gen);
    ck(gen);
    let elapsed = 0;
    while (!errored && !el.error && !el.ended && (experiencePaused() || !el.paused) && elapsed < cap) {
      await wait(80, gen);
      ck(gen);
      if (!experiencePaused()) elapsed += 80;
    }
  } finally {
    el.removeEventListener('error', onErr);
  }
}

/* 页面隐藏和手机横屏遮挡统一暂停；window.blur 不冻结流程。 */
function syncPausedMedia() {
  const paused = experiencePaused();
  document.documentElement.classList.toggle('experience-paused', paused);
  if (paused) {
    if (voiceEl && !voiceEl.paused && !voiceEl.ended) {
      _voiceHidPaused = true;
      try { voiceEl.pause(); } catch (e) {}
    }
    $$('video').forEach(v => {
      if (!v.paused && !v.ended) {
        v.dataset.hidPaused = '1';
        try { v.pause(); } catch (e) {}
      }
    });
  } else {
    if (_voiceHidPaused && voiceEl && meta.sound && _alive && !voiceEl.ended) {
      _voiceHidPaused = false;
      try { const p = voiceEl.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
    $$('video[data-hid-paused="1"]').forEach(v => {
      delete v.dataset.hidPaused;
      try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    });
  }
}
document.addEventListener('visibilitychange', syncPausedMedia);
portraitBlock.addEventListener('change', syncPausedMedia);

/* ================= ui primitives ================= */
/* 同一层同时只能有一个等待者。新的来了就把旧的放走——旧链继续走下一步再自行收尾，绝不挂死。 */
const slots = {};
function claim(name, res, off, owner) {
  const cur = slots[name];
  if (cur) { try { cur.off(); } catch (e) {} try { cur.res(); } catch (e) {} }
  slots[name] = { res, off, owner };
}
function release(name, res) { if (slots[name] && (slots[name].res === res || slots[name].owner === res)) slots[name] = null; }
function clearSlots() { Object.keys(slots).forEach(k => { const c = slots[k]; slots[k] = null; if (c) { try { c.off(); } catch (e) {} try { c.res(); } catch (e) {} } }); }
const ui = {
  isBusy() { return busyN > 0; },
  toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('show'), ms || 1900);
  },
  flash() { const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); },
  async say(who, text, o = {}) {
    const gen = currentGen();
    ck(gen); closeIllZoom(); busy(1);
    const s = $('#story'), d = $('#dim'), whoEl = $('.who', s), line = $('.line', s), next = $('.next', s), loc = $('.loc', s);
    whoEl.textContent = who || ''; whoEl.className = 'who ' + (o.cls || '');
    loc.style.visibility = G.loc ? 'visible' : 'hidden'; loc.textContent = G.loc || '·';
    $('#dim').className = 'on' + (o.heavy ? ' heavy' : '');
    s.classList.add('on');
    speak(who, text);
    const paras = String(text).split('\n'); const ps = paras.map(() => h('<p></p>'));
    /* 对白框高度固定，文字在固定区域内逐字出现；不再随字数把整段往上顶。 */
    line.innerHTML = '';
    line.scrollTop = 0;
    ps.forEach(p => { p.textContent = ''; line.appendChild(p); });
    line.classList.add('typing');
    const total = paras.reduce((a, p) => a + p.length, 0);
    let unreg = null;
    try {
      await new Promise((res, rej) => {
        let finished = false, settled = false, shown = 0, iv = null;
        const render = () => { let rem = shown; ps.forEach((el, i) => { const t = paras[i]; el.textContent = t.slice(0, Math.max(0, rem)); rem -= t.length; }); };
        let userScrolled = false;
        const onScroll = () => { if (line.scrollTop + line.clientHeight < line.scrollHeight - 24) userScrolled = true; };
        const off = () => {
          s.removeEventListener('click', onTap);
          d.removeEventListener('click', onTap);
          line.removeEventListener('scroll', onScroll);
          if (iv !== null) { clearInterval(iv); _intervals.delete(iv); iv = null; }
          line.classList.remove('typing');
        };
        const onTap = () => {
          if (!isGen(gen) || settled) return;
          sfx.tick();
          if (!finished) {
            if (iv !== null) { clearInterval(iv); _intervals.delete(iv); iv = null; }
            shown = total; render(); finished = true; next.classList.remove('hidden');
          } else {
            settled = true;
            hush(); off(); release('story', res); next.classList.add('hidden'); res();
          }
        };
        unreg = regCancel(() => {
          if (settled) return;
          settled = true;
          off(); release('story', res); rej(STALE);
        });
        claim('story', () => { if (!settled) { settled = true; res(); } }, off, res);
        next.classList.add('hidden');
        s.addEventListener('click', onTap); d.addEventListener('click', onTap); line.addEventListener('scroll', onScroll);
        iv = regInterval(() => {
          if (finished || settled) return;
          shown = Math.min(total, shown + 1); render();
          if (!userScrolled) line.scrollTop = line.scrollHeight;
          if (shown >= total) {
            clearInterval(iv); _intervals.delete(iv); iv = null;
            finished = true; next.classList.remove('hidden');
          }
        }, 24, gen);
        if (total === 0) { finished = true; next.classList.remove('hidden'); }
      });
      ck(gen);
    } finally {
      if (unreg) unreg();
      if (isGen(gen)) busy(-1);
    }
  },
  /* keepLoc：弹窗临时收起对白面板时保留地点，弹窗关掉后下一句台词还能显示地点 */
  hideStory(keepLoc) { $('#story').classList.remove('on'); $('#dim').className = ''; if (!keepLoc && G) G.loc = null; },
  async choice(o) {
    const gen = currentGen();
    ck(gen); closeIllZoom(); busy(1);
    /* 弹窗打开时收起对白面板：否则居中弹窗底下会露出上一句台词 */
    this.hideStory(true);
    const m = $('#modal'); m.className = 'on' + (o.center ? ' center' : '');
    const sheet = h('<div class="sheet">' + (o.title ? '<h2>' + o.title + '</h2>' : '') + (o.desc ? '<div class="desc">' + o.desc + '</div>' : '') +
      (o.secs ? '<div class="timer"><i style="animation-duration:' + o.secs + 's"></i></div>' : '') + '<div class="opts"></div></div>');
    const box = $('.opts', sheet);
    let unreg = null;
    try {
      const idx = await new Promise((res, rej) => {
        let done = false, tm = null;
        const fin = (i) => {
          if (done) return;
          done = true;
          if (tm !== null) { clearRegTimer(tm); tm = null; }
          res(i);
        };
        unreg = regCancel(() => {
          if (done) return;
          done = true;
          if (tm !== null) { clearRegTimer(tm); tm = null; }
          rej(STALE);
        });
        o.opts.forEach((op, i) => {
          const b = h('<button class="opt"><span>' + op.t + '</span>' + (op.d ? '<span class="o-d">' + op.d + '</span>' : '') + (op.hint ? '<span class="o-h">' + op.hint + '</span>' : '') + '</button>');
          if (op.disabled) b.disabled = true;
          b.onclick = () => { if (done || !isGen(gen)) return; sfx.tap(); fin(i); };
          box.appendChild(b);
        });
        if (o.secs) tm = regTimer(() => fin(-1), o.secs * 1000, gen);
        m.innerHTML = ''; m.appendChild(sheet);
      });
      ck(gen);
      return idx;
    } finally {
      if (unreg) unreg();
      if (isGen(gen)) { m.className = ''; m.innerHTML = ''; busy(-1); }
    }
  },
  async notify(o) {
    const gen = currentGen();
    ck(gen); closeIllZoom();
    const n = $('#notif'); const app = o.app || 'chat';
    n.innerHTML = '<div class="ntf"><div class="ico ' + (ICONS_CLASS[app] || ICONS_CLASS.sys) + '">' + (ICONS[app] || ICONS.sys) + '</div><div class="b"><div class="t">' + o.title + '<span>现在</span></div><div class="p">' + o.body + '</div></div></div>';
    n.classList.add('on'); sfx.notif();
    let unreg = null;
    try {
      const tap = await new Promise((res, rej) => {
        let done = false, tm = null;
        const fin = (t) => {
          if (done) return;
          done = true;
          if (tm !== null) { clearRegTimer(tm); tm = null; }
          n.classList.remove('on'); n.onclick = null;
          res(t);
        };
        unreg = regCancel(() => {
          if (done) return;
          done = true;
          if (tm !== null) { clearRegTimer(tm); tm = null; }
          n.classList.remove('on'); n.onclick = null;
          rej(STALE);
        });
        n.onclick = () => { if (done || !isGen(gen)) return; sfx.tap(); fin(true); };
        tm = regTimer(() => fin(false), o.auto || 4200, gen);
      });
      ck(gen);
      if (tap) {
        const post = o.postId && getPost(o.postId);
        if (post) { openApp(post.app); openPost(post.id, false); }
        else if (o.chatId && CONTACTS[o.chatId]) openChat(o.chatId);
      }
      return tap;
    } finally {
      if (unreg) unreg();
    }
  },
  async judge(o) {
    const gen = currentGen();
    ck(gen); closeIllZoom(); busy(1);
    this.hideStory(true);
    const m = $('#modal'); m.className = 'on center';
    const j = h('<div class="judge"><div class="jt">' + (o.tag || '判定') + '</div><h2>' + o.title + '</h2><div class="jlist"></div>' +
      (o.res ? '<div class="res">' + o.res + '</div>' : '') + '<div class="foot"><button class="btn pri">' + (o.btn || '继续') + '</button></div></div>');
    const list = $('.jlist', j); const mk = { ok: '✓', no: '✕', warn: '!' };
    const btn = $('.foot .btn', j); const t0 = Date.now();
    m.innerHTML = ''; m.appendChild(j);
    let done = false, res = null, rej = null, unreg = null;
    /* 只挡 0.9 秒防止连点误触；不依赖定时器，按钮任何时候都点得动 */
    const fin = () => { if (done || !isGen(gen) || Date.now() - t0 < 900) return; done = true; sfx.tap(); if (res) res(); };
    btn.onclick = fin;
    unreg = regCancel(() => { if (done) return; done = true; btn.onclick = null; if (rej) rej(STALE); });
    try {
      for (const it of (o.items || [])) {
        try { list.appendChild(h('<div class="ji"><div class="mk ' + it.st + '">' + mk[it.st] + '</div><div class="jb">' + it.t + (it.d ? '<small>' + it.d + '</small>' : '') + '</div></div>')); sfx.tick(); } catch (e) {}
        await wait(380, gen);
        ck(gen);
      }
      await new Promise((r, rj) => { res = r; rej = rj; if (done) r(); });
      ck(gen);
    } finally {
      if (unreg) unreg();
      btn.onclick = null;
      if (isGen(gen)) { m.className = ''; m.innerHTML = ''; busy(-1); }
    }
  },
  async dayCard(o) {
    const gen = currentGen();
    ck(gen);
    await artReady('#daycard[data-day="' + (G.day || 1) + '"]');
    ck(gen); closeIllZoom(); busy(1); this.hideStory(true);
    const d = $('#daycard');
    const n = G.day || 1;
    d.dataset.day = n;
    d.dataset.sb = '#fff';
    d.innerHTML = '<div class="dc-top"><div class="d">' + o.d + '</div><h2>' + o.title + '</h2></div><p>' + o.sub + '</p>';
    d.classList.add('on'); sfx.page();
    let unreg = null;
    try {
      await wait(1600, gen);
      ck(gen);
      await new Promise((res, rej) => {
        const t0 = Date.now();
        let done = false, tm = null, tm2 = null;
        const off = () => {
          d.removeEventListener('click', go);
          if (tm !== null) { clearRegTimer(tm); tm = null; }
          if (tm2 !== null) { clearRegTimer(tm2); tm2 = null; }
        };
        const finish = () => {
          if (done) return;
          done = true;
          d.removeEventListener('click', go);
          if (tm !== null) { clearRegTimer(tm); tm = null; }
          /* 先把过场淡出并清掉，再放行下一段剧情，避免标题和对白叠在同一屏 */
          d.classList.add('leaving');
          tm2 = regTimer(() => {
            tm2 = null;
            if (!isGen(gen)) return;
            d.classList.remove('on', 'leaving');
            release('daycard', res);
            res();
          }, 300, gen);
        };
        const go = () => { if (isGen(gen) && Date.now() - t0 >= 900) finish(); };
        unreg = regCancel(() => {
          if (done) return;
          done = true;
          off(); release('daycard', res); rej(STALE);
        });
        tm = regTimer(finish, 4200, gen);
        claim('daycard', () => { if (!done) { done = true; res(); } }, off, res);
        d.addEventListener('click', go);
      });
      ck(gen);
    } finally {
      if (unreg) unreg();
      if (isGen(gen)) { d.classList.remove('on', 'leaving'); busy(-1); }
    }
  },
  /* 通话：script 步骤 {s,t} 对方说 / {me,t} 她说 / {pick:[{t,d}]} 选择 */
  async call(o) {
    const gen = currentGen();
    ck(gen); closeIllZoom(); busy(1); this.hideStory();
    const c = $('#call'); let declined = false; const picks = [];
    c.className = 'on ring';
    c.innerHTML = '<div class="av" style="width:96px;height:96px;font-size:34px;background:' + (o.bg || '#bf405c') + '">' + o.av + '</div>' +
      '<div class="who">' + o.who + '</div><div class="st">' + (o.sub || '来电') + '</div><div class="wave">' + '<i></i>'.repeat(14) + '</div>' +
      '<div class="cap"></div><div class="btns"><button class="cb dec">挂断</button><button class="cb acc">接听</button></div>';
    sfx.ring();
    let unreg = null;
    try {
      const acc = await storyStep('call-answer', o.who, () => new Promise((res, rej) => {
        let done = false;
        const ans = (v) => { if (done || !isGen(gen)) return; done = true; res(v); };
        unreg = regCancel(() => { if (done) return; done = true; rej(STALE); });
        $('.acc', c).onclick = () => ans(true);
        $('.dec', c).onclick = () => ans(false);
      }));
      if (unreg) { unreg(); unreg = null; }
      ck(gen);
      c.classList.remove('ring');
      if (!acc) { declined = true; return { declined, picks }; }
      sfx.pickup();
      const cap = $('.cap', c); const btns = $('.btns', c); btns.innerHTML = '<div class="call-hint">轻点屏幕继续</div>';
      const st = $('.st', c); st.textContent = '通话中 ' + hhmm(G.clock);
      let steps = typeof o.script === 'function' ? o.script([]) : o.script.slice(), phase = 0;
      for (let i = 0; i < steps.length; i++) {
        ck(gen);
        const stp = steps[i];
        const tap = () => new Promise((r, rj) => {
          const t0 = Date.now();
          let tapped = false;
          /* 立刻挂监听，只忽略接听那一下的冒泡；不靠定时器，避免被节流后点不动 */
          const off = () => c.removeEventListener('click', go);
          const go = () => {
            if (tapped || !isGen(gen) || Date.now() - t0 < 260) return;
            tapped = true;
            if (unreg) { unreg(); unreg = null; }
            hush(); off(); release('call', r); r();
          };
          unreg = regCancel(() => {
            if (tapped) return;
            tapped = true;
            off(); release('call', r); rj(STALE);
          });
          claim('call', () => { if (!tapped) { tapped = true; r(); } }, off, r);
          c.addEventListener('click', go);
        });
        if (stp.s !== undefined) {
          await storyStep('call-line', [o.who, phase, i, stp.s, stp.t], async () => {
            cap.innerHTML = '<span class="sp">' + esc(stp.s) + '</span>' + esc(stp.t);
            speak(stp.s, stp.t);
            await tap();
          });
          ck(gen);
        } else if (stp.me !== undefined) {
          await storyStep('call-line', [o.who, phase, i, stp.me], async () => {
            cap.innerHTML = '<span class="sp me">你</span>' + esc(stp.me);
            await tap();
          });
          ck(gen);
        } else if (stp.pick) {
          cap.innerHTML = '<span class="sp me">你要说</span>';
          btns.style.visibility = 'hidden'; /* 出选项时别再提示「轻点屏幕继续」，点了没用 */
          const box = h('<div class="opts"></div>');
          const k = await storyStep('call-pick', [o.who, phase, i], () => new Promise((res, rej) => {
            let picked = false;
            unreg = regCancel(() => { if (picked) return; picked = true; box.remove(); rej(STALE); });
            stp.pick.forEach((p, n) => {
              const b = h('<button>' + p.t + '</button>');
              b.onclick = (e) => {
                e.stopPropagation();
                if (picked || !isGen(gen)) return;
                picked = true;
                if (unreg) { unreg(); unreg = null; }
                sfx.tap(); box.remove(); res(n);
              };
              box.appendChild(b);
            });
            c.appendChild(box);
          }));
          ck(gen);
          btns.style.visibility = '';
          picks.push(k);
          if (stp.after) { steps = stp.after(picks).concat(steps.slice(i + 1)); i = -1; phase++; }
        } else if (stp.fn) {
          const key = storyFrame ? storyFrame.key + '/call-effect:' + phase + ':' + i : null;
          if (key) await runStory(key, stp.fn); else await stp.fn();
          ck(gen);
        }
      }
      cap.innerHTML = '<span class="sp">通话结束</span>';
      hush(); sfx.hangup();
      await wait(500, gen);
      ck(gen);
      return { declined, picks };
    } finally {
      if (unreg) unreg();
      if (isGen(gen)) { c.className = ''; c.innerHTML = ''; busy(-1); }
    }
  },
  /* 存证录制：整屏夜间取证画面 + 扫描框和进度条，不再是红色圆环 */
  async record(o) {
    const gen = currentGen();
    const ps = $('#pressure');
    if (ps && ps.classList.contains('on')) { ps.click(); await wait(80, gen); }
    ck(gen); busy(1);
    const r = $('#rec'); const need = o.ms || 2500; let held = 0, down = false, done = false;
    r.className = 'on evidence';
    r.innerHTML = '<div class="ev-shade"></div><div class="ev-top"><span class="ev-rec"><i></i>录屏取证</span><span class="ev-time">00:00</span></div>' +
      '<div class="ev-scanline"></div>' +
      '<div class="ev-bottom"><div class="rt">' + (o.title || '固定页面证据') + '</div>' +
      '<div class="rs">' + (o.hint || '按住按钮录制，松手会暂停；点取消不保存') + '</div>' +
      '<div class="ev-progress"><i></i></div><div class="ev-pct">0%</div>' +
      '<button class="hold">按住录屏</button><button class="cancel">取消</button></div>';
    const bar = $('.ev-progress i', r), pct = $('.ev-pct', r), btn = $('.hold', r), timer = $('.ev-time', r), rt = $('.rt', r), title0 = rt ? rt.textContent : '', rs = $('.rs', r), hint0 = rs ? rs.innerHTML : '';
    let iv = null, unreg = null, cleanup = null;
    const paint = () => { const p = clamp(held / need, 0, 1); bar.style.width = (p * 100).toFixed(1) + '%'; pct.textContent = Math.round(p * 100) + '%'; timer.textContent = '00:' + pad2(Math.floor(held / 1000)); };
    try {
      const ok = await new Promise((res, rej) => {
        const end = () => { if (!down) return; down = false; btn.classList.remove('down'); btn.textContent = '继续按住录屏'; if (rt) rt.textContent = title0; if (rs) rs.innerHTML = hint0; r.classList.remove('recording'); };
        const onVis = () => { if (document.hidden) end(); };
        const onPortrait = () => { if (portraitBlock.matches) end(); };
        cleanup = () => {
          if (iv !== null) { clearInterval(iv); _intervals.delete(iv); iv = null; }
          btn.removeEventListener('pointerdown', start);
          btn.removeEventListener('pointerup', end);
          btn.removeEventListener('pointerleave', end);
          btn.removeEventListener('pointercancel', end);
          window.removeEventListener('blur', end);
          document.removeEventListener('visibilitychange', onVis);
          portraitBlock.removeEventListener('change', onPortrait);
        };
        const start = (e) => {
          e.preventDefault();
          if (done || !isGen(gen) || experiencePaused()) return;
          down = true; btn.classList.add('down'); btn.textContent = '录制中… 松开暂停';
          if (rt) rt.textContent = '正在录制页面证据';
          if (rs) rs.innerHTML = '按住按钮录制，松手会暂停；点取消不保存';
          r.classList.add('recording'); sfx.recStart();
        };
        btn.addEventListener('pointerdown', start);
        btn.addEventListener('pointerup', end);
        btn.addEventListener('pointerleave', end);
        btn.addEventListener('pointercancel', end);
        window.addEventListener('blur', end);
        document.addEventListener('visibilitychange', onVis);
        portraitBlock.addEventListener('change', onPortrait);
        unreg = regCancel(() => { if (done) return; done = true; cleanup(); rej(STALE); });
        $('.cancel', r).onclick = () => { if (done || !isGen(gen)) return; done = true; cleanup(); res(false); };
        iv = regInterval(() => {
          if (down && !document.hidden) {
            held += 50;
            if (Math.floor(held / 250) !== Math.floor((held - 50) / 250)) sfx.recTick();
            paint();
            if (held >= need && !done) { done = true; paint(); cleanup(); res(true); }
          }
        }, 50, gen);
      });
      ck(gen);
      return ok;
    } finally {
      if (cleanup) cleanup();
      if (unreg) unreg();
      if (isGen(gen)) { r.className = ''; r.innerHTML = ''; busy(-1); }
    }
  },
  /* 时间戳 / 公证：同一张取证台，进度条显示处理阶段 */
  async process(title, sub, ms) {
    const gen = currentGen();
    const ps = $('#pressure');
    if (ps && ps.classList.contains('on')) { ps.click(); await wait(60, gen); }
    ck(gen); busy(1);
    const r = $('#rec'); r.className = 'on evidence processing';
    r.innerHTML = '<div class="ev-shade"></div><div class="ev-top"><span class="ev-rec"><i></i>证据保全</span></div>' +
      '<div class="ev-scanline"></div>' +
      '<div class="ev-bottom"><div class="rt">' + title + '</div><div class="rs">' + sub + '</div>' +
      '<div class="ev-progress"><i></i></div><div class="ev-pct">处理中…</div></div>';
    const bar = $('.ev-progress i', r);
    const n = Math.ceil((ms || 1800) / 50);
    try {
      for (let i = 1; i <= n; i++) {
        while (document.hidden) await wait(120, gen);
        bar.style.width = (i / n * 100).toFixed(1) + '%';
        await wait(50, gen);
        ck(gen);
      }
    } finally {
      if (isGen(gen)) { r.className = ''; r.innerHTML = ''; busy(-1); }
    }
  },
  /* 结局页豁免 _alive 检查（endGame 先置 alive = false 再展示结局），仅在之后发生新局/回标题时由 regCancel 中止 */
  async ending(o) {
    const endGen = currentGen();
    busy(1);
    const e = $('#end');
    const coll = Object.keys(ENDINGS).filter(k => meta.endings[k]).map(k => '● ' + ENDINGS[k].name).join('　');
    const days = ckDays();
    sbSync();
    e.innerHTML = '<div class="escroll"><h2>' + o.title + '</h2><div class="eb">' + o.body + '</div>' +
      '<div class="fw"><span>写在最后</span>游戏到这儿就结束了。但这样的事，现实里还在发生。<br>你打出去的每个字，都会落到一个真人身上。<br><br>看到让你生气的消息，先停三秒：<br>这是全部吗？你了解那个人吗？<br><br>如果你正在经历网暴：不是你的错。留好证据，找人帮忙，别一个人扛。</div>' +
      '<div class="stat">证据链 <b>' + chainAll() + '%</b>　存证 <b>' + evCount() + ' / ' + Object.keys(EVD).length + '</b>　心理 <b>' + G.mental + '</b>　路人 <b>' + (G.support > 0 ? '+' : '') + Math.round(G.support) + '</b></div>' +
      (o.hint ? '<div class="eh"><span>你是怎么走到这里的</span>' + o.hint + '</div>' : '') +
      '<div class="coll">' + coll + '</div></div>' +
      '<div class="endfoot">' + (days.length ? '<div class="ck"><span>不用从头打，回到某一天</span><div>' + days.map(d => '<button data-d="' + d + '">第 ' + d + ' 天</button>').join('') + '</div></div>' : '') +
      '<div class="endbtns"><button class="main">再来一次</button><button>回到标题</button></div></div>';
    e.classList.add('on');
    const escroll = $('.escroll', e); if (escroll) escroll.scrollTop = 0;
    e.scrollTop = 0;
    /* 只让当前视野内的段落轻轻浮现；往下滚时再展开后面的，避免整屏一起蹦 */
    if (escroll) {
      const reveals = $$('.eb p,.stat,.eh,.coll', e);
      reveals.forEach((el, i) => { el.classList.add('reveal'); el.style.setProperty('--rd', Math.min(i % 3, 2) * 0.07 + 's'); });
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(entries => {
          entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
        }, { root: escroll, rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
        reveals.forEach(el => io.observe(el));
        escroll._endIO = io;
      } else reveals.forEach(el => el.classList.add('in'));
    }
    sfx.end(o.good);
    return await new Promise(res => {
      let settled = false;
      const [a, b] = $$('.endbtns button', e);
      const cleanup = () => {
        if (escroll && escroll._endIO) { escroll._endIO.disconnect(); escroll._endIO = null; }
        e.classList.remove('on');
        $$('.reveal', e).forEach(x => x.classList.remove('reveal', 'in'));
      };
      const unreg = regCancel(() => {
        if (settled || runGen === endGen) return;
        settled = true;
        cleanup();
        e.innerHTML = '';
        busy(-1);
        res(null);
      });
      const done = (v) => {
        if (settled) return;
        settled = true;
        unreg();
        cleanup();
        busy(-1);
        res(v);
      };
      a.onclick = () => done('again');
      b.onclick = () => done('title');
      $$('.ck button', e).forEach(x => x.onclick = () => done({ day: +x.dataset.d }));
    });
  }
};

for (const kind of ['say', 'choice', 'notify', 'judge', 'dayCard', 'call']) {
  const play = ui[kind];
  ui[kind] = function (...args) {
    const o = args[0];
    const signature = kind === 'say' ? args : [o.who || '', o.tag || '', o.title || '', o.body || '', o.d || '', o.opts?.map(x => x.t) || []];
    return storyStep(kind, signature, () => play.apply(ui, args));
  };
}

/* 叮咚消息推入：分配单调递增消息 ID；开启一键防护时不增加未读红点也不响提示音 */
function dmPush(id, m) {
  if (storyFrame) {
    const key = storyEffect('message', [id, m.storyId || '', m.sys || '', m.t || '', !!m.me, m.ill || '', m.ev || '', m.quot || ''], () => insertMessage(id, m).id);
    return dm(id).msgs.find(message => message.id === key);
  }
  return insertMessage(id, m);
}
function insertMessage(id, m) {
  ck();
  const c = typeof dm === 'function' ? dm(id) : (G.dms[id] || (G.dms[id] = { id, msgs: [] }));
  if (m.id === undefined) m.id = ++G.seq;
  m.tm = m.tm || hhmm(G.clock);
  if (m.k === undefined) m.k = G.day * 100000 + G.clock;
  c.msgs.push(m);
  const shielded = !!(G.shield && m.bad);
  if (!shielded && !(view.cur && view.cur.dataset && view.cur.dataset.chat === id)) {
    G.unread.chat = (G.unread.chat || 0) + 1;
    G.unread['c_' + id] = (G.unread['c_' + id] || 0) + 1;
    refreshBadges();
  }
  const ce = liveChat(id), box = ce && $('.msgs', ce);
  if (box && !shielded && typeof msgHtml === 'function') {
    const ec = $('.empty-chat', box); if (ec) ec.remove();
    box.insertAdjacentHTML('beforeend', msgHtml(m, id));
    scrollChat(id);
  }
  safeSave();
  return m;
}

/* 证据插画点开看大图。320 宽的手机上聊天气泡里的插画只有两百多像素，
   图里的字会缩到 7–9px，读不清；铺满屏幕宽度后回到原始字号。
   视频封面（.vp）有自己的播放/暂停开关，不参与放大。 */
function ensureIllZoomDom(z) {
  if (!$('.iz-close', z)) z.insertAdjacentHTML('afterbegin', '<button type="button" class="iz-close" aria-label="关闭大图">×</button>');
  if (!$('.iz', z)) z.insertAdjacentHTML('beforeend', '<div class="iz"></div>');
  if (!$('.tip', z)) z.insertAdjacentHTML('beforeend', '<div class="tip">点击任意处或按 Esc 关闭</div>');
}
function zoomIll(ill) {
  if (!ill || ill.querySelector('.vp')) return false;
  const z = $('#illzoom'); if (!z) return false;
  ensureIllZoomDom(z);
  const iz = $('.iz', z);
  iz.innerHTML = '';
  iz.appendChild(ill.cloneNode(true));
  z.classList.add('on');
  sbSync();
  return true;
}
function closeIllZoom() {
  const z = $('#illzoom'); if (!z) return;
  const wasOn = z.classList.contains('on');
  z.classList.remove('on');
  const iz = $('.iz', z);
  if (iz) iz.innerHTML = '';
  if (wasOn) sbSync();
}
$('#screen').addEventListener('click', (e) => {
  const z = $('#illzoom');
  if (z && z.classList.contains('on')) { e.stopPropagation(); sfx.tap(); closeIllZoom(); return; }
  const t = e.target && e.target.closest ? e.target.closest('.ill') : null;
  if (!t || !t.closest('.m .bub') || e.target.closest('[data-ev]') || ui.isBusy()) return;
  sfx.tap(); zoomIll(t);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const z = $('#illzoom');
    if (z && z.classList.contains('on')) { e.preventDefault(); sfx.tap(); closeIllZoom(); }
  }
});
window.addEventListener('unhandledrejection', (e) => {
  if (e && e.reason === STALE) e.preventDefault();
});
