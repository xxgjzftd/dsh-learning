import { describe, expect, it } from 'vitest'
import {
  answerPlainText,
  normalizePlainText,
  validateAnswerLinks,
} from '../../../src/shared'

const VALID_LINK = '[官网](https://example.com/docs)'

describe('normalizePlainText', () => {
  it('normalizes compatibility characters and collapses whitespace', () => {
    expect(normalizePlainText('　ＡＢＣ\t\n １２３　')).toBe('ABC 123')
  })

  it('trims surrounding whitespace and keeps a single inner space', () => {
    expect(normalizePlainText('  多个   空白\n字符  ')).toBe('多个 空白 字符')
  })
})

describe('answerPlainText', () => {
  it('merges block content in document order', () => {
    const markdown = '# 标题\n\n第一段。\n\n第二段。'

    expect(answerPlainText(markdown)).toBe('标题 第一段。 第二段。')
  })

  it('removes emphasis, strong and strikethrough markers', () => {
    expect(answerPlainText('**粗体** 与 *斜体* 与 ~~删除~~')).toBe(
      '粗体 与 斜体 与 删除',
    )
  })

  it('keeps link text and image alternative text but drops targets', () => {
    const markdown = '查看 [文档](https://example.com) 与 ![示意图](https://example.com/a.png)。'

    expect(answerPlainText(markdown)).toBe('查看 文档 与 示意图。')
  })

  it('keeps inline code and code block content', () => {
    const markdown = '使用 `npm test` 执行。\n\n```ts\nconst answer = 42\n```'

    expect(answerPlainText(markdown)).toBe('使用 npm test 执行。 const answer = 42')
  })

  it('extracts list items in order', () => {
    const markdown = '- 第一项\n- 第二项\n\n1. 有序项'

    expect(answerPlainText(markdown)).toBe('第一项 第二项 有序项')
  })

  it('extracts blockquote content', () => {
    expect(answerPlainText('> 引用内容\n> 第二行')).toBe('引用内容 第二行')
  })

  it('extracts table headers and cells', () => {
    const markdown = '| 列甲 | 列乙 |\n| --- | --- |\n| 单元甲 | 单元乙 |'

    expect(answerPlainText(markdown)).toBe('列甲 列乙 单元甲 单元乙')
  })

  it('extracts footnote content after the referencing paragraph', () => {
    const markdown = '正文[^1]\n\n[^1]: 脚注内容'

    expect(answerPlainText(markdown)).toBe('正文 脚注内容')
  })

  it('drops raw HTML blocks and tags', () => {
    const markdown = '<div>隐藏块</div>\n\n可见 <b>粗体</b> 内容'

    expect(answerPlainText(markdown)).toBe('可见 粗体 内容')
  })

  it('turns hard and soft line breaks into spaces', () => {
    expect(answerPlainText('第一行\\\n第二行\n第三行')).toBe(
      '第一行 第二行 第三行',
    )
  })

  it('drops link reference definitions', () => {
    const markdown = '阅读 [文档][ref]\n\n[ref]: https://example.com'

    expect(answerPlainText(markdown)).toBe('阅读 文档')
  })

  it('applies NFKC normalization and whitespace folding', () => {
    const markdown = 'ＡＢＣ　１２３\t\n 全角空格'

    expect(answerPlainText(markdown)).toBe('ABC 123 全角空格')
  })

  it('returns an empty string for empty or markup-only input', () => {
    expect(answerPlainText('')).toBe('')
    expect(answerPlainText('<div>仅标记</div>')).toBe('')
  })
})

