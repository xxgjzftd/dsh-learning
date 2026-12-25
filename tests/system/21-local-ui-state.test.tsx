import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  makeBlindTest,
  makeNode,
  makeQuestion,
  makeTree,
  SHANGHAI,
  TODAY,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  clearSelection,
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

/** 首页说明与概况回归：4 棵树、未解 2、到期 2、队列 3、盲测候选 3、最近盲测 2 / 3。 */
function homeInfoData() {
  return dataOf({
    trees: [
      makeTree('tree-1', 'node-r1'),
      makeTree('tree-2', 'node-r2'),
      makeTree('tree-3', 'node-r3'),
      makeTree('tree-4', 'node-r4'),
    ],
    nodes: [
      makeNode({
        id: 'node-r1',
        treeId: 'tree-1',
        question: '根问题一',
        answers: [answer('ans-r1', '回答一。')],
      }),
      makeNode({
        id: 'node-r2',
        treeId: 'tree-2',
        question: '根问题二',
        answers: [answer('ans-r2', '回答二。')],
      }),
      makeNode({
        id: 'node-r3',
        treeId: 'tree-3',
        question: '根问题三',
        answers: [answer('ans-r3', '回答三。')],
      }),
      makeNode({
        id: 'node-r4',
        treeId: 'tree-4',
        question: '根问题四',
        answers: [answer('ans-r4', '回答四。')],
      }),
      makeNode({
        id: 'node-u1',
        treeId: 'tree-1',
        parentId: 'node-r1',
        anchor: { answerVersionId: 'ans-r1', origin: 'selection', quote: '回答一' },
        question: '未解子问题',
        understanding: 'not_understood',
        answers: [answer('ans-u1', '子回答一。')],
      }),
      makeNode({
        id: 'node-u2',
        treeId: 'tree-2',
        parentId: 'node-r2',
        anchor: { answerVersionId: 'ans-r2', origin: 'selection', quote: '回答二' },
        question: '暂缓子问题',
        understanding: 'deferred',
        answers: [answer('ans-u2', '子回答二。')],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-1',
        sourceNodeId: 'node-r1',
        sourceAnswerVersionId: 'ans-r1',
        question: '复习题一',
        dueOn: TODAY,
      }),
      makeQuestion({
        id: 'q-2',
        sourceNodeId: 'node-r3',
        sourceAnswerVersionId: 'ans-r3',
        question: '复习题二',
        dueOn: TODAY,
        createdAt: '2026-01-09T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-3',
        sourceNodeId: 'node-r4',
        sourceAnswerVersionId: 'ans-r4',
        question: '复习题三',
        dueOn: '2026-02-01',
        createdAt: '2026-01-09T04:00:00.000Z',
      }),
    ],
    blindTests: [
      makeBlindTest('bt-1', [
        { questionId: 'q-1', correct: true },
        { questionId: 'q-2', correct: false },
        { questionId: 'q-3', correct: true },
      ]),
    ],
  })
}

