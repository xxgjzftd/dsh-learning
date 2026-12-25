import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { brandString } from '@deepseek-ai/dsh-brand'
import {
  createAssistantMessage,
  createToolResultMessage,
  type ContentBlock,
  type ToolCallId,
} from '@deepseek-ai/dsh-llm'
import {
  DshAgentRuntime,
  type AnswerTurnOutcome,
  type AgentRuntimeHandle,
} from '../../src/host/generation/answer-runtime'
import {
  asDshAnswerContext,
  bootRealDsh,
  captureAgents,
  createContractPaths,
  disposeHost,
  type AgentLike,
  type ContractPaths,
  type RealDshHost,
} from './support/real-dsh'
import { answerJson } from './support/answer'

/**
 * Tool-result mapping and final-message rules of the real `DshAgentRuntime`.
 *
 * The runtime, Agent Loop, Session, preset, tools, permissions and sandbox are
 * real. The model request hangs while the test appends real `SessionEvent`
 * records to the live session; these cases cover event combinations the loop
 * itself never produces (old-turn results, unmapped errors, out-of-order
 * results, mixed assistant blocks), complementing the real loop scenarios.
 */

let host: RealDshHost | undefined
let fixture: ContractPaths | undefined

afterEach(async () => {
  await disposeHost(host)
  host = undefined
  fixture = undefined
})

const source = { provider: 'fake', model: 'fake-model' }
const callId = (value: string): ToolCallId => brandString<ToolCallId>(value)

function assistantEvent(turn: number, content: readonly ContentBlock[]): Record<string, unknown> {
  return {
    turn,
    step: 1,
    message: createAssistantMessage({ content, source }),
    stream: [],
  }
}

function toolCallEvent(
  turn: number,
  id: string,
  name: string,
  args: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    turn,
    step: 1,
    callId: callId(id),
    name,
    arguments: JSON.stringify(args),
  }
}

function toolResultEvent(
  turn: number,
  id: string,
  options: {
    isError?: boolean
    text?: string
    error?: { name: string; code: string; reason?: string }
  } = {},
): Record<string, unknown> {
  return {
    turn,
    step: 1,
    message: createToolResultMessage({
      callId: callId(id),
      content: [{ type: 'text', text: options.text ?? 'tool result text' }],
      isError: options.isError ?? false,
    }),
    ...(options.error === undefined ? {} : { error: options.error }),
  }
}

function turnEnd(turn: number, reason: Record<string, unknown>): Record<string, unknown> {
  return { turn, reason }
}

const SURFACE_EVENTS = new Set([
  'assistant/message',
  'tool/result',
  'user/message',
  'developer/message',
  'system/message',
])

function appendEvents(
  agent: AgentLike,
  events: readonly { type: string; data: Record<string, unknown> }[],
): void {
  const append = agent.session.append as (
    type: string,
    data: unknown,
    options?: { surfaceOp: 'append' },
  ) => unknown
  for (const event of events) {
    if (SURFACE_EVENTS.has(event.type)) {
      append.call(agent.session, event.type, event.data, { surfaceOp: 'append' })
    } else {
      append.call(agent.session, event.type, event.data)
    }
  }
}

interface SyntheticRun {
  outcome: AnswerTurnOutcome
  cancels: unknown[]
  turns: number
}

/**
 * Start one real runtime, hang its model request and append the given events
 * for the live turn. The runtime's own entry listener decides the outcome.
 */
async function runSynthetic(
  current: RealDshHost,
  capture: ReturnType<typeof captureAgents>,
  build: (turn: number, agent: AgentLike) => readonly { type: string; data: Record<string, unknown> }[],
): Promise<SyntheticRun> {
  const runtime = new DshAgentRuntime(asDshAnswerContext(current.ctx), {
    dshHome: current.fixture.dshHome,
    createRunId: () => current.fixture.runId,
  })
  const handle: AgentRuntimeHandle = await runtime.start(new AbortController().signal)
  const agent = capture.agents.at(-1)
  if (agent === undefined) throw new Error('real agent was not created')

  current.adapter.enqueue((options) => {
    const started = [...agent.session.snapshotEvents()]
      .reverse()
      .find((event) => event.type === 'turn/start')
    const turn = (started?.data as { turn?: number } | undefined)?.turn ?? 1
    appendEvents(agent, build(turn, agent))
    // Keep the real loop parked in the model call while the synthetic events settle the runtime.
    void options
    return 'hang'
  })

  const outcome = await handle.submit('模拟事件任务')
  const turns = agent.session.snapshotEvents().filter((event) => event.type === 'turn/start').length
  const cancels = capture.cancels
    .filter((entry) => entry.agent === agent)
    .map((entry) => entry.cause)
  await handle.dispose()
  return { outcome, cancels, turns }
}

