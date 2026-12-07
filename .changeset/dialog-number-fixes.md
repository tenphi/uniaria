---
'@uniaria/core': patch
---

Dialog and NumberField fixes:

- A dialog inside another dialog's markup, or a popover's, closes with it, with the new dismiss reason `'parent'` and no closing phase, and focus goes back to the outer dialog's trigger. It used to stay modal and invisible, which left the page inert. A dialog only opened from inside (a menu item's) still stays.
- A close the dialog's owner refused, by cancelling the change or by leaving `isOpen` true until the user's next press or key in the dialog, is forgotten. `openForResult()` and the native `returnValue` used to report it as the reason for a later close.
- An overlay's closing phase waits only for animations the close started inside it, and for the part's own. A progress bar or other finite animation already running inside no longer keeps a closed dialog, popover or tooltip shown and modal until it ends.
- NumberField and NumberInput let word and line deletions through (Ctrl or Option with Backspace or Delete). They used to refuse them.
- A NumberField commit rounded to the format's precision stays within `minValue` and `maxValue`: with a 10.5 maximum and whole numbers shown, 20 commits 10, not 11.
