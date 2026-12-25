import { describe, expect, it } from 'vitest'
import {
  DATA_BUDGET_BYTES,
  LearningDomainError,
  MAX_RECENT_REQUESTS,
  createEmptyLearningData,
  createEmptyLearningState,
  type LearningData,
  type LearningSnapshot,
  type LearningState,
  type Mutation,
} from '../../../../src/shared'
import {
  createLearningStore,
  type LearningClock,
  type LearningStore,
} from '../../../../src/host/learning'
import {
  NOW,
  SHANGHAI,
  TODAY,
  LOS_ANGELES,
  createIds,
  createRichData,
  expectDomainError,
  makeDraft,
} from '../../support/fixtures'
import { FakeStorage } from '../../support/fake-storage'

function createStore(
  storage: FakeStorage,
  ids: string[] = [],
  clock: LearningClock = () => NOW,
): LearningStore {
  return createLearningStore({ storageDomain: storage, clock, ids: createIds(...ids) })
}

async function expectRejected(
  promise: Promise<unknown>,
  code: string,
): Promise<LearningDomainError> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(LearningDomainError)
    const domainError = error as LearningDomainError
    expect(domainError.code).toBe(code)
    return domainError
  }
  throw new Error(`预期拒绝为 ${code}，但调用成功。`)
}

function rootMutation(question = '问题？'): Mutation {
  return { type: 'create-root', question, answer: makeDraft() }
}

function topicMutation(name = '主题'): Mutation {
  return { type: 'create-topic', name }
}

function snapshotOf(data: LearningData, revision: number): LearningSnapshot {
  return { revision, data, today: TODAY, timeZone: SHANGHAI }
}

function persistedState(storage: FakeStorage): LearningState {
  const state = storage.state()
  if (state === undefined) {
    throw new Error('测试预期存储中存在 main 记录。')
  }
  return state
}

