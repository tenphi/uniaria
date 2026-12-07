---
'@uniaria/core': patch
---

Text matching, shortcuts and navigation keys:

- `startsWith()` and `endsWith()` never match a query longer than the text. A letter the collator expands made the whole text equal the query (`'Straße'` started with `'strasse'`), so a `startsWith` filter kept an item `matchRanges()` couldn't highlight, and `contains()` didn't match it.
- `matchesShortcut()` no longer takes a character typed with AltGr for a shortcut with Ctrl and Alt off Apple platforms. Windows reports AltGr as Control and Alt, so a German keyboard typing "€" (AltGr+E) fired `"ctrl+alt+e"`, in a text field too under `allowsInTextField: 'modifier'`.
- `navigationIntent()` leaves Ctrl with Page Up or Page Down to the browser, which switches tabs with them (and moves tabs with Shift). Roving focus, `gridMove` and `treeKeyAction` used to take them.
