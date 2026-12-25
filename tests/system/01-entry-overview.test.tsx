import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  makeNode,
  makeQuestion,
  makeTree,
  SHANGHAI,
  TODAY,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
  actAndWait,
  chooseOption,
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

/** S-001 前置数据：3 棵树、未解 3 个、到期 4 道。 */
function overviewData() {
  return dataOf({
    trees: [
      makeTree('tree-1', 'node-r1'),
      makeTree('tree-2', 'node-r2'),
      makeTree('tree-3', 'node-r3'),
    ],
    nodes: [
      makeNode({
        id: 'node-r1',
        treeId: 'tree-1',
        question: '三次握手为什么需要 SYN 与 ACK？',
        answers: [answer('ans-r1', '三次握手建立连接。')],
      }),
      makeNode({
        id: 'node-a1',
        treeId: 'tree-1',
        parentId: 'node-r1',
        anchor: { answerVersionId: 'ans-r1', origin: 'selection', quote: '三次握手' },
        question: '三次握手为什么不能只握手两次？',
        answers: [answer('ans-a1', '两次无法确认双方收发能力。')],
      }),
      makeNode({
        id: 'node-u1',
        treeId: 'tree-1',
        parentId: 'node-r1',
        anchor: { answerVersionId: 'ans-r1', origin: 'selection', quote: '三次握手' },
        question: 'SYN 为什么占用序列号？',
        understanding: 'not_understood',
        answers: [answer('ans-u1', 'SYN 消耗一个序列号。')],
      }),
      makeNode({
        id: 'node-u2',
        treeId: 'tree-1',
        parentId: 'node-r1',
        anchor: { answerVersionId: 'ans-r1', origin: 'selection', quote: '三次握手' },
        question: 'ACK 延迟会怎样？',
        understanding: 'deferred',
        answers: [answer('ans-u2', '延迟确认需要等待。')],
      }),
      makeNode({
        id: 'node-r2',
        treeId: 'tree-2',
        question: 'B+ 树为什么适合范围查询？',
        answers: [answer('ans-r2', '叶子节点形成有序链表。')],
      }),
      makeNode({
        id: 'node-u3',
        treeId: 'tree-2',
        parentId: 'node-r2',
        anchor: { answerVersionId: 'ans-r2', origin: 'selection', quote: '叶子节点' },
        question: 'B+ 树的非叶子节点存什么？',
        understanding: 'deferred',
        answers: [answer('ans-u3', '只存索引键。')],
      }),
      makeNode({
        id: 'node-r3',
        treeId: 'tree-3',
        question: '事务隔离级别如何避免脏读？',
        answers: [answer('ans-r3', '读已提交避免脏读。')],
      }),
    ],
    reviewQuestions: [
      makeQuestion({
        id: 'q-1',
        sourceNodeId: 'node-r1',
        sourceAnswerVersionId: 'ans-r1',
        question: '三次握手为什么需要 SYN 与 ACK？',
        dueOn: TODAY,
      }),
      makeQuestion({
        id: 'q-2',
        sourceNodeId: 'node-r3',
        sourceAnswerVersionId: 'ans-r3',
        question: '隔离级别有哪些？',
        dueOn: '2026-01-09',
      }),
      makeQuestion({
        id: 'q-3',
        sourceNodeId: 'node-r3',
        sourceAnswerVersionId: 'ans-r3',
        question: '读已提交如何实现？',
        dueOn: TODAY,
      }),
      makeQuestion({
        id: 'q-4',
        sourceNodeId: 'node-r3',
        sourceAnswerVersionId: 'ans-r3',
        question: 'B+ 树叶子节点为什么有序？',
        dueOn: TODAY,
      }),
    ],
  })
}

