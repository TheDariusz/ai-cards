# Recognize Irregular Forms of the Headword Implementation Plan

## Overview

The headword check knows only regular English endings, so a correct answer that uses an irregular form (`took` for `take`) is reported as "Brakuje głównego słowa" and the suggested grade is forced to "Jeszcze raz". This plan adds a table of irregular forms and uses it in the answer check and in headword bolding.

## Current State Analysis

All results below were reproduced by running the code on 2026-12-02.

- `headwordInAnswer('He opened the box and took it out carefully.', 'take it out')` returns `missing`. `suggestGrade` turns `missing` into `again` whatever the AI verdict is (`app/lib/evaluate.ts:41`). This is card 74; even the card's own reference sentence fails.
- `inflectsHeadword` (`app/lib/evaluate.ts:12`) accepts the headword plus the suffixes in `SUFFIXES` on four stem variants. Its comment states that irregular forms are not recognized.
- Irregular forms fall into two wrong buckets today:
  - `missing` (grade forced to `again`): `went`/`go`, `bought`/`buy`, `thought`/`think`, `kept`/`keep`, `felt`/`feel`, `overtook`/`overtake`, `children`/`child`.
  - `typo` by accident, because the form is one edit from the base (grade capped at `good`, and the line "W głównym słowie jest literówka" shows): `made`/`make`, `came`/`come`, `given`/`give`, `known`/`know`, `written`/`write`, `sent`/`send`, `built`/`build`.
- `tokenMatchesHeadword('took', 'take')` is `false` (`app/lib/headword.ts:64`). `highlightHeadword` therefore bolds nothing in the reference sentence, and `headwordPairIndices` marks no pair in the Learn decode grid. With no headword found in the reference, `diffAnswer` (`app/lib/diff.ts:27`) gives the headword no extra weight in the offline fallback score.
- A wrong regularised form already passes: `taked` is a `match` for `take` (stem `tak` + `ed`). The headword check leaves grammar to the AI; this plan keeps that.
- With the headword `to lend`, the answer "She lends money." is `missing`, because the variant requires the literal token `to`.
- Both callers run in the browser (`app/routes/review.tsx:177`, `app/routes/learn.tsx:40`), so anything these modules import ships in the client bundle.
- `tokenMatchesHeadword` also serves Polish sentences (`wordPl` against `sentencePl`).

## Desired End State

An answer that uses any standard irregular form of the headword is a `match`. The reference sentence, the AI's corrected sentence and the decode grid bold that form. A one-letter slip in an irregular form of 5 or more letters is a `typo`. A headword saved as `to` + verb accepts answers without `to`.

Verify with `npm test` (new and existing cases) and by reviewing card 74 after deploy.

### Key Discoveries:

- `headwordInAnswer` runs a strict pass, then a lenient pass, over every token position (`app/lib/evaluate.ts:24-36`). Irregular forms slot into both passes without changing that structure.
- `findHeadwordIndices` tries exact spelling first and falls back to `tokenMatchesHeadword` (`app/lib/headword.ts:126-127`). An irregular form therefore never competes with a spot where the headword is spelled out.
- The strict check is deliberately stricter than the bolding check: `for` must not pass for `forget` (`tests/evaluate.test.ts:17-23`). The prefix rule in this plan reads `forget` as `for` + `get`; it must produce `forgot`/`forgotten` and nothing shorter.
- `similar` refuses words under 4 letters and allows 1 edit below 7 letters (`app/lib/headword.ts:28-31`). At 4 letters it would let `have` pass for `gave` and `want` for `went`, which is why the typo rule here starts at 5.

## What We're NOT Doing

- Separated phrasal verbs (`hook the printer up`, `took the book out` for `take it out`). They need a different rule.
- Typos in irregular forms of 4 letters or fewer: `tooke` for `took` stays `missing`.
- Comparatives (`good` → `better`).
- Making `to` optional in bolding or the decode grid. `tests/headword.test.ts:166-180` pins that behaviour and it stays.
- Compound nouns that are not in the table (`businessman` → `businessmen`). Only listed nouns are recognised.
- Contractions (`I'm` for a headword with `be`).
- Judging whether the form is grammatically right. `taked` stays a `match`; the AI verdict covers grammar.
- Any change to the AI prompt, the schema, the UI or the i18n strings.

## Implementation Approach

