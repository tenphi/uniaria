---
'@uniaria/core': minor
---

Add `createVirtualizer` to `@uniaria/core/dom`: render only the rows of any long list in and near the view (a log, a table's rows, a horizontal strip), with exact or measured sizes, kept rows, `scrollTo(key, { align })`, a scroll margin for a sticky header and `onEnd` for loading more. Listbox, Select and Combobox virtualize through it. The `Virtualizer` engine interface gains an optional `scrollMargin` and an `align` argument to `scrollTo`.
