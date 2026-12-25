import { describe, expect, it } from 'vitest'
import {
  LearningDomainError,
  type GenerateRequest,
  type LearningSnapshot,
} from '../../../../src/shared'
import {
  DIRECT_SYSTEM_PROMPT,
  GenerationCancelledError,
  isGenerationCancelled,
  type AnswerAgentRequest,
  type AnswerAgentRunner,
} from '../../../../src/host/generation'
import { FLOW_SPEC } from '../../support/fixtures'
import {
  chunkReasoningOnly,
  chunkText,
  chunkToolCall,
  makeLlm,
  makeTestService,
  richSnapshot,
} from '../../support/generation'

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('预期 Promise 拒绝，但调用了成功返回。')
}

async function expectDomainFailure(
  promise: Promise<unknown>,
  code: string,
): Promise<LearningDomainError> {
  const error = await rejection(promise)
  expect(error).toBeInstanceOf(LearningDomainError)
  const domainError = error as LearningDomainError
  expect(domainError.code).toBe(code)
  return domainError
}

function summaryRequest(): GenerateRequest {
  return {
    expectedRevision: 1,
    task: 'summary-draft',
    input: { nodeId: 'node-2', baseAnswerVersionId: 'answer-2' },
  }
}

function retellRequest(): GenerateRequest {
  return {
    expectedRevision: 1,
    task: 'retell-evaluate',
    input: {
      nodeId: 'node-3',
      answerVersionId: 'answer-3',
      explanation: '我的讲解。',
    },
  }
}

function reviewRequest(): GenerateRequest {
  return {
    expectedRevision: 1,
    task: 'review-draft',
    input: { nodeId: 'node-1', sourceAnswerVersionId: 'answer-1' },
  }
}

function diagramRequest(focus?: { quote: string }): GenerateRequest {
  return {
    expectedRevision: 1,
    task: 'diagram',
    input: {
      nodeId: 'node-3',
      answerVersionId: 'answer-3',
      ...(focus === undefined ? {} : { focus }),
    },
  }
}

