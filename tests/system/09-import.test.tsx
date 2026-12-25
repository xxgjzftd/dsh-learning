import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  diagramRecord,
  makeBlindTest,
  makeNode,
  makeQuestion,
  makeRecord,
  makeTopic,
  makeTree,
  SHANGHAI,
} from './support/data'
import {
  blobBytes,
  buildArchiveBytes,
  readArchiveEntries,
} from './support/archive'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  chooseImportFile,
  click,
  clickTestId,
  openPage,
  refreshPage,
  screen,
  selectAnswerText,
  typeInto,
  waitUntil,
} from './support/harness'

installConsoleGuard()

const ARCHIVE_TREE = dataOf({
  topics: [makeTopic('archive-topic', '归档分类')],
  trees: [makeTree('archive-tree', 'archive-root', 'archive-topic')],
  nodes: [
    makeNode({
      id: 'archive-root',
      treeId: 'archive-tree',
      question: '归档脉络',
      answers: [answer('archive-ans', 'ARCHIVE_ANS：归档回答。')],
    }),
  ],
})

function currentData() {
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

function importRequests(host: Awaited<ReturnType<typeof createSystemHost>>) {
  return host.requests.filter((item) => item.path.endsWith('/import'))
}

describe('S-023 导入确认锁定、取消与版本冲突后的重新确认', () => {
  it('弹窗锁定摘要与版本；取消不请求；后台刷新后仍锁定，首次确认冲突并重新确认，取消不再请求', async () => {
    const host = await createSystemHost({ initial: currentData() })
    const bytes = buildArchiveBytes(ARCHIVE_TREE)
    const page = await openPage(host)
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('当前脉络')

    await clickTestId('nav-data')
    await chooseImportFile(bytes, 'export.zip')
    await waitUntil(() => {
      expect(screen.getByTestId('import-dialog')).toBeTruthy()
    })
    const dialog = screen.getByTestId('import-dialog')
    expect(dialog.textContent).toContain('将替换当前全部学习数据')
    expect(dialog.textContent).toContain('未保存的草稿')
    expect(dialog.textContent).toContain('进行中的生成')
    expect(screen.getByTestId('import-file-name').textContent).toBe('export.zip')
    expect(screen.getByTestId('import-expected-revision').textContent).toBe('1')
    const lockedSummary = screen.getByTestId('import-summary').textContent
    expect(lockedSummary).toContain('当前数据版本 1')
    expect(importRequests(host)).toHaveLength(0)
    expect(host.snapshot(SHANGHAI).revision).toBe(1)
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('当前脉络')

    // 第 2 步：取消关闭弹窗，不发请求，数据不变。
    await clickTestId('import-cancel-button')
    expect(screen.queryByTestId('import-dialog')).toBeNull()
    expect(importRequests(host)).toHaveLength(0)
    expect(screen.getByTestId('tree-list').textContent).toContain('当前脉络')
    expect(screen.getByTestId('tree-list').textContent).not.toContain('归档脉络')

    // 第 3 步：再次打开。另一标签页创建「并发分类」并触发后台刷新。
    await clickTestId('nav-data')
    await chooseImportFile(bytes, 'export.zip')
    await waitUntil(() => {
      expect(screen.getByTestId('import-dialog')).toBeTruthy()
    })
    expect(screen.getByTestId('import-expected-revision').textContent).toBe('1')
    expect(screen.getByTestId('import-summary').textContent).toBe(lockedSummary)
    await actAndWait(async () => {
      await host.commitAsOther({ type: 'create-topic', name: '并发分类' })
    })
    expect(host.snapshot(SHANGHAI).revision).toBe(2)
    await actAndWait(async () => {
      await page.actions.load()
    })
    // 弹窗仍锁定旧版本与旧摘要。当前页其他展示已刷新含「并发分类」。
    expect(page.state().snapshot?.data.topics.map((topic) => topic.name)).toEqual(['并发分类'])
    await clickTestId('nav-threads')
    expect(screen.getByTestId('import-expected-revision').textContent).toBe('1')
    expect(screen.getByTestId('import-summary').textContent).toBe(lockedSummary)
    const lockedDialog = screen.getByTestId('import-dialog')
    expect(lockedDialog.textContent).not.toContain('并发分类')
    expect(document.body.textContent ?? '').toContain('并发分类')
    expect(importRequests(host)).toHaveLength(0)

    // 第 4 步：首次确认以 R 上传发生冲突，不应用 E、不自动重发。重新展示新摘要并等待确认。
    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(screen.getByTestId('import-expected-revision').textContent).toBe('2')
    })
    const afterConflict = screen.getByTestId('import-dialog')
    expect(afterConflict.textContent).toContain('重新确认导入学习数据')
    expect(screen.getByTestId('import-notice').textContent).toContain('学习数据已被其他操作更新')
    expect(screen.getByTestId('import-summary').textContent).not.toBe(lockedSummary)
    expect(screen.getByTestId('import-summary').textContent).toContain('当前数据版本 2')
    expect(screen.getByTestId('import-summary').textContent).toContain('1 个分类')
    expect(afterConflict.textContent).not.toContain('归档脉络')
    const requestsAfterConflict = importRequests(host)
    expect(requestsAfterConflict).toHaveLength(1)
    const firstQuery = new URLSearchParams(requestsAfterConflict[0]?.search ?? '')
    expect(firstQuery.get('expectedRevision')).toBe('1')
    expect(firstQuery.get('confirm')).toBe('true')
    // 首次确认没有应用归档：当前脉络与并发分类仍在。
    expect(host.snapshot(SHANGHAI).data.trees.map((tree) => tree.id)).toEqual(['current-tree'])
    expect(host.snapshot(SHANGHAI).data.topics.map((topic) => topic.name)).toEqual(['并发分类'])

    // 第 5 步：第二次确认中取消：当前数据不变，不新增请求，未应用 E。
    await clickTestId('import-cancel-button')
    expect(screen.queryByTestId('import-dialog')).toBeNull()
    expect(importRequests(host)).toHaveLength(1)
    expect(host.snapshot(SHANGHAI).revision).toBe(2)
    expect(host.snapshot(SHANGHAI).data.trees.map((tree) => tree.id)).toEqual(['current-tree'])
    expect(host.snapshot(SHANGHAI).data.topics.map((topic) => topic.name)).toEqual(['并发分类'])
    expect(page.state().snapshot?.data.trees.map((tree) => tree.id)).toEqual(['current-tree'])
    expect(screen.getByTestId('tree-list').textContent).toContain('当前脉络')
    expect(host.generation.calls).toHaveLength(0)

    await host.close()
  })

  it('没有后台刷新时首次确认同样发生版本冲突并重新取得确认，不自动重发导入', async () => {
    const host = await createSystemHost({ initial: currentData() })
    const bytes = buildArchiveBytes(ARCHIVE_TREE)
    await openPage(host)

    await clickTestId('nav-data')
    await chooseImportFile(bytes, 'others.zip')
    await waitUntil(() => {
      expect(screen.getByTestId('import-dialog')).toBeTruthy()
    })
    const lockedSummary = screen.getByTestId('import-summary').textContent
    await actAndWait(async () => {
      await host.commitAsOther({ type: 'create-topic', name: '并发分类' })
    })
    // 不触发聚焦刷新，页面状态仍是旧 revision，但弹窗锁定的旧基准保持。
    expect(screen.getByTestId('import-expected-revision').textContent).toBe('1')
    expect(screen.getByTestId('import-summary').textContent).toBe(lockedSummary)

    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(screen.getByTestId('import-expected-revision').textContent).toBe('2')
    })
    expect(screen.getByTestId('import-dialog').textContent).toContain('重新确认导入学习数据')
    expect(screen.getByTestId('import-summary').textContent).toContain('1 个分类')
    expect(importRequests(host)).toHaveLength(1)
    new URLSearchParams(importRequests(host)[0]?.search ?? '').forEach((value, key) => {
      if (key === 'expectedRevision') {
        expect(value).toBe('1')
      }
    })
    // 不自动重发：再等一拍后请求数仍为 1。
    await actAndWait(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 20))
    })
    expect(importRequests(host)).toHaveLength(1)
    expect(host.snapshot(SHANGHAI).data.trees.map((tree) => tree.id)).toEqual(['current-tree'])

    await clickTestId('import-cancel-button')
    expect(importRequests(host)).toHaveLength(1)
    expect(host.snapshot(SHANGHAI).data.trees.map((tree) => tree.id)).toEqual(['current-tree'])

    await host.close()
  })
})

