---
'@uniaria/core': patch
---

Escape in a native `auto` or `hint` popover, or a modal `<dialog>`, open inside a dialog, popover or menu now closes only that one: the layer stack leaves the key to the browser, and the next Escape closes the layer (#447).
