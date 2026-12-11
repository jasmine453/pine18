const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const os = require('os');
const W = +(process.argv[2] || 1280), H = +(process.argv[3] || 900);
const tag = process.argv[4] || 'ui';
const shots = path.join(os.tmpdir(), 'pine18-shots'); fs.mkdirSync(shots, { recursive: true });
const url = 'file://' + path.resolve(__dirname, '..', 'pine18.html');
/* Chrome 不在默认位置时用 CHROME_PATH 指定 */
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errs = [];
const results = [];
const check = (name, ok, info) => { results.push((ok ? 'PASS ' : 'FAIL ') + name + (info ? '  ' + JSON.stringify(info) : '')); };

let browser = null;
let exitCode = 0;
(async () => {
  try {
    browser = await puppeteer.launch({
      executablePath: CHROME,
      headless: 'new',
      args: ['--window-size=' + W + ',' + H, '--autoplay-policy=no-user-gesture-required']
    });
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: W <= 480, hasTouch: W <= 480 });
    page.on('console', m => { if (m.type() === 'error') { errs.push('console: ' + m.text()); console.log('CONSOLE_ERR', m.text()); } });
    page.on('pageerror', e => { errs.push('pageerror: ' + e.message); console.log('PAGEERR', e.message); });
    await page.goto(url);
    await sleep(600);
    const shot = async (n) => { await page.screenshot({ path: path.join(shots, tag + '-' + n + '.png') }); };
    const ev = (fn, ...a) => page.evaluate(fn, ...a);
    await ev(() => { meta.sound = false; saveMeta(); });
    await shot('title');

  /* ---------- 1. 标题页：手机上不应留出 HUD 空带 ---------- */
  const titleBox = await ev(() => { const p = document.getElementById('phone').getBoundingClientRect(); return { top: Math.round(p.top), h: Math.round(p.height), vh: innerHeight }; });
  check('title-phone-fills', titleBox.top <= 2 || W > 480, titleBox);
  const titleCopy = await ev(() => ({
    kick: !!document.querySelector('#title .kick'),
    sub: !!document.querySelector('#title .sub'),
    note: (document.querySelector('#title .note') || {}).textContent || ''
  }));
  check('title-removed-pitch-copy', !titleCopy.kick && !titleCopy.sub && !/虚构|十四个月|贫困生/.test(titleCopy.note), titleCopy);

  /* ---------- 1b. 每日过场：每天必须用对应插画，且不再有黄色装饰线 ---------- */
  const dayArt = await ev(async () => {
    showTitle(); G = newGame(); alive = true;
    const out = [];
    for (let i = 1; i <= 5; i++) {
      G.day = i;
      const p = ui.dayCard({ d: '第' + i + '天', title: '测试', sub: '测试' });
      await new Promise(r => setTimeout(r, 1800));
      const d = document.getElementById('daycard');
      out.push({ i, day: d.dataset.day, bg: getComputedStyle(d).backgroundImage, line: !!d.querySelector('.ln'), h: d.querySelector('h2').textContent });
      d.click(); await p; await new Promise(r => setTimeout(r, 480));
    }
    showTitle();
    return out;
  });
  check('daycards-use-art', dayArt.length === 5 && dayArt.every(x => x.day === String(x.i) && /^url\("data:image\/(jpeg|webp);base64,/.test(x.bg) && !x.line && x.h === '测试'), dayArt.map(x => ({ i: x.i, day: x.day, hasImg: x.bg.includes('base64'), line: x.line })));

  /* ---------- 2. 通知栏隐藏后必须完全移出屏幕 ---------- */
  await ev(() => { alive = true; ui.notify({ app: 'wall', title: '测试通知', body: '这条通知用于检查隐藏位置' }); });
  await sleep(700);
  await ev(() => { document.getElementById('notif').click(); });
  await sleep(900);
  const nf = await ev(() => { const n = document.getElementById('notif'); const r = n.getBoundingClientRect(); const p = document.getElementById('phone').getBoundingClientRect(); return { bottom: Math.round(r.bottom), phoneTop: Math.round(p.top), opacity: getComputedStyle(n).opacity, pe: getComputedStyle(n).pointerEvents }; });
  check('notif-hidden-offscreen', nf.bottom <= nf.phoneTop && nf.opacity === '0' && nf.pe === 'none', nf);

  /* ---------- 3. 六个结局页：按钮必须落在可视区内 ---------- */
  for (const id of ['E1', 'E2', 'E3', 'E4', 'E5', 'E6']) {
    await ev((id) => { G = newGame(); endGame(id); }, id);
    await sleep(1000);
    const b = await ev(() => { const e = document.getElementById('end'); const btn = document.querySelector('#end .endbtns button'); const r = btn.getBoundingClientRect(); const er = e.getBoundingClientRect(); return { btnBottom: Math.round(r.bottom), endBottom: Math.round(er.bottom), title: (document.querySelector('#end h2') || {}).textContent, on: e.classList.contains('on') }; });
    check('ending-' + id + '-buttons-visible', b.on && b.btnBottom <= b.endBottom + 1, b);
    // 正文独立滚动：滚到底后，写在最后/统计/结局收藏都应可达，不被底部操作栏永久盖住
    const scrollOk = await ev(() => {
      const sc = document.querySelector('#end .escroll'); if (!sc) return false;
      sc.scrollTop = sc.scrollHeight;
      const sr = sc.getBoundingClientRect();
      const last = document.querySelector('#end .coll');
      const lr = last.getBoundingClientRect();
      return sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2 && lr.bottom <= sr.bottom + 2;
    });
    check('ending-' + id + '-body-scrolls-to-end', scrollOk, { id });
    await shot('end-' + id);
    await ev(() => { document.querySelectorAll('#end .endbtns button')[1].click(); });
    await sleep(500);
  }

  /* ---------- 4. 结局「再来一次」必须真的重开，而不是回标题 ---------- */
  await ev(() => { G = newGame(); endGame('E2'); });
  await sleep(900);
  await ev(() => { document.querySelector('#end .endbtns button.main').click(); });
  await sleep(700);
  const again = await ev(() => ({ title: !!document.querySelector('#title'), day: G && G.day, ended: G && G.ended, story: document.getElementById('story').classList.contains('on'), endOn: document.getElementById('end').classList.contains('on') }));
  check('ending-again-restarts', !again.title && again.day === 0 && !again.ended && again.story && !again.endOn, again);
  await ev(() => { showTitle(); });
  await sleep(300);

  /* ---------- 5. 第一条证据必须计入证据链 ---------- */
  await ev(() => { showTitle(); });
  await sleep(200);
  const c1 = await ev(() => { G = newGame(); G.ev.E_wall = { id: 'E_wall', method: 'shot', s: 1, day: 1, note: '' }; return { c1: chain('C1'), all: chainAll() }; });
  check('first-evidence-counts', c1.c1 > 0 && c1.all > 0, c1);

  /* ---------- 6. 存档 / 继续：断点续玩不重复、定时事件不丢 ---------- */
  await ev(() => { meta.sound = false; saveMeta(); showTitle(); clearSave(); G = newGame(); runGame(0); });
  const toFree = async (timeoutMs = 45000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      const st = await ev(() => ({
        free: !!(G && G.free), busy: busyN,
        story: document.getElementById('story').classList.contains('on'),
        modal: document.getElementById('modal').classList.contains('on'),
        daycard: document.getElementById('daycard').classList.contains('on'),
        notif: document.getElementById('notif').classList.contains('on'),
        call: document.getElementById('call').classList.contains('on'),
        reply: !!document.querySelector('#view .app:not(.view-leaving) .reply-opts button, .reply-opts button')
      }));
      if (st.free && !st.busy && !st.modal && !st.story && !st.notif && !st.call) return true;
      if (st.call) await ev(() => { const a = document.querySelector('#call .acc'); const o = document.querySelector('#call .opts button'); if (o) o.click(); else if (a) a.click(); else document.getElementById('call').click(); });
      else if (st.reply) await ev(() => { const b = document.querySelector('#view .app:not(.view-leaving) .reply-opts button') || document.querySelector('.reply-opts button'); if (b) b.click(); });
      else if (st.modal) await ev(() => { const b = document.querySelector('#modal .opt:not([disabled])') || document.querySelector('#modal .foot .btn'); if (b) b.click(); });
      else if (st.daycard) { await sleep(1700); await ev(() => { document.getElementById('daycard').click(); }); }
      else if (st.notif) await ev(() => { document.getElementById('notif').click(); });
      else if (st.story) await ev(() => { document.getElementById('story').click(); });
      await sleep(110);
    }
    return false;
  };
  const reached = await toFree();
  check('day1-free-reached', reached, await ev(() => ({ day: G.day, cp: G.cp, ap: G.ap })));
  if (reached) {
    const before = await ev(() => ({
      todo: (document.getElementById('todotext') || {}).textContent || '',
      hint: (document.querySelector('.app-ic.hint') || { dataset: {} }).dataset.app || '',
      wall: G.posts.wall.length, gua: G.posts.gua.length, xw: G.dms.xw.msgs.length,
      sched: G.sched.map(s => s.key + ':' + s.done), cp: G.cp, treePending: !!(G.dms.tree && G.dms.tree.pending)
    }));
    check('todo-keeps-deadline', before.todo.includes('22:00'), { todo: before.todo });
    check('hint-points-to-evidence', before.hint === 'wall', { hint: before.hint });
    // 存证树洞帖（截图，免费）
    await ev(() => { document.querySelector('.app-ic[data-app="wall"]').click(); });
    await sleep(300);
    await ev(() => { openPost(G.posts.wall[0].id); });
    await sleep(300);
    await ev(() => { document.querySelector('[data-act="cap"]').click(); });
    await sleep(400);
    await ev(() => { document.querySelectorAll('#modal .opt')[0].click(); });
    await sleep(1200);
    const saved = await ev(() => ({
      ev: Object.keys(G.ev), chain: chainAll(), todo: G.todo.replace(/<[^>]+>/g, ''),
      next: view.stack.find(e => e?.id === 'home')?.querySelector('#skip')?.textContent
    }));
    check('capture-works', saved.ev.includes('E_wall') && saved.chain > 0, saved);
    check('todo-updates-after-capture-and-keeps-next-event', saved.todo.includes('食堂照片') && saved.next && saved.next.includes('22:00'), saved);
    // 退出到标题再继续
    await ev(() => { showTitle(); });
    await sleep(400);
    const contBtn = await ev(() => { const b = document.querySelector('#t-cont'); return b ? { disabled: b.disabled, text: b.textContent } : null; });
    check('continue-available', contBtn && !contBtn.disabled, contBtn);
    await ev(() => { document.querySelector('#t-cont').click(); });
    await sleep(600);
    const after = await ev(() => ({
      day: G.day, cp: G.cp, ap: G.ap, apMax: G.apMax, free: G.free,
      wall: G.posts.wall.length, gua: G.posts.gua.length, xw: G.dms.xw.msgs.length,
      sched: G.sched.map(s => s.key + ':' + s.done), ev: Object.keys(G.ev), chain: chainAll(),
      treePending: !!(G.dms.tree && G.dms.tree.pending), home: !!document.querySelector('#home')
    }));
    check('resume-same-day', after.day === 1 && after.cp === 'd1:free' && after.free && after.home, after);
    check('resume-no-duplicates', after.wall === before.wall && after.gua === before.gua && after.xw === before.xw, { before: [before.wall, before.gua, before.xw], after: [after.wall, after.gua, after.xw] });
    check('resume-keeps-progress', after.ev.includes('E_wall') && after.chain === saved.chain && after.apMax === 3, after);
    check('resume-keeps-sched', JSON.stringify(after.sched) === JSON.stringify(before.sched), { before: before.sched, after: after.sched });
    check('resume-restores-pending', after.treePending, after);
    // 定时事件必须还能触发：把时钟拨到 21:59
    await ev(() => { G.clock = t2m('21:59'); });
    for (let i = 0; i < 40; i++) {
      await sleep(300);
      const st = await ev(() => ({ deleted: !!(P.wall && P.wall.deleted), gua: G.posts.gua.length, busy: busyN, story: document.getElementById('story').classList.contains('on'), notif: document.getElementById('notif').classList.contains('on'), modal: document.getElementById('modal').classList.contains('on') }));
      if (st.story) await ev(() => { document.getElementById('story').click(); });
      if (st.notif) await ev(() => { document.getElementById('notif').click(); });
      if (st.modal) await ev(() => { const b = document.querySelector('#modal .opt:not([disabled])') || document.querySelector('#modal .foot .btn'); if (b) b.click(); });
      if (st.deleted && st.gua >= 1 && !st.busy) break;
    }
    const fired = await ev(() => ({ deleted: !!(P.wall && P.wall.deleted), gua: G.posts.gua.length, sched: G.sched.map(s => s.key + ':' + s.done) }));
    check('sched-fires-after-resume', fired.deleted && fired.gua >= 1, fired);
    await shot('after-resume');
  }
  await ev(() => { showTitle(); });
  await sleep(300);

  /* ---------- 7. 派出所剧情结束后必须回到桌面、遮罩收起 ---------- */
  await ev(() => {
    alive = true; G = newGame(); G.day = 3; G.ap = 3; G.free = true;
    G.ev.E_doxx = { id: 'E_doxx', method: 'rec', s: 2, day: 3, note: '' };
    set('boxOpen', true); set('shieldOpen', true); set('notaryOpen', true); set('certOpen', true);
    openApp('box');
  });
  await sleep(300);
  await ev(() => { const b = document.querySelector('#policeBtn'); if (b) b.click(); });
  for (let i = 0; i < 60; i++) {
    await ev(() => { const s = document.getElementById('story'); if (s.classList.contains('on')) s.click(); const m = document.querySelector('#modal .opt'); if (m) m.click(); });
    await sleep(260);
    if (await ev(() => !!document.querySelector('#home'))) break;
  }
  await sleep(400);
  const af = await ev(() => ({ home: !!document.querySelector('#home'), dim: document.getElementById('dim').className, story: document.getElementById('story').className, police: !!G.ev.E_police }));
  check('police-scene-returns-home', af.home && af.dim === '' && af.story === '' && af.police, af);
  await shot('after-police');

  /* ---------- 8. 剧情条：遮罩区点击也能推进 ---------- */
  await ev(() => { alive = true; ui.say('陈禾', '测试遮罩点击'); });
  await sleep(700);
  await ev(() => { document.getElementById('dim').click(); });
  await sleep(150);
  const p1 = await ev(() => document.querySelector('#story .line').textContent);
  await ev(() => { document.getElementById('dim').click(); });
  await sleep(300);
  const p2 = await ev(() => busyN);
  check('dim-click-advances', p1.indexOf('测试遮罩点击') === 0 && p2 === 0, { line: p1.slice(0, 20), busyAfter: p2 });

  /* ---------- 9. 检查点 + 跳到下一个事件 + 结局页回退 ---------- */
  await ev(() => { meta.sound = false; saveMeta(); showTitle(); clearSave(); clearCk(); G = newGame(); runGame(0); });
  const reached2 = await toFree();
  const ck = await ev(() => ({ days: ckDays(), skip: (document.querySelector('#skip') || {}).textContent || '', todo: G.todo.replace(/<[^>]+>/g, ''), meter: (document.querySelector('#meters .ev b') || {}).textContent || '', chain: chainAll() }));
  check('day1-free-reached-2', reached2, ck);
  if (reached2) {
    check('checkpoint-saved', ck.days.indexOf(1) >= 0, ck);
    check('skip-button-present', /22:00/.test(ck.skip), ck);
    check('home-shows-evidence-without-duplicate-guide', ck.meter === ck.chain + '%' && !/证据链|怎么玩|看看哪个 App/.test(ck.todo), ck);
    await ev(() => { document.querySelector('#skip').click(); });
    await sleep(400);
    const dlg = await ev(() => ({ modal: document.getElementById('modal').classList.contains('on'), opts: [...document.querySelectorAll('#modal .opt')].map(b => b.textContent.replace(/\s+/g, ' ').slice(0, 10)), desc: (document.querySelector('#modal .desc') || {}).textContent || '' }));
    check('skip-warns-about-evidence', dlg.modal && dlg.opts.length === 2 && /还没存证/.test(dlg.desc), dlg);
    await ev(() => { document.querySelectorAll('#modal .opt')[1].click(); });
    for (let i = 0; i < 40; i++) {
      await sleep(300);
      const st = await ev(() => ({ deleted: !!(P.wall && P.wall.deleted), busy: busyN, story: document.getElementById('story').classList.contains('on'), notif: document.getElementById('notif').classList.contains('on'), modal: document.getElementById('modal').classList.contains('on') }));
      if (st.story) await ev(() => { document.getElementById('story').click(); });
      if (st.notif) await ev(() => { document.getElementById('notif').click(); });
      if (st.modal) await ev(() => { const b = document.querySelector('#modal .opt:not([disabled])') || document.querySelector('#modal .foot .btn'); if (b) b.click(); });
      if (st.deleted && !st.busy) break;
    }
    check('skip-fires-event', await ev(() => !!(P.wall && P.wall.deleted)), await ev(() => ({ clock: hhmm(G.clock), deleted: !!(P.wall && P.wall.deleted) })));
    await ev(() => { endGame('E5'); });
    await sleep(1000);
    const end = await ev(() => ({ hint: !!document.querySelector('#end .eh'), hintText: (document.querySelector('#end .eh') || {}).textContent || '', chips: document.querySelectorAll('#end .ck button').length, btns: document.querySelectorAll('#end .endbtns button').length }));
    check('ending-has-hint', end.hint && end.hintText.length > 12, end);
    check('ending-has-day-chips', end.chips >= 1 && end.btns === 2, end);
    await shot('end-retry');
    await ev(() => { document.querySelector('#end .ck button').click(); });
    await sleep(700);
    const back = await ev(() => ({ day: G.day, cp: G.cp, free: G.free, ended: G.ended, home: !!document.querySelector('#home'), wall: G.posts.wall.length }));
    check('retry-from-day1', back.day === 1 && !back.ended && back.free && back.home && back.wall === 1, back);
  }
  await ev(() => { showTitle(); });
  await sleep(300);

  /* ---------- 10. 借鉴机制：日记 / 自救 / 幻听 / 辱骂反噬 ---------- */
  await ev(() => { showTitle(); clearSave(); clearCk(); G = newGame(); alive = true; G.day = 1; G.cp = 'd1:free'; G.free = true; G.ap = 3; G.apMax = 3; set('boxOpen', true); set('bookOpen', true); goHome(); });
  await sleep(300);
  const home = await ev(() => ({ apps: document.querySelectorAll('#home .apps .app-ic').length, diary: !!document.querySelector('#home .app-ic[data-app="diary"]') }));
  check('home-has-7-apps-with-diary', home.apps === 7 && home.diary, home);
  await ev(() => { openApp('diary'); });
  await sleep(300);
  const dy = await ev(() => ({ n: document.querySelectorAll('.dy-e').length, txt: (document.querySelector('.dy-t') || {}).textContent || '' }));
  check('diary-app-opens', dy.n >= 1 && dy.txt.length > 8, dy);
  await ev(() => { goHome(); G.mental = 18; maybeRescue(); });
  await sleep(600);
  const rs = await ev(() => ({ modal: document.getElementById('modal').classList.contains('on'), opts: [...document.querySelectorAll('#modal .opt')].map(b => b.textContent.replace(/\s+/g, ' ').slice(0, 8)) }));
  check('rescue-panel-at-low-mental', rs.modal && rs.opts.length === 3, rs);
  await ev(() => { document.querySelectorAll('#modal .opt')[2].click(); });
  await sleep(500);
  const afterRescue = await ev(() => ({ mental: G.mental, diary: G.diary.length, last: G.diary[G.diary.length - 1].t }));
  check("rescue-restores-mental", afterRescue.mental === 28 && afterRescue.diary >= 2 && /静音/.test(afterRescue.last), afterRescue);
  await ev(() => { showHal(); });
  await sleep(600);
  const hal = await ev(() => ({ on: document.getElementById('hal').classList.contains('on'), n: document.querySelectorAll('.hal-word').length }));
  check('hallucination-words', hal.on && hal.n >= 2 && hal.n <= 3, hal);
  await ev(() => { document.getElementById('hal').classList.remove('on'); });
  const e4 = await ev(async () => {
    registerInsult('评论区'); const n1 = G.insults, ended1 = !!G.ended;
    registerInsult('私信'); const n2 = G.insults, ended2 = G.ended;
    return { n1, ended1, n2, ended2, diary: G.diary.length };
  });
  check('two-insults-trigger-dark-ending', e4.n1 === 1 && !e4.ended1 && e4.n2 === 2 && e4.ended2 === 'E4', e4);
  await sleep(900);
  const endE4 = await ev(() => ({ end: document.getElementById('end').classList.contains('on'), fw: !!document.querySelector('#end .fw'), title: (document.querySelector('#end h2') || {}).textContent }));
  check('dark-ending-screen', endE4.end && endE4.fw && endE4.title === '以暴制暴', endE4);
  await ev(() => { showTitle(); });
  await sleep(300);

  /* ---------- 11. 存档边界：老档迁移 / 行动点不刷新 / 帖子不重复 ---------- */
  const mig = await ev(() => {
    const old = newGame(); delete old.diary; delete old.insults; delete old.sched;
    localStorage.setItem(SAVE_KEY, JSON.stringify(old));
    const n = loadSave();
    return { diary: Array.isArray(n.diary) && n.diary.length === 1, insults: n.insults === 0, sched: Array.isArray(n.sched), posts: !!n.posts };
  });
  check('old-save-migrates', mig.diary && mig.insults && mig.sched && mig.posts, mig);
  const chatMig = await ev(async () => {
    const seed = (id, msgs, flags) => { G = newGame(); alive = true; G.day = 1; G.clock = 21 * 60 + 10; G.dms[id] = { id, msgs }; Object.keys(flags).forEach(k => G.flags[k] = flags[k]); view.reset(); openChat(id); };
    /* 16:34 版的 d1_xw 旧指纹：三条消息 + 选项都已完成 */
    seed('xw', [{ t: '旧一' }, { t: '旧二' }, { t: '旧三' }, { me: true, t: '旧选项' }], { 'cs_1307098141_0': 1, 'cs_1307098141_1': 1, 'cs_1307098141_2': 1, 'cs_1307098141_3': 0 });
    const n0 = G.dms.xw.msgs.length;
    await chatScene('xw', ['禾禾，你睡了吗', '树洞上那条……是不是你', '照片我看着像你', { pick: [{ t: '是我。咋了？', go: async () => {} }, { t: '……你从哪看到的', go: async () => {} }, { t: '先别说了，我去看看' }] }], 'd1_xw');
    const n1 = G.dms.xw.msgs.length;
    const k1 = ['cs_k_d1_xw_0', 'cs_k_d1_xw_1', 'cs_k_d1_xw_2', 'cs_k_d1_xw_3'].map(k => G.flags[k]);
    /* 原始版序章妈妈：旧脚本开头多一个 sys，旧索引整体 +1 */
    seed('mom', [{ sys: '妈妈' }, { t: '旧一' }, { t: '旧二' }, { me: true, t: '旧选项' }], { 'cs_1582864027_1': 1, 'cs_1582864027_2': 1, 'cs_1582864027_3': 0 });
    const m0 = G.dms.mom.msgs.length;
    await chatScene('mom', [{ t: '禾禾，到了吗' }, { t: '别买太贵的' }, { pick: [{ t: '妈，4299。我攒了一年多。', go: async () => {} }, { t: '不贵，店里打折。', go: async () => {} }, { t: '还没买，我再看看。', go: async () => {} }] }], 'prologue_mom');
    const m1 = G.dms.mom.msgs.length;
    const k2 = ['cs_k_prologue_mom_0', 'cs_k_prologue_mom_1', 'cs_k_prologue_mom_2'].map(k => G.flags[k]);
    /* 旧存档停在分支反应已经播出之后：最后一条是对方，不能重放 fn */
    seed('mom', [{ sys: '妈妈' }, { t: '旧一' }, { t: '旧二' }, { me: true, t: '旧选项' }, { t: '旧回复' }], { 'cs_1582864027_1': 1, 'cs_1582864027_2': 1, 'cs_1582864027_3': 0 });
    const f0 = G.dms.mom.msgs.length;
    await chatScene('mom', [{ t: '禾禾，到了吗' }, { t: '别买太贵的' }, { pick: [{ t: '妈，4299。我攒了一年多。', go: async () => {} }, { t: '不贵，店里打折。', go: async () => {} }, { t: '还没买，我再看看。', go: async () => {} }] }, { fn: async () => { await themSay('mom', ['不应该再出现']); } }], 'prologue_mom');
    const f1 = G.dms.mom.msgs.length;
    view.reset();
    return { n0, n1, k1, m0, m1, k2, f0, f1 };
  });
  check('old-chat-progress-migrates', chatMig.n0 === chatMig.n1 && chatMig.m0 === chatMig.m1 && chatMig.f0 === chatMig.f1 && chatMig.k1.every(x => x !== undefined) && chatMig.k2.every(x => x !== undefined), chatMig);
  const ap = await ev(() => {
    G = newGame(); alive = true; G.day = 1; G.cp = 'd1:free'; G.ap = 1; G.apMax = 3; G.free = false;
    startFree(3, '测试'); const kept = G.ap; endFree();
    G.cp = ''; G.free = false; startFree(3, '测试'); const reset = G.ap; endFree();
    return { kept, reset };
  });
  check('ap-not-refreshed-on-resume', ap.kept === 1 && ap.reset === 3, ap);
  const dup = await ev(() => {
    G = newGame(); alive = true;
    const a = addPost('wall', { ev: 'E_wall', author: 'x' });
    const b = addPost('wall', { ev: 'E_wall', author: 'y' });
    return { same: a === b, n: G.posts.wall.length };
  });
  check('event-post-not-duplicated', dup.same && dup.n === 1, dup);
  await ev(() => { showTitle(); });

  /* ---------- 12. 文本/演出/收集：不跳行、不剧透、存证美术、高压段 ---------- */
  await ev(() => { showTitle(); alive = true; G = newGame(); G.day = 1; G.loc = '宿舍 · 深夜'; ui.say('内心', '那么多人转你的照片。\n没人知道你是谁。', { cls: 'self' }); });
  await sleep(650);
  const tops = [];
  for (let i = 0; i < 6; i++) { tops.push(await ev(() => Math.round(document.getElementById('story').getBoundingClientRect().top))); await sleep(100); }
  check('story-sheet-stable-while-typing', Math.max(...tops) - Math.min(...tops) <= 1, { tops });
  await ev(() => { const s = document.getElementById('story'); s.click(); }); await sleep(80);
  await ev(() => { document.getElementById('story').click(); }); await sleep(250);

  await ev(() => { G.free = true; set('shieldOpen', true); openApp('set'); }); await sleep(300);
  const set0 = await ev(() => ({ note: document.querySelector('.reality-note').innerText, text: document.querySelector('.app:not(.view-leaving) .app-b').innerText }));
  check('settings-no-ending-collection', !/结局收集/.test(set0.text), { hasCollection: /结局收集/.test(set0.text) });
  check('settings-no-how-to-play', !/怎么玩|五天，六个结局/.test(set0.text));
  check('settings-reality-note-full', /现实里是真的/.test(set0.note) && /留好证据，及时举报/.test(set0.note) && /屏幕那头也是个活人/.test(set0.note), set0);
  await ev(() => view.back());

  const recArt = await ev(async () => {
    const p = ui.record({ hint: '测试' });
    await new Promise(r => setTimeout(r, 250));
    const r = document.getElementById('rec');
    const bg = getComputedStyle(r).backgroundImage;
    const out = { evidence: r.classList.contains('evidence'), hasArt: /^url\("data:image\/(jpeg|webp);base64,/.test(bg), ring: !!r.querySelector('.ring'), bar: !!r.querySelector('.ev-progress i') };
    r.querySelector('.cancel').click(); await p;
    return out;
  });
  check('record-uses-evidence-art-and-progress', recArt.evidence && recArt.hasArt && !recArt.ring && recArt.bar, recArt);

  const pressure = await ev(async () => {
    const p = pressureScene(1);
    await new Promise(r => setTimeout(r, 700));
    const red = document.getElementById('pressure').classList.contains('red');
    document.getElementById('pressure').click();
    await new Promise(r => setTimeout(r, 500));
    const black = document.getElementById('pressure').classList.contains('black');
    const words = document.querySelectorAll('#pressure .crowd span').length;
    document.getElementById('pressure').click(); await p;
    return { red, black, words, off: !document.getElementById('pressure').classList.contains('on') };
  });
  check('pressure-red-to-black-crowd', pressure.red && pressure.black && pressure.words >= 20 && pressure.off, pressure);

  /* ---------- 13. 弹窗不压对白面板；状态栏压在全屏层之上 ---------- */
  await ev(() => { showTitle(); G = newGame(); alive = true; G.day = 1; G.loc = '宿舍 · 深夜'; ui.say('内心', '我想不通。', { cls: 'self' }); });
  await sleep(800);
  await ev(() => { document.getElementById('story').click(); }); await sleep(120);
  await ev(() => { document.getElementById('story').click(); }); await sleep(250);
  await ev(() => { ui.judge({ tag: '判定', title: '测试', items: [{ t: '一项', st: 'ok' }], res: '测试' }); });
  await sleep(1200);
  const jd = await ev(() => ({ storyOn: document.getElementById('story').classList.contains('on'), modalOn: document.getElementById('modal').classList.contains('on'), loc: G.loc }));
  check('judge-hides-story-sheet', jd.modalOn && !jd.storyOn, jd);
  check('modal-keeps-location', jd.loc === '宿舍 · 深夜', jd);
  await ev(() => { document.querySelector('#modal .foot .btn').click(); }); await sleep(300);

  /* 状态栏是 pointer-events:none，命中测试要临时打开才能判断谁在最上层 */
  const sbTop = () => ev(() => {
    const sb = document.getElementById('statusbar'); const r = sb.getBoundingClientRect();
    const pe = sb.style.pointerEvents; sb.style.pointerEvents = 'auto';
    const el = document.elementFromPoint(r.left + 30, r.top + r.height - 14);
    sb.style.pointerEvents = pe;
    return el && (el.id === 'statusbar' || el.closest('#statusbar')) ? 'statusbar' : (el ? (el.id || el.className || el.tagName) : null);
  });
  const sbCases = {};
  await ev(() => { showTitle(); G = newGame(); alive = true; G.day = 2; G.clock = t2m('08:30'); view.reset(); view.show(sceneEl('dormmorning')); ui.call({ who: '妈妈', av: '妈', script: [{ s: '妈妈', t: '测试' }] }); });
  await sleep(900); sbCases.call = await sbTop();
  await ev(() => { document.querySelector('#call .acc').click(); }); await sleep(800); sbCases.callInCall = await sbTop();
  await ev(() => { showTitle(); G = newGame(); alive = true; G.day = 3; ui.dayCard({ d: '第三天', title: '谈话', sub: '测试' }); });
  await sleep(1100); sbCases.daycard = await sbTop();
  await ev(() => { document.getElementById('daycard').click(); }); await sleep(800);
  await ev(() => { showTitle(); G = newGame(); endGame('E6'); });
  await sleep(1200); sbCases.end = await sbTop();
  await ev(() => { showTitle(); G = newGame(); alive = true; G.day = 2; ui.record({}); });
  await sleep(800); sbCases.record = await sbTop();
  await ev(() => { document.querySelector('#rec .cancel').click(); }); await sleep(300);
  await ev(() => { showTitle(); G = newGame(); alive = true; G.day = 2; pressureScene(1); });
  await sleep(900); sbCases.pressure = await sbTop();
  check('statusbar-above-fullscreen-layers', Object.values(sbCases).every(v => v === 'statusbar'), sbCases);

  /* ---------- 14. 体验修复：举报不吞剧情、返回列表重绘、存证提示证据链 ---------- */
  let repDone = false;
  const repP = ev(async () => {
    showTitle(); clearSave(); clearCk(); G = newGame(); alive = true; G.day = 1; G.cp = 'd1:free';
    P.wall = addPost('wall', { author: '匿名', time: '10-09 20:47', tag: '热帖', tagCls: 'red', text: '【投稿】测试', ill: 'canteenPhoto', like: 1840, share: 96, ev: 'E_wall', delAt: '22:00', delDay: 1 });
    seed(P.wall, 1, 4);
    G.ev.E_wall = { id: 'E_wall', method: 'rec', s: 2, day: 1, note: '' };
    P.wall.reported = true; P.wall.deleted = true;      // 举报通过，帖子提前下架
    const heat0 = G.heat;
    await SCHED.d1_2200();
    return { video: !!P.video, gua: G.posts.gua.length, heat: Math.round(G.heat - heat0) };
  }).then(r => { repDone = true; return r; });
  /* 整段剧情都要点击才走得完：一直点到这段跑完为止 */
  for (let i = 0; i < 220 && !repDone; i++) {
    await sleep(180);
    await ev(() => {
      const s = document.getElementById('story'); if (s.classList.contains('on')) s.click();
      const n = document.getElementById('notif'); if (n.classList.contains('on')) n.click();
      const m = document.querySelector('#modal .opt:not([disabled])') || document.querySelector('#modal .foot .btn'); if (m) m.click();
    });
  }
  const rep = await repP;
  check('report-does-not-skip-night-story', rep.video && rep.gua === 1 && rep.heat === 8, rep);

  const redraw = await ev(async () => {
    showTitle(); G = newGame(); alive = true; G.day = 1; G.cp = 'd1:free'; G.free = true; G.ap = 3; G.apMax = 3; set('boxOpen', true); set('bookOpen', true);
    P.wall = addPost('wall', { author: '匿名', time: '10-09 20:47', tag: '热帖', tagCls: 'red', text: '【投稿】测试', ill: 'canteenPhoto', like: 1840, share: 96, ev: 'E_wall', delAt: '22:00', delDay: 1 });
    seed(P.wall, 1, 3);
    goHome(); openApp('wall');
    await new Promise(r => setTimeout(r, 200));
    const before = view.cur.querySelector('.card [data-act="cap"]').textContent;
    openPost(P.wall.id);
    await new Promise(r => setTimeout(r, 200));
    G.ev.E_wall = { id: 'E_wall', method: 'shot', s: 1, day: 1, note: '' };
    view.cur.querySelector('.back').click();
    await new Promise(r => setTimeout(r, 300));
    return { before, after: view.cur.querySelector('.card [data-act="cap"]').textContent };
  });
  check('list-redraws-after-detail', redraw.before === '存证' && redraw.after.indexOf('已存证') >= 0, redraw);

  const chatBadge = await ev(async () => {
    showTitle(); G = newGame(); alive = true; G.day = 1; G.free = true; G.ap = 3; G.apMax = 3;
    dmPush('xw', { t: '禾禾，你睡了吗' });
    goHome(); openApp('chat');
    await new Promise(r => setTimeout(r, 200));
    const before = !!view.cur.querySelector('.ci .badge');
    openChat('xw');
    await new Promise(r => setTimeout(r, 200));
    view.cur.querySelector('.back').click();
    await new Promise(r => setTimeout(r, 300));
    return { before, after: !!view.cur.querySelector('.ci .badge') };
  });
  check('chat-badge-clears-on-back', chatBadge.before && !chatBadge.after, chatBadge);

  const evt = await ev(() => { showTitle(); G = newGame(); alive = true; G.day = 1; const b = chainAll(); addEv('E_wall', 'shot'); return { before: b, after: chainAll(), toast: evToast('树洞投稿帖', 1) }; });
  check('evidence-toast-shows-chain-delta', evt.after > evt.before && /证据链 \+\d+%/.test(evt.toast), evt);

  await ev(() => { showTitle(); });

  /* ---------- 15. R2 回归：聊天存证刷新保留 / 举报状态机 / 防护解锁与幂等 / 合法维权 / 结局继承 / 代次隔离 ---------- */
  // 15a. 聊天存证持久化：captureMsg 后写入 localStorage，刷新后点继续，E_photo 仍在
  await ev(() => {
    showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
    G.day = 3; G.cp = 'd3:free'; G.free = true; G.ap = 3; G.apMax = 3; G.mental = 74;
    set('boxOpen', true); set('bookOpen', true); set('shieldOpen', true);
    dmPush('xw', { t: '那天在食堂拍的原图', ill: 'canteenPhoto', ev: 'E_photo' });
    save();
    goHome(); openApp('chat'); openChat('xw');
  });
  await sleep(400);
  await ev(() => { const b = (view.cur || document).querySelector('.msgs [data-ev="E_photo"]'); if (b) b.click(); });
  await sleep(350);
  await ev(() => { const o = document.querySelector('#modal .opt:not([disabled])'); if (o) o.click(); });
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await ev(() => !!(G && G.ev && G.ev.E_photo) && !busyN && !document.getElementById('modal').classList.contains('on'))) break;
  }
  const storedBeforeReload = await ev(() => {
    const raw = localStorage.getItem(SAVE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return !!(parsed && parsed.ev && parsed.ev.E_photo);
  });
  await page.reload({ waitUntil: 'load' });
  await sleep(600);
  const contAvail = await ev(() => { const b = document.querySelector('#t-cont'); return !!(b && !b.disabled); });
  if (contAvail) await ev(() => { document.querySelector('#t-cont').click(); });
  for (let i = 0; i < 50; i++) {
    await sleep(150);
    const st = await ev(() => ({
      home: !!document.querySelector('#home'),
      modal: document.getElementById('modal').classList.contains('on'),
      story: document.getElementById('story').classList.contains('on'),
      daycard: document.getElementById('daycard').classList.contains('on'),
      busy: busyN
    }));
    if (st.home && !st.busy && !st.modal && !st.story) break;
    if (st.modal) await ev(() => { const b = document.querySelector('#modal .opt:not([disabled])') || document.querySelector('#modal .foot .btn'); if (b) b.click(); });
    else if (st.daycard) await ev(() => { document.getElementById('daycard').click(); });
    else if (st.story) await ev(() => { document.getElementById('story').click(); });
  }
  const afterReload = await ev(() => ({ hasPhoto: !!(G && G.ev && G.ev.E_photo), s: G && G.ev && G.ev.E_photo ? G.ev.E_photo.s : 0 }));
  check('chat-capture-persists-after-reload', storedBeforeReload && contAvail && afterReload.hasPhoto && afterReload.s >= 1, { storedBeforeReload, contAvail, afterReload });

  // 15b. 举报状态机：★1 截图驳回 → 允许补强重提 → ★★ 录屏通过下架 → 再次点击不重复扣热/加支持
  await ev(() => {
    showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
    G.day = 1; G.cp = 'd1:free'; G.free = true; G.ap = 3; G.apMax = 3; G.mental = 74; G.heat = 20; G.support = 0;
    set('boxOpen', true); set('bookOpen', true);
    P.wall = addPost('wall', { author: '匿名', time: '10-09 20:47', tag: '热帖', tagCls: 'red', text: '【投稿】举报状态机测试', ill: 'canteenPhoto', like: 1840, share: 96, ev: 'E_wall', delAt: '22:00', delDay: 1 });
    seed(P.wall, 1, 3);
    addEv('E_wall', 'shot');
    goHome(); openApp('wall'); openPost(P.wall.id);
  });
  await sleep(400);
  await ev(() => { const b = (view.cur || document).querySelector('[data-act="rep"]'); if (b) b.click(); });
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await ev(() => document.getElementById('modal').classList.contains('on'))) break;
  }
  await ev(() => { const b = document.querySelector('#modal .opt') || document.querySelector('#modal .foot .btn'); if (b) b.click(); });
  await sleep(250);
  const afterReject = await ev(() => {
    const b = (view.cur || document).querySelector('[data-act="rep"]');
    return { deleted: !!P.wall.deleted, heat: Math.round(G.heat), btnExists: !!b, disabled: b ? b.disabled : true, text: b ? b.textContent : '' };
  });
  await ev(() => { const b = (view.cur || document).querySelector('[data-act="rep"]'); if (b) b.click(); });
  await sleep(400);
  const heatAfterSameLevelClick = await ev(() => Math.round(G.heat));
  await ev(() => { const b = (view.cur || document).querySelector('[data-act="cap"]'); if (b) b.click(); });
  await sleep(300);
  await ev(() => { const o = document.querySelectorAll('#modal .opt')[1]; if (o && !o.disabled) o.click(); });
  await sleep(300);
  await ev(() => { const h = document.querySelector('#rec .hold'); if (h) h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  await sleep(2750);
  await ev(() => { const h = document.querySelector('#rec .hold'); if (h) h.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); });
  await sleep(400);
  const upgraded = await ev(() => ({ s: G.ev.E_wall ? G.ev.E_wall.s : 0, heat: Math.round(G.heat), sup: Math.round(G.support) }));
  await ev(() => { const b = (view.cur || document).querySelector('[data-act="rep"]'); if (b) b.click(); });
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    if (await ev(() => document.getElementById('modal').classList.contains('on'))) break;
  }
  await ev(() => { const b = document.querySelector('#modal .opt') || document.querySelector('#modal .foot .btn'); if (b) b.click(); });
  await sleep(250);
  const afterApprove = await ev(() => ({ deleted: !!P.wall.deleted, heat: Math.round(G.heat), sup: Math.round(G.support) }));
  await ev(async () => { await reportFlow(P.wall); });
  await sleep(250);
  const afterExtra = await ev(() => ({ heat: Math.round(G.heat), sup: Math.round(G.support) }));
  check('report-state-machine-resubmit-and-no-double-reward',
    !afterReject.deleted && afterReject.heat === 22 && afterReject.btnExists && !afterReject.disabled &&
    heatAfterSameLevelClick === 22 && upgraded.s === 2 &&
    afterApprove.deleted && afterApprove.heat === upgraded.heat - 7 && afterApprove.sup === upgraded.sup + 3 &&
    afterExtra.heat === afterApprove.heat && afterExtra.sup === afterApprove.sup,
    { afterReject, heatAfterSameLevelClick, upgraded, afterApprove, afterExtra });

  // 15c. 一键防护解锁、心理奖励幂等与折叠恶私信免伤
  const shieldRes = await ev(async () => {
    showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
    G.day = 1; G.cp = 'd1:free'; G.free = true; G.ap = 3; G.apMax = 3; G.mental = 50;
    set('boxOpen', true);
    goHome(); openApp('box');
    const btn1 = (view.cur || document).querySelector('#shieldBtn');
    const locked1 = btn1 ? (btn1.classList.contains('locked') || /未解锁/.test(btn1.textContent)) : false;
    if (btn1) btn1.click();
    const day1ShieldInBox = G.shield;
    openApp('set');
    const s1 = (view.cur || document).querySelector('#s1');
    if (s1) s1.click();
    const day1ShieldInSet = G.shield;

    G.day = 3; set('shieldOpen', true);
    openApp('box');
    (view.cur || document).querySelector('#shieldBtn').click(); const mOn1 = G.mental, shOn1 = G.shield;
    (view.cur || document).querySelector('#shieldBtn').click(); const mOff1 = G.mental, shOff1 = G.shield;
    (view.cur || document).querySelector('#shieldBtn').click(); const mOn2 = G.mental, shOn2 = G.shield;
    openApp('set');
    (view.cur || document).querySelector('#s1').click(); const mOff2 = G.mental, shOff2 = G.shield;
    (view.cur || document).querySelector('#s1').click(); const mOn3 = G.mental, shOn3 = G.shield;

    dmPush('str', { t: '6栋412对吧', bad: true });
    dmPush('str', { t: '今晚别睡太死', bad: true });
    const mBeforeChat = G.mental;
    openChat('str');
    const mAfterChat = G.mental;
    const msgsText = ((view.cur || document).querySelector('.msgs') || {}).innerText || '';
    const badShown = msgsText.includes('6栋412对吧') || msgsText.includes('今晚别睡太死');
    const foldNotice = /折叠.*私信/.test(msgsText);
    return { locked1, day1ShieldInBox, day1ShieldInSet, mOn1, shOn1, mOff1, shOff1, mOn2, shOn2, mOff2, shOff2, mOn3, shOn3, mBeforeChat, mAfterChat, badShown, foldNotice };
  });
  check('shield-unlock-idempotency-and-dm-fold',
    shieldRes.locked1 && !shieldRes.day1ShieldInBox && !shieldRes.day1ShieldInSet &&
    shieldRes.shOn1 && shieldRes.mOn1 === 53 &&
    !shieldRes.shOff1 && shieldRes.mOff1 === 53 &&
    shieldRes.shOn2 && shieldRes.mOn2 === 53 &&
    !shieldRes.shOff2 && shieldRes.mOff2 === 53 &&
    shieldRes.shOn3 && shieldRes.mOn3 === 53 &&
    shieldRes.mBeforeChat === 53 && shieldRes.mAfterChat === 53 &&
    !shieldRes.badShown && shieldRes.foldNotice,
    shieldRes);

  // 15d. 依法维权（tone === 2，保留追究法律责任的权利）发两次不触发 E4
  await ev(() => {
    showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
    G.day = 4; G.cp = 'd4:free'; G.free = true; G.ap = 3; G.apMax = 3; G.mental = 70;
    set('boxOpen', true); set('bookOpen', true); set('canPost', true);
    addEv('E_bank', 'doc');
    goHome(); openApp('gua');
  });
  await sleep(400);
  for (let round = 0; round < 2; round++) {
    await ev(() => { const c = (view.cur || document).querySelector('#compose'); if (c) c.click(); });
    await sleep(300);
    await ev(() => { const o = document.querySelectorAll('#modal .opt')[2]; if (o) o.click(); });
    await sleep(300);
    await ev(() => { const b = document.querySelector('#modal .foot .btn.pri'); if (b) b.click(); });
    for (let i = 0; i < 30; i++) {
      await sleep(150);
      const title = await ev(() => (document.querySelector('#modal h2') || {}).textContent || '');
      if (title === '已发布') break;
    }
    await ev(() => { const o = document.querySelector('#modal .opt') || document.querySelector('#modal .foot .btn'); if (o) o.click(); });
    await sleep(250);
  }
  const legalRes = await ev(() => ({
    posts: G.posts.gua.filter(p => p.mine && p.text.includes('追究法律责任')).length,
    insults: G.insults,
    ending: decideEnding()
  }));
  check('legal-defense-twice-not-e4', legalRes.posts === 2 && legalRes.insults === 0 && legalRes.ending !== 'E4', legalRes);

  // 15e. 结局继承第 5 天状态：E1 无 E_coop 不写「树洞注销」；E2 有 E_police/verdictClear 不写「没有通报/没人负责」
  await ev(() => {
    showTitle(); G = newGame(); G.day = 5; G.mental = 70;
    set('verdictClear', 1); set('helped', 0);
    G.ev.E_police = { id: 'E_police', method: 'doc', s: 4, day: 3, note: '' };
    G.ev.E_doxx = { id: 'E_doxx', method: 'rec', s: 2, day: 3, note: '' };
    endGame('E1');
  });
  await sleep(900);
  const e1Body = await ev(() => (document.querySelector('#end .eb') || {}).innerText || '');
  await ev(() => { const b = document.querySelectorAll('#end .endbtns button')[1]; if (b) b.click(); });
  await sleep(300);
  await ev(() => {
    showTitle(); G = newGame(); G.day = 5; G.mental = 70;
    set('verdictClear', 1);
    G.ev.E_police = { id: 'E_police', method: 'doc', s: 4, day: 3, note: '' };
    G.ev.E_doxx = { id: 'E_doxx', method: 'rec', s: 2, day: 3, note: '' };
    endGame('E2');
  });
  await sleep(900);
  const e2Body = await ev(() => (document.querySelector('#end .eb') || {}).innerText || '');
  await ev(() => { const b = document.querySelectorAll('#end .endbtns button')[1]; if (b) b.click(); });
  await sleep(300);
  check('ending-inherits-day5-state',
    e1Body.length > 20 && !/树洞注销/.test(e1Body) &&
    e2Body.length > 20 && !/没有通报/.test(e2Body) && !/没人负责|没有人负责|没人为/.test(e2Body),
    { e1HasShut: /树洞注销/.test(e1Body), e2HasNoNotice: /没有通报/.test(e2Body), e2HasNoResp: /没人负责|没有人负责|没人为/.test(e2Body) });

  // 15f. 运行代次隔离：旧局定时器/流程/对白运行中切回标题重开，不能污染新 G 或遗留 busyN > 0
  await ev(() => {
    showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
    G.day = 2; G.mental = 35;
    ui.process('旧代次保全', '测试取消', 900);
    pressureScene(1);
    ui.say('陈禾', '旧代次对白');
  });
  await sleep(200);
  const afterCancel = await ev(() => {
    showTitle();
    const bAfterShowTitle = busyN;
    G = newGame(); G._genMarker = 'GEN_NEW'; G.mental = 89; alive = true; G.day = 1; G.free = true; goHome();
    return { bAfterShowTitle };
  });
  await sleep(1100);
  const newGenClean = await ev(() => ({
    marker: G && G._genMarker,
    mental: G && G.mental,
    busy: busyN,
    recOn: document.getElementById('rec').classList.contains('on'),
    pressureOn: document.getElementById('pressure').classList.contains('on'),
    modalOn: document.getElementById('modal').classList.contains('on'),
    storyOn: document.getElementById('story').classList.contains('on')
  }));
  await ev(() => { showTitle(); G = newGame(); runGame(0); });
  await sleep(250);
  await ev(() => { showTitle(); });
  await sleep(600);
  const afterRunCancel = await ev(() => ({
    busy: busyN,
    storyOn: document.getElementById('story').classList.contains('on'),
    modalOn: document.getElementById('modal').classList.contains('on')
  }));
  check('run-generation-isolation',
    afterCancel.bAfterShowTitle === 0 &&
    newGenClean.marker === 'GEN_NEW' && newGenClean.mental === 89 && newGenClean.busy === 0 &&
    !newGenClean.recOn && !newGenClean.pressureOn && !newGenClean.modalOn && !newGenClean.storyOn &&
    afterRunCancel.busy === 0 && !afterRunCancel.storyOn && !afterRunCancel.modalOn,
    { afterCancel, newGenClean, afterRunCancel });

  await ev(() => { showTitle(); });

  /* ---------- 16. R2.1 写盘失败回归（QuotaExceededError + 恢复弹窗 + 小屏 Toast 换行） ---------- */
  try {
    await ev(() => {
      window.__origSetItem = Storage.prototype.setItem;
      window.__failSave = true;
      window.__failMeta = false;
      Storage.prototype.setItem = function (k, v) {
        const key = String(k || '');
        if ((window.__failSave && key.startsWith('pine18_save')) || (window.__failMeta && key.startsWith('pine18_meta'))) {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return window.__origSetItem.apply(this, arguments);
      };
      showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
      G.day = 3; G.cp = 'd3:free'; G.free = true; G.ap = 3; G.apMax = 3; G.mental = 60;
      set('boxOpen', true); set('bookOpen', true); set('shieldOpen', true);
      P.wall = addPost('wall', { author: '匿名', time: '10-09 20:47', tag: '热帖', tagCls: 'red', text: '【投稿】存证失败测试', ill: 'canteenPhoto', like: 1840, share: 96, ev: 'E_wall', delAt: '22:00', delDay: 1 });
      goHome(); openApp('wall'); openPost(P.wall.id);
    });
    await sleep(300);

    // 16a. captureEvidence 写盘失败：不弹已存证 Toast，挂载 #save-warn，弹出保存失败恢复弹窗
    await ev(() => { const b = curFind('[data-act="cap"]'); if (b) b.click(); });
    await sleep(350);
    await ev(() => { const o = document.querySelector('#modal .opt'); if (o) o.click(); });
    for (let i = 0; i < 30; i++) {
      await sleep(120);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    const capFail = await ev(() => ({
      modalTitle: (document.querySelector('#modal h2') || {}).textContent || '',
      toast: (document.getElementById('toast') || {}).textContent || '',
      bannerInApp: !!curFind('#save-warn')
    }));
    check('save-fail-capture-no-false-toast',
      capFail.modalTitle === '保存失败' && !/已存证/.test(capFail.toast) && capFail.bannerInApp,
      capFail);
    await ev(() => { const opts = document.querySelectorAll('#modal .opt'); if (opts[2]) opts[2].click(); });
    await sleep(250);
    const postAfterDismiss = await ev(() => !!curFind('#save-warn'));
    check('save-fail-banner-survives-openPost-rerender', postAfterDismiss, { postAfterDismiss });

    // 16a-2. appWall 列表直接点存证后点「继续游戏」重绘列表，#save-warn 仍保留
    await ev(() => { delete G.ev.E_wall; goHome(); openApp('wall'); });
    await sleep(250);
    await ev(() => { const b = curFind('[data-act="cap"]'); if (b) b.click(); });
    await sleep(300);
    await ev(() => { const o = document.querySelector('#modal .opt:not([disabled])'); if (o) o.click(); });
    for (let i = 0; i < 30; i++) {
      await sleep(120);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    await ev(() => { const opts = document.querySelectorAll('#modal .opt'); if (opts[2]) opts[2].click(); });
    await sleep(250);
    const wallAfterDismiss = await ev(() => !!curFind('#save-warn'));
    check('save-fail-banner-survives-appWall-rerender', wallAfterDismiss, { wallAfterDismiss });

    // 16b. bookAction 写盘失败：不弹已存入取证夹 Toast，弹出保存失败恢复弹窗
    await ev(() => { goHome(); openApp('book'); });
    await sleep(250);
    await ev(() => { const b = curFind('[data-ev="E_ledger"]'); if (b) b.click(); });
    for (let i = 0; i < 30; i++) {
      await sleep(120);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    const bookFail = await ev(() => ({
      modalTitle: (document.querySelector('#modal h2') || {}).textContent || '',
      toast: (document.getElementById('toast') || {}).textContent || '',
      bannerInApp: !!curFind('#save-warn')
    }));
    check('save-fail-book-no-false-toast',
      bookFail.modalTitle === '保存失败' && !/已存入取证夹/.test(bookFail.toast) && bookFail.bannerInApp,
      bookFail);
    await ev(() => { const opts = document.querySelectorAll('#modal .opt'); if (opts[2]) opts[2].click(); });
    await sleep(250);

    // 16c. toggleShield 写盘失败：不弹已开启 Toast，展示警告 Toast（小屏可换行且不越出视口）+ #save-warn
    await ev(() => { goHome(); openApp('box'); });
    await sleep(250);
    await ev(() => { const b = curFind('#shieldBtn'); if (b) b.click(); });
    await sleep(250);
    const shieldFail = await ev(() => {
      const t = document.getElementById('toast');
      const cs = getComputedStyle(t);
      const r = t.getBoundingClientRect();
      return {
        toast: t.textContent || '',
        show: t.classList.contains('show'),
        ws: cs.whiteSpace,
        left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth,
        bannerInApp: !!curFind('#save-warn')
      };
    });
    check('save-fail-shield-no-false-toast-and-toast-wraps',
      !/已开启/.test(shieldFail.toast) && /保存失败/.test(shieldFail.toast) &&
      shieldFail.ws !== 'nowrap' && shieldFail.left >= -1 && shieldFail.right <= shieldFail.vw + 1 &&
      shieldFail.bannerInApp,
      shieldFail);

    // 16d. aidBtn 写盘失败：不弹法律援助申请已提交，弹出保存失败恢复弹窗
    await ev(() => { const b = curFind('#aidBtn'); if (b) b.click(); });
    for (let i = 0; i < 20; i++) {
      await sleep(100);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    const aidFail = await ev(() => ({
      modalTitle: (document.querySelector('#modal h2') || {}).textContent || '',
      toast: (document.getElementById('toast') || {}).textContent || ''
    }));
    check('save-fail-aid-no-false-confirm',
      aidFail.modalTitle === '保存失败' && !/法律援助申请已提交/.test(aidFail.toast),
      aidFail);
    await ev(() => { const opts = document.querySelectorAll('#modal .opt'); if (opts[2]) opts[2].click(); });
    await sleep(250);

    // 16e. breathe 写盘失败：不弹心理 +12，弹出保存失败警示
    await ev(() => { goHome(); });
    await sleep(200);
    await ev(() => { const b = document.getElementById('breathe'); if (b) b.click(); });
    await sleep(200);
    await ev(() => { const r = document.getElementById('rec'); if (r && r.classList.contains('breathe')) r.click(); });
    for (let i = 0; i < 30; i++) {
      await sleep(100);
      if (await ev(() => !document.getElementById('rec').classList.contains('on') && !busyN)) break;
    }
    const breatheFail = await ev(() => ({
      toast: (document.getElementById('toast') || {}).textContent || '',
      bannerInHome: !!document.querySelector('#home #save-warn')
    }));
    check('save-fail-breathe-no-false-toast',
      !/心理 \+12/.test(breatheFail.toast) && /保存失败/.test(breatheFail.toast) && breatheFail.bannerInHome,
      breatheFail);

    // 16e-2. appGua composeFlow draw(1) 重绘与 appChat openChat -> .back -> redrawList() 后，#save-warn 仍保留
    await ev(() => { G.ap = 3; set('canPost', true); goHome(); openApp('gua'); });
    await sleep(250);
    await ev(() => { const c = curFind('#compose'); if (c) c.click(); });
    await sleep(250);
    await ev(() => { const o = document.querySelector('#modal .opt'); if (o) o.click(); });
    await sleep(250);
    await ev(() => { const p = document.querySelector('#modal .foot .btn.pri'); if (p) p.click(); });
    for (let i = 0; i < 30; i++) {
      await sleep(120);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    await ev(() => { const opts = document.querySelectorAll('#modal .opt'); if (opts[2]) opts[2].click(); });
    for (let i = 0; i < 20; i++) {
      await sleep(100);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '已发布')) break;
    }
    await ev(() => { const o = document.querySelector('#modal .opt') || document.querySelector('#modal .foot .btn'); if (o) o.click(); });
    await sleep(250);
    const guaAfterDraw = await ev(() => !!curFind('#save-warn'));
    check('save-fail-banner-survives-appGua-draw', guaAfterDraw, { guaAfterDraw });

    await ev(() => {
      dmPush('xw', { t: '存证测试图', ill: 'canteenPhoto', ev: 'E_photo' });
      goHome(); openApp('chat');
    });
    await sleep(250);
    const chatListBefore = await ev(() => !!curFind('#save-warn'));
    await ev(() => { openChat('xw'); });
    await sleep(250);
    await ev(() => { const b = curFind('.msgs [data-ev="E_photo"]'); if (b) b.click(); });
    await sleep(300);
    await ev(() => { const o = document.querySelector('#modal .opt'); if (o) o.click(); });
    for (let i = 0; i < 30; i++) {
      await sleep(120);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    await ev(() => { const opts = document.querySelectorAll('#modal .opt'); if (opts[2]) opts[2].click(); });
    await sleep(200);
    await ev(() => { const bk = curFind('.back'); if (bk) bk.click(); });
    await sleep(250);
    const chatAfterBack = await ev(() => !!curFind('#save-warn'));
    check('save-fail-banner-survives-appChat-redrawList', chatListBefore && chatAfterBack, { chatListBefore, chatAfterBack });

    // 16f. 设置页 #s2 音效存储校验 + #s4 回到标题恢复弹窗（重试保存 / 仍回标题 / STALE）
    await ev(() => { openApp('set'); });
    await sleep(250);
    await ev(() => { window.__failMeta = true; const b = curFind('#s2'); if (b) b.click(); });
    await sleep(200);
    const metaFail = await ev(() => ({
      toast: (document.getElementById('toast') || {}).textContent || '',
      hasCard: !!curFind('.save-warn-card'),
      ws: getComputedStyle(document.getElementById('toast')).whiteSpace
    }));
    await ev(() => { window.__failMeta = false; });
    check('save-fail-meta-sound-toggle',
      /设置没能存进浏览器/.test(metaFail.toast) && metaFail.hasCard && metaFail.ws !== 'nowrap',
      metaFail);

    // #s4 失败时不静默跳回标题，而是弹出 allowLeave 恢复弹窗
    await ev(() => { const b = curFind('#s4'); if (b) b.click(); });
    await sleep(300);
    const s4Modal = await ev(() => ({
      title: (document.querySelector('#modal h2') || {}).textContent || '',
      opts: [...document.querySelectorAll('#modal .opt')].map(o => o.textContent.replace(/\s+/g, ' ')),
      inTitle: !!document.querySelector('#title')
    }));
    // 点击「重试保存」（仍失败）→ 不应离开设置页
    await ev(() => { const o = document.querySelectorAll('#modal .opt')[0]; if (o) o.click(); });
    await sleep(300);
    const afterRetryStillFail = await ev(() => ({
      inTitle: !!document.querySelector('#title'),
      toast: (document.getElementById('toast') || {}).textContent || ''
    }));
    // 验证 showSaveFailRecovery({ allowLeave: true }) 在 cancelRun() 时返回 'stale'
    const staleRes = await ev(async () => {
      const p = showSaveFailRecovery({ allowLeave: true });
      await new Promise(r => setTimeout(r, 80));
      cancelRun();
      return await p;
    });
    // 重新进入设置页并恢复 alive，测试 #s4 -> 「仍回标题」
    await ev(() => {
      alive = true; G.day = 3; G.free = true;
      openApp('set');
    });
    await sleep(250);
    await ev(() => { const b = curFind('#s4'); if (b) b.click(); });
    await sleep(300);
    await ev(() => { const o = document.querySelectorAll('#modal .opt')[2]; if (o) o.click(); });
    await sleep(350);
    const afterLeave = await ev(() => ({ inTitle: !!document.querySelector('#title') }));

    // 再测一次「重试保存」在存储恢复后可正常保存并清除 #save-warn
    await ev(() => {
      alive = true; G = newGame(); G.day = 3; G.free = true;
      window.__failSave = false;
      openApp('set');
      saveFailed = true; renderSaveBanner();
    });
    const retryOkRes = await ev(async () => {
      const p = showSaveFailRecovery({ allowLeave: true });
      await new Promise(r => setTimeout(r, 80));
      const o = document.querySelectorAll('#modal .opt')[0];
      if (o) o.click();
      return await p;
    });
    const bannerCleared = await ev(() => ({ saveFailed, warnExists: !!document.querySelector('#save-warn') }));
    check('save-fail-s4-recovery-and-stale',
      s4Modal.title === '保存失败' && !s4Modal.inTitle && s4Modal.opts.some(t => t.includes('仍回标题')) &&
      !afterRetryStillFail.inTitle && /还是没存进去/.test(afterRetryStillFail.toast) &&
      staleRes === 'stale' && afterLeave.inTitle &&
      retryOkRes === 'saved' && !bannerCleared.saveFailed && !bannerCleared.warnExists,
      { s4Modal, afterRetryStillFail, staleRes, afterLeave, retryOkRes, bannerCleared });

    // 16g. showRescue 写盘失败：不弹乐观 Toast，触发保存失败恢复弹窗与 #save-warn
    await ev(() => {
      window.__failSave = true;
      saveFailed = false;
      lastSaveError = '';
      _lastSaveWarnAt = 0;
      showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
      G.day = 3; G.cp = 'd3:free'; G.free = true; G.ap = 3; G.apMax = 3; G.mental = 20;
      delete G.flags.rMom;
      goHome();
      const t = document.getElementById('toast');
      if (t) { t.textContent = ''; t.classList.remove('show'); }
      showRescue();
    });
    for (let i = 0; i < 20; i++) {
      await sleep(100);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '撑不住了')) break;
    }
    await ev(() => { const o = document.querySelectorAll('#modal .opt')[0]; if (o) o.click(); });
    for (let i = 0; i < 30; i++) {
      await sleep(120);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    const rescueFail = await ev(() => ({
      modalTitle: (document.querySelector('#modal h2') || {}).textContent || '',
      toast: (document.getElementById('toast') || {}).textContent || '',
      saveFailed: !!saveFailed,
      bannerInHome: !!document.querySelector('#home #save-warn')
    }));
    await ev(() => { const opts = document.querySelectorAll('#modal .opt'); if (opts[2]) opts[2].click(); });
    await sleep(250);
    const rescueAfterDismiss = await ev(() => !!document.querySelector('#home #save-warn'));
    check('save-fail-rescue-no-false-toast',
      rescueFail.modalTitle === '保存失败' && !/妈妈的声音让你撑住了/.test(rescueFail.toast) &&
      rescueFail.saveFailed && rescueFail.bannerInHome && rescueAfterDismiss,
      { rescueFail, rescueAfterDismiss });

    // 16h. reportFlow 写盘失败：弹出保存失败恢复弹窗，关闭后结果弹窗包含存储失败警示且不误清 saveFailed
    await ev(() => {
      window.__failSave = true;
      saveFailed = false;
      lastSaveError = '';
      _lastSaveWarnAt = 0;
      showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
      G.day = 3; G.cp = 'd3:free'; G.free = true; G.ap = 3; G.apMax = 3; G.mental = 60;
      P.wall = addPost('wall', { author: '匿名', time: '10-09 20:47', tag: '热帖', tagCls: 'red', text: '【投稿】举报失败测试', ill: 'canteenPhoto', like: 1840, share: 96, ev: 'E_wall', delAt: '22:00', delDay: 1 });
      G.ev.E_wall = { id: 'E_wall', method: 'rec', s: 2, day: 3, note: '' };
      goHome(); openApp('wall'); openPost(P.wall.id);
    });
    await sleep(350);
    await ev(() => { const b = curFind('[data-act="rep"]'); if (b) b.click(); });
    for (let i = 0; i < 40; i++) {
      await sleep(120);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    const repRecovery = await ev(() => ({
      modalTitle: (document.querySelector('#modal h2') || {}).textContent || '',
      saveFailed: !!saveFailed,
      bannerInApp: !!curFind('#save-warn')
    }));
    await ev(() => { const opts = document.querySelectorAll('#modal .opt'); if (opts[2]) opts[2].click(); });
    for (let i = 0; i < 25; i++) {
      await sleep(100);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '举报通过')) break;
    }
    const repOutcome = await ev(() => ({
      modalTitle: (document.querySelector('#modal h2') || {}).textContent || '',
      desc: (document.querySelector('#modal .desc') || {}).textContent || '',
      saveFailed: !!saveFailed,
      bannerInApp: !!curFind('#save-warn')
    }));
    await ev(() => { const o = document.querySelector('#modal .opt'); if (o) o.click(); });
    await sleep(250);
    const repAfterOutcome = await ev(() => ({
      saveFailed: !!saveFailed,
      bannerInApp: !!curFind('#save-warn')
    }));
    check('save-fail-report-recovery-and-warning-note',
      repRecovery.modalTitle === '保存失败' && repRecovery.saveFailed && repRecovery.bannerInApp &&
      repOutcome.modalTitle === '举报通过' &&
      /未能写入浏览器存储/.test(repOutcome.desc) && /重试保存|导出备份/.test(repOutcome.desc) &&
      repOutcome.saveFailed && repOutcome.bannerInApp &&
      repAfterOutcome.saveFailed && repAfterOutcome.bannerInApp,
      { repRecovery, repOutcome, repAfterOutcome });

    // 16i. #s4 保存失败后点击「仍回标题」，showTitle() 清空 saveFailed / lastSaveError 且不泄漏 #save-warn 到新局
    await ev(() => {
      window.__failSave = true;
      showTitle(); clearSave(); clearCk(); G = newGame(); alive = true;
      G.day = 3; G.free = true;
      openApp('set');
    });
    await sleep(350);
    await ev(() => { const b = curFind('#s4'); if (b) b.click(); });
    for (let i = 0; i < 20; i++) {
      await sleep(100);
      if (await ev(() => (document.querySelector('#modal h2') || {}).textContent === '保存失败')) break;
    }
    const s4LeaveOpt = await ev(() => ((document.querySelectorAll('#modal .opt')[2] || {}).textContent || '').replace(/\s+/g, ' '));
    await ev(() => { const o = document.querySelectorAll('#modal .opt')[2]; if (o) o.click(); });
    await sleep(400);
    const titleAfterLeave = await ev(() => ({
      inTitle: !!document.querySelector('#title'),
      saveFailed: !!saveFailed,
      lastSaveError: String(lastSaveError),
      warnExists: !!document.querySelector('#save-warn'),
      warnCardExists: !!document.querySelector('.save-warn-card')
    }));
    await ev(() => {
      G = newGame(); alive = true; G.day = 1; G.free = true;
      goHome();
    });
    await sleep(400);
    const homeWithoutSave = await ev(() => ({
      saveFailed: !!saveFailed,
      lastSaveError: String(lastSaveError),
      warnInHome: !!document.querySelector('#home #save-warn')
    }));
    await ev(() => {
      window.__failSave = false;
      showTitle();
    });
    await sleep(400);
    await ev(() => { const b = document.getElementById('t-new'); if (b) b.click(); });
    await sleep(400);
    const newGameAfterTitle = await ev(() => ({
      inTitle: !!document.querySelector('#title'),
      day: G && G.day,
      saveFailed: !!saveFailed,
      lastSaveError: String(lastSaveError),
      warnExists: !!document.querySelector('#save-warn')
    }));
    await ev(() => { showTitle(); });
    await sleep(400);
    check('showtitle-clears-savefailed-and-no-newgame-leak',
      s4LeaveOpt.includes('仍回标题') &&
      titleAfterLeave.inTitle && !titleAfterLeave.saveFailed && titleAfterLeave.lastSaveError === '' &&
      !titleAfterLeave.warnExists && !titleAfterLeave.warnCardExists &&
      !homeWithoutSave.saveFailed && homeWithoutSave.lastSaveError === '' && !homeWithoutSave.warnInHome &&
      !newGameAfterTitle.inTitle && newGameAfterTitle.day === 0 &&
      !newGameAfterTitle.saveFailed && newGameAfterTitle.lastSaveError === '' && !newGameAfterTitle.warnExists,
      { s4LeaveOpt, titleAfterLeave, homeWithoutSave, newGameAfterTitle });
  } finally {
    await ev(() => {
      if (window.__origSetItem) { Storage.prototype.setItem = window.__origSetItem; delete window.__origSetItem; }
      window.__failSave = false;
      window.__failMeta = false;
      saveFailed = false;
      lastSaveError = '';
      _lastSaveWarnAt = 0;
      clearSave();
      clearCk();
      meta.sound = false;
      saveMeta();
      renderSaveBanner();
      showTitle();
    }).catch(() => {});
  }

  /* ---------- 17. R2.6 & R3 回归：E2/E4 文案自洽、第4天澄清主题、大图暂停、录屏横屏与计时清理 ---------- */
  const r26 = await ev(() => {
    showTitle(); G = newGame(); G.day = 5;
    set('verdictHalf', 1);
    G.ev.E_police = { id: 'E_police', method: 'doc', s: 4, day: 3, note: '' };
    G.ev.E_coop = { id: 'E_coop', method: 'doc', s: 3, day: 4, note: '' };
    const e2 = END_TEXT.E2.body();

    showTitle(); G = newGame(); G.day = 5;
    set('doxxBack', 1);
    G.ev.E_coop = { id: 'E_coop', method: 'doc', s: 3, day: 4, note: '' };
    const e4 = END_TEXT.E4.body();

    showTitle(); G = newGame(); G.day = 4;
    G.ev.E_confess = { id: 'E_confess', method: 'doc', s: 3, day: 4, note: '' };
    const ctx4 = clarificationContext(0);
    G.day = 2;
    const ctx2 = clarificationContext(0);
    return { e2, e4, ctx4: ctx4.ids, ctx2: ctx2.ids };
  });
  check('e2-gapnote-with-police-and-coop',
    !/最该负责的那个人，还是没找到/.test(r26.e2) && /开盒的人和树洞运营都付出了代价/.test(r26.e2),
    { hasContradiction: /最该负责的那个人，还是没找到/.test(r26.e2) });
  check('e4-doxxback-with-coop-personal-account',
    /连同他自己的私人账号也一并注销了/.test(r26.e4) && !/三天后，他注销账号，在群里说了句对不起。/.test(r26.e4),
    { e4: r26.e4.slice(0, 140) });
  check('day4-clarification-includes-source-and-finance',
    r26.ctx4.includes('E_confess') && r26.ctx4.includes('E_coop') && r26.ctx4.includes('E_photo') &&
    r26.ctx4.includes('E_bank') && r26.ctx4.includes('E_cert') && r26.ctx4.includes('E_ledger') &&
    !r26.ctx4.includes('E_wall') && !r26.ctx4.includes('E_doxx') &&
    r26.ctx2.includes('E_bank') && !r26.ctx2.includes('E_confess') && !r26.ctx2.includes('E_photo'),
    { ctx4: r26.ctx4, ctx2: r26.ctx2 });

  const illAndTimer = await ev(async () => {
    showTitle(); G = newGame(); alive = true; G.day = 2; G.clock = t2m('10:00'); G.free = true;
    openApp('chat'); openChat('mom'); dmPush('mom', { t: '图', ill: 'canteenPhoto' });
    const ill = curFind('.m .bub .ill');
    zoomIll(ill);
    const zoomOpened = document.getElementById('illzoom').classList.contains('on');
    tick.on = true; tick.n = 2;
    await tick.step();
    const clockPausedDuringZoom = G.clock === t2m('10:00');
    await ui.notify({ app: 'chat', title: '测试', body: '大图应自动收起', auto: 300 });
    const closedByNotify = !document.getElementById('illzoom').classList.contains('on');
    zoomIll(curFind('.m .bub .ill'));
    const reOpened = document.getElementById('illzoom').classList.contains('on');
    const sayP = ui.say('陈禾', '测试大图收起');
    await new Promise(r => setTimeout(r, 220));
    const closedBySay = !document.getElementById('illzoom').classList.contains('on');
    document.getElementById('story').click();
    await new Promise(r => setTimeout(r, 80));
    document.getElementById('story').click();
    await sayP;

    const tid = regTimer(() => {}, 5000);
    const hadTimer = _timers.has(tid);
    clearRegTimer(tid);
    const clearedTimer = !_timers.has(tid);
    tick.stop();
    showTitle();
    return { zoomOpened, clockPausedDuringZoom, closedByNotify, reOpened, closedBySay, hadTimer, clearedTimer };
  });
  check('illzoom-pauses-tick-closes-on-overlay-and-clearRegTimer',
    illAndTimer.zoomOpened && illAndTimer.clockPausedDuringZoom && illAndTimer.closedByNotify &&
    illAndTimer.reOpened && illAndTimer.closedBySay && illAndTimer.hadTimer && illAndTimer.clearedTimer,
    illAndTimer);

  // R3 键盘操作：标题页 Tab 聚焦 #t-new 后 Enter 开始新局 + Escape 关闭大图 #illzoom
  try {
    await ev(() => { clearSave(); clearCk(); showTitle(); });
    await sleep(550);
    await ev(() => {
      window.focus();
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) {
        document.activeElement.blur();
      }
    });
    await page.keyboard.press('Tab');
    const kbTitleFocus = await ev(() => {
      const btn = document.getElementById('t-new');
      return {
        focusedNew: !!(document.activeElement && document.activeElement.id === 't-new'),
        activeId: document.activeElement ? document.activeElement.id : '',
        tabIndex: btn ? btn.tabIndex : -1
      };
    });
    await page.keyboard.press('Enter');
    await sleep(450);
    const kbTitleStarted = await ev(() => ({
      inTitle: !!document.querySelector('#title'),
      day: G && G.day,
      alive: !!alive,
      storyOn: document.getElementById('story').classList.contains('on')
    }));
    check('r3-keyboard-title-tab-enter',
      kbTitleFocus.focusedNew && kbTitleFocus.tabIndex >= 0 &&
      !kbTitleStarted.inTitle && kbTitleStarted.day === 0 && kbTitleStarted.alive && kbTitleStarted.storyOn,
      { kbTitleFocus, kbTitleStarted });

    await ev(() => {
      showTitle(); G = newGame(); alive = true; G.day = 2; G.free = true;
      openApp('chat'); openChat('mom'); dmPush('mom', { t: '图', ill: 'canteenPhoto' });
    });
    await sleep(450);
    const kbEscZoom = await ev(() => {
      const ill = curFind('.m .bub .ill');
      const opened = zoomIll(ill);
      const onBefore = document.getElementById('illzoom').classList.contains('on');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const onAfter = document.getElementById('illzoom').classList.contains('on');
      const izEmpty = !document.querySelector('#illzoom .iz').children.length;
      return { opened, onBefore, onAfter, izEmpty };
    });
    check('r3-keyboard-escape-closes-illzoom',
      kbEscZoom.opened && kbEscZoom.onBefore && !kbEscZoom.onAfter && kbEscZoom.izEmpty,
      kbEscZoom);
  } finally {
    await ev(() => {
      closeIllZoom();
      clearSave();
      clearCk();
      showTitle();
    }).catch(() => {});
  }
  await sleep(500);

  // vpInit <video> error fallback：移除 video 后 .vp.playing 跨微任务保持且可连续切换播放/暂停
  const vpFallback = await ev(async () => {
    showTitle(); G = newGame(); alive = true; G.day = 2; G.free = true;
    P.video = addPost('gua', {
      author: '江城校园新鲜事', time: '10-09 22:40', tag: '视频', tagCls: 'red',
      text: '视频回退测试', ill: 'videoCover', like: 100, share: 10, ev: 'E_video'
    });
    goHome(); openApp('gua');
    await new Promise(r => setTimeout(r, 150));
    const vp = curFind('.vp');
    const vid = vp && vp.querySelector('video');
    const hadVid = !!vid;
    if (vid) vid.dispatchEvent(new Event('error'));
    await new Promise(r => setTimeout(r, 120));
    const afterErr = {
      vidRemoved: !(vp && vp.querySelector('video')),
      playing: !!(vp && vp.classList.contains('playing')),
      paused: !!(vp && vp.classList.contains('paused'))
    };
    if (vp) vp.click();
    const afterClick1 = {
      playing: !!(vp && vp.classList.contains('playing')),
      paused: !!(vp && vp.classList.contains('paused'))
    };
    if (vp) vp.click();
    const afterClick2 = {
      playing: !!(vp && vp.classList.contains('playing')),
      paused: !!(vp && vp.classList.contains('paused'))
    };
    showTitle();
    return { hadVid, afterErr, afterClick1, afterClick2 };
  });
  check('vp-video-error-fallback-keeps-playing-and-toggles',
    vpFallback.hadVid &&
    vpFallback.afterErr.vidRemoved && vpFallback.afterErr.playing && !vpFallback.afterErr.paused &&
    !vpFallback.afterClick1.playing && vpFallback.afterClick1.paused &&
    vpFallback.afterClick2.playing && !vpFallback.afterClick2.paused,
    vpFallback);

  // 录屏横屏释放按住状态（小屏手机视图下可测 portraitBlock）
  if (W <= 480) {
    try {
      await ev(() => { showTitle(); G = newGame(); alive = true; G.day = 1; window.__recRes = null; ui.record({ ms: 5000 }).then(v => { window.__recRes = v; }); });
      await sleep(200);
      await ev(() => { const h = document.querySelector('#rec .hold'); if (h) h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
      await sleep(150);
      const beforeRot = await ev(() => document.getElementById('rec').classList.contains('recording'));
      await page.setViewport({ width: H, height: W, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await sleep(250);
      const afterRot = await ev(() => ({
        recording: document.getElementById('rec').classList.contains('recording'),
        btnText: (document.querySelector('#rec .hold') || {}).textContent || ''
      }));
      await page.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await sleep(150);
      await ev(() => { const c = document.querySelector('#rec .cancel'); if (c) c.click(); showTitle(); });
      check('record-portrait-block-releases-hold', beforeRot && !afterRot.recording && /继续按住/.test(afterRot.btnText), { beforeRot, afterRot });
    } finally {
      await page.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    }
  }

  /* ---------- 18. R4 非静音有声播控与退出清理 ---------- */
  try {
    const waitPlaying = async () => {
      for (let i = 0; i < 25; i++) {
        await sleep(60);
        if (await ev(() => !!(voiceEl && voiceEl.readyState >= 1 && !voiceEl.paused))) return true;
      }
      return false;
    };
    await ev(() => { showTitle(); G = newGame(); alive = true; meta.sound = true; saveMeta(); });
    // 18a. speak() 播放真实 MP3 且无叠音
    await ev(() => {
      speak('民警', '你这几张截图，证明不了是谁发的，也证明不了什么时候发的。');
      window.__firstAudio = voiceEl;
      window.__firstSrc = voiceEl ? voiceEl.src : '';
    });
    await waitPlaying();
    const sp1 = await ev(() => ({
      hasEl: !!voiceEl,
      isMp3: !!(voiceEl && voiceEl.src && voiceEl.src.startsWith('data:audio/mpeg')),
      paused: voiceEl ? voiceEl.paused : true,
      readyState: voiceEl ? voiceEl.readyState : 0,
      err: voiceEl && voiceEl.error ? voiceEl.error.code : null,
      domAudios: document.querySelectorAll('audio').length
    }));
    // 18b. 快速连续触发第二句 speak，只复用单个 voiceEl，不叠音
    await ev(() => { speak('民警', '你回去，用录屏或者时间戳把原页面固定下来，再来。'); });
    await waitPlaying();
    const sp2 = await ev(() => ({
      sameEl: voiceEl === window.__firstAudio,
      srcChanged: !!(voiceEl && voiceEl.src !== window.__firstSrc && voiceEl.src.startsWith('data:audio/mpeg')),
      paused: voiceEl ? voiceEl.paused : true,
      readyState: voiceEl ? voiceEl.readyState : 0,
      domAudios: document.querySelectorAll('audio').length
    }));
    await ev(() => { hush(); });
    const afterHush = await ev(() => ({ paused: voiceEl ? voiceEl.paused : null }));

    // 18c. ui.say 与 ui.call 触发播放并在推进后 hush
    const sayPromise = ev(() => ui.say('妈妈', '你那个手机，妈看着都心疼。'));
    await waitPlaying();
    const sayPlaying = await ev(() => ({ paused: voiceEl ? voiceEl.paused : true, isMp3: !!(voiceEl && voiceEl.src.startsWith('data:audio/mpeg')) }));
    await ev(() => { document.getElementById('story').click(); });
    await sleep(100);
    await ev(() => { document.getElementById('story').click(); });
    await sayPromise;
    const sayStopped = await ev(() => ({ paused: voiceEl ? voiceEl.paused : true }));

    const callPromise = ev(() => {
      G.day = 2; G.clock = t2m('08:30');
      return ui.call({ av: '妈', who: '妈妈', sub: '来电', script: [{ s: '妈妈', t: '你那个手机，妈看着都心疼。' }] });
    });
    await sleep(250);
    await ev(() => { const a = document.querySelector('#call .acc'); if (a) a.click(); });
    await waitPlaying();
    await sleep(280);
    const callPlaying = await ev(() => ({ paused: voiceEl ? voiceEl.paused : true, isMp3: !!(voiceEl && voiceEl.src.startsWith('data:audio/mpeg')) }));
    await ev(() => { const c = document.getElementById('call'); if (c) c.click(); });
    await callPromise;
    const callStopped = await ev(() => ({ paused: voiceEl ? voiceEl.paused : true }));

    // 18d. 设置页 #s2 关掉音效立即停播 voiceEl
    await ev(() => {
      speak('民警', '你这几张截图，证明不了是谁发的，也证明不了什么时候发的。');
    });
    await waitPlaying();
    const beforeMuteOff = await ev(() => ({ paused: voiceEl ? voiceEl.paused : true }));
    await ev(() => { G.free = true; openApp('set'); });
    await sleep(150);
    await ev(() => { const b = curFind('#s2'); if (b) b.click(); });
    const afterMuteOff = await ev(() => ({ sound: meta.sound, paused: voiceEl ? voiceEl.paused : true }));

    // 18e. 开启音效播音中，调用 showTitle() 与 endGame() 立即停播
    await ev(() => {
      meta.sound = true; saveMeta();
      speak('民警', '你这几张截图，证明不了是谁发的，也证明不了什么时候发的。');
    });
    await waitPlaying();
    const playingBeforeTitle = await ev(() => !(voiceEl && voiceEl.paused));
    await ev(() => { showTitle(); });
    const pausedAfterTitle = await ev(() => !!(voiceEl && voiceEl.paused));

    await ev(() => {
      G = newGame(); alive = true; meta.sound = true;
      speak('民警', '你这几张截图，证明不了是谁发的，也证明不了什么时候发的。');
    });
    await waitPlaying();
    const playingBeforeEnd = await ev(() => !(voiceEl && voiceEl.paused));
    await ev(() => { endGame('E1'); });
    await sleep(250);
    const pausedAfterEnd = await ev(() => !!(voiceEl && voiceEl.paused));
    await ev(() => { const b = document.querySelectorAll('#end .endbtns button')[1]; if (b) b.click(); });

    check('r4-audio-playback-single-element-and-cleanup',
      sp1.hasEl && sp1.isMp3 && !sp1.paused && sp1.readyState >= 1 && sp1.err === null && sp1.domAudios === 0 &&
      sp2.sameEl && sp2.srcChanged && !sp2.paused && sp2.readyState >= 1 && sp2.domAudios === 0 && afterHush.paused === true &&
      !sayPlaying.paused && sayPlaying.isMp3 && sayStopped.paused &&
      !callPlaying.paused && callPlaying.isMp3 && callStopped.paused &&
      !beforeMuteOff.paused && !afterMuteOff.sound && afterMuteOff.paused &&
      playingBeforeTitle && pausedAfterTitle && playingBeforeEnd && pausedAfterEnd,
      { sp1, sp2, afterHush, sayPlaying, sayStopped, callPlaying, callStopped, beforeMuteOff, afterMuteOff, playingBeforeTitle, pausedAfterTitle, playingBeforeEnd, pausedAfterEnd });
  } finally {
    await ev(() => {
      hush();
      meta.sound = false;
      saveMeta();
      showTitle();
    }).catch(() => {});
  }

    await ev(() => { showTitle(); });

    const failCount = results.filter(r => r.startsWith('FAIL')).length;
    console.log(results.join('\n'));
    console.log('FAILURES', failCount, 'ERRORS', errs.length); errs.slice(0, 10).forEach(e => console.log('  ', e));
    exitCode = (failCount || errs.length) ? 1 : 0;
  } finally {
    if (browser) await Promise.race([browser.close().catch(() => {}), sleep(1500)]);
  }
  process.exit(exitCode);
})().catch(async e => {
  console.error('FATAL', e);
  if (browser) await Promise.race([browser.close().catch(() => {}), sleep(1500)]);
  process.exit(1);
});
