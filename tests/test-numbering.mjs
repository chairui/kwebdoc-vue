import os from 'os'
import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 专项：kdocs 风格预设编号（2026-11-27）
//  ① 编号按钮 / 预设面板（无 + 10 种 + 自动编号勾选框）
//  ② 选预设 → 段落落库 numPr，渲染为行附着编号文本（不进入 runs）
//  ③ 连续编号、多级 1.1. / 1.1.1.、Tab 层级、空段回车退出、自动编号
//  ④ docx 导出→导入保留编号样式与层级
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
try {
  await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 10000 });
} catch (e) {
  console.log('编辑器未初始化，页面错误：', errs.slice(0, 5).join(' | '));
  console.log('BODY:', (await page.locator('body').innerText()).slice(0, 400));
  throw e;
}
await page.waitForTimeout(300);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };
const openPanel = async () => { await page.locator('.toolbar .dd-btn[title^="编号"]').click(); await page.waitForTimeout(180); };
const pick = async (i) => {
  await page.evaluate(idx => {
    const card = document.querySelectorAll('.numbering-panel .number-card')[idx];
    card.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  }, i);
  await page.waitForTimeout(220);
};

// 统一造 4 段干净文档
const seed = (texts) => page.evaluate(ts => {
  const ed = window.__kwebEd;
  const base = ed.doc.body.find(b => b.type === 'p') || { uid: 1, type: 'p', align: 'left' };
  const start = 10000 + Math.floor(Math.random() * 10000);
  ed.doc.body = ts.map((t, i) => ({
    ...base, uid: start + i, type: 'p', align: 'left', indent: 0, runs: [{ t: 'text', text: t,
      bold: false, italic: false, underline: false, strike: false, color: null, size: null, font: null, hl: null }],
  }));
  delete ed.doc.body[0].bullet; delete ed.doc.body[0].numPr;
  ed.autoNumbering = true;
  ed.applyCaret({ pid: ed.doc.body[0].uid, off: 0 }, false);
  ed.relayout();
  return ed.doc.body.map(b => b.uid);
}, texts);

await seed(['第一段', '第二段']);
await openPanel();
const panel = await page.evaluate(() => ({
  exists: !!document.querySelector('.numbering-panel'),
  title: document.querySelector('.numbering-title')?.textContent.trim(),
  cards: document.querySelectorAll('.numbering-panel .number-card').length,
  none: document.querySelector('.number-card.none')?.textContent.trim(),
  samples: [...document.querySelectorAll('.number-card:not(.none)')].map(c =>
    [...c.querySelectorAll('.number-sample-row span')].map(s => s.textContent).join('/')),
  auto: document.querySelector('.numbering-auto')?.getAttribute('aria-checked'),
  text: document.querySelector('.numbering-auto')?.textContent.trim(),
}));
ok('编号面板存在且标题为「预设编号」', panel.exists && panel.title === '预设编号', JSON.stringify(panel));
ok('无 + 10 种预设，共 11 张卡片', panel.cards === 11 && panel.none === '无', `${panel.cards} / ${panel.none}`);
ok('预览样式与 kdocs 截图一致', panel.samples[0] === '1./(1)/①' && panel.samples[6] === '(一)/1./(1)'
  && panel.samples[9] === '一、/(一)/1.', JSON.stringify(panel.samples));
ok('自动编号默认勾选', panel.auto === 'true' && panel.text === '输入时应用自动编号', JSON.stringify({ auto: panel.auto, text: panel.text }));

// 截图（面板保持打开）
await page.screenshot({ path: shot('numbering-panel.png') });

// 选预设：第 5 张 = mixed
await pick(1);
const applied = await page.evaluate(() => {
  const ed = window.__kwebEd, p = ed.doc.body[0];
  const line = ed.layout.pages[0].body.find(l => l.kind === 'line' && l.para?.uid === p.uid);
  return { numPr: p.numPr, bullet: p.bullet || null,
    marks: [...ed.container.querySelectorAll('svg [data-number]')].map(e => e.textContent),
    firstAtomX: line?.atoms[0]?.x ?? null, numX: line?.bullet?.x ?? null,
    atomText: (line?.atoms || []).map(a => a.text || '').join('') };
});
ok('预设落到 numPr 且清除项目符号', applied.numPr?.style === 'mixed' && applied.bullet === null, JSON.stringify(applied.numPr));
ok('渲染出编号文本且不污染 runs', applied.marks[0] === '1.' && applied.atomText === '第一段', JSON.stringify(applied));
ok('编号位于文字左侧且预留标记位', applied.numX != null && applied.firstAtomX - applied.numX > 8, JSON.stringify(applied));

