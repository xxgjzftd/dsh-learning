import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  diagramRecord,
  makeNode,
  makeQuestion,
  makeTopic,
  makeTree,
  TODAY,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  clickTestId,
  fireEvent,
  openPage,
  refreshPage,
  screen,
  typeInto,
  waitUntil,
} from './support/harness'

installConsoleGuard()

const T1 = 'tree-1'
const T2 = 'tree-2'
const T3 = 'tree-3'
const T4 = 'tree-4'
const TOPIC_NET = 'topic-net'
const TOPIC_DB = 'topic-db'

function topicFixture() {
  return dataOf({
    topics: [makeTopic(TOPIC_NET, '网络'), makeTopic(TOPIC_DB, '数据库')],
    trees: [
      makeTree(T1, 'n1', TOPIC_NET),
      makeTree(T2, 'n2'),
      makeTree(T3, 'n3'),
      makeTree(T4, 'n4', TOPIC_DB),
    ],
    nodes: [
      makeNode({
        id: 'n1',
        treeId: T1,
        question: 'T1 根问题',
        answers: [
          answer('ans-r', 'T1 根回答，锚点内容在此。', {
            diagrams: [
              diagramRecord('topic-diagram', {
                kind: 'flow',
                title: '主题图示',
                description: '主题图示说明',
                sourceQuotes: ['T1 根回答'],
                startId: 'start',
                nodes: [
                  { id: 'start', label: '起点节点' },
                  { id: 'end', label: '终点节点' },
                ],
                edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
              }),
            ],
          }),
        ],
      }),
      makeNode({
        id: 'n1a',
        treeId: T1,
        parentId: 'n1',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: '锚点内容' },
        question: 'T1 子问题',
        understanding: 'not_understood',
        answers: [answer('ans-a', 'T1 子回答。')],
        createdAt: '2026-01-02T00:00:00.000Z',
      }),
      makeNode({
        id: 'n2',
        treeId: T2,
        question: 'T2 根问题',
        understanding: 'deferred',
        answers: [answer('ans-2', 'T2 回答。')],
      }),
      makeNode({
        id: 'n3',
        treeId: T3,
        question: 'T3 根问题',
        answers: [answer('ans-3', 'T3 回答。')],
      }),
      makeNode({
        id: 'n4',
        treeId: T4,
        question: 'T4 根问题',
        answers: [answer('ans-4', 'T4 回答。')],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q1',
        sourceNodeId: 'n1',
        sourceAnswerVersionId: 'ans-r',
        question: 'Q1 复习题',
        diagramIds: ['topic-diagram'],
        dueOn: TODAY,
        createdAt: '2026-01-07T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q2',
        sourceNodeId: 'n1a',
        sourceAnswerVersionId: 'ans-a',
        question: 'Q2 复习题',
        dueOn: TODAY,
        createdAt: '2026-01-08T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q3',
        sourceNodeId: 'n2',
        sourceAnswerVersionId: 'ans-2',
        question: 'Q3 复习题',
        dueOn: '2026-01-12',
        createdAt: '2026-01-08T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q4',
        sourceNodeId: 'n4',
        sourceAnswerVersionId: 'ans-4',
        question: 'Q4 复习题',
        dueOn: '2026-01-13',
        createdAt: '2026-01-08T04:00:00.000Z',
      }),
    ],
  })
}

function visibleTreeIds(): string[] {
  const list = screen.queryByTestId('tree-list')
  if (list === null) {
    return []
  }
  return Array.from(
    list.querySelectorAll<HTMLElement>('[data-testid^="tree-item-"]'),
  ).map((item) => item.getAttribute('data-testid')?.replace('tree-item-', '') ?? '')
}

