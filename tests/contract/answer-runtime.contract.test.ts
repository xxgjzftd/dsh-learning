import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ANSWER_TOOL_NAMES, TERMINAL_TOOL_NAME } from '../../src/host/generation/constants'
import { GenerationCancelledError } from '../../src/host/generation/errors'
import {
  bootRealDsh,
  captureAgents,
  createContractPaths,
  disposeHost,
  type BootRealDshOptions,
  type ContractPaths,
  type RealDshHost,
} from './support/real-dsh'
import {
  mixedAssistantChunks,
  reasoningChunks,
  textChunks,
  toolCallsChunks,
  type ScriptEntry,
} from './support/scripted-llm'
import { answerJson, buildAnswerSession, enqueueAnswer } from './support/answer'

/**
 * Real DSH Agent Loop + real DshAgentRuntime + real learning-answer preset.
 *
 * The model is scripted and the web providers are deterministic; files, the
 * PowerShell sandbox, tools, permissions and session events are real.
 */

let host: RealDshHost | undefined
let fixture: ContractPaths | undefined

async function createHost(
  label: string,
  options: { web?: BootRealDshOptions['web']; script?: readonly ScriptEntry[] } = {},
): Promise<RealDshHost> {
  fixture = createContractPaths(label)
  host = await bootRealDsh({ fixture, ...options })
  return host
}

afterEach(async () => {
  await disposeHost(host)
  host = undefined
  fixture = undefined
})

function toolNames(host: RealDshHost): string[] {
  return [...new Set(host.adapter.latestToolNames())].sort()
}

function expectedToolNames(): string[] {
  return [...new Set(ANSWER_TOOL_NAMES)].sort()
}

