import { describe, expect, it } from 'vitest'
import { answer, dataOf, makeNode, makeTree, SHANGHAI } from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  clearSelection,
  click,
  clickTestId,
  openPage,
  screen,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

function uiData() {
  return dataOf({
    trees: [makeTree('tree-1', 'node-r')],
    nodes: [
      makeNode({
        id: 'node-r',
        question: 'R 根问题',
        answers: [answer('ans-r', 'R 回答正文。')],
      }),
      makeNode({
        id: 'node-a',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'R 回答正文' },
        question: 'A 问题',
        answers: [
          answer('ans-a-v1', 'A 第一版回答：V1_ONLY。'),
          answer('ans-a-v2', 'A 活动回答：V2_ONLY。', { kind: 'reexplanation' }),
        ],
        activeAnswerVersionId: 'ans-a-v2',
      }),
      makeNode({
        id: 'node-a1',
        parentId: 'node-a',
        anchor: { answerVersionId: 'ans-a-v2', origin: 'selection', quote: 'V2_ONLY' },
        question: 'A1 问题',
        answers: [answer('ans-a1', 'A1 回答正文。')],
      }),
      makeNode({
        id: 'node-b',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'R 回答正文' },
        question: 'B 问题',
        answers: [answer('ans-b', 'B 回答正文。')],
      }),
      makeNode({
        id: 'node-b1',
        parentId: 'node-b',
        anchor: { answerVersionId: 'ans-b', origin: 'selection', quote: 'B 回答正文' },
        question: 'B1 问题',
        answers: [answer('ans-b1', 'B1 回答正文。')],
      }),
    ],
  })
}

describe('补充回归：当前路径折叠与回答区局部状态', () => {
  it('当前路径上的分支显示禁用的保持展开控件，非当前分支仍可折叠与展开', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('tree-open-tree-1')

    const rootToggle = screen.getByTestId('tree-toggle-node-r') as HTMLButtonElement
    expect(rootToggle.disabled).toBe(true)
    expect(rootToggle.textContent).toContain('保持展开')
    expect(rootToggle.getAttribute('aria-expanded')).toBe('true')
    expect(rootToggle.getAttribute('title')).toContain('当前路径保持展开')
    expect(rootToggle.getAttribute('aria-label')).toContain('当前路径保持展开')
    expect((screen.getByTestId('tree-toggle-node-b') as HTMLButtonElement).disabled).toBe(false)

    await clickTestId('tree-toggle-node-b')
    expect(screen.queryByTestId('tree-node-item-node-b1')).toBeNull()
    expect((screen.getByTestId('tree-toggle-node-b') as HTMLButtonElement).getAttribute('aria-expanded')).toBe(
      'false',
    )
    await clickTestId('tree-toggle-node-b')
    expect(screen.getByTestId('tree-node-item-node-b1')).toBeTruthy()

    await clickTestId('tree-node-node-a1')
    expect(screen.getByTestId('node-current-question').textContent).toBe('A1 问题')
    expect((screen.getByTestId('tree-toggle-node-r') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('tree-toggle-node-a') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('tree-toggle-node-b') as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByTestId('tree-toggle-node-a1')).toBeNull()

    const collapsedBefore = Array.from(page.state().collapsedNodeIds)
    const disabledToggle = screen.getByTestId('tree-toggle-node-r')
    await click(disabledToggle, '禁用的当前路径折叠控件')
    expect(Array.from(page.state().collapsedNodeIds)).toEqual(collapsedBefore)
    expect(screen.getByTestId('tree-node-item-node-a1')).toBeTruthy()

    await host.close()
  })

  it('切换节点或回答版本时清除选择提示，活动回答标题与历史回答标题一致', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('tree-open-tree-1')
    await clickTestId('tree-node-node-a')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('回答版本 2 / 2')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('活动回答')
    const answerSection = screen.getByTestId('answer-section')
    expect(within(answerSection).getByRole('heading', { name: '活动回答' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: '当前回答' })).toBeNull()

    clearSelection()
    await clickTestId('followup-button')
    await waitUntil(() => {
      expect(screen.getByTestId('selection-hint').textContent).toContain('请先在回答中选中非空文本')
    })

    const history = screen.getByTestId('history-answers') as HTMLDetailsElement
    history.open = true
    await clickTestId('history-open-ans-a-v1')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('回答版本 1 / 2')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('只读历史版本')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('V1_ONLY')
    expect(screen.queryByTestId('answer-toolbar')).toBeNull()
    expect(screen.queryByTestId('selection-hint')).toBeNull()
    expect(within(answerSection).getByRole('heading', { name: '历史回答（只读）' })).toBeTruthy()

    await clickTestId('answer-return-active')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('活动回答')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('V2_ONLY')
    expect(screen.getByTestId('answer-toolbar')).toBeTruthy()
    expect(screen.queryByTestId('selection-hint')).toBeNull()

    clearSelection()
    await clickTestId('followup-button')
    expect(screen.getByTestId('selection-hint')).toBeTruthy()
    await clickTestId('tree-node-node-r')
    expect(screen.getByTestId('node-current-question').textContent).toBe('R 根问题')
    expect(screen.getByTestId('answer-toolbar')).toBeTruthy()
    expect(screen.queryByTestId('selection-hint')).toBeNull()

    await host.close()
  })
})

