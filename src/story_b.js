'use strict';
/* ================= 剧情：第三天 · 第四天 · 第五天 · 结局 ================= */
async function policeScene() {
  const gen = currentGen();
  ck(gen);
  if (G.ap < 1) { ui.toast('今天没时间了'); return; }
  G.ap -= 1;
  await scene('police'); ck(gen);
  await S('', '派出所的值班室，空调声很大。'); ck(gen);
  await S('民警', '什么情况？'); ck(gen);
  await S('你', '有人把我的身份证号、学号、宿舍号发到网上。还去找了我妈妈。'); ck(gen);
  await S('民警', '从哪个平台发出来的？'); ck(gen);
  await S('', '你把存好的证据一份一份点开。'); ck(gen);
  if (G.ev.E_doxx && G.ev.E_doxx.s >= 2) {
    await S('民警', '录屏、页面信息、账号，都在。'); ck(gen);
    await S('民警', '受案了。'); ck(gen);
    await S('民警', '姑娘，做得对。先留证据，再来报案。'); ck(gen);
    await S('民警', '能想到留证据的，不多。'); ck(gen);
    addEv('E_police', 'doc'); chg({ mental: 5, support: 2 }); addDiary('派出所受案了。拿到回执的时候，你的手还在抖。');
    await S('', '你拿到一张回执。'); ck(gen);
  } else {
    await S('民警', '你这几张截图，证明不了是谁发的，也证明不了什么时候发的。'); ck(gen);
    await S('民警', '你回去，用录屏或者时间戳把原页面固定下来，再来。'); ck(gen);
    addDiary('警察说证据不够，让你回去把原页面固定好再来。你会回来的。');
    chg({ mental: -3 });
  }
  setTodo(todoProgress());
  safeSave();
}

/* 法律援助：申请后第二天出结果 */
async function aidResult() {
  const gen = currentGen();
  ck(gen);
  if (!F('aidApplied') || (F('legalAid') && !storyFrame?.record.started)) return;
  if (storyFrame) storyFrame.record.started = true;
  set('legalAid', true);
  safeSave();
  await ui.notify({ app: 'chat', chatId: 'aid', title: '校法律援助中心', body: '你的法律援助申请过了' }); ck(gen);
  await themSay('aid', [{ sys: '校法律援助中心' }, '陈禾同学，你的申请过了。', '公证费减免也备案了。', '以后要公证，在存证里选「公证」就行，不收费。']); ck(gen);
  chg({ mental: 4 });
  safeSave();
}

