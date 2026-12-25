import { describe, expect, it } from 'vitest'
import {
  DATA_BUDGET_BYTES,
  canonicalJsonStringify,
  createEmptyLearningData,
  measureLearningDataBytes,
  utf8ByteLength,
  validateLearningData,
  validateLearningState,
  type LearningState,
  type LearningData,
  type ValidationIssue,
} from '../../../src/shared'
import { createRichData } from '../support/fixtures'

function hasIssue(
  issues: readonly ValidationIssue[],
  path: string,
  messagePart?: string,
): boolean {
  return issues.some(
    (issue) =>
      issue.path === path &&
      (messagePart === undefined || issue.message.includes(messagePart)),
  )
}

function withFirstNode(data: LearningData): LearningData['nodes'][number] {
  return data.nodes[0]!
}

function withSecondNode(data: LearningData): LearningData['nodes'][number] {
  return data.nodes[1]!
}

function withThirdNode(data: LearningData): LearningData['nodes'][number] {
  return data.nodes[2]!
}

function withFourthNode(data: LearningData): LearningData['nodes'][number] {
  return data.nodes[3]!
}

function withFifthNode(data: LearningData): LearningData['nodes'][number] {
  return data.nodes[4]!
}

describe('validateLearningData schema', () => {
  it('accepts the fixed rich fixture', () => {
    expect(validateLearningData(createRichData())).toEqual({ ok: true, issues: [] })
  })

  it('accepts empty learning data', () => {
    expect(validateLearningData(createEmptyLearningData())).toEqual({ ok: true, issues: [] })
  })

  it.each([null, undefined, 42, 'data', []])('rejects a non-object value %s', (value) => {
    expect(validateLearningData(value).ok).toBe(false)
  })

  it('rejects an invalid understanding state', () => {
    const data = createRichData()
    withFirstNode(data).understanding = 'mastered' as never

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(result.issues.some((issue) => issue.path === 'nodes[0].understanding')).toBe(true)
  })

  it('rejects an empty question and an unexpected field', () => {
    const emptyQuestion = createRichData()
    withFirstNode(emptyQuestion).question = '   '
    const extraField = createRichData() as LearningData & { extra?: string }
    extraField.extra = 'x'

    expect(validateLearningData(emptyQuestion).ok).toBe(false)
    expect(validateLearningData(extraField).ok).toBe(false)
  })

  it('rejects a concept that does not appear in the answer visible text', () => {
    const data = createRichData()
    withFirstNode(data).answers[0]!.concepts.push('不存在于正文')

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(
      hasIssue(
        result.issues,
        'nodes[0].answers[0].concepts[2]',
        '未出现在回答可见文本中',
      ),
    ).toBe(true)
  })

  it('rejects duplicate concepts and duplicate suggested questions after trimming', () => {
    const duplicateConcept = createRichData()
    withFirstNode(duplicateConcept).answers[0]!.concepts = ['序列号', ' 序列号 ']
    const duplicateSuggested = createRichData()
    withFirstNode(duplicateSuggested).answers[0]!.suggestedQuestions = ['问题', ' 问题 ']

    const conceptResult = validateLearningData(duplicateConcept)
    const suggestedResult = validateLearningData(duplicateSuggested)

    expect(
      hasIssue(conceptResult.issues, 'nodes[0].answers[0].concepts[1]', '重复'),
    ).toBe(true)
    expect(
      hasIssue(
        suggestedResult.issues,
        'nodes[0].answers[0].suggestedQuestions[1]',
        '重复',
      ),
    ).toBe(true)
  })

  it('rejects more than three concepts and more than three suggested questions', () => {
    const tooManyConcepts = createRichData()
    withFirstNode(tooManyConcepts).answers[0]!.concepts = [
      'TCP',
      '序列号',
      '确认应答',
      '可靠传输',
    ]
    const tooManySuggested = createRichData()
    withFirstNode(tooManySuggested).answers[0]!.suggestedQuestions = [
      '问题一？',
      '问题二？',
      '问题三？',
      '问题四？',
    ]

    expect(validateLearningData(tooManyConcepts).ok).toBe(false)
    expect(validateLearningData(tooManySuggested).ok).toBe(false)
  })

  it('rejects invalid links in an answer version', () => {
    const data = createRichData()
    withFirstNode(data).answers[0]!.markdown = '参考 [脚本](javascript:alert(1))。'
    withFirstNode(data).answers[0]!.concepts = []
    withFirstNode(data).answers[0]!.suggestedQuestions = []

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(
      result.issues.some(
        (issue) =>
          issue.path === 'nodes[0].answers[0].markdown' &&
          issue.message.includes('http'),
      ),
    ).toBe(true)
  })

  it('rejects a first answer that is not initial and a later answer that is not reexplanation', () => {
    const firstWrong = createRichData()
    firstWrong.nodes[0]!.answers[0]!.kind = 'reexplanation'
    const secondWrong = createRichData()
    withSecondNode(secondWrong).answers.push({
      ...structuredClone(withSecondNode(secondWrong).answers[0]!),
      id: 'answer-6',
      kind: 'initial',
      createdAt: '2026-01-06T00:00:00.000Z',
      concepts: [],
      suggestedQuestions: [],
    })

    expect(validateLearningData(firstWrong).ok).toBe(false)
    expect(validateLearningData(secondWrong).ok).toBe(false)
  })

  it('rejects an active answer version that does not belong to the node', () => {
    const data = createRichData()
    withFirstNode(data).activeAnswerVersionId = 'answer-missing'

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(
      hasIssue(
        result.issues,
        'nodes[0].activeAnswerVersionId',
        '活动回答版本必须指向本节点的一个回答版本',
      ),
    ).toBe(true)
  })

  it('rejects non-string IDs, invalid instants and invalid dates', () => {
    const badId = createRichData()
    ;(withFirstNode(badId) as { id: unknown }).id = 7
    const badInstant = createRichData()
    withFirstNode(badInstant).createdAt = '2026-01-01'
    const badDate = createRichData()
    badDate.reviewQuestions[0]!.dueOn = '2026-02-30'

    expect(validateLearningData(badId).ok).toBe(false)
    expect(validateLearningData(badInstant).ok).toBe(false)
    expect(validateLearningData(badDate).ok).toBe(false)
  })
})

