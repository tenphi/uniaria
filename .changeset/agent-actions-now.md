---
'@uniaria/core': minor
---

An agent action in a definition's `agent` field takes `isShown(api)`. While it returns false, the agent bridge neither lists the action nor runs it, as TagGroup takes `remove` only while its tags can be removed.
