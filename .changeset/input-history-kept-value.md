---
'@uniaria/core': patch
---

`createInputHistory()` goes back to its place when a controlled owner keeps the old value instead of the one brought back, without cancelling the change. The next key the field gets notices it, so the arrows no longer skip a value or bring back the edits and the draft in the wrong places.