describe('LearningStore open', () => {
  it('starts from revision 0 empty state without writing when no record exists', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)

    await store.open()

    expect(store.snapshot(SHANGHAI)).toEqual({
      revision: 0,
      data: createEmptyLearningData(),
      today: TODAY,
      timeZone: SHANGHAI,
    })
    expect(storage.putCalls).toBe(0)
    expect(storage.persisted).toBeUndefined()
    expect(storage.openCalls).toBe(1)
    expect(storage.openedSpecs[0]).toMatchObject({
      name: 'dsh_learning',
      version: 1,
      layout: 'single',
    })
    expect(storage.openedSpecs[0]?.tables.state.valueSchema).toBeDefined()
  })

  it('loads and validates an existing state without exposing receipts in the snapshot', async () => {
    const data = createRichData()
    const state: LearningState = {
      revision: 4,
      data,
      recentRequests: [
        { requestId: 'req-old', requestHash: 'hash-old', result: { topicId: 'topic-1' }, revision: 4 },
      ],
    }
    const storage = new FakeStorage(state)
    const store = createStore(storage)

    await store.open()

    const snapshot = store.snapshot(SHANGHAI)
    expect(snapshot).toEqual({ revision: 4, data, today: TODAY, timeZone: SHANGHAI })
    expect(Object.keys(snapshot).sort()).toEqual(['data', 'revision', 'timeZone', 'today'])
    expect(snapshot).not.toHaveProperty('recentRequests')
    expect(storage.putCalls).toBe(0)
  })

  it('opens once when open is called concurrently or repeatedly', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)

    await Promise.all([store.open(), store.open()])
    await store.open()

    expect(storage.openCalls).toBe(1)
  })

  it('rejects a corrupt stored record with STORAGE_UNAVAILABLE and leaves it untouched', async () => {
    const corrupt = {
      revision: 2,
      data: { ...createRichData(), nodes: 'not-an-array' },
      recentRequests: [],
    }
    const storage = new FakeStorage(corrupt)
    const store = createStore(storage)

    const error = await expectRejected(store.open(), 'STORAGE_UNAVAILABLE')

    expect(error.details?.issues?.length).toBeGreaterThan(0)
    expect(storage.putCalls).toBe(0)
    expect(storage.state()).toEqual(corrupt)
    expectDomainError(() => store.snapshot(SHANGHAI), 'STORAGE_UNAVAILABLE')

    storage.persisted = {
      revision: 2,
      data: createRichData(),
      recentRequests: [],
    }
    await store.open()
    expect(store.snapshot(SHANGHAI).revision).toBe(2)
  })

  it('rejects invalid cross-entity data stored on disk', async () => {
    const data = createRichData()
    data.nodes[0]!.treeId = 'tree-missing'
    const storage = new FakeStorage({ revision: 1, data, recentRequests: [] })
    const store = createStore(storage)

    const error = await expectRejected(store.open(), 'STORAGE_UNAVAILABLE')

    expect(
      error.details?.issues?.some((issue) => issue.path === 'data.nodes[0].treeId'),
    ).toBe(true)
    expect(storage.putCalls).toBe(0)
  })

  it('reports STORAGE_UNAVAILABLE when the storage domain cannot open', async () => {
    const storage = new FakeStorage()
    storage.failNextOpen()
    const store = createStore(storage)

    await expectRejected(store.open(), 'STORAGE_UNAVAILABLE')
    expectDomainError(() => store.snapshot(SHANGHAI), 'STORAGE_UNAVAILABLE')

    await store.open()
    expect(store.snapshot(SHANGHAI).revision).toBe(0)
  })

  it('reports STORAGE_UNAVAILABLE when the stored record cannot be read and closes the handle', async () => {
    const storage = new FakeStorage()
    storage.failNextGet()
    const store = createStore(storage)

    await expectRejected(store.open(), 'STORAGE_UNAVAILABLE')
    expect(storage.closeCalls).toBe(1)

    await store.open()
    expect(store.snapshot(SHANGHAI).revision).toBe(0)
  })

  it('rejects snapshot before open and for an invalid time zone', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)

    expectDomainError(() => store.snapshot(SHANGHAI), 'STORAGE_UNAVAILABLE')
    await store.open()
    expectDomainError(() => store.snapshot('Mars/Olympus'), 'BAD_REQUEST')
  })

  it('computes today from the injected clock and requested time zone', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()

    expect(store.snapshot(SHANGHAI).today).toBe('2026-01-10')
    expect(store.snapshot(LOS_ANGELES).today).toBe('2026-01-09')
    expect(store.snapshot(LOS_ANGELES).timeZone).toBe(LOS_ANGELES)
  })

  it('returns a deep copy of data that callers cannot mutate in the store', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()

    const snapshot = store.snapshot(SHANGHAI)
    snapshot.data.topics.push({
      id: 'topic-mutated',
      name: '外部修改',
      createdAt: NOW,
    })

    expect(store.snapshot(SHANGHAI).data.topics).toEqual([])
  })

  it('reports INTERNAL when the clock returns an invalid instant', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, [], () => 'not-a-date')
    await store.open()

    expectDomainError(() => store.snapshot(SHANGHAI), 'INTERNAL')
    await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: topicMutation(),
      }),
      'INTERNAL',
    )
    expect(storage.putCalls).toBe(0)
  })
})

describe('LearningStore close', () => {
  it('rejects snapshot and new writes after close and can reopen persisted data', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1'])
    await store.open()
    await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })

    await store.close()

    expectDomainError(() => store.snapshot(SHANGHAI), 'STORAGE_UNAVAILABLE')
    await expectRejected(
      store.commit({
        expectedRevision: 1,
        requestId: 'req-2',
        timeZone: SHANGHAI,
        mutation: topicMutation('另一个主题'),
      }),
      'STORAGE_UNAVAILABLE',
    )
    expect(storage.closeCalls).toBe(1)

    await store.open()
    expect(store.snapshot(SHANGHAI).revision).toBe(1)
    expect(store.snapshot(SHANGHAI).data.topics.map((topic) => topic.id)).toEqual(['topic-1'])
  })

  it('waits for queued writes before closing', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1'])
    await store.open()

    const committing = store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })
    const closing = store.close()

    await closing
    await committing

    expect(persistedState(storage).revision).toBe(1)
    expect(persistedState(storage).data.topics).toHaveLength(1)
  })

  it('can be called twice without closing the handle twice', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()

    await Promise.all([store.close(), store.close()])
    await store.close()

    expect(storage.closeCalls).toBe(1)
  })
})