describe('S-001 独立学习入口与学习总览', () => {
  it('显示提问区、全局计数与每棵树的根问题及未解/到期计数', async () => {
    const host = await createSystemHost({ initial: overviewData() })
    const page = await openPage(host, { timeZone: SHANGHAI })

    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    expect(screen.getByRole('heading', { name: '学习总览' })).toBeTruthy()
    expect(screen.getByLabelText('根问题')).toBeTruthy()
    expect(screen.getByTestId('nav-unresolved-count').textContent).toBe('3')
    expect(screen.getByTestId('nav-due-count').textContent).toBe('4')
    expect(screen.getByTestId('overview-unresolved-count').textContent).toBe('3')
    expect(screen.getByTestId('overview-due-count').textContent).toBe('4')

    // 追问树列表位于学习目录抽屉中：默认收起，打开后通过可访问角色读取。
    expect(screen.getByTestId('learning-drawer').hasAttribute('hidden')).toBe(true)
    await clickTestId('nav-toggle')
    expect(screen.getByTestId('nav-toggle').getAttribute('aria-expanded')).toBe('true')
    const treeList = screen.getByTestId('tree-list')
    const items = within(treeList).getAllByRole('listitem')
    expect(items).toHaveLength(3)

    const expected = [
      ['tree-1', '三次握手为什么需要 SYN 与 ACK？', '2', '1'],
      ['tree-2', 'B+ 树为什么适合范围查询？', '1', '0'],
      ['tree-3', '事务隔离级别如何避免脏读？', '0', '3'],
    ] as const
    expected.forEach(([treeId, rootQuestion, unresolved, due], index) => {
      const item = items[index]
      expect(item).toBeTruthy()
      expect(item?.textContent).toContain(rootQuestion)
      expect(within(item as HTMLElement).getByTestId(`tree-unresolved-count-${treeId}`).textContent).toBe(unresolved)
      expect(within(item as HTMLElement).getByTestId(`tree-due-count-${treeId}`).textContent).toBe(due)
    })
    expect(page.state().snapshot?.data.trees).toHaveLength(3)
    await host.close()
  })

  it('按树恢复最后查看节点，无记录时首次打开根节点并支持入口跳转', async () => {
    const host = await createSystemHost({ initial: overviewData() })
    let page = await openPage(host, { timeZone: SHANGHAI })

    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('node')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '三次握手为什么需要 SYN 与 ACK？',
    )

    await clickTestId('tree-node-node-a1')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '三次握手为什么不能只握手两次？',
    )

    await clickTestId('tree-open-tree-2')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      'B+ 树为什么适合范围查询？',
    )

    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '三次握手为什么不能只握手两次？',
    )

    page = await refreshPage(page)
    expect(screen.getByTestId('learning-page').dataset.view).toBe('overview')
    await clickTestId('tree-open-tree-1')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '三次握手为什么不能只握手两次？',
    )
    await clickTestId('tree-open-tree-2')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      'B+ 树为什么适合范围查询？',
    )

    await clickTestId('nav-unresolved')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('unresolved')
    expect(screen.getByTestId('unresolved-list').querySelectorAll('li')).toHaveLength(3)

    await clickTestId('nav-overview')
    await clickTestId('nav-due')
    expect(screen.getByTestId('learning-page').dataset.view).toBe('review-center')
    expect(screen.getByTestId('due-list').querySelectorAll('li')).toHaveLength(4)
    expect(screen.getByTestId('review-queue').querySelectorAll('li')).toHaveLength(4)

    await host.close()
  })
})

