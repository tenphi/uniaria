---
'@uniaria/core': patch
---

Toolbar no longer takes focus back from the page: after focus left a control for the page itself (a click on its text, `blur()`), that control leaving the page or being disabled later moved focus to the next control.
