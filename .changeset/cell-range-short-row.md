---
'@uniaria/core': patch
---

`createCellRange`: a short last row is now part of every cell (Ctrl+A or Command+A, `selectAll()`), whole rows (Shift+Space, `selectRows()`) and whole columns (Ctrl+Space, `selectColumns()`). Their range runs from the top right corner to the bottom left one, the rectangle that holds every cell.
