import { describe, expect, it } from 'vitest'
import {
  createInitialLearningState,
  type LearningClientState,
  type LearningProblem,
} from '../../../../src/client/contracts'
import { NavigationController } from '../../../../src/client/controller/navigation'
import { WriteEffectsController } from '../../../../src/client/controller/write-effects'
import { createMemoryLastViewedStore } from '../../../../src/client/storage'

function setup(reviewQuestionId: string): {
  effects: WriteEffectsController
  read: () => LearningClientState
} {
  let state: LearningClientState = {
    ...createInitialLearningState(),
    view: 'review-session',
    reviewSession: {
      questionId: reviewQuestionId,
      answerText: '',
      cannotRecall: true,
      revealed: true,
      rating: null,
      error: null,
    },
  }
  const getState = (): LearningClientState => state
  const patch = (partial: Partial<LearningClientState>): void => {
    state = { ...state, ...partial }
  }
  const navigation = new NavigationController({
    getState,
    patch,
    setFeedback: () => undefined,
    lastViewed: createMemoryLastViewedStore(),
  })
  return {
    effects: new WriteEffectsController({
      getState,
      patch,
      navigation,
      getRetellDraft: () => undefined,
      deleteRetellDraft: () => undefined,
    }),
    read: getState,
  }
}

const PROBLEM: LearningProblem = { message: '复习问题已不到期。', retryable: false }

describe('WriteEffectsController.handleRateReviewNotDue', () => {
  it('closes the matching review session and returns to the review page', () => {
    const { effects, read } = setup('question-1')

    effects.handleRateReviewNotDue({ questionId: 'question-1' }, PROBLEM)

    expect(read().reviewSession).toBeNull()
    expect(read().view).toBe('review-center')
    expect(read().feedback).toEqual({ kind: 'error', message: '复习问题已不到期。' })
  })

  it('keeps another review session and only reports the error', () => {
    const { effects, read } = setup('question-2')

    effects.handleRateReviewNotDue({ questionId: 'question-1' }, PROBLEM)

    expect(read().reviewSession?.questionId).toBe('question-2')
    expect(read().view).toBe('review-session')
    expect(read().feedback).toEqual({ kind: 'error', message: '复习问题已不到期。' })
  })
})

describe('WriteEffectsController.finalizeWriteSuccess', () => {
  it('reports a deleted tree while leaving navigation normalization to applySnapshot', async () => {
    const { effects, read } = setup('question-1')

    await effects.finalizeWriteSuccess(
      { mutation: { type: 'delete-tree', treeId: 'tree-1' }, context: {} },
      { treeId: 'tree-1' },
    )

    expect(read().feedback).toEqual({ kind: 'success', message: '学习脉络已删除。' })
    expect(read().view).toBe('review-session')
  })
})
