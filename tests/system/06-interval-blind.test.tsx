import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  diagramRecord,
  makeBlindTest,
  makeNode,
  makeQuestion,
  makeRecord,
  makeTree,
  SHANGHAI,
  TODAY,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  click,
  clickTestId,
  openPage,
  refreshPage,
  screen,
  typeInto,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

function blindTree(i: number, dueOn: string, createdAt = '2026-01-08T04:00:00.000Z') {
  const treeId = `tree-${i}`
  const nodeId = `src-${i}`
  const answerId = `ans-${i}`
  return {
    tree: makeTree(treeId, nodeId),
    node: makeNode({
      id: nodeId,
      treeId,
      question: `SRC_X${i} 来源问题`,
      answers: [
        answer(answerId, `ANSWER_X${i}：回答正文，概念 HINT_X${i}_CONCEPT。`, {
          concepts: [`HINT_X${i}_CONCEPT`],
          suggestedQuestions: [`HINT_X${i}_SUGGESTED`],
          diagrams: [
            diagramRecord(`diag-x${i}`, {
              kind: 'flow',
              title: `DIAG_X${i}`,
              description: '图示说明',
              sourceQuotes: [`ANSWER_X${i}`],
              startId: 'start',
              nodes: [
                { id: 'start', label: '起点' },
                { id: 'end', label: '终点' },
              ],
              edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
            }),
          ],
        }),
      ],
    }),
    question: makeQuestion({
      id: `q-x${i}`,
      sourceNodeId: nodeId,
      sourceAnswerVersionId: answerId,
      question: `X${i} 题面：盲测问题`,
      referenceAnswer: `REF_X${i}`,
      explanation: `EXP_X${i}`,
      diagramIds: [`diag-x${i}`],
      dueOn,
      createdAt,
    }),
  }
}

function blindData(blindTests: ReturnType<typeof makeBlindTest>[] = []) {
  const parts = [1, 2, 3, 4, 5, 6].map((i) =>
    blindTree(i, i === 1 ? TODAY : `2026-01-${String(11 + i).padStart(2, '0')}`),
  )
  return dataOf({
    trees: parts.map((part) => part.tree),
    nodes: parts.map((part) => part.node),
    reviewQuestions: parts.map((part) => part.question),
    blindTests,
  })
}

const BLIND_HIDDEN_MARKERS = (index: number): string[] => [
  `REF_X${index}`,
  `EXP_X${index}`,
  `DIAG_X${index}`,
  `SRC_X${index}`,
  `HINT_X${index}_CONCEPT`,
  `HINT_X${index}_SUGGESTED`,
]

function expectBlindMarkersAbsent(indexes: readonly number[]): void {
  const body = document.body.textContent ?? ''
  for (const index of indexes) {
    for (const marker of BLIND_HIDDEN_MARKERS(index)) {
      expect(body, `盲测视图不应显示 ${marker}`).not.toContain(marker)
    }
  }
}

