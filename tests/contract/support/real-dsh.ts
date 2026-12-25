import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { Context } from '@deepseek-ai/cordis'
import Group from '@deepseek-ai/cordis-plugin-group'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import { parse as parseYaml } from 'yaml'
import { ScriptedLlmAdapter, type ScriptEntry } from './scripted-llm'
import { installFakeWeb, type FakeWebDouble, type FakeWebOptions } from './web-double'
import { ANSWER_TOOL_NAMES, LEARNING_ANSWER_PRESET } from '../../../src/host/generation/constants'
import type { DshAnswerContext } from '../../../src/host/generation/types'

/**
 * The real Cordis Context carries every service the production `DshAnswerContext`
 * port reads; the structural type is not augmented by the dynamically loaded
 * plugins, so tests pass the same object through this narrow cast.
 */
export function asDshAnswerContext(ctx: Context): DshAnswerContext {
  return ctx as unknown as DshAnswerContext
}

/**
 * Minimal real DSH Cordis composition for the learning answer runtime.
 *
 * Every agent-loop service, session store, tool, sandbox, permission, approval,
 * preset registry and the packaged `learning-answer` preset are the real
 * `@deepseek-ai/*` plugins. Only the LLM adapter and the web providers are
 * deterministic doubles; files and terminals execute for real in a temporary
 * fixture directory.
 */

const require = createRequire(import.meta.url)
const baseDir = realpathSync(dirname(require.resolve('@deepseek-ai/dsh-base/package.json')))

/** Root for all contract-scoped temporary files, kept inside the repository `.tmp/`. */
export const CONTRACT_RUNS_ROOT = resolve(process.cwd(), '.tmp', 'contract-runs')

export interface ContractPaths {
  /** Unique fixture directory under `.tmp/contract-runs`. */
  root: string
  /** Configured sandbox-policy fallback workspace root (not the per-answer sandbox). */
  workspace: string
  /** Temporary DSH home containing the answer sandbox cache. */
  dshHome: string
  /** Directory outside the sandbox workspace, workspace root and platform temp; writes here must be denied. */
  outside: string
  /** `$DSH_HOME/cache/dsh-learning/answer-sandboxes`. */
  sandboxRoot: string
  runId: string
  /** The single sandbox directory DshAgentRuntime creates for this run. */
  sandboxDir: string
}

export function createContractPaths(label: string): ContractPaths {
  mkdirSync(CONTRACT_RUNS_ROOT, { recursive: true })
  const root = realpathSync(mkdtempSync(join(CONTRACT_RUNS_ROOT, `${label}-`)))
  const workspace = join(root, 'workspace')
  const dshHome = join(root, 'dsh-home')
  const outside = join(root, 'outside')
  mkdirSync(workspace, { recursive: true })
  mkdirSync(outside, { recursive: true })
  const runId = `run-${randomUUID()}`
  const sandboxRoot = join(dshHome, 'cache', 'dsh-learning', 'answer-sandboxes')
  return {
    root,
    workspace,
    dshHome,
    outside,
    sandboxRoot,
    runId,
    sandboxDir: join(sandboxRoot, runId),
  }
}

export function removeContractPaths(fixture: ContractPaths): void {
  rmSync(fixture.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })
}

/** A fixture directory outside `os.tmpdir()` is needed to prove workspace-write denial. */
export function outsideIsNotPlatformTemp(fixture: ContractPaths): boolean {
  const temp = realpathSync(tmpdir()).toLowerCase()
  return !fixture.outside.toLowerCase().startsWith(temp)
}

interface PresetPluginRow {
  id: string
  name: string
  disabled?: boolean
  group?: boolean
  isolate?: Record<string, unknown>
  config?: unknown
}

interface LearningAnswerPresetConfig {
  id: string
  order: number
  plugins: PresetPluginRow[]
}

class PatchJsExpression {
  constructor(readonly source: string) {}
}

const PATCH_PATH = resolve(dirname(fileURLToPath(import.meta.url)), '../../../cordis.patch.yml')