describe('validateLearningData IDs and references', () => {
  it('rejects duplicate IDs across entity kinds', () => {
    const data = createRichData()
    data.topics[0]!.id = 'node-1'

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(hasIssue(result.issues, 'nodes[0].id', '重复')).toBe(true)
  })

  it('rejects duplicate answer version IDs across nodes', () => {
    const data = createRichData()
    withSecondNode(data).answers[0]!.id = 'answer-1'
    withSecondNode(data).activeAnswerVersionId = 'answer-1'

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(result.issues.some((issue) => issue.message.includes('ID「answer-1」重复'))).toBe(true)
  })

  it('rejects duplicate diagram and supplement IDs', () => {
    const duplicateDiagram = createRichData()
    withThirdNode(duplicateDiagram).answers[0]!.diagrams.push({
      ...structuredClone(withThirdNode(duplicateDiagram).answers[0]!.diagrams[0]!),
      createdAt: '2026-01-06T00:00:00.000Z',
    })
    const duplicateSupplement = createRichData()
    withSecondNode(duplicateSupplement).supplements.push({
      ...structuredClone(withSecondNode(duplicateSupplement).supplements[0]!),
      createdAt: '2026-01-06T00:00:00.000Z',
    })

    expect(validateLearningData(duplicateDiagram).ok).toBe(false)
    expect(validateLearningData(duplicateSupplement).ok).toBe(false)
  })

  it('rejects a tree that references a missing topic', () => {
    const data = createRichData()
    data.trees[0]!.topicId = 'topic-missing'

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'trees[0].topicId', '主题不存在')).toBe(true)
  })

  it('rejects a node whose tree does not exist', () => {
    const data = createRichData()
    withFifthNode(data).treeId = 'tree-missing'

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'nodes[4].treeId', '追问树不存在')).toBe(true)
  })
})

