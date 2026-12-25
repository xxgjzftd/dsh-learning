import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ERROR_MESSAGES,
  ERROR_CODES,
  ERROR_HTTP_STATUS,
  ERROR_HTTP_STATUSES,
  ERROR_RETRYABLE,
  LearningDomainError,
  createApiErrorBody,
  isLearningDomainError,
  toApiFailure,
} from '../../../src/shared'

describe('error tables', () => {
  it('lists every stable error code once', () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length)
    expect(ERROR_CODES).toContain('REVISION_CONFLICT')
    expect(ERROR_CODES).toContain('MODEL_OUTPUT_INVALID')
    expect(ERROR_CODES).toContain('INTERNAL')
  })

  it('maps every code to allowed HTTP statuses and a default status', () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_HTTP_STATUSES[code].length).toBeGreaterThan(0)
      expect(ERROR_HTTP_STATUS[code]).toBe(ERROR_HTTP_STATUSES[code][0])
    }
    expect(ERROR_HTTP_STATUSES.REVISION_CONFLICT).toEqual([409])
    expect(ERROR_HTTP_STATUSES.NOT_DUE).toEqual([409])
    expect(ERROR_HTTP_STATUSES.PRECONDITION_FAILED).toEqual([422])
    expect(ERROR_HTTP_STATUSES.PAYLOAD_TOO_LARGE).toEqual([413])
    expect(ERROR_HTTP_STATUSES.EXPORT_TOO_LARGE).toEqual([413])
    expect(ERROR_HTTP_STATUSES.IMPORT_INVALID).toEqual([422])
    expect(ERROR_HTTP_STATUSES.STORAGE_FAILED).toEqual([503])
    expect(ERROR_HTTP_STATUSES.STORAGE_UNAVAILABLE).toEqual([503])
    expect(ERROR_HTTP_STATUSES.MODEL_NOT_CONFIGURED).toEqual([503])
    expect(ERROR_HTTP_STATUSES.MODEL_FAILED).toEqual([502, 504])
    expect(ERROR_HTTP_STATUSES.AGENT_UNAVAILABLE).toEqual([503])
    expect(ERROR_HTTP_STATUSES.AGENT_FAILED).toEqual([502, 504])
    expect(ERROR_HTTP_STATUSES.MODEL_OUTPUT_INVALID).toEqual([422])
    expect(ERROR_HTTP_STATUSES.INTERNAL).toEqual([500])
  })

  it('marks only recoverable failures as retryable', () => {
    expect(
      ERROR_CODES.filter((code) => ERROR_RETRYABLE[code]).sort(),
    ).toEqual([
      'AGENT_FAILED',
      'MODEL_FAILED',
      'MODEL_OUTPUT_INVALID',
      'STORAGE_FAILED',
      'STORAGE_UNAVAILABLE',
    ])
  })

  it('provides a non-empty default message for every code', () => {
    for (const code of ERROR_CODES) {
      expect(DEFAULT_ERROR_MESSAGES[code].trim().length).toBeGreaterThan(0)
    }
  })
})

describe('LearningDomainError', () => {
  it('uses the default message, retryable flag and code', () => {
    const error = new LearningDomainError('STORAGE_FAILED')

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('LearningDomainError')
    expect(error.code).toBe('STORAGE_FAILED')
    expect(error.message).toBe(DEFAULT_ERROR_MESSAGES.STORAGE_FAILED)
    expect(error.retryable).toBe(true)
    expect(error.details).toBeUndefined()
  })

  it('keeps a custom message and details', () => {
    const error = new LearningDomainError('REVISION_CONFLICT', '版本已变化。', {
      currentRevision: 4,
    })

    expect(error.message).toBe('版本已变化。')
    expect(error.retryable).toBe(false)
    expect(error.details).toEqual({ currentRevision: 4 })
  })

  it('converts to an error body with details only when present', () => {
    const withDetails = new LearningDomainError('STORAGE_UNAVAILABLE', undefined, {
      outcome: 'unknown',
    })
    const withoutDetails = new LearningDomainError('NOT_FOUND')

    expect(withDetails.toErrorBody()).toEqual({
      code: 'STORAGE_UNAVAILABLE',
      message: DEFAULT_ERROR_MESSAGES.STORAGE_UNAVAILABLE,
      retryable: true,
      details: { outcome: 'unknown' },
    })
    expect(Object.keys(withoutDetails.toErrorBody())).toEqual([
      'code',
      'message',
      'retryable',
    ])
  })
})

describe('isLearningDomainError', () => {
  it('recognizes LearningDomainError and rejects other errors', () => {
    expect(isLearningDomainError(new LearningDomainError('BAD_REQUEST'))).toBe(true)
    expect(isLearningDomainError(new Error('普通错误'))).toBe(false)
    expect(isLearningDomainError('BAD_REQUEST')).toBe(false)
  })
})

describe('createApiErrorBody', () => {
  it('uses defaults when message and details are omitted', () => {
    expect(createApiErrorBody('MODEL_NOT_CONFIGURED')).toEqual({
      code: 'MODEL_NOT_CONFIGURED',
      message: DEFAULT_ERROR_MESSAGES.MODEL_NOT_CONFIGURED,
      retryable: false,
    })
  })

  it('keeps a custom message and details', () => {
    expect(createApiErrorBody('PAYLOAD_TOO_LARGE', '太大了。', { issues: [] })).toEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: '太大了。',
      retryable: false,
      details: { issues: [] },
    })
  })
})

describe('toApiFailure', () => {
  it('maps a domain error to its code, message and retryable flag', () => {
    const failure = toApiFailure(
      new LearningDomainError('MODEL_OUTPUT_INVALID', '输出无效。', { issues: [] }),
    )

    expect(failure).toEqual({
      ok: false,
      error: {
        code: 'MODEL_OUTPUT_INVALID',
        message: '输出无效。',
        retryable: true,
        details: { issues: [] },
      },
    })
  })

  it('hides the message of unknown exceptions behind INTERNAL', () => {
    const failure = toApiFailure(new Error('密钥 sk-secret 与堆栈'))

    expect(failure).toEqual({
      ok: false,
      error: {
        code: 'INTERNAL',
        message: DEFAULT_ERROR_MESSAGES.INTERNAL,
        retryable: false,
      },
    })
    expect(JSON.stringify(failure)).not.toContain('sk-secret')
  })

  it('maps non-error values to INTERNAL', () => {
    expect(toApiFailure(null).error.code).toBe('INTERNAL')
    expect(toApiFailure('失败').error.code).toBe('INTERNAL')
  })
})
