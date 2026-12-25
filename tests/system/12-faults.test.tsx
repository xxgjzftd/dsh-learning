import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  diagramRecord,
  makeNode,
  makeQuestion,
  makeTree,
  SHANGHAI,
  TODAY,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  click,
  clickTestId,
  openPage,
  refreshPage,
  screen,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

const NODE = 'node-n'

function faultFixture() {
  return dataOf({
    trees: [makeTree('tree-1', NODE), makeTree('tree-2', 'node-rate')],
    nodes: [
      makeNode({
        id: NODE,
        question: 'N 的问题：故障恢复',
        understanding: 'answered',
        answers: [answer('ans-n', 'ANSWER_MARK：N 的回答，版本 1。')],
      }),
      makeNode({
        id: 'node-rate',
        treeId: 'tree-2',
        question: 'RATE 来源问题',
        answers: [
          answer('ans-rate', 'RATE_ANSWER：评分来源回答。', {
            diagrams: [
              diagramRecord('rate-diagram', {
                kind: 'flow',
                title: 'RATE_DIAGRAM',
                description: '评分问题用图示',
                sourceQuotes: ['RATE_ANSWER'],
                startId: 'start',
                nodes: [
                  { id: 'start', label: '起点甲' },
                  { id: 'end', label: '终点乙' },
                ],
                edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
              }),
            ],
          }),
        ],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-rate',
        sourceNodeId: 'node-rate',
        sourceAnswerVersionId: 'ans-rate',
        question: 'Q_RATE 题面',
        referenceAnswer: 'REF_RATE',
        explanation: 'EXP_RATE',
        diagramIds: ['rate-diagram'],
        dueOn: TODAY,
        createdAt: '2026-01-05T04:00:00.000Z',
      }),
    ],
  })
}

interface CommitBody {
  expectedRevision: number
  requestId: string
  mutation: { type: string; [key: string]: unknown }
}

function commitBodies(host: Awaited<ReturnType<typeof createSystemHost>>): CommitBody[] {
  return host.requests
    .filter((item) => item.path.endsWith('/commit'))
    .map((item) => item.body as CommitBody)
}

function writeBannerButton(name: string): HTMLElement {
  return within(screen.getByTestId('write-banner')).getByRole('button', { name })
}