/* ---------- 第三天 ---------- */
const D3_OBJ = '取证夹里可以<b>报警</b>、申请<b>法律援助</b>。';
SCHED.d3_1300 = async () => {
  const gen = currentGen();
  ck(gen);
  await chatScene('xw', [
    '禾禾', '你恨不恨那个发帖的人',
    { pick: [
      { t: '我更想知道是谁。', go: async () => { set('xwProbe', 1); } },
      { t: '恨。' },
      { t: '我现在没力气恨。' }
    ] },
    { fn: async () => { if (F('xwProbe')) await themSay('xw', ['嗯……', '我也不知道', '禾禾你别问了']); else await themSay('xw', ['对不起', '我不该问']); chg({ mental: -2 }); } }
  ], 'd3_xw');
  ck(gen); safeSave();
};
SCHED.d3_1500 = async () => {
  const gen = currentGen();
  ck(gen);
  set('shieldOpen', true);
  P.doxx = addPost('gua', {
    author: '正义路人', time: '10-11 14:58', tag: '热帖', tagCls: 'red',
    text: '既然她不肯出来，那大家自己看。<br>不用谢。', ill: 'doxxShot', like: 58000, share: 21000, ev: 'E_doxx', cmtBase: 4200
  });
  seed(P.doxx, 3, 12);
  chg({ heat: 16, support: -6, mental: -10 });
  safeSave();
  await ui.notify({ app: 'gua', postId: P.doxx.id, title: '瓜田', body: '有人公开了你的学号、身份证号和宿舍号' }); ck(gen);
  await S('', '学号。身份证号。宿舍号。'); ck(gen);
  await S('', '还有最后一行：你妈在好又多超市，去找她。'); ck(gen);
  await pressureScene(1); ck(gen);
  await S('内心', '你的名字、身份证号，全被摊在屏幕上。', 'self'); ck(gen);
  await themSay('str', [{ t: '你妈在好又多超市对吧', bad: 1 }, { t: '6栋412对吧', bad: 1 }, { t: '今晚别睡太死', bad: 1 }]); ck(gen);
  if (G.shield) {
    await S('', '一键防护已为你折叠陌生人的威胁私信。'); ck(gen);
  } else {
    const i = await ui.choice({ title: '系统提醒', desc: '你可能正在被网暴。', opts: [{ t: '开启一键防护', d: '折叠不友善评论和陌生私信' }, { t: '先不开启' }] });
    ck(gen);
    if (i === 0) activateShield(false);
  }
  await themSay('mom', ['禾禾', '妈今天没去上班', '店里有人在拍妈的照片', '老板让我休息两天']); ck(gen);
  chg({ mental: -6 });
  safeSave();
  await S('', '你给妈妈回了电话。没人接。'); ck(gen);
  setObj('有人把你的信息发出去了。<br><b>先存证，再报警</b>。');
  safeSave();
};
async function day3Intro() {
  const gen = currentGen();
  ck(gen);
  storyEffect('initial', 'day3', () => {
    G.day = 3; G.cp = ''; G.clock = t2m('08:50'); G.heat = 44; G.heatTarget = 64;
    set('notaryOpen', true); set('shieldOpen', true); set('certOpen', true);
  });
  await ui.dayCard({ d: '第三天 · 10月11日 周日', title: '谈话', sub: '学院让你写个申请。' }); ck(gen);
  await aidResult(); ck(gen);
  advanceClock('09:00');
  await scene('office'); ck(gen);
  await S('周老师', '坐。'); ck(gen);
  await S('周老师', '网上的事，院里很重视。助学金是国家的钱，现在舆论都在质疑，我们压力也很大。'); ck(gen);
  await S('周老师', '你能不能主动写个申请，说明自愿放弃今年的助学金？'); ck(gen);
  await S('周老师', '手机的事，你自己处理一下。息事宁人。'); ck(gen);
  await S('周老师', '你才大三。闹大了，对你没好处。'); ck(gen);
  const c = await ui.choice({ title: '你怎么回答', opts: [
    { t: '我不放弃。', d: '助学金是你应得的，手机是你自己挣的。你要求学院正式调查。' },
    { t: '我可以配合说明，但不想放弃助学金。', d: '退一步，但不退到底。' },
    { t: '……好。我写。', d: '你不想再解释了。' }
  ] });
  ck(gen);
  if (c === 0) {
    set('refuse', 1); chg({ support: 3, mental: 4 }); safeSave();
    await S('周老师', '……行。'); ck(gen);
    await S('周老师', '那走程序复核。材料你准备好：银行流水、兼职证明，还有你家里的情况。'); ck(gen);
    await S('周老师', '陈禾，我提醒你一句。网上的人不会等你。'); ck(gen);
  } else if (c === 1) {
    set('compromise', 1); safeSave();
    await S('周老师', '行。你写个情况说明，明天交。'); ck(gen);
    await S('周老师', '态度诚恳点。'); ck(gen);
  } else {
    set('gaveUp', 1); chg({ mental: -12 }); safeSave();
    await S('周老师', '这才对。'); ck(gen);
    await S('周老师', '你还年轻，以后有的是机会。'); ck(gen);
    await S('', '你站起来的时候，腿是麻的。'); ck(gen);
  }
  await S('内心', c === 2 ? '笔递过来了。\n你盯着纸上「自愿」两个字。' : '走出办公室，你才发现手心全是汗。\n钱从哪来的，还得一笔一笔拿给他们看。', 'self'); ck(gen);
}
async function day3Free() {
  const gen = currentGen();
  ck(gen);
  if (!G.sched.some(s => s.day === 3)) { sched('13:00', 'd3_1300'); sched('15:00', 'd3_1500'); }
  startFree(3, G.obj || D3_OBJ);
  G.cp = 'd3:free'; safeSave(); saveCk();
  await resumeScheduled(); ck(gen);
  await waitFree(); ck(gen);
  await flushSched(); ck(gen);
}
async function day3Night() {
  const gen = currentGen();
  ck(gen);
  storyEffect('initial', 'night3', () => { G.cp = 'd3:night'; G.clock = t2m('23:50'); });
  await scene('dormlate'); ck(gen);
  await S('', '宿舍的灯已经关了。你睁着眼睛。'); ck(gen);
  await S('内心', '那么多人转你的照片。\n没人知道你是谁。', 'self'); ck(gen);
  await ui.judge({
    tag: '第三夜 · 判定', title: '这一天你做了什么',
    items: [
      { t: '开盒帖', d: G.ev.E_doxx ? '已存证，证据力 ' + '★'.repeat(G.ev.E_doxx.s) : '没存证。它还挂在网上', st: okSt(G.ev.E_doxx) },
      { t: '报警', d: G.ev.E_police ? '已受案' : '还没拿到报警回执', st: okSt(G.ev.E_police) },
      { t: '学院谈话', d: F('refuse') ? '你拒绝了「主动放弃」' : F('compromise') ? '你答应写情况说明' : '你写了放弃申请', st: F('refuse') ? 'ok' : F('compromise') ? 'warn' : 'no' },
      { t: '一键防护', d: G.shield ? '开了' : '没开。你还在一条一条看', st: G.shield ? 'ok' : 'warn' },
      { t: '心理值', d: G.mental + ' / 100' + (G.mental < 30 ? '　快撑不住了' : ''), st: G.mental >= 50 ? 'ok' : G.mental >= 28 ? 'warn' : 'no' }
    ],
    res: '证据链 <b>' + chainAll() + '%</b>，热度 <b>' + Math.round(G.heat) + '</b>。' +
      (G.mental < 30 ? '<br>你需要先缓一缓。' : '')
  });
  ck(gen);
  G.cp = 'done'; safeSave();
  ui.hideStory();
}
async function day3() {
  const gen = currentGen();
  ck(gen);
  const cp = G.cp || '';
  if (cp !== 'd3:free' && cp !== 'd3:night') { await day3Intro(); ck(gen); }
  if (cp !== 'd3:night') { await day3Free(); ck(gen); }
  await day3Night(); ck(gen);
}