const PRESET_PLUGIN_IDS = [
  'persona',
  'working-directory-context',
  'time-context',
  'latest-reminder',
  'tool-registry-native',
  'tool-fs',
  'tool-fs-search',
  'tool-pwsh',
  'tool-bash',
  'tool-web',
  'compaction',
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Evaluate a `!!js` scalar from the patch for the current platform.
 *
 * DSH's Loader evaluates the same expressions when it mounts the shipped
 * patch, so the contract composition materializes them instead of copying
 * platform-dependent values.
 */
function evaluatePatchExpression(expression: PatchJsExpression): unknown {
  const evaluate = new Function(
    'process',
    `'use strict'; return (${expression.source});`,
  ) as unknown as (
    process: NodeJS.Process,
  ) => unknown
  return evaluate(process)
}

function materializePatchValue(value: unknown): unknown {
  if (value instanceof PatchJsExpression) return evaluatePatchExpression(value)
  if (Array.isArray(value)) return value.map(materializePatchValue)
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, materializePatchValue(entry)]),
    )
  }
  return value
}

function parsePresetPluginRow(value: unknown, index: number): PresetPluginRow {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') {
    throw new Error(`cordis.patch.yml preset plugin ${index} needs string id and name`)
  }
  const { disabled, group, isolate, config } = value
  if (disabled !== undefined && typeof disabled !== 'boolean') {
    throw new Error(`cordis.patch.yml preset plugin ${value.id} has a non-boolean disabled value`)
  }
  if (group !== undefined && typeof group !== 'boolean') {
    throw new Error(`cordis.patch.yml preset plugin ${value.id} has a non-boolean group value`)
  }
  if (isolate !== undefined && !isRecord(isolate)) {
    throw new Error(`cordis.patch.yml preset plugin ${value.id} has a non-object isolate value`)
  }
  return {
    id: value.id,
    name: value.name,
    ...(disabled === undefined ? {} : { disabled }),
    ...(group === undefined ? {} : { group }),
    ...(isolate === undefined ? {} : { isolate }),
    ...(config === undefined ? {} : { config }),
  }
}

function presetPlugin(plugins: readonly PresetPluginRow[], id: string): PresetPluginRow {
  const row = plugins.find((plugin) => plugin.id === id)
  if (row === undefined) throw new Error(`cordis.patch.yml preset is missing the ${id} row`)
  return row
}

function presetConfig(row: PresetPluginRow): Record<string, unknown> {
  if (!isRecord(row.config)) {
    throw new Error(`cordis.patch.yml preset row ${row.id} needs an object config`)
  }
  return row.config
}

/**
 * Mount the shipped `preset-learning-answer` config directly from `cordis.patch.yml`.
 *
 * The checks fail before boot when the YAML drifts from `ANSWER_TOOL_NAMES`,
 * the terminal background policy, the fixed plugin rows or the documented
 * workspace-write boundary, so the contract cannot silently test a stale copy.
 */
