// Irregular forms of English verbs and nouns. Each line is the base followed by
// the forms the regular endings cannot produce: "takes" and "taking" are not here.
// A verb that never changes ("cut") is a base with no forms, so that
// isIrregularWord still knows it.
export const VERBS = [
  'arise arose arisen', 'awake awoke awoken', 'babysit babysat', 'be am is are was were been',
  'bear bore borne born', 'beat beaten', 'become became', 'beget begot begotten',
  'begin began begun', 'bend bent', 'bereave bereft', 'beseech besought', 'bet', 'bid bade bidden',
  'bind bound', 'bite bit bitten', 'bleed bled', 'blow blew blown', 'break broke broken',
  'breed bred', 'bring brought', 'broadcast', 'build built', 'burn burnt', 'burst', 'bust',
  'buy bought', 'cast', 'catch caught', 'choose chose chosen', 'cleave cleft clove cloven',
  'cling clung', 'come came', 'cost', 'creep crept', 'cut', 'deal dealt', 'die dying', 'dig dug',
  'dive dove', 'do did done', 'draw drew drawn', 'dream dreamt', 'drink drank drunk',
  'drive drove driven', 'dwell dwelt', 'eat ate eaten', 'fall fell fallen', 'feed fed', 'feel felt',
  'fight fought', 'find found', 'fit', 'flee fled', 'fling flung', 'fly flew flown',
  'forbid forbade forbidden', 'forecast', 'forget forgot forgotten', 'forgive forgave forgiven',
  'forsake forsook forsaken', 'freeze froze frozen', 'get got gotten', 'give gave given',
  'go went gone', 'grind ground', 'grow grew grown', 'hang hung', 'have has had', 'hear heard',
  'hew hewn', 'hide hid hidden', 'hit', 'hold held', 'hurt', 'keep kept', 'kneel knelt', 'knit',
  'know knew known', 'lay laid', 'lead led', 'lean leant', 'leap leapt', 'learn learnt',
  'leave left', 'lend lent', 'let', 'lie lay lain lying', 'light lit', 'lose lost', 'make made',
  'mean meant', 'meet met', 'melt molten', 'mow mown', 'offset', 'partake partook partaken',
  'pay paid', 'plead pled', 'prove proven', 'put', 'quit quitting', 'read', 'rend rent', 'rid',
  'ride rode ridden', 'ring rang rung', 'rise rose risen', 'run ran', 'saw sawn', 'say said',
  'see saw seen', 'seek sought', 'sell sold', 'send sent', 'set', 'sew sewn', 'shake shook shaken',
  'shave shaven', 'shear shorn', 'shed', 'shine shone', 'shoe shod', 'shoot shot', 'show shown',
  'shrink shrank shrunk shrunken', 'shut', 'sing sang sung', 'sink sank sunk sunken', 'sit sat',
  'slay slew slain', 'sleep slept', 'slide slid', 'sling slung', 'slink slunk', 'slit',
  'smell smelt', 'smite smote smitten', 'sneak snuck', 'sow sown', 'speak spoke spoken',
  'speed sped', 'spell spelt', 'spend spent', 'spill spilt', 'spin spun', 'spit spat', 'split',
  'spoil spoilt', 'spread', 'spring sprang sprung', 'stand stood', 'steal stole stolen',
  'stick stuck', 'sting stung', 'stink stank stunk', 'strew strewn', 'stride strode stridden',
  'strike struck stricken', 'string strung', 'strive strove striven', 'swear swore sworn', 'sweat',
  'sweep swept', 'swell swollen', 'swim swam swum', 'swing swung', 'take took taken',
  'teach taught', 'tear tore torn', 'tell told', 'think thought', 'throw threw thrown', 'thrust',
  'tie tying', 'tread trod trodden', 'understand understood', 'vie vying', 'wake woke woken',
  'wear wore worn', 'weave wove woven', 'wed', 'weep wept', 'wet', 'win won', 'wind wound',
  'wring wrung', 'write wrote written',
]

export const NOUNS = [
  'man men', 'woman women', 'foot feet', 'tooth teeth', 'goose geese', 'mouse mice',
  'child children', 'person people', 'knife knives', 'life lives', 'wife wives', 'leaf leaves',
  'half halves', 'shelf shelves', 'wolf wolves', 'thief thieves', 'loaf loaves', 'calf calves',
  'self selves', 'scarf scarves', 'analysis analyses', 'crisis crises', 'basis bases',
  'thesis theses', 'diagnosis diagnoses', 'criterion criteria', 'phenomenon phenomena',
]

const PREFIXES = ['over', 'under', 'mis', 're', 'un', 'out', 'with', 'fore', 'up', 'be', 'for']

const index = (lines: string[]) =>
  new Map(lines.map((line) => {
    const [base, ...forms] = line.split(' ')
    return [base, forms] as const
  }))

const verbs = index(VERBS)
const nouns = index(NOUNS)
const words = new Set([...VERBS, ...NOUNS].flatMap((line) => line.split(' ')))

// The irregular forms of one normalized token, never the token itself. A direct
// entry wins; only a headword without one is read as prefix + verb ("overtake").
export function irregularForms(head: string): string[] {
  const direct = verbs.get(head) ?? nouns.get(head)
  if (direct) return direct
  for (const prefix of PREFIXES) {
    const forms = head.startsWith(prefix) ? verbs.get(head.slice(prefix.length)) : undefined
    if (forms) return forms.map((form) => prefix + form)
  }
  return []
}

// The word is a base or a form listed above. Prefixed verbs are derived, not listed.
export function isIrregularWord(word: string): boolean {
  return words.has(word)
}
