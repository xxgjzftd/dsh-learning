import { describe, expect, it } from 'vitest'
import { LearningDomainError } from '../../src/shared'
import { createMemoryLastViewedStore } from '../../src/client/storage'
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
} from './support/data'
import { blobBytes, readArchiveEntries } from './support/archive'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  click,
  clickTestId,
  openPage,
  screen,
  selectAnswerText,
  typeInto,
  waitUntil,
} from './support/harness'

installConsoleGuard()

const ROOT = 'node-r'
const CHILD = 'node-c'
const ANSWER = 'ans-r'

/** S-022 前置数据：覆盖分类、学习脉络、回答、锚点、摘要、复述、图示、复习问题与记录、盲测。 */
function exportFixture() {
  return dataOf({
    topics: [makeTopic('topic-mark', 'TOPIC_MARK')],
    trees: [makeTree('tree-1', ROOT, 'topic-mark')],
    nodes: [
      makeNode({
        id: ROOT,
        question: 'TREE_ROOT_MARK NODE_QUESTION_MARK',
        understanding: 'answered',
        answers: [
          answer(ANSWER, 'ANSWER_MARK：正文。参考文献 [PAPER_LINK_MARK](https://example.test/paper)。\n\nANCHOR_MARK 用于锚点。', {
            concepts: [],
            diagrams: [
              diagramRecord('diagram-mark', {
                kind: 'flow',
                title: 'DIAGRAM_MARK',
                description: '导出用图示说明',
                sourceQuotes: ['ANSWER_MARK'],
                startId: 'start',
                nodes: [
                  { id: 'start', label: '起点甲' },
                  { id: 'end', label: '终点乙' },
                ],
                edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
              }),
            ],
          }),
        ],
        supplements: [
          {
            id: 'supp-1',
            sourceNodeId: CHILD,
            sourceAnswerVersionId: 'ans-c',
            text: 'SUPPLEMENT_MARK',
            createdAt: '2026-01-09T00:00:00.000Z',
          },
        ],
        retell: {
          id: 'retell-1',
          answerVersionId: ANSWER,
          explanation: 'RETELL_MARK',
          verdict: 'correct',
          basis: '复述依据',
          issues: [],
          insufficientEvidence: false,
          createdAt: '2026-01-09T01:00:00.000Z',
        },
      }),
      makeNode({
        id: CHILD,
        parentId: ROOT,
        anchor: { answerVersionId: ANSWER, origin: 'selection', quote: 'ANCHOR_MARK' },
        question: 'CHILD_QUESTION',
        answers: [answer('ans-c', 'CHILD_ANSWER：子节点回答。')],
        createdAt: '2026-01-02T00:00:00.000Z',
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-review',
        sourceNodeId: ROOT,
        sourceAnswerVersionId: ANSWER,
        question: 'REVIEW_Q_MARK',
        referenceAnswer: 'REF_REVIEW',
        explanation: 'EXP_REVIEW',
        diagramIds: ['diagram-mark'],
        intervalDays: 3,
        dueOn: '2026-02-06',
        lastRating: 'partially_mastered',
        lastReviewedAt: '2026-02-03T04:00:00.000Z',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-blind',
        sourceNodeId: ROOT,
        sourceAnswerVersionId: ANSWER,
        question: 'BLIND_WRONG_MARK',
        dueOn: '2026-01-05',
        intervalDays: 1,
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-filler',
        sourceNodeId: CHILD,
        sourceAnswerVersionId: 'ans-c',
        question: 'FILLER_Q',
        dueOn: '2026-01-20',
        intervalDays: 1,
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
    ],
    reviewRecords: [
      makeRecord({
        id: 'record-1',
        reviewQuestionId: 'q-review',
        rating: 'partially_mastered',
        reviewedOn: '2026-02-03',
        reviewedAt: '2026-02-03T04:00:00.000Z',
        previousDueOn: '2026-02-03',
        dueOn: '2026-02-06',
        previousIntervalDays: 1,
        intervalDays: 3,
      }),
    ],
    blindTests: [
      makeBlindTest(
        'bt-1',
        [
          { questionId: 'q-review', correct: true },
          { questionId: 'q-blind', correct: false },
          { questionId: 'q-filler', correct: true },
        ],
        '2026-01-09T05:00:00.000Z',
      ),
    ],
  })
}

describe('S-022 导出全部学习数据的压缩包', () => {
  it('等待挂起写入完成后下载 ZIP，包含最终学习数据并排除草稿、进行中生成与视图/回执数据', async () => {
    const initialState = {
      revision: 1,
      data: exportFixture(),
      recentRequests: [
        { requestId: 'RECEIPT_MARK', requestHash: '0'.repeat(64), result: {}, revision: 1 },
      ],
    }
    const lastViewedStore = createMemoryLastViewedStore({ 'tree-1': 'LAST_VIEWED_MARK' })
    const host = await createSystemHost({
      initial: initialState,
      now: '2026-01-10T04:00:00.000Z',
    })
    const page = await openPage(host, { lastViewedStore })
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')

    // 未保存的追问草稿。
    selectAnswerText(screen.getByTestId('answer-markdown'), 'ANSWER_MARK')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    await typeInto(screen.getByTestId('followup-input'), 'DRAFT_EXPORT_MARK')
    await clickTestId('followup-close')
    expect(screen.getByTestId('followup-pending').textContent).toContain('有一份未提交的追问草稿')

    // 一个保持挂起的「暂缓」提交，随后一个保持挂起的回答 Agent 生成。
    const requestsBeforeDeferred = host.requests.length
    const putGate = host.storage.holdNextPut()
    await clickTestId('understanding-option-deferred')
    expect(screen.getByTestId('write-banner').dataset.status).toBe('saving')
    expect(host.snapshot('Asia/Shanghai').data.nodes[0]?.understanding).toBe('answered')

    const genGate = host.generation.hold('answer-initial')
    await clickTestId('nav-overview')
    await typeInto(screen.getByTestId('root-question-input'), 'PENDING_ROOT_Q_MARK')
    await clickTestId('root-question-submit')
    await genGate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    expect(screen.getByTestId('generation-banner').dataset.task).toBe('answer-initial')
    expect(page.downloads).toHaveLength(0)

    // 第 1 步：写仍挂起、生成仍挂起时点击导出。
    page.lastViewedStore.set('tree-1', 'LAST_VIEWED_MARK')
    await clickTestId('nav-data')
    await clickTestId('export-button')
    expect(page.downloads).toHaveLength(0)
    expect(screen.getByTestId('export-button').textContent).toBe('正在导出…')
    expect(screen.getByTestId('write-banner').dataset.status).toBe('saving')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')

    // 放行写入：保存先完成，随后才产生下载。
    await actAndWait(async () => {
      putGate.release()
    })
    await waitUntil(() => {
      expect(page.downloads).toHaveLength(1)
    })
    expect(screen.queryByTestId('write-banner')).toBeNull()
    expect(screen.getByTestId('export-button').textContent).toBe('导出学习数据')
    expect(host.snapshot('Asia/Shanghai').data.nodes[0]?.understanding).toBe('deferred')
    const exportRequests = host.requests
      .slice(requestsBeforeDeferred)
      .map((item) => item.path)
    expect(exportRequests.filter((path) => path.endsWith('/commit'))).toHaveLength(1)
    expect(exportRequests.filter((path) => path.endsWith('/export'))).toHaveLength(1)
    expect(exportRequests.findIndex((path) => path.endsWith('/commit'))).toBeLessThan(
      exportRequests.findIndex((path) => path.endsWith('/export')),
    )
    // 导出只读：不改变 revision，不调用模型。
    expect(host.snapshot('Asia/Shanghai').revision).toBe(2)
    expect(host.generation.calls).toHaveLength(1)

    const download = page.downloads[0]
    expect(download?.fileName).toBe('dsh-learning-2026-01-10.zip')
    const bytes = await blobBytes(download?.blob as Blob)
    const archive = readArchiveEntries(bytes)
    expect(archive.names).toEqual(['learning.json', 'learning.md', 'manifest.json'])
    expect(archive.manifest.formatVersion).toBe(1)
    expect(archive.manifest.entryCount).toBe(3)
    expect(archive.manifest.counts).toEqual(archive.counts)
    expect(archive.learning.formatVersion).toBe(1)
    expect(archive.learning.data).toEqual(host.snapshot('Asia/Shanghai').data)

    // 第 3 步：JSON 与 Markdown 含全部固定标记。
    const jsonText = archive.raw.learning
    const mdText = archive.markdown
    const markers = [
      'TOPIC_MARK',
      'TREE_ROOT_MARK',
      'NODE_QUESTION_MARK',
      'ANSWER_MARK',
      'ANCHOR_MARK',
      'SUPPLEMENT_MARK',
      'RETELL_MARK',
      'DIAGRAM_MARK',
      'REVIEW_Q_MARK',
      'BLIND_WRONG_MARK',
    ]
    for (const marker of markers) {
      expect(jsonText).toContain(marker)
      expect(mdText).toContain(marker)
    }
    // 摘要与 learning.md 使用新 IA 术语：分类、学习脉络与「条」量词。
    expect(mdText).toContain('## 分类与学习脉络')
    expect(mdText).toContain('### 分类：TOPIC_MARK')
    expect(mdText).toContain('- 分类 ID：`topic-mark`')
    expect(mdText).toContain('#### 学习脉络：TREE_ROOT_MARK NODE_QUESTION_MARK')
    expect(mdText).toContain('- 学习脉络 ID：`tree-1`')
    expect(mdText).toContain('- 所属学习脉络 ID：`tree-1`')
    expect(mdText).toContain('- 分类：TOPIC_MARK')
    expect(mdText).toContain(
      '- 数据计数：1 个分类、1 条学习脉络、2 个节点、2 个回答版本、1 个图示、1 条摘要、1 条复述记录、3 道复习问题、1 条复习记录、1 次盲测',
    )
    for (const legacy of ['追问树', '未归类', '主题：', '主题与', '个主题', '棵']) {
      expect(mdText).not.toContain(legacy)
    }
    // 数据协议字段名保持稳定。
    expect(jsonText).toContain('"topics":')
    expect(jsonText).toContain('"trees":')
    expect(jsonText).toContain('"topicId":"topic-mark"')
    // 根问题同时包含学习脉络根问题标记与节点问题标记。确认学习脉络结构与理解状态存在。
    expect(jsonText).toContain('tree-1')
    expect(jsonText).toContain('"understanding":"deferred"')
    expect(mdText).toContain('暂缓')
    expect(jsonText).toContain('"rating":"partially_mastered"')
    expect(mdText).toContain('部分掌握')
    expect(jsonText).toContain('2026-02-03')
    expect(mdText).toContain('2026-02-03')
    expect(jsonText).toContain('PAPER_LINK_MARK')
    expect(jsonText).toContain('https://example.test/paper')
    expect(mdText).toContain('PAPER_LINK_MARK')
    expect(mdText).toContain('https://example.test/paper')

    // 第 4 步：排除草稿、进行中生成、最后查看节点、回执与本地视图状态。
    for (const marker of [
      'DRAFT_EXPORT_MARK',
      'IN_PROGRESS_MARK',
      'PENDING_ROOT_Q_MARK',
      'LAST_VIEWED_MARK',
      'RECEIPT_MARK',
    ]) {
      expect(jsonText).not.toContain(marker)
      expect(mdText).not.toContain(marker)
    }
    const wrapped = JSON.parse(jsonText) as { data: Record<string, unknown> }
    expect('lastViewedNodeId' in wrapped.data).toBe(false)
    expect('recentRequests' in wrapped.data).toBe(false)
    expect(jsonText).not.toContain('lastViewedNodeId')
    expect(jsonText).not.toContain('recentRequests')
    // 临时会话、工具日志与实验文件只存在于 Host 运行期，系统 fake 不建模。由 S-037/039 的 Host 测试覆盖。

    // 导出后草稿、生成状态与数据仍保持。
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('followup-pending')).toBeTruthy()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    expect(host.snapshot('Asia/Shanghai').data.trees).toHaveLength(1)
    const dataAfterFirstExport = structuredClone(host.snapshot('Asia/Shanghai').data)

    // 第 5 步：fake archive 返回超预算：可读失败、无下载、数据/草稿/生成状态不变。
    host.archive.failNextBuild = new LearningDomainError(
      'EXPORT_TOO_LARGE',
      '学习数据超过导出大小限制，无法生成归档。',
    )
    await clickTestId('nav-data')
    await clickTestId('export-button')
    expect(screen.getByTestId('feedback-banner').dataset.kind).toBe('error')
    expect(screen.getByTestId('feedback-message').textContent).toContain('导出')
    expect(page.downloads).toHaveLength(1)
    expect(host.snapshot('Asia/Shanghai').data).toEqual(dataAfterFirstExport)
    expect(host.snapshot('Asia/Shanghai').revision).toBe(2)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('followup-pending')).toBeTruthy()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')

    // 第 6 步：恢复普通导出条件后再次导出，内容仍符合第 2 至 4 步。
    await clickTestId('nav-data')
    await clickTestId('export-button')
    await waitUntil(() => {
      expect(page.downloads).toHaveLength(2)
    })
    const again = readArchiveEntries(await blobBytes(page.downloads[1]?.blob as Blob))
    expect(again.learning.data).toEqual(dataAfterFirstExport)
    expect(again.learning.data).toEqual(archive.learning.data)
    expect(again.raw.markdown).toBe(archive.raw.markdown)
    expect(again.raw.learning).not.toContain('DRAFT_EXPORT_MARK')
    expect(again.raw.learning).not.toContain('IN_PROGRESS_MARK')
    expect(again.raw.learning).not.toContain('PENDING_ROOT_Q_MARK')
    expect(again.raw.learning).not.toContain('LAST_VIEWED_MARK')
    expect(again.raw.learning).not.toContain('RECEIPT_MARK')

    // 清理挂起生成：取消后不产生节点或草稿。
    const banner = screen.getByTestId('generation-banner')
    await click(
      Array.from(banner.querySelectorAll('button')).find((button) => button.textContent === '取消'),
      '取消生成',
    )
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    await actAndWait(async () => {
      genGate.complete({ markdown: 'IN_PROGRESS_MARK', concepts: [], suggestedQuestions: [] })
    })
    expect(host.snapshot('Asia/Shanghai').data).toEqual(dataAfterFirstExport)
    expect(document.body.textContent ?? '').not.toContain('IN_PROGRESS_MARK')

    await host.close()
  })
})
