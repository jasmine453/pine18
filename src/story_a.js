'use strict';
/* ================= 剧情：序章 · 第一天 · 第二天 ================= */
let P = {}; // 关键帖子的引用
async function S(who, text, cls) { await ui.say(who, text, { cls }); }
async function scene(key) {
  return storyStep('scene', key, () => showScene(key));
}
async function showScene(key) {
  const gen = currentGen();
  ck(gen);
  /* 同一个场景重复调用时不重新挂载；但如果画面正被当作旧页淡出，
     必须重新挂回，否则会出现「有台词、没背景」的空屏。 */
  const cur = view.cur;
  await artReady('.scene[data-k="' + key + '"]');
  ck(gen);
  if (cur && cur.dataset && cur.dataset.k === key && !cur.classList.contains('view-leaving') && cur.parentNode) {
    G.loc = SCENES[key].label; G.presentation = { kind: 'scene', key }; return;
  }
  ui.hideStory(true);
  view.reset();
  view.show(sceneEl(key));
  G.presentation = { kind: 'scene', key };
  await wait(430, gen);
  ck(gen);
}
async function black(lines) {
  const gen = currentGen();
  for (const l of lines) {
    ck(gen);
    await ui.say('', l, { heavy: true });
    ck(gen);
  }
}
function startFree(ap, obj) {
  ui.hideStory();
  /* 读档回到自由时间：保留已经用掉的行动点，不能刷新一次就回满 */
  if (!(G.cp && G.cp.indexOf(':free') >= 0 && G.apMax === ap)) { G.ap = ap; G.apMax = ap; }
  G.free = true; if (obj) G.obj = obj; G.todo = todoProgress(); safeSave(); goHome(); tick.start();
}
function endFree() { if (!G || !G.free) return; G.free = false; tick.stop(); const r = G.freeResolve; G.freeResolve = null; if (r) r(); }
async function waitFree() {
  const gen = currentGen();
  ck(gen);
  let unreg = null;
  try {
    await new Promise((res, rej) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (G && G.freeResolve === finish) G.freeResolve = null;
        if (unreg) { unreg(); unreg = null; }
        res();
      };
      unreg = regCancel(() => {
        if (settled) return;
        settled = true;
        if (G && G.freeResolve === finish) G.freeResolve = null;
        rej(STALE);
      });
      G.freeResolve = finish;
    });
    ck(gen);
  } finally {
    if (unreg) unreg();
    if (isGen(gen) && G) { G.free = false; tick.stop(); }
  }
}
const KEY_SCHED = new Set(['d1_2200', 'd2_1100', 'd3_1500', 'd4_1100', 'd4_1600']);
const SCHED_DESC = {
  d1_2200: '22:00 树洞帖子会被删。删之前还能再存一次证',
  d2_1100: '11:00 瓜田会出新爆料，留意存证',
  d3_1500: '15:00 会出关键帖子，还有新消息',
  d4_1100: '11:00 有人要跟你说话，这事关重要证词',
  d4_1600: '16:00 会收到一条匿名消息，里面有证据'
};
function getSleepGuardEvents() {
  if (!G || !G.free || !Array.isArray(G.sched)) return [];
  return G.sched
    .filter(s => !s.done && s.day === G.day && KEY_SCHED.has(s.key))
    .sort((a, b) => t2m(a.t) - t2m(b.t));
}
async function confirmSleep(unrun) {
  const gen = currentGen();
  try {
    const ev = unrun[0];
    const target = t2m(ev.t);
    const risk = livePosts().filter(p => p.ev && !G.ev[p.ev] && p.delAt && p.delDay === G.day && t2m(p.delAt) <= target);
    const extraRisk = risk.length ? ('<br><br>注意：「' + EVD[risk[0].ev].name + '」会在 ' + risk[0].delAt + ' 被删，你还没存证。') : '';
    const i = await ui.choice({
      title: '今天还没完',
      desc: (SCHED_DESC[ev.key] || ('接下来 ' + ev.t + ' 还有事')) + '。<br>现在结束，会错过后面能存证的时间。' + extraRisk,
      opts: [
        { t: '跳到 ' + ev.t, d: '先过去看看' },
        { t: '先不睡', d: '留在这儿' },
        { t: '直接结束今天', d: '今晚不存了' }
      ]
    });
    ck(gen);
    if (i === 0) {
      G.clock = Math.max(G.clock, target - 1);
      const c = $('#home .clock'); if (c) c.textContent = hhmm(G.clock);
      const sb = $('#statusbar span'); if (sb) sb.textContent = hhmm(G.clock);
      safeSave();
    } else if (i === 2) {
      endFree();
    }
  } catch (e) { if (e !== STALE) console.error(e); }
}
document.addEventListener('click', (e) => {
  const sl = e.target && e.target.closest ? e.target.closest('#sleep') : null;
  if (!sl || ui.isBusy() || !G || !G.free) return;
  const unrun = getSleepGuardEvents();
  if (unrun.length) {
    e.stopImmediatePropagation();
    e.preventDefault();
    sfx.tap();
    confirmSleep(unrun);
  }
}, true);
async function flushSched() {
  const gen = currentGen();
  ck(gen);
  const due = G.sched.filter(s => !s.done && s.day === G.day).sort((a, b) => t2m(a.t) - t2m(b.t));
  for (const s of due) {
    await runSched(s);
    ck(gen);
  }
  ui.hideStory();
}
function seed(p, day, n) {
  if (!p || p.seeded) return;
  p.seeded = true;
  const pool = POOLS[day];
  for (let i = 0; i < n; i++) { const bad = i % 4 === 1; addCmt(p, mkCmt(rnd(bad ? pool.bad : (i % 5 === 3 ? pool.good : pool.ok)), { bad })); }
}
async function themSay(id, lines) {
  if (storyFrame) {
    const key = storyFrame.key + '/' + storySlot('messages', [id, lines]);
    return runStory(key, () => playMessages(id, lines));
  }
  return playMessages(id, lines);
}
async function playMessages(id, lines) {
  const gen = currentGen();
  ck(gen);
  for (let index = 0; index < lines.length; index++) {
    await storyStep('message-line', [id, index, lines[index]], async () => {
      const l = lines[index];
      const m = typeof l === 'string' ? { t: l } : Object.assign({}, l);
      m.storyId = 'line:' + index;
      const shielded = !!(G.shield && m.bad);
      if (!shielded) {
        const ce = liveChat(id), box = ce && $('.msgs', ce); let ty = null;
        if (box) {
          ty = h('<div class="m typing"><div class="av" style="background:' + CONTACTS[id].bg + '">' + CONTACTS[id].av + '</div><div class="bub"><i></i><i></i><i></i></div></div>');
          box.appendChild(ty); scrollChat(id);
        }
        await wait(Math.min(1500, 380 + (m.t || '').length * 24), gen);
        if (ty) ty.remove();
        ck(gen);
      }
      dmPush(id, m);
      if (!shielded) {
        sfx.msg();
        await speakHold(id, m.t, 6000, { bad: m.bad });
        ck(gen);
        await wait(280, gen);
        ck(gen);
      }
    });
  }
}
const okSt = (b) => b ? 'ok' : 'no';

