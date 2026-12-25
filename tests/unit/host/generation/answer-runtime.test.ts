import { describe, expect, it } from 'vitest'
import { LearningDomainError } from '../../../../src/shared'
import {
  ANSWER_TOOL_NAMES,
  LEARNING_ANSWER_PRESET,
  TERMINAL_TOOL_NAME,
  WEB_TOOL_NAMES,
  verifyAnswerToolSet,
  type AnswerToolDefinition,
} from '../../../../src/host/generation'

function validTools(): AnswerToolDefinition[] {
  return ANSWER_TOOL_NAMES.map((name) => ({
    name,
    ...(name === TERMINAL_TOOL_NAME
      ? {
          parameters: {
            type: 'object',
            properties: { command: { type: 'string' } },
          },
        }
      : {}),
  }))
}

function expectAgentUnavailable(run: () => void): void {
  let caught: unknown
  try {
    run()
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(LearningDomainError)
  expect((caught as LearningDomainError).code).toBe('AGENT_UNAVAILABLE')
  expect((caught as LearningDomainError).retryable).toBe(false)
}

describe('answer tool constants', () => {
  it('lists the fixed answer tools including web and the current terminal', () => {
    expect(ANSWER_TOOL_NAMES).toEqual([
      'web_search',
      'web_fetch',
      'read',
      'write',
      'edit',
      'apply_patch',
      'glob',
      'grep',
      TERMINAL_TOOL_NAME,
    ])
    expect(TERMINAL_TOOL_NAME === 'pwsh' || TERMINAL_TOOL_NAME === 'bash').toBe(true)
    expect(WEB_TOOL_NAMES.has('web_search')).toBe(true)
    expect(WEB_TOOL_NAMES.has('web_fetch')).toBe(true)
    expect(WEB_TOOL_NAMES.size).toBe(2)
  })

  it('uses the fixed learning-answer preset id', () => {
    expect(LEARNING_ANSWER_PRESET).toBe('learning-answer')
  })
})

describe('verifyAnswerToolSet', () => {
  it('accepts exactly the expected tools with a plain terminal definition', () => {
    expect(() => verifyAnswerToolSet(validTools())).not.toThrow()
  })

  it('rejects a missing tool', () => {
    const tools = validTools().filter((tool) => tool.name !== 'web_fetch')

    expectAgentUnavailable(() => verifyAnswerToolSet(tools))
  })

  it('rejects an extra tool', () => {
    const tools = [...validTools(), { name: 'subagent' }]

    expectAgentUnavailable(() => verifyAnswerToolSet(tools))
  })

  it('rejects a duplicate tool name that displaces another tool', () => {
    const tools = [...validTools().slice(0, -1), { name: 'read' }]

    expectAgentUnavailable(() => verifyAnswerToolSet(tools))
  })

  it('rejects an empty tool list', () => {
    expectAgentUnavailable(() => verifyAnswerToolSet([]))
  })

  it('rejects a terminal definition exposing run_in_background at top level', () => {
    const tools = validTools().map((tool) =>
      tool.name === TERMINAL_TOOL_NAME
        ? {
            ...tool,
            parameters: {
              type: 'object',
              properties: {
                command: { type: 'string' },
                run_in_background: { type: 'boolean' },
              },
            },
          }
        : tool,
    )

    expectAgentUnavailable(() => verifyAnswerToolSet(tools))
  })

  it('rejects a terminal definition exposing background in nested schemas', () => {
    const tools = validTools().map((tool) =>
      tool.name === TERMINAL_TOOL_NAME
        ? {
            ...tool,
            parameters: {
              anyOf: [
                { type: 'object', properties: { command: { type: 'string' } } },
                { type: 'object', properties: { background: { type: 'boolean' } } },
              ],
            },
          }
        : tool,
    )

    expectAgentUnavailable(() => verifyAnswerToolSet(tools))
  })

  it('ignores unrelated parameter properties on non-terminal tools', () => {
    const tools = validTools().map((tool) =>
      tool.name === 'web_search'
        ? { ...tool, parameters: { properties: { run_in_background: { type: 'boolean' } } } }
        : tool,
    )

    expect(() => verifyAnswerToolSet(tools)).not.toThrow()
  })

  it('accepts a terminal definition without parameters', () => {
    const tools = validTools().map((tool) =>
      tool.name === TERMINAL_TOOL_NAME ? { name: tool.name } : tool,
    )

    expect(() => verifyAnswerToolSet(tools)).not.toThrow()
  })
})
