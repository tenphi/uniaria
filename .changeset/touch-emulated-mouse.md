---
'@uniaria/testing': patch
---

`releaseInput()` from `@uniaria/testing/browser` now waits, after a touch, until the page takes the mouse for a mouse again. For half a second after a touch ends, UniAria takes mouse events for the ones iOS emulates and ignores their hover, so in a fast run a scenario's mouse could come within that time of a touch at the end of the scenario before it and hover nothing. Only tests that touch wait, and only in Chromium, the one browser that takes touch input.
