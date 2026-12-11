'use strict';
/* ================= posts & comments ================= */
const NAMES = ['奶茶三分糖', '熬夜冠军', '小透明', '江理吃瓜人', '理性路人甲', '键盘侠本侠', '今天也要早睡', '脆皮大学生', '已阅', '不吃香菜', '用户7391', 'momo', 'momo', 'momo', '考研人', '会计狗', '隔壁班', '校医院常客', '吃瓜群众', '夜猫子', '柠檬精本精', '正义路人', '大一新生', '图书馆钉子户', '食堂干饭王', '匿名用户', '路人乙', '风吹麦浪', '南方小土豆', '早八人', '二食堂常客', '周末在干嘛', '阿伟', '芋泥波波', '不加香菜', '可乐要加冰'];
const LOCS = ['湖北', '广东', '江苏', '浙江', '山东', '四川', '北京', '上海', '河南', '湖南', '安徽', '陕西', '福建', '重庆', '河北', '辽宁', '江西', '广西'];
const fmtN = (n) => n >= 10000 ? (n / 10000).toFixed(n >= 100000 ? 0 : 1) + '万' : String(n);
function hash(s) { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) >>> 0; return x; }
const AV_HUES = [8, 24, 40, 62, 96, 148, 172, 196, 214, 232];
function avStyle(n) { const x = hash(n); return 'background:hsl(' + AV_HUES[x % AV_HUES.length] + ',34%,34%)'; }
function mkCmt(t, o = {}) { return Object.assign({ id: 'c' + (G.seq++), n: rnd(NAMES), loc: rnd(LOCS), t, like: Math.floor(Math.random() * 900) + 3, bad: false }, o); }
function addCmt(p, c) { ck(); c.id = c.id || ('c' + (G.seq++)); if (c.like === undefined) c.like = Math.floor(Math.random() * 900) + 3; p.cmts.push(c); return c; }
function addPost(app, p) {
  if (storyFrame) {
    const id = storyEffect('post', [app, p.ev || '', p.author, p.time, p.text], () => insertPost(app, p).id);
    return getPost(id);
  }
  return insertPost(app, p);
}
function insertPost(app, p) {
  ck();
  /* 重放开场/恢复存档时避免同一事件帖被插两遍 */
  if (p.ev) { const ex = G.posts.wall.concat(G.posts.gua).find(x => x.ev === p.ev); if (ex) return ex; }
  p.id = p.id || ('p' + (G.seq++)); p.app = app; p.cmts = p.cmts || []; p.like = p.like || 0; p.share = p.share || 0; G.posts[app].unshift(p); return p;
}
function getPost(id) { return G.posts.wall.concat(G.posts.gua).find(p => p.id === id); }
function livePosts() { return G.posts.wall.concat(G.posts.gua).filter(p => !p.deleted && !p.mine); }
function cmtHtml(c) {
  const name = c.me ? '你' : c.n;
  return '<div class="cmt' + (c.me ? ' me' : '') + '" data-c="' + c.id + '"><div class="av" style="' + avStyle(c.n) + '">' + esc(name[0]) + '</div><div class="c-b"><div class="c-n">' + esc(name) + (c.me ? '' : '<span>' + (c.loc || '') + '</span>') + '</div><div class="c-t">' + c.t + '</div><div class="like">♡ ' + fmtN(c.like || 0) + '</div></div></div>';
}
function illHtml(key) { const a = String(key).split(':'); return ART[a[0]](a[1]); }
/* 瓜田视频播放器：三帧循环。列表页和详情页都会渲染，靠 MutationObserver 自动接管 */
const VP = { DUR: 1500, FRAMES: 3 };
function vpInit(root) {
  $$('.vp', root || document).forEach(vp => {
    if (vp.dataset.ready) return; vp.dataset.ready = '1';
    const frs = $$('.fr', vp), bar = $('[data-vp-bar]', vp), vid = $('video', vp);
    let t = 0, on = true, iv = null, fallenBack = false, runFrames = null;
    /* 三帧循环：真视频播不了时的兜底 */
    const frames = () => {
      fallenBack = true;
      on = true;
      const paint = () => {
        const i = Math.floor(t / VP.DUR) % VP.FRAMES;
        frs.forEach((f, k) => f.classList.toggle('on', k === i));
        bar.style.width = (t % (VP.DUR * VP.FRAMES) / (VP.DUR * VP.FRAMES) * 100).toFixed(1) + '%';
      };
      runFrames = () => {
        clearInterval(iv);
        iv = setInterval(() => {
          /* 帖子被关掉后停止计时器，避免反复进出瓜田累积后台空转 */
          if (!vp.isConnected) { clearInterval(iv); iv = null; return; }
          if (experiencePaused()) return;
          t += 50; paint();
        }, 50);
      };
      vp.classList.remove('paused');
      vp.classList.add('playing');
      paint(); runFrames();
    };
    vp.addEventListener('click', (e) => {
      e.stopPropagation();
      on = !on;
      vp.classList.toggle('playing', on); vp.classList.toggle('paused', !on);
      if (fallenBack || !vid) {
        if (on) runFrames && runFrames(); else clearInterval(iv);
      } else {
        if (on) { const q = vid.play(); if (q && q.catch) q.catch(() => {}); } else vid.pause();
      }
    });
    if (!vid) { frames(); return; }
    /* 红圈要跟着人走：镜头从远景推到近景，她的头会往右下漂。位置是按成片实测的起止点线性插值。 */
    const ring = $('.ringc', vp), R0 = [118, 57], R1 = [144, 65];
    const track = () => {
      if (!vp.isConnected || !vid.isConnected) { raf = null; return; }
      if (vid.duration) {
        const p = vid.currentTime / vid.duration;
        bar.style.width = (p * 100).toFixed(1) + '%';
        if (ring) { ring.setAttribute('cx', (R0[0] + (R1[0] - R0[0]) * p).toFixed(1)); ring.setAttribute('cy', (R0[1] + (R1[1] - R0[1]) * p).toFixed(1)); }
      }
      raf = requestAnimationFrame(track);
    };
    let raf = requestAnimationFrame(track);
    vid.addEventListener('error', () => {
      if (fallenBack) return;
      fallenBack = true;
      if (raf) cancelAnimationFrame(raf);
      vid.remove();
      frames();
    }, { once: true });
    vp.classList.add('playing');
    const p = vid.play();
    if (p && p.catch) p.catch(() => {
      if (fallenBack || !vid.isConnected) return;
      vp.classList.remove('playing'); vp.classList.add('paused'); on = false;
    });
  });
}
new MutationObserver(() => vpInit()).observe(document.body, { childList: true, subtree: true });
function postHtml(p, detail) {
  const author = p.mine ? '你' : p.author;
  if (p.deleted) return '<div class="card"><div class="row"><div class="av" style="' + avStyle(p.author) + '">' + esc(author[0]) + '</div><div><div class="nm">' + esc(author) + '</div><div class="meta">' + p.time + '</div></div></div><div class="empty" style="padding:26px 0 14px">该内容已被删除' + (G.ev[p.ev] ? '<br><span class="pill green">你已存证</span>' : '') + '</div></div>';
  const ev = G.ev[p.ev];
  const baseCal = (typeof TIMELINE !== 'undefined' && TIMELINE.baseCalDay) ? TIMELINE.baseCalDay : 8;
  const del = p.delAt ? '<span class="pill red">' + (p.delDay && p.delDay > G.day ? (baseCal + p.delDay) + '日 ' : '') + p.delAt + ' 可能删除</span>' : '';
  let cmts = '';
  if (detail) {
    const list = G.shield ? p.cmts.filter(c => !c.bad) : p.cmts;
    const folded = G.shield ? p.cmts.filter(c => c.bad).length : 0;
    cmts = '<div class="cmts">' + list.map(cmtHtml).join('') + (folded ? '<div class="empty" style="padding:14px">已按「一键防护」折叠 ' + folded + ' 条不友善评论</div>' : '') + '</div>';
  }
  const canEv = !!(p.ev && !p.noManualEv);
  let repBtn = '';
  if (canEv && !p.mine) {
    const st = reportStateOf(p);
    if (st.status === 'approved') repBtn = '<button class="btn sm" data-act="rep" disabled>已通过</button>';
    else if (st.status === 'pending') repBtn = '<button class="btn sm" data-act="rep" disabled>审核中…</button>';
    else if (st.status === 'rejected') {
      const stronger = ev && ev.s > st.lastEvS;
      repBtn = '<button class="btn sm ' + (stronger ? 'go' : 'warn') + '" data-act="rep">' + (stronger ? '补强重提' : '重提举报') + '</button>';
    } else {
      repBtn = '<button class="btn sm warn" data-act="rep">举报</button>';
    }
  }
  return '<div class="card" data-post="' + p.id + '"><div class="row"><div class="av" style="' + avStyle(p.author) + '">' + esc(author[0]) + '</div><div style="flex:1"><div class="nm">' + esc(author) + (p.tag ? ' <span class="pill ' + (p.tagCls || 'gold') + '">' + p.tag + '</span>' : '') + '</div><div class="meta">' + p.time + '</div></div>' + del + '</div>' +
    '<div class="txt' + (detail ? ' big' : '') + '">' + p.text + '</div>' + (p.ill ? '<div class="ill">' + illHtml(p.ill) + '</div>' : '') +
    '<div class="stats"><span>♡ ' + fmtN(p.like) + '</span><span>评论 ' + fmtN(p.cmts.length + (p.cmtBase || 0)) + '</span><span>转发 ' + fmtN(p.share) + '</span></div>' +
    '<div class="acts">' + (detail ? '' : '<button class="btn sm" data-act="open">看评论</button>') + (canEv ? '<button class="btn sm ' + (ev ? '' : 'go') + '" data-act="cap">' + (ev ? '已存证 ' + '★'.repeat(ev.s) : '存证') + '</button>' : '') +
    repBtn + (p.mine ? '' : '<button class="btn sm" data-act="cmt">' + (p.replied ? '已评论' : '评论') + '</button>') + '</div>' + cmts + '</div>';
}
function bindPost(root, p, rerender) {
  const postOf = (el) => p || getPost(el.closest('[data-post]').dataset.post);
  $$('[data-act]', root).forEach(b => {
    b.onclick = async (e) => {
      e.stopPropagation(); if (ui.isBusy()) return; sfx.tap();
      const gen = currentGen();
      const post = postOf(b); if (!post) return;
      const a = b.dataset.act;
      if (a === 'open') openPost(post.id);
      else if (a === 'cap') await captureFlow(post);
      else if (a === 'rep') await reportFlow(post, b);
      else if (a === 'cmt') await replyFlow(post);
      if (!isGen(gen)) return;
      if (rerender) rerender();
      refreshBadges();
    };
  });
  $$('.card[data-post]', root).forEach(c => { c.onclick = (e) => { const il = e.target && e.target.closest ? e.target.closest('.ill') : null; if (il && !ui.isBusy() && zoomIll(il)) { e.stopPropagation(); sfx.tap(); return; } const post = postOf(c); if (post && !post.deleted && !ui.isBusy()) openPost(post.id); }; });
}
/* 阅读评论的代价 */
function readCost(p) {
  let n = 0;
  p.cmts.forEach(c => { if (!G.readCmt[c.id]) { G.readCmt[c.id] = 1; if (c.bad && !G.shield) n++; } });
  if (n) { chg({ mental: -n }); ui.toast('心理 -' + n); if (G.mental < 30) sfx.heart(); safeSave(); }
}
/* 从详情页返回时，列表还是进入前的快照：存证状态、评论数、未读徽标都要重画一遍 */
function redrawList() { const cur = view.cur; if (cur && cur._redraw) cur._redraw(); }
function openPost(id, chargeRead = true) {
  const p = getPost(id); if (!p) return;
  const app = h('<div class="app"><div class="app-h"><button class="back" aria-label="返回">' + BACK + '</button><h1>帖子详情</h1></div><div class="app-b"></div></div>');
  app.dataset.postId = id;
  const b = $('.app-b', app);
  const draw = () => { b.innerHTML = postHtml(p, true); bindPost(b, p, draw); if (typeof saveFailed !== 'undefined' && saveFailed) renderSaveBanner(b); };
  draw(); $('.back', app).onclick = () => { if (ui.isBusy()) return; sfx.tap(); view.back(); redrawList(); };
  view.push(app);
  G.presentation = { kind: 'post', app: p.app, id };
  if (chargeRead) readCost(p);
}

