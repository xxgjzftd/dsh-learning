import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  diagramRecord,
  makeNode,
  makeQuestion,
  makeTree,
  SHANGHAI,
  TODAY,
  LOS_ANGELES,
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
} from './support/harness'

installConsoleGuard()

const NODE = 'node-n'
const ANSWER = 'ans-n'
const DIAGRAM = 'diagram-n'

function simpleDiagram(title: string, quote: string) {
  return diagramRecord(DIAGRAM, {
    kind: 'flow',
    title,
    description: '复习问题用图示',
    sourceQuotes: [quote],
    startId: 'start',
    nodes: [
      { id: 'start', label: '节点甲' },
      { id: 'end', label: '节点乙' },
    ],
    edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
  })
}

function reviewDraftData() {
  return dataOf({
    trees: [makeTree('tree-1', NODE)],
    nodes: [
      makeNode({
        id: NODE,
        question: '节点 N 的问题',
        answers: [
          answer(ANSWER, 'ANSWER_MARK：用于复习问题的回答。', {
            diagrams: [simpleDiagram('复习用流程图', 'ANSWER_MARK')],
          }),
        ],
      }),
    ],
  })
}

async function reviewRecordText(questionId: string): Promise<HTMLElement> {
  return screen.getByTestId(`review-records-${questionId}`)
}

