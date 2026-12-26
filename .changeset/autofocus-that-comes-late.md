---
'@uniaria/core': patch
---

Dialog, Popover, Drawer and CommandPalette: an element marked with `autofocus` or `data-autofocus` takes focus also when it is rendered only while the overlay is open.

A Menu or Select whose list is rendered only while it is open takes the keys. Before, focus fell to the page. So does a list that the page adds on `openchange`, and the day in a DatePicker whose calendar is rendered only while it is open.