describe('validateLearningData tree and parent invariants', () => {
  it('rejects a missing root node', () => {
    const data = createRichData()
    data.trees[1]!.rootNodeId = 'node-missing'

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'trees[1].rootNodeId', '根节点不存在')).toBe(true)
  })

  it('rejects a root node that belongs to another tree', () => {
    const data = createRichData()
    data.trees[1]!.rootNodeId = 'node-1'

    const result = validateLearningData(data)

    expect(result.issues.some((issue) => issue.message.includes('根节点必须属于其追问树'))).toBe(
      true,
    )
  })

  it('rejects a root node with a parent and an anchor', () => {
    const data = createRichData()
    withFifthNode(data).parentId = 'node-1'
    withFifthNode(data).anchor = {
      answerVersionId: 'answer-1',
      origin: 'selection',
      quote: '序列号',
    }

    const result = validateLearningData(data)

    expect(result.issues.some((issue) => issue.message.includes('根节点的父节点必须为空'))).toBe(
      true,
    )
    expect(result.issues.some((issue) => issue.message.includes('根节点不能带锚点'))).toBe(true)
  })

  it('requires exactly one parentless root node per tree', () => {
    const data = createRichData()
    withThirdNode(data).parentId = null
    withThirdNode(data).anchor = null

    const result = validateLearningData(data)

    expect(
      result.issues.some(
        (issue) =>
          issue.path === 'trees[0].rootNodeId' &&
          issue.message.includes('恰好有一个无父节点的根节点'),
      ),
    ).toBe(true)
    expect(
      result.issues.some(
        (issue) =>
          issue.path === 'nodes[2].parentId' && issue.message.includes('只能有一个根节点'),
      ),
    ).toBe(true)
  })

  it('rejects a node whose parent does not exist', () => {
    const data = createRichData()
    withSecondNode(data).parentId = 'node-missing'

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'nodes[1].parentId', '父节点不存在')).toBe(true)
  })

  it('rejects a node whose parent is itself', () => {
    const data = createRichData()
    withSecondNode(data).parentId = 'node-2'

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'nodes[1].parentId', '不能以自身为父节点')).toBe(true)
  })

  it('rejects a parent that belongs to another tree', () => {
    const data = createRichData()
    withSecondNode(data).parentId = 'node-5'
    withSecondNode(data).anchor = {
      answerVersionId: 'answer-5',
      origin: 'selection',
      quote: 'B+ 树',
    }

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'nodes[1].parentId', '父节点必须位于同一追问树')).toBe(true)
    expect(result.issues.some((issue) => issue.message.includes('父链跨越了追问树'))).toBe(true)
  })

  it('rejects a cycle in the parent chain', () => {
    const data = createRichData()
    withSecondNode(data).parentId = 'node-4'
    withSecondNode(data).anchor = {
      answerVersionId: 'answer-4',
      origin: 'selection',
      quote: '32 位字段',
    }

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'nodes[1].parentId', '父链存在环')).toBe(true)
    expect(hasIssue(result.issues, 'nodes[3].parentId', '父链存在环')).toBe(true)
  })

  it('rejects a non-root node without an anchor', () => {
    const data = createRichData()
    withSecondNode(data).anchor = null

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'nodes[1].anchor', '非根节点必须带锚点')).toBe(true)
  })

  it('rejects an anchor that references a missing answer version', () => {
    const data = createRichData()
    withSecondNode(data).anchor!.answerVersionId = 'answer-missing'

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'nodes[1].anchor.answerVersionId', '回答版本不存在')).toBe(true)
  })

  it('rejects an anchor that references an answer version of another node', () => {
    const data = createRichData()
    withSecondNode(data).anchor = {
      answerVersionId: 'answer-5',
      origin: 'selection',
      quote: 'B+ 树',
    }

    const result = validateLearningData(data)

    expect(
      hasIssue(result.issues, 'nodes[1].anchor.answerVersionId', '必须引用父节点'),
    ).toBe(true)
  })

  it('rejects a selection anchor whose quote is absent from the source answer', () => {
    const data = createRichData()
    withSecondNode(data).anchor!.quote = '不存在的选区文本'

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'nodes[1].anchor',
        '选区锚点的引文必须出现在来源回答版本的可见文本中',
      ),
    ).toBe(true)
  })

  it('rejects a concept anchor whose quote is not a concept of the source answer', () => {
    const data = createRichData()
    withThirdNode(data).anchor!.quote = '数据'

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'nodes[2].anchor',
        '概念锚点的引文必须等于来源回答版本的一个概念',
      ),
    ).toBe(true)
  })

  it('rejects an anchor quote that normalizes to empty text', () => {
    const data = createRichData()
    withSecondNode(data).anchor!.quote = '   '

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(result.issues.some((issue) => issue.message.includes('引文不能为空'))).toBe(true)
  })
})

