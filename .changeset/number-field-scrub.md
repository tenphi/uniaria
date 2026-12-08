---
'@uniaria/core': minor
'@uniaria/elements': minor
'@uniaria/styles': patch
---

NumberField and NumberInput take a scrub area: a `scrubArea` part, such as the label's text or a "W" beside the input, that steps the value when dragged, as in a design tool. A drag of 3 pixels starts a scrub; every `pixelsPerStep` pixels (attribute `pixels-per-step`, 2 by default) along `scrubOrientation` (attribute `scrub-orientation`: `horizontal`, the default, where right increases, left in right-to-left text, or `vertical`, where up does) is one step, and Shift steps by `pageStep`. Each change reports `valueChange` with the new reason `scrub`. Escape and the window losing focus put back the value the scrub started from, and its end announces the new text once. A click without a drag focuses the input with its text selected. Where the browser allows it, a mouse scrub locks the pointer, so it goes on past the screen's edge, and the optional `scrubCursor` part is drawn in place of the hidden cursor. `isScrubbing` and `data-scrubbing` mark a scrub under way, and the area carries `data-orientation`.

`createDrag` in `@uniaria/core/dom` takes `shouldLockPointer()`: a mouse drag then asks for pointer lock once it starts, reads its moves from `movementX` and `movementY` while locked, reports `isPointerLocked`, and releases the lock when it ends. `supportsPointerLock()` tells whether the browser has it, and the fallbacks switch's `{ pointerLock: false }` turns it off. A drag's end that Escape caused now carries the key's `keydown` as its `event`, so Splitter's layout put back by Escape reports the source `keyboard`.

`@uniaria/styles` gives the scrub area a resize cursor along its orientation and centers the drawn cursor on the pointer.
