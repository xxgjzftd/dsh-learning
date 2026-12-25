import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  makeBlindTest,
  makeNode,
  makeQuestion,
  makeRecord,
  makeTopic,
  makeTree,
  SHANGHAI,
} from './support/data'
import {
  buildArchiveBytes,
  packArchiveTexts,
  readArchiveEntries,
} from './support/archive'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  chooseImportFile,
  click,
  clickTestId,
  openPage,
  screen,
  selectAnswerText,
  typeInto,
  waitUntil,
} from './support/harness'

installConsoleGuard()

function baseData() {
  return dataOf({
    topics: [makeTopic('topic-base', '基础分类')],
    trees: [makeTree('tree-base', 'node-base', 'topic-base')],
    nodes: [
      makeNode({
        id: 'node-base',
        treeId: 'tree-base',
        question: '基础脉络',
        answers: [answer('ans-base', 'BASE_ANS：基础回答。')],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-base',
        sourceNodeId: 'node-base',
        sourceAnswerVersionId: 'ans-base',
        question: '基础复习题',
        dueOn: '2026-01-10',
        createdAt: '2026-01-01T04:00:00.000Z',
        lastRating: 'not_mastered',
        lastReviewedAt: '2026-01-09T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-base2',
        sourceNodeId: 'node-base',
        sourceAnswerVersionId: 'ans-base',
        question: '基础附加题二',
        dueOn: '2026-01-11',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
      makeQuestion({
        id: 'q-base3',
        sourceNodeId: 'node-base',
        sourceAnswerVersionId: 'ans-base',
        question: '基础附加题三',
        dueOn: '2026-01-12',
        createdAt: '2026-01-01T04:00:00.000Z',
      }),
    ],
    reviewRecords: [
      makeRecord({
        id: 'record-base',
        reviewQuestionId: 'q-base',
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
      makeBlindTest('bt-base', [
        { questionId: 'q-base', correct: true },
        { questionId: 'q-base2', correct: false },
        { questionId: 'q-base3', correct: true },
      ]),
    ],
  })
}

function archiveData() {
  return dataOf({
    trees: [makeTree('t-1', 'n-root')],
    nodes: [
      makeNode({
        id: 'n-root',
        treeId: 't-1',
        question: '归档根问题',
        answers: [answer('ans-root', '归档回答：ANCHOR_OK 在此。')],
      }),
      makeNode({
        id: 'n-child',
        treeId: 't-1',
        parentId: 'n-root',
        anchor: { answerVersionId: 'ans-root', origin: 'selection', quote: 'ANCHOR_OK' },
        question: '归档子问题',
        answers: [answer('ans-child', 'ARCHIVE_CHILD_ANS：子回答。')],
        createdAt: '2026-01-02T00:00:00.000Z',
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-1',
        sourceNodeId: 'n-child',
        sourceAnswerVersionId: 'ans-child',
        question: '归档复习题',
        dueOn: '2026-01-10',
      }),
    ],
  })
}

function badArchives(valid: Uint8Array, texts: ReturnType<typeof readArchiveEntries>['raw']) {
  const manifest = texts.manifest
  const learning = texts.learning
  const markdown = texts.markdown
  const encoder = new TextEncoder()
  const parseLearning = (): { data: Record<string, any> } =>
    JSON.parse(learning) as { data: Record<string, any> }
  const withLearning = (mutate: (data: Record<string, any>) => void): string => {
    const value = parseLearning()
    mutate(value.data)
    return JSON.stringify(value)
  }
  const withManifest = (mutate: (value: Record<string, any>) => void): string => {
    const value = JSON.parse(manifest) as Record<string, any>
    mutate(value)
    return JSON.stringify(value)
  }

  const manifestCountMismatch = withManifest((value) => {
    const counts = value.counts as Record<string, number>
    counts.nodes = (counts.nodes ?? 0) + 1
  })
  const learningInvalidJson = '{not-valid-json'
  const schemaInvalid = withLearning((data) => {
    ;(data.nodes as Record<string, any>[])[0]!.understanding = 'invalid_state'
  })
  const danglingReference = withLearning((data) => {
    ;(data.reviewQuestions as Record<string, any>[])[0]!.sourceNodeId = 'missing-node'
  })
  const anchorMismatch = withLearning((data) => {
    ;(data.nodes as Record<string, any>[])[1]!.anchor.quote = 'NOT_IN_ANSWER_QUOTE'
  })

  return [
    { name: '非 ZIP 文本', bytes: encoder.encode('this is not a zip archive') },
    { name: '截断的 E', bytes: valid.slice(0, Math.floor(valid.byteLength / 2)) },
    {
      name: '重复 learning.json 条目',
      bytes: packArchiveTexts({
        manifest,
        learning,
        markdown,
        extra: [{ name: 'learning.json', data: learning }],
      }),
    },
    {
      name: '绝对路径 /learning.json',
      bytes: packArchiveTexts({
        manifest,
        markdown,
        extra: [{ name: '/learning.json', data: learning }],
      }),
    },
    {
      name: '路径穿越 ../learning.json',
      bytes: packArchiveTexts({
        manifest,
        markdown,
        extra: [{ name: '../learning.json', data: learning }],
      }),
    },
    { name: '缺少 learning.json', bytes: packArchiveTexts({ manifest, markdown }) },
    {
      name: 'manifest 计数不一致',
      bytes: packArchiveTexts({ manifest: manifestCountMismatch, learning, markdown }),
    },
    {
      name: '未知顶层条目',
      bytes: packArchiveTexts({
        manifest,
        learning,
        markdown,
        extra: [{ name: 'extra.txt', data: 'extra' }],
      }),
    },
    {
      name: '格式版本为 2',
      bytes: packArchiveTexts({
        manifest: withManifest((value) => {
          value.formatVersion = 2
        }),
        learning,
        markdown,
      }),
    },
    {
      name: 'learning.json 非法 JSON',
      bytes: packArchiveTexts({ manifest, learning: learningInvalidJson, markdown }),
    },
    {
      name: 'schema 不合法但内部引用完整',
      bytes: packArchiveTexts({ manifest, learning: schemaInvalid, markdown }),
    },
    {
      name: 'schema 合法但引用不存在节点',
      bytes: packArchiveTexts({ manifest, learning: danglingReference, markdown }),
    },
    {
      name: 'schema 合法但锚点引文不匹配',
      bytes: packArchiveTexts({ manifest, learning: anchorMismatch, markdown }),
    },
  ]
}

describe('S-025 非法或损坏文件导入失败且数据不变', () => {
  it('逐类坏包失败时保持 S_BASE 与草稿，不调用模型；随后有效归档仍可恢复', async () => {
    const base = baseData()
    const archive = archiveData()
    const valid = buildArchiveBytes(archive)
    const texts = readArchiveEntries(valid).raw
    const cases = badArchives(valid, texts)
    const host = await createSystemHost({ initial: base, now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-base')
    selectAnswerText(screen.getByTestId('answer-markdown'), 'BASE_ANS')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    await typeInto(screen.getByTestId('followup-input'), 'KEEP_DRAFT')

    const baseSnapshot = structuredClone(host.snapshot(SHANGHAI).data)
    expect(host.snapshot(SHANGHAI).revision).toBe(1)

    await clickTestId('nav-data')
    for (const [index, testCase] of cases.entries()) {
      await chooseImportFile(testCase.bytes, `${index + 1}.zip`)
      await waitUntil(() => {
        expect(screen.getByTestId('import-dialog')).toBeTruthy()
      })
      await clickTestId('import-confirm-button')
      await waitUntil(() => {
        expect(screen.queryByTestId('import-dialog')).toBeNull()
        expect(screen.getByTestId('import-error-banner')).toBeTruthy()
      })
      const errorText = screen.getByTestId('import-error-message').textContent ?? ''
      expect(errorText.trim().length, `${testCase.name} 应有可读错误`).toBeGreaterThan(0)
      expect(errorText, `${testCase.name} 不应包含堆栈`).not.toContain('at LearningStore')
      expect(importRequests(host)).toHaveLength(index + 1)

      // 当前数据、分类、学习脉络、节点、复习问题、记录、盲测结果与 revision 均不变。
      expect(host.snapshot(SHANGHAI).data, `${testCase.name} 后 Host 数据应保持 S_BASE`).toEqual(
        baseSnapshot,
      )
      expect(host.snapshot(SHANGHAI).revision).toBe(1)
      expect(page.state().snapshot?.data, `${testCase.name} 后页面快照应保持 S_BASE`).toEqual(
        baseSnapshot,
      )
      expect(host.storage.state()?.data).toEqual(baseSnapshot)
      // 未保存草稿与学习脉络列表保留；返回学习脉络页与节点页确认。
      await clickTestId('nav-threads')
      expect(screen.getByTestId('tree-list').textContent).toContain('基础脉络')
      await clickTestId('tree-open-tree-base')
      expect(
        (screen.getByTestId('followup-input') as HTMLTextAreaElement).value,
        `${testCase.name} 后草稿应保留`,
      ).toBe('KEEP_DRAFT')
      await clickTestId('nav-data')
    }

    expect(cases).toHaveLength(13)
    expect(host.generation.calls).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    // 随后选择有效归档 E 并确认导入：成功恢复 E，说明失败没有破坏后续导入。
    await chooseImportFile(valid, 'valid.zip')
    await waitUntil(() => {
      expect(screen.getByTestId('import-dialog')).toBeTruthy()
    })
    expect(screen.getByTestId('import-expected-revision').textContent).toBe('1')
    await clickTestId('import-confirm-button')
    await waitUntil(() => {
      expect(screen.queryByTestId('import-dialog')).toBeNull()
      expect(page.state().snapshot?.revision).toBe(2)
    })
    expect(host.snapshot(SHANGHAI).data).toEqual(archive)
    expect(page.state().snapshot?.data).toEqual(archive)
    expect(importRequests(host)).toHaveLength(cases.length + 1)
    expect(screen.getByTestId('feedback-message').textContent).toBe(
      '导入成功，已恢复归档中的学习数据。',
    )
    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    expect(document.body.textContent ?? '').not.toContain('KEEP_DRAFT')
    await clickTestId('nav-threads')
    expect(screen.getByTestId('tree-list').textContent).toContain('归档根问题')
    expect(screen.getByTestId('tree-list').textContent).not.toContain('基础脉络')
    expect(host.generation.calls).toHaveLength(0)

    await host.close()
  })
})

function importRequests(host: Awaited<ReturnType<typeof createSystemHost>>) {
  return host.requests.filter((item) => item.path.endsWith('/import'))
}
