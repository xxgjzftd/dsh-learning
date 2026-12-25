import { describe, expect, it } from 'vitest'
import { answer, dataOf, makeNode, makeTree, SHANGHAI } from './support/data'
import { buildArchiveBytes } from './support/archive'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  chooseImportFile,
  clickTestId,
  openPage,
  screen,
  waitUntil,
} from './support/harness'

installConsoleGuard()

function baseData() {
  return dataOf({
    trees: [makeTree('current-tree', 'current-root')],
    nodes: [
      makeNode({
        id: 'current-root',
        treeId: 'current-tree',
        question: '当前脉络',
        answers: [answer('current-ans', 'CURRENT_ANS：当前回答。')],
      }),
    ],
  })
}

function archiveData() {
  return dataOf({
    trees: [makeTree('archive-tree', 'archive-root')],
    nodes: [
      makeNode({
        id: 'archive-root',
        treeId: 'archive-tree',
        question: '归档根问题',
        answers: [answer('archive-ans', 'ARCHIVE_ANS：归档回答。')],
      }),
    ],
  })
}

function importRequests(host: Awaited<ReturnType<typeof createSystemHost>>) {
  return host.requests.filter((item) => item.path.endsWith('/import'))
}

function importQuery(request: ReturnType<typeof importRequests>[number] | undefined) {
  return new URLSearchParams(request?.search ?? '')
}

async function openImportDialog(bytes: Uint8Array): Promise<void> {
  await clickTestId('nav-data')
  await chooseImportFile(bytes, 'restore.zip')
  await waitUntil(() => {
    expect(screen.getByTestId('import-dialog')).toBeTruthy()
  })
}

async function confirmAndExpectUnknown(): Promise<void> {
  await clickTestId('import-confirm-button')
  await waitUntil(() => {
    expect(screen.queryByTestId('import-progress')).toBeNull()
    expect(screen.getByTestId('import-dialog-error')).toBeTruthy()
  })
}