describe('S-018 已掌握间隔倍增与 180 天上限', () => {
  function chain(questionId: string) {
    const steps: Array<[string, string, number, number]> = [
      ['2026-01-10', '2026-01-17', 1, 7],
      ['2026-01-17', '2026-01-31', 7, 14],
      ['2026-01-31', '2026-02-28', 14, 28],
      ['2026-02-28', '2026-04-25', 28, 56],
      ['2026-04-25', '2026-08-15', 56, 112],
    ]
    return steps.map(([reviewedOn, dueOn, previousIntervalDays, intervalDays], index) =>
      makeRecord({
        id: `record-${questionId}-${index + 1}`,
        reviewQuestionId: questionId,
        rating: 'mastered',
        reviewedOn,
        reviewedAt: `${reviewedOn}T04:00:00.000Z`,
        previousDueOn: reviewedOn,
        dueOn,
        previousIntervalDays,
        intervalDays,
      }),
    )
  }

  function intervalData() {
    return dataOf({
      trees: [makeTree('tree-1', 'node-src')],
      nodes: [
        makeNode({
          id: 'node-src',
          question: '间隔复习计划',
          answers: [answer('ans-src', 'ANSWER_SRC：间隔复习的回答。')],
        }),
      ],
      reviewQuestions: [
        makeQuestion({
          id: 'q-e',
          sourceNodeId: 'node-src',
          sourceAnswerVersionId: 'ans-src',
          question: 'E 题面：间隔复习',
          referenceAnswer: 'REF_E',
          explanation: 'EXP_E',
          dueOn: '2026-01-10',
          createdAt: '2026-01-08T04:00:00.000Z',
        }),
        makeQuestion({
          id: 'q-f',
          sourceNodeId: 'node-src',
          sourceAnswerVersionId: 'ans-src',
          question: 'F 题面：间隔复习',
          referenceAnswer: 'REF_F',
          explanation: 'EXP_F',
          dueOn: '2026-08-15',
          intervalDays: 112,
          lastRating: 'mastered',
          lastReviewedAt: '2026-04-25T04:00:00.000Z',
          createdAt: '2026-01-09T04:00:00.000Z',
        }),
        makeQuestion({
          id: 'q-g',
          sourceNodeId: 'node-src',
          sourceAnswerVersionId: 'ans-src',
          question: 'G 题面：间隔复习',
          referenceAnswer: 'REF_G',
          explanation: 'EXP_G',
          dueOn: '2026-08-15',
          intervalDays: 112,
          lastRating: 'mastered',
          lastReviewedAt: '2026-04-25T04:00:00.000Z',
          createdAt: '2026-01-09T04:00:00.000Z',
        }),
      ],
      reviewRecords: [...chain('q-f'), ...chain('q-g')],
    })
  }

  async function rateDue(
    questionId: string,
    rating: 'not_mastered' | 'partially_mastered' | 'mastered',
  ): Promise<void> {
    await clickTestId(`due-open-${questionId}`)
    await clickTestId('review-cannot-recall')
    await clickTestId('review-submit-answer')
    await clickTestId(`review-rating-${rating}`)
    await clickTestId('review-submit-rating')
  }

  function questionOf(questionId: string) {
    return host.snapshot(SHANGHAI).data.reviewQuestions.find((item) => item.id === questionId)
  }

  let host: Awaited<ReturnType<typeof createSystemHost>>

  it('连续复习到 112 天后封顶 180 天，高间隔下未掌握重置 1 天、部分掌握 3 天', async () => {
    host = await createSystemHost({
      initial: intervalData(),
      now: '2026-01-10T04:00:00.000Z',
    })
    let page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-due')

    // 五个到期日依次评分「已掌握」：7、14、28、56、112 天。
    const schedule: Array<[string, string]> = [
      ['2026-01-10T04:00:00.000Z', '2026-01-17'],
      ['2026-01-17T04:00:00.000Z', '2026-01-31'],
      ['2026-01-31T04:00:00.000Z', '2026-02-28'],
      ['2026-02-28T04:00:00.000Z', '2026-04-25'],
      ['2026-04-25T04:00:00.000Z', '2026-08-15'],
    ]
    for (const [index, [now, dueOn]] of schedule.entries()) {
      host.setNow(now)
      await clickTestId('refresh-button')
      await waitUntil(() => {
        expect(screen.queryByTestId('due-open-q-e')).not.toBeNull()
      })
      expect(screen.getByTestId('due-today').textContent).toContain(now.slice(0, 10))
      await rateDue('q-e', 'mastered')
      await waitUntil(() => {
        expect(screen.queryByTestId('due-open-q-e')).toBeNull()
      })
      expect(questionOf('q-e')).toMatchObject({
        dueOn,
        intervalDays: [7, 14, 28, 56, 112][index],
        lastRating: 'mastered',
      })
      expect(screen.queryByTestId('due-open-q-f')).toBeNull()
      expect(screen.queryByTestId('due-open-q-g')).toBeNull()
    }

    // 2026-08-15：E、F、G 均到期。E 已掌握封顶 180 天，F 未掌握重置 1 天，G 部分掌握 3 天。
    host.setNow('2026-08-15T04:00:00.000Z')
    await clickTestId('refresh-button')
    await waitUntil(() => {
      expect(screen.getByTestId('due-list').textContent).toContain('E 题面')
    })
    expect(
      Array.from(screen.getByTestId('due-list').querySelectorAll('[data-testid^="due-item-"]')).map(
        (item) => item.getAttribute('data-testid'),
      ),
    ).toEqual(['due-item-q-e', 'due-item-q-f', 'due-item-q-g'])
    await rateDue('q-e', 'mastered')
    expect(questionOf('q-e')).toMatchObject({ dueOn: '2027-02-11', intervalDays: 180 })
    await rateDue('q-f', 'not_mastered')
    expect(questionOf('q-f')).toMatchObject({ dueOn: '2026-08-16', intervalDays: 1 })
    await rateDue('q-g', 'partially_mastered')
    expect(questionOf('q-g')).toMatchObject({ dueOn: '2026-08-18', intervalDays: 3 })

    // 2027-02-11：E 再次到期。再次已掌握仍封顶 180 天，到期 2027-08-10。
    host.setNow('2027-02-11T04:00:00.000Z')
    await clickTestId('refresh-button')
    await waitUntil(() => {
      expect(screen.queryByTestId('due-open-q-e')).not.toBeNull()
    })
    await rateDue('q-e', 'mastered')
    expect(questionOf('q-e')).toMatchObject({ dueOn: '2027-08-10', intervalDays: 180 })

    // 刷新并打开复习记录：E 有 7 条，间隔依次 7、14、28、56、112、180、180。F、G 各新增一条。
    await clickTestId('refresh-button')
    await clickTestId('review-tab-all')
    expect(screen.getByTestId('review-tab-all').getAttribute('aria-selected')).toBe('true')
    const recordsE = screen.getByTestId('review-records-q-e')
    const itemsE = Array.from(recordsE.querySelectorAll('[data-testid^="review-record-"]'))
    expect(itemsE).toHaveLength(7)
    const intervalsE = itemsE.map((item) => {
      const match = /间隔：(\d+) 天/u.exec(item.textContent ?? '')
      return match?.[1] ?? null
    })
    expect(intervalsE).toEqual(['7', '14', '28', '56', '112', '180', '180'])
    expect(recordsE.textContent).toContain('复习记录（7）')

    const recordsF = screen.getByTestId('review-records-q-f')
    const itemsF = Array.from(recordsF.querySelectorAll('[data-testid^="review-record-"]'))
    expect(itemsF).toHaveLength(6)
    expect(itemsF[5]?.textContent).toContain('未掌握')
    expect(itemsF[5]?.textContent).toContain('下次到期：2026-08-16')
    expect(itemsF[5]?.textContent).toContain('间隔：1 天')
    const recordsG = screen.getByTestId('review-records-q-g')
    const itemsG = Array.from(recordsG.querySelectorAll('[data-testid^="review-record-"]'))
    expect(itemsG).toHaveLength(6)
    expect(itemsG[5]?.textContent).toContain('部分掌握')
    expect(itemsG[5]?.textContent).toContain('下次到期：2026-08-18')
    expect(itemsG[5]?.textContent).toContain('间隔：3 天')

    const snapshot = host.snapshot(SHANGHAI)
    const recordsFor = (questionId: string) =>
      snapshot.data.reviewRecords
        .filter((record) => record.reviewQuestionId === questionId)
        .map((record) => record.intervalDays)
    expect(recordsFor('q-e')).toEqual([7, 14, 28, 56, 112, 180, 180])
    expect(recordsFor('q-f')).toEqual([7, 14, 28, 56, 112, 1])
    expect(recordsFor('q-g')).toEqual([7, 14, 28, 56, 112, 3])
    expect(snapshot.data.reviewRecords).toHaveLength(19)
    expect(host.generation.calls).toHaveLength(0)

    await page.dispose()
    await host.close()
  })
})

