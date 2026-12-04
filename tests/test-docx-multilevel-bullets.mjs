import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

// 回归：sample.docx 多级项目符号按 ilvl 分别解析（2026-11-30）
// 原逻辑只取 numbering.xml 第一级 lvlText（Wingdings 方块），导致四级列表
// 全部渲染为同一符号；kdocs 按级别分别显示 ▪ / ● / ●(图片符号) / ○。
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file]', fixture('sample.docx'));
await page.waitForFunction(() => !!window.__kwebEd && window.__kwebEd.layout.pages.length > 0, null, { timeout: 30000 });
await page.waitForTimeout(1800);

const data = await page.evaluate(() => {
  const out = { found: [], marks: [] };
  for (const pg of window.__kwebEd.layout.pages) {
    for (const it of pg.body || []) {
      if (it.kind !== 'line') continue;
      const t = (it.atoms || []).map(a => a.text).join('');
      if (/^(One|Two|Four|Five)$/.test(t) || /uses an image as the bullet|A Multi-level list with bullets/.test(t)) {
        out.found.push({ t: t.slice(0, 45), style: it.bullet?.style || null,
          number: it.bullet?.number || null, x: Math.round(it.bullet?.x ?? -1),
          textX: Math.round(it.x0), indF: it.para?.indFirstPx });
      }
    }
  }
  for (const e of window.__kwebEd.container.querySelectorAll('svg [data-bullet]')) {
    out.marks.push(e.getAttribute('data-bullet'));
  }
  return out;
});

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };

const get = (text, nth = 0, filter) => data.found.filter(x => (x.t === text || x.t.startsWith(text)) && (!filter || filter(x)))[nth];
// 多级列表文字起点依次 134/158/182/206；Bulleted List 为 163/179，编号列表为 150/187
const multi = x => [134, 158, 182, 206].includes(x.textX);
// 多级列表（numId=4）：0 级方块、1 级实心圆、2 级图片符号（kdocs 渲染为实心圆）、3 级空心圆
ok('0 级 One = 方块', get('One', 0, multi)?.style === 'square', JSON.stringify(get('One', 0, multi)));
ok('1 级 Two = 实心圆', get('Two', 0, multi)?.style === 'disc', JSON.stringify(get('Two', 0, multi)));
ok('2 级图片项目符号 = 实心圆', get('This bullet uses an image as the bullet')?.style === 'disc',
  JSON.stringify(get('This bullet uses an image as the bullet')));
ok('3 级 Four = 空心圆', get('Four')?.style === 'circle', JSON.stringify(get('Four')));
ok('0 级 Five（回到顶层）= 方块', get('Five', 0, multi)?.style === 'square', JSON.stringify(get('Five', 0, multi)));
const styles = new Set(data.found.filter(x => x.style).map(x => x.style));
ok('多级列表不再全部使用同一种符号', styles.size >= 3, JSON.stringify([...styles]));
// 关键：标题行段首与 0 级列表符号起点对齐（kdocs 行为）；此前残留 Normal 样式
// firstLine=28.8px 会让符号比标题右移约 29px。
const heading = data.found.find(x => x.t === 'A Multi-level list with bullets:');
const topBullet = get('One', 0, multi);
ok('标题段首与 0 级符号左边缘对齐', !!heading && !!topBullet && Math.abs(heading.textX - topBullet.x) <= 2,
  JSON.stringify({ headingX: heading?.textX, bulletX: topBullet?.x }));
ok('列表段落未残留 Normal 样式的首行缩进', data.found.filter(multi).every(x => x.indF === 0 || x.indF == null),
  JSON.stringify(data.found.filter(multi)));
ok('渲染层输出了对应的 SVG 符号', ['square', 'disc', 'circle'].every(s => data.marks.includes(s)), data.marks.join(','));
ok('编号列表（numId=7）仍为 lowerRoman 编号', get('One', 3)?.number === 'i.', JSON.stringify(get('One', 3)));
ok('无页面 JS 错误', errs.length === 0, errs.slice(0, 2).join(' | '));

console.log(`\nRESULT ${pass} pass / ${fail} fail`);
await browser.close();
process.exit(fail ? 1 : 0);
