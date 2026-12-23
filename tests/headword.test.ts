import { describe, it, expect } from 'vitest'
import { findHeadwordIndices, headwordPairIndices, highlightHeadword, polishHeadword, tokenMatchesHeadword } from '../app/lib/headword'

describe('tokenMatchesHeadword', () => {
  it('matches identical words', () => {
    expect(tokenMatchesHeadword('deliberately', 'deliberately')).toBe(true)
  })

  it('matches an English inflection via the prefix rule', () => {
    expect(tokenMatchesHeadword('ignored', 'ignore')).toBe(true)
  })

  it('matches a longer suffix inflection the edit distance would miss', () => {
    // "helpful" is 3 edits from "help" — too many for similar(), fine for prefix
    expect(tokenMatchesHeadword('helpful', 'help')).toBe(true)
  })

  it('matches a Polish inflection via edit distance', () => {
    // "ignorowała" vs "ignorować": 2 edits on a 10-letter word
    expect(tokenMatchesHeadword('ignorowała', 'ignorować')).toBe(true)
  })

  it('matches a Polish inflection that swaps the whole ending', () => {
    // 3+ edits and no full prefix — only the shared stem gives these away
    expect(tokenMatchesHeadword('przekaże', 'przekazać')).toBe(true)
    expect(tokenMatchesHeadword('wykorzystałbym', 'wykorzystać')).toBe(true)
    expect(tokenMatchesHeadword('priorytetyzować', 'priorytetyzacja')).toBe(true)
  })

  it('matches a Polish verb whose stem is short and alternates its last consonant', () => {
    // "obsłu-ży" vs "obsłu-giwać": 5 shared letters, one short of STEM, but that
    // covers the whole stem "obsług" except the alternating g→ż
    expect(tokenMatchesHeadword('obsłuży', 'obsługiwać')).toBe(true)
  })

  it('needs the short-stem leeway to cover almost the whole verb stem', () => {
    // "przek-" is 5 shared letters too, but only 5 of the 7 in "przekaz"
    expect(tokenMatchesHeadword('przekonał', 'przekazać')).toBe(false)
  })

  it('gives no short-stem leeway to a verb whose stem is under 6 letters', () => {
    // stems "przyj", "dziel", "zapis": all but one letter would be just 4
    expect(tokenMatchesHeadword('przyjaciel', 'przyjąć')).toBe(false)
    expect(tokenMatchesHeadword('dzielnica', 'dzielić')).toBe(false)
    expect(tokenMatchesHeadword('zapis', 'zapisywać')).toBe(false)
  })

  it('lets a function word grow by one letter', () => {
    expect(tokenMatchesHeadword('ze', 'z')).toBe(true)
  })

  it('keeps short headwords exact-only', () => {
    // "up" must never claim "upset"
    expect(tokenMatchesHeadword('upset', 'up')).toBe(false)
    expect(tokenMatchesHeadword('up', 'up')).toBe(true)
  })

  it('rejects words that only share a short prefix', () => {
    // "nie-"/"prze-" are prefixes half the dictionary shares
    expect(tokenMatchesHeadword('niezmienny', 'nieznany')).toBe(false)
    expect(tokenMatchesHeadword('podróbka', 'podłączyć')).toBe(false)
  })

  it('rejects unrelated words', () => {
    expect(tokenMatchesHeadword('argument', 'deliberately')).toBe(false)
  })

  it('matches an irregular English form, exact spelling only', () => {
    expect(tokenMatchesHeadword('took', 'take')).toBe(true)
    expect(tokenMatchesHeadword('tooke', 'take')).toBe(false)
  })

  it('leaves Polish headwords to the Polish rules', () => {
    expect(tokenMatchesHeadword('wziął', 'brać')).toBe(false)
    expect(tokenMatchesHeadword('poszedł', 'iść')).toBe(false)
  })
})

describe('tokenMatchesHeadword with possessives and regular endings', () => {
  it('matches a possessive of the headword', () => {
    expect(tokenMatchesHeadword("men's", 'man')).toBe(true)
    expect(tokenMatchesHeadword("wife's", 'wife')).toBe(true)
  })
  it('matches a regular ending on a short or respelled stem', () => {
    expect(tokenMatchesHeadword('tried', 'try')).toBe(true)
    expect(tokenMatchesHeadword('running', 'run')).toBe(true)
  })
})

