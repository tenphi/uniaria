---
'@uniaria/core': patch
---

`createSwipeActions`: a tap that closes an open row no longer presses the row about 80 ms later. The row's press waited for the click the swipe kept, then clicked by itself; it now ends without pressing, as when a swipe starts.
