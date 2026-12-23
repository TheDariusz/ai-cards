// Practice runs entirely in the browser over a shuffled deck of learned cards; nothing is saved.
export const ROUND_SIZE = 10

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export interface PracticeState<T> {
  deck: T[] // every card, shuffled once
  next: number // where the following round starts in the deck
  queue: T[] // cards left in this round, the current one first
  size: number // how many cards this round has
  turn: number // grows with every answer, so a card that comes straight back starts fresh
}

export type PracticeAction = 'knew' | 'again' | 'round'

export function startPractice<T>(deck: T[]): PracticeState<T> {
  const queue = deck.slice(0, ROUND_SIZE)
  return { deck, next: queue.length, queue, size: queue.length, turn: 0 }
}

export function practiceStep<T>(s: PracticeState<T>, action: PracticeAction): PracticeState<T> {
  if (action === 'round') {
    // past the end the deck starts over
    const from = s.next >= s.deck.length ? 0 : s.next
    const queue = s.deck.slice(from, from + ROUND_SIZE)
    return { ...s, next: from + queue.length, queue, size: queue.length, turn: s.turn + 1 }
  }
  const [current, ...rest] = s.queue
  if (current === undefined) return s
  return { ...s, queue: action === 'again' ? [...rest, current] : rest, turn: s.turn + 1 }
}