/* ---------- 序章 ---------- */
async function prologue() {
  const gen = currentGen();
  ck(gen);
  const fin = typeof FINANCE !== 'undefined' ? FINANCE : { price: 5199, eduDiscount: 600, tradeIn: 300, paid: 4299, saved: 4760, balance: 461 };
  const gc = typeof GRADE_CFG !== 'undefined' ? GRADE_CFG : { gradeLabel: '2024级' };
  storyEffect('initial', 'prologue', () => {
    G.day = 0; G.clock = t2m('19:40'); G.mental = 74;
    ui.hideStory(); view.reset(); view.show(h('<div style="position:absolute;inset:0;background:#07080d"></div>'));
    G.presentation = { kind: 'black' };
  });
  await black([
    '旧手机用了四年半。',
    '屏幕碎得跟蜘蛛网一样。充电线得在下面垫本书，才接触得上。微信天天弹「存储空间不足」，你删了又删。',
    '从高三开始记账，记了三年。一笔一笔，连几毛都记。',
    '2026 年 9 月 28 号，助学金名单公示。会计学 ' + gc.gradeLabel + '，陈禾，二等，3300。',
    '当天晚上，你去了商场。'
  ]);
  ck(gen);
  await scene('store'); ck(gen);
  await S('', '柜台的灯很亮。你把旧手机翻过来，又翻回去。'); ck(gen);
  await S('店员', '同学，看哪款？'); ck(gen);
  await S('你', '菠萝18。256G。'); ck(gen);
  await S('', '标价 ' + fin.price + '。教育优惠减 ' + fin.eduDiscount + '，旧手机再抵 ' + fin.tradeIn + '。\n四千二百九十九。'); ck(gen);
  await S('店员', '旧机我看看……屏幕都这样了，' + fin.tradeIn + ' 吧。'); ck(gen);
  await S('内心', '十四个月。图书馆，家教，奖学金。\n你算过很多遍了。', 'self'); ck(gen);
  await S('', '手机震了一下。是妈妈。'); ck(gen);
  await chatScene('mom', [
    { t: '禾禾，到了吗' },
    { t: '别买太贵的' },
    { pick: [
      { t: '妈，' + fin.paid + '。我攒了一年多。', go: async () => { set('momHonest', 1); } },
      { t: '不贵，店里打折。', go: async () => { set('momHide', 1); } },
      { t: '还没买，我再看看。', go: async () => { set('momDelay', 1); } }
    ] },
    { fn: async () => {
      if (F('momHonest')) await themSay('mom', ['四千多啊……', '你自己挣的，妈不管你。', '旧的那个也确实该换了']);
      else if (F('momHide')) await themSay('mom', ['那就行。', '别乱花钱啊。']);
      else await themSay('mom', ['看好了就买，别舍不得。', '你那个手机，妈看着都心疼。']);
    } }
  ], 'prologue_mom');
  ck(gen); safeSave();
  await scene('pay'); ck(gen);
  await S('', '你按下指纹。'); ck(gen);
  await S('', '旧手机交出去的时候，你突然想起大一那年。爸爸住院，妈妈蹲在走廊里哭。'); ck(gen);
  await S('内心', '那是你第一次觉得，穷是会被人看见的。\n所以你把每一笔都记下来。', 'self'); ck(gen);
  await S('', '回到宿舍，你在账本上写下最后一行：\n「2026.9.28　菠萝18　-' + fin.paid + '」'); ck(gen);
  await S('', '余额：' + fin.balance + ' 元。'); ck(gen);
  await S('', '你给盒子拍了张照，只发给妈妈。\n没发朋友圈，也没发树洞。'); ck(gen);
  await S('内心', '那天晚上你睡得很好。\n四年来第一次，手机没在半夜因为内存不足死机。', 'self'); ck(gen);
  ui.hideStory();
}