describe('补充回归：导入网络错误与无包络 5xx 的结果未知处理', () => {
  it('网络响应丢失后提示结果未知，查询确认展示最新摘要，再以同一请求标识重试不重复写入', async () => {
    const host = await createSystemHost({ initial: baseData() })
    const bytes = buildArchiveBytes(archiveData())
    const page = await openPage(host, { timeZone: SHANGHAI })
    await openImportDialog(bytes)
    host.failNextImportResponse({ kind: 'network', afterApply: true })

    await confirmAndExpectUnknown()

    const errorText = screen.getByTestId('import-dialog-error').textContent ?? ''
    expect(errorText).toContain('导入结果未知')
    expect(errorText).toContain('查询确认')
    expect(errorText).toContain('同一请求标识')
    expect(errorText).not.toContain('当前学习数据保持不变')
    expect(screen.getByTestId('import-check-button').textContent).toBe('查询确认')
    expect(importRequests(host)).toHaveLength(1)
    const firstId = importQuery(importRequests(host)[0]).get('requestId')
    expect(firstId).toBeTruthy()
    expect(importQuery(importRequests(host)[0]).get('expectedRevision')).toBe('1')
    // 响应丢失前 Host 已经应用导入，页面仍保留旧快照。
    expect(host.snapshot(SHANGHAI).revision).toBe(2)
    expect(host.snapshot(SHANGHAI).data.trees.map((tree) => tree.id)).toEqual(['archive-tree'])
    expect(page.state().snapshot?.revision).toBe(1)
    const putCallsAfterApply = host.storage.putCalls

    await clickTestId('import-check-button')
    await waitUntil(() => {
      expect(screen.getByTestId('import-verification')).toBeTruthy()
    })
    expect(screen.getByTestId('import-verification-summary').textContent).toContain('当前数据版本 2')
    expect(screen.getByTestId('import-verification-hint').textContent).toContain('已有更新')
    expect(page.state().snapshot?.revision).toBe(2)
    expect(screen.getByTestId('import-dialog')).toBeTruthy()

    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(screen.queryByTestId('import-dialog')).toBeNull()
      expect(screen.getByTestId('feedback-message')?.textContent).toBe(
        '导入成功，已恢复归档中的学习数据。',
      )
    })
    const requests = importRequests(host)
    expect(requests).toHaveLength(2)
    expect(importQuery(requests[1]).get('requestId')).toBe(firstId)
    expect(importQuery(requests[1]).get('expectedRevision')).toBe('1')
    expect(importQuery(requests[1]).get('confirm')).toBe('true')
    expect(host.snapshot(SHANGHAI).revision).toBe(2)
    expect(host.storage.putCalls).toBe(putCallsAfterApply)
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('归档根问题')

    await host.close()
  })

  it('无包络 502 后提示结果未知，查询确认可见最新摘要，取消导入后保留已生效数据', async () => {
    const host = await createSystemHost({ initial: baseData() })
    const bytes = buildArchiveBytes(archiveData())
    const page = await openPage(host, { timeZone: SHANGHAI })
    await openImportDialog(bytes)
    host.failNextImportResponse({ kind: 'gateway-5xx', afterApply: true })

    await confirmAndExpectUnknown()

    const errorText = screen.getByTestId('import-dialog-error').textContent ?? ''
    expect(errorText).toContain('导入结果未知')
    expect(errorText).toContain('查询确认')
    expect(errorText).not.toContain('当前学习数据保持不变')
    expect(host.snapshot(SHANGHAI).revision).toBe(2)
    expect(page.state().snapshot?.revision).toBe(1)

    await clickTestId('import-check-button')
    await waitUntil(() => {
      expect(screen.getByTestId('import-verification')).toBeTruthy()
    })
    expect(screen.getByTestId('import-verification-summary').textContent).toContain('当前数据版本 2')
    expect(screen.getByTestId('import-verification-hint').textContent).toContain('导入已经生效')

    await clickTestId('import-cancel-button')
    expect(screen.queryByTestId('import-dialog')).toBeNull()
    expect(screen.queryByTestId('import-error-banner')).toBeNull()
    expect(page.state().snapshot?.revision).toBe(2)
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('归档根问题')
    expect(screen.getByTestId('tree-list').textContent).not.toContain('当前脉络')
    expect(importRequests(host)).toHaveLength(1)
    expect(host.storage.putCalls).toBe(1)
    expect(host.snapshot(SHANGHAI).revision).toBe(2)

    await host.close()
  })

  it('请求未到达 Host 时查询确认判定导入未生效，并沿用同一请求标识重试成功', async () => {
    const host = await createSystemHost({ initial: baseData() })
    const bytes = buildArchiveBytes(archiveData())
    const page = await openPage(host, { timeZone: SHANGHAI })
    await openImportDialog(bytes)
    host.failNextImportResponse({ kind: 'network', afterApply: false })

    await confirmAndExpectUnknown()

    expect(host.snapshot(SHANGHAI).revision).toBe(1)
    expect(screen.getByTestId('import-dialog-error').textContent).toContain('导入结果未知')
    const firstId = importQuery(importRequests(host)[0]).get('requestId')

    await clickTestId('import-check-button')
    await waitUntil(() => {
      expect(screen.getByTestId('import-verification')).toBeTruthy()
    })
    expect(screen.getByTestId('import-verification-summary').textContent).toContain('当前数据版本 1')
    expect(screen.getByTestId('import-verification-hint').textContent).toContain('尚未生效')
    expect(screen.queryByTestId('import-check-button')).toBeNull()
    expect(screen.getByTestId('import-dialog-error').textContent).toContain('当前学习数据保持不变')
    expect(screen.getByTestId('import-dialog-error').textContent).not.toContain('导入结果未知')

    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(screen.queryByTestId('import-dialog')).toBeNull()
      expect(page.state().snapshot?.revision).toBe(2)
    })
    const requests = importRequests(host)
    expect(requests).toHaveLength(2)
    expect(importQuery(requests[1]).get('requestId')).toBe(firstId)
    expect(importQuery(requests[1]).get('expectedRevision')).toBe('1')
    expect(host.storage.putCalls).toBe(1)
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('归档根问题')

    await host.close()
  })
})