/* ================= 取证 / 举报 / 评论 ================= */
function reportStateOf(p) {
  if (!p) return { status: 'unsubmitted', lastEvS: 0, penalized: false };
  if (p.report && typeof p.report === 'object' && p.report.status) {
    return {
      status: p.report.status,
      lastEvS: p.report.lastEvS || 0,
      penalized: !!p.report.penalized
    };
  }
  if (p.deleted && p.reported) return { status: 'approved', lastEvS: 2, penalized: false };
  if (p.reported && !p.deleted) return { status: 'rejected', lastEvS: 1, penalized: true };
  return { status: 'unsubmitted', lastEvS: 0, penalized: false };
}
async function captureEvidence(evId, opts = {}) {
  const gen = currentGen();
  if (!isGen(gen)) return false;
  const def = EVD[evId];
  if (!def) return false;
  const have = G.ev[evId];
  const methods = ['shot', 'rec', 'ts'];
  if (F('notaryOpen') && opts.allowNotary !== false) methods.push('notary');
  const costText = (ap, cost) => (ap ? ap + ' 时间' : '免费') + (cost ? ' · ' + cost + ' 元' : '');
  const choiceOpts = methods.map(m => {
    const M = METHODS[m];
    const realCost = (m === 'notary' && F('legalAid')) ? 0 : M.cost;
    const desc = have && have.s >= M.s
      ? '已有同等或更强的存证'
      : (m === 'notary' && F('legalAid'))
        ? '法律援助已减免'
        : (m === 'shot' ? M.d + '；心理越低越容易手抖截糊' : M.d);
    return {
      t: M.name + '　' + '★'.repeat(M.s),
      d: desc,
      hint: costText(M.ap, realCost),
      disabled: (have && have.s >= M.s) || (M.ap > G.ap) || (realCost > G.money)
    };
  });
  choiceOpts.push({ t: '先不存' });
  try {
    const i = await ui.choice({ title: '取证：' + def.name, opts: choiceOpts });
    ck(gen);
    if (i < 0 || i >= methods.length) return false;
    const m = methods[i], M = METHODS[m];
    const curHave = G.ev[evId];
    if (curHave && curHave.s >= M.s) { ui.toast('已有同等或更强的存证'); return false; }
    const realCost = (m === 'notary' && F('legalAid')) ? 0 : M.cost;
    if (M.ap > G.ap) { ui.toast('今天没时间了'); return false; }
    if (realCost > G.money) { ui.toast('钱不够'); return false; }
    if (m === 'rec') {
      const ok = await ui.record({ hint: opts.recHint || '按住按钮录制，松手会暂停；点取消不保存。' });
      ck(gen);
      if (!ok) { ui.toast('录屏取消，没有存上'); return false; }
    } else if (m === 'ts') {
      await ui.process('时间戳存证', '正在生成可信时间戳…<br>第三方存证平台 · 30 元', 1900);
      ck(gen);
    } else if (m === 'notary') {
      await ui.process('公证', F('legalAid') ? '已获校法律援助减免，公证处正在免费保全…' : '公证处正在保全…<br>这会花掉你大半个月的生活费。', 2600);
      ck(gen);
    } else {
      await ui.process('截图', '已保存到相册', 500);
      ck(gen);
    }
    G.ap -= M.ap;
    G.money -= realCost;
    /* 截图会手抖：心理越低越容易截糊，截糊的截图缺发布者信息与时间 */
    if (m === 'shot') {
      const shaky = G.mental < 25 ? 0.5 : G.mental < 40 ? 0.28 : 0;
      if (shaky && Math.random() < shaky) {
        chg({ mental: -2 });
        addDiary('你截图的时候手在抖，画面缺了发布者ID。这张不适合作为证据。');
        setTodo(todoProgress());
        renderHud();
        if (!safeSave({ forceToast: true })) {
          await showSaveFailRecovery();
          ck(gen);
        }
        const j = await ui.choice({
          title: '截图没截全',
          desc: '手抖了，画面缺了发布者信息和时间。<br>这种截图往往较难证明来源，容易被质疑真伪。',
          opts: [{ t: '再截一次' + (G.ap >= M.ap ? '' : '（时间不够）'), disabled: G.ap < M.ap }, { t: '先不存' }]
        });
        ck(gen);
        if (j === 0) return captureEvidence(evId, opts);
        return false;
      }
    }
    const added = addEv(evId, m);
    if (added) {
      if (!curHave) chg({ mental: 2 });
      addDiary('你存下了「' + def.name + '」。' + (M.s >= 3 ? '这份证据更有说服力。' : '希望它能派上用场。'));
      if (opts.btn) {
        opts.btn.textContent = '已存证 ' + '★'.repeat(G.ev[evId].s);
        opts.btn.classList.remove('go');
      }
    }
    setTodo(todoProgress());
    renderHud();
    const ok = safeSave({ forceToast: true });
    if (ok) {
      if (added) ui.toast(evToast(def.name, M.s));
      return true;
    }
    const res = await showSaveFailRecovery();
    ck(gen);
    if (res === 'saved') {
      if (added) ui.toast(evToast(def.name, M.s));
      return true;
    }
    return false;
  } catch (e) {
    if (e !== STALE) console.error(e);
    return false;
  }
}
async function captureFlow(p) {
  if (!p || !p.ev) return false;
  return captureEvidence(p.ev, { post: p });
}
async function reportFlow(p, btn) {
  const gen = currentGen();
  if (!p || !isGen(gen)) return;
  const st = reportStateOf(p);
  if (st.status === 'approved' || p.deleted) { ui.toast('该内容已举报通过并下架'); return; }
  if (st.status === 'pending') return;
  const ev = G.ev[p.ev];
  if (!ev) { ui.toast('先存证。举报要附证据'); return; }
  if (st.status === 'rejected' && ev.s <= st.lastEvS) {
    ui.toast('证据还是 ' + '★'.repeat(ev.s) + '，先用录屏、时间戳或公证补强，再重提');
    return;
  }
  const prev = p.report ? Object.assign({}, p.report) : null;
  const prevReported = !!p.reported;
  p.report = Object.assign({}, st, { status: 'pending' });
  const domBtn = btn || curFind('[data-post="' + p.id + '"] [data-act="rep"]');
  if (domBtn) { domBtn.disabled = true; domBtn.textContent = '审核中…'; }
  try {
    await ui.process('提交举报', '平台正在审核…', 1400);
    ck(gen);
  } catch (e) {
    p.report = prev;
    p.reported = prevReported;
    if (e !== STALE) console.error(e);
    return;
  }
  try {
    if (ev.s >= 2) {
      p.report = { status: 'approved', lastEvS: ev.s, penalized: st.penalized };
      p.reported = true;
      p.deleted = true;
      chg({ heat: -7, support: 3 });
      sfx.good();
      addDiary('平台把那条内容下架了。可它已经被转发了很多次。');
      setTodo(todoProgress());
      if (!safeSave({ forceToast: true })) {
        await showSaveFailRecovery();
        ck(gen);
      }
      const saveNote = (typeof saveFailed !== 'undefined' && saveFailed) ? '<br><br>（注意：刚才未能写入浏览器存储，请先通过黄色提示条重试保存或导出备份。）' : '';
      await ui.choice({ title: '举报通过', desc: '内容下架了。<br>可它已经被转出去很多次。' + saveNote, opts: [{ t: '知道了' }] });
    } else {
      p.report = { status: 'rejected', lastEvS: ev.s, penalized: true };
      p.reported = false;
      if (!st.penalized) chg({ heat: 2 });
      addDiary('举报被驳回了。「单张截图较难证明发布者身份和时间」。你需要更强的证据。');
      setTodo(todoProgress());
      if (!safeSave({ forceToast: true })) {
        await showSaveFailRecovery();
        ck(gen);
      }
      const saveNote = (typeof saveFailed !== 'undefined' && saveFailed) ? '<br><br>（注意：刚才未能写入浏览器存储，请先通过黄色提示条重试保存或导出备份。）' : '';
      await ui.choice({ title: '举报被驳回', desc: '「单张截图较难证明发布者身份和时间，不足以认定侵权。」<br>补强到录屏（★★）以上，可以再举报。' + saveNote, opts: [{ t: '知道了' }] });
    }
    ck(gen);
  } catch (e) {
    if (e !== STALE) console.error(e);
  }
}
async function replyFlow(p) {
  const gen = currentGen();
  if (p.replied) { ui.toast('已经评论过了'); return; }
  try {
    const i = await ui.choice({ title: '在评论区说点什么', opts: [
      { t: '「手机是我兼职挣的钱买的，跟助学金没关系。」' },
      { t: '「你们了解过情况吗？上来就定罪？」' },
      { t: '「再骂我就报警。」' },
      { t: '「你们是不是有病？关你们什么事。」', d: '骂回去' }] });
    ck(gen);
    if (i < 0) return;
    p.replied = true;
    const txt = ['手机是我兼职挣的钱买的，跟助学金没关系。', '你们了解过情况吗？上来就定罪？', '再骂我就报警。', '你们是不是有病？关你们什么事。'][i];
    addCmt(p, { n: '你', me: true, t: esc(txt), like: 12 });
    if (i === 0) { chg({ support: 3, heat: 1, mental: -1 }); addDiary('你解释了一句。信的人不多，但总得说。'); }
    if (i === 1) { chg({ support: -2, heat: 3, mental: -3 }); const k = addCmt(p, { t: '急了急了', like: 2300 }); k.bad = true; addCmt(p, { t: '被说中了就跳脚', like: 1500, bad: true }); addDiary('你反问了一句。他们更来劲了。'); }
    if (i === 2) { chg({ support: -3, heat: 4, mental: -1 }); addCmt(p, { t: '报啊，看警察管不管你用助学金买手机', like: 3100, bad: true }); addDiary('你说要报警。他们在起哄，你把这条截进了记录。'); }
    if (i === 3) { chg({ support: -4, heat: 5, mental: -2 }); addCmt(p, { t: '素质暴露了', like: 2600, bad: true }); safeSave(); registerInsult('评论区'); return; }
    safeSave();
  } catch (e) { if (e !== STALE) console.error(e); }
}

