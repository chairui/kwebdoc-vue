import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 回归：docx 目录项（w:hyperlink w:anchor → w:bookmarkStart）点击跳转，与 Ctrl/⌘ 单击编辑、导出往返
import { chromium } from 'playwright-core';
import JSZip from 'jszip';
import fs from 'fs';

const SRC = fixture('fiscal-rules.docx');
const OUT = shot('.toc-jump-roundtrip.docx');

let pass = 0, fail = 0;
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log('  OK  ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? ' :: ' + detail : '')); }
};

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e).slice(0, 200)));

await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'domcontentloaded' });
await page.setInputFiles('input[type="file"][accept=".docx"]', SRC);
await page.waitForFunction(() => !!window.__kwebEd && (window.__kwebEd.layout?.pages?.length || 0) > 20, null, { timeout: 30000 });
await page.waitForTimeout(1500);

console.log('--- 目录锚点 / 书签解析 ---');
const parsed = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const all = [];
  for (const b of ed.doc.body) {
    if (b.type === 'p') all.push(b);
    else if (b.type === 'table') for (const row of b.rows) for (const cell of row.cells) all.push(...cell.paras);
  }
  const toc = all.filter(p => p.tocAnchor);
  return {
    count: toc.length,
    unresolved: toc.filter(p => !all.some(q => (q.bookmarks || []).includes(p.tocAnchor))).map(p => p.tocAnchor),
    first: toc[0] ? { uid: toc[0].uid, anchor: toc[0].tocAnchor, text: toc[0].runs.filter(r => r.t === 'text').map(r => r.text).join('') } : null,
    bookmarkCount: all.filter(p => (p.bookmarks || []).length).length,
    cursorMarked: document.querySelectorAll('[data-toc="1"]').length,
  };
});
ok('解析出 13 个目录项', parsed.count === 13, JSON.stringify(parsed));
ok('每个目录锚点都能反查到书签目标', parsed.unresolved.length === 0, JSON.stringify(parsed.unresolved));
ok('目标段保留 bookmarks', parsed.bookmarkCount >= 13, String(parsed.bookmarkCount));
ok('目录文字渲染手型光标标记', parsed.cursorMarked > 0, String(parsed.cursorMarked));

// 定位第一条目录项在页面上的可点击坐标
const coord = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const toc = ed.doc.body.find(p => p.tocAnchor);
  let hit = null;
  ed.layout.pages.forEach((pg, pi) => {
    for (const it of pg.body) {
      if (it.kind === 'line' && it.para && it.para.uid === toc.uid) {
        hit = { pi, x: (it.atoms[0]?.x || 0) + 12, y: it.y - 8 };
        break;
      }
    }
  });
  if (!hit) return null;
  const wrap = document.querySelectorAll('.canvas-unit')[hit.pi];
  wrap.scrollIntoView({ block: 'center' });
  const box = wrap.getBoundingClientRect();
  const target = ed.doc.body.find(p => (p.bookmarks || []).includes(toc.tocAnchor));
  return { x: box.x + hit.x, y: box.y + hit.y, tocUid: toc.uid, targetUid: target?.uid, anchor: toc.tocAnchor };
});
ok('定位到目录项坐标', !!coord, JSON.stringify(coord));

console.log('--- 单击跳转 ---');
const before = await page.evaluate(() => document.getElementById('viewport').scrollTop);
await page.mouse.click(coord.x, coord.y);
await page.waitForTimeout(300);
const after = await page.evaluate(() => ({
  top: document.getElementById('viewport').scrollTop,
  caret: window.__kwebEd.caret.pid,
}));
ok('单击目录项后页面滚动到目标章节', after.top > before + 500, `before=${before} after=${after.top}`);
ok('光标落在书签目标标题段', after.caret === coord.targetUid, `caret=${after.caret} target=${coord.targetUid}`);

console.log('--- Ctrl 单击保留编辑定位 ---');
await page.evaluate(() => {
  const toc = window.__kwebEd.doc.body.find(p => p.tocAnchor);
  let pi = -1;
  window.__kwebEd.layout.pages.forEach((pg, i) => {
    if (pg.body.some(it => it.para && it.para.uid === toc.uid)) pi = i;
  });
  document.querySelectorAll('.canvas-unit')[pi].scrollIntoView({ block: 'center' });
});
await page.waitForTimeout(100);
const beforeCtrl = await page.evaluate(() => document.getElementById('viewport').scrollTop);
await page.keyboard.down('Control');
await page.mouse.click(coord.x, coord.y);
await page.keyboard.up('Control');
await page.waitForTimeout(200);
const afterCtrl = await page.evaluate(() => ({
  top: document.getElementById('viewport').scrollTop,
  caret: window.__kwebEd.caret.pid,
}));
ok('Ctrl 单击不跳转', Math.abs(afterCtrl.top - beforeCtrl) < 5, `before=${beforeCtrl} after=${afterCtrl.top}`);
ok('Ctrl 单击定位到目录项本身', afterCtrl.caret === coord.tocUid, `caret=${afterCtrl.caret} toc=${coord.tocUid}`);

console.log('--- 导出 / 再导入往返 ---');
const dlPromise = page.waitForEvent('download', { timeout: 20000 });
await page.locator('button[title="导出为 .docx"]').click();
const dl = await dlPromise;
await dl.saveAs(OUT);
const zip = await JSZip.loadAsync(fs.readFileSync(OUT));
const xml = await zip.file('word/document.xml').async('string');
ok('导出保留 w:hyperlink w:anchor', xml.includes(`w:anchor="${coord.anchor}"`));
ok('导出保留 w:bookmarkStart', xml.includes(`w:bookmarkStart w:id="`) && xml.includes(`w:name="${coord.anchor}"`));

await page.setInputFiles('input[type="file"][accept=".docx"]', OUT);
await page.waitForTimeout(2500);
const rt = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const toc = ed.doc.body.find(p => p.tocAnchor);
  return {
    anchor: toc?.tocAnchor || null,
    bookmark: !!ed.doc.body.find(p => (p.bookmarks || []).includes(toc?.tocAnchor)),
  };
});
ok('再导入后目录锚点仍在', rt.anchor === coord.anchor, JSON.stringify(rt));
ok('再导入后书签目标仍在', rt.bookmark === true, JSON.stringify(rt));

ok('无运行时错误', errors.length === 0, errors.join('|'));
try { fs.unlinkSync(OUT); } catch { /* 导出临时文件已清理 */ }
console.log(`\n=== ${pass} passed, ${fail} failed ===`);
await browser.close();
process.exit(fail ? 1 : 0);
