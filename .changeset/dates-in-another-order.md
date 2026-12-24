---
'@uniaria/core': patch
---

The agent bridge no longer says that a range or a list of dates "didn't take" when it is there already in another order: it says what is held and that nothing changed. Calendar with several dates reports no `valueChange` when `setValue()` gets the dates it already has.
