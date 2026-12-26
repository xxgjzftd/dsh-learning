import { describe, expect, it } from 'vitest'
import { LearningDomainError, createEmptyLearningData, type LearningData } from '../../../../src/shared'
import { buildLearningMarkdown } from '../../../../src/host/archive'
import { createRichData } from '../../support/fixtures'

const EXPORTED_AT = '2026-01-10T04:00:00.000Z'

function render(data: LearningData = createRichData()): string {
  return buildLearningMarkdown(data, EXPORTED_AT)
}

function sectionOf(markdown: string, heading: string): string {
  const start = markdown.indexOf(heading)
  if (start < 0) {
    throw new Error(`未找到标题：${heading}`)
  }
  return markdown.slice(start)
}

describe('buildLearningMarkdown overall structure', () => {
  it('writes the export header with normalized time, version and counts', () => {
    const markdown = render()

    expect(markdown.startsWith('# 学习数据导出\n')).toBe(true)
    expect(markdown).toContain(`- 导出时间：${EXPORTED_AT}`)
    expect(markdown).toContain('- 归档格式版本：1')
    expect(markdown).toContain(
      '- 数据计数：1 个分类、2 条学习脉络、5 个节点、5 个回答版本、1 个图示、1 条摘要、1 条复述记录、4 道复习问题、3 条复习记录、2 次盲测',
    )
    expect(markdown).toContain('## 分类与学习脉络')
    expect(markdown).toContain('完整数据以同归档中的 learning.json 为准。')
    expect(markdown.endsWith('\n')).toBe(true)
  })

  it('groups 学习脉络 by 分类 and puts unassigned 学习脉络 under 未分类', () => {
    const markdown = render()
    const topic = markdown.indexOf('### 分类：网络基础')
    const tcpTree = markdown.indexOf('#### 学习脉络：TCP 如何保证可靠传输？')
    const uncategorized = markdown.indexOf('### 未分类')
    const bTree = markdown.indexOf('#### 学习脉络：B+ 树为什么适合范围查询？')
    const blindTests = markdown.indexOf('## 盲测记录')

    expect(topic).toBeGreaterThanOrEqual(0)
    expect(topic).toBeLessThan(tcpTree)
    expect(tcpTree).toBeLessThan(uncategorized)
    expect(uncategorized).toBeLessThan(bTree)
    expect(bTree).toBeLessThan(blindTests)
  })

  it('renders tree metadata and walks nodes depth first in parent-child order', () => {
    const markdown = render()
    const root = markdown.indexOf('##### 节点：TCP 如何保证可靠传输？')
    const childA = markdown.indexOf('##### 节点：序列号如何回绕？')
    const grandchild = markdown.indexOf('##### 节点：为什么序号是 32 位？')
    const childB = markdown.indexOf('##### 节点：确认应答有什么用？')

    expect(root).toBeGreaterThanOrEqual(0)
    expect(root).toBeLessThan(childA)
    expect(childA).toBeLessThan(grandchild)
    expect(grandchild).toBeLessThan(childB)
    expect(markdown).toContain('- 学习脉络 ID：`tree-1`')
    expect(markdown).toContain('- 根节点 ID：`node-1`')
    expect(markdown).toContain('- 分类：网络基础')
    expect(markdown).toContain('- 分类 ID：`topic-1`')
    expect(markdown).toContain('- 节点数：4')
    expect(markdown).toContain('- 所属学习脉络 ID：`tree-1`')
    expect(sectionOf(markdown, '##### 节点：TCP 如何保证可靠传输？')).toContain('- 节点层级：0')
    expect(sectionOf(markdown, '##### 节点：序列号如何回绕？')).toContain('- 节点层级：1')
    expect(sectionOf(markdown, '##### 节点：为什么序号是 32 位？')).toContain('- 节点层级：2')
    const uncategorizedTree = sectionOf(markdown, '#### 学习脉络：B+ 树为什么适合范围查询？')
    expect(uncategorizedTree).toContain('- 分类：未分类')
    expect(uncategorizedTree).toContain('- 分类 ID：无')
  })

  it('renders an empty 学习脉络 placeholder under a 分类 without 学习脉络', () => {
    const data = createRichData()
    data.topics.push({
      id: 'topic-2',
      name: '缓存',
      createdAt: '2026-01-03T00:00:00.000Z',
    })

    const markdown = render(data)
    const topicStart = markdown.indexOf('### 分类：缓存')
    const uncategorizedStart = markdown.indexOf('### 未分类')
    const topicSection = markdown.slice(topicStart, uncategorizedStart)

    expect(topicSection).toContain('- 分类 ID：`topic-2`')
    expect(topicSection).toContain('暂无学习脉络。')
    expect(topicSection).not.toContain('#### 学习脉络：')
  })

  it('renders empty data placeholders for trees and blind tests', () => {
    const markdown = render(createEmptyLearningData())

    expect(markdown).toContain('暂无分类与学习脉络。')
    expect(markdown).toContain('## 盲测记录')
    expect(markdown).toContain('暂无盲测记录。')
    expect(markdown).toContain('- 数据计数：0 个分类、0 条学习脉络、0 个节点')
    expect(markdown).toContain('- 导出时间：2026-01-10T04:00:00.000Z')
  })

  it('does not modify the input data and rejects an invalid export instant', () => {
    const data = createRichData()
    const before = JSON.stringify(data)

    render(data)

    expect(JSON.stringify(data)).toBe(before)
    expect(() => buildLearningMarkdown(data, 'not-a-date')).toThrow(LearningDomainError)
  })
})

