---
'@uniaria/core': patch
---

Menu: pressing the trigger, dragging onto a link item and releasing there opens the link, with the modifiers held as you release, and then closes the menu (#321). Before, the menu closed and the link didn't open, since the browser's own click goes to what holds both the trigger and the item.