function learningAnswerPresetConfig(): LearningAnswerPresetConfig {
  const patch = materializePatchValue(
    parseYaml(readFileSync(PATCH_PATH, 'utf8'), {
      customTags: [
        {
          tag: 'tag:yaml.org,2002:js',
          resolve: (source: string) => new PatchJsExpression(source),
        },
      ],
    }),
  )
  if (!Array.isArray(patch)) throw new Error('cordis.patch.yml must be a YAML list')

  const insertedRows: unknown[] = []
  for (const entry of patch) {
    if (isRecord(entry) && Array.isArray(entry.insert)) insertedRows.push(...entry.insert)
  }
  const presetRows = insertedRows.filter(
    (row) => isRecord(row) && row.name === '@deepseek-ai/dsh-agent-preset',
  )
  if (presetRows.length !== 1) {
    throw new Error('cordis.patch.yml must declare exactly one learning-answer preset row')
  }
  const presetRow = presetRows[0]
  if (presetRow === undefined || !isRecord(presetRow) || !isRecord(presetRow.config)) {
    throw new Error('cordis.patch.yml learning-answer preset needs a config object')
  }
  const config = presetRow.config
  if (config.id !== LEARNING_ANSWER_PRESET) {
    throw new Error(
      `cordis.patch.yml preset id ${String(config.id)} does not match ${LEARNING_ANSWER_PRESET}`,
    )
  }
  const order = config.order
  if (typeof order !== 'number') throw new Error('cordis.patch.yml preset order must be a number')
  const rawPlugins = config.plugins
  if (!Array.isArray(rawPlugins)) throw new Error('cordis.patch.yml preset plugins must be a list')
  const plugins = rawPlugins.map(parsePresetPluginRow)
  const pluginIds = plugins.map((plugin) => plugin.id)
  if (
    pluginIds.length !== PRESET_PLUGIN_IDS.length ||
    PRESET_PLUGIN_IDS.some((id, index) => pluginIds[index] !== id)
  ) {
    throw new Error(
      `cordis.patch.yml preset plugin rows [${pluginIds.join(', ')}] do not match [${PRESET_PLUGIN_IDS.join(', ')}]`,
    )
  }

  const allow = presetConfig(presetPlugin(plugins, 'tool-registry-native')).allow
  if (
    !Array.isArray(allow) ||
    allow.length !== ANSWER_TOOL_NAMES.length ||
    allow.some((name, index) => name !== ANSWER_TOOL_NAMES[index])
  ) {
    throw new Error(
      `cordis.patch.yml tool-registry-native allow [${Array.isArray(allow) ? allow.join(', ') : String(allow)}] does not match ANSWER_TOOL_NAMES [${ANSWER_TOOL_NAMES.join(', ')}]`,
    )
  }

  for (const id of ['tool-pwsh', 'tool-bash'] as const) {
    const row = presetPlugin(plugins, id)
    const terminalConfig = presetConfig(row)
    if (terminalConfig.enableRunInBackground !== false || terminalConfig.promoteOnTimeout !== false) {
      throw new Error(`cordis.patch.yml ${id} must disable enableRunInBackground and promoteOnTimeout`)
    }
    const disabledOnThisPlatform =
      id === 'tool-pwsh' ? process.platform !== 'win32' : process.platform === 'win32'
    if (row.disabled !== disabledOnThisPlatform) {
      throw new Error(`cordis.patch.yml ${id} disabled flag does not match process.platform`)
    }
  }

  const persona = presetConfig(presetPlugin(plugins, 'persona'))
  const prefix = persona.prefix
  if (
    typeof prefix !== 'string' ||
    !prefix.includes('workspace-write') ||
    !prefix.includes('不由此隔离') ||
    !prefix.includes('优先在实验目录内工作') ||
    prefix.includes('只在当前工作目录内进行') ||
    prefix.includes('不修改工作目录之外的内容')
  ) {
    throw new Error(
      'cordis.patch.yml persona prefix does not describe the DSH workspace-write boundary accurately',
    )
  }
  if (persona.complete !== true || persona.includeRuntimeContext !== false) {
    throw new Error('cordis.patch.yml persona must remain complete and exclude runtime context')
  }

  if (presetConfig(presetPlugin(plugins, 'tool-fs')).readImage !== false) {
    throw new Error('cordis.patch.yml tool-fs must keep readImage disabled')
  }
  if (presetConfig(presetPlugin(plugins, 'tool-fs-search')).sampleOverCapGlobResults !== false) {
    throw new Error('cordis.patch.yml tool-fs-search must keep sampleOverCapGlobResults disabled')
  }
  if (presetConfig(presetPlugin(plugins, 'tool-web')).fetch !== true) {
    throw new Error('cordis.patch.yml tool-web must keep fetch enabled')
  }

  return { id: LEARNING_ANSWER_PRESET, order, plugins }
}

