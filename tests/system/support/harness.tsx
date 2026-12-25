import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import type { ReactElement } from 'react'
import { afterEach } from 'vitest'
import { LearningApi } from '../../../src/client/api'
import {
  LearningController,
  type ArchiveDownloader,
} from '../../../src/client/controller'
import type {
  LearningActions,
  LearningClientState,
  LearningStateHook,
} from '../../../src/client/contracts'
import {
  createMemoryLastViewedStore,
  type LastViewedNodeStore,
} from '../../../src/client/storage'
import { LearningPage } from '../../../src/client/views'
import type { SystemHost } from './fake-host'

export { fireEvent, screen, waitFor, within }

/** 测试捕获到的一次浏览器下载。 */
export interface DownloadRecord {
  blob: Blob
  fileName: string
}

/** 页面会话选项。 */
export interface PageOptions {
  /** 浏览器 IANA 时区，默认 `Asia/Shanghai`。 */
  timeZone?: string
  /** 服务端时区请求的测试替身。默认取 `timeZone`。 */
  zone?: string
  /** 最后查看节点存储。刷新测试传入同一对象以保留本地视图状态。 */
  lastViewedStore?: LastViewedNodeStore | null
  /** 捕获下载的数组。刷新测试传入同一数组。 */
  downloads?: DownloadRecord[]
  /** 请求标识前缀，默认 `req`。 */
  prefix?: string
  /** 渲染前是否等待首次查询完成，默认 true。 */
  load?: boolean
}

/** 一个已渲染的学习页面及其控制器。 */
export interface PageSession {
  host: SystemHost
  controller: LearningController
  actions: LearningActions
  container: HTMLElement
  lastViewedStore: LastViewedNodeStore
  downloads: DownloadRecord[]
  timeZone: string
  prefix: string
  state(): LearningClientState
  dispose(): Promise<void>
}

const activeSessions = new Set<PageSession>()

afterEach(async () => {
  for (const session of Array.from(activeSessions)) {
    await session.dispose()
  }
  activeSessions.clear()
  cleanup()
})

/** 创建控制器、加载快照并渲染学习页面。 */
export async function openPage(
  host: SystemHost,
  options: PageOptions = {},
): Promise<PageSession> {
  const timeZone = options.timeZone ?? 'Asia/Shanghai'
  const zone = options.zone ?? timeZone
  const downloads = options.downloads ?? []
  const lastViewedStore = options.lastViewedStore ?? createMemoryLastViewedStore()
  const prefix = options.prefix ?? 'req'
  const controller = new LearningController({
    api: new LearningApi({
      fetch: (input, init) => host.fetch(input, init),
      timeZone: () => zone,
    }),
    now: () => new Date(host.now()),
    requestId: () => host.nextRequestId(prefix),
    lastViewedStore,
    downloadArchive: ((blob, fileName) => {
      downloads.push({ blob, fileName })
    }) satisfies ArchiveDownloader,
    autoLoad: false,
    refreshOnWindowFocus: false,
    refreshAtDayBoundary: false,
    window: null,
    document: null,
  })

  const subscribe = (listener: () => void): (() => void) => controller.subscribe(listener)
  const getSnapshot = (): LearningClientState => controller.getSnapshot()
  const useLearning: LearningStateHook = (selector) => {
    const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
    return selector(state)
  }

  if (options.load !== false) {
    await controller.actions.load()
  }

  function Page(): ReactElement {
    return <LearningPage useLearning={useLearning} actions={controller.actions} />
  }

  const rendered = render(<Page />)
  const session: PageSession = {
    host,
    controller,
    actions: controller.actions,
    container: rendered.container,
    lastViewedStore,
    downloads,
    timeZone,
    prefix,
    state: () => controller.getState(),
    async dispose() {
      activeSessions.delete(session)
      rendered.unmount()
      controller.dispose()
    },
  }
  activeSessions.add(session)
  return session
}

/** 关闭当前页面并从同一 Host 与本地视图存储重新打开，模拟浏览器刷新。 */
export async function refreshPage(session: PageSession): Promise<PageSession> {
  const { host, downloads, lastViewedStore, timeZone, prefix } = session
  await session.dispose()
  return openPage(host, {
    timeZone,
    lastViewedStore,
    downloads,
    prefix,
  })
}

/** 卸载页面但不新建，用于切换普通面板再返回的模拟。 */
export async function closePage(session: PageSession): Promise<void> {
  await session.dispose()
}

/** 让已排队的微任务与宏任务完成，用于在 `act` 内等待异步动作落定。 */
export async function flush(times = 2): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0)
    })
    await Promise.resolve()
  }
}

/** 点击并等待异步动作落定。触发状态更新全部位于 `act` 内。 */
export async function click(
  element: Element | null | undefined,
  description = '目标元素',
): Promise<void> {
  if (element === null || element === undefined) {
    throw new Error(`找不到可点击的${description}。`)
  }
  await act(async () => {
    fireEvent.click(element)
    await flush()
  })
}

