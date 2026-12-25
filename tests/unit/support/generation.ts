import {
  createGenerationService,
  type GenerationService,
  type GenerationServiceOptions,
  type LlmPort,
} from '../../../src/host/generation'
import type { LearningSnapshot } from '../../../src/shared'
import { SHANGHAI, TODAY, createRichData } from './fixtures'

export interface StreamPlan {
  chunks?: unknown[]
  throws?: unknown
  onStream?: (
    options: { signal?: AbortSignal },
    emit: (chunk: unknown) => void,
  ) => Promise<void>
}

export interface CapturedLlm {
  llm: LlmPort
  prompts: string[]
  systems: Array<string | undefined>
  configs: Array<Record<string, unknown>>
  signals: Array<AbortSignal | undefined>
  calls: () => number
}

export function chunkText(text: string): unknown[] {
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

export function chunkReasoningOnly(text: string): unknown[] {
  return [
    { type: 'block-start', index: 0, blockType: 'reasoning' },
    { type: 'reasoning-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'reasoning', text } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

export function chunkToolCall(text: string): unknown[] {
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    { type: 'block-start', index: 1, blockType: 'tool-call' },
    {
      type: 'tool-call-delta',
      index: 1,
      id: 'call-1',
      name: 'read',
      argumentsDelta: '{}',
    },
    {
      type: 'block-end',
      index: 1,
      block: { type: 'tool-call', id: 'call-1', name: 'read', arguments: '{}' },
    },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

/**
 * 确定性假 `ctx.llm`：按尝试顺序返回预置的流计划，不访问网络或真实模型。
 */
export function makeLlm(plans: StreamPlan[]): CapturedLlm {
  const prompts: string[] = []
  const systems: Array<string | undefined> = []
  const configs: Array<Record<string, unknown>> = []
  const signals: Array<AbortSignal | undefined> = []
  let callCount = 0
  const llm = {
    async prepareCall(config: Record<string, unknown>, signal?: AbortSignal) {
      const plan = plans[callCount]
      callCount += 1
      configs.push({ ...config })
      signals.push(signal)
      if (plan === undefined) {
        throw new Error('unexpected model call')
      }
      return {
        config: { ...config },
        retryPolicy: {},
        adapterDefaults: {},
        stream: (options: {
          messages: { content: { text: string }[] }[]
          system?: string
          signal?: AbortSignal
        }) => {
          prompts.push(
            options.messages
              .map((message) =>
                message.content.map((block) => block.text).join(''),
              )
              .join(''),
          )
          systems.push(options.system)
          signals.push(options.signal)
          return (async function* () {
            if (plan.throws !== undefined) {
              throw plan.throws
            }
            if (plan.onStream !== undefined) {
              const queue: unknown[] = []
              let notify: (() => void) | undefined
              const emit = (chunk: unknown) => {
                queue.push(chunk)
                notify?.()
                notify = undefined
              }
              const done = plan.onStream(options, emit)
              void done.then(
                () => {
                  notify?.()
                  notify = undefined
                },
                (error) => {
                  queue.push(error)
                  notify?.()
                  notify = undefined
                },
              )
              while (true) {
                while (queue.length > 0) {
                  const next = queue.shift()
                  if (next instanceof Error) {
                    throw next
                  }
                  yield next
                }
                await new Promise<void>((resolve) => {
                  notify = resolve
                })
                if (options.signal?.aborted === true) {
                  throw new DOMException('Aborted', 'AbortError')
                }
              }
            }
            for (const chunk of plan.chunks ?? []) {
              yield chunk
            }
          })()
        },
      }
    },
  } as unknown as LlmPort
  return { llm, prompts, systems, configs, signals, calls: () => callCount }
}

export function richSnapshot(revision = 1): LearningSnapshot {
  return {
    revision,
    data: createRichData(),
    today: TODAY,
    timeZone: SHANGHAI,
  }
}

export function makeTestService(
  overrides: Partial<GenerationServiceOptions> = {},
): GenerationService {
  return createGenerationService({
    store: { snapshot: () => richSnapshot() },
    llm: makeLlm([]).llm,
    agentDefaultModel: {
      currentSelection: () => ({ provider: 'test-provider', model: 'test-model' }),
    },
    ...overrides,
  })
}
