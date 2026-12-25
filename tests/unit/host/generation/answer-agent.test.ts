import { describe, expect, it } from 'vitest'
import {
  LearningDomainError,
  isLearningDomainError,
} from '../../../../src/shared'
import {
  AnswerAgent,
  GenerationCancelledError,
  isGenerationCancelled,
  validateAnswerDraftOutput,
  type AgentRuntime,
  type AnswerAgentRequest,
  type AnswerTurnOutcome,
} from '../../../../src/host/generation'

const DRAFT = {
  markdown: '回答正文。',
  concepts: [],
  suggestedQuestions: [],
}

function makeRequest(
  overrides: Partial<AnswerAgentRequest> = {},
): AnswerAgentRequest {
  return {
    task: 'answer-initial',
    context: '### 当前问题\n问题？',
    validate: (text) => validateAnswerDraftOutput(text),
    ...overrides,
  }
}

interface FakeRuntimeOptions {
  startError?: unknown
  delayStart?: boolean
  pendingSubmit?: boolean
}

function makeRuntime(
  outcomes: AnswerTurnOutcome[],
  options: FakeRuntimeOptions = {},
) {
  const prompts: string[] = []
  const cancels: string[] = []
  let startCalls = 0
  let disposed = 0
  let outcomeIndex = 0
  let signal: AbortSignal | undefined
  const runtime: AgentRuntime = {
    async start(startSignal) {
      startCalls += 1
      signal = startSignal
      if (options.startError !== undefined) {
        throw options.startError
      }
      return {
        async submit(prompt: string) {
          prompts.push(prompt)
          if (options.pendingSubmit === true) {
            return await new Promise<AnswerTurnOutcome>((resolve) => {
              startSignal.addEventListener('abort', () => resolve({ kind: 'cancelled' }), {
                once: true,
              })
            })
          }
          const outcome = outcomes[outcomeIndex]
          outcomeIndex += 1
          if (outcome === undefined) {
            throw new Error('测试未预置足够的回答轮次。')
          }
          return outcome
        },
        cancel(cause) {
          cancels.push(cause)
        },
        async dispose() {
          disposed += 1
        },
      }
    },
  }
  return {
    runtime,
    prompts,
    cancels,
    startCalls: () => startCalls,
    disposed: () => disposed,
    signal: () => signal,
  }
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('预期 Promise 拒绝，但调用成功返回。')
}

async function expectCode(promise: Promise<unknown>, code: string): Promise<LearningDomainError> {
  const error = await rejection(promise)
  expect(error).toBeInstanceOf(LearningDomainError)
  expect((error as LearningDomainError).code).toBe(code)
  return error as LearningDomainError
}

