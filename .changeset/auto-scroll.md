---
'@uniaria/core': minor
---

Add `createAutoScroll` to `@uniaria/core/dom`: a drag held near a scroller's edge scrolls it, the faster the closer, the innermost scroller first and then the page. `createReorder`, `createMove`, `createLasso` and `createCellRange` use it (their new `autoScroll` option, `false` to turn it off): a reorder keeps its item under a pointer at rest and moves it on to the rows that come into view, a move grows its draft, a lasso grows its rectangle, and a cell range paints to the cells that scroll into view. `scrolledAround()` sums how far the scrollers around an element went.
