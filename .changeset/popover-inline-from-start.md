---
'@uniaria/core': patch
---

A popover that is inline from the start no longer keeps the `popover` attribute its markup had, so the browser shows the root as plain content instead of hiding it. The markup's value still comes back when UniAria stops. A root the browser had already opened keeps focus inside when it becomes inline this way.