/** 按可访问名称点击按钮。 */
export async function clickButton(
  name: string | RegExp,
  container: HTMLElement | null = null,
): Promise<void> {
  const root = container ?? screen.getByTestId('learning-page')
  const button = within(root).getByRole('button', { name })
  await click(button, `按钮「${String(name)}」`)
}

/** 按 data-testid 点击。 */
export async function clickTestId(testId: string): Promise<void> {
  await click(screen.getByTestId(testId), `元素 ${testId}`)
}

/** 输入文本（触发 React 受控输入变更）。 */
export async function typeInto(
  element: HTMLElement | null | undefined,
  value: string,
): Promise<void> {
  if (element === null || element === undefined) {
    throw new Error('找不到输入框。')
  }
  await act(async () => {
    fireEvent.change(element, { target: { value } })
  })
}

/** 输入受控 textarea 的值。 */
export async function typeTextarea(
  testId: string,
  value: string,
  container: HTMLElement | null = null,
): Promise<void> {
  const root = container ?? screen.getByTestId('learning-page')
  const input = within(root).getByTestId(testId)
  await typeInto(input, value)
}

/** 选择下拉框的值。 */
export async function chooseOption(
  select: HTMLSelectElement | HTMLElement | null | undefined,
  value: string,
): Promise<void> {
  if (select === null || select === undefined) {
    throw new Error('找不到下拉框。')
  }
  await act(async () => {
    fireEvent.change(select, { target: { value } })
    await flush()
  })
}

/** 通过文件输入选择 ZIP 字节并等待确认弹窗出现。 */
export async function chooseImportFile(
  bytes: Uint8Array,
  name = 'archive.zip',
): Promise<void> {
  const input = screen.getByTestId('import-input') as HTMLInputElement
  const file = new File([Uint8Array.from(bytes)], name, { type: 'application/zip' })
  Object.defineProperty(input, 'files', {
    value: [file],
    configurable: true,
  })
  await act(async () => {
    fireEvent.change(input)
    await flush()
  })
}

/** 点击复选框或单选框。 */
export async function chooseInput(element: HTMLElement | null | undefined): Promise<void> {
  if (element === null || element === undefined) {
    throw new Error('找不到选项控件。')
  }
  await act(async () => {
    fireEvent.click(element)
  })
}

/** 提交表单：点击其中的提交按钮。 */
export async function submitForm(container: HTMLElement): Promise<void> {
  const button = container.querySelector<HTMLElement>('button[type="submit"]')
  await click(button, '表单提交按钮')
}

/** 等待条件成立（断言抛错时重试）。 */
export async function waitUntil(assertion: () => void, timeout = 3000): Promise<void> {
  await waitFor(assertion, { timeout, interval: 5 })
}

/** 在 `act` 内执行异步操作并等待其完成。 */
export async function actAndWait<T>(work: () => T | Promise<T>): Promise<T> {
  let result!: T
  await act(async () => {
    result = await work()
    await flush()
  })
  return result
}

/** 在回答文本中选中指定原文。跨多个文本节点时拼接选择。 */
export function selectAnswerText(container: HTMLElement, quote: string): void {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  let fullText = ''
  for (let current = walker.nextNode(); current !== null; current = walker.nextNode()) {
    const textNode = current as Text
    nodes.push(textNode)
    fullText += textNode.data
  }
  const start = fullText.indexOf(quote)
  if (start < 0) {
    throw new Error(`回答文本中找不到要选中的内容：${quote}`)
  }
  const end = start + quote.length
  let cursor = 0
  let startNode: Text | undefined
  let startOffset = 0
  let endNode: Text | undefined
  let endOffset = 0
  for (const textNode of nodes) {
    const nodeStart = cursor
    const nodeEnd = cursor + textNode.data.length
    if (startNode === undefined && start >= nodeStart && start <= nodeEnd) {
      startNode = textNode
      startOffset = start - nodeStart
    }
    if (end >= nodeStart && end <= nodeEnd) {
      endNode = textNode
      endOffset = end - nodeStart
      break
    }
    cursor = nodeEnd
  }
  if (startNode === undefined || endNode === undefined) {
    throw new Error(`无法在回答中定位选择范围：${quote}`)
  }
  const range = document.createRange()
  range.setStart(startNode, startOffset)
  range.setEnd(endNode, endOffset)
  const selection = window.getSelection()
  if (selection === null) {
    throw new Error('当前环境不支持选择文本。')
  }
  selection.removeAllRanges()
  selection.addRange(range)
}

/** 清空当前文本选择。 */
export function clearSelection(): void {
  window.getSelection()?.removeAllRanges()
}

/** 读取当前页面显示的回答正文。 */
export function answerText(): string {
  return screen.getByTestId('answer-markdown').textContent ?? ''
}

/** 断言页面与可访问性树文本均不包含指定标记。 */
export function expectTextAbsent(marker: string): void {
  expectNoText(marker)
}

function expectNoText(marker: string): void {
  const body = document.body.textContent ?? ''
  if (body.includes(marker)) {
    throw new Error(`页面文本不应包含：${marker}`)
  }
}
