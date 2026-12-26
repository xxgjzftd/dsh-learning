import { describe, expect, it } from 'vitest'
import { createMemoryLastViewedStore } from '../../../../src/client/storage'
import {
  createInitialLearningState,
  type LearningClientState,
  type ReviewSessionState,
} from '../../../../src/client/contracts'
import {
  NavigationController,
  canAutoOpenRootResult,
  clearBlindSessionPatch,
  leaveFocusedSessionsPatch,
} from '../../../../src/client/controller/navigation'
import { createRichData, SHANGHAI, TODAY } from '../../support/fixtures'

const reviewSession: ReviewSessionState = {
  questionId: 'rq-1',
  answerText: '',
  cannotRecall: false,
  revealed: false,
  rating: null,
  error: null,
}

function stateWith(partial: Partial<LearningClientState> = {}): LearningClientState {
  return {
    ...createInitialLearningState(),
    snapshot: {
      revision: 1,
      today: TODAY,
      timeZone: SHANGHAI,
      data: createRichData(),
    },
    ...partial,
  }
}

function focusedState(): LearningClientState {
  return stateWith({
    view: 'review-session',
    reviewSession,
    blindSession: {
      questionIds: ['rq-1', 'rq-2', 'rq-4'],
      index: 0,
      answers: [],
      completed: false,
    },
    blindSelection: ['rq-1'],
    blindSelectError: '须选择 3 至 5 道复习问题。',
  })
}

describe('navigation helpers', () => {
  it('clears blind session fields only when a blind session exists', () => {
    expect(clearBlindSessionPatch(stateWith())).toEqual({})
    expect(clearBlindSessionPatch(focusedState())).toEqual({
      blindSession: null,
      blindSelection: [],
      blindSelectError: null,
    })
    expect(leaveFocusedSessionsPatch(focusedState())).toEqual({
      blindSession: null,
      blindSelection: [],
      blindSelectError: null,
      reviewSession: null,
    })
    expect(leaveFocusedSessionsPatch(stateWith({ view: 'threads' }))).toEqual({})
  })

  it('auto-opens root results only while the originating context is unchanged', () => {
    const overview = stateWith({ view: 'overview' })
    expect(canAutoOpenRootResult(overview, {})).toBe(true)
    expect(canAutoOpenRootResult(overview, { originView: 'threads' })).toBe(false)

    const node = stateWith({
      view: 'node',
      currentTreeId: 'tree-1',
      currentNodeId: 'node-1',
    })
    expect(
      canAutoOpenRootResult(node, {
        originView: 'node',
        originTreeId: 'tree-1',
        originNodeId: 'node-1',
      }),
    ).toBe(true)
    expect(
      canAutoOpenRootResult(node, {
        originView: 'node',
        originTreeId: 'tree-1',
        originNodeId: 'node-2',
      }),
    ).toBe(false)
    expect(
      canAutoOpenRootResult(node, {
        originView: 'node',
        originTreeId: 'tree-2',
        originNodeId: 'node-1',
      }),
    ).toBe(false)

    expect(canAutoOpenRootResult(stateWith({ reviewSession }), {})).toBe(false)
    expect(canAutoOpenRootResult(stateWith({ view: 'blind-select' }), {})).toBe(false)
    expect(
      canAutoOpenRootResult(
        stateWith({
          view: 'blind-session',
          blindSession: {
            questionIds: ['rq-1', 'rq-2', 'rq-4'],
            index: 0,
            answers: [],
            completed: false,
          },
        }),
        {},
      ),
    ).toBe(false)
  })

  it('opens nodes with path uncollapsing, optional persistence and session cleanup', () => {
    let state = stateWith({
      collapsedNodeIds: new Set(['node-1', 'node-2', 'node-3']),
    })
    const lastViewed = createMemoryLastViewedStore()
    const navigation = new NavigationController({
      getState: () => state,
      patch: (partial) => {
        state = { ...state, ...partial }
      },
      setFeedback: () => {},
      lastViewed,
    })

    expect(
      navigation.openNodeInternal('node-4', { answerVersionId: 'answer-4' }, false),
    ).toBe(true)
    expect(state.view).toBe('node')
    expect(state.currentNodeId).toBe('node-4')
    expect(state.viewedAnswerVersionId).toBe('answer-4')
    expect(Array.from(state.collapsedNodeIds)).toEqual(['node-3'])
    expect(lastViewed.get('tree-1')).toBeNull()

    expect(navigation.openNodeInternal('node-4')).toBe(true)
    expect(lastViewed.get('tree-1')).toBe('node-4')

    state = focusedState()
    navigation.showOverview()
    expect(state.view).toBe('overview')
    expect(state.reviewSession).toBeNull()
    expect(state.blindSession).toBeNull()
    expect(state.blindSelection).toEqual([])
    expect(state.blindSelectError).toBeNull()
  })

  it('reports missing nodes and restores the last viewed node for a tree', () => {
    let state = stateWith()
    const feedback: { kind: string; message: string }[] = []
    const lastViewed = createMemoryLastViewedStore({ 'tree-1': 'node-4' })
    const navigation = new NavigationController({
      getState: () => state,
      patch: (partial) => {
        state = { ...state, ...partial }
      },
      setFeedback: (kind, message) => {
        feedback.push({ kind, message })
      },
      lastViewed,
    })

    navigation.openNode('missing')
    expect(feedback).toEqual([{ kind: 'error', message: '学习脉络节点不存在，请刷新后重试。' }])

    navigation.openTree('tree-1')
    expect(state.view).toBe('node')
    expect(state.currentNodeId).toBe('node-4')
    expect(state.currentTreeId).toBe('tree-1')
  })
})
