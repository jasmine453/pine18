const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const os = require('os');
const mode = process.argv[2] || 'smoke';
/* 每种打法对应一个结局：换打法就能验证六个结局都真的走得到。
   lastChoice：第五天最后的「存证并私信 / 关掉手机」选哪一项
   noPolice：全程不去派出所
   reply：某些回复选项按文字匹配后改选第 i 项 */
const MODES = {
  good:     { expect: 'E6' },
  smoke:    { expect: 'E5' },
  clear:    { expect: 'E1', lastChoice: 1 },
  nopolice: { expect: 'E2', noPolice: true },
  media:    { expect: 'E3', reply: [{ match: '5000', i: 1 }] },
  doxx:     { expect: 'E4', reply: [{ match: '真名', i: 1 }] }
};
const M = MODES[mode] || { expect: '' };
const playsWell = mode !== 'smoke';
const W = +(process.argv[3] || 1280), H = +(process.argv[4] || 900);
const tag = process.argv[5] || mode;
const shots = path.join(os.tmpdir(), 'pine18-shots'); fs.mkdirSync(shots, { recursive: true });
const url = 'file://' + path.resolve(__dirname, '..', 'pine18.html');
/* Chrome 不在默认位置时用 CHROME_PATH 指定 */
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errs = [];
let shotN = 0;
(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--window-size=' + W + ',' + H, '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: W <= 480, hasTouch: W <= 480 });
  page.on('console', m => { if (m.type() === 'error') { errs.push('console: ' + m.text()); console.log('CONSOLE_ERR', m.text()); } });
  /* PINE18_MUTE=1：关掉音效和配音，只验剧情逻辑。开着配音时每句聊天都要等语音播完，
     自动通关会慢很多，容易撞上循环上限。 */
  if (process.env.PINE18_MUTE) await page.evaluateOnNewDocument(() => { try { localStorage.setItem('pine18_meta_v1', JSON.stringify({ endings: {}, sound: false })); } catch (e) {} });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await page.goto(url);
  await sleep(600);
  /* PINE18_VOICE_LOG=<前缀>：把每句实际请求的配音键记到 <前缀>.<打法>.txt，用来核对配音覆盖率 */
  const voiceLog = process.env.PINE18_VOICE_LOG;
  if (voiceLog) {
    await page.evaluate(() => {
      window.__vk = [];
      const rec = (spk, text) => { if (text) window.__vk.push((VOICE_OF[spk] || spk) + '|' + text); };
      /* speak 和 speakHold 都得包：静音时 speakHold 会在调 speak 之前就 return，只包 speak 会漏掉全部聊天配音。
         speakHold 内部还会再调一次 speak，所以同一条会记两遍——对账只看键的集合，重复不影响结论。 */
      const oSpeak = window.speak, oHold = window.speakHold;
      window.speak = function (spk, text) { rec(spk, text); return oSpeak.apply(this, arguments); };
      window.speakHold = function (spk, text) { rec(spk, text); return oHold.apply(this, arguments); };
    });
  }
  const shot = async (name) => { shotN++; await page.screenshot({ path: path.join(shots, tag + '-' + String(shotN).padStart(2, '0') + '-' + name + '.png') }); };
  await shot('title');
  await clickSel('#t-new');
  await sleep(300);
  const state = () => page.evaluate(() => {
    const on = id => { const e = document.getElementById(id); return !!(e && e.classList.contains('on')); };
    const q = s => [...document.querySelectorAll(s)];
    return {
      story: on('story'), modal: on('modal'), call: on('call'), rec: on('rec'), end: on('end'), daycard: on('daycard'), notif: on('notif'),
      free: !!(G && G.free), ended: G && G.ended, day: G && G.day, ap: G && G.ap, mental: G && G.mental, heat: Math.round(G && G.heat), chain: chainAll(),
      ev: G ? Object.keys(G.ev).length : 0, support: G && Math.round(G.support), money: G && G.money,
      judge: !!document.querySelector('#modal .judge'), multi: !!document.querySelector('#modal .cb'), busy: busyN,
      title: (document.querySelector('#modal h2') || {}).textContent || '',
      opts: q('#modal .opt').map(b => b.textContent.replace(/\s+/g, ' ').slice(0, 40)),
      enabledOpts: q('#modal .opt:not([disabled])').map(b => b.textContent.replace(/\s+/g, ' ').slice(0, 40)),
      callOpts: q('#call .opts button').map(b => b.textContent.slice(0, 30)), callRing: document.getElementById('call').classList.contains('ring'),
      replyOpts: q('#view .app:not(.view-leaving) .reply-opts:not([data-pend]) button').map(b => b.textContent.slice(0, 30)),
      endTitle: (document.querySelector('#end h2') || {}).textContent || '',
      home: !!document.querySelector('#home'), sleepBtn: !!document.querySelector('#sleep')
    };
  });
  async function clickSel(sel) { await page.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); }
  async function clickView(sel) {
    await page.evaluate(s => {
      const e = document.querySelector('#view .app:not(.view-leaving) ' + s) ||
        document.querySelector('#view > :not(.view-leaving) ' + s);
      if (e) e.click();
    }, sel);
  }
  const pickIdx = async (sel, i) => { await page.evaluate((s, k) => { const e = document.querySelectorAll(s)[k]; if (e) e.click(); }, sel, i); };
  const policy = (st) => {
    if (st.multi) return 'multi';
    if (st.title.includes('取证')) {
      const e = st.enabledOpts || [];
      if (st.ap >= 1) {
        const recIdx = e.findIndex(t => t.includes('录屏'));
        if (recIdx >= 0) return recIdx;
      }
      const nonCancel = e.findIndex(t => !t.includes('先不存'));
      return nonCancel >= 0 ? nonCancel : 0;
    }
    if (st.title.includes('系统提醒')) return 0;
    if (st.title.includes('最后')) return M.lastChoice || 0;
    return 0;
  };
  /* 这个函数在页面里执行，Node 侧的开关必须当参数传进去 */
  const nextFree = (noPolice) => page.evaluate((noPolice) => {
    if (!G.free || busyN > 0) return null;
    if (G.ap <= 0) return { type: 'sleep' };
    const all = G.posts.wall.concat(G.posts.gua).filter(p => !p.deleted && p.ev && !G.ev[p.ev]);
    all.sort((a, b) => (a.delAt ? 0 : 1) - (b.delAt ? 0 : 1));
    if (all.length) return { type: 'capture', id: all[0].id, app: all[0].app };
    for (const id of Object.keys(G.dms)) { const m = G.dms[id].msgs.find(x => x.ev && !G.ev[x.ev]); if (m) return { type: 'chatEv', id }; }
    const book = [['E_bank', 1], ['E_parttime', 1], ['E_ledger', 0], ['E_grant', 0], ['E_cert', 0]];
    for (const [e, ap] of book) { const have = G.ev[e]; const done = have && (e === 'E_ledger' || e === 'E_grant' || e === 'E_cert' || have.s >= 3); if (!done && G.ap >= ap && (e !== 'E_cert' || F('certOpen'))) return { type: 'book', e }; }
    if (!noPolice && G.ev.E_doxx && !G.ev.E_police && G.ev.E_doxx.s >= 2) return { type: 'police' };
    if (F('canPost') && !F('posted') && Object.keys(G.ev).length >= 3) return { type: 'compose' };
    return { type: 'sleep' };
  }, noPolice);
  const exec = async (a) => {
    const wentHome = await page.evaluate(() => {
      if (!document.querySelector('#view > #home:not(.view-leaving)')) { goHome(); return true; }
      return false;
    });
    await sleep(wentHome ? 380 : 120);
    if (a.type === 'capture') { await clickView('.app-ic[data-app="' + a.app + '"]'); await sleep(380); await page.evaluate(id => openPost(id), a.id); await sleep(380); await clickView('[data-act="cap"]'); }
    else if (a.type === 'chatEv') { await clickView('.app-ic[data-app="chat"]'); await sleep(380); await page.evaluate(id => openChat(id), a.id); await sleep(380); await clickView('.msgs [data-ev]'); }
    else if (a.type === 'book') { await clickView('.app-ic[data-app="book"]'); await sleep(380); await clickView('.app-b [data-ev="' + a.e + '"]'); }
    else if (a.type === 'police') { await clickView('.app-ic[data-app="box"]'); await sleep(380); await clickView('#policeBtn'); }
    else if (a.type === 'compose') { await clickView('.app-ic[data-app="gua"]'); await sleep(380); await clickView('#compose'); }
    else if (a.type === 'sleep') { await clickView('#sleep'); }
  };
  let lastDay = -1, lastLog = '', lastKind = '', freeShots = 0, loops = 0, actualEnding = null;
  const seen = new Set();
  const snap = async (k) => { if (!seen.has(k)) { seen.add(k); await shot(k); } };
  while (loops++ < 40000) {
    const st = await state();
    if (loops % 60 === 0) { const ln = await page.evaluate(() => (document.querySelector('#story .line') || {}).textContent || ''); console.log('   ..', loops, 'day' + st.day, st.story ? 'story' : st.modal ? 'modal' : st.call ? 'call' : st.free ? 'free' : 'idle', ln.slice(0, 20)); }
    if (st.end) { actualEnding = st.ended; await sleep(400); await shot('ending-' + st.endTitle); console.log('ENDING', st.endTitle, JSON.stringify({ id: st.ended, day: st.day, mental: st.mental, chain: st.chain, ev: st.ev, support: st.support, heat: st.heat }));
      console.log('RESULT', mode, 'ending=' + st.ended, 'expect=' + (M.expect || '?'), M.expect ? (st.ended === M.expect ? 'PASS' : 'FAIL') : 'INFO');
      break; }
    if (st.day !== lastDay) { lastDay = st.day; console.log('--- day', st.day); }
    const log = [st.day, st.ap, st.mental, st.heat, st.chain, st.ev, st.support].join('|');
    if (log !== lastLog && loops % 5 === 0) { lastLog = log; console.log('  ', log, st.title || (st.story ? 'story' : st.free ? 'free' : '')); }
    const kind = st.rec ? 'rec' : st.call ? 'call' : st.modal ? 'modal' : st.daycard ? 'daycard' : st.notif ? 'notif' : st.replyOpts.length ? 'reply' : st.story ? 'story' : st.free ? 'free' : 'idle';
    if (kind !== lastKind) { lastKind = kind; if (kind === 'daycard') await snap('daycard' + st.day); if (kind === 'modal' && st.judge) await snap('judge' + st.day); if (kind === 'call') await snap('call' + st.day); if (kind === 'rec') await snap('record'); if (kind === 'modal' && st.multi) await snap('compose'); if (kind === 'free' && freeShots < 14) { freeShots++; await snap('free' + st.day + '-' + freeShots); } }
    if (kind === 'rec') {
      const hasHold = await page.evaluate(() => !!document.querySelector('#rec .hold'));
      if (!hasHold) { await page.evaluate(() => { const r = document.getElementById('rec'); if (r && r.classList.contains('breathe')) r.click(); }); await sleep(200); continue; }
      await page.evaluate(() => { const b = document.querySelector('#rec .hold'); if (b) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); await sleep(2900); await page.evaluate(() => { const b = document.querySelector('#rec .hold'); if (b) b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); }); continue;
    }
    if (kind === 'call') { if (st.callRing) await clickSel('#call .acc'); else if (st.callOpts.length) await pickIdx('#call .opts button', 0); else await clickSel('#call'); continue; }
    if (kind === 'modal') {
      if (!st.judge && !st.multi && !st.opts.length) { emptyModal = (emptyModal || 0) + 1; if (emptyModal === 25) { console.log('EMPTY_MODAL', st.title, 'busy=' + st.busy); await shot('emptymodal'); } } else emptyModal = 0;
      if (st.judge) { await clickSel('#modal .foot .btn'); continue; }
      if (st.multi) { await page.evaluate(() => { const cbs = [...document.querySelectorAll('#modal .cb')]; cbs.slice(0, 3).forEach(c => c.click()); }); await sleep(150); await clickSel('#modal .foot .btn.pri'); continue; }
      const p = policy(st); await pickIdx('#modal .opt:not([disabled])', p === 'multi' ? 0 : p); continue;
    }
    if (kind === 'daycard') { await sleep(1700); await clickSel('#daycard'); continue; }
    if (kind === 'notif') { await clickSel('#notif'); continue; }
    if (kind === 'story') { await clickSel('#story'); await sleep(90); continue; }
    if (kind === 'reply') {
      let i = 0;
      (M.reply || []).forEach(r => { if (st.replyOpts.some(t => t.includes(r.match))) i = r.i; });
      await pickIdx('#view .app:not(.view-leaving) .reply-opts:not([data-pend]) button', i); continue;
    }
    if (kind === 'free' && playsWell) { const a = await nextFree(!!M.noPolice); if (a) { await exec(a); await sleep(200); continue; } }
    if (kind === 'free' && mode !== 'good') { await page.evaluate(() => { if (!document.querySelector('#home')) goHome(); }); await sleep(80); await clickSel('#sleep'); continue; }
    await sleep(120);
    if (loops % 400 === 0) await shot('progress' + loops);
  }
  const timedOut = !actualEnding || loops >= 40000;
  if (timedOut) { console.log('TIMEOUT'); await shot('timeout'); }
  if (voiceLog) { const keys = await page.evaluate(() => window.__vk || []); fs.writeFileSync(voiceLog + '.' + mode + '.txt', keys.join('\n') + '\n'); }
  console.log('ERRORS', errs.length); errs.slice(0, 20).forEach(e => console.log('  ', e));
  const wrongEnding = !!(M.expect && actualEnding !== M.expect);
  const failed = timedOut || wrongEnding || errs.length > 0;
  if (failed) {
    console.log('FAIL_SUMMARY', JSON.stringify({ mode, timedOut, actualEnding, expect: M.expect || null, wrongEnding, errors: errs.length, loops }));
  }
  await Promise.race([browser.close(), sleep(1500)]);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