/* ================= 热搜 ================= */
const FILLER = ['#大学生国庆返校#', '#食堂新品测评#', '#考研倒计时100天#', '#某剧大结局#', '#奶茶自由#', '#图书馆占座#', '#国庆档票房#', '#秋季穿搭#', '#宿舍好物#', '#打工人周一#', '#猫咪迷惑行为#', '#高铁上的泡面#', '#周末去哪儿#', '#四六级出分#', '#社团招新#', '#校园歌手大赛#', '#南方降温#', '#双十一预售#', '#秋天的第一顿火锅#', '#一句话证明你很困#'];
function hotRank() { return clamp(Math.round(51 - G.heat * 0.52), 1, 50); }
function hotValue(h) { return Math.round(Math.pow(h / 10, 2.4) * 12000) + 8000; }
function hotList() {
  const rk = hotRank(), mine = hotValue(G.heat), out = [];
  for (let i = 1; i <= 20; i++) {
    if (i === rk) out.push({ rk: i, t: '#贫困生用菠萝18#', v: mine, me: true, badge: G.heat >= 80 ? '爆' : G.heat >= 55 ? '沸' : G.heat >= 25 ? '热' : '新' });
    else { const v = Math.round(5200000 * Math.pow(0.82, i - 1) + (hash(FILLER[i - 1]) % 90000)); out.push({ rk: i, t: FILLER[(i - 1) % FILLER.length], v, badge: i === 1 ? '爆' : i < 4 ? '沸' : i < 8 ? '热' : '' }); }
  }
  out.sort((a, b) => b.v - a.v); out.forEach((x, i) => x.rk = i + 1);
  return out;
}
function hotDrift() {
  const tg = G.heatTarget; if (tg === undefined) return;
  const d = tg - G.heat; if (Math.abs(d) < 0.6) return;
  G.heat += Math.sign(d) * Math.min(Math.abs(d), 0.35);
  if (Math.abs(G.heat - (G._lastHot || 0)) >= 1) { G._lastHot = G.heat; renderHud(); if ($('#hotlist')) $('#hotlist').innerHTML = hotHtml(); }
}
function hotHtml() {
  const rk = hotRank();
  return hotList().map(x => '<div class="hs' + (x.me ? ' me' : '') + '"' + (x.me ? ' data-me="1"' : '') + '><div class="rk' + (x.rk <= 3 ? ' top' : '') + '">' + x.rk + '</div><div class="tt">' + x.t + (x.badge ? '<span class="bdg ' + ({ '爆': 'bao', '沸': 'fei', '热': 're', '新': 'xin' })[x.badge] + '">' + x.badge + '</span>' : '') + '</div><div class="ht">' + fmtN(x.v) + '</div></div>').join('') +
    (rk > 20 ? '<div class="empty" style="padding:18px">你的话题排在第 ' + rk + ' 位，还没上榜</div>' : '');
}

