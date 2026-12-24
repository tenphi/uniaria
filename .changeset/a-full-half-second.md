---
'@uniaria/core': patch
---

Autocomplete, Combobox, TagField, CommandList and CommandPalette: a screen reader hears of the highlighted item half a second after it shows, also on a slow device. The wait began before the page was updated, so a slow update took time away from what the screen reader was still saying.