/* ---------- 第一天 ---------- */
const D1_OBJ = '树洞那条帖子 <b>22:00 就被删了</b>。<br>删之前，<b>存证</b>。';
/* 树洞运营：可以主动联系（读档后要能重新挂上，所以做成幂等函数） */
function treePending() {
  if (F('treeFirm') || F('treeAsked') || F('treeAngry')) return;
  const d = dm('tree');
  const removed = !!(P.wall && P.wall.deleted);
  if (!d.msgs.length) { d.msgs.push({ sys: '树洞运营 · 阿树' }); G.unread['c_tree'] = 1; G.unread.chat = (G.unread.chat || 0) + 1; }
  d.pending = [
    { t: removed ? '帖子已经下架了。请保留投稿记录。' : '那张照片是我的。没经过我同意，麻烦删一下。', go: async () => {
      set('treeFirm', 1); set('treeKeep', !!(P.wall && P.wall.deleted));
      await themSay('tree', F('treeKeep')
        ? ['匿名投稿，我们核实不了', '不过同学，截图这种东西，删了也没用']
        : ['同学你先别急', '匿名投稿，我们核实不了', '22 点前会处理']);
    } },
    { t: '能告诉我是谁投的吗？', go: async () => { set('treeAsked', 1); await themSay('tree', ['匿名的，真不能说', '不好意思']); } },
    { t: '你们这样，会把人毁了的。', go: async () => { set('treeAngry', 1); await themSay('tree', ['同学别激动', '我们也是收到投稿才发的']); } }
  ];
}
SCHED.d1_2200 = async () => {
  const gen = currentGen();
  ck(gen);
  /* 举报通过会让帖子提前下架，但照片已经被搬到别处了：
     不能因为帖子没了就跳过整段剧情，否则当晚的营销号视频和热度都不会出现。 */
  const tl = typeof TIMELINE !== 'undefined' ? TIMELINE : { videoPostTime: '10-09 22:40' };
  const gone = storyEffect('delete-wall', '', () => {
    const deleted = !!(P.wall && P.wall.deleted);
    if (P.wall) P.wall.deleted = true;
    return deleted;
  });
  if (!gone) { await ui.notify({ app: 'wall', title: '江理树洞', body: '你关注的内容已被删除' }); ck(gen); }
  if (F('treeFirm') || F('treeAsked') || F('treeAngry')) {
    await themSay('tree', gone ? ['不过同学，截图这种东西，删了也没用'] : ['那条我删了', '不过同学，截图这种东西，删了也没用']); ck(gen);
  }
  if (G.ev.E_wall) { await S('', '帖子没了。\n你留了一份。'); ck(gen); chg({ mental: 2 }); }
  else { await S('', '帖子没了。\n截图已经传到别的群里了。'); ck(gen); chg({ mental: -5 }); }
  storyEffect('clock', 'video-release', () => { G.clock = Math.max(G.clock, t2m('22:40')); });
  if ($('#home .clock')) $('#home .clock').textContent = hhmm(G.clock);
  renderStatus();
  renderHud();
  P.video = addPost('gua', {
    author: '江城校园新鲜事', time: tl.videoPostTime, tag: '视频', tagCls: 'red',
    text: '贫困生用菠萝18？助学金到底助了谁？<br><span class="tag">#贫困生用菠萝18#</span>',
    ill: 'videoCover', like: 21000, share: 5300, ev: 'E_video', delAt: '14:00', delDay: 2, cmtBase: 800
  });
  seed(P.video, 2, 10);
  chg({ heat: 8 });
  safeSave();
  await ui.notify({ app: 'gua', postId: P.video.id, title: '瓜田', body: '「江城校园新鲜事」发布了新视频' }); ck(gen);
  await S('', '晚上十点四十。\n照片被人从树洞搬到了瓜田，配了音乐，还画了红圈。'); ck(gen);
  safeSave();
};
async function day1Intro() {
  const gen = currentGen();
  ck(gen);
  const tl = typeof TIMELINE !== 'undefined' ? TIMELINE : { wallPostTime: '10-09 20:47', wallDelTime: '22:00' };
  storyEffect('initial', 'day1', () => {
    G.day = 1; G.cp = ''; G.clock = t2m('21:10'); G.heat = 5; G.heatTarget = 12; G.support = 0;
    set('boxOpen', true); set('bookOpen', true);
  });
  await ui.dayCard({ d: '第一天 · 10月9日 周五', title: '一张照片', sub: '那天你只是去食堂吃了顿饭。' }); ck(gen);
  await scene('dormnight'); ck(gen);
  await S('', '十一天后。宿舍，熄灯前。'); ck(gen);
  await S('', '你在记账。手机震了一下。'); ck(gen);
  await chatScene('xw', [
    { t: '禾禾，你睡了吗' },
    { t: '树洞上那条……是不是你' },
    { pick: [
      { t: '什么东西？发我看看。' },
      { t: '什么树洞？我还没看。' },
      { t: '你说哪条？' }
    ] },
    { t: '你看这条。', quot: '江理树洞 · 匿名投稿\n我们学校那个贫困生，用上最新款菠萝18了。', ill: 'canteenPhoto', ev: 'E_photo' },
    { pick: [
      { t: '这不是我吗？谁发的？', go: async () => { set('xwAsked', 1); } },
      { t: '是我。昨天那张照片怎么上树洞了？', go: async () => { set('xwAsked', 1); } },
      { t: '我去看原帖。' }
    ] },
    { t: '我刚刷到的。你先去看看。' }
  ], 'd1_xw_v2');
  ck(gen); safeSave();
  P.wall = addPost('wall', {
    author: '匿名', time: tl.wallPostTime, tag: '热帖', tagCls: 'red',
    text: '【投稿】我们学校那个贫困生，用上最新款菠萝18了。<br>食堂阿姨都认识她。',
    ill: 'canteenPhoto', like: 1840, share: 96, ev: 'E_wall', delAt: tl.wallDelTime, delDay: 1
  });
  seed(P.wall, 1, 14);
  safeSave();
  await ui.notify({ app: 'wall', postId: P.wall.id, title: '江理树洞', body: '你关注的话题有新投稿：贫困生用菠萝18' }); ck(gen);
  await storyStep('read-post', 'first-wall', async () => {
    await artReady('.ill .ph');
    ui.hideStory(true);
    if (view.cur?.dataset.postId !== P.wall.id) { openApp('wall'); openPost(P.wall.id, false); }
  });
  ck(gen);
  await S('', '照片挺糊的。但你认得那张桌子。'); ck(gen);
  await S('内心', '桌角那个橙色保温杯，是晓雯的。\n昨天她还说，拍张照发给你妈看看。', 'self'); ck(gen);
  await S('内心', '你不敢往下想。', 'self'); ck(gen);
  treePending();
  safeSave();
}
async function day1Free() {
  const gen = currentGen();
  ck(gen);
  if (!G.sched.some(s => s.day === 1)) sched('22:00', 'd1_2200');
  treePending();
  startFree(3, G.obj || D1_OBJ);
  G.cp = 'd1:free'; safeSave(); saveCk();
  await resumeScheduled(); ck(gen);
  await waitFree(); ck(gen);
  await flushSched(); ck(gen);
}
async function day1Night() {
  const gen = currentGen();
  ck(gen);
  storyEffect('initial', 'night1', () => { G.cp = 'd1:night'; G.clock = t2m('23:20'); });
  await scene('dormlate'); ck(gen);
  await S('', '你把手机扣在桌上。'); ck(gen);
  await S('内心', '你想不通。\n你只是想换个能用的手机。', 'self'); ck(gen);
  const evw = G.ev.E_wall;
  await ui.judge({
    tag: '第一夜 · 判定', title: '这一天你做了什么',
    items: [
      { t: '树洞投稿帖', d: evw ? '已存证，证据力 ' + '★'.repeat(evw.s) : '没存证。帖子已经删了', st: okSt(evw) },
      { t: '聊天里的食堂照片', d: G.ev.E_photo ? '已存证。桌角的杯子是晓雯的。' : '在聊天记录里，你没存', st: okSt(G.ev.E_photo) },
      { t: '联系树洞运营', d: F('treeKeep') ? '你要求保留投稿记录' : F('treeFirm') ? '你要求删帖' : F('treeAsked') ? '你问过是谁投的' : F('treeAngry') ? '你质问了他' : '你没联系', st: F('treeFirm') ? 'ok' : F('treeAsked') || F('treeAngry') ? 'warn' : 'no' },
      { t: '心理值', d: G.mental + ' / 100', st: G.mental >= 55 ? 'ok' : G.mental >= 35 ? 'warn' : 'no' }
    ],
    res: '证据链 <b>' + chainAll() + '%</b>。' + (evw
      ? evw.s >= 3 ? '原帖和发布时间都留住了。' : evw.s === 2 ? '页面和上下文都录下来了。' : '第一份证据留住了。<br>单张截图只能算 ★，别人一句「是不是 P 的」，你就很难解释。'
      : '第一份证据没了。')
  });
  ck(gen);
  G.cp = 'done'; safeSave();
  ui.hideStory();
}
async function day1() {
  const gen = currentGen();
  ck(gen);
  const cp = G.cp || '';
  if (cp !== 'd1:free' && cp !== 'd1:night') { await day1Intro(); ck(gen); }
  if (cp !== 'd1:night') { await day1Free(); ck(gen); }
  await day1Night(); ck(gen);
}