/* ---------- 第四天 ---------- */
const D4_OBJ = '今天有人会找你。<br>留意<b>叮咚</b>。';
SCHED.d4_1030 = async () => {
  const gen = currentGen();
  ck(gen);
  if (!F('denied')) return;
  const p = addPost('gua', { author: '好又多员工', time: '10-12 10:22', tag: '热帖', tagCls: 'red', text: '她妈亲口跟我们说一个月 3200。<br>撒谎的是谁？', like: 64000, share: 19000, cmtBase: 3800 });
  seed(p, 4, 8);
  set('lied', 1); chg({ support: -20, heat: 6, mental: -10 });
  safeSave();
  await ui.notify({ app: 'gua', postId: p.id, title: '瓜田', body: '「好又多员工」：她妈亲口说 3200' }); ck(gen);
  await S('', '一个「好又多员工」。'); ck(gen);
  await S('内心', '是你妈的同事。\n她昨天还问你妈，家里有没有事。', 'self'); ck(gen);
};
SCHED.d4_1100 = async () => {
  const gen = currentGen();
  ck(gen);
  await chatScene('xw', [
    '禾禾', { t: '那条……是我投的', ev: 'E_confess' }, '照片也是我拍的', '那天你说，要发给你妈看看',
    '我助学金没评上', '我妈在服装厂，一个月两千八', '看到你拿二等，我心里……', '我以为你真用了助学金', '对不起',
    { pick: [
      { t: '我可以原谅你。但你得把真相说出来。', go: async () => { set('forgive', 1); set('confess', 1); addEv('E_confess', 'doc'); chg({ mental: -4 }); safeSave(); await themSay('xw', ['嗯……', '好', '我发', '禾禾，谢谢你']); } },
      { t: '原谅不了。但你得给我作证。', go: async () => { set('noForgive', 1); set('confess', 1); addEv('E_confess', 'doc'); chg({ mental: -2 }); safeSave(); await themSay('xw', ['好', '我说', '这是我欠你的']); } },
      { t: '你走吧。我不想再看见你。', go: async () => { set('cutoff', 1); set('confess', 1); addEv('E_confess', 'doc'); chg({ mental: -8 }); safeSave(); await themSay('xw', ['嗯……', '好']); } }
    ] }
  ], 'd4_xw');
  ck(gen); safeSave();
  await S('', '你最好的朋友。'); ck(gen);
  await S('内心', '大一那年你发烧，是她背你去的校医院。\n你一直把她当家里人。', 'self'); ck(gen);
};
SCHED.d4_1400 = async () => {
  const gen = currentGen();
  ck(gen);
  await chatScene('tree', [
    '同学，我是树洞运营', '考虑做个独家专访吗', '你讲讲你的故事，哭一哭，流量费 5000', '你现在这么火，不变现可惜了',
    { pick: [
      { t: '不。', go: async () => { set('noMedia', 1); safeSave(); await themSay('tree', ['行吧', '那你自己扛着']); } },
      { t: '……5000？', go: async () => {
        await themSay('tree', ['对，先签个协议', '明天下午来工作室']);
        const accepted = await ui.choice({
          title: '参加专访？',
          desc: '签协议，明天下午去工作室。专访费 5000 元。',
          opts: [{ t: '同意参加' }, { t: '不参加' }]
        });
        if (accepted === 0) set('media', 1);
        else { set('noMedia', 1); await themSay('tree', ['行吧', '那你自己扛着']); }
        safeSave();
      } }
    ] }
  ], 'd4_tree');
  ck(gen); safeSave();
  await S('内心', '五千块。\n你一年助学金是三千三。', 'self'); ck(gen);
};
SCHED.d4_1600 = async () => {
  const gen = currentGen();
  ck(gen);
  await chatScene('anon', [
    { sys: '匿名同学' }, '我是树洞的兼职编辑', '我看不下去了',
    { t: '这条是阿树推给营销号的。按播放量分成', ill: 'coopShot', ev: 'E_coop' },
    '你这件事，从头到尾就是生意。',
    { pick: [
      { t: '谢谢你。我会存好。', go: async () => { set('coopKind', 1); safeSave(); } },
      { t: '把阿树的真名给我。', go: async () => { set('wantDoxx', 1); safeSave(); await themSay('anon', ['嗯……', '你要干什么']); } }
    ] }
  ], 'd4_anon');
  ck(gen); safeSave();
  if (F('wantDoxx')) {
    await S('', '对方停了一会儿，发来一条打码截屏，姓名和院系都在里面。'); ck(gen);
  }
  await S('', '生意。'); ck(gen);
  await S('内心', '原来你的名字，也能卖钱。', 'self'); ck(gen);
};
SCHED.d4_1730 = async () => {
  const gen = currentGen();
  ck(gen);
  if (!F('wantDoxx')) return;
  const i = await ui.choice({ title: '阿树的名字', desc: '你看着那条打码截屏：大四，新闻系，学生会前部长。', opts: [
    { t: '发出去。让所有人看看他是谁。', d: '他怎么对你，你就怎么对他。' },
    { t: '交给学校和警方。', d: '走程序。慢，但干净。' }
  ] });
  ck(gen);
  if (i === 0) {
    set('doxxBack', 1); chg({ heat: 8, support: 6, mental: -2 });
    addPost('gua', { author: '陈禾', mine: true, time: '10-12 17:41', tag: '当事人', tagCls: 'blue', text: '树洞运营阿树，真名不藏了。新闻系大四。<br>你们的流量生意，他抽成。', like: 90000, share: 40000, cmtBase: 5200 });
    safeSave();
    await S('', '一个小时后，阿树的手机号和宿舍号也出现在网上。'); ck(gen);
    await S('内心', '你盯着屏幕，心里有点痛快。\n然后你去洗了把脸。', 'self'); ck(gen);
  } else {
    set('lawful', 1); chg({ mental: 3 });
    safeSave();
    await S('', '你把截图存进取证夹，附上了说明。'); ck(gen);
  }
};
SCHED.d4_1830 = async () => {
  const gen = currentGen();
  ck(gen);
  const p = addPost('gua', { author: '江城校园新鲜事', time: '10-12 18:26', tag: '视频', tagCls: 'red', text: '反转？贫困生母亲收入证明造假，助学金还能发吗？<br><span class="tag">#贫困生用菠萝18#</span>', ill: 'videoCover', like: 120000, share: 51000, cmtBase: 9000 });
  seed(p, 4, 9);
  chg({ heat: 8, support: -3 });
  safeSave();
  await ui.notify({ app: 'gua', postId: p.id, title: '瓜田', body: '「江城校园新鲜事」又发了一条视频' }); ck(gen);
  await S('', '营销号跟进得很快。'); ck(gen);
};
async function day4Intro() {
  const gen = currentGen();
  ck(gen);
  storyEffect('initial', 'day4', () => {
    G.day = 4; G.cp = ''; G.clock = t2m('07:50'); G.heat = 68; G.heatTarget = 88;
  });
  await ui.dayCard({ d: '第四天 · 10月12日 周一', title: '瑕疵', sub: '你妈的收入证明，被人翻出来了。' }); ck(gen);
  await aidResult(); ck(gen);
  await scene('dormmorning'); ck(gen);
  await S('', '早上七点五十。'); ck(gen);
  P.income = addPost('gua', {
    author: '知情人', time: '10-12 07:41', tag: '独家', tagCls: 'red',
    text: '她妈的收入证明写 2400，实际 3200。<br>贫困证明造假，还有什么好说的。', ill: 'docPaper:income', like: 71000, share: 26000, cmtBase: 6100,
    ev: 'E_income', noManualEv: true
  });
  seed(P.income, 4, 12);
  addEv('E_income', 'doc');
  chg({ heat: 8, support: -5, mental: -4 });
  safeSave();
  await ui.notify({ app: 'gua', postId: P.income.id, title: '瓜田', body: '新爆料：她母亲的收入证明对不上' }); ck(gen);
  await S('', '2400。3200。'); ck(gen);
  await S('内心', '八百块。全勤奖。', 'self'); ck(gen);
  await S('', '大一那年，妈为了让你评上一档，把全勤奖从收入证明里抹了。'); ck(gen);
  await S('妈妈', '少写八百，妈心里踏实。'); ck(gen);
  await S('内心', '这是真的。\n你没法否认。', 'self'); ck(gen);
  const c = await ui.choice({ title: '这件事你打算怎么说', desc: '所有人都在等你的回应。', opts: [
    { t: '承认。', d: '「收入证明少算了 800 块全勤奖。这是我们家的问题，我认。但手机和助学金没关系。」' },
    { t: '否认。', d: '「收入证明没问题。」' },
    { t: '不回应。', d: '只发手机和账本的证据，别的不提。' }
  ] });
  ck(gen);
  if (c === 0) {
    set('honest', 1); chg({ support: 9, mental: -3 }); safeSave();
    await S('', '评论区安静了一会儿。'); ck(gen);
    await S('', '然后有人说：差八百块全勤奖，这也叫造假？'); ck(gen);
    await S('', '也有人说：你们工资条上有没有全勤奖。'); ck(gen);
  } else if (c === 1) {
    set('denied', 1); chg({ support: 3, mental: -4 }); safeSave();
    await S('', '发出去以后，你盯着屏幕看了很久。'); ck(gen);
  } else {
    set('dodged', 1); chg({ support: -2, mental: -2 }); safeSave();
    await S('', '你没提那八百块。\n他们都看见了。'); ck(gen);
  }
}
async function day4Free() {
  const gen = currentGen();
  ck(gen);
  if (!G.sched.some(s => s.day === 4)) { sched('10:30', 'd4_1030'); sched('11:00', 'd4_1100'); sched('14:00', 'd4_1400'); sched('16:00', 'd4_1600'); sched('17:30', 'd4_1730'); sched('18:30', 'd4_1830'); }
  startFree(3, G.obj || D4_OBJ);
  G.cp = 'd4:free'; safeSave(); saveCk();
  await resumeScheduled(); ck(gen);
  await waitFree(); ck(gen);
  await flushSched(); ck(gen);
}
async function day4Night() {
  const gen = currentGen();
  ck(gen);
  storyEffect('initial', 'night4', () => { G.cp = 'd4:night'; G.clock = t2m('23:55'); });
  await scene('dormlate'); ck(gen);
  await S('', hotRank() <= 20 ? '热搜第 ' + hotRank() + ' 位。' : '你的话题还在被转发。'); ck(gen);
  const names = Object.values(G.ev).map(e => EVD[e.id].name);
  await S('内心', '明天，评议会。\n' + (names.length ? '你手里有：' + names.join('、') + '。' : '你手里什么都没有。'), 'self'); ck(gen);
  await ui.judge({
    tag: '第四夜 · 判定', title: '这一天你做了什么',
    items: [
      { t: '收入证明的瑕疵', d: F('honest') ? '你承认了。有人说：差八百块全勤奖，这也叫造假？' : F('lied') ? '你否认了，然后被拆穿' : F('denied') ? '你否认了。暂时没人拆穿' : '你绕开了它', st: F('honest') ? 'ok' : F('denied') ? 'warn' : 'no' },
      { t: '林晓雯', d: F('cutoff') ? '你断绝了联系，承认投稿的聊天记录已存证' : F('confess') ? '她承认了匿名投稿，聊天记录已存证' : '没有结果', st: okSt(G.ev.E_confess) },
      { t: '树洞运营的报价', d: F('media') ? '你答应参加专访，约定 5000 元' : F('noMedia') ? '你拒绝了' : '没有回复', st: F('media') ? 'warn' : F('noMedia') ? 'ok' : 'no' },
      { t: '造谣源头', d: '证据链 ' + chain('C5') + '%' + (G.ev.E_coop ? ' · 已拿到树洞与营销号的合作截图' : ''), st: chain('C5') >= 60 ? 'ok' : chain('C5') >= 30 ? 'warn' : 'no' },
      { t: '心理值', d: G.mental + ' / 100', st: G.mental >= 50 ? 'ok' : G.mental >= 28 ? 'warn' : 'no' }
    ],
    res: '明天上午九点，评议会。<br>要说的就两件事：<b>钱是哪来的</b>，<b>家里到底困不困难</b>。'
  });
  ck(gen);
  G.cp = 'done'; safeSave();
  ui.hideStory();
}
async function day4() {
  const gen = currentGen();
  ck(gen);
  const cp = G.cp || '';
  if (cp !== 'd4:free' && cp !== 'd4:night') { await day4Intro(); ck(gen); }
  if (cp !== 'd4:night') { await day4Free(); ck(gen); }
  await day4Night(); ck(gen);
}

