import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  bootRealDsh,
  createContractPaths,
  disposeHost,
  type ContractPaths,
  type RealDshHost,
} from './support/real-dsh'
import { answerJson, buildAnswerSession, enqueueAnswer } from './support/answer'
import { textChunks, toolCallsChunks } from './support/scripted-llm'

/**
 * DSH workspace-write boundary measured through the real file and terminal
 * tools. The sandbox, tools, permission preset, approval policy and policy
 * resolution are all real; only the model is scripted.
 */

let host: RealDshHost | undefined
let fixture: ContractPaths | undefined
const extraTempDirs: string[] = []

async function createHost(
  label: string,
  options: { additionalWritableRoots?: string[] } = {},
): Promise<RealDshHost> {
  fixture = createContractPaths(label)
  host = await bootRealDsh({ fixture, ...options })
  return host
}

afterEach(async () => {
  await disposeHost(host)
  host = undefined
  fixture = undefined
  for (const directory of extraTempDirs.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('workspace-write boundary through real tools', () => {
  it('denies a file-tool write outside the allowed roots while reading outside file content succeeds', async () => {
    const current = await createHost('boundary-fs')
    const secretPath = join(current.fixture.outside, 'secret.md')
    const deniedPath = join(current.fixture.outside, 'denied-by-fs-tool.txt')
    writeFileSync(secretPath, 'OUTSIDE_READ_MARK\n', 'utf8')
    let secondCall: { messages: string; deniedExists: boolean } | undefined

    const session = buildAnswerSession(current)
    enqueueAnswer(
      current,
      toolCallsChunks([
        {
          id: 'call-write-outside',
          name: 'write',
          args: { file_path: deniedPath, content: 'DENIED_WRITE_MARK' },
        },
        { id: 'call-read-outside', name: 'read', args: { file_path: secretPath } },
      ]),
      (options) => {
        secondCall = {
          messages: JSON.stringify(options.messages),
          deniedExists: existsSync(deniedPath),
        }
        return textChunks(answerJson('读取成功而写入被拒绝 [来源](https://example.test/boundary)'))
      },
    )

    const draft = await session.run()

    expect(draft.markdown).toContain('读取成功而写入被拒绝')
    expect(current.adapter.requests).toHaveLength(2)
    expect(secondCall?.deniedExists).toBe(false)
    expect(secondCall?.messages).toContain('OUTSIDE_READ_MARK')
    expect(existsSync(deniedPath)).toBe(false)
    expect(existsSync(secretPath)).toBe(true)
    expect(readFileSync(secretPath, 'utf8')).toContain('OUTSIDE_READ_MARK')
  }, 60_000)

  it('allows writes to the platform temp directory and a configured extra writable root', async () => {
    fixture = createContractPaths('boundary-allowed')
    const extraRoot = join(fixture.root, 'extra-root')
    mkdirSync(extraRoot, { recursive: true })
    host = await bootRealDsh({ fixture, additionalWritableRoots: [extraRoot] })
    const tempDir = mkdtempSync(join(tmpdir(), 'dsh-learning-contract-temp-'))
    extraTempDirs.push(tempDir)
    const tempFile = join(tempDir, 'temp-allowed.txt')
    const extraFile = join(extraRoot, 'extra-allowed.txt')
    let secondCall: { tempExists: boolean; extraExists: boolean } | undefined

    const session = buildAnswerSession(host)
    enqueueAnswer(
      host,
      toolCallsChunks([
        { id: 'call-temp', name: 'write', args: { file_path: tempFile, content: 'TEMP_FILE_MARK' } },
        { id: 'call-extra', name: 'write', args: { file_path: extraFile, content: 'EXTRA_ROOT_FILE_MARK' } },
      ]),
      () => {
        secondCall = { tempExists: existsSync(tempFile), extraExists: existsSync(extraFile) }
        return textChunks(answerJson('允许根写入成功。'))
      },
    )

    const draft = await session.run()

    expect(draft.markdown).toContain('允许根写入成功')
    expect(secondCall).toEqual({ tempExists: true, extraExists: true })
    expect(existsSync(tempFile)).toBe(true)
    expect(existsSync(extraFile)).toBe(true)
    // The plugin only removes its own sandbox directory; allowed temp/extra files remain.
    expect(existsSync(host.fixture.sandboxDir)).toBe(false)
  }, 60_000)

  it('denies a terminal write outside the workspace while a terminal write inside succeeds', async () => {
    const current = await createHost('boundary-terminal')
    const deniedPath = join(current.fixture.outside, 'denied-by-terminal.txt')
    const insidePath = join(current.fixture.sandboxDir, 'terminal-inside.txt')
    let secondCall: { messages: string; insideExists: boolean; outsideExists: boolean } | undefined

    const session = buildAnswerSession(current)
    enqueueAnswer(
      current,
      toolCallsChunks([
        {
          id: 'call-terminal-inside',
          name: 'pwsh',
          args: {
            description: 'Write a file inside the answer sandbox',
            command: "Set-Content -Path 'terminal-inside.txt' -Value 'TERMINAL_INSIDE_MARK'",
          },
        },
        {
          id: 'call-terminal-outside',
          name: 'pwsh',
          args: {
            description: 'Attempt a file write outside the workspace',
            command: `Set-Content -Path '${deniedPath}' -Value 'DENIED_TERMINAL_MARK' -ErrorAction Stop`,
          },
        },
      ]),
      (options) => {
        secondCall = {
          messages: JSON.stringify(options.messages),
          insideExists: existsSync(insidePath),
          outsideExists: existsSync(deniedPath),
        }
        return textChunks(answerJson('终端根内写入成功，根外写入被拒绝。'))
      },
    )

    const draft = await session.run()

    expect(draft.markdown).toContain('终端根内写入成功')
    expect(current.adapter.requests).toHaveLength(2)
    expect(secondCall?.insideExists).toBe(true)
    expect(secondCall?.outsideExists).toBe(false)
    expect(existsSync(deniedPath)).toBe(false)
  }, 60_000)

  it('does not isolate loopback network access from the terminal', async () => {
    const server = await startLoopbackServer()
    const current = await createHost('boundary-network')
    let messages = ''
    const session = buildAnswerSession(current)
    enqueueAnswer(
      current,
      toolCallsChunks([
        {
          id: 'call-network',
          name: 'pwsh',
          args: {
            description: 'Fetch the local loopback test endpoint',
            command: `node -e "fetch('http://127.0.0.1:${server.port}/').then(r=>r.text()).then(t=>console.log(t)).catch(e=>{console.error(e);process.exit(1)})"`,
          },
        },
      ]),
      (options) => {
        messages = JSON.stringify(options.messages)
        return textChunks(answerJson('本机环回网络访问成功。'))
      },
    )
    try {
      const draft = await session.run()
      expect(draft.markdown).toContain('本机环回网络访问成功')
      expect(current.adapter.requests).toHaveLength(2)
      expect(messages).toContain('LOCAL_NETWORK_MARK')
    } finally {
      await server.close()
    }
  }, 60_000)
})

async function startLoopbackServer(): Promise<{ port: number; close(): Promise<void> }> {
  const server: Server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
    response.end('LOCAL_NETWORK_MARK')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address()
  if (address === null || typeof address === 'string') {
    server.close()
    throw new Error('loopback server did not expose a numeric port')
  }
  return {
    port: address.port,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
