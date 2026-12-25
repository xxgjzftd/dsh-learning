import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  diagramRecord,
  makeBlindTest,
  makeNode,
  makeQuestion,
  makeRecord,
  makeTopic,
  makeTree,
  SHANGHAI,
  TODAY,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { createMemoryLastViewedStore } from '../../src/client/storage'
import { installConsoleGuard } from './support/console'
import {
  clickTestId,
  closePage,
  openPage,
  refreshPage,
  screen,
  typeInto,
  waitUntil,
} from './support/harness'

installConsoleGuard()

function retentionData() {
  return dataOf({
    topics: [makeTopic('topic-net', '网络'), makeTopic('topic-db', '数据库')],
    trees: [
      makeTree('tree-1', 'node-r', 'topic-net'),
      makeTree('tree-2', 'node-x2', 'topic-db'),
      makeTree('tree-3', 'node-x3'),
    ],
    nodes: [
      makeNode({
        id: 'node-r',
        treeId: 'tree-1',
        question: 'TCP 如何避免拥塞？',
        understanding: 'answered',
        answers: [answer('ans-r', 'TCP 用慢启动指数增长。')],
        supplements: [
          {
            id: 'supp-keep',
            sourceNodeId: 'node-c',
            sourceAnswerVersionId: 'ans-c',
            text: 'SUMMARY_KEEP',
            createdAt: '2026-01-08T00:00:00.000Z',
          },
        ],
      }),
      makeNode({
        id: 'node-c',
        treeId: 'tree-1',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: '慢启动' },
        question: 'C 子问题：慢启动如何增长？',
        understanding: 'understood',
        answers: [
          answer('ans-c', 'CHILD_ANS：慢启动从 1 开始指数增长。', {
            diagrams: [
              diagramRecord('d1', {
                kind: 'flow',
                title: 'D1_TITLE',
                description: '慢启动图示',
                sourceQuotes: ['慢启动从 1 开始'],
                startId: 'start',
                nodes: [
                  { id: 'start', label: '起点' },
                  { id: 'end', label: '终点' },
                ],
                edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
              }),
            ],
          }),
        ],
        retell: {
          id: 'retell-1',
          answerVersionId: 'ans-c',
          explanation: 'RETELL_TEXT',
          verdict: 'correct',
          basis: '复述依据',
          issues: [],
          insufficientEvidence: false,
          createdAt: '2026-01-08T01:00:00.000Z',
        },
        createdAt: '2026-01-02T00:00:00.000Z',
      }),
      makeNode({
        id: 'node-x2',
        treeId: 'tree-2',
        question: '数据库树的问题',
        understanding: 'not_understood',
        answers: [answer('ans-2', '数据库回答。')],
      }),
      makeNode({
        id: 'node-x3',
        treeId: 'tree-3',
        question: '未归类树的问题',
        understanding: 'deferred',
        answers: [answer('ans-3', '未归类回答。')],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-1',
        sourceNodeId: 'node-c',
        sourceAnswerVersionId: 'ans-c',
        question: 'Q1 复习题',
        referenceAnswer: 'REF_Q1',
        explanation: 'EXP_Q1',
        diagramIds: ['d1'],
        dueOn: TODAY,
        createdAt: '2026-01-01T04:00:00.000Z',
        lastRating: 'not_mastered',
        lastReviewedAt: '2026-01-09T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-2',
        sourceNodeId: 'node-r',
        sourceAnswerVersionId: 'ans-r',
        question: 'X2 题面',
        dueOn: '2026-01-15',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-3',
        sourceNodeId: 'node-x2',
        sourceAnswerVersionId: 'ans-2',
        question: 'X3 题面',
        dueOn: '2026-01-16',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
    ],
    reviewRecords: [
      makeRecord({
        id: 'record-1',
        reviewQuestionId: 'q-1',
        rating: 'not_mastered',
        reviewedOn: '2026-01-09',
        reviewedAt: '2026-01-09T04:00:00.000Z',
        previousDueOn: '2026-01-09',
        dueOn: '2026-01-10',
        previousIntervalDays: 1,
        intervalDays: 1,
      }),
    ],
    blindTests: [
      makeBlindTest('bt-0', [
        { questionId: 'q-1', correct: true },
        { questionId: 'q-2', correct: true },
        { questionId: 'q-3', correct: true },
      ], '2026-01-08T05:00:00.000Z'),
      makeBlindTest('bt-1', [
        { questionId: 'q-1', correct: true },
        { questionId: 'q-2', correct: false },
        { questionId: 'q-3', correct: true },
      ], '2026-01-09T05:00:00.000Z'),
    ],
  })
}

function expectCNodeDetails(): void {
  expect(screen.getByTestId('node-current-question').textContent).toBe(
    'C 子问题：慢启动如何增长？',
  )
  expect(screen.getByTestId('node-path').textContent).toContain('TCP 如何避免拥塞？')
  expect(screen.getByTestId('answer-markdown').textContent).toContain('CHILD_ANS')
  expect(screen.getByTestId('node-anchor-quote').textContent).toBe('慢启动')
  expect(screen.getByTestId('node-source-parent-question').textContent).toBe(
    'TCP 如何避免拥塞？',
  )
  expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
  expect(screen.getByTestId('answer-diagrams').textContent).toContain('D1_TITLE')
  expect(screen.getByTestId('retell-record').textContent).toContain('RETELL_TEXT')
}

describe('S-026 关闭学习视图、重启 DSH 后全部数据保留', () => {
  it('切换面板与重建 Host 后学习数据、最后查看节点、复习记录、盲测结果与归类均保留', async () => {
    const initialData = retentionData()
    const lastViewedStore = createMemoryLastViewedStore()
    let host = await createSystemHost({ initial: initialData })
    let page = await openPage(host, { lastViewedStore })
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId('tree-node-node-c')
    expectCNodeDetails()

    // 1. 模拟切换到普通 DSH 面板后返回学习视图（卸载页面并以同一 Host 重建）。
    await closePage(page)
    page = await openPage(host, { lastViewedStore })
    expect(page.state().snapshot?.data).toEqual(initialData)
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expectCNodeDetails()
    // 补充摘要位于父节点，父节点原回答保留。
    await clickTestId('tree-node-node-r')
    expect(screen.getByTestId('supplements').textContent).toContain('SUMMARY_KEEP')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('慢启动')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')
    await clickTestId('tree-node-node-c')

    // 2. 完全重启 DSH：从同一持久化状态重建 Host，保留本地最后查看节点。
    const persisted = host.storage.state()
    expect(persisted).toBeTruthy()
    await page.dispose()
    await host.close()
    host = await createSystemHost({ initial: persisted as NonNullable<typeof persisted> })
    page = await openPage(host, { lastViewedStore })
    expect(page.state().snapshot?.data).toEqual(initialData)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expectCNodeDetails()
    await clickTestId('tree-node-node-r')
    expect(screen.getByTestId('supplements').textContent).toContain('SUMMARY_KEEP')
    await clickTestId('tree-node-node-c')

    // 3. 复习记录与最近盲测结果保留。
    await clickTestId('nav-due')
    expect(screen.getByTestId('review-tab-due').getAttribute('aria-selected')).toBe('true')
    await clickTestId('review-tab-all')
    const record = screen.getByTestId('review-records-q-1')
    expect(record.textContent).toContain('未掌握')
    expect(record.textContent).toContain('复习日：2026-01-09')
    expect(record.textContent).toContain('下次到期：2026-01-10')
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('2')
    expect(screen.getByTestId('blind-wrong-list').textContent).toBe('X2 题面')

    // 4. 分类筛选与学习概况计数正确，未归类学习脉络保留，点击原学习脉络仍打开最后查看节点 C。
    await clickTestId('nav-overview')
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('2')
    expect(screen.getByTestId('overview-due-count').textContent).toBe('1')
    expect(screen.getByTestId('overview-queue-count').textContent).toBe('3')
    expect(screen.getByTestId('overview-blind-candidate-count').textContent).toBe('3')
    expect(screen.getByTestId('overview-tree-count').textContent).toBe('3')
    expect(screen.getByTestId('overview-latest-blind').textContent).toBe('2 / 3')
    const treeIds = () =>
      Array.from(
        screen.getByTestId('tree-list').querySelectorAll<HTMLElement>('[data-testid^="tree-item-"]'),
      ).map((item) => item.getAttribute('data-testid')?.replace('tree-item-', '') ?? '')
    await clickTestId('nav-threads')
    await clickTestId('topic-filter-topic-net')
    expect(treeIds()).toEqual(['tree-1'])
    await clickTestId('topic-filter-topic-db')
    expect(treeIds()).toEqual(['tree-2'])
    await clickTestId('topic-filter-uncategorized')
    expect(treeIds()).toEqual(['tree-3'])
    await clickTestId('topic-filter-all')
    expect(treeIds()).toEqual(['tree-1', 'tree-2', 'tree-3'])
    await clickTestId('tree-open-tree-1')
    expectCNodeDetails()
    expect(host.generation.calls).toHaveLength(0)

    await host.close()
  })
})

describe('S-027 节点、理解状态、图示、复述与复习问题自动保存', () => {
  it('回答、重新解释、理解状态、图示、复述与复习问题在无额外保存步骤下跨刷新保留', async () => {
    const host = await createSystemHost()
    host.generation
      .reply('answer-initial', {
        markdown: 'ROOT_AUTO_ANS：首次回答。',
        concepts: [],
        suggestedQuestions: [],
      })
      .reply('answer-reexplain', {
        markdown: 'REE_AUTO_ANS：重新解释。',
        concepts: [],
        suggestedQuestions: [],
      })
      .reply('diagram', {
        applicable: true,
        spec: {
          kind: 'flow',
          title: '自动保存图示',
          description: '自动保存用图示说明',
          sourceQuotes: ['REE_AUTO_ANS'],
          startId: 'start',
          nodes: [
            { id: 'start', label: '起点' },
            { id: 'end', label: '终点' },
          ],
          edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
        },
      })
      .reply('retell-evaluate', {
        verdict: 'correct',
        basis: 'AUTO_BASIS',
        issues: [],
        insufficientEvidence: false,
      })
      .reply('review-draft', {
        question: 'AUTO_Q',
        referenceAnswer: 'AUTO_REF',
        explanation: 'AUTO_EXP',
      })
    let page = await openPage(host, { timeZone: SHANGHAI })

    // 1. 首次回答自动保存。
    await typeInto(screen.getByTestId('root-question-input'), '自动保存根问题')
    await clickTestId('root-question-submit')
    await waitUntil(() => {
      expect(screen.getByTestId('answer-markdown').textContent).toContain('ROOT_AUTO_ANS')
    })
    expect(screen.queryByTestId('write-banner')).toBeNull()
    const treeId = page.state().snapshot?.data.trees[0]?.id as string
    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId(`tree-open-${treeId}`)
    expect(screen.getByTestId('node-current-question').textContent).toBe('自动保存根问题')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ROOT_AUTO_ANS')
    expect(page.state().snapshot?.data.trees).toHaveLength(1)

    // 2. 重新解释并切换理解状态：两者自动保存。
    await clickTestId('reexplain-button')
    await waitUntil(() => {
      expect(screen.getByTestId('answer-markdown').textContent).toContain('REE_AUTO_ANS')
    })
    await clickTestId('understanding-option-understood')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId(`tree-open-${treeId}`)
    expect(screen.getByTestId('answer-markdown').textContent).toContain('REE_AUTO_ANS')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    expect(screen.getByTestId('history-answers').textContent).toContain('ROOT_AUTO_ANS')
    expect(page.state().snapshot?.data.nodes[0]?.answers).toHaveLength(2)
    expect(page.state().snapshot?.data.nodes[0]?.answers[0]?.markdown).toContain('ROOT_AUTO_ANS')

    // 3. 图示生成后自动保存。
    await clickTestId('diagram-button')
    await waitUntil(() => {
      expect(screen.getByTestId('answer-diagrams')?.textContent ?? '').toContain('自动保存图示')
    })
    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId(`tree-open-${treeId}`)
    expect(screen.getByTestId('answer-diagrams').textContent).toContain('自动保存图示')

    // 4. 复述评判自动保存。
    await clickTestId('retell-button')
    await typeInto(screen.getByTestId('retell-input'), 'AUTO_RETELL')
    await clickTestId('retell-submit')
    await waitUntil(() => {
      expect(screen.getByTestId('retell-verdict')).toBeTruthy()
    })
    expect(screen.getByTestId('retell-verdict').textContent).toBe('正确')
    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId(`tree-open-${treeId}`)
    expect(screen.getByTestId('retell-record').textContent).toContain('AUTO_RETELL')
    expect(screen.getByTestId('retell-record').textContent).toContain('正确')

    // 5. 复习问题确认保存（属于草稿确认）后自动加入队列，刷新后节点仍显示已加入复习。
    await clickTestId('review-question-button')
    await waitUntil(() => {
      expect(screen.getByTestId('review-draft')).toBeTruthy()
    })
    await typeInto(screen.getByTestId('review-question-input'), 'AUTO_Q_FINAL')
    await clickTestId('review-save')
    await waitUntil(() => {
      expect(screen.queryByTestId('review-draft')).toBeNull()
    })
    expect(screen.getByTestId('added-to-review')).toBeTruthy()
    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId(`tree-open-${treeId}`)
    expect(screen.getByTestId('added-to-review')).toBeTruthy()
    await clickTestId('nav-due')
    await clickTestId('review-tab-all')
    expect(screen.getByTestId('review-queue').textContent).toContain('AUTO_Q_FINAL')

    const data = page.state().snapshot?.data
    expect(data?.trees).toHaveLength(1)
    expect(data?.nodes).toHaveLength(1)
    expect(data?.nodes[0]?.answers).toHaveLength(2)
    expect(data?.nodes[0]?.answers[1]?.diagrams).toHaveLength(1)
    expect(data?.nodes[0]?.retell?.explanation).toBe('AUTO_RETELL')
    expect(data?.reviewQuestions).toHaveLength(1)
    expect(data?.reviewQuestions[0]?.question).toBe('AUTO_Q_FINAL')
    expect(host.generation.callsFor('answer-initial')).toHaveLength(1)
    expect(host.generation.callsFor('answer-reexplain')).toHaveLength(1)
    expect(host.generation.callsFor('diagram')).toHaveLength(1)
    expect(host.generation.callsFor('retell-evaluate')).toHaveLength(1)
    expect(host.generation.callsFor('review-draft')).toHaveLength(1)
    expect(screen.queryByTestId('generation-banner')).toBeNull()

    await host.close()
  })
})
