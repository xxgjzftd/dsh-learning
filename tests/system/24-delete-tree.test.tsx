import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  makeBlindTest,
  makeNode,
  makeQuestion,
  makeRecord,
  makeTopic,
  makeTree,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  click,
  clickTestId,
  fireEvent,
  openPage,
  screen,
  typeInto,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

const TOPIC_NET = 'topic-net'
const TOPIC_DROP = 'topic-drop'
const TOPIC_DB = 'topic-db'
const DROP = 'tree-drop'
const KEEP = 'tree-keep'
const OTHER = 'tree-other'
const DROP_ROOT = 'drop-root'
const DROP_CHILD = 'drop-child'
const KEEP_ROOT = 'keep-root'
const KEEP_CHILD = 'keep-child'
const OTHER_ROOT = 'other-root'
const DROP_ROOT_QUESTION = 'DROP_ROOT_Q：待删除学习脉络？'
const KEEP_ROOT_QUESTION = 'KEEP_ROOT_Q：保留学习脉络？'
const OTHER_ROOT_QUESTION = 'OTHER_ROOT_Q：另一条学习脉络？'

function deletionData() {
  return dataOf({
    topics: [
      makeTopic(TOPIC_NET, '网络'),
      makeTopic(TOPIC_DROP, '待删分类'),
      makeTopic(TOPIC_DB, '数据库'),
    ],
    trees: [
      makeTree(DROP, DROP_ROOT, TOPIC_DROP),
      makeTree(KEEP, KEEP_ROOT, TOPIC_NET),
      makeTree(OTHER, OTHER_ROOT, TOPIC_DB),
    ],
    nodes: [
      makeNode({
        id: DROP_ROOT,
        treeId: DROP,
        question: DROP_ROOT_QUESTION,
        answers: [answer('ans-drop-root', 'DROP_ROOT_ANS：根回答，引用 DROP_ANCHOR。')],
        supplements: [
          {
            id: 'supp-drop',
            sourceNodeId: DROP_CHILD,
            sourceAnswerVersionId: 'ans-drop-child',
            text: 'DROP_SUPPLEMENT',
            createdAt: '2026-01-05T00:00:00.000Z',
          },
        ],
      }),
      makeNode({
        id: DROP_CHILD,
        treeId: DROP,
        parentId: DROP_ROOT,
        anchor: { answerVersionId: 'ans-drop-root', origin: 'selection', quote: 'DROP_ANCHOR' },
        question: 'DROP_CHILD_Q：待删除子问题？',
        answers: [answer('ans-drop-child', 'DROP_CHILD_ANS：子回答，引用 DROP_ANCHOR。')],
        retell: {
          id: 'retell-drop',
          answerVersionId: 'ans-drop-child',
          explanation: 'DROP_RETELL',
          verdict: 'correct',
          basis: 'DROP_BASIS',
          issues: [],
          insufficientEvidence: false,
          createdAt: '2026-01-06T00:00:00.000Z',
        },
      }),
      makeNode({
        id: KEEP_ROOT,
        treeId: KEEP,
        question: KEEP_ROOT_QUESTION,
        answers: [answer('ans-keep-root', 'KEEP_ROOT_ANS：保留根回答，引用 KEEP_ANCHOR。')],
      }),
      makeNode({
        id: KEEP_CHILD,
        treeId: KEEP,
        parentId: KEEP_ROOT,
        anchor: { answerVersionId: 'ans-keep-root', origin: 'selection', quote: 'KEEP_ANCHOR' },
        question: 'KEEP_CHILD_Q：保留子问题？',
        answers: [answer('ans-keep-child', 'KEEP_CHILD_ANS：保留子回答，引用 KEEP_ANCHOR。')],
      }),
      makeNode({
        id: OTHER_ROOT,
        treeId: OTHER,
        question: OTHER_ROOT_QUESTION,
        answers: [answer('ans-other-root', 'OTHER_ROOT_ANS：其他树回答。')],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-drop-1',
        sourceNodeId: DROP_ROOT,
        sourceAnswerVersionId: 'ans-drop-root',
        question: 'DROP_Q1：待删除复习问题一？',
        intervalDays: 3,
        dueOn: '2026-01-12',
        lastRating: 'partially_mastered',
        lastReviewedAt: '2026-01-09T04:00:00.000Z',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-drop-2',
        sourceNodeId: DROP_CHILD,
        sourceAnswerVersionId: 'ans-drop-child',
        question: 'DROP_Q2：待删除复习问题二？',
        dueOn: '2026-01-11',
      }),
      makeQuestion({
        id: 'q-keep-1',
        sourceNodeId: KEEP_ROOT,
        sourceAnswerVersionId: 'ans-keep-root',
        question: 'KEEP_Q1：保留复习问题一？',
        intervalDays: 3,
        dueOn: '2026-01-12',
        lastRating: 'partially_mastered',
        lastReviewedAt: '2026-01-09T04:00:00.000Z',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-keep-2',
        sourceNodeId: KEEP_CHILD,
        sourceAnswerVersionId: 'ans-keep-child',
        question: 'KEEP_Q2：保留复习问题二？',
        dueOn: '2026-01-11',
      }),
      makeQuestion({
        id: 'q-other-1',
        sourceNodeId: OTHER_ROOT,
        sourceAnswerVersionId: 'ans-other-root',
        question: 'OTHER_Q1：其他树复习问题？',
        dueOn: '2026-01-11',
      }),
    ],
    reviewRecords: [
      makeRecord({
        id: 'rec-drop',
        reviewQuestionId: 'q-drop-1',
        rating: 'partially_mastered',
        reviewedOn: '2026-01-09',
        reviewedAt: '2026-01-09T04:00:00.000Z',
        previousDueOn: '2026-01-09',
        dueOn: '2026-01-12',
        previousIntervalDays: 1,
        intervalDays: 3,
      }),
      makeRecord({
        id: 'rec-keep',
        reviewQuestionId: 'q-keep-1',
        rating: 'partially_mastered',
        reviewedOn: '2026-01-09',
        reviewedAt: '2026-01-09T04:00:00.000Z',
        previousDueOn: '2026-01-09',
        dueOn: '2026-01-12',
        previousIntervalDays: 1,
        intervalDays: 3,
      }),
    ],
    blindTests: [
      makeBlindTest('bt-drop-mixed', [
        { questionId: 'q-drop-1', correct: true },
        { questionId: 'q-keep-1', correct: false },
        { questionId: 'q-drop-2', correct: true },
      ]),
      makeBlindTest('bt-keep', [
        { questionId: 'q-keep-1', correct: true },
        { questionId: 'q-keep-2', correct: false },
        { questionId: 'q-other-1', correct: true },
      ]),
    ],
  })
}

