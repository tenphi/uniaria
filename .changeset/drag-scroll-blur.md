---
'@uniaria/core': patch
---

Drags follow a scroll they didn't cause, and end when the window loses focus. `createAutoScroll` reports a scroll of the page, or of an element that was under the pointer as the drag began, through `onScroll`, whoever scrolled it: the wheel, the keyboard or a script. So `createReorder`, `createTreeReorder`, `createTransfer`, `createMove`, `createResize`, `createSpans`, `createLasso` and `createCellRange` find the place under a pointer at rest again, and keep a dragged item under it, as they did only for auto-scroll's own scrolling. `createDrag` cancels a pointer drag when the window loses focus, and still prevents the click its release causes.
