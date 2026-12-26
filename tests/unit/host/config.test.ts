import { describe, expect, it } from 'vitest'
import {
  Config,
  DEFAULT_ANSWER_AGENT_TIMEOUT_MS,
  resolveConfig,
} from '../../../src/host/config'
import {
  ANSWER_AGENT_TIMEOUT_DEFAULT_MS,
  ANSWER_AGENT_TIMEOUT_MAX_MS,
  ANSWER_AGENT_TIMEOUT_MIN_MS,
  isValidAnswerAgentTimeout,
  readDefaultModelSelection,
  resolveAnswerAgentTimeoutMs,
} from '../../../src/host/generation'
import { isLearningDomainError } from '../../../src/shared'

const MIN = ANSWER_AGENT_TIMEOUT_MIN_MS
const MAX = ANSWER_AGENT_TIMEOUT_MAX_MS
const DEFAULT = ANSWER_AGENT_TIMEOUT_DEFAULT_MS

describe('Host Config schema', () => {
  it('falls back to no overall timeout when the config is omitted or empty', () => {
    expect(Config({})).toEqual({ answerAgentTimeoutMs: DEFAULT })
    expect(DEFAULT_ANSWER_AGENT_TIMEOUT_MS).toBe(0)
    expect(DEFAULT_ANSWER_AGENT_TIMEOUT_MS).toBe(DEFAULT)
  })

  it('accepts disabled, the minimum, maximum and an interior integer timeout', () => {
    expect(Config({ answerAgentTimeoutMs: 0 })).toEqual({ answerAgentTimeoutMs: 0 })
    expect(Config({ answerAgentTimeoutMs: MIN })).toEqual({ answerAgentTimeoutMs: MIN })
    expect(Config({ answerAgentTimeoutMs: MAX })).toEqual({ answerAgentTimeoutMs: MAX })
    expect(Config({ answerAgentTimeoutMs: 150_000 })).toEqual({ answerAgentTimeoutMs: 150_000 })
  })

  it.each([
    ['below minimum', MIN - 1],
    ['one millisecond', 1],
    ['above maximum', MAX + 1],
    ['fractional', MIN + 0.5],
    ['negative', -1],
    ['string', '120000'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('rejects an answerAgentTimeoutMs that is %s', (_label, value) => {
    expect(() => Config({ answerAgentTimeoutMs: value as never })).toThrow()
  })
})

describe('resolveConfig', () => {
  it('returns the default when called without config', () => {
    expect(resolveConfig()).toEqual({ answerAgentTimeoutMs: DEFAULT })
    expect(resolveConfig({})).toEqual({ answerAgentTimeoutMs: DEFAULT })
  })

  it('keeps valid configured timeouts', () => {
    expect(resolveConfig({ answerAgentTimeoutMs: 0 })).toEqual({ answerAgentTimeoutMs: 0 })
    expect(resolveConfig({ answerAgentTimeoutMs: MIN })).toEqual({ answerAgentTimeoutMs: MIN })
    expect(resolveConfig({ answerAgentTimeoutMs: MAX })).toEqual({ answerAgentTimeoutMs: MAX })
  })

  it.each([
    ['below minimum', MIN - 1],
    ['one millisecond', 1],
    ['above maximum', MAX + 1],
    ['fractional', 12_345.5],
    ['string', '120000'],
  ])('throws RangeError for a timeout that is %s', (_label, value) => {
    expect(() => resolveConfig({ answerAgentTimeoutMs: value as never })).toThrow(RangeError)
  })
})

describe('answer agent timeout helpers', () => {
  it('accepts disabled plus integers from 10000 to 600000', () => {
    expect(isValidAnswerAgentTimeout(0)).toBe(true)
    expect(isValidAnswerAgentTimeout(MIN)).toBe(true)
    expect(isValidAnswerAgentTimeout(MAX)).toBe(true)
    expect(isValidAnswerAgentTimeout(120_000)).toBe(true)
    expect(isValidAnswerAgentTimeout(MIN - 1)).toBe(false)
    expect(isValidAnswerAgentTimeout(MAX + 1)).toBe(false)
    expect(isValidAnswerAgentTimeout(12_345.5)).toBe(false)
    expect(isValidAnswerAgentTimeout('120000')).toBe(false)
    expect(isValidAnswerAgentTimeout(Number.NaN)).toBe(false)
    expect(isValidAnswerAgentTimeout(undefined)).toBe(false)
  })

  it('resolves undefined or zero to disabled and passes positive values through', () => {
    expect(resolveAnswerAgentTimeoutMs(undefined)).toBe(DEFAULT)
    expect(resolveAnswerAgentTimeoutMs(0)).toBe(0)
    expect(resolveAnswerAgentTimeoutMs(MIN)).toBe(MIN)
    expect(resolveAnswerAgentTimeoutMs(MAX)).toBe(MAX)
  })

  it('throws RangeError for invalid values', () => {
    expect(() => resolveAnswerAgentTimeoutMs(MIN - 1)).toThrow(RangeError)
    expect(() => resolveAnswerAgentTimeoutMs(1)).toThrow(RangeError)
    expect(() => resolveAnswerAgentTimeoutMs(MAX + 1)).toThrow(RangeError)
    expect(() => resolveAnswerAgentTimeoutMs(12_345.5)).toThrow(RangeError)
    expect(() => resolveAnswerAgentTimeoutMs('120000')).toThrow(RangeError)
  })
})

describe('readDefaultModelSelection', () => {
  it('returns only provider, model and optional reasoning effort', () => {
    const source = {
      currentSelection: () => ({
        provider: 'deepseek',
        model: 'deepseek-chat',
        reasoningEffort: 'high',
        extra: 'ignored',
      }),
    }

    expect(readDefaultModelSelection(source as never)).toEqual({
      provider: 'deepseek',
      model: 'deepseek-chat',
      reasoningEffort: 'high',
    })
  })

  it('omits reasoningEffort when the selection has none', () => {
    const selection = readDefaultModelSelection({
      currentSelection: () => ({ provider: 'deepseek', model: 'deepseek-chat' }),
    } as never)

    expect(selection).toEqual({ provider: 'deepseek', model: 'deepseek-chat' })
    expect('reasoningEffort' in selection).toBe(false)
  })

  it.each([
    ['throws', () => { throw new Error('no model') }],
    ['returns null', () => null],
    ['returns a blank provider', () => ({ provider: '   ', model: 'chat' })],
    ['returns a blank model', () => ({ provider: 'deepseek', model: '' })],
    ['omits the model', () => ({ provider: 'deepseek' })],
  ])('returns MODEL_NOT_CONFIGURED when the source %s', (_label, currentSelection) => {
    let caught: unknown
    try {
      readDefaultModelSelection({ currentSelection } as never)
    } catch (error) {
      caught = error
    }

    expect(isLearningDomainError(caught)).toBe(true)
    expect((caught as { code: string }).code).toBe('MODEL_NOT_CONFIGURED')
    expect((caught as { retryable: boolean }).retryable).toBe(false)
  })
})
