---
'@uniaria/core': patch
---

`createPanel`: a fragment link or a find-in-page match inside closed findable panels nested in each other now opens every one of them. After the browser's own `beforematch`, a panel leaves `hidden="until-found"` for the browser to remove, since the browser goes on to the next panel out only if the attribute is still there.