/* ================= 评论流 ================= */
function liveComment() {
  const ps = livePosts(); if (!ps.length) return;
  const pool = (typeof POOLS !== 'undefined' && POOLS[G.day]) || POOLS[1];
  const badP = clamp(0.3 + G.heat / 180 - G.support / 160, 0.08, 0.75);
  const isBad = Math.random() < badP;
  const src = isBad ? pool.bad : (G.support > 12 && Math.random() < 0.6 ? pool.good : pool.ok);
  const c = mkCmt(rnd(src), { bad: isBad });
  if (isBad && G.shield) return;
  const p = ps[Math.floor(Math.random() * ps.length)];
  p.cmts.push(c);
  const open = curFind('[data-post="' + p.id + '"] .cmts');
  if (open) { const d = h(cmtHtml(c)); d.classList.add('new'); open.appendChild(d); if (c.bad) { G.readCmt[c.id] = 1; chg({ mental: -1 }); if (G.mental < 30) sfx.heart(); safeSave(); } }
  const inList = curFind('[data-post="' + p.id + '"] .stats');
  if (inList) inList.innerHTML = '<span>♡ ' + fmtN(p.like) + '</span><span>评论 ' + fmtN(p.cmts.length + (p.cmtBase || 0)) + '</span><span>转发 ' + fmtN(p.share) + '</span>';
}

/* ================= apps ================= */
function openApp(id) {
  if (id === 'box' && !F('boxOpen')) { ui.toast('还没到需要它的时候'); return; }
  if (id === 'book' && !F('bookOpen')) { ui.toast('没有需要记账的日子'); return; }
  const el = ({ wall: appWall, gua: appGua, chat: appChat, box: appBox, book: appBook, diary: appDiary, set: appSet })[id]();
  view.push(el);
  if (id === 'chat') { G.unread.chat = 0; refreshBadges(); }
}
/* ================= 日记 ================= */
function appDiary() {
  const el = appShell('日记', '只有你自己看', null); const b = $('.app-b', el);
  b.innerHTML = '<div class="dy">' + G.diary.slice().reverse().map(e => '<div class="dy-e"><div class="dy-d">' + e.d + '</div><div class="dy-t">' + esc(e.t).replace(/\n/g, '<br>') + '</div></div>').join('') + '</div>';
  b.scrollTop = 0;
  return el;
}
const BACK = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function appShell(title, sub, tabs) {
  const el = h('<div class="app"><div class="app-h"><button class="back" aria-label="返回">' + BACK + '</button><h1>' + title + (sub ? '<span class="sub">　' + sub + '</span>' : '') + '</h1><span class="hdr"></span></div>' + (tabs ? '<div class="tabs">' + tabs.map((t, i) => '<button data-t="' + i + '"' + (i === 0 ? ' class="on"' : '') + '>' + t + '</button>').join('') + '</div>' : '') + '<div class="app-b"></div></div>');
  $('.back', el).onclick = () => { if (ui.isBusy()) return; sfx.tap(); view.back(); refreshBadges(); };
  return el;
}
function appWall() {
  const el = appShell('江理树洞', '', ['热门', '最新']); const b = $('.app-b', el);
  let tab = 0;
  const draw = (t, keep) => {
    tab = t;
    $$('.tabs button', el).forEach(button => button.classList.toggle('on', +button.dataset.t === t));
    const st = keep ? b.scrollTop : 0;
    const list = t === 1 ? G.posts.wall.slice().reverse() : G.posts.wall.slice().sort((x, y) => y.like - x.like);
    b.innerHTML = list.map(p => postHtml(p, false)).join('');
    bindPost(b, null, () => draw(t, true));
    if (typeof saveFailed !== 'undefined' && saveFailed) renderSaveBanner(b);
    b.scrollTop = st;
  };
  el._redraw = () => draw(tab, true);
  draw(0);
  $$('.tabs button', el).forEach(btn => btn.onclick = () => { sfx.tap(); $$('.tabs button', el).forEach(x => x.classList.remove('on')); btn.classList.add('on'); draw(+btn.dataset.t); });
  return el;
}
function appGua() {
  const el = appShell('瓜田', '', ['热搜', '推荐']); const b = $('.app-b', el);
  let tab = 0;
  const draw = (t, keep) => {
    tab = t;
    $$('.tabs button', el).forEach(button => button.classList.toggle('on', +button.dataset.t === t));
    const st = keep ? b.scrollTop : 0;
    if (t === 0) {
      b.innerHTML = '<div id="hotlist">' + hotHtml() + '</div>';
      const me = $('[data-me]', b); if (me) me.onclick = () => { sfx.tap(); draw(1); };
    } else {
      b.innerHTML = G.posts.gua.slice().reverse().map(p => postHtml(p, false)).join('');
      bindPost(b, null, () => draw(1, true));
    }
    if (typeof saveFailed !== 'undefined' && saveFailed) renderSaveBanner(b);
    b.scrollTop = st;
  };
  el._redraw = () => draw(tab, true);
  draw(G.posts.gua.some(p => !p.deleted) ? 1 : 0);
  if (F('canPost')) $('.hdr', el).innerHTML = '<button class="btn pine sm" id="compose">发澄清</button>';
  const c = $('#compose', el); if (c) c.onclick = async () => { if (ui.isBusy()) return; const gen = currentGen(); sfx.tap(); await composeFlow(); if (isGen(gen)) draw(1); };
  $$('.tabs button', el).forEach(btn => btn.onclick = () => { sfx.tap(); $$('.tabs button', el).forEach(x => x.classList.remove('on')); btn.classList.add('on'); draw(+btn.dataset.t); });
  return el;
}

