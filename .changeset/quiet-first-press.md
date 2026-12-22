---
'@uniaria/core': patch
---

Pressing a component with a mouse, pen or touch no longer turns on the browser's `:focus-visible`. It did when nothing on the page had focus, as on the first press, so CSS that draws its focus ring with `:focus-visible` showed one, though `data-focus-visible` was off. It needs Chrome 145, Firefox 104 or Safari 18.4; older browsers behave as before. `data-focus-visible` stays the one to style: in Chromium, a key pressed right after such a press turns it on, but not `:focus-visible`, until focus moves.
