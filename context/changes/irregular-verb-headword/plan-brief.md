# Recognize Irregular Forms of the Headword — Plan Brief

> Full plan: `context/changes/irregular-verb-headword/plan.md`

## What & Why

The headword check knows only regular English endings. A correct answer that uses an irregular form (`took` for `take`) is reported as "Brakuje głównego słowa" and the suggested grade is forced to "Jeszcze raz", even when the AI rates the answer correct. We add a table of irregular forms and use it wherever the app decides whether a word is the headword.

## Starting Point

`inflectsHeadword` in `app/lib/evaluate.ts` accepts the headword plus eight regular suffixes. Reproduced on card 74 (`take it out`): the card's own reference sentence reports `missing`. Other irregular forms land on `typo` by accident because they sit one edit from the base (`made`/`make`, `given`/`give`), which caps a correct answer at "Dobrze". Bolding (`tokenMatchesHeadword` in `app/lib/headword.ts`) misses `took` too.

## Desired End State

An answer with any standard irregular form of the headword counts as using it, and the suggestion follows the AI verdict. The reference sentence, the corrected sentence and the Learn decode grid bold the irregular form. A one-letter slip in a longer irregular form costs one grade, like a slip in a regular word.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Table size | Full standard list, about 200 verbs | Any verb added later works, for about 4 KB in the client bundle. |
| Prefixed verbs (`overtake`) | Derived from the base verb by a prefix list | Covers dozens of verbs without extra entries. |
| Misspelled irregular forms | `typo` only for forms of 5+ letters | `have` must never pass for `gave`, nor `want` for `went`. |
| Another verb's form (`brought` vs `bought`) | Never a typo | Added during design: the 5-letter rule alone would accept it. |
| Non-verbs | Verbs and about 25 irregular noun plurals | Same symptom and mechanism; `shelf` or `thief` are likely cards. |
| Headword saved as `to` + verb | `to` optional in the answer check only | Same forced "Jeszcze raz"; bolding keeps its tested behaviour. |
| Wrong regularised forms (`taked`) | Still a match | The headword check finds the word; the AI judges grammar. |

## Scope

**In scope:**
- New `app/lib/irregular.ts`: table, lookup, prefix rule.
- Answer check in `app/lib/evaluate.ts`: irregular match, 5+ letter typo with guard, optional `to`.
- Bolding in `app/lib/headword.ts`: exact irregular forms.
- Tests for all of the above; README and evaluation spec updates.

**Out of scope:**
- Separated phrasal verbs (`took the book out`).
- Typos in irregular forms of 4 letters or fewer.
- Comparatives, contractions, unlisted compound nouns.
- Optional `to` in bolding and the decode grid.
- AI prompt, schema, UI and i18n changes.

## Architecture / Approach

One pure module holds the data and answers "which irregular forms does this headword have?". `evaluate.ts` and `headword.ts` call it; neither holds table data. The table lists only what the regular rules cannot produce, so `takes` and `taking` keep coming from the existing suffix logic. A whole-word entry is looked up before the prefix rule, so `forget` and `become` use their own entries.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Irregular forms table | The module and its tests; no behaviour change | Errors in a hand-written list of about 200 verbs |
| 2. Answer check and bolding | The fix itself, with card 74 as a named test | Loosening the strict check (`for` must not pass for `forget`) |
| 3. Documentation | README, evaluation spec and change notes match the code | None |

**Prerequisites:** Node 24; `.dev.vars` with every key from `.dev.vars.example` for typecheck.
**Estimated effort:** One session across 3 phases.

## Open Risks & Assumptions

- A few lookalikes outside the table still report `typo` instead of `missing`: `though`/`thought`, `sound`/`found`, `heart`/`heard`. An answer without the headword could then be suggested "Dobrze". Accepted and pinned by a test, like the existing `please`/`pleased` case.
- The prefix rule can derive nonsense forms for regular verbs (`behave` → `behad`). They only widen what is accepted, and no learner types them.
- Making `to` optional also loosens phrases where `to` is part of the meaning (`to some extent` accepts `some extent`).
- Past reviews graded "Jeszcze raz" because of this bug are not corrected.
- How many production cards are saved as `to` + verb is unknown; the local database holds no real cards.

## Success Criteria (Summary)

- Card 74 answered with `He opened the box and carefully took it out` shows no missing-headword line and suggests "Łatwo".
- Irregular forms are bold in the reference sentence and the decode grid.
- An answer that lacks the headword is still suggested "Jeszcze raz" (`for` does not pass for `forget`, `brought` does not pass for `buy`).
