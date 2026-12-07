---
'@uniaria/core': patch
---

Reordering fixes in `createReorder`, `createTreeReorder`, `createTransfer` and `bindDragPreview`:

- A pointer drag ends when the dragged item leaves the list mid-drag (or, in a transfer, the list it moved to goes). Its copy, its auto scroll and its `--drag-x` and `--drag-y` used to stay until the pointer was released.
- Focus goes back to the item after a pointer drop, as it does after a key. A framework that moved the item's node during the drag left focus on the page.
- Focus goes back to the handle or button in the item that had it, not the item itself. A list whose handle is a button on an item that takes no focus lost focus on the first keyboard move, so the keys stopped, and `move()` called from a "Move up" button in the item lost focus too.
- An item that was moved keeps its place after the same item when items come in before it, and one picked up but not moved yet follows the owner's order, so dropping it without a move no longer undoes a change someone else made meanwhile.
- In a grid, items of different heights in one row count as one row, for where a dragged item drops and for how far Up and Down move. A pointer below a short item, still in its row, used to drop the dragged item after it even on its left, and Up and Down moved one place instead of a row when the row's items weren't aligned to its top.
- A drag preview keeps a list item's marker hidden when its list hides it, and keeps the wrapping. Fields in the copy no longer join the form they name with a `form` attribute, where they submitted and validated twice.
