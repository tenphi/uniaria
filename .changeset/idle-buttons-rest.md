---
'@uniaria/core': patch
---

Buttons without a long-press description no longer run again when the user switches between the mouse and the keyboard. On a page with 1,000 buttons, pressing Tab takes a third of the script time it did, and a component that reads all of a button's state renders only when that button changes.
