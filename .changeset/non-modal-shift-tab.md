---
'@uniaria/core': patch
---

Shift+Tab from the first element of a non-modal popover goes to its trigger, which keeps it open, as the Popover spec says and the browser orders a popover shown with a `source`. It went to the element before the trigger and closed the popover. `createFocusScope`'s Tab-out with `shouldRestoreFocus` follows: Shift+Tab goes to the element focus came from when Tab reaches it.
