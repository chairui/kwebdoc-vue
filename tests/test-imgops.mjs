import { exe, BASE_URL, fixture } from './_env.mjs'
// 图片编辑态端到端测试：点选 / 手柄缩放 / 旋转 / 大小 / 对齐 / 裁剪 / 删除 / Esc
// 1x1 PNG dataURL（红点）
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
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

// 插入一张 400x300 的图（用 1x1 PNG 拉伸）
await page.evaluate((src) => { window.__kwebEd.insertImage(src, 400, 300); }, PNG);
await page.waitForTimeout(300);

// 图片屏幕中心点
const center = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.doc.body.flatMap(b => b.runs || []).find(r => r.t === 'img');
  if (!run) return null;
  const rect = ed.imgRectOf(run);
  const el = ed.renderer.pageEls[rect.pageIdx];
  const vp = document.querySelector('.viewport');
  el.scrollIntoView({ block: 'center' });
  let pr;
  for (let k = 0; k < 10; k++) {
    pr = el.getBoundingClientRect();
    const y = pr.top + (rect.y + rect.h / 2) * ed.zoom;
    if (y > 160 && y < window.innerHeight - 120) break;
    vp.scrollTop += Math.round(y - window.innerHeight / 2);
  }
  pr = el.getBoundingClientRect();
  return { x: pr.left + (rect.x + rect.w / 2) * ed.zoom, y: pr.top + (rect.y + rect.h / 2) * ed.zoom, rect, zoom: ed.zoom, pr: { left: pr.left, top: pr.top } };
});
check('插入图片 400×300', center && center.rect.w === 400 && center.rect.h === 300, center && center.rect);

// 1) 点击图片 → 进入编辑态
await page.mouse.click(center.x, center.y);
await page.waitForTimeout(200);
let st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  return { sel: !!ed.imgSel, w: ed.imgSel && ed.imgSel.run.width, anchor: !!ed.imgAnchor() };
});
check('点击图片进入编辑态', st.sel && st.w === 400 && st.anchor, st);

// 选中框/手柄已画到 SVG
const handles = await page.evaluate(() => {
  let n = 0;
  for (const pg of window.__kwebEd.renderer.pageEls) {
    n += [...pg.querySelectorAll('svg g rect[stroke="#4285f4"][fill="#fff"]')].length;
  }
  return n;
});
check('选中框 8 手柄渲染', handles === 8, handles);

// 2) 拖 se 角手柄等比缩放（+100,+75 → 500×375）
const sePt = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const rect = ed.imgRectOf(ed.imgSel.run);
  const el = ed.renderer.pageEls[rect.pageIdx];
  const pr = el.getBoundingClientRect();
  return { x: pr.left + (rect.x + rect.w) * ed.zoom, y: pr.top + (rect.y + rect.h) * ed.zoom };
});
await page.mouse.move(sePt.x, sePt.y);
await page.mouse.down();
await page.mouse.move(sePt.x + 100 * center.zoom, sePt.y + 75 * center.zoom, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(250);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  return { w: ed.imgSel.run.width, h: ed.imgSel.run.height };
});
check('角手柄等比缩放 → 500×375', st.w === 500 && st.h === 375, st);

// 3) 边手柄：拖 e 手柄只改宽，保持比例（→ 550×413；+100 会触到版心宽度上限 554）
const ePt = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const rect = ed.imgRectOf(ed.imgSel.run);
  const el = ed.renderer.pageEls[rect.pageIdx];
  const pr = el.getBoundingClientRect();
  return { x: pr.left + (rect.x + rect.w) * ed.zoom, y: pr.top + (rect.y + rect.h / 2) * ed.zoom };
});
await page.mouse.move(ePt.x, ePt.y);
await page.mouse.down();
await page.mouse.move(ePt.x + 50 * center.zoom, ePt.y, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(250);
st = await page.evaluate(() => ({ w: window.__kwebEd.imgSel.run.width, h: window.__kwebEd.imgSel.run.height }));
check('边手柄改宽保持比例 → 550×413', st.w === 550 && st.h === 413, st);

// 4) 点击图片下方空白 → 取消选中
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const rect = ed.imgRectOf(ed.imgSel.run);
  const el = ed.renderer.pageEls[rect.pageIdx];
  const pr = el.getBoundingClientRect();
  window.__pt = { x: pr.left + (rect.x + rect.w / 2) * ed.zoom, y: pr.top + (rect.y + rect.h + 50) * ed.zoom };
});
await page.mouse.click((await page.evaluate(() => window.__pt)).x, (await page.evaluate(() => window.__pt)).y);
await page.waitForTimeout(200);
st = await page.evaluate(() => !!window.__kwebEd.imgSel);
check('点击图片外取消选中', st === false, st);

