---
'@uniaria/core': minor
---

Add keyboard shortcut helpers to `@uniaria/core/dom`: `matchesShortcut(event, 'mod+s')` matches a key press (Command on Apple platforms, Control elsewhere, by physical key where the layout types another letter), `formatShortcut()` shows it ("⌘S", "Ctrl+S") and `ariaKeyshortcuts()` gives its `aria-keyshortcuts` value. Also `isApple(view)`.
