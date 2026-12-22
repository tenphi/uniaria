---
'@uniaria/testing': patch
---

Scenarios depend less on how fast the runner is, and not on what ran before them. `pointer.down()` resolves as soon as the page has the press, so a slow answer from the runner no longer counts as part of a hold. `listen()` hears the first message on a page at once, instead of missing one sent while the live announcer was new.
