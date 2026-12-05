---
'@uniaria/core': minor
---

Add `createCellRange` to `@uniaria/core/dom`, for selecting a rectangle of cells in a grid, as a spreadsheet does. Shift with the arrows, Home and End grows the range from the active cell, with Ctrl or Command to the edge; Shift+Space takes rows, Ctrl+Space columns, Ctrl+A every cell, and Escape drops it. A mouse or pen drag paints a range, and Shift with a press stretches it. Cells get `aria-selected`, `data-selected` and `data-range-edge`, ranges the keyboard changes are announced, and `text()` reads the range as spreadsheets copy it.
