import { describe, expect, it } from 'vitest'
import {
  collectDiagramTextEntries,
  extractNumericTokens,
  type DiagramSpec,
} from '../../src/shared'
import {
  answer,
  dataOf,
  makeNode,
  makeTree,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  click,
  clickTestId,
  openPage,
  screen,
  selectAnswerText,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

const ROOT = 'node-n'
const NODE_QUESTION = '节点 N 的问题'

function diagramData(answerMarkdown: string, question = NODE_QUESTION) {
  return dataOf({
    trees: [makeTree('tree-1', ROOT)],
    nodes: [
      makeNode({
        id: ROOT,
        question,
        answers: [answer('ans-n', answerMarkdown)],
      }),
    ],
  })
}

const COMPARE_SPEC: DiagramSpec = {
  kind: 'comparison',
  title: 'FIG_TITLE_COMPARE',
  description: 'FIG_DESC_COMPARE',
  sourceQuotes: ['ANSWER_MARK'],
  columns: ['列一', '列二'],
  rows: [
    { label: '行一', cells: ['甲', '乙'] },
    { label: '行二', cells: ['丙', '丁'] },
  ],
}

const FLOW_SPEC: DiagramSpec = {
  kind: 'flow',
  title: 'FIG_TITLE_FLOW',
  description: 'FIG_DESC_FLOW',
  sourceQuotes: ['ANSWER_MARK'],
  startId: 'f1',
  nodes: [
    { id: 'f1', label: '开始节点' },
    { id: 'f2', label: '结束节点' },
  ],
  edges: [{ id: 'fe1', from: 'f1', to: 'f2', label: '执行顺序' }],
}

const STATE_SPEC: DiagramSpec = {
  kind: 'state_machine',
  title: 'FIG_TITLE_STATE',
  description: 'FIG_DESC_STATE',
  sourceQuotes: ['ANSWER_MARK'],
  initialStateId: 's1',
  finalStateIds: ['s2'],
  states: [
    { id: 's1', label: '初始状态' },
    { id: 's2', label: '终态' },
  ],
  transitions: [{ id: 'st1', from: 's1', to: 's2', label: '迁移动作' }],
}

const SEQUENCE_SPEC: DiagramSpec = {
  kind: 'sequence',
  title: 'FIG_TITLE_SEQ',
  description: 'FIG_DESC_SEQ',
  sourceQuotes: ['ANSWER_MARK'],
  participants: [
    { id: 'p1', label: '参与者甲' },
    { id: 'p2', label: '参与者乙' },
  ],
  messages: [
    { id: 'm1', from: 'p1', to: 'p2', label: '消息一' },
    { id: 'm2', from: 'p2', to: 'p1', label: '消息二' },
  ],
}

const CONCEPT_SPEC: DiagramSpec = {
  kind: 'concept_map',
  title: 'FIG_TITLE_MAP',
  description: 'FIG_DESC_MAP',
  sourceQuotes: ['ANSWER_MARK'],
  nodes: [
    { id: 'c1', label: '概念甲' },
    { id: 'c2', label: '概念乙' },
  ],
  relations: [{ id: 'cr1', from: 'c1', to: 'c2', label: '关系甲' }],
}

function diagramIds(page: { state(): import('../../src/client/contracts').LearningClientState }): string[] {
  return activeDiagrams(page).map((diagram) => diagram.id)
}

function activeDiagrams(page: {
  state(): import('../../src/client/contracts').LearningClientState
}): import('../../src/shared').DiagramRecord[] {
  const node = page.state().snapshot?.data.nodes[0]
  if (node === undefined) {
    return []
  }
  return node.answers.find((answer) => answer.id === node.activeAnswerVersionId)?.diagrams ?? []
}

function diagramSpecOf(
  page: { state(): import('../../src/client/contracts').LearningClientState },
  index: number,
): DiagramSpec | undefined {
  return activeDiagrams(page)[index]?.spec
}

describe('S-010 五类图示、标题说明与折叠', () => {
  it('依次生成五类图示并核对结构，折叠与展开不影响原回答', async () => {
    const host = await createSystemHost({ initial: diagramData('ANSWER_MARK：用于图示的正文。') })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_MARK')

    host.generation
      .reply('diagram', { applicable: true, spec: COMPARE_SPEC })
      .reply('diagram', { applicable: true, spec: FLOW_SPEC })
      .reply('diagram', { applicable: true, spec: STATE_SPEC })
      .reply('diagram', { applicable: true, spec: SEQUENCE_SPEC })
      .reply('diagram', { applicable: true, spec: CONCEPT_SPEC })

    for (let index = 0; index < 5; index += 1) {
      await clickTestId('diagram-button')
      await waitUntil(() => {
        expect(diagramIds(page)).toHaveLength(index + 1)
      })
    }
    expect(host.generation.callsFor('diagram')).toHaveLength(5)
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_MARK')

    const ids = diagramIds(page)
    expect(ids).toHaveLength(5)

    // 对比表：列标题与行标题。
    const compare = screen.getByTestId(`answer-diagram-${ids[0]}`)
    expect(compare.textContent).toContain('FIG_TITLE_COMPARE')
    expect(compare.textContent).toContain('FIG_DESC_COMPARE')
    expect(compare.textContent).toContain(NODE_QUESTION)
    const table = within(compare).getByRole('table', { name: 'FIG_TITLE_COMPARE' })
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      '列一',
      '列二',
    ])
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      '行一',
      '行二',
    ])
    expect(within(table).getByText('甲')).toBeTruthy()
    expect(within(table).getByText('丁')).toBeTruthy()

    // 流程图：节点与有向边。
    const flow = screen.getByTestId(`answer-diagram-${ids[1]}`)
    expect(flow.textContent).toContain('FIG_TITLE_FLOW')
    expect(flow.textContent).toContain('FIG_DESC_FLOW')
    expect(flow.textContent).toContain(NODE_QUESTION)
    const flowSvg = within(flow).getByRole('img', { name: 'FIG_TITLE_FLOW' })
    expect(flowSvg.getAttribute('data-diagram-kind')).toBe('flow')
    const flowNodes = Array.from(flowSvg.querySelectorAll('.dsh-learning-diagram-node'))
    expect(
      flowNodes.map(
        (node) => node.querySelector('.dsh-learning-diagram-node-label')?.textContent,
      ),
    ).toEqual(['开始节点', '结束节点'])
    const flowEdges = Array.from(flowSvg.querySelectorAll('.dsh-learning-diagram-edge'))
    expect(flowEdges).toHaveLength(1)
    expect(flowEdges[0]?.getAttribute('data-edge-from')).toBe('f1')
    expect(flowEdges[0]?.getAttribute('data-edge-to')).toBe('f2')
    expect(flowSvg.textContent).toContain('执行顺序')

    // 状态机：初始状态、终态与迁移。
    const state = screen.getByTestId(`answer-diagram-${ids[2]}`)
    const stateSvg = within(state).getByRole('img', { name: 'FIG_TITLE_STATE' })
    expect(stateSvg.getAttribute('data-diagram-kind')).toBe('state_machine')
    expect(state.textContent).toContain('FIG_DESC_STATE')
    expect(state.textContent).toContain(NODE_QUESTION)
    const initial = stateSvg.querySelector('[data-node-state~="initial"]')
    const final = stateSvg.querySelector('[data-node-state~="final"]')
    expect(initial?.textContent).toContain('初始状态')
    expect(final?.textContent).toContain('终态')
    const transitions = Array.from(stateSvg.querySelectorAll('.dsh-learning-diagram-edge'))
    expect(transitions).toHaveLength(1)
    expect(transitions[0]?.getAttribute('data-edge-from')).toBe('s1')
    expect(transitions[0]?.getAttribute('data-edge-to')).toBe('s2')
    expect(stateSvg.textContent).toContain('迁移动作')

    // 时序图：参与者与消息顺序。
    const sequence = screen.getByTestId(`answer-diagram-${ids[3]}`)
    const sequenceSvg = within(sequence).getByRole('img', { name: 'FIG_TITLE_SEQ' })
    expect(sequenceSvg.getAttribute('data-diagram-kind')).toBe('sequence')
    expect(sequence.textContent).toContain('FIG_DESC_SEQ')
    expect(
      Array.from(sequenceSvg.querySelectorAll('.dsh-learning-diagram-participant')).map((item) =>
        item.textContent,
      ),
    ).toEqual(['参与者甲', '参与者乙'])
    const messages = Array.from(sequenceSvg.querySelectorAll('.dsh-learning-diagram-message'))
    expect(messages.map((item) => item.getAttribute('data-message-from'))).toEqual(['p1', 'p2'])
    expect(messages.map((item) => item.getAttribute('data-message-to'))).toEqual(['p2', 'p1'])
    expect(sequenceSvg.textContent).toContain('消息一')
    expect(sequenceSvg.textContent).toContain('消息二')

    // 概念关系图：节点与带标签的关系。
    const concept = screen.getByTestId(`answer-diagram-${ids[4]}`)
    const conceptSvg = within(concept).getByRole('img', { name: 'FIG_TITLE_MAP' })
    expect(conceptSvg.getAttribute('data-diagram-kind')).toBe('concept_map')
    expect(concept.textContent).toContain('FIG_DESC_MAP')
    expect(
      Array.from(conceptSvg.querySelectorAll('.dsh-learning-diagram-node')).map(
        (item) => item.textContent,
      ),
    ).toEqual(['概念甲', '概念乙'])
    const relations = Array.from(conceptSvg.querySelectorAll('.dsh-learning-diagram-edge'))
    expect(relations).toHaveLength(1)
    expect(relations[0]?.getAttribute('data-edge-from')).toBe('c1')
    expect(relations[0]?.getAttribute('data-edge-to')).toBe('c2')
    expect(conceptSvg.textContent).toContain('关系甲')
    expect(conceptSvg.querySelectorAll('.dsh-learning-diagram-edge-label')).toHaveLength(1)

    // 折叠对比表：表格收起，原回答仍显示。再次展开恢复。
    const compareContainer = screen.getByTestId(`answer-diagram-${ids[0]}`)
    await click(within(compareContainer).getByRole('button', { name: '折叠图示' }), '折叠图示')
    expect(within(compareContainer).queryByRole('table')).toBeNull()
    expect(compareContainer.querySelector('.dsh-learning-diagram-scroll')).toBeNull()
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_MARK')
    await click(within(compareContainer).getByRole('button', { name: '展开图示' }), '展开图示')
    expect(within(compareContainer).getByRole('table', { name: 'FIG_TITLE_COMPARE' })).toBeTruthy()
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_MARK')

    // 逐张折叠后重新展开其余图示：全部恢复显示，原回答未被替换。
    for (const id of ids) {
      const container = screen.getByTestId(`answer-diagram-${id}`)
      const toggle = within(container).getByRole('button', { name: '折叠图示' })
      await click(toggle, '折叠图示')
    }
    for (const id of ids) {
      expect(screen.getByTestId(`answer-diagram-${id}`).querySelector('.dsh-learning-diagram-scroll')).toBeNull()
    }
    for (const id of ids) {
      const container = screen.getByTestId(`answer-diagram-${id}`)
      await click(within(container).getByRole('button', { name: '展开图示' }), '展开图示')
    }
    for (const id of ids) {
      expect(
        screen.getByTestId(`answer-diagram-${id}`).querySelector('.dsh-learning-diagram-scroll'),
      ).not.toBeNull()
    }
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_MARK')
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    expect(diagramIds(page)).toHaveLength(5)
    expect(page.state().snapshot?.data.nodes[0]?.answers[0]?.diagrams).toHaveLength(5)

    await host.close()
  })
})

