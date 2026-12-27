---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🚪 A ToastRegion rendered before its element is in the page, as in a portal whose element is appended later, shows its toasts as it arrives. Before, nobody saw them, while they were announced and their time ran out. Until then they wait with their time stopped, or are in another region of the same queue that is in the page.

On custom elements, a focused toast keeps focus when its region is moved together with the dialog it is in (also with `remove()` and `append()`, or through a fragment), or with another region or a modal popover beside it.