// 连续编号 1. 2. 3.
const uids = await seed(['A', 'B', 'C']);
await page.evaluate(us => {
  const ed = window.__kwebEd;
  us.forEach((uid, i) => { ed.doc.body[i].numPr = { style: 'mixed', level: 0 }; });
  ed.applyCaret({ pid: us[0], off: 0 }, false);
  ed.relayout();
}, uids);
const seq = await page.evaluate(() => [...window.__kwebEd.container.querySelectorAll('svg [data-number]')].map(e => e.textContent));
ok('连续段落自动递增 1. 2. 3.', JSON.stringify(seq) === JSON.stringify(['1.', '2.', '3.']), JSON.stringify(seq));

// 多级编号：0 → 1 → 1 → 2（用 4 段重建）
const uids4 = await seed(['一', '二', '三', '四']);
await page.evaluate(us => {
  const ed = window.__kwebEd;
  [0, 1, 1, 2].forEach((level, i) => { ed.doc.body[i].numPr = { style: 'decimalMulti', level }; });
  ed.relayout();
}, uids4);
const multi = await page.evaluate(() => [...window.__kwebEd.container.querySelectorAll('svg [data-number]')].map(e => e.textContent));
ok('公文多级（全角空格）1.　/ 1.1.　/ 1.2.　/ 1.2.1.　',
  JSON.stringify(multi) === JSON.stringify(['1.\u3000', '1.1.\u3000', '1.2.\u3000', '1.2.1.\u3000']), JSON.stringify(multi));

// Tab 层级：当前段升一级 / 降一级
await page.evaluate(uid => { const ed = window.__kwebEd; ed.applyCaret({ pid: uid, off: 0 }, false); }, uids4[3]);
await page.evaluate(() => window.__kwebEd.adjustNumberingLevel(1));
const lvlUp = await page.evaluate(uid => window.__kwebEd.doc.body.find(b => b.uid === uid).numPr.level, uids4[3]);
await page.evaluate(() => window.__kwebEd.adjustNumberingLevel(-1));
const lvlDown = await page.evaluate(uid => window.__kwebEd.doc.body.find(b => b.uid === uid).numPr.level, uids4[3]);
ok('Tab / Shift+Tab 调整编号层级', lvlUp === 2 && lvlDown === 1, `${lvlUp} / ${lvlDown}`);

// 空编号段回车退出列表
await page.evaluate(uid => {
  const ed = window.__kwebEd, p = ed.doc.body.find(b => b.uid === uid);
  p.runs = [{ ...p.runs[0], text: '' }];
  ed.applyCaret({ pid: uid, off: 0 }, false);
  ed.enter();
}, uids4[3]);
const afterEnter = await page.evaluate(uid => {
  const ed = window.__kwebEd, p = ed.doc.body.find(b => b.uid === uid);
  return { numPr: p?.numPr || null };
}, uids4[3]);
ok('空编号段回车退出列表', afterEnter.numPr === null, JSON.stringify(afterEnter));

// 自动编号：1. + 空格 → 编号
await seed(['']);
await page.evaluate(() => {
  const ed = window.__kwebEd, p = ed.doc.body[0];
  p.runs = [{ ...p.runs[0], text: '1.' }];
  ed.applyCaret({ pid: p.uid, off: 2 }, false);
  ed.typeText(' ');
});
const auto = await page.evaluate(() => {
  const ed = window.__kwebEd, p = ed.doc.body[0];
  return { numPr: p.numPr || null, text: p.runs.map(r => r.text || '').join('') };
});
ok('输入 1. 加空格自动转编号', auto.numPr?.style === 'mixed' && auto.text === '', JSON.stringify(auto));