async function waitUntil(predicate: () => boolean, timeoutMs = 1000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error('等待条件超时。')
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

describe('GenerationService direct generation success', () => {
  it('returns a validated summary draft from the fake model without touching an agent', async () => {
    const captured = makeLlm([{ chunks: chunkText('{"text":"要点摘要"}') }])
    const service = makeTestService({ llm: captured.llm })

    const result = await service.generate(summaryRequest())

    expect(result).toEqual({ baseRevision: 1, result: { text: '要点摘要' } })
    expect(captured.calls()).toBe(1)
    expect(captured.configs[0]).toEqual({
      provider: 'test-provider',
      model: 'test-model',
    })
    expect(captured.systems[0]).toBe(DIRECT_SYSTEM_PROMPT)
    expect(captured.prompts[0]).toContain('### 父节点问题\nTCP 如何保证可靠传输？')
    expect(captured.prompts[0]).toContain('### 锚点\n序列号')
    expect(captured.prompts[0]).toContain('### 当前问题\n序列号如何回绕？')
    expect(captured.prompts[0]).toContain('### 活动回答\n序列号是 32 位字段，按 2^32 取模回绕。')
    expect(captured.prompts[0]).toContain('输出要求')
    expect(captured.prompts[0]).not.toContain('为什么序号是 32 位？')
    expect(captured.prompts[0]).not.toContain('B+ 树为什么适合范围查询？')
    expect(captured.prompts[0]).not.toContain('PRESET_SYSTEM_MARK')
  })

  it('returns a validated retell evaluation with the user explanation as context', async () => {
    const captured = makeLlm([
      {
        chunks: chunkText(
          JSON.stringify({
            verdict: 'partially_correct',
            basis: '提到了确认应答，但没有说明确认号。',
            issues: [{ kind: 'omission', detail: '遗漏了确认号。' }],
            insufficientEvidence: false,
          }),
        ),
      },
    ])
    const service = makeTestService({ llm: captured.llm })

    const result = await service.generate(retellRequest())

    expect(result.result).toEqual({
      verdict: 'partially_correct',
      basis: '提到了确认应答，但没有说明确认号。',
      issues: [{ kind: 'omission', detail: '遗漏了确认号。' }],
      insufficientEvidence: false,
    })
    expect(captured.prompts[0]).toContain('### 当前问题\n确认应答有什么用？')
    expect(captured.prompts[0]).toContain(
      '### 目标回答\n确认应答表明接收方已收到数据，确认号是 32 位。',
    )
    expect(captured.prompts[0]).toContain('### 用户讲解\n我的讲解。')
    expect(captured.prompts[0]).not.toContain('为什么序号是 32 位？')
    expect(captured.prompts[0]).not.toContain('B+ 树为什么适合范围查询？')
  })

  it('returns a validated review draft including an empty explanation', async () => {
    const captured = makeLlm([
      {
        chunks: chunkText(
          JSON.stringify({
            question: '确认应答的作用是什么？',
            referenceAnswer: '表示接收方已收到数据。',
            explanation: '',
          }),
        ),
      },
    ])
    const service = makeTestService({ llm: captured.llm })

    const result = await service.generate(reviewRequest())

    expect(result.result).toEqual({
      question: '确认应答的作用是什么？',
      referenceAnswer: '表示接收方已收到数据。',
      explanation: '',
    })
    expect(captured.prompts[0]).toContain('### 当前问题\nTCP 如何保证可靠传输？')
    expect(captured.prompts[0]).toContain('（根节点，无来源）')
    expect(captured.prompts[0]).toContain('### 目标回答\nTCP 通过序列号与确认应答保证可靠传输。')
  })

  it('returns an applicable diagram spec and includes the selected focus in context', async () => {
    const captured = makeLlm([
      {
        chunks: chunkText(JSON.stringify({ applicable: true, spec: FLOW_SPEC })),
      },
    ])
    const service = makeTestService({ llm: captured.llm })

    const result = await service.generate(diagramRequest({ quote: '确认应答' }))

    expect(result.result).toEqual({ applicable: true, spec: FLOW_SPEC })
    expect(captured.prompts[0]).toContain('### 当前问题\n确认应答有什么用？')
    expect(captured.prompts[0]).toContain(
      '### 目标回答\n确认应答表明接收方已收到数据，确认号是 32 位。',
    )
    expect(captured.prompts[0]).toContain('### 图示焦点（所选句）\n确认应答')
    expect(captured.prompts[0]).toContain('确认应答')
  })

  it('returns an inapplicable diagram result as a successful response', async () => {
    const captured = makeLlm([
      { chunks: chunkText('{"applicable":false,"reason":"内容不适合图示。"}') },
    ])
    const service = makeTestService({ llm: captured.llm })

    const result = await service.generate(diagramRequest())

    expect(result).toEqual({
      baseRevision: 1,
      result: { applicable: false, reason: '内容不适合图示。' },
    })
    expect(captured.prompts[0]).not.toContain('图示焦点（所选句）')
  })

  it('ignores reasoning blocks and accepts a fenced JSON object with multiple text blocks', async () => {
    const json = '{"text":"多块摘要"}'
    const chunks = [
      { type: 'block-start', index: 0, blockType: 'reasoning' },
      { type: 'reasoning-delta', index: 0, text: 'SECRET_REASONING' },
      { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'SECRET_REASONING' } },
      { type: 'text-delta', index: 1, text: '```json\n' },
      { type: 'text-delta', index: 1, text: json.slice(0, 6) },
      { type: 'text-delta', index: 1, text: json.slice(6) },
      { type: 'text-delta', index: 1, text: '\n```' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]
    const captured = makeLlm([{ chunks }])

    const result = await makeTestService({ llm: captured.llm }).generate(summaryRequest())

    expect(result.result).toEqual({ text: '多块摘要' })
    expect(captured.calls()).toBe(1)
  })
})

describe('GenerationService direct generation repair', () => {
  it('repairs invalid summary output once with context, previous output and issues', async () => {
    const captured = makeLlm([
      { chunks: chunkText('{"text":""}') },
      { chunks: chunkText('{"text":"修复后的摘要"}') },
    ])
    const service = makeTestService({ llm: captured.llm })

    const result = await service.generate(summaryRequest())

    expect(result.result).toEqual({ text: '修复后的摘要' })
    expect(captured.calls()).toBe(2)
    expect(captured.prompts[1]).toContain('### 当前问题\n序列号如何回绕？')
    expect(captured.prompts[1]).toContain('上一次输出')
    expect(captured.prompts[1]).toContain('{"text":""}')
    expect(captured.prompts[1]).toContain('校验问题')
    expect(captured.prompts[1]).toContain('摘要')
  })

  it('repairs a diagram whose numeric token is outside its sources, then accepts the fix', async () => {
    const invalidSpec = { ...FLOW_SPEC, title: '等待 7 秒' }
    const captured = makeLlm([
      { chunks: chunkText(JSON.stringify({ applicable: true, spec: invalidSpec })) },
      { chunks: chunkText(JSON.stringify({ applicable: true, spec: FLOW_SPEC })) },
    ])
    const service = makeTestService({ llm: captured.llm })

    const result = await service.generate(diagramRequest())

    expect(result.result).toEqual({ applicable: true, spec: FLOW_SPEC })
    expect(captured.calls()).toBe(2)
    expect(captured.prompts[1]).toContain('数值「7」')
    expect(captured.prompts[1]).toContain('spec.title')
    expect(captured.prompts[1]).toContain('等待 7 秒')
  })

  it('fails with MODEL_OUTPUT_INVALID after the single repair also fails', async () => {
    const captured = makeLlm([
      { chunks: chunkText('{"text":""}') },
      { chunks: chunkText('{"nope":1}') },
    ])
    const service = makeTestService({ llm: captured.llm })

    const error = await expectDomainFailure(
      service.generate(summaryRequest()),
      'MODEL_OUTPUT_INVALID',
    )

    expect(error.retryable).toBe(true)
    expect(error.details?.issues?.length).toBeGreaterThan(0)
    expect(captured.calls()).toBe(2)
  })

  it('does not repair a diagram whose structure fails schema validation more than once', async () => {
    const badDiagram = { applicable: true, spec: { ...FLOW_SPEC, kind: 'mindmap' } }
    const captured = makeLlm([
      { chunks: chunkText(JSON.stringify(badDiagram)) },
      { chunks: chunkText(JSON.stringify(badDiagram)) },
    ])

    await expectDomainFailure(
      makeTestService({ llm: captured.llm }).generate(diagramRequest()),
      'MODEL_OUTPUT_INVALID',
    )
    expect(captured.calls()).toBe(2)
  })
})

describe('GenerationService direct generation protocol failures', () => {
  it.each([
    ['missing finish', [{ type: 'text-delta', index: 0, text: '{"text":"x"}' }]],
    [
      'non-stop finish',
      [
        { type: 'text-delta', index: 0, text: '{"text":"x"}' },
        { type: 'finish', reason: { kind: 'max-tokens' } },
      ],
    ],
    ['only reasoning', chunkReasoningOnly('只有推理')],
    ['a tool call', chunkToolCall('{"text":"x"}')],
    [
      'only whitespace text',
      [
        { type: 'text-delta', index: 0, text: '   ' },
        { type: 'finish', reason: { kind: 'stop' } },
      ],
    ],
  ])('rejects %s with MODEL_FAILED without repairing', async (_label, chunks) => {
    const captured = makeLlm([{ chunks }])

    const error = await expectDomainFailure(
      makeTestService({ llm: captured.llm }).generate(summaryRequest()),
      'MODEL_FAILED',
    )

    expect(captured.calls()).toBe(1)
    expect(error.retryable).toBe(true)
  })

  it('maps a provider exception to MODEL_FAILED without leaking provider text or retrying', async () => {
    const captured = makeLlm([{ throws: new Error('PROVIDER_SECRET stack trace') }])

    const error = await expectDomainFailure(
      makeTestService({ llm: captured.llm }).generate(summaryRequest()),
      'MODEL_FAILED',
    )

    expect(error.message).not.toContain('PROVIDER_SECRET')
    expect(captured.calls()).toBe(1)
  })

  it('maps a timeout failure to MODEL_FAILED with HTTP 504', async () => {
    const captured = makeLlm([{ throws: { failure: { code: 'TIMEOUT', status: 504 } } }])

    const error = await expectDomainFailure(
      makeTestService({ llm: captured.llm }).generate(summaryRequest()),
      'MODEL_FAILED',
    )

    expect(error.details).toEqual({ httpStatus: 504 })
    expect(captured.calls()).toBe(1)
  })

  it('returns MODEL_NOT_CONFIGURED and never calls the model when the selection is unusable', async () => {
    for (const currentSelection of [
      () => ({ provider: '', model: 'test-model' }),
      () => ({ provider: 'test-provider', model: '   ' }),
      () => null,
      () => {
        throw new Error('settings unavailable')
      },
    ]) {
      const captured = makeLlm([])
      const service = makeTestService({
        llm: captured.llm,
        agentDefaultModel: { currentSelection: currentSelection as never },
      })

      const error = await expectDomainFailure(
        service.generate(summaryRequest()),
        'MODEL_NOT_CONFIGURED',
      )

      expect(error.retryable).toBe(false)
      expect(captured.calls()).toBe(0)
    }
  })
})

describe('GenerationService revision and request checks', () => {
  it('rejects a stale expected revision before calling the model', async () => {
    const captured = makeLlm([])
    const service = makeTestService({ llm: captured.llm })

    const error = await expectDomainFailure(
      service.generate({ ...summaryRequest(), expectedRevision: 9 }),
      'REVISION_CONFLICT',
    )

    expect(error.details).toEqual({ currentRevision: 1 })
    expect(captured.calls()).toBe(0)
  })

  it('discards a completed draft when the revision changed during generation', async () => {
    let reads = 0
    const captured = makeLlm([{ chunks: chunkText('{"text":"过期摘要"}') }])
    const service = makeTestService({
      llm: captured.llm,
      store: {
        snapshot: () => {
          reads += 1
          return richSnapshot(reads === 1 ? 1 : 2)
        },
      },
    })

    const error = await expectDomainFailure(service.generate(summaryRequest()), 'REVISION_CONFLICT')

    expect(error.details).toEqual({ currentRevision: 2 })
    expect(reads).toBe(2)
    expect(captured.calls()).toBe(1)
  })

  it('rejects a structurally invalid generate request as BAD_REQUEST', async () => {
    const captured = makeLlm([])
    const service = makeTestService({ llm: captured.llm })
    const invalid = {
      expectedRevision: 1,
      task: 'answer-initial',
      input: { nodeId: 'node-1' },
    } as unknown as GenerateRequest

    const error = await expectDomainFailure(service.generate(invalid), 'BAD_REQUEST')

    expect(error.details?.issues?.length).toBeGreaterThan(0)
    expect(captured.calls()).toBe(0)
  })

  it('propagates task precondition failures before calling the model', async () => {
    const captured = makeLlm([])
    const service = makeTestService({ llm: captured.llm })

    await expectDomainFailure(
      service.generate({
        expectedRevision: 1,
        task: 'summary-draft',
        input: { nodeId: 'node-4', baseAnswerVersionId: 'answer-4' },
      }),
      'PRECONDITION_FAILED',
    )
    await expectDomainFailure(
      service.generate(diagramRequest({ quote: '不存在的焦点' })),
      'PRECONDITION_FAILED',
    )
    await expectDomainFailure(
      service.generate({
        expectedRevision: 1,
        task: 'review-draft',
        input: { nodeId: 'node-missing', sourceAnswerVersionId: 'answer-1' },
      }),
      'NOT_FOUND',
    )
    expect(captured.calls()).toBe(0)
  })

  it('propagates a store snapshot failure unchanged', async () => {
    const storeError = new Error('STORE_DOWN')
    const captured = makeLlm([])
    const service = makeTestService({
      llm: captured.llm,
      store: {
        snapshot: () => {
          throw storeError
        },
      },
    })

    const error = await rejection(service.generate(summaryRequest()))

    expect(error).toBe(storeError)
    expect(captured.calls()).toBe(0)
  })
})

describe('GenerationService cancellation and disposal', () => {
  it('rejects an already aborted signal without calling the model', async () => {
    const captured = makeLlm([])
    const service = makeTestService({ llm: captured.llm })
    const controller = new AbortController()
    controller.abort()

    const error = await rejection(service.generate(summaryRequest(), controller.signal))

    expect(error).toBeInstanceOf(GenerationCancelledError)
    expect(isGenerationCancelled(error)).toBe(true)
    expect(captured.calls()).toBe(0)
  })

  it('rejects with a cancellation error when aborted during streaming', async () => {
    let started = false
    const captured = makeLlm([
      {
        onStream: async (options, emit) => {
          emit({ type: 'text-delta', index: 0, text: '{"text":"部分' })
          started = true
          await new Promise<void>((resolve) => {
            if (options.signal?.aborted === true) {
              resolve()
              return
            }
            options.signal?.addEventListener('abort', () => resolve(), { once: true })
          })
        },
      },
    ])
    const service = makeTestService({ llm: captured.llm })
    const controller = new AbortController()

    const promise = service.generate(summaryRequest(), controller.signal)
    await waitUntil(() => started)
    controller.abort()

    const error = await rejection(promise)
    expect(isGenerationCancelled(error)).toBe(true)
    expect(error).not.toBeInstanceOf(LearningDomainError)
  })

  it('dispose aborts an active generation, waits for it and rejects later requests', async () => {
    let started = false
    const captured = makeLlm([
      {
        onStream: async (options) => {
          started = true
          await new Promise<void>((resolve) => {
            if (options.signal?.aborted === true) {
              resolve()
              return
            }
            options.signal?.addEventListener('abort', () => resolve(), { once: true })
          })
        },
      },
    ])
    const service = makeTestService({ llm: captured.llm })

    const promise = service.generate(summaryRequest())
    await waitUntil(() => started)
    const disposing = service.dispose()

    const error = await rejection(promise)
    expect(isGenerationCancelled(error)).toBe(true)
    await expect(disposing).resolves.toBeUndefined()

    const afterDispose = await rejection(service.generate(summaryRequest()))
    expect(isGenerationCancelled(afterDispose)).toBe(true)
  })
})

describe('GenerationService answer tasks', () => {
  it('uses the injected answer agent instead of ctx.llm and returns its validated draft', async () => {
    const capturedRequests: AnswerAgentRequest[] = []
    const draft = { markdown: '新回答内容。', concepts: [], suggestedQuestions: [] }
    const runner: AnswerAgentRunner = {
      async run(request, signal) {
        capturedRequests.push(request)
        expect(signal).toBeDefined()
        return draft
      },
    }
    const captured = makeLlm([])
    const service = makeTestService({ llm: captured.llm, answerAgent: runner })

    const result = await service.generate({
      expectedRevision: 1,
      task: 'answer-initial',
      input: { question: '新问题？' },
    })

    expect(result).toEqual({ baseRevision: 1, result: draft })
    expect(captured.calls()).toBe(0)
    expect(capturedRequests).toHaveLength(1)
    expect(capturedRequests[0]?.task).toBe('answer-initial')
    expect(capturedRequests[0]?.context).toContain('新问题？')
    expect(capturedRequests[0]?.context).not.toContain('TCP 如何保证可靠传输？')
  })

  it('passes follow-up and reexplain tasks with their target context', async () => {
    const capturedRequests: AnswerAgentRequest[] = []
    const runner: AnswerAgentRunner = {
      async run(request) {
        capturedRequests.push(request)
        return { markdown: '回答。', concepts: [], suggestedQuestions: [] }
      },
    }
    const service = makeTestService({ answerAgent: runner })

    await service.generate({
      expectedRevision: 1,
      task: 'answer-followup',
      input: {
        parentNodeId: 'node-2',
        anchor: { answerVersionId: 'answer-2', origin: 'selection', quote: '32 位字段' },
        question: '为什么是 32 位？',
      },
    })
    await service.generate({
      expectedRevision: 1,
      task: 'answer-reexplain',
      input: { nodeId: 'node-2', baseAnswerVersionId: 'answer-2' },
    })

    expect(capturedRequests.map((request) => request.task)).toEqual([
      'answer-followup',
      'answer-reexplain',
    ])
    expect(capturedRequests[0]?.context).toContain('序列号如何回绕？')
    expect(capturedRequests[0]?.context).toContain('32 位字段')
    expect(capturedRequests[0]?.context).toContain('为什么是 32 位？')
    expect(capturedRequests[1]?.context).toContain('序列号是 32 位字段')
  })

  it('returns AGENT_UNAVAILABLE when no answer agent is configured for an answer task', async () => {
    const captured = makeLlm([])

    const error = await expectDomainFailure(
      makeTestService({ llm: captured.llm }).generate({
        expectedRevision: 1,
        task: 'answer-initial',
        input: { question: '问题？' },
      }),
      'AGENT_UNAVAILABLE',
    )

    expect(error.retryable).toBe(false)
    expect(captured.calls()).toBe(0)
  })

  it('propagates domain errors and wraps unknown agent errors as AGENT_FAILED', async () => {
    const domain = makeTestService({
      answerAgent: {
        async run() {
          throw new LearningDomainError('AGENT_FAILED', '回答生成超时。', { httpStatus: 504 })
        },
      },
    })
    const domainError = await expectDomainFailure(
      domain.generate({
        expectedRevision: 1,
        task: 'answer-initial',
        input: { question: '问题？' },
      }),
      'AGENT_FAILED',
    )
    expect(domainError.details).toEqual({ httpStatus: 504 })

    const unknown = makeTestService({
      answerAgent: {
        async run() {
          throw new Error('SECRET_AGENT_STACK')
        },
      },
    })
    const unknownError = await expectDomainFailure(
      unknown.generate({
        expectedRevision: 1,
        task: 'answer-initial',
        input: { question: '问题？' },
      }),
      'AGENT_FAILED',
    )
    expect(unknownError.message).not.toContain('SECRET_AGENT_STACK')
  })

  it('revalidates an answer agent draft and rejects an invalid one', async () => {
    const service = makeTestService({
      answerAgent: {
        async run() {
          return {
            markdown: '正文。',
            concepts: ['不在正文中的概念'],
            suggestedQuestions: [],
          }
        },
      },
    })

    const error = await expectDomainFailure(
      service.generate({
        expectedRevision: 1,
        task: 'answer-initial',
        input: { question: '问题？' },
      }),
      'MODEL_OUTPUT_INVALID',
    )
    expect(error.details?.issues?.length).toBeGreaterThan(0)
  })

  it('maps a cancelled answer agent run to a cancellation error', async () => {
    const service = makeTestService({
      answerAgent: {
        async run() {
          throw new GenerationCancelledError()
        },
      },
    })

    const error = await rejection(
      service.generate({
        expectedRevision: 1,
        task: 'answer-initial',
        input: { question: '问题？' },
      }),
    )

    expect(isGenerationCancelled(error)).toBe(true)
  })
})

describe('GenerationService answer agent validation boundary', () => {
  it('rejects an answer agent result with a bare URL in markdown', async () => {
    const service = makeTestService({
      answerAgent: {
        async run() {
          return {
            markdown: '访问 https://example.com 获取资料。',
            concepts: [],
            suggestedQuestions: [],
          }
        },
      },
    })

    const error = await expectDomainFailure(
      service.generate({
        expectedRevision: 1,
        task: 'answer-initial',
        input: { question: '问题？' },
      }),
      'MODEL_OUTPUT_INVALID',
    )

    expect(error.details?.issues?.length).toBeGreaterThan(0)
  })

  it('passes a valid answer draft with an external markdown link through unchanged', async () => {
    const draft = {
      markdown: '参考 [RFC 9293](https://www.rfc-editor.org/rfc/rfc9293)。',
      concepts: ['RFC 9293'],
      suggestedQuestions: [],
    }
    const service = makeTestService({
      answerAgent: {
        async run() {
          return draft
        },
      },
    })

    const result = await service.generate({
      expectedRevision: 1,
      task: 'answer-initial',
      input: { question: '问题？' },
    })

    expect(result.result).toEqual(draft)
  })
})

describe('GenerationService snapshot independence', () => {
  it('does not mutate the snapshot data and only requests UTC snapshots', async () => {
    const zones: string[] = []
    const snapshot = richSnapshot()
    snapshot.data.topics.push({
      id: 'topic-extra',
      name: '额外主题',
      createdAt: '2026-01-01T00:00:00.000Z',
    })
    const captured = makeLlm([{ chunks: chunkText('{"text":"摘要"}') }])
    const service = makeTestService({
      llm: captured.llm,
      store: {
        snapshot: (timeZone: string) => {
          zones.push(timeZone)
          return snapshot as LearningSnapshot
        },
      },
    })

    await service.generate(summaryRequest())

    expect(zones).toEqual(['UTC', 'UTC'])
    expect(snapshot.data.topics).toHaveLength(2)
  })
})
