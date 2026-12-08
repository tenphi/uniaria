---
'@uniaria/core': minor
---

Add `bindPersistentLayer(element)` and `isInPersistentLayer(node)` to `@uniaria/core/dom`. A bound region, such as a toast region, stays live above every layer:

- A press inside it closes no popover, menu or dialog, and is never blocked. A layer inside the region, or opened from it, still closes for a press elsewhere in it.
- Focus may move into it: a popover that closes on blur stays open, and a modal popover doesn't pull focus back.
- `hideOutside` leaves it exposed, and `interactOutside` ignores presses in it.
- Shown as a manual popover, it is shown again above each popover a layer opens.

A modal `<dialog>` still makes everything outside it inert, a bound region included.
