---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🎯 **The focused row of a list keeps focus when a render changes it,** in Listbox, Tabs, TagGroup, Tree and MenuList:

- **A row that gets a new element** takes focus again in React, and the arrow keys go on from it.
- **A row that moves to another place** does too, in React inside a shadow root, and in Vue.
- **Focus your app gives to something else,** or takes away with `blur()`, isn't taken back.
- **A row that was gone and comes back** no longer has `data-focused` while focus is elsewhere.
