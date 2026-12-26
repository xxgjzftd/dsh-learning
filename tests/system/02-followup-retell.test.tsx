import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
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
  selectAnswerText,
  typeInto,
  within,
} from './support/harness'

installConsoleGuard()

const ROOT = 'node-r'
const CHILD_A = 'node-a'
const CHILD_B = 'node-b'
const GRAND_A1 = 'node-a1'
const GRAND_B1 = 'node-b1'

/** S-003 前置树：R、A、B、A1、B1。 */
function branchingData() {
  return dataOf({
    trees: [makeTree('tree-1', ROOT)],
    nodes: [
      makeNode({
        id: ROOT,
        question: 'TCP 如何保证可靠传输？',
        answers: [answer('ans-r', 'TCP 用序列号标识字节流，用确认应答确认接收。')],
      }),
      makeNode({
        id: CHILD_A,
        parentId: ROOT,
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: '序列号' },
        question: '序列号如何回绕？',
        answers: [answer('ans-a', '序列号回绕窗口决定旧包何时失效。')],
      }),
      makeNode({
        id: CHILD_B,
        parentId: ROOT,
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: '确认应答' },
        question: '累计确认有什么代价？',
        answers: [answer('ans-b', '延迟确认会增加等待时间。')],
      }),
      makeNode({
        id: GRAND_A1,
        parentId: CHILD_A,
        anchor: { answerVersionId: 'ans-a', origin: 'selection', quote: '回绕窗口' },
        question: '回绕窗口如何避免旧包？',
        answers: [answer('ans-a1', '回绕窗口需要大于最大报文寿命。')],
      }),
      makeNode({
        id: GRAND_B1,
        parentId: CHILD_B,
        anchor: { answerVersionId: 'ans-b', origin: 'selection', quote: '延迟确认' },
        question: '延迟确认会增加多大延迟？',
        answers: [answer('ans-b1', '通常增加 40 毫秒。')],
      }),
    ],
  })
}

describe('S-003 学习脉络路径、节点切换、折叠、返回主线', () => {
  it('显示路径、锚点与来源父节点，折叠分支，切换节点并返回主线', async () => {
    const host = await createSystemHost({ initial: branchingData() })
    await openPage(host)

    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    // 根节点没有锚点与来源区。
    expect(screen.queryByTestId('node-source')).toBeNull()

    await clickTestId(`tree-node-${GRAND_A1}`)
    expect(screen.getByTestId('node-root-question').textContent).toBe(
      'TCP 如何保证可靠传输？',
    )
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '回绕窗口如何避免旧包？',
    )
    const path = screen.getByTestId('node-path')
    expect(
      within(path)
        .getAllByRole('listitem')
        .map((item) => item.querySelector('.dsh-learning-path-question')?.textContent),
    ).toEqual(['TCP 如何保证可靠传输？', '序列号如何回绕？', '回绕窗口如何避免旧包？'])
    expect(path.querySelector('[aria-current="page"]')?.textContent).toContain(
      '回绕窗口如何避免旧包？',
    )
    expect(screen.getByTestId('answer-markdown').textContent).toContain(
      '回绕窗口需要大于最大报文寿命。',
    )
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('回绕窗口')
    expect(screen.getByTestId('node-source-parent-question').textContent).toBe(
      '序列号如何回绕？',
    )
    expect(screen.getByTestId('node-anchor-quote').closest('section')).toBeTruthy()

    const tree = screen.getByTestId('full-tree')
    expect(within(tree).getByTestId(`tree-node-item-${ROOT}`)).toBeTruthy()
    expect(within(tree).getByTestId(`tree-node-item-${CHILD_A}`)).toBeTruthy()
    expect(within(tree).getByTestId(`tree-node-item-${CHILD_B}`)).toBeTruthy()
    expect(within(tree).getByTestId(`tree-node-item-${GRAND_A1}`)).toBeTruthy()
    expect(within(tree).getByTestId(`tree-node-item-${GRAND_B1}`)).toBeTruthy()
    expect(
      within(tree).getByTestId(`tree-node-item-${ROOT}`).getAttribute('data-current-path'),
    ).toBe('true')
    expect(
      within(tree).getByTestId(`tree-node-item-${GRAND_A1}`).getAttribute('data-current'),
    ).toBe('true')
    expect(
      within(tree).getByTestId(`tree-node-item-${CHILD_B}`).getAttribute('data-current-path'),
    ).toBeNull()
    expect(within(tree).getByTestId(`tree-toggle-${CHILD_B}`).getAttribute('aria-expanded')).toBe(
      'true',
    )

    // 折叠非当前分支 B → B1 隐藏。展开恢复。
    await clickTestId(`tree-toggle-${CHILD_B}`)
    expect(screen.queryByTestId(`tree-node-item-${GRAND_B1}`)).toBeNull()
    expect(screen.getByTestId(`tree-node-item-${GRAND_A1}`)).toBeTruthy()
    expect(screen.getByTestId(`tree-toggle-${CHILD_B}`).getAttribute('aria-expanded')).toBe(
      'false',
    )
    await clickTestId(`tree-toggle-${CHILD_B}`)
    expect(screen.getByTestId(`tree-node-item-${GRAND_B1}`)).toBeTruthy()

    // 切换节点：A → B 的当前问题、回答与锚点。
    await clickTestId(`tree-node-${CHILD_A}`)
    expect(screen.getByTestId('node-current-question').textContent).toBe('序列号如何回绕？')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('回绕窗口决定旧包')
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('序列号')
    const commitsBeforeNav = host.requests.filter((item) => item.path.endsWith('/commit')).length
    await clickTestId(`tree-node-${CHILD_B}`)
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '累计确认有什么代价？',
    )
    expect(screen.getByTestId('answer-markdown').textContent).toContain('延迟确认会增加等待时间')
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('确认应答')
    expect(host.generation.calls).toHaveLength(0)
    expect(
      host.requests.filter((item) => item.path.endsWith('/commit')).length,
    ).toBe(commitsBeforeNav)

    // 返回主线不重置理解状态。
    await clickTestId(`tree-node-${CHILD_A}`)
    await clickTestId('understanding-option-not_understood')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')
    await clickTestId('return-to-root')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      'TCP 如何保证可靠传输？',
    )
    expect(screen.getByTestId('understanding-option-answered').getAttribute('aria-pressed')).toBe(
      'true',
    )
    await clickTestId(`tree-node-${CHILD_A}`)
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('未理解')
    expect(
      host.store.snapshot('Asia/Shanghai').data.nodes.find((node) => node.id === CHILD_A)
        ?.understanding,
    ).toBe('not_understood')

    await host.close()
  })
})

