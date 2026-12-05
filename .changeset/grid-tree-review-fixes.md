---
'@uniaria/core': patch
---

Grid, tree and focus fixes from the React Aria review:

- `createRovingFocus` scrolls the item it focuses just into view instead of letting Chromium center it, and ignores keys an IME composition owns.
- A focus recovery `fallback` that returns `undefined` keeps the usual rule, so a tree can send focus to the branch that closed around the focused row.
- `treeKeyAction` takes `isFocusableWhenDisabled`, and `*` leaves disabled branches closed without it.
- `toggleTreeChecked` keeps keys the tree doesn't hold, such as rows under a branch whose children aren't loaded.
- `gridMove` takes `shouldWrapRows`, so Left and Right go on to the next row, as a calendar's days do.