/** Service plugins of the minimal composition; tools live only inside the preset. */
function hostEntries(fixture: ContractPaths, options: BootRealDshOptions) {
  return [
    { id: 'llm', name: '@deepseek-ai/dsh-llm' },
    { id: 'session', name: '@deepseek-ai/dsh-session-store' },
    { id: 'working-directory', name: '@deepseek-ai/dsh-working-directory' },
    { id: 'working-directory-context', name: '@deepseek-ai/dsh-working-directory-context' },
    { id: 'session-projection', name: '@deepseek-ai/dsh-session-projection' },
    { id: 'agent', name: '@deepseek-ai/dsh-agent' },
    {
      id: 'agent-default-model',
      name: '@deepseek-ai/dsh-agent-default-model',
      config: { provider: 'fake', model: 'fake-model' },
    },
    { id: 'jobs', name: '@deepseek-ai/dsh-jobs-local' },
    { id: 'subprocess', name: '@deepseek-ai/dsh-subprocess-local' },
    { id: 'sandbox', name: '@deepseek-ai/dsh-sandbox-local' },
    {
      id: 'sandbox-policy',
      name: '@deepseek-ai/dsh-sandbox-policy',
      config: {
        mode: 'workspace-write',
        workspaceRoot: fixture.workspace,
        ...(options.additionalWritableRoots === undefined
          ? {}
          : { additionalWritableRoots: options.additionalWritableRoots }),
      },
    },
    ...(process.platform === 'win32'
      ? [{ id: 'pwsh-sandbox', name: '@deepseek-ai/dsh-pwsh-sandbox' }]
      : [{ id: 'bash-sandbox', name: '@deepseek-ai/dsh-bash-sandbox' }]),
    { id: 'approval', name: '@deepseek-ai/dsh-user-approval', config: { policy: 'ask' } },
    {
      id: 'permission',
      name: '@deepseek-ai/dsh-permission-presets',
      config: {
        presets: {
          'read-only': { sandbox: 'read-only', approval: 'ask' },
          'workspace-write': { sandbox: 'workspace-write', approval: 'ask' },
          'danger-full-access': { sandbox: 'danger-full-access', approval: 'never' },
        },
      },
    },
    { id: 'shell-env', name: '@deepseek-ai/dsh-shell-env' },
    { id: 'token-meter', name: '@deepseek-ai/dsh-token-meter' },
    { id: 'tools', name: '@deepseek-ai/dsh-tools' },
    { id: 'tool-registry-native', name: '@deepseek-ai/dsh-tool-registry-native' },
    { id: 'system-prompt', name: '@deepseek-ai/dsh-system-prompt', config: { personaPrefix: '' } },
    { id: 'fs-sandbox', name: '@deepseek-ai/dsh-fs-sandbox' },
    { id: 'agent-loop', name: '@deepseek-ai/dsh-agent-loop' },
    { id: 'web', name: '@deepseek-ai/dsh-web' },
    {
      id: 'session-query-sqlite',
      name: '@deepseek-ai/dsh-session-query-sqlite',
      config: { path: ':memory:', openAt: 'never' },
    },
    {
      id: 'agent-preset-registry',
      name: '@deepseek-ai/dsh-agent-preset-registry',
      config: { default: 'learning-answer' },
    },
    ...(options.withPreset === false
      ? []
      : [
          {
            id: 'preset-learning-answer',
            name: '@deepseek-ai/dsh-agent-preset',
            config: learningAnswerPresetConfig(),
          },
        ]),
  ]
}

export interface BootRealDshOptions {
  fixture: ContractPaths
  script?: readonly ScriptEntry[]
  /** `false` composes the host without web providers so readiness preflight can be tested. */
  web?: FakeWebOptions | false
  /** `false` leaves the preset registry without the learning-answer definition. */
  withPreset?: boolean
  additionalWritableRoots?: string[]
}

export interface AgentLike {
  id: string
  session: {
    id: string
    header: Record<string, unknown>
    append(type: string, data: unknown): unknown
    snapshotEvents(): readonly { type: string; data: unknown }[]
    [key: string]: unknown
  }
  ctx: {
    on(event: string, listener: (...args: never[]) => unknown, options?: unknown): () => void
    emit(event: string, ...args: unknown[]): unknown
    tools: { restrict?: unknown }
    [key: string]: unknown
  }
  followup(...args: unknown[]): unknown
  cancel(cause?: unknown): void
  whenIdle(): Promise<unknown>
  [key: string]: unknown
}