Put the data and its lookup in one new pure module, `app/lib/irregular.ts`, with no imports from the rest of the app. `headword.ts` and `evaluate.ts` call the lookup; neither holds any table data. The table stores only what the regular rules cannot produce, so regular forms (`takes`, `taking`) keep coming from `inflectsHeadword`.

Phase 1 delivers the module and its tests on its own, so the table can be reviewed before any behaviour changes. Phase 2 wires it in. Phase 3 updates the documents that describe the old behaviour.

## Critical Implementation Details

**Typo guard.** The 5-letter threshold alone still lets one verb's form pass as a typo of another's: `brought` is one edit from `bought`, `taught` from `caught`. A typed token that is itself a base or a form in the table is never an irregular-form typo. Lookalikes outside the table remain (`though`/`thought`, `sound`/`found`, `heart`/`heard`) and report `typo`; this is accepted and pinned by a test, like `please`/`pleased` at `tests/evaluate.test.ts:24`.

**Direct entry before prefix rule.** `become`, `begin`, `forget` and `understand` could each be read as prefix + base. Look the whole headword up first and derive from a prefix only when it has no entry, so a derived form never overrides a listed one.

## Phase 1: Irregular forms table

### Overview

A self-contained module that answers "which irregular forms does this headword have?" for verbs, prefixed verbs and noun plurals.

### Changes Required:

#### 1. Irregular forms module

**File**: `app/lib/irregular.ts` (new)

**Intent**: Hold the irregular forms of English verbs and nouns and expose a lookup the headword checks can call. One place for the data keeps `headword.ts` and `evaluate.ts` free of it.

**Contract**:
- `irregularForms(head: string): string[]` takes one normalized token and returns its irregular forms, or an empty array. It never returns the headword itself.
- `isIrregularWord(word: string): boolean` is true when `word` is a base or a form anywhere in the table. Phase 2 uses it for the typo guard.
- Verbs: the standard list of about 200 common irregular verbs. Each entry lists every form the regular rules miss: past, participle and alternatives (`learnt`, `gotten`, `proven`), irregular third person (`has`, `is`), and `-ie` verbs' `-ying` forms (`lying`, `dying`, `tying`). `be` lists `am`, `is`, `are`, `was`, `were`, `been`.
- Nouns: about 25 irregular plurals — vowel change (`man`, `woman`, `foot`, `tooth`, `goose`, `mouse`), `child`, `person` → `people`, `-f/-fe` → `-ves` (`knife`, `life`, `wife`, `leaf`, `half`, `shelf`, `wolf`, `thief`, `loaf`, `calf`, `self`, `scarf`), and Latin or Greek plurals (`analysis`, `crisis`, `basis`, `thesis`, `diagnosis`, `criterion`, `phenomenon`).
- Prefix rule: when the headword has no entry of its own and is one of `over`, `under`, `mis`, `re`, `un`, `out`, `with`, `fore`, `up`, `be`, `for` followed by a verb in the table, return that verb's forms with the prefix attached. The rule applies to verbs only.
- Follows `app/` style: no semicolons, single quotes, 2 spaces.

#### 2. Unit tests for the module

**File**: `tests/irregular.test.ts` (new)

**Intent**: Pin the lookup's contract so the table can grow without breaking the rules around it.

**Contract**: Cases for a plain verb (`take` → `took`, `taken`), alternatives (`learn` → `learnt`), `be` and `have`, an `-ie` verb, each noun plural group, a prefixed verb per prefix family (`overtake`, `misunderstand`, `undo`, `withdraw`, `foresee`, `rebuild`), a direct entry winning over the prefix rule (`become`, `forget`, `understand`), a regular verb and an unknown or Polish word returning an empty array, and `isIrregularWord` for a base, a form and a non-member.

### Success Criteria:

#### Automated Verification:

- New module tests pass: `npx vitest run tests/irregular.test.ts`
- Full suite still passes: `npm test`
- Type checking passes: `npm run typecheck`
- No duplicate keys in the table: `npx vitest run tests/irregular.test.ts -t "lists each base once"`

**Implementation Note**: This phase changes no behaviour in the app. After the automated checks pass, continue to Phase 2.

---

## Phase 2: Answer check and bolding

### Overview

Use the lookup in the two places that decide whether a token is the headword, and make a leading `to` optional in the answer check.

### Changes Required:

#### 1. Answer check

**File**: `app/lib/evaluate.ts`

**Intent**: Stop a correct answer with an irregular form from being graded as missing the headword, and stop exact irregular forms from being reported as typos.

