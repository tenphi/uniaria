---
'@uniaria/core': patch
---

A Toolbar brings focus back to the control focused last after Tab or Shift+Tab out of an `<iframe>` next to it, where focus stayed on the control it landed on. A Tab inside a frame never reaches the page, so the modality tracker from `@uniaria/core/dom` now tells such focus apart: `isFocusFromOutside(element)` says whether the element took the latest focus as the window got it back, with no input on the page.
