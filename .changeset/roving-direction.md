---
'@uniaria/core': patch
---

`createRovingFocus` without `root()` follows the focused item's reading direction, so Left and Right swap between right-to-left items, as they already did between controls inside an item.