async function setup(label: string): Promise<{
  current: RealDshHost
  capture: ReturnType<typeof captureAgents>
}> {
  fixture = createContractPaths(label)
  host = await bootRealDsh({ fixture })
  return { current: host, capture: captureAgents(host.ctx) }
}

describe('real runtime tool-result mapping', () => {
  it('ignores a failed web_search result recorded for an older turn', async () => {
    const { current, capture } = await setup('mapping-old-turn')
    const result = await runSynthetic(current, capture, (turn) => [
      { type: 'tool/call', data: toolCallEvent(turn - 1, 'old-web', 'web_search', { queries: ['old'] }) },
      {
        type: 'tool/result',
        data: toolResultEvent(turn - 1, 'old-web', { isError: true, text: 'old web failed' }),
      },
      { type: 'assistant/message', data: assistantEvent(turn, [{ type: 'text', text: answerJson('旧 turn 不参与判定') }]) },
      { type: 'turn/end', data: turnEnd(turn, { kind: 'completed' }) },
    ])

    expect(result.outcome).toMatchObject({ kind: 'completed', finalText: answerJson('旧 turn 不参与判定') })
    expect(result.cancels).not.toContainEqual({ kind: 'user' })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    capture.restore()
  }, 60_000)

  it('maps out-of-order results by toolCallId and treats only the web_search failure as fatal', async () => {
    const { current, capture } = await setup('mapping-out-of-order')
    const result = await runSynthetic(current, capture, (turn) => [
      { type: 'tool/call', data: toolCallEvent(turn, 'call-read', 'read', { file_path: 'a.md' }) },
      { type: 'tool/call', data: toolCallEvent(turn, 'call-web', 'web_search', { queries: ['q'] }) },
      // The read result arrives first and its success body mentions "error".
      { type: 'tool/result', data: toolResultEvent(turn, 'call-read', { text: 'success body mentions error' }) },
      {
        type: 'tool/result',
        data: toolResultEvent(turn, 'call-web', { isError: true, text: 'web_search failed' }),
      },
    ])

    expect(result.outcome).toMatchObject({ kind: 'web-tool-failure' })
    expect(result.cancels).toContainEqual({ kind: 'user' })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    capture.restore()
  }, 60_000)

  it('accepts a turn when an out-of-order read result has an error body but no failure marker', async () => {
    const { current, capture } = await setup('mapping-out-of-order-success')
    const text = answerJson('乱序成功回答')
    const result = await runSynthetic(current, capture, (turn) => [
      { type: 'tool/call', data: toolCallEvent(turn, 'call-web', 'web_search', { queries: ['ok'] }) },
      { type: 'tool/call', data: toolCallEvent(turn, 'call-read', 'read', { file_path: 'a.md' }) },
      { type: 'tool/result', data: toolResultEvent(turn, 'call-read', { text: 'error is only a word here' }) },
      { type: 'tool/result', data: toolResultEvent(turn, 'call-web', { text: 'search ok' }) },
      { type: 'assistant/message', data: assistantEvent(turn, [{ type: 'text', text }]) },
      { type: 'turn/end', data: turnEnd(turn, { kind: 'completed' }) },
    ])

    expect(result.outcome).toMatchObject({ kind: 'completed', finalText: text })
    expect(result.cancels).not.toContainEqual({ kind: 'user' })
    capture.restore()
  }, 60_000)

  it('fails conservatively on an error result that maps to no tool call in the same turn', async () => {
    const { current, capture } = await setup('mapping-unmapped')
    const result = await runSynthetic(current, capture, (turn) => [
      {
        type: 'tool/result',
        data: toolResultEvent(turn, 'call-unknown', { isError: true, text: 'no matching call' }),
      },
    ])

    expect(result.outcome).toMatchObject({ kind: 'failed' })
    expect(result.cancels).toContainEqual({ kind: 'hook', reason: 'unmapped-tool-error' })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    capture.restore()
  }, 60_000)

  it('treats a web_fetch result with a top-level error field as a web failure', async () => {
    const { current, capture } = await setup('mapping-web-fetch-error-field')
    const result = await runSynthetic(current, capture, (turn) => [
      {
        type: 'tool/call',
        data: toolCallEvent(turn, 'call-fetch', 'web_fetch', { url: 'https://example.test/x' }),
      },
      {
        type: 'tool/result',
        data: toolResultEvent(turn, 'call-fetch', {
          isError: true,
          error: { name: 'WebError', code: 'WEB_PROVIDER_FAILED', reason: 'provider failed' },
          text: 'fetch failed',
        }),
      },
    ])

    expect(result.outcome).toMatchObject({ kind: 'web-tool-failure' })
    expect(result.cancels).toContainEqual({ kind: 'user' })
    capture.restore()
  }, 60_000)

  it('uses only the last assistant message of the turn and rejects mixed or reasoning-only messages', async () => {
    const { current, capture } = await setup('mapping-final-message')
    const valid = answerJson('较早的文本不应被接受')

    const earlierTextThenToolCall = await runSynthetic(current, capture, (turn) => [
      { type: 'assistant/message', data: assistantEvent(turn, [{ type: 'text', text: valid }]) },
      {
        type: 'assistant/message',
        data: assistantEvent(turn, [
          { type: 'tool-call', id: callId('call-x'), name: 'read', arguments: '{"file_path":"x"}' },
        ]),
      },
      { type: 'turn/end', data: turnEnd(turn, { kind: 'completed' }) },
    ])
    expect(earlierTextThenToolCall.outcome).toEqual({ kind: 'completed', finalText: null })

    const mixedTextAndToolCall = await runSynthetic(current, capture, (turn) => [
      {
        type: 'assistant/message',
        data: assistantEvent(turn, [
          { type: 'text', text: answerJson('混合块不应被接受') },
          { type: 'tool-call', id: callId('call-y'), name: 'read', arguments: '{"file_path":"y"}' },
        ]),
      },
      { type: 'turn/end', data: turnEnd(turn, { kind: 'completed' }) },
    ])
    expect(mixedTextAndToolCall.outcome).toEqual({ kind: 'completed', finalText: null })

    const reasoningOnly = await runSynthetic(current, capture, (turn) => [
      {
        type: 'assistant/message',
        data: assistantEvent(turn, [{ type: 'reasoning', text: 'REASONING_SECRET' }]),
      },
      { type: 'turn/end', data: turnEnd(turn, { kind: 'completed' }) },
    ])
    expect(reasoningOnly.outcome).toEqual({ kind: 'completed', finalText: null })

    const blankText = await runSynthetic(current, capture, (turn) => [
      { type: 'assistant/message', data: assistantEvent(turn, [{ type: 'text', text: '   \n ' }]) },
      { type: 'turn/end', data: turnEnd(turn, { kind: 'completed' }) },
    ])
    expect(blankText.outcome).toEqual({ kind: 'completed', finalText: null })
    capture.restore()
  }, 60_000)

  it('joins multiple text blocks in content order and ignores reasoning in the final message', async () => {
    const { current, capture } = await setup('mapping-multi-text')
    const valid = answerJson('多文本块回答')
    const cut = Math.ceil(valid.length / 2)
    const result = await runSynthetic(current, capture, (turn) => [
      {
        type: 'assistant/message',
        data: assistantEvent(turn, [
          { type: 'reasoning', text: 'REASONING_SECRET' },
          { type: 'text', text: valid.slice(0, cut) },
          { type: 'text', text: valid.slice(cut) },
        ]),
      },
      { type: 'turn/end', data: turnEnd(turn, { kind: 'completed' }) },
    ])

    expect(result.outcome).toEqual({ kind: 'completed', finalText: valid })
    expect(JSON.stringify(result.outcome)).not.toContain('REASONING_SECRET')
    capture.restore()
  }, 60_000)

  it.each([
    { kind: 'error', expected: 'failed' },
    { kind: 'blocked', expected: 'failed' },
    { kind: 'max-tokens', expected: 'failed' },
    { kind: 'interrupted', expected: 'failed' },
    { kind: 'aborted', expected: 'cancelled' },
  ])('maps a $kind turn end without user cancellation to $expected', async ({ kind, expected }) => {
    const { current, capture } = await setup(`mapping-turn-end-${kind}`)
    const reason =
      kind === 'error'
        ? { kind: 'error', error: { code: 'UNKNOWN', message: 'provider failed' } }
        : kind === 'aborted'
          ? { kind: 'aborted', reason: { kind: 'hook', reason: 'not-user' } }
          : { kind }
    const result = await runSynthetic(current, capture, (turn) => [
      { type: 'assistant/message', data: assistantEvent(turn, [{ type: 'text', text: answerJson('不应完成') }]) },
      { type: 'turn/end', data: turnEnd(turn, reason) },
    ])

    if (expected === 'cancelled') {
      expect(result.outcome).toEqual({ kind: 'cancelled' })
    } else {
      expect(result.outcome).toMatchObject({ kind: 'failed' })
    }
    expect(result.outcome).not.toMatchObject({ kind: 'completed' })
    capture.restore()
  }, 60_000)
})
