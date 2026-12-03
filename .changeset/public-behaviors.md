---
'@uniaria/core': minor
---

Add public behaviors for building composites of your own: `createSelection()` and `arrowDirection()` in `@uniaria/core/collections`, and `createRovingFocus()` in `@uniaria/core/dom`. `createSelection` is the selection model Listbox runs on (toggle, Shift ranges from an anchor, select-all), `arrowDirection` the arrow-key rule Listbox and RadioGroup share, and `createRovingFocus` one Tab stop with arrows, Home, End and wrapping for a toolbar or a tab list. The custom components guide builds a toolbar on them.
