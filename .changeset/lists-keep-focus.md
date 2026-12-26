---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🎯 **The focused row of a list keeps focus when a render changes it,** in Listbox, Tabs, TagGroup, Tree and MenuList:

- **A row that gets a new element** takes focus again, and the arrow keys go on from it.
- **A row that moves to another place** does too, in React inside a shadow root, in Vue, and where your page moves the row of a custom element.
- **Focus your app gives to something else** in the same render stays there.
- **A row that was gone and comes back** no longer has `data-focused` while focus is elsewhere.