describe('S-004 选中文本追问、建议编辑与聚焦回答', () => {
  function followUpData() {
    return dataOf({
      trees: [makeTree('tree-1', ROOT)],
      nodes: [
        makeNode({
          id: ROOT,
          question: 'TCP 拥塞控制如何工作？',
          answers: [
            answer('ans-r', '拥塞窗口与慢启动、确认号共同控制发送速率。', {
              concepts: ['拥塞窗口', '慢启动', '确认号'],
              suggestedQuestions: [
                '拥塞窗口如何随丢包调整？',
                '慢启动何时结束？',
                '确认号为什么累计？',
              ],
            }),
          ],
        }),
        makeNode({
          id: 'node-s',
          parentId: ROOT,
          anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: '确认号' },
          question: '确认号为什么累计？',
          answers: [answer('ans-s', 'SIBLING_ONLY：累计确认减少报文数量。')],
        }),
      ],
    })
  }

  it('以选中文本建立锚点，按编辑后的问题创建子节点，且不泄漏兄弟分支内容', async () => {
    const host = await createSystemHost({ initial: followUpData() })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')

    const markdown = screen.getByTestId('answer-markdown')
    selectAnswerText(markdown, '拥塞窗口')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    expect(screen.getByTestId('followup-editor')).toBeTruthy()
    expect(screen.getByTestId('followup-anchor-quote').textContent).toBe('拥塞窗口')
    expect(page.state().snapshot?.data.nodes).toHaveLength(2)
    expect(host.generation.calls).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    await typeInto(screen.getByTestId('followup-input'), '拥塞窗口如何随丢包调整？')
    const gate = host.generation.hold('answer-followup')
    await click(screen.getByTestId('followup-submit'), '提交追问')
    await gate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    await actAndWait(async () => {
      gate.complete({
        markdown: 'FOLLOWUP_ANS：丢包时拥塞窗口减小。',
        concepts: ['丢包'],
        suggestedQuestions: ['丢包后窗口为什么减半？'],
      })
    })

    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '拥塞窗口如何随丢包调整？',
    )
    expect(screen.getByTestId('answer-markdown').textContent).toContain('FOLLOWUP_ANS')
    expect(screen.getByTestId('answer-markdown').textContent).not.toContain('SIBLING_ONLY')
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('拥塞窗口')
    expect(screen.getByTestId('node-source-parent-question').textContent).toBe(
      'TCP 拥塞控制如何工作？',
    )
    const afterFirst = page.state().snapshot
    expect(afterFirst?.data.nodes).toHaveLength(3)
    const nodeA = afterFirst?.data.nodes.find(
      (node) => node.question === '拥塞窗口如何随丢包调整？',
    )
    expect(nodeA).toBeTruthy()
    expect(nodeA?.anchor).toMatchObject({
      origin: 'selection',
      quote: '拥塞窗口',
      answerVersionId: 'ans-r',
    })
    const firstCall = host.generation.calls[0]?.request
    expect(firstCall).toMatchObject({
      task: 'answer-followup',
      input: {
        parentNodeId: ROOT,
        question: '拥塞窗口如何随丢包调整？',
        anchor: { origin: 'selection', quote: '拥塞窗口', answerVersionId: 'ans-r' },
      },
    })
    expect(JSON.stringify(firstCall)).not.toContain('SIBLING_ONLY')

    // 在 A 的回答中选中「丢包」，点击建议追问并编辑后提交。
    selectAnswerText(screen.getByTestId('answer-markdown'), '丢包')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    expect(screen.getByTestId('followup-anchor-quote').textContent).toBe('丢包')
    const suggestions = screen.getByTestId('suggested-questions')
    expect(within(suggestions).getAllByRole('button')).toHaveLength(1)
    await clickTestId('suggested-question-1')
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe(
      '丢包后窗口为什么减半？',
    )
    expect(host.generation.calls).toHaveLength(1)
    await typeInto(
      screen.getByTestId('followup-input'),
      '丢包后窗口为什么减半而不是清零？',
    )

    const gate2 = host.generation.hold('answer-followup')
    await click(screen.getByTestId('followup-submit'), '提交追问')
    await gate2.waitForCall()
    await actAndWait(async () => {
      gate2.complete({
        markdown: 'FOLLOWUP_A1_ANS：保留一半窗口以继续探测。',
        concepts: [],
        suggestedQuestions: [],
      })
    })

    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '丢包后窗口为什么减半而不是清零？',
    )
    expect(screen.getByTestId('node-anchor-quote').textContent).toBe('丢包')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('FOLLOWUP_A1_ANS')
    expect(screen.getByTestId('node-path')).toBeTruthy()
    const afterSecond = page.state().snapshot
    expect(afterSecond?.data.nodes).toHaveLength(4)
    expect(host.generation.calls[1]?.request).toMatchObject({
      task: 'answer-followup',
      input: {
        parentNodeId: nodeA?.id,
        question: '丢包后窗口为什么减半而不是清零？',
        anchor: { origin: 'selection', quote: '丢包' },
      },
    })

    // 返回 A 查看原回答没有被修改，然后再次打开追问编辑器验证空值校验。
    await click(screen.getByTestId('node-open-parent'), '打开来源父节点')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('FOLLOWUP_ANS')
    expect(screen.getByTestId('answer-markdown').textContent).not.toContain('FOLLOWUP_A1_ANS')

    selectAnswerText(screen.getByTestId('answer-markdown'), '丢包')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    expect(screen.getByTestId('followup-editor')).toBeTruthy()
    const nodeCountBefore = page.state().snapshot?.data.nodes.length
    const callsBefore = host.generation.calls.length
    await click(screen.getByTestId('followup-submit'), '提交追问')
    expect(screen.getByTestId('followup-error').textContent).toBe('追问不能为空。')
    expect(page.state().snapshot?.data.nodes.length).toBe(nodeCountBefore)
    expect(host.generation.calls.length).toBe(callsBefore)

    await typeInto(screen.getByTestId('followup-input'), '   \n  ')
    await click(screen.getByTestId('followup-submit'), '提交追问')
    expect(screen.getByTestId('followup-error').textContent).toBe('追问不能为空。')
    expect(page.state().snapshot?.data.nodes.length).toBe(nodeCountBefore)
    expect(host.generation.calls.length).toBe(callsBefore)

    await host.close()
  })
})

