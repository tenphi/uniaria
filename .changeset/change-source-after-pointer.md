---
'@uniaria/core': patch
---

A change a pointer press sets off, such as a click on a radio, reports `source: 'mouse'` even within 50 ms of a key event. It reported `keyboard`, since a change right after a key was taken for one the key set off, before checking that a pointer was pressed since.
