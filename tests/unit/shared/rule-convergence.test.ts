import { describe, expect, it } from 'vitest'
import {
  applyMutation,
  validateLearningData,
  type Anchor,
  type ErrorCode,
  type GenerateRequest,
  type LearningData,
  type Mutation,
} from '../../../src/shared'
import { resolveGenerationContext } from '../../../src/host/generation'
import {
  FLOW_SPEC,
  createIds,
  createRichData,
  expectDomainError,
  makeContext,
  makeDraft,
} from '../support/fixtures'

interface IssueExpectation {
  path: string
  message: string
}

interface MutationErrorExpectation {
  code: ErrorCode
  message: string
  issues?: IssueExpectation[]
}

interface ContextErrorExpectation {
  code: ErrorCode
  message: string
}

interface AnchorCase {
  name: string
  anchor: Pick<Anchor, 'origin' | 'quote'>
  accepted: boolean
  validationIssue?: IssueExpectation
  mutationError?: MutationErrorExpectation
  contextError?: ContextErrorExpectation
}

interface FocusCase {
  name: string
  quote: string
  accepted: boolean
  validationIssue?: IssueExpectation
  mutationError?: MutationErrorExpectation
  contextError?: ContextErrorExpectation
}

const SELECTION_ABSENT_MESSAGE =
  '锚点引文不在父节点当前活动回答的可见文本中，请重新选择后追问。'
const CONCEPT_ABSENT_MESSAGE = '概念锚点必须引用父节点当前活动回答的一个概念。'
const FOCUS_ABSENT_MESSAGE = '图示焦点引文不在目标回答的可见文本中，请重新选择后重试。'
const FOCUS_VALIDATION_MESSAGE = '图示焦点引文规范化后必须出现在目标回答中。'

/** 给根回答增加 TCP 概念，使 NFKC 全角概念引用在三层都成立。 */
function anchorData(): LearningData {
  const data = createRichData()
  data.nodes[0]!.answers[0]!.concepts.push('TCP')
  return data
}

const ANCHOR_CASES: readonly AnchorCase[] = [
  {
    name: 'accepts an exact selection quote',
    anchor: { origin: 'selection', quote: '序列号' },
    accepted: true,
  },
  {
    name: 'accepts a full-width selection quote normalized with whitespace folding',
    anchor: { origin: 'selection', quote: '　ＴＣＰ　' },
    accepted: true,
  },
  {
    name: 'accepts an exact concept quote',
    anchor: { origin: 'concept', quote: '确认应答' },
    accepted: true,
  },
  {
    name: 'accepts a full-width concept quote normalized before exact comparison',
    anchor: { origin: 'concept', quote: 'ＴＣＰ' },
    accepted: true,
  },
  {
    name: 'rejects a missing selection quote',
    anchor: { origin: 'selection', quote: '不存在的选区' },
    accepted: false,
    validationIssue: {
      path: 'nodes[1].anchor',
      message: '选区锚点的引文必须出现在来源回答版本的可见文本中。',
    },
    mutationError: {
      code: 'PRECONDITION_FAILED',
      message: SELECTION_ABSENT_MESSAGE,
    },
    contextError: {
      code: 'PRECONDITION_FAILED',
      message: SELECTION_ABSENT_MESSAGE,
    },
  },
  {
    name: 'rejects a concept quote that is only a substring',
    anchor: { origin: 'concept', quote: '确认' },
    accepted: false,
    validationIssue: {
      path: 'nodes[1].anchor',
      message: '概念锚点的引文必须等于来源回答版本的一个概念。',
    },
    mutationError: {
      code: 'PRECONDITION_FAILED',
      message: CONCEPT_ABSENT_MESSAGE,
    },
    contextError: {
      code: 'PRECONDITION_FAILED',
      message: CONCEPT_ABSENT_MESSAGE,
    },
  },
  {
    name: 'rejects answer text that is not a concept for a concept anchor',
    anchor: { origin: 'concept', quote: '可靠传输' },
    accepted: false,
    validationIssue: {
      path: 'nodes[1].anchor',
      message: '概念锚点的引文必须等于来源回答版本的一个概念。',
    },
    mutationError: {
      code: 'PRECONDITION_FAILED',
      message: CONCEPT_ABSENT_MESSAGE,
    },
    contextError: {
      code: 'PRECONDITION_FAILED',
      message: CONCEPT_ABSENT_MESSAGE,
    },
  },
  {
    name: 'rejects a whitespace-only anchor quote via the schema in validation and mutations',
    anchor: { origin: 'selection', quote: '   ' },
    accepted: false,
    validationIssue: {
      path: 'nodes[1].anchor.quote',
      message: '引文不能为空。',
    },
    mutationError: {
      code: 'BAD_REQUEST',
      message: '变更内容无效。',
      issues: [{ path: 'anchor.quote', message: '引文不能为空。' }],
    },
    contextError: {
      code: 'BAD_REQUEST',
      message: '锚点引文不能为空。',
    },
  },
  {
    name: 'rejects a full-width whitespace anchor quote with the same per-layer behavior',
    anchor: { origin: 'concept', quote: '　　' },
    accepted: false,
    validationIssue: {
      path: 'nodes[1].anchor.quote',
      message: '引文不能为空。',
    },
    mutationError: {
      code: 'BAD_REQUEST',
      message: '变更内容无效。',
      issues: [{ path: 'anchor.quote', message: '引文不能为空。' }],
    },
    contextError: {
      code: 'BAD_REQUEST',
      message: '锚点引文不能为空。',
    },
  },
]

