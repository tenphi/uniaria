---
'@uniaria/core': minor
---

`createSelection` from `@uniaria/core/collections` takes `allowsEmptySelection`. While it is true, single mode deselects the selected item when it is chosen again. While it is false, the last selected item stays selected in either mode. Left out, selection works as before.
