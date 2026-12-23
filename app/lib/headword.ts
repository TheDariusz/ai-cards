import { irregularForms } from './irregular'

// Locating the tested word (headword) inside a sentence, tolerating the
// inflections Polish and English put on it ("ignorować" → "ignorowała").

export function normalize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/’/g, "'") // phones type the curly one
    .replace(/[^\p{L}\p{N}'\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
  return dp[a.length][b.length]
}

// Edit distance has to scale with word length: 2 edits on a 3-letter word means
// "shares one letter" ("the"/"use"), which is not a typo — it's a different word.
export function similar(a: string, b: string): boolean {
  if (a === b || Math.min(a.length, b.length) < 4) return false
  return levenshtein(a, b) <= (Math.max(a.length, b.length) >= 7 ? 2 : 1)
}

// Polish swaps the whole ending while keeping the stem ("przekazać" →
// "przekaże", "priorytetyzacja" → "priorytetyzować"): too many edits for
// similar() and no full startsWith, so a long shared stem is its own signal.
// 6 is long enough that the common prefixes ("nie-", "prze-", "wy-") don't
// reach it on their own.
const STEM = 6

function sharedPrefixLength(a: string, b: string): number {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

// A Polish verb with a short stem can still fall below STEM: "obsługiwać" →
// "obsłuży" shares only "obsłu", because the stem's last consonant alternates
// (g→ż, like z→ż in "przekazać" → "przekaże"). So for an infinitive headword,
// sharing all but the last letter of its stem is enough — "przekonał" shares
// "przek" with "przekazać" too, yet that is 2 short of the stem "przekaz".
// The stem itself must still be STEM letters long: on a shorter one the
// leeway leaves 4 letters, and "przyjaciel" would pass for "przyjąć".
const VERB_ENDING = /(owywać|iwać|ywać|ować|ać|ić|yć|eć|ąć|uć)$/

function sharesShortVerbStem(head: string, shared: number): boolean {
  const ending = head.match(VERB_ENDING)
  if (!ending) return false
  const stem = head.length - ending[0].length
  return stem >= STEM && shared >= stem - 1
}

const SUFFIXES = ['s', 'es', 'd', 'ed', 'ing', 'er', 'est', 'ly']

function inflects(word: string, head: string): boolean {
  if (word === head || irregularForms(head).includes(word)) return true
  const stems = [head]
  if (head.endsWith('e')) stems.push(head.slice(0, -1)) // ignore → ignoring
  if (/[^aeiou]y$/.test(head)) stems.push(`${head.slice(0, -1)}i`) // carry → carried
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(head)) stems.push(head + head.at(-1)) // stop → stopped
  return stems.some((stem) => SUFFIXES.some((suffix) => word === stem + suffix))
}

// "men's" → "men", "wives'" → "wives"
const withoutPossessive = (word: string) => word.replace(/'s?$/, '')

// An English token is the headword, a regular inflection of it, one of its
// irregular forms ("took" for "take") or a possessive of any of those ("men's").
// Stricter than tokenMatchesHeadword on purpose: on free learner input a shorter
// word that merely prefixes the headword ("for" / "forget") must not pass.
export function inflectsHeadword(word: string, head: string): boolean {
  return inflects(word, head) || inflects(withoutPossessive(word), head)
}

// One normalized sentence token vs one normalized headword token, lookalikes
// left out: a form the inflection rules of either language produce.
function formOfHeadword(word: string, head: string): boolean {
  if (inflectsHeadword(word, head)) return true
  if (
    head.length >= 4 &&
    Math.abs(word.length - head.length) <= 3 &&
    (word.startsWith(head) || head.startsWith(word))
  )
    return true
  const shared = sharedPrefixLength(word, head)
  if (shared >= STEM || sharesShortVerbStem(head, shared)) return true
  // Function words inflect too ("wraz z" → "wraz ze"), but one extra letter is
  // all the leeway they get — "up" must never claim "upset".
  return word.length === head.length + 1 && word.startsWith(head)
}

// The same, with a lookalike allowed: an inflection the rules above miss or a
// typo. Not exact — similar() deliberately returns false for identical words.
export function tokenMatchesHeadword(word: string, head: string): boolean {
  return formOfHeadword(word, head) || similar(word, head)
}

// A single non-overlapping scan for occurrences of `headTokens` in `tokens`,
// using `matches` to decide whether a sentence token counts as one head token.
function scanHeadwordIndices(
  tokens: string[],
  headTokens: string[],
  matches: (word: string, head: string) => boolean,
): number[][] {
  const out: number[][] = []
  for (let i = 0; i + headTokens.length <= tokens.length; i++) {
    if (headTokens.every((h, k) => matches(tokens[i + k], h))) {
      out.push(headTokens.map((_, k) => i + k))
      i += headTokens.length - 1
    }
  }
  return out
}

// A gloss often lists alternatives ("decydujący / zdecydowany") — each is its
// own candidate headword and a hit on any of them counts. Spaces are not
// separators: a headword can be a phrase ("give up").
export function headwordVariants(headword: string | null | undefined): string[][] {
  if (!headword) return []
  return headword.split(/[/,;|()]+/).map(normalize).filter((v) => v.length > 0)
}

// All non-overlapping occurrences of the headword inside `tokens`, each as the
// run of consecutive indices it covers.
//
// Exact occurrences must outrank same-root lookalikes (e.g. "help" fuzzy-
// matching "helpful"): a fuzzy match is only ever a fallback for when the
// headword truly isn't spelled out verbatim, never a competitor to a spot
// where it is. Real forms outrank lookalikes the same way ("thought" over
// "thing" for "think"). So three passes, each only when the one before finds
// nothing: exact, then forms of the headword, then lookalikes.
//
// `accept` drops occurrences the caller can't use before that choice, so an unusable
// exact hit never hides a usable fuzzy one.
export function findHeadwordIndices(
  tokens: string[],
  headword: string | null | undefined,
  accept: (occ: number[]) => boolean = () => true,
): number[][] {
  const variants = headwordVariants(headword)
  const scan = (matches: (word: string, head: string) => boolean) =>
    variants
      .flatMap((v) => scanHeadwordIndices(tokens, v, matches))
      .sort((a, b) => a[0] - b[0])
      // two variants can land on the same spot ("zdecydowany / zdecydowana")
      .filter((occ, i, all) => i === 0 || occ[0] !== all[i - 1][0])
      .filter(accept)
  for (const matches of [(word: string, head: string) => word === head, formOfHeadword]) {
    const found = scan(matches)
    if (found.length > 0) return found
  }
  return scan(tokenMatchesHeadword)
}

export interface Segment { text: string; head: boolean }

// Split a sentence into segments that re-concatenate exactly to the input,
// with headword occurrences flagged — punctuation stays attached to its word.
export function highlightHeadword(sentence: string, headword: string | null | undefined): Segment[] {
  if (!sentence) return []
  const parts = sentence.split(/(\s+)/) // capturing split: join('') round-trips
  // Each non-whitespace part normalizes to at most one token (its "shadow")
  const words = parts
    .map((part, partIndex) => ({ partIndex, norm: normalize(part)[0] ?? '' }))
    .filter((w) => w.norm !== '')
  const occs = findHeadwordIndices(words.map((w) => w.norm), headword)
  const headParts = new Set<number>()
  for (const occ of occs) {
    const first = words[occ[0]].partIndex
    const last = words[occ[occ.length - 1]].partIndex
    for (let p = first; p <= last; p++) headParts.add(p) // interior whitespace bolds too
  }
  const segments: Segment[] = []
  parts.forEach((text, p) => {
    if (!text) return
    const head = headParts.has(p)
    const prev = segments[segments.length - 1]
    if (prev && prev.head === head) prev.text += text
    else segments.push({ text, head })
  })
  return segments
}

// Which decode pairs hold the headword, by index. An occurrence counts only when it
// sits inside one pair's English part. The pairs are scanned as one sentence, so an
// exact spelling in one pair outranks a lookalike in another, as in findHeadwordIndices.
export function headwordPairIndices(pairs: string[], headword: string | null | undefined): Set<number> {
  const owner: number[] = []
  const tokens = pairs.flatMap((en, pair) => normalize(en).map((token) => {
    owner.push(pair)
    return token
  }))
  const inOnePair = (occ: number[]) => occ.every((i) => owner[i] === owner[occ[0]])
  return new Set(findHeadwordIndices(tokens, headword, inOnePair).map((occ) => owner[occ[0]]))
}

// The Polish to highlight in a card's Polish sentence. `wordPl` is a dictionary gloss, and the
// sentence may use the word in another sense ("bitter" = "gorzki", yet "He felt bitter" =
// "Czuł się rozgoryczony"). No rule on spelling links those two, but the decode does: the pair
// holding the English word carries its Polish in this very sentence. Only a fallback, because
// the decode is literal and the natural sentence may word it differently. A comma inside a
// decode is punctuation ("pomimo tego, że"), not the separator of alternatives it is in a gloss.
// A decode of one or two letters ("about" → "o") is skipped: it would claim "od", or every "o".
export function polishHeadword(card: {
  word: string
  wordPl: string | null
  sentencePl: string | null
  decodeParts: { en: string; pl: string }[] | null
}): string | null {
  const { word, wordPl, decodeParts } = card
  const tokens = normalize(card.sentencePl ?? '')
  if (!decodeParts || findHeadwordIndices(tokens, wordPl).length > 0) return wordPl
  const held = headwordPairIndices(decodeParts.map((part) => part.en), word)
  const decoded = decodeParts
    .filter((part, i) => held.has(i) && normalize(part.pl).some((token) => token.length > 2))
    .map((part) => part.pl.replace(/,/g, ' '))
    .join(' / ')
  return decoded || wordPl
}
