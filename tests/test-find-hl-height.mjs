import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 回归：查找高亮框只覆盖文字墨迹，不把行距 leading 画进去
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));

let pass = 0, fail = 0;
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  OK  ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}

await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__kwebEd, null, { timeout: 20000 });

// 构造含大行距的段落：行距空间落在文字下方，最容易暴露"高亮多一截"
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const proto = ed.doc.body.find(b => b.type === 'p');
  const p1 = { ...proto, uid: 94001, lineSpacing: 2.0, runs: [{ ...(proto.runs[0] || {}), t: 'text', text: '第三条总会计是各级政府财政核算、反映、政府监督一般公共预算资金。' }] };
  const p2 = { ...proto, uid: 94002, lineSpacing: 1.0, runs: [{ ...(proto.runs[0] || {}), t: 'text', text: '政府监督日常工作' }] };
  ed.doc.body = [p1, p2];
  ed.loadDoc(ed.doc);
});
await page.keyboard.press('Control+f');
await page.waitForSelector('[data-testid="find-panel"]');
await page.locator('[data-testid="find-input"]').fill('政府监督');
await page.waitForTimeout(300);

const m = await page.evaluate(() => {
  const rects = [...document.querySelectorAll('svg g[data-find-highlight] rect')];
  if (!rects.length) return { count: 0 };
  // 大行距段落的高亮框
  const big = rects.map(r => ({ h: +r.getAttribute('height'), y: +r.getAttribute('y') })).sort((a, b) => a.h - b.h);
  return { count: rects.length, heights: [...new Set(big.map(x => x.h))] };
});
console.log('highlight rects:', JSON.stringify(m));
ok('找到高亮矩形', m.count >= 2, JSON.stringify(m));
// 大行距(2.0)段落整行高约 字号*2.9，墨迹高约 字号*1.1；高亮框应远小于整行
ok('高亮框高度贴近文字墨迹（不覆盖整行行距）', m.heights.every(h => h < 34), JSON.stringify(m.heights));
ok('无页面运行时错误', errors.length === 0, errors.join('|'));
await page.screenshot({ path: shot('find-hl-height.png') });
await browser.close();
console.log(`\nRESULT ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
