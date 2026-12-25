import { afterEach, describe, expect, it, vi } from 'vitest'
import { AnswerAgent } from '../../src/host/generation/answer-agent'
import type {
  AgentRuntime,
  AgentRuntimeHandle,
  AnswerTurnOutcome,
} from '../../src/host/generation/answer-runtime'
import {
  agentUnavailable,
  GenerationCancelledError,
} from '../../src/host/generation/errors'
import { validateAnswerDraftOutput } from '../../src/host/generation/output'
import { answerJson } from './support/answer'

/**
 * AnswerAgent orchestration contract with a deterministic AgentRuntime double.
 *
 * These cases cover timing, cancellation, repair and cleanup ordering at the
 * AnswerAgent seam. Real turn/tool events and the real DSH runtime are covered
 * separately by the real-composition contract suites.
 */

interface Deferred<T> {
  promise: Promise<T>
  resolve(value: T): void
  reject(error: unknown): void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

type SubmitImpl = (prompt: string, index: number) => Promise<AnswerTurnOutcome>

class FakeHandle implements AgentRuntimeHandle {
  readonly submits: string[] = []
  readonly cancelCauses: string[] = []
  disposeCount = 0
  private readonly submitImpl: SubmitImpl
  private readonly disposeImpl: (() => Promise<void>) | undefined

  constructor(submitImpl: SubmitImpl, disposeImpl?: () => Promise<void>) {
    this.submitImpl = submitImpl
    this.disposeImpl = disposeImpl
  }

  submit(prompt: string): Promise<AnswerTurnOutcome> {
    this.submits.push(prompt)
    return this.submitImpl(prompt, this.submits.length - 1)
  }

  cancel(cause: 'user' | 'timeout'): void {
    this.cancelCauses.push(cause)
  }

  dispose(): Promise<void> {
    this.disposeCount += 1
    return this.disposeImpl === undefined ? Promise.resolve() : this.disposeImpl()
  }
}

class FakeRuntime implements AgentRuntime {
  readonly signals: AbortSignal[] = []
  startImpl: (signal: AbortSignal) => Promise<AgentRuntimeHandle>

  constructor(startImpl: (signal: AbortSignal) => Promise<AgentRuntimeHandle>) {
    this.startImpl = startImpl
  }

  start(signal: AbortSignal): Promise<AgentRuntimeHandle> {
    this.signals.push(signal)
    return this.startImpl(signal)
  }
}

const request = {
  task: 'answer-initial' as const,
  context: '根问题：契约测试问题',
  validate: validateAnswerDraftOutput,
}

function immediateHandle(submitImpl: SubmitImpl, disposeImpl?: () => Promise<void>) {
  const handle = new FakeHandle(submitImpl, disposeImpl)
  const runtime = new FakeRuntime(async () => handle)
  return { handle, runtime }
}

function completes(finalText: string): Promise<AnswerTurnOutcome> {
  return Promise.resolve({ kind: 'completed', finalText })
}

/** Drain pending microtasks without relying on timers (safe while fake timers are active). */
async function flushMicrotasks(): Promise<void> {
  for (let index = 0; index < 40; index += 1) {
    await Promise.resolve()
  }
}

/** Wait until a run has acquired its handle and reached its first submit. */
async function waitForSubmit(handle: FakeHandle, timeoutMs = 3_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (handle.submits.length === 0) {
    if (Date.now() > deadline) throw new Error('waitForSubmit timed out')
    await new Promise((resolve) => setTimeout(resolve, 1))
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('AnswerAgent orchestration', () => {
  it('returns the first validated draft and disposes the handle once', async () => {
    const { handle, runtime } = immediateHandle(() => completes(answerJson('首次通过')))
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })

    const draft = await agent.run(request)

    expect(draft.markdown).toBe('首次通过')
    expect(handle.submits).toHaveLength(1)
    expect(handle.submits[0]).toContain('根问题：契约测试问题')
    expect(handle.submits[0]).toContain('输出要求')
    expect(handle.disposeCount).toBe(1)
    expect(handle.cancelCauses).toEqual([])
    expect(runtime.signals).toHaveLength(1)
    expect(runtime.signals[0]?.aborted).toBe(false)
  })

  it('appends one repair prompt in the same handle after invalid JSON and uses the repaired draft', async () => {
    const { handle, runtime } = immediateHandle((_prompt, index) =>
      completes(index === 0 ? '这不是 JSON' : answerJson('修复后通过')),
    )
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })

    const draft = await agent.run(request)

    expect(draft.markdown).toBe('修复后通过')
    expect(handle.submits).toHaveLength(2)
    expect(handle.submits[1]).toContain('上一次回答未通过校验')
    expect(handle.submits[1]).toContain('这不是 JSON')
    expect(handle.submits[1]).toContain('未找到合法的 JSON 对象')
    expect(handle.disposeCount).toBe(1)
  })

