import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  diagramRecord,
  makeNode,
  makeQuestion,
  makeTree,
} from './support/data'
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
  within,
} from './support/harness'

installConsoleGuard()

function cancelFixture() {
  return dataOf({
    trees: [makeTree('tree-1', 'node-r')],
    nodes: [
      makeNode({
        id: 'node-r',
        question: 'R 问题',
        answers: [answer('ans-r', 'R 回答：FOLLOW_ANCHOR 可以追问。')],
        supplements: [
          {
            id: 'supp-existing',
            sourceNodeId: 'node-d',
            sourceAnswerVersionId: 'ans-d',
            text: 'SUPP_EXISTING',
            createdAt: '2026-01-05T00:00:00.000Z',
          },
        ],
      }),
      makeNode({
        id: 'node-c',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'FOLLOW_ANCHOR' },
        question: 'C 问题',
        understanding: 'understood',
        answers: [
          answer('ans-c', 'C_ACTIVE：C 的回答。', {
            diagrams: [
              diagramRecord('d-existing', {
                kind: 'flow',
                title: 'D_EXISTING',
                description: '既有图示',
                sourceQuotes: ['C_ACTIVE'],
                startId: 'start',
                nodes: [
                  { id: 'start', label: '既有起点' },
                  { id: 'end', label: '既有终点' },
                ],
                edges: [{ id: 'edge', from: 'start', to: 'end', label: '推进' }],
              }),
            ],
          }),
        ],
        retell: {
          id: 'retell-existing',
          answerVersionId: 'ans-c',
          explanation: 'EXISTING_RETELL',
          verdict: 'correct',
          basis: '既有依据',
          issues: [],
          insufficientEvidence: false,
          createdAt: '2026-01-06T00:00:00.000Z',
        },
      }),
      makeNode({
        id: 'node-d',
        parentId: 'node-r',
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'FOLLOW_ANCHOR' },
        question: 'D 问题',
        understanding: 'understood',
        answers: [answer('ans-d', 'D_ANSWER：D 的回答。')],
        createdAt: '2026-01-03T00:00:00.000Z',
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-existing',
        sourceNodeId: 'node-c',
        sourceAnswerVersionId: 'ans-c',
        question: 'Q_EXISTING',
        diagramIds: ['d-existing'],
        dueOn: '2026-01-12',
        createdAt: '2026-01-07T04:00:00.000Z',
      }),
    ],
  })
}

const NEW_DIAGRAM_TITLE = 'D_NEW_CANCEL'

function newDiagramSpec() {
  return {
    applicable: true as const,
    spec: {
      kind: 'flow' as const,
      title: NEW_DIAGRAM_TITLE,
      description: '取消后重试生成的图示',
      sourceQuotes: ['C_ACTIVE'],
      startId: 'new-start',
      nodes: [
        { id: 'new-start', label: '新起点' },
        { id: 'new-end', label: '新终点' },
      ],
      edges: [{ id: 'new-edge', from: 'new-start', to: 'new-end', label: '推进' }],
    },
  }
}

