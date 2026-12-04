import { exe, BASE_URL, fixture } from './_env.mjs'
// 跨段落拖选：中间段落高亮不丢失 回归测试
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

// 构造 6 段文档：P1..P6，P4 为空段
await page.evaluate(() => {
  const ed = window.__kwebEd;
  let uid = 100;
  const para = (t) => ({ uid: ++uid, type: 'p', runs: t ? [{ t: 'text', text: t }] : [], indent: 2, lineSpacing: 1.0 });
  ed.doc.body = [
    para('第一段：选区之前的段落。'.repeat(3)),
    para('第二段：拖选起点在这一段的中间。'.repeat(3)),
    para('第三段：中间段落，必须整段高亮。'.repeat(3)),
    para(''), // 空段（也必须有一条整行高亮）
    para('第五段：中间段落，必须整段高亮。'.repeat(3)),
    para('第六段：选区之后的段落。'.repeat(3)),
  ];
  ed.loadDoc(ed.doc);
});
await page.waitForTimeout(400);

// 设置跨段选区：P2.off=6 → P5.off=10（锚点在 P2，焦点在 P5，中间 P3/P4 整段选中）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 102, off: 6 }, { pid: 105, off: 10 });
  ed.relayout();
});
await page.waitForTimeout(300);

// 收集高亮矩形 + 各段行位置
const res = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const bands = [];
  for (const pgEl of ed.renderer.pageEls) {
    const svg = pgEl.querySelector('svg');
    const g = [...svg.childNodes].find(n => n.tagName === 'g' && n.getAttribute('fill') === '#378ADD');
    if (!g) continue;
    for (const r of g.querySelectorAll('rect')) {
      bands.push({ y: +r.getAttribute('y'), h: +r.getAttribute('height'), x: +r.getAttribute('x'), w: +r.getAttribute('width') });
    }
  }
  // 每段的行 y 范围（page0）
  const pg = ed.layout.pages[0];
  const paraBands = {};
  for (const it of pg.body) {
    if (it.kind !== 'line' || !it.para) continue;
    const top = it.y - (it.asc != null ? it.asc : it.height * 0.82);
    (paraBands[it.para.uid] = paraBands[it.para.uid] || []).push({ top, bot: top + it.height });
  }
  return { bands, paraBands };
});

const overlap = (uid) => {
  const bs = res.paraBands[uid] || [];
  return bs.some(b => res.bands.some(r => r.y < b.bot - 2 && r.y + r.h > b.top + 2));
};
check('P2（锚点段）有高亮', overlap(102), res.paraBands[102]);
check('P3（中间段）有高亮', overlap(103), res.paraBands[103]);
check('P4（中间空段）有整行高亮', overlap(104), res.paraBands[104]);
check('P5（焦点段）有高亮', overlap(105), res.paraBands[105]);
check('P1（选区前）无高亮', !overlap(101), null);
check('P6（选区后）无高亮', !overlap(106), null);

// 中间空段高亮条是整行宽（从 x0 到右边距），不是 0 宽
const emptyBar = res.bands.find(r => {
  const bs = res.paraBands[104] || [];
  return bs.some(b => r.y < b.bot - 2 && r.y + r.h > b.top + 2);
});
check('空段高亮条宽度 > 100px', emptyBar && emptyBar.w > 100, emptyBar);

// 中间段（P3）高亮应覆盖整行文字（从行首 x0 到行尾）
const p3Bands = res.paraBands[103] || [];
const coveredAll = p3Bands.every(b => res.bands.some(r => r.y < b.bot - 2 && r.y + r.h > b.top + 2));
check('P3 每一行都有高亮', coveredAll, p3Bands.length);

// 反向选区（焦点在锚点之前）：P5.off → P2.off，同样中间段高亮
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 105, off: 10 }, { pid: 102, off: 6 });
  ed.relayout();
});
await page.waitForTimeout(200);
const res2 = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const bands = [];
  for (const pgEl of ed.renderer.pageEls) {
    const svg = pgEl.querySelector('svg');
    const g = [...svg.childNodes].find(n => n.tagName === 'g' && n.getAttribute('fill') === '#378ADD');
    if (!g) continue;
    for (const r of g.querySelectorAll('rect')) bands.push({ y: +r.getAttribute('y'), h: +r.getAttribute('height') });
  }
  const pg = ed.layout.pages[0];
  const paraBands = {};
  for (const it of pg.body) {
    if (it.kind !== 'line' || !it.para) continue;
    const top = it.y - (it.asc != null ? it.asc : it.height * 0.82);
    (paraBands[it.para.uid] = paraBands[it.para.uid] || []).push({ top, bot: top + it.height });
  }
  return { bands, paraBands };
});
const overlap2 = (uid) => {
  const bs = res2.paraBands[uid] || [];
  return bs.some(b => res2.bands.some(r => r.y < b.bot - 2 && r.y + r.h > b.top + 2));
};
check('反向选区：P3/P4/P5 仍有高亮', overlap2(103) && overlap2(104) && overlap2(105), null);
check('反向选区：P1/P6 无高亮', !overlap2(101) && !overlap2(106), null);

console.log(`\n${ok} 通过, ${bad.length} 失败`);
await browser.close();
process.exit(bad.length ? 1 : 0);
