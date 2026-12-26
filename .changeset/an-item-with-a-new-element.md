---
'@uniaria/core': patch
---

Items that get another element in the middle of something (a React `key` that changes, index keys in another order):

- Menu: an open submenu stays open and keeps focus.
- Menu, Listbox, Tabs and every list with roving focus: the item that has the browser's focus is the focused one, also after index keys changed their order. When focus went with the old element, no item shows it any more.
- Tabs: a tab that comes later keeps a `type` of its own.
- `createDrag` and `createReorder`: a drag by touch goes on, and always ends.
- Index keys: a focused row keeps focus in every new order, an element that stops being an item loses what UniAria wrote on it, and a row that is its own handle keeps its `touch-action`.
- Vue: rows that change twice in one update get the presses of the item they show.
- A long press doesn't fire for an item that went away while it was held.
- React: a field in a form isn't checked as left when its focused input is swapped for another one that takes focus, or gets a new callback `ref` on each render.
