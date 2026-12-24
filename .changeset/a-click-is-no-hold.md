---
'@uniaria/testing': patch
---

`pointer.click()` sends the press and the release together, as Playwright's own click does. In Chromium and WebKit, a click on a page that is slow to handle the press no longer lasts long enough to count as a hold, so a stepper steps once.
