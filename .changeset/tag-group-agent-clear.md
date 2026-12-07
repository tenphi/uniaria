---
'@uniaria/core': patch
---

TagGroup's agent bridge no longer empties a selection that `allowsEmptySelection: false` keeps: `clear` isn't offered then, and `setValue` with no tags is refused, as React Aria's `clearSelection` keeps the selection.
