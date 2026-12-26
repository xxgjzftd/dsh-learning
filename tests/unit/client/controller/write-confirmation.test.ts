import { describe, expect, it } from 'vitest'
import { LearningApi, type FetchLike } from '../../../../src/client/api'
import { LearningController } from '../../../../src/client/controller'
import { applyMutation, type LearningData, type Mutation } from '../../../../src/shared'
import { createRichData, makeContext } from '../../support/fixtures'

interface FakeHostOptions {
  /** 写入已经在服务端生效，但响应丢失。 */
  applyBeforeFailure: boolean
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

function createHarness(options: FakeHostOptions) {
  let data: LearningData = createRichData()
  let revision = 1
  const commitBodies: Array<{
    expectedRevision: number
    requestId: string
    mutation: Mutation
    timeZone: string
  }> = []

  const fetchImpl: FetchLike = async (input, init) => {
    if (input.endsWith('/query')) {
      return jsonResponse({
        ok: true,
        data: {
          revision,
          today: '2026-01-10',
          timeZone: 'Asia/Shanghai',
          data,
        },
      })
    }
    if (input.endsWith('/commit')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        expectedRevision: number
        requestId: string
        mutation: Mutation
        timeZone: string
      }
      commitBodies.push(body)
      if (options.applyBeforeFailure) {
        data = applyMutation(data, body.mutation, makeContext()).data
        revision += 1
      }
      // 模拟响应丢失。LearningApi 归一化成可重试的 network 错误，写队列据此进入
      // unknown。确认阶段再查询服务端快照与 baseline 对账。
      throw new TypeError('connection reset')
    }
    throw new Error(`unexpected request: ${input}`)
  }

  const controller = new LearningController({
    api: new LearningApi({ fetch: fetchImpl, timeZone: () => 'Asia/Shanghai' }),
    lastViewedStore: null,
    autoLoad: false,
    refreshOnWindowFocus: false,
    refreshAtDayBoundary: false,
    window: null,
    document: null,
    now: () => new Date('2026-01-10T04:00:00.000Z'),
    requestId: () => 'request-1',
  })

  return { controller, commitBodies }
}

const MUTATION: Mutation = {
  type: 'set-understanding',
  nodeId: 'node-1',
  understanding: 'understood',
}

describe('controller confirmWrite after an unknown write outcome', () => {
  it('finishes the write when the refreshed snapshot proves it was applied', async () => {
    const { controller, commitBodies } = createHarness({ applyBeforeFailure: true })
    try {
      await controller.load()
      const outcome = await controller.commit(MUTATION)
      expect(outcome).toMatchObject({ ok: false, unknown: true })
      expect(controller.getState().write?.status).toBe('unknown')
      expect(controller.getState().snapshot?.revision).toBe(1)

      await controller.confirmWrite()

      expect(controller.getState().write).toBeNull()
      expect(controller.getState().snapshot?.revision).toBe(2)
      expect(
        controller.getState().snapshot?.data.nodes.find((node) => node.id === 'node-1')
          ?.understanding,
      ).toBe('understood')
      expect(commitBodies).toHaveLength(1)
      expect(commitBodies[0]).toMatchObject({
        expectedRevision: 1,
        requestId: 'request-1',
        mutation: MUTATION,
      })
    } finally {
      controller.dispose()
    }
  })

  it('keeps a retryable failure when the refreshed snapshot proves it was not applied', async () => {
    const { controller } = createHarness({ applyBeforeFailure: false })
    try {
      await controller.load()
      const outcome = await controller.commit(MUTATION)
      expect(outcome).toMatchObject({ ok: false, unknown: true })
      expect(controller.getState().write?.status).toBe('unknown')

      await controller.confirmWrite()

      const state = controller.getState()
      expect(state.write?.status).toBe('failed')
      expect(state.write?.mutation).toEqual(MUTATION)
      expect(state.write?.error).toMatchObject({
        code: 'STORAGE_FAILED',
        retryable: true,
        message: '查询确认：本次保存尚未写入，可重试。',
      })
      expect(state.snapshot?.revision).toBe(1)
      expect(
        state.snapshot?.data.nodes.find((node) => node.id === 'node-1')?.understanding,
      ).toBe('answered')
    } finally {
      controller.dispose()
    }
  })
})