describe('buildLearningMarkdown nodes and answers', () => {
  it('renders understanding labels, anchors and answer metadata', () => {
    const markdown = render()

    expect(markdown).toContain('- 理解状态：已解答')
    expect(markdown).toContain('- 理解状态：已理解')
    expect(markdown).toContain('- 理解状态：未理解')
    expect(markdown).toContain('- 理解状态：暂缓')
    expect(markdown).toContain('- 锚点：无（根节点）')
    expect(markdown).toContain('- 来源类型：选区')
    expect(markdown).toContain('- 来源类型：概念')
    expect(markdown).toContain('  - 原文前文：\n    > 通过')
    expect(markdown).toContain('  - 原文后文：\n    > 与确认应答')
    expect(markdown).toContain('###### 回答版本 1：初次回答（活动回答）')
    expect(markdown).toContain('- 类型：初次回答（活动回答）')
    expect(markdown).toContain('- 可追问概念：序列号、确认应答')
    expect(markdown).toContain('- 建议追问：序列号如何回绕？')
    expect(markdown).toContain('TCP 通过序列号与确认应答保证可靠传输。三次握手建立连接。')
  })

  it('renders a direct anchor without quote blocks and keeps its source version', () => {
    const data = createRichData()
    data.nodes[1]!.anchor = {
      answerVersionId: 'answer-1',
      origin: 'direct',
      quote: '',
    }
    const markdown = render(data)
    const start = markdown.indexOf('##### 节点：序列号如何回绕？')
    const end = markdown.indexOf('##### 节点：为什么序号是 32 位？', start)
    const section = markdown.slice(start, end)

    expect(section).toContain(
      '- 锚点：\n  - 来源回答版本 ID：`answer-1`\n  - 来源类型：直接追问',
    )
    expect(section).not.toContain('  - 引文：')
    expect(section).not.toContain('  - 原文前文：')
    expect(section).not.toContain('  - 原文后文：')
    expect(section).not.toContain('    > \n')
  })

  it('labels a reexplanation as the active answer and the initial answer as history', () => {
    const data = createRichData()
    const node = data.nodes[0]!
    node.answers.push({
      id: 'answer-6',
      kind: 'reexplanation',
      markdown: '重新解释：TCP 通过重传与确认保证可靠传输。',
      concepts: ['确认'],
      suggestedQuestions: [],
      diagrams: [],
      createdAt: '2026-01-06T00:00:00.000Z',
    })
    node.activeAnswerVersionId = 'answer-6'

    const markdown = render(data)

    expect(markdown).toContain('###### 回答版本 1：初次回答\n')
    expect(markdown).toContain('- 类型：初次回答（历史回答）')
    expect(markdown).toContain('###### 回答版本 2：重新解释（活动回答）')
    expect(markdown).toContain('- 类型：重新解释（活动回答）')
    expect(markdown).toContain('重新解释：TCP 通过重传与确认保证可靠传输。')
  })

  it('keeps external Markdown links in answer text', () => {
    const data = createRichData()
    const answer = data.nodes[0]!.answers[0]!
    answer.markdown = '参考资料：[RFC 9293](https://www.rfc-editor.org/rfc/rfc9293)。'
    answer.concepts = []
    answer.suggestedQuestions = []

    expect(render(data)).toContain(
      '参考资料：[RFC 9293](https://www.rfc-editor.org/rfc/rfc9293)。',
    )
  })

  it('renders diagrams with type, focus, quotes and text alternative', () => {
    const markdown = render()
    const diagramSection = markdown.slice(markdown.indexOf('**图示 1：确认应答流程**'))

    expect(diagramSection).toContain('- 图示 ID：`diagram-1`')
    expect(diagramSection).toContain('- 图示类型：流程图')
    expect(diagramSection).toContain('- 焦点：整段回答')
    expect(diagramSection).toContain('- 说明：发送方与接收方交换数据与确认。')
    expect(diagramSection).toContain('  - 引文 1：\n    > 确认应答')
    expect(diagramSection).toContain('图示文字替代：')
    expect(diagramSection).toContain('发送数据 → 接收确认（确认应答）')
  })

  it('renders a diagram focus quote and its context', () => {
    const data = createRichData()
    const diagram = data.nodes[2]!.answers[0]!.diagrams[0]!
    diagram.focus = {
      quote: '确认应答',
      contextBefore: '表明',
      contextAfter: '已收到',
    }
    diagram.spec.sourceQuotes = ['确认应答']

    const markdown = render(data)

    expect(markdown).toContain('- 焦点引文：\n  > 确认应答')
    expect(markdown).toContain('  - 焦点前文：\n    > 表明')
    expect(markdown).toContain('  - 焦点后文：\n    > 已收到')
  })
})