describe('删除学习脉络', () => {
  it('行内确认说明级联范围，取消与 Escape 恢复焦点，确认后删除相关数据并保留其他树', async () => {
    const host = await createSystemHost({ initial: deletionData() })
    const page = await openPage(host)

    await clickTestId('nav-threads')
    await clickTestId(`tree-open-${DROP}`)
    await clickTestId('node-back-to-threads')
    expect(page.state().view).toBe('threads')
    expect(page.state().currentTreeId).toBe(DROP)

    const deleteButton = (): HTMLElement => screen.getByTestId(`tree-delete-button-${DROP}`)
    expect(screen.getByTestId(`tree-delete-button-${KEEP}`)).toBeTruthy()
    expect(deleteButton().getAttribute('aria-label')).toContain(DROP_ROOT_QUESTION)
    expect(deleteButton().getAttribute('aria-label')).toContain('删除学习脉络')

    // 打开分类菜单后点击删除：菜单关闭，行内确认出现并聚焦取消按钮。
    await clickTestId(`tree-topic-button-${DROP}`)
    expect(screen.getByTestId(`tree-topic-menu-${DROP}`)).toBeTruthy()
    await clickTestId(`tree-delete-button-${DROP}`)
    expect(screen.queryByTestId(`tree-topic-menu-${DROP}`)).toBeNull()
    const confirm = screen.getByTestId('tree-delete-confirm')
    expect(confirm.getAttribute('role')).toBe('group')
    expect(confirm.getAttribute('aria-label')).toContain('删除学习脉络确认')
    for (const phrase of [
      DROP_ROOT_QUESTION,
      '节点',
      '回答',
      '复习问题',
      '复习记录',
      '盲测记录',
      '不可恢复',
    ]) {
      expect(confirm.textContent).toContain(phrase)
    }
    expect(screen.getByTestId('tree-delete-cancel-button')).toBe(document.activeElement)

    // Escape 只取消确认并回焦删除按钮，不删除数据。
    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(screen.queryByTestId('tree-delete-confirm')).toBeNull()
    await waitUntil(() => {
      expect(document.activeElement).toBe(deleteButton())
    })
    expect(page.state().snapshot?.data.trees).toHaveLength(3)

    // 取消按钮同样关闭确认并回焦。
    await clickTestId(`tree-delete-button-${DROP}`)
    await clickTestId('tree-delete-cancel-button')
    expect(screen.queryByTestId('tree-delete-confirm')).toBeNull()
    await waitUntil(() => {
      expect(document.activeElement).toBe(deleteButton())
    })
    expect(page.state().snapshot?.data.trees).toHaveLength(3)

    // 抽屉已打开时，Escape 仍只取消删除确认并回焦删除按钮，不关闭抽屉。
    await clickTestId(`tree-delete-button-${DROP}`)
    await clickTestId('nav-toggle')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(false)
    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(screen.queryByTestId('tree-delete-confirm')).toBeNull()
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(false)
    await waitUntil(() => {
      expect(document.activeElement).toBe(deleteButton())
    })
    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)

    // 确认写入挂起时按钮禁用、重复点击不追加提交；放行后在 threads 页完成删除。
    const putGate = host.storage.holdNextPut()
    await clickTestId(`tree-delete-button-${DROP}`)
    await clickTestId('tree-delete-confirm-button')
    await putGate.entered
    const confirmButton = (): HTMLButtonElement =>
      screen.getByTestId('tree-delete-confirm-button') as HTMLButtonElement
    await waitUntil(() => {
      expect(confirmButton().disabled).toBe(true)
      expect(confirmButton().getAttribute('aria-busy')).toBe('true')
    })
    expect(
      (screen.getByTestId(`tree-delete-button-${KEEP}`) as HTMLButtonElement).disabled,
    ).toBe(true)
    fireEvent.click(confirmButton())
    await actAndWait(async () => {
      putGate.release()
    })

    await waitUntil(() => {
      expect(page.state().snapshot?.data.trees.map((tree) => tree.id)).toEqual([KEEP, OTHER])
    })
    expect(screen.queryByTestId('tree-delete-confirm')).toBeNull()
    expect(screen.getByTestId('feedback-message').textContent).toBe('学习脉络已删除。')
    expect(page.state().view).toBe('threads')
    expect(page.state().currentTreeId).toBeNull()
    expect(page.state().currentNodeId).toBeNull()
    expect(screen.queryByTestId(`tree-open-${DROP}`)).toBeNull()
    expect(screen.getByTestId(`tree-open-${KEEP}`)).toBeTruthy()
    expect(screen.getByTestId(`tree-open-${OTHER}`)).toBeTruthy()
    expect(screen.getByTestId('threads-count').textContent).toBe('2 条')

    const data = page.state().snapshot?.data
    expect(data?.trees.map((tree) => tree.id)).toEqual([KEEP, OTHER])
    expect(data?.nodes.map((node) => node.id)).toEqual([KEEP_ROOT, KEEP_CHILD, OTHER_ROOT])
    expect(data?.reviewQuestions.map((question) => question.id)).toEqual([
      'q-keep-1',
      'q-keep-2',
      'q-other-1',
    ])
    expect(data?.reviewRecords.map((record) => record.id)).toEqual(['rec-keep'])
    expect(data?.blindTests.map((blindTest) => blindTest.id)).toEqual(['bt-keep'])
    expect(data?.topics.map((topic) => topic.id)).toEqual([TOPIC_NET, TOPIC_DROP, TOPIC_DB])
    expect(data?.trees.find((tree) => tree.id === KEEP)?.topicId).toBe(TOPIC_NET)
    expect(data?.trees.find((tree) => tree.id === OTHER)?.topicId).toBe(TOPIC_DB)
    expect(host.requests.filter((request) => request.path.endsWith('/commit'))).toHaveLength(1)

    await host.close()
  })

  it('在当前分类筛选下删除后保留筛选并显示筛选空态，清除筛选后其他树仍在', async () => {
    const host = await createSystemHost({ initial: deletionData() })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId(`topic-filter-${TOPIC_DROP}`)
    await waitUntil(() => {
      expect(screen.getByTestId('tree-list-count').textContent).toContain('显示 1 / 3 条')
    })
    expect(screen.queryByTestId(`tree-open-${KEEP}`)).toBeNull()

    await clickTestId(`tree-delete-button-${DROP}`)
    await clickTestId('tree-delete-confirm-button')
    await waitUntil(() => {
      expect(page.state().snapshot?.data.trees.map((tree) => tree.id)).toEqual([KEEP, OTHER])
    })
    expect(screen.getByTestId('threads-filter-empty')).toBeTruthy()
    expect(screen.getByTestId('tree-list-empty').textContent).toContain('当前分类下没有学习脉络。')
    expect(screen.getByTestId(`topic-filter-${TOPIC_DROP}`).getAttribute('aria-pressed')).toBe('true')
    expect(page.state().topicFilter).toEqual({ kind: 'topic', topicId: TOPIC_DROP })
    expect(page.state().view).toBe('threads')
    expect(page.state().snapshot?.data.topics.some((topic) => topic.id === TOPIC_DROP)).toBe(true)

    await clickTestId('threads-clear-filter')
    await waitUntil(() => {
      expect(screen.getByTestId('tree-list').textContent).toContain(KEEP_ROOT_QUESTION)
    })
    expect(screen.getByTestId(`topic-filter-${TOPIC_DROP}`).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTestId(`tree-open-${OTHER}`)).toBeTruthy()

    await host.close()
  })

  it('删除唯一的学习脉络后停留在学习脉络页并显示全局空态', async () => {
    const host = await createSystemHost({
      initial: dataOf({
        trees: [makeTree('tree-only', 'only-root')],
        nodes: [
          makeNode({
            id: 'only-root',
            treeId: 'tree-only',
            question: 'ONLY_ROOT_Q：唯一学习脉络？',
            answers: [answer('only-ans', 'ONLY_ROOT_ANS：唯一回答。')],
          }),
        ],
      }),
    })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-delete-button-tree-only')
    await clickTestId('tree-delete-confirm-button')
    await waitUntil(() => {
      expect(page.state().snapshot?.data.trees).toHaveLength(0)
    })
    expect(page.state().view).toBe('threads')
    expect(screen.getByTestId('threads-empty')).toBeTruthy()
    expect(screen.getByTestId('tree-list-empty').textContent).toContain('还没有学习脉络。')
    expect(screen.queryByTestId('tree-list')).toBeNull()
    expect(screen.queryByTestId('threads-count')).toBeNull()
    expect(screen.getByTestId('feedback-message').textContent).toBe('学习脉络已删除。')

    await host.close()
  })

  it('生成进行中禁用删除入口；写入失败保留学习脉络并显示写失败反馈', async () => {
    const host = await createSystemHost({ initial: deletionData() })
    const page = await openPage(host)

    const gate = host.generation.hold('answer-initial')
    await typeInto(screen.getByTestId('root-question-input'), 'DELETE_DISABLED_GEN_Q')
    await clickTestId('root-question-submit')
    await gate.waitForCall()
    await clickTestId('nav-threads')

    const deleteButton = (): HTMLButtonElement =>
      screen.getByTestId(`tree-delete-button-${DROP}`) as HTMLButtonElement
    await waitUntil(() => {
      expect(deleteButton().disabled).toBe(true)
    })
    expect(screen.queryByTestId('tree-delete-confirm')).toBeNull()

    await click(
      within(screen.getByTestId('generation-banner')).getByRole('button', { name: '取消' }),
      '取消生成',
    )
    await waitUntil(() => {
      expect(screen.queryByTestId('generation-banner')).toBeNull()
    })
    await waitUntil(() => {
      expect(deleteButton().disabled).toBe(false)
    })

    await clickTestId(`tree-delete-button-${DROP}`)
    host.storage.failNextPut('before-write')
    await clickTestId('tree-delete-confirm-button')
    await waitUntil(() => {
      expect(screen.getByTestId('write-banner').dataset.status).toBe('failed')
    })
    expect(screen.getByTestId('write-error').textContent).toContain('保存失败')
    expect(page.state().snapshot?.data.trees.some((tree) => tree.id === DROP)).toBe(true)
    expect(screen.getByTestId('tree-delete-confirm')).toBeTruthy()
    expect(
      (screen.getByTestId('tree-delete-confirm-button') as HTMLButtonElement).disabled,
    ).toBe(true)

    await host.close()
  })
})
