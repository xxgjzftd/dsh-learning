import { describe, expectTypeOf, it } from 'vitest'
import type { z } from 'zod'
import type {
  Anchor,
  AnswerDraft,
  DiagramSpec,
  GenerateRequest,
  LearningData,
  LearningSnapshot,
  LearningState,
  Mutation,
  RetellEvaluation,
  answerDraftSchema,
  diagramSpecSchema,
  generateRequestSchema,
  learningDataSchema,
  learningSnapshotSchema,
  learningStateSchema,
  mutationSchema,
  retellEvaluationSchema,
} from '../../../src/shared'

describe('schema output types match handwritten shared contracts', () => {
  it('keeps top-level schema outputs exactly assignable in both directions', () => {
    expectTypeOf<z.infer<typeof learningDataSchema>>().toEqualTypeOf<LearningData>()
    expectTypeOf<z.infer<typeof learningStateSchema>>().toEqualTypeOf<LearningState>()
    expectTypeOf<z.infer<typeof learningSnapshotSchema>>().toEqualTypeOf<LearningSnapshot>()
    expectTypeOf<z.infer<typeof mutationSchema>>().toEqualTypeOf<Mutation>()
    expectTypeOf<z.infer<typeof diagramSpecSchema>>().toEqualTypeOf<DiagramSpec>()
    expectTypeOf<z.infer<typeof answerDraftSchema>>().toEqualTypeOf<AnswerDraft>()
    expectTypeOf<z.infer<typeof retellEvaluationSchema>>().toEqualTypeOf<RetellEvaluation>()
    expectTypeOf<z.infer<typeof generateRequestSchema>>().toEqualTypeOf<GenerateRequest>()
    expectTypeOf<
      NonNullable<z.infer<typeof learningDataSchema>['nodes'][number]['anchor']>
    >().toEqualTypeOf<Anchor>()
  })
})