describe('buildLearningMarkdown retell and supplements', () => {
  it('renders the latest retell record with verdict, basis, issues and explanation', () => {
    const markdown = render()
    const retell = markdown.slice(markdown.indexOf('**复述记录**'))

    expect(retell).toContain('- 记录 ID：`retell-1`')
    expect(retell).toContain('- 回答版本 ID：`answer-4`')
    expect(retell).toContain('- 评判结论：部分正确')
    expect(retell).toContain('- 评判依据：提到了宽度但没有说明空间。')
    expect(retell).toContain('- 依据不足：否')
    expect(retell).toContain('- 用户讲解：\n  > 因为字段宽度固定。')
    expect(retell).toContain('- 遗漏：没有说明 2^32 的原因。')
  })

  it('renders no issues for a correct retell and marks insufficient evidence', () => {
    const data = createRichData()
    data.nodes[3]!.retell = {
      ...data.nodes[3]!.retell!,
      verdict: 'correct',
      issues: [],
      insufficientEvidence: true,
    }

    const markdown = sectionOf(render(data), '**复述记录**')

    expect(markdown).toContain('- 评判结论：正确')
    expect(markdown).toContain('- 依据不足：是')
    expect(markdown).toContain('- 问题与遗漏：无')
  })

  it('renders node supplements with their source node and answer version', () => {
    const markdown = sectionOf(render(), '##### 节点：序列号如何回绕？')

    expect(markdown).toContain('**补充区（摘要回写）**')
    expect(markdown).toContain('- 摘要 1：')
    expect(markdown).toContain('- 摘要 ID：`supp-1`')
    expect(markdown).toContain('- 来源节点 ID：`node-4`')
    expect(markdown).toContain('- 来源回答版本 ID：`answer-4`')
    expect(markdown).toContain('> 窗口大小决定吞吐量。')
  })

  it('renders an empty supplement section when the node has no supplements', () => {
    const markdown = sectionOf(render(), '##### 节点：确认应答有什么用？')

    expect(markdown).toContain('**补充区（摘要回写）**\n\n无。')
  })
})

