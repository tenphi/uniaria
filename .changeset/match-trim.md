---
'@uniaria/core': minor
---

`matchRanges()` and `matchSegments()` trim the query first, as Autocomplete filters with it, so a space typed after a word keeps its match. `{ shouldMatchFirstOnly: true }` finds only the first match; every match is still the default.
