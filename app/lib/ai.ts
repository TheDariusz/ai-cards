import { findHeadwordIndices, headwordVariants, normalize } from './headword'

export interface DecodePart {
  en: string
  pl: string
}

export interface CardContent {
  wordPl: string
  explanationEn: string
  sentenceEn: string
  sentencePl: string
  decodeParts: DecodePart[]
}

export type AnswerVerdict = 'correct' | 'minor' | 'wrong'

export interface AnswerEvaluation {
  verdict: AnswerVerdict
  summaryPl: string
  corrected: string
  notesPl: string[]
}

export interface AnswerToEvaluate {
  word: string
  wordPl: string | null
  sentencePl: string
  sentenceEn: string
  typed: string
}

const VERDICTS: readonly AnswerVerdict[] = ['correct', 'minor', 'wrong']
const MAX_NOTES = 3

export function validateAnswerEvaluation(value: unknown, typed: string): AnswerEvaluation {
  if (!value || typeof value !== 'object') throw new Error('answer evaluation must be an object')
  const parsed = value as Partial<Record<keyof AnswerEvaluation, unknown>>
  if (!VERDICTS.includes(parsed.verdict as AnswerVerdict)) {
    throw new Error(`answer evaluation has invalid verdict: ${String(parsed.verdict)}`)
  }
  if (typeof parsed.summaryPl !== 'string' || !parsed.summaryPl.trim()) {
    throw new Error('answer evaluation missing summaryPl')
  }
  const corrected = typeof parsed.corrected === 'string' ? parsed.corrected.trim() : ''
  const notes = Array.isArray(parsed.notesPl) ? parsed.notesPl : []
  return {
    verdict: parsed.verdict as AnswerVerdict,
    summaryPl: parsed.summaryPl.trim(),
    corrected: corrected || typed,
    notesPl: notes
      .filter((note): note is string => typeof note === 'string' && note.trim() !== '')
      .map((note) => note.trim())
      .slice(0, MAX_NOTES),
  }
}

export type UsageKind = 'card' | 'evaluate' | 'tts'

// One billed OpenRouter response; costMicros is USD × 1e6 (1 credit = 1,000).
export interface UsageEvent {
  kind: UsageKind
  model: string
  costMicros: number
  promptTokens: number | null
  completionTokens: number | null
  characters: number | null
  generationId: string | null
}

export interface AiProvider {
  generateCard(word: string, hint?: string): Promise<CardContent>
  evaluateAnswer(input: AnswerToEvaluate): Promise<AnswerEvaluation>
  tts(text: string): Promise<ArrayBuffer>
}

export function validateCardContent(value: unknown, headword?: string): CardContent {
  if (!value || typeof value !== 'object') throw new Error('card content must be an object')
  const parsed = value as Partial<Record<keyof CardContent, unknown>>
  for (const key of ['wordPl', 'explanationEn', 'sentenceEn', 'sentencePl'] as const) {
    if (typeof parsed[key] !== 'string' || !parsed[key].trim()) {
      throw new Error(`card content missing ${key}`)
    }
  }
  const sentenceEn = parsed.sentenceEn as string
  return {
    wordPl: parsed.wordPl as string,
    explanationEn: parsed.explanationEn as string,
    sentenceEn,
    sentencePl: parsed.sentencePl as string,
    decodeParts: validateDecodeParts(parsed.decodeParts, sentenceEn, headword),
  }
}

// `headword` is the card's word or phrase: the part that holds it may group more than
// three words ("on the other hand"), and counts as one word for the grouping check.
export function validateDecodeParts(value: unknown, sentenceEn: string, headword?: string): DecodePart[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 24) {
    throw new Error('card content decodeParts must be a non-empty array')
  }
  const raw = value.map((part, index) => {
    if (!part || typeof part !== 'object') throw new Error(`decodeParts[${index}] must be an object`)
    const { en, pl } = part as { en?: unknown; pl?: unknown }
    if (typeof en !== 'string' || !en.trim() || (pl !== undefined && pl !== null && typeof pl !== 'string')) {
      throw new Error(`decodeParts[${index}] must contain a non-empty en string`)
    }
    return { en: en.trim(), pl: typeof pl === 'string' ? pl.trim() : '' }
  })
  const parts = mergeUntranslated(raw)
  if (normalizeSpaces(parts.map((part) => part.en).join(' ')) !== normalizeSpaces(sentenceEn)) {
    throw new Error('decodeParts English fragments must reproduce sentenceEn in order')
  }
  // counted per variant, as findHeadwordIndices matches them: "give up / quit" is a two-word headword
  const headWords = Math.max(1, ...headwordVariants(headword).map((variant) => variant.length))
  const holdsHeadword = (en: string) =>
    headWords > 1 && findHeadwordIndices(normalize(en), headword).length > 0
  if (parts.some((part) => {
    const count = words(part.en).length
    return count > 3 && !(count <= headWords + 1 && holdsHeadword(part.en))
  })) {
    throw new Error('decodeParts may group at most three English words in one expression')
  }
  // a multi-word headword decoded as one part is one unit, not a too-broad grouping
  const sentenceWordCount = words(sentenceEn).length - Math.max(0, headWords - 1)
  if (parts.length < Math.ceil(sentenceWordCount * 0.6)) {
    throw new Error('decodeParts are too broadly grouped; decode individual words by default')
  }
  return parts
}

// One Polish word often covers several English ones ("Having said that," → "Mimo to,"),
// and models then leave the other parts' Polish empty. Such a part joins its neighbour,
// the one before it (or after it, at the start), instead of failing the whole card.
function mergeUntranslated(parts: DecodePart[]): DecodePart[] {
  if (parts.every((part) => !part.pl)) throw new Error('decodeParts must contain non-empty pl strings')
  const merged: DecodePart[] = []
  let leading: string[] = []
  for (const part of parts) {
    if (part.pl) {
      merged.push({ en: [...leading, part.en].join(' '), pl: part.pl })
      leading = []
    } else if (merged.length > 0) {
      merged[merged.length - 1].en += ` ${part.en}`
    } else {
      leading.push(part.en)
    }
  }
  return merged
}

export function decodePartsToText(parts: DecodePart[] | null): string {
  return parts?.map((part) => `${part.en} | ${part.pl}`).join('\n') ?? ''
}

export function decodePartsFromText(text: string, sentenceEn: string, headword?: string): DecodePart[] | null {
  if (!text.trim()) return null
  const parts = text.trim().split(/\r?\n/).map((line, index) => {
    const separator = line.indexOf('|')
    if (separator < 0) throw new Error(`Decode line ${index + 1} needs an English | Polish separator`)
    return { en: line.slice(0, separator), pl: line.slice(separator + 1) }
  })
  return validateDecodeParts(parts, sentenceEn, headword)
}

function normalizeSpaces(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function words(value: string): string[] {
  return normalizeSpaces(value).split(' ').filter(Boolean)
}
