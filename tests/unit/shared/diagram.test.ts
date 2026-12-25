import { describe, expect, it } from 'vitest'
import {
  collectDiagramTextEntries,
  describeDiagram,
  extractNumericTokens,
  isSafeDiagramText,
  validateDiagramSpec,
  type ComparisonDiagramSpec,
  type ConceptMapDiagramSpec,
  type DiagramValidationContext,
  type FlowDiagramSpec,
  type SequenceDiagramSpec,
  type StateMachineDiagramSpec,
} from '../../../src/shared'
import {
  COMPARISON_SPEC,
  CONCEPT_MAP_SPEC,
  FLOW_SPEC,
  SEQUENCE_SPEC,
  STATE_MACHINE_SPEC,
} from '../support/fixtures'

const TCP_CONTEXT: DiagramValidationContext = {
  question: 'TCP 如何保证可靠传输？',
  answerMarkdown: 'TCP 通过序列号与确认应答保证可靠传输。三次握手建立连接。',
}

const NUMERIC_CONTEXT: DiagramValidationContext = {
  question: '每次超时 5 秒，最多重试 2 次，总等待上限是多少？',
  answerMarkdown: '单次超时为 5 秒。每次重试都重新计时。最坏情况下等待 15 秒。',
  focusQuote: '单次超时为 5 秒。',
}

const COLUMNS = ['甲', '乙', '丙', '丁', '戊', '己']
const NODE_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']

function comparisonWith(columnCount: number, rowCount: number): ComparisonDiagramSpec {
  return {
    ...COMPARISON_SPEC,
    columns: COLUMNS.slice(0, columnCount),
    rows: Array.from({ length: rowCount }, (_unused, rowIndex) => ({
      label: NODE_LABELS[rowIndex]!,
      cells: COLUMNS.slice(0, columnCount).map(() => '单元格'),
    })),
  }
}

function flowWith(nodeCount: number, edgeCount: number): FlowDiagramSpec {
  const nodes = NODE_LABELS.slice(0, nodeCount).map((label, index) => ({
    id: `n${index + 1}`,
    label,
  }))
  const edges = Array.from({ length: edgeCount }, (_unused, index) => ({
    id: `e${index + 1}`,
    from: 'n1',
    to: 'n2',
  }))
  return { ...FLOW_SPEC, startId: 'n1', nodes, edges }
}

function stateMachineWith(stateCount: number, transitionCount: number): StateMachineDiagramSpec {
  const states = NODE_LABELS.slice(0, stateCount).map((label, index) => ({
    id: `s${index + 1}`,
    label,
  }))
  const transitions = Array.from({ length: transitionCount }, (_unused, index) => ({
    id: `t${index + 1}`,
    from: 's1',
    to: 's2',
    label: '迁移',
  }))
  return { ...STATE_MACHINE_SPEC, initialStateId: 's1', finalStateIds: [], states, transitions }
}

function sequenceWith(participantCount: number, messageCount: number): SequenceDiagramSpec {
  const participants = NODE_LABELS.slice(0, participantCount).map((label, index) => ({
    id: `p${index + 1}`,
    label,
  }))
  const messages = Array.from({ length: messageCount }, (_unused, index) => ({
    id: `m${index + 1}`,
    from: 'p1',
    to: 'p2',
    label: '消息',
  }))
  return { ...SEQUENCE_SPEC, participants, messages }
}

function conceptMapWith(nodeCount: number, relationCount: number): ConceptMapDiagramSpec {
  const nodes = NODE_LABELS.slice(0, nodeCount).map((label, index) => ({
    id: `n${index + 1}`,
    label,
  }))
  const relations = Array.from({ length: relationCount }, (_unused, index) => ({
    id: `r${index + 1}`,
    from: 'n1',
    to: 'n2',
    label: '关系',
  }))
  return { ...CONCEPT_MAP_SPEC, nodes, relations }
}

