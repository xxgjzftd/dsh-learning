import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  diagramRecord,
  makeNode,
  makeTree,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  click,
  clickTestId,
  openPage,
  refreshPage,
  screen,
  typeInto,
} from './support/harness'

installConsoleGuard()

const ROOT = 'node-root'
const NODE = 'node-n'
const DIAGRAM_ID = 'diagram-d1'

function retellDiagram() {
  return diagramRecord(DIAGRAM_ID, {
    kind: 'flow',
    title: 'D1_TITLE',
    description: '复述用流程说明',
    sourceQuotes: ['ANSWER_MARK'],
    startId: 's1',
    nodes: [
      { id: 's1', label: '起点' },
      { id: 's2', label: '终点' },
    ],
    edges: [{ id: 'e1', from: 's1', to: 's2', label: '推进' }],
  })
}

/** S-007/S-008 前置数据：非根节点 N 带回答、图示、锚点、补充区与旧复述。 */
function retellData(understanding: 'answered' | 'not_understood') {
  return dataOf({
    trees: [makeTree('tree-1', ROOT)],
    nodes: [
      makeNode({
        id: ROOT,
        question: '根问题：可靠传输靠什么？',
        answers: [answer('ans-root', '根回答包含 ANCHOR_MARK 以及补充来源。')],
        supplements: [
          {
            id: 'sup-existing',
            sourceNodeId: NODE,
            sourceAnswerVersionId: 'ans-n',
            text: 'SUPP_MARK',
            createdAt: '2026-01-09T00:00:00.000Z',
          },
        ],
      }),
      makeNode({
        id: NODE,
        parentId: ROOT,
        anchor: { answerVersionId: 'ans-root', origin: 'selection', quote: 'ANCHOR_MARK' },
        question: '非根节点的问题',
        understanding,
        answers: [
          answer('ans-n', 'ANSWER_MARK：需要复述的回答正文，版本 1。', {
            diagrams: [retellDiagram()],
          }),
        ],
        retell: {
          id: 'retell-old',
          answerVersionId: 'ans-n',
          explanation: 'OLD_RETELL',
          verdict: 'partially_correct',
          basis: '旧依据',
          issues: [{ kind: 'omission', detail: '旧遗漏' }],
          insufficientEvidence: false,
          createdAt: '2026-01-09T01:00:00.000Z',
        },
        createdAt: '2026-01-02T00:00:00.000Z',
      }),
    ],
  })
}