/** S-024 前置归档数据：覆盖全部实体与四种理解状态。 */
function exportData() {
  return dataOf({
    topics: [makeTopic('topic-net', '网络')],
    trees: [makeTree('tree-1', 'node-r', 'topic-net')],
    nodes: [
      makeNode({
        id: 'node-r',
        treeId: 'tree-1',
        question: '导出根问题',
        understanding: 'answered',
        answers: [
          answer('ans-r', '导出回答：ANCHOR_OK 锚点依据。', {
            concepts: [],
            diagrams: [],
          }),
        ],
        supplements: [
          {
            id: 'supp-sum',
            sourceNodeId: 'node-c',
            sourceAnswerVersionId: 'ans-c',
            text: 'SUMMARY_TEXT',
            createdAt: '2026-01-08T00:00:00.000Z',
          },
        ],
      }),
      makeNode({
        id: 'node-c',
        treeId: 'tree-1',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'ANCHOR_OK' },
        question: '导出子问题 C',
        understanding: 'understood',
        answers: [
          answer('ans-c', 'CHILD_ANS：第 1 版回答。', {
            diagrams: [
              diagramRecord('d1', {
                kind: 'flow',
                title: 'D1_TITLE',
                description: '导出图示说明',
                sourceQuotes: ['CHILD_ANS'],
                startId: 'start',
                nodes: [
                  { id: 'start', label: '导出起点' },
                  { id: 'end', label: '导出终点' },
                ],
                edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
              }),
            ],
          }),
        ],
        retell: {
          id: 'ret-1',
          answerVersionId: 'ans-c',
          explanation: 'RETELL_TEXT',
          verdict: 'correct',
          basis: '复述依据',
          issues: [],
          insufficientEvidence: false,
          createdAt: '2026-01-08T01:00:00.000Z',
        },
        createdAt: '2026-01-02T00:00:00.000Z',
      }),
      makeNode({
        id: 'node-n',
        treeId: 'tree-1',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'ANCHOR_OK' },
        question: '导出未理解节点 N',
        understanding: 'not_understood',
        answers: [answer('ans-n', 'N_ANS：未理解节点回答。')],
        createdAt: '2026-01-03T00:00:00.000Z',
      }),
      makeNode({
        id: 'node-d',
        treeId: 'tree-1',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'ANCHOR_OK' },
        question: '导出暂缓节点 D',
        understanding: 'deferred',
        answers: [answer('ans-d', 'D_ANS：暂缓节点回答。')],
        createdAt: '2026-01-04T00:00:00.000Z',
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-1',
        sourceNodeId: 'node-c',
        sourceAnswerVersionId: 'ans-c',
        question: 'Q1 复习题',
        referenceAnswer: 'REF_Q1',
        explanation: 'EXP_Q1',
        diagramIds: ['d1'],
        dueOn: '2026-01-10',
        intervalDays: 1,
        lastRating: 'not_mastered',
        lastReviewedAt: '2026-01-09T04:00:00.000Z',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-2',
        sourceNodeId: 'node-r',
        sourceAnswerVersionId: 'ans-r',
        question: 'Q2 附加题',
        dueOn: '2026-01-11',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-3',
        sourceNodeId: 'node-n',
        sourceAnswerVersionId: 'ans-n',
        question: 'Q3 附加题',
        dueOn: '2026-01-12',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
    ],
    reviewRecords: [
      makeRecord({
        id: 'record-1',
        reviewQuestionId: 'q-1',
        rating: 'not_mastered',
        reviewedOn: '2026-01-09',
        reviewedAt: '2026-01-09T04:00:00.000Z',
        previousDueOn: '2026-01-09',
        dueOn: '2026-01-10',
        previousIntervalDays: 1,
        intervalDays: 1,
      }),
    ],
    blindTests: [
      makeBlindTest(
        'bt-export',
        [
          { questionId: 'q-1', correct: false },
          { questionId: 'q-2', correct: true },
          { questionId: 'q-3', correct: true },
        ],
        '2026-01-09T05:00:00.000Z',
      ),
    ],
  })
}