describe('validateLearningData supplement and retell invariants', () => {
  it('rejects a supplement whose source node is not a direct child', () => {
    const data = createRichData()
    withFirstNode(data).supplements.push(withSecondNode(data).supplements.pop()!)

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'nodes[0].supplements[0].sourceNodeId',
        '摘要来源节点必须是本节点的直接子节点',
      ),
    ).toBe(true)
  })

  it('rejects a supplement whose source answer version belongs to another node', () => {
    const data = createRichData()
    withSecondNode(data).supplements[0]!.sourceAnswerVersionId = 'answer-1'

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'nodes[1].supplements[0].sourceAnswerVersionId',
        '摘要必须绑定来源节点的一个回答版本',
      ),
    ).toBe(true)
  })

  it('rejects a supplement whose source node or answer version is missing', () => {
    const missingNode = createRichData()
    withSecondNode(missingNode).supplements[0]!.sourceNodeId = 'node-missing'
    const missingAnswer = createRichData()
    withSecondNode(missingAnswer).supplements[0]!.sourceAnswerVersionId = 'answer-missing'

    expect(
      hasIssue(
        validateLearningData(missingNode).issues,
        'nodes[1].supplements[0].sourceNodeId',
        '摘要来源节点不存在',
      ),
    ).toBe(true)
    expect(
      hasIssue(
        validateLearningData(missingAnswer).issues,
        'nodes[1].supplements[0].sourceAnswerVersionId',
        '摘要来源回答版本不存在',
      ),
    ).toBe(true)
  })

  it('rejects a retell record bound to an answer version of another node', () => {
    const data = createRichData()
    withFourthNode(data).retell!.answerVersionId = 'answer-1'

    const result = validateLearningData(data)

    expect(
      hasIssue(result.issues, 'nodes[3].retell.answerVersionId', '必须绑定本节点'),
    ).toBe(true)
  })

  it('rejects a retell record whose answer version does not exist', () => {
    const data = createRichData()
    withFourthNode(data).retell!.answerVersionId = 'answer-missing'

    const result = validateLearningData(data)

    expect(
      hasIssue(result.issues, 'nodes[3].retell.answerVersionId', '回答版本不存在'),
    ).toBe(true)
  })
})

describe('validateLearningData diagram invariants', () => {
  it('rejects a stored diagram with a numeric token outside its sources', () => {
    const data = createRichData()
    const diagram = withThirdNode(data).answers[0]!.diagrams[0]!
    diagram.spec.title = '等待 7 秒'

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(
      hasIssue(
        result.issues,
        'nodes[2].answers[0].diagrams[0].spec.title',
        '数值「7」',
      ),
    ).toBe(true)
  })

  it('rejects a stored diagram whose source quote is absent from the answer context', () => {
    const data = createRichData()
    const diagram = withThirdNode(data).answers[0]!.diagrams[0]!
    diagram.spec.sourceQuotes = ['不存在的引文']

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'nodes[2].answers[0].diagrams[0].spec.sourceQuotes[0]',
        '图示依据引文',
      ),
    ).toBe(true)
  })

  it('rejects a stored diagram with an invalid focus quote', () => {
    const data = createRichData()
    const diagram = withThirdNode(data).answers[0]!.diagrams[0]!
    diagram.focus = { quote: '不存在的焦点句' }

    const result = validateLearningData(data)

    expect(
      hasIssue(result.issues, 'nodes[2].answers[0].diagrams[0].focus.quote', '焦点引文'),
    ).toBe(true)
  })
})

