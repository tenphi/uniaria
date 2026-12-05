---
'@uniaria/core': minor
'@uniaria/elements': minor
---

Autocomplete and Combobox filter by name and by keywords, and mark what matched:

- `filter: 'startsWith'` keeps the options whose text starts with the typed text; `'contains'` is the default. The element's `filter` attribute takes the name.
- `getKeywords(item)` gives each option more words the built-in filters match.
- An `optionText` item part with `data-matched` when the option's own text matched, for marking matches with `matchSegments()` without rendering the list again. It has none while the filter shows every option.