describe('S-021 主题创建、重命名、归类、筛选与删除', () => {
  it('创建/重命名校验、筛选只作用于树列表、改归/取消归类与删除主题保留学习实体', async () => {
    const host = await createSystemHost({ initial: topicFixture() })
    let page = await openPage(host)
    await clickTestId('nav-overview')

    // 1. 创建主题「缓存」，其他树归类不变。
    await typeInto(screen.getByTestId('topic-name-input'), '缓存')
    await clickTestId('topic-create-button')
    await waitUntil(() => {
      expect(page.state().snapshot?.data.topics).toHaveLength(3)
    })
    expect(screen.getByTestId('feedback-message').textContent).toBe('主题已创建。')
    const cacheTopic = page.state().snapshot?.data.topics.find((topic) => topic.name === '缓存')
    expect(cacheTopic).toBeTruthy()
    const cacheId = cacheTopic?.id as string
    expect(page.state().snapshot?.data.trees.map((tree) => [tree.id, tree.topicId])).toEqual([
      [T1, TOPIC_NET],
      [T2, null],
      [T3, null],
      [T4, TOPIC_DB],
    ])

    // 2. 名称留空与仅空白都不能创建。
    const topicCount = page.state().snapshot?.data.topics.length
    await typeInto(screen.getByTestId('topic-name-input'), '')
    await clickTestId('topic-create-button')
    expect(screen.getByTestId('topic-create-error').textContent).toBe('主题名称不能为空。')
    await typeInto(screen.getByTestId('topic-name-input'), '   ')
    await clickTestId('topic-create-button')
    expect(screen.getByTestId('topic-create-error').textContent).toBe('主题名称不能为空。')
    expect(page.state().snapshot?.data.topics).toHaveLength(topicCount as number)

    // 3. 重命名「缓存」为「缓存一致性」。
    await clickTestId(`topic-rename-button-${cacheId}`)
    expect((screen.getByTestId('rename-topic-input') as HTMLInputElement).value).toBe('缓存')
    await typeInto(screen.getByTestId('rename-topic-input'), '缓存一致性')
    await clickTestId('rename-topic-save')
    await waitUntil(() => {
      expect(
        page.state().snapshot?.data.topics.find((topic) => topic.id === cacheId)?.name,
      ).toBe('缓存一致性')
    })
    expect(screen.getByTestId('feedback-message').textContent).toBe('主题已重命名。')
    expect(page.state().snapshot?.data.trees.map((tree) => tree.topicId)).toEqual([
      TOPIC_NET,
      null,
      null,
      TOPIC_DB,
    ])

    // 4. 重命名为空字符串与仅空格均被拒绝，原名保留。
    await clickTestId(`topic-rename-button-${cacheId}`)
    await typeInto(screen.getByTestId('rename-topic-input'), '')
    await clickTestId('rename-topic-save')
    expect(screen.getByTestId('rename-topic-error').textContent).toBe('主题名称不能为空。')
    await typeInto(screen.getByTestId('rename-topic-input'), '   ')
    await clickTestId('rename-topic-save')
    expect(screen.getByTestId('rename-topic-error').textContent).toBe('主题名称不能为空。')
    expect(
      page.state().snapshot?.data.topics.find((topic) => topic.id === cacheId)?.name,
    ).toBe('缓存一致性')
    await clickTestId('rename-topic-cancel')

    // 5. 按主题筛选只影响追问树列表。
    await clickTestId(`topic-filter-${TOPIC_NET}`)
    expect(visibleTreeIds()).toEqual([T1])
    expect(screen.getByTestId('tree-list-count').textContent).toContain('显示 1 / 4')
    expect(screen.getByTestId('nav-unresolved-count').textContent).toBe('2')
    expect(screen.getByTestId('nav-due-count').textContent).toBe('2')
    await clickTestId('nav-overview')
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('2')
    expect(screen.getByTestId('overview-due-count').textContent).toBe('2')
    expect(screen.getByTestId('overview-queue-count').textContent).toBe('4')
    expect(screen.getByTestId('overview-blind-candidate-count').textContent).toBe('4')
    await clickTestId('nav-unresolved')
    expect(screen.getByTestId('unresolved-list').querySelectorAll('[data-testid^="unresolved-item-"]')).toHaveLength(2)
    await clickTestId('nav-due')
    expect(screen.getByTestId('due-list').querySelectorAll('[data-testid^="due-item-"]')).toHaveLength(2)
    expect(screen.getByTestId('review-queue').querySelectorAll('[data-testid^="queue-item-"]')).toHaveLength(4)
    await clickTestId('nav-overview')

    await clickTestId('topic-filter-uncategorized')
    expect(visibleTreeIds()).toEqual([T2, T3])
    await clickTestId(`topic-filter-${TOPIC_DB}`)
    expect(visibleTreeIds()).toEqual([T4])
    await clickTestId('topic-filter-all')
    expect(visibleTreeIds()).toEqual([T1, T2, T3, T4])

    // 6. 将 T1 改归「数据库」。T4 取消归类。
    await clickTestId(`tree-topic-button-${T1}`)
    await clickTestId(`tree-topic-option-${T1}-${TOPIC_DB}`)
    await waitUntil(() => {
      expect(
        page.state().snapshot?.data.trees.find((tree) => tree.id === T1)?.topicId,
      ).toBe(TOPIC_DB)
    })
    await clickTestId(`topic-filter-${TOPIC_NET}`)
    expect(screen.getByTestId('tree-list-empty')).toBeTruthy()
    expect(visibleTreeIds()).toEqual([])
    await clickTestId(`topic-filter-${TOPIC_DB}`)
    expect(visibleTreeIds()).toEqual([T1, T4])

    await clickTestId(`tree-topic-button-${T4}`)
    await clickTestId(`tree-topic-option-${T4}-uncategorized`)
    await waitUntil(() => {
      expect(
        page.state().snapshot?.data.trees.find((tree) => tree.id === T4)?.topicId,
      ).toBeNull()
    })
    expect(visibleTreeIds()).toEqual([T1])
    await clickTestId('topic-filter-uncategorized')
    expect(visibleTreeIds()).toEqual([T2, T3, T4])

    // 7. 在「数据库」筛选下删除主题「数据库」并确认：筛选回未归类，T1 数据保留。
    await clickTestId(`topic-filter-${TOPIC_DB}`)
    expect(visibleTreeIds()).toEqual([T1])
    await clickTestId(`topic-delete-button-${TOPIC_DB}`)
    expect(screen.getByTestId('delete-topic-confirm').textContent).toContain('数据库')
    await clickTestId('delete-topic-confirm-button')
    await waitUntil(() => {
      expect(page.state().snapshot?.data.topics).toHaveLength(2)
    })
    expect(page.state().snapshot?.data.topics.map((topic) => topic.name)).toEqual([
      '网络',
      '缓存一致性',
    ])
    expect(screen.getByTestId('feedback-message').textContent).toContain('主题已删除')
    expect(visibleTreeIds()).toEqual([T1, T2, T3, T4])
    expect(screen.getByTestId('topic-filter-uncategorized').getAttribute('aria-pressed')).toBe('true')
    expect(page.state().snapshot?.data.trees.map((tree) => tree.topicId)).toEqual([
      null,
      null,
      null,
      null,
    ])

    const preserved = page.state().snapshot?.data
    expect(preserved?.nodes.map((node) => node.id)).toEqual(
      expect.arrayContaining(['n1', 'n1a', 'n2', 'n3', 'n4']),
    )
    expect(preserved?.nodes.find((node) => node.id === 'n1a')?.anchor?.quote).toBe('锚点内容')
    expect(preserved?.nodes.find((node) => node.id === 'n1')?.answers[0]?.diagrams).toHaveLength(1)
    expect(preserved?.reviewQuestions).toHaveLength(4)
    expect(preserved?.reviewQuestions.find((question) => question.id === 'q1')?.diagramIds).toEqual([
      'topic-diagram',
    ])

    // 8. 刷新后按「未归类」筛选：T1 仍显示，删除结果保持。
    page = await refreshPage(page)
    await clickTestId('topic-filter-uncategorized')
    expect(visibleTreeIds()).toEqual([T1, T2, T3, T4])
    await clickTestId(`tree-open-${T1}`)
    expect(screen.getByTestId('node-current-question').textContent).toBe('T1 根问题')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('T1 根回答')
    expect(screen.getByTestId('answer-diagrams').textContent).toContain('主题图示')
    await clickTestId('tree-node-n1a')
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('锚点内容')

    await host.close()
  })

  it('主题筛选使用内联 chips，追问树归类使用内置菜单且不出现原生 select', async () => {
    const host = await createSystemHost({ initial: topicFixture() })
    const page = await openPage(host)
    await clickTestId('nav-toggle')

    const drawer = screen.getByTestId('learning-drawer')
    expect(drawer.querySelectorAll('select')).toHaveLength(0)
    expect(drawer.querySelectorAll('[role="combobox"]')).toHaveLength(0)
    expect(screen.queryByTestId('tree-topic-select-tree-1')).toBeNull()
    expect(screen.getByTestId('topic-filter-all').getAttribute('aria-pressed')).toBe('true')

    await clickTestId(`topic-filter-${TOPIC_NET}`)
    expect(screen.getByTestId(`topic-filter-${TOPIC_NET}`).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(screen.getByTestId('topic-filter-all').getAttribute('aria-pressed')).toBe('false')
    expect(visibleTreeIds()).toEqual([T1])
    await clickTestId('topic-filter-all')
    expect(visibleTreeIds()).toEqual([T1, T2, T3, T4])

    const trigger = screen.getByTestId(`tree-topic-button-${T1}`)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    await clickTestId(`tree-topic-button-${T1}`)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByTestId(`tree-topic-option-${T1}-${TOPIC_NET}`).getAttribute('aria-pressed')).toBe(
      'true',
    )
    await fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByTestId(`tree-topic-menu-${T1}`)).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    // Escape 只关闭主题菜单，不应同时关闭整个目录抽屉。
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(false)

    await clickTestId(`tree-topic-button-${T1}`)
    await fireEvent.mouseDown(document.body)
    expect(screen.queryByTestId(`tree-topic-menu-${T1}`)).toBeNull()

    await clickTestId(`tree-topic-button-${T1}`)
    await clickTestId(`tree-topic-option-${T1}-${TOPIC_DB}`)
    await waitUntil(() => {
      expect(
        page.state().snapshot?.data.trees.find((tree) => tree.id === T1)?.topicId,
      ).toBe(TOPIC_DB)
    })
    expect(screen.queryByTestId(`tree-topic-menu-${T1}`)).toBeNull()
    expect(screen.getByTestId(`tree-topic-button-${T1}`).textContent).toContain('数据库')

    await clickTestId('tree-info-button')
    const treeInfo = screen.getByTestId('tree-info-panel')
    expect(treeInfo.hasAttribute('hidden')).toBe(false)
    expect(treeInfo.textContent).toContain('根问题')
    expect(treeInfo.textContent).toContain('节点是一问一答')
    expect(treeInfo.textContent).toContain('复习问题')
    await fireEvent.keyDown(document, { key: 'Escape' })
    expect(treeInfo.hasAttribute('hidden')).toBe(true)
    await host.close()
  })
})
