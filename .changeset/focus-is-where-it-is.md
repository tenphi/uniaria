---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🔦 A button or a field knows better where focus is:

- One whose element your page moves by hand says in Firefox and WebKit too that focus left it, once focus goes elsewhere. A form that checks on blur checks it then.
- One whose focus your own listener sends on at once no longer shows focus, and one that a listener gives focus back to keeps showing it.
- A custom element that `moveBefore()` moves with focus in it doesn't report `focuschange` a second time.
- A `focusin` event made by hand, without real focus, no longer counts for a button, a field or a checkbox. In a test, `fireEvent.focus()` calls no `onFocusChange` any more: use `element.focus()` or `userEvent`.
