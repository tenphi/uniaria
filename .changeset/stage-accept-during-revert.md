---
'@uniaria/core': patch
---

`stageChanges()`: `accept()` called while `revert()` waits on `allow` no longer stops the listening that keeps a person's later edit (#205). The first decision wins: once `revert()` began, `accept()` does nothing.
