---
'@uniaria/core': minor
---

`registerShortcut()` in `@uniaria/core/dom` registers a page shortcut in one registry, with one key listener, and returns the function that removes it.

- Keys are `matchesShortcut()`'s, like `"mod+k"`. An array is a sequence pressed one key after another, like `['g', 'i']`.
- A shortcut can belong to a named scope (`setShortcutScope()`), run only for keys pressed `within` an element, or check `isEnabled()` on every press.
- In a text field, only keys with Command, Control or Alt run, unless `allowsInTextField` says otherwise. Focus inside a closed shadow root counts as a text field.
- A held key runs a shortcut once, unless `allowsRepeat`, and every repeat's default stays prevented.
- When several match, the one within the innermost element runs, then the longest sequence, then the newest.
- Escape closes an open layer first, and a modal dialog pauses every shortcut but its own.
- `event: 'keyup'` runs a shortcut when its keys are released.
- `listShortcuts()` lists them for a help screen, with each one's hint for the platform and whether it could run now.
