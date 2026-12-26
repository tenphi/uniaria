---
'@uniaria/core': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

👋 A component that is moved or removed while one of its items has focus reports that focus left it: `focuschange` with `false`. This is for Listbox, TagGroup, TagField, Select with its list open, and a RadioGroup, CheckboxGroup or Rating in a list's row. The same goes for one that Vue's `<KeepAlive>` takes out of the page. A removed element reports it on itself, so a listener on the page doesn't hear it. `createFocusWithin()` has an `onChange` for it.