describe('S-024 确认导入恢复导出时的全部数据', () => {
  it('清除草稿与挂起生成，深拷贝恢复全部实体；刷新、重启与再次导出保持逐字段一致', async () => {
    const archiveData = exportData()
    const bytes = buildArchiveBytes(archiveData)
    const host = await createSystemHost({ initial: currentData() })
    let page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-current-tree')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('CURRENT_ANS')

    // 当前未保存的追问草稿与挂起的回答 Agent 生成。
    selectAnswerText(screen.getByTestId('answer-markdown'), 'CURRENT_ANS')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    await typeInto(screen.getByTestId('followup-input'), 'DRAFT_DISCARD')
    const genGate = host.generation.hold('answer-initial')
    await clickTestId('nav-overview')
    await typeInto(screen.getByTestId('root-question-input'), 'PENDING_Q')
    await clickTestId('root-question-submit')
    await genGate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    await clickTestId('nav-threads')
    await clickTestId('tree-open-current-tree')
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe(
      'DRAFT_DISCARD',
    )

    // 第 1 步：选择归档并确认。说明明确提到未保存草稿与进行中生成会被清除。
    await clickTestId('nav-data')
    await chooseImportFile(bytes, 'restore.zip')
    await waitUntil(() => {
      expect(screen.getByTestId('import-dialog')).toBeTruthy()
    })
    const dialogText = screen.getByTestId('import-dialog').textContent ?? ''
    expect(dialogText).toContain('未保存的草稿')
    expect(dialogText).toContain('进行中的生成')
    expect(screen.getByTestId('import-expected-revision').textContent).toBe('1')
    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(screen.queryByTestId('import-dialog')).toBeNull()
      expect(page.state().snapshot?.revision).toBe(2)
    })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    expect(screen.getByTestId('feedback-message').textContent).toBe(
      '导入成功，已恢复归档中的学习数据。',
    )
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    expect(screen.queryByTestId('followup-editor')).toBeNull()
    expect(screen.queryByTestId('followup-pending')).toBeNull()
    const bodyAfterImport = document.body.textContent ?? ''
    expect(bodyAfterImport).not.toContain('DRAFT_DISCARD')
    expect(bodyAfterImport).not.toContain('PENDING_Q')
    expect(bodyAfterImport).not.toContain('当前脉络')
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('导出根问题')
    expect(importRequests(host)).toHaveLength(1)
    expect(host.generation.calls).toHaveLength(1)
    expect(host.snapshot(SHANGHAI).data).toEqual(archiveData)
    expect(page.state().snapshot?.data).toEqual(archiveData)
    expect(page.state().snapshot?.revision).toBe(2)

    // 第 3 步：归档重新显示后可打开 T1 的节点。旧生成不产生结果。
    await actAndWait(async () => {
      genGate.complete({ markdown: 'PENDING_ANSWER_SHOULD_NOT_APPEAR', concepts: [], suggestedQuestions: [] })
    })
    expect(document.body.textContent ?? '').not.toContain('PENDING_ANSWER_SHOULD_NOT_APPEAR')

    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-current-question').textContent).toBe('导出根问题')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANCHOR_OK')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')
    expect(screen.getByTestId('supplements').textContent).toContain('SUMMARY_TEXT')
    await clickTestId('tree-node-node-c')
    expect(screen.getByTestId('node-current-question').textContent).toBe('导出子问题 C')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('ANCHOR_OK')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('CHILD_ANS')
    expect(screen.getByTestId('answer-diagrams').textContent).toContain('D1_TITLE')
    expect(screen.getByTestId('retell-record').textContent).toContain('RETELL_TEXT')

    // 四种理解状态与未解列表、复习记录、盲测结果均来自归档。
    await clickTestId('tree-node-node-n')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')
    await clickTestId('tree-node-node-d')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('暂缓')
    await clickTestId('nav-unresolved')
    expect(screen.getByTestId('unresolved-list').querySelectorAll('li')).toHaveLength(2)
    await clickTestId('nav-due')
    expect(screen.getByTestId('due-list').textContent).toContain('Q1 复习题')
    await clickTestId('review-tab-all')
    expect(screen.getByTestId('review-records-q-1').textContent).toContain('未掌握')
    expect(screen.getByTestId('review-records-q-1').textContent).toContain('复习日：2026-01-09')
    expect(screen.getByTestId('review-records-q-1').textContent).toContain('下次到期：2026-01-10')
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('2')
    expect(screen.getByTestId('blind-wrong-list').textContent).toContain('Q1 复习题')

    // 第 4 步：刷新并重启 DSH（同一持久化状态重建 Host），数据仍与归档一致。
    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId('tree-node-node-c')
    expect(screen.getByTestId('node-current-question').textContent).toBe('导出子问题 C')
    const persisted = host.storage.state()
    expect(persisted).toBeTruthy()
    const keptLastViewed = page.lastViewedStore
    await page.dispose()
    await host.close()
    const restarted = await createSystemHost({
      initial: persisted as NonNullable<typeof persisted>,
      now: '2026-01-10T04:00:00.000Z',
    })
    const restoredPage = await openPage(restarted, { lastViewedStore: keptLastViewed })
    expect(restoredPage.state().snapshot?.data).toEqual(archiveData)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-current-question').textContent).toBe('导出子问题 C')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('CHILD_ANS')
    expect(screen.getByTestId('answer-diagrams').textContent).toContain('D1_TITLE')
    expect(screen.getByTestId('retell-record').textContent).toContain('RETELL_TEXT')
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('ANCHOR_OK')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    await clickTestId('nav-due')
    await clickTestId('review-tab-all')
    expect(screen.getByTestId('review-records-q-1').textContent).toContain('未掌握')
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('2')
    expect(screen.getByTestId('blind-wrong-list').textContent).toContain('Q1 复习题')

    // 第 5 步：再次导出，新归档 learning.json 的学习数据与 E 逐字段一致。
    await clickTestId('nav-data')
    await clickTestId('export-button')
    await waitUntil(() => {
      expect(restoredPage.downloads).toHaveLength(1)
    })
    const newArchive = readArchiveEntries(
      await blobBytes(restoredPage.downloads[0]?.blob as Blob),
    )
    const original = readArchiveEntries(bytes)
    expect(original.learning.data).toEqual(archiveData)
    expect(newArchive.learning.data).toEqual(archiveData)
    expect(newArchive.learning.data).toEqual(original.learning.data)
    expect(restarted.generation.calls).toHaveLength(0)

    await restarted.close()
  })
})
