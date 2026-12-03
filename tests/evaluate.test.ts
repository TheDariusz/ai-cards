import { describe, it, expect } from 'vitest'
import { headwordInAnswer, sameAnswer, suggestGrade } from '../app/lib/evaluate'

describe('headwordInAnswer', () => {
  it('finds the headword regardless of word order', () => {
    expect(headwordInAnswer('After the argument she ignored his calls deliberately.', 'deliberately')).toBe('match')
  })
  it('accepts an inflection', () => {
    expect(headwordInAnswer('He ignored me.', 'ignore')).toBe('match')
  })
  it('reports a typo', () => {
    expect(headwordInAnswer('She delibrately ignored him.', 'deliberately')).toBe('typo')
  })
  it('reports a dropped letter as a typo, not a match', () => {
    expect(headwordInAnswer('She deliberatly ignored him.', 'deliberately')).toBe('typo')
  })
  it('does not accept a shorter word that merely prefixes the headword', () => {
    expect(headwordInAnswer('I waited for him.', 'forget')).toBe('missing')
    expect(headwordInAnswer("I don't care.", 'careful')).toBe('missing')
    expect(headwordInAnswer('She is in the room.', 'into')).toBe('missing')
    expect(headwordInAnswer('He went off.', 'offer')).toBe('missing')
    expect(headwordInAnswer('I agree with you.', 'within')).toBe('missing')
  })
  it('treats a word one edit away as a typo — indistinguishable from a real one', () => {
    expect(headwordInAnswer('Please sit.', 'pleased')).toBe('typo')
  })
  it('accepts regular English inflections', () => {
    expect(headwordInAnswer('She kept ignoring me.', 'ignore')).toBe('match')
    expect(headwordInAnswer('He tried again.', 'try')).toBe('match')
    expect(headwordInAnswer('It stopped.', 'stop')).toBe('match')
    expect(headwordInAnswer('She carried it.', 'carry')).toBe('match')
    expect(headwordInAnswer('He relies on her.', 'rely')).toBe('match')
    expect(headwordInAnswer('It happens.', 'happen')).toBe('match')
  })
  it('reports a missing headword', () => {
    expect(headwordInAnswer('She ignored him on purpose.', 'deliberately')).toBe('missing')
  })
  it('finds a phrase headword', () => {
    expect(headwordInAnswer('I will never give up.', 'give up')).toBe('match')
  })
  it('reports a typo inside a phrase headword', () => {
    expect(headwordInAnswer('It was a delibrate choise.', 'deliberate choice')).toBe('typo')
  })
  it('keeps short headwords from claiming longer words', () => {
    expect(headwordInAnswer('I was upset.', 'up')).toBe('missing')
  })
  it('accepts any gloss alternative', () => {
    expect(headwordInAnswer('It was a decisive moment.', 'crucial / decisive')).toBe('match')
  })
  it('finds an irregular form inside a phrase, wherever the phrase sits (card 74)', () => {
    expect(headwordInAnswer('He opened the box and took it out carefully.', 'take it out')).toBe('match')
    expect(headwordInAnswer('He opened the box and carefully took it out', 'take it out')).toBe('match')
  })
  it.each([
    ['went', 'go'], ['bought', 'buy'], ['thought', 'think'], ['kept', 'keep'], ['felt', 'feel'],
    // one edit from the base: these used to pass as typos by accident
    ['made', 'make'], ['came', 'come'], ['given', 'give'], ['known', 'know'],
    ['written', 'write'], ['sent', 'send'], ['built', 'build'],
    ['overtook', 'overtake'], ['misunderstood', 'misunderstand'], ['undid', 'undo'], ['became', 'become'],
    ['children', 'child'], ['shelves', 'shelf'], ['people', 'person'],
  ])('accepts the irregular form %s for %s', (form, head) => {
    expect(headwordInAnswer(`They ${form} there.`, head)).toBe('match')
  })
  it('reports a slip in an irregular form of 5 or more letters as a typo', () => {
    expect(headwordInAnswer('I bougt it.', 'buy')).toBe('typo')
  })
  it('gives no typo leeway to a shorter irregular form', () => {
    expect(headwordInAnswer('He tooke it.', 'take')).toBe('missing')
    expect(headwordInAnswer('I have it.', 'give')).toBe('missing')
    expect(headwordInAnswer('I want it.', 'go')).toBe('missing')
  })
  it('takes no ordinary word for a slip in an irregular form', () => {
    // shorter than 5 letters itself
    expect(headwordInAnswer('It was hard.', 'hear')).toBe('missing')
    // two edits away, which similar() allows from 7 letters
    expect(headwordInAnswer('It was tough.', 'think')).toBe('missing')
    expect(headwordInAnswer('I went through it.', 'think')).toBe('missing')
  })
  it("never takes another verb's form for a typo", () => {
    expect(headwordInAnswer('I brought it.', 'buy')).toBe('missing')
    expect(headwordInAnswer('She taught me.', 'catch')).toBe('missing')
  })
  it('treats a lookalike outside the table as a typo — accepted, like "please"', () => {
    expect(headwordInAnswer('Even though it rained.', 'think')).toBe('typo')
  })
  it('finds the headword in a possessive', () => {
    expect(headwordInAnswer("It is the men's room.", 'man')).toBe('match')
    expect(headwordInAnswer("Women's rights matter.", 'woman')).toBe('match')
    expect(headwordInAnswer("My wife's car.", 'wife')).toBe('match')
    expect(headwordInAnswer("The wives' club.", 'wife')).toBe('match')
    expect(headwordInAnswer("The company's policy changed.", 'company')).toBe('match')
  })
  it('reads a curly apostrophe like a straight one', () => {
    expect(headwordInAnswer('It is the men’s room.', 'man')).toBe('match')
  })
  it('keeps an apostrophe that belongs to the headword', () => {
    expect(headwordInAnswer("Let's go.", "let's")).toBe('match')
    expect(headwordInAnswer("I don't care.", 'careful')).toBe('missing')
  })
  it('does not require the "to" of an infinitive headword', () => {
    expect(headwordInAnswer('She lends money.', 'to lend')).toBe('match')
    expect(headwordInAnswer('She lent me money.', 'to lend')).toBe('match')
  })
  it('keeps a headword that is only "to"', () => {
    expect(headwordInAnswer('I go to work.', 'to')).toBe('match')
    expect(headwordInAnswer('I work.', 'to')).toBe('missing')
  })
})