async function waitFor(predicate: () => boolean, timeoutMs = 1000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error('等待条件超时。')
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

describe('AnswerAgent successful run', () => {
  it('returns the validated draft from a completed turn and disposes the handle', async () => {
    const fake = makeRuntime([
      { kind: 'completed', finalText: JSON.stringify(DRAFT) },
    ])
    const agent = new AnswerAgent({ runtime: fake.runtime })

    const result = await agent.run(makeRequest())

    expect(result).toEqual(DRAFT)
    expect(fake.startCalls()).toBe(1)
    expect(fake.prompts).toHaveLength(1)
    expect(fake.prompts[0]).toContain('问题？')
    expect(fake.prompts[0]).toContain('输出要求')
    expect(fake.disposed()).toBe(1)
    expect(agent.activeRunCount).toBe(0)
  })

  it('repairs invalid output once in the same session and then returns the draft', async () => {
    const invalid = '{"markdown":"","concepts":[],"suggestedQuestions":[]}'
    const fake = makeRuntime([
      { kind: 'completed', finalText: invalid },
      { kind: 'completed', finalText: JSON.stringify(DRAFT) },
    ])
    const agent = new AnswerAgent({ runtime: fake.runtime })

    const result = await agent.run(makeRequest())

    expect(result).toEqual(DRAFT)
    expect(fake.startCalls()).toBe(1)
    expect(fake.prompts).toHaveLength(2)
    expect(fake.prompts[1]).toContain('上一次回答未通过校验')
    expect(fake.prompts[1]).toContain('校验问题')
    expect(fake.prompts[1]).toContain(invalid)
    expect(fake.disposed()).toBe(1)
  })

  it('treats a completed turn without final text as a validation failure and repairs it', async () => {
    const fake = makeRuntime([
      { kind: 'completed', finalText: null },
      { kind: 'completed', finalText: JSON.stringify(DRAFT) },
    ])
    const agent = new AnswerAgent({ runtime: fake.runtime })

    const result = await agent.run(makeRequest())

    expect(result).toEqual(DRAFT)
    expect(fake.prompts).toHaveLength(2)
    expect(fake.prompts[1]).toContain('没有返回可用的最终回答文本')
  })

  it('rejects with MODEL_OUTPUT_INVALID when the repair also fails', async () => {
    const fake = makeRuntime([
      { kind: 'completed', finalText: '{"markdown":""}' },
      { kind: 'completed', finalText: '{"nope":1}' },
    ])
    const agent = new AnswerAgent({ runtime: fake.runtime })

    const error = await expectCode(agent.run(makeRequest()), 'MODEL_OUTPUT_INVALID')

    expect(error.retryable).toBe(true)
    expect(error.details?.issues?.length).toBeGreaterThan(0)
    expect(fake.prompts).toHaveLength(2)
    expect(fake.startCalls()).toBe(1)
    expect(fake.disposed()).toBe(1)
    expect(agent.activeRunCount).toBe(0)
  })
})

describe('AnswerAgent outcome mapping', () => {
  it.each([
    ['unavailable', { kind: 'unavailable', reason: 'preset' }, 'AGENT_UNAVAILABLE'],
    ['web-tool-failure', { kind: 'web-tool-failure', reason: 'search' }, 'AGENT_FAILED'],
    ['failed', { kind: 'failed', reason: 'turn' }, 'AGENT_FAILED'],
    ['cancelled', { kind: 'cancelled' }, 'AGENT_FAILED'],
  ] as const)('maps a %s turn outcome to %s', async (_kind, outcome, code) => {
    const fake = makeRuntime([outcome as AnswerTurnOutcome])
    const agent = new AnswerAgent({ runtime: fake.runtime })

    const error = await expectCode(agent.run(makeRequest()), code)

    expect(fake.prompts).toHaveLength(1)
    expect(fake.disposed()).toBe(1)
    if (code === 'AGENT_UNAVAILABLE') {
      expect(error.retryable).toBe(false)
    }
  })

  it('maps a runtime start failure to AGENT_FAILED and disposes nothing', async () => {
    const fake = makeRuntime([], { startError: new Error('SECRET_START_STACK') })
    const agent = new AnswerAgent({ runtime: fake.runtime })

    const error = await expectCode(agent.run(makeRequest()), 'AGENT_FAILED')

    expect(error.message).not.toContain('SECRET_START_STACK')
    expect(fake.startCalls()).toBe(1)
    expect(fake.disposed()).toBe(0)
    expect(agent.activeRunCount).toBe(0)
  })

  it('propagates a domain error thrown by runtime start', async () => {
    const fake = makeRuntime([], {
      startError: new LearningDomainError('AGENT_UNAVAILABLE', '预设不可用。'),
    })
    const agent = new AnswerAgent({ runtime: fake.runtime })

    const error = await expectCode(agent.run(makeRequest()), 'AGENT_UNAVAILABLE')

    expect(error.message).toBe('预设不可用。')
  })

  it('maps a throwing validator to AGENT_FAILED', async () => {
    const fake = makeRuntime([
      { kind: 'completed', finalText: JSON.stringify(DRAFT) },
    ])
    const agent = new AnswerAgent({ runtime: fake.runtime })
    const request = makeRequest({
      validate: () => {
        throw new Error('validator exploded')
      },
    })

    await expectCode(agent.run(request), 'AGENT_FAILED')
    expect(fake.disposed()).toBe(1)
  })
})

describe('AnswerAgent cancellation', () => {
  it('rejects immediately without starting the runtime when the signal is already aborted', async () => {
    const fake = makeRuntime([{ kind: 'completed', finalText: JSON.stringify(DRAFT) }])
    const agent = new AnswerAgent({ runtime: fake.runtime })
    const controller = new AbortController()
    controller.abort()

    const error = await rejection(agent.run(makeRequest(), controller.signal))

    expect(error).toBeInstanceOf(GenerationCancelledError)
    expect(isGenerationCancelled(error)).toBe(true)
    expect(fake.startCalls()).toBe(0)
    expect(agent.activeRunCount).toBe(0)
  })

  it('cancels the handle, maps to a cancellation error and waits for disposal', async () => {
    const fake = makeRuntime([], { pendingSubmit: true })
    const agent = new AnswerAgent({ runtime: fake.runtime })
    const controller = new AbortController()

    const promise = agent.run(makeRequest(), controller.signal)
    await waitFor(() => fake.prompts.length === 1)
    controller.abort()

    const error = await rejection(promise)

    expect(isGenerationCancelled(error)).toBe(true)
    expect(error).not.toBeInstanceOf(LearningDomainError)
    expect(fake.cancels).toEqual(['user'])
    expect(fake.disposed()).toBe(1)
    expect(agent.activeRunCount).toBe(0)
  })

  it('dispose aborts an active run and waits for it to finish', async () => {
    const fake = makeRuntime([], { pendingSubmit: true })
    const agent = new AnswerAgent({ runtime: fake.runtime })

    const promise = agent.run(makeRequest())
    await waitFor(() => fake.prompts.length === 1)
    const disposing = agent.dispose()

    const error = await rejection(promise)
    expect(isGenerationCancelled(error)).toBe(true)
    await expect(disposing).resolves.toBeUndefined()
    expect(fake.cancels).toContain('user')
    expect(fake.disposed()).toBe(1)
    expect(agent.activeRunCount).toBe(0)

    const afterDispose = await rejection(agent.run(makeRequest()))
    expect(isLearningDomainError(afterDispose)).toBe(true)
    expect((afterDispose as LearningDomainError).code).toBe('AGENT_UNAVAILABLE')
  })
})