describe('S-007 复述入口隐藏、空讲解与正确评判', () => {
  it('复述期间隐藏回答与来源，拒绝空白，保存后恢复显示并展示结论', async () => {
    const host = await createSystemHost({ initial: retellData('answered') })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('supplements').textContent).toContain('SUPP_MARK')
    await clickTestId(`tree-node-${NODE}`)
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_MARK')
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('ANCHOR_MARK')

    await clickTestId('retell-button')
    expect(screen.getByTestId('retell-hidden-view')).toBeTruthy()
    expect(screen.getByTestId('retell-current-question').textContent).toBe('非根节点的问题')
    expect(screen.getByTestId('retell-root-context').textContent).toContain(
      '根问题：可靠传输靠什么？',
    )
    expect(screen.getByTestId('retell-input')).toBeTruthy()

    const hiddenMarkers = [
      'ANSWER_MARK',
      'D1_TITLE',
      'ANCHOR_MARK',
      'SUPP_MARK',
      'OLD_RETELL',
    ]
    for (const marker of hiddenMarkers) {
      expect(document.body.textContent ?? '').not.toContain(marker)
      expect(screen.queryByText(marker)).toBeNull()
    }
    expect(screen.queryByTestId('answer-section')).toBeNull()
    expect(screen.queryByTestId('node-source')).toBeNull()
    expect(screen.queryByTestId('supplements')).toBeNull()
    expect(screen.queryByTestId('answer-diagrams')).toBeNull()
    expect(screen.queryByTestId('retell-record')).toBeNull()

    await click(screen.getByTestId('retell-submit'), '提交讲解')
    expect(screen.getByTestId('retell-error').textContent).toBe('请输入复述讲解。')
    expect(host.generation.calls).toHaveLength(0)
    await typeInto(screen.getByTestId('retell-input'), '   \n  ')
    await click(screen.getByTestId('retell-submit'), '提交讲解')
    expect(screen.getByTestId('retell-error').textContent).toBe('请输入复述讲解。')
    expect(host.generation.calls).toHaveLength(0)
    for (const marker of hiddenMarkers) {
      expect(document.body.textContent ?? '').not.toContain(marker)
    }

    const gate = host.generation.hold('retell-evaluate')
    await typeInto(screen.getByTestId('retell-input'), 'EXPL_CORRECT')
    await click(screen.getByTestId('retell-submit'), '提交讲解')
    await gate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    expect(screen.getByTestId('generation-banner').textContent).toContain('正在评判你的复述讲解')
    expect(document.body.textContent ?? '').not.toContain('ANSWER_MARK')
    await actAndWait(async () => {
      gate.complete({
        verdict: 'correct',
        basis: 'BASIS_CORRECT',
        issues: [],
        insufficientEvidence: false,
      })
    })

    expect(screen.getByTestId('retell-result')).toBeTruthy()
    expect(screen.getByTestId('answer-markdown').textContent).toContain('ANSWER_MARK')
    expect(screen.getByTestId('node-source').textContent).toContain('ANCHOR_MARK')
    expect(screen.getByTestId('answer-diagrams').textContent).toContain('D1_TITLE')
    expect(screen.getByTestId('retell-verdict').textContent).toBe('正确')
    expect(screen.getByTestId('retell-basis').textContent).toBe('BASIS_CORRECT')
    expect(screen.queryByTestId('retell-errors')).toBeNull()
    expect(screen.queryByTestId('retell-omissions')).toBeNull()
    expect(screen.queryByTestId('retell-insufficient')).toBeNull()
    expect(screen.getByTestId('retell-no-issues')).toBeTruthy()
    expect((screen.getByTestId('retell-input') as HTMLTextAreaElement).value).toBe(
      'EXPL_CORRECT',
    )
    const evaluationText = screen.getByTestId('retell-evaluation').textContent ?? ''
    expect(evaluationText).toContain('结论')
    expect(evaluationText).toContain('正确')
    expect(evaluationText).toContain('依据')
    expect(evaluationText).not.toContain('ANSWER_MARK')
    expect(evaluationText).not.toContain('EXPL_CORRECT')

    const record = page.state().snapshot?.data.nodes.find((node) => node.id === NODE)?.retell
    expect(record).toMatchObject({
      explanation: 'EXPL_CORRECT',
      verdict: 'correct',
      basis: 'BASIS_CORRECT',
      issues: [],
      insufficientEvidence: false,
      answerVersionId: 'ans-n',
    })
    expect(record?.id).not.toBe('retell-old')
    expect(host.generation.calls[0]?.request).toMatchObject({
      task: 'retell-evaluate',
      input: {
        nodeId: NODE,
        answerVersionId: 'ans-n',
        explanation: 'EXPL_CORRECT',
      },
    })
    await click(screen.getByTestId('node-open-parent'), '打开来源父节点')
    expect(screen.getByTestId('supplements').textContent).toContain('SUPP_MARK')
    await clickTestId(`tree-node-${NODE}`)
    expect(screen.queryByTestId('supplements')).toBeNull()
    await host.close()
  })
})