// 5) 重新选中 → 旋转 90°（550×413 → 宽高互换 413×550）
await page.mouse.click(center.x, center.y);
await page.waitForTimeout(150);
await page.evaluate(() => window.__kwebEd.imgRotate());
await page.waitForTimeout(200);
st = await page.evaluate(() => ({ w: window.__kwebEd.imgSel.run.width, h: window.__kwebEd.imgSel.run.height }));
check('旋转 90° → 413×550', st.w === 413 && st.h === 550, st);

// 6) 设置大小 200×150
await page.evaluate(() => window.__kwebEd.imgSetSize(200, 150));
await page.waitForTimeout(150);
st = await page.evaluate(() => ({ w: window.__kwebEd.imgSel.run.width, h: window.__kwebEd.imgSel.run.height }));
check('设置大小 200×150', st.w === 200 && st.h === 150, st);

// 7) 段落居中
await page.evaluate(() => window.__kwebEd.imgAlign('center'));
await page.waitForTimeout(150);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => (b.runs || []).some(r => r.t === 'img'));
  return p && p.align;
});
check('图片段落居中', st === 'center', st);

// 8) 裁剪：进入裁剪模式 → 拖 se 手柄到约 60% → 应用
await page.evaluate(() => window.__kwebEd.imgCropStart());
await page.waitForTimeout(150);
const cropState = await page.evaluate(() => {
  const ed = window.__kwebEd;
  return { crop: !!ed.imgCrop, dims: (() => { const r = ed.imgRectOf(ed.imgSel.run); const el = ed.renderer.pageEls[r.pageIdx]; const pr = el.getBoundingClientRect(); return { se: { x: pr.left + (r.x + r.w) * ed.zoom, y: pr.top + (r.y + r.h) * ed.zoom }, w: r.w, h: r.h, zoom: ed.zoom }; })() };
});
check('进入裁剪模式', cropState.crop, cropState);
await page.mouse.move(cropState.dims.se.x, cropState.dims.se.y);
await page.mouse.down();
await page.mouse.move(cropState.dims.se.x - cropState.dims.w * 0.4 * cropState.dims.zoom, cropState.dims.se.y - cropState.dims.h * 0.4 * cropState.dims.zoom, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(200);
const frac = await page.evaluate(() => window.__kwebEd.imgCrop);
check('裁剪框拖到 ~60%', frac && Math.abs(frac.x1 - 0.6) < 0.02 && Math.abs(frac.y1 - 0.6) < 0.02, frac);
const srcBefore = await page.evaluate(() => window.__kwebEd.imgSel.run.src.length);
await page.evaluate(() => window.__kwebEd.imgCropApply());
await page.waitForTimeout(400);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  return { crop: !!ed.imgCrop, srcLen: ed.imgSel.run.src.length, src: ed.imgSel.run.src.slice(0, 22) };
});
check('应用裁剪（canvas 重编码）', !st.crop && st.srcLen !== srcBefore && st.src.startsWith('data:image/png'), st);

// 9) Esc 取消选中
await page.evaluate(() => document.querySelector('.ime').focus());
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
st = await page.evaluate(() => !!window.__kwebEd.imgSel);
check('Esc 取消图片编辑态', st === false, st);

// 10) 删除图片（重新定位图片中心点击）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.doc.body.flatMap(b => b.runs || []).find(r => r.t === 'img');
  const rect = run && ed.imgRectOf(run);
  if (rect) {
    const el = ed.renderer.pageEls[rect.pageIdx];
    el.scrollIntoView({ block: 'center' });
    const pr = el.getBoundingClientRect();
    window.__c2 = { x: pr.left + (rect.x + rect.w / 2) * ed.zoom, y: pr.top + (rect.y + rect.h / 2) * ed.zoom };
  } else {
    window.__c2 = null;
  }
});
const c2 = await page.evaluate(() => window.__c2);
if (c2) await page.mouse.click(c2.x, c2.y);
await page.waitForTimeout(150);
await page.evaluate(() => window.__kwebEd.imgDelete());
await page.waitForTimeout(200);
st = await page.evaluate(() => {
  const run = window.__kwebEd.doc.body.flatMap(b => b.runs || []).find(r => r.t === 'img');
  return { gone: !run, sel: !!window.__kwebEd.imgSel };
});check('删除图片', st.gone && !st.sel, st);

console.log(`\n${ok} 通过, ${bad.length} 失败`);
await browser.close();
process.exit(bad.length ? 1 : 0);
