---
'@uniaria/core': minor
'@uniaria/elements': minor
---

TextField catches up with UI SDK's text input:

- A `clear` part: a `<button type="button">` that empties the field and leaves focus in the input. UniAria keeps it `hidden` while there is nothing to clear, or the field is disabled or read-only, and out of the Tab order. With it, Escape in a filled input clears it too and is prevented, so a dialog around the field closes only once the field is empty. A clear reports `valueChange` with `''` and the reason `clear`.
- `data-filled` on every part while the input shows text, so a floating label or a counter can follow it.
- Cancelling a typed edit (`details.cancel()`, or `preventDefault()` on the element's `valuechange`) puts back the text and the caret from before it, controlled or not; while an input method composes, once the composition ends. An `input` event that leaves the text as it was reports nothing.
- `shouldAutoResize` (`auto-resize`) grows a `<textarea>` with its text, within its CSS `min-height` and `max-height`: `field-sizing: content` where the browser has it, an off-screen copy that measures it elsewhere. An inline `height` or `field-sizing` you set wins.
- `submitShortcut: 'enter' | 'mod+enter'` (`submit-shortcut`) makes the keys submit a `<textarea>`'s form with `requestSubmit()`, or report the new `valueSubmit` event, with the reason `submit`, outside a form. Mod is ⌘ on Apple's platforms and Ctrl elsewhere; the Enter that commits an input method's text never submits.
- TextInput holds the filtering, `shouldAutoResize`, `submitShortcut` and `valueSubmit`, so a definition of your own that composes it gets them too. `@uniaria/core/dom` exports `createAutoResize()` and `supportsFieldSizing()`, and `ChangeReason` adds `'submit'`.
