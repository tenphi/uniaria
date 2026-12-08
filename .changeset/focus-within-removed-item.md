---
'@uniaria/core': patch
---

In Chromium, removing a focused item no longer reports focus leaving its list and coming back. Chromium fires `focusout` as the focused element is removed, so TagGroup, Listbox, Tabs, Tree, MenuList and Select reported `focusChange` (and `isFocusWithin`, `data-focus-within`) as `false`, then `true` once focus moved to the next item. Focus within now waits for such an item's list to move focus back, and still ends, once, when nothing does.
