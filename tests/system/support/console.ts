import { afterEach, beforeEach, expect, vi, type MockInstance } from 'vitest'

/**
 * 捕获控制台错误与警告，避免测试期间被静默忽略。
 *
 * React `act` 警告、渲染异常与 jsdom 未实现 API 都会出现在 `console.error`。每个测试文件
 * 在模块顶层调用一次即可：测试开始时清空并安装替身，结束时断言没有非预期消息。
 */

export interface ConsoleGuard {
  /** 本次测试捕获的全部消息。 */
  readonly messages: string[]
  /** 当前用例开始后捕获的消息。便于中途断言。 */
  readonly errors: string[]
  readonly warnings: string[]
}

function formatArgs(args: readonly unknown[]): string {
  return args
    .map((arg) => {
      if (typeof arg === 'string') {
        return arg
      }
      if (arg instanceof Error) {
        return arg.stack ?? arg.message
      }
      if (typeof arg === 'object' && arg !== null) {
        try {
          return JSON.stringify(arg)
        } catch {
          return String(arg)
        }
      }
      return String(arg)
    })
    .join(' ')
}

/** 安装控制台守卫，返回当前测试捕获到的消息。 */
export function installConsoleGuard(): ConsoleGuard {
  const guard: ConsoleGuard = { messages: [], errors: [], warnings: [] }
  const record = (kind: 'error' | 'warn', args: readonly unknown[]): void => {
    const message = `[console.${kind}] ${formatArgs(args)}`
    guard.messages.push(message)
    if (kind === 'error') {
      guard.errors.push(message)
    } else {
      guard.warnings.push(message)
    }
  }
  let errorSpy: MockInstance | undefined
  let warnSpy: MockInstance | undefined
  beforeEach(() => {
    guard.messages.length = 0
    guard.errors.length = 0
    guard.warnings.length = 0
    errorSpy = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      record('error', args)
    })
    warnSpy = vi.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
      record('warn', args)
    })
  })
  afterEach(() => {
    errorSpy?.mockRestore()
    warnSpy?.mockRestore()
    expect(
      guard.messages,
      '测试期间出现非预期的控制台错误或警告（含 React act 警告）',
    ).toEqual([])
  })
  return guard
}
