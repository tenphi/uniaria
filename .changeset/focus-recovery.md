---
'@uniaria/core': minor
---

Roving focus keeps focus when the focused item goes: it moves to the next item, else the previous one, instead of falling to the page. `createRovingFocus` also takes `isFocusableWhenDisabled()`, which keeps disabled items in the arrow order, `move(key, event)` for a grid or any other layout, and `fallback(lost)`. The same recovery is public as `createFocusRecovery` in `@uniaria/core/dom`.
