// 测试辅助：给空白默认文档填入若干带文字的段落。
// 编辑器默认文档现在是「完全空白」（仅 1 个空段落），依赖段落内容的测试
// 需在开头调用本函数自包含地构造数据。
// 注意：直接改 doc.body + relayout，不调用 loadDoc（loadDoc 会重分配 uid，
// 导致测试持有的 uid 失效、跨段选区计数错误）。
export async function seedDoc(page, texts = ['第一段测试文字ABCDEFG', '第二段测试文字HIJKLMN']) {
  await page.evaluate((texts) => {
    const ed = window.__kwebEd
    const base = ed.doc.body[0] || { type: 'p', align: 'left', bullet: null, indent: 0, lineSpacing: 1, spaceBefore: 0, spaceAfter: 0 }
    let uid = 9001
    ed.doc.body = texts.map(t => ({
      ...base,
      uid: uid++,
      runs: [{ t: 'text', text: t, bold: false, italic: false, underline: false, strike: false, color: null, size: null, font: null, hl: null, vertAlign: null }],
    }))
    ed.relayout()
  }, texts)
  await page.waitForTimeout(150)
}