describe('S-011 图示适用性、类型限制与概念关系图标签', () => {
  const validConcept: DiagramSpec = {
    kind: 'concept_map',
    title: '缓存更新关系图',
    description: '先写数据库，再删除缓存。',
    sourceQuotes: ['ANSWER_KEEP'],
    nodes: [
      { id: 'c1', label: '写数据库' },
      { id: 'c2', label: '删除缓存' },
    ],
    relations: [{ id: 'r1', from: 'c1', to: 'c2', label: '先执行' }],
  }

  it('不适用为成功说明，校验失败可重试，合法重试后只增加一条带标签的关系图', async () => {
    const host = await createSystemHost({ initial: diagramData('ANSWER_KEEP：原回答一直保留。') })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')

    // 1. 不适用：显示说明，不写图示记录，原回答保留。
    host.generation.reply('diagram', { applicable: false, reason: 'REASON_NOT_SUITABLE' })
    await clickTestId('diagram-button')
    expect(screen.getByTestId('diagram-notice').textContent).toContain('REASON_NOT_SUITABLE')
    expect(screen.getByTestId('diagram-notice').textContent).toContain('未生成图示')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_KEEP')
    expect(screen.queryByTestId('answer-diagrams')).toBeNull()
    expect(diagramIds(page)).toHaveLength(0)
    expect(screen.queryByTestId('generation-banner')).toBeNull()

    // 2. 非法类型：模型输出校验失败，不渲染、不保存，可重试。
    host.generation.fail('diagram', 'MODEL_OUTPUT_INVALID', {
      message: '模型输出的图示未通过校验，请重试。',
    })
    await clickTestId('diagram-button')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    expect(screen.getByTestId('generation-banner').dataset.task).toBe('diagram')
    expect(screen.getByTestId('generation-error').textContent).toContain('失败')
    expect(screen.getByTestId('generation-error').textContent).not.toContain('PROVIDER')
    expect(screen.getByTestId('generation-banner').textContent).toContain('校验')
    expect(within(screen.getByTestId('generation-banner')).getByRole('button', { name: '重试' })).toBeTruthy()
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_KEEP')
    expect(diagramIds(page)).toHaveLength(0)
    expect(screen.queryByTestId('answer-diagrams')).toBeNull()

    // 3. 空关系标签：再次请求仍校验失败，不保存。
    host.generation.fail('diagram', 'MODEL_OUTPUT_INVALID', {
      message: '模型输出的图示未通过校验，请重试。',
    })
    await clickTestId('diagram-button')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    expect(diagramIds(page)).toHaveLength(0)
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_KEEP')

    // 4. 重试成功：只增加 1 条图示，节点与关系标签均可见且没有无标签关系。
    host.generation.reply('diagram', { applicable: true, spec: validConcept })
    await click(within(screen.getByTestId('generation-banner')).getByRole('button', { name: '重试' }), '重试')
    await waitUntil(() => {
      expect(diagramIds(page)).toHaveLength(1)
    })
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_KEEP')
    const container = screen.getByTestId(`answer-diagram-${diagramIds(page)[0]}`)
    const svg = within(container).getByRole('img', { name: '缓存更新关系图' })
    expect(Array.from(svg.querySelectorAll('.dsh-learning-diagram-node')).map((node) => node.textContent)).toEqual([
      '写数据库',
      '删除缓存',
    ])
    const edges = Array.from(svg.querySelectorAll('.dsh-learning-diagram-edge'))
    expect(edges).toHaveLength(1)
    const relationLabels = Array.from(svg.querySelectorAll('.dsh-learning-diagram-edge-label'))
    expect(relationLabels).toHaveLength(edges.length)
    for (const label of relationLabels) {
      expect((label.textContent ?? '').trim().length).toBeGreaterThan(0)
    }
    expect(svg.textContent).toContain('先执行')
    // 生成映射属于生成服务：自动修复至多一次与空关系标签拦截由 host generation 单测覆盖。
    expect(host.generation.callsFor('diagram')).toHaveLength(4)
    expect(host.archive.buildCalls).toBe(0)

    await host.close()
  })
})

