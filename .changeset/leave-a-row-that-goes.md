---
'@uniaria/core': patch
'@uniaria/react': patch
'@uniaria/vue': patch
'@uniaria/elements': patch
---

🚪 **Tab or a click leaves a list whose app removes the focused row at that moment,** such as an empty tag that goes on blur. Before, focus jumped to the next row, in Listbox, Tabs, TagGroup, Tree and MenuList. A row that is removed with focus still in it hands focus on as before.
