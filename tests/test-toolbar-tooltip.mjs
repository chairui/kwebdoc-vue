import { exe, BASE_URL, fixture } from './_env.mjs'
// 回归：工具栏按钮 kdocs 风格悬停提示（2026-11-27）
//  ① 悬停后白底圆角浮层出现在按钮下方，箭头指向按钮中心
//  ② 原生 title 不重复弹出，移开后恢复且浮层消失
//  ③ 无页面 JS 错误
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };

const btn = page.locator('.toolbar-main i.ri-bold').locator('..');
const nativeTitle = await btn.getAttribute('title');
const btnLeftBefore = await page.evaluate(() => document.querySelector('.toolbar-main i.ri-bold').parentElement.getBoundingClientRect().left);
await btn.hover();
await page.waitForTimeout(450);

const hover = await page.evaluate(() => {
  const t = document.querySelector('.toolbar-tip');
  const b = document.querySelector('.toolbar-main i.ri-bold')?.parentElement;
  if (!t || !b) return null;
  const tr = t.getBoundingClientRect(), br = b.getBoundingClientRect();
  const cs = getComputedStyle(t);
  const arrow = getComputedStyle(t, '::before');
  return {
    text: t.textContent, titleDuringHover: b.getAttribute('title'), btnLeft: br.left,
    gap: Math.round(tr.top - br.bottom), centerDelta: Math.round(tr.left + tr.width / 2 - (br.left + br.width / 2)),
    bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, arrowLeft: parseFloat(arrow.left),
    expectedArrow: tr.width / 2 - Math.round(tr.left + tr.width / 2 - (br.left + br.width / 2)),
  };
});
ok('悬停出现自定义提示浮层', !!hover, JSON.stringify(hover));
ok('悬停不改变工具栏布局（菜单位置固定）', Math.abs((hover?.btnLeft || 0) - btnLeftBefore) < 0.01,
  `${btnLeftBefore} → ${hover?.btnLeft}`);
ok('提示文案来自按钮 title', hover?.text === nativeTitle, `${hover?.text} / ${nativeTitle}`);
ok('浮层在按钮下方约 8px 且水平居中', hover?.gap === 8 && Math.abs(hover?.centerDelta) <= 1, JSON.stringify(hover));
ok('白底圆角气泡且箭头指向按钮中心', hover?.bg === 'rgb(255, 255, 255)' && parseFloat(hover?.radius) >= 6
  && Math.abs(hover?.arrowLeft - hover?.expectedArrow) <= 2, JSON.stringify(hover));
ok('悬停时移除原生 title 避免重复提示', hover?.titleDuringHover === null, String(hover?.titleDuringHover));

await page.mouse.move(1000, 500);
await page.waitForTimeout(120);
const after = await page.evaluate(() => ({
  tip: !!document.querySelector('.toolbar-tip'),
  title: document.querySelector('.toolbar-main i.ri-bold')?.parentElement?.getAttribute('title'),
}));
ok('移开后浮层消失且 title 恢复', after.tip === false && after.title === nativeTitle, JSON.stringify(after));

// 下拉按钮：点击打开面板不应改变工具栏布局，且 .stop 不能阻止 title 恢复
const ddState = () => page.evaluate(() => {
  const b = [...document.querySelectorAll('.toolbar .tgroup')].at(-1).querySelectorAll('.dd-btn')[1];
  return { x: b.getBoundingClientRect().left, title: b.getAttribute('title') };
});
const ddBefore = await ddState();
await page.locator('.toolbar .tgroup').last().locator('.dd-btn').last().click();
await page.waitForTimeout(180);
const ddAfter = await ddState();
ok('点击下拉按钮后菜单位置固定且原生 title 恢复',
  Math.abs(ddAfter.x - ddBefore.x) < 0.01 && ddAfter.title === ddBefore.title,
  JSON.stringify({ ddBefore, ddAfter }));
await page.mouse.click(1000, 500);
await page.waitForTimeout(100);

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));

console.log(`RESULT ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
