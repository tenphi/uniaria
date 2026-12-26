---
'@uniaria/core': patch
---

🐞 **Splitter: a panel may go away while its handle is dragged.** The drag, or a held key, ends there, the panels that are left fill the splitter, and `layoutCommit` comes once. Before, every move of the pointer threw an error. A handle that is removed ends its drag too.