/* ---------- 叮咚 ---------- */
const CONTACTS = {
  mom: { name: '妈妈', av: '妈', bg: '#bf405c' },
  xw: { name: '林晓雯', av: '雯', bg: '#a86400' },
  fd: { name: '辅导员 周老师', av: '周', bg: '#3f6f9f' },
  tree: { name: '树洞运营 · 阿树', av: '树', bg: '#2b2f36' },
  lib: { name: '图书馆 · 陈老师', av: '陈', bg: '#2e7d5b' },
  aid: { name: '校法律援助中心', av: '法', bg: '#7a5c3e' },
  anon: { name: '匿名同学', av: '匿', bg: '#6b7280' },
  str: { name: '陌生人', av: '？', bg: '#4d535e' }
};
function dm(id) { return G.dms[id] || (G.dms[id] = { id, msgs: [] }); }
function msgHtml(m, id) {
  /* 单聊标题已经写着「妈妈」，旧存档里残留的同名灰色标签不再显示 */
  if (m.sys === '妈妈' && id === 'mom') return '';
  if (m.sys) return '<div class="sys">' + m.sys + '</div>';
  if (m.tm && m.first) return '<div class="tm">' + m.tm + '</div>' + msgHtml(Object.assign({}, m, { first: false }), id);
  const c = CONTACTS[id];
  const bub = (m.quot ? '<div class="quot">' + m.quot + '</div>' : '') + (m.ill ? '<div class="ill">' + illHtml(m.ill) + '</div>' : '') + (m.t && !(m.quot && m.ill) ? esc(m.t) : '');
  const evb = m.ev ? '<div class="message-evidence" style="margin-top:6px"><button class="btn sm ' + (G.ev[m.ev] ? '' : 'go') + '" data-ev="' + m.ev + '">' + (G.ev[m.ev] ? '已存证 ' + '★'.repeat(G.ev[m.ev].s) : '存证') + '</button></div>' : '';
  return '<div class="m' + (m.me ? ' me' : '') + (m.ill ? ' has-ill' : '') + '">' + (m.me ? '' : '<div class="av" style="background:' + c.bg + '">' + c.av + '</div>') + '<div class="bub">' + bub + evb + '</div></div>';
}
function appChat() {
  const el = appShell('叮咚', ''); const b = $('.app-b', el);
  /* 聊天列表不挂四项指标条，只留会话 */
  el.dataset.nohud = '1';
  const draw = () => {
    const st = b.scrollTop;
    const ids = Object.keys(G.dms).filter(id => G.dms[id].msgs.length);
    ids.sort((x, y) => (G.dms[y].msgs.slice(-1)[0].k || 0) - (G.dms[x].msgs.slice(-1)[0].k || 0));
    b.innerHTML = '<div class="chat-list">' + ids.map(id => {
      const c = CONTACTS[id], last = G.dms[id].msgs.slice(-1)[0]; const u = G.unread['c_' + id] || 0;
      const prev = last.sys ? last.sys : (G.shield && last.bad) ? '已折叠不友善私信' : (last.me ? '你：' : '') + (last.t || '[图片]');
      return '<div class="ci" data-id="' + id + '"><div class="av" style="background:' + c.bg + '">' + c.av + '</div><div class="b"><div class="n">' + c.name + '<span>' + (last.tm || '') + '</span></div><div class="p">' + esc(prev) + '</div></div>' + (u ? '<div class="badge">' + u + '</div>' : '') + '</div>';
    }).join('') + '</div>';
    $$('.ci', b).forEach(x => x.onclick = () => { if (ui.isBusy()) return; sfx.tap(); openChat(x.dataset.id); });
    if (typeof saveFailed !== 'undefined' && saveFailed) renderSaveBanner(b);
    b.scrollTop = st;
  };
  el._redraw = draw;
  draw();
  return el;
}
function openChat(id) {
  if (id === 'tree' && sceneChat !== id) treePending();
  const c = CONTACTS[id], d = dm(id);
  const el = h('<div class="app" data-chat="' + id + '"><div class="app-h"><button class="back" aria-label="返回">' + BACK + '</button><h1>' + c.name + '</h1></div><div class="app-b"><div class="msgs"></div></div><div class="chat-in"><div class="fake">发消息…</div><div class="send">发送</div></div></div>');
  const box = $('.msgs', el);
  const visible = G.shield ? d.msgs.filter(m => !m.bad) : d.msgs;
  const badCount = G.shield ? d.msgs.filter(m => m.bad).length : 0;
  const bodyHtml = visible.map(m => msgHtml(m, id)).join('') + (badCount ? '<div class="dm-fold">已按「一键防护」折叠 ' + badCount + ' 条不友善私信</div>' : '');
  box.innerHTML = bodyHtml || '<div class="sys empty-chat">你们还没有聊过</div>';
  G.unread['c_' + id] = 0;
  $('.back', el).onclick = () => { if (ui.isBusy()) return; sfx.tap(); view.back(); redrawList(); refreshBadges(); };
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ev]'); if (!b || ui.isBusy()) return;
    sfx.tap(); await captureMsg(b.dataset.ev, b);
  });
  view.push(el); scrollChat(id);
  G.presentation = { kind: 'chat', id };
  // 恶私信的代价（开启一键防护后已折叠，不扣心理值）
  if (!G.shield) {
    let n = 0;
    d.msgs.forEach(m => {
      if (!m.bad) return;
      const k = 'm' + (m.id !== undefined ? m.id : (m.tm + '_' + (m.t || '').length));
      if (!G.readCmt[k]) { G.readCmt[k] = 1; n++; }
    });
    if (n) { chg({ mental: -2 * n }); ui.toast('心理 -' + (2 * n)); if (G.mental < 30) sfx.heart(); safeSave(); }
  }
  if (d.pending) showPending(id);
  return el;
}
async function captureMsg(evId, btn) {
  return captureEvidence(evId, { btn });
}
/* 正在演剧情的聊天 id：这段时间不显示「主动联系」选项，否则会和剧情选项叠在同一位置 */
let sceneChat = null;
function showPending(id) {
  const d = dm(id); if (!d.pending) return;
  if (sceneChat === id) return;
  /* 不在当前视图里就不画：等玩家自己打开这个聊天时，openChat 结尾会再调一次 */
  const el = liveChat(id); if (!el) return;
  const old = $('.reply-opts', el); if (old) old.remove();
  const box = h('<div class="reply-opts" data-pend="1"></div>');
  d.pending.forEach((o) => {
    const b = h('<button>' + o.t + '</button>');
    b.onclick = async () => {
      if (ui.isBusy()) return;
      const gen = currentGen();
      sfx.tap(); box.remove(); d.pending = null;
      busy(1);
      try {
        if (o.me !== false) dmPush(id, { me: true, t: o.me || o.t });
        safeSave();
        await wait(350, gen);
        ck(gen);
        if (o.go) await o.go();
        ck(gen);
        safeSave();
      } catch (e) {
        if (e !== STALE) console.error(e);
      } finally {
        if (isGen(gen)) busy(-1);
      }
    };
    box.appendChild(b);
  });
  el.insertBefore(box, $('.chat-in', el));
  scrollChat(id);
}
/* 剧情聊天的稳定进度键：文案以后还可以改，旧存档里的文本指纹在这里做一次性迁移。
   offset 用于原始序章妈妈聊天：旧版开头多一个 {sys:'妈妈'}，新脚本已删，步骤整体前移 1。 */
const CHAT_LEGACY = {
  prologue_mom: [4292862869, { sig: 1582864027, offset: 1 }],
  d1_xw: [1005436846, 1307098141],
  d3_xw: [993768961],
  d4_xw: [4084232393, 1053115605],
  d4_tree: [1126342689, 57216529],
  d4_anon: [2319065837, 45332899],
  d5_xw: [1219692487]
};
/* 剧情化的聊天：script 步骤 {t}/{me}/{sys}/{ill}/{pick}/{fn}；sceneKey 是稳定的存档键 */
async function chatScene(id, script, sceneKey) {
  if (storyFrame) {
    const key = storyFrame.key + '/chat:' + (sceneKey || id);
    return runStory(key, () => playChatScene(id, script, sceneKey));
  }
  return playChatScene(id, script, sceneKey);
}
async function playChatScene(id, script, sceneKey) {
  const gen = currentGen();
  ck(gen); busy(1); ui.hideStory();
  sceneChat = id;
  try {
    /* 剧本里直接写字符串就是对方说的一句话，和 {t:'…'} 等价；不转换的话这一步会被整条丢掉 */
    script = script.map(s => typeof s === 'string' ? { t: s } : s);
    if (!liveChat(id)) openChat(id);
    liveChat(id).dataset.scripted = '1';
    /* sceneKey 固定后，改文案不会影响存档；老存档按旧文本指纹取回进度 */
    const sig = sceneKey ? 'k_' + sceneKey : hash(id + '|' + script.map(s => s.sys || s.t || s.me || (s.pick ? s.pick.map(o => o.t).join('/') : '')).join('|'));
    const legacy = (sceneKey && CHAT_LEGACY[sceneKey]) || [];
    for (let i = 0; i < script.length; i++) {
      ck(gen);
      const st = script[i];
      const key = 'cs_' + sig + '_' + i;
      let done = F(key);
      if (done === undefined && legacy.length) {
        for (const L of legacy) {
          const ls = typeof L === 'number' ? { sig: L, offset: 0 } : L;
          const lv = F('cs_' + ls.sig + '_' + (i + (ls.offset || 0)));
          if (lv !== undefined) { done = lv; set(key, lv); break; }
        }
      }
      if (st.sys || st.t !== undefined || st.me !== undefined) {
        if (done) continue;
        if (st.sys) {
          dmPush(id, { sys: st.sys, storyId: key });
          set(key, 1);
          safeSave();
          await wait(400, gen); ck(gen);
        } else if (st.t !== undefined) {
          const shielded = !!(G.shield && st.bad);
          if (!shielded) {
            const ce = liveChat(id), box = ce && $('.msgs', ce); let ty = null;
            if (box) { ty = h('<div class="m typing"><div class="av" style="background:' + CONTACTS[id].bg + '">' + CONTACTS[id].av + '</div><div class="bub"><i></i><i></i><i></i></div></div>'); box.appendChild(ty); scrollChat(id); }
            await wait(Math.min(1800, 500 + st.t.length * 26), gen);
            if (ty) ty.remove();
            ck(gen);
          }
          dmPush(id, { t: st.t, ill: st.ill, quot: st.quot, bad: st.bad, ev: st.ev, first: st.first, storyId: key });
          set(key, 1); safeSave();
          if (!shielded) {
            sfx.msg();
            await speakHold(id, st.t, 6000, { bad: st.bad }); ck(gen);
            await wait(350, gen); ck(gen);
          }
        } else {
          dmPush(id, { me: true, t: st.me, storyId: key });
          set(key, 1);
          sfx.tap();
          safeSave();
          await wait(450, gen); ck(gen);
        }
        set(key, 1);
        safeSave();
      } else if (st.pick) {
        let pick = done;
        if (typeof pick !== 'number') {
          let unreg = null;
          pick = await new Promise((res, rej) => {
            let el = liveChat(id);
            if (!el) { openChat(id); el = liveChat(id); }
            if (!el) { console.warn('[chatScene] 找不到当前聊天页，兜底选第一项', id); res(0); return; }
            /* 清掉上一场遗留的剧情选项框；这一页上的「主动联系」选项也先收起来，
               否则两套选项会叠在一起。演完之后 showPending 会重新挂回去。 */
            $$('#view .reply-opts:not([data-pend])').forEach(x => x.remove());
            const pe = $('.reply-opts[data-pend]', el); if (pe) pe.remove();
            const box = h('<div class="reply-opts"></div>');
            let picked = false;
            unreg = regCancel(() => { if (picked) return; picked = true; box.remove(); rej(STALE); });
            st.pick.forEach((o, k) => {
              const b = h('<button>' + o.t + '</button>');
              b.onclick = () => {
                if (picked || !isGen(gen)) return;
                picked = true;
                if (unreg) { unreg(); unreg = null; }
                sfx.tap(); box.remove(); res(k);
              };
              box.appendChild(b);
            });
            el.insertBefore(box, $('.chat-in', el));
            scrollChat(id);
          });
          if (unreg) { unreg(); unreg = null; }
          ck(gen);
          if (st.pick[pick].me !== false) dmPush(id, { me: true, t: st.pick[pick].me || st.pick[pick].t });
          set(key, pick);
          safeSave();
          await wait(350, gen); ck(gen);
        }
        const o = st.pick[pick];
        if (o.go) {
          await runStory((storyFrame?.key || 'chat:' + sig) + '/choice:' + i, o.go);
          ck(gen); safeSave();
        }
      } else if (st.fn) {
        if (done) continue;
        /* 旧存档没有 fn 标记：如果最后一条已经是对方的话，说明这段分支反应已经演过，
           不再重放，避免续玩时重复；最后一条还是自己的选项时则正常补演。 */
        const d0 = dm(id);
        if (legacy.length && d0.msgs.length && !d0.msgs[d0.msgs.length - 1].me) { set(key, 1); continue; }
        await runStory((storyFrame?.key || 'chat:' + sig) + '/reaction:' + i, st.fn);
        set(key, 1);
        ck(gen);
        safeSave();
      }
    }
  } finally {
    sceneChat = null;
    if (isGen(gen)) {
      const chat = liveChat(id);
      if (chat) { delete chat.dataset.scripted; scrollChat(id); }
      busy(-1); /* 任何一步抛错都不能把忙碌锁永久泄漏，否则整局卡死 */
      if (dm(id).pending) showPending(id); /* 剧情演完，「主动联系」选项回到页面上 */
    }
  }
}

