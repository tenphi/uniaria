---
'@uniaria/core': patch
'@uniaria/elements': patch
---

Replacing an element's text (`textContent = '…'`) inside a UniAria element no longer makes it look for its parts again. Only changing a text node in place was free before. Text inside an item still updates that item's text value.