describe('补充回归：当前路径折叠与回答区局部状态', () => {
  it('当前路径上的分支显示禁用的保持展开控件，非当前分支仍可折叠与展开', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-threads')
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
    await clickTestId('nav-threads')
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

describe('补充回归：新 IA 首页、纯入口目录与节点导航', () => {
  it('总览保持单输入与最近学习脉络，目录只保留八个纯入口且默认收起', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    expect(screen.getByRole('heading', { name: '学习总览' })).toBeTruthy()
    expect(screen.queryByTestId('overview-guide')).toBeNull()
    const overview = screen.getByTestId('overview-view')
    expect(overview.textContent).not.toContain('学习路径')
    expect(overview.querySelector('.dsh-learning-hero-eyebrow')).toBeNull()
    expect(overview.querySelector('.dsh-learning-hero-title')).toBeNull()
    expect(overview.querySelector('.dsh-learning-hero-lead')).toBeNull()
    expect(overview.querySelector('.dsh-learning-home-quick')).toBeNull()
    expect(overview.querySelector('.dsh-learning-home-meta')).toBeNull()
    expect(overview.querySelector('kbd')).toBeNull()
    expect(overview.textContent).not.toContain('今天，想弄懂什么？')
    expect(overview.textContent).not.toContain('从一个根问题出发')
    expect(overview.textContent).not.toContain('继续学习')
    expect(overview.textContent).not.toContain('全部追问树')
    expect(overview.textContent).toContain('最近学习脉络')
    expect(overview.textContent).toContain('全部学习脉络')
    expect(document.querySelectorAll('[data-testid="root-question-input"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-testid="root-question-submit"]')).toHaveLength(1)
    expect(screen.getByLabelText('根问题').getAttribute('placeholder')).toBe('输入你想弄懂的问题…')

    // 有数据时显示最近学习脉络；当前夹具仅有一条学习脉络。
    expect(within(screen.getByTestId('home-tree-list')).getAllByRole('listitem')).toHaveLength(1)
    const recentTree = screen.getByTestId('home-tree-tree-1')
    expect(recentTree.textContent).toContain('R 根问题')
    expect(recentTree.textContent).toContain('未分类')
    expect(recentTree.textContent).toContain('未解 0')
    expect(recentTree.textContent).toContain('到期 0')
    expect(screen.queryByTestId('home-tree-empty')).toBeNull()
    expect(screen.getByTestId('home-all-threads').textContent).toContain('全部学习脉络')

    // 目录默认收起但保留 DOM；只含八个入口，不承载计数、列表、筛选、表单或文件控件。
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('false')
    const nav = screen.getByTestId('learning-nav')
    expect(
      within(nav)
        .getAllByRole('button', { hidden: true })
        .map((entry) => entry.getAttribute('data-testid')),
    ).toEqual([
      'nav-overview',
      'nav-threads',
      'nav-unresolved',
      'nav-due',
      'nav-blind-start',
      'nav-blind-result',
      'nav-topics',
      'nav-data',
    ])
    for (const [testId, label] of [
      ['nav-overview', '学习总览'],
      ['nav-threads', '学习脉络'],
      ['nav-unresolved', '未解问题'],
      ['nav-due', '复习'],
      ['nav-blind-start', '盲测'],
      ['nav-blind-result', '盲测记录'],
      ['nav-topics', '分类'],
      ['nav-data', '数据'],
    ] as const) {
      expect(within(nav).getByTestId(testId).textContent).toContain(label)
    }
    expect(within(nav).getByRole('heading', { name: '学习', hidden: true })).toBeTruthy()
    expect(within(nav).getByRole('heading', { name: '复习与检测', hidden: true })).toBeTruthy()
    expect(within(nav).getByRole('heading', { name: '管理', hidden: true })).toBeTruthy()
    expect(nav.textContent ?? '').not.toMatch(/\d/)
    expect(nav.querySelector('input, textarea, select, form')).toBeNull()
    expect(nav.querySelector('[data-testid^="tree-"]')).toBeNull()
    expect(nav.querySelector('[data-testid^="topic-"]')).toBeNull()
    expect(within(nav).queryByTestId('tree-list')).toBeNull()
    expect(within(nav).queryByTestId('root-question-input')).toBeNull()
    expect(within(nav).queryByTestId('nav-unresolved-count')).toBeNull()
    expect(within(nav).queryByTestId('nav-due-count')).toBeNull()
    expect(within(nav).queryByTestId('nav-topic-details')).toBeNull()
    expect(within(nav).queryByTestId('nav-data-details')).toBeNull()
    expect(within(nav).queryByTestId('export-button')).toBeNull()
    expect(within(nav).queryByTestId('import-input')).toBeNull()
    expect(screen.getByTestId('nav-overview').getAttribute('aria-current')).toBe('page')
    for (const testId of [
      'nav-threads',
      'nav-unresolved',
      'nav-due',
      'nav-blind-start',
      'nav-blind-result',
      'nav-topics',
      'nav-data',
    ]) {
      expect(screen.getByTestId(testId).getAttribute('aria-current')).toBeNull()
    }

    // 业务只在各自页面：总览与关闭的目录中都没有分类、导出或导入控件。
    expect(screen.queryByTestId('topic-name-input')).toBeNull()
    expect(screen.queryByTestId('export-button')).toBeNull()
    expect(screen.queryByTestId('import-input')).toBeNull()
    await clickTestId('nav-toggle')
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(false)
    expect(within(screen.getByTestId('learning-nav')).queryByTestId('tree-list')).toBeNull()
    expect(within(screen.getByTestId('learning-nav')).queryByTestId('root-question-input')).toBeNull()
    expect(screen.getByTestId('learning-drawer').querySelector('input, textarea, select, form')).toBeNull()
  })

  it('节点页使用完整学习脉络展示节点、不渲染根问题输入，并可返回学习脉络', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    // 从首页最近学习脉络直接进入节点。
    await clickTestId('home-tree-tree-1')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-view')).toBeTruthy()
    expect(screen.queryByTestId('overview-view')).toBeNull()
    expect(document.querySelectorAll('[data-testid="root-question-input"]')).toHaveLength(0)
    expect(document.querySelectorAll('[data-testid="root-question-submit"]')).toHaveLength(0)
    expect(screen.getByTestId('learning-nav')).toBeTruthy()
    expect(screen.getByTestId('nav-threads').getAttribute('aria-current')).toBe('page')
    expect(screen.getByTestId('nav-overview').getAttribute('aria-current')).toBeNull()
    expect(screen.queryByRole('complementary', { name: '追问树导航' })).toBeNull()
    expect(screen.queryByTestId('node-path')).toBeNull()
    expect(screen.queryByTestId('node-root-question-block')).toBeNull()
    const hiddenRootQuestion = screen.getByTestId('node-root-question')
    expect(hiddenRootQuestion.textContent).toBe('R 根问题')
    expect(hiddenRootQuestion.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByTestId('node-understanding').textContent).not.toContain('当前：')

    const fullTree = screen.getByTestId('full-tree') as HTMLDetailsElement
    expect(fullTree.tagName).toBe('DETAILS')
    expect(fullTree.open).toBe(false)
    expect(fullTree.querySelector('summary')?.textContent).toContain('完整学习脉络')
    // 首屏先呈现问题与回答；默认收起的完整学习脉络排在回答内容之后。
    expect(
      screen.getByTestId('answer-section').compareDocumentPosition(fullTree) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(within(fullTree).getByTestId('tree-node-item-node-r')).toBeTruthy()
    expect(within(fullTree).getByTestId('tree-node-item-node-a1')).toBeTruthy()
    expect(within(fullTree).getByTestId('tree-node-item-node-b1')).toBeTruthy()
    expect(within(fullTree).getByTestId('tree-toggle-node-b')).toBeTruthy()

    fullTree.open = true
    await clickTestId('tree-node-node-a1')
    expect(screen.getByTestId('node-current-question').textContent).toBe('A1 问题')
    const path = screen.getByTestId('node-path')
    expect(within(path).getAllByRole('listitem')).toHaveLength(3)
    expect(path.querySelector('[aria-current="page"]')?.textContent).toContain('A1 问题')
    expect(screen.getByTestId('node-root-question').textContent).toBe('R 根问题')

    // 节点页返回学习脉络列表；再次打开同一学习脉络恢复最后查看的 A1。
    await clickTestId('node-back-to-threads')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('threads')
    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(screen.getByTestId('tree-list')).toBeTruthy()
    expect(screen.getByTestId('nav-threads').getAttribute('aria-current')).toBe('page')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-current-question').textContent).toBe('A1 问题')
    expect(screen.queryByTestId('root-question-input')).toBeNull()
  })

  it('目录关闭时保留入口 DOM，打开后聚焦关闭按钮并限制焦点；关闭按钮、遮罩与 Escape 均可关闭并恢复焦点', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })

    const toggle = screen.getByTestId('nav-toggle')
    const layer = screen.getByTestId('learning-drawer')
    const controls = toggle.getAttribute('aria-controls')
    expect(controls).toBeTruthy()
    const dialog = document.getElementById(controls ?? '')
    expect(dialog?.getAttribute('role')).toBe('dialog')
    expect(dialog?.getAttribute('aria-label')).toBe('学习目录')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(layer.hasAttribute('hidden')).toBe(true)
    expect(within(layer).getByTestId('learning-nav')).toBeTruthy()
    // 关闭按钮 + 八个入口，无其他按钮。
    expect(within(layer).getAllByRole('button', { hidden: true })).toHaveLength(9)

    async function openDrawer(): Promise<void> {
      toggle.focus()
      await clickTestId('nav-toggle')
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      expect(layer.getAttribute('data-open')).toBe('true')
      expect(layer.hasAttribute('hidden')).toBe(false)
      expect(document.activeElement).toBe(screen.getByTestId('nav-close'))
    }

    await openDrawer()
    expect(screen.getByRole('dialog', { name: '学习目录' })).toBeTruthy()
    expect(within(screen.getByTestId('learning-nav')).queryByTestId('root-question-input')).toBeNull()

    // Tab 焦点在关闭按钮与八个入口之间循环。
    const first = screen.getByTestId('nav-close')
    const last = screen.getByTestId('nav-data')
    await actAndWait(() => {
      last.focus()
      fireEvent.keyDown(document, { key: 'Tab' })
    })
    expect(document.activeElement).toBe(first)
    await actAndWait(() => {
      first.focus()
      fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    })
    expect(document.activeElement).toBe(last)

    // 关闭按钮关闭并恢复此前焦点。
    await clickTestId('nav-close')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(layer.getAttribute('data-open')).toBe('false')
    expect(layer.hasAttribute('hidden')).toBe(true)
    expect(document.activeElement).toBe(toggle)

    // 遮罩关闭。
    await openDrawer()
    await clickTestId('drawer-scrim')
    expect(layer.hasAttribute('hidden')).toBe(true)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)

    // Escape 关闭。
    await openDrawer()
    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(layer.hasAttribute('hidden')).toBe(true)
    expect(document.activeElement).toBe(toggle)

    // 点击目录入口切换视图并自动收起，当前页标记随之更新。
    await openDrawer()
    await clickTestId('nav-threads')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('threads')
    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(layer.hasAttribute('hidden')).toBe(true)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByTestId('nav-threads').getAttribute('aria-current')).toBe('page')
    expect(document.activeElement).toBe(toggle)

    // 视图变化也会收起已打开的目录。
    await openDrawer()
    await actAndWait(() => {
      page.actions.showUnresolved()
    })
    expect(screen.getByTestId('learning-page').dataset.view).toBe('unresolved')
    expect(layer.hasAttribute('hidden')).toBe(true)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
  })

  it('节点视图不渲染根问题输入，返回学习总览后草稿保留并可提交新根问题', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    await typeInto(screen.getByTestId('root-question-input'), '返回总览后提出的新根问题')
    expect((screen.getByTestId('root-question-input') as HTMLTextAreaElement).value).toBe(
      '返回总览后提出的新根问题',
    )
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-view')).toBeTruthy()
    expect(screen.queryByTestId('overview-view')).toBeNull()
    expect(document.querySelectorAll('[data-testid="root-question-input"]')).toHaveLength(0)

    await clickTestId('nav-toggle')
    const nav = screen.getByTestId('learning-nav')
    expect(within(nav).queryByTestId('root-question-input')).toBeNull()
    expect(within(nav).queryByTestId('root-question-submit')).toBeNull()
    await clickTestId('nav-overview')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    const input = screen.getByTestId('root-question-input') as HTMLTextAreaElement
    expect(input.value).toBe('返回总览后提出的新根问题')

    const gate = host.generation.hold('answer-initial')
    await clickTestId('root-question-submit')
    await gate.waitForCall()
    expect(host.generation.calls[0]?.request).toMatchObject({
      task: 'answer-initial',
      input: { question: '返回总览后提出的新根问题' },
    })
    await actAndWait(async () => {
      gate.complete({
        markdown: 'NODE_RETURN_ROOT_ANS：返回总览提交的新根回答。',
        concepts: [],
        suggestedQuestions: [],
      })
    })

    expect(screen.getByTestId('node-current-question').textContent).toBe('返回总览后提出的新根问题')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('NODE_RETURN_ROOT_ANS')
    expect(screen.queryByTestId('root-question-input')).toBeNull()
    await clickTestId('nav-overview')
    expect((screen.getByTestId('root-question-input') as HTMLTextAreaElement).value).toBe('')
  })

  it('新 IA 各主要页面都不产生重复 testid', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    expect(duplicateTestIds()).toEqual([])
    await clickTestId('nav-toggle')
    expect(duplicateTestIds()).toEqual([])
    await clickTestId('nav-threads')
    expect(duplicateTestIds()).toEqual([])
    await clickTestId('tree-open-tree-1')
    expect(duplicateTestIds()).toEqual([])
    await clickTestId('node-back-to-threads')
    expect(duplicateTestIds()).toEqual([])
    for (const [testId, view] of [
      ['nav-topics', 'topics'],
      ['nav-data', 'data'],
      ['nav-due', 'review-center'],
      ['nav-unresolved', 'unresolved'],
      ['nav-blind-result', 'blind-result'],
      ['nav-overview', 'overview'],
    ] as const) {
      await clickTestId(testId)
      expect(screen.getByTestId('learning-page').dataset.view).toBe(view)
      expect(duplicateTestIds()).toEqual([])
    }
    await clickTestId('nav-blind-start')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('blind-select')
    expect(duplicateTestIds()).toEqual([])
    await clickTestId('blind-back')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    await host.close()
  })
})