describe('S-013 转为复习问题的草稿与空值校验', () => {
  it('预填三字段草稿，编辑只改输入框不写队列，并拒绝空问题与空参考答案', async () => {
    const host = await createSystemHost({ initial: reviewDraftData() })
    host.generation.reply('review-draft', {
      question: 'QUESTION_DRAFT',
      referenceAnswer: 'REF_DRAFT',
      explanation: 'EXP_DRAFT',
    })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')

    expect(screen.queryByTestId('added-to-review')).toBeNull()
    await clickTestId('review-question-button')
    await waitUntil(() => {
      expect(screen.getByTestId('review-draft')).toBeTruthy()
    })
    expect(screen.getByTestId('review-draft-target').textContent).toBe(
      '保存后加入全部复习问题（初始 1 天，次日到期）',
    )
    expect(screen.getByTestId('answer-section').contains(screen.getByTestId('review-draft'))).toBe(
      true,
    )
    expect(
      screen
        .getByTestId('answer-toolbar')
        .compareDocumentPosition(screen.getByTestId('review-draft')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      screen
        .getByTestId('review-draft')
        .compareDocumentPosition(screen.getByTestId('answer-diagrams')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByTestId('review-question-input'))
    expect((screen.getByTestId('review-question-input') as HTMLTextAreaElement).value).toBe(
      'QUESTION_DRAFT',
    )
    expect((screen.getByTestId('review-reference-input') as HTMLTextAreaElement).value).toBe(
      'REF_DRAFT',
    )
    expect((screen.getByTestId('review-explanation-input') as HTMLTextAreaElement).value).toBe(
      'EXP_DRAFT',
    )
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(0)
    expect(screen.queryByTestId('added-to-review')).toBeNull()

    await typeInto(screen.getByTestId('review-question-input'), 'QUESTION_FINAL')
    await typeInto(screen.getByTestId('review-reference-input'), 'REF_FINAL')
    await typeInto(screen.getByTestId('review-explanation-input'), 'EXP_FINAL')
    expect((screen.getByTestId('review-question-input') as HTMLTextAreaElement).value).toBe(
      'QUESTION_FINAL',
    )
    expect((screen.getByTestId('review-reference-input') as HTMLTextAreaElement).value).toBe(
      'REF_FINAL',
    )
    expect((screen.getByTestId('review-explanation-input') as HTMLTextAreaElement).value).toBe(
      'EXP_FINAL',
    )
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(0)
    expect(screen.queryByTestId('added-to-review')).toBeNull()
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    // 空问题与空白问题均拒绝保存。
    await typeInto(screen.getByTestId('review-question-input'), '')
    await clickTestId('review-save')
    expect(screen.getByTestId('review-error').textContent).toBe('问题不能为空。')
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(0)
    await typeInto(screen.getByTestId('review-question-input'), '   \n  ')
    await clickTestId('review-save')
    expect(screen.getByTestId('review-error').textContent).toBe('问题不能为空。')
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(0)

    // 恢复问题后，空白参考答案同样拒绝。
    await typeInto(screen.getByTestId('review-question-input'), 'QUESTION_FINAL')
    await typeInto(screen.getByTestId('review-reference-input'), '')
    await clickTestId('review-save')
    expect(screen.getByTestId('review-error').textContent).toBe('参考答案不能为空。')
    await typeInto(screen.getByTestId('review-reference-input'), '   ')
    await clickTestId('review-save')
    expect(screen.getByTestId('review-error').textContent).toBe('参考答案不能为空。')
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)
    expect(screen.getByTestId('review-draft')).toBeTruthy()

    await host.close()
  })
})

describe('S-014 取消不保存、确认保存与同一节点多个问题', () => {
  it('取消不写入，确认后保存两份草稿，初始到期日为次日且当天不进入到期列表', async () => {
    const host = await createSystemHost({
      initial: reviewDraftData(),
      now: '2026-01-10T04:00:00.000Z',
    })
    host.generation
      .reply('review-draft', {
        question: 'RQ1_QUESTION',
        referenceAnswer: 'RQ1_REF',
        explanation: 'RQ1_EXP',
      })
      .reply('review-draft', {
        question: 'RQ1_QUESTION',
        referenceAnswer: 'RQ1_REF',
        explanation: 'RQ1_EXP',
      })
      .reply('review-draft', {
        question: 'RQ2_QUESTION',
        referenceAnswer: 'RQ2_REF',
        explanation: 'RQ2_EXP',
      })
    let page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')

    // 1. 取消不保存。刷新后仍为空。
    await clickTestId('review-question-button')
    await waitUntil(() => {
      expect(screen.getByTestId('review-draft')).toBeTruthy()
    })
    await click(screen.getByTestId('review-cancel'), '取消复习问题')
    expect(screen.queryByTestId('review-draft')).toBeNull()
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(0)
    expect(screen.queryByTestId('added-to-review')).toBeNull()
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.queryByTestId('added-to-review')).toBeNull()
    await clickTestId('nav-due')
    expect(screen.getByTestId('review-tab-due').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('due-empty')).toBeTruthy()
    await clickTestId('review-tab-all')
    expect(screen.getByTestId('review-tab-all').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByTestId('queue-empty')).toBeTruthy()

    // 2. 确认第一份草稿：进入队列，节点显示已加入复习，刷新后仍在。
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId('review-question-button')
    await waitUntil(() => {
      expect(screen.getByTestId('review-draft')).toBeTruthy()
    })
    await clickTestId('review-save')
    await waitUntil(() => {
      expect(screen.queryByTestId('review-draft')).toBeNull()
    })
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(1)
    expect(screen.getByTestId('added-to-review').textContent).toBe('已加入复习')
    expect(screen.getByTestId('feedback-message').textContent).toBe('复习问题已保存。')
    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('added-to-review')).toBeTruthy()
    await clickTestId('nav-due')
    await clickTestId('review-tab-all')
    expect(screen.getByTestId('review-queue').textContent).toContain('RQ1_QUESTION')

    // 3. 同一节点再次转为复习问题，清空解释后保存第二份。
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId('review-question-button')
    await waitUntil(() => {
      expect(screen.getByTestId('review-draft')).toBeTruthy()
    })
    expect((screen.getByTestId('review-question-input') as HTMLTextAreaElement).value).toBe(
      'RQ2_QUESTION',
    )
    await typeInto(screen.getByTestId('review-explanation-input'), '')
    await clickTestId('review-save')
    await waitUntil(() => {
      expect(screen.queryByTestId('review-draft')).toBeNull()
    })
    expect(screen.getByTestId('added-to-review')).toBeTruthy()
    const snapshot = page.state().snapshot
    expect(snapshot?.data.reviewQuestions).toHaveLength(2)
    for (const question of snapshot?.data.reviewQuestions ?? []) {
      expect(question.sourceNodeId).toBe(NODE)
      expect(question.sourceAnswerVersionId).toBe(ANSWER)
      expect(question.diagramIds).toEqual([DIAGRAM])
      expect(question.dueOn).toBe('2026-01-11')
      expect(question.intervalDays).toBe(1)
      expect(question.lastRating).toBeNull()
    }
    const saved = snapshot?.data.reviewQuestions ?? []
    expect(saved[0]).toMatchObject({
      question: 'RQ1_QUESTION',
      referenceAnswer: 'RQ1_REF',
      explanation: 'RQ1_EXP',
    })
    expect(saved[1]).toMatchObject({
      question: 'RQ2_QUESTION',
      referenceAnswer: 'RQ2_REF',
      explanation: '',
    })

    // 4. 到期列表只包含今天到期的问题，两道新问题均不在其中。
    await clickTestId('nav-due')
    expect(screen.getByTestId('due-empty')).toBeTruthy()
    await clickTestId('review-tab-all')
    const queue = screen.getByTestId('review-queue')
    expect(queue.textContent).toContain('RQ1_QUESTION')
    expect(queue.textContent).toContain('RQ2_QUESTION')
    expect(queue.textContent).toContain('到期日：2026-01-11')
    expect(queue.querySelectorAll('[data-testid^="queue-item-"]')).toHaveLength(2)

    await host.close()
  })
})

