import { describe, expect, it } from 'vitest'
import { LearningDomainError } from '../../src/shared'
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

function focusData() {
  return dataOf({
    trees: [makeTree('tree-1', 'node-r'), makeTree('tree-2', 'node-src')],
    nodes: [
      makeNode({
        id: 'node-r',
        treeId: 'tree-1',
        question: 'FOCUS_R 根问题',
        answers: [answer('ans-r', 'FOCUS_R_ANS：根回答。')],
      }),
      makeNode({
        id: 'node-src',
        treeId: 'tree-2',
        question: 'FOCUS_SRC 来源问题',
        answers: [answer('ans-src', 'FOCUS_SRC_ANS：来源回答正文。')],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-1',
        sourceNodeId: 'node-src',
        sourceAnswerVersionId: 'ans-src',
        question: 'Q1 题面：聚焦生成',
        referenceAnswer: 'REF_Q1',
        explanation: 'EXP_Q1',
        dueOn: TODAY,
      }),
      makeQuestion({
        id: 'q-2',
        sourceNodeId: 'node-src',
        sourceAnswerVersionId: 'ans-src',
        question: 'Q2 题面：聚焦生成',
        referenceAnswer: 'REF_Q2',
        explanation: 'EXP_Q2',
        dueOn: '2026-01-11',
      }),
      makeQuestion({
        id: 'q-3',
        sourceNodeId: 'node-src',
        sourceAnswerVersionId: 'ans-src',
        question: 'Q3 题面：聚焦生成',
        referenceAnswer: 'REF_Q3',
        explanation: 'EXP_Q3',
        dueOn: '2026-01-12',
      }),
    ],
  })
}

function expectReviewAnswersAbsent(): void {
  const body = document.body.textContent ?? ''
  for (const marker of ['REF_Q1', 'EXP_Q1']) {
    expect(body).not.toContain(marker)
  }
}

