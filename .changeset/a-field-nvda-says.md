---
'@uniaria/core': patch
---

CommandPalette: NVDA says the search field each time a palette opens. The list gets `role="menu"` 100 ms after it opens and has none while it is closed. Chromium reports a hidden menu that shows as a menu that opened, and NVDA then often left out the field.