describe('validateLearningData review invariants', () => {
  it('rejects a review question whose source node does not exist', () => {
    const data = createRichData()
    data.reviewQuestions[0]!.sourceNodeId = 'node-missing'

    const result = validateLearningData(data)

    expect(hasIssue(result.issues, 'reviewQuestions[0].sourceNodeId', '来源节点不存在')).toBe(
      true,
    )
  })

  it('rejects a review question whose source answer version belongs to another node', () => {
    const data = createRichData()
    data.reviewQuestions[0]!.sourceAnswerVersionId = 'answer-2'

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'reviewQuestions[0].sourceAnswerVersionId',
        '必须属于来源节点',
      ),
    ).toBe(true)
  })

  it('rejects a review question whose frozen diagram is not on the source answer version', () => {
    const data = createRichData()
    data.reviewQuestions[1]!.diagramIds.push('diagram-missing')

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'reviewQuestions[1].diagramIds[1]',
        '冻结的图示必须全部属于来源回答版本',
      ),
    ).toBe(true)
  })

  it('rejects duplicate frozen diagram IDs', () => {
    const data = createRichData()
    data.reviewQuestions[1]!.diagramIds = ['diagram-1', 'diagram-1']

    expect(validateLearningData(data).ok).toBe(false)
  })

  it('requires lastRating and lastReviewedAt to be present or absent together', () => {
    const data = createRichData()
    data.reviewQuestions[0]!.lastRating = 'mastered'

    const result = validateLearningData(data)

    expect(result.issues.some((issue) => issue.message.includes('必须同时为空或同时存在'))).toBe(
      true,
    )
  })

  it('rejects a review interval outside the 1 to 180 day range', () => {
    const tooLong = createRichData()
    tooLong.reviewQuestions[0]!.intervalDays = 181
    const zero = createRichData()
    zero.reviewQuestions[0]!.intervalDays = 0

    expect(validateLearningData(tooLong).ok).toBe(false)
    expect(validateLearningData(zero).ok).toBe(false)
  })

  it('rejects a review question without records that already has a rating or changed interval', () => {
    const data = createRichData()
    data.reviewQuestions[0]!.lastRating = 'mastered'
    data.reviewQuestions[0]!.lastReviewedAt = '2026-01-10T04:00:00.000Z'
    data.reviewQuestions[0]!.intervalDays = 7

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'reviewQuestions[0].lastRating',
        '没有复习记录时最近评分与最近评分时刻必须为空',
      ),
    ).toBe(true)
    expect(
      hasIssue(
        result.issues,
        'reviewQuestions[0].intervalDays',
        '没有复习记录时间隔必须保持初始值 1 天',
      ),
    ).toBe(true)
  })

  it('rejects an orphan review record', () => {
    const data = createRichData()
    data.reviewRecords.push({
      id: 'rr-orphan',
      reviewQuestionId: 'rq-missing',
      rating: 'mastered',
      reviewedAt: '2026-01-10T04:00:00.000Z',
      reviewedOn: '2026-01-10',
      previousDueOn: '2026-01-10',
      dueOn: '2026-01-17',
      previousIntervalDays: 1,
      intervalDays: 7,
    })

    const result = validateLearningData(data)

    expect(
      hasIssue(result.issues, 'reviewRecords[3].reviewQuestionId', '复习问题不存在'),
    ).toBe(true)
  })

  it('requires the first review record to start with a previous interval of 1 day', () => {
    const data = createRichData()
    data.reviewRecords[0]!.previousIntervalDays = 2

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'reviewRecords[0].previousIntervalDays',
        '首次复习记录的 previousIntervalDays 必须为 1',
      ),
    ).toBe(true)
  })

  it('requires consecutive review records to chain previousDueOn', () => {
    const data = createRichData()
    data.reviewRecords[2]!.previousDueOn = '2026-01-07'

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'reviewRecords[2].previousDueOn',
        'previousDueOn 必须等于上一条记录的 dueOn',
      ),
    ).toBe(true)
  })

  it('requires consecutive review records to chain previousIntervalDays', () => {
    const data = createRichData()
    data.reviewRecords[2]!.previousIntervalDays = 16
    data.reviewRecords[2]!.intervalDays = 32
    data.reviewRecords[2]!.dueOn = '2026-02-09'
    data.reviewQuestions[2]!.intervalDays = 32
    data.reviewQuestions[2]!.dueOn = '2026-02-09'

    const result = validateLearningData(data)

    expect(
      result.issues.some(
        (issue) =>
          issue.path === 'reviewRecords[2].previousIntervalDays' &&
          issue.message.includes('previousIntervalDays 必须等于上一条'),
      ),
    ).toBe(true)
  })

  it('requires the review question fields to match the last review record', () => {
    const dueMismatch = createRichData()
    dueMismatch.reviewQuestions[2]!.dueOn = '2026-01-21'
    const intervalMismatch = createRichData()
    intervalMismatch.reviewQuestions[2]!.intervalDays = 7
    const ratingMismatch = createRichData()
    ratingMismatch.reviewQuestions[2]!.lastRating = 'partially_mastered'
    const reviewedAtMismatch = createRichData()
    reviewedAtMismatch.reviewQuestions[2]!.lastReviewedAt = '2026-01-09T04:00:00.000Z'

    expect(
      hasIssue(
        validateLearningData(dueMismatch).issues,
        'reviewQuestions[2].dueOn',
        '最后一条复习记录的 dueOn',
      ),
    ).toBe(true)
    expect(
      hasIssue(
        validateLearningData(intervalMismatch).issues,
        'reviewQuestions[2].intervalDays',
        '最后一条复习记录的 intervalDays',
      ),
    ).toBe(true)
    expect(
      hasIssue(
        validateLearningData(ratingMismatch).issues,
        'reviewQuestions[2].lastRating',
        '最后一条复习记录的 rating',
      ),
    ).toBe(true)
    expect(
      hasIssue(
        validateLearningData(reviewedAtMismatch).issues,
        'reviewQuestions[2].lastReviewedAt',
        '最后一条复习记录的 reviewedAt',
      ),
    ).toBe(true)
  })

  it('rejects a single review record with an interval or due date inconsistent with its rating', () => {
    const badInterval = createRichData()
    badInterval.reviewRecords[0]!.intervalDays = 3
    const badDue = createRichData()
    badDue.reviewRecords[0]!.dueOn = '2026-01-11'
    const reviewedTooEarly = createRichData()
    reviewedTooEarly.reviewRecords[0]!.reviewedOn = '2026-01-08'

    expect(
      hasIssue(
        validateLearningData(badInterval).issues,
        'reviewRecords[0].intervalDays',
        '该评分后的间隔必须为 1 天',
      ),
    ).toBe(true)
    expect(
      hasIssue(
        validateLearningData(badDue).issues,
        'reviewRecords[0].dueOn',
        '到期日必须为复习日加 1 天',
      ),
    ).toBe(true)
    expect(
      hasIssue(
        validateLearningData(reviewedTooEarly).issues,
        'reviewRecords[0].reviewedOn',
        '复习日不能早于上次到期日',
      ),
    ).toBe(true)
  })
})