describe('S-005 可追问概念、建议追问与不自动创建节点', () => {
  function conceptsData() {
    return dataOf({
      trees: [makeTree('tree-1', ROOT)],
      nodes: [
        makeNode({
          id: ROOT,
          question: '拥塞控制有哪些关键概念？',
          answers: [
            answer('ans-r', 'THREE_CONCEPTS：拥塞窗口、慢启动与确认号。\n\n`   `\n\n拥塞窗口 与 慢启动、确认号 相互配合。', {
              concepts: ['拥塞窗口', '慢启动', '确认号'],
              suggestedQuestions: [
                '拥塞窗口如何变化？',
                '慢启动何时结束？',
                '确认号如何累计？',
              ],
            }),
          ],
        }),
      ],
    })
  }

  it('空白选择可直接追问，概念与建议追问只填入草稿', async () => {
    const host = await createSystemHost({ initial: conceptsData() })
    const page = await openPage(host)
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')

    expect(screen.queryByTestId('followup-editor')).toBeNull()
    expect(screen.queryByTestId('suggested-questions')).toBeNull()
    expect(page.state().snapshot?.data.nodes).toHaveLength(1)

    // 只选中空白字符：不建立锚点，直接打开不带引用的追问编辑器。
    selectAnswerText(screen.getByTestId('answer-markdown'), '   ')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    expect(screen.getByTestId('followup-editor')).toBeTruthy()
    expect(screen.queryByTestId('followup-anchor-quote')).toBeNull()
    expect(screen.getByTestId('followup-direct-note').textContent).toContain(
      '未引用回答中的具体文本',
    )
    expect(screen.getByTestId('followup-editor').textContent).toContain('直接追问')
    expect(screen.queryByTestId('selection-hint')).toBeNull()
    expect(
      within(screen.getByTestId('suggested-questions')).getAllByRole('button'),
    ).toHaveLength(3)
    expect(page.state().followUpDrafts[ROOT]?.anchor).toEqual({
      answerVersionId: 'ans-r',
      origin: 'direct',
      quote: '',
    })
    expect(page.state().snapshot?.data.nodes).toHaveLength(1)
    expect(host.generation.calls).toHaveLength(0)

    // 点击概念：替换为概念锚点并保留 3 条建议追问。
    const concepts = screen.getByTestId('concepts')
    expect(within(concepts).getAllByRole('button')).toHaveLength(3)
    await clickTestId('concept-1')
    expect(screen.getByTestId('followup-anchor-quote').textContent).toBe('拥塞窗口')
    expect(screen.queryByTestId('followup-direct-note')).toBeNull()
    expect(screen.getByTestId('followup-editor')).toBeTruthy()
    expect(
      within(screen.getByTestId('suggested-questions')).getAllByRole('button'),
    ).toHaveLength(3)
    expect(page.state().snapshot?.data.nodes).toHaveLength(1)
    expect(host.generation.calls).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    // 点击建议追问只填入问题框，不自动提交、不创建节点。
    await clickTestId('suggested-question-1')
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe(
      '拥塞窗口如何变化？',
    )
    expect(screen.getByTestId('followup-editor')).toBeTruthy()
    expect(page.state().snapshot?.data.nodes).toHaveLength(1)
    expect(host.generation.calls).toHaveLength(0)

    await clickTestId('followup-close')
    expect(screen.queryByTestId('followup-editor')).toBeNull()
    expect(screen.getByTestId('followup-pending')).toBeTruthy()
    expect(page.state().snapshot?.data.nodes).toHaveLength(1)
    expect(host.generation.calls).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    await host.close()
  })
})

