---
'@uniaria/core': patch
---

Fix cell ranges in a grid whose last row is short, and ranges that lost a corner. `createCellRange`: Shift with Right, End or Ctrl+Right on a short last row stops at its last cell instead of jumping the range to the row above; Shift+Space and `selectRows()` on that row take it alone instead of two rows. A range whose corner left the layout counts as none: Shift with an arrow or a press grows one from the active cell again, `text()` copies the active cell, and Escape is left alone. `cellRange().edges()` puts `bottom` and `right` beside a short last row's missing cells, so the outline closes.
