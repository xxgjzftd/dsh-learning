import { AnswerAgent, DshAgentRuntime } from '../../../src/host/generation'
import type { AnswerDraft } from '../../../src/shared/types'
import type { AnswerSandboxManager } from '../../../src/host/generation/sandbox'
import type { GenerationLogger } from '../../../src/host/generation/types'
import { validateAnswerDraftOutput } from '../../../src/host/generation/output'
import type { ScriptEntry } from './scripted-llm'
import { asDshAnswerContext, type RealDshHost } from './real-dsh'

/** A valid answer draft JSON accepted by the real AnswerDraft schema and link validator. */
export function answerJson(markdown: string): string {
  return JSON.stringify({ markdown, concepts: [], suggestedQuestions: [] })
}

export interface AnswerSessionOptions {
  timeoutMs?: number
  logger?: GenerationLogger
  sandbox?: AnswerSandboxManager
  createRunId?: () => string
}

export interface AnswerSession {
  agent: AnswerAgent
  runtime: DshAgentRuntime
  run(signal?: AbortSignal): Promise<AnswerDraft>
}

/** Build a real `AnswerAgent` over the real `DshAgentRuntime` bound to one fixture. */
export function buildAnswerSession(
  host: RealDshHost,
  options: AnswerSessionOptions = {},
): AnswerSession {
  const runtime = new DshAgentRuntime(asDshAnswerContext(host.ctx), {
    dshHome: host.fixture.dshHome,
    createRunId: options.createRunId ?? (() => host.fixture.runId),
    ...(options.logger === undefined ? {} : { logger: options.logger }),
    ...(options.sandbox === undefined ? {} : { sandbox: options.sandbox }),
  })
  const agent = new AnswerAgent({
    runtime,
    timeoutMs: options.timeoutMs ?? 30_000,
    ...(options.logger === undefined ? {} : { logger: options.logger }),
  })
  return {
    agent,
    runtime,
    run: (signal?: AbortSignal) =>
      agent.run(
        {
          task: 'answer-initial',
          context: '根问题：测试问题',
          validate: validateAnswerDraftOutput,
        },
        signal,
      ),
  }
}

export function enqueueAnswer(
  host: RealDshHost,
  ...entries: ScriptEntry[]
): void {
  host.adapter.enqueue(...entries)
}
