import { exe, BASE_URL, fixture } from './_env.mjs'
// 更换图片：选区/图片框跟随新图宽高比 回归测试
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

// 插入 400×300 图片并选中
const PNG1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
await page.evaluate((src) => { window.__kwebEd.insertImage(src, 400, 300); }, PNG1);
await page.waitForTimeout(300);
await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.doc.body.flatMap(b => b.runs || []).find(r => r.t === 'img');
  const found = ed.doc.body.find(b => (b.runs || []).includes(run));
  ed.imgSel = { pid: found.uid, off: 0, run };
});
let st = await page.evaluate(() => {
  const run = window.__kwebEd.imgSel.run;
  return { w: run.width, h: run.height };
});
check('初始图片 400×300', st.w === 400 && st.h === 300, st);

// 更换为 800×200（宽:高 = 4:1）的新图 → 保持宽 400，高重算为 100
const PNG2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8ZgcAAAAFklEQVR42mNk+M/wn4EIwESMolmFVAQAjwgJ0KMD1yEAAAAASUVORK5CYII=';
await page.evaluate((src) => { window.__kwebEd.imgReplaceSrc(src, 800, 200); }, PNG2);
await page.waitForTimeout(300);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const run = ed.imgSel.run;
  const rect = ed.imgRectOf(run);
  return { w: run.width, h: run.height, rectW: rect && rect.w, rectH: rect && rect.h, srcChanged: run.src.startsWith('data:image/png') && run.src.length > 100 };
});
check('更换后宽保持 400', st.w === 400, st);
check('高度按新图比例重算 → 100', st.h === 100, st);
check('选区矩形与图片框一致', st.rectW === st.w && st.rectH === st.h, st);
check('src 已替换', st.srcChanged, st);

console.log(`\n${ok} 通过, ${bad.length} 失败`);
await browser.close();
process.exit(bad.length ? 1 : 0);
