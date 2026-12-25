import { describe, expect, it } from 'vitest'
import {
  parseJsonObject,
  validateAnswerDraftOutput,
  validateDiagramOutput,
  validateRetellOutput,
  validateReviewOutput,
  validateSummaryOutput,
} from '../../../../src/host/generation'
import type { DiagramValidationContext } from '../../../../src/shared'
import { FLOW_SPEC } from '../../support/fixtures'

const DIAGRAM_CONTEXT: DiagramValidationContext = {
  question: '确认应答有什么用？',
  answerMarkdown: '确认应答表明接收方已收到数据，确认号是 32 位。',
}

function issuesOf(result: ReturnType<typeof parseJsonObject>): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.message)
}

describe('parseJsonObject', () => {
  it('accepts a bare JSON object', () => {
    expect(parseJsonObject('{"text":"摘要"}')).toEqual({
      ok: true,
      value: { text: '摘要' },
    })
  })

  it('accepts an object wrapped in a Markdown code fence', () => {
    expect(parseJsonObject('```json\n{"text":"摘要"}\n```')).toEqual({
      ok: true,
      value: { text: '摘要' },
    })
  })

  it('extracts a single object surrounded by prose', () => {
    const text = '好的，结果如下：\n{"text":"包含 { 花括号 } 的摘要"}\n以上。'

    expect(parseJsonObject(text)).toEqual({
      ok: true,
      value: { text: '包含 { 花括号 } 的摘要' },
    })
  })

  it('handles nested objects and escaped quotes inside strings', () => {
    const text = '{"a":{"b":[{"c":"他说\\"你好\\""}]},"d":1}'

    expect(parseJsonObject(text)).toEqual({
      ok: true,
      value: { a: { b: [{ c: '他说"你好"' }] }, d: 1 },
    })
  })

  it.each([
    ['empty text', '   '],
    ['top-level array', '[{"text":"摘要"}]'],
    ['top-level scalar', '"摘要"'],
    ['top-level null', 'null'],
    ['invalid JSON', '{"text":'],
    ['no object', '这里没有任何对象。'],
  ])('rejects %s', (_label, text) => {
    expect(parseJsonObject(text).ok).toBe(false)
  })

  it('rejects text containing more than one JSON object', () => {
    const result = parseJsonObject('{"text":"一"} 与 {"text":"二"}')

    expect(result.ok).toBe(false)
    expect(issuesOf(result).join('')).toContain('只能返回一个 JSON 对象')
  })
})

describe('validateAnswerDraftOutput', () => {
  it('accepts a valid answer draft and returns the parsed value', () => {
    const draft = {
      markdown: 'TCP 通过序列号与确认应答保证可靠传输。',
      concepts: ['序列号'],
      suggestedQuestions: ['序列号如何回绕？'],
    }

    expect(validateAnswerDraftOutput(JSON.stringify(draft))).toEqual({
      ok: true,
      value: draft,
    })
  })

  it('rejects a concept absent from visible text and an extra field', () => {
    const badConcept = validateAnswerDraftOutput(
      JSON.stringify({
        markdown: 'TCP 通过序列号保证可靠传输。',
        concepts: ['确认应答'],
        suggestedQuestions: [],
      }),
    )
    const extraField = validateAnswerDraftOutput(
      JSON.stringify({
        markdown: '正文。',
        concepts: [],
        suggestedQuestions: [],
        extra: true,
      }),
    )

    expect(badConcept.ok).toBe(false)
    expect(extraField.ok).toBe(false)
  })

  it('rejects an invalid link and propagates parse failures as issues', () => {
    const badLink = validateAnswerDraftOutput(
      JSON.stringify({
        markdown: '参考 [脚本](javascript:alert(1))。',
        concepts: [],
        suggestedQuestions: [],
      }),
    )
    const malformed = validateAnswerDraftOutput('这不是 JSON')

    expect(badLink.ok).toBe(false)
    expect(malformed.ok).toBe(false)
    if (!malformed.ok) {
      expect(malformed.issues[0]?.path).toBe('$')
    }
  })

  it('accepts an external Markdown link with its visible text as a concept', () => {
    const result = validateAnswerDraftOutput(
      JSON.stringify({
        markdown: '参考 [资料](https://example.com)。',
        concepts: ['资料'],
        suggestedQuestions: [],
      }),
    )

    expect(result.ok).toBe(true)
  })
})