describe('S-015 到期复习列表排序与提交前隐藏', () => {
  interface Item {
    i: number
    dueOn: string
    createdAt: string
  }

  function dueFixture() {
    const items: Item[] = [
      { i: 1, dueOn: '2026-01-08', createdAt: '2026-01-07T04:00:00.000Z' },
      { i: 2, dueOn: '2026-01-10', createdAt: '2026-01-09T04:00:00.000Z' },
      { i: 3, dueOn: '2026-01-09', createdAt: '2026-01-08T04:00:00.000Z' },
      { i: 4, dueOn: '2026-01-11', createdAt: '2026-01-09T04:00:00.000Z' },
      { i: 5, dueOn: '2026-01-10', createdAt: '2026-01-08T04:00:00.000Z' },
      { i: 6, dueOn: '2026-01-10', createdAt: '2026-01-08T04:00:00.000Z' },
    ]
    const ids = [null, 'rq-0001', 'rq-0002', 'rq-0003', 'rq-0004', 'rq-0005', 'rq-0006']
    return dataOf({
      trees: items.map((item) => makeTree(`tree-${item.i}`, `src-${item.i}`)),
      nodes: items.map((item) =>
        makeNode({
          id: `src-${item.i}`,
          treeId: `tree-${item.i}`,
          question: `SRC_Q${item.i} TREE_Q${item.i} 来源问题`,
          answers: [
            answer(`ans-${item.i}`, `ANSWER_Q${item.i}：回答正文。`, {
              diagrams: [
                diagramRecord(`diag-${item.i}`, {
                  kind: 'flow',
                  title: `DIAG_Q${item.i}`,
                  description: '图示说明',
                  sourceQuotes: [`ANSWER_Q${item.i}`],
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
      ),
      reviewQuestions: items.map((item) =>
        makeQuestion({
          id: ids[item.i] as string,
          sourceNodeId: `src-${item.i}`,
          sourceAnswerVersionId: `ans-${item.i}`,
          question: `Q${item.i} 题面：待复习问题`,
          referenceAnswer: `REF_Q${item.i}`,
          explanation: `EXP_Q${item.i}`,
          diagramIds: [`diag-${item.i}`],
          dueOn: item.dueOn,
          createdAt: item.createdAt,
        }),
      ),
    })
  }

  it('到期集合按 dueOn、createdAt、id 升序，未到期不显示，提交前不暴露答案标记', async () => {
    const host = await createSystemHost({
      initial: dueFixture(),
      now: '2026-01-10T04:00:00.000Z',
    })
    await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-due')

    expect(screen.getByTestId('due-today').textContent).toContain('2026-01-10')
    const dueItems = Array.from(
      screen.getByTestId('due-list').querySelectorAll('[data-testid^="due-item-"]'),
    )
    expect(dueItems.map((item) => item.getAttribute('data-testid'))).toEqual([
      'due-item-rq-0001',
      'due-item-rq-0003',
      'due-item-rq-0005',
      'due-item-rq-0006',
      'due-item-rq-0002',
    ])
    expect(
      dueItems.map((item) => item.querySelector('.dsh-learning-due-question')?.textContent),
    ).toEqual([
      'Q1 题面：待复习问题',
      'Q3 题面：待复习问题',
      'Q5 题面：待复习问题',
      'Q6 题面：待复习问题',
      'Q2 题面：待复习问题',
    ])
    const firstDueButton = screen.getByTestId('due-open-rq-0001')
    expect(firstDueButton.getAttribute('aria-label')).toBeNull()
    expect(firstDueButton.textContent).toContain('分类：未分类')
    expect(firstDueButton.textContent).toContain('到期日：2026-01-08')
    expect(firstDueButton.textContent).toContain('已到期')
    expect(
      screen.getByRole('button', {
        name: /Q1 题面：待复习问题[\s\S]*分类：未分类[\s\S]*到期日：2026-01-08[\s\S]*已到期/,
      }),
    ).toBe(firstDueButton)
    expect(screen.queryByTestId('due-item-rq-0004')).toBeNull()

    // 到期列表与队列都不出现参考答案、解释、图示、来源、所属树文字。
    const reviewCenterText = screen.getByTestId('review-center-view').textContent ?? ''
    for (const index of [1, 2, 3]) {
      for (const marker of [
        `REF_Q${index}`,
        `EXP_Q${index}`,
        `DIAG_Q${index}`,
        `SRC_Q${index}`,
        `TREE_Q${index}`,
      ]) {
        expect(reviewCenterText).not.toContain(marker)
      }
    }
    expect(reviewCenterText).not.toContain('ANSWER_Q1')

    // 打开 Q1：提交前只显示问题与作答控件。
    await click(firstDueButton.querySelector('.dsh-learning-meta'), '到期元信息')
    const session = screen.getByTestId('review-session-view')
    expect(session.getAttribute('data-revealed')).toBe('false')
    expect(screen.getByTestId('review-question').textContent).toBe('Q1 题面：待复习问题')
    expect(screen.getByTestId('review-answer-input')).toBeTruthy()
    expect(screen.getByTestId('review-cannot-recall')).toBeTruthy()
    expect(screen.getByTestId('review-submit-answer')).toBeTruthy()
    expect(screen.getByTestId('learning-main').textContent).not.toContain('REF_Q1')
    for (const marker of ['REF_Q1', 'EXP_Q1', 'DIAG_Q1', 'SRC_Q1', 'TREE_Q1']) {
      expect(document.body.textContent ?? '').not.toContain(marker)
    }
    // 专注布局：不渲染常驻导航。
    expect(screen.queryByTestId('learning-nav')).toBeNull()

    // 不提交直接返回，再打开 Q2：同样不显示 Q2 的答案类标记。
    await clickTestId('review-back')
    expect(screen.getByTestId('review-center-view')).toBeTruthy()
    await clickTestId('due-open-rq-0002')
    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('false')
    for (const marker of ['REF_Q2', 'EXP_Q2', 'DIAG_Q2', 'SRC_Q2', 'TREE_Q2']) {
      expect(document.body.textContent ?? '').not.toContain(marker)
    }
    expect(host.generation.calls).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    await host.close()
  })
})

describe('S-016 作答提交、反馈、旧版本图示与来源节点', () => {
  function feedbackFixture() {
    const oldDiagram = diagramRecord('d1-old', {
      kind: 'flow',
      title: 'D1_OLD',
      description: '旧版本图示',
      sourceQuotes: ['V1_ANS'],
      startId: 'old-start',
      nodes: [
        { id: 'old-start', label: '旧节点甲' },
        { id: 'old-end', label: '旧节点乙' },
      ],
      edges: [{ id: 'old-edge', from: 'old-start', to: 'old-end', label: '旧流程' }],
    })
    const newDiagram = diagramRecord('d2-new', {
      kind: 'flow',
      title: 'D2_NEW',
      description: '新版本图示',
      sourceQuotes: ['V2_ANS'],
      startId: 'new-start',
      nodes: [
        { id: 'new-start', label: '新节点甲' },
        { id: 'new-end', label: '新节点乙' },
      ],
      edges: [{ id: 'new-edge', from: 'new-start', to: 'new-end', label: '新流程' }],
    })
    const q2Diagram = diagramRecord('d2-q2', {
      kind: 'flow',
      title: 'D2_Q2',
      description: '第二题图示',
      sourceQuotes: ['ANSWER_Q2'],
      startId: 'q2-start',
      nodes: [
        { id: 'q2-start', label: '题二节点甲' },
        { id: 'q2-end', label: '题二节点乙' },
      ],
      edges: [{ id: 'q2-edge', from: 'q2-start', to: 'q2-end', label: '题二流程' }],
    })
    return dataOf({
      trees: [makeTree('tree-1', 'node-root'), makeTree('tree-2', 'node-other')],
      nodes: [
        makeNode({
          id: 'node-root',
          treeId: 'tree-1',
          question: '根问题：来源节点在哪里？',
          answers: [answer('ans-root', 'ROOT_ANSWER：根回答。')],
        }),
        makeNode({
          id: NODE,
          treeId: 'tree-1',
          parentId: 'node-root',
          anchor: { answerVersionId: 'ans-root', origin: 'selection', quote: 'ROOT_ANSWER' },
          question: '节点 N 的问题',
          answers: [
            answer('ans-v1', 'V1_ANS：第 1 版回答。', {
              kind: 'initial',
              diagrams: [oldDiagram],
              createdAt: '2026-01-02T00:00:00.000Z',
            }),
            answer('ans-v2', 'V2_ANS：第 2 版回答。', {
              kind: 'reexplanation',
              diagrams: [newDiagram],
              createdAt: '2026-01-03T00:00:00.000Z',
            }),
          ],
          activeAnswerVersionId: 'ans-v2',
        }),
        makeNode({
          id: 'node-other',
          treeId: 'tree-2',
          question: 'Q2 来源问题 2',
          answers: [
            answer('ans-m', 'ANSWER_Q2：另一道复习题的回答。', {
              diagrams: [q2Diagram],
            }),
          ],
        }),
      ],
      reviewQuestions: [
        makeQuestion({
          id: 'q-1',
          sourceNodeId: NODE,
          sourceAnswerVersionId: 'ans-v1',
          question: 'Q1 题面：历史版本复习题',
          referenceAnswer: 'REF_Q1',
          explanation: 'EXP_Q1',
          diagramIds: ['d1-old'],
          dueOn: TODAY,
          createdAt: '2026-01-04T04:00:00.000Z',
        }),
        makeQuestion({
          id: 'q-2',
          sourceNodeId: 'node-other',
          sourceAnswerVersionId: 'ans-m',
          question: 'Q2 题面：另一道题',
          referenceAnswer: 'REF_Q2',
          explanation: 'EXP_Q2',
          diagramIds: ['d2-q2'],
          dueOn: TODAY,
          createdAt: '2026-01-05T04:00:00.000Z',
        }),
      ],
    })
  }

  it('反馈读取问题冻结的旧版图示，来源链接定位历史回答版本，无法回忆可直接提交', async () => {
    const host = await createSystemHost({
      initial: feedbackFixture(),
      now: '2026-01-10T04:00:00.000Z',
    })
    await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-due')
    await clickTestId('due-open-q-1')
    await typeInto(screen.getByTestId('review-answer-input'), 'MY_Q1_ANSWER')
    await clickTestId('review-submit-answer')

    expect(screen.getByTestId('review-session-view').getAttribute('data-revealed')).toBe('true')
    expect(screen.getByTestId('review-own-answer').textContent).toBe('MY_Q1_ANSWER')
    expect(screen.getByTestId('review-reference-answer').textContent).toContain('REF_Q1')
    expect(screen.getByTestId('review-explanation').textContent).toContain('EXP_Q1')
    expect(screen.getByTestId('review-diagrams').textContent).toContain('D1_OLD')
    expect(screen.getByTestId('review-diagrams').textContent).not.toContain('D2_NEW')
    expect(screen.getByTestId('review-source').textContent).toContain('节点 N 的问题')
    expect(screen.getByTestId('review-source').textContent).toContain('历史回答版本')
    expect(screen.getByTestId('review-source-question').textContent).toBe('节点 N 的问题')
    expect(screen.getByTestId('review-source-root').textContent).toContain(
      '根问题：来源节点在哪里？',
    )
    expect(screen.queryByRole('button', { name: '打开所属节点' })).toBeNull()
    expect(screen.getAllByRole('button', { name: '打开来源节点' })).toHaveLength(1)

    // 点击来源节点：打开节点 N 并历史定位到 V1，而不是活动回答 V2。
    await clickTestId('review-open-source')
    expect(screen.getByTestId('node-current-question').textContent).toBe('节点 N 的问题')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('回答版本 1 / 2')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('只读历史版本')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('V1_ANS')
    expect(screen.getByTestId('answer-markdown').textContent).not.toContain('V2_ANS')
    expect(screen.getByTestId('answer-diagrams').textContent).toContain('D1_OLD')
    expect(screen.getByTestId('answer-diagrams').textContent).not.toContain('D2_NEW')
    expect(screen.getByTestId('node-understanding')).toBeTruthy()
    expect(screen.queryByTestId('answer-toolbar')).toBeNull()

    // 返回到期复习，打开 Q2：无需文本即可用「无法回忆」提交。
    await clickTestId('nav-due')
    await clickTestId('due-open-q-2')
    await clickTestId('review-cannot-recall')
    const recallHint = screen.getByTestId('review-cannot-recall-hint')
    expect(recallHint.textContent).toBe('勾选后可不填写回答，直接查看反馈。')
    expect(screen.getByTestId('review-cannot-recall').getAttribute('aria-describedby')).toBe(
      recallHint.id,
    )
    await clickTestId('review-submit-answer')
    expect(screen.getByTestId('review-own-answer').textContent).toBe('无法回忆')
    expect(screen.getByTestId('review-reference-answer').textContent).toContain('REF_Q2')
    expect(screen.getByTestId('review-explanation').textContent).toContain('EXP_Q2')
    expect(screen.getByTestId('review-diagrams').textContent).toContain('D2_Q2')
    expect(screen.getByTestId('review-source').textContent).toContain('Q2 来源问题 2')
    expect(screen.queryByTestId('review-source-root')).toBeNull()
    expect(screen.getByTestId('review-source').textContent).not.toContain('所属学习脉络')
    expect(screen.getByTestId('review-diagrams').textContent).not.toContain('D1_OLD')

    const snapshot = await Promise.resolve(host.snapshot(SHANGHAI))
    expect(snapshot.data.reviewQuestions.find((item) => item.id === 'q-1')).toMatchObject({
      sourceAnswerVersionId: 'ans-v1',
      diagramIds: ['d1-old'],
    })
    expect(host.generation.calls).toHaveLength(0)
    await host.close()
  })
})

describe('S-017 三档评分、时区日历日与复习记录', () => {
  function ratingFixture() {
    const questions = [
      ['q-a', '问题 A：记忆测验'],
      ['q-b', '问题 B：记忆测验'],
      ['q-c', '问题 C：记忆测验'],
    ] as const
    return dataOf({
      trees: [makeTree('tree-1', 'node-src')],
      nodes: [
        makeNode({
          id: 'node-src',
          question: '时区与复习计划',
          answers: [answer('ans-src', 'ANSWER_SRC：用于三道复习题的回答。')],
        }),
      ],
      reviewQuestions: questions.map(([id, text]) =>
        makeQuestion({
          id,
          sourceNodeId: 'node-src',
          sourceAnswerVersionId: 'ans-src',
          question: text,
          referenceAnswer: `REF_${id}`,
          explanation: `EXP_${id}`,
          dueOn: '2026-03-07',
          createdAt: '2026-03-06T04:00:00.000Z',
        }),
      ),
    })
  }

  async function rateDue(questionId: string, rating: 'not_mastered' | 'partially_mastered' | 'mastered'): Promise<void> {
    await clickTestId(`due-open-${questionId}`)
    await clickTestId('review-cannot-recall')
    await clickTestId('review-submit-answer')
    await clickTestId(`review-rating-${rating}`)
    await clickTestId('review-submit-rating')
  }

  it('洛杉矶 3 月 7 日评分按日历日排到 8/10/14 日，切换上海后只出现 3 月 8 日到期的 A', async () => {
    const host = await createSystemHost({
      initial: ratingFixture(),
      now: '2026-03-08T07:30:00.000Z',
    })
    let page = await openPage(host, { timeZone: LOS_ANGELES })
    await clickTestId('nav-due')
    expect(screen.getByTestId('due-today').textContent).toContain('2026-03-07')
    expect(
      screen.getByTestId('due-list').querySelectorAll('[data-testid^="due-item-"]'),
    ).toHaveLength(3)

    await clickTestId('due-open-q-a')
    await clickTestId('review-cannot-recall')
    await clickTestId('review-submit-answer')
    expect((screen.getByTestId('review-submit-rating') as HTMLButtonElement).disabled).toBe(true)
    await clickTestId('review-rating-not_mastered')
    expect((screen.getByTestId('review-submit-rating') as HTMLButtonElement).disabled).toBe(false)
    await clickTestId('review-submit-rating')
    await rateDue('q-b', 'partially_mastered')
    await rateDue('q-c', 'mastered')
    expect(screen.getByTestId('due-empty')).toBeTruthy()
    await clickTestId('review-tab-all')

    let snapshot = host.snapshot(LOS_ANGELES)
    expect(snapshot.today).toBe('2026-03-07')
    expect(snapshot.data.reviewQuestions.map((item) => [item.id, item.dueOn, item.intervalDays])).toEqual([
      ['q-a', '2026-03-08', 1],
      ['q-b', '2026-03-10', 3],
      ['q-c', '2026-03-14', 7],
    ])
    expect(snapshot.data.reviewRecords.map((item) => [item.reviewQuestionId, item.reviewedOn, item.rating, item.dueOn, item.intervalDays])).toEqual([
      ['q-a', '2026-03-07', 'not_mastered', '2026-03-08', 1],
      ['q-b', '2026-03-07', 'partially_mastered', '2026-03-10', 3],
      ['q-c', '2026-03-07', 'mastered', '2026-03-14', 7],
    ])
    for (const record of snapshot.data.reviewRecords) {
      expect(record.reviewedAt).toBe('2026-03-08T07:30:00.000Z')
    }

    // 同一时刻切换到上海时区：today 为 2026-03-08，只有 A 到期。
    await page.dispose()
    page = await openPage(host, { timeZone: SHANGHAI })
    await clickTestId('nav-due')
    expect(screen.getByTestId('due-today').textContent).toContain('2026-03-08')
    const dueIds = Array.from(
      screen.getByTestId('due-list').querySelectorAll('[data-testid^="due-item-"]'),
    ).map((item) => item.getAttribute('data-testid'))
    expect(dueIds).toEqual(['due-item-q-a'])
    expect(screen.queryByTestId('due-item-q-b')).toBeNull()
    expect(screen.queryByTestId('due-item-q-c')).toBeNull()

    // 在上海时区的 3 月 8 日对 A 选择「部分掌握」：下次到期 3 月 11 日。
    await rateDue('q-a', 'partially_mastered')
    expect(screen.getByTestId('due-empty')).toBeTruthy()
    snapshot = host.snapshot(SHANGHAI)
    expect(snapshot.today).toBe('2026-03-08')
    expect(snapshot.data.reviewQuestions.find((item) => item.id === 'q-a')).toMatchObject({
      dueOn: '2026-03-11',
      intervalDays: 3,
      lastRating: 'partially_mastered',
    })

    // 复习记录：A 两条，B、C 各一条，日期、评分与下次到期正确。
    const recordsA = await reviewRecordText('q-a')
    const itemsA = Array.from(recordsA.querySelectorAll('[data-testid^="review-record-"]'))
    expect(itemsA).toHaveLength(2)
    expect(itemsA[0]?.textContent).toContain('未掌握')
    expect(itemsA[0]?.textContent).toContain('复习日：2026-03-07')
    expect(itemsA[0]?.textContent).toContain('下次到期：2026-03-08')
    expect(itemsA[0]?.textContent).toContain('间隔：1 天')
    expect(itemsA[1]?.textContent).toContain('部分掌握')
    expect(itemsA[1]?.textContent).toContain('复习日：2026-03-08')
    expect(itemsA[1]?.textContent).toContain('下次到期：2026-03-11')
    expect(itemsA[1]?.textContent).toContain('间隔：3 天')
    expect(recordsA.textContent).toContain('复习记录（2）')

    const recordsB = await reviewRecordText('q-b')
    expect(recordsB.textContent).toContain('部分掌握')
    expect(recordsB.textContent).toContain('复习日：2026-03-07')
    expect(recordsB.textContent).toContain('下次到期：2026-03-10')
    expect(recordsB.textContent).toContain('间隔：3 天')
    const recordsC = await reviewRecordText('q-c')
    expect(recordsC.textContent).toContain('已掌握')
    expect(recordsC.textContent).toContain('复习日：2026-03-07')
    expect(recordsC.textContent).toContain('下次到期：2026-03-14')
    expect(recordsC.textContent).toContain('间隔：7 天')

    // 刷新并重新打开记录：仍保留。
    page = await refreshPage(page)
    await clickTestId('nav-due')
    await clickTestId('review-tab-all')
    expect(screen.getByTestId('review-center-view').textContent).toContain('问题 A')
    const recordsAfter = await reviewRecordText('q-a')
    expect(recordsAfter.textContent).toContain('复习日：2026-03-07')
    expect(recordsAfter.textContent).toContain('复习日：2026-03-08')
    expect(recordsAfter.textContent).toContain('下次到期：2026-03-11')
    expect((await reviewRecordText('q-b')).textContent).toContain('下次到期：2026-03-10')
    expect((await reviewRecordText('q-c')).textContent).toContain('下次到期：2026-03-14')
    expect(host.generation.calls).toHaveLength(0)

    await host.close()
  })
})