/* ---------- 一键防护 ---------- */
function activateShield(silent) {
  if (!F('shieldOpen')) {
    if (!silent) ui.toast('第 3 天解锁后可用');
    return false;
  }
  if (G.shield) return true;
  G.shield = true;
  if (!F('shieldRewarded')) {
    set('shieldRewarded', true);
    chg({ mental: 3 });
  }
  if (safeSave({ forceToast: true })) {
    if (!silent) ui.toast('已开启一键防护：不友善内容会被折叠');
  } else {
    renderSaveBanner();
  }
  return true;
}
function toggleShield() {
  if (!F('shieldOpen')) {
    ui.toast('第 3 天解锁后可用');
    return false;
  }
  if (!G.shield) return activateShield(false);
  G.shield = false;
  if (safeSave({ forceToast: true })) {
    ui.toast('已关闭一键防护');
  } else {
    renderSaveBanner();
  }
  return false;
}

/* ---------- 取证夹 ---------- */
function appBox() {
  const el = appShell('取证夹', '证据链 ' + chainAll() + '%'); const b = $('.app-b', el);
  const draw = () => {
    const known = availableEvidenceIds();
    const ks = Object.keys(CLAIMS).filter(k => CLAIMS[k].need.some(id => known.has(id)));
    let html = ks.map(k => {
      const c = CLAIMS[k], pc = chain(k);
      return '<div class="chain"><div class="hd"><span>' + c.name + '</span><span style="color:' + (pc >= 70 ? '#14724f' : pc >= 40 ? '#8f5a00' : '#6b7280') + '">' + pc + '%</span></div><div class="bar"><i style="width:' + pc + '%"></i></div><div class="need">' +
        c.need.filter(id => known.has(id)).map(id => '<span class="' + (G.ev[id] ? 'ok' : '') + '">' + (G.ev[id] ? '✓ ' : '') + EVD[id].name + (G.ev[id] ? ' ' + '★'.repeat(G.ev[id].s) : '') + '</span>').join('') + '</div></div>';
    }).join('');
    const shUnlocked = !!F('shieldOpen');
    const shCls = !shUnlocked ? 'locked' : (G.shield ? '' : 'go');
    const shTxt = !shUnlocked ? '未解锁' : (G.shield ? '已开启' : '开启');
    html += '<div class="tools">' +
      '<div class="tool"><div class="tn">一键防护</div><div class="td">' + (shUnlocked ? '折叠不友善评论和陌生私信' : '第 3 天解锁后可用') + '</div><div class="tc"><button class="btn sm ' + shCls + '" id="shieldBtn">' + shTxt + '</button></div></div>' +
      '<div class="tool"><div class="tn">报警</div><div class="td">' + (G.ev.E_police ? '已受案，回执在证据里' : '被开盒、被骚扰，都可以报警') + '</div><div class="tc">' + (G.ev.E_police ? '' : '<button class="btn sm warn" id="policeBtn">去派出所</button>') + '</div></div>' +
      '<div class="tool"><div class="tn">法律援助</div><div class="td">' + (F('legalAid') ? '已通过：公证免费' : F('aidApplied') ? '申请交了，等审核' : '困难的话，可以申请减免公证费') + '</div><div class="tc">' + (F('legalAid') || F('aidApplied') ? '' : '<button class="btn sm go" id="aidBtn">申请</button>') + '</div></div>' +
      '</div>';
    const evs = Object.values(G.ev).sort((x, y) => y.day - x.day);
    html += '<div class="rule"></div>' + (evs.length ? evs.map(e => '<div class="ev-row"><div class="ic">' + (METHODS[e.method] ? METHODS[e.method].s : e.s) + '</div><div class="b"><div class="n">' + EVD[e.id].name + ' <span class="stars">' + stars(e.s) + '</span></div><div class="d">' + EVD[e.id].d + '</div><div class="d" style="color:#8f5a00">' + (METHODS[e.method] ? METHODS[e.method].name : '原始材料') + ' · 第 ' + e.day + ' 天' + (e.note ? ' · ' + e.note : '') + '</div></div></div>').join('') : '<div class="empty">取证夹还是空的。<br>存下来的东西会一条一条出现在这里。</div>');
    b.innerHTML = html;
    const s = $('#shieldBtn', b); if (s) s.onclick = () => { sfx.tap(); toggleShield(); draw(); };
    const pb = $('#policeBtn', b); if (pb) pb.onclick = async () => {
      if (ui.isBusy()) return;
      const gen = currentGen();
      sfx.tap();
      if (!G.ev.E_doxx) { ui.toast('先存证开盒帖'); return; }
      if (G.ap < 1) { ui.toast('今天没时间了'); return; }
      busy(1);
      try { await policeScene(); ck(gen); }
      catch (e) { if (e !== STALE) console.error(e); return; }
      finally { if (isGen(gen)) busy(-1); }
      ui.hideStory(); goHome();
    };
    const a = $('#aidBtn', b); if (a) a.onclick = async () => {
      if (ui.isBusy()) return;
      const gen = currentGen();
      sfx.tap();
      if (G.ap < 1) { ui.toast('今天没时间了'); return; }
      G.ap -= 1; set('aidApplied', true); setTodo(todoProgress());
      try {
        let ok = safeSave({ forceToast: true });
        if (!ok) {
          const res = await showSaveFailRecovery();
          ck(gen);
          ok = (res === 'saved');
        }
        if (ok) {
          await ui.choice({ title: '法律援助申请已提交', desc: '你把情况说明和材料交到了校法律援助中心。<br>明天会出结果。', opts: [{ t: '好' }] });
          ck(gen);
        }
        draw();
      } catch (e) { if (e !== STALE) console.error(e); }
    };
    if (typeof saveFailed !== 'undefined' && saveFailed) renderSaveBanner(b);
  };
  draw(); return el;
}

