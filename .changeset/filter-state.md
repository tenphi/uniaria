---
'@uniaria/core': minor
---

Autocomplete's and Combobox's public state has `isFiltered`, whether the filter narrows the options now, and `query`, the trimmed text it matches, or `''` while it shows every option (after `showAll()`, with `filter: false`, or in a combo box after a choice). Highlight matched text from `query`, and the marks go away whenever the filter does.
