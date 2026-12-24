---
'@uniaria/core': minor
'@uniaria/react': minor
'@uniaria/vue': minor
'@uniaria/elements': minor
'@uniaria/styles': minor
---

CommandList and CommandPalette: pages of commands. A command with `pageItems` opens a page in place of the list, and pages nest. Backspace in an empty field, Escape and the new `back` part go back, with the text and the highlight as they were. New: the `page` prop with `onPageChange`, `getPageItems`, `pageAnnouncement`, the `openPage(key)` and `back()` actions, and `page` and `pageName` in the state. On the elements, a `Page` part in the markup is a page.