describe('real DSH answer runtime', () => {
  it('executes web, file and terminal tools in the sandbox and accepts the answer', async () => {
    const current = await createHost('tool-path')
    const capture = captureAgents(current.ctx)
    const session = buildAnswerSession(current)
    const notesPath = join(current.fixture.sandboxDir, 'notes.md')
    let secondModelCall:
      | {
          messages: string
          notes: string | undefined
          terminal: string | undefined
          mode: string
          permission: string
          approval: string | undefined
          sessionActive: boolean
          persisted: boolean | undefined
          turnStarts: number
        }
      | undefined

    enqueueAnswer(
      current,
      toolCallsChunks([
        {
          id: 'call-write',
          name: 'write',
          args: { file_path: 'notes.md', content: 'SANDBOX_FILE_MARK\n' },
        },
        { id: 'call-read', name: 'read', args: { file_path: 'notes.md' } },
        {
          id: 'call-pwsh',
          name: 'pwsh',
          args: {
            description: 'Write a terminal marker and echo notes',
            command:
              "Set-Content -Path 'terminal.txt' -Value 'TERMINAL_FILE_MARK'; Get-Content -Raw 'notes.md'",
          },
        },
      ]),
      async (options) => {
        const sessionId = capture.agents[0]?.session.id ?? ''
        const records = await current.sessionQuery.listSessions()
        const record = records.find((item) => (item.header?.id ?? '') === sessionId)
        const query = current.sessionQuery as unknown as {
          readSession(id: string): Promise<{ events: { type: string }[] }>
        }
        let turnStarts = -1
        try {
          const log = await query.readSession(sessionId)
          turnStarts = log.events.filter((event) => event.type === 'turn/start').length
        } catch {
          turnStarts = -1
        }
        secondModelCall = {
          messages: JSON.stringify(options.messages),
          notes: existsSync(notesPath) ? readFileSync(notesPath, 'utf8') : undefined,
          terminal: existsSync(join(current.fixture.sandboxDir, 'terminal.txt'))
            ? readFileSync(join(current.fixture.sandboxDir, 'terminal.txt'), 'utf8')
            : undefined,
          mode: (current.ctx.get('sandboxPolicy') as { resolve(request: { session: unknown }): { mode: string } }).resolve({
            session: capture.agents[0]?.session,
          }).mode,
          permission: (
            current.ctx.get('permissionPresets') as { current(session: unknown): string }
          ).current(capture.agents[0]?.session),
          approval: (
            current.ctx.get('approval') as { overrideOf(session: unknown): string | undefined }
          ).overrideOf(capture.agents[0]?.session),
          sessionActive: current.sessions.list().some(
            (item) => (item as { id: string }).id === sessionId,
          ),
          persisted: record?.persisted,
          turnStarts,
        }
        return textChunks(
          answerJson(
            'SANDBOX_RESULT：已写入并读取实验文件。[实验来源](https://example.test/sandbox-source)',
          ),
        )
      },
    )

    const draft = await session.run()

    expect(draft.markdown).toContain('SANDBOX_RESULT')
    expect(draft.markdown).toContain('[实验来源](https://example.test/sandbox-source)')
    expect(current.adapter.requests).toHaveLength(2)
    expect(toolNames(current)).toEqual(expectedToolNames())
    expect(secondModelCall).toBeDefined()
    expect(secondModelCall?.notes).toBe('SANDBOX_FILE_MARK\n')
    expect(secondModelCall?.terminal).toContain('TERMINAL_FILE_MARK')
    expect(secondModelCall?.messages).toContain('SANDBOX_FILE_MARK')
    expect(secondModelCall?.messages).toContain('TERMINAL_FILE_MARK')
    expect(secondModelCall?.mode).toBe('workspace-write')
    expect(secondModelCall?.permission).toBe('custom')
    expect(secondModelCall?.approval).toBe('never')
    expect(secondModelCall?.sessionActive).toBe(true)
    expect(secondModelCall?.persisted).toBe(false)
    expect(secondModelCall?.turnStarts).toBe(1)

    const agent = capture.agents[0]
    expect(agent?.session.header.origin).toBe('subagent')
    expect(agent?.session.header.agentPreset).toBe('learning-answer')
    expect(agent?.session.header.cwd).toBe(current.fixture.sandboxDir)
    expect(agent?.session.header.parentSession).toBeUndefined()
    expect(agent?.id).toBe(current.fixture.runId)

    // dispose() ran before AnswerAgent returned: the memory session and sandbox are gone.
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    expect(await current.sessionQuery.listSessions()).toHaveLength(0)
    capture.restore()
  }, 60_000)

  it('exposes only the whitelisted tool names and hides terminal background parameters', async () => {
    const current = await createHost('tool-whitelist')
    const capture = captureAgents(current.ctx)
    const session = buildAnswerSession(current)
    enqueueAnswer(current, textChunks(answerJson('白名单回答')))
    await session.run()

    const declared = current.adapter.requests[0]?.tools ?? []
    expect(declared.map((tool) => tool.name).sort()).toEqual(expectedToolNames())
    expect(declared).toHaveLength(ANSWER_TOOL_NAMES.length)
    const terminal = declared.find((tool) => tool.name === TERMINAL_TOOL_NAME)
    expect(terminal).toBeDefined()
    const terminalSchema = JSON.stringify(terminal)
    expect(terminalSchema).not.toContain('run_in_background')
    expect(terminalSchema).not.toContain('"background"')
    expect(capture.agents).toHaveLength(1)
    capture.restore()
  }, 60_000)

  it.each([
    {
      label: 'web_search',
      call: { id: 'call-web', name: 'web_search', args: { queries: ['fail now'] } },
      web: {
        search: () => {
          throw new Error('WEB_SEARCH_FAIL_MARK')
        },
      },
    },
    {
      label: 'web_fetch',
      call: { id: 'call-web', name: 'web_fetch', args: { url: 'https://example.test/fail' } },
      web: {
        fetch: () => {
          throw new Error('WEB_FETCH_FAIL_MARK')
        },
      },
    },
  ])(
    'fails immediately on a $label error without letting the model continue',
    async ({ call, web }) => {
      const current = await createHost('web-failure', { web })
      const capture = captureAgents(current.ctx)
      const session = buildAnswerSession(current)
      enqueueAnswer(
        current,
        toolCallsChunks([call]),
        textChunks(answerJson('SHOULD_NOT_BE_AN_ANSWER')),
      )

      await expect(session.run()).rejects.toMatchObject({ code: 'AGENT_FAILED' })

      // The loop never received a second model request: the runtime cancelled on the tool result.
      expect(current.adapter.requests).toHaveLength(1)
      expect(capture.cancels.some((entry) => (entry.cause as { kind?: string }).kind === 'user')).toBe(true)
      expect(existsSync(current.fixture.sandboxDir)).toBe(false)
      expect(current.sessions.list()).toHaveLength(0)
      expect(await current.sessionQuery.listSessions()).toHaveLength(0)
      capture.restore()
    },
    60_000,
  )

  it('accepts a successful web result whose body merely mentions error', async () => {
    const current = await createHost('web-error-word', {
      web: {
        search: () => ({
          content: 'no error occurred; error is mentioned in prose',
          sources: [{ url: 'https://example.test/error-ok', title: 'error ok' }],
          truncated: false,
        }),
      },
    })
    const session = buildAnswerSession(current)
    enqueueAnswer(
      current,
      toolCallsChunks([{ id: 'call-web', name: 'web_search', args: { queries: ['error word'] } }]),
      textChunks(answerJson('正常回答 [来源](https://example.test/error-ok)')),
    )

    const draft = await session.run()

    expect(draft.markdown).toContain('正常回答')
    expect(current.adapter.requests).toHaveLength(2)
    expect(current.web?.searchCalls).toHaveLength(1)
    expect(current.web?.searchCalls[0]?.query).toBe('error word')
  }, 60_000)

  it('keeps going after file and terminal tool errors and accepts the repaired answer', async () => {
    const current = await createHost('non-web-errors')
    const session = buildAnswerSession(current)
    let toolMessages = ''
    enqueueAnswer(
      current,
      toolCallsChunks([
        { id: 'call-read', name: 'read', args: { file_path: 'missing-file.md' } },
        {
          id: 'call-pwsh',
          name: 'pwsh',
          args: {
            description: 'Run a failing command to exercise tool errors',
            command: "Write-Output 'TERMINAL_FAIL_MARK'; exit 1",
          },
        },
      ]),
      (options) => {
        toolMessages = JSON.stringify(options.messages)
        return textChunks(answerJson('文件与终端错误不终止，回答正常完成。'))
      },
    )

    const draft = await session.run()

    expect(draft.markdown).toContain('文件与终端错误不终止')
    expect(current.adapter.requests).toHaveLength(2)
    expect(toolMessages).toContain('TERMINAL_FAIL_MARK')
    expect(toolMessages).toContain('missing-file.md')
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
  }, 60_000)

  it('keeps going after a terminal timeout error and accepts the model retry', async () => {
    const current = await createHost('terminal-timeout')
    const session = buildAnswerSession(current)
    let toolMessages = ''
    enqueueAnswer(
      current,
      toolCallsChunks([
        {
          id: 'call-timeout',
          name: 'pwsh',
          args: {
            description: 'Run a command that exceeds the requested timeout',
            command: "Start-Sleep -Seconds 5; Write-Output 'AFTER_TIMEOUT_MARK'",
            timeoutMs: 500,
          },
        },
      ]),
      (options) => {
        toolMessages = JSON.stringify(options.messages)
        return textChunks(answerJson('终端超时按工具错误处理，未终止回答。'))
      },
    )

    const draft = await session.run()

    expect(draft.markdown).toContain('终端超时按工具错误处理')
    expect(current.adapter.requests).toHaveLength(2)
    expect(toolMessages).toContain('timed out after 500ms')
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
  }, 60_000)

  it('ignores reasoning blocks and concatenates text blocks in content order', async () => {
    const current = await createHost('reasoning-text')
    const session = buildAnswerSession(current)
    const json = answerJson('多文本回答 [来源](https://example.test/multi-text)')
    const cut = Math.ceil(json.length / 2)
    enqueueAnswer(current, mixedAssistantChunks('REASONING_SECRET', [json.slice(0, cut), json.slice(cut)]))

    const draft = await session.run()

    expect(draft.markdown).toContain('多文本回答')
    expect(draft.markdown).not.toContain('REASONING_SECRET')
    expect(current.adapter.requests).toHaveLength(1)
    const events = (await current.sessionQuery.listSessions()).length
    expect(events).toBe(0)
  }, 60_000)

  it('repairs a completed turn that has no usable final text', async () => {
    const current = await createHost('reasoning-only')
    const capture = captureAgents(current.ctx)
    const session = buildAnswerSession(current)
    let repairRequest = ''
    let turnStarts = -1
    enqueueAnswer(
      current,
      reasoningChunks('REASONING_ONLY_SECRET'),
      async (options) => {
        repairRequest = JSON.stringify(options.messages)
        const query = current.sessionQuery as unknown as {
          readSession(id: string): Promise<{ events: { type: string }[] }>
        }
        const log = await query.readSession(capture.agents[0]?.session.id ?? '')
        turnStarts = log.events.filter((event) => event.type === 'turn/start').length
        return textChunks(answerJson('修复后的回答'))
      },
    )

    const draft = await session.run()

    expect(draft.markdown).toBe('修复后的回答')
    expect(current.adapter.requests).toHaveLength(2)
    expect(turnStarts).toBe(2)
    expect(repairRequest).toContain('上一次回答未通过校验')
    expect(repairRequest).toContain('REASONING_ONLY_SECRET')
    const query = current.sessionQuery as unknown as {
      readSession(id: string): Promise<{ events: { type: string }[] }>
    }
    await expect(query.readSession(capture.agents[0]?.session.id ?? '')).rejects.toThrow()
    capture.restore()
  }, 60_000)

  it('repairs an answer whose Markdown link is not HTTP(S)', async () => {
    const current = await createHost('link-repair')
    const session = buildAnswerSession(current)
    let repairRequest = ''
    enqueueAnswer(
      current,
      textChunks(answerJson('坏链接回答：[坏链接](ftp://example.test/x)')),
      (options) => {
        repairRequest = JSON.stringify(options.messages)
        return textChunks(answerJson('修复后的链接回答：[修复后](https://example.test/turn-link)'))
      },
    )

    const draft = await session.run()

    expect(draft.markdown).toContain('https://example.test/turn-link')
    expect(draft.markdown).not.toContain('ftp://')
    expect(current.adapter.requests).toHaveLength(2)
    expect(repairRequest).toContain('链接仅允许 http 或 https 协议')
  }, 60_000)

  it('stops after exactly one invalid repair attempt', async () => {
    const current = await createHost('repair-exhausted')
    const session = buildAnswerSession(current)
    enqueueAnswer(current, textChunks('这不是 JSON'), textChunks('仍然不是 JSON'))

    await expect(session.run()).rejects.toMatchObject({
      code: 'MODEL_OUTPUT_INVALID',
      details: { issues: expect.any(Array) },
    })
    expect(current.adapter.requests).toHaveLength(2)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    expect(await current.sessionQuery.listSessions()).toHaveLength(0)
  }, 60_000)

  it('maps a provider error turn to AGENT_FAILED without a repair', async () => {
    const current = await createHost('provider-error')
    const session = buildAnswerSession(current)
    enqueueAnswer(current, async () => {
      throw new Error('PROVIDER_STREAM_FAIL_MARK')
    })

    await expect(session.run()).rejects.toMatchObject({ code: 'AGENT_FAILED' })
    expect(current.adapter.requests).toHaveLength(1)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
  }, 60_000)

  it('cancels a hanging web tool when the user aborts and returns no draft', async () => {
    const current = await createHost('user-cancel', {
      web: {
        search: (_request, signal) =>
          new Promise((_resolve, reject) => {
            if (signal?.aborted === true) {
              reject(new Error('aborted'))
              return
            }
            signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
          }),
      },
    })
    const capture = captureAgents(current.ctx)
    const session = buildAnswerSession(current)
    enqueueAnswer(
      current,
      toolCallsChunks([{ id: 'call-web', name: 'web_search', args: { queries: ['hang forever'] } }]),
      textChunks(answerJson('SHOULD_NOT_BE_AN_ANSWER')),
    )

    const controller = new AbortController()
    const running = session.run(controller.signal)
    await waitFor(() => (current.web?.searchCalls.length ?? 0) === 1)
    controller.abort()

    await expect(running).rejects.toBeInstanceOf(GenerationCancelledError)
    expect(current.adapter.requests).toHaveLength(1)
    expect(
      capture.cancels.some(
        (entry) => (entry.cause as { kind?: string; reason?: string })?.kind === 'user',
      ),
    ).toBe(true)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    expect(await current.sessionQuery.listSessions()).toHaveLength(0)
    capture.restore()
  }, 60_000)

  it('times out a hanging web tool with AGENT_FAILED 504 and cleans up', async () => {
    const current = await createHost('timeout', {
      web: {
        search: (_request, signal) =>
          new Promise((_resolve, reject) => {
            if (signal?.aborted === true) {
              reject(new Error('aborted'))
              return
            }
            signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
          }),
      },
    })
    const capture = captureAgents(current.ctx)
    const session = buildAnswerSession(current, { timeoutMs: 10_000 })
    enqueueAnswer(
      current,
      toolCallsChunks([{ id: 'call-web', name: 'web_search', args: { queries: ['hang until timeout'] } }]),
      textChunks(answerJson('SHOULD_NOT_BE_AN_ANSWER')),
    )

    const startedAt = Date.now()
    await expect(session.run()).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      details: { httpStatus: 504 },
    })
    const elapsed = Date.now() - startedAt

    expect(elapsed).toBeGreaterThanOrEqual(9_500)
    expect(current.adapter.requests).toHaveLength(1)
    expect(
      capture.cancels.some(
        (entry) => (entry.cause as { kind?: string; reason?: string })?.reason === 'answer-agent-timeout',
      ),
    ).toBe(true)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    expect(await current.sessionQuery.listSessions()).toHaveLength(0)
    capture.restore()
  }, 60_000)
})

async function waitFor(predicate: () => boolean, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('waitFor timed out')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
