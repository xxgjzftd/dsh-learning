import { describe, expect, it } from 'vitest'
import {
  LearningApi,
  LearningApiError,
  type FetchLike,
} from '../../../src/client/api'

describe('learning API fallback failures', () => {
  it('marks envelope-less 5xx responses as outcome unknown and retryable', async () => {
    const fetchImpl: FetchLike = async () =>
      new Response('<html>gateway timeout</html>', {
        status: 503,
        headers: { 'content-type': 'text/html' },
      })
    const api = new LearningApi({ fetch: fetchImpl, timeZone: () => 'UTC' })

    const error = await api.query({}, {}).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(LearningApiError)
    const apiError = error as LearningApiError
    expect(apiError.kind).toBe('api')
    expect(apiError.retryable).toBe(true)
    expect(apiError.unknownOutcome).toBe(true)
  })
})
