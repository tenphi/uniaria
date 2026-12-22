---
'@uniaria/testing': patch
---

A real screen reader's `spoken()` also returns what the page had it read with no key pressed, such as a toast that appears while focus is elsewhere. Logging the focus after each key (`UNIARIA_SCREEN_READERS=discover`) no longer makes NVDA spell the next report out, and it logs every phrase NVDA says, with its time.

`runConformance()` also moves the pointer to the page's corner before each suite, so nothing opens under where an earlier test file left it.
