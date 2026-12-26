---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

📭 A RadioGroup or Rating without a `name` submits nothing, as any other field without one. Before, it added an entry to the form's data under a name that UniAria had made up.
