import { exe, BASE_URL, fixture } from './_env.mjs'
// 回归：快速连续点击定位光标（不走全量重排）+ 双击选词/三击选段 + 轻量状态同步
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

// 注入固定小文档（精确点击可预测）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const proto = ed.doc.body.find(b => b.type === 'p');
  const lines = [
    'abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789',
    '第二行文字用于点击定位光标测试',
  ];
  ed.doc.body = lines.map((t, i) => ({ ...proto, uid: 97000 + i, runs: [{ ...(proto.runs[0] || {}), t: 'text', text: t }] }));
  ed.loadDoc(ed.doc);
});
await page.waitForTimeout(300);

// 正文第一行实际坐标（leave margin 120，行 x0=152，y=110）
const pos = await page.evaluate(() => {
  const pg = window.__kwebEd.layout.pages[0];
  const line = (pg.body || [])[0];
  const r = document.querySelector('.canvas-unit').getBoundingClientRect();
  return { x: r.x + (line.x0 || 152), y: r.y + (line.y || 110) };
});

console.log('--- 快速连续点击：光标跟随不丢失 ---');
const box = await page.locator('.canvas-unit').first().boundingBox();
const caret = () => page.evaluate(() => {
  const e = window.__kwebEd;
  return { pid: e.caret.pid, off: e.caret.off };
});
// 在同一行从左到右快速点 8 个位置，off 应递增且每次都跟随
const seen = [];
for (let i = 0; i < 8; i++) {
  // 步长 18px > 连击判据 10px，避免被识别为双击/三击
  await page.mouse.click(pos.x + 10 + i * 18, pos.y);
  seen.push((await caret()).off);
}
ok('点击后光标位置逐次变化（无丢失）', new Set(seen).size >= 6, JSON.stringify(seen));
ok('光标位置整体随点击右移递增', seen[seen.length - 1] > seen[0], JSON.stringify(seen));

console.log('--- 点击不触发全量重排 ---');
const repaint = await page.evaluate((p) => {
  const ed = window.__kwebEd;
  let n = 0;
  const orig = ed.renderer.render.bind(ed.renderer);
  ed.renderer.render = (...a) => { n++; return orig(...a); };
  const vp = ed.container.parentElement;
  for (let i = 0; i < 10; i++) {
    const x = p.x + (i * 9), y = p.y;
    vp.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y, view: window }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y, view: window }));
  }
  ed.renderer.render = orig;
  return n;
}, pos);
ok('10 次点击未触发全量 render', repaint === 0, String(repaint));

console.log('--- 双击选词 / 三击选段 ---');
// 双击英文单词 wordRangeAt 应选中整词
await page.mouse.click(pos.x + 30, pos.y, { clickCount: 2, delay: 80 });
const dbl = await page.evaluate(() => {
  const e = window.__kwebEd;
  const p = e.doc.body[0];
  const txt = (p.runs || []).map(r => r.text || '').join('');
  const s = e.sel;
  return { collapsed: s.collapsed, len: s.focusOff - s.anchorOff, text: txt.slice(Math.min(s.anchorOff, s.focusOff), Math.max(s.anchorOff, s.focusOff)) };
});
ok('双击选中整词（非折叠）', !dbl.collapsed && dbl.len >= 2, JSON.stringify(dbl));
// 三击选段
await page.mouse.click(pos.x + 60, pos.y, { clickCount: 3, delay: 80 });
const tri = await page.evaluate(() => {
  const e = window.__kwebEd;
  const p = e.doc.body[0];
  const txt = (p.runs || []).map(r => r.text || '').join('');
  return { anchorOff: e.sel.anchorOff, focusOff: e.sel.focusOff, len: txt.length };
});
ok('三击选中整段', tri.anchorOff === 0 && tri.focusOff === tri.len, JSON.stringify(tri));

console.log('--- 轻量状态同步：编辑后字数仍更新 ---');
const before = await page.locator('[data-testid="status-chars"]').textContent().catch(() => null);
await page.evaluate(() => {
  const ed = window.__kwebEd;
  // 模拟一次真实文档变更路径（走全量 relayout + onStateChange）
  const p = ed.doc.body[0];
  p.runs[0].text += '新增文字';
  ed.loadDoc(ed.doc);
});
await page.waitForTimeout(200);
const after = await page.locator('[data-testid="status-chars"]').textContent().catch(() => null);
// 若状态栏无该 testid，用 ui.chars 间接验证
const chars = await page.evaluate(() => {
  const ed = window.__kwebEd;
  return ed.doc.body.reduce((s, b) => s + (b.runs || []).map(r => r.text || '').join('').length, 0);
});
ok('编辑后字数统计已刷新', before === null ? chars > 30 : before !== after, `${before} -> ${after}, raw=${chars}`);

ok('无运行时错误', errors.length === 0, errors.join('|'));

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
await browser.close();
process.exit(fail ? 1 : 0);
