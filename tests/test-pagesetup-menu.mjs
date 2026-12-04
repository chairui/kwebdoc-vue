import { exe, BASE_URL, fixture } from './_env.mjs'
// 回归：工具栏「页面设置」统一下拉菜单（2026-11-27）
//  ① 旧独立按钮（分页/分节/页眉/页脚/页码）全部移除
//  ② 主菜单五项：分页 / 分节 / 页眉 / 页脚 / 纸张方向，各自功能可用
//  ③ 纸张方向显示当前纸张/方向，悬停右浮下级菜单（主菜单保留）；页码设置仍可从页眉浮动条进入
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };
const openMenu = async () => { await page.locator('.toolbar .dd-btn[title="页面设置"]').click(); await page.waitForTimeout(180); };
const clickItem = async (panel, text) => {
  await page.evaluate(({ panel, text }) => {
    const p = document.querySelector(`.dd-panel[data-panel="${panel}"]`);
    const it = [...p.querySelectorAll('.dd-item')].find(i => i.textContent.trim().replace(/\s+/g, '').includes(text.replace(/\s+/g, '')));
    it.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  }, { panel, text });
  await page.waitForTimeout(220);
};
const pageCmd = async (t) => { await openMenu(); await clickItem('pagesetup', t); };

// ---------- 1) 旧按钮已移除、新按钮唯一 ----------
const structure = await page.evaluate(() => ({
  old: ['分页符', '分节符（下一页）', '编辑页眉', '编辑页脚', '页码设置'].map(t => !!document.querySelector(`.toolbar button[title="${t}"]`)),
  ps: document.querySelectorAll('.toolbar .dd-btn[title="页面设置"]').length,
}));
ok('旧独立按钮全部移除', structure.old.every(v => !v), JSON.stringify(structure.old));
ok('页面设置按钮唯一', structure.ps === 1, String(structure.ps));
await openMenu();
const sectIcon = await page.evaluate(() => {
  const it = [...document.querySelectorAll('.dd-panel[data-panel="pagesetup"] .dd-item')].find(i => i.textContent.trim() === '分节');
  const svg = it?.querySelector('svg.sectbr-ico');
  const paths = svg ? [...svg.querySelectorAll('path')] : [];
  const pg = [...document.querySelectorAll('.dd-panel[data-panel="pagesetup"] .dd-item')].find(i => i.textContent.trim() === '分页')?.querySelector('.pgi');
  return { svg: !!svg, viewBox: svg?.getAttribute('viewBox'), paths: paths.length,
    mono: paths.every(p => (p.getAttribute('stroke') || '') === 'currentColor'),
    color: svg && getComputedStyle(svg).color, pgColor: pg && getComputedStyle(pg).color,
    w: svg?.getBoundingClientRect().width,
    kdocsPath: paths[0]?.getAttribute('d')?.startsWith('M5.47919 8.5H1.52081') === true };
});
ok('分节图标使用 kdocs 原始 SVG，且与分页图标同色同尺寸级',
  sectIcon.svg && sectIcon.viewBox === '0 0 16 16' && sectIcon.paths === 2
  && sectIcon.mono && sectIcon.color === sectIcon.pgColor && sectIcon.w <= 16
  && sectIcon.kdocsPath, JSON.stringify(sectIcon));
const pgIcon = await page.evaluate(() => {
  const it = [...document.querySelectorAll('.dd-panel[data-panel="pagesetup"] .dd-item')].find(i => i.textContent.trim() === '分页');
  const svg = it?.querySelector('svg.pgbr-ico');
  const fl = it?.closest('.dd-panel')?.querySelector('svg.sectbr-ico');
  return { svg: !!svg, paths: svg?.querySelectorAll('path').length,
    kdocsPath: svg?.querySelector('path')?.getAttribute('d')?.startsWith('M2.5 14.5C2.5') === true,
    sw: svg && getComputedStyle(svg).strokeWidth, flSw: fl && getComputedStyle(fl).strokeWidth };
});
ok('分页图标换成 kdocs 原版且与分节线宽一致', pgIcon.svg && pgIcon.paths === 3
  && pgIcon.kdocsPath && pgIcon.sw === pgIcon.flSw, JSON.stringify(pgIcon));

// ---------- 2) 主菜单五项 ----------
const menu = await page.evaluate(() => ({
  exists: !!document.querySelector('.dd-panel[data-panel="pagesetup"]'),
  items: [...document.querySelectorAll('.dd-panel[data-panel="pagesetup"] .dd-item')].map(i => i.textContent.trim().replace(/\s+/g, '')),
}));
ok('主菜单存在且恰好五项', menu.exists && menu.items.length === 5, JSON.stringify(menu));
ok('菜单项为 分页/分节/页眉/页脚 + 当前纸张方向',
  JSON.stringify(menu.items.slice(0, 4)) === JSON.stringify(['分页', '分节', '页眉', '页脚'])
  && /^A\d·(纵向|横向)/.test(menu.items[4] || ''), JSON.stringify(menu.items));

