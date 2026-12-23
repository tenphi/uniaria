---
'@uniaria/core': minor
'@uniaria/styles': minor
---

**Splitter's handles are easy to grab.** A handle takes presses around it, 10 pixels across for a mouse or a pen and 24 for a touch, without clicking what is under them. Where a nested splitter's handle meets its parent's, one press drags both. The resize cursor shows on the whole page while a handle is hovered or dragged, points the one way it can go at a limit, and yields to a `cursor` of yours. A `::before` or cursor rules made for this still work, and are no longer needed: `@uniaria/styles` drops its own. `createDrag` gains `shouldFocus`.
