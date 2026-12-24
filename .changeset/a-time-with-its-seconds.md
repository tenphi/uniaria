---
'@uniaria/core': patch
---

The agent bridge no longer says that a time "didn't take" when a field holds it already and only its `:00` seconds differ, such as `14:30:00` for `14:30`. It says what is held and that nothing changed.
