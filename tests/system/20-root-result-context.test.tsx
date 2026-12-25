import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  makeNode,
  makeQuestion,
  makeTree,
  SHANGHAI,
  TODAY,
} from './support/data'
import { createSystemHost, type GenerationGate } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  click,
  clickTestId,
  openPage,
  screen,
  typeInto,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

function contextData() {
  return dataOf({
    trees: [makeTree('tree-1', 'node-r'), makeTree('tree-2', 'node-other')],
    nodes: [
      makeNode({
        id: 'node-r',
        treeId: 'tree-1',
        question: '根问题 R',
        answers: [answer('ans-r', 'ROOT_EXIST_ANS：已有根回答。')],
      }),
      makeNode({
        id: 'node-c',
        treeId: 'tree-1',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'ROOT_EXIST_ANS' },
        question: '子问题 C',
        answers: [answer('ans-c', 'CHILD_EXIST_ANS：已有子回答。')],
        createdAt: '2026-01-02T00:00:00.000Z',
      }),
      makeNode({
        id: 'node-other',
        treeId: 'tree-2',
        question: '其他节点 O',
        answers: [answer('ans-o', 'OTHER_EXIST_ANS：其他回答。')],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-1',
        sourceNodeId: 'node-r',
        sourceAnswerVersionId: 'ans-r',
        question: 'Q1 题面：上下文',
        referenceAnswer: 'REF_Q1',
        explanation: 'EXP_Q1',
        dueOn: TODAY,
      }),
      makeQuestion({
        id: 'q-2',
        sourceNodeId: 'node-r',
        sourceAnswerVersionId: 'ans-r',
        question: 'Q2 题面：上下文',
        referenceAnswer: 'REF_Q2',
        explanation: 'EXP_Q2',
        dueOn: '2026-01-11',
      }),
      makeQuestion({
        id: 'q-3',
        sourceNodeId: 'node-r',
        sourceAnswerVersionId: 'ans-r',
        question: 'Q3 题面：上下文',
        referenceAnswer: 'REF_Q3',
        explanation: 'EXP_Q3',
        dueOn: '2026-01-12',
      }),
    ],
  })
}

async function startHeldRootGeneration(
  page: Awaited<ReturnType<typeof openPage>>,
  question: string,
): Promise<GenerationGate> {
  const gate = page.host.generation.hold('answer-initial')
  await typeInto(screen.getByTestId('root-question-input'), question)
  await clickTestId('root-question-submit')
  await gate.waitForCall()
  return gate
}

async function completeRootGeneration(gate: GenerationGate, markdown: string): Promise<void> {
  await actAndWait(async () => {
    gate.complete({ markdown, concepts: [], suggestedQuestions: [] })
  })
}

async function openCompletedRootResult(question: string, markdown: string): Promise<void> {
  await click(
    within(screen.getByTestId('completed-result-banner')).getByRole('button', { name: '查看结果' }),
    '查看结果',
  )
  expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
  expect(screen.getByTestId('node-current-question').textContent).toBe(question)
  expect(screen.getByTestId('answer-markdown').textContent).toContain(markdown)
  expect(screen.queryByTestId('completed-result-banner')).toBeNull()
}

