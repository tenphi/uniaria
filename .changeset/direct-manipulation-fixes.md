---
'@uniaria/core': patch
---

Fix direct manipulation in `@uniaria/core/dom` and `@uniaria/core/gesture`:

- A swipe in `createSwipeActions`, and moving or resizing a box in `createResize`, now end a press you passed in (such as `createItemPress`), so the row or box isn't also pressed.
- `createArea` commits a screen reader's swipe on a controlled value once the value comes back, and keeps tiny steps such as `1e-7` instead of rounding them away.
- `createResize`'s `draw()` leaves a press that a box or a handle took, so a surface that calls it for every press no longer draws a new box when you drag an existing one. `resizeTo()` keeps `aspect()`.
- `createMove`'s Alt+arrow nudge stops a whole group at a bound, keeping the gaps between its items.
- `sectorOf` gives the right wedge for any `start`, including more than a whole turn.