/* ---------- 第五天 ---------- */
async function day5() {
  const gen = currentGen();
  ck(gen);
  storyEffect('initial', 'day5', () => {
    G.day = 5; G.cp = ''; G.clock = t2m('08:40'); G.heat = 82; G.heatTarget = 58;
  });
  await ui.dayCard({ d: '第五天 · 10月13日 周二', title: '终局', sub: '事情该有个说法了。' }); ck(gen);
  await aidResult(); ck(gen);
  if (F('media')) { await mediaPath(); return; }
  advanceClock('09:00');
  await scene('review'); ck(gen);
  await S('', '上午九点。学院 302。'); ck(gen);
  await S('', '除了周老师，还有两个人：学工办主任，评议小组组长。'); ck(gen);
  await S('学工办主任', '陈禾，今天叫你来，就是把事情说清楚。'); ck(gen);
  const c1 = chain('C1'), c3 = chain('C3');
  let v;
  if (F('gaveUp')) v = 'gave';
  else if (c1 >= 70 && F('honest') && c3 >= 60) v = 'clear';
  else if (c1 >= 45) v = 'half';
  else v = 'fail';
  if (v === 'clear') {
    set('verdictClear', 1); chg({ support: 25, mental: 10, heat: -22 }); safeSave();
    await S('学工办主任', '流水、兼职记录、助学金去向，材料都齐。'); ck(gen);
    await S('学工办主任', '全勤奖那八百块，你主动说了。这个按规定处理。'); ck(gen);
    await S('学工办主任', '助学金按原来的评定发。学院会出通报。'); ck(gen);
    await S('', '周老师看了你一眼，没说话。'); ck(gen);
  } else if (v === 'half') {
    set('verdictHalf', 1); chg({ support: 8, mental: -6, heat: -10 }); safeSave();
    await S('学工办主任', '你的材料，能证明手机是自己买的。'); ck(gen);
    await S('学工办主任', '但事情闹成这样。评议小组决定，助学金先缓一缓，下学期再说。'); ck(gen);
    await S('学工办主任', '陈禾，你也理解一下学院的难处。'); ck(gen);
  } else if (v === 'fail') {
    set('verdictFail', 1); chg({ support: -6, mental: -14, heat: -8 }); safeSave();
    await S('学工办主任', '材料不齐。'); ck(gen);
    await S('学工办主任', '评议小组决定：取消你今年的助学金资格。'); ck(gen);
    await S('', '你听见自己说：好。'); ck(gen);
  } else {
    set('verdictGave', 1); chg({ mental: -10, heat: -8 }); safeSave();
    await S('学工办主任', '你自己写了放弃申请。'); ck(gen);
    await S('学工办主任', '那就这样吧。'); ck(gen);
  }
  advanceClock('10:30');
  await S('', '十点半。手机弹出一条推送。'); ck(gen);
  if (G.ev.E_police) {
    await ui.notify({ app: 'sys', title: '警情通报', body: '关于「江城理工学院学生信息被公开」一事的通报' }); ck(gen);
    await S('', '通报里写着：开盒的人被依法行政拘留。'); ck(gen);
    if (G.ev.E_doxx && G.ev.E_doxx.s >= 2) { await S('', '营销号「江城校园新鲜事」被平台封禁。'); ck(gen); chg({ support: 10, heat: -12 }); }
    else { await S('', '营销号还在。只是换了个名字。'); ck(gen); }
  } else {
    await S('', '没有人报警。'); ck(gen);
    await S('', '开盒的人换了个小号，继续在评论区说：她活该。'); ck(gen);
    chg({ mental: -5 });
  }
  if (G.ev.E_confess && G.ev.E_coop) {
    await S('', '树洞运营者阿树被学校处分，账号注销。'); ck(gen);
    await S('', '林晓雯在班级群里道了歉。'); ck(gen);
    chg({ support: 8, heat: -8 });
  } else if (G.ev.E_coop) {
    await S('', '树洞运营者阿树被学校处分，账号注销。'); ck(gen);
    chg({ support: 5, heat: -6 });
  } else if (G.ev.E_confess) {
    await S('', '林晓雯在班级群里道了歉。'); ck(gen);
    await S('', '树洞还在运营。阿树还在接推广。'); ck(gen);
    chg({ support: 3 });
  }
  safeSave();
  if (F('forgive')) {
    await chatScene('xw', [{ t: '禾禾' }, { t: '我搬出去了' }, { t: '这是我欠你的' }, { t: '你以后……还会理我吗' }, { pick: [{ t: '会。', go: async () => { set('xwBack', 1); chg({ mental: 4 }); safeSave(); } }, { t: '不会。' }] }], 'd5_xw');
    ck(gen); safeSave();
  } else if (F('noForgive') || F('cutoff')) {
    await themSay('xw', ['我搬出去了', '对不起']); ck(gen);
    chg({ mental: -2 });
    safeSave();
  }
  advanceClock('15:00');
  await scene('dormafternoon'); ck(gen);
  await S('', '下午三点。热搜榜上已经找不到你了。'); ck(gen);
  advanceClock('15:12');
  if (G.ev.E_coop) {
    P.next = addPost('gua', { author: '匿名', time: '10-13 15:12', tag: '新投稿', tagCls: 'gold', text: '【投稿】我们学校也有一个贫困生，用着最新款菠萝。<br>有人认识吗？', like: 420, share: 31 });
    seed(P.next, 1, 8);
    await ui.notify({ app: 'gua', postId: P.next.id, title: '瓜田', body: '同校的匿名墙上出现了一条新投稿' }); ck(gen);
    await S('', '一个新开的匿名墙上出现了一条投稿。'); ck(gen);
  } else {
    P.next = addPost('wall', { author: '匿名', time: '10-13 15:12', tag: '新投稿', tagCls: 'gold', text: '【投稿】我们学校也有一个贫困生，用着最新款菠萝。<br>有人认识吗？', like: 420, share: 31 });
    seed(P.next, 1, 8);
    await ui.notify({ app: 'wall', postId: P.next.id, title: '江理树洞', body: '你关注的话题有新投稿' }); ck(gen);
    await S('', '树洞上出现一条新的投稿。'); ck(gen);
  }
  await S('', '「我们学校也有一个贫困生，用着最新款菠萝。」'); ck(gen);
  await S('内心', '评论区那些话，你都见过。', 'self'); ck(gen);
  const last = await ui.choice({ title: '最后', desc: '你知道那条投稿接下来会怎么样。', opts: [
    { t: '存证。然后私信那个同学。', d: '把这一套，教给下一个人。' },
    { t: '关掉手机。', d: '你累了。' }
  ] });
  ck(gen);
  if (last === 0) {
    set('helped', 1); chg({ mental: 6 }); safeSave();
    await S('', '你按下了存证。'); ck(gen);
    await S('', '然后打出一行字：'); ck(gen);
    await S('内心', '先别解释。先存证。', 'self'); ck(gen);
  }
  ui.hideStory();
}
async function mediaPath() {
  const gen = currentGen();
  ck(gen);
  advanceClock('14:00');
  await scene('studio'); ck(gen);
  await S('', '下午两点。阿树的工作室。'); ck(gen);
  await S('', '化妆镜，补光灯，一台手机架在面前。'); ck(gen);
  await S('阿树', '放松点。你就当跟朋友聊天。'); ck(gen);
  await S('', '你讲了三十分钟。讲旧手机，讲账本，讲妈妈。'); ck(gen);
  await S('内心', '你说的都是真的。\n可你听着，像在背稿。', 'self'); ck(gen);
  ui.hideStory();
}