/* ---------- 账本 ---------- */
function appBook() {
  const el = appShell('账本', ''); const b = $('.app-b', el);
  const fin = typeof FINANCE !== 'undefined' ? FINANCE : { price: 5199, eduDiscount: 600, tradeIn: 300, paid: 4299, saved: 4760, balance: 461 };
  const draw = () => {
    const L = LEDGER;
    let html = '<div class="lg"><div class="lh"><div class="t">手机款专户（14 个月）</div><div class="v">¥ ' + fmt(fin.saved) + '</div></div>' +
      L.income.map(r => '<div class="lr"><div><div>' + r.k + '</div><div class="c">' + r.c + '</div></div><div class="a">+' + fmt(r.v) + '</div></div>').join('') +
      '<div class="lr"><div><div>' + (L.phone ? L.phone.k : '菠萝18 · 256G') + '</div><div class="c">' + (L.phone ? L.phone.c : '原价 5,199 − 教育优惠 600 − 旧机现场抵扣 300') + '</div></div><div class="a neg">-' + fmt(fin.paid) + '</div></div>' +
      '<div class="sum"><span>手机款专户余额</span><span>' + fmt(fin.balance) + ' 元</span></div>' +
      '<div class="lr" style="background:#fff7e6"><div><div>国家助学金 3,300 元</div><div class="c">全部用于学费、住宿费，不在这张卡里</div></div><div class="a" style="color:#8f5a00">未动用</div></div>' +
      (F('certOpen') && !G.ev.E_cert ? '<div class="lr" style="background:#fdf3df"><div><div>待补充：困难家庭认定书</div><div class="c">可在下方翻拍存证（0 时间）</div></div><div class="a" style="color:#8f5a00">可存证</div></div>' : '') + '</div>';
    html += '<div class="sec">2026 年 9 月</div><div class="lg">' + L.month.map(r => '<div class="lr"><div><div>' + r.k + '</div><div class="c">' + r.c + '</div></div><div class="a' + (r.v < 0 ? ' neg' : '') + '">' + (r.v > 0 ? '+' : '') + r.v + '</div></div>').join('') + '<div class="sum"><span>本月结余</span><span>+34 元</span></div></div>';
    html += '<div class="card"><div class="acts" style="margin:0;flex-direction:column;align-items:stretch">' +
      evBtn('E_ledger', '导出三年账本', '0 时间 · ★★') +
      evBtn('E_grant', '导出助学金去向', '0 时间 · ★★★') +
      evBtn('E_parttime', '去图书馆盖工资单章', '1 时间 · ★★ → ★★★') +
      evBtn('E_bank', '打印银行流水', '1 时间 · ★★★★') +
      (F('certOpen') ? evBtn('E_cert', '翻拍困难家庭认定书', '0 时间 · ★★★★') : '') + '</div></div>';
    b.innerHTML = html;
    $$('[data-ev]', b).forEach(btn => btn.onclick = async () => { if (ui.isBusy()) return; const gen = currentGen(); sfx.tap(); await bookAction(btn.dataset.ev); if (isGen(gen)) draw(); });
    if (typeof saveFailed !== 'undefined' && saveFailed) renderSaveBanner(b);
  };
  const evBtn = (id, t, d) => { const e = G.ev[id]; return '<button class="opt" data-ev="' + id + '"' + (e && (id === 'E_ledger' || id === 'E_grant' || id === 'E_cert' || e.s >= (id === 'E_bank' ? 4 : 3)) ? ' disabled' : '') + '><span>' + t + (e ? '　<span class="pill green">已存 ★' + e.s + '</span>' : '') + '</span><span class="o-d">' + d + '</span></button>'; };
  draw(); return el;
}
async function bookAction(id) {
  const gen = currentGen();
  const need = { E_ledger: 0, E_grant: 0, E_parttime: 1, E_bank: 1, E_cert: 0 }[id];
  if (G.ev[id] && (id === 'E_ledger' || id === 'E_grant' || id === 'E_cert' || G.ev[id].s >= 3)) { ui.toast('已经有了'); return; }
  if (G.ap < need) { ui.toast('今天没时间了'); return; }
  const gc = typeof GRADE_CFG !== 'undefined' ? GRADE_CFG : { ledgerSpan: '2023.09 — 2026.09' };
  try {
    if (id === 'E_ledger') await ui.process('导出账本', '正在生成 PDF…<br>' + gc.ledgerSpan + '，共 1,094 条记录', 1400);
    if (id === 'E_grant') await ui.process('助学金去向', '到账短信 ×3 · 缴费记录 ×3<br>收款方：学校财务处', 1500);
    if (id === 'E_parttime') await ui.process('图书馆 · 勤工俭学', '陈老师翻了半天排班表，<br>在工资单上盖了章。', 1900);
    if (id === 'E_cert') await ui.process('困难家庭认定书', '从档案袋最底下翻出来。<br>民政部门的章，红的。', 1500);
    if (id === 'E_bank') await ui.process('银行流水', '柜员问你要打多久的。<br>「十四个月。」', 2300);
    ck(gen);
    G.ap -= need;
    if (id === 'E_parttime') addEv(id, 'doc', { s: 3, note: '已盖章' }); else addEv(id, 'doc');
    const toastMsg = '已存入取证夹：' + EVD[id].name + ' ' + '★'.repeat(G.ev[id].s) + (G.lastEvDelta > 0 ? '　证据链 +' + G.lastEvDelta + '%' : '');
    setTodo(todoProgress());
    if (safeSave({ forceToast: true })) {
      ui.toast(toastMsg);
    } else {
      const res = await showSaveFailRecovery();
      ck(gen);
      if (res === 'saved') ui.toast(toastMsg);
    }
  } catch (e) { if (e !== STALE) console.error(e); }
}

/* ---------- 设置 ---------- */
function appSet() {
  const el = appShell('设置', ''); const b = $('.app-b', el);
  const draw = () => {
    const shUnlocked = !!F('shieldOpen');
    const saveWarn = (typeof saveFailed !== 'undefined' && saveFailed)
      ? '<div class="save-warn-card"><div class="save-warn-t">⚠️ 存档写入失败</div>' +
        '<div class="save-warn-d">浏览器存不进去了，可能是空间满了。刷新一下可能会丢进度。</div>' +
        '<div class="acts"><button class="btn sm pri" id="set-sw-retry">重试保存</button><button class="btn sm" id="set-sw-copy">复制存档</button></div></div>'
      : '';
    b.innerHTML = saveWarn + '<div class="card"><div class="setting-group">' +
      '<div class="row setting-row" style="justify-content:space-between"><div><div class="nm">一键防护</div><div class="meta">' + (shUnlocked ? '折叠不友善评论和陌生私信' : '第 3 天解锁后可用') + '</div></div><button class="btn sm ' + (!shUnlocked ? 'locked' : (G.shield ? '' : 'go')) + '" id="s1">' + (!shUnlocked ? '未解锁' : (G.shield ? '已开启' : '开启')) + '</button></div>' +
      '<div class="row setting-row" style="justify-content:space-between"><div class="nm">音效</div><button class="btn sm" id="s2">' + (meta.sound ? '开' : '关') + '</button></div></div></div>' +
      '<div class="card"><div class="acts" style="margin:0;flex-direction:column;align-items:stretch"><button class="opt" id="s3"><span>存档</span></button><button class="opt" id="s4"><span>回到标题</span></button></div></div>' +
      '<div class="card reality-note"><p>游戏里的人物、学校、平台和品牌都是编的。但网暴造成的伤害，现实里是真的。</p><p>如果有一天，你也遇到这种事：留好证据，及时举报，需要的时候找法律帮助。不用一个人扛。</p><p>也希望下次评论、转发之前，能想一想：屏幕那头也是个活人。</p></div>';
    const retrySaveInSet = async () => {
      if (ui.isBusy()) return;
      sfx.tap();
      if (save()) { renderSaveBanner(); draw(); ui.toast('已存档'); }
      else {
        draw();
        const res = await showSaveFailRecovery();
        if (res !== 'stale') draw();
      }
    };
    const swr = $('#set-sw-retry', b); if (swr) swr.onclick = retrySaveInSet;
    const swc = $('#set-sw-copy', b); if (swc) swc.onclick = () => { sfx.tap(); exportSaveJson(); };
    $('#s1', b).onclick = () => { sfx.tap(); toggleShield(); draw(); };
    $('#s2', b).onclick = () => {
      meta.sound = !meta.sound;
      if (!meta.sound && typeof hush === 'function') hush();
      const ok = saveMeta();
      sfx.tap();
      draw();
      if (!ok) ui.toast('设置没能存进浏览器，请检查存储空间', 2600);
    };
    $('#s3', b).onclick = retrySaveInSet;
    $('#s4', b).onclick = async () => {
      if (ui.isBusy()) return;
      sfx.tap();
      if (!safeSave({ forceToast: true })) {
        const res = await showSaveFailRecovery({ allowLeave: true });
        if (res !== 'saved' && res !== 'leave') {
          if (res !== 'stale') draw();
          return;
        }
      }
      showTitle();
    };
  };
  draw(); return el;
}