/* ---------- 第二天 ---------- */
const D2_OBJ = '营销号的视频 <b>14:00 可能被删</b>。<br><b>账本</b>里有能当证据的东西。';
SCHED.d2_1100 = async () => {
  const gen = currentGen();
  ck(gen);
  P.rumor = addPost('gua', {
    author: '知情人', time: '10-10 11:02', tag: '热评', tagCls: 'gold',
    text: '同校的说一句：她不光用菠萝18，还用菠萝平板，每天一杯奶茶，打车上下课。<br>贫困生？我看是贫困生里的 VIP。',
    like: 32000, share: 9100, ev: 'E_rumor', cmtBase: 1200
  });
  seed(P.rumor, 2, 9);
  chg({ heat: 10, support: -4, mental: -3 });
  safeSave();
  await ui.notify({ app: 'gua', postId: P.rumor.id, title: '瓜田', body: '「知情人」：她还喝奶茶、打车、用平板' }); ck(gen);
  await S('', '奶茶。打车。平板。'); ck(gen);
  await S('内心', '你上个月连奶茶都没舍得买。\n可这种事，怎么证明？\n你说你没喝，他们也不会信。', 'self'); ck(gen);
};
SCHED.d2_1400 = async () => {
  const gen = currentGen();
  ck(gen);
  if (!storyEffect('delete-video', '', () => {
    if (!P.video || P.video.deleted) return false;
    P.video.deleted = true; return true;
  })) return;
  safeSave();
  await ui.notify({ app: 'gua', postId: P.video.id, title: '瓜田', body: '「江城校园新鲜事」删除了视频' }); ck(gen);
  if (G.ev.E_video) { await S('', '视频删了。\n你手里有一份。'); ck(gen); chg({ mental: 2 }); }
  else { await S('', '视频删了。\n你什么都没留下。'); ck(gen); chg({ mental: -5 }); await pressureScene(1); ck(gen); }
  safeSave();
};
SCHED.d2_1600 = async () => {
  const gen = currentGen();
  ck(gen);
  await themSay('fd', [{ sys: '辅导员 周老师' }, '陈禾，明天上午九点，来一趟学院 302。', '周末也得来，院里急着了解情况。', '网上的事闹得挺大，院里很重视。', '把你的情况说明带上。']); ck(gen);
  await ui.notify({ app: 'chat', chatId: 'fd', title: '辅导员 周老师', body: '明天上午九点，来一趟学院 302。' }); ck(gen);
  await S('内心', '情况说明。\n你还没做错什么，先要写一份说明。', 'self'); ck(gen);
  safeSave();
};
SCHED.d2_2030 = async () => {
  const gen = currentGen();
  ck(gen);
  await themSay('str', [{ sys: '陌生人' }, { t: '你是不是江理那个用菠萝18的贫困生', bad: 1 }, { t: '出来走两步', bad: 1 }]); ck(gen);
  await ui.notify({ app: 'chat', chatId: 'str', title: '陌生人', body: '你是不是江理那个用菠萝18的贫困生' }); ck(gen);
  chg({ mental: -4 });
  safeSave();
  await S('', '你把手机翻过去，屏幕朝下。'); ck(gen);
};
async function day2Intro() {
  const gen = currentGen();
  ck(gen);
  const tl = typeof TIMELINE !== 'undefined' ? TIMELINE : { videoPostTime: '10-09 22:40' };
  storyEffect('initial', 'day2', () => {
    G.day = 2; G.cp = ''; G.clock = t2m('08:30'); G.heat = 24; G.heatTarget = 40; set('canPost', true);
  });
  await ui.dayCard({ d: '第二天 · 10月10日 周六', title: '搬运', sub: '照片变成了视频。' }); ck(gen);
  await aidResult(); ck(gen);
  if (!P.video) {
    P.video = addPost('gua', { author: '江城校园新鲜事', time: tl.videoPostTime, tag: '视频', tagCls: 'red', text: '贫困生用菠萝18？助学金到底助了谁？<br><span class="tag">#贫困生用菠萝18#</span>', ill: 'videoCover', like: 21000, share: 5300, ev: 'E_video', delAt: '14:00', delDay: 2, cmtBase: 800 });
    seed(P.video, 2, 10);
  }
  await scene('dormmorning'); ck(gen);
  await S('', '早上八点半。手机在枕边震个不停。'); ck(gen);
  await ui.notify({ app: 'gua', postId: P.video.id, title: '瓜田热搜', body: '#贫困生用菠萝18# 正在上升，目前第 ' + hotRank() + ' 位' }); ck(gen);
  await S('', '视频里，你的侧脸被画了个圈。'); ck(gen);
  if (G.mental <= 42) { await pressureScene(1); ck(gen); }
  await S('内心', '128 万播放。\n你认识的人也没这么多。', 'self'); ck(gen);
  await ui.call({
    who: '妈妈', av: '妈', sub: '来电', script: [
      { s: '妈妈', t: '禾禾，你跟妈说实话。' },
      { s: '妈妈', t: '那个手机……是不是用助学金的钱买的？' },
      { pick: [{ t: '不是。我兼职和奖学金攒的，助学金都交学费了。' }, { t: '妈，你别听他们瞎说。' }, { t: '……对不起。' }], after: (p) => {
        if (p[0] === 0) return [
          { s: '妈妈', t: '妈就知道。' }, { s: '妈妈', t: '你从小记账，妈信你。' },
          { s: '妈妈', t: '今天店里有人拿手机问我，说我女儿是不是骗助学金。' }, { s: '妈妈', t: '我说不是。' },
          { fn: () => { set('momCalm', 1); chg({ mental: 6 }); safeSave(); } },
          { s: '妈妈', t: '你那手机……是有点贵。' }, { s: '妈妈', t: '算了，你自己挣的。好好读书。' }
        ];
        if (p[0] === 1) return [
          { s: '妈妈', t: '嗯……' }, { s: '妈妈', t: '今天店里有人拿手机问我。' }, { s: '妈妈', t: '我说不是。但我心里慌。' },
          { s: '妈妈', t: '你跟妈说实话，妈不怪你。' }, { fn: () => { chg({ mental: -2 }); safeSave(); } }, { s: '妈妈', t: '钱的事，咱不欠人的。' }
        ];
        return [
          { s: '妈妈', t: '嗯……' }, { s: '妈妈', t: '你说啥？' }, { s: '妈妈', t: '禾禾，你别吓妈。' },
          { fn: () => { set('momGuilty', 1); chg({ mental: -10 }); safeSave(); } },
          { s: '妈妈', t: '妈现在就去借钱，把手机退了。' }, { s: '妈妈', t: '你别怕。妈在。' }
        ];
      } }
    ]
  });
  ck(gen); safeSave();
  await S('', '通话时长 01:42。'); ck(gen);
  await S('内心', '你妈在超市理货。\n她连拼音都不会打。', 'self'); ck(gen);
}
async function day2Free() {
  const gen = currentGen();
  ck(gen);
  if (!G.sched.some(s => s.day === 2)) { sched('11:00', 'd2_1100'); sched('14:00', 'd2_1400'); sched('16:00', 'd2_1600'); sched('20:30', 'd2_2030'); }
  startFree(3, G.obj || D2_OBJ);
  G.cp = 'd2:free'; safeSave(); saveCk();
  await resumeScheduled(); ck(gen);
  await waitFree(); ck(gen);
  await flushSched(); ck(gen);
}
async function day2Night() {
  const gen = currentGen();
  ck(gen);
  storyEffect('initial', 'night2', () => { G.cp = 'd2:night'; G.clock = t2m('23:40'); });
  await scene('dormlate'); ck(gen);
  await S('', '这一晚你没睡着。'); ck(gen);
  await S('内心', '明天九点，学院 302。\n你把这三年的账在脑子里过了一遍，没想出自己错在哪。', 'self'); ck(gen);
  const nBook = ['E_ledger', 'E_grant', 'E_parttime', 'E_bank'].filter(hasEv).length;
  await ui.judge({
    tag: '第二夜 · 判定', title: '这一天你做了什么',
    items: [
      { t: '营销号视频', d: G.ev.E_video ? '已存证，证据力 ' + '★'.repeat(G.ev.E_video.s) : (P.video && P.video.deleted) ? '被删了，你没留住' : '没存证', st: okSt(G.ev.E_video) },
      { t: '「知情人」的谣言', d: G.ev.E_rumor ? '已存证，证据力 ' + '★'.repeat(G.ev.E_rumor.s) : '没存证。「奶茶、打车、平板」还挂着', st: okSt(G.ev.E_rumor) },
      { t: '账本类证据', d: nBook + ' / 4 项', st: nBook >= 2 ? 'ok' : nBook === 1 ? 'warn' : 'no' },
      { t: '公开澄清', d: F('posted') ? '发了 ' + F('posted') + ' 次' : '没发。评论区全是他们的话。', st: F('posted') ? 'ok' : 'warn' },
      { t: '给妈妈的电话', d: F('momCalm') ? '你说了实话' : F('momGuilty') ? '你道了歉。其实不怪你' : '你敷衍过去了', st: F('momCalm') ? 'ok' : F('momGuilty') ? 'no' : 'warn' }
    ],
    res: '证据链 <b>' + chainAll() + '%</b>。热度 <b>' + Math.round(G.heat) + '</b>，热搜第 <b>' + hotRank() + '</b> 位。' +
      (G.heat > 30 ? '<br>还在涨。' : '<br>涨得比你想象中快。')
  });
  ck(gen);
  G.cp = 'done'; safeSave();
  ui.hideStory();
}
async function day2() {
  const gen = currentGen();
  ck(gen);
  const cp = G.cp || '';
  if (cp !== 'd2:free' && cp !== 'd2:night') { await day2Intro(); ck(gen); }
  if (cp !== 'd2:night') { await day2Free(); ck(gen); }
  await day2Night(); ck(gen);
}
