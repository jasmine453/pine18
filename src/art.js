'use strict';
/* ================= audio ================= */
const sfx = (() => {
  let ctx = null, master = null;
  const on = () => meta.sound;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.42; master.connect(ctx.destination); } catch (e) { ctx = null; }
  }
  function tone(f, d, o = {}) {
    if (!on() || !ctx || ctx.state !== 'running') return;
    /* 声音只是反馈：音频节点异常绝不能打断游戏流程 */
    try {
      const t = ctx.currentTime + (o.at || 0); const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v || 0.2, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); g.connect(master); osc.start(t); osc.stop(t + d + 0.03);
    } catch (e) {}
  }
  function noise(d, v, at) {
    if (!on() || !ctx || ctx.state !== 'running') return;
    try {
      const t = ctx.currentTime + (at || 0); const n = Math.floor(ctx.sampleRate * d); const buf = ctx.createBuffer(1, n, ctx.sampleRate); const ch = buf.getChannelData(0);
      for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = ctx.createBufferSource(); s.buffer = buf; const g = ctx.createGain(); g.gain.value = v; s.connect(g); g.connect(master); s.start(t);
    } catch (e) {}
  }
  return {
    init,
    tap() { tone(520, 0.05, { type: 'triangle', v: 0.1 }); },
    tick() { tone(880, 0.025, { type: 'square', v: 0.035 }); },
    notif() { tone(740, 0.09, { v: 0.16 }); tone(988, 0.14, { v: 0.16, at: 0.09 }); },
    msg() { tone(660, 0.07, { v: 0.12 }); tone(880, 0.1, { v: 0.12, at: 0.07 }); },
    bad() { tone(180, 0.22, { type: 'sawtooth', v: 0.1, to: 110 }); },
    good() { tone(660, 0.1, { v: 0.13 }); tone(990, 0.16, { v: 0.13, at: 0.09 }); },
    hot() { tone(300, 0.12, { type: 'square', v: 0.05, to: 520 }); },
    evi() { tone(523, 0.08, { v: 0.15 }); tone(659, 0.08, { v: 0.15, at: 0.07 }); tone(784, 0.18, { v: 0.15, at: 0.14 }); },
    page() { noise(0.35, 0.07); tone(196, 0.5, { v: 0.1, at: 0.05 }); },
    ring() { for (let i = 0; i < 3; i++) { tone(880, 0.18, { v: 0.12, at: i * 0.7 }); tone(1108, 0.18, { v: 0.12, at: i * 0.7 + 0.2 }); } },
    pickup() { tone(440, 0.06, { v: 0.1 }); },
    hangup() { tone(330, 0.09, { v: 0.1, to: 200 }); },
    recStart() { tone(1000, 0.06, { type: 'square', v: 0.06 }); },
    recTick() { tone(1200, 0.02, { type: 'square', v: 0.04 }); },
    heart() { tone(70, 0.16, { type: 'sine', v: 0.3, to: 45 }); tone(64, 0.2, { type: 'sine', v: 0.22, to: 40, at: 0.22 }); },
    end(good) { if (good) { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, { v: 0.13, at: i * 0.16 })); } else { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.7, { v: 0.12, at: i * 0.24 })); } }
  };
})();

/* ================= icons ================= */
const ic = (inner, fill) => '<svg viewBox="0 0 24 24" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
const ICONS = {
  wall: ic('<path d="M4 5h16v11.5H9.5L4 20z"/><circle cx="12" cy="10.8" r="2.6"/>'),
  gua: ic('<path d="M3 6.5h18a9 9 0 0 1-18 0z"/><path d="M6.6 6.5a5.4 5.4 0 0 0 10.8 0"/><path d="M10 9.6v.01M14 9.6v.01M12 11.6v.01" stroke-width="2.6"/>'),
  chat: ic('<path d="M4 5h16v12H9.5L4 20z"/><path d="M8 9.2h8M8 12.6h5"/>'),
  box: ic('<rect x="3" y="7" width="18" height="13" rx="2.6"/><path d="M9 7V4.8h6V7"/><path d="M9 13.6l2.2 2.2 4.4-4.6"/>'),
  book: ic('<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>'),
  diary: ic('<path d="M5 4h11l3 3v13H5z"/><path d="M16 4v3h3"/><path d="M8.5 11h7M8.5 14.4h7M8.5 17.4h4"/>'),
  set: ic('<circle cx="12" cy="12" r="3.1"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'),
  sys: ic('<path d="M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="M8 12l3 3 5-6"/>')
};
const ICONS_CLASS = { wall: 'ic-wall', gua: 'ic-gua', chat: 'ic-chat', box: 'ic-box', book: 'ic-book', diary: 'ic-diary', set: 'ic-set', sys: 'ic-set' };

