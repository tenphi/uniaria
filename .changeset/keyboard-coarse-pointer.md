---
'@uniaria/core': patch
---

`trackViewport` and `avoidKeyboard` report an on-screen keyboard only while the primary pointer is coarse, so resizing a desktop window or docking the developer tools with a field focused no longer sets `data-keyboard` or lifts an element (#266).
