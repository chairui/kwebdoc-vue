import os from 'os'
import { exe, BASE_URL, fixture } from './_env.mjs'
import { seedDoc } from './seed-doc.mjs'
// 回归：项目符号（kdocs 风格预设 + 渲染），2026-11-27
// ① 按钮/预设面板（无 + 7 种 kdocs 原版 52×52 SVG）
// ② 选预设 → 段落落库为 bullet，渲染为独立 SVG 图形（不进入文本 atoms）
// ③ 点图标切换开/关；清除格式同步清掉项目符号
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await seedDoc(page);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };
const openPanel = async () => { await page.locator('.toolbar .dd-btn[title^="项目符号"]').click(); await page.waitForTimeout(180); };
const pick = async (i) => {
  await page.evaluate(idx => {
    const card = document.querySelectorAll('.bullet-panel .bullet-card')[idx];
    card.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  }, i);
  await page.waitForTimeout(220);
};

await openPanel();
const panel = await page.evaluate(() => ({
  exists: !!document.querySelector('.bullet-panel'),
  cards: document.querySelectorAll('.bullet-panel .bullet-card').length,
  none: document.querySelector('.bullet-card.none')?.textContent.trim(),
  svgs: [...document.querySelectorAll('.bullet-card svg')].map(s => ({
    vb: s.getAttribute('viewBox'), paths: s.querySelectorAll('path').length,
    kdocs: s.querySelector('path')?.getAttribute('d')?.startsWith('M50') === true,
    fillRule: [...s.querySelectorAll('path')].some(p => p.getAttribute('fill-rule') === 'evenodd'),
  })),
  padL: getComputedStyle(document.querySelector('.bullet-panel')).paddingLeft,
  padT: getComputedStyle(document.querySelector('.bullet-panel')).paddingTop,
}));
ok('项目符号面板存在且 8 张卡片', panel.exists && panel.cards === 8, JSON.stringify({ exists: panel.exists, cards: panel.cards }));
ok('首项为「无」', panel.none === '无', String(panel.none));
ok('7 个预览均为 kdocs 原版 52×52 SVG（含 evenodd 填充）', panel.svgs.length === 7
  && panel.svgs.every(s => s.vb === '0 0 52 52' && s.kdocs && s.paths >= 6)
  && panel.svgs.filter(s => s.fillRule).length === 3, JSON.stringify(panel.svgs));
ok('面板左右边距与上下一致', panel.padL === panel.padT, `${panel.padL} / ${panel.padT}`);

// 记录无符号时首行 x
const xBefore = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.type === 'p' && b.runs.length);
  const line = ed.layout.pages[0].body.find(l => l.kind === 'line' && l.para?.uid === p.uid);
  return { x: line?.atoms[0]?.x ?? null, uid: p.uid, text: p.runs.map(r => r.text || '').join('').slice(0, 8) };
});
await page.evaluate(uid => { const ed = window.__kwebEd; ed.clearSel && ed.clearSel(); ed.applyCaret({ pid: uid, off: 0 }, false); }, xBefore.uid);
await pick(1); // disc
const disc = await page.evaluate(uid => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === uid);
  const marks = [...document.querySelectorAll('svg [data-bullet]')].map(e => e.getAttribute('data-bullet'));
  const line = ed.layout.pages[0].body.find(l => l.kind === 'line' && l.para?.uid === uid);
  return { bullet: p.bullet, marks, firstAtomX: line?.atoms[0]?.x ?? null,
    atomText: (line?.atoms || []).map(a => a.text || '').join('').slice(0, 8) };
}, xBefore.uid);
ok('选中实心圆：段落 bullet=disc', disc.bullet === 'disc', JSON.stringify(disc));
ok('渲染出符号图形且未污染文本', disc.marks.includes('disc') && disc.atomText === xBefore.text, JSON.stringify(disc));
ok('首行文字右移 14px 预留符号位', Math.abs((disc.firstAtomX ?? 0) - (xBefore.x ?? 0) - 14) < 1.5,
  `${xBefore.x} -> ${disc.firstAtomX}`);

// 换一种符号
await openPanel(); await pick(4); // diamond
const diamond = await page.evaluate(uid => ({ bullet: window.__kwebEd.doc.body.find(b => b.uid === uid).bullet,
  mark: !!document.querySelector('svg [data-bullet="diamond"]') }), xBefore.uid);
ok('切换菱形符号生效', diamond.bullet === 'diamond' && diamond.mark, JSON.stringify(diamond));

