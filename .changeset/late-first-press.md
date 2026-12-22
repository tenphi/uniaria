---
'@uniaria/core': patch
---

A mouse press or a tap that loads UniAria no longer leaves `data-focus-visible` on the button it pressed. UniAria had seen no input yet, so it took that focus for the keyboard's. Now, until it sees any input, it asks the browser whether focus is visible.