describe('findHeadwordIndices', () => {
  it('prefers a real form of the headword over a lookalike', () => {
    expect(findHeadwordIndices(['i', 'thought', 'the', 'same', 'thing'], 'think')).toEqual([[1]])
    expect(findHeadwordIndices(['he', 'felt', 'sick', 'and', 'fell'], 'feel')).toEqual([[1]])
  })
  it('keeps every real form when several are present', () => {
    expect(findHeadwordIndices(['she', 'makes', 'what', 'he', 'made'], 'make')).toEqual([[1], [4]])
    expect(findHeadwordIndices(['she', 'carried', 'it', 'while', 'carrying', 'him'], 'carry')).toEqual([[1], [4]])
  })
  it('falls back to a lookalike when no real form is present', () => {
    expect(findHeadwordIndices(['she', 'delibrately', 'left'], 'deliberately')).toEqual([[1]])
  })

  it('finds a single word', () => {
    expect(findHeadwordIndices(['she', 'deliberately', 'ignored'], 'deliberately')).toEqual([[1]])
  })

  it('finds a phrasal verb as consecutive tokens', () => {
    expect(findHeadwordIndices(['never', 'give', 'up', 'hope'], 'give up')).toEqual([[1, 2]])
  })

  it('finds every occurrence', () => {
    expect(findHeadwordIndices(['run', 'fast', 'run'], 'run')).toEqual([[0], [2]])
  })

  it('returns [] when absent', () => {
    expect(findHeadwordIndices(['she', 'ignored', 'him'], 'deliberately')).toEqual([])
  })

  it('returns [] for an empty headword', () => {
    expect(findHeadwordIndices(['she'], '')).toEqual([])
    expect(findHeadwordIndices(['she'], null)).toEqual([])
  })

  it('prefers an exact occurrence over a fuzzy lookalike', () => {
    // "help" is a fuzzy prefix-match for "helpful", but the exact occurrence
    // at index 3 must win — the lookalike is not an occurrence at all.
    expect(findHeadwordIndices(['your', 'help', 'was', 'helpful'], 'helpful')).toEqual([[3]])
  })

  it('prefers an exact occurrence over an irregular form', () => {
    expect(findHeadwordIndices(['i', 'take', 'what', 'he', 'took'], 'take')).toEqual([[1]])
  })

  it('matches any alternative in a listed gloss', () => {
    const tokens = ['musisz', 'być', 'zdecydowany']
    expect(findHeadwordIndices(tokens, 'decydujący / zdecydowany')).toEqual([[2]])
    expect(findHeadwordIndices(tokens, 'zdecydowany, stanowczy')).toEqual([[2]])
    expect(findHeadwordIndices(tokens, 'decydujący (zdecydowany)')).toEqual([[2]])
  })

  it('reports one occurrence when two alternatives hit the same spot', () => {
    expect(findHeadwordIndices(['była', 'zdecydowana'], 'zdecydowany / zdecydowana')).toEqual([[1]])
  })
})

describe('highlightHeadword', () => {
  it('bolds the Polish verb of the "cater" card despite the gloss in brackets', () => {
    const segs = highlightHeadword('Ta restauracja obsłuży nasze wesele w przyszłym miesiącu.', 'obsługiwać (np. przyjęcie)')
    expect(segs.filter((s) => s.head).map((s) => s.text)).toEqual(['obsłuży'])
  })

  const rejoin = (s: string, h: string | null) => highlightHeadword(s, h).map((x) => x.text).join('')
  const heads = (s: string, h: string) => highlightHeadword(s, h).filter((x) => x.head).map((x) => x.text)

  it('always reassembles to the exact input', () => {
    const s = 'She deliberately ignored his calls, after the argument!'
    expect(rejoin(s, 'deliberately')).toBe(s)
    expect(rejoin(s, null)).toBe(s)
    expect(rejoin(s, 'absent')).toBe(s)
  })

  it('flags the headword', () => {
    expect(heads('She deliberately ignored him.', 'deliberately')).toEqual(['deliberately'])
  })

  it('keeps punctuation attached to a highlighted word', () => {
    expect(heads('He was ignored, then left.', 'ignore')).toEqual(['ignored,'])
  })

  it('ignores casing', () => {
    expect(heads('Deliberately, she left.', 'deliberately')).toEqual(['Deliberately,'])
  })

  it('flags the matching alternative of a listed gloss', () => {
    expect(heads('Jeśli chcesz być dobrym liderem, musisz być zdecydowany.', 'decydujący / zdecydowany'))
      .toEqual(['zdecydowany.'])
  })

  it('flags a phrase whose function word inflected', () => {
    expect(heads('Ona pracuje wraz ze swoją siostrą.', 'wraz z, obok')).toEqual(['wraz ze'])
  })

  it('flags a phrasal verb as one continuous span', () => {
    expect(heads('Never give up hope.', 'give up')).toEqual(['give up'])
  })

  it('flags a phrase whose verb is irregular (card 74)', () => {
    expect(heads('He opened the box and took it out carefully.', 'take it out')).toEqual(['took it out'])
  })

  it('returns one plain segment when the headword is absent', () => {
    expect(highlightHeadword('She left.', 'deliberately')).toEqual([{ text: 'She left.', head: false }])
  })

  it('handles empty input', () => {
    expect(highlightHeadword('', 'x')).toEqual([])
  })
})