/* ================= 结局 ================= */
function decideEnding() {
  if (G.mental < 25) return 'E5';
  if (F('doxxBack') || (G.insults || 0) >= 2) return 'E4';
  if (F('media')) return 'E3';
  if ((F('verdictFail') || F('verdictGave')) && G.mental < 42) return 'E5';
  if (F('verdictClear') && chain('C5') >= 60 && !F('lied') && G.ev.E_police) return F('helped') ? 'E6' : 'E1';
  return 'E2';
}
function endVerdictSentence() {
  if (F('verdictClear')) return '学院公告栏贴了通报，说手机的事查清了，助学金按原来的评定发。';
  if (F('verdictHalf')) return '助学金先缓发，下学期再说。';
  if (F('verdictFail')) return '今年的助学金资格被取消了。';
  if (F('verdictGave')) return '助学金是你自己写申请放弃的。';
  return '';
}
function endPoliceLine() {
  const hasPolice = !!(G && G.ev && G.ev.E_police);
  const doxxStrong = !!(G && G.ev && G.ev.E_doxx && G.ev.E_doxx.s >= 2);
  if (hasPolice) {
    return '开盒的人被行政拘留。' + (doxxStrong ? '营销号「江城校园新鲜事」也被平台封了。' : '营销号没被封，删了视频，换了个名字。');
  }
  return '你没报警。开盒的人换了个小号，还躲在匿名账号后面；营销号删了视频，换个名字，接着发下一个故事。';
}
function endTreeholeLine() {
  if (G && G.ev && G.ev.E_coop) return '树洞运营阿树被学校处分，树洞注销了。';
  if (G && G.ev && G.ev.E_confess) return '但没有树洞和营销号合作的直接证据，树洞还在运营，阿树还在接推广。';
  return '树洞还在运营。';
}
function endXwPara(withPhone) {
  if (F('xwBack')) {
    return withPhone
      ? '<p>你还是用那台菠萝18。手机壳是晓雯以前送的，裂了道缝，你没换。她搬出去了，也道了歉。你们偶尔还联系，只是回不到从前了。</p>'
      : '<p>晓雯搬出去了，也道了歉。你们还留着联系方式，只是有些距离，回不到大一那年。</p>';
  }
  if (F('forgive')) {
    return withPhone
      ? '<p>你还是用那台菠萝18。晓雯搬出去了，在班级群里道过歉。你接受了她作证的那一步，但也没再跟她走近。</p>'
      : '<p>晓雯搬出去了，在班级群里道了歉。你接受了她的坦白，但也把距离拉开了。</p>';
  }
  if (F('noForgive')) {
    return withPhone
      ? '<p>你还是用那台菠萝18，换了个透明壳。晓雯搬走前替你作了证，也道了歉。你认她这份交代，但没勉强自己原谅。</p>'
      : '<p>晓雯搬走了。走之前她替你作证、道了歉。你没说原谅，也没为难她。</p>';
  }
  if (F('cutoff')) {
    return withPhone
      ? '<p>你还是用那台菠萝18，换掉了原来的手机壳。你和晓雯断了联系，她搬出了宿舍。你不后悔。</p>'
      : G.ev.E_confess
        ? '<p>你和晓雯断了联系，她搬出了宿舍。她承认投稿的聊天记录，还在你的取证夹里。</p>'
        : '<p>你和晓雯断了联系，她搬出了宿舍。你没勉强自己原谅她。</p>';
  }
  return withPhone
    ? '<p>你还是用那台菠萝18。宿舍安静了很多，你把桌面收拾得很整齐。</p>'
    : '';
}
const END_TEXT = {
  E1: {
    tag: '结局 · 清白', title: '清白', good: true,
    get hint() {
      return '证据够硬。你承认了收入证明的瑕疵，也报了警、拿到了造谣源头的证据' + (G && G.ev && G.ev.E_coop ? '' : '（虽然还没拿到树洞和营销号的分账截图）') + '。只是最后你关了手机，没点开那条新投稿。';
    },
    body: () =>
      '<p>11 月 3 号，学院门口的公告栏贴了一张通报。</p>' +
      '<p>助学金按原来的评定发。' + endPoliceLine() + endTreeholeLine() + '</p>' +
      endXwPara(true) +
      '<p>妈妈回去上班了。月底发工资那天，她给你转了 800，备注写：全勤奖。</p>' +
      '<p>那些骂过你的人，没有谁出来道歉。新的热搜一上来，这件事就没人再提了。</p>' +
      '<p>但至少这一次，你没让他们把你按下去。</p>'
  },
  E2: {
    tag: '结局 · 互联网的记忆', title: '互联网的记忆', good: false,
    get hint() {
      const gaps = [];
      if (!F('verdictClear')) {
        if (F('verdictGave')) gaps.push('第三天写了放弃申请');
        else if (F('lied')) gaps.push('第四天否认全勤奖差额，被拆穿了');
        else if (F('dodged')) gaps.push('第四天绕开了收入证明的瑕疵');
        else gaps.push('手机款来源或困难认定的证据不够');
      }
      if (!G || !G.ev || !G.ev.E_police) gaps.push('报警没成，回执没拿到');
      if (chain('C5') < 60) gaps.push('「造谣源头」证据链不到 60%');
      if (!gaps.length) return '你保住了清白，但线上那些责任和源头，还是没能追到底。';
      return '事情过去了，但关键的一块还差着：' + gaps.join('；') + '。';
    },
    body: () => {
      const hasPolice = !!(G && G.ev && G.ev.E_police);
      const hasCoop = !!(G && G.ev && G.ev.E_coop);
      const verdict = endVerdictSentence();
      let summary = '';
      if (verdict) summary += verdict;
      else summary += '事情还没等到一个正式结论，就已经冷下来了。';
      summary += ' ' + endPoliceLine();
      if (hasCoop) summary += ' 阿树受了处分，树洞账号也注销了。';
      else if (G && G.ev && G.ev.E_confess) summary += ' 林晓雯在班级群里道了歉，但树洞还在运营，阿树还在接推广。';
      else summary += ' 评论区那些人散了，没人再为说过的话停下来。';
      let gapNote = '';
      if (F('verdictClear') && !hasPolice) gapNote = '学校还了你清白，网上那些东西却没留下影子。';
      else if (F('verdictClear') && hasPolice && chain('C5') < 60) gapNote = '挪用助学金的说法是洗清了，开盒的人也拘了，但偷拍和推流那条线，还是没拼全。';
      else if (F('verdictClear')) gapNote = '通报贴了出去，能查到的线也追了一截，但网上那些跟风散去的人，不会再回头。';
      else if (F('lied')) gapNote = '收入证明上那八百块被抓住了话柄，本来能说清的事，变成了百口莫辩。';
      else if (hasPolice && hasCoop) gapNote = F('verdictGave')
        ? '开盒的人和树洞运营都付出了代价，可你签下的那份放弃申请，没法再撤回来了。'
        : '开盒的人和树洞运营都付出了代价，可手机款和家里那本账，在助学金这件事上还是留下了缺口。';
      else if (hasPolice) gapNote = F('verdictGave')
        ? '开盒的人拘了，可树洞还在，你签下的那份放弃申请也没法再收回。'
        : '开盒的人是拘了，可最初把照片推上热搜的人还在原地，助学金的事也还留着缺口。';
      else if (hasCoop) gapNote = F('verdictGave')
        ? '树洞是关了，可你没报警，开盒的人还在暗处；助学金也因为那份放弃申请彻底没了。'
        : '树洞是关了，可你没报警，开盒的人还在暗处，助学金的事也还悬着。';
      else gapNote = '有些事追回来了一点，但最该负责的那个人，还是没找到。';
      return '<p>事情慢慢过去了。</p>' +
        '<p>' + summary + '</p>' +
        '<p>' + gapNote + '</p>' +
        '<p>妈妈休息了几天，回去上班。店里没人再提这件事。</p>' +
        '<p>你把菠萝18卖了二手，换了个一千多的。同学问起，你说：想换个清净。</p>' +
        '<p>只有你自己知道，那台手机里存着十四个月的账，和一段没几个人相信的清白。</p>' +
        '<p>后来有人在网上问：江理那个贫困生后来怎么样了？</p>' +
        '<p>「哦，她啊。」</p>' +
        '<p>没人再说下去。</p>';
    }
  },
  E3: {
    tag: '结局 · 流量祭品', title: '流量祭品', good: false,
    get hint() { return '你同意参加树洞运营的专访，之后去了工作室。专访上线后，你分到 5000 元。'; },
    body: () =>
      '<p>专访视频三天后上线。标题是《贫困生买菠萝18之后，我采访了她》。</p>' +
      '<p>播放量两千万。你分到 5000 块。</p>' +
      '<p>你在镜头前哭了。那是真的。评论区说，哭得真好。</p>' +
      (G && G.ev && G.ev.E_police ? '<p>派出所此前已经就开盒的事受案，可专访一上线，所有人还是只盯着「卖惨」两个字。</p>' : '') +
      '<p>第二周，营销号开始做「贫困生后续」。妈妈在超市理货的背影也被拍了，标题叫《她妈一个月三千二》。</p>' +
      '<p>你要求删除。对方说：这是你自己签的协议。</p>' +
      '<p>5000 块，够你交一学期的住宿费。</p>' +
      '<p>也够让你明白，你的眼泪、你妈的背影，在他们那儿都是货。</p>' +
      '<p>三个月后，账号被封，理由是「涉嫌消费贫困话题」。</p>' +
      '<p>那时候你已经不敢再打开任何一个社交平台。</p>'
  },
  E4: {
    tag: '结局 · 以暴制暴', title: '以暴制暴', good: false,
    get hint() {
      return F('doxxBack')
        ? '你把阿树的真实信息发到了网上，别人也开始人肉他。'
        : '你几次在评论区骂回去、挂人，伤害又绕了回来。';
    },
    body: () => {
      if (F('doxxBack')) {
        const extra = (F('verdictClear') ? '评议会已经证明，你买手机的钱是干净的。' : '') +
          (G && G.ev && G.ev.E_police ? '派出所也在查开盒你的人。' : '');
        const hasCoop = !!(G && G.ev && G.ev.E_coop);
        const acctLine = hasCoop
          ? '<p>三天后，连同他自己的私人账号也一并注销了，只在群里留下一句对不起。</p>'
          : '<p>三天后，他注销账号，在群里说了句对不起。</p>';
        return '<p>阿树的手机号、宿舍号，还有他爸妈的单位，被挂上了热搜。</p>' +
          acctLine +
          '<p>你赢了。评论区有人叫你爽姐，还有人给你打赏。</p>' +
          '<p>然后学校找你。</p>' +
          '<p>「你和他，做的是同一件事。」</p>' +
          (extra ? '<p>' + extra + '学校还是按同一条规则，给了你记过处分。</p>' : '<p>你被记过处分。理由是：侵犯他人隐私。</p>') +
          '<p>你想说，我只是把真相说出来。话到嘴边，你发现阿树当初也是这么说的。</p>' +
          '<p>那天晚上你关了机。屏幕黑之前，你看见自己的头像被做成了表情包。</p>';
      }
      return '<p>你在评论区骂回去，一次，两次，还把带头的人挂了出来。</p>' +
        '<p>评论区热闹了三天。有人叫好，有人把你的话截成合集，配了个标题「受害者也在网暴」，发到了更大的号上。</p>' +
        '<p>舆论没站你这边。它只是把你拉进了同一摊泥里。</p>' +
        '<p>学院找你谈话。处分通告里写着：在网络空间发布辱骂言论、挂人引战，造成不良影响。</p>' +
        '<p>你想说，是他们先骂我的。可你张了张嘴，已经分不清哪句是还手，哪句是伤人。</p>' +
        '<p>那天晚上你关了机。屏幕黑之前，你看见自己的头像被做成了表情包。</p>';
    }
  },
  E5: {
    tag: '结局 · 休学', title: '休学', good: false,
    get hint() {
      const reason = G && G.mental < 25
        ? '心理值降到 25 以下，连着被网暴、被孤立，你实在撑不住了'
        : '助学金没保住，心理值也低于 42，你想先离开这个环境';
      return reason + '。每天「深呼吸」（+12 心理）、开「一键防护」、找妈妈或朋友，都能帮你缓一缓。离开或求助，都不是你的错。';
    },
    body: () => {
      const note = F('verdictClear')
        ? '<p>学院通报贴出来了。可你已经没力气走进教室，去听别人怎么议论。</p>'
        : (F('verdictFail') || F('verdictGave'))
          ? '<p>助学金没保住，你也撑不住每天睁眼就看见那块屏幕。</p>'
          : '';
      return '<p>10 月 16 号，你办了休学。</p>' +
        '<p>手续很简单：一张表，一个章。</p>' +
        note +
        '<p>妈妈来宿舍收拾东西，什么都没问。她把那台菠萝18包了三层，塞进箱子最底下。</p>' +
        '<p>「不读了也好。」她说，「妈养得起你。」</p>' +
        '<p>回县城的车上，你靠着窗。手机里还有 99+ 条未读，你一条都没点开。</p>' +
        '<p>你想起大一那年，妈妈蹲在走廊里哭。那时候你想的是，好好读书。</p>' +
        '<p>车过隧道，你突然想问一句：</p>' +
        '<p>那些骂过我的人，现在在干嘛？</p>' +
        '<p>没人回答。车窗外是别人的热闹，跟你没关系了。</p>';
    }
  },
  E6: {
    tag: '隐藏结局 · 下一个证人', title: '下一个证人', good: true,
    get hint() {
      return '手机款的来源、家里的困难，你都证清楚了；全勤奖的差额你认了，警也报了，造谣源头的证据也拼齐了。最后，你把存证的方法教给了下一个人。';
    },
    body: () => {
      const hasCoop = !!(G && G.ev && G.ev.E_coop);
      const afterWeek = hasCoop
        ? '<p>一周后，那个新帖被平台下架了。阿树的原树洞账号已经注销，新开的匿名墙也没炒起来。</p>'
        : '<p>一周后，那条帖子被删了。还在运营的树洞这次没再置顶。</p>';
      const xwLine = endXwPara(false);
      return '<p>那天晚上，你给那个被投稿的同学发了条私信。</p>' +
        '<p>「先别解释。先存证。」</p>' +
        '<p>你把取证夹的用法一条一条打过去：单张截图容易被质疑，尽量录屏、打时间戳，或者去公证；先报警，再举报；别一个人扛。</p>' +
        '<p>对方回：谢谢你。</p>' +
        '<p>11 月 3 号，学院贴出通报，助学金按原评定发。' + endPoliceLine() + '</p>' +
        afterWeek +
        xwLine +
        '<p>你还是每天去图书馆打工，还是记账，还是用那台菠萝18。</p>' +
        '<p>你没变成什么英雄。你只是知道了，再遇到这种事，该怎么办。</p>' +
        '<p>这已经很难得了。</p>';
    }
  }
};
async function endGame(id) {
  if (!G || G.ended) return;
  const savedG = G;
  cancelRun();
  G = savedG;
  G.ended = id;
  G.free = false;
  hush();
  closeIllZoom();
  meta.endings[id] = 1;
  saveMeta();
  clearSave();
  const E = END_TEXT[id];
  const r = await ui.ending({ tag: E.tag, title: E.title, body: E.body(), good: E.good, hint: E.hint });
  if (r === null) return;
  if (r === 'again') { P = {}; clearSave(); clearCk(); G = newGame(); runGame(0); }
  else if (r && r.day) { const s = loadCk(r.day); if (s) { G = s; pruneCk(r.day); relink(); runGame(G.day); } else showTitle(); }
  else if (r === 'title') showTitle();
}