describe('S-019 盲测手动发起与 2、3、5、6 道边界', () => {
  function candidateBox(i: number): HTMLInputElement {
    return screen.getByTestId(`blind-checkbox-q-x${i}`) as HTMLInputElement
  }

  it('候选包含未到期问题且隐藏答案；2 道时开始禁用，3 与 5 可开始，选满 5 道后第 6 题禁用', async () => {
    const host = await createSystemHost({ initial: blindData() })
    const page = await openPage(host, { timeZone: SHANGHAI })
    const before = structuredClone(page.state().snapshot?.data)

    await clickTestId('nav-blind-start')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    // 盲测选题为专注布局，不渲染常驻导航。
    expect(screen.queryByTestId('learning-nav')).toBeNull()
    expect(screen.getByTestId('blind-select-list').querySelectorAll('input[type="checkbox"]')).toHaveLength(6)
    // 选择计数与上限提示贴近操作栏，长列表滚动时仍与开始按钮位于同一底栏。
    const actionBar = screen.getByTestId('blind-select-bar')
    expect(actionBar.contains(screen.getByTestId('blind-selection-count'))).toBe(true)
    expect(actionBar.contains(screen.getByTestId('blind-start'))).toBe(true)
    for (let i = 1; i <= 6; i += 1) {
      expect(screen.getByTestId(`blind-checkbox-q-x${i}`)).toBeTruthy()
    }
    expect(screen.getByTestId('blind-candidate-q-x1').textContent).toContain('已到期')
    expect(screen.getByTestId('blind-candidate-q-x2').textContent).toContain('未到期')
    expectBlindMarkersAbsent([1, 2, 3, 4, 5, 6])

    // 0 选与只选 X1、X2 共 2 道：开始按钮禁用，不进入会话，也不再对 2 道点击产生选择错误。
    expect((screen.getByTestId('blind-start') as HTMLButtonElement).disabled).toBe(true)
    await click(candidateBox(1), 'X1 复选框')
    await click(candidateBox(2), 'X2 复选框')
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('已选择 2 道')
    expect((screen.getByTestId('blind-start') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByTestId('blind-select-error')).toBeNull()
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(screen.queryByTestId('blind-session-view')).toBeNull()

    // 选 X3：3 道可以开始。继续选 X4、X5 到 5 道仍可开始。
    await click(candidateBox(3), 'X3 复选框')
    expect((screen.getByTestId('blind-start') as HTMLButtonElement).disabled).toBe(false)
    await click(candidateBox(4), 'X4 复选框')
    await click(candidateBox(5), 'X5 复选框')
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('已选择 5 道')
    expect((screen.getByTestId('blind-start') as HTMLButtonElement).disabled).toBe(false)
    expect(screen.getByTestId('blind-limit-hint').textContent).toContain('5')

    // 选满 5 道后其余候选禁用：不能加入第 6 题，选择数保持 5，不出现选择错误。
    expect(candidateBox(6).disabled).toBe(true)
    expect(candidateBox(6).checked).toBe(false)
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('已选择 5 道')
    expect(screen.queryByTestId('blind-select-error')).toBeNull()
    expectBlindMarkersAbsent([1, 2, 3, 4, 5, 6])

    // 以 5 道开始：进度 1/5。退出后停在 blind-select。
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-session-view')).toBeTruthy()
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/5')
    expect(screen.queryByTestId('learning-nav')).toBeNull()
    expectBlindMarkersAbsent([1, 2, 3, 4, 5])
    await clickTestId('blind-exit')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('0')

    // 选 3 道开始：进度 1/3。再退出并通过 blind-back 返回学习总览。
    await click(candidateBox(1), 'X1 复选框')
    await click(candidateBox(2), 'X2 复选框')
    await click(candidateBox(3), 'X3 复选框')
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/3')
    expect(screen.getByTestId('blind-question').textContent).toBe('X1 题面：盲测问题')
    await clickTestId('blind-exit')
    await clickTestId('blind-back')
    expect(screen.getByTestId('overview-view')).toBeTruthy()
    expect(screen.getByTestId('home-tree-list')).toBeTruthy()
    expect(screen.getByTestId('home-all-threads')).toBeTruthy()

    // 发起盲测不调用模型，不改变复习问题、到期日、理解状态与复习记录。
    const after = page.state().snapshot?.data
    expect(host.generation.calls).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)
    expect(after?.reviewQuestions).toEqual(before?.reviewQuestions)
    expect(after?.reviewRecords).toEqual(before?.reviewRecords)
    expect(after?.blindTests).toEqual(before?.blindTests)
    expect(after?.nodes.map((node) => node.understanding)).toEqual(
      before?.nodes.map((node) => node.understanding),
    )

    await host.close()
  })

  it('没有可用复习问题时只显示空态，不渲染已选择 0 道计数', async () => {
    const host = await createSystemHost({ initial: dataOf({}) })
    await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-blind-start')

    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(screen.getByTestId('blind-select-empty').textContent).toContain(
      '还没有可用于盲测的复习问题。',
    )
    expect(screen.queryByTestId('blind-selection-count')).toBeNull()
    expect(screen.queryByTestId('blind-limit-hint')).toBeNull()
    expect(screen.queryByTestId('blind-shortage-hint')).toBeNull()
    expect(screen.queryByTestId('blind-select-list')).toBeNull()
    expect((screen.getByTestId('blind-start') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('blind-clear') as HTMLButtonElement).disabled).toBe(true)

    await host.close()
  })
})

