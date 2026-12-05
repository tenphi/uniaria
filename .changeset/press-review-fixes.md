---
'@uniaria/core': patch
---

Press, hold and shortcut fixes from the React Aria review:

- `createPress` leaves Control+Enter alone on a Mac (the context menu shortcut), gives a long press up after a 10 px move, opens no context menu while a pen is held, keeps text unselectable until the release, and turns off the iOS callout on parts that take a long press.
- `createRepeatPress` stops when the window loses focus, on Escape, or when a mouse moves with no button down.
- NumberField keeps a stepper held to its bound enabled until it is released.
- `matchesShortcut` ignores keys an IME composition owns, and keys held down and repeating unless `allowsRepeat` is set.
