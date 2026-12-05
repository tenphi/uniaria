---
'@uniaria/core': patch
---

Text matching and language fixes, checked against React Aria:

- Listbox's and Select's typeahead match in the page's language, as Autocomplete filters, and compare text in Unicode NFC form.
- NumberField and Autocomplete follow a `lang` change, or the browser's language changing, without a reload. `watchLanguage(document, callback)` in `@uniaria/core/dom` does it for your own code.
- `localeOf()` takes a shadow root's language from its host.
- `canonicalLocale()` reads POSIX locales (`en_US`, `de_DE.UTF-8@euro`, `en-US@posix`).
- A match from `matchRanges()` and `matchSegments()` takes the combining marks after it, so a highlight never splits a letter from its accent or vowel sign.
- Autocomplete filters in `en-US` on the server, as NumberField formats.
- `searchCollator()` returns one collator per language.
