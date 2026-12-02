import { describe, it, expect } from 'vitest'
import { NOUNS, VERBS, irregularForms, isIrregularWord } from '../app/lib/irregular'

describe('irregularForms', () => {
  it.each([
    ['take', ['took', 'taken']],
    ['go', ['went', 'gone']],
    ['learn', ['learnt']],
    ['get', ['got', 'gotten']],
    ['prove', ['proven']],
    ['be', ['am', 'is', 'are', 'was', 'were', 'been']],
    ['have', ['has', 'had']],
    ['lie', ['lay', 'lain', 'lying']],
    ['die', ['dying']],
    ['tie', ['tying']],
  ])('lists the forms of the verb %s', (head, forms) => {
    expect(irregularForms(head)).toEqual(forms)
  })

  it.each([
    ['woman', 'women'],
    ['tooth', 'teeth'],
    ['child', 'children'],
    ['person', 'people'],
    ['shelf', 'shelves'],
    ['knife', 'knives'],
    ['crisis', 'crises'],
    ['criterion', 'criteria'],
  ])('lists the plural of the noun %s', (head, plural) => {
    expect(irregularForms(head)).toEqual([plural])
  })

  it.each([
    ['overtake', ['overtook', 'overtaken']],
    ['undergo', ['underwent', 'undergone']],
    ['misunderstand', ['misunderstood']],
    ['rebuild', ['rebuilt']],
    ['undo', ['undid', 'undone']],
    ['outgrow', ['outgrew', 'outgrown']],
    ['withdraw', ['withdrew', 'withdrawn']],
    ['foresee', ['foresaw', 'foreseen']],
    ['uphold', ['upheld']],
    ['befall', ['befell', 'befallen']],
    ['forgo', ['forwent', 'forgone']],
  ])('derives the forms of the prefixed verb %s', (head, forms) => {
    expect(irregularForms(head)).toEqual(forms)
  })

  it('prefers a direct entry over the prefix rule', () => {
    expect(irregularForms('become')).toEqual(['became'])
    // for + get would also give "forgot"/"forgotten", and must give nothing shorter
    expect(irregularForms('forget')).toEqual(['forgot', 'forgotten'])
    expect(irregularForms('understand')).toEqual(['understood'])
    expect(irregularForms('begin')).toEqual(['began', 'begun'])
  })

  it('applies the prefix rule to verbs only', () => {
    expect(irregularForms('rechild')).toEqual([])
    expect(irregularForms('outman')).toEqual([])
  })

  it('returns nothing for a verb whose forms never change', () => {
    expect(irregularForms('cut')).toEqual([])
    expect(irregularForms('reset')).toEqual([])
  })

  it('returns nothing for regular, unknown and Polish words', () => {
    for (const word of ['ignore', 'deliberately', 'zabrać', 'wziąć', 'over', '', 'constructor'])
      expect(irregularForms(word)).toEqual([])
  })
})

describe('isIrregularWord', () => {
  it('knows bases and forms of verbs and nouns', () => {
    for (const word of ['buy', 'brought', 'cost', 'child', 'shelves']) expect(isIrregularWord(word)).toBe(true)
  })
  it('rejects anything else', () => {
    for (const word of ['though', 'bougt', 'taked', 'zabrać', '']) expect(isIrregularWord(word)).toBe(false)
  })
})

describe('the table', () => {
  const entries = [...VERBS, ...NOUNS].map((line) => line.split(' '))

  it('lists each base once', () => {
    const bases = entries.map(([base]) => base)
    expect(bases.filter((base, i) => bases.indexOf(base) !== i)).toEqual([])
  })
  it('holds only lowercase words, with no repeats inside an entry', () => {
    for (const entry of entries) {
      expect(entry.every((word) => /^[a-z]+$/.test(word)), entry.join(' ')).toBe(true)
      expect(new Set(entry).size, entry.join(' ')).toBe(entry.length)
    }
  })
})
