import { exe, BASE_URL, fixture } from './_env.mjs'
// 环绕方式（浮动定位模型）+ 压缩 + 图标修复 端到端测试
import { chromium } from 'playwright-core';

let ok = 0, bad = [];
const check = (name, cond, detail) => {
  if (cond) { ok++; console.log('PASS', name); }
  else { bad.push(name); console.log('FAIL', name, JSON.stringify(detail)); }
};

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('pageerror', e => console.log('PAGEERR', String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);

// 1x1 PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

// 构造文档：长文本段 + 浮动图片段(square) + 多个长文本段
await page.evaluate((png) => {
  const ed = window.__kwebEd;
  let uid = 7000;
  const para = (t) => ({ uid: ++uid, type: 'p', runs: [{ t: 'text', text: t }], indent: 2, lineSpacing: 1.0 });
  ed.doc.body = [
    para('这是一个环绕方式测试文档。'.repeat(3)),
    para('第一段长文本。'.repeat(30)),
    { uid: ++uid, type: 'p', runs: [{ t: 'img', src: png, width: 320, height: 240, wrap: 'square', float: { dx: 0, dy: 0 } }] },
    para('第二段长文本。'.repeat(30)),
    para('第三段长文本。'.repeat(30)),
    para('结尾段。'),
  ];
  ed.loadDoc(ed.doc);
}, PNG);
await page.waitForTimeout(400);

// 汇总第 1 页布局信息
const lay = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const pg = ed.layout.pages[0];
  const fl = pg.body.find(i => i.kind === 'floatimg');
  if (!fl) return { hasFloat: false };
  const lines = pg.body.filter(i => i.kind === 'line' && i.atoms && i.para && i.para.uid !== 7003);
  const lineTop = (it) => it.y - (it.asc != null ? it.asc : it.height * 0.82);
  const vOverlap = (it) => lineTop(it) + it.height > fl.y + 2 && lineTop(it) < fl.y + fl.h - 2;
  // 与浮动图矩形相交的原子数（square 模式应为 0）
  let hits = 0, vHits = 0;
  for (const it of lines) {
    const vo = vOverlap(it);
    if (vo) vHits++;
    for (const a of it.atoms) {
      const ax1 = a.x + (a.w || 0);
      if (vo && ax1 > fl.x + 2 && a.x < fl.x + fl.w - 2) { hits++; break; }
    }
  }
  return {
    hasFloat: true, wrap: fl.wrap, fx: fl.x, fy: fl.y, fw: fl.w, fh: fl.h,
    atomsOverlap: hits, linesVertOverlap: vHits,
    nLines: lines.length
  };
});
check('浮动图片项已注册 (square)', lay.hasFloat && lay.wrap === 'square', lay);
check('四周型：无文字与图片重叠', lay.hasFloat && lay.atomsOverlap === 0, lay);
check('四周型：有行参与绕排', lay.hasFloat && lay.linesVertOverlap > 0, lay);

// 2) 上下型：没有任何行与图片纵向重叠
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.doc.body.flatMap(b => b.runs || []).find(r => r.t === 'img');
  run.wrap = 'topBottom';
  ed.relayout();
});
await page.waitForTimeout(250);
let st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const pg = ed.layout.pages[0];
  const fl = pg.body.find(i => i.kind === 'floatimg');
  for (const it of pg.body) {
    if (it.kind !== 'line' || !it.atoms || !it.para || it.para.uid === 7003) continue;
    const top = it.y - (it.asc != null ? it.asc : it.height * 0.82);
    if (top + it.height > fl.y + 2 && top < fl.y + fl.h - 2) return false;
  }
  return true;
});
check('上下型：行全部避开图片纵向区间', st === true, st);

// 3) 衬于文字下方：文字不避让（存在与图片重叠的行）+ SVG 层级在正文之下
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.doc.body.flatMap(b => b.runs || []).find(r => r.t === 'img');
  run.wrap = 'behind';
  ed.relayout();
});
await page.waitForTimeout(250);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const pg = ed.layout.pages[0];
  const fl = pg.body.find(i => i.kind === 'floatimg');
  let overlap = false;
  for (const it of pg.body) {
    if (it.kind !== 'line' || !it.atoms || !it.para || it.para.uid === 7003) continue;
    const top = it.y - (it.asc != null ? it.asc : it.height * 0.82);
    if (top + it.height > fl.y + 2 && top < fl.y + fl.h - 2) { overlap = true; break; }
  }
  // DOM 层级：floatimg <image> 在正文 <g> 之前
  const svg = ed.renderer.pageEls[0].querySelector('svg');
  const kids = [...svg.childNodes];
  const imgIdx = kids.findIndex(k => k.tagName === 'image');
  const gIdx = kids.findIndex(k => k.tagName === 'g');
  return { overlap, orderOk: imgIdx >= 0 && gIdx >= 0 && imgIdx < gIdx, imgIdx, gIdx };
});
check('衬于文字下方：文字不避让', st.overlap === true, st);
check('衬于文字下方：图片在文字层之下', st.orderOk === true, st);

// 4) 浮于文字上方：SVG 层级在正文之上
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.doc.body.flatMap(b => b.runs || []).find(r => r.t === 'img');
  run.wrap = 'front';
  ed.relayout();
});
await page.waitForTimeout(250);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const svg = ed.renderer.pageEls[0].querySelector('svg');
  const kids = [...svg.childNodes];
  const imgIdx = kids.findIndex(k => k.tagName === 'image');
  const gIdx = kids.findIndex(k => k.tagName === 'g');
  return imgIdx >= 0 && gIdx >= 0 && imgIdx > gIdx;
});
check('浮于文字上方：图片在文字层之上', st === true, st);

