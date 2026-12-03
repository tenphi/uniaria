---
'@uniaria/core': patch
---

Popover no longer warns in development that it opened while a modal dialog was open when it closed again before the check ran, as it does when an agent's press inside it opens a dialog in the same task.
