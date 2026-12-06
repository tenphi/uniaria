---
'@uniaria/core': patch
---

A second finger or pen no longer takes over a drag. While one pointer drags in `createReorder`, `createTransfer`, `createTreeReorder`, `createMove`, `createResize` or `createSwipeActions`, a second pointer that presses another item used to move or swipe that item instead. The first pointer's item now keeps the drag, and a second finger never taps an open swipe row closed.
