---
'@uniaria/core': patch
---

`createReorder` no longer leaves an item marked as picked up when its instance stops in the middle of a move and starts again, as Vue's `<KeepAlive>` does.
