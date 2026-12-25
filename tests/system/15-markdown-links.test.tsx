import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { Markdown } from '../../src/client/markdown'
import { answer, dataOf, makeNode, makeTree } from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import { clickTestId, openPage, screen } from './support/harness'

installConsoleGuard()

const MARKDOWN = [
  '回答包含 [来源A](https://example.test/source-a) 与 [来源B](http://example.test/source-b)。',
  '',
  '![图说明](https://example.test/image.png)',
  '',
  '行内代码 `https://example.test/inline-code` 不作为链接。',
  '',
  '```text',
  'https://example.test/block-code',
  '```',
].join('\n')

describe('S-034/S-036 Client 渲染：只接受 HTTP(S) 引用链接并降级图片', () => {
  it('HTTP(S) 锚点带 target=_blank 与 noreferrer；非法协议仅文本；图片只显示替代文本', async () => {
    const host = await createSystemHost({
      initial: dataOf({
        trees: [makeTree('tree-1', 'node-r')],
        nodes: [
          makeNode({
            id: 'node-r',
            question: '引用链接测试',
            answers: [answer('ans-r', MARKDOWN)],
          }),
        ],
      }),
    })
    await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    const answerBox = screen.getByTestId('answer-markdown')

    const anchors = Array.from(answerBox.querySelectorAll('a'))
    expect(anchors.map((anchor) => anchor.getAttribute('href'))).toEqual([
      'https://example.test/source-a',
      'http://example.test/source-b',
    ])
    for (const anchor of anchors) {
      expect(anchor.getAttribute('target')).toBe('_blank')
      expect(anchor.getAttribute('rel')).toBe('noopener noreferrer')
      expect(anchor.getAttribute('href') ?? '').toMatch(/^https?:\/\//u)
    }
    expect(answerBox.textContent).toContain('来源A')
    expect(answerBox.textContent).toContain('来源B')

    // 图片只显示替代文本，不产生 img 或远程图片地址。
    expect(answerBox.querySelector('img')).toBeNull()
    expect(answerBox.querySelectorAll('a').length).toBe(2)
    const imageAlt = answerBox.querySelector('[role="img"]')
    expect(imageAlt?.getAttribute('aria-label')).toBe('图说明')
    expect(imageAlt?.textContent).toBe('图说明')
    expect(answerBox.querySelector('img')?.getAttribute('src') ?? '').toBe('')

    // 代码中的 URL 仍是代码文本，不成为锚点。
    const codes = Array.from(answerBox.querySelectorAll('code')).map((code) =>
      (code.textContent ?? '').trim(),
    )
    expect(codes).toContain('https://example.test/inline-code')
    expect(codes).toContain('https://example.test/block-code')
    expect(answerBox.querySelectorAll('a').length).toBe(2)

    // 没有任何远程图片请求。
    expect(host.requests.filter((item) => item.path.endsWith('/image.png'))).toHaveLength(0)
    await host.close()
  })

  it('Markdown 组件把 javascript/data 链接降级为纯文本，不放行可点击锚点', () => {
    const rendered = render(
      <Markdown markdown={'[脚本](javascript:alert(1)) 与 [数据](data:text/html,x) 只显示文字。'} />,
    )
    expect(rendered.container.querySelectorAll('a')).toHaveLength(0)
    expect(rendered.container.textContent).toContain('脚本')
    expect(rendered.container.textContent).toContain('数据')
    expect(rendered.container.textContent).toContain('只显示文字')
  })
})
