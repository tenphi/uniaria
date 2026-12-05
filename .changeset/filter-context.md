---
'@uniaria/core': minor
---

A custom Autocomplete or Combobox `filter` gets a fourth argument, `{ collator, locale }`: the collator and language the default filter uses, so it can match by the same rules (React Aria's `useFilter`). `startsWith()` and `endsWith()` join `contains()` in `@uniaria/core/collections`, and `searchCollator(locale, options)` takes `Intl.Collator` options, such as `{ sensitivity: 'accent' }`.