function numericFlow(label: string): FlowDiagramSpec {
  return {
    ...FLOW_SPEC,
    startId: 'n1',
    title: '单次超时 5 秒',
    description: '最多重试 2 次',
    sourceQuotes: ['单次超时为 5 秒。'],
    nodes: [
      { id: 'n1', label: '等待 5 秒' },
      { id: 'n2', label },
    ],
    edges: [{ id: 'e1', from: 'n1', to: 'n2', label: '等待 15 秒' }],
  }
}

const NUMERIC_CONTEXT_SPEC: FlowDiagramSpec = numericFlow('重试 2 次')

describe('extractNumericTokens', () => {
  it('extracts integers, signed decimals and percentages in order', () => {
    expect(extractNumericTokens('共 3 个，占比 25%，增长 -3.5，另有 −12 与 +4.5 以及 .5')).toEqual([
      '3',
      '25%',
      '-3.5',
      '-12',
      '+4.5',
      '.5',
    ])
  })

  it('normalizes full-width digits before extraction', () => {
    expect(extractNumericTokens('第１２次，共３０％')).toEqual(['12', '30%'])
  })

  it('returns an empty list for text without numbers', () => {
    expect(extractNumericTokens('没有数字')).toEqual([])
  })
})

describe('isSafeDiagramText', () => {
  it('accepts plain labels with arrows and relation symbols', () => {
    expect(isSafeDiagramText('等待 5 秒 → 重试')).toBe(true)
    expect(isSafeDiagramText('A -> B（确认应答）')).toBe(true)
    expect(isSafeDiagramText('3 > 2')).toBe(true)
  })

  it.each([
    ['html tag', '<b>粗体</b>'],
    ['html comment', '<!-- 隐藏 -->'],
    ['svg', '<svg viewBox="0 0 10 10"></svg>'],
    ['mermaid fence', '```mermaid\ngraph TD\n```'],
    ['mermaid flowchart', 'flowchart TD\nA --> B'],
    ['mermaid sequence', 'sequenceDiagram\nA->>B: hi'],
    ['markdown link', '[文字](https://example.com)'],
    ['reference link', '[文字][ref]'],
    ['bare url', 'https://example.com'],
    ['www url', 'www.example.com'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['mailto scheme', 'mailto:a@example.com'],
    ['data url', 'data:image/png;base64,abc'],
  ])('rejects %s', (_label, text) => {
    expect(isSafeDiagramText(text)).toBe(false)
  })
})

describe('collectDiagramTextEntries', () => {
  it('collects visible labels and excludes IDs and endpoints for a flow', () => {
    expect(collectDiagramTextEntries(FLOW_SPEC).map((entry) => entry.path)).toEqual([
      'title',
      'description',
      'sourceQuotes[0]',
      'nodes[0].label',
      'nodes[1].label',
      'edges[0].label',
    ])
  })

  it('collects columns, row labels and cells for a comparison table', () => {
    const paths = collectDiagramTextEntries(COMPARISON_SPEC).map((entry) => entry.path)

    expect(paths).toContain('columns[0]')
    expect(paths).toContain('columns[1]')
    expect(paths).toContain('rows[0].label')
    expect(paths).toContain('rows[0].cells[0]')
    expect(paths).toContain('rows[1].cells[1]')
    expect(paths.some((path) => path.includes('.id'))).toBe(false)
  })

  it('collects state labels and transition labels', () => {
    const paths = collectDiagramTextEntries(STATE_MACHINE_SPEC).map((entry) => entry.path)

    expect(paths).toEqual([
      'title',
      'description',
      'sourceQuotes[0]',
      'states[0].label',
      'states[1].label',
      'transitions[0].label',
    ])
  })

  it('collects participant and message labels', () => {
    const paths = collectDiagramTextEntries(SEQUENCE_SPEC).map((entry) => entry.path)

    expect(paths).toEqual([
      'title',
      'description',
      'sourceQuotes[0]',
      'participants[0].label',
      'participants[1].label',
      'messages[0].label',
      'messages[1].label',
    ])
  })

  it('collects concept and relation labels', () => {
    const paths = collectDiagramTextEntries(CONCEPT_MAP_SPEC).map((entry) => entry.path)

    expect(paths).toEqual([
      'title',
      'description',
      'sourceQuotes[0]',
      'sourceQuotes[1]',
      'nodes[0].label',
      'nodes[1].label',
      'relations[0].label',
    ])
  })
})

describe('describeDiagram', () => {
  it('describes a comparison table with columns, rows and cells', () => {
    const text = describeDiagram(COMPARISON_SPEC)

    expect(text).toContain('三种握手对比')
    expect(text).toContain('对比表，共 2 列、2 行。列：协议、是否连接。')
    expect(text).toContain('行「TCP」：协议：三次握手；是否连接：面向连接。')
    expect(text).toContain('行「UDP」：协议：无握手；是否连接：无连接。')
  })

  it('describes a flow with start node, nodes and edges', () => {
    const text = describeDiagram(FLOW_SPEC)

    expect(text).toContain('流程图，共 2 个节点、1 条连线。从「发送数据」开始。')
    expect(text).toContain('节点：发送数据、接收确认。')
    expect(text).toContain('连线：发送数据 → 接收确认（确认应答）。')
  })

  it('describes a state machine with initial and final states and transitions', () => {
    const text = describeDiagram(STATE_MACHINE_SPEC)

    expect(text).toContain('状态机，初始状态「关闭」，共 2 个状态、1 条迁移。终态：已建立连接。')
    expect(text).toContain('状态：关闭、已建立连接。')
    expect(text).toContain('迁移：关闭 --三次握手--> 已建立连接。')
  })

  it('describes a state machine without final states', () => {
    const text = describeDiagram({ ...STATE_MACHINE_SPEC, finalStateIds: undefined })

    expect(text).toContain('无终态。')
  })

  it('describes a sequence with numbered messages in order', () => {
    const text = describeDiagram(SEQUENCE_SPEC)

    expect(text).toContain('时序图，共 2 个参与者、2 条消息。参与者：客户端、服务端。')
    expect(text).toContain('1. 客户端 → 服务端：SYN')
    expect(text).toContain('2. 服务端 → 客户端：SYN 与 ACK')
  })

  it('describes a concept map with every relation label', () => {
    const text = describeDiagram(CONCEPT_MAP_SPEC)

    expect(text).toContain('概念关系图，共 2 个概念、1 条关系。概念：序列号、确认应答。')
    expect(text).toContain('关系：序列号 —触发→ 确认应答。')
  })
})

describe('validateDiagramSpec', () => {
  it('accepts valid specs of all five kinds', () => {
    for (const spec of [
      COMPARISON_SPEC,
      FLOW_SPEC,
      STATE_MACHINE_SPEC,
      SEQUENCE_SPEC,
      CONCEPT_MAP_SPEC,
    ]) {
      expect(validateDiagramSpec(spec, TCP_CONTEXT)).toEqual({ ok: true, issues: [] })
    }
  })

  it('enforces comparison column and row limits', () => {
    expect(validateDiagramSpec(comparisonWith(2, 1), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(comparisonWith(5, 8), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(comparisonWith(1, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(comparisonWith(6, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(comparisonWith(2, 0), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(comparisonWith(2, 9), TCP_CONTEXT).ok).toBe(false)
  })

  it('requires each comparison row to have exactly one cell per column', () => {
    const spec = comparisonWith(2, 1)
    spec.rows[0] = { label: 'A', cells: ['只有一个'] }

    const result = validateDiagramSpec(spec, TCP_CONTEXT)

    expect(result.ok).toBe(false)
    expect(result.issues[0]?.message).toContain('必须恰好有 2 个单元格')
  })

  it('enforces flow node and edge limits', () => {
    expect(validateDiagramSpec(flowWith(2, 1), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(flowWith(12, 16), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(flowWith(1, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(flowWith(13, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(flowWith(2, 0), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(flowWith(2, 17), TCP_CONTEXT).ok).toBe(false)
  })

  it('allows cycles and self loops in a flow', () => {
    const spec: FlowDiagramSpec = {
      ...FLOW_SPEC,
      edges: [
        { id: 'e1', from: 'send', to: 'send' },
        { id: 'e2', from: 'send', to: 'ack' },
        { id: 'e3', from: 'ack', to: 'send' },
      ],
    }

    expect(validateDiagramSpec(spec, TCP_CONTEXT).ok).toBe(true)
  })

  it('rejects unknown flow endpoints and the start node', () => {
    expect(
      validateDiagramSpec({ ...FLOW_SPEC, startId: 'missing' }, TCP_CONTEXT).issues[0]?.message,
    ).toContain('端点「missing」不存在')
    expect(
      validateDiagramSpec(
        {
          ...FLOW_SPEC,
          edges: [{ id: 'edge-1', from: 'send', to: 'missing' }],
        },
        TCP_CONTEXT,
      ).issues[0]?.message,
    ).toContain('端点「missing」不存在')
  })

  it('rejects duplicate node and edge IDs inside a flow', () => {
    const spec: FlowDiagramSpec = {
      ...FLOW_SPEC,
      edges: [
        { id: 'send', from: 'send', to: 'ack' },
        { id: 'edge-1', from: 'send', to: 'ack' },
      ],
    }

    const result = validateDiagramSpec(spec, TCP_CONTEXT)

    expect(result.ok).toBe(false)
    expect(result.issues.some((issue) => issue.message.includes('图示 ID「send」重复'))).toBe(true)
  })

  it('enforces state machine state and transition limits', () => {
    expect(validateDiagramSpec(stateMachineWith(2, 1), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(stateMachineWith(10, 16), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(stateMachineWith(1, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(stateMachineWith(11, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(stateMachineWith(2, 0), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(stateMachineWith(2, 17), TCP_CONTEXT).ok).toBe(false)
  })

  it('rejects invalid state machine initial, final and transition endpoints', () => {
    const badInitial = { ...STATE_MACHINE_SPEC, initialStateId: 'missing' }
    const badFinal = { ...STATE_MACHINE_SPEC, finalStateIds: ['missing'] }
    const badTransition = {
      ...STATE_MACHINE_SPEC,
      transitions: [{ id: 't-1', from: 'closed', to: 'missing', label: '迁移' }],
    }

    expect(validateDiagramSpec(badInitial, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(badFinal, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(badTransition, TCP_CONTEXT).ok).toBe(false)
  })

  it('rejects duplicate final states', () => {
    const spec = { ...STATE_MACHINE_SPEC, finalStateIds: ['established', 'established'] }

    const result = validateDiagramSpec(spec, TCP_CONTEXT)

    expect(result.ok).toBe(false)
    expect(result.issues.some((issue) => issue.message.includes('终态 ID「established」重复'))).toBe(
      true,
    )
  })

  it('enforces sequence participant and message limits', () => {
    expect(validateDiagramSpec(sequenceWith(2, 1), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(sequenceWith(6, 12), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(sequenceWith(1, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(sequenceWith(7, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(sequenceWith(2, 0), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(sequenceWith(2, 13), TCP_CONTEXT).ok).toBe(false)
  })

  it('rejects unknown sequence endpoints', () => {
    const spec: SequenceDiagramSpec = {
      ...SEQUENCE_SPEC,
      messages: [{ id: 'm-1', from: 'client', to: 'missing', label: '未知' }],
    }

    const result = validateDiagramSpec(spec, TCP_CONTEXT)

    expect(result.ok).toBe(false)
    expect(result.issues.some((issue) => issue.message.includes('端点「missing」不存在'))).toBe(
      true,
    )
  })

  it('enforces concept map node and relation limits', () => {
    expect(validateDiagramSpec(conceptMapWith(2, 1), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(conceptMapWith(10, 14), TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(conceptMapWith(1, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(conceptMapWith(11, 1), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(conceptMapWith(2, 0), TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(conceptMapWith(2, 15), TCP_CONTEXT).ok).toBe(false)
  })

  it('requires concept map relation labels and allows cycles', () => {
    const unlabeled: ConceptMapDiagramSpec = {
      ...CONCEPT_MAP_SPEC,
      relations: [{ id: 'r-1', from: 'seq', to: 'ack', label: '   ' }],
    }
    const cyclic: ConceptMapDiagramSpec = {
      ...CONCEPT_MAP_SPEC,
      relations: [
        { id: 'r-1', from: 'seq', to: 'ack', label: '触发' },
        { id: 'r-2', from: 'ack', to: 'seq', label: '确认' },
      ],
    }

    expect(validateDiagramSpec(unlabeled, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(cyclic, TCP_CONTEXT).ok).toBe(true)
  })

  it('rejects an unknown diagram kind and missing shared fields', () => {
    const unknownKind = { ...FLOW_SPEC, kind: 'mindmap' }
    const missingTitle = { ...FLOW_SPEC, title: '' }
    const missingDescription = { ...FLOW_SPEC, description: '   ' }
    const noQuotes = { ...FLOW_SPEC, sourceQuotes: [] }
    const tooManyQuotes = {
      ...FLOW_SPEC,
      sourceQuotes: ['确认应答', '确认应答', '确认应答', '确认应答'],
    }

    expect(validateDiagramSpec(unknownKind, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(missingTitle, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(missingDescription, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(noQuotes, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(tooManyQuotes, TCP_CONTEXT).ok).toBe(false)
  })

  it('rejects HTML, Mermaid and links in diagram text', () => {
    const withHtml = { ...FLOW_SPEC, title: '<b>确认应答</b>' }
    const withMermaid = { ...FLOW_SPEC, description: 'flowchart TD' }
    const withLink = { ...FLOW_SPEC, description: '参考 https://example.com' }

    expect(validateDiagramSpec(withHtml, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(withMermaid, TCP_CONTEXT).ok).toBe(false)
    expect(validateDiagramSpec(withLink, TCP_CONTEXT).ok).toBe(false)
  })

  it('rejects a source quote absent from the question, answer and focus', () => {
    const spec = { ...FLOW_SPEC, sourceQuotes: ['不存在的引文'] }

    const result = validateDiagramSpec(spec, TCP_CONTEXT)

    expect(result.ok).toBe(false)
    expect(result.issues[0]?.path).toBe('spec.sourceQuotes[0]')
  })

  it('accepts a source quote that appears only in the question or only in the answer', () => {
    const fromQuestion = { ...FLOW_SPEC, sourceQuotes: ['如何保证可靠传输'] }
    const fromAnswer = { ...FLOW_SPEC, sourceQuotes: ['三次握手建立连接'] }

    expect(validateDiagramSpec(fromQuestion, TCP_CONTEXT).ok).toBe(true)
    expect(validateDiagramSpec(fromAnswer, TCP_CONTEXT).ok).toBe(true)
  })

  it('compares source quotes after NFKC and whitespace normalization', () => {
    const spec = { ...FLOW_SPEC, sourceQuotes: ['TCP　通过序列号与确认应答保证可靠传输。'] }

    expect(validateDiagramSpec(spec, TCP_CONTEXT).ok).toBe(true)
  })

  it('accepts a focus quote present in the target answer', () => {
    expect(validateDiagramSpec(numericFlow('重试 2 次'), NUMERIC_CONTEXT).ok).toBe(true)
  })

  it('rejects a focus quote absent from the target answer', () => {
    const result = validateDiagramSpec(numericFlow('重试 2 次'), {
      ...NUMERIC_CONTEXT,
      focusQuote: '不存在的焦点句',
    })

    expect(result.ok).toBe(false)
    expect(result.issues[0]?.path).toBe('focus.quote')
  })

  it('rejects a whitespace-only focus quote', () => {
    const result = validateDiagramSpec(numericFlow('重试 2 次'), {
      ...NUMERIC_CONTEXT,
      focusQuote: '   ',
    })

    expect(result.ok).toBe(false)
    expect(result.issues[0]?.path).toBe('focus.quote')
  })

  it('accepts numeric tokens from the question, answer and focus', () => {
    expect(validateDiagramSpec(numericFlow('重试 2 次'), NUMERIC_CONTEXT)).toEqual({
      ok: true,
      issues: [],
    })
  })

  it('rejects a numeric token absent from every allowed source', () => {
    const result = validateDiagramSpec(numericFlow('重试 7 次'), NUMERIC_CONTEXT)

    expect(result.ok).toBe(false)
    expect(result.issues).toEqual([
      expect.objectContaining({
        path: 'spec.nodes[1].label',
        message: expect.stringContaining('数值「7」'),
      }),
    ])
  })

  it('normalizes full-width digits before checking numeric sources', () => {
    expect(validateDiagramSpec(numericFlow('重试２次'), NUMERIC_CONTEXT).ok).toBe(true)
  })

  it('does not treat IDs or endpoint references as numeric sources', () => {
    const spec: FlowDiagramSpec = {
      ...FLOW_SPEC,
      startId: 'node-7',
      nodes: [
        { id: 'node-7', label: '起点' },
        { id: 'node-8', label: '终点' },
      ],
      edges: [{ id: 'edge-9', from: 'node-7', to: 'node-8' }],
    }

    expect(validateDiagramSpec(spec, TCP_CONTEXT)).toEqual({ ok: true, issues: [] })
  })

  it('checks numeric tokens in titles, descriptions, edge labels and table cells', () => {
    const titleResult = validateDiagramSpec(
      { ...NUMERIC_CONTEXT_SPEC, title: '等待 7 秒' },
      NUMERIC_CONTEXT,
    )
    const descriptionResult = validateDiagramSpec(
      { ...NUMERIC_CONTEXT_SPEC, description: '重试 8 次' },
      NUMERIC_CONTEXT,
    )
    const edgeResult = validateDiagramSpec(
      {
        ...NUMERIC_CONTEXT_SPEC,
        edges: [{ id: 'e1', from: 'n1', to: 'n2', label: '等待 9 秒' }],
      },
      NUMERIC_CONTEXT,
    )
    const cellResult = validateDiagramSpec(
      {
        ...COMPARISON_SPEC,
        columns: ['甲', '乙'],
        rows: [{ label: 'A', cells: ['数值 7', '数值 8'] }],
        sourceQuotes: ['单次超时为 5 秒。'],
      },
      NUMERIC_CONTEXT,
    )

    expect(titleResult.issues[0]?.path).toBe('spec.title')
    expect(descriptionResult.issues[0]?.path).toBe('spec.description')
    expect(edgeResult.issues[0]?.path).toBe('spec.edges[0].label')
    expect(cellResult.issues.map((issue) => issue.path)).toEqual([
      'spec.rows[0].cells[0]',
      'spec.rows[0].cells[1]',
    ])
  })

  it('rejects extra properties on a diagram spec', () => {
    const spec = { ...FLOW_SPEC, extra: 'x' }

    expect(validateDiagramSpec(spec, TCP_CONTEXT).ok).toBe(false)
  })

  it('accepts the Unicode minus sign as a negative number source', () => {
    const context: DiagramValidationContext = {
      question: '温度变化是多少？',
      answerMarkdown: '温度变化为 −3.5 度，占比 25%。',
    }
    const spec: FlowDiagramSpec = {
      ...FLOW_SPEC,
      startId: 'n1',
      title: '温度变化 -3.5 度',
      description: '占比 25%',
      sourceQuotes: ['温度变化为 −3.5 度'],
      nodes: [
        { id: 'n1', label: '温度 -3.5' },
        { id: 'n2', label: '占比 25%' },
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2' }],
    }

    expect(validateDiagramSpec(spec, context)).toEqual({ ok: true, issues: [] })
  })
})