describe('S-020 盲测隐藏、逐题自评、正确数与最近结果', () => {
  const xTexts = [1, 2, 3, 4].map((i) => `X${i} 题面：盲测问题`)

  function fixture() {
    const data = blindData([
      makeBlindTest('bt0', [
        { questionId: 'q-x1', correct: true },
        { questionId: 'q-x2', correct: true },
        { questionId: 'q-x3', correct: true },
      ]),
    ])
    return data
  }

  async function startBlind(ids: number[]): Promise<void> {
    for (const i of ids) {
      await click(screen.getByTestId(`blind-checkbox-q-x${i}`), `X${i} 复选框`)
    }
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-session-view')).toBeTruthy()
  }

  async function answerBlind(correct: boolean): Promise<void> {
    await clickTestId(correct ? 'blind-correct' : 'blind-incorrect')
  }

  it('普通复习正向对照后盲测逐题隐藏，完成显示 2 道正确与 X2、X4 错题，退出不产生结果', async () => {
    const host = await createSystemHost({ initial: fixture(), now: '2026-01-10T04:00:00.000Z' })
    let page = await openPage(host, { timeZone: SHANGHAI })
    const initial = structuredClone(page.state().snapshot?.data)

    // 1. 普通复习反馈正向对照：REF/EXP/DIAG/SRC 与 HINT 概念可见。建议追问进入编辑器后才出现。
    await clickTestId('nav-due')
    await clickTestId('due-open-q-x1')
    await clickTestId('review-submit-answer')
    expect(screen.getByTestId('review-error').textContent).toContain('请输入回答')
    await typeInto(screen.getByTestId('review-answer-input'), 'MY_X1_ANSWER')
    await clickTestId('review-submit-answer')
    expect(screen.getByTestId('review-reference-answer').textContent).toContain('REF_X1')
    expect(screen.getByTestId('review-explanation').textContent).toContain('EXP_X1')
    expect(screen.getByTestId('review-diagrams').textContent).toContain('DIAG_X1')
    expect(screen.getByTestId('review-source').textContent).toContain('SRC_X1 来源问题')
    await clickTestId('review-open-source')
    expect(screen.getByTestId('node-current-question').textContent).toBe('SRC_X1 来源问题')
    expect(screen.getByTestId('concepts').textContent).toContain('HINT_X1_CONCEPT')
    expect(document.body.textContent ?? '').not.toContain('HINT_X1_SUGGESTED')
    await clickTestId('concept-1')
    expect(screen.getByTestId('followup-anchor-quote').textContent).toBe('HINT_X1_CONCEPT')
    expect(screen.getByTestId('suggested-questions').textContent).toContain('HINT_X1_SUGGESTED')
    await clickTestId('followup-close')

    // 2. 从复习页切换盲测，选择 X1~X4 开始：只显示当前问题、进度与自评控件。
    await clickTestId('nav-due')
    await clickTestId('nav-blind-start')
    await startBlind([1, 2, 3, 4])
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/4')
    expect(screen.getByTestId('blind-question').textContent).toBe(xTexts[0])
    expect(screen.getByTestId('blind-correct')).toBeTruthy()
    expect(screen.getByTestId('blind-incorrect')).toBeTruthy()
    expect(screen.queryByTestId('learning-nav')).toBeNull()
    expectBlindMarkersAbsent([1, 2, 3, 4])

    const beforeBlind = structuredClone(page.state().snapshot?.data)
    const selfGrades = [true, false, true, false]
    for (const [index, correct] of selfGrades.entries()) {
      expect(screen.getByTestId('blind-progress').textContent).toContain(`${index + 1}/4`)
      expect(screen.getByTestId('blind-question').textContent).toBe(xTexts[index])
      expectBlindMarkersAbsent([1, 2, 3, 4])
      await answerBlind(correct)
      if (index < selfGrades.length - 1) {
        expect(screen.getByTestId('blind-session-view').getAttribute('data-completed')).toBe('false')
        expect(screen.getByTestId('blind-progress').textContent).toContain(`${index + 2}/4`)
      }
    }

    // 全部完成后保存，最近一次显示正确数 2，错题 X2、X4。
    await waitUntil(() => {
      expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    })
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('2')
    const wrongList = screen.getByTestId('blind-wrong-list')
    expect(within(wrongList).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'X2 题面：盲测问题',
      'X4 题面：盲测问题',
    ])
    const afterFirst = page.state().snapshot?.data
    expect(afterFirst?.blindTests).toHaveLength(2)
    expect(afterFirst?.blindTests[1]?.items).toEqual([
      { questionId: 'q-x1', correct: true },
      { questionId: 'q-x2', correct: false },
      { questionId: 'q-x3', correct: true },
      { questionId: 'q-x4', correct: false },
    ])
    expect(afterFirst?.reviewQuestions).toEqual(beforeBlind?.reviewQuestions)
    expect(afterFirst?.reviewRecords).toEqual(beforeBlind?.reviewRecords)
    expect(afterFirst?.nodes.map((node) => node.understanding)).toEqual(
      beforeBlind?.nodes.map((node) => node.understanding),
    )
    expect(host.generation.calls).toHaveLength(0)

    // 3. 刷新并打开盲测记录：仍为正确数 2、错题 X2/X4，BT0 不再是最新。
    page = await refreshPage(page)
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    expect(
      within(screen.getByTestId('blind-result-view')).getByRole('heading', {
        level: 2,
        name: '盲测记录',
      }),
    ).toBeTruthy()
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('2')
    expect(
      within(screen.getByTestId('blind-wrong-list'))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['X2 题面：盲测问题', 'X4 题面：盲测问题'])
    expect(page.state().snapshot?.data.blindTests).toHaveLength(2)
    expect(screen.queryByTestId('blind-wrong-item-q-x1')).toBeNull()
    expect(screen.queryByTestId('blind-wrong-item-q-x3')).toBeNull()

    // 4. 再次发起盲测，只自评第 1 题就退出：不产生中途结果，最近一次不变。
    await clickTestId('blind-again')
    await startBlind([1, 2, 3])
    await answerBlind(true)
    expect(screen.getByTestId('blind-progress').textContent).toContain('2/3')
    await clickTestId('blind-exit')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    await clickTestId('blind-back')
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('2')
    expect(page.state().snapshot?.data.blindTests).toHaveLength(2)
    expect(
      within(screen.getByTestId('blind-wrong-list'))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['X2 题面：盲测问题', 'X4 题面：盲测问题'])

    // 5. 再完整做一轮：正确 1、错题 X2/X3。先前正确 2 的结果不再作为最近一次。
    await clickTestId('blind-again')
    await startBlind([1, 2, 3])
    await answerBlind(true)
    await answerBlind(false)
    await answerBlind(false)
    await waitUntil(() => {
      expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    })
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('1')
    expect(
      within(screen.getByTestId('blind-wrong-list'))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['X2 题面：盲测问题', 'X3 题面：盲测问题'])
    const afterSecond = page.state().snapshot?.data
    expect(afterSecond?.blindTests).toHaveLength(3)
    expect(afterSecond?.blindTests[2]?.items).toEqual([
      { questionId: 'q-x1', correct: true },
      { questionId: 'q-x2', correct: false },
      { questionId: 'q-x3', correct: false },
    ])
    expect(afterSecond?.reviewQuestions).toEqual(initial?.reviewQuestions)
    expect(afterSecond?.reviewRecords).toEqual(initial?.reviewRecords)

    // 6. 刷新后最近一次仍为正确 1、错题 X2/X3。
    page = await refreshPage(page)
    await clickTestId('nav-blind-result')
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('1')
    expect(
      within(screen.getByTestId('blind-wrong-list'))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['X2 题面：盲测问题', 'X3 题面：盲测问题'])
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(2)
    expect(host.generation.calls).toHaveLength(0)

    await host.close()
  })
})
