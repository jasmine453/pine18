/* 刷新真实剧情断点，核对选择、结算、图片与横屏暂停。
   用法：node tools/resume.js [宽 高]；截图保存在系统临时目录。 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
const os = require('os');
const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844);
const url = 'file://' + path.resolve(__dirname, '..', 'pine18.html');
const shots = path.join(os.tmpdir(), 'pine18-resume-' + W);
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let browser;
const errors = [];
let checks = 0;

(async () => {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true
  });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, isMobile: true, hasTouch: true });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  const ev = (fn, ...args) => page.evaluate(fn, ...args);
  const check = (name, ok, info) => {
    checks++;
    console.log((ok ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(info || {}));
    if (!ok) throw new Error(name);
  };
  const shot = name => page.screenshot({ path: path.join(shots, name + '.png'), captureBeyondViewport: false });
  const click = selector => ev(s => document.querySelector(s)?.click(), selector);
  const reload = async () => {
    await page.reload();
    await page.waitForSelector('#t-cont:not([disabled])');
    await click('#t-cont');
  };
  const seed = async (day, cp = '', clock = 470, variant = '') => {
    await ev((day, cp, clock, variant) => {
      showTitle(); clearSave(); clearCk(); G = newGame(); startRun();
      Object.assign(G, { day, cp, clock, ap: 3, apMax: 3, free: cp.endsWith(':free') });
      G.flags = { boxOpen: true, bookOpen: true, shieldOpen: true, honest: true };
      if (day === 4 && cp === 'd4:free') {
        if (variant !== 'media') sched('11:00', 'd4_1100');
        sched('14:00', 'd4_1400');
        if (variant === 'legacy') {
          dmPush('xw', { t: '禾禾' });
          set('cs_k_d4_xw_0', 1);
          G.sched[0].done = true;
        }
      }
      if (day === 1 && cp === 'd1:free') {
        P.wall = addPost('wall', {
          author: '匿名', time: '10-09 20:47', text: '贫困生用菠萝18',
          ill: 'canteenPhoto', ev: 'E_wall', delAt: '22:00', delDay: 1
        });
        sched('22:00', 'd1_2200');
      }
      if (day === 2 && variant === 'fastfinish') {
        sched('16:00', 'd2_1600'); sched('20:30', 'd2_2030');
      }
      if (variant === 'legacy') { delete G.storyProgress; delete G.presentation; }
      save();
      localStorage.setItem(META_KEY, JSON.stringify({ sound: false, endings: {} }));
    }, day, cp, clock, variant);
    await reload();
  };
  const state = () => ev(() => ({
    free: G.free, busy: busyN, day: G.day, cp: G.cp,
    story: !!slots.story,
    card: document.querySelector('#daycard').classList.contains('on'),
    notif: document.querySelector('#notif').classList.contains('on'),
    modal: document.querySelector('#modal').classList.contains('on'),
    call: document.querySelector('#call').classList.contains('on'),
    ring: document.querySelector('#call').classList.contains('ring'),
    reply: !!curFind('.reply-opts:not([data-pend]) button'),
    title: document.querySelector('#modal h2')?.textContent
  }));
  /* 只点击实际等待输入的界面；以墙钟截止，挂住时保留当前画面。 */
  const drive = async (until, timeout = 65000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await ev(until)) return;
      const st = await state();
      if (await ev(until)) return;
      if (st.call) {
        if (st.ring) await click('#call .acc');
        else if (await ev(() => !!document.querySelector('#call .opts button'))) await click('#call .opts button');
        else await click('#call');
      } else if (st.modal) await click('#modal .opt:not([disabled]), #modal .foot .btn');
      else if (st.reply) await ev(() => curFind('.reply-opts:not([data-pend]) button').click());
      else if (st.story) await click('#story');
      else if (st.notif) await click('#notif');
      else if (st.card) await click('#daycard');
      await sleep(110);
    }
    await shot('timeout');
    throw new Error('断点未走通：' + JSON.stringify(await state()));
  };
  const free = () => G.free && busyN === 0 && !slots.story && !document.querySelector('#notif.on');
  const replies = () => !!curFind('.reply-opts:not([data-pend]) button');

  await seed(1);
  await drive(replies);
  const first = await ev(() => ({
    opts: [...curFind('.reply-opts').children].map(b => b.textContent),
    forwarded: G.dms.xw.msgs.some(m => m.quot),
    images: G.dms.xw.msgs.filter(m => m.ill).length,
    oldReply: G.dms.xw.msgs.some(m => m.t === '哈哈我好丑')
  }));
  check('opening-asks-before-identifying', first.opts[0] === '什么东西？发我看看。' && !first.forwarded, first);
  check('opening-has-no-preloaded-photo-or-old-reply', first.images === 0 && !first.oldReply, first);
  check('old-opening-photo-migrates-without-losing-evidence', await ev(() => {
    const old = newGame();
    old.dms.xw = { msgs: [
      { first: true, tm: '10-08 18:52', k: 0, ill: 'canteenPhoto', ev: 'E_photo' },
      { me: true, tm: '10-08 18:53', k: 0, t: '哈哈我好丑' },
      { quot: '江理树洞', ill: 'canteenPhoto', t: '你看这条。' }
    ] };
    old.ev.E_photo = { id: 'E_photo', method: 'ts', s: 3, day: 1 };
    const fixed = normalizeG(old);
    return fixed.dms.xw.msgs.length === 1 && fixed.dms.xw.msgs[0].ev === 'E_photo' && fixed.ev.E_photo.s === 3;
  }));
  await shot('opening-question');
  await reload();
  await drive(replies);
  check('opening-choice-survives-refresh', await ev(() => curFind('.reply-opts button').textContent === '什么东西？发我看看。'));
  await ev(() => curFind('.reply-opts button').click());
  await drive(replies);
  const reveal = await ev(() => ({
    options: [...curFind('.reply-opts').children].map(b => b.textContent),
    forward: G.dms.xw.msgs.filter(m => m.quot).map(m => ({ image: m.ill, quote: m.quot })),
    asked: G.dms.xw.msgs.filter(m => m.me && m.t === '什么东西？发我看看。').length
  }));
  check('photo-precedes-recognition', reveal.options[0] === '这不是我吗？谁发的？' && reveal.forward.length === 1 && !!reveal.forward[0].image && reveal.asked === 1, reveal);
  const photoBounds = await ev(() => {
    const app = view.cur, image = app.querySelector('.msgs .m:last-child .ill').getBoundingClientRect();
    const reading = app.querySelector('.app-b').getBoundingClientRect();
    const choices = app.querySelector('.reply-opts').getBoundingClientRect();
    return { imageTop: image.top, imageBottom: image.bottom, readingTop: reading.top, choicesTop: choices.top, readingBottom: reading.bottom };
  });
  check('forwarded-photo-visible-above-choices', photoBounds.imageTop >= photoBounds.readingTop - 1 && photoBounds.imageBottom <= photoBounds.choicesTop && photoBounds.readingBottom <= photoBounds.choicesTop + 1, photoBounds);
  await shot('opening-photo');
  await reload();
  await drive(replies);
  await ev(() => curFind('.reply-opts button').click());
  await drive(free);
  check('opening-refresh-keeps-one-post-and-forward', await ev(() => G.posts.wall.filter(p => p.ev === 'E_wall').length === 1 && G.dms.xw.msgs.filter(m => m.quot).length === 1));
  await shot('first-day-home');
  await click('.app-ic[data-app="set"]');
  check('settings-removes-how-to-play', await ev(() => !curFind('.help-note') && !view.cur.textContent.includes('怎么玩') && !!curFind('#s2') && !!curFind('#s3')));
  await shot('settings-clean');
  await ev(() => curFind('.back').click());
  await click('.app-ic[data-app="box"]');
  const earlyBox = await ev(() => view.cur.textContent);
  check('evidence-box-withholds-undiscovered-answers', !/晓雯的承认|树洞与营销号合作|开盒帖|母亲收入证明/.test(earlyBox));
  await shot('evidence-before-reveal');
  await ev(() => curFind('.back').click());
  await click('.app-ic[data-app="wall"]');
  await ev(() => curFind('[data-act="cap"]').click());
  await page.waitForSelector('#modal .opt');
  await ev(() => document.querySelectorAll('#modal .opt')[2].click());
  await drive(() => !!G.ev.E_wall && busyN === 0);
  await ev(() => curFind('.back').click());
  const currentHome = await ev(() => ({
    ap: G.ap, heading: curFind('.todo .l').textContent,
    clock: curFind('.clock').textContent, expectedClock: hhmm(G.clock),
    todo: curFind('#todotext').textContent, chain: chainAll(),
    meter: curFind('#meters .ev b').textContent
  }));
  check('back-refreshes-home-action-clock-task-and-evidence', currentHome.ap === 2 && currentHome.heading.includes('2 件事') && currentHome.clock === currentHome.expectedClock && currentHome.todo.includes('食堂照片') && currentHome.meter === currentHome.chain + '%', currentHome);
  await shot('home-after-timestamp');
  await click('.app-ic[data-app="wall"]');
  await ev(() => curFind('[data-act="rep"]').click());
  await drive(() => document.querySelector('#modal h2')?.textContent === '举报通过');
  await click('#modal .opt');
  await drive(free);
  await ev(() => curFind('.back').click());
  await click('.app-ic[data-app="chat"]');
  await click('.ci[data-id="tree"]');
  check('removed-post-offers-retention-not-deletion', await ev(() => curFind('.reply-opts button').textContent.includes('保留投稿记录')));
  await ev(() => curFind('.reply-opts button').click());
  await drive(free);
  check('operator-inherits-platform-removal', await ev(() => F('treeKeep') && !G.dms.tree.msgs.some(m => m.t === '22 点前会处理')));
  await ev(() => {
    goHome(); endFree();
  });
  await drive(() => document.querySelector('#modal .judge'));
  const firstNight = await ev(() => document.querySelector('#modal').textContent);
  check('timestamp-night-summary-matches-method', firstNight.includes('原帖和发布时间都留住了') && !firstNight.includes('单张截图只能算'));

  await seed(4, 'd4:free', 659);
  await page.waitForFunction("G.dms.xw?.msgs.some(m=>m.t==='禾禾')", { timeout: 20000 });
  const running = await ev(() => JSON.parse(localStorage.getItem(SAVE_KEY)).sched[0]);
  check('event-saves-running-not-done', running.running && !running.done, running);
  await reload();
  await drive(replies);
  check('timed-chat-refresh-reaches-choice', await ev(() => G.dms.xw.msgs.filter(m => m.t === '禾禾').length === 1 && curFind('.reply-opts').children.length === 3));
  await shot('confession-choice');
  await ev(() => curFind('.reply-opts button').click());
  await page.waitForFunction('G.flags.confess===1 && G.mental===70');
  await reload();
  await drive(free);
  const confession = await ev(() => ({
    mental: G.mental, evidence: G.ev.E_confess?.s,
    event: G.sched[0], responses: G.dms.xw.msgs.filter(m => m.t === '禾禾，谢谢你').length,
    choices: G.dms.xw.msgs.filter(m => m.me).length
  }));
  check('choice-consequence-refresh-once', confession.mental === 70 && confession.evidence === 3 && confession.event.done && !confession.event.running && confession.responses === 1 && confession.choices === 1, confession);
  await shot('confession-complete');

  await seed(4, '', 470);
  await drive(() => !!G.ev.E_income);
  const incomeBefore = await ev(() => ({ mental: G.mental, support: G.support, heat: G.heat }));
  await reload();
  await drive(() => document.querySelector('#modal h2')?.textContent === '这件事你打算怎么说');
  const incomeAfter = await ev(() => ({
    mental: G.mental, support: G.support, heat: G.heat,
    posts: G.posts.gua.filter(p => p.ev === 'E_income').length,
    post: view.cur.dataset.postId,
    expectedPost: P.income.id
  }));
  check('intro-refresh-keeps-consequence-and-notification-target', incomeAfter.mental === incomeBefore.mental && incomeAfter.support === incomeBefore.support && incomeAfter.heat === incomeBefore.heat && incomeAfter.posts === 1 && incomeAfter.post === incomeAfter.expectedPost, { incomeBefore, incomeAfter });
  await click('#modal .opt');
  await page.waitForFunction('G.support===4 && G.mental===67');
  await reload();
  await drive(free);
  check('intro-response-refresh-does-not-repeat-reward', await ev(() => G.support === 4 && G.mental === 67 && G.posts.gua.filter(p => p.ev === 'E_income').length === 1));

  await seed(2);
  await drive(() => document.querySelector('#call').classList.contains('ring'));
  await click('#call .acc');
  await page.waitForFunction("document.querySelector('#call .cap').textContent.includes('禾禾，你跟妈说实话。')");
  await sleep(300);
  await click('#call');
  await page.waitForFunction("document.querySelector('#call .cap').textContent.includes('那个手机')");
  await reload();
  await page.waitForFunction("document.querySelector('#call .cap')?.textContent.includes('那个手机')", { timeout: 10000 });
  check('call-refresh-keeps-current-line-and-answer', await ev(() => !document.querySelector('#call').classList.contains('ring')));
  await drive(() => !!document.querySelector('#call .opts button'));
  await shot('call-options');
  await click('#call .opts button');
  await drive(() => G.flags.momCalm === 1);
  await reload();
  await drive(free);
  check('call-choice-refresh-keeps-one-reward', await ev(() => G.mental === 80 && G.flags.momCalm === 1));

  check('unrequested-aid-does-not-mark-complete', await ev(() => !G.storyProgress['aid-result']));
  check('legacy-empty-aid-record-migrates', await ev(() => {
    const old = newGame(); old.flags.aidApplied = true;
    old.storyProgress['aid-result'] = { done: true, steps: {}, value: null };
    return !normalizeG(old).storyProgress['aid-result'];
  }));
  await ev(() => { tick.stop(); G.day = 3; G.cp = 'd3:free'; openApp('box'); });
  await ev(() => curFind('#aidBtn').click());
  await drive(() => G.flags.aidApplied && busyN === 0);
  const beforeAid = await ev(() => G.mental);
  await ev(() => { G.day = 4; G.cp = ''; G.free = false; G.sched = []; safeSave(); });
  await reload();
  await drive(() => G.flags.legalAid);
  await reload();
  await drive(() => G.storyProgress['aid-result']?.done);
  const aidResult = await ev(() => ({
    mental: G.mental, approved: G.flags.legalAid,
    messages: G.dms.aid.msgs.length,
    final: G.dms.aid.msgs.filter(m => m.t === '以后要公证，在存证里选「公证」就行，不收费。').length
  }));
  check('later-aid-approval-refresh-completes-once', aidResult.approved && aidResult.mental === beforeAid + 4 && aidResult.messages === 4 && aidResult.final === 1, aidResult);
  await drive(free);
  await ev(() => openApp('box'));
  check('approved-aid-shows-free-notary', await ev(() => curFind('.app-b').textContent.includes('已通过：公证免费')));

  await seed(4, 'd4:free', 659, 'legacy');
  await drive(replies);
  check('legacy-incomplete-event-recovers', await ev(() => G.dms.xw.msgs.filter(m => m.t === '禾禾').length === 1 && G.sched[0].running && !G.sched[0].done));
  await ev(() => curFind('.reply-opts button').click());
  await drive(free);
  check('legacy-incomplete-event-finishes', await ev(() => !!G.ev.E_confess && G.sched[0].done && G.mental === 70));

  await seed(4, 'd4:free', 659);
  await drive(replies);
  await ev(() => curFind('.reply-opts').children[2].click());
  await drive(free);
  check('cutting-contact-keeps-received-admission', await ev(() => F('cutoff') && G.ev.E_confess?.s === 3 && G.dms.xw.msgs.some(m => m.t === '那条……是我投的')));
  await reload();
  await drive(free);
  check('cutoff-evidence-survives-refresh', await ev(() => F('cutoff') && !!G.ev.E_confess));
  check('old-cutoff-recovers-received-admission', await ev(() => {
    const old = newGame(); old.flags.cutoff = 1;
    old.dms.xw = { msgs: [{ t: '那条……是我投的' }] };
    const fixed = normalizeG(old);
    return fixed.ev.E_confess?.s === 3 && fixed.flags.confess === 1;
  }));

  await seed(4, 'd4:free', 839, 'media');
  await drive(replies);
  await ev(() => curFind('.reply-opts').children[1].click());
  await drive(() => document.querySelector('#modal h2')?.textContent === '参加专访？');
  check('asking-price-does-not-accept-interview', await ev(() => !F('media')));
  await reload();
  await drive(() => document.querySelector('#modal h2')?.textContent === '参加专访？');
  check('interview-confirmation-resumes-without-repeating-offer', await ev(() => !F('media') && G.dms.tree.msgs.filter(m => m.t === '对，先签个协议').length === 1));
  await ev(() => document.querySelectorAll('#modal .opt')[1].click());
  await drive(free);
  check('interview-can-be-declined-after-asking-price', await ev(() => !F('media') && F('noMedia')));

  await seed(4, 'd4:free', 470);
  await ev(() => {
    ['E_ledger', 'E_grant', 'E_bank', 'E_parttime'].forEach(id => addEv(id, 'doc'));
    refreshHome();
  });
  check('upcoming-events-do-not-look-finished', await ev(() => curFind('#todotext').textContent === '今天还有消息。'));
  await click('#sleep');
  check('sleep-guard-agrees-with-upcoming-task', await ev(() => document.querySelector('#modal h2').textContent === '今天还没完' && G.free));

  await seed(2, 'd2:free', 670, 'fastfinish');
  await click('#sleep');
  await drive(() => document.querySelector('#modal .judge'));
  const messageTimes = await ev(() => ({ teacher: G.dms.fd.msgs.filter(m => m.t).map(m => m.tm), stranger: G.dms.str.msgs.filter(m => m.t).map(m => m.tm) }));
  check('ending-day-advances-each-event-clock', messageTimes.teacher.every(t => t === '16:00') && messageTimes.stranger.every(t => t === '20:30'), messageTimes);

  await ev(() => {
    showTitle(); G = newGame(); startRun(); G.day = 2;
    window.__noticePost = addPost('gua', { author: '匿名', text: '通知对应的帖子', ev: 'E_rumor' }).id;
    ui.notify({ app: 'gua', postId: window.__noticePost, title: '瓜田', body: '新帖子' });
  });
  await click('#notif');
  check('notification-opens-corresponding-post', await ev(() => view.cur.dataset.postId === window.__noticePost));
  await ev(() => { ui.notify({ app: 'sys', title: '警情通报', body: '通知图标检查' }); });
  check('system-notification-has-real-icon', await ev(() => !!document.querySelector('#notif .ico svg') && !document.querySelector('#notif').textContent.includes('undefined')));
  await click('#notif');

  const composeSupports = [];
  for (const relevant of [false, true]) {
    await ev(() => {
      showTitle(); G = newGame(); startRun();
      Object.assign(G, { day: 2, free: true, ap: 3, apMax: 3 });
      set('canPost', true);
      ['E_wall', 'E_photo', 'E_video'].forEach(id => addEv(id, 'ts'));
      ['E_grant', 'E_bank', 'E_parttime'].forEach(id => addEv(id, 'doc'));
      openApp('gua');
    });
    await ev(() => curFind('#compose').click());
    await click('#modal .opt');
    await page.waitForSelector('#modal .cb');
    await ev(relevant => {
      const boxes = [...document.querySelectorAll('#modal .cb')];
      boxes.slice(relevant ? 3 : 0, relevant ? 6 : 3).forEach(b => b.click());
      document.querySelector('#modal [data-x="1"]').click();
    }, relevant);
    await drive(() => document.querySelector('#modal h2')?.textContent === '已发布');
    composeSupports.push(await ev(() => G.support));
  }
  check('clarification-values-answering-evidence-over-allegation-copies', composeSupports[1] > composeSupports[0] + 10, composeSupports);

  await seed(5);
  await drive(() => document.querySelector('#modal h2')?.textContent === '最后');
  check('final-afternoon-uses-afternoon-clock', await ev(() => G.clock === t2m('15:12') && document.querySelector('#statusbar').textContent.includes('15:12')));
  check('next-victim-post-does-not-reuse-your-photo', await ev(() => P.next && !P.next.ill));

  await seed(1, 'd1:free', 1319);
  await page.waitForSelector('#home');
  await page.setViewport({ width: H, height: W, isMobile: true, hasTouch: true });
  await page.waitForFunction('portraitBlock.matches');
  await sleep(6200);
  const rotated = await ev(() => ({ clock: G.clock, paused: experiencePaused(), deleted: !!P.wall.deleted }));
  check('landscape-block-pauses-deadline', rotated.clock === 1319 && rotated.paused && !rotated.deleted, rotated);
  await shot('landscape-pause');
  await page.setViewport({ width: W, height: H, isMobile: true, hasTouch: true });
  await page.waitForFunction('G.clock>=1320', { timeout: 10000 });
  await drive(() => G.sched[0].done && busyN === 0 && !!P.video);
  await ev(() => curFind('.back')?.click());
  await ev(() => curFind('.back')?.click());
  const homeAfter = await ev(() => ({
    skip: document.querySelector('#skip')?.textContent || '',
    next: nextSched()?.key || null,
    todo: document.querySelector('#todotext')?.textContent,
    video: !!P.video
  }));
  check('home-clears-finished-event', !homeAfter.next && !homeAfter.skip && homeAfter.video && !homeAfter.todo.includes('22:00'), homeAfter);
  await shot('home-after-event');

  await ev(() => {
    showTitle(); G = newGame(); startRun(); G.day = 1;
    window.__timedChoice = 'pending';
    ui.choice({ title: '计时检查', secs: 2, opts: [{ t: '继续' }] }).then(v => { window.__timedChoice = v; });
  });
  await sleep(250);
  await page.setViewport({ width: H, height: W, isMobile: true, hasTouch: true });
  await page.waitForFunction('portraitBlock.matches');
  await sleep(2600);
  check('blocked-timed-choice-keeps-time-and-animation', await ev(() => window.__timedChoice === 'pending' && getComputedStyle(document.querySelector('#modal .timer i')).animationPlayState === 'paused'));
  await page.setViewport({ width: W, height: H, isMobile: true, hasTouch: true });
  await page.waitForFunction('window.__timedChoice === -1', { timeout: 5000 });
  check('timed-choice-resumes', await ev(() => !document.querySelector('#modal.on')));

  await ev(() => {
    window.__notificationDone = false;
    ui.notify({ title: '通知检查', body: '暂停后保留', auto: 1500 }).then(() => { window.__notificationDone = true; });
  });
  await sleep(200);
  await page.setViewport({ width: H, height: W, isMobile: true, hasTouch: true });
  await page.waitForFunction('portraitBlock.matches');
  await sleep(1800);
  check('blocked-notification-keeps-reading-time', await ev(() => !window.__notificationDone && !!document.querySelector('#notif.on')));
  await page.setViewport({ width: W, height: H, isMobile: true, hasTouch: true });
  await page.waitForFunction('window.__notificationDone', { timeout: 4000 });

  /* 冷缓存逐张解码；切换中采样每帧，底下必须始终有一幅完整画面。 */
  await ev(() => { showTitle(); G = newGame(); startRun(); artCache.clear(); });
  const keys = await ev(() => Object.keys(SCENES));
  for (const key of keys) {
    const result = await ev(async key => {
      let empty = 0, sampling = true;
      const sample = () => {
        if (!sampling) return;
        if (![...document.querySelector('#view').children].some(e => e.getBoundingClientRect().width > 0 && getComputedStyle(e).backgroundImage !== 'none')) empty++;
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
      await scene(key);
      sampling = false;
      const image = await artReady('.scene[data-k="' + key + '"]');
      const same = view.cur;
      await scene(key);
      return { key: view.cur.dataset.k, width: image.naturalWidth, empty, same: same === view.cur, text: !!document.querySelector('#story.on') };
    }, key);
    check('scene-' + key, result.key === key && result.width > 0 && result.empty === 0 && result.same && !result.text, result);
    await shot('scene-' + key);
  }
  check('no-browser-errors', errors.length === 0, errors);
  console.log('ALL', checks, 'CHECKS PASS', W + 'x' + H, 'SCREENSHOTS', shots);
  await Promise.race([browser.close(), sleep(1500)]);
  process.exit(0);
})().catch(async e => {
  console.error('FATAL', e);
  console.error('BROWSER_ERRORS', errors);
  if (browser) await Promise.race([browser.close(), sleep(1500)]);
  process.exit(1);
});