export interface ToolDefinitionShape {
  name: string
  description?: string
  parameters?: unknown
}

export interface RealDshHost {
  fixture: ContractPaths
  ctx: Context
  adapter: ScriptedLlmAdapter
  web: FakeWebDouble | undefined
  fsService: { sandboxMode?: string }
  shellService: { sandboxMode?: string }
  tools: { getAll(scope?: unknown): readonly ToolDefinitionShape[] }
  sessions: { list(): readonly unknown[]; get(id: unknown): unknown }
  sessionQuery: {
    listSessions(): Promise<readonly { live: boolean; persisted: boolean; header?: { id?: string } }[]>
  }
  dispose(): Promise<void>
}

/**
 * Boot the real minimal DSH composition in a fresh fixture directory.
 *
 * The caller owns the returned host and the fixture; `disposeHost` disposes the
 * Cordis context and removes the fixture directory.
 */
export async function bootRealDsh(options: BootRealDshOptions): Promise<RealDshHost> {
  const { fixture } = options
  const ctx = new Context()
  ctx.baseUrl = pathToFileURL(baseDir + '/').href
  await ctx.plugin(Loader)
  ctx.loader.builtins.group = Group
  await ctx.plugin(MemorySessionDataService)
  await ctx.loader.root.update(hostEntries(fixture, options))
  await ctx.loader.await()

  const adapter = new ScriptedLlmAdapter(options.script ?? [])
  ;(ctx as unknown as { llm: { registerAdapter(providers: string[], adapter: unknown): () => void } }).llm
    .registerAdapter(['fake'], adapter)

  const web = options.web === false ? undefined : installFakeWeb(ctx, options.web ?? {})

  const get = <T>(name: string): T => {
    const service = (ctx as unknown as { get(name: string): unknown }).get(name)
    if (service === undefined) throw new Error(`missing real DSH service: ${name}`)
    return service as T
  }

  return {
    fixture,
    ctx,
    adapter,
    web,
    fsService: get<{ sandboxMode?: string }>('fs'),
    shellService: get<{ sandboxMode?: string }>('shell'),
    tools: get<{ getAll(scope?: unknown): readonly ToolDefinitionShape[] }>('tools'),
    sessions: get<{ list(): readonly unknown[]; get(id: unknown): unknown }>('sessions'),
    sessionQuery: get<RealDshHost['sessionQuery']>('sessionQuery'),
    dispose: async () => {
      web?.dispose()
      await ctx.fiber.dispose()
    },
  }
}

/** Dispose the host context and remove the fixture, tolerating a failing cleanup. */
export async function disposeHost(host: RealDshHost | undefined): Promise<void> {
  if (host === undefined) return
  try {
    await host.dispose()
  } finally {
    removeContractPaths(host.fixture)
  }
}

/**
 * Capture the real Agents created through `ctx.agents.createFromData` so tests
 * can inspect the live session and record cancellation requests.
 */
export function captureAgents(ctx: Context): {
  agents: AgentLike[]
  cancels: { agent: AgentLike; cause: unknown }[]
  restore(): void
} {
  const registry = (ctx as unknown as {
    agents: {
      createFromData: (...args: unknown[]) => Promise<{ agent: AgentLike; dispose(): Promise<void> }>
    }
  }).agents
  const original = registry.createFromData.bind(registry)
  const agents: AgentLike[] = []
  const cancels: { agent: AgentLike; cause: unknown }[] = []
  registry.createFromData = async (...args: unknown[]) => {
    const handle = await original(...args)
    const agent = handle.agent
    agents.push(agent)
    const originalCancel = agent.cancel.bind(agent)
    agent.cancel = (cause?: unknown) => {
      cancels.push({ agent, cause })
      originalCancel(cause)
    }
    return handle
  }
  return {
    agents,
    cancels,
    restore() {
      registry.createFromData = original
    },
  }
}

export { existsSync }