describe('validateLearningData blind test invariants', () => {
  it('rejects a blind test item that references a missing question', () => {
    const data = createRichData()
    data.blindTests[1]!.items[0]!.questionId = 'rq-missing'

    const result = validateLearningData(data)

    expect(
      hasIssue(
        result.issues,
        'blindTests[1].items[0].questionId',
        '盲测题目引用的复习问题不存在',
      ),
    ).toBe(true)
  })

  it('rejects duplicate questions in a blind test', () => {
    const data = createRichData()
    data.blindTests[1]!.items[0]!.questionId = 'rq-2'

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(result.issues.some((issue) => issue.message.includes('盲测题目「rq-2」重复'))).toBe(true)
  })

  it('rejects blind tests with fewer than 3 or more than 5 items', () => {
    const tooFew = createRichData()
    tooFew.blindTests[1]!.items = [
      { questionId: 'rq-1', correct: true },
      { questionId: 'rq-2', correct: false },
    ]
    const tooMany = createRichData()
    tooMany.blindTests[1]!.items = Array.from({ length: 6 }, (_unused, index) => ({
      questionId: `rq-${index + 1}`,
      correct: true,
    }))

    expect(validateLearningData(tooFew).ok).toBe(false)
    expect(validateLearningData(tooMany).ok).toBe(false)
  })
})