describe('补充回归：精简版式与默认收起的辅助区', () => {
  it('总览不再展示长说明，追问树与管理区默认收起且保留全部控件与节点', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    expect(screen.queryByTestId('overview-guide')).toBeNull()
    expect(screen.getByTestId('overview-view').textContent).not.toContain('学习路径')

    await clickTestId('tree-open-tree-1')
    expect(screen.queryByRole('complementary', { name: '追问树导航' })).toBeNull()
    expect(screen.queryByTestId('node-path')).toBeNull()
    expect(screen.queryByTestId('node-root-question-block')).toBeNull()
    expect(screen.getByTestId('node-root-question').textContent).toBe('R 根问题')
    expect(screen.getByTestId('node-understanding').textContent).not.toContain('当前：')

    const fullTree = screen.getByTestId('full-tree') as HTMLDetailsElement
    expect(fullTree.tagName).toBe('DETAILS')
    expect(fullTree.open).toBe(false)
    expect(within(fullTree).getByTestId('tree-node-item-node-r')).toBeTruthy()
    expect(within(fullTree).getByTestId('tree-node-item-node-a1')).toBeTruthy()
    expect(within(fullTree).getByTestId('tree-node-item-node-b1')).toBeTruthy()
    expect(within(fullTree).getByTestId('tree-toggle-node-b')).toBeTruthy()

    const topicDetails = screen.getByTestId('nav-topic-details') as HTMLDetailsElement
    const dataDetails = screen.getByTestId('nav-data-details') as HTMLDetailsElement
    expect(topicDetails.tagName).toBe('DETAILS')
    expect(dataDetails.tagName).toBe('DETAILS')
    expect(topicDetails.open).toBe(false)
    expect(dataDetails.open).toBe(false)
    expect(screen.getByTestId('topic-name-input')).toBeTruthy()
    expect(screen.getByTestId('nav-blind-start')).toBeTruthy()
    expect(screen.getByTestId('export-button')).toBeTruthy()
    expect(screen.getByTestId('import-input')).toBeTruthy()

    await clickTestId('tree-node-node-a1')
    expect(screen.getByTestId('node-current-question').textContent).toBe('A1 问题')
    const path = screen.getByTestId('node-path')
    expect(within(path).getAllByRole('listitem')).toHaveLength(3)
    expect(path.querySelector('[aria-current="page"]')?.textContent).toContain('A1 问题')
    expect(screen.getByTestId('node-root-question').textContent).toBe('R 根问题')

    await host.close()
  })
})
