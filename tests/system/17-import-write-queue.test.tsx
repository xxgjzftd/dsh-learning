import { describe, expect, it } from 'vitest'
import { answer, dataOf, makeNode, makeTree, SHANGHAI } from './support/data'
import { buildArchiveBytes } from './support/archive'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  chooseImportFile,
  clickTestId,
  openPage,
  screen,
  typeInto,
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

describe('补充回归：保存挂起、生成自动提交与导入确认的队列收敛', () => {
  it('保存挂起时生成并确认导入不会悬挂，冲突重确认成功后队列中所有写入 Promise 均结算', async () => {
    const host = await createSystemHost({ initial: baseData() })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-threads')
    await clickTestId('tree-open-current-tree')

    // 一个保持挂起的保存，随后一个排队保存。随后在保存仍为 saving 时启动生成。
    const putGate = host.storage.holdNextPut()
    await clickTestId('understanding-option-understood')
    await putGate.entered
    expect(screen.getByTestId('write-banner').dataset.status).toBe('saving')
    const queuedWrite = page.controller.commit({
      type: 'set-understanding',
      nodeId: 'current-root',
      understanding: 'deferred',
    })

    const generationGate = host.generation.hold('answer-initial')
    await clickTestId('nav-overview')
    await typeInto(screen.getByTestId('root-question-input'), 'QUEUE_ROOT_Q')
    await clickTestId('root-question-submit')
    await generationGate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')

    // 生成完成：自动提交排在挂起保存与排队保存之后，生成从运行态结束。
    await actAndWait(async () => {
      generationGate.complete({
        markdown: 'QUEUE_ROOT_ANS：排队回答。',
        concepts: [],
        suggestedQuestions: [],
      })
    })
    await waitUntil(() => {
      expect(page.state().queuedWriteCount).toBe(2)
    })
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    expect(screen.getByTestId('write-banner').dataset.status).toBe('saving')

    // 打开导入确认并确认：此时保存仍挂起，确认流程等待已开始的写入尝试收敛。
    await clickTestId('nav-data')
    await chooseImportFile(buildArchiveBytes(archiveData()), 'restore.zip')
    await waitUntil(() => {
      expect(screen.getByTestId('import-dialog')).toBeTruthy()
    })
    expect(screen.getByTestId('import-expected-revision').textContent).toBe('1')
    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(page.state().importing).toBe(true)
      expect(page.state().queuedWriteCount).toBe(2)
    })
    expect(importRequests(host)).toHaveLength(0)

    // 放行挂起保存：首个保存成功使版本变化，首次导入按锁定版本冲突并回到重新确认。
    await actAndWait(async () => {
      putGate.release()
    })
    await waitUntil(() => {
      expect(screen.getByTestId('import-expected-revision').textContent).toBe('2')
    })
    expect(screen.getByTestId('import-notice').textContent).toContain('学习数据已被其他操作更新')
    expect(page.state().snapshot?.revision).toBe(2)
    expect(host.snapshot(SHANGHAI).revision).toBe(2)
    expect(host.snapshot(SHANGHAI).data.nodes[0]?.understanding).toBe('understood')
    expect(page.state().queuedWriteCount).toBe(2)
    expect(importRequests(host)).toHaveLength(1)
    const firstImport = new URLSearchParams(importRequests(host)[0]?.search ?? '')
    expect(firstImport.get('expectedRevision')).toBe('1')

    // 重新确认按新版本成功导入。清理队列时结算所有未完成写入 Promise。
    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(screen.queryByTestId('import-dialog')).toBeNull()
      expect(page.state().snapshot?.revision).toBe(3)
    })
    const outcome = await Promise.race([
      queuedWrite,
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error('导入成功后排队的写入 Promise 仍未结算。'))
        }, 1000)
      }),
    ])
    expect(outcome).toMatchObject({ ok: false, blocked: true })
    expect(page.state().queuedWriteCount).toBe(0)
    expect(page.state().write).toBeNull()
    expect(screen.queryByTestId('write-banner')).toBeNull()
    expect(screen.getByTestId('feedback-message').textContent).toBe(
      '导入成功，已恢复归档中的学习数据。',
    )

    const requests = importRequests(host)
    expect(requests).toHaveLength(2)
    const secondImport = new URLSearchParams(requests[1]?.search ?? '')
    expect(secondImport.get('expectedRevision')).toBe('2')
    expect(secondImport.get('requestId')).not.toBe(firstImport.get('requestId'))
    expect(host.snapshot(SHANGHAI).data.trees.map((tree) => tree.id)).toEqual(['archive-tree'])
    expect(host.snapshot(SHANGHAI).revision).toBe(3)
    // 首个保存与导入各写入一次。排队保存与自动提交未落盘。
    expect(host.storage.putCalls).toBe(2)
    expect(host.snapshot(SHANGHAI).data.nodes.some((node) => node.question === 'QUEUE_ROOT_Q')).toBe(
      false,
    )
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('归档根问题')

    await host.close()
  })

  it('挂起保存确认失败时导入仍按锁定版本成功，并结算队首与排队写入 Promise', async () => {
    const host = await createSystemHost({ initial: baseData() })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-threads')
    await clickTestId('tree-open-current-tree')

    const putGate = host.storage.holdNextPut()
    host.storage.failNextPut('before-write')
    await clickTestId('understanding-option-understood')
    await putGate.entered
    const queuedWrite = page.controller.commit({
      type: 'set-understanding',
      nodeId: 'current-root',
      understanding: 'deferred',
    })

    await clickTestId('nav-data')
    await chooseImportFile(buildArchiveBytes(archiveData()), 'restore.zip')
    await waitUntil(() => {
      expect(screen.getByTestId('import-dialog')).toBeTruthy()
    })
    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(page.state().importing).toBe(true)
    })

    await actAndWait(async () => {
      putGate.release()
    })
    await waitUntil(() => {
      expect(screen.queryByTestId('import-dialog')).toBeNull()
      expect(page.state().snapshot?.revision).toBe(2)
    })
    const outcome = await Promise.race([
      queuedWrite,
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error('导入成功后队首或排队的写入 Promise 仍未结算。'))
        }, 1000)
      }),
    ])
    expect(outcome).toMatchObject({ ok: false, blocked: true })
    expect(page.state().write).toBeNull()
    expect(page.state().queuedWriteCount).toBe(0)
    expect(screen.queryByTestId('write-banner')).toBeNull()
    expect(screen.getByTestId('feedback-message').textContent).toBe(
      '导入成功，已恢复归档中的学习数据。',
    )

    const requests = importRequests(host)
    expect(requests).toHaveLength(1)
    expect(new URLSearchParams(requests[0]?.search ?? '').get('expectedRevision')).toBe('1')
    expect(host.snapshot(SHANGHAI).data.trees.map((tree) => tree.id)).toEqual(['archive-tree'])
    expect(host.snapshot(SHANGHAI).revision).toBe(2)
    expect(
      host.snapshot(SHANGHAI).data.nodes.some((node) => node.question === '当前脉络'),
    ).toBe(false)

    await host.close()
  })
})