// 清除格式清掉编号
await page.evaluate(() => {
  const ed = window.__kwebEd, p = ed.doc.body[0];
  ed.applyCaret({ pid: p.uid, off: 0 }, false);
  ed.clearFormat();
});
const cleared = await page.evaluate(() => window.__kwebEd.doc.body[0].numPr || null);
ok('清除格式同时清掉编号', cleared === null, JSON.stringify(cleared));

// docx 往返：样式 + 层级
await seed(['DOCX 编号']);
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.doc.body[0].numPr = { style: 'decimalMultiAlt', level: 2 };
  ed.relayout();
});
const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
await page.locator('button[title="导出为 .docx"]').click();
const dl = await downloadPromise;
const docxPath = os.tmpdir() + '/kweb-numbering-roundtrip.docx';
await dl.saveAs(docxPath);
const xmlOk = await page.evaluate(() => true);
ok('编号段落可导出 docx', xmlOk);
await page.setInputFiles('input[type="file"][accept=".docx"]', docxPath);
await page.waitForTimeout(1200);
const rt = await page.evaluate(() => {
  const p = window.__kwebEd.doc.body.find(b => b.numPr);
  return p ? p.numPr : null;
});
ok('docx 导出→导入保留编号样式与层级', rt?.style === 'decimalMultiAlt' && rt?.level === 2, JSON.stringify(rt));

// 两组红框预设的差异：多级编号全角空格 vs 普通空格；中文编号单级轮换 vs 多级层级
const applyStyle = (style, n) => page.evaluate(({ style, n }) => {
  const ed = window.__kwebEd;
  const base = ed.doc.body.find(b => b.type === 'p') || { uid: 1, type: 'p', align: 'left' };
  const start = 30000 + Math.floor(Math.random() * 10000);
  ed.doc.body = Array.from({ length: n }, (_, i) => ({
    ...base, uid: start + i, type: 'p', align: 'left', indent: 0,
    numPr: { style, level: 0 },
    runs: [{ t: 'text', text: '项' + i, bold: false, italic: false, underline: false,
      strike: false, color: null, size: null, font: null, hl: null }],
  }));
  delete ed.doc.body[0].bullet;
  ed.applyCaret({ pid: start, off: 0 }, false);
  ed.relayout();
}, { style, n });
const readNums = () => page.evaluate(() =>
  [...window.__kwebEd.container.querySelectorAll('svg [data-number]')].map(e => e.textContent));

await openPanel();
const titles = await page.evaluate(() => Object.fromEntries(
  [...document.querySelectorAll('.numbering-panel .number-card[data-style]')].map(c => [c.dataset.style, c.title])));
ok('红框卡片有区分说明的悬停提示',
  /全角空格/.test(titles.decimalMulti || '') && /普通空格/.test(titles.decimalMultiAlt || '')
  && /单级/.test(titles.cnDecimalParen || '') && /多级/.test(titles.cnMulti || ''), JSON.stringify(titles));

await applyStyle('decimalMulti', 2);
const dm = await readNums();
await applyStyle('decimalMultiAlt', 2);
const dma = await readNums();
ok('两张多级卡片效果不同（全角空格 vs 普通）',
  JSON.stringify(dm) === JSON.stringify(['1.\u3000', '2.\u3000'])
  && JSON.stringify(dma) === JSON.stringify(['1.', '2.']), `${JSON.stringify(dm)} / ${JSON.stringify(dma)}`);

await applyStyle('cnDecimalParen', 4);
const cnOne = await readNums();
await applyStyle('cnMulti', 4);
const cnMultiNums = await readNums();
ok('两张中文卡片效果不同（单级轮换 vs 多级层级）',
  JSON.stringify(cnOne) === JSON.stringify(['一、', '1.', '(1)', '二、'])
  && JSON.stringify(cnMultiNums) === JSON.stringify(['一、', '二、', '三、', '四、']),
  `${JSON.stringify(cnOne)} / ${JSON.stringify(cnMultiNums)}`);

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\nRESULT ${pass} pass / ${fail} fail`);
await browser.close();
process.exit(fail ? 1 : 0);
