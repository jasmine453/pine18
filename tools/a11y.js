/* 无障碍体检：状态栏对比度、触控热区、横向溢出。只报不达标项，全部达标时打印一行汇总。
   用法：node tools/a11y.js [宽 高]   默认 390 844；小屏用 node tools/a11y.js 320 568
   状态栏对比度按 WCAG AA：14px/600 的正文级文字要 4.5:1。
   触控热区按 44×44：量的是「真实可点范围」，用 elementFromPoint 向四周扫描，伪元素外扩也算数。
   横向溢出：元素自身 scrollWidth 超过 clientWidth 就算；有 ::before 装饰或热区外扩的除外。 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844);
const url = 'file://' + path.resolve(__dirname, '..', 'pine18.html');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errs = [];
const fails = [];
const note = (name, ok, info) => { if (!ok) fails.push(name + '  ' + JSON.stringify(info)); };

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await browser.newPage();
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('pine18_meta_v1', JSON.stringify({ endings: {}, sound: false })); } catch (e) {} });
  await p.goto(url); await sleep(900);

  /* 截一小块，在页面里用 canvas 解码，返回中位/10%/90% 亮度 */
  const patch = async (x, y, w, h) => {
    const b64 = await p.screenshot({ clip: { x, y, width: w, height: h }, encoding: 'base64' });
    return await p.evaluate(async (b64) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const lum = (r, gg, b) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b); };
      const ls = []; for (let i = 0; i < d.length; i += 4) ls.push(lum(d[i], d[i + 1], d[i + 2]));
      ls.sort((a, b) => a - b);
      return { med: ls[ls.length >> 1], lo: ls[Math.floor(ls.length * 0.1)], hi: ls[Math.floor(ls.length * 0.9)] };
    }, b64);
  };
  const lum = (c) => { const m = c.match(/[\d.]+/g); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(+m[0]) + 0.7152 * f(+m[1]) + 0.0722 * f(+m[2]); };
  const ratio = (a, b) => { const hi = Math.max(a, b), lo = Math.min(a, b); return +((hi + 0.05) / (lo + 0.05)).toFixed(2); };
  /* 状态栏文字两侧之间那块纯背景，取最不利的一侧算对比度 */
  const sbCheck = async (label) => {
    const color = await p.evaluate(() => getComputedStyle(document.getElementById('statusbar')).color);
    const bg = await patch(Math.round(W * 0.28), 22, Math.round(W * 0.36), 24);
    const lt = lum(color);
    const worst = ratio(lt, lt > bg.med ? bg.hi : bg.lo);
    note('状态栏对比度 ' + label, worst >= 4.5, { color, worst });
    return worst;
  };
  const fresh = () => p.evaluate(() => { showTitle(); G = newGame(); alive = true; });

  /* ---------- A. 状态栏对比度 ---------- */
  const sb = {};
  await fresh(); await sleep(400); sb.title = await sbCheck('标题页');
  const keys = await p.evaluate(() => Object.keys(SCENES));
  for (const k of keys) {
    await fresh();
    await p.evaluate((k) => { view.reset(); view.show(sceneEl(k)); }, k); await sleep(700);
    await p.evaluate(() => { window.__say = ui.say('测试', '这是一句用于测量状态栏对比度的台词。', {}); });
    await sleep(800); sb['场景-' + k] = await sbCheck('场景 ' + k + '（对白遮罩）');
    await p.evaluate(() => { document.getElementById('story').click(); }); await sleep(180);
    await p.evaluate(() => { document.getElementById('story').click(); }); await sleep(250);
    await p.evaluate(() => { window.__ch = ui.choice({ title: '测量', opts: [{ t: '甲' }, { t: '乙' }] }); });
    await sleep(600); sb['弹窗-' + k] = await sbCheck('场景 ' + k + '（弹窗）');
    await p.evaluate(() => { document.querySelector('#modal .opt').click(); }); await sleep(400);
    await p.evaluate(() => { try { ui.hideStory(); } catch (e) {} });
  }
  await fresh();
  await p.evaluate(() => { view.reset(); view.show(h('<div style="position:absolute;inset:0;background:#07080d"></div>')); }); await sleep(500);
  await p.evaluate(() => { window.__say = ui.say('', '你的旧手机用了四年半。', { heavy: true }); });
  await sleep(900); sb['序章黑屏'] = await sbCheck('序章黑屏');
  await p.evaluate(() => { document.getElementById('story').click(); }); await sleep(180);
  await p.evaluate(() => { document.getElementById('story').click(); }); await sleep(250);
  await p.evaluate(() => { try { ui.hideStory(); } catch (e) {} });

  await fresh();
  await p.evaluate(() => { view.reset(); view.show(sceneEl('dormnight')); }); await sleep(500);
  await p.evaluate(() => { window.__cl = ui.call({ av: '妈', who: '妈妈', sub: '来电', bg: '#d9607a', script: [{ s: '妈妈', t: '禾禾，你在哪？' }, { me: '我在宿舍。' }, { pick: [{ t: '我没事。' }, { t: '我有点怕。' }] }, { s: '妈妈', t: '别一个人扛。' }] }); });
  await sleep(800); sb['来电'] = await sbCheck('来电');
  await p.evaluate(() => document.querySelector('#call .acc').click()); await sleep(800); sb['通话中'] = await sbCheck('通话中');
  await p.evaluate(() => document.getElementById('call').click()); await sleep(500);
  await p.evaluate(() => document.getElementById('call').click()); await sleep(600); sb['通话选项'] = await sbCheck('通话选项');
  await p.evaluate(() => document.querySelector('#call .opts button').click()); await sleep(500);
  await p.evaluate(() => document.getElementById('call').click()); await sleep(1400);

  await p.evaluate(() => { window.__rc = ui.record({}); }); await sleep(800); sb['存证'] = await sbCheck('存证录制');
  await p.evaluate(() => document.querySelector('#rec .cancel').click()); await sleep(400);
  await p.evaluate(() => { window.__pr = ui.process('时间戳固定', '正在生成可信时间戳', 900); }); await sleep(400); sb['保全'] = await sbCheck('证据保全');
  await sleep(900);
  await p.evaluate(() => { window.__br = breatheScene(); }); await sleep(1500); sb['深呼吸'] = await sbCheck('深呼吸');
  await p.evaluate(() => document.getElementById('rec').click()); await sleep(600);
  await p.evaluate(() => { window.__ps = pressureScene(1); }); await sleep(900); sb['高压红'] = await sbCheck('高压红屏');
  await p.evaluate(() => document.getElementById('pressure').click()); await sleep(900); sb['高压黑'] = await sbCheck('高压黑屏');
  await p.evaluate(() => document.getElementById('pressure').click()); await sleep(700);
  await p.evaluate(() => { window.__dc = ui.dayCard({ d: '10月8日 周四', title: '第一天', sub: '你只是想把手机买回来。' }); });
  await sleep(1200); sb['日卡'] = await sbCheck('每日过场');
  await p.evaluate(() => document.getElementById('daycard').click()); await sleep(900);
  await p.evaluate(() => { const E = END_TEXT.E1; window.__en = ui.ending({ tag: E.tag, title: E.title, body: E.body(), good: E.good, hint: E.hint }); });
  await sleep(1300); sb['结局'] = await sbCheck('结局页');
  await p.evaluate(() => { const b = document.querySelectorAll('#end .endbtns button'); if (b.length) b[b.length - 1].click(); });
  await sleep(800);

  /* ---------- B. 触控热区 ---------- */
  const hitScan = (label) => p.evaluate((label) => {
    const sel = 'button, .opt, .btn, .app-ic, .ci, .cb, .tab, .reply-opts button, .app-b [data-act], .back, .hold, .cancel, .acc, .dec, .endbtns button, .ck button, .skip';
    const bad = [], seen = new Set();
    const hit = (e, x, y) => { if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false; const h = document.elementFromPoint(x, y); return !!(h && (h === e || e.contains(h))); };
    document.querySelectorAll(sel).forEach(e => {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (e.closest('.view-leaving')) return;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (!hit(e, cx, cy)) return; /* 被整屏层盖住的旧页元素不算 */
      const key = e.className + '|' + Math.round(r.width) + 'x' + Math.round(r.height) + '|' + (e.textContent || '').trim().slice(0, 8);
      if (seen.has(key)) return; seen.add(key);
      const ext = (side) => { for (let d = 1; d <= 14; d++) { const x = side === 'left' ? r.left - d : side === 'right' ? r.right + d : cx; const y = side === 'top' ? r.top - d : side === 'bottom' ? r.bottom + d : cy; if (!hit(e, x, y)) return d - 1; } return 14; };
      const t = ext('top'), b = ext('bottom'), l = ext('left'), rr = ext('right');
      const ew = Math.round(r.width) + l + rr, eh = Math.round(r.height) + t + b;
      if (ew >= 44 && eh >= 44) return;
      bad.push({ t: (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 12) || e.className, cls: (e.className || '').toString().slice(0, 24), box: Math.round(r.width) + 'x' + Math.round(r.height), eff: ew + 'x' + eh });
    });
    return { label, bad };
  }, label);

  /* ---------- C. 横向溢出 ---------- */
  const overflowScan = (label) => p.evaluate((label) => {
    const bad = [], seen = new Set();
    const vis = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0; };
    document.querySelectorAll('#view *, #home *, #modal *, #story *, #end *, #rec *, #call *, #title *, #daycard *').forEach(e => {
      if (!vis(e)) return;
      if (e.closest('.view-leaving')) return;
      const cs = getComputedStyle(e);
      const box = e.getBoundingClientRect();
      const pr = parseFloat(cs.paddingRight) || 0, pl = parseFloat(cs.paddingLeft) || 0;
      /* 判据一：在流子元素的右边界越过内容区（伪元素外扩不会造成可见溢出，所以这条不看伪元素） */
      let maxRight = -Infinity;
      for (const c of e.children) {
        const ccs = getComputedStyle(c);
        if (ccs.position === 'absolute' || ccs.position === 'fixed') continue;
        if (ccs.display === 'none' || ccs.visibility === 'hidden') continue;
        const cr = c.getBoundingClientRect();
        if (cr.width > 0) maxRight = Math.max(maxRight, cr.right);
      }
      const over1 = maxRight > box.right - pr + 1;
      /* 判据二：scrollWidth 溢出，但排除「绝对定位伪元素把 scrollWidth 撑大」的情况 */
      let absPseudo = false;
      try { for (const ps of ['::before', '::after']) { const s = getComputedStyle(e, ps); if (s.content !== 'none' && (s.position === 'absolute' || s.position === 'fixed')) absPseudo = true; } } catch (err) {}
      const over2 = cs.overflowX === 'visible' && e.scrollWidth > e.clientWidth + 1 && !absPseudo;
      if (!over1 && !over2) return;
      const k = (e.className || '') + '|' + (over1 ? 'child' : 'scroll');
      if (seen.has(k)) return; seen.add(k);
      bad.push({ t: (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 22), cls: (e.className || '').toString().slice(0, 22), sw: over2 ? e.scrollWidth : Math.round(maxRight), cw: over2 ? e.clientWidth : Math.round(box.right - pr), why: over1 ? '子元素越界' : 'scrollWidth' });
    });
    return { label, bad };
  }, label);

  const hits = [], over = [];
  await fresh(); await sleep(300);
  await p.evaluate(() => { G.day = 1; G.cp = 'd1:free'; G.free = true; G.ap = 3; G.apMax = 3; set('boxOpen', true); set('bookOpen', true); set('diaryOpen', true); goHome(); });
  await sleep(700);
  hits.push(await hitScan('首页')); over.push(await overflowScan('首页'));
  for (const app of ['wall', 'gua', 'chat', 'box', 'book', 'diary', 'set']) {
    await p.evaluate(a => { goHome(); openApp(a); }, app); await sleep(700);
    hits.push(await hitScan('App ' + app)); over.push(await overflowScan('App ' + app));
  }
  await p.evaluate(() => { goHome(); openApp('wall'); }); await sleep(500);
  await p.evaluate(() => { const all = G.posts.wall.concat(G.posts.gua).filter(x => !x.deleted && x.ev); if (all.length) openPost(all[0].id); });
  await sleep(700); hits.push(await hitScan('帖子详情')); over.push(await overflowScan('帖子详情'));
  await p.evaluate(() => { goHome(); openApp('chat'); }); await sleep(500);
  await p.evaluate(() => openChat('mom')); await sleep(600); hits.push(await hitScan('聊天')); over.push(await overflowScan('聊天'));
  await p.evaluate(() => { window.__rc = ui.record({}); }); await sleep(700); hits.push(await hitScan('存证')); over.push(await overflowScan('存证'));
  await p.evaluate(() => document.querySelector('#rec .cancel').click()); await sleep(400);
  await p.evaluate(() => { window.__cl = ui.call({ av: '妈', who: '妈妈', sub: '来电', bg: '#d9607a', script: [{ s: '妈妈', t: '在吗？' }] }); });
  await sleep(700); hits.push(await hitScan('来电')); over.push(await overflowScan('来电'));
  await p.evaluate(() => document.querySelector('#call .acc').click()); await sleep(600); hits.push(await hitScan('通话中'));
  await p.evaluate(() => document.getElementById('call').click()); await sleep(500);
  await p.evaluate(() => document.getElementById('call').click()); await sleep(1200);
  await p.evaluate(() => { showTitle(); G = newGame(); alive = true; G.day = 1; G.loc = '宿舍 · 深夜'; ui.say('内心', '这是一句比较长的台词，用来检查对白面板在窄屏上会不会横向溢出，或者把文字挤到屏幕外面去。', { cls: 'self' }); });
  await sleep(1200); over.push(await overflowScan('对白'));
  await p.evaluate(() => { document.getElementById('story').click(); }); await sleep(150);
  await p.evaluate(() => { document.getElementById('story').click(); }); await sleep(250);
  await p.evaluate(() => { ui.choice({ title: '在评论区说点什么', opts: [{ t: '「手机是我兼职挣的钱买的，和助学金无关。」' }, { t: '「你们了解过情况吗？就在这里定罪。」' }, { t: '「再骂我就报警。」' }, { t: '「你们是不是有病？关你们什么事。」', d: '骂回去' }] }); });
  await sleep(700); over.push(await overflowScan('选择弹窗')); hits.push(await hitScan('选择弹窗'));
  await p.evaluate(() => { document.querySelector('#modal .opt').click(); }); await sleep(400);
  await p.evaluate(() => { const E = END_TEXT.E2; window.__en = ui.ending({ tag: E.tag, title: E.title, body: E.body(), good: E.good, hint: E.hint }); });
  await sleep(1300); hits.push(await hitScan('结局页')); over.push(await overflowScan('结局页'));
  await p.evaluate(() => { const b = document.querySelectorAll('#end .endbtns button'); if (b.length) b[b.length - 1].click(); });
  await sleep(700);

  hits.forEach(h => h.bad.forEach(b => fails.push('触控热区 ' + h.label + ' ' + b.cls + ' ' + b.box + ' → 有效 ' + b.eff + ' "' + b.t + '"')));
  over.forEach(o => o.bad.forEach(b => fails.push('横向溢出 ' + o.label + ' ' + b.cls + ' sw=' + b.sw + ' cw=' + b.cw + ' "' + b.t + '"')));

  const sbMin = Math.min(...Object.values(sb));
  console.log('视口 ' + W + '×' + H);
  console.log('状态栏对比度：' + Object.keys(sb).length + ' 个状态，最低 ' + sbMin + ':1');
  console.log('触控热区：' + hits.length + ' 个状态，共 ' + hits.reduce((a, h) => a + h.bad.length, 0) + ' 处不达标');
  console.log('横向溢出：' + over.length + ' 个状态，共 ' + over.reduce((a, o) => a + o.bad.length, 0) + ' 处');
  if (fails.length) { console.log('\n不达标明细：'); fails.forEach(f => console.log('  ' + f)); }
  console.log('\n' + (fails.length ? 'FAILURES ' + fails.length : 'ALL CLEAR') + '  页面报错 ' + errs.length);
  errs.slice(0, 10).forEach(e => console.log('  ', e));
  await Promise.race([browser.close(), sleep(1500)]);
  process.exit(fails.length || errs.length ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