/* ================= illustrations ================= */
/* 证据类配图：底图是生成的插画（build.sh 内联为 .ill .ev-*），文字层用 SVG 叠在上面。
   文字必须是真实可读的（学号、金额、聊天内容都是剧情线索），所以不用模型直接画。 */
const FONT = 'PingFang SC,Microsoft YaHei,sans-serif';
const ART = {
  /* 树洞那张偷拍照：真图（生成后裁掉水印），故意是糊的 */
  canteenPhoto() { return '<div class="ph"></div>'; },
  /* 营销号视频：三帧循环播放的短视频（远景偷拍 → 推近侧脸 → 手机盒特写） */
  videoCover() {
    const src = (typeof VIDEO_SRC !== 'undefined' && VIDEO_SRC) ? VIDEO_SRC : '';
    return '<div class="vp" data-vp>' +
      '<div class="fr fr-f1"></div><div class="fr fr-f2"></div><div class="fr fr-f3"></div>' +
      (src ? '<video src="' + src + '" muted loop playsinline autoplay preload="auto"></video>' : '') +
      '<div class="shade"></div>' +
      '<div class="rec-dot"></div>' +
      '<svg class="ring" viewBox="0 0 320 197" preserveAspectRatio="none">' +
      '<circle class="ringc" cx="118" cy="57" r="44" fill="none" stroke="#ff3b30" stroke-width="3.4"/>' +
      '</svg>' +
      '<div class="ttl"><b>贫困生</b><b>用菠萝18？</b></div>' +
      '<div class="tag2">助学金助了谁</div>' +
      '<div class="meta2">江城校园新鲜事 · 128万次播放</div>' +
      '<button class="pp" data-vp-toggle aria-label="播放/暂停"></button>' +
      '<div class="prog"><i data-vp-bar></i></div>' +
      '</div>';
  },
  /* 开盒帖：桌面上摊开的个人信息 */
  doxxShot() {
    const gc = typeof GRADE_CFG !== 'undefined' ? GRADE_CFG : { gradeLabel: '2024级', studentId: '2024041726' };
    const sid = String(gc.studentId || '2024041726');
    const sidHead = sid.slice(0, 4), sidMid = sid.slice(4, 8), sidTail = sid.slice(8);
    return '<div class="ev ev-doxx"><svg viewBox="0 0 320 197" preserveAspectRatio="none">' +
      '<rect x="16" y="40" width="288" height="142" rx="8" fill="#fbfcfd" opacity=".95"/>' +
      '<circle cx="38" cy="64" r="13" fill="#b9c0d0"/><rect x="58" y="55" width="86" height="8" rx="4" fill="#d5d9e2"/><rect x="58" y="69" width="50" height="6" rx="3" fill="#e6e8ee"/>' +
      '<text x="28" y="100" font-size="15" font-weight="800" fill="#14161a" font-family="' + FONT + '">江城理工学院 ' + gc.gradeLabel + ' 陈禾</text>' +
      '<text x="28" y="122" font-size="14" fill="#3b4048" font-family="' + FONT + '">学号 ' + sidHead + '<tspan fill="#c02418">' + sidMid + '</tspan>' + sidTail + '　身份证 42<tspan fill="#c02418">****</tspan>0821</text>' +
      '<text x="28" y="143" font-size="14" fill="#3b4048" font-family="' + FONT + '">宿舍 6栋 <tspan fill="#c02418">412</tspan>　手机 1<tspan fill="#c02418">38****</tspan>6612</text>' +
      '<text x="28" y="164" font-size="14" fill="#3b4048" font-family="' + FONT + '">她妈在好又多超市理货，去找她</text>' +
      '<rect x="24" y="84" width="262" height="2" fill="#ff4d4f" opacity=".25"/>' +
      '</svg></div>';
  },
  /* 树洞与营销号的合作群聊天记录 */
  coopShot() {
    const tl = typeof TIMELINE !== 'undefined' ? TIMELINE : { coopPinTime: '10-09 21:12', coopSettleTime: '10-09 23:15' };
    return '<div class="ev ev-coop"><svg viewBox="0 0 320 197" preserveAspectRatio="none">' +
      '<rect x="12" y="10" width="296" height="177" rx="10" fill="#fff" opacity=".96"/>' +
      '<text x="24" y="31" font-size="14" fill="#5f6672" font-family="' + FONT + '">校园自媒体 · 商务合作群(38)</text>' +
      '<rect x="22" y="42" width="214" height="42" rx="9" fill="#f1f2f5"/><text x="32" y="62" font-size="16" font-weight="600" fill="#14161a" font-family="' + FONT + '">阿树：贫困生那条 置顶了</text><text x="32" y="78" font-size="14" fill="#5f6672" font-family="' + FONT + '">' + tl.coopPinTime + '</text>' +
      '<rect x="66" y="92" width="232" height="62" rx="9" fill="#dff7ea"/><text x="76" y="112" font-size="16" font-weight="600" fill="#14161a" font-family="' + FONT + '">江城校园新鲜事：推了，20万</text><text x="76" y="131" font-size="16" fill="#14161a" font-family="' + FONT + '">播放按 1.5 元/千次结算</text><text x="76" y="147" font-size="14" fill="#3d6b52" font-family="' + FONT + '">' + tl.coopSettleTime + '</text>' +
      '<rect x="22" y="161" width="200" height="24" rx="9" fill="#f1f2f5"/><text x="32" y="178" font-size="15" fill="#3b4048" font-family="' + FONT + '">阿树：这种争议帖多来点</text>' +
      '</svg></div>';
  },
  /* 收入证明 / 困难认定表：木桌上一张空白纸 */
  docPaper(kind) {
    const red = kind === 'cert';
    /* 申请表的全名有 13 个字，一行排开两端会压到木桌上（深色底配深色字读不出来），折成两行 */
    const title = red
      ? '<text x="160" y="52" text-anchor="middle" font-size="15" font-weight="800" fill="#14161a" font-family="' + FONT + '">家庭经济困难学生</text>' +
        '<text x="160" y="71" text-anchor="middle" font-size="15" font-weight="800" fill="#14161a" font-family="' + FONT + '">认定申请表</text>'
      : '<text x="160" y="62" text-anchor="middle" font-size="15" font-weight="800" fill="#14161a" font-family="' + FONT + '">个人收入证明</text>';
    return '<div class="ev ev-docpaper"><svg viewBox="0 0 320 197" preserveAspectRatio="none">' +
      '<g transform="rotate(-1.2 160 98)">' + title +
      '<path d="M96 86h128M96 104h128M96 122h128M96 140h92" stroke="#b9bfcc" stroke-width="3.4" opacity=".75"/>' +
      '<text x="96" y="162" font-size="14" fill="#3b4048" font-family="' + FONT + '">' + (red ? '认定等级：一档' : '月收入：2400 元') + '</text>' +
      (red ? '<circle cx="250" cy="146" r="27" fill="none" stroke="#d92d20" stroke-width="2.8" opacity=".8"/><text x="250" y="150" text-anchor="middle" font-size="12" fill="#b81f14" font-family="' + FONT + '">民政专用</text>' : '<circle cx="250" cy="146" r="27" fill="none" stroke="#d92d20" stroke-width="2.8" opacity=".5"/>') +
      '</g></svg></div>';
  }
};
