import { describe, it, expect } from 'vitest'
import { practiceStep, ROUND_SIZE, shuffle, startPractice } from '../app/lib/practice'

const deck = (n: number) => Array.from({ length: n }, (_, i) => i)

describe('shuffle', () => {
  it('keeps every item and leaves the input alone', () => {
    const input = deck(20)
    const out = shuffle(input)
    expect([...out].sort((a, b) => a - b)).toEqual(input)
    expect(input).toEqual(deck(20))
  })
  it('follows the random source', () => expect(shuffle([1, 2, 3], () => 0)).toEqual([2, 3, 1]))
})

describe('practice round', () => {
  it('starts with at most one round of cards', () => {
    expect(startPractice(deck(25)).queue).toEqual(deck(ROUND_SIZE))
    expect(startPractice(deck(3)).queue).toEqual([0, 1, 2])
  })
  it('drops a known card and sends a missed one to the end of the round', () => {
    const s = practiceStep(startPractice(deck(3)), 'knew')
    expect(s.queue).toEqual([1, 2])
    expect(practiceStep(s, 'again').queue).toEqual([2, 1])
  })
  it('gives the only card left a new turn when it is missed', () => {
    const s = startPractice(['a'])
    const again = practiceStep(s, 'again')
    expect(again.queue).toEqual(['a'])
    expect(again.turn).not.toBe(s.turn)
  })
  it('goes through the whole deck before repeating a card', () => {
    let s = practiceStep(startPractice(deck(12)), 'round')
    expect(s.queue).toEqual([10, 11])
    expect(s.size).toBe(2)
    s = practiceStep(s, 'round')
    expect(s.queue).toEqual(deck(10))
  })
  it('stays empty when there is nothing to practise', () => {
    expect(practiceStep(startPractice([]), 'knew').queue).toEqual([])
  })
})
