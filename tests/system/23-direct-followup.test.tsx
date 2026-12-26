import { describe, expect, it } from 'vitest'
import { answer, dataOf, makeNode, makeTree } from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  clearSelection,
  clickTestId,
  openPage,
  screen,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

const ROOT = 'node-direct-root'
const ROOT_QUESTION = 'DIRECT_ROOT_Q：直接追问的根问题？'
const SUGGESTION = 'DIRECT_SUGGEST_Q：建议直接追问？'

function directData() {
  return dataOf({
    trees: [makeTree('tree-direct', ROOT)],
    nodes: [
      makeNode({
        id: ROOT,
        treeId: 'tree-direct',
        question: ROOT_QUESTION,
        answers: [
          answer('ans-direct-root', 'DIRECT_ROOT_ANS：直接概念可直接继续追问的回答。', {
            concepts: ['直接概念'],
            suggestedQuestions: [SUGGESTION],
          }),
        ],
      }),
    ],
  })
}

describe('直接追问与直接子节点的后续学习操作', () => {
  it('无选区建立 direct 草稿，生成并保存子节点后展示来源，且可生成摘要', async () => {
    const host = await createSystemHost({ initial: directData() })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-direct')

    clearSelection()
    expect(screen.queryByTestId('followup-editor')).toBeNull()
    await clickTestId('followup-button')

    // 不要求选区：直接追问没有引文、上下文或锚点引用块。
    expect(screen.getByTestId('followup-editor')).toBeTruthy()
    expect(screen.queryByTestId('followup-anchor-quote')).toBeNull()
    expect(screen.getByTestId('followup-direct-note').textContent).toContain(
      '未引用回答中的具体文本',
    )
    expect(screen.getByTestId('followup-editor').textContent).toContain('直接追问')
    expect(page.state().followUpDrafts[ROOT]?.anchor).toEqual({
      answerVersionId: 'ans-direct-root',
      origin: 'direct',
      quote: '',
    })
    expect(page.state().followUpDrafts[ROOT]?.question).toBe('')
    expect(host.generation.calls).toHaveLength(0)

    // 直接追问仍可使用父回答版本的建议追问，只填入问题而不自动提交。
    expect(
      within(screen.getByTestId('suggested-questions')).getAllByRole('button'),
    ).toHaveLength(1)
    await clickTestId('suggested-question-1')
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe(
      SUGGESTION,
    )
    expect(host.generation.calls).toHaveLength(0)
    // 刷新快照仍保留直接草稿，不因无引文被清理。
    await page.actions.load()
    expect(screen.getByTestId('followup-editor')).toBeTruthy()
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe(
      SUGGESTION,
    )
    expect(page.state().followUpDrafts[ROOT]?.anchor).toEqual({
      answerVersionId: 'ans-direct-root',
      origin: 'direct',
      quote: '',
    })

    host.generation.reply('answer-followup', {
      markdown: 'DIRECT_CHILD_ANS：直接子概念可直接继续学习。',
      concepts: ['直接子概念'],
      suggestedQuestions: ['直接子建议？'],
    })
    await clickTestId('followup-submit')
    await waitUntil(() => {
      expect(screen.getByTestId('node-current-question').textContent).toBe(SUGGESTION)
    })

    expect(screen.getByTestId('answer-markdown').textContent).toContain('DIRECT_CHILD_ANS')
    expect(screen.getByTestId('node-source')).toBeTruthy()
    expect(screen.queryByTestId('node-anchor-quote')).toBeNull()
    expect(screen.getByTestId('node-source-direct').textContent).toContain(
      '未引用回答中的具体文本',
    )
    expect(screen.getByTestId('node-source-parent-question').textContent).toBe(
      ROOT_QUESTION,
    )
    expect(screen.getByTestId('node-open-parent')).toBeTruthy()

    const followUpRequests = host.generation.callsFor('answer-followup')
    expect(followUpRequests).toHaveLength(1)
    const request = followUpRequests[0]?.request
    expect(request).toMatchObject({
      task: 'answer-followup',
      input: { parentNodeId: ROOT, question: SUGGESTION },
    })
    if (request?.task === 'answer-followup') {
      expect(request.input.anchor).toEqual({
        answerVersionId: 'ans-direct-root',
        origin: 'direct',
        quote: '',
      })
    }

    const child = page.state().snapshot?.data.nodes.find((node) => node.question === SUGGESTION)
    expect(child?.parentId).toBe(ROOT)
    expect(child?.anchor).toEqual({
      answerVersionId: 'ans-direct-root',
      origin: 'direct',
      quote: '',
    })
    expect(page.state().snapshot?.data.nodes).toHaveLength(2)

    // 直接子节点可标记已理解并生成、保存摘要回写到父节点。
    await clickTestId('understanding-option-understood')
    await waitUntil(() => {
      expect(
        page.state().snapshot?.data.nodes.find((node) => node.id === child?.id)
          ?.understanding,
      ).toBe('understood')
    })
    await waitUntil(() => {
      expect((screen.getByTestId('summary-button') as HTMLButtonElement).disabled).toBe(false)
    })
    host.generation.reply('summary-draft', { text: 'DIRECT_CHILD_SUMMARY' })
    await clickTestId('summary-button')
    await waitUntil(() => {
      expect(screen.getByTestId('summary-draft')).toBeTruthy()
    })
    expect((screen.getByTestId('summary-input') as HTMLTextAreaElement).value).toBe(
      'DIRECT_CHILD_SUMMARY',
    )
    await clickTestId('summary-save')
    await waitUntil(() => {
      expect(
        page
          .state()
          .snapshot?.data.nodes.find((node) => node.id === ROOT)
          ?.supplements.some((item) => item.text === 'DIRECT_CHILD_SUMMARY'),
      ).toBe(true)
    })
    expect(screen.getByTestId('feedback-message').textContent).toBe('摘要已保存到父节点。')

    await host.close()
  })
})