describe('LearningStore commit', () => {
  it('applies a mutation, increments revision and stores a hashed receipt', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['tree-1', 'node-1', 'answer-1'])
    await store.open()

    const outcome = await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: rootMutation('TCP 如何保证可靠传输？'),
    })

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-1',
      answerVersionId: 'answer-1',
    })
    expect(outcome.snapshot).toEqual({
      revision: 1,
      data: {
        ...createEmptyLearningData(),
        trees: [{ id: 'tree-1', topicId: null, rootNodeId: 'node-1', createdAt: NOW }],
        nodes: [
          {
            id: 'node-1',
            treeId: 'tree-1',
            parentId: null,
            anchor: null,
            question: 'TCP 如何保证可靠传输？',
            understanding: 'answered',
            answers: [
              {
                id: 'answer-1',
                kind: 'initial',
                markdown: makeDraft().markdown,
                concepts: makeDraft().concepts,
                suggestedQuestions: makeDraft().suggestedQuestions,
                diagrams: [],
                createdAt: NOW,
              },
            ],
            activeAnswerVersionId: 'answer-1',
            supplements: [],
            retell: null,
            createdAt: NOW,
          },
        ],
      },
      today: TODAY,
      timeZone: SHANGHAI,
    })
    const state = persistedState(storage)
    expect(state.revision).toBe(1)
    expect(state.recentRequests).toHaveLength(1)
    expect(state.recentRequests[0]).toMatchObject({
      requestId: 'req-1',
      result: outcome.result,
      revision: 1,
    })
    expect(state.recentRequests[0]?.requestHash).toMatch(/^[0-9a-f]{64}$/)
    expect(storage.putCalls).toBe(1)
    expect(store.snapshot(SHANGHAI).data).toEqual(outcome.snapshot.data)
  })

  it('increments revision on each successful commit and appends receipts in order', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1', 'topic-2'])
    await store.open()

    const first = await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation('主题一'),
    })
    const second = await store.commit({
      expectedRevision: 1,
      requestId: 'req-2',
      timeZone: SHANGHAI,
      mutation: topicMutation('主题二'),
    })

    expect(first.snapshot.revision).toBe(1)
    expect(second.snapshot.revision).toBe(2)
    expect(second.snapshot.data.topics.map((topic) => topic.name)).toEqual(['主题一', '主题二'])
    expect(persistedState(storage).recentRequests.map((receipt) => receipt.requestId)).toEqual([
      'req-1',
      'req-2',
    ])
    expect(persistedState(storage).recentRequests.map((receipt) => receipt.revision)).toEqual([1, 2])
  })

  it('replays an identical request idempotently without writing again', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['tree-1', 'node-1', 'answer-1'])
    await store.open()
    const request = {
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: rootMutation(),
    } as const
    const first = await store.commit(request)

    const replay = await store.commit(request)

    expect(replay.result).toEqual(first.result)
    expect(replay.snapshot.revision).toBe(1)
    expect(replay.snapshot.data).toEqual(first.snapshot.data)
    expect(storage.putCalls).toBe(1)
    expect(persistedState(storage).recentRequests).toHaveLength(1)
  })

  it('replays the original result with the current snapshot after later writes', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['tree-1', 'node-1', 'answer-1', 'topic-1'])
    await store.open()
    const original = {
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: rootMutation(),
    } as const
    const first = await store.commit(original)
    await store.commit({
      expectedRevision: 1,
      requestId: 'req-2',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })

    const replay = await store.commit(original)

    expect(replay.result).toEqual(first.result)
    expect(replay.snapshot.revision).toBe(2)
    expect(replay.snapshot.data.topics).toHaveLength(1)
    expect(storage.putCalls).toBe(2)
  })

  it('rejects reuse of a request ID with a different mutation or time zone', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1'])
    await store.open()
    await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation('主题一'),
    })

    await expectRejected(
      store.commit({
        expectedRevision: 1,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: topicMutation('不同主题'),
      }),
      'IDEMPOTENCY_KEY_REUSED',
    )
    await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: LOS_ANGELES,
        mutation: topicMutation('主题一'),
      }),
      'IDEMPOTENCY_KEY_REUSED',
    )
    await expectRejected(
      store.commit({
        expectedRevision: 1,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: topicMutation('主题一'),
      }),
      'IDEMPOTENCY_KEY_REUSED',
    )
    expect(storage.putCalls).toBe(1)
  })

  it('hashes the same request identically across stores and covers the time zone', async () => {
    const commitOnce = async (timeZone: string): Promise<string> => {
      const storage = new FakeStorage()
      const store = createStore(storage, ['tree-1', 'node-1', 'answer-1'])
      await store.open()
      await store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone,
        mutation: rootMutation(),
      })
      return persistedState(storage).recentRequests[0]!.requestHash
    }

    const first = await commitOnce(SHANGHAI)
    const second = await commitOnce(SHANGHAI)
    const otherZone = await commitOnce(LOS_ANGELES)

    expect(first).toBe(second)
    expect(first).not.toBe(otherZone)
  })

  it('rejects a stale expected revision with REVISION_CONFLICT and currentRevision', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1', 'topic-2'])
    await store.open()
    await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })

    const error = await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-2',
        timeZone: SHANGHAI,
        mutation: topicMutation('主题二'),
      }),
      'REVISION_CONFLICT',
    )

    expect(error.details).toEqual({ currentRevision: 1 })
    expect(error.retryable).toBe(false)
    expect(storage.putCalls).toBe(1)
    expect(persistedState(storage).recentRequests).toHaveLength(1)
  })

  it('rejects an invalid request envelope as BAD_REQUEST without writing', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()

    const invalidTimeZone = await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: 'Mars/Olympus',
        mutation: topicMutation(),
      }),
      'BAD_REQUEST',
    )
    await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: '   ',
        timeZone: SHANGHAI,
        mutation: topicMutation(),
      }),
      'BAD_REQUEST',
    )
    await expectRejected(
      store.commit({
        expectedRevision: -1,
        requestId: 'req-2',
        timeZone: SHANGHAI,
        mutation: topicMutation(),
      }),
      'BAD_REQUEST',
    )

    expect(invalidTimeZone.details?.issues?.length).toBeGreaterThan(0)
    expect(storage.putCalls).toBe(0)
    expect(store.snapshot(SHANGHAI).revision).toBe(0)
  })

  it('propagates mutation errors without writing or recording a receipt', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()

    await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: { type: 'set-understanding', nodeId: 'node-missing', understanding: 'understood' },
      }),
      'NOT_FOUND',
    )
    await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-2',
        timeZone: SHANGHAI,
        mutation: { type: 'create-topic', name: '   ' },
      }),
      'BAD_REQUEST',
    )

    expect(storage.putCalls).toBe(0)
    expect(store.snapshot(SHANGHAI).revision).toBe(0)
  })

  it('rejects a commit over the data budget with PAYLOAD_TOO_LARGE', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['tree-1', 'node-1', 'answer-1'])
    await store.open()

    const error = await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: rootMutation('a'.repeat(DATA_BUDGET_BYTES + 1)),
      }),
      'PAYLOAD_TOO_LARGE',
    )

    expect(error.message).toContain(String(DATA_BUDGET_BYTES))
    expect(storage.putCalls).toBe(0)
    expect(store.snapshot(SHANGHAI).revision).toBe(0)
  })

  it('serializes queued commits in call order', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1', 'topic-2'])
    await store.open()

    const [first, second] = await Promise.all([
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: topicMutation('主题一'),
      }),
      store.commit({
        expectedRevision: 1,
        requestId: 'req-2',
        timeZone: SHANGHAI,
        mutation: topicMutation('主题二'),
      }),
    ])

    expect(first.snapshot.revision).toBe(1)
    expect(second.snapshot.revision).toBe(2)
    expect(second.snapshot.data.topics.map((topic) => topic.name)).toEqual(['主题一', '主题二'])
    expect(persistedState(storage).recentRequests.map((receipt) => receipt.requestId)).toEqual([
      'req-1',
      'req-2',
    ])
  })

  it('lets a queued conflicting commit observe the revision written before it', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1', 'topic-2'])
    await store.open()

    const first = store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation('主题一'),
    })
    const conflicting = store.commit({
      expectedRevision: 0,
      requestId: 'req-2',
      timeZone: SHANGHAI,
      mutation: topicMutation('主题二'),
    })

    await first
    const error = await expectRejected(conflicting, 'REVISION_CONFLICT')
    expect(error.details).toEqual({ currentRevision: 1 })
    expect(storage.putCalls).toBe(1)
  })

  it('waits for queued commits with whenIdle', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1'])
    await store.open()

    const committing = store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })
    await store.whenIdle()

    expect(store.snapshot(SHANGHAI).revision).toBe(1)
    await committing
  })

  it('computes today in the request time zone for review scheduling', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['rr-new'])
    await store.open()
    await store.importData({
      expectedRevision: 0,
      requestId: 'import-1',
      timeZone: SHANGHAI,
      data: createRichData(),
    })

    await expectRejected(
      store.commit({
        expectedRevision: 1,
        requestId: 'req-la',
        timeZone: LOS_ANGELES,
        mutation: { type: 'rate-review', questionId: 'rq-2', rating: 'mastered' },
      }),
      'NOT_DUE',
    )
    const rated = await store.commit({
      expectedRevision: 1,
      requestId: 'req-sh',
      timeZone: SHANGHAI,
      mutation: { type: 'rate-review', questionId: 'rq-2', rating: 'mastered' },
    })

    expect(rated.result.dueOn).toBe('2026-01-17')
    expect(rated.snapshot.revision).toBe(2)
    expect(rated.snapshot.data.reviewQuestions[1]).toMatchObject({
      dueOn: '2026-01-17',
      intervalDays: 7,
      lastRating: 'mastered',
    })
  })

  it('keeps at most 200 receipts and drops the oldest', async () => {
    const storage = new FakeStorage()
    const ids = Array.from({ length: MAX_RECENT_REQUESTS + 1 }, (_unused, index) => `topic-${index}`)
    const store = createStore(storage, ids)
    await store.open()

    for (let index = 0; index <= MAX_RECENT_REQUESTS; index += 1) {
      await store.commit({
        expectedRevision: index,
        requestId: `req-${index}`,
        timeZone: SHANGHAI,
        mutation: topicMutation(`主题 ${index}`),
      })
    }

    const state = persistedState(storage)
    expect(state.revision).toBe(MAX_RECENT_REQUESTS + 1)
    expect(state.data.topics).toHaveLength(MAX_RECENT_REQUESTS + 1)
    expect(state.recentRequests).toHaveLength(MAX_RECENT_REQUESTS)
    expect(state.recentRequests[0]?.requestId).toBe('req-1')
    expect(state.recentRequests[0]?.revision).toBe(2)
    expect(state.recentRequests[MAX_RECENT_REQUESTS - 1]?.requestId).toBe(
      `req-${MAX_RECENT_REQUESTS}`,
    )
    expect(state.recentRequests[MAX_RECENT_REQUESTS - 1]?.revision).toBe(
      MAX_RECENT_REQUESTS + 1,
    )
    expect(storage.putCalls).toBe(MAX_RECENT_REQUESTS + 1)

    const conflict = await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-0',
        timeZone: SHANGHAI,
        mutation: topicMutation('主题 0'),
      }),
      'REVISION_CONFLICT',
    )
    expect(conflict.details).toEqual({ currentRevision: MAX_RECENT_REQUESTS + 1 })
  })
})