function expectBlindAnswersAbsent(): void {
  const body = document.body.textContent ?? ''
  for (const marker of ['REF_Q1', 'REF_Q2', 'REF_Q3', 'EXP_Q1', 'EXP_Q2', 'EXP_Q3']) {
    expect(body).not.toContain(marker)
  }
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

describe('补充回归：专注视图中的生成状态、取消与失败重试', () => {
  it('到期复习会话显示生成中与取消，取消后可继续选择评分并保存', async () => {
    const host = await createSystemHost({ initial: focusData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await startHeldRootGeneration(page, 'FOCUS_ROOT_Q')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')

    await clickTestId('nav-due')
    expect(screen.getByTestId('review-center-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '复习' })).toBeTruthy()
    expect(screen.getByTestId('review-tab-due').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('review-tab-all').getAttribute('aria-selected')).toBe('false')
    await clickTestId('due-open-q-1')
    expect(screen.queryByTestId('learning-nav')).toBeNull()
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('false')
    const banner = screen.getByTestId('generation-banner')
    expect(banner.dataset.phase).toBe('running')
    expect(banner.dataset.task).toBe('answer-initial')
    expect(within(banner).getByRole('button', { name: '取消' })).toBeTruthy()
    expectReviewAnswersAbsent()

    await typeInto(screen.getByTestId('review-answer-input'), 'FOCUS_MY_ANSWER')
    await clickTestId('review-submit-answer')
    expect(screen.getByTestId('review-reference-answer').textContent).toContain('REF_Q1')
    expect(screen.getByTestId('review-rating-note').textContent).toContain('生成任务')
    expect((screen.getByTestId('review-rating-partially_mastered') as HTMLInputElement).disabled).toBe(
      true,
    )
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')

    await click(
      within(screen.getByTestId('generation-banner')).getByRole('button', { name: '取消' }),
      '取消生成',
    )
    await waitUntil(() => {
      expect(screen.queryByTestId('generation-banner')).toBeNull()
      expect(host.generation.callsFor('answer-initial')[0]?.aborted).toBe(true)
    })
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('true')
    expect(screen.queryByTestId('review-rating-note')).toBeNull()

    await clickTestId('review-rating-partially_mastered')
    await clickTestId('review-submit-rating')
    await waitUntil(() => {
      expect(screen.getByTestId('review-center-view')).toBeTruthy()
    })
    expect(screen.getByTestId('feedback-message').textContent).toBe('评分已保存，复习计划已更新。')
    expect(host.snapshot(SHANGHAI).data.reviewRecords).toHaveLength(1)
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)
    expect(host.generation.callsFor('answer-initial')[0]?.aborted).toBe(true)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(1)

    await host.close()
  })

  it('盲测中间自评不被生成写锁拦截，末题保存受阻时可取消生成再完成并保存', async () => {
    const host = await createSystemHost({ initial: focusData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await startHeldRootGeneration(page, 'BLIND_FOCUS_Q')

    await clickTestId('nav-blind-start')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: '选择盲测复习问题' })).toBeTruthy()
    expect(screen.getByTestId('blind-select-records')).toBeTruthy()
    expect(screen.queryByTestId('learning-nav')).toBeNull()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    expect(within(screen.getByTestId('generation-banner')).getByRole('button', { name: '取消' })).toBeTruthy()
    expectBlindAnswersAbsent()

    for (const i of [1, 2, 3]) {
      await click(screen.getByTestId(`blind-checkbox-q-${i}`), `第 ${i} 题复选框`)
    }
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-session-view')).toBeTruthy()
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/3')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    expectBlindAnswersAbsent()

    // 前两题只改本地会话状态，生成仍挂起也继续推进。
    await clickTestId('blind-correct')
    expect(screen.getByTestId('blind-progress').textContent).toContain('2/3')
    await clickTestId('blind-incorrect')
    expect(screen.getByTestId('blind-progress').textContent).toContain('3/3')
    expect(page.state().write).toBeNull()
    expect(page.state().queuedWriteCount).toBe(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    // 末题需要保存，写锁校验给出提示。会话未完成，可取消生成后再提交。
    await clickTestId('blind-correct')
    await waitUntil(() => {
      expect(screen.getByTestId('feedback-banner').textContent).toContain('生成进行中')
    })
    expect(screen.getByTestId('blind-session-view').getAttribute('data-completed')).toBe('false')
    expect(screen.getByTestId('blind-progress').textContent).toContain('3/3')
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    await click(
      within(screen.getByTestId('generation-banner')).getByRole('button', { name: '取消' }),
      '取消生成',
    )
    await waitUntil(() => {
      expect(screen.queryByTestId('generation-banner')).toBeNull()
      expect(host.generation.callsFor('answer-initial')[0]?.aborted).toBe(true)
    })

    await clickTestId('blind-correct')
    await waitUntil(() => {
      expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    })
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('2')
    const blindTests = host.snapshot(SHANGHAI).data.blindTests
    expect(blindTests).toHaveLength(1)
    expect(blindTests[0]?.items).toEqual([
      { questionId: 'q-1', correct: true },
      { questionId: 'q-2', correct: false },
      { questionId: 'q-3', correct: true },
    ])
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)
    expect(host.generation.callsFor('answer-initial')[0]?.aborted).toBe(true)

    await host.close()
  })

  it('专注视图显示生成失败与重试，重试完成后保留会话并给出结果入口', async () => {
    const host = await createSystemHost({ initial: focusData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    const gate = await startHeldRootGeneration(page, 'RETRY_FOCUS_Q')

    await clickTestId('nav-due')
    expect(screen.getByTestId('review-center-view')).toBeTruthy()
    expect(screen.getByTestId('review-tab-due').getAttribute('aria-selected')).toBe('true')
    await clickTestId('due-open-q-1')
    await actAndWait(async () => {
      gate.fail(new LearningDomainError('AGENT_FAILED', '模拟回答生成失败。'))
    })
    await waitUntil(() => {
      expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    })
    const banner = screen.getByTestId('generation-banner')
    expect(banner.dataset.task).toBe('answer-initial')
    expect(banner.textContent).toContain('模拟回答生成失败')
    expect(within(banner).getByRole('button', { name: '重试' })).toBeTruthy()
    expect(within(banner).getByRole('button', { name: '关闭生成提示' })).toBeTruthy()
    expect(banner.textContent).not.toContain('本次生成没有写入学习数据')
    expect(screen.queryByTestId('learning-nav')).toBeNull()
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('false')
    expectReviewAnswersAbsent()

    host.generation.reply('answer-initial', {
      markdown: 'RETRY_FOCUS_ANS：重试成功。',
      concepts: [],
      suggestedQuestions: [],
    })
    await click(within(banner).getByRole('button', { name: '重试' }), '重试生成')
    await waitUntil(() => {
      expect(screen.getByTestId('completed-result-banner')).toBeTruthy()
    })
    expect(screen.getByTestId('learning-page').dataset.view).toBe('review-session')
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('false')
    expect(screen.queryByTestId('node-current-question')).toBeNull()
    expect(screen.getByTestId('completed-result-banner').textContent).toContain('回答已生成并保存')
    expect(document.body.textContent ?? '').not.toContain('RETRY_FOCUS_ANS')
    expectReviewAnswersAbsent()
    expect(
      host.snapshot(SHANGHAI).data.nodes.some((node) => node.question === 'RETRY_FOCUS_Q'),
    ).toBe(true)

    await click(
      within(screen.getByTestId('completed-result-banner')).getByRole('button', { name: '查看结果' }),
      '查看结果',
    )
    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe('RETRY_FOCUS_Q')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('RETRY_FOCUS_ANS')
    expect(page.state().reviewSession).toBeNull()
    expect(host.generation.callsFor('answer-initial')).toHaveLength(2)

    await host.close()
  })
})