describe('补充回归：DSH 原生外壳、info popover 与精简说明', () => {
  it('首页 info 图标展示学习说明与概况，保留计数 DOM，并支持 Escape、外部点击与再次点击关闭', async () => {
    const host = await createSystemHost({
      initial: homeInfoData(),
      now: '2026-01-10T04:00:00.000Z',
    })
    await openPage(host, { timeZone: SHANGHAI })

    const overview = screen.getByTestId('overview-view')
    expect(screen.getByRole('heading', { name: '学习总览' })).toBeTruthy()
    expect(overview.querySelector('.dsh-learning-hero-title')).toBeNull()
    expect(overview.querySelector('.dsh-learning-hero-lead')).toBeNull()
    expect(overview.querySelector('.dsh-learning-home-quick')).toBeNull()
    expect(overview.querySelector('.dsh-learning-home-meta')).toBeNull()
    expect(overview.textContent).not.toContain('今天，想弄懂什么？')
    expect(overview.textContent).not.toContain('从一个根问题出发')
    expect(overview.textContent).not.toContain('继续学习')

    // 计数与空态 testid 在 popover 关闭时就保留在 DOM 中。
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('2')
    expect(screen.getByTestId('overview-due-count').textContent).toBe('2')
    expect(screen.getByTestId('overview-queue-count').textContent).toBe('3')
    expect(screen.getByTestId('overview-blind-candidate-count').textContent).toBe('3')
    expect(screen.getByTestId('overview-tree-count').textContent).toBe('4')
    expect(screen.getByTestId('overview-blind-count').textContent).toBe('2 / 3')
    expect(screen.getByTestId('overview-latest-blind').textContent).toContain('2 / 3')
    expect(screen.getByTestId('overview-empty').hasAttribute('hidden')).toBe(true)

    const recentList = screen.getByTestId('home-tree-list')
    expect(recentList.querySelectorAll('li')).toHaveLength(3)
    expect(
      Array.from(recentList.querySelectorAll('[data-testid^="home-tree-"]')).map((item) =>
        item.getAttribute('data-testid'),
      ),
    ).toEqual(['home-tree-tree-1', 'home-tree-tree-2', 'home-tree-tree-3'])
    expect(screen.getByTestId('home-tree-tree-1').textContent).toContain('根问题一')
    expect(screen.queryByTestId('home-tree-tree-4')).toBeNull()
    const allThreads = screen.getByTestId('home-all-threads')
    expect(allThreads.textContent).toContain('全部学习脉络')

    const trigger = screen.getByTestId('home-info-button')
    const panel = screen.getByTestId('home-info-panel')
    const styleText = Array.from(document.querySelectorAll('style'))
      .map((style) => style.textContent ?? '')
      .join('\n')
    // 整张输入卡的聚焦环只由 textarea 触发；点击 info 按钮不应点亮整卡。
    expect(styleText).not.toContain('.dsh-learning-hero-form:focus-within')
    expect(styleText).toContain('.dsh-learning-hero-form:has(.dsh-learning-hero-input:focus)')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.hasAttribute('hidden')).toBe(true)

    await clickTestId('home-info-button')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(panel.hasAttribute('hidden')).toBe(false)
    expect(panel.getAttribute('role')).toBe('dialog')
    expect(panel.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(panel)
    const infoText = panel.textContent ?? ''
    expect(infoText).toContain('输入问题后，AI 回答并建立学习脉络。')
    expect(infoText).toContain('在回答中选中文字可以继续追问。')
    expect(infoText).toContain('未解问题指尚未理解的节点')
    expect(infoText).toContain('Ctrl/Cmd + Enter')
    expect(infoText).toContain('学习概况')
    expect(infoText).not.toContain('锚点来源')

    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(panel.hasAttribute('hidden')).toBe(true)
    expect(document.activeElement).toBe(trigger)

    await clickTestId('home-info-button')
    expect(panel.hasAttribute('hidden')).toBe(false)
    await actAndWait(() => {
      fireEvent.mouseDown(document.body)
    })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(panel.hasAttribute('hidden')).toBe(true)

    await clickTestId('home-info-button')
    expect(panel.hasAttribute('hidden')).toBe(false)
    await clickTestId('home-info-button')
    expect(panel.hasAttribute('hidden')).toBe(true)
    expect(document.activeElement).toBe(trigger)

    // 最近学习脉络可直接进入节点；「全部学习脉络」进入学习脉络页并列出全部四条。
    await clickTestId('home-tree-tree-1')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe('根问题一')
    await clickTestId('nav-overview')
    await clickTestId('home-all-threads')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('threads')
    expect(screen.getByTestId('threads-view')).toBeTruthy()
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('false')
    expect(within(screen.getByTestId('tree-list')).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByTestId('tree-open-tree-4')).toBeTruthy()
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe('根问题一')
    await host.close()
  })

  it('空数据首页不渲染最近列表，info 概况显示空态与零计数', async () => {
    const host = await createSystemHost({ now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    expect(screen.queryByTestId('home-tree-list')).toBeNull()
    expect(screen.getByTestId('home-tree-empty').textContent).toContain('还没有学习脉络。')
    expect(screen.getByTestId('home-tree-empty').closest('section')?.getAttribute('aria-label')).toBe(
      '最近学习脉络',
    )
    expect(screen.getByTestId('home-all-threads').textContent).toContain('全部学习脉络')
    expect(screen.getByTestId('learning-nav')).toBeTruthy()
    expect(screen.getByTestId('overview-empty').hasAttribute('hidden')).toBe(false)
    expect(screen.getByTestId('overview-tree-count').textContent).toBe('0')
    expect(screen.getByTestId('overview-blind-count').textContent).toBe('—')
    expect(screen.getByTestId('overview-latest-blind').textContent).toBe('—')

    await clickTestId('home-info-button')
    const panel = screen.getByTestId('home-info-panel')
    expect(panel.hasAttribute('hidden')).toBe(false)
    expect(panel.textContent).toContain('还没有学习记录。')
    expect(panel.textContent).not.toContain('继续学习')
    await clickTestId('home-info-button')
    await host.close()
  })

  it('回答工具栏的 info 图标说明操作，节点来源只保留锚点与父节点', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId('tree-node-node-a1')

    const source = screen.getByTestId('node-source')
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('V2_ONLY')
    expect(screen.getByTestId('node-source-parent-question').textContent).toBe('A 问题')
    expect(screen.getByTestId('node-open-parent')).toBeTruthy()
    expect(source.textContent).toContain('来源父节点')
    expect(source.textContent).not.toContain('锚点来源')
    expect(source.textContent).not.toContain('锚定回答版本')
    expect(source.textContent).not.toContain('活动回答')

    const trigger = screen.getByTestId('answer-help-button')
    const panel = screen.getByTestId('answer-help-panel')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(panel.hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('answer-toolbar').textContent).not.toContain('选中文字后点击')

    await clickTestId('answer-help-button')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(panel.hasAttribute('hidden')).toBe(false)
    expect(panel.textContent).toContain('选中回答文字后点击「追问」或「图示解释」')
    expect(panel.textContent).toContain('建议追问只填入问题，不自动提交')

    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(panel.hasAttribute('hidden')).toBe(true)

    await clickTestId('answer-help-button')
    await actAndWait(() => {
      fireEvent.mouseDown(document.body)
    })
    expect(panel.hasAttribute('hidden')).toBe(true)
    await host.close()
  })

  it('专注视图顶栏用 info 图标代替副标题，Escape 只关闭说明不退出复习会话', async () => {
    const host = await createSystemHost({
      initial: homeInfoData(),
      now: '2026-01-10T04:00:00.000Z',
    })
    await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-toggle')
    await clickTestId('nav-due')
    await clickTestId('due-open-q-1')

    expect(screen.getByTestId('learning-page').dataset.focused).toBe('true')
    expect(screen.getByTestId('review-session-view')).toBeTruthy()
    expect(screen.getByRole('heading', { name: '到期复习' })).toBeTruthy()
    expect(document.querySelector('.dsh-learning-focus-sub')).toBeNull()
    expect(screen.queryByTestId('nav-toggle')).toBeNull()
    expect(screen.queryByTestId('refresh-button')).toBeNull()

    const trigger = screen.getByTestId('focus-info-button')
    const panel = screen.getByTestId('focus-info-panel')
    expect(panel.hasAttribute('hidden')).toBe(true)
    await clickTestId('focus-info-button')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(panel.hasAttribute('hidden')).toBe(false)
    expect(panel.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(panel)
    expect(panel.textContent).toContain('先独立回忆并作答')
    expect(panel.textContent).toContain('无法回忆')

    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(panel.hasAttribute('hidden')).toBe(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger)
    expect(screen.getByTestId('learning-page').dataset.view).toBe('review-session')
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('false')

    await clickTestId('focus-info-button')
    expect(panel.hasAttribute('hidden')).toBe(false)
    await actAndWait(() => {
      fireEvent.mouseDown(document.body)
    })
    expect(panel.hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('learning-page').dataset.view).toBe('review-session')
    await host.close()
  })
})

function duplicateTestIds(): string[] {
  const testIds = Array.from(document.querySelectorAll<HTMLElement>('[data-testid]')).map(
    (element) => element.getAttribute('data-testid') ?? '',
  )
  return testIds.filter((testId, index) => testIds.indexOf(testId) !== index)
}