// ---------- 3) 纸张方向入口显示当前设置；悬停右浮下级菜单，主菜单保留 ----------
const entry = await page.evaluate(() => {
  const e = document.querySelector('.dd-panel[data-panel="pagesetup"] .paper-entry');
  return { text: e ? e.textContent.replace(/\s+/g, '') : '', chip: !!e?.querySelector('.paper-current') };
});
ok('纸张方向显示当前纸张/方向', entry.chip && /A4·纵向/.test(entry.text), JSON.stringify(entry));

await page.locator('.dd-panel[data-panel="pagesetup"] .paper-entry').hover();
await page.waitForTimeout(260);
const hoverState = await page.evaluate(() => {
  const root = document.querySelector('.dd-panel[data-panel="pagesetup"]');
  const sub = document.querySelector('.dd-panel[data-panel="page"]');
  if (!root || !sub) return { root: !!root, sub: !!sub };
  const rr = root.getBoundingClientRect(), sr = sub.getBoundingClientRect();
  const gap = sr.left >= rr.right - 1 ? sr.left - rr.right : rr.left - sr.right;
  return { root: true, sub: true, noOverlap: gap >= -1, gap,
    rects: [[rr.left, rr.right], [sr.left, sr.right]],
    items: [...sub.querySelectorAll('.dd-item')].map(i => i.textContent.trim()) };
});
ok('悬停浮出下级菜单且主菜单保留', hoverState.root && hoverState.sub, JSON.stringify(hoverState));
ok('下级菜单紧贴主菜单边缘（间距 ≤ 4px）', hoverState.noOverlap && hoverState.gap <= 4, JSON.stringify(hoverState.rects));
ok('下级菜单含方向/纸张/范围', ['纵向', '横向', 'A4', '本节', '整篇文档'].every(t => hoverState.items?.includes(t)), JSON.stringify(hoverState.items));

await page.locator('.dd-panel[data-panel="pagesetup"] .dd-item').first().hover();
await page.waitForTimeout(260);
ok('移开鼠标后下级菜单消失', await page.evaluate(() => !document.querySelector('.dd-panel[data-panel="page"]')));

await clickItem('pagesetup', 'A4');
const paper = await page.evaluate(() => ({
  exists: !!document.querySelector('.dd-panel[data-panel="page"]'),
  items: [...document.querySelectorAll('.dd-panel[data-panel="page"] .dd-item')].map(i => i.textContent.trim()),
}));
ok('纸张方向进入方向/纸张/范围面板',
  paper.exists && ['纵向', '横向', 'A4', '本节', '整篇文档'].every(t => paper.items.includes(t)), JSON.stringify(paper));
await clickItem('page', '横向');
const landscape = await page.evaluate(() => window.__kwebEd.layout.pages[0].w > window.__kwebEd.layout.pages[0].h);
ok('纸张方向可选横向并生效', landscape, String(landscape));
await openMenu(); await clickItem('pagesetup', 'A4'); await clickItem('page', '纵向');

// ---------- 4) 分页 / 分节 ----------
const before = await page.evaluate(() => window.__kwebEd.layout.pages.length);
await pageCmd('分页');
await page.waitForTimeout(150);
const afterPageBreak = await page.evaluate(() => window.__kwebEd.layout.pages.length);
ok('菜单「分页」：页数 +1', afterPageBreak === before + 1, `${before} -> ${afterPageBreak}`);

const secBefore = await page.evaluate(() => window.__kwebEd.sectionOfCaret().total);
await pageCmd('分节');
await page.waitForTimeout(150);
const secAfter = await page.evaluate(() => window.__kwebEd.sectionOfCaret().total);
ok('菜单「分节」：节数 +1', secAfter === secBefore + 1, `${secBefore} -> ${secAfter}`);

// ---------- 5) 页眉 / 页脚 ----------
await pageCmd('页眉');
let hf = await page.evaluate(() => ({ inline: !!document.querySelector('.hf-inline-edit'), kind: window.__kwebEd._hfEdit && window.__kwebEd._hfEdit.kind }));
ok('菜单「页眉」进入就地编辑', hf.inline && hf.kind === 'header', JSON.stringify(hf));
// 页码设置仍可从浮动条进入（工具栏按钮虽已移除）
await page.locator('.hf-bar-pagenum').click();
await page.waitForTimeout(200);
const pn = await page.evaluate(() => !!document.querySelector('.dialog .pagenum-form') || [...document.querySelectorAll('.dialog')].some(d => getComputedStyle(d).display !== 'none' && d.innerText.includes('页码设置')));
ok('页码设置仍可从页眉浮动条进入', pn, String(pn));
await page.locator('.dialog button.btn-ghost').click();   // 取消，避免 Escape 误退编辑域
await page.waitForTimeout(150);
await page.evaluate(() => window.__kwebEd.endHFInline(false));
await page.waitForTimeout(150);

await pageCmd('页脚');
hf = await page.evaluate(() => ({ inline: !!document.querySelector('.hf-inline-edit'), kind: window.__kwebEd._hfEdit && window.__kwebEd._hfEdit.kind }));
ok('菜单「页脚」进入就地编辑', hf.inline && hf.kind === 'footer', JSON.stringify(hf));
await page.evaluate(() => window.__kwebEd.endHFInline(false));
await page.waitForTimeout(150);

ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));
console.log(`\nRESULT ${pass} pass / ${fail} fail`);
await browser.close();
process.exit(fail ? 1 : 0);
