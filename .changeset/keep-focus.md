---
'@uniaria/core': minor
---

Add `keepFocus(target)` to `@uniaria/core/dom`: it keeps focus on an element while your own code moves it, such as a list you sort again, a keyed diff that moves a row, or an item rendered anew under the same key. It puts lost focus back after the render, and after later renders too, until the person acts again. `createReorder`, `createTransfer`, `createTreeReorder` and `createSpans` now use it, so:

- A span moved to another track with the keyboard keeps focus when the app applies the change later, as a reordered item already did.
- Focus left on a disabled control (a "Move up" button that turned disabled) or on the list around the item is put back on the item too, not only focus lost to the body.
- Focus put back on a moved item no longer opens its tooltip.
