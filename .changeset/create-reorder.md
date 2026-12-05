---
'@uniaria/core': minor
---

Add `createReorder` to `@uniaria/core/dom`, for lists, rows and grids whose items the user puts in a new order. Enter or Space picks the focused item up, the arrows, Home and End move it, Enter or Space drops it, and Escape, Tab or focus leaving put it back. A mouse or pen drags an item, and touch drags from a handle; the dragged item gets `--drag-x` and `--drag-y` to follow the pointer. Each step is announced, groups move as one block, focus stays on the moved item, and the new order is asked for once, at the drop, with the new change reason `drag`. `allowsAltArrows` adds Alt with an arrow to move an item at once. `createDrag` takes an `element()` in place of `part`, for an element that changes, like the item a press landed on.
