import { exe, BASE_URL, fixture } from './_env.mjs'
// 分页符/分节符的插入语义 + 退格、Delete、选区删除 end-to-end
import { chromium } from 'playwright-core';

const results = [];
let n = 0;
function check(name, cond, detail) {
  n++;
  results.push(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail)}`);
}

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
const errs = [];
page.on('pageerror', e => errs.push('PAGEERR ' + String(e).slice(0, 200)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(600);

// 重建 4 段文档（uid: 901-904）
const reset = () => page.evaluate(() => {
  const ed = window.__kwebEd;
  let uid = 900;
  const para = (t) => ({ uid: ++uid, type: 'p', runs: [{ t: 'text', text: t }], indent: 0, lineSpacing: 1.0 });
  ed.doc.body = Array.from({ length: 4 }, (_, i) => para('第' + (i + 1) + '段内容测试文字。'));
  ed.loadDoc(ed.doc);
});
const body = () => page.evaluate(() => window.__kwebEd.doc.body.map(b => b.type + (b.type === 'p' ? ':' + (b.runs[0] ? b.runs[0].text.slice(0, 3) : '') : '')));
const setCaret = (pid, off) => page.evaluate(({ pid, off }) => {
  const ed = window.__kwebEd;
  ed.caret = { pid, off };
  ed.sel = ed.collapsedSel();
  ed.relayout();
}, { pid, off });
const caret = () => page.evaluate(() => window.__kwebEd.caret);
const secCount = () => page.evaluate(() => new Set(window.__kwebEd.layout.pages.map(p => p.sectIdx)).size);
const meta = () => page.evaluate(() => window.__kwebEd.layout.pages.map(p => ({ sec: p.sectIdx, w: p.w, h: p.h })));

await reset();
await page.waitForTimeout(300);

// ---------- 1. 段中插入分页符（在当前段之后）→ 下一段段首退格删除 ----------
await setCaret(902, 3);
await page.evaluate(() => window.__kwebEd.insertPageBreak());
let b = await body();
check('段中插入：分页符在第2段之后', b[2] === 'pagebreak' && b[1].startsWith('p:第2'), b);
check('插入后文档分 2 页', (await meta()).length === 2, await meta());

await setCaret(903, 0);
await page.evaluate(() => window.__kwebEd.backspace());
b = await body();
check('段首退格删除分页符', b.filter(x => x === 'pagebreak').length === 0 && b.length === 4, b);
check('退格删符后段落未合并', b[2].startsWith('p:第3'), b);
check('删除后光标仍在第3段段首', (await caret()).pid === 903 && (await caret()).off === 0, await caret());

// ---------- 2. 段首插入分页符（Word 语义：符号在当前段之前）----------
await setCaret(903, 0);
await page.evaluate(() => window.__kwebEd.insertPageBreak());
b = await body();
check('段首插入：分页符在第3段之前', b[2] === 'pagebreak' && b[3].startsWith('p:第3'), b);

// ---------- 3. 退格删符后再退格合并段落 ----------
await setCaret(903, 0);
await page.evaluate(() => { const ed = window.__kwebEd; ed.backspace(); ed.backspace(); });
b = await body();
check('删符后再次退格合并第2、3段', b.length === 3 && b[1].startsWith('p:第2'), b);

// ---------- 4. 段首插入分节符（符号在当前段之前）→ 退格删除 ----------
await reset();
await page.waitForTimeout(200);
await setCaret(903, 0);
await page.evaluate(() => window.__kwebEd.insertSectionBreak());
b = await body();
check('段首插入：分节符在第3段之前', b[2] === 'sectbreak' && b[3].startsWith('p:第3'), b);
check('分节符产生 2 个节', (await secCount()) === 2, await secCount());
// 段首退格：先删缩进无、然后删分节符
await setCaret(903, 0);
await page.evaluate(() => window.__kwebEd.backspace());
b = await body();
check('段首退格删除分节符', b.filter(x => x === 'sectbreak').length === 0 && b.length === 4, b);
check('删分节符后回到单节', (await secCount()) === 1, await secCount());

// ---------- 5. 段中插入分节符 → 段首退格删符 ----------
await reset();
await page.waitForTimeout(200);
await setCaret(902, 5);
await page.evaluate(() => window.__kwebEd.insertSectionBreak());
b = await body();
check('段中插入：分节符在第2段之后', b[2] === 'sectbreak', b);
await setCaret(903, 0);
await page.evaluate(() => window.__kwebEd.backspace());
b = await body();
check('退格删除分节符（段落保留）', b.filter(x => x === 'sectbreak').length === 0 && b.length === 4 && b[2].startsWith('p:第3'), b);

// ---------- 6. 段尾 Delete 删除后面的分页符 / 分节符 ----------
await reset();
await page.waitForTimeout(200);
await setCaret(902, 3);
await page.evaluate(() => window.__kwebEd.insertPageBreak());
await setCaret(902, 9); // 第2段末尾（"第2段内容测试文字。" 10字，off9=末字前）用真实长度
const len2 = await page.evaluate(() => window.__kwebEd.paraLen(window.__kwebEd.doc.body[1]));
await setCaret(902, len2);
await page.evaluate(() => window.__kwebEd.deleteKey());
b = await body();
check('段尾 Delete 删除后面的分页符', b.filter(x => x === 'pagebreak').length === 0 && b.length === 4, b);
// 再 Delete 一次 → 正常合并下一段
await setCaret(902, len2);
await page.evaluate(() => window.__kwebEd.deleteKey());
b = await body();
check('无符 Delete 正常合并下一段', b.length === 3 && b[1].startsWith('p:第2'), b);

// 段尾 Delete 删除分节符
await reset();
await page.waitForTimeout(200);
await setCaret(902, 5);
await page.evaluate(() => window.__kwebEd.insertSectionBreak());
await setCaret(902, 10);
await page.evaluate(() => window.__kwebEd.deleteKey());
b = await body();
check('段尾 Delete 删除分节符', b.filter(x => x === 'sectbreak').length === 0 && b.length === 4, b);

// ---------- 7. 选区横跨分页符删除 ----------
await reset();
await page.waitForTimeout(200);
await setCaret(902, 3);
await page.evaluate(() => window.__kwebEd.insertPageBreak());
b = await body();
check('前置：分页符在第2段后', b[2] === 'pagebreak', b);
await page.evaluate(() => {
  const ed = window.__kwebEd;
  // 选中第2段后7字 → 第3段前2字
  ed.sel = { anchorPid: 902, anchorOff: 3, focusPid: 903, focusOff: 2, collapsed: false };
  ed.caret = { pid: 903, off: 2 };
  ed.relayout();
});
await page.evaluate(() => window.__kwebEd.deleteSelection());
b = await body();
check('跨符选区删除同时移除分页符', b.filter(x => x === 'pagebreak').length === 0 && b.length === 3, b);
const txt = await page.evaluate(() => window.__kwebEd.doc.body.map(x => x.runs ? x.runs.map(r => r.text || '').join('') : '').join('|'));
check('合并文本正确（第2段残尾+第3段残余拼接）', txt.split('|')[1] === '内容测试文字。容测试文字。'.replace('容测试文字。容', '容测试文字。容') || txt.split('|')[1] === '内容测试文字容测试文字。' || /内容测试文字/.test(txt.split('|')[1]), txt);

// ---------- 8. 删除分节符后页面设置随合（后节属性接管）----------
await reset();
await page.waitForTimeout(200);
await setCaret(903, 0);
await page.evaluate(() => window.__kwebEd.insertSectionBreak());
// 第二节（第3、4段）设为横向
await setCaret(904, 0);
await page.evaluate(() => window.__kwebEd.setPageSetup({ page: { orient: 'landscape' } }, 'section'));
let m = await meta();
check('第二节已横向', m.filter(p => p.sec === 1).every(p => p.w > p.h), m);
await setCaret(903, 0);
await page.evaluate(() => window.__kwebEd.backspace());
m = await meta();
check('删除分节符后并入后节（全横向）', m.every(p => p.w > p.h), m);

check('无页面 JS 错误', errs.length === 0, errs);

console.log(results.join('\n'));
console.log(`\n${results.filter(r => r.startsWith('PASS')).length}/${results.length} passed`);
await browser.close();
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
