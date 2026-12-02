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

### Proponowany zakres (do potwierdzenia w planie)

1. Mała tabela czasowników nieregularnych (`take → took, taken`) używana w `inflectsHeadword`.
2. Ta sama tabela w `tokenMatchesHeadword` (`app/lib/headword.ts`), żeby `took it out` było rozpoznawane także we wzorcowym zdaniu. Wniosek z lektury kodu, jeszcze nieodtworzony.

Poza zakresem: rozdzielone phrasal verbs (`hook the printer up`, `sort this problem out`), bo wymagają innej reguły.
