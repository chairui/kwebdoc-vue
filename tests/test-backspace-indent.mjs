import { exe, BASE_URL, fixture } from './_env.mjs'
// 段首退格：先删首行缩进、再合并段落 回归测试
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

await page.evaluate(() => {
  const ed = window.__kwebEd;
  let uid = 200;
  const para = (t, indent) => ({ uid: ++uid, type: 'p', runs: t ? [{ t: 'text', text: t }] : [], indent: indent || 0, lineSpacing: 1.0 });
  ed.doc.body = [
    para('第一条 本规则适用于民用航空器的运行。', 0),
    para('（一）保证航空器在拟定的飞行航线上具有规定的超障余度；', 2),
    para('（二）空域状况良好。', 2),
  ];
  ed.loadDoc(ed.doc);
});
await page.waitForTimeout(300);

// 1) 光标在缩进段（indent=2）开头 → 退格：先删缩进，不合并
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.caret = { pid: 202, off: 0 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  ed.backspace();
});
await page.waitForTimeout(250);
let st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === 202);
  return { indent: p.indent, nParas: ed.doc.body.length, pid: ed.caret.pid, off: ed.caret.off };
});
check('第一次退格：缩进清零', st.indent === 0, st);
check('第一次退格：段落未合并', st.nParas === 3 && st.pid === 202, st);

// 2) 再次退格：此时才与前一段合并
await page.evaluate(() => window.__kwebEd.backspace());
await page.waitForTimeout(250);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === 201);
  return { nParas: ed.doc.body.length, mergedText: p ? p.runs.map(r => r.text).join('') : '', off: ed.caret.off, pid: ed.caret.pid };
});
check('第二次退格：合并到前段', st.nParas === 2 && st.pid === 201 && st.off === 19, st);
check('合并后文本正确', st.mergedText.includes('（一）保证航空器'), st.mergedText);

// 3) 光标在段中（off>0）退格：删字符，不影响缩进逻辑
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.caret = { pid: 203, off: 3 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  ed.backspace();
});
await page.waitForTimeout(200);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === 203);
  return { text: p.runs.map(r => r.text).join(''), nParas: ed.doc.body.length };
});
check('段中退格只删字符', st.text === '（二空域状况良好。' && st.nParas === 2, st);

// 4) 无缩进段首退格：直接合并（原行为保持）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === 203);
  p.indent = 0; // 先清缩进，验证无缩进分支
  ed.caret = { pid: 203, off: 0 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  ed.backspace();
});
await page.waitForTimeout(200);
st = await page.evaluate(() => ({ nParas: window.__kwebEd.doc.body.length }));
check('无缩进段首退格直接合并', st.nParas === 1, st);

// 5) 撤销链完整（删除缩进可撤销）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.caret = { pid: 201, off: 0 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  ed.backspace(); // 合并（P2 已无缩进）→ 应无缩进分支
});
await page.waitForTimeout(200);
await page.evaluate(() => window.__kwebEd.undo());
await page.waitForTimeout(200);
st = await page.evaluate(() => window.__kwebEd.doc.body.length);
check('撤销合并恢复正常段数', st === 2, st);

console.log(`\n${ok} 通过, ${bad.length} 失败`);
await browser.close();
process.exit(bad.length ? 1 : 0);
