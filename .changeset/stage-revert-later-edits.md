---
'@uniaria/core': minor
---

`stageChanges`: `revert()` no longer overwrites a field someone edited after staging began. Even an edit typed and deleted back to the staged value counts, and so does one made while the value waits on `allow` to go back. That field keeps the edit and is reported among the changes `revert()` didn't put back. The new `staged.accept()` keeps the values and stops listening for those edits.
