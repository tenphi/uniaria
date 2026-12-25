---
'@uniaria/core': patch
---

🧹 **A list that comes back is clean, and works at once.** Vue's `<KeepAlive>` takes a list out of the page and puts it back, and so does code that moves an element to another place.

- An item that was hovered, pressed or focused as the list left still looked so when it came back, until the mouse or focus reached it again. Now every item shows its state afresh.
- A custom element with items, such as `<uni-listbox>`, lost the first click after it was moved. Now that click counts.
