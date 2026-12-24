---
'@uniaria/testing': patch
---

`keyboard` sends a test's first key again when the page around the test got it. On a busy machine, WebKit can still send it there after focus has moved into the test's frame, so the first keyboard test of a file sometimes failed.