describe('S-008 复述的多种结论、状态不变与最近记录', () => {
  it('依次显示部分正确、有误与依据不足，保存最近记录且不改变理解状态', async () => {
    const host = await createSystemHost({ initial: retellData('not_understood') })
    host.generation
      .reply('retell-evaluate', {
        verdict: 'partially_correct',
        basis: 'BASIS_PARTIAL',
        issues: [{ kind: 'omission', detail: 'OMISSION_O1' }],
        insufficientEvidence: false,
      })
      .reply('retell-evaluate', {
        verdict: 'incorrect',
        basis: 'BASIS_ERROR',
        issues: [{ kind: 'error', detail: 'ERROR_E1' }],
        insufficientEvidence: false,
      })
      .reply('retell-evaluate', {
        verdict: 'partially_correct',
        basis: 'BASIS_INSUFFICIENT',
        issues: [{ kind: 'omission', detail: 'OMISSION_O2' }],
        insufficientEvidence: true,
      })
    let page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId(`tree-node-${NODE}`)
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')

    await clickTestId('retell-button')
    await typeInto(screen.getByTestId('retell-input'), 'EXPL_PARTIAL')
    await click(screen.getByTestId('retell-submit'), '提交讲解')
    expect(screen.getByTestId('retell-verdict').textContent).toBe('部分正确')
    expect(screen.getByTestId('retell-basis').textContent).toBe('BASIS_PARTIAL')
    expect(screen.getByTestId('retell-omissions').textContent).toContain('OMISSION_O1')
    expect(screen.queryByTestId('retell-errors')).toBeNull()
    expect(screen.queryByTestId('retell-insufficient')).toBeNull()
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')

    await typeInto(screen.getByTestId('retell-input'), 'EXPL_WRONG')
    await click(screen.getByTestId('retell-submit'), '重新提交讲解')
    expect(screen.getByTestId('retell-verdict').textContent).toBe('有误')
    expect(screen.getByTestId('retell-basis').textContent).toBe('BASIS_ERROR')
    expect(screen.getByTestId('retell-errors').textContent).toContain('ERROR_E1')
    expect(screen.queryByTestId('retell-omissions')).toBeNull()
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')
    expect(
      page.state().snapshot?.data.nodes.find((node) => node.id === NODE)?.retell?.explanation,
    ).toBe('EXPL_WRONG')

    await typeInto(screen.getByTestId('retell-input'), 'EXPL_SHORT')
    await click(screen.getByTestId('retell-submit'), '重新提交讲解')
    expect(screen.getByTestId('retell-verdict').textContent).toBe('部分正确')
    expect(screen.getByTestId('retell-basis').textContent).toBe('BASIS_INSUFFICIENT')
    expect(screen.getByTestId('retell-omissions').textContent).toContain('OMISSION_O2')
    expect(screen.getByTestId('retell-insufficient')).toBeTruthy()
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')

    // 返回节点：最近记录为 EXPL_SHORT，前两次讲解不再作为最近记录显示。
    await clickTestId('retell-exit')
    expect(screen.queryByTestId('retell-result')).toBeNull()
    const recordSection = screen.getByTestId('retell-record')
    expect(recordSection.textContent).toContain('EXPL_SHORT')
    expect(recordSection.textContent).toContain('部分正确')
    expect(recordSection.textContent).toContain('BASIS_INSUFFICIENT')
    expect(recordSection.textContent).toContain('OMISSION_O2')
    expect(recordSection.textContent).toContain('依据不足')
    expect(recordSection.textContent).not.toContain('EXPL_PARTIAL')
    expect(recordSection.textContent).not.toContain('EXPL_WRONG')

    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId(`tree-node-${NODE}`)
    const recordAfterRefresh = screen.getByTestId('retell-record')
    expect(recordAfterRefresh.textContent).toContain('EXPL_SHORT')
    expect(recordAfterRefresh.textContent).toContain('部分正确')
    expect(recordAfterRefresh.textContent).toContain('BASIS_INSUFFICIENT')
    expect(recordAfterRefresh.textContent).toContain('OMISSION_O2')
    expect(recordAfterRefresh.textContent).not.toContain('EXPL_PARTIAL')
    expect(recordAfterRefresh.textContent).not.toContain('EXPL_WRONG')

    // 理解状态由用户单独切换，最近复述记录保留。
    await clickTestId('understanding-option-understood')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已理解')
    expect(screen.getByTestId('retell-record').textContent).toContain('EXPL_SHORT')
    await clickTestId('understanding-option-not_understood')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')
    expect(screen.getByTestId('retell-record').textContent).toContain('EXPL_SHORT')
    await clickTestId('understanding-option-deferred')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('暂缓')
    expect(screen.getByTestId('retell-record').textContent).toContain('EXPL_SHORT')

    const stored = page.state().snapshot?.data.nodes.find((node) => node.id === NODE)
    expect(stored?.understanding).toBe('deferred')
    expect(stored?.retell?.explanation).toBe('EXPL_SHORT')
    expect(host.generation.callsFor('retell-evaluate')).toHaveLength(3)
    await host.close()
  })
})

