---
'@uniaria/core': patch
---

Fixes in the direct-manipulation interactions:

- `createMove`: a `step()` of 0 lands on whole units, as `createResize` and `createSpans` do. It used to put every dropped or nudged item at `NaN`.
- `createMove`: Alt with an arrow nudges only the group's keys that `positions()` has, as a drop does. A key the group still named after it was deleted, like a selected one, used to come back at 0, 0.
- `createMove`: a drag near a scroller's edge scrolls the scroller around the item the pointer holds. When the first key of its `group()` had no element, such as a selected item off the board, the drag used not to scroll at all, and when that item sat in another scroller, it used to scroll and follow that one.
- `createResize`: a drop no longer brings back a box that `boxes()` lost during the drag, like one another person deleted.
- `createResize`: a box drawn with `draw()` on a surface that scrolls itself grows with that scroll, so its corner stays under the pointer. It used to fall behind by how far the surface scrolled.
- `createConnect`: a port that left the page during a connection, with its node, takes nothing. A drop onto it or from it, or Enter onto it, used to connect it anyway; now nothing connects, and the arrows go on from the start.
- `createArea`: Escape puts back a value that was off the step grid exactly, such as a color's saturation, rather than snapped to the grid.
- `createArea`: stopping the instance during a press ends it as a release would. The press used to keep its document listeners and commit on a release after the stop.