describe('suggestGrade', () => {
  it.each([
    ['correct', 'missing', 'again'], ['minor', 'missing', 'again'], ['wrong', 'missing', 'again'],
    ['correct', 'typo', 'good'], ['minor', 'typo', 'good'], ['wrong', 'typo', 'again'],
    ['correct', 'match', 'easy'], ['minor', 'match', 'good'], ['wrong', 'match', 'again'],
  ] as const)('%s + %s → %s', (verdict, headword, grade) => {
    expect(suggestGrade(verdict, headword)).toBe(grade)
  })
})

describe('sameAnswer', () => {
  it('ignores a final full stop in either direction', () => {
    expect(sameAnswer('This restaurant will cater our wedding next month.', 'This restaurant will cater our wedding next month')).toBe(true)
    expect(sameAnswer('This restaurant will cater our wedding next month', 'This restaurant will cater our wedding next month.')).toBe(true)
  })

  it('ignores surrounding whitespace', () => {
    expect(sameAnswer('I agree. ', ' I agree')).toBe(true)
  })

  it('still sees any other difference', () => {
    expect(sameAnswer('This restaurant will cater our wedding.', 'The restaurant will cater our wedding.')).toBe(false)
    expect(sameAnswer('Is it ready?', 'Is it ready')).toBe(false)
    expect(sameAnswer('I wonder...', 'I wonder')).toBe(false)
  })
})