describe('S-009 摘要编辑、空值校验与主线回写', () => {
  function summaryData() {
    return dataOf({
      trees: [makeTree('tree-1', ROOT)],
      nodes: [
        makeNode({
          id: ROOT,
          question: '根节点 P 的问题',
          understanding: 'understood',
          answers: [answer('ans-p', 'PARENT_ORIGINAL：父节点原回答保持不变。')],
          supplements: [
            {
              id: 'supp-d',
              sourceNodeId: 'node-d',
              sourceAnswerVersionId: 'ans-d',
              text: 'SUPP_EXISTING',
              createdAt: '2026-01-09T00:00:00.000Z',
            },
          ],
        }),
        makeNode({
          id: 'node-c',
          parentId: ROOT,
          anchor: { answerVersionId: 'ans-p', origin: 'selection', quote: 'PARENT_ORIGINAL' },
          question: 'C 节点的问题',
          understanding: 'answered',
          answers: [answer('ans-c', 'C_ACTIVE：C 节点的当前回答。')],
          createdAt: '2026-01-02T00:00:00.000Z',
        }),
        makeNode({
          id: 'node-d',
          parentId: ROOT,
          anchor: { answerVersionId: 'ans-p', origin: 'selection', quote: 'PARENT_ORIGINAL' },
          question: 'D 节点的问题',
          understanding: 'understood',
          answers: [answer('ans-d', 'D_ACTIVE：D 节点的回答。')],
          createdAt: '2026-01-03T00:00:00.000Z',
        }),
      ],
    })
  }

  it('仅已理解的非根节点可生成摘要，空值被拒绝，确认后追加并绑定来源回答版本', async () => {
    const host = await createSystemHost({ initial: summaryData() })
    let page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')

    // 根节点没有生成摘要入口。未理解的子节点按钮禁用。
    expect(screen.queryByTestId('summary-button')).toBeNull()
    await clickTestId('tree-node-node-c')
    expect(screen.getByTestId('summary-button')).toBeTruthy()
    expect((screen.getByTestId('summary-button') as HTMLButtonElement).disabled).toBe(true)

    await clickTestId('understanding-option-understood')
    expect((screen.getByTestId('summary-button') as HTMLButtonElement).disabled).toBe(false)

    const firstGate = host.generation.hold('summary-draft')
    await clickTestId('summary-button')
    await firstGate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    await actAndWait(async () => {
      firstGate.complete({ text: 'SUMMARY_DRAFT' })
    })
    expect(screen.getByTestId('summary-draft')).toBeTruthy()
    expect((screen.getByTestId('summary-input') as HTMLTextAreaElement).value).toBe(
      'SUMMARY_DRAFT',
    )

    // 清空后确认：Client 拒绝保存。取消不写入父节点。
    await typeInto(screen.getByTestId('summary-input'), '   ')
    await click(screen.getByTestId('summary-save'), '保存摘要')
    expect(screen.getByTestId('summary-error').textContent).toBe('摘要不能为空。')
    expect(
      page.state().snapshot?.data.nodes.find((node) => node.id === ROOT)?.supplements,
    ).toHaveLength(1)
    await clickTestId('summary-cancel')
    expect(screen.queryByTestId('summary-draft')).toBeNull()
    expect(
      page.state().snapshot?.data.nodes.find((node) => node.id === ROOT)?.supplements,
    ).toHaveLength(1)
    expect(host.generation.callsFor('summary-draft')).toHaveLength(1)

    // 再次生成并编辑为最终摘要，确认后追加到父节点。
    host.generation.reply('summary-draft', { text: 'SUMMARY_DRAFT' })
    await clickTestId('summary-button')
    expect((screen.getByTestId('summary-input') as HTMLTextAreaElement).value).toBe(
      'SUMMARY_DRAFT',
    )
    await typeInto(screen.getByTestId('summary-input'), 'SUMMARY_FINAL')
    await clickTestId('summary-save')
    expect(screen.queryByTestId('summary-draft')).toBeNull()
    expect(screen.getByTestId('feedback-message').textContent).toBe('摘要已保存到父节点。')

    const afterSave = page.state().snapshot
    const parent = afterSave?.data.nodes.find((node) => node.id === ROOT)
    expect(parent?.supplements).toHaveLength(2)
    expect(parent?.supplements[0]).toMatchObject({
      sourceNodeId: 'node-d',
      sourceAnswerVersionId: 'ans-d',
      text: 'SUPP_EXISTING',
    })
    expect(parent?.supplements[1]).toMatchObject({
      sourceNodeId: 'node-c',
      sourceAnswerVersionId: 'ans-c',
      text: 'SUMMARY_FINAL',
    })
    expect(parent?.answers).toHaveLength(1)
    expect(parent?.answers[0]?.markdown).toBe('PARENT_ORIGINAL：父节点原回答保持不变。')

    // 打开父节点核对两条补充摘要并存，原回答不变。
    await clickTestId(`tree-node-${ROOT}`)
    const supplements = screen.getByTestId('supplements')
    expect(supplements.textContent).toContain('SUPP_EXISTING')
    expect(supplements.textContent).toContain('SUMMARY_FINAL')
    expect(supplements.textContent).toContain('D 节点的问题')
    expect(supplements.textContent).toContain('C 节点的问题')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('PARENT_ORIGINAL')

    page = await refreshPage(page)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId(`tree-node-${ROOT}`)
    const supplementsAfter = screen.getByTestId('supplements')
    expect(supplementsAfter.textContent).toContain('SUPP_EXISTING')
    expect(supplementsAfter.textContent).toContain('SUMMARY_FINAL')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('PARENT_ORIGINAL')
    const persisted = page.state().snapshot?.data.nodes.find((node) => node.id === ROOT)
    expect(persisted?.supplements).toHaveLength(2)
    expect(persisted?.answers[0]?.markdown).toBe('PARENT_ORIGINAL：父节点原回答保持不变。')

    await host.close()
  })
})
