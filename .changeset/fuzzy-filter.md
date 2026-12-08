---
'@uniaria/core': minor
'@uniaria/elements': minor
---

Fuzzy filtering for Autocomplete and Combobox:

- `filter: 'fuzzy'` (`filter="fuzzy"` on the elements) keeps the options whose text, or a keyword, holds the typed letters in order, so "gp" finds "Git push". It ignores case and accents, as the other filters do. The best matches come first: an exact match, then a match at the start, at a word start, anywhere, and last the letters spread apart. Groups follow their best option. The order shows in the `renderedKeys` and `renderedSections` state, so render the options from them; the arrow keys follow it. While the list shows every option, the items keep your order.
- `fuzzyScore(text, query, collator)` from `@uniaria/core/collections` scores one text from 0 (no match) to 1 (the same text), for your own ranking.
- `matchRanges()` and `matchSegments()` take `{ mode: 'fuzzy' }`: they mark the typed text where the text contains it, and the letters it matched otherwise.
