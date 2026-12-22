---
'@uniaria/testing': patch
---

`emulateMedia({ reducedMotion: null })` puts the page back to `no-preference`, as Playwright starts it. In WebKit on Linux it left the page in reduced motion, for every test file that ran on it later.
