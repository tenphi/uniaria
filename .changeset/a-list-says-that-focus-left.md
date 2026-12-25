---
'@uniaria/core': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

👋 A Listbox, TagGroup or TagField that is moved or removed while an item has focus reports that focus left it: `focuschange` with `false`, as every other component does. The same goes for one that Vue's `<KeepAlive>` takes out of the page.
