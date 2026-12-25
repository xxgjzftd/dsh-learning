import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  cleanupStaleAnswerSandboxes,
  createAnswerSandboxManager,
  markActiveAnswerSandbox,
  unmarkActiveAnswerSandbox,
} from '../../src/host/generation/sandbox'
import { STALE_ANSWER_SANDBOX_AGE_MS } from '../../src/host/generation/constants'
import {
  bootRealDsh,
  createContractPaths,
  disposeHost,
  removeContractPaths,
  type ContractPaths,
  type RealDshHost,
} from './support/real-dsh'
import { answerJson, buildAnswerSession, enqueueAnswer } from './support/answer'
import { textChunks } from './support/scripted-llm'

/**
 * Answer sandbox lifecycle: 24h start-up orphan cleanup, active-directory
 * protection, runId validation and cleanup-failure diagnostics. These use the
 * real sandbox manager on real temporary directories.
 */

let host: RealDshHost | undefined
let fixture: ContractPaths | undefined
const standaloneFixtures: ContractPaths[] = []

afterEach(async () => {
  await disposeHost(host)
  host = undefined
  fixture = undefined
  for (const item of standaloneFixtures.splice(0)) {
    removeContractPaths(item)
  }
})

function makeSandboxDirectory(root: string, name: string): string {
  const directory = join(root, name)
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'marker.txt'), name, 'utf8')
  return directory
}

function setMtime(path: string, when: number): void {
  const date = new Date(when)
  utimesSync(path, date, date)
}