describe('validateAnswerLinks', () => {
  it('accepts explicit http and https links', () => {
    const markdown = `${VALID_LINK} 与 [另一个](http://example.org/path?q=1)`

    expect(validateAnswerLinks(markdown)).toEqual({ ok: true, issues: [] })
  })

  it('accepts angle bracket autolinks', () => {
    expect(validateAnswerLinks('参考 <https://example.com/a>。')).toEqual({
      ok: true,
      issues: [],
    })
  })

  it.each([
    ['javascript', '[脚本](javascript:alert(1))'],
    ['ftp', '[文件](ftp://example.com/file.txt)'],
    ['file', '[本地](file:///C:/secret.txt)'],
    ['mailto', '[邮件](mailto:someone@example.com)'],
    ['data', '[数据](data:text/plain,abc)'],
    ['tel', '[电话](tel:+8613800000000)'],
    ['protocol relative', '[协议相对](//example.com/a)'],
    ['root relative', '[根相对](/local/path)'],
    ['document relative', '[相对](./document.md)'],
  ])('rejects a %s link target', (_label, markdown) => {
    const result = validateAnswerLinks(markdown)

    expect(result.ok).toBe(false)
    expect(result.issues).toEqual([
      expect.objectContaining({
        path: 'links[0]',
        message: expect.stringContaining('仅允许 http 或 https'),
      }),
    ])
  })

  it('rejects an empty link target', () => {
    const result = validateAnswerLinks('[空]()')

    expect(result.ok).toBe(false)
    expect(result.issues[0]?.message).toContain('链接目标为空')
  })

  it('rejects an unparseable http target', () => {
    const result = validateAnswerLinks('[坏](http://)')

    expect(result.ok).toBe(false)
    expect(result.issues[0]?.message).toContain('无法解析')
  })

  it('rejects a bare URL outside code', () => {
    const result = validateAnswerLinks('访问 https://example.com 即可。')

    expect(result.ok).toBe(false)
    expect(result.issues).toEqual([
      expect.objectContaining({
        path: 'links[0]',
        message: expect.stringContaining('裸 URL'),
      }),
    ])
  })

  it('rejects bare HTTP(S) URLs that GFM does not autolink', () => {
    for (const markdown of [
      '访问 https://a_b.com/x 即可。',
      '本机端点 http://[::1]:3000/ 可用。',
    ]) {
      const result = validateAnswerLinks(markdown)

      expect(result.ok).toBe(false)
      expect(result.issues.some((issue) => issue.message.includes('裸 URL'))).toBe(
        true,
      )
    }
  })

  it('rejects a bare www URL outside code', () => {
    const result = validateAnswerLinks('访问 www.example.com 即可。')

    expect(result.ok).toBe(false)
    expect(result.issues.some((issue) => issue.message.includes('裸 URL'))).toBe(
      true,
    )
  })

  it('rejects a bare email address', () => {
    const result = validateAnswerLinks('联系 someone@example.com。')

    expect(result.ok).toBe(false)
    expect(result.issues.length).toBeGreaterThan(0)
  })

  it('ignores URLs inside inline code', () => {
    expect(validateAnswerLinks('执行 `curl https://example.com` 即可。')).toEqual({
      ok: true,
      issues: [],
    })
  })

  it('ignores links and URLs inside fenced code blocks', () => {
    const markdown = '```text\nhttps://example.com\n[脚本](javascript:alert)\n```'

    expect(validateAnswerLinks(markdown)).toEqual({ ok: true, issues: [] })
  })

  it('ignores image targets because images only render alternative text', () => {
    const markdown =
      '![图](javascript:alert) 与 ![图](https://example.com/a.png) 与 ![图](/local.png)'

    expect(validateAnswerLinks(markdown)).toEqual({ ok: true, issues: [] })
  })

  it('validates reference-style link definitions', () => {
    expect(
      validateAnswerLinks('[文字][ref]\n\n[ref]: https://example.com'),
    ).toEqual({ ok: true, issues: [] })
  })

  it('leaves an undefined reference as plain text rather than a link', () => {
    const result = validateAnswerLinks('[文字][missing]')

    expect(result).toEqual({ ok: true, issues: [] })
  })

  it('rejects an invalid reference-style link definition target', () => {
    const result = validateAnswerLinks('[文字][ref]\n\n[ref]: ftp://example.com')

    expect(result.ok).toBe(false)
    expect(result.issues[0]?.path).toBe('definitions[0]')
    expect(result.issues[0]?.message).toContain('仅允许 http 或 https')
  })

  it('ignores raw HTML anchors', () => {
    expect(
      validateAnswerLinks('<a href="javascript:alert(1)">脚本</a>'),
    ).toEqual({ ok: true, issues: [] })
  })

  it('reports each invalid link with its index path', () => {
    const result = validateAnswerLinks(
      '[有效](https://example.com) [无效](ftp://example.com) [空]()',
    )

    expect(result.ok).toBe(false)
    expect(result.issues.map((issue) => issue.path)).toEqual([
      'links[1]',
      'links[2]',
    ])
  })
})
