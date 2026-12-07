---
'@uniaria/core': patch
---

Focus and navigation fixes:

- `createRovingFocus`: with `allowsPageKeys()` on a horizontal list that reads right to left, Page Down and Page Up move by the root's visible width, as they do left to right. They used to jump to the last or first item.
- `createRovingFocus`: `focus(key)` on an item that can't take focus yet, such as a disabled one, waits until it can, as documented. It used to focus the disabled item at once.
- `createRovingFocus` and `createFocusRecovery` in a shadow root: focus moves on when the focused item is disabled, or when the item holding focus in one of its controls goes. It used to stay on the disabled item, or fall to the page. A move that waits for an item to render no longer takes focus back from another element in the same shadow root.
- `createPanel`: a panel opened or closed while its instance was stopped, such as a custom element opened before it is on the page, starts with `--panel-height` and `--panel-width` at `auto` or `0px`. An open panel used to keep `0px` until it closed and opened again.
- `isInView`: the scrolling boxes around a shadow host, and the slot an element shows in, clip it. An element inside a shadow root used to read as in view while scrolled out of a box around its host.