describe('answer sandbox cleanup', () => {
  it('removes only stale inactive sandbox directories at startup and keeps recent, boundary and active ones', async () => {
    const local = createContractPaths('startup-cleanup')
    standaloneFixtures.push(local)
    const root = local.sandboxRoot
    mkdirSync(root, { recursive: true })

    const old = makeSandboxDirectory(root, 'OLD_ORPHAN_MARK')
    const recent = makeSandboxDirectory(root, 'RECENT_MARK')
    const boundary = makeSandboxDirectory(root, 'BOUNDARY_24H_MARK')
    const active = makeSandboxDirectory(root, 'ACTIVE_MARK')
    writeFileSync(join(root, 'plain-file.txt'), 'not a directory', 'utf8')

    // Pick the clock so the boundary directory's real mtime is exactly 24h old.
    setMtime(boundary, Date.now() - STALE_ANSWER_SANDBOX_AGE_MS)
    const boundaryMtime = lstatSync(boundary).mtimeMs
    const now = boundaryMtime + STALE_ANSWER_SANDBOX_AGE_MS
    setMtime(old, now - STALE_ANSWER_SANDBOX_AGE_MS - 60_000)
    setMtime(recent, now - 60_000)
    setMtime(active, now - STALE_ANSWER_SANDBOX_AGE_MS - 60_000)

    const result = await cleanupStaleAnswerSandboxes({
      sandboxRoot: root,
      now,
      activeDirectories: new Set([active]),
    })

    expect([...result.removed].sort()).toEqual([old].sort())
    expect([...result.kept].sort()).toEqual([active, boundary, recent].sort())
    expect(result.failed).toEqual([])
    expect(existsSync(old)).toBe(false)
    expect(existsSync(recent)).toBe(true)
    expect(existsSync(boundary)).toBe(true)
    expect(existsSync(active)).toBe(true)
    expect(existsSync(join(root, 'plain-file.txt'))).toBe(true)
  })

  it('skips a stale directory that the running answer process registered as active', async () => {
    const local = createContractPaths('startup-active')
    standaloneFixtures.push(local)
    const root = local.sandboxRoot
    mkdirSync(root, { recursive: true })
    const active = makeSandboxDirectory(root, 'RUNNING_ANSWER_MARK')
    const old = makeSandboxDirectory(root, 'STALE_ORPHAN_MARK')
    const staleTime = Date.now() - STALE_ANSWER_SANDBOX_AGE_MS - 60_000
    setMtime(active, staleTime)
    setMtime(old, staleTime)

    markActiveAnswerSandbox(active)
    try {
      const result = await cleanupStaleAnswerSandboxes({ sandboxRoot: root })
      expect(result.removed).toEqual([old])
      expect(result.kept).toContain(active)
      expect(result.failed).toEqual([])
      expect(existsSync(active)).toBe(true)
      expect(existsSync(old)).toBe(false)
    } finally {
      unmarkActiveAnswerSandbox(active)
    }
  })

  it('returns an empty result when the sandbox root does not exist yet', async () => {
    const local = createContractPaths('startup-missing-root')
    standaloneFixtures.push(local)
    const result = await cleanupStaleAnswerSandboxes({ sandboxRoot: local.sandboxRoot })
    expect(result).toEqual({ removed: [], kept: [], failed: [] })
  })

  it('validates runIds and creates and removes its own run directory', async () => {
    const local = createContractPaths('sandbox-manager')
    standaloneFixtures.push(local)
    const manager = createAnswerSandboxManager({ dshHome: local.dshHome })

    await expect(manager.create('')).rejects.toThrow()
    await expect(manager.create('../escape')).rejects.toThrow()
    await expect(manager.create('nested/run')).rejects.toThrow()
    await expect(manager.create('bad\\run')).rejects.toThrow()

    const directory = await manager.create('run-ok')
    expect(directory).toBe(join(manager.root, 'run-ok'))
    expect(existsSync(directory)).toBe(true)
    await manager.remove(directory)
    expect(existsSync(directory)).toBe(false)
    // Removing an already-absent directory is force/idempotent.
    await expect(manager.remove(directory)).resolves.toBeUndefined()
    expect(readdirSync(manager.root)).toEqual([])
  })

  it('records a diagnostic without changing the successful answer when sandbox removal fails', async () => {
    fixture = createContractPaths('cleanup-failure-success')
    host = await bootRealDsh({ fixture })
    const warnings: string[] = []
    const base = createAnswerSandboxManager({ dshHome: fixture.dshHome })
    const sandbox = {
      root: base.root,
      create: (runId: string) => base.create(runId),
      remove: async (_directory: string): Promise<void> => {
        throw new Error('CLEANUP_FAIL_MARK')
      },
    }
    const session = buildAnswerSession(host, {
      sandbox,
      logger: { warn: (message: string) => warnings.push(message) },
    })
    enqueueAnswer(host, textChunks(answerJson('清理失败不影响回答结果')))

    const draft = await session.run()

    expect(draft.markdown).toBe('清理失败不影响回答结果')
    expect(warnings).toContain('学习回答实验目录清理失败。')
    expect(warnings.some((line) => line.includes('CLEANUP_FAIL_MARK'))).toBe(false)
    // Deletion failed, so the directory may remain; the answer outcome is unchanged.
    expect(existsSync(fixture.sandboxDir)).toBe(true)
    expect(host.sessions.list()).toHaveLength(0)
    expect(await host.sessionQuery.listSessions()).toHaveLength(0)
  }, 60_000)

  it('keeps a failed outcome unchanged and still records the cleanup diagnostic', async () => {
    fixture = createContractPaths('cleanup-failure-error')
    host = await bootRealDsh({ fixture })
    const warnings: string[] = []
    const base = createAnswerSandboxManager({ dshHome: fixture.dshHome })
    const sandbox = {
      root: base.root,
      create: (runId: string) => base.create(runId),
      remove: async (_directory: string): Promise<void> => {
        throw new Error('CLEANUP_FAIL_MARK')
      },
    }
    const session = buildAnswerSession(host, {
      sandbox,
      logger: { warn: (message: string) => warnings.push(message) },
    })
    enqueueAnswer(host, textChunks('不是 JSON'), textChunks('仍不是 JSON'))

    await expect(session.run()).rejects.toMatchObject({ code: 'MODEL_OUTPUT_INVALID' })

    expect(warnings).toContain('学习回答实验目录清理失败。')
    expect(existsSync(fixture.sandboxDir)).toBe(true)
    expect(host.sessions.list()).toHaveLength(0)
    expect(await host.sessionQuery.listSessions()).toHaveLength(0)
  }, 60_000)
})