**Contract**:
- `inflectsHeadword(word, head)` also returns true when `word` is one of `irregularForms(head)`. Its comment no longer says irregular forms are unrecognized.
- The lenient pass in `headwordInAnswer` additionally accepts a token that is `similar` to an irregular form of 5 or more letters, unless `isIrregularWord(token)` is true.
- A headword variant of two or more tokens that starts with `to` is also tried without that first token. A headword that is only `to` is unchanged.
- Signatures of `headwordInAnswer` and `suggestGrade` do not change; `review.tsx` needs no edit.

#### 2. Bolding and the decode grid

**File**: `app/lib/headword.ts`

**Intent**: Bold the irregular form in the reference sentence, the corrected sentence and the decode grid, and let the offline fallback diff weigh it as the headword.

**Contract**: `tokenMatchesHeadword(word, head)` returns true when `word` is one of `irregularForms(head)`. Exact forms only; no typo leeway for irregular forms here. `findHeadwordIndices`, `highlightHeadword` and `headwordPairIndices` are not edited.

#### 3. Tests

**File**: `tests/evaluate.test.ts`, `tests/headword.test.ts`

**Intent**: Pin each decision from planning as a named case, and prove the existing strictness survives.

**Contract** — new cases in `tests/evaluate.test.ts`:
- Card 74: the reference sentence and the reordered answer `He opened the box and carefully took it out` are both `match` for `take it out`.
- Forms that were `missing` are `match`: `went`, `bought`, `thought`, `kept`, `felt`.
- Forms that were accidental typos are `match`: `made`, `came`, `given`, `known`, `written`, `sent`, `built`.
- Prefixed verbs are `match`: `overtook`, `misunderstood`, `undid`, `became`.
- Noun plurals are `match`: `children`, `shelves`, `people` for `person`.
- A slip in a form of 5+ letters is `typo`: `bougt` for `buy`.
- A slip in a 4-letter form is `missing`: `tooke` for `take`; "I have it." for `give`; "I want it." for `go`.
- Another verb's form is `missing`, never a typo: "I brought it." for `buy`; "She taught me." for `catch`.
- An accepted lookalike is `typo`: "Even though it rained." for `think`.
- `to` is optional: "She lends money." and "She lent me money." are `match` for `to lend`.
- Existing cases at `tests/evaluate.test.ts:17-23` and `:44-46` stay unchanged and pass (`for`/`forget`, `up`/`upset`).

New cases in `tests/headword.test.ts`:
- `tokenMatchesHeadword('took', 'take')` is true; `tokenMatchesHeadword('tooke', 'take')` is false.
- `highlightHeadword` bolds `took it out` in card 74's reference sentence.
- `headwordPairIndices` marks the pair holding `took it out`, or `took` for the headword `take`.
- An exact spelling still outranks an irregular form: in "I take what he took", only `take` is an occurrence.
- A Polish headword is unaffected by the table.

### Success Criteria:

#### Automated Verification:

- Answer check and bolding tests pass: `npx vitest run tests/evaluate.test.ts tests/headword.test.ts`
- Full suite passes: `npm test`
- Type checking passes: `npm run typecheck`
- Production build succeeds: `npm run build`
- The table reaches the client bundle: `grep -rl "overtook\|bought" build/client/assets` lists at least one file (expected: the chunk shared by the review and learn routes)
- Review screen, checked locally in a browser without a human. Procedure: start `npm run dev`; insert a ready card with `word` = `take it out`, `sentence_en` = `He opened the box and took it out carefully.` and a due date in the past for a local user through `npx wrangler d1 execute DB --local` (columns per `app/db/schema.ts`); sign in with the magic link the dev server prints to its log; open `/review`, type `He opened the box and carefully took it out` and press Check. Expected: no "Brakuje głównego słowa" line, no "W głównym słowie jest literówka" line, `took it out` is bold in the reference sentence, the suggested grade is not "Jeszcze raz" because of the headword, and the browser console has no errors. The check holds with or without an OpenRouter key, since the headword status is computed locally.

#### Manual Verification:

- After CI deploys, card 74 reviewed on production with the answer `He opened the box and carefully took it out` shows no missing-headword line and suggests "Łatwo" (human: needs the real account and production card data)

**Implementation Note**: After the automated checks pass, pause for the human to confirm the production check once the change is deployed. Phase 3 does not depend on it and can proceed.

---

## Phase 3: Documentation

