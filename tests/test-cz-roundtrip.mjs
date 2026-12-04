import { exe, BASE_URL, fixture } from './_env.mjs'
// 财政制度文档：缩进/字符间距/目录 sdt 导出往返
import { chromium } from 'playwright-core';
const SRC = fixture('fiscal-rules.docx');
const results = [];
let n = 0;
const check = (name, cond, detail) => { n++; results.push(`${cond ? 'PASS' : 'FAIL'} [${n}] ${name}${cond ? '' : ' :: ' + JSON.stringify(detail).slice(0, 200)}`); };
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.setInputFiles('input[type="file"][accept=".docx"]', SRC);
await page.waitForTimeout(4000);
const before = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p8 = ed.doc.body.find(b => b.type === 'p' && (b.runs[0] || {}).text === '财');
  const p18 = ed.doc.body.find(b => b.type === 'p' && (b.runs[0] || {}).text && b.runs[0].text.startsWith('财政部关于印发'));
  const toc = ed.doc.body.find(b => b.type === 'p' && (b.runs[0] || {}).text === '第一章' || b.type === 'p' && b.runs.some(r => (r.text || '') === '第一章'));
  const t1 = ed.doc.body.find(b => b.type === 'p' && b.runs.some(r => (r.text || '').includes('第一章')));
  return {
    cover: p8 ? { left: p8.indLeftPx, cs: p8.runs[0].charSpacePt } : null,
    title: p18 ? { left: p18.indLeftPx, right: p18.indRightPx, hang: p18.indHangPx } : null,
    tocEntry: t1 ? { ptab: t1.runs.some(r => r.t === 'ptab'), leader: (t1.runs.find(r => r.t === 'ptab') || {}).leader } : null,
  };
});
check('封面大标题：左缩进+字符紧缩', before.cover && Math.abs(before.cover.left - 91.6) < 3 && before.cover.cs < 0, before.cover);
check('印发标题：left/right/hanging', before.title && Math.abs(before.title.left - 189) < 3 && Math.abs(before.title.right - 112.1) < 3 && Math.abs(before.title.hang - 75.9) < 3, before.title);
check('目录条目：ptab right + dot leader', before.tocEntry && before.tocEntry.ptab && before.tocEntry.leader === 'dot', before.tocEntry);
// 导出
const download = await page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
if (!download) {
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button, .tb-btn, [title]')].find(b => /导出|下载/.test(b.title || b.textContent || ''));
    if (btn) btn.click();
  });
}
const dl = download || await page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
check('导出触发', !!dl, {});
if (dl) {
  await dl.saveAs('/tmp/cz-rt.docx');
  // 导出 XML 由下方 Node 侧 unzip 解包验证，无需在页面内再次读取文件。
}
await browser.close();
// Node 侧解包验证导出 XML
import('fs').then(async () => {});
const { execSync } = await import('child_process');
const fsmod = await import('fs');
try {
  execSync('cd /tmp && rm -rf czrt && mkdir czrt && cd czrt && unzip -o /tmp/cz-rt.docx > /dev/null');
  const doc = fsmod.readFileSync('/tmp/czrt/word/document.xml', 'utf-8');
  check('导出含 w:ind left(封面标题)', doc.includes('w:left="1374"'), {});
  check('导出含 hanging 缩进', doc.includes('w:hanging="1139"'), {});
  check('导出含字符紧缩 spacing', doc.includes('w:spacing w:val="-54"'), {});
  check('导出含目录 ptab', doc.includes('w:ptab'), {});
} catch (e) { check('解包导出文件', false, String(e).slice(0, 100)); }
console.log(results.join('\n'));
console.log(`\n${results.filter(r => r.startsWith('PASS')).length}/${results.length} passed`);
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
