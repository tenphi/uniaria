---
'@uniaria/react': patch
---

`mergeProps` no longer throws when one side's `ref` is `null`, such as a forwarded ref nobody passed: it keeps the other ref as it is, identity included.
