---
'@uniaria/core': patch
---

↩️ **Slider, Splitter and `createArea`: Escape loses no commit with an app that answers late.** If Escape goes back to a value that shows already, but was never committed, it is committed now. Before, an app that answered several changes at once never got it.
