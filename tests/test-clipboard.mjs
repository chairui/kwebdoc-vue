import { exe, BASE_URL, fixture } from './_env.mjs'
// 剪贴板：Ctrl+C/X/V（copy/cut/paste 事件接管）回归测试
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

await page.evaluate(() => {
  const ed = window.__kwebEd;
  let uid = 300;
  const para = (t, extra) => Object.assign({ uid: ++uid, type: 'p', runs: [{ t: 'text', text: t }], indent: 0, lineSpacing: 1.0 }, extra || {});
  ed.doc.body = [
    para('第一条 测试段落一。'),
    { uid: ++uid, type: 'p', indent: 2, runs: [
      { t: 'text', text: '（一）保证航空器' },
      { t: 'text', text: '在拟定的飞行航线', bold: true },
      { t: 'text', text: '上。' },
    ] },
    para('第三段：粘贴目标。'),
    para('第四段。'),
  ];
  ed.loadDoc(ed.doc);
});
await page.waitForTimeout(300);

// 合成剪贴板事件：copy/cut 由 handler 写入 dt；paste 需先 setData（模拟浏览器剪贴板内容）
await page.evaluate(() => {
  window.__clipEvent = (type, presetText) => {
    const ed = window.__kwebEd;
    const dt = new DataTransfer();
    if (presetText !== undefined) dt.setData('text/plain', presetText);
    ed.ime.dispatchEvent(new ClipboardEvent(type, { clipboardData: dt, bubbles: true, cancelable: true }));
    return dt;
  };
  window.__pasteClip = () => {
    const ed = window.__kwebEd;
    return window.__clipEvent('paste', ed._clip ? ed._clip.text : '');
  };
});

// 1) 选中 P2 前 9 字符「（一）保证航空器在」(off 0..9) → Ctrl+C
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 302, off: 0 }, { pid: 302, off: 9 });
});
await page.waitForTimeout(150);
let st = await page.evaluate(() => {
  const dt = window.__clipEvent('copy');
  return {
    text: dt.getData('text/plain'),
    clipText: window.__kwebEd._clip && window.__kwebEd._clip.text,
    nParas: window.__kwebEd.doc.body.length,
    selKept: !window.__kwebEd.sel.collapsed,
  };
});
check('Ctrl+C：剪贴板文本正确', st.text === '（一）保证航空器在' && st.clipText === '（一）保证航空器在', st);
check('Ctrl+C：段落未变、选区保留', st.nParas === 4 && st.selKept, st);

// 2) 光标移到 P3 末尾（off 9）→ Ctrl+V（内部富文本）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.caret = { pid: 303, off: 9 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
});
await page.waitForTimeout(150);
st = await page.evaluate(() => {
  window.__pasteClip();
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === 303);
  return { text: p.runs.map(r => r.text).join(''), off: ed.caret.off, nParas: ed.doc.body.length };
});
check('Ctrl+V：内部粘贴插入到光标处', st.text === '第三段：粘贴目标。（一）保证航空器在' && st.off === 18 && st.nParas === 4, st);

// 3) 选中 P2 [9,18)「拟定的飞行航线上。」→ Ctrl+X
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.setSel({ pid: 302, off: 9 }, { pid: 302, off: 18 });
});
await page.waitForTimeout(150);
st = await page.evaluate(() => {
  const dt = window.__clipEvent('cut');
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === 302);
  return {
    dtText: dt.getData('text/plain'),
    after: p.runs.map(r => r.text).join(''),
    boldKept: ed._clip && ed._clip.paras[0].runs[0] && ed._clip.paras[0].runs[0].bold === true,
    caret: ed.caret,
    collapsed: ed.sel.collapsed,
  };
});
check('Ctrl+X：剪贴板文本正确', st.dtText === '拟定的飞行航线上。', st);
check('Ctrl+X：选区已删除', st.after === '（一）保证航空器在' && st.caret.off === 9 && st.collapsed, st);
check('Ctrl+X：粗体样式保留', st.boldKept, st);

// 4) 光标 P4 末尾 → Ctrl+V 粗体（富文本粘贴）
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.caret = { pid: 304, off: 4 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
});
await page.waitForTimeout(150);
st = await page.evaluate(() => {
  window.__pasteClip();
  const ed = window.__kwebEd;
  const p = ed.doc.body.find(b => b.uid === 304);
  const boldRun = p.runs.find(r => r.text && r.text.includes('拟定'));
  return { text: p.runs.map(r => r.text).join(''), bold: boldRun ? boldRun.bold === true : false, off: ed.caret.off };
});
check('Ctrl+V：富文本样式保留', st.text === '第四段。拟定的飞行航线上。' && st.bold && st.off === 13, st);

// 5) 外部纯文本（带换行）粘贴 → 新建段落
await page.evaluate(() => {
  window.__extPaste = (t) => window.__clipEvent('paste', t);
});
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.caret = { pid: 304, off: 4 };
  ed.sel = ed.collapsedSel();
  ed.relayout();
  window.__extPaste('外部一行甲\n外部一行乙');
});
await page.waitForTimeout(200);
st = await page.evaluate(() => {
  const ed = window.__kwebEd;
  const last = ed.doc.body[ed.doc.body.length - 1];
  return {
    nParas: ed.doc.body.length,
    p4: ed.doc.body.find(b => b.uid === 304).runs.map(r => r.text).join(''),
    pLast: last.runs.map(r => r.text).join(''),
    caretPid: ed.caret.pid, lastUid: last.uid, caretOff: ed.caret.off,
  };
});
check('外部纯文本：换行 → 新段落', st.nParas === 5 && st.p4 === '第四段。外部一行甲' && st.pLast === '外部一行乙拟定的飞行航线上。', st);
check('外部纯文本：光标在末段末尾', st.caretPid === st.lastUid && st.caretOff === 5, st);

// 6) 撤销粘贴
await page.evaluate(() => window.__kwebEd.undo());
await page.waitForTimeout(200);
st = await page.evaluate(() => window.__kwebEd.doc.body.length);
check('Ctrl+Z 撤销粘贴', st === 4, st);

// 7) 无选区时 copy 无副作用
await page.evaluate(() => {
  const ed = window.__kwebEd;
  ed.caret = { pid: 304, off: 0 };
  ed.sel = ed.collapsedSel();
  window.__clipEvent('copy');
});
st = await page.evaluate(() => window.__kwebEd.doc.body.length);
check('无选区 Ctrl+C 无副作用', st === 4, st);

console.log(`\n${ok} 通过, ${bad.length} 失败`);
await browser.close();
process.exit(bad.length ? 1 : 0);
