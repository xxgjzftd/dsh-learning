import { describe, expect, it } from 'vitest'
import {
  answer,
  dataOf,
  makeNode,
  makeQuestion,
  makeTree,
} from './support/data'
import { createSystemHost } from './support/fake-host'
import { installConsoleGuard } from './support/console'
import {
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

function failureFixture() {
  return dataOf({
    trees: [makeTree('tree-1', 'node-r')],
    nodes: [
      makeNode({
        id: 'node-r',
        question: 'R 问题：生成失败恢复',
        answers: [answer('ans-r', 'R 回答：FAIL_ANCHOR 可以选中追问。')],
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
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'FAIL_ANCHOR' },
        question: 'C 问题',
        understanding: 'understood',
        answers: [answer('ans-c', 'C_ACTIVE：C 的回答。')],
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
        anchor: { answerVersionId: 'ans-r', origin: 'selection', quote: 'FAIL_ANCHOR' },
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
        dueOn: '2026-01-12',
        createdAt: '2026-01-07T04:00:00.000Z',
      }),
    ],
  })
}

function bannerButton(name: string): HTMLElement {
  return within(screen.getByTestId('generation-banner')).getByRole('button', { name })
}

describe('S-030 生成失败、可读错误与重试', () => {
  it('追问/摘要/复习草稿/复述失败后保留输入与旧数据，可重试成功；MODEL_NOT_CONFIGURED 不提供重试', async () => {
    const host = await createSystemHost({
      initial: failureFixture(),
      now: '2026-01-10T04:00:00.000Z',
    })
    const page = await openPage(host)

    // 1. 追问失败：可读错误与重试，不新增子节点，锚点与输入保留。
    await clickTestId('nav-threads')
    await clickTestId('tree-open-tree-1')
    const nodesBefore = page.state().snapshot?.data.nodes.length as number
    selectAnswerText(screen.getByTestId('answer-markdown'), 'FAIL_ANCHOR')
    await click(screen.getByRole('button', { name: '追问' }), '追问')
    await typeInto(screen.getByTestId('followup-input'), 'FAIL_Q')
    host.generation.fail('answer-followup', 'MODEL_OUTPUT_INVALID', {
      message: '模型输出未通过校验，请重试。',
    })
    await clickTestId('followup-submit')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    expect(screen.getByTestId('generation-banner').dataset.task).toBe('answer-followup')
    expect(screen.getByTestId('generation-error').textContent).toContain('失败')
    expect(screen.getByTestId('generation-error').textContent).toContain('校验')
    expect(screen.getByTestId('generation-banner').textContent).toContain('重试')
    expect(screen.getByTestId('generation-banner').textContent).not.toContain('RAW_OUTPUT_SECRET')
    expect(screen.getByTestId('generation-error').textContent).not.toContain('at ')
    expect(screen.getByTestId('generation-error').textContent).not.toContain('PROVIDER_SECRET')
    expect(page.state().snapshot?.data.nodes).toHaveLength(nodesBefore)
    expect(screen.getByTestId('answer-markdown').textContent).toContain('FAIL_ANCHOR')
    expect(screen.getByTestId('followup-anchor-quote').textContent).toBe('FAIL_ANCHOR')
    expect((screen.getByTestId('followup-input') as HTMLTextAreaElement).value).toBe('FAIL_Q')
    expect(document.body.textContent ?? '').not.toContain('RAW_OUTPUT_SECRET')

    // 2. 重试成功：只新增 1 个子节点，回答使用用户输入的问题。
    host.generation.reply('answer-followup', {
      markdown: 'FAIL_RETRY_ANS：重试后的回答。',
      concepts: [],
      suggestedQuestions: [],
    })
    await click(bannerButton('重试'), '重试追问')
    await waitUntil(() => {
      expect(page.state().snapshot?.data.nodes).toHaveLength(nodesBefore + 1)
    })
    expect(screen.getByTestId('node-current-question').textContent).toBe('FAIL_Q')
    expect(screen.getByTestId('answer-markdown').textContent).toContain('FAIL_RETRY_ANS')
    expect(host.generation.callsFor('answer-followup')).toHaveLength(2)

    // 3. 摘要失败：可读错误与重试，不新增摘要。重试后仅显示可编辑草稿，取消不写入。
    await clickTestId('tree-node-node-c')
    host.generation.fail('summary-draft', 'MODEL_FAILED', { message: '模型服务暂时不可用，请重试。' })
    await clickTestId('summary-button')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    expect(bannerButton('重试')).toBeTruthy()
    expect(screen.queryByTestId('summary-draft')).toBeNull()
    const rootSupplements = () =>
      page.state().snapshot?.data.nodes.find((node) => node.id === 'node-r')?.supplements
    expect(rootSupplements()).toHaveLength(1)
    expect(rootSupplements()?.[0]?.text).toBe('SUPP_EXISTING')
    host.generation.reply('summary-draft', { text: 'FAIL_SUMMARY_DRAFT' })
    await click(bannerButton('重试'), '重试摘要')
    await waitUntil(() => {
      expect(screen.getByTestId('summary-draft')).toBeTruthy()
    })
    expect((screen.getByTestId('summary-input') as HTMLTextAreaElement).value).toBe(
      'FAIL_SUMMARY_DRAFT',
    )
    await clickTestId('summary-cancel')
    expect(rootSupplements()).toHaveLength(1)
    expect(rootSupplements()?.[0]?.text).toBe('SUPP_EXISTING')

    // 4. 复习问题草稿失败：不新增问题，Q_EXISTING 与已加入复习保留。重试后显示草稿，取消不写入。
    host.generation.fail('review-draft', 'MODEL_FAILED', { message: '模型服务暂时不可用，请重试。' })
    await clickTestId('review-question-button')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    expect(screen.queryByTestId('review-draft')).toBeNull()
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(1)
    expect(page.state().snapshot?.data.reviewQuestions[0]?.id).toBe('q-existing')
    expect(screen.getByTestId('added-to-review')).toBeTruthy()
    host.generation.reply('review-draft', {
      question: 'FAIL_REVIEW_DRAFT',
      referenceAnswer: 'FAIL_REF',
      explanation: 'FAIL_EXP',
    })
    await click(bannerButton('重试'), '重试复习问题草稿')
    await waitUntil(() => {
      expect(screen.getByTestId('review-draft')).toBeTruthy()
    })
    expect((screen.getByTestId('review-question-input') as HTMLTextAreaElement).value).toBe(
      'FAIL_REVIEW_DRAFT',
    )
    await clickTestId('review-cancel')
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(1)

    // 5. 复述提供方失败：不展示结论、不保存新记录，旧复述与状态保留，讲解输入保留。重试保存新评判。
    await clickTestId('retell-button')
    await typeInto(screen.getByTestId('retell-input'), 'EXPL_FAIL')
    host.generation.fail('retell-evaluate', 'MODEL_FAILED', {
      message: '模型服务暂时不可用，请重试。',
    })
    await clickTestId('retell-submit')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    expect(screen.getByTestId('generation-error').textContent).not.toContain('PROVIDER_SECRET')
    expect(screen.getByTestId('generation-error').textContent).not.toContain('stack')
    expect(screen.queryByTestId('retell-verdict')).toBeNull()
    expect(screen.queryByTestId('retell-result')).toBeNull()
    expect(screen.getByTestId('retell-hidden-view')).toBeTruthy()
    const nodeC = () => page.state().snapshot?.data.nodes.find((node) => node.id === 'node-c')
    expect(nodeC()?.retell?.explanation).toBe('EXISTING_RETELL')
    expect(nodeC()?.understanding).toBe('understood')
    expect((screen.getByTestId('retell-input') as HTMLTextAreaElement).value).toBe('EXPL_FAIL')
    host.generation.reply('retell-evaluate', {
      verdict: 'partially_correct',
      basis: 'FAIL_RETRY_BASIS',
      issues: [{ kind: 'omission', detail: 'FAIL_RETRY_OMISSION' }],
      insufficientEvidence: false,
    })
    await click(bannerButton('重试'), '重试复述评判')
    await waitUntil(() => {
      expect(screen.getByTestId('retell-verdict').textContent).toBe('部分正确')
    })
    expect(screen.getByTestId('retell-basis').textContent).toBe('FAIL_RETRY_BASIS')
    expect(screen.getByTestId('retell-omissions').textContent).toContain('FAIL_RETRY_OMISSION')
    expect(nodeC()?.retell?.explanation).toBe('EXPL_FAIL')
    expect(nodeC()?.understanding).toBe('understood')
    await clickTestId('retell-exit')
    expect(screen.getByTestId('retell-record').textContent).toContain('EXPL_FAIL')

    // 6. 默认模型不可用：非重试错误，显示检查 DSH 模型设置的指引，不提供重试。
    host.generation.fail('summary-draft', 'MODEL_NOT_CONFIGURED')
    await clickTestId('summary-button')
    expect(screen.getByTestId('generation-banner').dataset.phase).toBe('failed')
    expect(screen.getByTestId('generation-banner').textContent).toContain('DSH 模型设置')
    expect(within(screen.getByTestId('generation-banner')).queryByRole('button', { name: '重试' })).toBeNull()
    expect(screen.getByTestId('generation-banner').textContent).toContain('关闭生成提示')
    expect(screen.queryByTestId('summary-draft')).toBeNull()
    expect(rootSupplements()).toHaveLength(1)

    // 恢复默认模型（夹具切换，不是用户操作）后再次点击生成摘要成功显示草稿。
    host.generation.reply('summary-draft', { text: 'RECOVERED_SUMMARY' })
    await clickTestId('summary-button')
    await waitUntil(() => {
      expect(screen.getByTestId('summary-draft')).toBeTruthy()
    })
    expect((screen.getByTestId('summary-input') as HTMLTextAreaElement).value).toBe(
      'RECOVERED_SUMMARY',
    )
    expect(screen.queryByTestId('generation-banner')).toBeNull()
    await clickTestId('summary-cancel')

    // 全流程没有产生非法保存：节点 4 个、复习问题 1 条、根补充 1 条。
    expect(page.state().snapshot?.data.trees).toHaveLength(1)
    expect(page.state().snapshot?.data.nodes).toHaveLength(nodesBefore + 1)
    expect(page.state().snapshot?.data.reviewQuestions).toHaveLength(1)
    expect(rootSupplements()).toHaveLength(1)
    expect(host.generation.callsFor('answer-followup')).toHaveLength(2)
    expect(host.generation.callsFor('summary-draft')).toHaveLength(4)
    expect(host.generation.callsFor('review-draft')).toHaveLength(2)
    expect(host.generation.callsFor('retell-evaluate')).toHaveLength(2)

    await host.close()
  })
})
