---
'@uniaria/core': patch
---

A press that is still held when UniAria starts now works. The button had not seen it begin, so it ignored the click, and a popover's or a menu's trigger with `popovertarget` did nothing on the first tap.
