---
'@uniaria/testing': patch
---

Real screen readers: `screenReader.spoken()` also returns what NVDA says after a key's recording has ended, such as a command told a second after focus. It was lost before. That includes what it says while `readFocus()` asks it for the focus.
