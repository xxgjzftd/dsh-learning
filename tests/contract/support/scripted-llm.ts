import { brandString } from '@deepseek-ai/dsh-brand'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import type {
  GenerateOptions,
  LlmResolvedModelInfo,
  StreamChunk,
  ToolCallId,
  ToolSchema,
} from '@deepseek-ai/dsh-llm'

/**
 * Deterministic model double for the real DSH Agent Loop.
 *
 * The adapter never reaches a provider: each model call consumes one scripted
 * entry and yields real DSH stream chunks. Tests inspect `requests` to see the
 * exact system prompt, message history and tool declarations the loop assembled.
 */

export function textChunks(text: string): StreamChunk[] {
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    ...Array.from(text, (char): StreamChunk => ({ type: 'text-delta', index: 0, text: char })),
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: text.length } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

/** Several independent text blocks; the loop folds them into one assistant message. */
export function multiTextChunks(texts: readonly string[]): StreamChunk[] {
  const chunks: StreamChunk[] = []
  texts.forEach((text, index) => {
    chunks.push(
      { type: 'block-start', index, blockType: 'text' },
      { type: 'block-end', index, block: { type: 'text', text } },
    )
  })
  chunks.push(
    { type: 'usage', usage: { inputTokens: 10, outputTokens: texts.join('').length } },
    { type: 'finish', reason: { kind: 'stop' } },
  )
  return chunks
}

/** A reasoning block with no visible text. */
export function reasoningChunks(text: string): StreamChunk[] {
  return [
    { type: 'block-start', index: 0, blockType: 'reasoning' },
    { type: 'reasoning-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'reasoning', text } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: text.length } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

/** A single assistant message holding a reasoning block plus visible text. */
export function reasoningAndTextChunks(reasoning: string, text: string): StreamChunk[] {
  return mixedAssistantChunks(reasoning, [text])
}

/** A reasoning block followed by several independently ordered text blocks. */
export function mixedAssistantChunks(reasoning: string, texts: readonly string[]): StreamChunk[] {
  const chunks: StreamChunk[] = []
  let index = 0
  if (reasoning.length > 0) {
    chunks.push(
      { type: 'block-start', index, blockType: 'reasoning' },
      { type: 'reasoning-delta', index, text: reasoning },
      { type: 'block-end', index, block: { type: 'reasoning', text: reasoning } },
    )
    index += 1
  }
  for (const text of texts) {
    chunks.push(
      { type: 'block-start', index, blockType: 'text' },
      { type: 'text-delta', index, text },
      { type: 'block-end', index, block: { type: 'text', text } },
    )
    index += 1
  }
  chunks.push(
    { type: 'usage', usage: { inputTokens: 10, outputTokens: texts.join('').length } },
    { type: 'finish', reason: { kind: 'stop' } },
  )
  return chunks
}

export interface ScriptedToolCall {
  id: string
  name: string
  args: Record<string, unknown>
  /** Optional text block emitted before the tool-call block. */
  text?: string
}

/** One assistant message containing the given tool calls. */
export function toolCallsChunks(
  calls: readonly ScriptedToolCall[],
  finish: 'tool-calls' | 'stop' = 'tool-calls',
): StreamChunk[] {
  const chunks: StreamChunk[] = []
  let index = 0
  for (const call of calls) {
    if (call.text !== undefined) {
      chunks.push(
        { type: 'block-start', index, blockType: 'text' },
        { type: 'text-delta', index, text: call.text },
        { type: 'block-end', index, block: { type: 'text', text: call.text } },
      )
      index += 1
    }
    const id = brandString<ToolCallId>(call.id)
    const argumentsJson = JSON.stringify(call.args)
    chunks.push(
      { type: 'block-start', index, blockType: 'tool-call' },
      { type: 'tool-call-delta', index, id, name: call.name, argumentsDelta: argumentsJson.slice(0, 5) },
      { type: 'tool-call-delta', index, id, argumentsDelta: argumentsJson.slice(5) },
      { type: 'block-end', index, block: { type: 'tool-call', id, name: call.name, arguments: argumentsJson } },
    )
    index += 1
  }
  chunks.push(
    { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } },
    { type: 'finish', reason: { kind: finish } },
  )
  return chunks
}

/** End the model call with a provider failure instead of a message. */
export function errorChunks(message = 'mock provider failure'): StreamChunk[] {
  return [
    {
      type: 'finish',
      reason: {
        kind: 'error',
        failure: { code: 'UNKNOWN', message } as never,
      },
    },
  ]
}

/** An entry may be computed from the request; `'hang'` streams partial text and waits for cancellation. */
export type ScriptEntry =
  | StreamChunk[]
  | 'hang'
  | ((options: GenerateOptions) => StreamChunk[] | 'hang' | Promise<StreamChunk[] | 'hang'>)

function waitForAbort(signal: AbortSignal | undefined): Promise<void> {
  return new Promise<void>((_resolve, reject) => {
    if (signal === undefined) return
    if (signal.aborted) {
      reject(new Error('aborted'))
      return
    }
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
  })
}

export class ScriptedLlmAdapter extends LlmAdapter {
  readonly requests: GenerateOptions[] = []
  readonly script: ScriptEntry[] = []

  constructor(initial: readonly ScriptEntry[] = []) {
    super()
    this.script.push(...initial)
  }

  enqueue(...entries: ScriptEntry[]): void {
    this.script.push(...entries)
  }

  /** Names of the tools declared on the latest model request. */
  latestToolNames(): string[] {
    return (this.requests.at(-1)?.tools ?? []).map((tool) => tool.name)
  }

  latestTool(name: string): ToolSchema | undefined {
    return this.requests.at(-1)?.tools?.find((tool) => tool.name === name)
  }

  override resolveModel(provider: string, model: string): Promise<LlmResolvedModelInfo> {
    return Promise.resolve({ provider, id: model, name: model })
  }

  async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.requests.push(options)
    const entry = this.script.shift()
    if (entry === undefined) {
      throw new Error('ScriptedLlmAdapter: script exhausted')
    }
    const resolved = typeof entry === 'function' ? await entry(options) : entry
    if (resolved === 'hang') {
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text: 'partial' }
      await waitForAbort(options.signal)
      return
    }
    for (const chunk of resolved) {
      if (options.signal?.aborted === true) {
        throw new Error('aborted')
      }
      yield chunk
    }
  }
}
