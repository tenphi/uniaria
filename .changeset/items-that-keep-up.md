---
'@uniaria/core': minor
---

📋 **`ctx.watchItems(read, keys?)` for your own lists.** It has the items written again whose look depends on what `read()` returns: those that `keys(value, previous)` names, or every item. Use it instead of `ctx.invalidateItems()` in a `ctx.watch()`. A watcher misses what changed while the list was out of the page, and `watchItems()` catches up.
