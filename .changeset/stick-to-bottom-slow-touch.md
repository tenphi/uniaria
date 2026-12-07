---
'@uniaria/core': patch
---

`createStickToBottom` lets go when a finger drags the content up slowly while it grows, even within `threshold` of the end, instead of following again every frame (#266).