describe('S-028 保存失败、结果未知与重试', () => {
  it('故障 A 可重试并沿用请求标识；故障 B 结果未知时草稿只读、查询确认与同请求重试均不重复写入', async () => {
    const host = await createSystemHost({
      initial: faultFixture(),
      now: '2026-01-10T04:00:00.000Z',
    })
    let page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')

    // 1. 故障 A：写入前失败。可重试，N 仍显示已解答。
    host.storage.failNextPut('before-write')
    await clickTestId('understanding-option-understood')
    expect(screen.getByTestId('write-banner').dataset.status).toBe('failed')
    expect(screen.getByTestId('write-error').textContent).toContain('保存失败')
    expect(writeBannerButton('重试')).toBeTruthy()
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')
    expect(screen.queryByTestId('feedback-banner')).toBeNull()
    expect(host.snapshot(SHANGHAI).data.nodes[0]?.understanding).toBe('answered')
    expect(host.snapshot(SHANGHAI).revision).toBe(1)
    const failedRequestId = commitBodies(host)[0]?.requestId as string

    // 2. 重试成功，沿用原请求标识。刷新后仍为已理解，无重复写入。
    await click(writeBannerButton('重试'), '重试保存')
    await waitUntil(() => {
      expect(screen.queryByTestId('write-banner')).toBeNull()
    })
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    expect(host.snapshot(SHANGHAI).data.nodes[0]?.understanding).toBe('understood')
    expect(host.snapshot(SHANGHAI).revision).toBe(2)
    const commitsAfterRetry = commitBodies(host)
    expect(commitsAfterRetry.filter((item) => item.requestId === failedRequestId)).toHaveLength(2)
    expect(host.storage.putCalls).toBe(2)

    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    expect(host.snapshot(SHANGHAI).revision).toBe(2)

    // 3. 故障 B：写入成功后响应丢失、恢复读取失败 → 结果未知。草稿保留且只读。
    host.generation.reply('review-draft', {
      question: 'SAVE_QUESTION',
      referenceAnswer: 'SAVE_REF',
      explanation: 'SAVE_EXP',
    })
    await clickTestId('review-question-button')
    await waitUntil(() => {
      expect(screen.getByTestId('review-draft')).toBeTruthy()
    })
    host.storage.failNextPut('after-write')
    host.storage.failNextOpen(1)
    await clickTestId('review-save')
    expect(screen.getByTestId('write-banner').dataset.status).toBe('unknown')
    expect(screen.getByTestId('write-error').textContent).toContain('保存结果未知')
    expect(screen.getByTestId('write-banner').textContent).toContain('查询确认')
    expect(writeBannerButton('查询确认')).toBeTruthy()
    expect(writeBannerButton('重试')).toBeTruthy()
    expect(screen.queryByTestId('feedback-banner')).toBeNull()
    expect(screen.getByTestId('review-draft')).toBeTruthy()
    expect((screen.getByTestId('review-question-input') as HTMLTextAreaElement).value).toBe(
      'SAVE_QUESTION',
    )
    for (const testId of [
      'review-question-input',
      'review-reference-input',
      'review-explanation-input',
      'review-save',
      'review-cancel',
    ]) {
      expect((screen.getByTestId(testId) as HTMLButtonElement).disabled, `${testId} 应只读`).toBe(
        true,
      )
    }
    expect(screen.queryByTestId('added-to-review')).toBeNull()
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(1)
    // 写入其实已落盘，但客户端未应用未知结果。恢复读取失败后存储不可用。
    expect(host.storage.state()?.data.reviewQuestions).toHaveLength(2)
    expect(host.storage.state()?.revision).toBe(3)
    const unknownRequestId = commitBodies(host).at(-1)?.requestId as string
    expect(commitBodies(host).filter((item) => item.requestId === unknownRequestId)).toHaveLength(1)

    // 4. 查询确认：重新打开存储并核对，复习问题只有一条，草稿关闭，节点显示已加入复习。
    await click(writeBannerButton('查询确认'), '查询确认')
    await waitUntil(() => {
      expect(screen.queryByTestId('write-banner')).toBeNull()
      expect(screen.queryByTestId('review-draft')).toBeNull()
    })
    expect(screen.getByTestId('added-to-review').textContent).toBe('已加入复习')
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(2)
    expect(host.snapshot(SHANGHAI).data.reviewQuestions).toHaveLength(2)
    expect(host.snapshot(SHANGHAI).data.reviewQuestions[1]?.question).toBe('SAVE_QUESTION')
    expect(commitBodies(host).filter((item) => item.requestId === unknownRequestId)).toHaveLength(1)
    expect(host.snapshot(SHANGHAI).revision).toBe(3)

    // 5. 故障 A 作用于评分：反馈可见、选择保留、可重试，不提示成功。
    await clickTestId('nav-due')
    expect(screen.getByTestId('due-list').textContent).toContain('Q_RATE 题面')
    await clickTestId('due-open-q-rate')
    await clickTestId('review-cannot-recall')
    await clickTestId('review-submit-answer')
    expect(screen.getByTestId('review-own-answer').textContent).toBe('无法回忆')
    await clickTestId('review-rating-partially_mastered')
    host.storage.failNextPut('before-write')
    await clickTestId('review-submit-rating')
    expect(screen.getByTestId('write-banner').dataset.status).toBe('failed')
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('true')
    expect(screen.getByTestId('review-own-answer').textContent).toBe('无法回忆')
    expect(
      (screen.getByTestId('review-rating-partially_mastered') as HTMLInputElement).checked,
    ).toBe(true)
    expect(screen.getByTestId('review-reference-answer').textContent).toContain('REF_RATE')
    expect(screen.getByTestId('review-explanation').textContent).toContain('EXP_RATE')
    expect(screen.queryByTestId('feedback-banner')).toBeNull()
    expect(host.snapshot(SHANGHAI).data.reviewRecords).toHaveLength(0)
    expect(host.snapshot(SHANGHAI).data.reviewQuestions.find((q) => q.id === 'q-rate')?.lastRating).toBeNull()
    const ratingRequestId = commitBodies(host).at(-1)?.requestId as string

    // 6. 重试评分成功。只产生一条部分掌握记录，刷新后仍只有一条。
    await click(writeBannerButton('重试'), '重试评分')
    await waitUntil(() => {
      expect(screen.queryByTestId('write-banner')).toBeNull()
      expect(screen.getByTestId('review-center-view')).toBeTruthy()
    })
    expect(screen.getByTestId('feedback-message').textContent).toBe('评分已保存，复习计划已更新。')
    expect(host.snapshot(SHANGHAI).data.reviewRecords).toHaveLength(1)
    expect(host.snapshot(SHANGHAI).data.reviewRecords[0]).toMatchObject({
      reviewQuestionId: 'q-rate',
      rating: 'partially_mastered',
      reviewedOn: '2026-01-10',
      dueOn: '2026-01-13',
      intervalDays: 3,
    })
    expect(commitBodies(host).filter((item) => item.requestId === ratingRequestId)).toHaveLength(2)
    expect(screen.queryByTestId('due-open-q-rate')).toBeNull()
    await clickTestId('review-tab-all')
    const ratingRecords = screen.getByTestId('review-records-q-rate')
    expect(ratingRecords.querySelectorAll('[data-testid^="review-record-"]')).toHaveLength(1)
    expect(ratingRecords.textContent).toContain('部分掌握')

    page = await refreshPage(page)
    await clickTestId('nav-due')
    await clickTestId('review-tab-all')
    expect(
      screen.getByTestId('review-records-q-rate').querySelectorAll('[data-testid^="review-record-"]'),
    ).toHaveLength(1)
    expect(screen.getByTestId('review-records-q-rate').textContent).toContain('部分掌握')

    // 7. 故障 B 作用于理解状态：结果未知，N 仍显示「已理解」。
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    host.storage.failNextPut('after-write')
    host.storage.failNextOpen(1)
    await clickTestId('understanding-option-not_understood')
    expect(screen.getByTestId('write-banner').dataset.status).toBe('unknown')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    expect(page.state().snapshot?.data.nodes[0]?.understanding).toBe('understood')
    expect(host.storage.state()?.data.nodes[0]?.understanding).toBe('not_understood')
    const stateRequestId = commitBodies(host).at(-1)?.requestId as string

    // 8. 同一请求重试成功：N 变为未理解。刷新后仍为未理解，状态只写入一次。
    const revisionBeforeRetry = host.storage.state()?.revision
    await click(writeBannerButton('重试'), '重试状态保存')
    await waitUntil(() => {
      expect(screen.queryByTestId('write-banner')).toBeNull()
      expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')
    })
    expect(host.storage.state()?.revision).toBe(revisionBeforeRetry)
    expect(host.storage.state()?.data.nodes[0]?.understanding).toBe('not_understood')
    expect(commitBodies(host).filter((item) => item.requestId === stateRequestId)).toHaveLength(2)
    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')
    expect(page.state().snapshot?.data.nodes).toHaveLength(2)
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(2)
    expect(page.state().snapshot?.data.reviewRecords).toHaveLength(1)
    expect(host.generation.calls).toHaveLength(1)
    expect(host.generation.calls[0]?.task).toBe('review-draft')

    await host.close()
  })
})