describe('S-029 回答、图示、复述、摘要、复习草稿与重新解释的取消', () => {
  it('取消不写入草稿但保留输入与锚点；重试完成且每次只有一份结果', async () => {
    const host = await createSystemHost({
      initial: cancelFixture(),
      now: '2026-01-10T04:00:00.000Z',
    })
    const page = await openPage(host)
    let commitCount = 0
    const commits = () => host.requests.filter((item) => item.path.endsWith('/commit')).length

    async function cancelRunning(task: string) {
      await waitUntil(() => {
        expect(screen.getByTestId('generation-banner')?.dataset.phase ?? null).toBe('running')
      })
      const banner = screen.getByTestId('generation-banner')
      expect(banner.dataset.task).toBe(task)
      expect(within(banner).getByRole('button', { name: '取消' })).toBeTruthy()
      await click(within(banner).getByRole('button', { name: '取消' }), '取消生成')
      expect(screen.queryByTestId('generation-banner')).toBeNull()
      expect(screen.queryByTestId('feedback-banner')).toBeNull()
    }

    // 1. 根问题取消：不新增空树/空根节点，输入保留。重试成功新增 1 棵。
    await clickTestId('nav-overview')
    await typeInto(screen.getByTestId('root-question-input'), 'CANCEL_ROOT_Q')
    const rootGate = host.generation.hold('answer-initial')
    await clickTestId('root-question-submit')
    await rootGate.waitForCall()
    await cancelRunning('answer-initial')
    expect(host.generation.callsFor('answer-initial')[0]?.aborted).toBe(true)
    expect(host.generation.callsFor('answer-initial')[0]?.signal.aborted).toBe(true)
    expect(page.state().snapshot?.data.trees).toHaveLength(1)
    expect(page.state().snapshot?.data.nodes).toHaveLength(3)
    expect((screen.getByTestId('root-question-input') as HTMLTextAreaElement).value).toBe(
      'CANCEL_ROOT_Q',
    )
    await actAndWait(async () => {
      rootGate.complete({
        markdown: 'IGNORED_ROOT_ANS',
        concepts: [],
        suggestedQuestions: [],
      })
    })
    expect(page.state().snapshot?.data.trees).toHaveLength(1)
    expect(document.body.textContent ?? '').not.toContain('IGNORED_ROOT_ANS')

    host.generation.reply('answer-initial', {
      markdown: 'CANCEL_ROOT_ANS：重试成功。',
      concepts: [],
      suggestedQuestions: [],
    })
    await clickTestId('root-question-submit')
    await waitUntil(() => {
      expect(page.state().snapshot?.data.trees).toHaveLength(2)
    })
    expect(screen.getByTestId('node-current-question').textContent).toBe('CANCEL_ROOT_Q')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('CANCEL_ROOT_ANS')
    expect(host.generation.callsFor('answer-initial')).toHaveLength(2)
    expect(host.generation.callsFor('answer-initial')[1]?.aborted).toBe(false)

    // 2. 追问取消：不新增子节点，锚点与输入保留。再次提交创建 1 个子节点。
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    const nodeCountBefore = page.state().snapshot?.data.nodes.length as number
    selectAnswerText(screen.getByTestId('answer-markdown'), 'FOLLOW_ANCHOR')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    await typeInto(screen.getByTestId('followup-input'), 'CANCEL_FOLLOWUP_Q')
    const followGate = host.generation.hold('answer-followup')
    await clickTestId('followup-submit')
    await followGate.waitForCall()
    await cancelRunning('answer-followup')
    expect(host.generation.callsFor('answer-followup')[0]?.aborted).toBe(true)
    expect(page.state().snapshot?.data.nodes).toHaveLength(nodeCountBefore)
    expect(screen.getByTestId('followup-anchor-quote').textContent).toBe('FOLLOW_ANCHOR')
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe(
      'CANCEL_FOLLOWUP_Q',
    )
    await actAndWait(async () => {
      followGate.complete({
        markdown: 'IGNORED_FOLLOW_ANS',
        concepts: [],
        suggestedQuestions: [],
      })
    })
    expect(page.state().snapshot?.data.nodes).toHaveLength(nodeCountBefore)

    host.generation.reply('answer-followup', {
      markdown: 'CANCEL_FOLLOWUP_ANS：重试成功。',
      concepts: [],
      suggestedQuestions: [],
    })
    await clickTestId('followup-submit')
    await waitUntil(() => {
      expect(page.state().snapshot?.data.nodes).toHaveLength(nodeCountBefore + 1)
    })
    expect(screen.getByTestId('node-current-question').textContent).toBe('CANCEL_FOLLOWUP_Q')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('CANCEL_FOLLOWUP_ANS')
    expect(page.state().snapshot?.data.nodes.filter((node) => node.anchor?.quote === 'FOLLOW_ANCHOR')).toHaveLength(3)

    // 3. 图示取消：不新增图示，原图示与原回答仍在。重试新增 1 张。
    await clickTestId('tree-node-node-c')
    expect(screen.getByTestId('answer-diagrams').textContent).toContain('D_EXISTING')
    const diagramsBefore = page.state().snapshot?.data.nodes.find((node) => node.id === 'node-c')?.answers[0]?.diagrams.length
    commitCount = commits()
    const diagramGate = host.generation.hold('diagram')
    await clickTestId('diagram-button')
    await diagramGate.waitForCall()
    await cancelRunning('diagram')
    expect(host.generation.callsFor('diagram')[0]?.aborted).toBe(true)
    expect(
      page.state().snapshot?.data.nodes.find((node) => node.id === 'node-c')?.answers[0]?.diagrams,
    ).toHaveLength(diagramsBefore as number)
    expect(screen.getByTestId('answer-diagrams').textContent).toContain('D_EXISTING')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('C_ACTIVE')
    expect(commits()).toBe(commitCount)
    await actAndWait(async () => {
      diagramGate.complete(newDiagramSpec())
    })
    expect(screen.getByTestId('answer-diagrams').textContent).not.toContain(NEW_DIAGRAM_TITLE)

    host.generation.reply('diagram', newDiagramSpec())
    await clickTestId('diagram-button')
    await waitUntil(() => {
      expect(screen.getByTestId('answer-diagrams').textContent).toContain(NEW_DIAGRAM_TITLE)
    })
    expect(
      page.state().snapshot?.data.nodes.find((node) => node.id === 'node-c')?.answers[0]?.diagrams,
    ).toHaveLength((diagramsBefore as number) + 1)

    // 4. 复述评判取消：不显示新评判，退出后最近记录仍是旧记录，讲解输入保留。再次提交保存新结果。
    await clickTestId('retell-button')
    await typeInto(screen.getByTestId('retell-input'), 'CANCEL_RETELL')
    const retellGate = host.generation.hold('retell-evaluate')
    await clickTestId('retell-submit')
    await retellGate.waitForCall()
    await cancelRunning('retell-evaluate')
    expect(host.generation.callsFor('retell-evaluate')[0]?.aborted).toBe(true)
    expect(screen.getByTestId('retell-hidden-view')).toBeTruthy()
    expect(screen.queryByTestId('retell-verdict')).toBeNull()
    await actAndWait(async () => {
      retellGate.complete({
        verdict: 'incorrect',
        basis: 'IGNORED_BASIS',
        issues: [{ kind: 'error', detail: 'IGNORED_ISSUE' }],
        insufficientEvidence: false,
      })
    })
    expect(screen.queryByTestId('retell-verdict')).toBeNull()
    await clickTestId('retell-exit')
    expect(screen.getByTestId('retell-record').textContent).toContain('EXISTING_RETELL')
    expect(screen.getByTestId('retell-record').textContent).not.toContain('IGNORED_BASIS')
    await clickTestId('retell-button')
    expect((screen.getByTestId('retell-input') as HTMLTextAreaElement).value).toBe('CANCEL_RETELL')
    host.generation.reply('retell-evaluate', {
      verdict: 'partially_correct',
      basis: 'NEW_BASIS',
      issues: [{ kind: 'omission', detail: 'NEW_OMISSION' }],
      insufficientEvidence: false,
    })
    await clickTestId('retell-submit')
    await waitUntil(() => {
      expect(screen.getByTestId('retell-verdict').textContent).toBe('部分正确')
    })
    expect(screen.getByTestId('retell-basis').textContent).toBe('NEW_BASIS')
    expect(screen.getByTestId('retell-omissions').textContent).toContain('NEW_OMISSION')
    const retellNode = page.state().snapshot?.data.nodes.find((node) => node.id === 'node-c')
    expect(retellNode?.retell?.explanation).toBe('CANCEL_RETELL')
    expect(host.generation.callsFor('retell-evaluate')).toHaveLength(2)

    // 5. 摘要取消：父节点补充区仍只有 SUPP_EXISTING。重试显示可编辑草稿。
    await clickTestId('retell-exit')
    const summaryGate = host.generation.hold('summary-draft')
    await clickTestId('summary-button')
    await summaryGate.waitForCall()
    await cancelRunning('summary-draft')
    expect(host.generation.callsFor('summary-draft')[0]?.aborted).toBe(true)
    const rootNode = () => page.state().snapshot?.data.nodes.find((node) => node.id === 'node-r')
    expect(rootNode()?.supplements).toHaveLength(1)
    expect(rootNode()?.supplements[0]?.text).toBe('SUPP_EXISTING')
    expect(screen.queryByTestId('summary-draft')).toBeNull()
    await actAndWait(async () => {
      summaryGate.complete({ text: 'IGNORED_SUMMARY' })
    })
    expect(screen.queryByTestId('summary-draft')).toBeNull()
    expect(rootNode()?.supplements).toHaveLength(1)

    host.generation.reply('summary-draft', { text: 'CANCEL_SUMMARY_DRAFT' })
    await clickTestId('summary-button')
    await waitUntil(() => {
      expect(screen.getByTestId('summary-draft')).toBeTruthy()
    })
    expect((screen.getByTestId('summary-input') as HTMLTextAreaElement).value).toBe(
      'CANCEL_SUMMARY_DRAFT',
    )
    await clickTestId('summary-cancel')

    // 6. 复习问题草稿取消：仍只有 Q_EXISTING，节点仍显示已加入复习。再次请求显示草稿。
    const reviewGate = host.generation.hold('review-draft')
    await clickTestId('review-question-button')
    await reviewGate.waitForCall()
    await cancelRunning('review-draft')
    expect(host.generation.callsFor('review-draft')[0]?.aborted).toBe(true)
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(1)
    expect(page.state().snapshot?.data.reviewQuestions[0]?.id).toBe('q-existing')
    expect(screen.getByTestId('added-to-review')).toBeTruthy()
    expect(screen.queryByTestId('review-draft')).toBeNull()
    await actAndWait(async () => {
      reviewGate.complete({ question: 'IGNORED_Q', referenceAnswer: 'IGNORED_REF', explanation: '' })
    })
    expect(screen.queryByTestId('review-draft')).toBeNull()
    host.generation.reply('review-draft', {
      question: 'CANCEL_REVIEW_DRAFT',
      referenceAnswer: 'REF_DRAFT',
      explanation: 'EXP_DRAFT',
    })
    await clickTestId('review-question-button')
    await waitUntil(() => {
      expect(screen.getByTestId('review-draft')).toBeTruthy()
    })
    expect((screen.getByTestId('review-question-input') as HTMLTextAreaElement).value).toBe(
      'CANCEL_REVIEW_DRAFT',
    )
    await clickTestId('review-cancel')

    // 7. 重新解释取消：活动回答仍为 V1，历史不变，理解状态仍为已理解。重试追加新版本。
    expect(screen.getByTestId('answer-markdown').textContent).toContain('C_ACTIVE')
    expect(screen.queryByTestId('history-answers')).toBeNull()
    const reexplainGate = host.generation.hold('answer-reexplain')
    await clickTestId('reexplain-button')
    await reexplainGate.waitForCall()
    await cancelRunning('answer-reexplain')
    expect(host.generation.callsFor('answer-reexplain')[0]?.aborted).toBe(true)
    expect(screen.getByTestId('answer-markdown').textContent).toContain('C_ACTIVE')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    expect(screen.queryByTestId('history-answers')).toBeNull()
    await actAndWait(async () => {
      reexplainGate.complete({
        markdown: 'IGNORED_REEXPLAIN',
        concepts: [],
        suggestedQuestions: [],
      })
    })
    expect(screen.getByTestId('answer-markdown').textContent).toContain('C_ACTIVE')
    expect(document.body.textContent ?? '').not.toContain('IGNORED_REEXPLAIN')

    host.generation.reply('answer-reexplain', {
      markdown: 'C_REEXPLAIN_ANS：新解释。',
      concepts: [],
      suggestedQuestions: [],
    })
    await clickTestId('reexplain-button')
    await waitUntil(() => {
      expect(screen.getByTestId('answer-markdown').textContent).toContain('C_REEXPLAIN_ANS')
    })
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')
    expect(screen.getByTestId('history-answers').textContent).toContain('C_ACTIVE')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('回答版本 2 / 2')
    const nodeC = page.state().snapshot?.data.nodes.find((node) => node.id === 'node-c')
    expect(nodeC?.answers).toHaveLength(2)
    expect(nodeC?.answers[0]?.markdown).toContain('C_ACTIVE')
    expect(nodeC?.activeAnswerVersionId).toBe(nodeC?.answers[1]?.id)
    expect(nodeC?.supplements).toEqual([])

    // 所有首次挂起的模型调用都被取消，重试各产生一次结果，取消未写入任何数据。
    for (const task of [
      'answer-initial',
      'answer-followup',
      'diagram',
      'retell-evaluate',
      'summary-draft',
      'review-draft',
      'answer-reexplain',
    ] as const) {
      const calls = host.generation.callsFor(task)
      expect(calls, task).toHaveLength(2)
      expect(calls[0]?.aborted, `${task} 首次调用应被取消`).toBe(true)
      expect(calls[1]?.aborted, `${task} 重试不应被取消`).toBe(false)
    }
    // 最后再确认现有实体数量：R、C、D、新根节点与 1 个追问子节点，共 2 棵树 5 个节点。
    expect(page.state().snapshot?.data.trees).toHaveLength(2)
    expect(page.state().snapshot?.data.nodes).toHaveLength(5)
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(1)
    expect(page.state().snapshot?.data.reviewRecords).toHaveLength(0)
    expect(host.generation.calls).toHaveLength(14)

    await host.close()
  })
})