const FOCUS_CASES: readonly FocusCase[] = [
  {
    name: 'accepts an exact focus quote',
    quote: '确认应答',
    accepted: true,
  },
  {
    name: 'accepts a full-width focus quote normalized with NFKC',
    quote: '　３２　',
    accepted: true,
  },
  {
    name: 'rejects a focus quote absent from the target answer',
    quote: '不存在的焦点',
    accepted: false,
    validationIssue: {
      path: 'nodes[2].answers[0].diagrams[0].focus.quote',
      message: FOCUS_VALIDATION_MESSAGE,
    },
    mutationError: {
      code: 'BAD_REQUEST',
      message: '图示规格无效，请重新生成。',
      issues: [{ path: 'focus.quote', message: FOCUS_VALIDATION_MESSAGE }],
    },
    contextError: {
      code: 'PRECONDITION_FAILED',
      message: FOCUS_ABSENT_MESSAGE,
    },
  },
  {
    name: 'rejects a whitespace-only focus quote: schema catches storage, context checks the precondition',
    quote: '   ',
    accepted: false,
    validationIssue: {
      path: 'nodes[2].answers[0].diagrams[0].focus.quote',
      message: '引文不能为空。',
    },
    mutationError: {
      code: 'BAD_REQUEST',
      message: '变更内容无效。',
      issues: [{ path: 'focus.quote', message: '引文不能为空。' }],
    },
    contextError: {
      code: 'PRECONDITION_FAILED',
      message: FOCUS_ABSENT_MESSAGE,
    },
  },
]

function anchorRequest(anchor: Anchor): GenerateRequest {
  return {
    expectedRevision: 1,
    task: 'answer-followup',
    input: { parentNodeId: 'node-1', anchor, question: '追问？' },
  }
}

function anchorMutation(anchor: Anchor): Mutation {
  return {
    type: 'create-follow-up',
    parentNodeId: 'node-1',
    anchor,
    question: '追问？',
    answer: makeDraft(),
  }
}

function focusRequest(quote: string): GenerateRequest {
  return {
    expectedRevision: 1,
    task: 'diagram',
    input: { nodeId: 'node-3', answerVersionId: 'answer-3', focus: { quote } },
  }
}

function focusMutation(quote: string): Mutation {
  return {
    type: 'save-diagram',
    nodeId: 'node-3',
    answerVersionId: 'answer-3',
    focus: { quote },
    spec: FLOW_SPEC,
  }
}

describe('anchor quote matching across validation, mutations and generation context', () => {
  it.each(ANCHOR_CASES)('$name', (testCase) => {
    const anchor: Anchor = { answerVersionId: 'answer-1', ...testCase.anchor }
    const validationData = anchorData()
    validationData.nodes[1]!.anchor = anchor
    const validation = validateLearningData(validationData)
    const mutation = anchorMutation(anchor)
    const contextRequest = anchorRequest(anchor)

    if (testCase.accepted) {
      expect(validation).toEqual({ ok: true, issues: [] })
      const outcome = applyMutation(
        anchorData(),
        mutation,
        makeContext({ ids: createIds('node-new', 'answer-new') }),
      )
      expect(outcome.result).toEqual({
        treeId: 'tree-1',
        nodeId: 'node-new',
        answerVersionId: 'answer-new',
      })
      const context = resolveGenerationContext(anchorData(), contextRequest)
      expect(context.task).toBe('answer-followup')
      expect(context.promptContext).toContain('### 锚点')
      return
    }

    expect(validation).toEqual({
      ok: false,
      issues: [testCase.validationIssue!],
    })
    const mutationError = expectDomainError(
      () =>
        applyMutation(
          anchorData(),
          mutation,
          makeContext({ ids: createIds('node-new', 'answer-new') }),
        ),
      testCase.mutationError!.code,
    )
    expect(mutationError.message).toBe(testCase.mutationError!.message)
    expect(mutationError.details?.issues).toEqual(testCase.mutationError!.issues)
    const contextError = expectDomainError(
      () => resolveGenerationContext(anchorData(), contextRequest),
      testCase.contextError!.code,
    )
    expect(contextError.message).toBe(testCase.contextError!.message)
  })
})

describe('focus quote matching across validation, mutations and generation context', () => {
  it.each(FOCUS_CASES)('$name', (testCase) => {
    const validationData = createRichData()
    validationData.nodes[2]!.answers[0]!.diagrams[0]!.focus = {
      quote: testCase.quote,
    }
    const validation = validateLearningData(validationData)
    const mutation = focusMutation(testCase.quote)
    const contextRequest = focusRequest(testCase.quote)

    if (testCase.accepted) {
      expect(validation).toEqual({ ok: true, issues: [] })
      const outcome = applyMutation(
        createRichData(),
        mutation,
        makeContext({ ids: createIds('diagram-new') }),
      )
      expect(outcome.result).toEqual({
        treeId: 'tree-1',
        nodeId: 'node-3',
        answerVersionId: 'answer-3',
        diagramId: 'diagram-new',
      })
      const context = resolveGenerationContext(createRichData(), contextRequest)
      expect(context.task).toBe('diagram')
      expect(context.diagram?.focusQuote).toBe(testCase.quote)
      return
    }

    expect(validation).toEqual({
      ok: false,
      issues: [testCase.validationIssue!],
    })
    const mutationError = expectDomainError(
      () =>
        applyMutation(
          createRichData(),
          mutation,
          makeContext({ ids: createIds('diagram-new') }),
        ),
      testCase.mutationError!.code,
    )
    expect(mutationError.message).toBe(testCase.mutationError!.message)
    expect(mutationError.details?.issues).toEqual(testCase.mutationError!.issues)
    const contextError = expectDomainError(
      () => resolveGenerationContext(createRichData(), contextRequest),
      testCase.contextError!.code,
    )
    expect(contextError.message).toBe(testCase.contextError!.message)
  })
})