### Overview

Bring the documents that describe the headword check in line with the new behaviour.

### Changes Required:

#### 1. README

**File**: `README.md`

**Intent**: The "AI answer check" bullet says only regular inflections are recognized. Replace that with what is now true.

**Contract**: Line 14, the parenthesis ending "only regular inflections are recognized": regular inflections and standard irregular forms (verbs and noun plurals) are recognized.

#### 2. Evaluation spec

**File**: `docs/superpowers/specs/2026-09-26-ai-answer-evaluation-design.md`

**Intent**: Record the irregular-form rules next to the existing description of `headwordInAnswer`, so the spec matches the code.

**Contract**: The section describing `match` and `typo` (around lines 96-104) gains a short dated note: irregular forms come from `app/lib/irregular.ts`, typos apply to forms of 5+ letters with the other-verb guard, and a leading `to` in the headword is optional in the answer check.

#### 3. Change notes

**File**: `context/changes/irregular-verb-headword/change.md`

**Intent**: Mark scope item 2 as confirmed and note what was added during planning (plurals, optional `to`).

**Contract**: The "Proponowany zakres" section.

### Success Criteria:

#### Automated Verification:

- The old claim is gone: `grep -c "only regular inflections" README.md` prints `0`
- The spec names the new module: `grep -c "irregular.ts" docs/superpowers/specs/2026-09-26-ai-answer-evaluation-design.md` prints at least `1`
- The stale code comment is gone: `grep -c "are not recognized" app/lib/evaluate.ts` prints `0`
- Full suite still passes: `npm test`

---

## Testing Strategy

### Unit Tests:

- `tests/irregular.test.ts`: the lookup, the prefix rule, direct entry precedence, table integrity.
- `tests/evaluate.test.ts`: every case listed in Phase 2, plus the existing strictness cases unchanged.
- `tests/headword.test.ts`: exact irregular forms in bolding and the decode grid, exact-over-irregular precedence, Polish unaffected.

### Integration Tests:

- None beyond the local browser check in Phase 2. The project has no UI test infrastructure and none is added.

### Manual Testing Steps:

1. After deploy, open a review session that includes card 74.
2. Type `He opened the box and carefully took it out` and check it.
3. Confirm there is no missing-headword line and the suggestion follows the AI verdict.

## Performance Considerations

The table adds about 4 KB to the client chunk shared by the review and learn routes. The lookup runs once per token per check on sentences of about a dozen words; build the form index once at module load so each lookup is constant time.

## Migration Notes

No data migration. Cards are untouched. Past reviews graded "Jeszcze raz" because of this bug are not corrected; the next review of each card grades normally.

## References

- Change notes: `context/changes/irregular-verb-headword/change.md`
- Answer check: `app/lib/evaluate.ts:12-43`
- Bolding: `app/lib/headword.ts:64-78`, `:118-128`
- Original design: `docs/superpowers/specs/2026-09-26-ai-answer-evaluation-design.md`
- Similar earlier fix: commit `3d77f84` (short prefixes passing as the headword)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Irregular forms table

#### Automated

- [x] 1.1 New module tests pass: `npx vitest run tests/irregular.test.ts` — 32b9494
- [x] 1.2 Full suite still passes: `npm test` — 32b9494
- [x] 1.3 Type checking passes: `npm run typecheck` — 32b9494
- [x] 1.4 No duplicate keys in the table — 32b9494

### Phase 2: Answer check and bolding

#### Automated

- [x] 2.1 Answer check and bolding tests pass: `npx vitest run tests/evaluate.test.ts tests/headword.test.ts` — cd994f7
- [x] 2.2 Full suite passes: `npm test` — cd994f7
- [x] 2.3 Type checking passes: `npm run typecheck` — cd994f7
- [x] 2.4 Production build succeeds: `npm run build` — cd994f7
- [x] 2.5 The table reaches the client bundle — cd994f7
- [x] 2.6 Review screen, checked locally in a browser without a human — cd994f7

#### Manual

- [ ] 2.7 After CI deploys, card 74 reviewed on production shows no missing-headword line and suggests "Łatwo"

### Phase 3: Documentation

#### Automated

- [x] 3.1 The old claim is gone from `README.md` — df2c11a
- [x] 3.2 The spec names the new module — df2c11a
- [x] 3.3 The stale code comment is gone — df2c11a
- [x] 3.4 Full suite still passes: `npm test` — df2c11a