/* ================= 标题与主流程 ================= */
function relink() {
  const all = G.posts.wall.concat(G.posts.gua); const f = (id) => all.find(p => p.ev === id);
  P = { wall: f('E_wall'), video: f('E_video'), rumor: f('E_rumor'), doxx: f('E_doxx'), income: f('E_income') };
}
function showTitle() {
  cancelRun();
  hush();
  closeIllZoom();
  saveFailed = false;
  lastSaveError = '';
  _lastSaveWarnAt = 0;
  renderSaveBanner();
  G = newGame();
  P = {};
  renderHud();
  const s = loadSave() || (ckDays().length ? loadCk(ckDays().slice(-1)[0]) : null);
  const t = h('<div id="title" data-sb="#fff"><h1>菠萝<span>18</span></h1>' +
    '<div class="tagline">反网络暴力互动体验</div><div class="sp"></div>' +
    '<div class="menu"><button class="main" id="t-new">开始</button>' +
    '<button id="t-cont"' + (s ? '' : ' disabled') + '>继续' + (s ? '<small>第 ' + s.day + ' 天</small>' : '') + '</button></div></div>');
  view.reset(); view.show(t);
  $('#t-new', t).onclick = () => { sfx.init(); sfx.tap(); clearSave(); clearCk(); G = newGame(); runGame(0); };
  const c = $('#t-cont', t); if (s) c.onclick = () => { sfx.init(); sfx.tap(); G = s; relink(); runGame(G.day); };
}
async function runGame(start) {
  const gen = startRun();
  try {
    ui.hideStory();
    const days = [null, day1, day2, day3, day4, day5];
    if (start === 0) { await prologue(); ck(gen); }
    for (let d = Math.max(1, start); d <= 5; d++) {
      ck(gen);
      if (G.ended) return;
      if (d === G.day && G.cp === 'done') continue;
      await days[d](); ck(gen);
    }
    if (!G.ended) endGame(decideEnding());
  } catch (e) {
    if (e === STALE) return;
    console.error(e);
    cancelRun();
    const m = $('#modal'); m.className = 'on center';
    m.innerHTML = '<div class="sheet"><h2>出了点问题</h2><div class="desc">这一段没走完。进度已经存到今天，<br>回到标题后点「继续」可以接着来。</div><div class="opts"><button class="opt"><span>回到标题</span></button></div></div>';
    await new Promise(res => { $('.opt', m).onclick = () => { m.className = ''; m.innerHTML = ''; res(); }; });
    showTitle();
  }
}
window.addEventListener('DOMContentLoaded', () => {
  const fit = () => {
    const w = innerWidth, hh = innerHeight;
    const s = w <= 480 ? 1 : Math.min(1, (hh - 24) / 844, (w - 24) / 390);
    document.documentElement.style.setProperty('--s', s.toFixed(3));
  };
  fit(); addEventListener('resize', fit);
  watchStatusTone();
  showTitle();
  setTimeout(preloadArt, 800);
});

/* 每段剧情独立保存。自由时间仍由玩家操作，不把一次行动当作整段剧情。 */
prologue = ((play) => () => runStory('prologue', play))(prologue);
day1Intro = ((play) => () => runStory('day1:intro', play))(day1Intro);
day1Night = ((play) => () => runStory('day1:night', play))(day1Night);
day2Intro = ((play) => () => runStory('day2:intro', play))(day2Intro);
day2Night = ((play) => () => runStory('day2:night', play))(day2Night);
day3Intro = ((play) => () => runStory('day3:intro', play))(day3Intro);
day3Night = ((play) => () => runStory('day3:night', play))(day3Night);
day4Intro = ((play) => () => runStory('day4:intro', play))(day4Intro);
day4Night = ((play) => () => runStory('day4:night', play))(day4Night);
day5 = ((play) => () => runStory('day5', play))(day5);
aidResult = ((play) => () => F('aidApplied') ? runStory('aid-result', play) : Promise.resolve())(aidResult);
mediaPath = ((play) => () => runStory('media-path', play))(mediaPath);
for (const key of Object.keys(SCHED)) {
  const play = SCHED[key];
  SCHED[key] = () => runStory('sched:' + key, play);
}