  it('rejects with MODEL_OUTPUT_INVALID after exactly one invalid repair and never submits a third turn', async () => {
    const { handle, runtime } = immediateHandle((_prompt, index) =>
      completes(index === 0 ? '不是 JSON' : '依然不是 JSON'),
    )
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })

    await expect(agent.run(request)).rejects.toMatchObject({
      code: 'MODEL_OUTPUT_INVALID',
      retryable: true,
      details: { issues: expect.any(Array) },
    })
    expect(handle.submits).toHaveLength(2)
    expect(handle.disposeCount).toBe(1)
  })

  it('repairs a completed turn that has no usable final message', async () => {
    const { handle, runtime } = immediateHandle((_prompt, index) =>
      index === 0
        ? Promise.resolve({ kind: 'completed', finalText: null })
        : completes(answerJson('无最终文本修复通过')),
    )
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })

    const draft = await agent.run(request)

    expect(draft.markdown).toBe('无最终文本修复通过')
    expect(handle.submits).toHaveLength(2)
    expect(handle.submits[1]).toContain('上一轮没有返回可用的最终回答文本')
    expect(handle.disposeCount).toBe(1)
  })

  it('maps a failed repair outcome to AGENT_FAILED and does not retry again', async () => {
    const { handle, runtime } = immediateHandle((_prompt, index) =>
      index === 0
        ? completes('不是 JSON')
        : Promise.resolve({ kind: 'failed', reason: 'repair failed' }),
    )
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })

    await expect(agent.run(request)).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      retryable: true,
    })
    expect(handle.submits).toHaveLength(2)
    expect(handle.disposeCount).toBe(1)
  })

  it('maps a web-tool-failure outcome to AGENT_FAILED without a repair', async () => {
    const { handle, runtime } = immediateHandle(() =>
      Promise.resolve({ kind: 'web-tool-failure', reason: 'web failed' }),
    )
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })

    await expect(agent.run(request)).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      retryable: true,
    })
    expect(handle.submits).toHaveLength(1)
    expect(handle.disposeCount).toBe(1)
  })

  it('maps unavailable and cancelled runtime outcomes to their public errors', async () => {
    const unavailable = immediateHandle(() =>
      Promise.resolve({ kind: 'unavailable', reason: 'tool set changed' }),
    )
    const unavailableAgent = new AnswerAgent({
      runtime: unavailable.runtime,
      timeoutMs: 10_000,
    })
    await expect(unavailableAgent.run(request)).rejects.toMatchObject({
      code: 'AGENT_UNAVAILABLE',
      retryable: false,
    })
    expect(unavailable.handle.submits).toHaveLength(1)
    expect(unavailable.handle.disposeCount).toBe(1)

    const cancelled = immediateHandle(() => Promise.resolve({ kind: 'cancelled' }))
    const cancelledAgent = new AnswerAgent({
      runtime: cancelled.runtime,
      timeoutMs: 10_000,
    })
    await expect(cancelledAgent.run(request)).rejects.toMatchObject({
      code: 'AGENT_FAILED',
    })
    expect(cancelled.handle.submits).toHaveLength(1)
    expect(cancelled.handle.disposeCount).toBe(1)
  })

  it('maps a validation callback that throws to AGENT_FAILED', async () => {
    const { handle, runtime } = immediateHandle(() => completes('任意文本'))
    const agent = new AnswerAgent({
      runtime,
      timeoutMs: 10_000,
    })
    const throwingRequest = {
      ...request,
      validate: () => {
        throw new Error('VALIDATE_THROW_MARK')
      },
    }

    await expect(agent.run(throwingRequest)).rejects.toMatchObject({
      code: 'AGENT_FAILED',
    })
    expect(handle.submits).toHaveLength(1)
    expect(handle.disposeCount).toBe(1)
  })

  it('returns no draft and does not repair when the user aborts during submit', async () => {
    const pending = deferred<AnswerTurnOutcome>()
    const { handle, runtime } = immediateHandle(() => pending.promise)
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })
    const controller = new AbortController()

    const running = agent.run(request, controller.signal)
    const expectation = expect(running).rejects.toBeInstanceOf(GenerationCancelledError)
    await waitForSubmit(handle)
    controller.abort()
    await expectation
    // Even a completed outcome that arrives later must not become a draft or a repair.
    pending.resolve({ kind: 'completed', finalText: answerJson('不应返回') })
    await Promise.resolve()

    expect(handle.cancelCauses).toEqual(['user'])
    expect(handle.submits).toHaveLength(1)
    expect(handle.disposeCount).toBe(1)
    expect(agent.activeRunCount).toBe(0)
  })

  it('returns AGENT_FAILED 504 when the timeout fires during submit, then awaits dispose', async () => {
    vi.useFakeTimers()
    const pending = deferred<AnswerTurnOutcome>()
    const gate = deferred<void>()
    const { handle, runtime } = immediateHandle(
      () => pending.promise,
      () => gate.promise,
    )
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })
    let settled = false

    const running = agent.run(request)
    running.then(
      () => {
        settled = true
      },
      () => {
        settled = true
      },
    )
    const expectation = expect(running).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      retryable: true,
      details: { httpStatus: 504 },
    })

    await vi.advanceTimersByTimeAsync(9_999)
    expect(settled).toBe(false)
    expect(handle.cancelCauses).toEqual([])
    await vi.advanceTimersByTimeAsync(1)

    // Cleanup is awaited even though the deadline already passed.
    expect(settled).toBe(false)
    expect(handle.cancelCauses).toEqual(['timeout'])
    expect(handle.disposeCount).toBe(1)
    gate.resolve()
    await expectation
    expect(settled).toBe(true)
    expect(handle.submits).toHaveLength(1)
  })

  it('disposes a late handle when the timeout fires during runtime.start', async () => {
    vi.useFakeTimers()
    const releaseStart = deferred<void>()
    const gate = deferred<void>()
    const late = new FakeHandle(
      () => Promise.resolve({ kind: 'completed', finalText: answerJson('迟到') }),
      () => gate.promise,
    )
    const runtime = new FakeRuntime(async (signal) => {
      await new Promise<void>((resolve) => {
        signal.addEventListener('abort', () => resolve(), { once: true })
      })
      await releaseStart.promise
      return late
    })
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })
    let settled = false

    const running = agent.run(request)
    running.then(
      () => {
        settled = true
      },
      () => {
        settled = true
      },
    )
    const expectation = expect(running).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      details: { httpStatus: 504 },
    })

    await vi.advanceTimersByTimeAsync(10_000)
    expect(runtime.signals[0]?.aborted).toBe(true)
    expect(settled).toBe(false)
    expect(late.disposeCount).toBe(0)
    releaseStart.resolve()
    await flushMicrotasks()

    expect(late.disposeCount).toBe(1)
    expect(settled).toBe(false)
    gate.resolve()
    await expectation
    expect(settled).toBe(true)
    expect(late.submits).toHaveLength(0)
  })

  it('gives user cancellation precedence when abort and timeout race', async () => {
    vi.useFakeTimers()
    const pending = deferred<AnswerTurnOutcome>()
    const { handle, runtime } = immediateHandle(() => pending.promise)
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })
    const controller = new AbortController()

    const running = agent.run(request, controller.signal)
    const expectation = expect(running).rejects.toBeInstanceOf(GenerationCancelledError)
    await flushMicrotasks()
    expect(handle.submits).toHaveLength(1)
    controller.abort()
    await vi.advanceTimersByTimeAsync(10_000)
    await expectation

    expect(handle.cancelCauses).toEqual(['user'])
    expect(handle.disposeCount).toBe(1)
    expect(handle.submits).toHaveLength(1)
  })

  it('gives timeout precedence over a web failure that arrives after the deadline', async () => {
    vi.useFakeTimers()
    const pending = deferred<AnswerTurnOutcome>()
    const { handle, runtime } = immediateHandle(() => pending.promise)
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })

    const running = agent.run(request)
    const expectation = expect(running).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      details: { httpStatus: 504 },
    })
    await vi.advanceTimersByTimeAsync(10_000)
    pending.resolve({ kind: 'web-tool-failure', reason: 'late web failure' })
    await expectation

    expect(handle.cancelCauses).toEqual(['timeout'])
    expect(handle.disposeCount).toBe(1)
    expect(handle.submits).toHaveLength(1)
  })

  it('gives user cancellation precedence over a web failure that arrives at the same time', async () => {
    const pending = deferred<AnswerTurnOutcome>()
    const { handle, runtime } = immediateHandle(() => pending.promise)
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })
    const controller = new AbortController()

    const running = agent.run(request, controller.signal)
    const expectation = expect(running).rejects.toBeInstanceOf(GenerationCancelledError)
    await flushMicrotasks()
    expect(handle.submits).toHaveLength(1)
    controller.abort()
    pending.resolve({ kind: 'web-tool-failure', reason: 'same-time web failure' })
    await expectation

    expect(handle.cancelCauses).toEqual(['user'])
    expect(handle.disposeCount).toBe(1)
    expect(handle.submits).toHaveLength(1)
  })

  it('waits for a slow dispose before returning a successful draft', async () => {
    const pendingSubmit = deferred<AnswerTurnOutcome>()
    const gate = deferred<void>()
    const { handle, runtime } = immediateHandle(
      () => pendingSubmit.promise,
      () => gate.promise,
    )
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })
    let resolved = false

    const running = agent.run(request)
    running.then(
      () => {
        resolved = true
      },
      () => {
        resolved = true
      },
    )
    await waitForSubmit(handle)
    pendingSubmit.resolve({ kind: 'completed', finalText: answerJson('慢清理后返回') })
    await flushMicrotasks()
    expect(resolved).toBe(false)
    expect(handle.disposeCount).toBe(1)
    gate.resolve()

    await expect(running).resolves.toMatchObject({ markdown: '慢清理后返回' })
    expect(resolved).toBe(true)
  })

  it('propagates LearningDomainError from start and submit and tolerates start rejection', async () => {
    const unavailable = new FakeRuntime(async () => {
      throw agentUnavailable('start failed')
    })
    await expect(
      new AnswerAgent({ runtime: unavailable, timeoutMs: 10_000 }).run(request),
    ).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })

    const generic = new FakeRuntime(async () => {
      throw new Error('START_FAIL_MARK')
    })
    await expect(
      new AnswerAgent({ runtime: generic, timeoutMs: 10_000 }).run(request),
    ).rejects.toMatchObject({ code: 'AGENT_FAILED' })

    const submitRejects = immediateHandle(() => Promise.reject(agentUnavailable('submit failed')))
    await expect(
      new AnswerAgent({ runtime: submitRejects.runtime, timeoutMs: 10_000 }).run(request),
    ).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })
    expect(submitRejects.handle.disposeCount).toBe(1)
  })

  it('dispose aborts every active run, waits for cleanup and rejects later runs', async () => {
    const pendingA = deferred<AnswerTurnOutcome>()
    const pendingB = deferred<AnswerTurnOutcome>()
    const handles: FakeHandle[] = []
    let index = 0
    const runtime = new FakeRuntime(async () => {
      const handle = new FakeHandle(() => (index++ === 0 ? pendingA.promise : pendingB.promise))
      handles.push(handle)
      return handle
    })
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })

    const runA = agent.run(request)
    const runB = agent.run(request)
    await flushMicrotasks()
    expect(agent.activeRunCount).toBe(2)
    expect(handles).toHaveLength(2)
    expect(handles.every((handle) => handle.submits.length === 1)).toBe(true)
    const expectA = expect(runA).rejects.toBeInstanceOf(GenerationCancelledError)
    const expectB = expect(runB).rejects.toBeInstanceOf(GenerationCancelledError)

    await agent.dispose()

    await expectA
    await expectB
    expect(agent.activeRunCount).toBe(0)
    expect(handles).toHaveLength(2)
    expect(handles.every((handle) => handle.cancelCauses.includes('user'))).toBe(true)
    expect(handles.every((handle) => handle.disposeCount === 1)).toBe(true)
    await expect(agent.run(request)).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })
  })

  it('waits for cleanup on the timeout path even when dispose outlives the deadline', async () => {
    vi.useFakeTimers()
    const pending = deferred<AnswerTurnOutcome>()
    const gate = deferred<void>()
    const { handle, runtime } = immediateHandle(
      () => pending.promise,
      () => gate.promise,
    )
    const agent = new AnswerAgent({ runtime, timeoutMs: 10_000 })
    let settled = false

    const running = agent.run(request)
    running.catch(() => {
      settled = true
    })
    const expectation = expect(running).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      details: { httpStatus: 504 },
    })
    await vi.advanceTimersByTimeAsync(10_000)
    expect(settled).toBe(false)
    expect(handle.disposeCount).toBe(1)
    gate.resolve()
    await expectation
    expect(settled).toBe(true)
  })
})
