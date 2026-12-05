---
'@uniaria/core': minor
---

`createRovingFocus` takes `allowsPageKeys()`: Page Up and Page Down move focus by the visible height of the root, as in React Aria's lists, or to the first or last item when the root doesn't scroll. A `move` that leaves them alone, such as `treeKeyAction`, gets them too, so a tree pages through its visible rows. `treeKeyAction` takes `shouldToggleOnEnter`, so Enter opens and closes a branch in a tree whose rows have no action of their own.
