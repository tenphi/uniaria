---
'@uniaria/testing': patch
---

`pointer.click()` presses and releases in one command, so a slow runner can't hold the button long enough to count as a hold (a stepper repeating after one click).