// 第 7/8 张卡片：预览是空心菱形/带点菱形，点击后必须渲染对应图形（不能变成圆圈/方块）
await openPanel();
await pick(6);
const outline = await page.evaluate(uid => ({
  bullet: window.__kwebEd.doc.body.find(b => b.uid === uid).bullet,
  mark: !!document.querySelector('svg [data-bullet="diamondOutline"]'),
}), xBefore.uid);
ok('第 7 项空心菱形：点击渲染为空心菱形而非圆圈', outline.bullet === 'diamondOutline' && outline.mark, JSON.stringify(outline));
await openPanel();
await pick(7);
const dotted = await page.evaluate(uid => ({
  bullet: window.__kwebEd.doc.body.find(b => b.uid === uid).bullet,
  mark: !!document.querySelector('svg [data-bullet="diamondDot"]'),
}), xBefore.uid);
ok('第 8 项带点菱形：点击渲染为带点菱形', dotted.bullet === 'diamondDot' && dotted.mark, JSON.stringify(dotted));

// 点图标切换：关 → 开
await page.evaluate(() => document.querySelector('.bullet-toggle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
await page.waitForTimeout(200);
const toggledOff = await page.evaluate(uid => window.__kwebEd.doc.body.find(b => b.uid === uid).bullet || null, xBefore.uid);
ok('点图标关闭项目符号', toggledOff === null, String(toggledOff));
await page.evaluate(() => document.querySelector('.bullet-toggle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
await page.waitForTimeout(200);
const toggledOn = await page.evaluate(uid => window.__kwebEd.doc.body.find(b => b.uid === uid).bullet || null, xBefore.uid);
ok('再次点图标恢复默认实心圆', toggledOn === 'disc', String(toggledOn));

// 清除格式清掉项目符号
await page.evaluate(uid => {
  const ed = window.__kwebEd, p = ed.doc.body.find(b => b.uid === uid);
  ed.setSel({ pid: p.uid, off: 0 }, { pid: p.uid, off: ed.paraLen(p) });
}, xBefore.uid);
await page.locator('.toolbar button.clear-fmt-btn').click();
await page.waitForTimeout(220);
const cleared = await page.evaluate(uid => window.__kwebEd.doc.body.find(b => b.uid === uid).bullet || null, xBefore.uid);
ok('清除格式同时清掉项目符号', cleared === null, String(cleared));

// docx 往返：w:numPr + numbering.xml
await page.evaluate(uid => {
  const ed = window.__kwebEd, p = ed.doc.body.find(b => b.uid === uid);
  p.bullet = 'square'; ed.relayout();
}, xBefore.uid);
const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
await page.locator('button[title="导出为 .docx"]').click();
const dl = await downloadPromise;
const path = os.tmpdir() + '/kweb-bullet-roundtrip.docx';
await dl.saveAs(path);
await page.setInputFiles('input[type="file"][accept=".docx"]', path);
await page.waitForTimeout(1200);
const roundtrip = await page.evaluate(() => window.__kwebEd.doc.body.some(b => b.bullet === 'square'));
ok('docx 导出→导入保留项目符号', roundtrip, String(roundtrip));

// 字号/字体适配：符号中心 = 基线 - 当前 run 的实际字形墨迹中心，半径随字号放大
const align = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(x => x.type === 'p' && x.runs.length);
  p.bullet = 'disc';
  const out = [];
  for (const [size, font] of [[12, '宋体, SimSun, serif'], [27, '宋体, SimSun, serif'], [27, 'Times New Roman, serif']]) {
    p.runs = [{ ...p.runs[0], text: '（一）日均客户权益总额；', size, font }];
    ed.relayout();
    const line = ed.layout.pages[0].body.find(l => l.kind === 'line' && l.bullet);
    const circle = ed.container.querySelector('svg [data-bullet]');
    out.push({ size, font, lineY: (line?.y || 0) + (line?.textDy || 0), inkMid: line?.bullet?.inkMid, asc: line?.asc,
      cy: +circle?.getAttribute('cy'), r: +circle?.getAttribute('r') });
  }
  return out;
});
ok('项目符号按不同字号/字体的墨迹中心垂直居中并等比缩放',
  align.length === 3 && align.every(a => a.inkMid != null && Math.abs(a.cy - (a.lineY - a.inkMid)) < 0.2)
  && align[1].r > align[0].r * 1.8, JSON.stringify(align));

// 花形符号（第 8 项）视觉尺寸：由四个小菱形组成，需放大到不小于实心方块/菱形
const flower = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const pa = ed.doc.body.find(x => x.type === 'p' && x.runs.length);
  const styles = ['diamondDot', 'square', 'diamond'];
  ed.doc.body = styles.map((bullet, i) => ({ ...pa, uid: pa.uid + i, bullet,
    runs: [{ ...pa.runs[0], text: '日均客户权益总额；', size: 18 }] }));
  ed.relayout();
  const es = [...ed.container.querySelectorAll('svg [data-bullet]')];
  return es.map(e => { const b = e.getBBox(); return { w: +b.width.toFixed(2), h: +b.height.toFixed(2) }; });
});
ok('花形符号视觉尺寸不小于其他符号',
  flower[0].w >= flower[1].w * 1.15 && flower[0].h >= flower[1].h * 1.15, JSON.stringify(flower));

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\nRESULT ${pass} pass / ${fail} fail`);
await browser.close();
process.exit(fail ? 1 : 0);
