---
'@uniaria/core': minor
'@uniaria/elements': minor
---

Tree reorders: with `allowsReordering`, Alt+Enter picks a row up with the rows under it (Enter and Space still press it), the arrows, Home and End move it, and Enter, Space or Alt+Enter drop it, while Escape or Tab put it back; a mouse or pen drags a row, with a copy following the pointer. A row goes to the top level or into an open branch, `maxLevel` caps the depth, and the tree shows the move in `renderedKeys` and every row's level and position until the drop reports `treeReorder` (`treereorder` on `<uni-tree>`) with `{ key, parent, index, rows }` for you to apply to `items`. Moving rows get `data-moving`, dragged ones `data-dragging`, and `reorderAnnouncement` words what screen readers hear. `createTreeReorder` in `@uniaria/core/dom` now passes rows whose element is `hidden` as rows it has none.