describe('headwordPairIndices', () => {
  const pairs = ['She', 'was', 'Reluctant', 'to lend', 'her car']

  it('marks the pair holding the word, ignoring case', () => {
    expect([...headwordPairIndices(pairs, 'reluctant')]).toEqual([2])
  })

  it('marks the pair holding a multi-word headword', () => {
    expect([...headwordPairIndices(pairs, 'to lend')]).toEqual([3])
  })

  it('marks a pair holding an inflected form', () => {
    expect([...headwordPairIndices(['She', 'lends', 'money'], 'lend')]).toEqual([1])
  })

  it('marks a pair holding an irregular form', () => {
    expect([...headwordPairIndices(['He', 'took it out', 'carefully'], 'take it out')]).toEqual([1])
    expect([...headwordPairIndices(['He', 'took', 'it'], 'take')]).toEqual([1])
  })

  it('marks nothing when the headword is split across pairs', () => {
    expect([...headwordPairIndices(['She wants', 'to', 'lend', 'it'], 'to lend')]).toEqual([])
  })

  it('falls back to an inflected form in one pair when the exact spelling is split across pairs', () => {
    expect([...headwordPairIndices(['to', 'lend it', 'and to lending'], 'to lend')]).toEqual([2])
  })

  it('prefers the exact spelling over a lookalike in another pair', () => {
    expect([...headwordPairIndices(['helpful', 'help'], 'help')]).toEqual([1])
  })

  it('marks nothing without a headword', () => {
    expect([...headwordPairIndices(pairs, null)]).toEqual([])
  })
})

describe('polishHeadword', () => {
  const bitter = {
    word: 'bitter',
    wordPl: 'gorzki',
    sentencePl: 'Czuł się rozgoryczony z powodu utraty pracy.',
    decodeParts: [
      { en: 'He', pl: 'On' }, { en: 'felt', pl: 'czuł się' }, { en: 'bitter', pl: 'rozgoryczony' },
      { en: 'about', pl: 'o' }, { en: 'losing', pl: 'utracie' }, { en: 'his', pl: 'jego' }, { en: 'job.', pl: 'pracy.' },
    ],
  }
  const heads = (card: Parameters<typeof polishHeadword>[0]) =>
    highlightHeadword(card.sentencePl ?? '', polishHeadword(card)).filter((s) => s.head).map((s) => s.text)

  it('takes the Polish from the decode when the gloss is another sense of the word', () => {
    expect(heads(bitter)).toEqual(['rozgoryczony'])
  })

  it('keeps the gloss when the sentence uses it', () => {
    expect(polishHeadword({ ...bitter, sentencePl: 'Ta kawa jest gorzka.' })).toBe('gorzki')
  })

  it('highlights nothing when neither the gloss nor the decode is in the sentence', () => {
    expect(heads({ ...bitter, sentencePl: 'Miał żal o utratę pracy.' })).toEqual([])
  })

  it('matches a decoded phrase with a comma as a whole, never by one of its halves', () => {
    const evenThough = {
      word: 'even though',
      wordPl: 'choć',
      sentencePl: 'Poszedł, chociaż wiedział, że to trudne.',
      decodeParts: [{ en: 'He', pl: 'On' }, { en: 'went', pl: 'poszedł' }, { en: 'even though', pl: 'pomimo tego, że' }],
    }
    expect(heads(evenThough)).toEqual([])
    expect(heads({ ...evenThough, sentencePl: 'Poszedł pomimo tego, że padało.' })).toEqual(['pomimo tego, że'])
  })

  it('ignores a decode too short to tell its word from others', () => {
    const about = { word: 'about', wordPl: 'około', decodeParts: [{ en: 'worried', pl: 'martwi się' }, { en: 'about', pl: 'o' }] }
    expect(heads({ ...about, sentencePl: 'Martwi się tym od rana.' })).toEqual([])
    expect(heads({ ...about, sentencePl: 'Martwi się o egzamin o ósmej.' })).toEqual([])
  })

  it('keeps the gloss without a decode, or when the decode does not hold the word', () => {
    expect(polishHeadword({ ...bitter, decodeParts: null })).toBe('gorzki')
    expect(polishHeadword({ ...bitter, decodeParts: [{ en: 'He', pl: 'On' }] })).toBe('gorzki')
  })
})
