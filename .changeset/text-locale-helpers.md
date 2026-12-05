---
'@uniaria/core': minor
---

Text matching and locale helpers are public. `@uniaria/core/collections` exports `searchCollator(locale)`, `contains()` (Autocomplete's default filter), `matchRanges()` and `matchSegments()`, which find the matches the filter keeps, for highlighting them, and `canonicalLocale(tag)`. `@uniaria/core/dom` exports `localeOf(element)` and `isRtl(element)`, which read an element's language and reading direction the way the components do.
