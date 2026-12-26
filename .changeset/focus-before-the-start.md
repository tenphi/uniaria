---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🎯 An item that has focus before its list knows it is the focused item right away: a tab with React's `autoFocus`, one that a person reached before the page's script ran, or a row that joins a running list with focus. (A row that hydrates after its list, as in a `Suspense` around the rows, still waits for the next key.) Before, it showed no focus ring until the next key, and Tab led to another item. It works in Tabs, Listbox, Menu, Tree, TagGroup, Calendar, and the components made of them. `createRovingFocus()` has `onEnter` for what a list does as an item takes focus, and `isNested` for focus in another component inside an item.

↩️ A Listbox whose focused option goes away leaves focus where your app has put it by then, as the other lists do. Before, it took focus back.
