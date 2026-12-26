import { describe, expect, it } from 'vitest'
import { LearningApi, type FetchLike } from '../../../../src/client/api'
import { LearningController } from '../../../../src/client/controller'
import { applyMutation, type LearningData, type Mutation } from '../../../../src/shared'
import { createRichData, makeContext } from '../../support/fixtures'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('controller write conflict recovery', () => {
  it('refreshes once, then retries with a new revision and request id', async () => {
    let data: LearningData = createRichData()
    let revision = 1
    let conflicted = false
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
        if (!conflicted) {
          conflicted = true
          // 另一标签页先写入。服务端 revision 变为 2，本次请求携带的 revision 1 已过期。
          data = applyMutation(
            data,
            { type: 'set-understanding', nodeId: 'node-1', understanding: 'deferred' },
            makeContext(),
          ).data
          revision = 2
          return jsonResponse(
            {
              ok: false,
              error: {
                code: 'REVISION_CONFLICT',
                message: '数据已被其他操作更新，请刷新后重试。',
                retryable: false,
                details: { currentRevision: revision },
              },
            },
            409,
          )
        }
        const outcome = applyMutation(data, body.mutation, makeContext())
        data = outcome.data
        revision += 1
        return jsonResponse({
          ok: true,
          data: {
            snapshot: {
              revision,
              today: '2026-01-10',
              timeZone: 'Asia/Shanghai',
              data,
            },
            result: outcome.result,
          },
        })
      }
      throw new Error(`unexpected request: ${input}`)
    }

    let requestCounter = 0
    const controller = new LearningController({
      api: new LearningApi({ fetch: fetchImpl, timeZone: () => 'Asia/Shanghai' }),
      lastViewedStore: null,
      autoLoad: false,
      refreshOnWindowFocus: false,
      refreshAtDayBoundary: false,
      window: null,
      document: null,
      now: () => new Date('2026-01-10T04:00:00.000Z'),
      requestId: () => `request-${(requestCounter += 1)}`,
    })

    try {
      await controller.load()
      const outcome = await controller.commit({
        type: 'set-understanding',
        nodeId: 'node-1',
        understanding: 'understood',
      })

      expect(outcome).toMatchObject({ ok: true })
      expect(commitBodies).toHaveLength(2)
      expect(commitBodies[0]).toMatchObject({ expectedRevision: 1, requestId: 'request-1' })
      expect(commitBodies[1]).toMatchObject({ expectedRevision: 2, requestId: 'request-2' })
      expect(controller.getState().write).toBeNull()
      expect(controller.getState().snapshot?.revision).toBe(3)
      expect(
        controller.getState().snapshot?.data.nodes.find((node) => node.id === 'node-1')
          ?.understanding,
      ).toBe('understood')
    } finally {
      controller.dispose()
    }
  })
})
