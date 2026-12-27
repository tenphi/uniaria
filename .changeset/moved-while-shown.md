---
'@uniaria/core': patch
---

Popover, Dialog, Menu, Select, Drawer and Tooltip: one that is moved in the page while it is open, as when code sorts rows, is shown again, where the browser had hidden it.

- Focus goes back to the element inside that had it, and is taken from nowhere else.
- A dialog or popover opened later stays over it. The moved one is shown once that has closed, and leaves the page usable until then.
- One that leaves the page while it closes stays closed as it comes back. A dialog keeps its `returnValue`, and fires no `close` event as its element is moved. One whose custom element (`<uni-dialog>`) is moved still fires it, and settles `openForResult()` with `unmount`.
- A popover fires the browser's own `toggle` events for a move.
- A modal popover, Menu or Select that comes back from React's `Activity` or Vue's `<KeepAlive>` has focus again, unless one over it has. Overlays that come back keep their order, and a dialog in a dialog stays over it.
- As one that was moved closes, focus goes back to what opened it, also without a trigger.

A DatePicker in a dialog, whose calendar is rendered only while it is open, gives focus back to its button. With a fade, it went to the dialog's first button.
