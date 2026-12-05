---
'@uniaria/core': minor
---

Tree checkboxes take `{ strategy, checkable }`: `checkable(key)` marks a node whose checkbox can't change apart from a disabled row. A node that can't change is looked through, as in Cube UI Kit: checking its parent still checks the rows under it, a row under a disabled branch can be checked on its own, and a branch is checked when every leaf under it that can change is. `trunk` lists a checked leaf that can't change beside its folder. A plain strategy string still works.
