---
'@uniaria/core': patch
---

A Combobox or a TagField that is open from the start no longer announces its option count as options load with the page. The count is said only while focus is in the field: when the list opens, and when it changes. A list you open with `open()` while nobody is in the field says nothing.