describe('LearningStore write failure recovery', () => {
  it('returns retryable STORAGE_FAILED and stays usable when the write did not happen', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1', 'topic-2'])
    await store.open()
    storage.failNextPut('before-write')

    const error = await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: topicMutation(),
      }),
      'STORAGE_FAILED',
    )

    expect(error.retryable).toBe(true)
    expect(storage.persisted).toBeUndefined()
    expect(storage.openCalls).toBe(2)
    expect(store.snapshot(SHANGHAI).revision).toBe(0)

    const retried = await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })

    expect(retried.snapshot.revision).toBe(1)
    expect(persistedState(storage).recentRequests).toHaveLength(1)
    expect(storage.putCalls).toBe(2)
  })

  it('returns success from the stored receipt when the write persisted but the response was lost', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['tree-1', 'node-1', 'answer-1'])
    await store.open()
    storage.failNextPut('after-write')

    const outcome = await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: rootMutation(),
    })

    expect(outcome.result).toEqual({
      treeId: 'tree-1',
      nodeId: 'node-1',
      answerVersionId: 'answer-1',
    })
    expect(outcome.snapshot.revision).toBe(1)
    expect(storage.openCalls).toBe(2)
    expect(storage.putCalls).toBe(1)
    expect(persistedState(storage).revision).toBe(1)
    expect(persistedState(storage).recentRequests[0]?.requestId).toBe('req-1')

    const replay = await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: rootMutation(),
    })
    expect(replay.result).toEqual(outcome.result)
    expect(storage.putCalls).toBe(1)
  })

  it('reports outcome unknown when the recovery read fails after a lost response', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1'])
    await store.open()
    storage.failNextPut('after-write')
    storage.failNextGet()

    const error = await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: topicMutation(),
      }),
      'STORAGE_UNAVAILABLE',
    )

    expect(error.details).toEqual({ outcome: 'unknown' })
    expect(error.retryable).toBe(true)
    const snapshotError = expectDomainError(
      () => store.snapshot(SHANGHAI),
      'STORAGE_UNAVAILABLE',
    )
    expect(snapshotError.details).toEqual({ outcome: 'unknown' })

    await store.open()
    const snapshot = store.snapshot(SHANGHAI)
    expect(snapshot.revision).toBe(1)
    expect(snapshot.data.topics.map((topic) => topic.name)).toEqual(['主题'])

    const replay = await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })
    expect(replay.snapshot.revision).toBe(1)
    expect(storage.putCalls).toBe(1)
  })

  it('reports outcome unknown when reopening the storage fails', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1', 'topic-2'])
    await store.open()
    storage.failNextPut('before-write')
    storage.failNextOpen()

    const error = await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        mutation: topicMutation(),
      }),
      'STORAGE_UNAVAILABLE',
    )

    expect(error.details).toEqual({ outcome: 'unknown' })
    expectDomainError(() => store.snapshot(SHANGHAI), 'STORAGE_UNAVAILABLE')
    expect(storage.persisted).toBeUndefined()

    await store.open()
    expect(store.snapshot(SHANGHAI).revision).toBe(0)

    const retried = await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })
    expect(retried.snapshot.revision).toBe(1)
  })

  it('reports outcome unknown when previously persisted data disappears after a failed write', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1', 'topic-2', 'topic-3'])
    await store.open()
    await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation('原主题'),
    })
    storage.failNextPut('before-write')
    storage.persisted = undefined

    const error = await expectRejected(
      store.commit({
        expectedRevision: 1,
        requestId: 'req-2',
        timeZone: SHANGHAI,
        mutation: topicMutation('新主题'),
      }),
      'STORAGE_UNAVAILABLE',
    )

    expect(error.details).toEqual({ outcome: 'unknown' })
    expectDomainError(() => store.snapshot(SHANGHAI), 'STORAGE_UNAVAILABLE')

    await store.open()
    expect(store.snapshot(SHANGHAI).revision).toBe(0)
    expect(store.snapshot(SHANGHAI).data.topics).toEqual([])
  })
})