describe('补充回归：根问题生成完成不抢占当前上下文', () => {
  it('生成期间切换到其他节点时保持当前节点，仅保留完成结果入口', async () => {
    const host = await createSystemHost({ initial: contextData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    const gate = await startHeldRootGeneration(page, 'CTX_NODE_Q')

    await clickTestId('tree-open-tree-1')
    await clickTestId('tree-node-node-c')
    expect(screen.getByTestId('node-current-question').textContent).toBe('子问题 C')
    await completeRootGeneration(gate, 'CTX_NODE_ANS：新根回答。')
    await waitUntil(() => {
      expect(screen.getByTestId('completed-result-banner')).toBeTruthy()
    })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe('子问题 C')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('CHILD_EXIST_ANS')
    expect(document.body.textContent ?? '').not.toContain('CTX_NODE_ANS')
    expect(screen.getByTestId('completed-result-banner').textContent).toContain('回答已生成并保存')
    expect(page.state().completedResult?.nodeId).toBeTruthy()
    expect(host.snapshot(SHANGHAI).data.nodes.some((node) => node.question === 'CTX_NODE_Q')).toBe(
      true,
    )
    expect((screen.getByTestId('root-question-input') as HTMLTextAreaElement).value).toBe('')

    await openCompletedRootResult('CTX_NODE_Q', 'CTX_NODE_ANS')
    expect(page.state().completedResult).toBeNull()
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)

    await host.close()
  })

  it('生成期间进入到期复习会话时保持会话与反馈，不打开新根节点', async () => {
    const host = await createSystemHost({ initial: contextData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    const gate = await startHeldRootGeneration(page, 'CTX_REVIEW_Q')

    await clickTestId('nav-due')
    await clickTestId('due-open-q-1')
    await typeInto(screen.getByTestId('review-answer-input'), 'CTX_REVIEW_MY_ANSWER')
    await clickTestId('review-submit-answer')
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('true')
    await completeRootGeneration(gate, 'CTX_REVIEW_ANS：新根回答。')
    await waitUntil(() => {
      expect(screen.getByTestId('completed-result-banner')).toBeTruthy()
    })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('review-session')
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('true')
    expect(screen.getByTestId('review-reference-answer').textContent).toContain('REF_Q1')
    expect(screen.getByTestId('review-own-answer').textContent).toBe('CTX_REVIEW_MY_ANSWER')
    expect(screen.queryByTestId('node-current-question')).toBeNull()
    expect(document.body.textContent ?? '').not.toContain('CTX_REVIEW_ANS')
    expect(screen.getByTestId('completed-result-banner').textContent).toContain('回答已生成并保存')
    await waitUntil(() => {
      expect(
        host.snapshot(SHANGHAI).data.nodes.some((node) => node.question === 'CTX_REVIEW_Q'),
      ).toBe(true)
    })
    expect(page.state().reviewSession?.questionId).toBe('q-1')

    await openCompletedRootResult('CTX_REVIEW_Q', 'CTX_REVIEW_ANS')
    expect(page.state().reviewSession).toBeNull()
    expect(host.snapshot(SHANGHAI).data.reviewRecords).toHaveLength(0)
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)

    await host.close()
  })

  it('生成期间进入盲测会话时保持当前题目与进度，完成后提供结果入口', async () => {
    const host = await createSystemHost({ initial: contextData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    const gate = await startHeldRootGeneration(page, 'CTX_BLIND_Q')

    await clickTestId('nav-blind-start')
    for (const index of [1, 2, 3]) {
      await click(screen.getByTestId(`blind-checkbox-q-${index}`), `第 ${index} 题复选框`)
    }
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/3')
    await completeRootGeneration(gate, 'CTX_BLIND_ANS：新根回答。')
    await waitUntil(() => {
      expect(screen.getByTestId('completed-result-banner')).toBeTruthy()
    })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('blind-session')
    expect(screen.getByTestId('blind-session-view').getAttribute('data-completed')).toBe('false')
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/3')
    expect(screen.getByTestId('blind-question').textContent).toBe('Q1 题面：上下文')
    const body = document.body.textContent ?? ''
    expect(body).not.toContain('CTX_BLIND_ANS')
    for (const marker of ['REF_Q1', 'REF_Q2', 'REF_Q3', 'EXP_Q1', 'EXP_Q2', 'EXP_Q3']) {
      expect(body).not.toContain(marker)
    }
    expect(screen.getByTestId('completed-result-banner').textContent).toContain('回答已生成并保存')
    expect(page.state().blindSession).not.toBeNull()
    await waitUntil(() => {
      expect(
        host.snapshot(SHANGHAI).data.nodes.some((node) => node.question === 'CTX_BLIND_Q'),
      ).toBe(true)
    })

    await openCompletedRootResult('CTX_BLIND_Q', 'CTX_BLIND_ANS')
    expect(page.state().blindSession).toBeNull()
    expect(page.state().blindSelection).toEqual([])
    expect(host.snapshot(SHANGHAI).data.blindTests).toHaveLength(0)
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)

    await host.close()
  })

  it('生成期间停留在盲测选题时保持选题，完成后仍可进入盲测会话', async () => {
    const host = await createSystemHost({ initial: contextData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    const gate = await startHeldRootGeneration(page, 'CTX_SELECT_Q')

    await clickTestId('nav-blind-start')
    await completeRootGeneration(gate, 'CTX_SELECT_ANS：新根回答。')
    await waitUntil(() => {
      expect(screen.getByTestId('completed-result-banner')).toBeTruthy()
    })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('blind-select')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(document.body.textContent ?? '').not.toContain('CTX_SELECT_ANS')
    expect(screen.getByTestId('blind-select-list').querySelectorAll('input[type="checkbox"]')).toHaveLength(
      3,
    )
    for (const index of [1, 2, 3]) {
      await click(screen.getByTestId(`blind-checkbox-q-${index}`), `第 ${index} 题复选框`)
    }
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('3')
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/3')
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)

    await host.close()
  })

  it('从节点发起根问题后切换到其他节点时保留当前节点，不自动打开结果', async () => {
    const host = await createSystemHost({ initial: contextData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-current-question').textContent).toBe('根问题 R')
    const gate = await startHeldRootGeneration(page, 'CTX_FROM_NODE_Q')

    await clickTestId('tree-node-node-c')
    expect(screen.getByTestId('node-current-question').textContent).toBe('子问题 C')
    await completeRootGeneration(gate, 'CTX_FROM_NODE_ANS：新根回答。')
    await waitUntil(() => {
      expect(screen.getByTestId('completed-result-banner')).toBeTruthy()
    })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe('子问题 C')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('CHILD_EXIST_ANS')
    expect(document.body.textContent ?? '').not.toContain('CTX_FROM_NODE_ANS')
    expect(screen.getByTestId('completed-result-banner').textContent).toContain('回答已生成并保存')

    await openCompletedRootResult('CTX_FROM_NODE_Q', 'CTX_FROM_NODE_ANS')
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)

    await host.close()
  })

  it('停留在发起根问题的原节点时仍自动打开新根节点', async () => {
    const host = await createSystemHost({ initial: contextData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('tree-open-tree-1')
    const gate = await startHeldRootGeneration(page, 'CTX_SAME_NODE_Q')

    await completeRootGeneration(gate, 'CTX_SAME_NODE_ANS：同节点完成的回答。')
    await waitUntil(() => {
      expect(screen.getByTestId('node-current-question').textContent).toBe('CTX_SAME_NODE_Q')
    })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('CTX_SAME_NODE_ANS')
    expect(screen.queryByTestId('completed-result-banner')).toBeNull()
    expect(page.state().completedResult).toBeNull()
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)

    await host.close()
  })
})
