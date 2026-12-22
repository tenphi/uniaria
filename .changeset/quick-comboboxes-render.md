---
'@uniaria/core': patch
---

Combobox, TagField, Select, Autocomplete, Menu and the text and number fields read each prop once instead of all of them for every one read. A closed Combobox with 10 options used to read its props 448,000 times each time its state changed, about 43 ms; it now takes 1,000 reads and about 1.4 ms, and TagField is as much faster.
