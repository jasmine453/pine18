/* 全状态文字对比度体检：把每个带文字的元素都量一遍，只报低于 WCAG AA 的。
   用法：node tools/contrast.js [宽 高]   默认 390 844；小屏用 node tools/contrast.js 320 568
   背景按祖先链逐层 alpha 合成。祖先链里带背景图或透明度、或 SVG 文字下面没有实色纸底的，
   改成截图取「除文字色以外出现最多的颜色」当背景——插画和照片上的文字只能这么量。
   大字号阈值按 WCAG 1.4.3：>=24px 常规，或 >=18.66px 且字重 >=700，才算大字（3:1），其余一律 4.5:1。
   SVG <text>/<tspan> 的字号要乘上 viewBox 缩放才是渲染后的真实字号；颜色看 fill，不看 color。 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
/* PINE18_CONTRAST_DEBUG=目录：把每次截图量到不达标的那块背景存成 png，方便人工判断是真是假 */
const DEBUG_DIR = process.env.PINE18_CONTRAST_DEBUG || '';
if (DEBUG_DIR) fs.mkdirSync(DEBUG_DIR, { recursive: true });
let dbgN = 0;
const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844);
const url = 'file://' + path.resolve(__dirname, '..', 'pine18.html');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errs = [];
const fails = [];
const lumRgb = (r, g, b) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratioOf = (a, b) => { const x = lumRgb(a[0], a[1], a[2]), y = lumRgb(b[0], b[1], b[2]); const hi = Math.max(x, y), lo = Math.min(x, y); return +((hi + 0.05) / (lo + 0.05)).toFixed(2); };

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await browser.newPage();
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('pine18_meta_v1', JSON.stringify({ endings: {}, sound: false })); } catch (e) {} });
  await p.goto(url); await sleep(900);

  /* 页面里量一遍：能算就算，算不了的（背景图/透明度/无纸底的 SVG 文字）交给截图 */
  const scan = (label) => p.evaluate((label) => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (r, g, b) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    const ratio = (a, b) => { const hi = Math.max(a, b), lo = Math.min(a, b); return +((hi + 0.05) / (lo + 0.05)).toFixed(2); };
    const parse = s => { const m = String(s || '').match(/[\d.]+/g); return m && m.length >= 3 ? m.map(Number) : null; };
    const bgOf = (el) => {
      const chain = []; let e = el;
      while (e && e !== document.documentElement) { chain.push(e); e = e.parentElement; }
      chain.reverse();
      let r = 255, g = 255, b = 255, hasImg = false, hasOp = false;
      for (const n of chain) {
        const cs = getComputedStyle(n);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') hasImg = true;
        if (n !== el && +cs.opacity < 1) hasOp = true;
        const m = parse(cs.backgroundColor); if (!m) continue;
        const a = m.length > 3 ? m[3] : 1; if (a <= 0) continue;
        r = r * (1 - a) + m[0] * a; g = g * (1 - a) + m[1] * a; b = b * (1 - a) + m[2] * a;
      }
      return { rgb: [r, g, b], hasImg, hasOp };
    };
    /* 插画都是先画一张实色纸（rect）再叠字：取排在文字前面的最后一个实色 rect 当背景 */
    const svgPaper = (el) => {
      const svg = el.ownerSVGElement || el.closest('svg'); if (!svg) return null;
      const all = [...svg.querySelectorAll('rect,text,tspan,circle,path,g,image')];
      const i = all.indexOf(el); if (i < 0) return null;
      for (let k = i - 1; k >= 0; k--) {
        const n = all[k]; if (n.tagName.toLowerCase() !== 'rect') continue;
        const cs = getComputedStyle(n); const m = parse(cs.fill);
        if (!m || cs.fill === 'none') continue;
        const a = (m.length > 3 ? m[3] : 1) * (+cs.opacity || 1);
        if (a <= 0) continue;
        return { rgb: m.slice(0, 3), a };
      }
      return null;
    };
    const isSvgText = e => e.tagName === 'text' || e.tagName === 'tspan';
    /* 只量文字真正占到的地块：元素的盒子常常比文字宽（右侧的圆点、图标、边框都在盒子里，
       却不在文字下面），拿盒子去取背景会把这些装饰当成底色，量出假问题。 */
    const textRects = (e, svg) => {
      const out = [];
      if (svg) { const b = e.getBoundingClientRect(); if (b.width >= 1 && b.height >= 1) out.push([b.left, b.top, b.width, b.height]); return out; }
      e.childNodes.forEach(n => {
        if (n.nodeType !== 3 || !n.textContent.trim()) return;
        const rg = document.createRange(); rg.selectNodeContents(n);
        const rl = rg.getClientRects();
        for (let i = 0; i < rl.length; i++) { const b = rl[i]; if (b.width >= 1 && b.height >= 1) out.push([b.left, b.top, b.width, b.height]); }
      });
      return out;
    };
    const svgScale = (el) => {
      const svg = el.ownerSVGElement || el.closest('svg'); if (!svg) return 1;
      const vb = svg.viewBox && svg.viewBox.baseVal; if (!vb || !vb.width || !vb.height) return 1;
      const r = svg.getBoundingClientRect(); if (!r.width || !r.height) return 1;
      return Math.min(r.width / vb.width, r.height / vb.height);
    };
    const cls = e => { const c = e.className; return ((c && c.baseVal !== undefined ? c.baseVal : c) || '').toString().slice(0, 22); };
    /* 截图要用的矩形：元素 ∩ 每一个 overflow 非 visible 的祖先 ∩ 视口。
       只和视口求交是不够的——元素被滚动容器裁掉之后，矩形还落在视口里，
       截出来的却是容器外面那块无关内容，量出来的背景是错的。 */
    const clipOf = (el, r) => {
      let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
      let a = el.parentElement;
      while (a && a !== document.documentElement) {
        const cs = getComputedStyle(a);
        if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
          const b = a.getBoundingClientRect();
          x0 = Math.max(x0, b.left); y0 = Math.max(y0, b.top); x1 = Math.min(x1, b.right); y1 = Math.min(y1, b.bottom);
        }
        a = a.parentElement;
      }
      x0 = Math.max(x0, 0); y0 = Math.max(y0, 0); x1 = Math.min(x1, innerWidth); y1 = Math.min(y1, innerHeight);
      return [Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0)];
    };
    const low = [], unsure = [], partial = [], cov = [], seen = new Set();
    document.querySelectorAll('#view *, #home *, #modal *, #story *, #end *, #rec *, #call *, #title *, #daycard *, #notif *, #pressure *, #toast, #toast *, #hal *, #illzoom *').forEach(e => {
      const svg = isSvgText(e);
      if (svg) { if (!e.textContent || !e.textContent.trim()) return; }
      else { let hasText = false; e.childNodes.forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) hasText = true; }); if (!hasText) return; }
      if (e.closest('.view-leaving')) return;
      /* 没勾选的复选框里那个 ✓ 本来就不可见（勾上才有深色底），不该算成对比度问题 */
      if (e.matches('.cb .bx') && !e.closest('.cb.on')) return;
      /* 整屏层没打开时，它里面的残留文字不该算进当前状态 */
      const layer = e.closest('#story, #modal, #call, #rec, #daycard, #end, #notif, #pressure, #hal, #illzoom');
      if (layer && !layer.classList.contains('on')) return;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return;
      const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return;
      /* 中心点不是顶层元素就说明它被别的整屏层盖住了：DOM 里还在，但此刻看不见，不该算进当前状态。
         （#title、#daycard 这些层不靠 class 开关，class 过滤抓不到它们。） */
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight) {
        const top = document.elementFromPoint(cx, cy);
        if (top && top !== e && !e.contains(top) && !top.contains(e)) return;
      }
      const colStr = svg ? cs.fill : cs.color;
      const cm = parse(colStr); if (!cm) return;
      /* 文字色自己可能带 alpha，元素自身还可能有 opacity：两者都要算进最终颜色，
         否则半透明文字会被当成不透明色，量出来的对比度偏高。
         元素正在做 opacity 动画时，取关键帧里的最大值——要量的是它可读的那个状态，
         而不是采样这一刻恰好淡到一半的样子（那样结果会随采样时刻忽高忽低）。 */
      let ownOp = +cs.opacity || 1;
      const anims = typeof e.getAnimations === 'function' ? e.getAnimations() : [];
      if (anims.length) {
        anims.forEach(a => {
          try {
            const kf = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : [];
            kf.forEach(k => { const v = parseFloat(k.opacity); if (!isNaN(v)) ownOp = Math.max(ownOp, v); });
          } catch (err) {}
        });
      }
      const alpha = (cm.length > 3 ? cm[3] : 1) * ownOp;
      let fs = parseFloat(cs.fontSize) || 0; if (svg) fs *= svgScale(e);
      const bold = +cs.fontWeight >= 700;
      const need = (fs >= 24 || (fs >= 18.66 && bold)) ? 3 : 4.5;
      const lt = lum(cm[0], cm[1], cm[2]);
      const t = (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 18);
      const key = t + '|' + Math.round(fs * 10) + '|' + colStr;
      if (seen.has(key)) return; seen.add(key);
      const base = bgOf(e);
      let bg = null, needShot = false;
      if (svg) {
        const paper = svgPaper(e);
        if (paper) bg = { rgb: paper.rgb.map((v, i) => v * paper.a + base.rgb[i] * (1 - paper.a)) };
        else if (base.hasImg || base.hasOp) needShot = true; else bg = base;
      } else if (base.hasImg || base.hasOp) needShot = true; else bg = base;
      const clip = clipOf(e, r);
      /* 元素自己带实色底时记下来：截图里必须能看到它，看不到说明这一帧没画对 */
      const ob = parse(cs.backgroundColor);
      const ownRgb = (ob && (ob.length > 3 ? ob[3] : 1) >= 0.999) ? [ob[0], ob[1], ob[2]] : null;
      const item = { key, t, fs: +fs.toFixed(1), color: colStr, rgb: [cm[0], cm[1], cm[2]], alpha, need, cls: cls(e), svg, rect: clip, rects: [], ownRgb, baseRgb: base.rgb.map(Math.round) };
      item.rects = textRects(e, svg).map(t => {
        const x0 = Math.max(t[0], clip[0]), y0 = Math.max(t[1], clip[1]);
        const x1 = Math.min(t[0] + t[2], clip[0] + clip[2]), y1 = Math.min(t[1] + t[3], clip[1] + clip[3]);
        return [Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0)];
      }).filter(t => t[2] >= 3 && t[3] >= 3);
      /* 逐个文字地块再判一次可见性：元素中心没被盖住不代表每行字都没被盖住
         （实测：标题页按钮整块被对白面板盖住，中心点判定却放行了） */
      item.rects = item.rects.filter(t => {
        const tx = t[0] + t[2] / 2, ty = t[1] + t[3] / 2;
        if (tx < 0 || ty < 0 || tx >= innerWidth || ty >= innerHeight) return false;
        const tp = document.elementFromPoint(tx, ty);
        return !(tp && tp !== e && !e.contains(tp) && !tp.contains(e));
      });
      if (!item.rects.length) { cov.push({ key, state: 'hidden' }); return; }
      /* 只露出一条边的不量：裁剪框里多半是插画边缘而不是这块文字真正的底色 */
      const full = r.width * r.height, vis = Math.max(0, clip[2]) * Math.max(0, clip[3]);
      if (vis < full * 0.6) { partial.push(item); cov.push({ key, state: 'partial' }); return; }
      if (needShot) { unsure.push(item); cov.push({ key, state: 'shot' }); return; }
      cov.push({ key, state: 'measured' });
      const eff = [cm[0], cm[1], cm[2]].map((v, i) => v * alpha + bg.rgb[i] * (1 - alpha));
      const cr = ratio(lum(eff[0], eff[1], eff[2]), lum(bg.rgb[0], bg.rgb[1], bg.rgb[2]));
      if (cr < need) low.push(Object.assign(item, { ratio: cr, bg: bg.rgb.map(Math.round).join(',') }));
    });
    return { label, low, unsure, partial, cov };
  }, label);

  /* 截图量背景：把页面里所有文字临时藏起来再截一张，这样背景里一个文字像素都没有。
     （早先的做法是「排除文字色附近的像素」，分不清抗锯齿和真背景：木纹上众数只占 6%，
     门槛一收紧就把最差的那段丢了；放宽又会把抗锯齿中间色当成背景量出假问题。藏字截图没有这个问题。）
     每个状态只截一张整屏，再在页面里按矩形裁——page.screenshot({clip}) 在移动端模拟 + 滚动容器下
     坐标会错位（实测裁出来的是插画旁边的木纹，一个文字像素都没有），整屏截再裁就没有这个问题。 */
  const grabBg = async () => {
    await p.evaluate(() => {
      const sel = '#view *, #home *, #modal *, #story *, #end *, #rec *, #call *, #title *, #daycard *, #notif *, #pressure *, #toast, #toast *, #hal *, #illzoom *';
      window.__hid = [];
      document.querySelectorAll(sel).forEach(e => {
        const hasText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
        const svgT = e.tagName === 'text' || e.tagName === 'tspan';
        if (!hasText && !svgT) return;
        window.__hid.push([e, e.style.color, e.style.fill, e.style.stroke]);
        /* 只让文字变透明，不能用 visibility:hidden：那会把元素自己的背景（按钮底色）一起藏掉，
           量到的就成了按钮后面那块无关的页面底色。text-shadow 保留：它是实际渲染出来的样子，
           而且全站都是深色投影配浅色字，只会让测量偏乐观，不会造出假问题。 */
        e.style.color = 'transparent';
        if (svgT) { e.style.fill = 'transparent'; e.style.stroke = 'transparent'; }
      });
    });
    /* 强制重排再等两帧：连跑几十个状态、几十次藏字截图之后，合成器偶发漏画某一层的背景 */
    await p.evaluate(() => { void document.body.offsetHeight; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))); });
    await sleep(160);
    let b64 = null;
    try { b64 = await p.screenshot({ encoding: 'base64', captureBeyondViewport: false }); }
    finally {
      await p.evaluate(async (b64) => {
        (window.__hid || []).forEach(([e, c, f, s]) => { e.style.color = c; e.style.fill = f; e.style.stroke = s; });
        window.__hid = null;
        if (!b64) return;
        const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        c.getContext('2d').drawImage(im, 0, 0);
        window.__bg = c;
      }, b64);
    }
  };
  /* 文字可能横跨两种底色（实测：申请表标题两端压到了木桌上，整段取众数量到的是纸面，漏了最差的两端）。
     所以每个文字地块再按 24px 一段切开，每段单独取众数；背景里已经没有文字像素，不会把抗锯齿当背景。
     众数占比不到 15% 说明这一段底色太碎（照片纹理），宁可丢掉这一段也不要量错。 */
  const modalBg = (rects, textRgb) => p.evaluate((rects, tr) => {
    const c = window.__bg; if (!c) return null;
    const modeOf = (rect) => {
      const [x, y, w, h] = rect;
      const sx = Math.max(0, Math.round(x)), sy = Math.max(0, Math.round(y));
      const sw = Math.min(c.width - sx, Math.round(w)), sh = Math.min(c.height - sy, Math.round(h));
      if (sw < 1 || sh < 1) return null;
      const d = c.getContext('2d').getImageData(sx, sy, sw, sh).data;
      const hist = new Map(), coarse = new Map(); let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        const e = hist.get(k); if (e) e.n++; else hist.set(k, { n: 1, r, g, b });
        const ck = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
        const ce = coarse.get(ck); if (ce) { ce.n++; ce.sr += r; ce.sg += g; ce.sb += b; } else coarse.set(ck, { n: 1, sr: r, sg: g, sb: b });
        n++;
      }
      if (!n) return null;
      let best = null; hist.forEach(v => { if (!best || v.n > best.n) best = v; });
      if (best && best.n >= n * 0.15) return [best.r, best.g, best.b];
      /* 复杂照片底色兜底：5bit 众数不足 15% 时改用 4bit 粗直方图主峰均值，避免合法可见元素被跳过 */
      let cBest = null; coarse.forEach(v => { if (!cBest || v.n > cBest.n) cBest = v; });
      if (cBest) return [Math.round(cBest.sr / cBest.n), Math.round(cBest.sg / cBest.n), Math.round(cBest.sb / cBest.n)];
      return null;
    };
    const out = [];
    rects.forEach(r => {
      const m = modeOf(r); if (m) out.push(m);
      const segs = Math.max(1, Math.min(8, Math.floor(r[2] / 24)));
      for (let s = 0; s < segs; s++) {
        const a = Math.round(s * r[2] / segs), b2 = Math.round((s + 1) * r[2] / segs);
        const m2 = modeOf([r[0] + a, r[1], b2 - a, r[3]]); if (m2) out.push(m2);
      }
    });
    return out.length ? out : null;
  }, rects, textRgb);

  const out = [];
  const covSeen = new Map(); /* 元素键 → 是否在某个状态里被真正量到过 */
  const add = async (label) => {
    const r = await scan(label);
    r.cov.forEach(c => { if (c.state === 'measured') covSeen.set(c.key, true); else if (!covSeen.has(c.key)) covSeen.set(c.key, false); });
    if (r.unsure.length) {
      await grabBg();
      for (const u of r.unsure) {
        const cands = await modalBg(u.rects, u.rgb);
        if (!cands) { (r.skipped = r.skipped || []).push(u); continue; }
        covSeen.set(u.key, true);
        const a = u.alpha === undefined ? 1 : u.alpha;
        let worst = null, worstCr = Infinity;
        /* 元素自己有实色底，截图里却一个候选都不接近它：这一帧不可信，退回解析合成值 */
        const use = (u.ownRgb && !cands.some(bg => Math.abs(bg[0] - u.ownRgb[0]) < 45 && Math.abs(bg[1] - u.ownRgb[1]) < 45 && Math.abs(bg[2] - u.ownRgb[2]) < 45)) ? [u.baseRgb] : cands;
        use.forEach(bg => {
          const eff = u.rgb.map((v, i) => v * a + bg[i] * (1 - a));
          const cr = ratioOf(eff, bg);
          if (cr < worstCr) { worstCr = cr; worst = bg; }
        });
        if (worstCr < u.need) {
          r.low.push(Object.assign(u, { ratio: worstCr, bg: worst.join(','), viaShot: true }));
          if (DEBUG_DIR) {
            const url = await p.evaluate((rect) => { const c = window.__bg; if (!c) return null; const cv = document.createElement('canvas'); cv.width = Math.max(1, rect[2]); cv.height = Math.max(1, rect[3]); cv.getContext('2d').drawImage(c, rect[0], rect[1], rect[2], rect[3], 0, 0, rect[2], rect[3]); return cv.toDataURL('image/png'); }, u.rect);
            if (url) { const f = path.join(DEBUG_DIR, 'bg' + (++dbgN) + '.png'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); const who = await p.evaluate((rect) => { const t = document.elementFromPoint(rect[0] + rect[2] / 2, rect[1] + rect[3] / 2); const on = ['story', 'modal', 'call', 'rec', 'daycard', 'end', 'notif', 'pressure', 'hal', 'illzoom'].filter(id => { const el = document.getElementById(id); return el && el.classList.contains('on'); }); const st = document.elementsFromPoint(rect[0] + rect[2] / 2, rect[1] + rect[3] / 2).map(x => (x.id ? '#' + x.id : '') + (x.className && typeof x.className === 'string' ? '.' + x.className.split(' ').join('.') : '') || x.tagName); let ch = ''; for (let n = t; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); ch += ' <' + (n.id || n.className || n.tagName) + ' op=' + cs.opacity + ' bg=' + cs.backgroundColor + ' vis=' + cs.visibility + ' disp=' + cs.display + '>'; } return (t ? (t.id || t.className || t.tagName) : 'null') + ' | on层: ' + (on.join(',') || '无') + ' | 叠层: ' + st.join(' > ') + ' |' + ch; }, u.rect); console.log('调试图 ' + f + '  rect=' + JSON.stringify(u.rect) + '  ' + u.cls + '  ' + u.t + '  顶层=' + who); }
          }
        }
      }
    }
    out.push(r);
  };

  /* 长列表只扫首尾会漏掉中间：按 0.4 个视口高一步步滚到底，每一步都量一遍。
     配合「可见面积不足六成不量」的规则，这样每个元素都会在某一步里完整露出。 */
  const sweep = async (label, sel) => {
    await p.evaluate((sel) => { const b = sel === '.app-b' ? curFind(sel) : document.querySelector(sel); if (b) b.scrollTop = 0; }, sel);
    await sleep(260); await add(label);
    const max = await p.evaluate((sel) => { const b = sel === '.app-b' ? curFind(sel) : document.querySelector(sel); return b ? Math.max(0, b.scrollHeight - b.clientHeight) : 0; }, sel);
    if (max <= 0) return;
    const step = Math.max(40, Math.round(H * 0.4)), steps = Math.ceil(max / step);
    for (let i = 1; i <= steps; i++) {
      await p.evaluate((sel, y) => { const b = sel === '.app-b' ? curFind(sel) : document.querySelector(sel); if (b) b.scrollTop = y; }, sel, Math.min(max, i * step));
      await sleep(260); await add(label + '（滚动 ' + i + '/' + steps + '）');
    }
    await p.evaluate((sel) => { const b = document.querySelector(sel); if (b) b.scrollTop = 0; }, sel);
  };

  const fresh = () => p.evaluate(() => { showTitle(); G = newGame(); alive = true; });
  const home = () => p.evaluate(() => { G.day = 1; G.cp = 'd1:free'; G.free = true; G.ap = 3; G.apMax = 3; set('boxOpen', true); set('bookOpen', true); set('diaryOpen', true); setTodo(todoProgress()); goHome(); });

  await fresh(); await sleep(400); await add('标题页');
  await home(); await sleep(700); await sweep('首页', '.home-top');

  /* 为各 App 注入真实内容，避免空列表漏掉帖子/视频/评论/聊天/证书等状态 */
  await p.evaluate(() => {
    set('canPost', true); set('certOpen', true);
    G.heat = 65;
    P.wall = addPost('wall', { author: '匿名', time: '10-09 20:47', tag: '热帖', tagCls: 'red', text: '【投稿】贫困生用最新款菠萝18，谁来解释一下？', ill: 'canteenPhoto', like: 1840, share: 96, ev: 'E_wall', delAt: '22:00', delDay: 1 });
    seed(P.wall, 1, 5);
    addCmt(P.wall, { n: '你', me: true, t: '手机是我兼职十四个月攒钱买的，和助学金无关。', like: 12 });
    const pDel = addPost('wall', { author: '吃瓜路人', time: '10-09 19:20', tag: '旧帖', tagCls: 'gold', text: '旧帖已删', like: 320, share: 12, ev: 'E_rumor' });
    pDel.deleted = true; G.ev.E_rumor = { id: 'E_rumor', method: 'shot', s: 1, day: 1, note: '' };
    P.video = addPost('gua', { author: '江城校园新鲜事', time: '10-09 22:40', tag: '视频', tagCls: 'red', text: '贫困生用菠萝18？助学金到底助了谁<br><span class="tag">#贫困生用菠萝18#</span>', ill: 'videoCover', like: 86000, share: 31000, ev: 'E_video', delAt: '14:00', delDay: 2, cmtBase: 3200 });
    seed(P.video, 2, 5);
    addPost('gua', { author: '陈禾', mine: true, time: '10-12 15:10', tag: '当事人', tagCls: 'blue', text: '关于菠萝18和助学金，我想把事实说清楚。', like: 1800, share: 420 });
    G.ev.E_ledger = { id: 'E_ledger', method: 'doc', s: 2, day: 1, note: '' };
    dmPush('mom', { t: '禾禾，你在哪？妈刚下班。', first: true });
    dmPush('mom', { me: true, t: '妈，我没事，手机是我自己攒钱买的。', quot: '禾禾，你在哪？妈刚下班。' });
    dmPush('xw', { t: '禾禾，我看到帖子了。', ev: 'E_photo' });
    dmPush('str', { t: '6栋412对吧', bad: true });
  });

  for (const app of ['wall', 'gua', 'chat', 'box', 'book', 'diary', 'set']) {
    await p.evaluate(a => { goHome(); openApp(a); }, app); await sleep(700);
    await sweep('App ' + app, '.app-b');
    if (app === 'wall') {
      await p.evaluate(() => { const b = document.querySelector('.tabs button[data-t="1"]'); if (b) b.click(); });
      await sleep(350); await sweep('App wall · 最新', '.app-b');
    }
    if (app === 'gua') {
      await p.evaluate(() => { const b = document.querySelector('.tabs button[data-t="1"]'); if (b) b.click(); });
      await sleep(500); await sweep('App gua · 推荐', '.app-b');
    }
  }

  /* 设置页已解锁态 */
  await p.evaluate(() => { set('shieldOpen', true); G.shield = true; goHome(); openApp('set'); });
  await sleep(500); await sweep('App set · 已解锁', '.app-b');
  await p.evaluate(() => { G.shield = false; set('shieldOpen', false); });

  /* 聊天列表与详情：防护折叠私信预览、.m.me、.quot、.reply-opts、空聊天 */
  await p.evaluate(() => { set('shieldOpen', true); G.shield = true; goHome(); openApp('chat'); });
  await sleep(500); await sweep('App chat · 防护折叠预览', '.app-b');
  await p.evaluate(() => { openChat('str'); });
  await sleep(500); await sweep('聊天·防护折叠私信', '.app-b');
  await p.evaluate(() => { openChat('lib'); });
  await sleep(400); await add('聊天·空会话');
  await p.evaluate(() => {
    dm('mom').pending = [{ t: '跟妈妈说清楚' }, { t: '晚点再说' }];
    openChat('mom');
  });
  await sleep(500); await add('聊天·回复选项与引用');
  await p.evaluate(() => { dm('mom').pending = null; const ro = document.querySelector('.reply-opts'); if (ro) ro.remove(); G.shield = false; });

  /* 取证夹：证据少 / 中等 / 齐全，三档让链进度百分比和星标的各种组合都被量到 */
  const boxState = async (label, spec) => {
    await home();
    await p.evaluate((spec) => { G.ev = {}; spec.forEach(s => { G.ev[s[0]] = { id: s[0], method: s[1], s: s[2] || METHODS[s[1]].s, day: 2, note: '' }; }); }, spec);
    await p.evaluate(() => { goHome(); openApp('box'); }); await sleep(700); await sweep(label, '.app-b');
  };
  await boxState('取证夹·证据少', [['E_wall', 'shot']]);
  await boxState('取证夹·证据中等', [['E_wall', 'ts'], ['E_ledger', 'doc', 2], ['E_video', 'notary'], ['E_rumor', 'shot'], ['E_income', 'doc', 2], ['E_doxx', 'shot'], ['E_photo', 'doc', 3]]);
  await home();
  await p.evaluate(() => { G.ev = {}; Object.keys(EVD).forEach(id => { G.ev[id] = { id, method: 'notary', s: 4, day: 3, note: '' }; }); goHome(); openApp('box'); });
  await sleep(700); await sweep('取证夹·证据齐全', '.app-b');

  /* 聊天里的证据插画：六张逐张滚到中间再量，SVG 文字的 fill 和缩放后的字号都在这里 */
  const ills = ['doxxShot', 'coopShot', 'docPaper:cert', 'docPaper:income', 'videoCover', 'canteenPhoto'];
  await home();
  await p.evaluate((ills) => { goHome(); openApp('chat'); openChat('mom'); ills.forEach(k => dmPush('mom', { t: '图', ill: k })); openChat('mom'); }, ills);
  await sleep(900);
  for (let i = 0; i < ills.length; i++) {
    await p.evaluate((i) => { const els = [...document.querySelectorAll('.m .bub .ill')]; if (els[i]) els[i].scrollIntoView({ block: 'center' }); }, i);
    await sleep(450); await add('聊天·插画 ' + ills[i]);
  }
  /* 点开放大后的状态：大图里的字必须回到能读的字号，底部提示语与关闭按钮也要够亮 */
  for (let i = 0; i < ills.length; i++) {
    if (ills[i] === 'videoCover') continue;
    await p.evaluate((i) => { const els = [...document.querySelectorAll('.m .bub .ill')]; if (els[i]) els[i].click(); }, i);
    await sleep(420); await add('聊天·插画放大 ' + ills[i]);
    await p.evaluate(() => { const z = document.getElementById('illzoom'); if (z) z.click(); }); await sleep(320);
  }

  /* 帖子详情：正常与自我澄清评论 / 防护折叠评论提示 / 已删除帖 / 存证选择弹窗 */
  await home();
  await p.evaluate(() => {
    P.wall = P.wall || addPost('wall', { author: '匿名', time: '10-09 20:47', tag: '热帖', tagCls: 'red', text: '【投稿】测试', ill: 'canteenPhoto', like: 1840, share: 96, ev: 'E_wall', delAt: '22:00', delDay: 1 });
    if (!P.wall.cmts.some(c => c.me)) addCmt(P.wall, { n: '你', me: true, t: '手机是我自己攒钱买的。', like: 12 });
    if (!P.wall.cmts.some(c => c.bad)) addCmt(P.wall, { t: '不友善测试评论', bad: true, like: 88 });
    G.shield = true;
    goHome(); openApp('wall'); openPost(P.wall.id);
  });
  await sleep(700); await sweep('帖子详情·防护与自评', '.app-b');
  await p.evaluate(() => { G.shield = false; openPost(P.wall.id); });
  await sleep(500); await sweep('帖子详情·未开防护', '.app-b');
  await p.evaluate(() => { const b = document.querySelector('[data-act="cap"]'); if (b) b.click(); }); await sleep(600); await add('存证选择弹窗');
  await p.evaluate(() => { const b = document.querySelector('#modal .opt:not([disabled])') || document.querySelector('#modal .foot .btn'); if (b) b.click(); }); await sleep(500);
  await p.evaluate(() => {
    const dp = G.posts.wall.find(x => x.deleted) || addPost('wall', { author: '匿名', time: '10-09 19:20', text: '已删帖', ev: 'E_rumor' });
    dp.deleted = true; G.ev.E_rumor = { id: 'E_rumor', method: 'shot', s: 1, day: 1, note: '' };
    openPost(dp.id);
  });
  await sleep(500); await sweep('帖子详情·已删帖', '.app-b');

  await fresh();
  await p.evaluate(() => { G.day = 1; G.loc = '宿舍 · 深夜'; ui.say('内心', '这是一句用于测量的台词。', { cls: 'self' }); });
  await sleep(1200); await add('对白');
  await p.evaluate(() => { document.getElementById('story').click(); }); await sleep(150);
  await p.evaluate(() => { document.getElementById('story').click(); }); await sleep(250);
  await p.evaluate(() => { ui.hideStory(); }); await sleep(200);
  await p.evaluate(() => { ui.choice({ title: '在评论区说点什么', opts: [{ t: '「手机是我兼职挣的钱买的，和助学金无关。」' }, { t: '「再骂我就报警。」' }, { t: '「你们是不是有病？关你们什么事。」', d: '骂回去' }] }); });
  await sleep(700); await add('选择弹窗');
  await p.evaluate(() => { document.querySelector('#modal .opt').click(); }); await sleep(400);
  await p.evaluate(() => { multiPick('附上哪些证据', '最多 3 项', [{ t: '银行流水 ★★★', d: '能证明手机是兼职挣的钱' }, { t: '兼职证明 ★★', d: '图书馆值班记录' }, { t: '账本 ★', d: '你自己记的每一笔' }, { t: '开盒帖 ★★★', d: '身份证号被公开' }], 3); });
  await sleep(700); await add('多选弹窗');
  await p.evaluate(() => { const c = document.querySelector('#modal .cb'); if (c) c.click(); }); await sleep(300); await add('多选弹窗（已勾选）');
  await p.evaluate(() => { const b = document.querySelector('#modal .foot .btn.pri'); if (b) b.click(); }); await sleep(500);
  await p.evaluate(() => { ui.judge({ tag: '第一夜 · 判定', title: '这一天你做了什么', items: [{ t: '树洞投稿帖', d: '没存证。帖子已删除', st: 'no' }, { t: '心理值', d: '41 / 100', st: 'warn' }, { t: '联系树洞运营', d: '你要求删帖', st: 'ok' }], res: '证据链 <b>14%</b>。', btn: '继续' }); });
  await sleep(1200); await add('判定弹窗');
  await p.evaluate(() => { const b = document.querySelector('#modal .foot .btn'); if (b) b.click(); }); await sleep(400);
  await p.evaluate(() => { ui.notify({ app: 'chat', title: '叮咚', body: '林晓雯：你在哪？我看到热搜了。' }); });
  await sleep(600); await add('通知横幅');
  await p.evaluate(() => document.getElementById('notif').click()); await sleep(400);
  await p.evaluate(() => { ui.toast('已开启一键防护：不友善内容会被折叠'); });
  await sleep(320); await add('Toast 提示');
  await p.evaluate(() => { const t = document.getElementById('toast'); if (t) t.classList.remove('show'); }); await sleep(150);
  await p.evaluate(() => { G.mental = 18; showRescue(); }); await sleep(800); await add('紧急自救');
  await p.evaluate(() => { const b = document.querySelectorAll('#modal .opt')[2]; if (b) b.click(); }); await sleep(700);
  /* 幻听在游戏里是浮在场景上的：先把页面换成场景、清掉遗留的遮罩，并冻结随机位移动画做确定性采样 */
  await p.evaluate(() => { const d = document.getElementById('dim'); if (d) d.className = ''; const m = document.getElementById('modal'); if (m) m.className = ''; view.reset(); view.show(sceneEl('dormnight')); });
  await sleep(700);
  await p.evaluate(() => {
    showHal();
    document.querySelectorAll('#hal .hal-word').forEach((el, idx) => {
      el.style.animation = 'none'; el.style.opacity = '1'; el.style.transform = 'none';
      el.style.left = '12%'; el.style.top = (18 + idx * 20) + '%';
    });
  });
  await sleep(300); await add('幻听');
  await p.evaluate(() => { const h = document.getElementById('hal'); if (h) { h.classList.remove('on'); h.innerHTML = ''; } });
  await p.evaluate(() => { window.__rc = ui.record({}); }); await sleep(800); await add('存证录制');
  await p.evaluate(() => { const b = document.querySelector('#rec .hold'); if (b) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
  await sleep(350); await add('存证录制·按住中');
  await p.evaluate(() => { const b = document.querySelector('#rec .hold'); if (b) b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); });
  await sleep(200); await add('存证录制·暂停态');
  await p.evaluate(() => document.querySelector('#rec .cancel').click()); await sleep(400);
  /* 藏字截图需要数次往返；短动画可能在采样中途结束，随后量到无关背景。
     保持处理层到本次测量结束，再通过正式取消流程清理。 */
  await p.evaluate(() => { window.__pr = ui.process('时间戳固定', '正在生成可信时间戳', 30000); }); await sleep(400); await add('证据保全');
  await fresh();
  await p.evaluate(() => { window.__br = breatheScene(); }); await sleep(1500); await add('深呼吸');
  await p.evaluate(() => document.getElementById('rec').click()); await sleep(600);
  await p.evaluate(() => { window.__cl = ui.call({ av: '妈', who: '妈妈', sub: '来电', bg: '#bf405c', script: [{ s: '妈妈', t: '禾禾，你在哪？' }, { me: '我在宿舍。' }, { pick: [{ t: '我没事。' }, { t: '我有点怕。' }] }] }); });
  await sleep(800); await add('来电');
  await p.evaluate(() => document.querySelector('#call .acc').click()); await sleep(800); await add('通话中');
  await p.evaluate(() => document.getElementById('call').click()); await sleep(500);
  await p.evaluate(() => document.getElementById('call').click()); await sleep(600); await add('通话选项');
  await p.evaluate(() => document.querySelector('#call .opts button').click()); await sleep(500);
  await p.evaluate(() => document.getElementById('call').click()); await sleep(1400);
  await p.evaluate(() => { window.__ps = pressureScene(1); }); await sleep(900);
  await p.evaluate(() => {
    document.querySelectorAll('#pressure .ps-words i').forEach((el) => {
      el.style.animation = 'none'; el.style.opacity = '0.5'; el.style.transform = 'none';
      const r = el.getBoundingClientRect();
      if (r.right > innerWidth - 8) el.style.left = Math.max(8, innerWidth - r.width - 12) + 'px';
    });
  });
  await add('高压红屏');
  /* 评论潮：冻结随机漂浮动画并分批在安全区确定性排布，确保全部 34 条均不被裁切或遮挡 */
  await p.evaluate(() => document.getElementById('pressure').click()); await sleep(900);
  const crowdBatches = await p.evaluate(() => Math.ceil(document.querySelectorAll('#pressure .crowd span').length / 9));
  const rowTops = ['8%', '14.5%', '21%', '27.5%', '57%', '63.5%', '70%', '76.5%', '83%'];
  for (let b = 0; b < crowdBatches; b++) {
    await p.evaluate((b, rowTops) => {
      const spans = [...document.querySelectorAll('#pressure .crowd span')];
      spans.forEach((el, idx) => {
        const inBatch = idx >= b * 9 && idx < (b + 1) * 9;
        el.style.display = inBatch ? '' : 'none';
        if (inBatch) {
          el.style.animation = 'none'; el.style.opacity = '1'; el.style.transform = 'none';
          el.style.maxWidth = 'none'; el.style.left = '6%'; el.style.top = rowTops[idx - b * 9];
        }
      });
    }, b, rowTops);
    await sleep(180); await add('高压黑屏（批次 ' + (b + 1) + '/' + crowdBatches + '）');
  }
  await p.evaluate(() => document.getElementById('pressure').click()); await sleep(700);
  await p.evaluate(() => { window.__dc = ui.dayCard({ d: '10月8日 周四', title: '第一天', sub: '你只是想把手机买回来。' }); });
  await sleep(1200); await add('每日过场');
  await p.evaluate(() => document.getElementById('daycard').click()); await sleep(900);
  await p.evaluate(() => { clearCk(); G.day = 1; saveCk(); G.day = 2; saveCk(); });
  for (const id of ['E1', 'E2', 'E3', 'E4', 'E5', 'E6']) {
    await p.evaluate((k) => { const E = END_TEXT[k]; window.__en = ui.ending({ tag: E.tag, title: E.title, body: E.body(), good: E.good, hint: E.hint }); }, id);
    await sleep(1300); await sweep('结局 ' + id, '#end .escroll');
    await p.evaluate(() => { const b = document.querySelectorAll('#end .endbtns button'); if (b.length) b[b.length - 1].click(); });
    await sleep(700);
  }
  await p.evaluate(() => { clearCk(); });

  /* 长列表扫描会遇到部分裁切的标题；另用完整可见的真实界面核对固定控件，
     保证标题与大图关闭按钮也参与测量。 */
  await fresh();
  await p.evaluate(() => {
    G.day = 1; G.free = true;
    const post = addPost('wall', { author: '匿名', time: '10-09 20:47', text: '测试', ill: 'canteenPhoto', ev: 'E_wall' });
    openApp('wall'); openPost(post.id);
  });
  await sleep(700); await add('帖子详情·完整标题');
  await p.evaluate(() => { openChat('mom'); dmPush('mom', { t: '图', ill: 'canteenPhoto' }); });
  await sleep(700);
  await p.click('#view .app:not(.view-leaving) .ill');
  await p.waitForFunction("document.querySelector('#illzoom.on') && getComputedStyle(document.querySelector('#illzoom')).opacity === '1'");
  await add('插画放大·关闭按钮');
  await p.evaluate(() => closeIllZoom());

  /* 同一个问题在多个状态里重复出现只报一次 */
  const uniq = new Map();
  out.forEach(a => a.low.forEach(b => {
    const k = b.cls + '|' + b.t + '|' + b.fs + '|' + b.color + '|' + b.ratio;
    if (!uniq.has(k)) uniq.set(k, Object.assign({ label: a.label }, b));
  }));
  const lows = [...uniq.values()];
  lows.forEach(b => fails.push(b.label + '  ' + (b.svg ? '[SVG] ' : '') + b.cls.padEnd(22) + b.fs + 'px ' + b.color.padEnd(20) + 'bg=' + String(b.bg).padEnd(14) + b.ratio + ' < ' + b.need + (b.viaShot ? '  (截图量)' : '') + '  "' + b.t + '"'));
  const never = [...covSeen.entries()].filter(e => e[1] === false).map(e => e[0]);
  const nAll = covSeen.size, nOk = nAll - never.length;
  console.log('视口 ' + W + '×' + H + '　检查 ' + out.length + ' 个状态，文字对比度不达标 ' + lows.length + ' 处');
  console.log('覆盖率：' + nOk + ' / ' + nAll + ' 个不同的文字元素被真正量到' + (never.length ? '，' + never.length + ' 个从没量到' : ''));
  if (never.length) {
    console.log('\n从没量到的元素：');
    never.forEach(k => { console.log('  ' + k); fails.push('未测到对比度元素: ' + k); });
  }
  if (fails.length) { console.log('\n不达标明细：'); fails.forEach(f => console.log('  ' + f)); }
  console.log('\n' + (fails.length ? 'FAILURES ' + fails.length : 'ALL CLEAR') + '  页面报错 ' + errs.length);
  errs.slice(0, 10).forEach(e => console.log('  ', e));
  await Promise.race([browser.close(), sleep(1500)]);
  process.exit(fails.length || errs.length ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(1); });
