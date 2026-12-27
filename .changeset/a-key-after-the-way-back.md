---
'@uniaria/testing': patch
---

⌨️ **`checkPattern` and `keyboard` lose no key in WebKit and Firefox** when focus has left the page and come back right before it, and the page is busy. A modal dialog whose Tab leaves the page was also reported as one that Escape doesn't close.
