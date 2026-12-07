---
'@uniaria/styles': patch
---

`import '@uniaria/styles/css'` type-checks: every CSS entry has a `types` condition, so TypeScript's `noUncheckedSideEffectImports` (on by default since TypeScript 6) finds a declaration for it.
