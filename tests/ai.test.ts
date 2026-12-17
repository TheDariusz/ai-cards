import { describe, it, expect } from 'vitest'
import { validateAnswerEvaluation, validateDecodeParts } from '../app/lib/ai'

const VALID = { verdict: 'minor', summaryPl: ' Prawie dobrze. ', corrected: ' She ignored him on purpose. ', notesPl: [' Użyj "deliberately". '] }

describe('validateAnswerEvaluation', () => {
  it('passes a valid evaluation through, trimmed', () => {
    expect(validateAnswerEvaluation(VALID, 'x')).toEqual({
      verdict: 'minor', summaryPl: 'Prawie dobrze.', corrected: 'She ignored him on purpose.', notesPl: ['Użyj "deliberately".'],
    })
  })
  it('rejects an unknown verdict', () => {
    expect(() => validateAnswerEvaluation({ ...VALID, verdict: 'great' }, 'x')).toThrow(/verdict/)
  })
  it('rejects a blank summary', () => {
    expect(() => validateAnswerEvaluation({ ...VALID, summaryPl: ' ' }, 'x')).toThrow(/summaryPl/)
  })
  it('rejects a non-object', () => {
    expect(() => validateAnswerEvaluation('nope', 'x')).toThrow()
  })
  it('keeps at most three notes and drops blank or non-string ones', () => {
    const notes = ['a', ' ', 7, 'b', 'c', 'd']
    expect(validateAnswerEvaluation({ ...VALID, notesPl: notes }, 'x').notesPl).toEqual(['a', 'b', 'c'])
  })
  it('defaults missing notes to an empty list', () => {
    const noNotes = { verdict: VALID.verdict, summaryPl: VALID.summaryPl, corrected: VALID.corrected }
    expect(validateAnswerEvaluation(noNotes, 'x').notesPl).toEqual([])
  })
  it('falls back to the typed sentence when corrected is blank', () => {
    expect(validateAnswerEvaluation({ ...VALID, corrected: '' }, 'my sentence').corrected).toBe('my sentence')
  })
})

describe('validateDecodeParts', () => {
  const sentence = 'Having said that, I still like him.'

  it('joins a part with an empty Polish translation to the one before it', () => {
    const parts = [
      { en: 'Having', pl: 'Mimo to,' },
      { en: 'said', pl: '' },
      { en: 'that,', pl: ' ' },
      { en: 'I', pl: 'ja' },
      { en: 'still', pl: 'wciąż' },
      { en: 'like', pl: 'lubię' },
      { en: 'him.', pl: 'go.' },
    ]
    expect(validateDecodeParts(parts, sentence, 'having said that')).toEqual([
      { en: 'Having said that,', pl: 'Mimo to,' },
      { en: 'I', pl: 'ja' },
      { en: 'still', pl: 'wciąż' },
      { en: 'like', pl: 'lubię' },
      { en: 'him.', pl: 'go.' },
    ])
  })

  it('joins leading untranslated parts to the first translated one', () => {
    const parts = [
      { en: 'Having', pl: '' },
      { en: 'said', pl: '' },
      { en: 'that,', pl: 'Mimo to,' },
      { en: 'I', pl: 'ja' },
      { en: 'still', pl: 'wciąż' },
      { en: 'like', pl: 'lubię' },
      { en: 'him.', pl: 'go.' },
    ]
    expect(validateDecodeParts(parts, sentence, 'having said that')[0]).toEqual({ en: 'Having said that,', pl: 'Mimo to,' })
  })

  it('treats a missing pl like an empty one', () => {
    const parts = [{ en: 'Having said', pl: 'Mimo' }, { en: 'that,' }, { en: 'I', pl: 'ja' }, { en: 'still', pl: 'wciąż' }, { en: 'like', pl: 'lubię' }, { en: 'him.', pl: 'go.' }]
    expect(validateDecodeParts(parts, sentence, 'having said that')[0]).toEqual({ en: 'Having said that,', pl: 'Mimo' })
  })

  it('still rejects an empty English part', () => {
    expect(() => validateDecodeParts([{ en: ' ', pl: 'x' }], 'x')).toThrow(/non-empty en/)
  })

  it('lets a long target phrase stay in one part', () => {
    const parts = [
      { en: 'On the other hand,', pl: 'Z drugiej strony,' },
      { en: 'it', pl: 'to' },
      { en: 'is', pl: 'jest' },
      { en: 'cheap.', pl: 'tanie.' },
    ]
    expect(validateDecodeParts(parts, 'On the other hand, it is cheap.', 'on the other hand')).toEqual(parts)
  })

  it('still rejects a four-word group that is not the target phrase', () => {
    const parts = [
      { en: 'On the other hand,', pl: 'Z drugiej strony,' },
      { en: 'it', pl: 'to' },
      { en: 'is', pl: 'jest' },
      { en: 'cheap.', pl: 'tanie.' },
    ]
    expect(() => validateDecodeParts(parts, 'On the other hand, it is cheap.', 'cheap')).toThrow(/at most three/)
  })
})
