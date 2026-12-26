---
'@uniaria/core': patch
---

Overlays in a shadow root behave as in the page:

- A press on the backdrop closes a Dialog or Drawer, and a second press on its trigger closes a non-modal Popover.
- A modal Popover no longer hides itself from screen readers.
- A Dialog that closes takes the overlays inside it with it, also from a nested root.
- A non-modal Popover stays open as an overlay in another root opens over it, or as a toast takes focus.
- A toast gives focus back into the root it came from.

In a closed root, presses, Enter, Space and Escape work too.