describe('S-012 图示焦点、来源引文与数值约束', () => {
  const question = '每次超时 5 秒，最多重试 2 次，总等待上限是多少？'
  const activeAnswer = '单次超时为 5 秒。每次重试都重新计时。最坏情况下等待 15 秒。'
  const focusSentence = '单次超时为 5 秒。'

  const wholeSpec: DiagramSpec = {
    kind: 'flow',
    title: '超时重试流程',
    description: '展示单次超时与重试等待的顺序。',
    sourceQuotes: ['单次超时为 5 秒。', '最多重试 2 次'],
    startId: 'f1',
    nodes: [
      { id: 'f1', label: '单次超时 5 秒' },
      { id: 'f2', label: '重试 2 次' },
      { id: 'f3', label: '总等待 15 秒' },
    ],
    edges: [
      { id: 'e1', from: 'f1', to: 'f2', label: '超时后重试' },
      { id: 'e2', from: 'f2', to: 'f3', label: '全部重试耗尽' },
    ],
  }

  const focusedSpec: DiagramSpec = {
    kind: 'flow',
    title: '选中句焦点流程',
    description: '只依据选中句生成。',
    sourceQuotes: [focusSentence],
    startId: 'q1',
    nodes: [
      { id: 'q1', label: '单次超时为 5 秒。' },
      { id: 'q2', label: '确认超时' },
    ],
    edges: [{ id: 'qe1', from: 'q1', to: 'q2', label: '检查超时' }],
  }

  function tokensOf(spec: DiagramSpec): string[] {
    const tokens = new Set<string>()
    for (const entry of collectDiagramTextEntries(spec)) {
      for (const token of extractNumericTokens(entry.text)) {
        tokens.add(token)
      }
    }
    return [...tokens].sort()
  }

  it('整段与选中句图示只引用活动回答，旧版数值不进入新图；校验失败后重试保留既有图示', async () => {
    const oldAnswer = answer('ans-v1', 'OLD_DIAGRAM_SENTENCE：旧回答认为需要 6 秒。')
    const currentAnswer = answer('ans-v2', activeAnswer, { kind: 'reexplanation' })
    const host = await createSystemHost({
      initial: dataOf({
        trees: [makeTree('tree-1', ROOT)],
        nodes: [
          makeNode({
            id: ROOT,
            question,
            answers: [oldAnswer, currentAnswer],
            activeAnswerVersionId: 'ans-v2',
          }),
        ],
      }),
    })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('单次超时为 5 秒')

    // 1. 未选中文本：针对整段回答生成，包含 5、2、15，不出现旧回答的 6。
    host.generation.reply('diagram', { applicable: true, spec: wholeSpec })
    await clickTestId('diagram-button')
    await waitUntil(() => {
      expect(diagramIds(page)).toHaveLength(1)
    })
    const firstCall = host.generation.calls[0]?.request
    expect(firstCall).toMatchObject({
      task: 'diagram',
      input: { nodeId: ROOT, answerVersionId: 'ans-v2', focus: null },
    })
    expect(JSON.stringify(firstCall)).not.toContain('OLD_DIAGRAM_SENTENCE')
    expect(JSON.stringify(firstCall)).not.toContain('ans-v1')
    const firstSpec = diagramSpecOf(page, 0)
    expect(firstSpec && tokensOf(firstSpec)).toEqual(['15', '2', '5'])
    expect(JSON.stringify(firstSpec)).not.toContain('OLD_DIAGRAM_SENTENCE')
    const firstContainer = screen.getByTestId(`answer-diagram-${diagramIds(page)[0]}`)
    const firstVisual = firstContainer.querySelector('.dsh-learning-diagram-scroll')
    expect(firstVisual?.textContent).toContain('5')
    expect(firstVisual?.textContent).toContain('2')
    expect(firstVisual?.textContent).toContain('15')
    expect(firstVisual?.textContent).not.toContain('6')
    expect(firstVisual?.textContent).not.toContain('OLD_DIAGRAM_SENTENCE')
    expect(firstContainer.querySelector('.dsh-learning-diagram-focus')).toBeNull()

    // 2. 选中句子后生成：焦点为该句，规格只含 5。既有图示保留。
    selectAnswerText(screen.getByTestId('answer-markdown'), focusSentence)
    host.generation.reply('diagram', { applicable: true, spec: focusedSpec })
    await clickTestId('diagram-button')
    await waitUntil(() => {
      expect(diagramIds(page)).toHaveLength(2)
    })
    const secondCall = host.generation.calls[1]?.request
    expect(secondCall).toMatchObject({
      task: 'diagram',
      input: { nodeId: ROOT, answerVersionId: 'ans-v2', focus: { quote: focusSentence } },
    })
    const secondSpec = diagramSpecOf(page, 1)
    expect(secondSpec && tokensOf(secondSpec)).toEqual(['5'])
    expect(JSON.stringify(secondSpec)).not.toContain('OLD_DIAGRAM_SENTENCE')
    const secondContainer = screen.getByTestId(`answer-diagram-${diagramIds(page)[1]}`)
    expect(secondContainer.querySelector('.dsh-learning-diagram-focus')?.textContent).toContain(
      focusSentence,
    )
    const secondVisual = secondContainer.querySelector('.dsh-learning-diagram-scroll')
    expect(secondVisual?.textContent).toContain('5')
    const secondVisibleLabels = Array.from(
      secondVisual?.querySelectorAll(
        '.dsh-learning-diagram-node-label, .dsh-learning-diagram-edge-label',
      ) ?? [],
    )
      .map((element) => element.textContent ?? '')
      .join(' ')
    expect(new Set(extractNumericTokens(secondVisibleLabels))).toEqual(new Set(['5']))
    expect(secondVisual?.textContent).not.toContain('OLD_DIAGRAM_SENTENCE')
    expect(screen.getByTestId('answer-markdown').textContent).toContain(
      '最坏情况下等待 15 秒。',
    )
    expect(diagramIds(page)).toHaveLength(2)

    // 3. 再次对同一句请求（模型输出含 7，校验失败）：不新增图示，原回答与已有图示不变。
    selectAnswerText(screen.getByTestId('answer-markdown'), focusSentence)
    host.generation.fail('diagram', 'MODEL_OUTPUT_INVALID', {
      message: '模型输出的图示未通过校验，请重试。',
    })
    const idsBeforeFailure = diagramIds(page)
    await clickTestId('diagram-button')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    expect(screen.getByTestId('generation-error').textContent).toContain('失败')
    expect(diagramIds(page)).toEqual(idsBeforeFailure)
    expect(screen.getByTestId('answer-markdown').textContent).toContain(activeAnswer)
    expect(host.generation.calls[2]?.request).toMatchObject({
      task: 'diagram',
      input: { nodeId: ROOT, answerVersionId: 'ans-v2', focus: { quote: focusSentence } },
    })

    // 4. 重试合法规格：只新增 1 条图示，已有两条和回答保持不变。
    host.generation.reply('diagram', { applicable: true, spec: focusedSpec })
    await click(within(screen.getByTestId('generation-banner')).getByRole('button', { name: '重试' }), '重试')
    await waitUntil(() => {
      expect(diagramIds(page)).toHaveLength(3)
    })
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    expect(diagramIds(page).slice(0, 2)).toEqual(idsBeforeFailure)
    expect(diagramSpecOf(page, 2) && tokensOf(diagramSpecOf(page, 2) as DiagramSpec)).toEqual(['5'])
    expect(screen.getByTestId('answer-markdown').textContent).toContain(activeAnswer)
    // 历史版本仍只读可见，且其旧句子没有进入任何图示或生成请求。
    expect(screen.getByTestId('history-answers').textContent).toContain('OLD_DIAGRAM_SENTENCE')
    for (const call of host.generation.callsFor('diagram')) {
      expect(JSON.stringify(call.request)).not.toContain('OLD_DIAGRAM_SENTENCE')
    }
    expect(host.generation.callsFor('diagram')).toHaveLength(4)

    await host.close()
  })
})
