---
'@uniaria/core': minor
---

Grid and spatial focus, as `move` functions for `createRovingFocus`. `gridMove()` in `@uniaria/core/collections` moves by row and column as the WAI-ARIA grid pattern describes: the arrows, Home and End within a row, Ctrl or Meta with them to the grid's corners, Page Up and Page Down by `pageRows`, skipping disabled cells and swapping Left and Right right to left. `spatialMove()` in `@uniaria/core/dom` moves to the nearest item on screen, for rows that wrap at different widths, on `nearestInDirection()` from `@uniaria/core/collections`.