describe('S-006 理解状态、未解问题与重新解释', () => {
  function understandingData() {
    return dataOf({
      trees: [makeTree('tree-1', ROOT)],
      nodes: [
        makeNode({
          id: ROOT,
          question: 'TCP 如何保证可靠传输？',
          answers: [answer('ans-v1', 'V1_ORIG_ANS：序列号与确认应答。')],
        }),
        makeNode({
          id: CHILD_A,
          parentId: ROOT,
          anchor: { answerVersionId: 'ans-v1', origin: 'selection', quote: '序列号' },
          question: '序列号如何回绕？',
          answers: [answer('ans-a', '序列号按 2^32 取模回绕。')],
        }),
      ],
    })
  }

  it('持久化理解状态、派生未解列表，并用重新解释追加历史版本', async () => {
    const host = await createSystemHost({ initial: understandingData() })
    let page = await openPage(host)

    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')
    for (const [option, label] of [
      ['understood', '已理解'],
      ['not_understood', '未理解'],
      ['deferred', '暂缓'],
    ] as const) {
      await clickTestId(`understanding-option-${option}`)
      expect(screen.getByTestId('node-understanding-badge').textContent).toBe(label)
      page = await refreshPage(page)
      await clickTestId('nav-threads')
      await clickTestId('tree-open-tree-1')
      expect(screen.getByTestId('node-understanding-badge').textContent).toBe(label)
      expect(screen.queryByTestId('write-banner')).toBeNull()
    }

    // R 未理解，A 暂缓 → 未解列表同时显示两者。
    await clickTestId('understanding-option-not_understood')
    await clickTestId(`tree-node-${CHILD_A}`)
    await clickTestId('understanding-option-deferred')
    // 全局未解计数收在首页概况；未解列表在独立的未解问题页。
    await clickTestId('nav-overview')
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('2')
    await clickTestId('nav-unresolved')
    expect(screen.getByTestId('unresolved-list').querySelectorAll('li')).toHaveLength(2)
    expect(
      new Set(
        within(screen.getByTestId('unresolved-list'))
          .getAllByRole('listitem')
          .map((item) => item.querySelector('h3')?.textContent),
      ),
    ).toEqual(new Set(['TCP 如何保证可靠传输？', '序列号如何回绕？']))

    await clickTestId(`unresolved-open-${ROOT}`)
    await clickTestId('understanding-option-understood')
    await clickTestId('nav-overview')
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('1')
    await clickTestId('nav-unresolved')
    expect(screen.getByTestId(`unresolved-item-${CHILD_A}`)).toBeTruthy()
    expect(screen.queryByTestId(`unresolved-item-${ROOT}`)).toBeNull()

    await clickTestId(`unresolved-open-${CHILD_A}`)
    await clickTestId('understanding-option-understood')
    await clickTestId('nav-overview')
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('0')
    await clickTestId('nav-unresolved')
    expect(screen.getByTestId('unresolved-empty')).toBeTruthy()

    // R 置为未理解后重新解释：追加 V2 并重置为已解答。
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    await clickTestId(`tree-node-${ROOT}`)
    await clickTestId('understanding-option-not_understood')
    await clickTestId('nav-overview')
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('1')
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    const gate = host.generation.hold('answer-reexplain')
    await clickTestId('reexplain-button')
    await gate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    await actAndWait(async () => {
      gate.complete({
        markdown: 'V2_NEW_ANS：重新组织的解释。',
        concepts: [],
        suggestedQuestions: [],
      })
    })

    expect(screen.getByTestId('answer-markdown').textContent).toContain('V2_NEW_ANS')
    expect(screen.getByTestId('answer-markdown').textContent).not.toContain('V1_ORIG_ANS')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')
    const afterReexplain = page.state().snapshot
    const rootNode = afterReexplain?.data.nodes.find((node) => node.id === ROOT)
    expect(rootNode?.answers).toHaveLength(2)
    expect(rootNode?.answers[0]?.id).toBe('ans-v1')
    expect(rootNode?.answers[1]?.kind).toBe('reexplanation')
    expect(rootNode?.activeAnswerVersionId).toBe(rootNode?.answers[1]?.id)

    const history = screen.getByTestId('history-answers')
    expect(history.textContent).toContain('V1_ORIG_ANS')
    expect(within(history).queryByRole('textbox')).toBeNull()
    expect(host.generation.calls[0]?.request).toMatchObject({
      task: 'answer-reexplain',
      input: { nodeId: ROOT, baseAnswerVersionId: 'ans-v1' },
    })

    // 重新解释后重置为已解答，首页未解计数归零。
    await clickTestId('nav-overview')
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('0')

    page = await refreshPage(page)
    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('V2_NEW_ANS')
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')
    const historyAfter = screen.getByTestId('history-answers')
    expect(historyAfter.textContent).toContain('V1_ORIG_ANS')
    expect(historyAfter.textContent).not.toContain('V2_NEW_ANS')
    expect(screen.getByTestId('answer-version-meta').textContent).toContain('回答版本 2 / 2')

    await host.close()
  })
})
