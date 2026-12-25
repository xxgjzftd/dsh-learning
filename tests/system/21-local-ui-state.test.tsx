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

describe('补充回归：首页单输入、学习目录抽屉与默认收起的辅助区', () => {
  it('总览保持单输入 hero，目录与辅助区默认收起且保留全部控件与节点', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    expect(screen.queryByTestId('overview-guide')).toBeNull()
    expect(screen.getByTestId('overview-view').textContent).not.toContain('学习路径')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByTestId('learning-nav')).toBeTruthy()

    await clickTestId('nav-toggle')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('false')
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

describe('补充回归：首页 hero 与学习目录抽屉', () => {
  it('首页只呈现一个根问题输入与 info 图标，并可直接提交进入节点页', async () => {
    const host = await createSystemHost({ now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    expect(screen.getByRole('heading', { name: '学习总览' })).toBeTruthy()
    const overview = screen.getByTestId('overview-view')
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
    expect(screen.getByTestId('overview-empty')).toBeTruthy()
    expect(screen.getByLabelText('根问题').getAttribute('placeholder')).toBe('输入你想弄懂的问题…')
    expect(screen.getByTestId('home-info-button').getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByTestId('home-info-panel').hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expect(document.querySelectorAll('[data-testid="root-question-input"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-testid="root-question-submit"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-testid="home-tree-list"]')).toHaveLength(0)

    const gate = host.generation.hold('answer-initial')
    await typeInto(screen.getByLabelText('根问题'), '为什么 TCP 需要三次握手？')
    await clickTestId('root-question-submit')
    await gate.waitForCall()
    expect(screen.getByTestId('root-question-submit').textContent).toBe('生成中')
    expect(screen.getByTestId('root-question-submit').getAttribute('aria-label')).toBe('开始追问')
    expect(screen.getByTestId('root-question-submit').getAttribute('aria-busy')).toBe('true')
    await actAndWait(async () => {
      gate.complete({
        markdown: 'HERO_ROOT_ANS：三次握手确认双方的收发能力。',
        concepts: [],
        suggestedQuestions: [],
      })
    })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe('为什么 TCP 需要三次握手？')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('HERO_ROOT_ANS')
    expect(document.querySelectorAll('[data-testid="root-question-input"]')).toHaveLength(1)
    expect((screen.getByTestId('root-question-input') as HTMLTextAreaElement).value).toBe('')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    await host.close()
  })

  it('目录关闭时保留导航 DOM，切换按钮、关闭按钮、遮罩与 Escape 都能开关目录', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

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
    expect(within(layer).getByTestId('tree-list')).toBeTruthy()

    await clickTestId('nav-toggle')
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(layer.getAttribute('data-open')).toBe('true')
    expect(layer.hasAttribute('hidden')).toBe(false)
    expect(screen.getByRole('dialog', { name: '学习目录' })).toBeTruthy()
    // 首页由 hero 输入承担提问，抽屉不重复渲染根问题输入。
    expect(document.querySelectorAll('[data-testid="root-question-input"]')).toHaveLength(1)
    expect(within(screen.getByTestId('learning-nav')).queryByTestId('root-question-input')).toBeNull()

    await clickTestId('nav-close')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(layer.getAttribute('data-open')).toBe('false')
    expect(layer.hasAttribute('hidden')).toBe(true)

    await clickTestId('nav-toggle')
    await clickTestId('drawer-scrim')
    expect(layer.hasAttribute('hidden')).toBe(true)

    await clickTestId('nav-toggle')
    await actAndWait(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(layer.hasAttribute('hidden')).toBe(true)
    await host.close()
  })

  it('抽屉内 tree-open 切换视图并自动收起，视图变化也会收起目录', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })

    await clickTestId('nav-toggle')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe('R 根问题')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('false')

    await clickTestId('nav-toggle')
    await actAndWait(() => {
      page.actions.showUnresolved()
    })
    expect(screen.getByTestId('learning-page').dataset.view).toBe('unresolved')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)

    await clickTestId('nav-toggle')
    await clickTestId('nav-overview')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    await host.close()
  })

  it('节点视图不重复 hero 输入，抽屉内的根问题表单仍可用并能提交新根问题', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    await clickTestId('nav-toggle')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-view')).toBeTruthy()
    expect(screen.queryByTestId('overview-view')).toBeNull()
    expect(document.querySelectorAll('[data-testid="root-question-input"]')).toHaveLength(1)

    await clickTestId('nav-toggle')
    const drawer = screen.getByTestId('learning-drawer')
    const input = within(drawer).getByTestId('root-question-input')
    expect(screen.getByLabelText('根问题')).toBe(input)
    await typeInto(input, '从节点抽屉提出的新根问题')
    expect((input as HTMLTextAreaElement).value).toBe('从节点抽屉提出的新根问题')

    const gate = host.generation.hold('answer-initial')
    await clickTestId('root-question-submit')
    await gate.waitForCall()
    expect(host.generation.calls[0]?.request).toMatchObject({
      task: 'answer-initial',
      input: { question: '从节点抽屉提出的新根问题' },
    })
    await actAndWait(async () => {
      gate.complete({
        markdown: 'NODE_DRAWER_ROOT_ANS：抽屉提交的新根回答。',
        concepts: [],
        suggestedQuestions: [],
      })
    })

    expect(screen.getByTestId('node-current-question').textContent).toBe('从节点抽屉提出的新根问题')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('NODE_DRAWER_ROOT_ANS')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    await host.close()
  })

  it('首页与节点视图都不产生重复 testid', async () => {
    const host = await createSystemHost({ initial: uiData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    expect(duplicateTestIds()).toEqual([])
    await clickTestId('nav-toggle')
    expect(duplicateTestIds()).toEqual([])
    await clickTestId('tree-open-tree-1')
    expect(duplicateTestIds()).toEqual([])
    await clickTestId('nav-toggle')
    expect(duplicateTestIds()).toEqual([])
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
    expect(screen.getByTestId('home-tree-tree-1').textContent).toContain('根问题一')
    expect(screen.queryByTestId('home-tree-tree-4')).toBeNull()
    const allTrees = screen.getByTestId('home-all-trees')
    expect(allTrees.textContent).toBe('')
    expect(allTrees.getAttribute('aria-label')).toBe('打开全部追问树')

    const trigger = screen.getByTestId('home-info-button')
    const panel = screen.getByTestId('home-info-panel')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.hasAttribute('hidden')).toBe(true)

    await clickTestId('home-info-button')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(panel.hasAttribute('hidden')).toBe(false)
    expect(panel.getAttribute('role')).toBe('dialog')
    const infoText = panel.textContent ?? ''
    expect(infoText).toContain('输入问题后，AI 回答并建立追问树。')
    expect(infoText).toContain('在回答中选中文字可以继续追问。')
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

    // 图标按钮打开学习目录，最近列表可直接进入节点。
    await clickTestId('home-all-trees')
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(false)
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('true')
    await clickTestId('nav-close')
    await clickTestId('home-tree-tree-1')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe('根问题一')
    await host.close()
  })

  it('空数据首页不渲染最近列表，info 概况显示空态与零计数', async () => {
    const host = await createSystemHost({ now: '2026-01-10T04:00:00.000Z' })
    await openPage(host, { timeZone: SHANGHAI })

    expect(screen.queryByTestId('home-tree-list')).toBeNull()
    expect(document.querySelector('.dsh-learning-home-secondary')).toBeNull()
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