describe('validateDiagramOutput', () => {
  it('accepts an applicable valid diagram', () => {
    const result = validateDiagramOutput(
      JSON.stringify({ applicable: true, spec: FLOW_SPEC }),
      DIAGRAM_CONTEXT,
    )

    expect(result).toEqual({
      ok: true,
      value: { applicable: true, spec: FLOW_SPEC },
    })
  })

  it('accepts an inapplicable result with a reason', () => {
    expect(
      validateDiagramOutput(
        JSON.stringify({ applicable: false, reason: '不适合图示。' }),
        DIAGRAM_CONTEXT,
      ),
    ).toEqual({
      ok: true,
      value: { applicable: false, reason: '不适合图示。' },
    })
  })

  it('rejects an inapplicable result with an empty reason and mixed fields', () => {
    expect(
      validateDiagramOutput(
        JSON.stringify({ applicable: false, reason: '   ' }),
        DIAGRAM_CONTEXT,
      ).ok,
    ).toBe(false)
    expect(
      validateDiagramOutput(
        JSON.stringify({ applicable: false, reason: '不适合。', spec: FLOW_SPEC }),
        DIAGRAM_CONTEXT,
      ).ok,
    ).toBe(false)
  })

  it('rejects a diagram with a numeric token absent from its sources', () => {
    const result = validateDiagramOutput(
      JSON.stringify({ applicable: true, spec: { ...FLOW_SPEC, title: '等待 7 秒' } }),
      DIAGRAM_CONTEXT,
    )

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.issues).toEqual([
        expect.objectContaining({
          path: 'spec.title',
          message: expect.stringContaining('数值「7」'),
        }),
      ])
    }
  })

  it('rejects a diagram with an unknown kind or missing fields', () => {
    expect(
      validateDiagramOutput(
        JSON.stringify({ applicable: true, spec: { ...FLOW_SPEC, kind: 'mindmap' } }),
        DIAGRAM_CONTEXT,
      ).ok,
    ).toBe(false)
    expect(
      validateDiagramOutput(JSON.stringify({ applicable: true }), DIAGRAM_CONTEXT).ok,
    ).toBe(false)
  })
})

describe('validateRetellOutput', () => {
  it('accepts a valid evaluation', () => {
    const evaluation = {
      verdict: 'incorrect',
      basis: '与回答冲突。',
      issues: [{ kind: 'error', detail: '把确认号说成了序列号。' }],
      insufficientEvidence: false,
    }

    expect(validateRetellOutput(JSON.stringify(evaluation))).toEqual({
      ok: true,
      value: evaluation,
    })
  })

  it('rejects a non-correct verdict without issues and allows correct without issues', () => {
    expect(
      validateRetellOutput(
        JSON.stringify({
          verdict: 'partially_correct',
          basis: '依据。',
          issues: [],
          insufficientEvidence: false,
        }),
      ).ok,
    ).toBe(false)
    expect(
      validateRetellOutput(
        JSON.stringify({
          verdict: 'correct',
          basis: '依据。',
          issues: [],
          insufficientEvidence: false,
        }),
      ).ok,
    ).toBe(true)
  })
})

describe('validateSummaryOutput', () => {
  it('accepts a non-empty summary and rejects empty or extra fields', () => {
    expect(validateSummaryOutput('{"text":"摘要"}')).toEqual({
      ok: true,
      value: { text: '摘要' },
    })
    expect(validateSummaryOutput('{"text":""}').ok).toBe(false)
    expect(validateSummaryOutput('{"text":"摘要","extra":1}').ok).toBe(false)
  })
})

describe('validateReviewOutput', () => {
  it('accepts a valid review draft with an empty explanation', () => {
    const draft = { question: '问题？', referenceAnswer: '答案。', explanation: '' }

    expect(validateReviewOutput(JSON.stringify(draft))).toEqual({
      ok: true,
      value: draft,
    })
  })

  it('rejects an empty question or reference answer', () => {
    expect(
      validateReviewOutput(
        JSON.stringify({ question: '  ', referenceAnswer: '答案。', explanation: '' }),
      ).ok,
    ).toBe(false)
    expect(
      validateReviewOutput(
        JSON.stringify({ question: '问题？', referenceAnswer: '  ', explanation: '' }),
      ).ok,
    ).toBe(false)
  })
})