describe('validateLearningData budget', () => {
  it('rejects data larger than the 8 MiB canonical JSON budget', () => {
    const data = createRichData()
    data.reviewQuestions[0]!.explanation = 'a'.repeat(DATA_BUDGET_BYTES + 1)

    const result = validateLearningData(data)

    expect(result.ok).toBe(false)
    expect(
      result.issues.some(
        (issue) => issue.path === 'data' && issue.message.includes('超过'),
      ),
    ).toBe(true)
  })

  it('measures the canonical JSON UTF-8 byte length', () => {
    const data = createRichData()

    expect(measureLearningDataBytes(data)).toBe(
      Buffer.byteLength(canonicalJsonStringify(data), 'utf8'),
    )
  })
})

describe('utf8ByteLength', () => {
  it('counts ASCII, two-byte, three-byte and surrogate pair characters', () => {
    expect(utf8ByteLength('abc')).toBe(3)
    expect(utf8ByteLength('é')).toBe(2)
    expect(utf8ByteLength('中文')).toBe(6)
    expect(utf8ByteLength('😀')).toBe(4)
  })

  it('counts an isolated surrogate as three bytes', () => {
    expect(utf8ByteLength('\ud800')).toBe(3)
  })
})

describe('validateLearningState', () => {
  function makeState(overrides: Partial<LearningState> = {}): LearningState {
    return {
      revision: 1,
      data: createRichData(),
      recentRequests: [
        {
          requestId: 'req-1',
          requestHash: 'hash-1',
          result: { topicId: 'topic-1' },
          revision: 1,
        },
      ],
      ...overrides,
    }
  }

  it('accepts a valid persisted state with receipts', () => {
    expect(validateLearningState(makeState())).toEqual({ ok: true, issues: [] })
  })

  it('rejects a negative revision', () => {
    expect(validateLearningState(makeState({ revision: -1 })).ok).toBe(false)
  })

  it('rejects duplicate request IDs', () => {
    const state = makeState()
    state.recentRequests.push({ ...state.recentRequests[0]!, requestHash: 'hash-2' })

    const result = validateLearningState(state)

    expect(
      hasIssue(result.issues, 'recentRequests[1].requestId', '重复'),
    ).toBe(true)
  })

  it('rejects a receipt revision later than the current revision', () => {
    const state = makeState()
    state.recentRequests[0]!.revision = 2

    const result = validateLearningState(state)

    expect(
      hasIssue(
        result.issues,
        'recentRequests[0].revision',
        '不能大于当前状态 revision',
      ),
    ).toBe(true)
  })

  it('rejects more than 200 receipts', () => {
    const state = makeState({
      recentRequests: Array.from({ length: 201 }, (_unused, index) => ({
        requestId: `req-${index}`,
        requestHash: `hash-${index}`,
        result: {},
        revision: 1,
      })),
    })

    expect(validateLearningState(state).ok).toBe(false)
  })

  it('prefixes nested data issues with data.', () => {
    const state = makeState()
    withFirstNode(state.data).answers[0]!.concepts.push('不存在于正文')

    const result = validateLearningState(state)

    expect(result.ok).toBe(false)
    expect(
      result.issues.some(
        (issue) =>
          issue.path === 'data.nodes[0].answers[0].concepts[2]' &&
          issue.message.includes('未出现在回答可见文本中'),
      ),
    ).toBe(true)
  })
})