describe('buildLearningMarkdown review questions and records', () => {
  it('renders a review question with its frozen diagrams, schedule, last rating and records', () => {
    const markdown = sectionOf(render(), '##### 节点：确认应答有什么用？')

    expect(markdown).toContain('**复习问题 1**')
    expect(markdown).toContain('- 复习问题 ID：`rq-2`')
    expect(markdown).toContain('- 问题：确认应答有什么用？')
    expect(markdown).toContain('- 参考答案：表明接收方已收到数据。')
    expect(markdown).toContain('- 解释：确认号是 32 位。')
    expect(markdown).toContain('- 来源节点 ID：`node-3`')
    expect(markdown).toContain('- 来源回答版本 ID：`answer-3`')
    expect(markdown).toContain('- 冻结图示 ID：`diagram-1`')
    expect(markdown).toContain('- 当前间隔：1 天')
    expect(markdown).toContain('- 当前到期日：2026-01-10')
    expect(markdown).toContain('- 最近评分：未掌握')
    expect(markdown).toContain('- 最近评分时间：2026-01-09T04:00:00.000Z')
    expect(markdown).toContain('- 记录 1：')
    expect(markdown).toContain('- 评分：未掌握')
    expect(markdown).toContain('- 复习日：2026-01-09')
    expect(markdown).toContain('- 上次到期日：2026-01-09')
    expect(markdown).toContain('- 本次到期日：2026-01-10')
    expect(markdown).toContain('- 上次间隔：1 天')
    expect(markdown).toContain('- 本次间隔：1 天')
  })

  it('renders a review question without records, explanation and frozen diagrams as none', () => {
    const markdown = sectionOf(render(), '##### 节点：TCP 如何保证可靠传输？')

    expect(markdown).toContain('- 冻结图示 ID：无')
    expect(markdown).toContain('- 最近评分：无')
    expect(markdown).toContain('- 最近评分时间：无')
    expect(markdown).toContain('- 复习记录：\n  - 无')
  })

  it('renders all review records of a question in order and an empty explanation as 无', () => {
    const data = createRichData()
    data.reviewQuestions[2]!.explanation = '   '
    const markdown = sectionOf(render(data), '##### 节点：为什么序号是 32 位？')

    expect(markdown).toContain('- 解释：无')
    expect(markdown).toContain('- 记录 2：')
    expect(markdown).toContain('- 评分：已掌握')
    expect(markdown).toContain('- 上次间隔：7 天')
    expect(markdown).toContain('- 本次间隔：14 天')
  })

  it('keeps interleaved review records grouped by question in append order', () => {
    const data = createRichData()
    data.reviewQuestions[1]!.intervalDays = 3
    data.reviewQuestions[1]!.dueOn = '2026-01-13'
    data.reviewQuestions[1]!.lastRating = 'partially_mastered'
    data.reviewQuestions[1]!.lastReviewedAt = '2026-01-10T04:00:00.000Z'
    data.reviewRecords.push({
      id: 'rr-4',
      reviewQuestionId: 'rq-2',
      rating: 'partially_mastered',
      reviewedAt: '2026-01-10T04:00:00.000Z',
      reviewedOn: '2026-01-10',
      previousDueOn: '2026-01-10',
      dueOn: '2026-01-13',
      previousIntervalDays: 1,
      intervalDays: 3,
    })
    const markdown = render(data)
    const node3Heading = '##### 节点：确认应答有什么用？'
    const node4Heading = '##### 节点：为什么序号是 32 位？'
    const node3 = markdown.slice(
      markdown.indexOf(node3Heading),
      markdown.indexOf('## 盲测记录'),
    )
    const node4 = markdown.slice(markdown.indexOf(node4Heading), markdown.indexOf(node3Heading))

    expect(node3).toContain('`rr-1`')
    expect(node3).toContain('`rr-4`')
    expect(node3.indexOf('`rr-1`')).toBeLessThan(node3.indexOf('`rr-4`'))
    expect(node3).not.toContain('`rr-2`')
    expect(node4).toContain('`rr-2`')
    expect(node4).toContain('`rr-3`')
    expect(node4.indexOf('`rr-2`')).toBeLessThan(node4.indexOf('`rr-3`'))
    expect(node4).not.toContain('`rr-4`')
  })

  it('renders nodes without review questions with a 无 placeholder', () => {
    const data = createRichData()
    data.reviewQuestions = []
    data.reviewRecords = []
    const markdown = sectionOf(render(data), '##### 节点：TCP 如何保证可靠传输？')

    expect(markdown).toContain('**复习问题**\n\n无。')
  })
})

describe('buildLearningMarkdown blind tests', () => {
  it('renders every blind test with the latest marker and per-question results', () => {
    const markdown = sectionOf(render(), '## 盲测记录')

    expect(markdown).toContain('**盲测 1（最近一次）**')
    expect(markdown).toContain('**盲测 2**')
    expect(markdown).toContain('- 盲测 ID：`bt-2`')
    expect(markdown.indexOf('- 盲测 ID：`bt-2`')).toBeLessThan(
      markdown.indexOf('- 盲测 ID：`bt-1`'),
    )
    expect(markdown).toContain('- 结果：共 3 题，正确 1 题，错误 2 题')
    expect(markdown).toContain('1. 回答错误：TCP 如何保证可靠传输？（题目 ID：`rq-1`）')
    expect(markdown).toContain('2. 回答正确：确认应答有什么用？（题目 ID：`rq-2`）')
    expect(markdown).toContain('3. 回答错误：B+ 树为什么适合范围查询？（题目 ID：`rq-4`）')
  })

  it('marks the newest record by completion time even when the array is reversed', () => {
    const data = createRichData()
    data.blindTests.reverse()
    const markdown = sectionOf(render(data), '## 盲测记录')

    expect(markdown).toContain('**盲测 1（最近一次）**')
    expect(markdown).toContain('**盲测 2**')
    expect(markdown.indexOf('- 盲测 ID：`bt-2`')).toBeGreaterThan(-1)
    expect(markdown.indexOf('- 盲测 ID：`bt-2`')).toBeLessThan(
      markdown.indexOf('- 盲测 ID：`bt-1`'),
    )
  })

  it('renders a missing referenced question as a placeholder', () => {
    const data = createRichData()
    data.blindTests[0]!.items[0]!.questionId = 'rq-missing'

    expect(sectionOf(render(data), '## 盲测记录')).toContain('（复习问题不存在）')
  })
})