/* ================= 发澄清 ================= */
async function multiPick(title, desc, items, max) {
  const gen = currentGen();
  ck(gen);
  busy(1);
  const m = $('#modal'); m.className = 'on';
  const sheet = h('<div class="sheet"><h2>' + title + '</h2><div class="desc">' + desc + '</div><div class="list"></div><div class="foot"><button class="btn" data-x="0">取消</button><button class="btn pri" data-x="1">发布</button></div></div>');
  const list = $('.list', sheet); const sel = [];
  items.forEach((it, i) => {
    const row = h('<div class="cb"><div class="bx">✓</div><div style="flex:1"><div>' + it.t + '</div><div style="font-size:12.5px;color:var(--mut2);margin-top:2px">' + it.d + '</div></div></div>');
    row.onclick = () => { if (!isGen(gen)) return; sfx.tap(); const k = sel.indexOf(i); if (k >= 0) { sel.splice(k, 1); row.classList.remove('on'); } else if (sel.length < max) { sel.push(i); row.classList.add('on'); } else ui.toast('最多选 ' + max + ' 项'); };
    list.appendChild(row);
  });
  m.innerHTML = ''; m.appendChild(sheet);
  let unreg = null;
  try {
    const res = await new Promise((r, rj) => {
      let done = false;
      unreg = regCancel(() => { if (done) return; done = true; rj(STALE); });
      $$('.foot .btn', sheet).forEach(b => b.onclick = () => {
        if (done || !isGen(gen)) return;
        done = true;
        sfx.tap();
        r(b.dataset.x === '1' ? sel : null);
      });
    });
    ck(gen);
    return res;
  } finally {
    if (unreg) unreg();
    if (isGen(gen)) { m.className = ''; m.innerHTML = ''; busy(-1); }
  }
}
function clarificationContext(tone) {
  if (tone === 2) return {
    title: '造谣与骚扰',
    head: '关于网上的造谣和骚扰，我保留依法追究的权利。',
    hint: '最多 3 项',
    ids: Object.keys(EVD)
  };
  if (G.day >= 4) {
    const hasSource = !!(G.ev.E_confess || G.ev.E_coop);
    return {
      title: hasSource ? '照片来源与家庭收入、手机款' : '家庭收入、手机款与来源',
      head: hasSource
        ? '照片怎么传出去的，还有家里的收入和买手机的钱，我把能查证的材料都放这儿。'
        : '关于家里的收入、买手机的钱和照片来源，我分别说明。',
      hint: '最多 3 项（来源传播与收入/手机款证据都有效）',
      ids: ['E_photo', 'E_confess', 'E_coop', 'E_income', 'E_cert', 'E_ledger', 'E_grant', 'E_bank', 'E_parttime']
    };
  }
  return {
    title: '手机款与助学金',
    head: '关于菠萝18和助学金，我把能查证的都放这儿。',
    hint: '最多 3 项',
    ids: ['E_ledger', 'E_grant', 'E_bank', 'E_parttime']
  };
}
async function composeFlow() {
  const gen = currentGen();
  if (!isGen(gen)) return;
  if (G.ap < 1) { ui.toast('今天没时间了'); return; }
  if ((G.flags.posts || 0) >= 2) { ui.toast('你已经发过两次澄清了。再发，只会让人觉得你在刷屏。'); return; }
  try {
    const tone = await ui.choice({ title: '这条澄清怎么写', opts: [
      { t: '讲清楚', d: '只摆事实和证据' },
      { t: '讲委屈', d: '把难处说出来' },
      { t: '依法维权', d: '逐条回应，声明保留追究法律责任的权利' },
      { t: '挂人回击', d: '把带头辱骂的账号挂出来骂回去' }] });
    ck(gen);
    if (tone < 0) return;
    const context = clarificationContext(tone);
    const items = Object.values(G.ev).map(e => ({ t: EVD[e.id].name + '　' + '★'.repeat(e.s), d: EVD[e.id].d, id: e.id, s: e.s }));
    let picked = [];
    if (items.length && tone !== 3) {
      const r = await multiPick(context.title, context.hint || '最多 3 项', items, 3);
      ck(gen);
      if (!r) return;
      picked = r.map(i => items[i].id);
    }
    const relevant = picked.filter(id => context.ids.includes(id));
    const strong = relevant.filter(id => G.ev[id].s >= 3).length, weak = relevant.filter(id => G.ev[id].s < 3).length;
    let sup = 0, heat = 0, mental = 0, tail = '';
    if (tone === 0) { sup = 4 + strong * 7 + weak * 1; heat = 4 - strong * 2; mental = -3 + strong * 2; tail = '信不信随你们。能查证的我都放这儿了。'; }
    if (tone === 1) { sup = 9 + strong * 3 - (strong ? 0 : 12); heat = 7; mental = -7; tail = '我就是想好好把书读完。'; }
    if (tone === 2) {
      sup = strong >= 1 ? (2 + strong * 5) : -6;
      heat = strong >= 1 ? (6 - strong) : 10;
      mental = strong >= 1 ? 2 : 0;
      tail = '我会保留追究法律责任的权利。';
    }
    if (tone === 3) {
      sup = -8; heat = 12; mental = -4;
      tail = '嘴这么脏，大家都留个底。';
    }
    const head = [
      context.head,
      G.ev.E_doxx ? '我本来不想说。可你们已经找到我妈了。' : '我本来不想说，但这些事已经影响到家里了。',
      context.head,
      '你们不是爱看热闹吗？带头骂人的，我也挂出来。'
    ][tone];
    const lines = picked.map(id => '· ' + EVD[id].name + '：' + EVD[id].d);
    const body = head + (tone === 3 ? '' : (lines.length ? '\n\n' + lines.join('\n') : '\n\n（没有附任何证据）')) + '\n\n' + tail;
    G.ap -= 1; G.flags.posts = (G.flags.posts || 0) + 1;
    addDiary(tone === 3 ? '你发帖把带头辱骂的账号挂了出来，互相撕扯。' : ('你发了一条澄清帖，附了 ' + picked.length + ' 项证据。' + (strong ? '有人开始动摇了。' : '评论区没什么变化。')));
    await ui.process('发布中', '正在上传…<br>发出去就收不回来了。', 1500);
    ck(gen);
    const baseCal = (typeof TIMELINE !== 'undefined' && TIMELINE.baseCalDay) ? TIMELINE.baseCalDay : 8;
    const p = addPost('gua', { author: '陈禾', time: '10-' + pad2(baseCal + G.day) + ' ' + hhmm(G.clock), text: esc(body), mine: true, tag: '当事人', tagCls: 'blue', like: 1200 + Math.round(G.heat * 90), share: 300 + Math.round(G.heat * 30) });
    if (tone === 2) {
      if (strong >= 1) addCmt(p, { t: '支持依法维权，证据摆在这了', like: 2400, bad: false });
      else addCmt(p, { t: '空口威胁谁呢，先拿证据', like: 3100, bad: true });
    }
    if (tone === 3) addCmt(p, { t: '你也跟他们一样挂人了', like: 3800, bad: true });
    const good = tone !== 3 && sup > 5;
    const pool = good ? POOLS.post.good : POOLS.post.bad;
    for (let i = 0; i < 5; i++) addCmt(p, mkCmt(rnd(i < 2 ? pool : (good ? POOLS.post.mid : POOLS.post.bad)), { bad: !good && i < 3 }));
    chg({ support: sup, heat: heat, mental: mental });
    set('posted', (F('posted') || 0) + 1);
    if (tone === 1) set('toneSad', true);
    if (tone === 2) set('toneLegal', true);
    setTodo(todoProgress());
    let ok = safeSave({ forceToast: true });
    if (tone === 3) {
      registerInsult('瓜田澄清');
      if (G.ended) return;
      ok = !saveFailed;
    }
    if (!ok) {
      await showSaveFailRecovery();
      ck(gen);
    }
    const saveNote = (typeof saveFailed !== 'undefined' && saveFailed) ? '<br><br>（注意：刚才未能写入浏览器存储，请先通过黄色提示条重试保存或导出备份。）' : '';
    ui.flash();
    await ui.choice({ title: '已发布', desc: '支持 ' + (sup >= 0 ? '+' : '') + sup + '　热度 ' + (heat >= 0 ? '+' : '') + heat + '　心理 ' + (mental >= 0 ? '+' : '') + mental + '<br>' + (tone === 3 ? '评论区彻底变成了互相攻击。' : picked.length && !relevant.length ? '附的材料没有回应「' + context.title + '」这件事。' : good ? '有人开始认真看你附的证据。' : '评论区又涌进来一批人。') + saveNote, opts: [{ t: '继续' }] });
    ck(gen);
  } catch (e) { if (e !== STALE) console.error(e); }
}