describe('LearningStore importData', () => {
  it('replaces data in one write, increments revision and resets receipts to the import receipt', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1'])
    await store.open()
    await store.commit({
      expectedRevision: 0,
      requestId: 'req-commit',
      timeZone: SHANGHAI,
      mutation: topicMutation('旧主题'),
    })
    const imported = createRichData()

    const outcome = await store.importData({
      expectedRevision: 1,
      requestId: 'req-import',
      timeZone: SHANGHAI,
      data: imported,
    })

    expect(outcome.snapshot).toEqual(snapshotOf(imported, 2))
    const state = persistedState(storage)
    expect(state.revision).toBe(2)
    expect(state.data).toEqual(imported)
    expect(state.recentRequests).toHaveLength(1)
    expect(state.recentRequests[0]).toMatchObject({
      requestId: 'req-import',
      result: {},
      revision: 2,
    })
    expect(state.recentRequests[0]?.requestHash).toMatch(/^[0-9a-f]{64}$/)
    expect(storage.putCalls).toBe(2)
  })

  it('clears previous receipts so an old commit request cannot replay', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1'])
    await store.open()
    await store.commit({
      expectedRevision: 0,
      requestId: 'req-commit',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })
    await store.importData({
      expectedRevision: 1,
      requestId: 'req-import',
      timeZone: SHANGHAI,
      data: createEmptyLearningData(),
    })

    const error = await expectRejected(
      store.commit({
        expectedRevision: 0,
        requestId: 'req-commit',
        timeZone: SHANGHAI,
        mutation: topicMutation(),
      }),
      'REVISION_CONFLICT',
    )

    expect(error.details).toEqual({ currentRevision: 2 })
    expect(storage.putCalls).toBe(2)
  })

  it('replays the same import request idempotently', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()
    const request = {
      expectedRevision: 0,
      requestId: 'req-import',
      timeZone: SHANGHAI,
      data: createRichData(),
    } as const

    const first = await store.importData(request)
    const replay = await store.importData(request)

    expect(first.snapshot).toEqual(snapshotOf(request.data, 1))
    expect(replay.snapshot).toEqual(first.snapshot)
    expect(storage.putCalls).toBe(1)
    expect(persistedState(storage).recentRequests).toHaveLength(1)
  })

  it('rejects reuse of an import request ID with different data or time zone', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()
    await store.importData({
      expectedRevision: 0,
      requestId: 'req-import',
      timeZone: SHANGHAI,
      data: createRichData(),
    })

    await expectRejected(
      store.importData({
        expectedRevision: 0,
        requestId: 'req-import',
        timeZone: SHANGHAI,
        data: createEmptyLearningData(),
      }),
      'IDEMPOTENCY_KEY_REUSED',
    )
    await expectRejected(
      store.importData({
        expectedRevision: 0,
        requestId: 'req-import',
        timeZone: LOS_ANGELES,
        data: createRichData(),
      }),
      'IDEMPOTENCY_KEY_REUSED',
    )
    expect(storage.putCalls).toBe(1)
  })

  it('shares request ID space between commits and imports', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['topic-1'])
    await store.open()
    await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: topicMutation(),
    })

    await expectRejected(
      store.importData({
        expectedRevision: 1,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        data: createEmptyLearningData(),
      }),
      'IDEMPOTENCY_KEY_REUSED',
    )
    expect(storage.putCalls).toBe(1)
  })

  it('rejects a stale expected revision with REVISION_CONFLICT', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()

    const error = await expectRejected(
      store.importData({
        expectedRevision: 5,
        requestId: 'req-import',
        timeZone: SHANGHAI,
        data: createRichData(),
      }),
      'REVISION_CONFLICT',
    )

    expect(error.details).toEqual({ currentRevision: 0 })
    expect(storage.putCalls).toBe(0)
    expect(store.snapshot(SHANGHAI).data).toEqual(createEmptyLearningData())
  })

  it('rejects schema-invalid or cross-entity-invalid data with IMPORT_INVALID', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()
    const crossEntityInvalid = createRichData()
    crossEntityInvalid.nodes[0]!.treeId = 'tree-missing'

    const schemaError = await expectRejected(
      store.importData({
        expectedRevision: 0,
        requestId: 'req-schema',
        timeZone: SHANGHAI,
        data: { ...createEmptyLearningData(), topics: 'not-an-array' } as never,
      }),
      'IMPORT_INVALID',
    )
    const crossEntityError = await expectRejected(
      store.importData({
        expectedRevision: 0,
        requestId: 'req-cross',
        timeZone: SHANGHAI,
        data: crossEntityInvalid,
      }),
      'IMPORT_INVALID',
    )

    expect(schemaError.details?.issues?.length).toBeGreaterThan(0)
    expect(
      crossEntityError.details?.issues?.some(
        (issue) => issue.path === 'nodes[0].treeId',
      ),
    ).toBe(true)
    expect(storage.putCalls).toBe(0)
    expect(store.snapshot(SHANGHAI).revision).toBe(0)
  })

  it('rejects an import whose only problem is exceeding the data budget with PAYLOAD_TOO_LARGE', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()
    const data = createRichData()
    data.reviewQuestions[0]!.explanation = 'a'.repeat(DATA_BUDGET_BYTES + 1)

    const error = await expectRejected(
      store.importData({
        expectedRevision: 0,
        requestId: 'req-import',
        timeZone: SHANGHAI,
        data,
      }),
      'PAYLOAD_TOO_LARGE',
    )

    expect(error.message).toContain(String(DATA_BUDGET_BYTES))
    expect(storage.putCalls).toBe(0)
    expect(store.snapshot(SHANGHAI).revision).toBe(0)
  })

  it('rejects an invalid import envelope as BAD_REQUEST', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()

    await expectRejected(
      store.importData({
        expectedRevision: 0,
        requestId: '   ',
        timeZone: SHANGHAI,
        data: createEmptyLearningData(),
      }),
      'BAD_REQUEST',
    )
    await expectRejected(
      store.importData({
        expectedRevision: -1,
        requestId: 'req-1',
        timeZone: SHANGHAI,
        data: createEmptyLearningData(),
      }),
      'BAD_REQUEST',
    )
    await expectRejected(
      store.importData({
        expectedRevision: 0,
        requestId: 'req-2',
        timeZone: 'Mars/Olympus',
        data: createEmptyLearningData(),
      }),
      'BAD_REQUEST',
    )
    expect(storage.putCalls).toBe(0)
  })

  it('isolates imported data from later mutations of the caller object and returned snapshots', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()
    const data = createRichData()

    const outcome = await store.importData({
      expectedRevision: 0,
      requestId: 'req-import',
      timeZone: SHANGHAI,
      data,
    })
    data.topics[0]!.name = '调用方修改'
    outcome.snapshot.data.topics[0]!.name = '快照修改'

    expect(store.snapshot(SHANGHAI).data.topics[0]?.name).toBe('网络基础')
  })

  it('returns STORAGE_FAILED after a write failure before persistence and allows retrying the same import', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()
    storage.failNextPut('before-write')
    const request = {
      expectedRevision: 0,
      requestId: 'req-import',
      timeZone: SHANGHAI,
      data: createRichData(),
    } as const

    const error = await expectRejected(store.importData(request), 'STORAGE_FAILED')

    expect(error.retryable).toBe(true)
    expect(storage.persisted).toBeUndefined()
    expect(store.snapshot(SHANGHAI).revision).toBe(0)

    const retried = await store.importData(request)
    expect(retried.snapshot.revision).toBe(1)
    expect(retried.snapshot.data).toEqual(request.data)
    expect(storage.putCalls).toBe(2)
  })

  it('returns success when the import persisted but the response was lost', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()
    storage.failNextPut('after-write')
    const data = createRichData()

    const outcome = await store.importData({
      expectedRevision: 0,
      requestId: 'req-import',
      timeZone: SHANGHAI,
      data,
    })

    expect(outcome.snapshot).toEqual(snapshotOf(data, 1))
    expect(storage.openCalls).toBe(2)
    expect(storage.putCalls).toBe(1)
    expect(persistedState(storage).recentRequests[0]?.requestId).toBe('req-import')
    expect(persistedState(storage).data).toEqual(data)
  })

  it('reports outcome unknown when the import recovery read fails, then confirms data after reopen', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()
    storage.failNextPut('after-write')
    storage.failNextGet()
    const data = createRichData()

    const error = await expectRejected(
      store.importData({
        expectedRevision: 0,
        requestId: 'req-import',
        timeZone: SHANGHAI,
        data,
      }),
      'STORAGE_UNAVAILABLE',
    )

    expect(error.details).toEqual({ outcome: 'unknown' })
    expectDomainError(() => store.snapshot(SHANGHAI), 'STORAGE_UNAVAILABLE')

    await store.open()
    expect(store.snapshot(SHANGHAI).revision).toBe(1)
    expect(store.snapshot(SHANGHAI).data).toEqual(data)

    const replay = await store.importData({
      expectedRevision: 0,
      requestId: 'req-import',
      timeZone: SHANGHAI,
      data,
    })
    expect(replay.snapshot.revision).toBe(1)
    expect(storage.putCalls).toBe(1)
  })
})