describe('S-002 提问、空值校验与根节点创建', () => {
  it('拒绝空白输入、展示生成中、创建并持久化根节点', async () => {
    const host = await createSystemHost()
    const page = await openPage(host)

    const submit = screen.getByTestId('root-question-submit')
    await click(submit, '提交问题')
    expect(screen.getByTestId('root-question-error').textContent).toBe('根问题不能为空。')
    expect(page.state().snapshot?.data.trees).toHaveLength(0)
    expect(host.generation.calls).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(0)

    await typeInto(screen.getByLabelText('根问题'), '   \n\t  ')
    await click(screen.getByTestId('root-question-submit'), '提交问题')
    expect(screen.getByTestId('root-question-error').textContent).toBe('根问题不能为空。')
    expect(host.generation.calls).toHaveLength(0)
    expect(page.state().snapshot?.data.trees).toHaveLength(0)

    const gate = host.generation.hold('answer-initial')
    await typeInto(screen.getByLabelText('根问题'), '为什么 B+ 树适合数据库索引？')
    await click(screen.getByTestId('root-question-submit'), '提交问题')
    await gate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    expect(screen.getByTestId('generation-banner').textContent).toContain('正在生成回答')
    expect(screen.getByTestId('root-question-submit').textContent).toBe('生成中')
    expect(screen.getByTestId('root-question-submit').getAttribute('aria-label')).toBe('开始追问')
    expect(screen.getByTestId('root-question-submit').getAttribute('aria-busy')).toBe('true')
    expect(page.state().snapshot?.data.trees).toHaveLength(0)
    expect(host.generation.calls).toHaveLength(1)
    expect(host.generation.calls[0]?.request).toMatchObject({
      task: 'answer-initial',
      input: { question: '为什么 B+ 树适合数据库索引？' },
    })

    await actAndWait(async () => {
      gate.complete({
        markdown: 'B+TREE_ANS：B+ 树叶子节点有序相连。',
        concepts: [],
        suggestedQuestions: [],
      })
    })

    expect(screen.queryByTestId('generation-banner')).toBeNull()
    expect(screen.getByTestId('node-view')).toBeTruthy()
    expect(screen.getByTestId('answer-markdown').textContent).toContain('B+TREE_ANS')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '为什么 B+ 树适合数据库索引？',
    )
    expect(screen.getByTestId('node-understanding-badge').textContent).toBe('已解答')
    expect(screen.getByTestId('tree-list').querySelectorAll('li')).toHaveLength(1)
    expect(page.state().snapshot?.data.trees).toHaveLength(1)
    expect(page.state().snapshot?.data.nodes).toHaveLength(1)
    expect(screen.getByTestId('node-root-question').textContent).toBe(
      '为什么 B+ 树适合数据库索引？',
    )
    expect((screen.getByTestId('root-question-input') as HTMLTextAreaElement).value).toBe('')
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(1)
    expect(host.requests.filter((item) => item.path.endsWith('/generate'))).toHaveLength(1)

    const treeId = page.state().snapshot?.data.trees[0]?.id
    expect(treeId).toBeTruthy()
    const pageAfterRefresh = await refreshPage(page)
    await clickTestId(`tree-open-${treeId}`)
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      '为什么 B+ 树适合数据库索引？',
    )
    expect(screen.getByTestId('answer-markdown').textContent).toContain('B+TREE_ANS')
    expect(pageAfterRefresh.state().snapshot?.data.trees).toHaveLength(1)
    expect(screen.getByTestId(`tree-item-${treeId}`)).toBeTruthy()

    await host.close()
  })
})

