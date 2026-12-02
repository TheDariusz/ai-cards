import type { AnswerVerdict } from './ai'
import type { HeadwordStatus } from './diff'
import { headwordVariants, normalize, similar } from './headword'
import { irregularForms, isIrregularWord } from './irregular'
import type { Grade } from './srs'

const SUFFIXES = ['s', 'es', 'd', 'ed', 'ing', 'er', 'est', 'ly']

// A typed English token is the headword, a regular inflection of it or one of its
// irregular forms ("took" for "take"). Stricter than tokenMatchesHeadword on
// purpose: on free learner input a shorter word that merely prefixes the headword
// ("for" / "forget") must not pass.
function inflectsHeadword(word: string, head: string): boolean {
  if (word === head || irregularForms(head).includes(word)) return true
  const stems = [head]
  if (head.endsWith('e')) stems.push(head.slice(0, -1)) // ignore → ignoring
  if (/[^aeiou]y$/.test(head)) stems.push(`${head.slice(0, -1)}i`) // carry → carried
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(head)) stems.push(head + head.at(-1)) // stop → stopped
  return stems.some((stem) => SUFFIXES.some((suffix) => word === stem + suffix))
}

// A slip in an irregular form ("bougt" for "buy"). Below 5 letters one edit reaches
// other common words ("have" / "gave"), and a word from the table is that other
// word, not a slip ("brought" is never a misspelt "bought").
const MIN_IRREGULAR_TYPO = 5

function misspellsIrregularForm(word: string, head: string): boolean {
  return (
    !isIrregularWord(word) &&
    irregularForms(head).some((form) => form.length >= MIN_IRREGULAR_TYPO && similar(word, form))
  )
}

// "to lend" also counts without its "to": "She lends money."
function withOptionalTo(variant: string[]): string[][] {
  return variant.length > 1 && variant[0] === 'to' ? [variant, variant.slice(1)] : [variant]
}

// Where the headword sits in a free-form answer — scanned over every position,
// never aligned against the reference, so a reordered paraphrase still finds it.
export function headwordInAnswer(typed: string, headword: string): HeadwordStatus {
  const tokens = normalize(typed)
  const variants = headwordVariants(headword).flatMap(withOptionalTo)
  const occurs = (matches: (word: string, head: string) => boolean) =>
    variants.some((v) => {
      for (let i = 0; i + v.length <= tokens.length; i++) {
        if (v.every((head, k) => matches(tokens[i + k], head))) return true
      }
      return false
    })
  if (occurs(inflectsHeadword)) return 'match'
  const nearly = (word: string, head: string) =>
    inflectsHeadword(word, head) || similar(word, head) || misspellsIrregularForm(word, head)
  if (occurs(nearly)) return 'typo'
  return 'missing'
}

const GRADE_BY_VERDICT: Record<AnswerVerdict, Grade> = { correct: 'easy', minor: 'good', wrong: 'again' }

export function suggestGrade(verdict: AnswerVerdict, headword: HeadwordStatus): Grade {
  if (headword === 'missing') return 'again' // the tested word is the point of the card
  const grade = GRADE_BY_VERDICT[verdict]
  return headword === 'typo' && grade === 'easy' ? 'good' : grade
}

// A final full stop is not part of the answer: typed without one, or the AI's
// correction adding one, is still the same sentence. Other end punctuation ("?")
// changes the sentence, so it still counts.
const endStop = (s: string) => s.trim().replace(/\.$/, '').trimEnd()

export function sameAnswer(a: string, b: string): boolean {
  return endStop(a) === endStop(b)
}
