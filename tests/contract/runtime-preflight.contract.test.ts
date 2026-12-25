import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { DshAgentRuntime } from '../../src/host/generation/answer-runtime'
import { createAnswerSandboxManager } from '../../src/host/generation/sandbox'
import {
  asDshAnswerContext,
  bootRealDsh,
  captureAgents,
  createContractPaths,
  disposeHost,
  type BootRealDshOptions,
  type ContractPaths,
  type RealDshHost,
} from './support/real-dsh'
import { buildAnswerSession, enqueueAnswer } from './support/answer'
import { textChunks } from './support/scripted-llm'

/**
 * DshAgentRuntime preflight contracts against the real composition.
 *
 * Capability facts, preset resolution, permission presets, approval and tool
 * reads are real services; individual failure cases override exactly one service
 * on a derived context so the production checks run unchanged.
 */

let host: RealDshHost | undefined
let fixture: ContractPaths | undefined

async function createHost(
  label: string,
  options: { web?: BootRealDshOptions['web']; withPreset?: boolean } = {},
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

function withServices(ctx: Context, overrides: Record<string, unknown>): Context {
  return Object.create(
    ctx,
    Object.fromEntries(
      Object.entries(overrides).map(([key, value]) => [
        key,
        { value, configurable: true, enumerable: true, writable: true },
      ]),
    ),
  ) as Context
}

function startRuntime(current: RealDshHost, ctx: Context = current.ctx): Promise<unknown> {
  const runtime = new DshAgentRuntime(asDshAnswerContext(ctx), {
    dshHome: current.fixture.dshHome,
    createRunId: () => current.fixture.runId,
  })
  return runtime.start(new AbortController().signal)
}

async function expectPreflightFailure(
  current: RealDshHost,
  expected: { code: string },
): Promise<void> {
  await expect(startRuntime(current)).rejects.toMatchObject(expected)
  expect(existsSync(current.fixture.sandboxDir)).toBe(false)
  expect(current.sessions.list()).toHaveLength(0)
  expect(await current.sessionQuery.listSessions()).toHaveLength(0)
}

describe('answer runtime preflight', () => {
  it.each([
    {
      label: 'fs.sandboxMode',
      override: (ctx: Context) => withServices(ctx, { fs: { sandboxMode: undefined } }),
    },
    {
      label: 'shell.sandboxMode',
      override: (ctx: Context) => withServices(ctx, { shell: { sandboxMode: undefined } }),
    },
  ])('returns AGENT_UNAVAILABLE when $label is missing', async ({ label, override }) => {
    const current = await createHost(`missing-${label.replace('.', '-')}`)
    const derived = override(current.ctx)
    const runtime = new DshAgentRuntime(asDshAnswerContext(derived), {
      dshHome: current.fixture.dshHome,
      createRunId: () => current.fixture.runId,
    })

    await expect(runtime.start(new AbortController().signal)).rejects.toMatchObject({
      code: 'AGENT_UNAVAILABLE',
      retryable: false,
    })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when no web providers are registered', async () => {
    const current = await createHost('no-web', { web: false })
    await expectPreflightFailure(current, { code: 'AGENT_UNAVAILABLE' })
  }, 60_000)

  it.each([
    { label: 'search', web: { searchReady: false } },
    { label: 'fetch', web: { fetchReady: false } },
  ])('returns AGENT_UNAVAILABLE when $label readiness is false', async ({ web }) => {
    const current = await createHost('web-not-ready', { web })
    await expectPreflightFailure(current, { code: 'AGENT_UNAVAILABLE' })
  }, 60_000)

  it.each([
    {
      label: 'blank provider',
      selection: () => ({ provider: '   ', model: 'fake-model' }),
    },
    {
      label: 'throwing source',
      selection: () => {
        throw new Error('MODEL_SOURCE_FAIL_MARK')
      },
    },
  ])('returns MODEL_NOT_CONFIGURED for a $label default model', async ({ selection }) => {
    const current = await createHost('model-missing')
    const derived = withServices(current.ctx, {
      agentDefaultModel: { currentSelection: selection },
    })
    await expect(startRuntime(current, derived)).rejects.toMatchObject({
      code: 'MODEL_NOT_CONFIGURED',
      retryable: false,
    })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when the learning-answer preset is not registered', async () => {
    const current = await createHost('preset-missing', { withPreset: false })
    await expectPreflightFailure(current, { code: 'AGENT_UNAVAILABLE' })
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when the preset resolves as broken', async () => {
    const current = await createHost('preset-broken')
    const real = current.ctx.get('agentPresets') as {
      resolve(id?: string): Promise<{ id: string; broken?: string }>
    }
    const derived = withServices(current.ctx, {
      agentPresets: {
        resolve: async (id?: string) => ({
          id: id ?? 'learning-answer',
          broken: 'PRESET_BROKEN_MARK',
        }),
        mount: real.resolve,
      },
    })
    await expect(startRuntime(current, derived)).rejects.toMatchObject({
      code: 'AGENT_UNAVAILABLE',
    })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
  }, 60_000)

  it.each([
    {
      label: 'permissionPresets.set',
      override: (ctx: Context) => {
        const real = ctx.get('permissionPresets') as Record<string, unknown>
        return withServices(ctx, {
          permissionPresets: { ...real, set: () => { throw new Error('PERMISSION_SET_FAIL_MARK') } },
        })
      },
    },
    {
      label: 'approval.setPolicy',
      override: (ctx: Context) => {
        const real = ctx.get('approval') as { overrideOf(session: unknown): string | undefined }
        return withServices(ctx, {
          approval: {
            setPolicy: () => { throw new Error('APPROVAL_SET_FAIL_MARK') },
            overrideOf: real.overrideOf.bind(real),
          },
        })
      },
    },
    {
      label: 'sandboxPolicy.resolve mode',
      override: (ctx: Context) => {
        const real = ctx.get('sandboxPolicy') as {
          resolve(request: { session?: unknown }): { mode: string; workspaceRoot?: string }
        }
        return withServices(ctx, {
          sandboxPolicy: {
            resolve: (request: { session?: unknown }) => ({ ...real.resolve(request), mode: 'read-only' }),
          },
        })
      },
    },
    {
      label: 'approval.overrideOf',
      override: (ctx: Context) => {
        const real = ctx.get('approval') as { setPolicy(agent: unknown, policy: string): void }
        return withServices(ctx, {
          approval: {
            setPolicy: real.setPolicy.bind(real),
            overrideOf: () => 'ask',
          },
        })
      },
    },
  ])(
    'returns AGENT_UNAVAILABLE and cleans up when $label fails',
    async ({ override }) => {
      const current = await createHost('permission-failure')
      const capture = captureAgents(current.ctx)
      const derived = override(current.ctx)

      await expect(startRuntime(current, derived)).rejects.toMatchObject({
        code: 'AGENT_UNAVAILABLE',
        retryable: false,
      })

      expect(capture.agents).toHaveLength(1)
      expect(
        capture.cancels.some((entry) => (entry.cause as { kind?: string })?.kind === 'disposed'),
      ).toBe(true)
      expect(existsSync(current.fixture.sandboxDir)).toBe(false)
      expect(current.sessions.list()).toHaveLength(0)
      expect(await current.sessionQuery.listSessions()).toHaveLength(0)
      capture.restore()
    },
    60_000,
  )

  it('returns AGENT_UNAVAILABLE when the first tools.getAll read fails', async () => {
    const current = await createHost('tools-read-failure')
    const derived = withServices(current.ctx, {
      tools: {
        getAll: () => {
          throw new Error('TOOLS_GET_ALL_FAIL_MARK')
        },
      },
    })
    await expect(startRuntime(current, derived)).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when a whitelisted tool is missing', async () => {
    const current = await createHost('tools-missing')
    const capture = captureAgents(current.ctx)
    const derived = withServices(current.ctx, {
      tools: {
        getAll: (scope?: unknown) =>
          current.tools.getAll(scope).filter((tool) => tool.name !== 'read'),
      },
    })
    await expect(startRuntime(current, derived)).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })
    expect(capture.agents).toHaveLength(1)
    expect(
      capture.cancels.some((entry) => (entry.cause as { kind?: string })?.kind === 'disposed'),
    ).toBe(true)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    capture.restore()
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when an extra tool is offered', async () => {
    const current = await createHost('tools-extra')
    const capture = captureAgents(current.ctx)
    const derived = withServices(current.ctx, {
      tools: {
        getAll: (scope?: unknown) => [
          ...current.tools.getAll(scope),
          { name: 'read_file', description: 'extra tool outside the whitelist', parameters: {} },
        ],
      },
    })
    await expect(startRuntime(current, derived)).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })
    expect(capture.agents).toHaveLength(1)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    capture.restore()
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when the terminal tool exposes a background entry', async () => {
    const current = await createHost('terminal-background')
    const capture = captureAgents(current.ctx)
    const derived = withServices(current.ctx, {
      tools: {
        getAll: (scope?: unknown) =>
          current.tools.getAll(scope).map((tool) => {
            if (tool.name !== 'pwsh' && tool.name !== 'bash') return tool
            const parameters = (tool.parameters ?? {}) as {
              properties?: Record<string, unknown>
              [key: string]: unknown
            }
            return {
              ...tool,
              parameters: {
                ...parameters,
                properties: {
                  ...parameters.properties,
                  run_in_background: { type: 'boolean' },
                },
              },
            }
          }),
      },
    })
    await expect(startRuntime(current, derived)).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })
    expect(capture.agents).toHaveLength(1)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    capture.restore()
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when the second tool read after restrict fails', async () => {
    const current = await createHost('tools-second-read')
    let calls = 0
    const derived = withServices(current.ctx, {
      tools: {
        getAll: (scope?: unknown) => {
          calls += 1
          if (calls >= 2) throw new Error('TOOLS_SECOND_READ_FAIL_MARK')
          return current.tools.getAll(scope)
        },
      },
    })
    await expect(startRuntime(current, derived)).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })
    expect(calls).toBe(2)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when tools.restrict throws', async () => {
    const current = await createHost('tools-restrict')
    const registry = current.ctx.get('agents') as unknown as {
      createFromData: (...args: unknown[]) => Promise<{ agent: any }>
    }
    const original = registry.createFromData.bind(registry)
    registry.createFromData = async (...args: unknown[]) => {
      const handle = await original(...args)
      const agent = handle.agent
      Object.defineProperty(agent.ctx, 'tools', {
        value: {
          ...agent.ctx.tools,
          restrict: () => {
            throw new Error('TOOLS_RESTRICT_FAIL_MARK')
          },
        },
        configurable: true,
      })
      return handle
    }

    await expect(startRuntime(current)).rejects.toMatchObject({ code: 'AGENT_UNAVAILABLE' })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    registry.createFromData = original
  }, 60_000)

  it('rejects a tool-set change detected at agent/pre-step before any model call', async () => {
    const current = await createHost('pre-step-change')
    const capture = captureAgents(current.ctx)
    let tampered = false
    const derived = withServices(current.ctx, {
      tools: {
        getAll: (scope?: unknown) => {
          const list = current.tools.getAll(scope)
          return tampered
            ? [...list, { name: 'read_file', description: 'tampered at pre-step', parameters: {} }]
            : list
        },
      },
    })
    const runtime = new DshAgentRuntime(asDshAnswerContext(derived), {
      dshHome: current.fixture.dshHome,
      createRunId: () => current.fixture.runId,
    })
    const handle = await runtime.start(new AbortController().signal)
    tampered = true

    const outcome = await handle.submit('触发 pre-step 守卫')

    expect(outcome).toMatchObject({ kind: 'unavailable' })
    expect(current.adapter.requests).toHaveLength(0)
    expect(
      capture.cancels.some(
        (entry) =>
          (entry.cause as { kind?: string; reason?: string })?.kind === 'hook' &&
          (entry.cause as { reason?: string })?.reason === 'answer-tool-policy-violation',
      ),
    ).toBe(true)
    await handle.dispose()
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    expect(await current.sessionQuery.listSessions()).toHaveLength(0)
    capture.restore()
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when the experiment directory cannot be created', async () => {
    const current = await createHost('sandbox-create-failure')
    const base = createAnswerSandboxManager({ dshHome: current.fixture.dshHome })
    const runtime = new DshAgentRuntime(asDshAnswerContext(current.ctx), {
      dshHome: current.fixture.dshHome,
      createRunId: () => current.fixture.runId,
      sandbox: {
        root: base.root,
        create: async () => {
          throw new Error('SANDBOX_CREATE_FAIL_MARK')
        },
        remove: base.remove,
      },
    })

    await expect(runtime.start(new AbortController().signal)).rejects.toMatchObject({
      code: 'AGENT_UNAVAILABLE',
      retryable: false,
    })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
  }, 60_000)

  it('returns AGENT_FAILED when the Agent factory cannot create the Agent', async () => {
    const current = await createHost('agent-create-failure')
    const registry = current.ctx.get('agents') as unknown as {
      createFromData: (...args: unknown[]) => Promise<unknown>
    }
    const original = registry.createFromData.bind(registry)
    registry.createFromData = async () => {
      throw new Error('AGENT_CREATE_FAIL_MARK')
    }

    await expect(startRuntime(current)).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      retryable: true,
    })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    expect(await current.sessionQuery.listSessions()).toHaveLength(0)
    registry.createFromData = original
  }, 60_000)

  it('returns AGENT_FAILED when setup fails outside the preset mount and cleans up', async () => {
    const current = await createHost('agent-setup-failure')
    const registry = current.ctx.get('agents') as unknown as {
      createFromData: (data: unknown, options: Record<string, unknown>) => Promise<unknown>
    }
    const original = registry.createFromData.bind(registry)
    registry.createFromData = async (data, options) => {
      const realSetup = options['setup'] as (agentCtx: unknown) => Promise<void>
      return original(data, {
        ...options,
        setup: async (agentCtx: unknown) => {
          await realSetup(agentCtx)
          throw new Error('SETUP_FAIL_MARK')
        },
      })
    }

    await expect(startRuntime(current)).rejects.toMatchObject({
      code: 'AGENT_FAILED',
      retryable: true,
    })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    expect(await current.sessionQuery.listSessions()).toHaveLength(0)
    registry.createFromData = original
  }, 60_000)

  it('returns AGENT_UNAVAILABLE when the learning-answer preset mount fails and cleans up', async () => {
    const current = await createHost('preset-mount-failure')
    const real = current.ctx.get('agentPresets') as {
      resolve(id?: string): Promise<{ id: string; broken?: string }>
    }
    const derived = withServices(current.ctx, {
      agentPresets: {
        resolve: real.resolve.bind(real),
        mount: async () => {
          throw new Error('PRESET_MOUNT_FAIL_MARK')
        },
      },
    })

    await expect(startRuntime(current, derived)).rejects.toMatchObject({
      code: 'AGENT_UNAVAILABLE',
      retryable: false,
    })
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
    expect(current.sessions.list()).toHaveLength(0)
    expect(await current.sessionQuery.listSessions()).toHaveLength(0)
  }, 60_000)

  it('propagates AGENT_UNAVAILABLE through AnswerAgent without a draft', async () => {
    const current = await createHost('preflight-through-answer-agent')
    const derived = withServices(current.ctx, {
      fs: { sandboxMode: undefined },
    })
    enqueueAnswer(current, textChunks('{"markdown":"never","concepts":[],"suggestedQuestions":[]}'))
    const session = buildAnswerSession({ ...current, ctx: derived })

    await expect(session.run()).rejects.toMatchObject({
      code: 'AGENT_UNAVAILABLE',
      retryable: false,
    })
    expect(current.adapter.requests).toHaveLength(0)
    expect(existsSync(current.fixture.sandboxDir)).toBe(false)
  }, 60_000)
})