// 5) 点选浮动图片 → 拖拽移动
// 图片视口中心
const fc = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.doc.body.flatMap(b => b.runs || []).find(r => r.t === 'img');
  const rect = ed.imgRectOf(run);
  const el = ed.renderer.pageEls[rect.pageIdx];
  const vp = document.querySelector('.viewport');
  el.scrollIntoView({ block: 'center' });
  for (let k = 0; k < 10; k++) {
    const pr = el.getBoundingClientRect();
    const y = pr.top + (rect.y + rect.h / 2) * ed.zoom;
    if (y > 160 && y < window.innerHeight - 160) break;
    vp.scrollTop += Math.round(y - window.innerHeight / 2);
  }
  const pr = el.getBoundingClientRect();
  return { x: pr.left + (rect.x + rect.w / 2) * ed.zoom, y: pr.top + (rect.y + rect.h / 2) * ed.zoom, dx0: run.float.dx, dy0: run.float.dy };
});
await page.mouse.click(fc.x, fc.y);
await page.waitForTimeout(200);
st = await page.evaluate(() => ({ sel: !!window.__kwebEd.imgSel, wrap: window.__kwebEd.imgSel && window.__kwebEd.imgSel.run.wrap }));
check('点选浮动图片进入编辑态', st.sel && st.wrap === 'front', st);
// 再次按住拖动
await page.mouse.move(fc.x, fc.y);
await page.mouse.down();
await page.mouse.move(fc.x + 160, fc.y + 120, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
st = await page.evaluate(() => {
  const run = window.__kwebEd.imgSel.run;
  return { dx: run.float.dx, dy: run.float.dy, dx0: window.__fdx0 };
});
check('拖拽移动浮动图片 (dx≈+160, dy≈+120)', Math.abs(st.dx - (fc.dx0 + 160)) < 25 && Math.abs(st.dy - (fc.dy0 + 120)) < 25, st);

// 6) UI：环绕下拉 → 四周型
await page.evaluate(() => { window.__fdx0 = 0; });
const menuVisible = await page.evaluate(() => !!document.querySelector('.img-menu'));
check('浮动工具条可见', menuVisible, menuVisible);
await page.click('.img-menu .im-btn[title="环绕方式"]');
await page.waitForTimeout(150);
const panelN = await page.evaluate(() => document.querySelectorAll('.img-menu .im-panel button').length);
check('环绕面板 5 个选项', panelN === 5, panelN);
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('.img-menu .im-panel button')].find(b => b.textContent.includes('四周型'));
  btn && btn.click();
});
await page.waitForTimeout(300);
st = await page.evaluate(() => {
  const run = window.__kwebEd.imgSel.run;
  return { wrap: run.wrap, float: !!run.float };
});
check('UI 切换为四周型', st.wrap === 'square' && st.float, st);

// 7) 图片大小图标已渲染（ri-aspect-ratio-line ::before 有内容）
const iconOk = await page.evaluate(() => {
  const b = [...document.querySelectorAll('.img-menu .im-btn')].find(x => x.title === '图片大小');
  if (!b) return { found: false };
  const i = b.querySelector('i');
  const c = i ? getComputedStyle(i, '::before').content : '';
  return { found: true, cls: i && i.className, content: c, ok: !!c && c !== 'none' && c !== 'normal' };
});
check('图片大小图标正常显示', iconOk.ok === true, iconOk);

// 8) 压缩：噪声大图 → 压缩后明显变小
const bigSrc = await page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = 2000; c.height = 1500;
  const ctx = c.getContext('2d');
  for (let y = 0; y < 1500; y += 10) {
    for (let x = 0; x < 2000; x += 10) {
      ctx.fillStyle = 'rgb(' + ((x * y) % 256) + ',' + ((x * 7) % 256) + ',' + (y % 256) + ')';
      ctx.fillRect(x, y, 10, 10);
    }
  }
  return c.toDataURL('image/png');
});
await page.evaluate((src) => {
  const ed = window.__kwebEd;
  ed.imgSel.run.src = src;
  window.__beforeKB = Math.round(src.length * 3 / 4 / 1024);
  ed.imgCompress();
}, bigSrc);
await page.waitForTimeout(900);
st = await page.evaluate(() => {
  const run = window.__kwebEd.imgSel.run;
  return { afterKB: Math.round(run.src.length * 3 / 4 / 1024), beforeKB: window.__beforeKB, isJpeg: run.src.startsWith('data:image/jpeg') };
});
check('压缩：大图明显变小', st.afterKB < st.beforeKB * 0.8, st);

// 9) 换回嵌入型：float 被清除，图片回到内联流
await page.evaluate(() => window.__kwebEd.imgSetWrap('inline'));
await page.waitForTimeout(250);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.imgSel.run;
  const pg = ed.layout.pages[0];
  const inlineAtom = pg.body.some(i => (i.kind === 'line') && i.atoms && i.atoms.some(a => a.run === run));
  return { wrap: run.wrap, floatGone: !run.float, inlineAtom, floatItemGone: !pg.body.some(i => i.kind === 'floatimg') };
});
check('换回嵌入型：float 清除、回到内联流', st.wrap === 'inline' && st.floatGone && st.inlineAtom && st.floatItemGone, st);

console.log(`\n${ok} 通过, ${bad.length} 失败`);
await browser.close();
process.exit(bad.length ? 1 : 0);