describe('S-031 导航与列表查看不调用 AI 且保留追问输入', () => {
  function navigationData() {
    return dataOf({
      topics: [{ id: 'topic-1', name: '网络', createdAt: '2026-01-01T00:00:00.000Z' }],
      trees: [makeTree('tree-1', 'node-r', 'topic-1')],
      nodes: [
        makeNode({
          id: 'node-r',
          question: 'TCP 如何保证可靠传输？',
          answers: [
            answer('ans-r', 'TCP 通过序列号与确认应答保证可靠传输。DRAFT_ANCHOR_PHRASE', {
              concepts: [],
              suggestedQuestions: [],
            }),
          ],
        }),
        makeNode({
          id: 'node-a',
          parentId: 'node-r',
          anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: '序列号' },
          question: '序列号如何回绕？',
          understanding: 'not_understood',
          answers: [answer('ans-a', '序列号按 2^32 取模回绕。')],
        }),
        makeNode({
          id: 'node-b',
          parentId: 'node-r',
          anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: '确认应答' },
          question: '确认应答有什么代价？',
          answers: [answer('ans-b', '确认应答占用带宽。')],
        }),
        makeNode({
          id: 'node-b1',
          parentId: 'node-b',
          anchor: { answerVersionId: 'ans-b', origin: 'selection', quote: '带宽' },
          question: '延迟确认会增加多大延迟？',
          answers: [answer('ans-b1', '通常增加 40 毫秒。')],
        }),
      ],
      reviewQuestions: [
        makeQuestion({
          id: 'q-1',
          sourceNodeId: 'node-r',
          sourceAnswerVersionId: 'ans-r',
          question: 'TCP 如何保证可靠传输？',
        }),
      ],
    })
  }

  it('切换节点、折叠、返回主线、查看列表与筛选都不生成或提交，并保留追问草稿', async () => {
    const host = await createSystemHost({ initial: navigationData(), now: '2026-01-10T04:00:00.000Z' })
    await openPage(host)

    await clickTestId('tree-open-tree-1')
    const markdown = screen.getByTestId('answer-markdown')
    // 在回答中选中文本并打开追问编辑器，输入草稿但不提交。
    selectAnswerText(markdown, 'DRAFT_ANCHOR_PHRASE')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    expect(screen.getByTestId('followup-editor')).toBeTruthy()
    await typeInto(screen.getByTestId('followup-input'), 'DRAFT_Q')

    const requestsBefore = host.requests.length
    const generateBefore = host.generation.calls.length

    await clickTestId('tree-node-node-a')
    expect(screen.getByTestId('node-current-question').textContent).toBe('序列号如何回绕？')
    expect(screen.queryByTestId('followup-editor')).toBeNull()

    await clickTestId('tree-toggle-node-b')
    expect(screen.queryByTestId('tree-node-item-node-b1')).toBeNull()
    await clickTestId('tree-toggle-node-b')
    expect(screen.getByTestId('tree-node-item-node-b1')).toBeTruthy()

    await click(screen.getByTestId('return-to-root'), '返回主线')
    expect(screen.getByTestId('node-current-question').textContent).toBe(
      'TCP 如何保证可靠传输？',
    )
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe('DRAFT_Q')

    await clickTestId('nav-unresolved')
    expect(screen.getByTestId('unresolved-list').querySelectorAll('li')).toHaveLength(1)
    await clickTestId('nav-due')
    expect(screen.getByTestId('due-list').querySelectorAll('li')).toHaveLength(1)
    await clickTestId('nav-overview')
    await chooseOption(screen.getByTestId('topic-filter'), 'uncategorized')
    expect(screen.getByTestId('tree-list-empty')).toBeTruthy()
    await chooseOption(screen.getByTestId('topic-filter'), 'all')
    expect(screen.getByTestId('tree-list').querySelectorAll('li')).toHaveLength(1)

    await clickTestId('tree-open-tree-1')
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe('DRAFT_Q')
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    expect(host.generation.calls.length).toBe(generateBefore)
    expect(
      host.requests
        .slice(requestsBefore)
        .filter((item) => item.path.endsWith('/generate') || item.path.endsWith('/commit')),
    ).toHaveLength(0)

    // 只有真正提交草稿追问才发起一次生成。
    const gate = host.generation.hold('answer-followup')
    await click(screen.getByTestId('followup-submit'), '提交追问')
    await gate.waitForCall()
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('running')
    expect(host.generation.calls.length).toBe(generateBefore + 1)
    await actAndWait(async () => {
      gate.complete({
        markdown: 'FOLLOWUP_DRAFT_ANS',
        concepts: [],
        suggestedQuestions: [],
      })
    })
    expect(screen.getByTestId('node-current-question').textContent).toBe('DRAFT_Q')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('FOLLOWUP_DRAFT_ANS')
    expect(pageTreeCount()).toBe(1)

    await host.close()
  })
})

function pageTreeCount(): number {
  return screen.getByTestId('tree-list').querySelectorAll(':scope > li').length
}
