import { exe, BASE_URL, fixture, shot } from './_env.mjs'
// 回归：搜索结果预览——命中词必须完整可见，不能被省略号截成竖条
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

// 命中词分布在段首 / 段中 / 段末，覆盖各种截断边界
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const proto = ed.doc.body.find(b => b.type === 'p');
  const lines = [
    '信息公开选项：主动公开',
    '第二章 会计信息质量要求 4',
    '财政总预算会计以下简称总会核算保证会计信息质量情况说明',
    '第六条总会计的核算目标是向会计信息使用者提供信息等资料',
    '信息',
    '前缀前缀前缀前缀前缀前缀前缀前缀前缀前缀前缀前缀前缀前缀前缀信息',
  ];
  ed.doc.body = lines.map((t, i) => ({ ...proto, uid: 93000 + i, runs: [{ ...(proto.runs[0] || {}), t: 'text', text: t }] }));
  ed.loadDoc(ed.doc);
});
await page.keyboard.press('Control+f');
await page.waitForSelector('[data-testid="find-panel"]');
await page.locator('[data-testid="find-input"]').fill('信息');
await page.waitForTimeout(300);

const rows = await page.evaluate(() => {
  return [...document.querySelectorAll('[data-testid="find-result"]')].map(el => {
    const textEl = el.querySelector('.fp-text');
    const mark = textEl.querySelector('mark');
    const mr = mark.getBoundingClientRect();
    const tr = textEl.getBoundingClientRect();
    return {
      markW: Math.round(mr.width * 10) / 10,
      markH: Math.round(mr.height * 10) / 10,
      // mark 右边界必须落在文本区右边界内（未被省略号截断）
      fullyVisible: mr.right <= tr.right + 1,
      raw: textEl.textContent,
    };
  });
});
console.log(rows.map((r, i) => `#${i + 1} mark=${r.markW}x${r.markH} visible=${r.fullyVisible} :: ${r.raw}`).join('\n'));
ok('所有命中词宽度正常（≥24px，非竖条）', rows.every(r => r.markW >= 24), JSON.stringify(rows.map(r => r.markW)));
ok('所有命中词完整可见（未被省略号截断）', rows.every(r => r.fullyVisible));
ok('无页面运行时错误', errors.length === 0, errors.join('|'));
await page.screenshot({ path: shot('find-preview.png') });
await browser.close();
console.log(`\nRESULT ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
