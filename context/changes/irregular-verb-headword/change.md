---
change_id: irregular-verb-headword
title: Recognize irregular verb forms of the headword in answers
status: implementing
created: 2026-12-02
updated: 2026-12-02
archived_at: null
---

## Notes

rozpoznawanie nieregularnych form głównego słowa (take → took) w odpowiedziach

### Diagnoza

**Przypadek:** karta 74, `word` = `take it out`, `sentence_en` = `He opened the box and took it out carefully.` Odpowiedź `He opened the box and carefully took it out` AI oceniło jako poprawną, a aplikacja pokazała „Brakuje głównego słowa” i zasugerowała „Jeszcze raz”. Dane karty są w porządku.

**Przyczyna (odtworzona na kodzie):** `inflectsHeadword` (`app/lib/evaluate.ts`) zna tylko regularne końcówki, a `similar` nie łapie `take`/`took`. `headwordInAnswer` zwraca `missing`, a `suggestGrade` zamienia to na `again` niezależnie od werdyktu AI. Nawet wzorcowe zdanie z karty dostaje `missing`.

### Zakres (potwierdzony w planie)

1. Mała tabela czasowników nieregularnych (`take → took, taken`) używana w `inflectsHeadword`.
2. Ta sama tabela w `tokenMatchesHeadword` (`app/lib/headword.ts`), żeby `took it out` było rozpoznawane także we wzorcowym zdaniu. Potwierdzone: `tokenMatchesHeadword('took', 'take')` zwracało `false`.

Dodane podczas planowania:

3. Nieregularna liczba mnoga rzeczowników (`child → children`) w tej samej tabeli.
4. Opcjonalne `to` na początku głównego słowa przy sprawdzaniu odpowiedzi (`to lend` przyjmuje `She lends money.`). Pogrubianie bez zmian.

Poza zakresem: rozdzielone phrasal verbs (`hook the printer up`, `sort this problem out`), bo wymagają innej reguły.
