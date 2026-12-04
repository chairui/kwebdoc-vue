import { exe, BASE_URL, fixture } from './_env.mjs'
import { chromium } from 'playwright-core'

// 回归：sample.docx 的 Continued Lists 编号左边缘与中断段落对齐（2026-11-30）
// numbering.xml numId=7: left=1152tw(76.8px), hanging=360tw(24px)。
// Word/kdocs 的基准：中断段落 left=720tw(48px)，编号标记右缘=left−hanging=52.8px，
// 编号正文起点=left=76.8px。旧逻辑把 hanging 扣在正文上再加 markerGap 补回，
// 导致编号正文右移、标记左缘落在了本该是右缘的位置。
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE_URL, { waitUntil: 'networkidle' });
await page.setInputFiles('input[type=file]', fixture('sample.docx'));
await page.waitForFunction(() => !!window.__kwebEd && window.__kwebEd.layout.pages.length > 0, null, { timeout: 30000 });
await page.waitForTimeout(1800);

const data = await page.evaluate(() => {
  const out = { lines: [], marks: [] };
  for (const pg of window.__kwebEd.layout.pages) {
    for (const it of pg.body || []) {
      if (it.kind !== 'line') continue;
      const t = (it.atoms || []).map(a => a.text).join('');
      if (/^An interruption|^relevant public|^We now resume|^Four$/.test(t)) {
        out.lines.push({ t: t.slice(0, 32), x0: Math.round(it.x0 * 10) / 10,
          num: it.bullet?.number || null, numX: Math.round((it.bullet?.x ?? -1) * 10) / 10 });
      }
    }
  }
  for (const e of window.__kwebEd.container.querySelectorAll('svg [data-number]')) {
    if (!/^[iv]+\.$/.test(e.textContent || '')) continue;
    const b = e.getBBox();
    out.marks.push({ t: e.textContent, x: Math.round(b.x * 10) / 10,
      right: Math.round((b.x + b.width) * 10) / 10 });
  }
  return out;
});

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } };
const line = t => data.lines.find(x => x.t.startsWith(t));
const roman = data.lines.filter(x => x.num && /^[iv]+\.$/.test(x.num));
const numberedFour = data.lines.find(x => x.t.startsWith('Four') && x.num);

ok('中断段落左边缘 = 页边距 + 48px', Math.abs((line('An interruption')?.x0 ?? 0) - 144) < 1, JSON.stringify(line('An interruption')));
ok('中断段落换行第二行同左边缘', Math.abs((line('relevant public')?.x0 ?? 0) - 144) < 1, JSON.stringify(line('relevant public')));
ok('编号正文起点 = 页边距 + 76.8px', roman.length >= 2 && roman.every(x => Math.abs(x.x0 - 172.8) < 1), JSON.stringify(roman));
ok('i./ii. 正文起点统一（不再随标记长度右移）',
  Math.abs((line('We now resume')?.x0 ?? 0) - (numberedFour?.x0 ?? 999)) < 1, JSON.stringify([line('We now resume'), numberedFour]));
ok('渲染出的 i./ii. 编号右端齐平', data.marks.length >= 4 && data.marks.every(m => Math.abs(m.right - 148.8) < 0.5), JSON.stringify(data.marks));
ok('编号右端贴近中断段落左边缘（差值 = hanging−48 = 4.8px）',
  data.marks.length > 0 && Math.abs(data.marks[0].right - (line('An interruption')?.x0 ?? 0) - 4.8) < 1,
  JSON.stringify({ markRight: data.marks[0]?.right, paraLeft: line('An interruption')?.x0 }));
ok('无页面 JS 错误', errs.length === 0, JSON.stringify(errs));

await browser.close();
console.log(`\nRESULT ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
