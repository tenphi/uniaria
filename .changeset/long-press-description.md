---
'@uniaria/core': minor
---

`createPress` takes `longPressDescription()`, text that tells assistive technology a long press is there ("Long press for more options"), as React Aria's `accessibilityDescription`. It goes in a hidden element that the new `descriptionId()` names for the part's `aria-describedby` while long press is enabled, and is left off while the user is on a keyboard. The new `createDescription(ctx, { part, text, isHiddenFromKeyboard })` in `@uniaria/core/dom` gives any part such a description: one shared element per text, in the body or the part's shadow root, removed with the last part that uses it.
