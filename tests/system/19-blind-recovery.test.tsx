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
  click,
  clickTestId,
  openPage,
  screen,
  waitUntil,
  within,
} from './support/harness'

installConsoleGuard()

function blindData() {
  const trees = []
  const nodes = []
  const reviewQuestions = []
  for (const index of [1, 2, 3]) {
    trees.push(makeTree(`tree-${index}`, `node-${index}`))
    nodes.push(
      makeNode({
        id: `node-${index}`,
        treeId: `tree-${index}`,
        question: `SRC_${index} 问题`,
        answers: [answer(`ans-${index}`, `ANSWER_${index}：回答正文。`)],
      }),
    )
    reviewQuestions.push(
      makeQuestion({
        id: `q-${index}`,
        sourceNodeId: `node-${index}`,
        sourceAnswerVersionId: `ans-${index}`,
        question: `Q${index} 盲测题`,
        referenceAnswer: `REF_${index}`,
        explanation: `EXP_${index}`,
        dueOn: index === 1 ? TODAY : `2026-01-${String(10 + index).padStart(2, '0')}`,
      }),
    )
  }
  return dataOf({ trees, nodes, reviewQuestions })
}

async function startBlindWithThree(): Promise<void> {
  await clickTestId('nav-blind-start')
  for (const index of [1, 2, 3]) {
    await click(screen.getByTestId(`blind-checkbox-q-${index}`), `第 ${index} 题复选框`)
  }
  await clickTestId('blind-start')
  expect(screen.getByTestId('blind-session-view')).toBeTruthy()
  expect(screen.getByTestId('blind-progress').textContent).toContain('1/3')
}

async function answerAllThree(): Promise<void> {
  await clickTestId('blind-correct')
  await clickTestId('blind-incorrect')
  await clickTestId('blind-correct')
}

async function dismissFailedWrite(): Promise<void> {
  await waitUntil(() => {
    expect(screen.getByTestId('write-banner').dataset.status).toBe('failed')
  })
  await click(
    within(screen.getByTestId('write-banner')).getByRole('button', { name: '关闭保存提示' }),
    '关闭保存提示',
  )
  await waitUntil(() => {
    expect(screen.queryByTestId('write-banner')).toBeNull()
  })
}

describe('补充回归：盲测保存失败后清理残留会话并可重新选测', () => {
  it('保存失败关闭提示后返回总览清理已完成会话与选择，重新开始盲测可正常保存', async () => {
    const host = await createSystemHost({ initial: blindData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await startBlindWithThree()

    host.storage.failNextPut('before-write')
    await answerAllThree()
    await waitUntil(() => {
      expect(screen.getByTestId('blind-local-save-note').textContent).toContain('保存失败')
    })
    expect(screen.getByTestId('blind-session-view').getAttribute('data-completed')).toBe('true')
    expect(page.state().blindSession?.completed).toBe(true)
    expect(host.snapshot(SHANGHAI).data.blindTests).toHaveLength(0)
    expect(host.requests.filter((item) => item.path.endsWith('/commit'))).toHaveLength(1)

    await dismissFailedWrite()
    expect(page.state().blindSession?.completed).toBe(true)

    await clickTestId('blind-back')
    await waitUntil(() => {
      expect(screen.getByTestId('overview-view')).toBeTruthy()
    })
    expect(page.state().view).toBe('overview')
    expect(page.state().blindSession).toBeNull()
    expect(page.state().blindSelection).toEqual([])
    expect(screen.getByTestId('home-tree-list')).toBeTruthy()

    // 再次开始盲测：可以重新选择题目并进入会话，不再被旧的已完成会话阻塞。
    await clickTestId('nav-blind-start')
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('0')
    for (const index of [1, 2, 3]) {
      await click(screen.getByTestId(`blind-checkbox-q-${index}`), `第 ${index} 题复选框`)
    }
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('3')
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-session-view')).toBeTruthy()
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/3')

    await clickTestId('blind-correct')
    await clickTestId('blind-correct')
    await clickTestId('blind-correct')
    await waitUntil(() => {
      expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    })
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('3')
    const blindTests = host.snapshot(SHANGHAI).data.blindTests
    expect(blindTests).toHaveLength(1)
    expect(blindTests[0]?.items).toEqual([
      { questionId: 'q-1', correct: true },
      { questionId: 'q-2', correct: true },
      { questionId: 'q-3', correct: true },
    ])
    expect(page.state().blindSession).toBeNull()
    expect(page.state().blindSelection).toEqual([])

    await host.close()
  })

  it('openBlindSelect 清理残留的已完成盲测会话与选择，可直接重新选测并保存', async () => {
    const host = await createSystemHost({ initial: blindData(), now: '2026-01-10T04:00:00.000Z' })
    const page = await openPage(host, { timeZone: SHANGHAI })
    await startBlindWithThree()
    host.storage.failNextPut('before-write')
    await answerAllThree()
    await dismissFailedWrite()
    expect(page.state().blindSession?.completed).toBe(true)

    await actAndWait(async () => {
      page.actions.openBlindSelect()
    })
    expect(screen.getByTestId('blind-select-view')).toBeTruthy()
    expect(page.state().view).toBe('blind-select')
    expect(page.state().blindSession).toBeNull()
    expect(page.state().blindSelection).toEqual([])
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('0')

    for (const index of [1, 2, 3]) {
      await click(screen.getByTestId(`blind-checkbox-q-${index}`), `第 ${index} 题复选框`)
    }
    expect(screen.getByTestId('blind-selection-count').textContent).toContain('3')
    await clickTestId('blind-start')
    expect(screen.getByTestId('blind-progress').textContent).toContain('1/3')
    await clickTestId('blind-correct')
    await clickTestId('blind-correct')
    await clickTestId('blind-incorrect')
    await waitUntil(() => {
      expect(screen.getByTestId('blind-result-view')).toBeTruthy()
    })
    expect(screen.getByTestId('blind-correct-count').textContent).toBe('2')
    expect(host.snapshot(SHANGHAI).data.blindTests).toHaveLength(1)

    await host.close()
  })
})
