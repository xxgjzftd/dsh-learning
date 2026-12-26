import { describe, expect, it } from 'vitest'
import {
  answerPlainText,
  matchAnchorQuote,
  matchFocusQuote,
  type AnchorOrigin,
  type AnchorQuoteMismatch,
  type FocusQuoteMismatch,
} from '../../../src/shared'

const ANSWER = {
  markdown: 'TCP 通过序列号与确认应答保证可靠传输。确认号是 32 位。',
  concepts: ['序列号', '确认应答', 'TCP'],
}

const ANCHOR_CASES: readonly {
  name: string
  origin: AnchorOrigin
  quote: string
  expected: AnchorQuoteMismatch
}[] = [
  {
    name: 'accepts a selection quote present in the visible answer text',
    origin: 'selection',
    quote: '序列号',
    expected: 'ok',
  },
  {
    name: 'ignores surrounding whitespace for selection quotes',
    origin: 'selection',
    quote: '  序列号  ',
    expected: 'ok',
  },
  {
    name: 'normalizes full-width selection quotes with NFKC and whitespace folding',
    origin: 'selection',
    quote: '　ＴＣＰ　',
    expected: 'ok',
  },
  {
    name: 'accepts a concept quote equal to a concept after normalization',
    origin: 'concept',
    quote: '确认应答',
    expected: 'ok',
  },
  {
    name: 'normalizes full-width concept quotes before exact comparison',
    origin: 'concept',
    quote: '　ＴＣＰ　',
    expected: 'ok',
  },
  {
    name: 'rejects a selection quote absent from the visible answer text',
    origin: 'selection',
    quote: '不存在的选区',
    expected: 'selection',
  },
  {
    name: 'rejects a concept quote that is only a substring of a concept',
    origin: 'concept',
    quote: '确认',
    expected: 'concept',
  },
  {
    name: 'rejects answer text that is not an exact concept',
    origin: 'concept',
    quote: '可靠传输',
    expected: 'concept',
  },
  {
    name: 'rejects a whitespace-only anchor quote',
    origin: 'selection',
    quote: '   ',
    expected: 'empty',
  },
  {
    name: 'accepts a direct anchor without quote matching',
    origin: 'direct',
    quote: '',
    expected: 'ok',
  },
  {
    name: 'leaves direct anchor quote structure to the schema',
    origin: 'direct',
    quote: '不参与匹配的文本',
    expected: 'ok',
  },
  {
    name: 'rejects a full-width whitespace-only anchor quote',
    origin: 'concept',
    quote: '　　',
    expected: 'empty',
  },
]

const FOCUS_CASES: readonly {
  name: string
  quote: string
  expected: FocusQuoteMismatch
}[] = [
  {
    name: 'accepts a focus quote present in the visible answer text',
    quote: '确认应答',
    expected: 'ok',
  },
  {
    name: 'accepts a focus substring and ignores surrounding whitespace',
    quote: '  可靠传输  ',
    expected: 'ok',
  },
  {
    name: 'normalizes full-width focus quotes with NFKC',
    quote: '　３２　',
    expected: 'ok',
  },
  {
    name: 'rejects a focus quote absent from the answer text',
    quote: '不存在的焦点',
    expected: 'absent',
  },
  {
    name: 'rejects a whitespace-only focus quote',
    quote: '   ',
    expected: 'empty',
  },
  {
    name: 'rejects a full-width whitespace-only focus quote',
    quote: '　　',
    expected: 'empty',
  },
]

describe('matchAnchorQuote', () => {
  it.each(ANCHOR_CASES)('$name', ({ origin, quote, expected }) => {
    expect(matchAnchorQuote({ origin, quote }, ANSWER)).toBe(expected)
  })
})

describe('matchFocusQuote', () => {
  const answerText = answerPlainText(ANSWER.markdown)

  it.each(FOCUS_CASES)('$name', ({ quote, expected }) => {
    expect(matchFocusQuote(quote, answerText)).toBe(expected)
  })
})
