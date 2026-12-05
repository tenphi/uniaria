---
'@uniaria/core': minor
---

Shortcut helpers in `@uniaria/core/dom` gain `shortcutLabel()`, what a screen reader should say for a shortcut ("Shift Command Z", with translatable key names), and `isTextEntry()`. `matchesShortcut` takes `allowsInTextField: 'modifier'`, so a document-level shortcut without Command, Control or Alt doesn't fire while the user types. `formatShortcut` and `shortcutLabel` show every shortcut of several, joined by "or", with `shouldShowAll`. The Plus key is written `plus`, and a shortcut with no key warns in development. Off Apple platforms, `formatShortcut` now writes modifiers in Microsoft's order (Win, Ctrl, Alt, Shift) and `meta` as "Win".
