---
'@uniaria/testing': patch
---

`pointer.click()` sends the press and the release together, as Playwright's own click does. On a page slow to handle the press, a click no longer lasts long enough to count as a hold, so a stepper steps once.
