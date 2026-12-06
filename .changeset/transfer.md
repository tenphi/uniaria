---
'@uniaria/core': minor
---

Add `createTransfer` to `@uniaria/core/dom`: moving items between lists, like cards across a board's columns, with the keyboard or by dragging them. The arrows along a list move an item in it and the arrows across move it to the next list that takes it (`accepts`); a pointer drag floats a copy of the item to the list under the pointer; and the drop asks for every list once through `onTransfer(lists, change, move)`. `listProps()` marks the list the item is in with `data-drop-target`.
