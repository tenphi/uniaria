---
'@uniaria/core': patch
---

Direction and keys in `createReorder`, `createTransfer` and `createTreeReorder`:

- New `isReversed` option on `createReorder` and `createTransfer`, for a list you lay out in reverse with `flex-direction: column-reverse` or `row-reverse`. The drop under the pointer and the arrow keys then follow the screen: Up in a `column-reverse` list moves an item up on screen. Home and End still go to the first and last place. Without it, both followed the order of the elements, so a drag dropped on the wrong side and the arrows moved the other way.
- Left and Right follow the list's reading direction, from the list in `createTransfer` and from the items' parent in the others. An item or row with a `dir` of its own used to swap them, and a drag could read another item's direction.
- While a pointer drags an item, the arrows, Home, End, Page Up, Page Down, Enter, Space and the keys from `grabKeys` are prevented and no longer reach the item's other handlers, so roving focus and selection don't move or change under the drag.
- The docs now say what `grabKeys` does: it sets the keys that pick an item up. Enter and Space drop it, whichever keys picked it up.
