---
'@uniaria/core': patch
---

`createDrag`: a drag that Escape or `cancel()` ended before its release (disabled or stopped mid-drag too) now prevents the click that release causes, as a drag that ends on its release does. It used to click what the drag ended on, such as a row's action after an Escape-cancelled reorder.