describe('LearningStore state shape', () => {
  it('stores no extra fields outside revision, data and recentRequests', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage, ['tree-1', 'node-1', 'answer-1'])
    await store.open()
    await store.commit({
      expectedRevision: 0,
      requestId: 'req-1',
      timeZone: SHANGHAI,
      mutation: rootMutation(),
    })

    expect(Object.keys(persistedState(storage)).sort()).toEqual([
      'data',
      'recentRequests',
      'revision',
    ])
    const snapshot = store.snapshot(SHANGHAI)
    expect(Object.keys(snapshot).sort()).toEqual(['data', 'revision', 'timeZone', 'today'])
  })

  it('uses the fixed domain name, version, layout, table and record key', async () => {
    const storage = new FakeStorage()
    const store = createStore(storage)
    await store.open()

    expect(storage.openedSpecs[0]).toBeDefined()
    expect(storage.openedSpecs[0]?.name).toBe('dsh_learning')
    expect(storage.openedSpecs[0]?.version).toBe(1)
    expect(storage.openedSpecs[0]?.layout).toBe('single')
    expect(storage.openedSpecs[0]?.tables).toHaveProperty('state')
  })

  it('loads an explicit revision 0 empty state without writing', async () => {
    const storage = new FakeStorage(createEmptyLearningState())
    const store = createStore(storage)
    await store.open()

    expect(store.snapshot(SHANGHAI).revision).toBe(0)
    expect(storage.putCalls).toBe(0)
  })
})
